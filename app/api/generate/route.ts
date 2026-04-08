import Anthropic from "@anthropic-ai/sdk";
import { NextRequest, NextResponse } from "next/server";
import { withSecurity, safeLog } from "@/lib/security";
import { activePrompt } from "@/lib/prompts";

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

async function handler(req: NextRequest) {
  const body = await req.json();
  const { images, figmaData, selectedFrames, opts, skillName } = body as {
    images?: { base64: string; mediaType: string; name: string }[];
    figmaData?: {
      fileName: string;
      styles: Record<string, unknown>;
      componentNames: string[];
    };
    selectedFrames?: { name: string; thumbnail: string }[];
    opts?: string[];
    skillName?: string;
  };

  const hasImages = Array.isArray(images) && images.length > 0;
  const hasFigmaData = !!figmaData && Array.isArray(selectedFrames) && selectedFrames.length > 0;

  if (!hasImages && !hasFigmaData) {
    return NextResponse.json({ error: "Provide images or a Figma file." }, { status: 400 });
  }

  safeLog("generate", { hasImages, hasFigmaData, skillName, opts });

  const content: Anthropic.MessageParam["content"] = [];

  // If Figma data: include structured token summary first, then selected frame images
  if (hasFigmaData && figmaData && selectedFrames) {
    content.push({
      type: "text",
      text: `Figma file: "${figmaData.fileName}"

Design tokens:
${JSON.stringify(figmaData.styles, null, 2)}

Component library (${figmaData.componentNames.length} components):
${figmaData.componentNames.join(", ")}

Rendered screens follow:`,
    });

    for (const frame of selectedFrames) {
      content.push({ type: "text", text: `Screen: ${frame.name}` });
      content.push({
        type: "image",
        source: { type: "base64", media_type: "image/png", data: frame.thumbnail },
      });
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
    text: activePrompt.buildPrompt(
      opts ?? Object.keys(activePrompt.sectionPrompts),
      skillName ?? "",
      hasImages ? (images?.length ?? 0) : (selectedFrames?.length ?? 0),
      hasFigmaData
    ),
  });

  const response = await client.messages.create({
    model: "claude-sonnet-4-6",
    max_tokens: 4000,
    messages: [{ role: "user", content }],
  });

  const text = response.content
    .filter((b) => b.type === "text")
    .map((b) => (b as Anthropic.TextBlock).text)
    .join("");

  return NextResponse.json({ skill: text });
}

export const POST = withSecurity(handler);
