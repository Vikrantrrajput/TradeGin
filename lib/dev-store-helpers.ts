import fs from "fs";
import path from "path";

function getStorePath(): string {
  try {
    const cwd = process.cwd();
    return path.join(cwd, ".local-dev-store.json");
  } catch {
    return ".local-dev-store.json";
  }
}

export function readStoreRaw(): any {
  try {
    const storePath = getStorePath();
    if (fs.existsSync(storePath)) {
      return JSON.parse(fs.readFileSync(storePath, "utf-8"));
    }
  } catch (err) {
    console.error("readStoreRaw error:", err);
  }
  return { users: [], ebooks: [], courses: [], purchases: [], coupons: [] };
}

export function writeStoreRaw(data: any): void {
  try {
    const storePath = getStorePath();
    fs.writeFileSync(storePath, JSON.stringify(data, null, 2), "utf-8");
  } catch (err) {
    console.error("writeStoreRaw error:", err);
  }
}

export function readStoreUsers(): any[] {
  const store = readStoreRaw();
  return Array.isArray(store.users) ? store.users : [];
}

export function readStorePurchases(): any[] {
  const store = readStoreRaw();
  return Array.isArray(store.purchases) ? store.purchases : [];
}

export function readStoreCoupons(): any[] {
  const store = readStoreRaw();
  if (Array.isArray(store.coupons) && store.coupons.length > 0) {
    return store.coupons;
  }
  return [
    {
      id: "cp-1",
      code: "TRADE100",
      discountType: "FIXED",
      discountValue: 100,
      usageCount: 48,
      usageLimit: 500,
      active: true,
      minOrderValue: 400,
    },
    {
      id: "cp-2",
      code: "TRADE200",
      discountType: "FIXED",
      discountValue: 200,
      usageCount: 22,
      usageLimit: 200,
      active: true,
      minOrderValue: 2000,
    },
    {
      id: "cp-3",
      code: "WELCOME20",
      discountType: "PERCENTAGE",
      discountValue: 20,
      usageCount: 65,
      usageLimit: 1000,
      active: true,
      minOrderValue: 500,
    },
  ];
}