import { PrismaClient, Role, ProductType, DiscountType } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  console.log("🌱 Starting TradeGin V2 Database Seed...");

  // 1. Clean existing records (in order of relations)
  await prisma.auditLog.deleteMany();
  await prisma.notification.deleteMany();
  await prisma.earningsLedger.deleteMany();
  await prisma.withdrawal.deleteMany();
  await prisma.couponUsage.deleteMany();
  await prisma.coupon.deleteMany();
  await prisma.referral.deleteMany();
  await prisma.purchase.deleteMany();
  await prisma.lessonProgress.deleteMany();
  await prisma.courseLesson.deleteMany();
  await prisma.course.deleteMany();
  await prisma.ebookChapter.deleteMany();
  await prisma.ebook.deleteMany();
  await prisma.category.deleteMany();
  await prisma.platformSetting.deleteMany();
  await prisma.session.deleteMany();
  await prisma.account.deleteMany();
  await prisma.passwordResetToken.deleteMany();
  await prisma.user.deleteMany();

  // 2. Create Platform Settings
  await prisma.platformSetting.createMany({
    data: [
      { key: "ebook_referral_amount", value: "100" },
      { key: "course_referral_amount", value: "200" },
      { key: "referral_reward_amount", value: "100" },
      { key: "min_withdrawal_amount", value: "500" },
      { key: "referral_eligible_types", value: JSON.stringify(["EBOOK", "COURSE"]) },
    ],
  });

  // 3. Create Admin & Demo Users
  const adminPasswordHash = await bcrypt.hash("Admin@12345", 12);
  const studentPasswordHash = await bcrypt.hash("Student@12345", 12);

  const admin = await prisma.user.create({
    data: {
      name: "TradeGin Administrator",
      email: "admin@tradegin.in",
      passwordHash: adminPasswordHash,
      role: Role.ADMIN,
      referralCode: "TGADMIN",
    },
  });

  const student = await prisma.user.create({
    data: {
      name: "Aditya Verma",
      email: "student@tradegin.in",
      passwordHash: studentPasswordHash,
      role: Role.USER,
      referralCode: "TGSTUDENT",
    },
  });

  // 4. Create Categories
  const catPriceAction = await prisma.category.create({
    data: { name: "Price Action", slug: "price-action", type: ProductType.EBOOK },
  });
  const catOptions = await prisma.category.create({
    data: { name: "Options Trading", slug: "options-trading", type: ProductType.EBOOK },
  });
  const catTechnical = await prisma.category.create({
    data: { name: "Technical Analysis", slug: "technical-analysis", type: ProductType.COURSE },
  });
  const catPsychology = await prisma.category.create({
    data: { name: "Psychology", slug: "psychology", type: ProductType.EBOOK },
  });

  // 5. Create eBooks
  const ebook1 = await prisma.ebook.create({
    data: {
      id: "eb-1",
      title: "Mastering Price Action Trading in Indian Markets",
      slug: "mastering-price-action-trading",
      shortDescription: "Understand pure chart patterns, liquidity sweeps, institutional order blocks, and key breakout strategies for Nifty and Bank Nifty.",
      description: "This comprehensive trading guide unpacks the exact mechanics behind price movements in Indian index and equity markets. Rather than relying on confusing indicators, you'll learn how to interpret the raw interaction between buyers and sellers, identify institutional footprint footprints, and execute high-risk-to-reward setups with supreme confidence.",
      price: 499,
      active: true,
      featured: true,
      categoryId: catPriceAction.id,
      whatYouWillLearn: [
        "Master institutional order blocks, fair value gaps, and liquidity sweeps in Nifty/Bank Nifty",
        "Differentiate high-probability breakout trades from retail bull/bear traps",
        "Formulate precise trade entry triggers using multi-timeframe top-down analysis",
        "Calculate dynamic stop losses based on Average True Range and market structure",
      ],
      chapters: {
        create: [
          { order: 1, title: "Foundations of Market Structure & Trend", content: "Understanding pure buyer vs seller equilibrium..." },
          { order: 2, title: "Support, Resistance & Liquidity Run Mechanics", content: "Why retail support breaks and how smart money sweeps stops..." },
          { order: 3, title: "Institutional Order Blocks & Fair Value Gaps", content: "Spotting order block zones on Nifty 15-minute timeframe..." },
        ],
      },
    },
  });

  const ebook2 = await prisma.ebook.create({
    data: {
      id: "eb-2",
      title: "The Ultimate Guide to Options Greeks & Strategies",
      slug: "options-greeks-strategies",
      shortDescription: "Decode Delta, Gamma, Theta, and Vega. Master high-probability non-directional option selling and hedging setups.",
      description: "Options trading without understanding the Greeks is like flying blind in a storm. This guide breaks down Delta, Gamma, Theta, and Vega into intuitive, actionable concepts tailored for Indian expiry trading.",
      price: 699,
      active: true,
      featured: true,
      categoryId: catOptions.id,
      whatYouWillLearn: [
        "Master Option Greeks: Delta, Gamma, Theta, Vega and their impact on option premium",
        "Execute high-probability Iron Condors, Strangles, and Directional Ratio Spreads",
        "Implement fire-fighting adjustments for options when markets make sudden gaps",
      ],
    },
  });

  // 6. Create Courses
  const course1 = await prisma.course.create({
    data: {
      id: "cs-1",
      title: "Complete Stock Market & Price Action Masterclass",
      slug: "complete-stock-market-masterclass",
      shortDescription: "From basic candlestick analysis to advanced multi-timeframe swing trading. Step-by-step video curriculum with live market chart breakdowns.",
      description: "A master-level curriculum engineered for ambitious traders wanting to build a reproducible, high-expectancy edge in Indian markets. Transition from basic price dynamics to multi-timeframe liquidity sweeps.",
      price: 2499,
      active: true,
      featured: true,
      categoryId: catTechnical.id,
      lessons: {
        create: [
          { lessonOrder: 1, title: "Market Structure & Auction Theory Foundations", duration: "18:45", isFree: true, videoUrl: "https://www.youtube-nocookie.com/embed/kY1yq9UaD0I" },
          { lessonOrder: 2, title: "Anatomy of Price Delivery: Bids, Asks & Slippage", duration: "24:10", isFree: true, videoUrl: "https://www.youtube-nocookie.com/embed/kY1yq9UaD0I" },
          { lessonOrder: 3, title: "Candlestick Geometry: Wicks vs Real Bodies", duration: "22:15", isFree: false, videoUrl: "https://www.youtube-nocookie.com/embed/kY1yq9UaD0I" },
        ],
      },
    },
  });

  // 7. Create Active Coupons
  await prisma.coupon.createMany({
    data: [
      { code: "TRADE100", discountType: DiscountType.FIXED, discountValue: 100, active: true, usageLimit: 500, minOrderValue: 400 },
      { code: "TRADE200", discountType: DiscountType.FIXED, discountValue: 200, active: true, usageLimit: 200, minOrderValue: 2000 },
      { code: "FESTIVE25", discountType: DiscountType.PERCENTAGE, discountValue: 25, active: true, usageLimit: 100, minOrderValue: 500 },
    ],
  });

  // 8. Demo Seed Purchase for Student
  await prisma.purchase.create({
    data: {
      userId: student.id,
      productId: ebook1.id,
      productType: ProductType.EBOOK,
      originalPrice: 499,
      finalPrice: 499,
      paymentStatus: "PAID",
      stripePaymentId: "seed_pm_1",
    },
  });

  console.log("✅ Database Seed Completed Successfully!");
  console.log("Admin account: admin@tradegin.in (password: Admin@12345)");
  console.log("Student account: student@tradegin.in (password: Student@12345)");
}

main()
  .catch((e) => {
    console.error("❌ Seed Error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
