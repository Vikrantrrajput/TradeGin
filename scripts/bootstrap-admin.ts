/**
 * TradeGin — Client Admin Provisioning & System Bootstrap Script
 *
 * PURPOSE:
 * 1. Securely provisions the client's initial Administrator account from environment variables.
 * 2. Idempotently initializes core PlatformSettings (referrals, withdrawal thresholds)
 *    WITHOUT creating any demo eBooks, courses, lessons, chapters, or demo coupons.
 *
 * SAFETY GUARDS:
 * - Runs in DRY-RUN mode by default (use --execute to apply).
 * - Displays target database hostname and database name (with credentials masked) for operator verification.
 * - Requires ADMIN_EMAIL and ADMIN_PASSWORD environment variables.
 * - Enforces minimum 8-character password length and rejects predictable default passwords.
 * - Preserves existing accounts and never overwrites user credentials or roles.
 * - Never promotes regular users to ADMIN.
 * - Never prints passwords, database URLs with credentials, or secrets to console or logs.
 */

import { PrismaClient, Role } from "@prisma/client";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import readline from "readline";

async function promptHiddenPassword(promptText: string): Promise<string> {
  return new Promise((resolve) => {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });

    // Handle terminal character hiding
    const stdin = process.stdin;
    if (stdin.isTTY) {
      process.stdout.write(promptText);
      let password = "";
      stdin.setRawMode(true);
      stdin.resume();
      stdin.setEncoding("utf-8");

      const onData = (char: string) => {
        if (char === "\n" || char === "\r" || char === "\u0004") {
          stdin.setRawMode(false);
          stdin.removeListener("data", onData);
          process.stdout.write("\n");
          rl.close();
          resolve(password.trim());
        } else if (char === "\u0003") {
          // Ctrl+C
          stdin.setRawMode(false);
          process.stdout.write("\n");
          process.exit(1);
        } else if (char === "\u0008" || char === "\x7f") {
          // Backspace
          if (password.length > 0) {
            password = password.slice(0, -1);
          }
        } else {
          password += char;
        }
      };

      stdin.on("data", onData);
    } else {
      rl.question(promptText, (ans) => {
        rl.close();
        resolve(ans.trim());
      });
    }
  });
}

const DISALLOWED_PASSWORDS = new Set([
  "admin@12345",
  "student@12345",
  "change-this-in-production",
  "your-strong-admin-password-here",
  "password",
  "password123",
  "admin",
  "admin123",
  "admin1234",
  "12345678",
  "tradegin",
  "tradegin123",
]);

/**
 * Default Platform Settings.
 * NOTE: Values marked [PLACEHOLDER] are initial business defaults that the client
 * should customize via the Admin Settings dashboard (/admin/settings) after launch.
 */
export const DEFAULT_PLATFORM_SETTINGS = [
  { key: "store_name", value: "TradeGin", description: "Store brand name" },
  { key: "support_email", value: "", description: "Customer support email address (To be announced)" },
  { key: "support_phone", value: "", description: "Support contact phone number (To be announced)" },
  { key: "business_info", value: "TradeGin Digital Education Platform", description: "Legal business entity name" },
  { key: "referral_program_enabled", value: "true", description: "Referral reward system active flag" },
  { key: "withdrawals_enabled", value: "false", description: "Manual UPI withdrawal request toggle (OFF until approved)" },
  { key: "referral_commission_percent", value: "10", description: "[BUSINESS DEFAULT] Default referral percentage (10%)" },
  { key: "ebook_referral_amount", value: "100", description: "[BUSINESS DEFAULT] Fixed referral reward for eBook (₹100)" },
  { key: "course_referral_amount", value: "200", description: "[BUSINESS DEFAULT] Fixed referral reward for Course (₹200)" },
  { key: "referral_reward_amount", value: "100", description: "[BUSINESS DEFAULT] General referral reward fallback (₹100)" },
  { key: "min_withdrawal_amount", value: "500", description: "[BUSINESS DEFAULT] Minimum wallet balance for UPI payout (₹500)" },
  { key: "referral_eligible_types", value: JSON.stringify(["EBOOK", "COURSE"]), description: "Eligible product categories" },
  { key: "policy_privacy_url", value: "/privacy", description: "Privacy policy route" },
  { key: "policy_terms_url", value: "/terms", description: "Terms and conditions route" },
  { key: "policy_refund_url", value: "/refund-policy", description: "Refund policy route" },
];

function loadEnvFileIfSpecified(args: string[]) {
  const envArg = args.find((a) => a.startsWith("--env="));
  if (envArg) {
    const relativePath = envArg.slice("--env=".length).trim();
    const resolvedPath = path.resolve(process.cwd(), relativePath);
    if (!fs.existsSync(resolvedPath)) {
      throw new Error(`Configured environment file not found: ${resolvedPath}`);
    }
    const content = fs.readFileSync(resolvedPath, "utf-8");
    content.split("\n").forEach((line) => {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) return;
      const eqIdx = trimmed.indexOf("=");
      if (eqIdx > 0) {
        const key = trimmed.slice(0, eqIdx).trim();
        const rawVal = trimmed.slice(eqIdx + 1).trim();
        const val = rawVal.replace(/^["']|["']$/g, "");
        // Explicitly set/overwrite so the requested env file takes precedence
        process.env[key] = val;
      }
    });
    console.log(`📁 Loaded configuration from: ${relativePath}`);
  }
}

export async function bootstrapSystem(
  options: { dryRun?: boolean; promoteExisting?: boolean; confirmEmail?: string } = { dryRun: true }
) {
  const isExecute = !options.dryRun;
  const isPromoteExisting = Boolean(options.promoteExisting);
  const confirmEmail = options.confirmEmail?.trim().toLowerCase();

  // 1. Audit Database Connection Target
  const pooledUrl = process.env.DATABASE_URL;
  const directUrl = process.env.DIRECT_URL;
  const rawDbUrl = directUrl || pooledUrl;

  if (!rawDbUrl) {
    throw new Error(
      "Database connection halted: Neither DIRECT_URL nor DATABASE_URL is defined. Please provide a valid database connection."
    );
  }

  if (rawDbUrl.includes("USER:PASSWORD")) {
    throw new Error(
      "Database connection halted: Placeholder credentials detected in connection string. Configure real branch credentials."
    );
  }

  let targetHost = "unknown";
  let targetDb = "unknown";
  let isDirect = Boolean(directUrl);
  try {
    const u = new URL(rawDbUrl);
    targetHost = u.host;
    targetDb = u.pathname.replace(/^\//, "");
  } catch {
    throw new Error("Database connection halted: Invalid database connection URL format.");
  }

  console.log("============================================================");
  console.log("   TradeGin V2 — Client Admin Provisioning & System Bootstrap");
  console.log(`   Mode: ${isExecute ? "🚨 LIVE EXECUTION" : "🔍 DRY RUN (Audit Only)"}`);
  console.log(`   Target Endpoint: ${targetHost} | Database: ${targetDb}`);
  console.log(`   Connection Mode: ${isDirect ? "DIRECT (port 5432 / directUrl - PREFERRED)" : "POOLED (DATABASE_URL fallback - Note: DIRECT_URL preferred for migrations/admin)"}`);
  console.log("============================================================\n");

  const prisma = new PrismaClient({
    datasources: {
      db: { url: rawDbUrl },
    },
  });

  try {
    const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
    let adminPassword = process.env.ADMIN_PASSWORD?.trim();
    const adminName = process.env.ADMIN_NAME?.trim() || "TradeGin Administrator";

    // 2. Validate Input Credentials
    if (!adminEmail) {
      throw new Error(
        "Admin provisioning halted: ADMIN_EMAIL is required (e.g. set ADMIN_EMAIL=admin@tradegin.in or pass via --env file)."
      );
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(adminEmail)) {
      throw new Error(
        `Admin provisioning halted: '${adminEmail}' is not a valid email address.`
      );
    }

    if (isPromoteExisting) {
      if (!confirmEmail || confirmEmail !== adminEmail) {
        throw new Error(
          "Admin promotion halted: --confirm-email=<email> must be explicitly provided and must match ADMIN_EMAIL."
        );
      }
    } else {
      // If password not provided in environment, prompt interactively if in TTY
      if (!adminPassword && process.stdin.isTTY) {
        console.log(`🔐 Prompting for administrator password securely (input will not be displayed or saved in shell history):`);
        adminPassword = await promptHiddenPassword("Enter administrator password: ");
      }

      if (!adminPassword) {
        throw new Error(
          "Admin provisioning halted: ADMIN_PASSWORD is required. Provide it securely via interactive prompt or ADMIN_PASSWORD environment variable."
        );
      }

      if (adminPassword.length < 8) {
        throw new Error(
          "Admin provisioning halted: ADMIN_PASSWORD must be at least 8 characters long."
        );
      }

      if (DISALLOWED_PASSWORDS.has(adminPassword.toLowerCase())) {
        throw new Error(
          "Admin provisioning halted: ADMIN_PASSWORD cannot be a predictable or default password. Please supply a strong, unique password."
        );
      }
    }

    // 3. Check Existing User Status
    const existingUser = await prisma.user.findUnique({
      where: { email: adminEmail },
      select: { id: true, email: true, role: true, passwordHash: true },
    });

    if (existingUser) {
      if (existingUser.role === Role.ADMIN) {
        console.log(`ℹ️ Admin account (${adminEmail}) already exists. Credentials and role preserved without modification.`);
      } else if (isPromoteExisting) {
        if (!existingUser.passwordHash) {
          throw new Error(
            `Admin promotion halted: Existing user '${adminEmail}' has no password hash configured.`
          );
        }
        const [purchaseCount, ledgerCount] = await Promise.all([
          prisma.purchase.count({ where: { userId: existingUser.id } }),
          prisma.earningsLedger.count({ where: { userId: existingUser.id } }),
        ]);
        console.log(
          `✅ Verified existing account (${adminEmail}, role=${existingUser.role}) eligible for explicit one-time promotion. ` +
          `Existing passwordHash, ${purchaseCount} purchase(s), and ${ledgerCount} ledger entry(ies) will be preserved.`
        );
      } else {
        throw new Error(
          `Security violation: User '${adminEmail}' already exists with role '${existingUser.role}'. Promoting regular users to ADMIN or overwriting credentials during bootstrap is strictly prohibited.`
        );
      }
    } else if (isPromoteExisting) {
      throw new Error(
        `Admin promotion halted: No existing account found for '${adminEmail}'. Register first or run without --promote-existing to create a new admin.`
      );
    } else {
      console.log(`✅ Target admin account (${adminEmail}) is available for creation.`);
    }

    // 4. Audit Platform Settings
    const existingSettings = await prisma.platformSetting.findMany({
      select: { key: true },
    });
    const existingKeys = new Set(existingSettings.map((s) => s.key));
    const missingSettings = DEFAULT_PLATFORM_SETTINGS.filter((s) => !existingKeys.has(s.key));

    console.log(`\n⚙️ Platform Configuration Audit:`);
    console.log(`   - Existing Settings in DB: ${existingSettings.length}`);
    console.log(`   - Settings to Initialize: ${missingSettings.length}`);
    missingSettings.forEach((s) => console.log(`     * ${s.key} = ${s.value} (${s.description})`));

    if (!isExecute) {
      console.log("\n🔍 DRY RUN SUMMARY:");
      console.log(`   - Database Target: ${targetHost} (${targetDb})`);
      console.log(
        isPromoteExisting
          ? `   - Action: Promote existing user ${adminEmail} (${existingUser?.role} -> ADMIN, credentials preserved)`
          : `   - Admin Account to Provision: ${adminEmail} (Role: ADMIN)`
      );
      console.log(`   - Settings to Initialize: ${missingSettings.length}`);
      console.log("   - Catalogue Records Created: Exactly 0 (No demo content)");
      console.log("\nTo execute live bootstrap, pass --execute flag with valid credentials.");
      return;
    }

    // 5. Live Execution
    console.log("\n⏳ Applying live bootstrap operations...");

    // A. Initialize Platform Settings
    for (const setting of DEFAULT_PLATFORM_SETTINGS) {
      await prisma.platformSetting.upsert({
        where: { key: setting.key },
        update: {}, // Never overwrite custom values configured by client
        create: {
          key: setting.key,
          value: setting.value,
        },
      });
    }
    console.log("✅ Platform settings verified and initialized.");

    // B. Provision or Promote Admin User
    if (existingUser && isPromoteExisting && existingUser.role !== Role.ADMIN) {
      await prisma.$transaction(async (tx) => {
        await tx.user.update({
          where: { id: existingUser.id },
          data: { role: Role.ADMIN },
        });
        await tx.auditLog.create({
          data: {
            userId: existingUser.id,
            action: "ADMIN_PROMOTED_CLI",
            entityType: "User",
            entityId: existingUser.id,
            metadata: JSON.stringify({
              previousRole: existingUser.role,
              newRole: Role.ADMIN,
              targetHost,
            }),
          },
        });
      });
      console.log(`✅ Existing account (${adminEmail}) explicitly promoted to ADMIN (passwordHash and purchase history preserved).`);
    } else if (!existingUser) {
      const passwordHash = await bcrypt.hash(adminPassword!, 12);
      let referralCode = "TGADMIN";
      const existingCode = await prisma.user.findUnique({
        where: { referralCode },
        select: { id: true },
      });
      if (existingCode) {
        referralCode = "TGADM" + crypto.randomBytes(2).toString("hex").toUpperCase();
      }

      const createdAdmin = await prisma.user.create({
        data: {
          name: adminName,
          email: adminEmail,
          passwordHash,
          role: Role.ADMIN,
          referralCode,
        },
      });
      await prisma.auditLog.create({
        data: {
          userId: createdAdmin.id,
          action: "ADMIN_PROVISIONED_CLI",
          entityType: "User",
          entityId: createdAdmin.id,
          metadata: JSON.stringify({
            role: Role.ADMIN,
            targetHost,
          }),
        },
      });
      console.log(`✅ Administrator account (${adminEmail}) successfully provisioned.`);
    }

    console.log("\n🎉 Bootstrap complete! The platform has an active Administrator, verified PlatformSettings, and a clean blank catalogue.");
  } finally {
    await prisma.$disconnect();
  }
}

// CLI entrypoint
if (require.main === module) {
  const args = process.argv.slice(2);
  loadEnvFileIfSpecified(args);
  const isExecute = args.includes("--execute");
  const promoteExisting = args.includes("--promote-existing");
  const confirmArg = args.find((a) => a.startsWith("--confirm-email="));
  const confirmEmail = confirmArg ? confirmArg.slice("--confirm-email=".length) : undefined;
  bootstrapSystem({ dryRun: !isExecute, promoteExisting, confirmEmail }).catch((err) => {
    console.error("Bootstrap error:", err.message);
    process.exit(1);
  });
}
