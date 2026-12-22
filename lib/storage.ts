import crypto from "crypto";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { MediaPurpose, MediaVisibility } from "@prisma/client";

export interface MediaRule {
  purpose: MediaPurpose;
  visibility: MediaVisibility;
  prefix: "public/covers" | "private/ebooks" | "private/courses" | "private/strategies";
  allowedMimeTypes: readonly string[];
  extensionsByMime: Record<string, string>;
  maxBytes: number;
  label: string;
}

export const MEDIA_RULES: Record<MediaPurpose, MediaRule> = {
  EBOOK_COVER: {
    purpose: MediaPurpose.EBOOK_COVER,
    visibility: MediaVisibility.PUBLIC,
    prefix: "public/covers",
    allowedMimeTypes: ["image/jpeg", "image/png", "image/webp"],
    extensionsByMime: {
      "image/jpeg": "jpg",
      "image/png": "png",
      "image/webp": "webp",
    },
    maxBytes: 2 * 1024 * 1024, // 2 MB
    label: "eBook cover image",
  },
  STRATEGY_COVER: {
    purpose: MediaPurpose.STRATEGY_COVER,
    visibility: MediaVisibility.PUBLIC,
    prefix: "public/covers",
    allowedMimeTypes: ["image/jpeg", "image/png", "image/webp"],
    extensionsByMime: {
      "image/jpeg": "jpg",
      "image/png": "png",
      "image/webp": "webp",
    },
    maxBytes: 2 * 1024 * 1024, // 2 MB
    label: "Strategy cover image",
  },
  COURSE_THUMBNAIL: {
    purpose: MediaPurpose.COURSE_THUMBNAIL,
    visibility: MediaVisibility.PUBLIC,
    prefix: "public/covers",
    allowedMimeTypes: ["image/jpeg", "image/png", "image/webp"],
    extensionsByMime: {
      "image/jpeg": "jpg",
      "image/png": "png",
      "image/webp": "webp",
    },
    maxBytes: 2 * 1024 * 1024, // 2 MB
    label: "Course thumbnail image",
  },
  EBOOK_PDF: {
    purpose: MediaPurpose.EBOOK_PDF,
    visibility: MediaVisibility.PRIVATE,
    prefix: "private/ebooks",
    allowedMimeTypes: ["application/pdf"],
    extensionsByMime: {
      "application/pdf": "pdf",
    },
    maxBytes: 100 * 1024 * 1024, // 100 MB
    label: "eBook PDF document",
  },
  STRATEGY_PDF: {
    purpose: MediaPurpose.STRATEGY_PDF,
    visibility: MediaVisibility.PRIVATE,
    prefix: "private/strategies",
    allowedMimeTypes: ["application/pdf"],
    extensionsByMime: {
      "application/pdf": "pdf",
    },
    maxBytes: 100 * 1024 * 1024, // 100 MB
    label: "Strategy PDF document",
  },
  COURSE_VIDEO: {
    purpose: MediaPurpose.COURSE_VIDEO,
    visibility: MediaVisibility.PRIVATE,
    prefix: "private/courses",
    allowedMimeTypes: ["video/mp4", "video/webm", "video/quicktime"],
    extensionsByMime: {
      "video/mp4": "mp4",
      "video/webm": "webm",
      "video/quicktime": "mov",
    },
    maxBytes: 500 * 1024 * 1024, // 500 MB
    label: "Course video file",
  },
};

export interface StorageConfig {
  endpoint: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  privateBucket: string;
  publicBucket: string;
  publicBaseUrl: string | null;
}

export function getStorageConfig(): StorageConfig | null {
  const accountId = (process.env.R2_ACCOUNT_ID || process.env.STORAGE_ACCOUNT_ID || "").trim();
  const rawEndpoint = (process.env.STORAGE_ENDPOINT || process.env.R2_ENDPOINT || "").trim();
  const endpoint =
    rawEndpoint || (accountId ? `https://${accountId}.r2.cloudflarestorage.com` : "");

  const accessKeyId = (
    process.env.R2_ACCESS_KEY_ID ||
    process.env.STORAGE_ACCESS_KEY_ID ||
    ""
  ).trim();
  const secretAccessKey = (
    process.env.R2_SECRET_ACCESS_KEY ||
    process.env.STORAGE_SECRET_ACCESS_KEY ||
    ""
  ).trim();
  const privateBucket = (
    process.env.R2_PRIVATE_BUCKET ||
    process.env.STORAGE_PRIVATE_BUCKET ||
    process.env.R2_BUCKET_NAME ||
    ""
  ).trim();
  const publicBucket = (
    process.env.R2_PUBLIC_BUCKET ||
    process.env.STORAGE_PUBLIC_BUCKET ||
    privateBucket
  ).trim();
  const publicBaseUrl =
    (process.env.R2_PUBLIC_BASE_URL || process.env.STORAGE_PUBLIC_BASE_URL || "").trim() || null;
  const region = (process.env.STORAGE_REGION || "auto").trim() || "auto";

  if (!endpoint || !accessKeyId || !secretAccessKey || !privateBucket) {
    return null;
  }

  return {
    endpoint,
    region,
    accessKeyId,
    secretAccessKey,
    privateBucket,
    publicBucket: publicBucket || privateBucket,
    publicBaseUrl: publicBaseUrl ? publicBaseUrl.replace(/\/+$/, "") : null,
  };
}

export function isStorageConfigured(): boolean {
  return getStorageConfig() !== null;
}

function getClient(cfg: StorageConfig): S3Client {
  return new S3Client({
    region: cfg.region,
    endpoint: cfg.endpoint,
    credentials: {
      accessKeyId: cfg.accessKeyId,
      secretAccessKey: cfg.secretAccessKey,
    },
    forcePathStyle: true,
  });
}

export function sanitizeFilenameStem(name: string): string {
  const withoutExt = String(name || "asset").replace(/\.[^.]+$/, "");
  const cleaned = withoutExt
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48);
  return cleaned || "file";
}

export function isValidStorageObjectKey(key?: string | null): key is string {
  if (!key || typeof key !== "string") return false;
  const trimmed = key.trim();
  if (!trimmed || trimmed.startsWith("/") || trimmed.includes("..") || trimmed.includes("\\")) {
    return false;
  }
  return /^(public\/covers|private\/ebooks|private\/courses|private\/strategies)\/[a-f0-9-]{36}-[a-z0-9-_]+\.[a-z0-9]+$/.test(
    trimmed
  );
}

export function isDbCoverKey(key?: string | null): key is string {
  if (!key || typeof key !== "string") return false;
  const trimmed = key.trim();
  return /^db-cover\/[a-f0-9-]{36}\.(jpg|jpeg|png|webp)$/.test(trimmed);
}

export function isDbPdfKey(key?: string | null): key is string {
  if (!key || typeof key !== "string") return false;
  const trimmed = key.trim();
  return /^db-pdf\/[a-f0-9-]{36}\.pdf$/.test(trimmed);
}

export const MAX_DB_PDF_BYTES = 3 * 1024 * 1024; // 3 MB per PDF (safe under Netlify 6 MB limit)

export function getMediaQuotaBytes(): number {
  const mb = Number(process.env.MEDIA_QUOTA_MB || "250");
  const safeMb = Number.isFinite(mb) && mb > 0 ? mb : 250;
  return Math.round(safeMb * 1024 * 1024);
}

export function validatePdfBufferStructure(
  buf: Uint8Array
): { valid: true } | { valid: false; error: string } {
  if (!buf || buf.length <= 0) {
    return { valid: false, error: "PDF file is empty." };
  }
  if (buf.length > MAX_DB_PDF_BYTES) {
    return { valid: false, error: "PDF file exceeds the 3 MB maximum upload limit." };
  }
  if (buf.length < 64) {
    return { valid: false, error: "File is too small to be a valid PDF document." };
  }
  // Reject Windows PE/ELF/script headers explicitly
  if (
    (buf[0] === 0x4d && buf[1] === 0x5a) || // MZ
    (buf[0] === 0x7f && buf[1] === 0x45 && buf[2] === 0x4c && buf[3] === 0x46) || // ELF
    (buf[0] === 0x23 && buf[1] === 0x21) // #!
  ) {
    return { valid: false, error: "Executable or script files are strictly prohibited." };
  }
  if (!matchesExpectedMagicBytes(buf, "application/pdf")) {
    return { valid: false, error: "Invalid PDF signature. Only genuine PDF documents are allowed." };
  }

  const headChunk = Buffer.from(buf.subarray(0, Math.min(buf.length, 4096))).toString("latin1");
  const versionMatch = /^%PDF-(\d+\.\d+)/.exec(headChunk);
  if (!versionMatch) {
    return { valid: false, error: "Missing valid PDF version header." };
  }

  const tailStart = Math.max(0, buf.length - 4096);
  const tailChunk = Buffer.from(buf.subarray(tailStart)).toString("latin1");
  if (!tailChunk.includes("%%EOF")) {
    return {
      valid: false,
      error: "PDF appears truncated or corrupted (missing %%EOF trailer).",
    };
  }

  const bodySample =
    buf.length <= 65536
      ? Buffer.from(buf).toString("latin1")
      : headChunk + tailChunk;
  const hasObjects =
    /\d+\s+\d+\s+obj\b/.test(bodySample) ||
    headChunk.includes("obj") ||
    tailChunk.includes("endobj");
  if (!hasObjects && !tailChunk.includes("startxref")) {
    return {
      valid: false,
      error: "PDF document structure appears malformed or unreadable.",
    };
  }

  // Reject password-protected / encrypted PDFs that pdf.js viewer cannot open seamlessly
  const tailWindow = Buffer.from(
    buf.subarray(Math.max(0, buf.length - 16384))
  ).toString("latin1");
  if (
    /\/Encrypt\s*(?:<<|\d+\s+\d+\s+R)/.test(tailWindow) ||
    /\/Encrypt\s*(?:<<|\d+\s+\d+\s+R)/.test(headChunk)
  ) {
    return {
      valid: false,
      error: "Encrypted or password-protected PDFs are not supported. Upload an unlocked PDF.",
    };
  }

  return { valid: true };
}

export function extractDbCoverKey(value?: string | null): string | null {
  if (!value || typeof value !== "string") return null;
  const raw = value.trim();
  if (/^db-cover\/[a-f0-9-]{36}\.(jpg|jpeg|png|webp)$/.test(raw)) return raw;
  if (raw.startsWith("/api/media/covers/")) {
    const filename = raw.slice("/api/media/covers/".length).split("?")[0];
    const candidate = `db-cover/${filename}`;
    return isDbCoverKey(candidate) ? candidate : null;
  }
  if (raw.startsWith("/api/media/public?")) {
    try {
      const url = new URL(raw, "http://localhost");
      const keyParam = url.searchParams.get("key");
      return isDbCoverKey(keyParam) ? keyParam : null;
    } catch {
      return null;
    }
  }
  return null;
}

export function isPrivateStorageKey(key?: string | null): key is string {
  return isValidStorageObjectKey(key) && key.startsWith("private/");
}

export function isPublicStorageKey(key?: string | null): key is string {
  return isValidStorageObjectKey(key) && key.startsWith("public/");
}

export function generateObjectKey(purpose: MediaPurpose, originalName: string, mimeType: string): string {
  const rule = MEDIA_RULES[purpose];
  const ext = rule.extensionsByMime[mimeType.toLowerCase()];
  if (!ext) {
    throw new Error(`Unsupported MIME type ${mimeType} for ${purpose}`);
  }
  const uuid = crypto.randomUUID();
  const stem = sanitizeFilenameStem(originalName);
  return `${rule.prefix}/${uuid}-${stem}.${ext}`;
}

export function validateUploadRequest(params: {
  purpose: MediaPurpose;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
}): { valid: true; rule: MediaRule } | { valid: false; error: string } {
  const rule = MEDIA_RULES[params.purpose];
  if (!rule) {
    return { valid: false, error: "Unsupported upload purpose." };
  }
  const normalizedMime = String(params.mimeType || "").trim().toLowerCase();
  if (!rule.allowedMimeTypes.includes(normalizedMime)) {
    return {
      valid: false,
      error: `Invalid file format for ${rule.label}. Allowed: ${rule.allowedMimeTypes.join(", ")}.`,
    };
  }
  if (!Number.isFinite(params.sizeBytes) || params.sizeBytes <= 0) {
    return { valid: false, error: "File cannot be empty." };
  }
  if (params.sizeBytes > rule.maxBytes) {
    const maxMb = Math.round(rule.maxBytes / (1024 * 1024));
    return {
      valid: false,
      error: `${rule.label} exceeds maximum allowed size (${maxMb} MB).`,
    };
  }
  if (!params.fileName || params.fileName.trim().length > 240) {
    return { valid: false, error: "Invalid file name." };
  }
  return { valid: true, rule };
}

export function resolvePublicMediaUrl(objectKey: string, cfg?: StorageConfig | null): string {
  if (isDbCoverKey(objectKey)) {
    return `/api/media/covers/${objectKey.slice("db-cover/".length)}`;
  }
  const config = cfg ?? getStorageConfig();
  if (config?.publicBaseUrl) {
    return `${config.publicBaseUrl}/${objectKey}`;
  }
  return `/api/media/public?key=${encodeURIComponent(objectKey)}`;
}

export async function createPresignedUploadUrl(params: {
  objectKey: string;
  visibility: MediaVisibility;
  mimeType: string;
  sizeBytes: number;
  expiresInSeconds?: number;
}): Promise<string> {
  const cfg = getStorageConfig();
  if (!cfg) {
    throw new Error("STORAGE_NOT_CONFIGURED");
  }
  const bucket =
    params.visibility === MediaVisibility.PUBLIC ? cfg.publicBucket : cfg.privateBucket;
  const client = getClient(cfg);
  const cmd = new PutObjectCommand({
    Bucket: bucket,
    Key: params.objectKey,
    ContentType: params.mimeType,
    ContentLength: params.sizeBytes,
  });
  return getSignedUrl(client, cmd, { expiresIn: params.expiresInSeconds ?? 300 });
}

export async function createSignedReadUrl(params: {
  objectKey: string;
  visibility?: MediaVisibility;
  contentType?: string;
  expiresInSeconds?: number;
}): Promise<string> {
  const cfg = getStorageConfig();
  if (!cfg) {
    throw new Error("STORAGE_NOT_CONFIGURED");
  }
  const bucket =
    params.visibility === MediaVisibility.PUBLIC ? cfg.publicBucket : cfg.privateBucket;
  const client = getClient(cfg);
  const cmd = new GetObjectCommand({
    Bucket: bucket,
    Key: params.objectKey,
    ResponseContentDisposition: "inline",
    ...(params.contentType ? { ResponseContentType: params.contentType } : {}),
  });
  return getSignedUrl(client, cmd, { expiresIn: params.expiresInSeconds ?? 120 });
}

export function matchesExpectedMagicBytes(buf: Uint8Array, mimeType: string): boolean {
  const mime = mimeType.toLowerCase();
  if (buf.length < 8) return false;

  if (mime === "application/pdf") {
    // %PDF-
    return buf[0] === 0x25 && buf[1] === 0x50 && buf[2] === 0x44 && buf[3] === 0x46 && buf[4] === 0x2d;
  }
  if (mime === "image/jpeg") {
    return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (mime === "image/png") {
    return (
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47 &&
      buf[4] === 0x0d &&
      buf[5] === 0x0a &&
      buf[6] === 0x1a &&
      buf[7] === 0x0a
    );
  }
  if (mime === "image/webp") {
    return (
      buf.length >= 12 &&
      buf[0] === 0x52 &&
      buf[1] === 0x49 &&
      buf[2] === 0x46 &&
      buf[3] === 0x46 &&
      buf[8] === 0x57 &&
      buf[9] === 0x45 &&
      buf[10] === 0x42 &&
      buf[11] === 0x50
    );
  }
  if (mime === "video/mp4" || mime === "video/quicktime") {
    // ftyp box at offset 4
    return (
      buf.length >= 8 &&
      buf[4] === 0x66 &&
      buf[5] === 0x74 &&
      buf[6] === 0x79 &&
      buf[7] === 0x70
    );
  }
  if (mime === "video/webm") {
    // EBML header 0x1A 0x45 0xDF 0xA3
    return buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3;
  }
  return false;
}

export async function verifyUploadedObject(params: {
  objectKey: string;
  visibility: MediaVisibility;
  expectedMime: string;
  maxBytes: number;
}): Promise<{ ok: true; sizeBytes: number } | { ok: false; error: string }> {
  const cfg = getStorageConfig();
  if (!cfg) {
    return { ok: false, error: "Storage service is not configured." };
  }
  const bucket =
    params.visibility === MediaVisibility.PUBLIC ? cfg.publicBucket : cfg.privateBucket;
  const client = getClient(cfg);

  try {
    const head = await client.send(
      new HeadObjectCommand({
        Bucket: bucket,
        Key: params.objectKey,
      })
    );
    const contentLength = Number(head.ContentLength ?? 0);
    if (!Number.isFinite(contentLength) || contentLength <= 0 || contentLength > params.maxBytes) {
      return { ok: false, error: "Uploaded file size is missing or exceeds limit." };
    }

    const headSlice = await client.send(
      new GetObjectCommand({
        Bucket: bucket,
        Key: params.objectKey,
        Range: "bytes=0-15",
      })
    );
    const bytes = headSlice.Body
      ? await headSlice.Body.transformToByteArray()
      : new Uint8Array(0);

    if (!matchesExpectedMagicBytes(bytes, params.expectedMime)) {
      return {
        ok: false,
        error: `Uploaded file binary signature does not match declared type (${params.expectedMime}).`,
      };
    }

    return { ok: true, sizeBytes: contentLength };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Object verification failed";
    return { ok: false, error: `Uploaded file could not be verified in storage: ${msg}` };
  }
}

export async function readPublicStorageObjectStream(objectKey: string) {
  if (!isPublicStorageKey(objectKey)) {
    throw new Error("FORBIDDEN_KEY");
  }
  const cfg = getStorageConfig();
  if (!cfg) {
    throw new Error("STORAGE_NOT_CONFIGURED");
  }
  const client = getClient(cfg);
  return client.send(
    new GetObjectCommand({
      Bucket: cfg.publicBucket,
      Key: objectKey,
    })
  );
}

export async function deleteStorageObject(
  objectKey: string,
  visibility: MediaVisibility = MediaVisibility.PRIVATE
): Promise<boolean> {
  if (!isValidStorageObjectKey(objectKey)) return false;
  const cfg = getStorageConfig();
  if (!cfg) return false;
  const bucket =
    visibility === MediaVisibility.PUBLIC ? cfg.publicBucket : cfg.privateBucket;
  try {
    const client = getClient(cfg);
    await client.send(
      new DeleteObjectCommand({
        Bucket: bucket,
        Key: objectKey,
      })
    );
    return true;
  } catch (err) {
    console.warn("Best-effort storage object deletion failed:", err);
    return false;
  }
}
