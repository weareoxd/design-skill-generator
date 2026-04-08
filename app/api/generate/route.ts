import Anthropic from "@anthropic-ai/sdk";
import { NextRequest, NextResponse } from "next/server";
import { withSecurity, safeLog } from "@/lib/security";

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

const SECTION_PROMPTS: Record<string, string> = {
  colors: "COLOR SYSTEM: Extract exact colors with hex values. List background, surface, text, accent, and border colors. Note which colors are never used.",
  typography: "TYPOGRAPHY: Identify font families, weights, sizes for h1/h2/body/label/caption. Note forbidden font choices.",
  components: "COMPONENTS: Identify every recurring component. Include specific px values for border-radius, shadow rules, padding density.",
  antipatterns: "ANTI-PATTERNS: List what this design explicitly avoids. What generic AI UI tropes does it reject? Be specific.",
  spacing: "SPACING & LAYOUT: Describe spatial rhythm, grid structure, consistent padding patterns, container widths.",
  personality: "DESIGN PERSONALITY: 2-3 sentences on the overall feel. What products does it resemble? What makes it distinctive?",
};

function buildPrompt(opts: string[], skillName: string, screenCount: number, hasFigmaData: boolean) {
  const sections = opts.map((o) => SECTION_PROMPTS[o]).filter(Boolean).join("\n\n");
  const name = skillName || "design-system";

  const contextNote = hasFigmaData
    ? `You have been given structured design token data from Figma (colors, text styles, components) alongside rendered frame images. Use the structured data for exact values and the images for visual context, layout feel, and patterns the API doesn't capture.`
    : screenCount > 1
    ? `You have been given ${screenCount} screens from the same design system. Analyze them together — consistent patterns are system rules, variations are noted as such.`
    : `Analyze the uploaded design screenshot carefully.`;

  return `You are a senior design systems engineer. ${contextNote}

Extract the following:
${sections}

Output a complete SKILL.md. Be specific, opinionated, use real values.

---
name: ${name}
description: [1 sentence: when should an AI coding agent load this skill?]
---

# ${name}

[2-3 sentence overview of the design philosophy]

## Design personality

[Aesthetic direction, feel, reference points]

## Color system

[Colors with hex values, usage rules, what to never use]

## Typography

[Font families, hierarchy rules, forbidden choices]

## Component rules

[Every component with specific px values — radius, shadow, padding]

## Spacing & layout

[Spatial rhythm, grid, density]

## Hard no — never do these

[Specific banned patterns]

## Quick reference

| Property | Value |
|----------|-------|
| Primary color | ... |
| Border radius | ... |
| Font | ... |
| Shadow | ... |
| Spacing base | ... |`;
}

async function handler(req: NextRequest) {
  const body = await req.json();
  const { images, figmaData, opts, skillName } = body as {
    images?: { base64: string; mediaType: string; name: string }[];
    figmaData?: {
      fileName: string;
      styles: Record<string, unknown>;
      componentNames: string[];
      frameImages: { name: string; url: string }[];
    };
    opts?: string[];
    skillName?: string;
  };

  const hasImages = Array.isArray(images) && images.length > 0;
  const hasFigmaData = !!figmaData?.frameImages?.length;

  if (!hasImages && !hasFigmaData) {
    return NextResponse.json({ error: "Provide images or a Figma file." }, { status: 400 });
  }

  safeLog("generate", { hasImages, hasFigmaData, skillName, opts });

  const content: Anthropic.MessageParam["content"] = [];

  // If Figma data: include structured token summary first, then images
  if (hasFigmaData && figmaData) {
    content.push({
      type: "text",
      text: `Figma file: "${figmaData.fileName}"

Design tokens:
${JSON.stringify(figmaData.styles, null, 2)}

Component library (${figmaData.componentNames.length} components):
${figmaData.componentNames.join(", ")}

Rendered screens follow:`,
    });

    // Fetch each frame image and convert to base64
    for (const frame of figmaData.frameImages) {
      try {
        const imgRes = await fetch(frame.url);
        const buffer = await imgRes.arrayBuffer();
        const base64 = Buffer.from(buffer).toString("base64");
        content.push({ type: "text", text: `Screen: ${frame.name}` });
        content.push({
          type: "image",
          source: { type: "base64", media_type: "image/png", data: base64 },
        });
      } catch {
        // Skip frames that fail to load — don't halt the whole request
      }
    }
  }

  // If direct image uploads
  if (hasImages && images) {
    images.forEach((img, i) => {
      content.push({ type: "text", text: `Screen ${i + 1} — ${img.name.replace(/\.[^.]+$/, "")}:` });
      content.push({
        type: "image",
        source: { type: "base64", media_type: img.mediaType as "image/png" | "image/jpeg" | "image/webp", data: img.base64 },
      });
    });
  }

  content.push({
    type: "text",
    text: buildPrompt(
      opts ?? Object.keys(SECTION_PROMPTS),
      skillName ?? "",
      hasImages ? (images?.length ?? 0) : (figmaData?.frameImages.length ?? 0),
      hasFigmaData
    ),
  });

  const response = await client.messages.create({
    model: "claude-sonnet-4-6",
    max_tokens: 2000,
    messages: [{ role: "user", content }],
  });

  const text = response.content
    .filter((b) => b.type === "text")
    .map((b) => (b as Anthropic.TextBlock).text)
    .join("");

  return NextResponse.json({ skill: text });
}

export const POST = withSecurity(handler);
