import { PrismaClient, Role, ProductType, DiscountType } from "@prisma/client";
import bcrypt from "bcryptjs";
import crypto from "crypto";

const prisma = new PrismaClient();

// List of predictable / weak passwords forbidden for admin accounts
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
 * Validates and provisions the system administrator safely and idempotently.
 *
 * Requirements enforced:
 * - Never overwrites an existing user's password, role, purchases, or financial records.
 * - If an admin account already exists, preserves it without modification.
 * - If admin provisioning requires credentials, reads them from environment variables and fails clearly if missing.
 * - Never creates a predictable default password.
 * - Never promotes an arbitrary first registered user or regular user to ADMIN.
 * - Never logs or prints passwords/secrets.
 */
async function provisionAdmin(client: PrismaClient) {
  console.log("🛡️ Checking admin account status...");

  const configuredEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const adminEmail = configuredEmail || "admin@tradegin.in";

  // 1. Check if a user with target email already exists in the database
  const existingUserByEmail = await client.user.findUnique({
    where: { email: adminEmail },
    select: {
      id: true,
      email: true,
      role: true,
    },
  });

  if (existingUserByEmail) {
    if (existingUserByEmail.role === Role.ADMIN) {
      console.log(
        `ℹ️ Admin account (${adminEmail}) already exists. Preserving existing admin user and credentials.`
      );
      return;
    } else {
      // Existing user with this email is not an ADMIN.
      // Strict safeguard: Never overwrite user credentials or promote regular users to ADMIN.
      throw new Error(
        `Admin provisioning halted: A user with email '${adminEmail}' already exists with role '${existingUserByEmail.role}'. Overwriting existing user passwords, roles, or promoting regular users to ADMIN during seeding is strictly prohibited.`
      );
    }
  }

  // 2. If ADMIN_EMAIL was not explicitly customized, check if another admin already exists
  if (!configuredEmail) {
    const existingAdmin = await client.user.findFirst({
      where: { role: Role.ADMIN },
      select: { id: true, email: true },
    });

    if (existingAdmin) {
      console.log(
        `ℹ️ An existing admin account was found (${existingAdmin.email}). Preserving existing admin.`
      );
      return;
    }
  }

  // 3. Admin provisioning requires credentials from environment variables
  const adminPassword = process.env.ADMIN_PASSWORD?.trim();

  if (!adminPassword) {
    throw new Error(
      "Admin provisioning failed: ADMIN_PASSWORD environment variable is required to create an initial admin account. Set ADMIN_PASSWORD before running the seed script."
    );
  }

  if (adminPassword.length < 8) {
    throw new Error(
      "Admin provisioning failed: ADMIN_PASSWORD must be at least 8 characters long."
    );
  }

  if (DISALLOWED_PASSWORDS.has(adminPassword.toLowerCase())) {
    throw new Error(
      "Admin provisioning failed: ADMIN_PASSWORD cannot be a predictable or default password. Please configure a strong, unique password."
    );
  }

  // Hash password with bcrypt cost factor 12
  const adminPasswordHash = await bcrypt.hash(adminPassword, 12);

  // Ensure unique referral code
  let referralCode = "TGADMIN";
  const existingCode = await client.user.findUnique({
    where: { referralCode },
    select: { id: true },
  });
  if (existingCode) {
    referralCode = "TGADM" + crypto.randomBytes(2).toString("hex").toUpperCase();
  }

  const adminName = process.env.ADMIN_NAME?.trim() || "TradeGin Administrator";

  await client.user.create({
    data: {
      name: adminName,
      email: adminEmail,
      passwordHash: adminPasswordHash,
      role: Role.ADMIN,
      referralCode,
    },
  });

  // Never log passwords or secrets!
  console.log(`✅ Admin account (${adminEmail}) successfully provisioned.`);
}

async function main() {
  console.log("🌱 Starting TradeGin V2 Safe Database Seed...");

  // Safeguard against accidental execution in production environments
  const isProduction =
    process.env.NODE_ENV === "production" ||
    process.env.VERCEL_ENV === "production" ||
    process.env.RAILWAY_ENVIRONMENT === "production" ||
    process.env.APP_ENV === "production";

  if (isProduction) {
    const allowProdSeed =
      process.env.ALLOW_PRODUCTION_SEED === "true" ||
      process.env.CONFIRM_PRODUCTION_SEED === "true";

    if (!allowProdSeed) {
      console.error(
        "🛑 BLOCKED: Database seeding is disabled in production environment to prevent accidental modification."
      );
      console.error(
        "To intentionally run this safe, idempotent seed script in production, you must explicitly set ALLOW_PRODUCTION_SEED=true."
      );
      process.exit(1);
    }
  }

  // 1. Ensure Platform Settings exist (Idempotent upsert, preserves existing custom values)
  console.log("⚙️ Ensuring default platform settings exist...");
  const defaultSettings = [
    { key: "ebook_referral_amount", value: "100" },
    { key: "course_referral_amount", value: "200" },
    { key: "referral_reward_amount", value: "100" },
    { key: "min_withdrawal_amount", value: "500" },
    { key: "referral_eligible_types", value: JSON.stringify(["EBOOK", "COURSE"]) },
  ];

  for (const setting of defaultSettings) {
    await prisma.platformSetting.upsert({
      where: { key: setting.key },
      update: {}, // Preserve existing customized settings if already present in database
      create: setting,
    });
  }

  // 2. Safe & Idempotent Admin Provisioning
  await provisionAdmin(prisma);

  // 3. Ensure Categories exist (Idempotent upsert)
  console.log("📁 Ensuring default categories exist...");
  const categoriesData = [
    { name: "Price Action", slug: "price-action", type: ProductType.EBOOK },
    { name: "Options Trading", slug: "options-trading", type: ProductType.EBOOK },
    { name: "Technical Analysis", slug: "technical-analysis", type: ProductType.COURSE },
    { name: "Psychology", slug: "psychology", type: ProductType.EBOOK },
  ];

  const categoryMap = new Map<string, string>();
  for (const cat of categoriesData) {
    const category = await prisma.category.upsert({
      where: { slug: cat.slug },
      update: { name: cat.name, type: cat.type },
      create: cat,
    });
    categoryMap.set(cat.slug, category.id);
  }

  // 4. Ensure eBooks exist (Idempotent upsert)
  console.log("📚 Ensuring default eBooks exist...");
  const catPriceActionId = categoryMap.get("price-action");
  const catOptionsId = categoryMap.get("options-trading");

  const ebook1Data = {
    id: "eb-1",
    title: "Mastering Price Action Trading in Indian Markets",
    slug: "mastering-price-action-trading",
    shortDescription:
      "Understand pure chart patterns, liquidity sweeps, institutional order blocks, and key breakout strategies for Nifty and Bank Nifty.",
    description:
      "This comprehensive trading guide unpacks the exact mechanics behind price movements in Indian index and equity markets. Rather than relying on confusing indicators, you'll learn how to interpret the raw interaction between buyers and sellers, identify institutional footprint footprints, and execute high-risk-to-reward setups with supreme confidence.",
    price: 499,
    active: true,
    featured: true,
    categoryId: catPriceActionId,
    whatYouWillLearn: [
      "Master institutional order blocks, fair value gaps, and liquidity sweeps in Nifty/Bank Nifty",
      "Differentiate high-probability breakout trades from retail bull/bear traps",
      "Formulate precise trade entry triggers using multi-timeframe top-down analysis",
      "Calculate dynamic stop losses based on Average True Range and market structure",
    ],
  };

  const ebook1 = await prisma.ebook.upsert({
    where: { id: ebook1Data.id },
    update: {
      title: ebook1Data.title,
      slug: ebook1Data.slug,
      shortDescription: ebook1Data.shortDescription,
      description: ebook1Data.description,
      price: ebook1Data.price,
      categoryId: ebook1Data.categoryId,
      whatYouWillLearn: ebook1Data.whatYouWillLearn,
    },
    create: ebook1Data,
  });

  const ebook1Chapters = [
    {
      order: 1,
      title: "Foundations of Market Structure & Trend",
      content: "Understanding pure buyer vs seller equilibrium...",
    },
    {
      order: 2,
      title: "Support, Resistance & Liquidity Run Mechanics",
      content: "Why retail support breaks and how smart money sweeps stops...",
    },
    {
      order: 3,
      title: "Institutional Order Blocks & Fair Value Gaps",
      content: "Spotting order block zones on Nifty 15-minute timeframe...",
    },
  ];

  for (const chap of ebook1Chapters) {
    const existingChapter = await prisma.ebookChapter.findFirst({
      where: { ebookId: ebook1.id, order: chap.order },
    });
    if (!existingChapter) {
      await prisma.ebookChapter.create({
        data: {
          ebookId: ebook1.id,
          order: chap.order,
          title: chap.title,
          content: chap.content,
        },
      });
    }
  }

  const ebook2Data = {
    id: "eb-2",
    title: "The Ultimate Guide to Options Greeks & Strategies",
    slug: "options-greeks-strategies",
    shortDescription:
      "Decode Delta, Gamma, Theta, and Vega. Master high-probability non-directional option selling and hedging setups.",
    description:
      "Options trading without understanding the Greeks is like flying blind in a storm. This guide breaks down Delta, Gamma, Theta, and Vega into intuitive, actionable concepts tailored for Indian expiry trading.",
    price: 699,
    active: true,
    featured: true,
    categoryId: catOptionsId,
    whatYouWillLearn: [
      "Master Option Greeks: Delta, Gamma, Theta, Vega and their impact on option premium",
      "Execute high-probability Iron Condors, Strangles, and Directional Ratio Spreads",
      "Implement fire-fighting adjustments for options when markets make sudden gaps",
    ],
  };

  await prisma.ebook.upsert({
    where: { id: ebook2Data.id },
    update: {
      title: ebook2Data.title,
      slug: ebook2Data.slug,
      shortDescription: ebook2Data.shortDescription,
      description: ebook2Data.description,
      price: ebook2Data.price,
      categoryId: ebook2Data.categoryId,
      whatYouWillLearn: ebook2Data.whatYouWillLearn,
    },
    create: ebook2Data,
  });

  // 5. Ensure Courses exist (Idempotent upsert)
  console.log("🎓 Ensuring default courses exist...");
  const catTechnicalId = categoryMap.get("technical-analysis");

  const course1Data = {
    id: "cs-1",
    title: "Complete Stock Market & Price Action Masterclass",
    slug: "complete-stock-market-masterclass",
    shortDescription:
      "From basic candlestick analysis to advanced multi-timeframe swing trading. Step-by-step video curriculum with live market chart breakdowns.",
    description:
      "A master-level curriculum engineered for ambitious traders wanting to build a reproducible, high-expectancy edge in Indian markets. Transition from basic price dynamics to multi-timeframe liquidity sweeps.",
    price: 2499,
    active: true,
    featured: true,
    categoryId: catTechnicalId,
  };

  const course1 = await prisma.course.upsert({
    where: { id: course1Data.id },
    update: {
      title: course1Data.title,
      slug: course1Data.slug,
      shortDescription: course1Data.shortDescription,
      description: course1Data.description,
      price: course1Data.price,
      categoryId: course1Data.categoryId,
    },
    create: course1Data,
  });

  const course1Lessons = [
    {
      lessonOrder: 1,
      title: "Market Structure & Auction Theory Foundations",
      duration: "18:45",
      isFree: true,
      videoUrl: "https://www.youtube-nocookie.com/embed/kY1yq9UaD0I",
    },
    {
      lessonOrder: 2,
      title: "Anatomy of Price Delivery: Bids, Asks & Slippage",
      duration: "24:10",
      isFree: true,
      videoUrl: "https://www.youtube-nocookie.com/embed/kY1yq9UaD0I",
    },
    {
      lessonOrder: 3,
      title: "Candlestick Geometry: Wicks vs Real Bodies",
      duration: "22:15",
      isFree: false,
      videoUrl: "https://www.youtube-nocookie.com/embed/kY1yq9UaD0I",
    },
  ];

  for (const lesson of course1Lessons) {
    const existingLesson = await prisma.courseLesson.findFirst({
      where: { courseId: course1.id, lessonOrder: lesson.lessonOrder },
    });
    if (!existingLesson) {
      await prisma.courseLesson.create({
        data: {
          courseId: course1.id,
          lessonOrder: lesson.lessonOrder,
          title: lesson.title,
          duration: lesson.duration,
          isFree: lesson.isFree,
          videoUrl: lesson.videoUrl,
        },
      });
    }
  }

  // 6. Ensure Coupons exist (Idempotent upsert)
  console.log("🏷️ Ensuring default coupons exist...");
  const couponsData = [
    {
      code: "TRADE100",
      discountType: DiscountType.FIXED,
      discountValue: 100,
      active: true,
      usageLimit: 500,
      minOrderValue: 400,
    },
    {
      code: "TRADE200",
      discountType: DiscountType.FIXED,
      discountValue: 200,
      active: true,
      usageLimit: 200,
      minOrderValue: 2000,
    },
    {
      code: "FESTIVE25",
      discountType: DiscountType.PERCENTAGE,
      discountValue: 25,
      active: true,
      usageLimit: 100,
      minOrderValue: 500,
    },
  ];

  for (const coupon of couponsData) {
    await prisma.coupon.upsert({
      where: { code: coupon.code },
      update: {}, // Preserve active status, usage limit, and usage counts if already modified
      create: coupon,
    });
  }

  console.log("✅ Database seed completed safely and idempotently.");
}

main()
  .catch((e) => {
    console.error("❌ Seed Error:", e instanceof Error ? e.message : e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
