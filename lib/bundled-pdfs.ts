import fs from "fs";
import fsp from "fs/promises";
import path from "path";

export const BUNDLED_PDF_PREFIX = "bundled:";
export const MAX_BUNDLED_PDF_BYTES = 15 * 1024 * 1024; // 15 MB per PDF (safely within Netlify 20 MB streamed ceiling)

export interface BundledPdfRegistryEntry {
  readonly id: string;
  readonly label: string;
  readonly defaultFileName: string;
  readonly description: string;
  readonly relativePath: string;
}

/**
 * Explicit allowlist of server-bundled PDFs stored strictly outside public/ and static/.
 * Filesystem paths are NEVER constructed from client or query input.
 */
export const BUNDLED_PDF_REGISTRY: Readonly<Record<string, BundledPdfRegistryEntry>> = {
  strategy: {
    id: "strategy",
    label: "TradeGin Strategy Playbook PDF (Client Approved Asset)",
    defaultFileName: "strategy.pdf",
    description: "Client strategy PDF document packaged privately for paid eBook product assignment.",
    relativePath: "private-assets/pdfs/strategy.pdf",
  },
  ebook: {
    id: "ebook",
    label: "TradeGin Flagship eBook PDF (Client Approved Asset)",
    defaultFileName: "ebook.pdf",
    description: "Client eBook PDF document packaged privately for paid eBook product assignment.",
    relativePath: "private-assets/pdfs/ebook.pdf",
  },
  "sample-price-action-playbook": {
    id: "sample-price-action-playbook",
    label: "[TEST FIXTURE — DO NOT PUBLISH] Sample Guide 1 — Price Action Playbook",
    defaultFileName: "sample-price-action-playbook.pdf",
    description: "Non-commercial automated verification fixture for staging/CI access-control testing only.",
    relativePath: "private-assets/pdfs/sample-price-action-playbook.pdf",
  },
  "sample-risk-management-handbook": {
    id: "sample-risk-management-handbook",
    label: "[TEST FIXTURE — DO NOT PUBLISH] Sample Guide 2 — Risk Management Handbook",
    defaultFileName: "sample-risk-management-handbook.pdf",
    description: "Non-commercial automated verification fixture for cross-product isolation testing only.",
    relativePath: "private-assets/pdfs/sample-risk-management-handbook.pdf",
  },
};

const VALID_BUNDLED_ID_REGEX = /^[a-z0-9-]+$/;

export function isBundledPdfKey(value: string | null | undefined): value is `bundled:${string}` {
  return typeof value === "string" && value.startsWith(BUNDLED_PDF_PREFIX);
}

export function makeBundledPdfKey(id: string): string {
  return `${BUNDLED_PDF_PREFIX}${id}`;
}

/**
 * Validates and extracts a registered bundled PDF identifier from either a bare ID
 * or a stored `bundled:<id>` fileKey. Returns null for unknown IDs, traversal, or invalid syntax.
 */
export function extractBundledPdfId(rawIdOrKey: string | null | undefined): string | null {
  if (!rawIdOrKey || typeof rawIdOrKey !== "string") return null;
  const trimmed = rawIdOrKey.trim();
  const candidate = trimmed.startsWith(BUNDLED_PDF_PREFIX)
    ? trimmed.slice(BUNDLED_PDF_PREFIX.length)
    : trimmed;

  if (!VALID_BUNDLED_ID_REGEX.test(candidate)) {
    return null;
  }

  if (!Object.prototype.hasOwnProperty.call(BUNDLED_PDF_REGISTRY, candidate)) {
    return null;
  }

  return candidate;
}

export function getBundledPdfAsset(rawIdOrKey: string | null | undefined): BundledPdfRegistryEntry | null {
  const id = extractBundledPdfId(rawIdOrKey);
  if (!id) return null;
  return BUNDLED_PDF_REGISTRY[id];
}

function getCandidatePrivateRoots(): string[] {
  const cwd = process.cwd();
  return Array.from(
    new Set([
      path.resolve(cwd, "private-assets", "pdfs"),
      path.resolve(cwd, ".next", "standalone", "private-assets", "pdfs"),
    ])
  );
}

export async function resolveBundledPdfFile(
  rawIdOrKey: string | null | undefined
): Promise<{
  entry: BundledPdfRegistryEntry;
  absolutePath: string;
  sizeBytes: number;
} | null> {
  const entry = getBundledPdfAsset(rawIdOrKey);
  if (!entry) return null;

  const baseFileName = path.basename(entry.relativePath);
  for (const rootDir of getCandidatePrivateRoots()) {
    const resolved = path.resolve(rootDir, baseFileName);
    if (!resolved.startsWith(rootDir + path.sep)) {
      continue;
    }

    try {
      const stat = await fsp.stat(resolved);
      if (!stat.isFile() || stat.size <= 0 || stat.size > MAX_BUNDLED_PDF_BYTES) {
        continue;
      }

      // Verify %PDF- header so corrupted or non-PDF files are never served
      const handle = await fsp.open(resolved, "r");
      try {
        const headerBuf = Buffer.alloc(5);
        await handle.read(headerBuf, 0, 5, 0);
        if (headerBuf.toString("ascii") !== "%PDF-") {
          continue;
        }
      } finally {
        await handle.close();
      }

      return {
        entry,
        absolutePath: resolved,
        sizeBytes: stat.size,
      };
    } catch {
      // Try next candidate root
    }
  }

  return null;
}

export interface BundledPdfSafeSummary {
  id: string;
  fileKey: string;
  label: string;
  fileName: string;
  description: string;
  sizeBytes: number | null;
  maxBytes: number;
  available: boolean;
}

/**
 * Returns non-sensitive metadata for ADMIN assignment UIs.
 * Never returns server filesystem paths.
 */
export async function listRegisteredBundledPdfs(): Promise<BundledPdfSafeSummary[]> {
  const entries = Object.values(BUNDLED_PDF_REGISTRY);
  const results = await Promise.all(
    entries.map(async (entry) => {
      const resolved = await resolveBundledPdfFile(entry.id);
      return {
        id: entry.id,
        fileKey: makeBundledPdfKey(entry.id),
        label: entry.label,
        fileName: entry.defaultFileName,
        description: entry.description,
        sizeBytes: resolved ? resolved.sizeBytes : null,
        maxBytes: MAX_BUNDLED_PDF_BYTES,
        available: Boolean(resolved),
      };
    })
  );
  return results;
}

/**
 * Streams a validated local PDF file with HTTP Range (206) support and strict private cache headers.
 */
export function buildProtectedPdfStreamResponse(params: {
  absolutePath: string;
  sizeBytes: number;
  rangeHeader: string | null;
}): Response {
  const { absolutePath, sizeBytes, rangeHeader } = params;

  const baseHeaders: Record<string, string> = {
    "Content-Type": "application/pdf",
    "Content-Disposition": "inline",
    "Accept-Ranges": "bytes",
    "Cache-Control": "no-store, no-cache, must-revalidate, private",
    Pragma: "no-cache",
    Expires: "0",
    "X-Content-Type-Options": "nosniff",
    "X-Robots-Tag": "noindex, nofollow",
    "Cross-Origin-Resource-Policy": "same-origin",
  };

  if (rangeHeader) {
    const match = /^bytes=(\d*)-(\d*)$/i.exec(rangeHeader.trim());
    if (!match) {
      return new Response("Invalid Range header", {
        status: 416,
        headers: {
          ...baseHeaders,
          "Content-Range": `bytes */${sizeBytes}`,
        },
      });
    }

    const startStr = match[1];
    const endStr = match[2];
    let start = startStr ? Number.parseInt(startStr, 10) : 0;
    let end = endStr ? Number.parseInt(endStr, 10) : sizeBytes - 1;

    if (!startStr && endStr) {
      const suffixLen = Number.parseInt(endStr, 10);
      start = Math.max(0, sizeBytes - suffixLen);
      end = sizeBytes - 1;
    }

    if (
      !Number.isFinite(start) ||
      !Number.isFinite(end) ||
      start < 0 ||
      end < start ||
      start >= sizeBytes
    ) {
      return new Response("Requested range not satisfiable", {
        status: 416,
        headers: {
          ...baseHeaders,
          "Content-Range": `bytes */${sizeBytes}`,
        },
      });
    }

    end = Math.min(end, sizeBytes - 1);
    const chunkLen = end - start + 1;
    const nodeStream = fs.createReadStream(absolutePath, {
      start,
      end,
      highWaterMark: 64 * 1024,
    });
    const webStream = nodeStreamToWebStream(nodeStream);

    return new Response(webStream, {
      status: 206,
      headers: {
        ...baseHeaders,
        "Content-Range": `bytes ${start}-${end}/${sizeBytes}`,
        "Content-Length": String(chunkLen),
      },
    });
  }

  const nodeStream = fs.createReadStream(absolutePath, {
    highWaterMark: 64 * 1024,
  });
  const webStream = nodeStreamToWebStream(nodeStream);

  return new Response(webStream, {
    status: 200,
    headers: {
      ...baseHeaders,
      "Content-Length": String(sizeBytes),
    },
  });
}

/**
 * Streams a validated in-memory PDF buffer with HTTP Range (206) support and strict private cache headers.
 */
export function buildProtectedPdfBufferResponse(params: {
  buffer: Uint8Array;
  rangeHeader: string | null;
}): Response {
  const { buffer, rangeHeader } = params;
  const sizeBytes = buffer.byteLength;

  const baseHeaders: Record<string, string> = {
    "Content-Type": "application/pdf",
    "Content-Disposition": "inline",
    "Accept-Ranges": "bytes",
    "Cache-Control": "no-store, no-cache, must-revalidate, private",
    Pragma: "no-cache",
    Expires: "0",
    "X-Content-Type-Options": "nosniff",
    "X-Robots-Tag": "noindex, nofollow",
    "Cross-Origin-Resource-Policy": "same-origin",
  };

  if (rangeHeader) {
    const match = /^bytes=(\d*)-(\d*)$/i.exec(rangeHeader.trim());
    if (!match) {
      return new Response("Invalid Range header", {
        status: 416,
        headers: {
          ...baseHeaders,
          "Content-Range": `bytes */${sizeBytes}`,
        },
      });
    }

    const startStr = match[1];
    const endStr = match[2];
    let start = startStr ? Number.parseInt(startStr, 10) : 0;
    let end = endStr ? Number.parseInt(endStr, 10) : sizeBytes - 1;

    if (!startStr && endStr) {
      const suffixLen = Number.parseInt(endStr, 10);
      start = Math.max(0, sizeBytes - suffixLen);
      end = sizeBytes - 1;
    }

    if (
      !Number.isFinite(start) ||
      !Number.isFinite(end) ||
      start < 0 ||
      end < start ||
      start >= sizeBytes
    ) {
      return new Response("Requested range not satisfiable", {
        status: 416,
        headers: {
          ...baseHeaders,
          "Content-Range": `bytes */${sizeBytes}`,
        },
      });
    }

    end = Math.min(end, sizeBytes - 1);
    const chunkLen = end - start + 1;
    const slice = buffer.subarray(start, end + 1);

    return new Response(Buffer.from(slice), {
      status: 206,
      headers: {
        ...baseHeaders,
        "Content-Range": `bytes ${start}-${end}/${sizeBytes}`,
        "Content-Length": String(chunkLen),
      },
    });
  }

  return new Response(Buffer.from(buffer), {
    status: 200,
    headers: {
      ...baseHeaders,
      "Content-Length": String(sizeBytes),
    },
  });
}

function nodeStreamToWebStream(nodeStream: fs.ReadStream): ReadableStream<Uint8Array> {
  return new ReadableStream<Uint8Array>({
    start(controller) {
      nodeStream.on("data", (chunk: Buffer | string) => {
        const bytes = typeof chunk === "string" ? Buffer.from(chunk) : chunk;
        controller.enqueue(new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength));
      });
      nodeStream.on("end", () => {
        controller.close();
      });
      nodeStream.on("error", (err) => {
        controller.error(err);
      });
    },
    cancel() {
      nodeStream.destroy();
    },
  });
}
