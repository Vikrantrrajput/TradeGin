/**
 * TradeGin — Password Recovery Unit & Security Test Suite
 *
 * Verifies Stage B requirements locally without sending live emails:
 * 1. Missing Resend config fails honestly (503) without enumeration or fake success
 * 2. Unknown email returns generic 200 without leaking existence
 * 3. Valid request stores ONLY SHA-256 hashed token (never plaintext), invalidates prior tokens
 * 4. Email delivery failure revokes issued token and returns 502 without falsely claiming sent
 * 5. Valid token resets password with bcryptjs, marks token used, and logs AuditLog
 * 6. Reused, expired, and tampered/invalid tokens are rejected with 400
 * 7. Concurrent reset submissions allow strictly 1 update (single-use atomic claim)
 */

import crypto from "crypto";
import bcrypt from "bcryptjs";
import { NextRequest } from "next/server";
import { prisma } from "../lib/db";
import { POST as forgotPost } from "../app/api/auth/forgot-password/route";
import { GET as resetGet, POST as resetPost } from "../app/api/auth/reset-password/route";

process.env.DATABASE_URL = "postgresql://mock_user:mock_pass@localhost:5432/mock_tradegin?schema=public";
process.env.NEXTAUTH_URL = "https://staging--tradegin.netlify.app";
(process.env as Record<string, string>).NODE_ENV = "test";

let passed = 0;
let failed = 0;

function assert(desc: string, cond: boolean) {
  if (cond) {
    console.log(`  [PASS] ${desc}`);
    passed++;
  } else {
    console.error(`  [FAIL] ${desc}`);
    failed++;
  }
}

interface StoredToken {
  id: string;
  userId: string;
  tokenHash: string;
  expires: Date;
  used: boolean;
}

async function runTests() {
  console.log("=================================================================");
  console.log(" TradeGin — Password Recovery Security & Token Lifecycle Suite");
  console.log("=================================================================\n");

  const origUserFindUnique = prisma.user.findUnique;
  const origUserUpdate = prisma.user.update;
  const origTokenFindUnique = prisma.passwordResetToken.findUnique;
  const origTokenCreate = prisma.passwordResetToken.create;
  const origTokenUpdate = prisma.passwordResetToken.update;
  const origTokenUpdateMany = prisma.passwordResetToken.updateMany;
  const origAuditCreate = prisma.auditLog.create;
  const origTx = prisma.$transaction;
  const origFetch = global.fetch;

  const tokens: StoredToken[] = [];
  let currentPasswordHash = await bcrypt.hash("OldPass123", 10);
  const auditActions: string[] = [];
  let resendShouldFail = false;

  try {
    (prisma.user.findUnique as unknown) = async (args: { where: { email?: string; id?: string } }) => {
      if (args.where.email === "trader@example.com") {
        return {
          id: "user_pw_1",
          email: "trader@example.com",
          name: "Test Trader",
          passwordHash: currentPasswordHash,
        };
      }
      return null;
    };

    (prisma.passwordResetToken.findUnique as unknown) = async (args: {
      where: { tokenHash: string };
    }) => {
      return tokens.find((t) => t.tokenHash === args.where.tokenHash) || null;
    };

    (prisma.passwordResetToken.update as unknown) = async (args: {
      where: { id: string };
      data: { used: boolean };
    }) => {
      const row = tokens.find((t) => t.id === args.where.id);
      if (row) row.used = args.data.used;
      return row;
    };

    (prisma.auditLog.create as unknown) = async (args: { data: { action: string } }) => {
      auditActions.push(args.data.action);
      return {};
    };

    (prisma.$transaction as unknown) = async (fn: (tx: unknown) => Promise<unknown>) => {
      const tx = {
        passwordResetToken: {
          updateMany: async (args: {
            where: { id?: string; userId?: string; used?: boolean; expires?: { gt: Date } };
            data: { used: boolean };
          }) => {
            let count = 0;
            for (const t of tokens) {
              if (args.where.id && t.id !== args.where.id) continue;
              if (args.where.userId && t.userId !== args.where.userId) continue;
              if (args.where.used !== undefined && t.used !== args.where.used) continue;
              if (args.where.expires?.gt && t.expires.getTime() <= args.where.expires.gt.getTime()) continue;
              t.used = args.data.used;
              count++;
            }
            return { count };
          },
          create: async (args: {
            data: { userId: string; tokenHash: string; expires: Date; used: boolean };
          }) => {
            const row: StoredToken = {
              id: `prt_${tokens.length + 1}`,
              userId: args.data.userId,
              tokenHash: args.data.tokenHash,
              expires: args.data.expires,
              used: args.data.used,
            };
            tokens.push(row);
            return row;
          },
        },
        user: {
          update: async (args: { where: { id: string }; data: { passwordHash: string } }) => {
            if (args.where.id === "user_pw_1") {
              currentPasswordHash = args.data.passwordHash;
            }
            return {};
          },
        },
        auditLog: {
          create: async (args: { data: { action: string } }) => {
            auditActions.push(args.data.action);
            return {};
          },
        },
      };
      return fn(tx);
    };

    let lastSentHtml = "";
    // Mock Resend API transport via global.fetch
    global.fetch = (async (_url: unknown, init?: RequestInit) => {
      if (resendShouldFail) {
        return new Response(JSON.stringify({ message: "Resend error", name: "validation_error", statusCode: 422 }), {
          status: 422,
          headers: { "content-type": "application/json" },
        });
      }
      const parsedBody = init?.body ? JSON.parse(String(init.body)) : {};
      lastSentHtml = parsedBody.html || "";
      return new Response(JSON.stringify({ id: "email_mock_123" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }) as typeof fetch;

    // 1. Unconfigured Resend fails honestly with 503
    delete process.env.RESEND_API_KEY;
    delete process.env.RESEND_FROM_EMAIL;
    const unconfRes = await forgotPost(
      new NextRequest("http://localhost:3000/api/auth/forgot-password", {
        method: "POST",
        headers: { "x-nf-client-connection-ip": "10.0.0.1" },
        body: JSON.stringify({ email: "trader@example.com" }),
      })
    );
    assert("Unconfigured Resend returns 503 without claiming email sent", unconfRes.status === 503);

    // Configure mock Resend credentials
    process.env.RESEND_API_KEY = "re_test_mock_key_123456789";
    process.env.RESEND_FROM_EMAIL = "noreply@tradegin.in";

    // 2. Non-existent email returns generic 200 (enumeration protection)
    const unknownRes = await forgotPost(
      new NextRequest("http://localhost:3000/api/auth/forgot-password", {
        method: "POST",
        headers: { "x-nf-client-connection-ip": "10.0.0.2" },
        body: JSON.stringify({ email: "nobody@example.com" }),
      })
    );
    assert("Unknown email returns generic 200 OK", unknownRes.status === 200);
    assert("Unknown email creates zero tokens", tokens.length === 0);

    // 3. Resend delivery failure invalidates token and returns 502
    resendShouldFail = true;
    const failEmailRes = await forgotPost(
      new NextRequest("http://localhost:3000/api/auth/forgot-password", {
        method: "POST",
        headers: { "x-nf-client-connection-ip": "10.0.0.3" },
        body: JSON.stringify({ email: "trader@example.com" }),
      })
    );
    assert("Email provider failure returns 502", failEmailRes.status === 502);
    assert("Token created before failed send is marked used", tokens.length === 1 && tokens[0].used === true);

    // 4. Successful forgot-password request issues hashed token and invalidates prior tokens
    resendShouldFail = false;
    const okReqRes = await forgotPost(
      new NextRequest("http://localhost:3000/api/auth/forgot-password", {
        method: "POST",
        headers: { "x-nf-client-connection-ip": "10.0.0.4" },
        body: JSON.stringify({ email: "trader@example.com" }),
      })
    );
    assert("Valid forgot-password returns 200", okReqRes.status === 200);
    assert("Reset link uses configured NEXTAUTH_URL", lastSentHtml.includes("https://staging--tradegin.netlify.app/reset-password?token="));

    const tokenMatch = lastSentHtml.match(/token=([a-f0-9]+)/);
    const rawToken = tokenMatch ? tokenMatch[1] : "";
    const expectedHash = crypto.createHash("sha256").update(rawToken).digest("hex");
    assert("Raw token length >= 64 hex chars", rawToken.length === 64);
    assert("DB stores ONLY SHA-256 tokenHash, not raw token", tokens[1].tokenHash === expectedHash && !tokens[1].tokenHash.includes(rawToken));

    // Issue a second token to verify first active token gets invalidated
    const okReqRes2 = await forgotPost(
      new NextRequest("http://localhost:3000/api/auth/forgot-password", {
        method: "POST",
        headers: { "x-nf-client-connection-ip": "10.0.0.5" },
        body: JSON.stringify({ email: "trader@example.com" }),
      })
    );
    assert("Second forgot-password request succeeds", okReqRes2.status === 200);
    assert("Previous unused token invalidated on new request", tokens[1].used === true && tokens[2].used === false);

    const tokenMatch2 = lastSentHtml.match(/token=([a-f0-9]+)/);
    const activeToken = tokenMatch2 ? tokenMatch2[1] : "";

    // 5. GET validation on valid vs invalid token
    const checkValidRes = await resetGet(
      new NextRequest(`http://localhost:3000/api/auth/reset-password?token=${activeToken}`, {
        headers: { "x-nf-client-connection-ip": "10.0.0.6" },
      })
    );
    const checkValidBody = await checkValidRes.json();
    assert("GET validates active token as valid: true", checkValidRes.status === 200 && checkValidBody.valid === true);

    const checkInvalidRes = await resetGet(
      new NextRequest(`http://localhost:3000/api/auth/reset-password?token=${"f".repeat(64)}`, {
        headers: { "x-nf-client-connection-ip": "10.0.0.7" },
      })
    );
    assert("GET rejects unknown token with 400", checkInvalidRes.status === 400);

    // 6. Concurrent reset submissions allow strictly 1 success (single-use atomic claim)
    const [r1, r2] = await Promise.all([
      resetPost(
        new NextRequest("http://localhost:3000/api/auth/reset-password", {
          method: "POST",
          headers: { "x-nf-client-connection-ip": "10.0.0.8" },
          body: JSON.stringify({ token: activeToken, password: "NewStrongPass99" }),
        })
      ),
      resetPost(
        new NextRequest("http://localhost:3000/api/auth/reset-password", {
          method: "POST",
          headers: { "x-nf-client-connection-ip": "10.0.0.9" },
          body: JSON.stringify({ token: activeToken, password: "AnotherStrongPass99" }),
        })
      ),
    ]);

    const statuses = [r1.status, r2.status].sort();
    assert("Concurrent reset allows strictly one 200 and rejects replay with 400", statuses[0] === 200 && statuses[1] === 400);
    const passwordMatches = await bcrypt.compare("NewStrongPass99", currentPasswordHash);
    const otherMatches = await bcrypt.compare("AnotherStrongPass99", currentPasswordHash);
    assert("New password hashed cleanly with bcryptjs (strictly winner applied)", passwordMatches || otherMatches);
    assert("PASSWORD_RESET_COMPLETED audit event recorded", auditActions.includes("PASSWORD_RESET_COMPLETED"));

    // 7. Reused token is rejected
    const reuseRes = await resetPost(
      new NextRequest("http://localhost:3000/api/auth/reset-password", {
        method: "POST",
        headers: { "x-nf-client-connection-ip": "10.0.0.10" },
        body: JSON.stringify({ token: activeToken, password: "ThirdPass99" }),
      })
    );
    assert("Reused token rejected with 400", reuseRes.status === 400);

    // 8. Expired token is rejected
    const expiredRaw = crypto.randomBytes(32).toString("hex");
    tokens.push({
      id: "prt_expired",
      userId: "user_pw_1",
      tokenHash: crypto.createHash("sha256").update(expiredRaw).digest("hex"),
      expires: new Date(Date.now() - 60_000),
      used: false,
    });
    const expiredRes = await resetPost(
      new NextRequest("http://localhost:3000/api/auth/reset-password", {
        method: "POST",
        headers: { "x-nf-client-connection-ip": "10.0.0.11" },
        body: JSON.stringify({ token: expiredRaw, password: "ValidNewPass88" }),
      })
    );
    assert("Expired token rejected with 400", expiredRes.status === 400);
  } finally {
    prisma.user.findUnique = origUserFindUnique;
    prisma.user.update = origUserUpdate;
    prisma.passwordResetToken.findUnique = origTokenFindUnique;
    prisma.passwordResetToken.create = origTokenCreate;
    prisma.passwordResetToken.update = origTokenUpdate;
    prisma.passwordResetToken.updateMany = origTokenUpdateMany;
    prisma.auditLog.create = origAuditCreate;
    prisma.$transaction = origTx;
    global.fetch = origFetch;
  }

  console.log(`\n=================================================================`);
  console.log(` Password Reset Suite: ${passed} PASSED, ${failed} FAILED`);
  console.log(`=================================================================`);
  process.exit(failed > 0 ? 1 : 0);
}

runTests().catch((err) => {
  console.error("Test suite fatal error:", err);
  process.exit(1);
});

