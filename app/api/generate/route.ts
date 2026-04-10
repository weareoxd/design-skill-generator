import Anthropic from "@anthropic-ai/sdk";
import OpenAI from "openai";
import { GoogleGenerativeAI } from "@google/generative-ai";
import { NextRequest, NextResponse } from "next/server";
import { withSecurity, safeLog } from "@/lib/security";
import { activePrompt } from "@/lib/prompts";
import { getModel } from "@/lib/models";
import sharp from "sharp";

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
const google = new GoogleGenerativeAI(process.env.GOOGLE_API_KEY ?? "");

const API_IMAGE_LIMIT_BYTES = 4 * 1024 * 1024;

async function ensureWithinLimit(
  base64: string,
  mediaType: string
): Promise<{ base64: string; mediaType: string }> {
  const sizeBytes = Math.ceil(base64.length * 0.75);
  if (sizeBytes <= API_IMAGE_LIMIT_BYTES) {
    return { base64, mediaType };
  }

  const buffer = Buffer.from(base64, "base64");
  const resized = await sharp(buffer)
    .resize({ width: 1200, withoutEnlargement: true })
    .png()
    .toBuffer();

  const resizedBase64 = resized.toString("base64");
  const resizedSize = Math.ceil(resizedBase64.length * 0.75);

  if (resizedSize > API_IMAGE_LIMIT_BYTES) {
    const smaller = await sharp(buffer)
      .resize({ width: 800, withoutEnlargement: true })
      .png()
      .toBuffer();
    return { base64: smaller.toString("base64"), mediaType: "image/png" };
  }

  return { base64: resizedBase64, mediaType: "image/png" };
}

type ContentBlock = {
  text?: string;
  imageBase64?: string;
  imageMediaType?: string;
};

async function callModel(
  modelId: string,
  content: ContentBlock[],
  maxTokens: number
): Promise<string> {
  const model = getModel(modelId);

  if (model.provider === "anthropic") {
    const anthropicContent: Anthropic.MessageParam["content"] = content.map((c) => {
      if (c.imageBase64) {
        return {
          type: "image" as const,
          source: {
            type: "base64" as const,
            media_type: c.imageMediaType as "image/png" | "image/jpeg" | "image/webp",
            data: c.imageBase64,
          },
        };
      }
      return { type: "text" as const, text: c.text ?? "" };
    });

    const response = await anthropic.messages.create(
      {
        model: modelId,
        max_tokens: maxTokens,
        messages: [{ role: "user", content: anthropicContent }],
      },
      { headers: { "anthropic-beta": "output-128k-2025-02-19" } }
    );

    return response.content
      .filter((b) => b.type === "text")
      .map((b) => (b as Anthropic.TextBlock).text)
      .join("");
  }

  if (model.provider === "openai") {
    const openaiContent: OpenAI.Chat.ChatCompletionContentPart[] = content.map((c) => {
      if (c.imageBase64) {
        return {
          type: "image_url" as const,
          image_url: {
            url: `data:${c.imageMediaType};base64,${c.imageBase64}`,
            detail: "high" as const,
          },
        };
      }
      return { type: "text" as const, text: c.text ?? "" };
    });

    const response = await openai.chat.completions.create({
      model: modelId,
      max_tokens: maxTokens,
      messages: [{ role: "user", content: openaiContent }],
    });

    return response.choices[0]?.message?.content ?? "";
  }

  if (model.provider === "google") {
    const geminiModel = google.getGenerativeModel({ model: modelId });

    const parts = content.map((c) => {
      if (c.imageBase64) {
        return {
          inlineData: {
            mimeType: c.imageMediaType ?? "image/png",
            data: c.imageBase64,
          },
        };
      }
      return { text: c.text ?? "" };
    });

    const response = await geminiModel.generateContent(parts);
    return response.response.text();
  }

  throw new Error(`Unknown provider for model: ${modelId}`);
}

async function handler(req: NextRequest) {
  const body = await req.json();
  const { images, figmaData, selectedFrames, opts, skillName, modelId: rawModelId } = body as {
    images?: { base64: string; mediaType: string; name: string }[];
    figmaData?: {
      fileName: string;
      styles: Record<string, unknown>;
      componentNames: string[];
    };
    selectedFrames?: { name: string; thumbnail: string }[];
    opts?: string[];
    skillName?: string;
    modelId?: string;
  };

  const modelId = rawModelId ?? "claude-sonnet-4-6";
  const model = getModel(modelId);

  const hasImages = Array.isArray(images) && images.length > 0;
  const hasFigmaData = !!figmaData && Array.isArray(selectedFrames) && selectedFrames.length > 0;

  if (!hasImages && !hasFigmaData) {
    return NextResponse.json({ error: "Provide images or a Figma file." }, { status: 400 });
  }

  safeLog("generate", { hasImages, hasFigmaData, skillName, opts, modelId });

  const content: ContentBlock[] = [];

  // If Figma data: include structured token summary first, then selected frame images
  if (hasFigmaData && figmaData && selectedFrames) {
    content.push({
      text: `Figma file: "${figmaData.fileName}"

Design tokens:
${JSON.stringify(figmaData.styles, null, 2)}

Component library (${figmaData.componentNames.length} components):
${figmaData.componentNames.join(", ")}

Rendered screens follow:`,
    });

    for (const frame of selectedFrames) {
      const safe = model.requiresImageResize
        ? await ensureWithinLimit(frame.thumbnail, "image/png")
        : { base64: frame.thumbnail, mediaType: "image/png" };
      content.push({ text: `Screen: ${frame.name}` });
      content.push({ imageBase64: safe.base64, imageMediaType: safe.mediaType });
    }
  }

  // If direct image uploads
  if (hasImages && images) {
    for (const [i, img] of images.entries()) {
      const safe = model.requiresImageResize
        ? await ensureWithinLimit(img.base64, img.mediaType)
        : { base64: img.base64, mediaType: img.mediaType };
      content.push({ text: `Screen ${i + 1} — ${img.name.replace(/\.[^.]+$/, "")}:` });
      content.push({ imageBase64: safe.base64, imageMediaType: safe.mediaType });
    }
  }

  content.push({
    text: activePrompt.buildPrompt(
      opts ?? Object.keys(activePrompt.sectionPrompts),
      skillName ?? "",
      hasImages ? (images?.length ?? 0) : (selectedFrames?.length ?? 0),
      hasFigmaData
    ),
  });

  const raw = await callModel(modelId, content, model.maxOutputTokens);

  function parseResponse(text: string): { tokensCss: string; skillMd: string } {
    const rawCss = text.split("===TOKENS_CSS===")[1]?.split("===SKILL_MD===")[0]?.trim() ?? "";
    const skillMd = text.split("===SKILL_MD===")[1]?.trim() ?? "";
    // Strip markdown code fences the model sometimes wraps around the CSS block
    const tokensCss = rawCss.replace(/^```(?:css)?\s*\n?/, "").replace(/\n?```\s*$/, "").trim();
    return { tokensCss, skillMd };
  }

  const { tokensCss, skillMd } = parseResponse(raw);

  if (!tokensCss) return NextResponse.json({ error: "Failed to parse tokens.css from response." }, { status: 500 });
  if (!skillMd) return NextResponse.json({ error: "Failed to parse SKILL.md from response." }, { status: 500 });

  return NextResponse.json({ tokensCss, skillMd });
}

export const POST = withSecurity(handler);
