import * as fs from "fs";
import { PrismaClient } from "@prisma/client";

function sanitizeSecrets(msg: string): string {
  return msg
    .replace(/postgres(?:ql)?:\/\/[^@\s]+@/gi, "postgresql://[REDACTED]@")
    .replace(/:([^\s/:@]+)@/g, ":[REDACTED]@");
}

async function main() {
  if (!fs.existsSync(".env.production.local")) {
    console.log("No .env.production.local found.");
    return;
  }
  const content = fs.readFileSync(".env.production.local", "utf-8");
  let dbUrl = "";
  let directUrl = "";
  for (const line of content.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx > 0) {
      const k = trimmed.slice(0, eqIdx).trim();
      let v = trimmed.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, "");
      if (k === "DATABASE_URL") dbUrl = v;
      if (k === "DIRECT_URL") directUrl = v;
    }
  }

  // Display only hostname, database name, and SSL setting (passwords and usernames strictly excluded)
  if (dbUrl) {
    try {
      const u = new URL(dbUrl);
      console.log("DATABASE_URL Host:", u.host);
      console.log("DATABASE_URL DB:", u.pathname.replace(/^\//, ""));
      console.log("DATABASE_URL SSL:", u.searchParams.get("sslmode"));
    } catch {
      console.log("DATABASE_URL format could not be parsed.");
    }
  }
  if (directUrl) {
    try {
      const u = new URL(directUrl);
      console.log("DIRECT_URL Host:", u.host);
      console.log("DIRECT_URL DB:", u.pathname.replace(/^\//, ""));
      console.log("DIRECT_URL SSL:", u.searchParams.get("sslmode"));
    } catch {
      console.log("DIRECT_URL format could not be parsed.");
    }
  }

  // Check connectivity in READ-ONLY mode
  const targetUrl = directUrl || dbUrl;
  if (!targetUrl) {
    console.log("No URL to test.");
    return;
  }

  console.log("\nTesting READ-ONLY connection to target...");
  const prisma = new PrismaClient({
    datasources: { db: { url: targetUrl } },
  });

  try {
    // Read only: query information_schema or _prisma_migrations
    const tables: Array<{ table_name: string }> = await prisma.$queryRaw`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = 'public' 
      ORDER BY table_name;
    `;
    console.log("Connection successful!");
    console.log("Public tables count:", tables.length);
    console.log("Public tables:", tables.map((t) => t.table_name).join(", ") || "(none - completely empty)");

    // Check if _prisma_migrations exists
    const hasMigrationsTable = tables.some((t) => t.table_name === "_prisma_migrations");
    if (hasMigrationsTable) {
      const migrations: Array<{ migration_name: string; finished_at: Date }> = await prisma.$queryRaw`
        SELECT migration_name, finished_at FROM "_prisma_migrations" ORDER BY finished_at ASC;
      `;
      console.log("Applied migrations count:", migrations.length);
      console.log("Applied migrations:", migrations.map((m) => m.migration_name).join(", "));
    } else {
      console.log("No _prisma_migrations table found (database is not yet migrated).");
    }
  } catch (err: any) {
    console.log("Connection check failed:", sanitizeSecrets(err.message || String(err)));
  } finally {
    await prisma.$disconnect();
  }
}

main();
