import { NextRequest, NextResponse } from "next/server";
import { validateFigmaToken, parseFigmaUrl, withSecurity, safeLog } from "@/lib/security";

const FIGMA_API = "https://api.figma.com/v1";

// Allowlist of hosts that Figma uses to serve rendered images.
// Only these hosts are permitted in server-side fetch calls to prevent SSRF.
const FIGMA_IMAGE_HOSTS = new Set([
  "figma-alpha-api.s3.us-west-2.amazonaws.com",
  "s3-us-west-2.amazonaws.com",
  "figma.com",
]);

function isFigmaImageUrl(raw: string): boolean {
  try {
    const { protocol, hostname } = new URL(raw);
    if (protocol !== "https:") return false;
    return (
      FIGMA_IMAGE_HOSTS.has(hostname) ||
      hostname.endsWith(".figma.com") ||
      hostname.endsWith(".figmausercontent.com")
    );
  } catch {
    return false;
  }
}

async function figmaGet(path: string, token: string) {
  const res = await fetch(`${FIGMA_API}${path}`, {
    headers: { "X-Figma-Token": token },
    // Never cache — always fresh
    cache: "no-store",
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    const retryAfter = res.headers.get("retry-after");
    const detail = body?.message ?? body?.err ?? JSON.stringify(body);
    const retryNote = retryAfter ? ` (retry after ${retryAfter}s)` : "";
    throw new Error(`Figma API error ${res.status}${retryNote}: ${detail}`);
  }
  return res.json();
}

function extractStyles(fileData: Record<string, unknown>) {
  const styles: Record<string, unknown> = {};

  // Color styles
  const stylesMap = (fileData.styles as Record<string, { name: string; styleType: string }>) ?? {};
  const colorStyles: Record<string, string> = {};
  const textStyles: Record<string, unknown> = {};
  const effectStyles: Record<string, unknown> = {};

  for (const [id, style] of Object.entries(stylesMap)) {
    if (style.styleType === "FILL") colorStyles[id] = style.name;
    if (style.styleType === "TEXT") textStyles[id] = style.name;
    if (style.styleType === "EFFECT") effectStyles[id] = style.name;
  }

  styles.colors = colorStyles;
  styles.text = textStyles;
  styles.effects = effectStyles;

  return styles;
}

function extractTopFrames(fileData: Record<string, unknown>): { id: string; name: string }[] {
  // Get all top-level frames from the first page
  const pages = (fileData as { document?: { children?: { children?: { id: string; name: string; type: string }[] }[] } })
    .document?.children ?? [];

  const firstPage = pages[0];
  if (!firstPage?.children) return [];

  return firstPage.children
    .filter((n) => n.type === "FRAME" || n.type === "COMPONENT")
    .map((n) => ({ id: n.id, name: n.name }));
}

async function handler(req: NextRequest) {
  const body = await req.json();
  const { figmaUrl, figmaToken } = body as { figmaUrl?: string; figmaToken?: string };

  // Validate inputs — token never logged
  if (!figmaToken || !validateFigmaToken(figmaToken)) {
    return NextResponse.json({ error: "Invalid Figma token." }, { status: 400 });
  }

  const fileKey = figmaUrl ? parseFigmaUrl(figmaUrl) : null;
  if (!fileKey) {
    return NextResponse.json({ error: "Invalid Figma file URL." }, { status: 400 });
  }

  safeLog("figma-fetch", { fileKey }); // token intentionally excluded

  // Fetch file metadata (styles, component list, document tree)
  const fileData = await figmaGet(`/files/${fileKey}?depth=2`, figmaToken);

  const styles = extractStyles(fileData);
  const frames = extractTopFrames(fileData);

  // Fetch component metadata
  const componentsData = await figmaGet(`/files/${fileKey}/components`, figmaToken);
  const componentNames = (componentsData.meta?.components as { name: string }[] ?? [])
    .map((c) => c.name)
    .slice(0, 50); // cap to avoid huge payloads

  // Render all frames as thumbnails at scale=0.5 and convert to base64 immediately
  // so they don't expire before the user clicks Generate
  let figmaFrames: { id: string; name: string; thumbnail: string }[] = [];
  if (frames.length > 0) {
    const ids = frames.map((f) => f.id).join(",");
    const renderData = await figmaGet(
      `/images/${fileKey}?ids=${ids}&format=png&scale=0.5`,
      figmaToken
    );
    const imageMap = renderData.images as Record<string, string>;

    figmaFrames = (
      await Promise.all(
        frames.map(async (frame) => {
          const url = imageMap[frame.id];
          if (!url || !isFigmaImageUrl(url)) return null;
          try {
            const imgRes = await fetch(url);
            const buffer = await imgRes.arrayBuffer();
            const thumbnail = Buffer.from(buffer).toString("base64");
            return { id: frame.id, name: frame.name, thumbnail };
          } catch {
            return null;
          }
        })
      )
    ).filter((f): f is { id: string; name: string; thumbnail: string } => f !== null);
  }

  // Return structured data — token never included in response
  return NextResponse.json({
    fileName: (fileData as { name?: string }).name ?? "Figma file",
    styles,
    componentNames,
    frames: figmaFrames,
    frameCount: figmaFrames.length,
  });
}

export const POST = withSecurity(handler);
