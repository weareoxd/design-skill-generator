import { NextRequest, NextResponse } from "next/server";
import { validateFigmaToken, parseFigmaUrl, withSecurity, safeLog } from "@/lib/security";

const FIGMA_API = "https://api.figma.com/v1";
const MAX_FRAMES = 8;

async function figmaGet(path: string, token: string) {
  const res = await fetch(`${FIGMA_API}${path}`, {
    headers: { "X-Figma-Token": token },
    // Never cache — always fresh
    cache: "no-store",
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body?.message ?? `Figma API error ${res.status}`);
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

function extractTopFrames(fileData: Record<string, unknown>): string[] {
  // Get top-level frames from the first page
  const pages = (fileData as { document?: { children?: { children?: { id: string; name: string; type: string }[] }[] } })
    .document?.children ?? [];

  const firstPage = pages[0];
  if (!firstPage?.children) return [];

  return firstPage.children
    .filter((n) => n.type === "FRAME" || n.type === "COMPONENT")
    .slice(0, MAX_FRAMES)
    .map((n) => n.id);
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
  const frameIds = extractTopFrames(fileData);

  // Fetch component metadata
  const componentsData = await figmaGet(`/files/${fileKey}/components`, figmaToken);
  const componentNames = (componentsData.meta?.components as { name: string }[] ?? [])
    .map((c) => c.name)
    .slice(0, 50); // cap to avoid huge payloads

  // Render frames as images
  let frameImages: { name: string; url: string }[] = [];
  if (frameIds.length > 0) {
    const ids = frameIds.join(",");
    const renderData = await figmaGet(
      `/images/${fileKey}?ids=${ids}&format=png&scale=1`,
      figmaToken
    );
    const nameMap: Record<string, string> = {};
    const firstPage = (fileData as { document?: { children?: { children?: { id: string; name: string }[] }[] } })
      .document?.children?.[0]?.children ?? [];
    firstPage.forEach((n: { id: string; name: string }) => { nameMap[n.id] = n.name; });

    frameImages = Object.entries(renderData.images as Record<string, string>).map(([id, url]) => ({
      name: nameMap[id] ?? id,
      url,
    }));
  }

  // Return structured data — token never included in response
  return NextResponse.json({
    fileName: (fileData as { name?: string }).name ?? "Figma file",
    styles,
    componentNames,
    frameImages,
    frameCount: frameImages.length,
  });
}

export const POST = withSecurity(handler);
