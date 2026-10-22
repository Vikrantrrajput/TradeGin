import bcrypt from "bcryptjs";

export interface DevUser {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  role: "USER" | "ADMIN";
  referralCode: string;
  referredById?: string | null;
  createdAt: string;
}

export interface DevEbook {
  id: string;
  title: string;
  slug: string;
  shortDescription?: string;
  description?: string;
  price: number;
  category?: string;
  coverImage?: string | null;
  pdfUrl?: string | null;
  pages?: number;
  featured?: boolean;
  active?: boolean;
  whatYouWillLearn?: string[];
  chapters?: any[];
  createdAt?: string;
}

export interface DevCourse {
  id: string;
  title: string;
  slug: string;
  shortDescription?: string;
  description?: string;
  price: number;
  category?: string;
  thumbnail?: string | null;
  previewVideoUrl?: string | null;
  resourcesPdfUrl?: string | null;
  featured?: boolean;
  active?: boolean;
  lessonsCount?: number;
  duration?: string;
  lessons?: any[];
  createdAt?: string;
}

export interface DevPurchase {
  id: string;
  userId: string;
  productId: string;
  productType: "EBOOK" | "COURSE";
  productTitle?: string;
  productSlug?: string;
  originalPrice: number;
  discountAmount: number;
  finalPrice: number;
  couponCode?: string | null;
  paymentStatus: "PENDING" | "PAID" | "FAILED" | "REFUNDED" | "PARTIALLY_REFUNDED";
  stripePaymentId?: string | null;
  stripeSessionId?: string | null;
  razorpayOrderId?: string | null;
  razorpayPaymentId?: string | null;
  razorpaySignature?: string | null;
  refundedAmount?: number;
  refundIds?: string[];
  createdAt: string;
}

interface DevStoreData {
  users: DevUser[];
  ebooks: DevEbook[];
  courses: DevCourse[];
  purchases: DevPurchase[];
}

let inMemoryStore: DevStoreData | null = null;

function getStorePath(): string {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const path = require("path");
    const proc = (globalThis as any).process;
    const cwdFn = proc && proc["cwd"];
    const baseDir = typeof cwdFn === "function" ? cwdFn.call(proc) : ".";
    return path.join(baseDir, ".local-dev-store.json");
  } catch {
    return ".local-dev-store.json";
  }
}

function getInitialData(): DevStoreData {
  return {
    users: [],
    ebooks: [],
    courses: [],
    purchases: [],
  };
}

function readStore(): DevStoreData {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const fs = require("fs");
    const storePath = getStorePath();
    if (fs.existsSync(storePath)) {
      const raw = fs.readFileSync(storePath, "utf-8");
      const parsed = JSON.parse(raw);
      inMemoryStore = {
        users: Array.isArray(parsed.users) ? parsed.users : [],
        ebooks: Array.isArray(parsed.ebooks) ? parsed.ebooks : [],
        courses: Array.isArray(parsed.courses) ? parsed.courses : [],
        purchases: Array.isArray(parsed.purchases) ? parsed.purchases : [],
      };
      return inMemoryStore;
    }
  } catch {
    // Edge runtime or file access skipped
  }

  if (inMemoryStore) return inMemoryStore;
  const initial = getInitialData();
  writeStore(initial);
  inMemoryStore = initial;
  return initial;
}

function writeStore(data: DevStoreData): void {
  inMemoryStore = data;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const fs = require("fs");
    const storePath = getStorePath();
    fs.writeFileSync(storePath, JSON.stringify(data, null, 2), "utf-8");
  } catch {
    // Edge runtime or file write skipped
  }
}

// USER HELPERS
export function getDevUserByEmail(email: string): DevUser | undefined {
  const data = readStore();
  const normalized = email.toLowerCase().trim();
  return data.users.find((u) => u.email.toLowerCase() === normalized);
}

export function getDevUserById(id: string): DevUser | undefined {
  const data = readStore();
  return data.users.find((u) => u.id === id);
}

export function getDevUserByReferralCode(code: string): DevUser | undefined {
  const data = readStore();
  const normalized = code.toUpperCase().trim();
  return data.users.find((u) => u.referralCode.toUpperCase() === normalized);
}

export function createDevUser(userData: {
  name: string;
  email: string;
  passwordHash: string;
  referralCode: string;
  referredById?: string | null;
  role?: "USER" | "ADMIN";
}): DevUser {
  const data = readStore();
  const newUser: DevUser = {
    id: `usr-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    name: userData.name,
    email: userData.email.toLowerCase().trim(),
    passwordHash: userData.passwordHash,
    role: "USER", // Dev store accounts can never hold ADMIN privileges
    referralCode: userData.referralCode,
    referredById: userData.referredById || null,
    createdAt: new Date().toISOString(),
  };

  data.users.push(newUser);
  writeStore(data);
  return newUser;
}

// EBOOK HELPERS
export function getDevEbooks(): DevEbook[] {
  const data = readStore();
  return data.ebooks;
}

export function getDevEbookById(id: string): DevEbook | undefined {
  const data = readStore();
  return data.ebooks.find((e) => e.id === id);
}

export function getDevEbookBySlug(slug: string): DevEbook | undefined {
  const data = readStore();
  return data.ebooks.find((e) => e.slug === slug);
}

export function createDevEbook(ebookData: Partial<DevEbook> & { title: string; price: number }): DevEbook {
  const data = readStore();
  const slug = ebookData.slug || ebookData.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
  const newEbook: DevEbook = {
    id: ebookData.id || `eb-${Date.now()}`,
    title: ebookData.title,
    slug,
    shortDescription: ebookData.shortDescription || "Trading eBook manual",
    description: ebookData.description || ebookData.shortDescription || "",
    price: ebookData.price,
    category: ebookData.category || "Price Action",
    coverImage: ebookData.coverImage || null,
    pdfUrl: ebookData.pdfUrl || null,
    pages: ebookData.pages || 120,
    featured: ebookData.featured || false,
    active: ebookData.active ?? true,
    whatYouWillLearn: ebookData.whatYouWillLearn || [],
    chapters: ebookData.chapters || [],
    createdAt: new Date().toISOString(),
  };

  data.ebooks = [newEbook, ...data.ebooks.filter((e) => e.id !== newEbook.id && e.slug !== newEbook.slug)];
  writeStore(data);
  return newEbook;
}

// COURSE HELPERS
export function getDevCourses(): DevCourse[] {
  const data = readStore();
  return data.courses;
}

export function getDevCourseById(id: string): DevCourse | undefined {
  const data = readStore();
  return data.courses.find((c) => c.id === id);
}

export function getDevCourseBySlug(slug: string): DevCourse | undefined {
  const data = readStore();
  return data.courses.find((c) => c.slug === slug);
}

export function createDevCourse(courseData: Partial<DevCourse> & { title: string; price: number }): DevCourse {
  const data = readStore();
  const slug = courseData.slug || courseData.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
  const newCourse: DevCourse = {
    id: courseData.id || `cs-${Date.now()}`,
    title: courseData.title,
    slug,
    shortDescription: courseData.shortDescription || "Video masterclass",
    description: courseData.description || courseData.shortDescription || "",
    price: courseData.price,
    category: courseData.category || "Technical Analysis",
    thumbnail: courseData.thumbnail || null,
    previewVideoUrl: courseData.previewVideoUrl || null,
    resourcesPdfUrl: courseData.resourcesPdfUrl || null,
    featured: courseData.featured || false,
    active: courseData.active ?? true,
    lessonsCount: courseData.lessonsCount || 12,
    duration: courseData.duration || "8.0 hrs",
    lessons: courseData.lessons || [],
    createdAt: new Date().toISOString(),
  };

  data.courses = [newCourse, ...data.courses.filter((c) => c.id !== newCourse.id && c.slug !== newCourse.slug)];
  writeStore(data);
  return newCourse;
}

// PURCHASE HELPERS
export function getDevPurchases(): DevPurchase[] {
  const data = readStore();
  return data.purchases;
}

export function getDevPurchasesByUserId(userId: string): DevPurchase[] {
  const data = readStore();
  return data.purchases.filter((p) => p.userId === userId && p.paymentStatus === "PAID");
}

export function getDevPurchaseById(id: string): DevPurchase | undefined {
  const data = readStore();
  return data.purchases.find((p) => p.id === id);
}

export function getDevPurchaseByOrderId(orderId: string, userId?: string): DevPurchase | undefined {
  const data = readStore();
  return data.purchases.find((p) => {
    const matchOrder =
      p.razorpayOrderId === orderId ||
      p.stripePaymentId === orderId ||
      p.stripeSessionId === orderId ||
      p.id === orderId;
    if (userId) return matchOrder && p.userId === userId;
    return matchOrder;
  });
}

export function createDevPurchase(purchaseData: {
  userId: string;
  productId: string;
  productType: "EBOOK" | "COURSE";
  productTitle?: string;
  productSlug?: string;
  originalPrice: number;
  discountAmount?: number;
  finalPrice: number;
  couponCode?: string | null;
  paymentStatus?: "PENDING" | "PAID" | "FAILED" | "REFUNDED" | "PARTIALLY_REFUNDED";
  stripePaymentId?: string | null;
  stripeSessionId?: string | null;
  razorpayOrderId?: string | null;
  razorpayPaymentId?: string | null;
  razorpaySignature?: string | null;
  refundedAmount?: number;
  refundIds?: string[];
}): DevPurchase {
  const data = readStore();
  const newPurchase: DevPurchase = {
    id: `pch_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
    userId: purchaseData.userId,
    productId: purchaseData.productId,
    productType: purchaseData.productType,
    productTitle: purchaseData.productTitle,
    productSlug: purchaseData.productSlug,
    originalPrice: purchaseData.originalPrice,
    discountAmount: purchaseData.discountAmount || 0,
    finalPrice: purchaseData.finalPrice,
    couponCode: purchaseData.couponCode || null,
    paymentStatus: purchaseData.paymentStatus || "PENDING",
    stripePaymentId: purchaseData.stripePaymentId || null,
    stripeSessionId: purchaseData.stripeSessionId || null,
    razorpayOrderId: purchaseData.razorpayOrderId || null,
    razorpayPaymentId: purchaseData.razorpayPaymentId || null,
    razorpaySignature: purchaseData.razorpaySignature || null,
    refundedAmount: purchaseData.refundedAmount || 0,
    refundIds: purchaseData.refundIds || [],
    createdAt: new Date().toISOString(),
  };

  data.purchases.push(newPurchase);
  writeStore(data);
  return newPurchase;
}

export function updateDevPurchase(
  id: string,
  updates: Partial<DevPurchase>
): DevPurchase | undefined {
  const data = readStore();
  const idx = data.purchases.findIndex((p) => p.id === id);
  if (idx === -1) return undefined;

  data.purchases[idx] = {
    ...data.purchases[idx],
    ...updates,
  };
  writeStore(data);
  return data.purchases[idx];
}

export function hasUserPurchased(userId: string, productIdOrSlug: string): boolean {
  const data = readStore();
  return data.purchases.some(
    (p) =>
      p.userId === userId &&
      (p.productId === productIdOrSlug || p.productSlug === productIdOrSlug) &&
      p.paymentStatus === "PAID"
  );
}
