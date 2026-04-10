export type ModelProvider = "anthropic" | "openai" | "google";

export type Model = {
  id: string;
  name: string;
  provider: ModelProvider;
  description: string;
  maxImageSizeBytes: number | null; // null = no practical limit
  requiresImageResize: boolean;
  maxImagesPerRequest: number;
  maxOutputTokens: number;
};

export const MODELS: Model[] = [
  {
    id: "claude-sonnet-4-6",
    name: "Claude Sonnet 4.6",
    provider: "anthropic",
    description: "Best for structured output and following complex prompt templates",
    maxImageSizeBytes: 5 * 1024 * 1024,
    requiresImageResize: true,
    maxImagesPerRequest: 10,
    maxOutputTokens: 16000,
  },
  {
    id: "claude-opus-4-6",
    name: "Claude Opus 4.6",
    provider: "anthropic",
    description: "Most accurate visual analysis — best color and component extraction",
    maxImageSizeBytes: 5 * 1024 * 1024,
    requiresImageResize: true,
    maxImagesPerRequest: 10,
    maxOutputTokens: 16000,
  },
  {
    id: "gpt-4o",
    name: "GPT-4o",
    provider: "openai",
    description: "50MB total payload — handles full-resolution screenshots without resizing",
    maxImageSizeBytes: null,
    requiresImageResize: false,
    maxImagesPerRequest: 10,
    maxOutputTokens: 8000,
  },
  {
    id: "gemini-2.5-flash",
    name: "Gemini 2.5 Flash",
    provider: "google",
    description: "100MB inline limit — largest image support, fast processing",
    maxImageSizeBytes: null,
    requiresImageResize: false,
    maxImagesPerRequest: 10,
    maxOutputTokens: 8000,
  },
  {
    id: "gemini-2.5-pro",
    name: "Gemini 2.5 Pro",
    provider: "google",
    description: "Google's most capable model — best for complex multi-screen analysis",
    maxImageSizeBytes: null,
    requiresImageResize: false,
    maxImagesPerRequest: 10,
    maxOutputTokens: 8000,
  },
];

export const DEFAULT_MODEL = MODELS[0];

export function getModel(id: string): Model {
  return MODELS.find((m) => m.id === id) ?? DEFAULT_MODEL;
}
