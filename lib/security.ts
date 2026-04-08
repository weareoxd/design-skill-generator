import { NextRequest, NextResponse } from "next/server";

// Fields that should never appear in logs
const SENSITIVE_FIELDS = ["figmaToken", "token", "key", "secret", "authorization", "password"];

export function scrubSensitive(obj: unknown, depth = 0): unknown {
  if (depth > 5 || obj === null || typeof obj !== "object") return obj;
  const result: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
    if (SENSITIVE_FIELDS.some((f) => k.toLowerCase().includes(f))) {
      result[k] = "[REDACTED]";
    } else if (typeof v === "object") {
      result[k] = scrubSensitive(v, depth + 1);
    } else {
      result[k] = v;
    }
  }
  return result;
}

export function safeLog(label: string, data: unknown) {
  // Only log in development — never in production
  if (process.env.NODE_ENV !== "development") return;
  console.log(`[${label}]`, JSON.stringify(scrubSensitive(data), null, 2));
}

export function addSecurityHeaders(res: NextResponse): NextResponse {
  res.headers.set("X-Content-Type-Options", "nosniff");
  res.headers.set("X-Frame-Options", "DENY");
  res.headers.set("Referrer-Policy", "no-referrer");
  // Don't cache API responses - tokens should never be stored
  res.headers.set("Cache-Control", "no-store, no-cache, must-revalidate");
  return res;
}

// Validate a Figma token looks plausible before using it
export function validateFigmaToken(token: string): boolean {
  // Figma personal access tokens are 43 chars, figd_ prefixed or plain
  return typeof token === "string" && token.length >= 20 && token.length <= 200;
}

// Validate a Figma URL and extract the file key.
// Handles all Figma URL formats:
//   /file/KEY/...        — legacy editor
//   /design/KEY/...      — current editor
//   /proto/KEY/...       — prototype view
//   /board/KEY/...       — FigJam
//   /slides/KEY/...      — Figma Slides
//   ?file-id=KEY         — some share/embed links use a query param
export function parseFigmaUrl(url: string): string | null {
  try {
    const u = new URL(url);
    if (!["www.figma.com", "figma.com"].includes(u.hostname)) return null;

    // Path-based: /file|design|proto|board|slides/KEY
    const pathMatch = u.pathname.match(
      /\/(file|design|proto|board|slides)\/([a-zA-Z0-9]+)/
    );
    if (pathMatch?.[2]) return pathMatch[2];

    // Query param fallback: ?file-id=KEY or ?fileId=KEY
    const paramKey =
      u.searchParams.get("file-id") ??
      u.searchParams.get("fileId") ??
      u.searchParams.get("file_id");
    if (paramKey && /^[a-zA-Z0-9]+$/.test(paramKey)) return paramKey;

    return null;
  } catch {
    return null;
  }
}

export function withSecurity(
  handler: (req: NextRequest) => Promise<NextResponse>
) {
  return async (req: NextRequest) => {
    try {
      const res = await handler(req);
      return addSecurityHeaders(res);
    } catch (err) {
      // Never leak internal errors in production
      const message =
        process.env.NODE_ENV === "development" && err instanceof Error
          ? err.message
          : "Internal server error";
      return addSecurityHeaders(
        NextResponse.json({ error: message }, { status: 500 })
      );
    }
  };
}
