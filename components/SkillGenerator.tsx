"use client";

import { useState, useRef, useCallback, useEffect } from "react";
import styles from "./SkillGenerator.module.css";
import { MODELS, DEFAULT_MODEL, getModel } from "@/lib/models";

const MAX_SELECTED_FRAMES = 10;
const MAX_WIDTH = 1200;
const MAX_FILE_SIZE_BYTES = 4 * 1024 * 1024; // 4MB safety margin under the 5MB limit

async function resizeImageForApi(file: File): Promise<{ base64: string; mediaType: string }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);

    img.onload = () => {
      const scale = Math.min(1, MAX_WIDTH / img.width);
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);

      const ctx = canvas.getContext("2d");
      if (!ctx) return reject(new Error("Canvas not supported"));
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

      // Always output PNG — preserves flat color areas without JPEG compression artifacts
      const dataUrl = canvas.toDataURL("image/png");
      const base64 = dataUrl.split(",")[1];

      // If still over limit after resize, reject clearly
      const sizeBytes = Math.ceil(base64.length * 0.75);
      if (sizeBytes > MAX_FILE_SIZE_BYTES) {
        reject(new Error(`${file.name} is too large even after resizing. Try cropping to a specific section of the page.`));
        return;
      }

      URL.revokeObjectURL(objectUrl);
      resolve({ base64, mediaType: "image/png" });
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error(`Failed to load ${file.name}`));
    };

    img.src = objectUrl;
  });
}

async function readFileAsBase64(file: File): Promise<{ base64: string; mediaType: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const result = e.target?.result as string;
      resolve({
        base64: result.split(",")[1],
        mediaType: file.type,
      });
    };
    reader.onerror = () => reject(new Error(`Failed to read ${file.name}`));
    reader.readAsDataURL(file);
  });
}

const OPTS = [
  {
    id: "colors",
    label: "Color system",
    desc: "Full palette as CSS variables, semantic color groups",
  },
  {
    id: "components",
    label: "Component patterns",
    desc: "Every component as a CSS mini-spec",
  },
  {
    id: "spacing",
    label: "Spacing & layout",
    desc: "Concrete px values, grid, container widths",
  },
  {
    id: "antipatterns",
    label: "Anti-patterns",
    desc: "What this design explicitly avoids",
  },
  {
    id: "iconography",
    label: "Iconography",
    desc: "Style, size scale, stroke weight, color rules",
  },
  {
    id: "forms",
    label: "Forms",
    desc: "Input styles, labels, validation, error states",
  },
  {
    id: "datadisplay",
    label: "Data display",
    desc: "Tables, stat cards, lists, key-value patterns",
  },
];

type Tab = "screenshots" | "figma";
type Status = { type: "loading" | "error" | "done"; msg: string } | null;
type ImageData = { id: string; base64: string; mediaType: string; previewUrl: string; name: string };
type FigmaFrame = { id: string; name: string; thumbnail: string };
type FigmaData = {
  fileName: string;
  styles: Record<string, unknown>;
  componentNames: string[];
  frames: FigmaFrame[];
  frameCount: number;
};

export function SkillGenerator() {
  const [tab, setTab] = useState<Tab>("screenshots");

  // Screenshot state
  const [images, setImages] = useState<ImageData[]>([]);
  const [dragging, setDragging] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  // Figma state
  const [figmaUrl, setFigmaUrl] = useState("");
  const [figmaToken, setFigmaToken] = useState("");
  const [figmaData, setFigmaData] = useState<FigmaData | null>(null);
  const [figmaStatus, setFigmaStatus] = useState<Status>(null);
  const [selectedFrameIds, setSelectedFrameIds] = useState<Set<string>>(new Set());
  const [frameCapWarning, setFrameCapWarning] = useState(false);

  // Shared state
  const [skillName, setSkillName] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set(OPTS.map((o) => o.id)));
  const [status, setStatus] = useState<Status>(null);
  const [tokensCss, setTokensCss] = useState("");
  const [skillMd, setSkillMd] = useState("");
  const [outputTab, setOutputTab] = useState<"skill" | "tokens">("skill");
  const [copiedSkill, setCopiedSkill] = useState(false);
  const [copiedTokens, setCopiedTokens] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [selectedModelId, setSelectedModelId] = useState(DEFAULT_MODEL.id);
  const [configuredProviders, setConfiguredProviders] = useState<Record<string, boolean>>({
    anthropic: true, openai: false, google: false,
  });

  const selectedModel = getModel(selectedModelId);

  useEffect(() => {
    fetch("/api/models")
      .then((r) => r.json())
      .then((data) => {
        setConfiguredProviders(data);
        // If current model's provider lost its key, switch to first available
        const current = getModel(selectedModelId);
        if (!data[current.provider]) {
          const first = MODELS.find((m) => data[m.provider]);
          if (first) setSelectedModelId(first.id);
        }
      })
      .catch(() => {});
  }, []);

  // --- Screenshot handlers ---
  const loadFiles = useCallback((files: FileList | File[]) => {
    const maxImages = selectedModel.maxImagesPerRequest;
    const arr = Array.from(files).filter((f) => f.type.startsWith("image/"));
    const processFile = selectedModel.requiresImageResize ? resizeImageForApi : readFileAsBase64;

    arr.forEach(async (file) => {
      if (images.length >= maxImages) return;
      if (images.some((img) => img.name === file.name)) return;

      const previewUrl = URL.createObjectURL(file);

      try {
        const { base64, mediaType } = await processFile(file);
        setUploadError(null);
        setImages((prev) => {
          if (prev.length >= maxImages) return prev;
          if (prev.some((img) => img.name === file.name)) return prev;
          return [...prev, {
            id: `${file.name}-${file.size}`,
            base64,
            mediaType,
            previewUrl,
            name: file.name,
          }];
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : `Failed to process ${file.name}`;
        setUploadError(msg);
        URL.revokeObjectURL(previewUrl);
      }
    });
  }, [images, selectedModel]);

  const removeImage = (id: string) => {
    setImages((prev) => prev.filter((img) => img.id !== id));
    if (fileRef.current) fileRef.current.value = "";
  };

  // --- Figma handlers ---
  const connectFigma = async () => {
    if (!figmaUrl.trim() || !figmaToken.trim()) return;
    setFigmaStatus({ type: "loading", msg: "Connecting to Figma..." });
    setFigmaData(null);
    setSelectedFrameIds(new Set());
    setFrameCapWarning(false);

    try {
      const res = await fetch("/api/figma", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        // Token goes server-side only — never stored client-side beyond this call
        body: JSON.stringify({ figmaUrl: figmaUrl.trim(), figmaToken: figmaToken.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setFigmaData(data);
      // Default: all frames selected
      setSelectedFrameIds(new Set(data.frames.map((f: FigmaFrame) => f.id)));
      setFigmaStatus({ type: "done", msg: "" });
      // Clear token from component state immediately after successful fetch
      setFigmaToken("");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Connection failed";
      setFigmaStatus({ type: "error", msg });
    }
  };

  const toggleFrame = (id: string) => {
    setSelectedFrameIds((prev) => {
      if (prev.has(id)) {
        setFrameCapWarning(false);
        const next = new Set(prev);
        next.delete(id);
        return next;
      }
      if (prev.size >= MAX_SELECTED_FRAMES) {
        setFrameCapWarning(true);
        return prev;
      }
      setFrameCapWarning(false);
      const next = new Set(prev);
      next.add(id);
      return next;
    });
  };

  const selectAllFrames = () => {
    if (!figmaData) return;
    const allIds = figmaData.frames.map((f) => f.id);
    // If more than cap, just select up to cap
    setSelectedFrameIds(new Set(allIds.slice(0, MAX_SELECTED_FRAMES)));
    setFrameCapWarning(allIds.length > MAX_SELECTED_FRAMES);
  };

  const clearFrames = () => {
    setSelectedFrameIds(new Set());
    setFrameCapWarning(false);
  };

  // --- Shared handlers ---
  const toggleOpt = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const canGenerate =
    configuredProviders[selectedModel.provider] &&
    ((tab === "screenshots" && images.length > 0) ||
    (tab === "figma" && !!figmaData && selectedFrameIds.size > 0));

  const generate = async () => {
    const screenCount = tab === "screenshots" ? images.length : selectedFrameIds.size;
    setStatus({ type: "loading", msg: `Analyzing ${screenCount > 1 ? `${screenCount} screens` : "design"}...` });
    setSkillMd("");
    setTokensCss("");

    try {
      const body =
        tab === "screenshots"
          ? {
              images: images.map((img) => ({ base64: img.base64, mediaType: img.mediaType, name: img.name })),
              opts: [...selected],
              skillName,
              modelId: selectedModelId,
            }
          : {
              figmaData: {
                fileName: figmaData!.fileName,
                styles: figmaData!.styles,
                componentNames: figmaData!.componentNames,
              },
              selectedFrames: figmaData!.frames
                .filter((f) => selectedFrameIds.has(f.id))
                .map((f) => ({ name: f.name, thumbnail: f.thumbnail })),
              opts: [...selected],
              skillName,
              modelId: selectedModelId,
            };

      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      if (!data.skillMd || !data.tokensCss) throw new Error("Empty response");

      setSkillMd(data.skillMd);
      setTokensCss(data.tokensCss);
      setOutputTab("skill");
      setStatus({ type: "done", msg: "" });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Unknown error";
      setStatus({ type: "error", msg });
    }
  };

  const copySkill = () => {
    navigator.clipboard.writeText(skillMd);
    setCopiedSkill(true);
    setTimeout(() => setCopiedSkill(false), 1500);
  };

  const copyTokens = () => {
    navigator.clipboard.writeText(tokensCss);
    setCopiedTokens(true);
    setTimeout(() => setCopiedTokens(false), 1500);
  };

  const downloadSkill = () => {
    const blob = new Blob([skillMd], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${skillName || "design-system"}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const downloadTokens = () => {
    const blob = new Blob([tokensCss], { type: "text/css" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "tokens.css";
    a.click();
    URL.revokeObjectURL(url);
  };

  const canAddMore = images.length < selectedModel.maxImagesPerRequest;

  const dropSubLabel = selectedModel.requiresImageResize
    ? `PNG, JPG, WebP · up to ${selectedModel.maxImagesPerRequest} screens · auto-resized to 1200px`
    : `PNG, JPG, WebP · up to ${selectedModel.maxImagesPerRequest} screens · full resolution supported`;

  return (
    <div className={styles.container}>
      {/* Header */}
      <div className={styles.header}>
        <h1 className={styles.title}>Design Skills Generator</h1>
        <p className={styles.subtitle}>
          Turn your wireframes into a design system your AI coding agent can actually follow.
        </p>
        <p className={styles.description}>
          Upload screenshots from your wireframe set or connect a Figma file. The tool analyzes your
          screens together and extracts a <code>SKILL.md</code> encoding your color system, typography,
          component rules, and anti-patterns. Drop it in <code>.agents/skills/</code> and Cursor,
          Copilot, Windsurf, and Claude Code will use it automatically.
        </p>
      </div>

      {/* Model selector */}
      <div className={styles.modelSelector}>
        <div className={styles.sectionLabel}>Model</div>
        <div className={styles.modelGrid}>
          {MODELS.map((model) => {
            const isConfigured = configuredProviders[model.provider];
            const isSelected = selectedModelId === model.id;
            const providerClass =
              model.provider === "anthropic" ? styles.providerAnthropic
              : model.provider === "openai" ? styles.providerOpenai
              : styles.providerGoogle;
            return (
              <div
                key={model.id}
                className={`${styles.modelCard} ${isSelected ? styles.modelCardSelected : ""} ${!isConfigured ? styles.modelCardDisabled : ""}`}
                onClick={() => isConfigured && setSelectedModelId(model.id)}
                title={!isConfigured ? "API key not configured" : undefined}
              >
                <div className={styles.modelCardHeader}>
                  <span className={styles.modelName}>{model.name}</span>
                  <span className={`${styles.providerBadge} ${providerClass}`}>{model.provider}</span>
                </div>
                <div className={styles.modelDesc}>{model.description}</div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Tabs */}
      <div className={styles.tabs}>
        <button
          className={`${styles.tab} ${tab === "screenshots" ? styles.tabActive : ""}`}
          onClick={() => setTab("screenshots")}
        >
          Screenshots
        </button>
        <button
          className={`${styles.tab} ${tab === "figma" ? styles.tabActive : ""}`}
          onClick={() => setTab("figma")}
        >
          Figma file
        </button>
      </div>

      {/* Screenshot tab */}
      {tab === "screenshots" && (
        <>
          <div
            className={`${styles.dropZone} ${dragging ? styles.dragging : ""} ${images.length > 0 ? styles.hasImages : ""}`}
            onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => { e.preventDefault(); setDragging(false); loadFiles(e.dataTransfer.files); }}
            onClick={() => canAddMore && fileRef.current?.click()}
          >
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              multiple
              style={{ display: "none" }}
              onChange={(e) => e.target.files && loadFiles(e.target.files)}
            />
            {images.length === 0 ? (
              <div className={styles.dropContent}>
                <div className={styles.dropIcon}>↑</div>
                <div className={styles.dropLabel}>Drop screenshots here</div>
                <div className={styles.dropSub}>{dropSubLabel}</div>
              </div>
            ) : (
              <div className={styles.imageGrid}>
                {images.map((img) => (
                  <div key={img.id} className={styles.thumb}>
                    <img src={img.previewUrl} alt={img.name} />
                    <button
                      className={styles.thumbRemove}
                      onClick={(e) => { e.stopPropagation(); removeImage(img.id); }}
                    >×</button>
                    <div className={styles.thumbName}>{img.name.replace(/\.[^.]+$/, "")}</div>
                  </div>
                ))}
                {canAddMore && (
                  <div className={styles.thumbAdd} onClick={() => fileRef.current?.click()}>
                    <span>+</span>
                    <span className={styles.thumbAddLabel}>Add more</span>
                  </div>
                )}
              </div>
            )}
          </div>
          {images.length > 0 && (
            <div className={styles.imageCount}>
              {images.length} screen{images.length !== 1 ? "s" : ""} loaded
              {images.length >= selectedModel.maxImagesPerRequest && <span className={styles.maxNote}> · maximum reached</span>}
            </div>
          )}
          {uploadError && (
            <div className={styles.errorMsg} style={{ marginTop: 8 }}>{uploadError}</div>
          )}
        </>
      )}

      {/* Figma tab */}
      {tab === "figma" && (
        <div className={styles.figmaPanel}>
          <div className={styles.fieldGroup}>
            <label className={styles.fieldLabel}>Figma file URL</label>
            <input
              className={styles.input}
              type="url"
              value={figmaUrl}
              onChange={(e) => setFigmaUrl(e.target.value)}
              placeholder="https://www.figma.com/file/..."
              disabled={!!figmaData}
            />
          </div>
          <div className={styles.fieldGroup}>
            <label className={styles.fieldLabel}>
              Personal access token
              <a
                className={styles.tokenHelp}
                href="https://www.figma.com/developers/api#authentication"
                target="_blank"
                rel="noopener noreferrer"
              >
                How to get one ↗
              </a>
            </label>
            <input
              className={styles.input}
              type="password"
              value={figmaToken}
              onChange={(e) => setFigmaToken(e.target.value)}
              placeholder="figd_..."
              disabled={!!figmaData}
              autoComplete="off"
            />
            <div className={styles.tokenNote}>
              Your token is sent directly to the Figma API and never stored or logged.
            </div>
          </div>

          {!figmaData ? (
            <button
              className={styles.connectBtn}
              onClick={connectFigma}
              disabled={!figmaUrl.trim() || !figmaToken.trim() || figmaStatus?.type === "loading"}
            >
              {figmaStatus?.type === "loading" ? figmaStatus.msg : "Connect Figma ↗"}
            </button>
          ) : (
            <>
              <div className={styles.figmaConnected}>
                <div className={styles.figmaConnectedInner}>
                  <span className={styles.figmaConnectedDot} />
                  <span className={styles.figmaConnectedName}>{figmaData.fileName}</span>
                  <span className={styles.figmaConnectedMeta}>
                    {figmaData.frameCount} frame{figmaData.frameCount !== 1 ? "s" : ""} · {figmaData.componentNames.length} components
                  </span>
                </div>
                <button
                  className={styles.figmaDisconnect}
                  onClick={() => { setFigmaData(null); setFigmaStatus(null); setFigmaUrl(""); setSelectedFrameIds(new Set()); setFrameCapWarning(false); }}
                >
                  Disconnect
                </button>
              </div>

              {/* Frame picker */}
              <div className={styles.framePicker}>
                <div className={styles.framePickerHeader}>
                  <span className={styles.framePickerCount}>
                    {selectedFrameIds.size} of {figmaData.frames.length} frame{figmaData.frames.length !== 1 ? "s" : ""} selected
                  </span>
                  <div className={styles.framePickerControls}>
                    <button className={styles.framePickerBtn} onClick={selectAllFrames}>Select all</button>
                    <button className={styles.framePickerBtn} onClick={clearFrames}>Clear</button>
                  </div>
                </div>

                {frameCapWarning && (
                  <div className={styles.frameCapWarning}>
                    Maximum {MAX_SELECTED_FRAMES} frames — deselect one to pick another.
                  </div>
                )}

                <div className={styles.frameGrid}>
                  {figmaData.frames.map((frame) => {
                    const isSelected = selectedFrameIds.has(frame.id);
                    return (
                      <div
                        key={frame.id}
                        className={`${styles.frameThumb} ${isSelected ? styles.frameThumbSelected : ""}`}
                        onClick={() => toggleFrame(frame.id)}
                      >
                        {frame.thumbnail ? (
                          <img
                            className={styles.frameThumbImg}
                            src={`data:image/png;base64,${frame.thumbnail}`}
                            alt={frame.name}
                          />
                        ) : (
                          <div className={styles.frameThumbPlaceholder} />
                        )}
                        {isSelected && <div className={styles.frameThumbCheck}>✓</div>}
                        <div className={styles.frameThumbName}>{frame.name}</div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {figmaStatus?.type === "error" && (
            <div className={styles.errorMsg}>{figmaStatus.msg}</div>
          )}
        </div>
      )}

      {/* Options */}
      <div className={styles.sectionLabel} style={{ marginTop: 28 }}>What to extract</div>
      <div className={styles.alwaysNote}>
        Always included: typography, interaction states, responsive behaviour,
        page layout templates, navigation patterns, feedback &amp; status patterns
      </div>
      <div className={styles.optGrid}>
        {OPTS.map((opt) => (
          <div
            key={opt.id}
            className={`${styles.optCard} ${selected.has(opt.id) ? styles.optSelected : ""}`}
            onClick={() => toggleOpt(opt.id)}
          >
            <div className={styles.optLabel}>{opt.label}</div>
            <div className={styles.optDesc}>{opt.desc}</div>
          </div>
        ))}
      </div>

      {/* Skill name */}
      <div className={styles.sectionLabel}>Output filename</div>
      <input
        className={styles.input}
        type="text"
        value={skillName}
        onChange={(e) => setSkillName(e.target.value)}
        placeholder="design-system"
        style={{ marginBottom: 16 }}
      />

      {/* Generate */}
      <button
        className={styles.genBtn}
        onClick={generate}
        disabled={!canGenerate || status?.type === "loading"}
      >
        {status?.type === "loading"
          ? status.msg
          : `Generate SKILL.md ↗`}
      </button>

      {status?.type === "error" && (
        <div className={styles.errorMsg} style={{ marginTop: 10 }}>Error: {status.msg}</div>
      )}

      {/* Output */}
      {(skillMd || tokensCss) && (
        <div className={styles.outputSection}>
          <div className={styles.outputTabs}>
            <button
              className={`${styles.outputTab} ${outputTab === "skill" ? styles.outputTabActive : ""}`}
              onClick={() => setOutputTab("skill")}
            >
              SKILL.md
            </button>
            <button
              className={`${styles.outputTab} ${outputTab === "tokens" ? styles.outputTabActive : ""}`}
              onClick={() => setOutputTab("tokens")}
            >
              tokens.css
            </button>
            <div className={styles.outputTabActions}>
              {outputTab === "skill" ? (
                <>
                  <button className={styles.actionBtn} onClick={copySkill}>{copiedSkill ? "Copied!" : "Copy"}</button>
                  <button className={styles.downloadBtn} onClick={downloadSkill}>↓ Download SKILL.md</button>
                </>
              ) : (
                <>
                  <button className={styles.actionBtn} onClick={copyTokens}>{copiedTokens ? "Copied!" : "Copy"}</button>
                  <button className={styles.downloadBtn} onClick={downloadTokens}>↓ Download tokens.css</button>
                </>
              )}
            </div>
          </div>
          <pre className={styles.outputBox}>
            {outputTab === "skill" ? skillMd : tokensCss}
          </pre>

          <div className={styles.installBox}>
            <div className={styles.installTitle}>How to install</div>
            <div className={styles.installStep}>
              <div className={styles.stepNum}>1</div>
              <div className={styles.stepBody}>
                <div className={styles.stepLabel}>Save tokens.css to your project</div>
                <code className={styles.codeLine}>src/styles/tokens.css</code>
                <div className={styles.stepNote}>
                  Import it once at the root of your app — <code>import &apos;./tokens.css&apos;</code> or <code>@import &apos;./tokens.css&apos;</code> in your global stylesheet.
                </div>
              </div>
            </div>
            <div className={styles.installStep}>
              <div className={styles.stepNum}>2</div>
              <div className={styles.stepBody}>
                <div className={styles.stepLabel}>Save SKILL.md to your project</div>
                <code className={styles.codeLine}>
                  .agents/skills/{skillName || "design-system"}/SKILL.md
                </code>
                <div className={styles.stepNote}>
                  Cursor, Copilot, Windsurf, and Claude Code pick this up automatically.
                </div>
              </div>
            </div>
            <div className={styles.installStep}>
              <div className={styles.stepNum}>3</div>
              <div className={styles.stepBody}>
                <div className={styles.stepLabel}>Start building — your agent knows your design system and your codebase has the token values</div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
