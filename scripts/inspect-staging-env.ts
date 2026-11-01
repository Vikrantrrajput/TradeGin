import * as fs from "fs";

function sanitizeSecrets(msg: string): string {
  return msg
    .replace(/postgres(?:ql)?:\/\/[^@\s]+@/gi, "postgresql://[REDACTED]@")
    .replace(/:([^\s/:@]+)@/g, ":[REDACTED]@");
}

if (!fs.existsSync(".env.staging.local")) {
  console.log("No .env.staging.local found.");
  process.exit(0);
}

const content = fs.readFileSync(".env.staging.local", "utf-8");
for (const line of content.split("\n")) {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith("#")) continue;
  const eqIdx = trimmed.indexOf("=");
  if (eqIdx > 0) {
    const k = trimmed.slice(0, eqIdx).trim();
    const v = trimmed.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, "");
    try {
      const u = new URL(v);
      console.log(k, "Host:", u.host, "DB:", u.pathname.replace(/^\//, ""));
    } catch {
      console.log(k, "Configured (non-URL)");
    }
  }
}
