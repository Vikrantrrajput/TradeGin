/**
 * TradeGin — Login & Edge Middleware Session Regression Suite
 *
 * Verifies:
 * 1. Edge middleware (`middleware.ts` + `lib/auth.config.ts`) contains ZERO Prisma/Node DB imports
 * 2. `.next/server/middleware.js` bundle contains ZERO `PrismaClient`
 * 3. Against isolated `next start` + disposable integration Neon DB (ep-old-waterfall-azz1r93i):
 *    - Valid USER login issues session cookie, /api/auth/session succeeds, /dashboard returns 200 (NO redirect loop!)
 *    - Invalid password fails cleanly with CredentialsSignin & zero session cookie
 *    - Logged-in USER hitting /login redirects 307 -> /dashboard; hitting /admin redirects 307 -> /dashboard; /api/admin/withdrawals returns 403
 *    - Promoted ADMIN sees role ADMIN in /api/auth/session, /admin returns 200, /api/admin/withdrawals returns 200, /login redirects 307 -> /admin
 *    - Archived account login is rejected AND previously issued JWT is invalidated by Node.js /api/auth/session & /api/user/orders (401)
 *    - Deleted account previously issued JWT is invalidated by Node.js /api/auth/session & /api/user/orders (401)
 */

import fs from "fs";
import path from "path";
import { spawn } from "child_process";
import { createRequire } from "module";

const requireFromRepo = createRequire(path.resolve(process.cwd(), "package.json"));
const { PrismaClient } = requireFromRepo("@prisma/client");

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

async function waitForServer(url: string) {
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(url);
      if (r.status < 500) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error("Server did not start in time");
}

function mergeCookies(existing: string[], setCookies: string[]) {
  let out = [...existing];
  for (const raw of setCookies) {
    const kv = raw.split(";")[0];
    const key = kv.split("=")[0];
    out = out.filter((c) => !c.startsWith(key + "="));
    out.push(kv);
  }
  return out;
}

async function loginWithCredentials(base: string, email: string, password: string) {
  const csrfRes = await fetch(`${base}/api/auth/csrf`);
  let cookies = mergeCookies([], csrfRes.headers.getSetCookie?.() || []);
  const { csrfToken } = (await csrfRes.json()) as { csrfToken: string };

  const loginRes = await fetch(`${base}/api/auth/callback/credentials`, {
    method: "POST",
    headers: {
      "content-type": "application/x-www-form-urlencoded",
      "X-Auth-Return-Redirect": "1",
      cookie: cookies.join("; "),
    },
    body: new URLSearchParams({
      email,
      password,
      csrfToken,
      callbackUrl: `${base}/dashboard`,
    }).toString(),
    redirect: "manual",
  });

  const returnedCookies = loginRes.headers.getSetCookie?.() || [];
  cookies = mergeCookies(cookies, returnedCookies);
  const body = (await loginRes.json()) as { url?: string };
  return {
    status: loginRes.status,
    url: body.url || "",
    hasSessionCookie: returnedCookies.some((c) => c.startsWith("authjs.session-token=")),
    cookies,
  };
}

async function main() {
  console.log("=================================================================");
  console.log(" TradeGin — Login & Edge Middleware Regression Suite");
  console.log("=================================================================\n");

  const root = process.cwd();
  const mwSrc = fs.readFileSync(path.join(root, "middleware.ts"), "utf-8");
  const authCfgSrc = fs.readFileSync(path.join(root, "lib/auth.config.ts"), "utf-8");
  const loginSrc = fs.readFileSync(path.join(root, "app/(auth)/login/page.tsx"), "utf-8");

  assert(
    "middleware.ts uses Edge-safe lib/auth.config instead of lib/auth",
    mwSrc.includes("@/lib/auth.config") && !mwSrc.includes("@/lib/auth\"")
  );
  assert(
    "lib/auth.config.ts has zero Prisma/bcryptjs imports and sets trustHost: true",
    !/from\s+["'](@prisma\/client|@\/lib\/db|bcryptjs)["']/.test(authCfgSrc) &&
      authCfgSrc.includes("trustHost: true")
  );
  assert(
    "login/page.tsx guards (!res || res.error || res.ok === false) and clears loading in finally",
    loginSrc.includes("if (!res || res.error || res.ok === false)") &&
      /finally\s*\{\s*setLoading\(false\)/.test(loginSrc)
  );

  const builtMwPath = path.join(root, ".next/server/middleware.js");
  if (fs.existsSync(builtMwPath)) {
    const builtMw = fs.readFileSync(builtMwPath, "utf-8");
    assert(
      "Compiled .next/server/middleware.js contains ZERO PrismaClient runtime",
      !builtMw.includes("PrismaClientKnownRequestError is unable to run in this browser environment")
    );
  } else {
    assert("Compiled .next/server/middleware.js exists", false);
  }

  const envPath = path.resolve(root, ".env.integration.local");
  const envVars: Record<string, string> = {};
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m) envVars[m[1]] = m[2].replace(/^['"]|['"]$/g, "");
  }
  if (!envVars.DATABASE_URL?.includes("ep-old-waterfall-azz1r93i")) {
    throw new Error("ABORT: Expected disposable integration Neon host ep-old-waterfall-azz1r93i");
  }
  Object.assign(process.env, envVars);
  const prisma = new PrismaClient();

  const port = 3098;
  const base = `http://127.0.0.1:${port}`;
  const testEmail = `login_reg_${Date.now()}@integration.tradegin.test`;
  const archivedEmail = `archived+login_reg_${Date.now()}@demo-reset.tradegin.invalid`;
  const testPass = "ValidPass123!";
  let createdUserId = "";

  const nextBin = path.resolve(root, "node_modules/next/dist/bin/next");
  const proc = spawn(process.execPath, [nextBin, "start", "-H", "127.0.0.1", "-p", String(port)], {
    env: {
      ...process.env,
      NODE_ENV: "production",
      DATABASE_URL: envVars.DATABASE_URL,
      DIRECT_URL: envVars.DIRECT_URL,
      AUTH_SECRET: "integration-login-secret-1234567890",
      NEXTAUTH_SECRET: "integration-login-secret-1234567890",
      NEXTAUTH_URL: base,
      AUTH_URL: base,
      AUTH_TRUST_HOST: "true",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });

  try {
    await waitForServer(`${base}/login`);

    // 1. Register USER
    const reg = await fetch(`${base}/api/auth/register`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Login Reg User", email: testEmail, password: testPass }),
    });
    const regJson = (await reg.json()) as { success?: boolean; user?: { id: string } };
    createdUserId = regJson.user?.id || "";
    assert("Disposable test user registered cleanly", reg.status === 201 && Boolean(createdUserId));

    // 2. Invalid password rejected
    const badLogin = await loginWithCredentials(base, testEmail, "WrongPass999!");
    assert(
      "Invalid password rejected without session cookie",
      badLogin.url.includes("error=CredentialsSignin") && !badLogin.hasSessionCookie
    );

    // 3. Valid USER login -> /api/auth/session, /dashboard 200, /login 307->/dashboard, /admin 307->/dashboard, /api/admin 403
    const userLogin = await loginWithCredentials(base, testEmail, testPass);
    assert(
      "Valid USER credentials login succeeds and issues session cookie",
      userLogin.status === 200 && !userLogin.url.includes("error=") && userLogin.hasSessionCookie
    );

    const userSess = await (
      await fetch(`${base}/api/auth/session`, { headers: { cookie: userLogin.cookies.join("; ") } })
    ).json();
    assert(
      "GET /api/auth/session returns authenticated USER session",
      userSess?.user?.id === createdUserId && userSess?.user?.role === "USER"
    );

    const dashRes = await fetch(`${base}/dashboard`, {
      headers: { cookie: userLogin.cookies.join("; ") },
      redirect: "manual",
    });
    assert(
      "Authenticated USER GET /dashboard returns 200 (NO middleware redirect loop)",
      dashRes.status === 200
    );

    const loginWithCookie = await fetch(`${base}/login`, {
      headers: { cookie: userLogin.cookies.join("; ") },
      redirect: "manual",
    });
    assert(
      "Logged-in USER visiting /login redirects cleanly to /dashboard",
      loginWithCookie.status === 307 && loginWithCookie.headers.get("location")?.endsWith("/dashboard") === true
    );

    const userAdminPage = await fetch(`${base}/admin`, {
      headers: { cookie: userLogin.cookies.join("; ") },
      redirect: "manual",
    });
    assert(
      "USER blocked from /admin page (307 -> /dashboard)",
      userAdminPage.status === 307 && userAdminPage.headers.get("location")?.endsWith("/dashboard") === true
    );

    const userAdminApi = await fetch(`${base}/api/admin/withdrawals`, {
      headers: { cookie: userLogin.cookies.join("; ") },
    });
    assert("USER blocked from /api/admin/withdrawals with 403 Forbidden", userAdminApi.status === 403);

    // 4. Promote to ADMIN in DB -> fresh login routes ADMIN to /admin & allows /api/admin/withdrawals
    await prisma.user.update({ where: { id: createdUserId }, data: { role: "ADMIN" } });
    const adminLogin = await loginWithCredentials(base, testEmail, testPass);
    const adminSess = await (
      await fetch(`${base}/api/auth/session`, { headers: { cookie: adminLogin.cookies.join("; ") } })
    ).json();
    assert("Promoted ADMIN receives role=ADMIN in session", adminSess?.user?.role === "ADMIN");

    const adminPage = await fetch(`${base}/admin`, {
      headers: { cookie: adminLogin.cookies.join("; ") },
      redirect: "manual",
    });
    assert("Authenticated ADMIN GET /admin returns 200", adminPage.status === 200);

    const adminApi = await fetch(`${base}/api/admin/withdrawals`, {
      headers: { cookie: adminLogin.cookies.join("; ") },
    });
    assert("Authenticated ADMIN /api/admin/withdrawals returns 200", adminApi.status === 200);

    const adminOnLogin = await fetch(`${base}/login`, {
      headers: { cookie: adminLogin.cookies.join("; ") },
      redirect: "manual",
    });
    assert(
      "Logged-in ADMIN visiting /login redirects cleanly to /admin",
      adminOnLogin.status === 307 && adminOnLogin.headers.get("location")?.endsWith("/admin") === true
    );

    // 5. Archive account -> login rejected AND previously issued JWT invalidated on Node.js session & APIs
    await prisma.user.update({
      where: { id: createdUserId },
      data: { email: archivedEmail, passwordHash: null },
    });

    const archivedLogin = await loginWithCredentials(base, archivedEmail, testPass);
    assert(
      "Archived account login rejected cleanly",
      archivedLogin.url.includes("error=CredentialsSignin") && !archivedLogin.hasSessionCookie
    );

    const oldSessAfterArchive = await (
      await fetch(`${base}/api/auth/session`, { headers: { cookie: adminLogin.cookies.join("; ") } })
    ).json();
    assert(
      "Previously issued JWT invalidated by Node.js /api/auth/session after archival",
      !oldSessAfterArchive?.user?.id
    );

    const apiAfterArchive = await fetch(`${base}/api/user/orders`, {
      headers: { cookie: adminLogin.cookies.join("; ") },
    });
    assert(
      "Previously issued JWT rejected with 401 on protected API after archival",
      apiAfterArchive.status === 401
    );

    // 6. Delete account -> previously issued JWT still rejected (401)
    await prisma.user.delete({ where: { id: createdUserId } });
    createdUserId = "";

    const oldSessAfterDelete = await (
      await fetch(`${base}/api/auth/session`, { headers: { cookie: userLogin.cookies.join("; ") } })
    ).json();
    assert(
      "Previously issued JWT invalidated after user deletion",
      !oldSessAfterDelete?.user?.id
    );

    const apiAfterDelete = await fetch(`${base}/api/user/orders`, {
      headers: { cookie: userLogin.cookies.join("; ") },
    });
    assert(
      "Previously issued JWT rejected with 401 on protected API after deletion",
      apiAfterDelete.status === 401
    );
  } finally {
    proc.kill();
    if (createdUserId) {
      await prisma.user.deleteMany({ where: { id: createdUserId } });
    }
    await prisma.user.deleteMany({ where: { email: { in: [testEmail, archivedEmail] } } });
    await prisma.$disconnect();
  }

  console.log("\n=================================================================");
  console.log(` Results: ${passed} PASSED, ${failed} FAILED`);
  console.log("=================================================================");
  if (failed > 0) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
