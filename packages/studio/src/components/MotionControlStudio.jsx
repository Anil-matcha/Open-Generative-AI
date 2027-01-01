"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import toast, { Toaster } from "react-hot-toast";
import {
  FiArrowDown,
  FiBookmark,
  FiCheck,
  FiChevronDown,
  FiClock,
  FiDownload,
  FiFolder,
  FiGrid,
  FiImage,
  FiInfo,
  FiList,
  FiLoader,
  FiMaximize2,
  FiRepeat,
  FiSearch,
  FiSliders,
  FiTrash2,
  FiUploadCloud,
  FiVideo,
  FiVolume2,
  FiVolumeX,
  FiX,
} from "react-icons/fi";
import { processMotionControl, uploadFile } from "../muapi.js";
import { formatErrorMessage } from "../utils/formatError.js";
import { scopedPersistKey, migrateLegacyPersistKey } from "../persistKey.js";
import MobileGenerationActions, {
  GenerationCopyButtons,
} from "./MobileGenerationActions.jsx";
import UploadedMediaDropdown, {
  useUploadedMediaLibrary,
} from "./UploadedMediaDropdown.jsx";
import { GenerationCost } from "../costEstimate.js";
import { motionControlModels, getMotionControlModelById } from "../models.js";
import {
  MAX_IMAGE_SIZE_BYTES,
  MAX_VIDEO_SIZE_BYTES,
  buildMotionControlPayload,
  clampDurationForModel,
  normalizeAspectRatioForModel,
  trimCharacterImagesForModel,
  validateMotionControlInputs,
} from "../utils/motionControlConfig.js";
import en from "../messages/en/motionControlStudio.json";
import zh from "../messages/zh/motionControlStudio.json";
import cs from "../messages/cs/motionControlStudio.json";
import { resolveCopy } from "../i18nUtils";

const MOTION_TOASTER_ID = "motion-control-studio";

const UPLOAD_STATE = {
  IDLE: "idle",
  UPLOADING: "uploading",
  READY: "ready",
};

async function downloadFile(url, filename) {
  try {
    const res = await fetch(url);
    const blob = await res.blob();
    const blobUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = blobUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(blobUrl);
  } catch {
    window.open(url, "_blank");
  }
}

// ---------------------------------------------------------------------------
// Viewport-safe 'i' Info Tooltip (inverted contrast per theme)
// ---------------------------------------------------------------------------
function InfoTooltip({ text, label }) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState({
    top: 0,
    left: 0,
    below: false,
    width: 256,
  });
  const triggerRef = useRef(null);
  const tooltipId = useId();

  if (!text || String(text).trim() === "") return null;

  const updateCoords = () => {
    const el = triggerRef.current;
    if (!el || typeof window === "undefined") return;
    const rect = el.getBoundingClientRect();
    const width = Math.min(264, window.innerWidth - 24);
    const below = rect.top < 120;
    const top = below ? rect.bottom + 8 : rect.top - 8;
    const left = Math.min(
      Math.max(12, rect.left - 8),
      window.innerWidth - width - 12,
    );
    setCoords({ top, left, below, width });
  };

  return (
    <span className="relative inline-flex items-center">
      <button
        ref={triggerRef}
        type="button"
        aria-label={label || "More info"}
        aria-describedby={open ? tooltipId : undefined}
        onMouseEnter={() => {
          updateCoords();
          setOpen(true);
        }}
        onMouseLeave={() => setOpen(false)}
        onFocus={() => {
          updateCoords();
          setOpen(true);
        }}
        onBlur={() => setOpen(false)}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (open) setOpen(false);
          else {
            updateCoords();
            setOpen(true);
          }
        }}
        className="inline-flex h-4 w-4 items-center justify-center rounded-full text-white/40 transition hover:text-white focus:outline-none focus-visible:ring-1 focus-visible:ring-[#edff52] light:!text-zinc-500 light:hover:!text-zinc-900"
      >
        <FiInfo size={12} aria-hidden="true" />
      </button>
      {open && (
        <span
          id={tooltipId}
          role="tooltip"
          style={{
            top: `${coords.top}px`,
            left: `${coords.left}px`,
            width: `${coords.width}px`,
            transform: coords.below ? "translateY(0)" : "translateY(-100%)",
          }}
          className="pointer-events-none fixed z-[140] rounded-lg border border-zinc-200 bg-white px-2.5 py-2 text-[11px] font-normal leading-relaxed text-zinc-900 shadow-xl light:!border-zinc-700 light:!bg-zinc-900 light:!text-white"
        >
          {text}
        </span>
      )}
    </span>
  );
}

// ---------------------------------------------------------------------------
// Aspect Ratio Proportion Glyph & Upward Dropdown
// ---------------------------------------------------------------------------
function AspectRatioGlyph({ ratio }) {
  const dimensions = {
    "16:9": { w: 13, h: 8 },
    "9:16": { w: 7, h: 12 },
    "1:1": { w: 11, h: 11 },
    "4:3": { w: 12, h: 9 },
    "3:4": { w: 9, h: 12 },
    "21:9": { w: 14, h: 6 },
    "9:21": { w: 6, h: 14 },
  }[ratio] || { w: 11, h: 9 };

  return (
    <span
      aria-hidden="true"
      style={{ width: `${dimensions.w}px`, height: `${dimensions.h}px` }}
      className="inline-block shrink-0 rounded-[2px] border border-current opacity-70"
    />
  );
}

function AspectRatioDropdown({ label, tooltip, value, options, onChange }) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    const handleEscape = (e) => {
      if (e.key === "Escape") setIsOpen(false);
    };
    window.addEventListener("pointerdown", handleOutside);
    window.addEventListener("keydown", handleEscape);
    return () => {
      window.removeEventListener("pointerdown", handleOutside);
      window.removeEventListener("keydown", handleEscape);
    };
  }, [isOpen]);

  return (
    <div ref={containerRef} className="space-y-1.5">
      <div className="flex items-center gap-1.5">
        <span className="text-xs font-medium text-white/80 light:!text-zinc-700">
          {label}
        </span>
        <InfoTooltip text={tooltip} label={label} />
      </div>
      <div className="relative">
        <button
          type="button"
          aria-haspopup="listbox"
          aria-expanded={isOpen}
          onClick={() => setIsOpen((prev) => !prev)}
          className={`flex w-full min-w-0 items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-xs font-medium outline-none transition ${
            isOpen
              ? "border-[#edff52]/55 bg-[#edff52]/[0.06] text-white light:!border-[#718400]/45 light:!bg-[#718400]/[0.06] light:!text-zinc-900"
              : "border-white/10 bg-[#111112] text-white hover:border-white/20 light:!border-zinc-200 light:!bg-white light:!text-zinc-900 light:hover:!border-zinc-300"
          }`}
        >
          <span className="flex min-w-0 items-center gap-2">
            <AspectRatioGlyph ratio={value} />
            <span className="truncate capitalize">{value}</span>
          </span>
          <FiChevronDown
            size={14}
            aria-hidden="true"
            className={`shrink-0 text-current/50 transition-transform ${
              isOpen ? "rotate-180" : ""
            }`}
          />
        </button>

        {isOpen && (
          <div
            role="listbox"
            aria-label={label}
            className="audio-dropdown-panel absolute bottom-full left-0 right-0 z-50 mb-1.5 rounded-lg border border-white/10 bg-[#141417] p-1.5 shadow-2xl light:!border-zinc-200 light:!bg-white"
          >
            <div className="custom-scrollbar flex max-h-56 flex-col gap-0.5 overflow-y-auto">
              {options.map((ratio) => {
                const isSelected = value === ratio;
                return (
                  <button
                    key={ratio}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => {
                      onChange(ratio);
                      setIsOpen(false);
                    }}
                    className={`flex min-h-8 w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium transition ${
                      isSelected
                        ? "bg-[#edff52]/10 text-[#edff52] light:!bg-[#718400]/[0.08] light:!text-[#718400]"
                        : "text-white/75 hover:bg-white/[0.06] hover:text-white light:!text-zinc-700 light:hover:!bg-zinc-100 light:hover:!text-zinc-900"
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <AspectRatioGlyph ratio={ratio} />
                      <span className="truncate capitalize">{ratio}</span>
                    </span>
                    {isSelected && (
                      <FiCheck size={12} className="shrink-0" aria-hidden="true" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Motion Control Model Previews & Picker
// ---------------------------------------------------------------------------
const BYTEDANCE_PROVIDER_LOGO = "https://cdn.muapi.ai/models/bytedance.png";

const MOTION_CONTROL_MODEL_PREVIEWS = {
  "seedance-2.5-motion-control": {
    video:
      "https://d3adwkbyhxyrtq.cloudfront.net/webassets/videomodels/seedance-v1.5-pro-t2v.mp4",
    image:
      "https://d3adwkbyhxyrtq.cloudfront.net/webassets/videomodels/seedance-v1.5-pro-t2v.avif",
  },
  "seedance-2-motion-control": {
    video:
      "https://d3adwkbyhxyrtq.cloudfront.net/webassets/videomodels/seedance-v2.0-t2v.mp4",
    image:
      "https://d3adwkbyhxyrtq.cloudfront.net/webassets/videomodels/seedance-v2.0-t2v.avif",
  },
  "seedance-2.5-intl-motion-control": {
    video:
      "https://d3adwkbyhxyrtq.cloudfront.net/webassets/videomodels/seedance-v1.5-pro-t2v.mp4",
    image:
      "https://d3adwkbyhxyrtq.cloudfront.net/muapi/homepage/seedance-pro-t2v.avif",
  },
  "seedance-2.5-spicy-motion-control": {
    video:
      "https://d3adwkbyhxyrtq.cloudfront.net/webassets/videomodels/seedance-v2.0-t2v.mp4",
    image:
      "https://d3adwkbyhxyrtq.cloudfront.net/muapi/homepage/seedance-lite-t2v.avif",
  },
};

function MotionModelPreviewMedia({
  modelId,
  alt,
  className = "",
  active = false,
  autoPlay = false,
}) {
  const preview = MOTION_CONTROL_MODEL_PREVIEWS[modelId] || {};
  const videoRef = useRef(null);
  const [videoFailed, setVideoFailed] = useState(false);

  const playPreview = () => {
    const el = videoRef.current;
    if (!el || videoFailed) return;
    el.play()?.catch(() => {});
  };

  const resetPreview = () => {
    const el = videoRef.current;
    if (!el || autoPlay) return;
    el.pause();
    try {
      el.currentTime = 0;
    } catch {
      /* ignore seek errors before metadata loads */
    }
  };

  useEffect(() => {
    if (autoPlay || active) playPreview();
    else resetPreview();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoPlay, active, videoFailed, modelId]);

  if (preview.video && !videoFailed) {
    return (
      <video
        ref={videoRef}
        src={preview.video}
        poster={preview.image}
        autoPlay={autoPlay}
        muted
        loop
        playsInline
        preload={autoPlay ? "auto" : "metadata"}
        aria-label={alt}
        onMouseEnter={playPreview}
        onMouseLeave={() => {
          if (!active && !autoPlay) resetPreview();
        }}
        onError={() => setVideoFailed(true)}
        className={className}
      />
    );
  }

  return (
    <img
      src={preview.image || BYTEDANCE_PROVIDER_LOGO}
      alt={alt}
      loading="lazy"
      className={className}
    />
  );
}

function MotionControlModelPicker({
  models,
  selectedModelId,
  onSelectModel,
  onClose,
  copy,
}) {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [providerOpen, setProviderOpen] = useState(true);

  const categories = [
    { id: "all", label: copy.dropdowns.allModels || "All" },
    { id: "v25", label: "Seedance 2.5" },
    { id: "v20", label: "Seedance 2.0" },
  ];
  const activeCategory =
    categories.find((c) => c.id === category) || categories[0];

  const providerLabel = copy.dropdowns.providerName || "ByteDance";
  const modelsSuffix = copy.dropdowns.modelsSuffix || "models";

  const filteredModels = useMemo(() => {
    const q = search.trim().toLowerCase();
    return models.filter((model) => {
      if (category === "v25" && !model.id.includes("2.5")) return false;
      if (category === "v20" && model.id.includes("2.5")) return false;
      if (!q) return true;
      const haystack = `${model.name} ${model.id} ${providerLabel} ${model.description || ""}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [models, search, category, providerLabel]);

  const isExpanded = Boolean(search.trim()) || providerOpen;
  const groupDomId = "motion-control-model-provider-bytedance";

  return (
    <div
      role="dialog"
      aria-label={copy.dropdowns.selectModel}
      onClick={(e) => e.stopPropagation()}
      className="fixed inset-x-0 top-[112px] bottom-[77px] z-[80] flex min-h-0 flex-col overflow-hidden bg-[#0c0c0f] p-4 xl:absolute xl:inset-x-0 xl:top-12 xl:bottom-[77px] xl:z-50 light:!bg-white"
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-white/65 light:!text-zinc-600">
          {copy.dropdowns.selectModel}
        </span>
        <button
          type="button"
          aria-label={copy.actions.close}
          onClick={onClose}
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-white/55 transition hover:bg-white/5 hover:text-white light:!text-zinc-500 light:hover:!bg-zinc-100 light:hover:!text-zinc-900"
        >
          <FiX size={15} aria-hidden="true" />
        </button>
      </div>

      <div className="flex min-h-0 min-w-0 max-w-full flex-1 flex-col gap-2 overflow-hidden">
        <div className="shrink-0 space-y-2 border-b border-white/5 px-1 pb-2 light:!border-zinc-200">
          <div className="flex min-w-0 gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                aria-pressed={category === cat.id}
                onClick={() => setCategory(cat.id)}
                className={`shrink-0 rounded-lg border px-2.5 py-1.5 text-[10px] font-medium transition-colors ${
                  category === cat.id
                    ? "border-[#edff52] bg-[#edff52] text-black light:!text-zinc-900"
                    : "border-white/[0.04] bg-white/[0.02] text-white/50 hover:bg-white/5 hover:text-white light:!border-zinc-200 light:!bg-white light:!text-zinc-500 light:hover:!bg-zinc-50 light:hover:!text-zinc-900"
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>
          <label className="flex min-w-0 items-center gap-2 rounded-lg border border-white/5 bg-white/5 px-3 py-2 transition-colors focus-within:border-[#edff52]/50 light:focus-within:!border-[#718400]/50 light:!border-zinc-200 light:!bg-white">
            <FiSearch
              className="shrink-0 text-white/40 light:!text-zinc-400"
              size={14}
              aria-hidden="true"
            />
            <input
              type="text"
              placeholder={copy.dropdowns.searchModels || "Search models..."}
              aria-label={copy.dropdowns.searchModels || "Search models..."}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onClick={(e) => e.stopPropagation()}
              className="video-model-search-input min-w-0 w-full border-none bg-transparent p-0 text-xs text-white outline-none focus:ring-0 placeholder:text-white/35 light:!text-zinc-900 light:placeholder:!text-zinc-400"
            />
          </label>
        </div>

        <div className="flex shrink-0 items-center justify-between px-2 py-1 text-xs font-medium text-secondary">
          <span>
            {activeCategory.label} {modelsSuffix}
          </span>
          <span className="rounded-full bg-white/[0.06] px-1.5 py-0.5 text-[10px] text-white/50 light:!bg-zinc-100 light:!text-zinc-500">
            {filteredModels.length}
          </span>
        </div>

        <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2 overflow-x-hidden overflow-y-auto custom-scrollbar pr-1 pb-2">
          {filteredModels.length === 0 ? (
            <div className="py-6 text-center text-xs text-white/40 light:!text-zinc-500">
              {copy.dropdowns.noModelsFound || "No models match your search."}
            </div>
          ) : (
            <section className="shrink-0 overflow-hidden rounded-lg border border-white/[0.08] bg-[#111112] light:!border-zinc-200 light:!bg-white">
              <button
                type="button"
                aria-expanded={isExpanded}
                aria-controls={groupDomId}
                aria-label={`${providerLabel}, ${filteredModels.length} ${modelsSuffix}`}
                onClick={() => setProviderOpen((prev) => !prev)}
                className="flex w-full min-w-0 items-center gap-2.5 px-2.5 py-2 text-left transition-colors hover:bg-white/[0.04] light:hover:!bg-zinc-50"
              >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-sky-500/25 bg-sky-500/10 text-[10px] font-medium text-sky-400 light:!border-zinc-200 light:!bg-zinc-100 light:!text-zinc-700">
                  <img
                    src={BYTEDANCE_PROVIDER_LOGO}
                    alt=""
                    aria-hidden="true"
                    className="h-full w-full object-contain p-1"
                  />
                </span>
                <span className="min-w-0 flex-1 truncate text-xs font-medium text-white light:!text-zinc-900">
                  {providerLabel}
                </span>
                <span className="rounded-full bg-white/[0.06] px-1.5 py-0.5 text-[10px] text-white/50 light:!bg-zinc-100 light:!text-zinc-500">
                  {filteredModels.length}
                </span>
                <FiChevronDown
                  className={`shrink-0 text-white/45 transition-transform light:!text-zinc-500 ${
                    isExpanded ? "rotate-180" : ""
                  }`}
                  size={14}
                  aria-hidden="true"
                />
              </button>
              {isExpanded && (
                <div
                  id={groupDomId}
                  role="group"
                  aria-label={providerLabel}
                  className="space-y-0.5 border-t border-white/[0.06] p-1 light:!border-zinc-100"
                >
                  {filteredModels.map((model) => {
                    const isSelected = model.id === selectedModelId;
                    return (
                      <button
                        key={model.id}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectModel(model.id);
                          onClose();
                        }}
                        className={`flex w-full min-w-0 items-center justify-between gap-2 rounded-lg border border-transparent px-2.5 py-2 text-left transition-colors hover:border-white/10 hover:bg-white/5 light:hover:!border-zinc-200 light:hover:!bg-zinc-50 ${
                          isSelected
                            ? "border-[#edff52]/35 bg-[#edff52]/[0.08] light:!border-[#718400]/25 light:!bg-[#718400]/[0.07]"
                            : ""
                        }`}
                      >
                        <span className="min-w-0 truncate text-xs font-medium tracking-tight text-white light:!text-zinc-900">
                          {model.name}
                        </span>
                        {isSelected && (
                          <FiCheck
                            className="ml-2 shrink-0 text-[#edff52] light:!text-[#718400]"
                            aria-hidden="true"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main Motion Control Studio Component
// ---------------------------------------------------------------------------
export default function MotionControlStudio({
  apiKey,
  onGenerationStart,
  onGenerationEnd,
  onGenerationComplete,
  onGenerationError,
  droppedFiles,
  onFilesHandled,
  onNavigateTab,
  locale = "en",
}) {
  const copy = useMemo(() => resolveCopy(en, { zh, cs }[locale], locale), [locale]);
  const LEGACY_PERSIST_KEY = "hg_motion_control_studio_persistent";
  const PERSIST_KEY = scopedPersistKey(LEGACY_PERSIST_KEY, apiKey);
  const SAVED_PERSIST_KEY = scopedPersistKey(
    "hg_motion_control_saved_v1",
    apiKey,
  );
  const ASSETS_LEGACY_KEY = "hg_motion_control_assets";
  const ASSETS_PERSIST_KEY = scopedPersistKey(ASSETS_LEGACY_KEY, apiKey);

  useEffect(() => {
    migrateLegacyPersistKey(LEGACY_PERSIST_KEY, PERSIST_KEY);
    migrateLegacyPersistKey(ASSETS_LEGACY_KEY, ASSETS_PERSIST_KEY);
  }, [PERSIST_KEY, ASSETS_PERSIST_KEY]);

  // ── Mode & Model Selection ───────────────────────────────────────────────
  const [mode, setMode] = useState("motion_transfer");
  const [selectedModelId, setSelectedModelId] = useState(
    motionControlModels[0]?.id || "seedance-2.5-motion-control",
  );
  const [modelPickerOpen, setModelPickerOpen] = useState(false);
  const [isModelCardHovered, setIsModelCardHovered] = useState(false);
  const [hoveredLibraryModelId, setHoveredLibraryModelId] = useState(null);

  const selectedModel =
    getMotionControlModelById(selectedModelId) || motionControlModels[0];
  const maxImagesAllowed = selectedModel?.maxImages || 30;
  const minDurationAllowed = selectedModel?.minDuration || 4;
  const maxDurationAllowed = selectedModel?.maxDuration || 30;
  const availableAspectRatios = useMemo(
    () =>
      selectedModel?.aspectRatios || [
        "16:9",
        "9:16",
        "1:1",
        "4:3",
        "3:4",
        "21:9",
      ],
    [selectedModel],
  );

  // ── Generation Parameters ────────────────────────────────────────────────
  const [prompt, setPrompt] = useState("");
  const [aspectRatio, setAspectRatio] = useState("16:9");
  const [duration, setDuration] = useState(5);
  const [quality, setQuality] = useState("high");
  const [highBitrate, setHighBitrate] = useState(false);
  const [generateAudio, setGenerateAudio] = useState(false);
  const [seed, setSeed] = useState(-1);

  useEffect(() => {
    setDuration((prev) => clampDurationForModel(prev, selectedModel));
    setAspectRatio((prev) => normalizeAspectRatioForModel(prev, selectedModel));
    setCharacterImages((prev) => trimCharacterImagesForModel(prev, selectedModel));
  }, [selectedModel]);

  // ── Media Inputs ─────────────────────────────────────────────────────────
  const [videoState, setVideoState] = useState(UPLOAD_STATE.IDLE);
  const [videoName, setVideoName] = useState("");
  const [videoUrl, setVideoUrl] = useState(null);
  const [videoProgress, setVideoProgress] = useState(0);
  const [isVideoDragging, setIsVideoDragging] = useState(false);

  const [characterImages, setCharacterImages] = useState([]);
  const [isImageUploading, setIsImageUploading] = useState(false);
  const [imageProgress, setImageProgress] = useState(0);
  const [isImagesDragging, setIsImagesDragging] = useState(false);

  const videoInputRef = useRef(null);
  const imagesInputRef = useRef(null);
  const videoDragCounterRef = useRef(0);
  const imagesDragCounterRef = useRef(0);

  // ── Workspace, Generation & History State ────────────────────────────────
  const [workspaceView, setWorkspaceView] = useState("history");
  const [isGenerating, setIsGenerating] = useState(false);
  const [validationError, setValidationError] = useState(null);
  const [elapsedTime, setElapsedTime] = useState(0);
  const [history, setHistory] = useState([]);
  const [savedKeys, setSavedKeys] = useState([]);
  const [historyFilter, setHistoryFilter] = useState("all");
  const [historyLayout, setHistoryLayout] = useState("grid");
  const [historyQuery, setHistoryQuery] = useState("");
  const [armedDeleteId, setArmedDeleteId] = useState(null);
  const [fullscreenUrl, setFullscreenUrl] = useState(null);

  const [assetVideos, setAssetVideos] = useState([]);
  const [assetImages, setAssetImages] = useState([]);
  const [assetResults, setAssetResults] = useState([]);
  const {
    images: sharedImages,
    videos: sharedVideos,
    recordMedia,
    deleteMedia,
  } = useUploadedMediaLibrary(apiKey);

  const timerRef = useRef(null);
  const pendingRequestId = useRef(null);

  // Dismiss model picker on Escape
  useEffect(() => {
    if (!modelPickerOpen) return undefined;
    const handleEscape = (e) => {
      if (e.key === "Escape") setModelPickerOpen(false);
    };
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [modelPickerOpen]);

  // Auto-clear validation error when required inputs are filled
  useEffect(() => {
    if (!validationError) return;
    if (!validateMotionControlInputs({ videoUrl, characterImages }, copy.errors)) {
      setValidationError(null);
    }
  }, [validationError, videoUrl, characterImages, copy.errors]);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  // Load persisted history, saved bookmarks, and asset library
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(PERSIST_KEY) || "[]");
      setHistory(Array.isArray(saved) ? saved : []);
    } catch {
      setHistory([]);
    }
  }, [PERSIST_KEY]);

  useEffect(() => {
    try {
      const raw = JSON.parse(localStorage.getItem(SAVED_PERSIST_KEY) || "[]");
      setSavedKeys(Array.isArray(raw) ? raw : []);
    } catch {
      setSavedKeys([]);
    }
  }, [SAVED_PERSIST_KEY]);

  useEffect(() => {
    try {
      const stored = JSON.parse(
        localStorage.getItem(ASSETS_PERSIST_KEY) || "{}",
      );
      setAssetVideos(Array.isArray(stored.videos) ? stored.videos : []);
      setAssetImages(Array.isArray(stored.images) ? stored.images : []);
      setAssetResults(Array.isArray(stored.results) ? stored.results : []);
    } catch {
      setAssetVideos([]);
      setAssetImages([]);
      setAssetResults([]);
    }
  }, [ASSETS_PERSIST_KEY]);

  const saveHistory = useCallback(
    (items) => {
      setHistory(items);
      try {
        localStorage.setItem(PERSIST_KEY, JSON.stringify(items));
      } catch {
        /* ignore quota errors */
      }
    },
    [PERSIST_KEY],
  );

  const persistSavedKeys = useCallback(
    (keys) => {
      setSavedKeys(keys);
      try {
        localStorage.setItem(SAVED_PERSIST_KEY, JSON.stringify(keys));
      } catch {
        /* ignore quota errors */
      }
    },
    [SAVED_PERSIST_KEY],
  );

  const saveAssets = useCallback(
    (v, i, r) => {
      try {
        localStorage.setItem(
          ASSETS_PERSIST_KEY,
          JSON.stringify({ videos: v, images: i, results: r }),
        );
      } catch {
        /* ignore quota errors */
      }
    },
    [ASSETS_PERSIST_KEY],
  );

  const handleAddVideoAsset = useCallback(
    (url, name) => {
      recordMedia("videos", url, name);
      setAssetVideos((prev) => {
        if (prev.some((a) => a.url === url)) return prev;
        const updated = [{ url, name, timestamp: Date.now() }, ...prev];
        saveAssets(updated, assetImages, assetResults);
        return updated;
      });
    },
    [assetImages, assetResults, recordMedia, saveAssets],
  );

  const handleAddImageAsset = useCallback(
    (url, name) => {
      recordMedia("images", url, name);
      setAssetImages((prev) => {
        if (prev.some((a) => a.url === url)) return prev;
        const updated = [{ url, name, timestamp: Date.now() }, ...prev];
        saveAssets(assetVideos, updated, assetResults);
        return updated;
      });
    },
    [assetVideos, assetResults, recordMedia, saveAssets],
  );

  const handleAddResultAsset = useCallback(
    (url, name) => {
      setAssetResults((prev) => {
        if (prev.some((a) => a.url === url)) return prev;
        const updated = [{ url, name, timestamp: Date.now() }, ...prev];
        saveAssets(assetVideos, assetImages, updated);
        return updated;
      });
    },
    [assetVideos, assetImages, saveAssets],
  );

  const handleDeleteAsset = (type, url) => {
    if (type === "videos" || type === "sharedVideos") {
      deleteMedia("videos", url);
      setAssetVideos((prev) => {
        const u = prev.filter((a) => a.url !== url);
        saveAssets(u, assetImages, assetResults);
        return u;
      });
    } else if (type === "images" || type === "sharedImages") {
      deleteMedia("images", url);
      setAssetImages((prev) => {
        const u = prev.filter((a) => a.url !== url);
        saveAssets(assetVideos, u, assetResults);
        return u;
      });
    } else {
      setAssetResults((prev) => {
        const u = prev.filter((a) => a.url !== url);
        saveAssets(assetVideos, assetImages, u);
        return u;
      });
    }
  };

  // ── Media Upload Handlers ────────────────────────────────────────────────
  const handleUploadVideo = useCallback(
    async (file) => {
      if (!file) return;
      if (file.size > MAX_VIDEO_SIZE_BYTES) {
        toast.error(copy.errors.videoTooLarge, { toasterId: MOTION_TOASTER_ID });
        return;
      }
      setVideoState(UPLOAD_STATE.UPLOADING);
      setVideoName(file.name);
      setVideoProgress(0);

      try {
        const url = await uploadFile(apiKey, file, setVideoProgress);
        setVideoUrl(url);
        setVideoState(UPLOAD_STATE.READY);
        handleAddVideoAsset(url, file.name);
      } catch (err) {
        setVideoState(UPLOAD_STATE.IDLE);
        setVideoName("");
        setVideoUrl(null);
        toast.error(
          copy.errors.videoUploadFailed.replace(
            "{message}",
            formatErrorMessage(err),
          ),
          { toasterId: MOTION_TOASTER_ID },
        );
      }
    },
    [apiKey, copy.errors, handleAddVideoAsset],
  );

  const handleClearVideo = () => {
    setVideoState(UPLOAD_STATE.IDLE);
    setVideoName("");
    setVideoUrl(null);
    setVideoProgress(0);
  };

  const handleAddImage = useCallback(
    async (file) => {
      if (!file) return;
      if (characterImages.length >= maxImagesAllowed) {
        toast.error(
          copy.errors.maxImagesExceeded.replace(
            "{max}",
            String(maxImagesAllowed),
          ),
          { toasterId: MOTION_TOASTER_ID },
        );
        return;
      }
      if (file.size > MAX_IMAGE_SIZE_BYTES) {
        toast.error(copy.errors.imageTooLarge, { toasterId: MOTION_TOASTER_ID });
        return;
      }
      setIsImageUploading(true);
      setImageProgress(0);

      try {
        const url = await uploadFile(apiKey, file, setImageProgress);
        setCharacterImages((prev) =>
          prev.length >= maxImagesAllowed
            ? prev
            : [...prev, { url, name: file.name }],
        );
        handleAddImageAsset(url, file.name);
      } catch (err) {
        toast.error(
          copy.errors.imageUploadFailed.replace(
            "{message}",
            formatErrorMessage(err),
          ),
          { toasterId: MOTION_TOASTER_ID },
        );
      } finally {
        setIsImageUploading(false);
        setImageProgress(0);
      }
    },
    [
      apiKey,
      characterImages.length,
      maxImagesAllowed,
      copy.errors,
      handleAddImageAsset,
    ],
  );

  const handleRemoveImage = (index) => {
    setCharacterImages((prev) => prev.filter((_, idx) => idx !== index));
  };

  // Dropped files support
  useEffect(() => {
    if (!droppedFiles || droppedFiles.length === 0) return;
    const files = Array.from(droppedFiles);
    const videoFile = files.find((f) => f.type?.startsWith("video/"));
    if (videoFile) handleUploadVideo(videoFile);

    const imageFiles = files.filter((f) => f.type?.startsWith("image/"));
    imageFiles.forEach((imgFile) => handleAddImage(imgFile));

    onFilesHandled?.();
  }, [droppedFiles, onFilesHandled, handleUploadVideo, handleAddImage]);

  // ── Filtering, Saving & Cost Estimation ──────────────────────────────────
  const savedKeySet = useMemo(() => new Set(savedKeys), [savedKeys]);

  const visibleHistory = useMemo(() => {
    const q = historyQuery.trim().toLowerCase();
    return history.filter((entry, idx) => {
      const entryKey = String(entry.id || entry.url || idx);
      if (historyFilter === "saved" && !savedKeySet.has(entryKey)) {
        return false;
      }
      if (!q) return true;
      const modeText =
        entry.mode === "objects_swap"
          ? copy.modes.objectsSwap
          : copy.modes.motionTransfer;
      return `${entry.prompt || ""} ${entry.model || ""} ${entry.aspectRatio || ""} ${modeText}`
        .toLowerCase()
        .includes(q);
    });
  }, [
    history,
    historyFilter,
    savedKeySet,
    historyQuery,
    copy.modes.objectsSwap,
    copy.modes.motionTransfer,
  ]);

  const reusableVideos = useMemo(() => {
    const seen = new Set();
    const list = [];
    for (const item of [...assetVideos, ...sharedVideos]) {
      if (item?.url && !seen.has(item.url)) {
        seen.add(item.url);
        list.push({ ...item, source: "videos" });
      }
    }
    for (const item of assetResults) {
      if (item?.url && !seen.has(item.url)) {
        seen.add(item.url);
        list.push({ ...item, source: "results" });
      }
    }
    return list;
  }, [assetVideos, sharedVideos, assetResults]);

  const reusableImages = useMemo(() => {
    const seen = new Set();
    const list = [];
    for (const item of [...assetImages, ...sharedImages]) {
      if (item?.url && !seen.has(item.url)) {
        seen.add(item.url);
        list.push(item);
      }
    }
    return list;
  }, [assetImages, sharedImages]);

  const savedEntries = useMemo(
    () =>
      history
        .map((entry, idx) => ({
          entry,
          idx,
          key: String(entry.id || entry.url || idx),
        }))
        .filter(({ key }) => savedKeySet.has(key)),
    [history, savedKeySet],
  );

  const costParams = useMemo(() => {
    if (!videoUrl || characterImages.length === 0) return null;
    return buildMotionControlPayload({
      modelId: selectedModelId,
      model: selectedModel,
      mode,
      videoUrl,
      characterImages,
      prompt,
      aspectRatio,
      duration,
      quality,
      highBitrate,
      generateAudio,
      seed,
    });
  }, [
    selectedModelId,
    selectedModel,
    mode,
    videoUrl,
    characterImages,
    prompt,
    aspectRatio,
    duration,
    quality,
    highBitrate,
    generateAudio,
    seed,
  ]);

  const toggleSaveEntry = (entry, fallbackIdx = 0) => {
    const key = String(entry.id || entry.url || fallbackIdx);
    const exists = savedKeySet.has(key);
    persistSavedKeys(
      exists ? savedKeys.filter((k) => k !== key) : [key, ...savedKeys],
    );
  };

  const handleDeleteHistory = (entryKey) => {
    if (armedDeleteId !== entryKey) {
      setArmedDeleteId(entryKey);
      return;
    }
    const next = history.filter(
      (item, idx) => String(item.id || item.url || idx) !== entryKey,
    );
    saveHistory(next);
    if (savedKeySet.has(entryKey)) {
      persistSavedKeys(savedKeys.filter((k) => k !== entryKey));
    }
    setArmedDeleteId(null);
  };

  // ── Generate Motion Control Video ────────────────────────────────────────
  const handleGenerate = async () => {
    const err = validateMotionControlInputs(
      { videoUrl, characterImages },
      copy.errors,
    );
    if (err) {
      setValidationError(err);
      toast.error(err, {
        id: "motion-validation",
        toasterId: MOTION_TOASTER_ID,
      });
      return;
    }
    if (isGenerating || videoState === UPLOAD_STATE.UPLOADING || isImageUploading) {
      return;
    }

    setValidationError(null);
    setIsGenerating(true);
    setWorkspaceView("history");
    setHistoryFilter("all");
    setElapsedTime(0);
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = setInterval(() => setElapsedTime((t) => t + 1), 1000);
    onGenerationStart?.();

    try {
      const payload = buildMotionControlPayload({
        modelId: selectedModelId,
        model: selectedModel,
        mode,
        videoUrl,
        characterImages,
        prompt,
        aspectRatio,
        duration,
        quality,
        highBitrate,
        generateAudio,
        seed,
      });

      const result = await processMotionControl(apiKey, {
        ...payload,
        onRequestId: (rid) => {
          pendingRequestId.current = rid;
        },
      });

      const outputUrl =
        result?.url ||
        result?.outputs?.[0] ||
        (Array.isArray(result?.output) ? result.output[0] : result?.output?.url);

      if (!outputUrl) {
        throw new Error(copy.errors.noOutputUrl);
      }

      const newEntry = {
        id:
          result.request_id ||
          pendingRequestId.current ||
          `mc-${Date.now()}`,
        url: outputUrl,
        prompt:
          prompt.trim() ||
          (mode === "objects_swap"
            ? copy.modes.objectsSwap
            : copy.modes.motionTransfer),
        mode,
        model: selectedModel.name,
        duration,
        aspectRatio,
        timestamp: Date.now(),
      };

      saveHistory([newEntry, ...history]);
      handleAddResultAsset(outputUrl, `motion-${newEntry.id}.mp4`);
      onGenerationComplete?.(newEntry);
      toast.success(copy.actions.generatedSuccess, {
        toasterId: MOTION_TOASTER_ID,
      });
    } catch (error) {
      const msg = formatErrorMessage(error) || copy.errors.generationFailed;
      toast.error(msg, { toasterId: MOTION_TOASTER_ID });
      onGenerationError?.(msg);
    } finally {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      setIsGenerating(false);
      onGenerationEnd?.();
    }
  };

  const navTabs = [
    { id: "video", label: copy.tabs?.aiModels || "AI Models" },
    { id: "effects", label: copy.tabs?.effects || "Effects" },
    { id: "mixed-media", label: copy.tabs?.mixedMedia || "Mixed Media" },
    { id: "lipsync", label: copy.tabs?.lipSync || "Lip Sync" },
    { id: "clipping", label: copy.tabs?.clipping || "AI Clipping" },
    {
      id: "motion-control",
      label: copy.tabs?.motionControl || "Motion Control",
      active: true,
    },
    { id: "vibe-motion", label: copy.tabs?.vibeMotion || "Vibe Motion" },
    { id: "marketing", label: copy.tabs?.marketing || "Marketing" },
    { id: "body-swap", label: copy.tabs?.bodySwap || "Body Swap" },
  ];

  return (
    <div className="video-studio-workspace relative flex h-full min-h-0 w-full flex-col overflow-x-hidden overflow-y-auto custom-scrollbar bg-[#09090a] text-white xl:flex-row xl:overflow-hidden light:!bg-slate-50 light:!text-zinc-900">
      {/* ================================================================= */}
      {/* LEFT SIDEBAR: Motion Control Settings                             */}
      {/* ================================================================= */}
      <aside className="relative flex w-full shrink-0 flex-col border-b border-white/[0.08] bg-[#101011] xl:h-full xl:min-h-0 xl:w-[clamp(350px,22vw,425px)] xl:border-b-0 xl:border-r light:!border-zinc-200 light:!bg-white">
        {/* Top Video Section Nav */}
        <nav
          aria-label={copy.tabs?.studioNavigation || "Video studio sections"}
          className="scrollbar-none flex h-12 min-w-0 shrink-0 items-stretch gap-3 overflow-x-auto border-b border-white/[0.08] px-3 sm:gap-4 sm:px-4 light:!border-zinc-200"
        >
          {navTabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              aria-current={tab.active ? "page" : undefined}
              onClick={() => {
                if (!tab.active) onNavigateTab?.(tab.id);
              }}
              className={`relative shrink-0 whitespace-nowrap text-xs font-medium transition-colors ${
                tab.active
                  ? "text-[#edff52] light:!text-[#718400]"
                  : "text-white/55 hover:text-white light:!text-zinc-500 light:hover:!text-zinc-900"
              }`}
            >
              {tab.label}
              {tab.active && (
                <span className="absolute inset-x-0 bottom-0 h-0.5 bg-[#edff52] light:!bg-[#718400]" />
              )}
            </button>
          ))}
        </nav>

        {/* Scrollable Sidebar Body */}
        <div className="custom-scrollbar flex-1 space-y-4 overflow-y-auto p-4">
          {/* Model Card & Mode Switcher */}
          <section className="space-y-2" aria-label={copy.dropdowns.model}>
            <div className="flex items-center gap-1.5">
              <h3 className="text-xs font-medium text-white/55 light:!text-zinc-600">
                {copy.dropdowns.model}
              </h3>
              <InfoTooltip
                text={selectedModel?.description || copy.tooltips.model}
                label={selectedModel?.name || copy.dropdowns.model}
              />
            </div>

            <div className="space-y-3 rounded-lg border border-white/[0.08] bg-[#0d0d0e] p-2 light:!border-zinc-200 light:!bg-zinc-50">
              <button
                type="button"
                aria-haspopup="dialog"
                aria-expanded={modelPickerOpen}
                onMouseEnter={() => setIsModelCardHovered(true)}
                onMouseLeave={() => setIsModelCardHovered(false)}
                onFocus={() => setIsModelCardHovered(true)}
                onBlur={() => setIsModelCardHovered(false)}
                onClick={() => setModelPickerOpen((prev) => !prev)}
                className={`group/model relative block h-[136px] w-full overflow-hidden rounded-lg border text-left transition-colors ${
                  modelPickerOpen
                    ? "border-[#edff52]/50 light:!border-[#718400]/45"
                    : "border-white/10 hover:border-white/25 light:!border-zinc-200 light:hover:!border-zinc-300"
                }`}
              >
                <MotionModelPreviewMedia
                  modelId={selectedModel?.id}
                  alt={selectedModel?.name ?? copy.dropdowns.selectModel}
                  active={isModelCardHovered}
                  className="absolute inset-0 h-full w-full object-cover"
                />
                <span className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-black/10" />
                <span className="video-model-card-overlay absolute left-3 top-3 rounded border border-white/15 bg-black/45 px-2 py-1 text-[10px] text-white/80 backdrop-blur-sm">
                  {copy.dropdowns.providerName || "ByteDance"}
                </span>
                <span className="video-model-card-overlay absolute right-3 top-3 inline-flex items-center gap-1.5 rounded-lg bg-black/60 px-2.5 py-1.5 text-[11px] font-medium text-white backdrop-blur-sm">
                  {copy.actions.change}
                  <FiArrowDown className="-rotate-90" aria-hidden="true" />
                </span>
                <span className="video-model-card-overlay absolute inset-x-3 bottom-3 truncate text-left text-sm font-medium text-white">
                  {selectedModel?.name ?? copy.dropdowns.selectModel}
                </span>
              </button>

              {/* Mode Segmented Control */}
              <div className="grid grid-cols-2 gap-1 rounded-lg border border-white/[0.06] bg-[#141416] p-1 light:!border-zinc-200 light:!bg-white">
                <button
                  type="button"
                  aria-pressed={mode === "motion_transfer"}
                  onClick={() => setMode("motion_transfer")}
                  className={`flex items-center justify-center rounded-md py-1.5 text-[11px] font-medium transition ${
                    mode === "motion_transfer"
                      ? "bg-[#edff52] text-black"
                      : "text-white/60 hover:text-white light:!text-zinc-600 light:hover:!text-zinc-900"
                  }`}
                >
                  {copy.modes.motionTransfer}
                </button>
                <button
                  type="button"
                  aria-pressed={mode === "objects_swap"}
                  onClick={() => setMode("objects_swap")}
                  className={`flex items-center justify-center rounded-md py-1.5 text-[11px] font-medium transition ${
                    mode === "objects_swap"
                      ? "bg-[#edff52] text-black"
                      : "text-white/60 hover:text-white light:!text-zinc-600 light:hover:!text-zinc-900"
                  }`}
                >
                  {copy.modes.objectsSwap}
                </button>
              </div>
            </div>

            <p className="text-[11px] leading-4 text-white/45 light:!text-zinc-500">
              {mode === "motion_transfer"
                ? copy.modes.motionTransferDesc
                : copy.modes.objectsSwapDesc}
            </p>
          </section>

          {/* Reference Video Dropzone */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-medium text-white/80 light:!text-zinc-700">
                  {copy.labels.referenceVideo}
                  <span className="ml-0.5 text-[#edff52] light:!text-[#718400]">
                    *
                  </span>
                </span>
                <InfoTooltip
                  text={copy.tooltips.referenceVideo}
                  label={copy.labels.referenceVideo}
                />
              </div>
              {videoState === UPLOAD_STATE.READY && (
                <button
                  type="button"
                  onClick={handleClearVideo}
                  className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-red-400 transition hover:text-red-300 light:!text-red-600"
                >
                  <FiTrash2 size={11} aria-hidden="true" />
                  <span>{copy.actions.clear}</span>
                </button>
              )}
            </div>

            <input
              ref={videoInputRef}
              type="file"
              accept="video/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) handleUploadVideo(file);
              }}
            />

            {videoState === UPLOAD_STATE.READY && videoUrl ? (
              <div className="overflow-hidden rounded-lg border border-white/10 bg-[#0d0d0e] light:!border-zinc-200 light:!bg-zinc-50">
                <video
                  src={videoUrl}
                  controls
                  muted
                  playsInline
                  preload="metadata"
                  className="aspect-video w-full bg-black object-contain"
                />
                <div className="flex items-center justify-between gap-2 border-t border-white/[0.08] px-3 py-1.5 text-[11px] light:!border-zinc-200">
                  <span className="truncate font-medium text-white/75 light:!text-zinc-700">
                    {videoName || copy.defaults.selectedVideo}
                  </span>
                  <span className="shrink-0 rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium text-emerald-400 light:!text-emerald-700">
                    {copy.labels.ready}
                  </span>
                </div>
              </div>
            ) : (
              <div
                role="button"
                tabIndex={0}
                onClick={() =>
                  videoState !== UPLOAD_STATE.UPLOADING &&
                  videoInputRef.current?.click()
                }
                onKeyDown={(e) => {
                  if (
                    (e.key === "Enter" || e.key === " ") &&
                    videoState !== UPLOAD_STATE.UPLOADING
                  ) {
                    e.preventDefault();
                    videoInputRef.current?.click();
                  }
                }}
                onDragEnter={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  videoDragCounterRef.current += 1;
                  if (e.dataTransfer?.items?.length) setIsVideoDragging(true);
                }}
                onDragLeave={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  videoDragCounterRef.current -= 1;
                  if (videoDragCounterRef.current <= 0) {
                    videoDragCounterRef.current = 0;
                    setIsVideoDragging(false);
                  }
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  videoDragCounterRef.current = 0;
                  setIsVideoDragging(false);
                  const files = Array.from(e.dataTransfer?.files || []);
                  const file = files.find((f) => f.type?.startsWith("video/"));
                  if (file) handleUploadVideo(file);
                }}
                className={`flex min-h-[104px] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed px-4 py-4 text-center transition ${
                  isVideoDragging
                    ? "border-[#edff52] bg-[#edff52]/10 light:!border-[#718400] light:!bg-[#718400]/10"
                    : validationError && !videoUrl
                      ? "border-red-400/70 bg-red-500/[0.06] light:!border-red-500 light:!bg-red-50"
                      : "border-white/15 bg-[#111112] hover:border-white/30 light:!border-zinc-300 light:!bg-zinc-50 light:hover:!border-zinc-400"
                }`}
              >
                {videoState === UPLOAD_STATE.UPLOADING ? (
                  <>
                    <FiLoader
                      size={18}
                      className="animate-spin text-[#edff52] light:!text-[#718400]"
                      aria-hidden="true"
                    />
                    <span className="text-xs font-medium text-white/80 light:!text-zinc-700">
                      {videoProgress}%
                    </span>
                  </>
                ) : (
                  <>
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/[0.06] text-[#edff52] light:!bg-zinc-200/70 light:!text-[#718400]">
                      <FiVideo size={16} aria-hidden="true" />
                    </span>
                    <span className="text-xs font-medium text-white/80 light:!text-zinc-700">
                      {copy.labels.uploadVideoPrompt}
                    </span>
                    <span className="text-[11px] text-white/45 light:!text-zinc-500">
                      {copy.labels.uploadVideoHint}
                    </span>
                  </>
                )}
              </div>
            )}

            <UploadedMediaDropdown
              label={copy.assetLibrary.uploadedVideos || copy.labels.library}
              type="video"
              items={reusableVideos}
              isSelected={(item) => videoUrl === item.url}
              onSelect={(item) => {
                setVideoUrl(item.url);
                setVideoName(item.name || copy.defaults.selectedVideo);
                setVideoState(UPLOAD_STATE.READY);
              }}
              onDelete={(item) => handleDeleteAsset(item.source, item.url)}
              deleteTitle={copy.titles.deleteFromLibrary}
              defaultName={copy.defaults.selectedVideo}
              closeOnSelect
            />
          </div>

          {/* Character / Performer Multi-Images */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-medium text-white/80 light:!text-zinc-700">
                  {copy.labels.characterImages}
                  <span className="ml-0.5 text-[#edff52] light:!text-[#718400]">
                    *
                  </span>
                </span>
                <InfoTooltip
                  text={copy.tooltips.characterImages.replace(
                    "{max}",
                    String(maxImagesAllowed),
                  )}
                  label={copy.labels.characterImages}
                />
              </div>
              <span className="shrink-0 text-[11px] text-white/45 light:!text-zinc-500">
                {characterImages.length}/{maxImagesAllowed}
              </span>
            </div>

            <input
              ref={imagesInputRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => {
                const files = Array.from(e.target.files || []).filter((f) =>
                  f.type?.startsWith("image/"),
                );
                e.target.value = "";
                files.forEach((f) => handleAddImage(f));
              }}
            />

            <div
              onDragEnter={(e) => {
                e.preventDefault();
                e.stopPropagation();
                imagesDragCounterRef.current += 1;
                if (e.dataTransfer?.items?.length) setIsImagesDragging(true);
              }}
              onDragLeave={(e) => {
                e.preventDefault();
                e.stopPropagation();
                imagesDragCounterRef.current -= 1;
                if (imagesDragCounterRef.current <= 0) {
                  imagesDragCounterRef.current = 0;
                  setIsImagesDragging(false);
                }
              }}
              onDragOver={(e) => {
                e.preventDefault();
                e.stopPropagation();
              }}
              onDrop={(e) => {
                e.preventDefault();
                e.stopPropagation();
                imagesDragCounterRef.current = 0;
                setIsImagesDragging(false);
                const files = Array.from(e.dataTransfer?.files || []).filter(
                  (f) => f.type?.startsWith("image/"),
                );
                files.forEach((f) => handleAddImage(f));
              }}
              className={`rounded-lg border p-2.5 transition ${
                isImagesDragging
                  ? "border-[#edff52] bg-[#edff52]/10 light:!border-[#718400] light:!bg-[#718400]/10"
                  : validationError && characterImages.length === 0
                    ? "border-dashed border-red-400/70 bg-red-500/[0.06] light:!border-red-500 light:!bg-red-50"
                    : characterImages.length > 0
                      ? "border-white/10 bg-[#0d0d0e] light:!border-zinc-200 light:!bg-zinc-50"
                      : "border-dashed border-white/15 bg-[#111112] light:!border-zinc-300 light:!bg-zinc-50"
              }`}
            >
              {characterImages.length === 0 ? (
                <button
                  type="button"
                  onClick={() =>
                    !isImageUploading && imagesInputRef.current?.click()
                  }
                  className="flex min-h-[78px] w-full flex-col items-center justify-center gap-1.5 text-center"
                >
                  {isImageUploading ? (
                    <>
                      <FiLoader
                        size={18}
                        className="animate-spin text-[#edff52] light:!text-[#718400]"
                        aria-hidden="true"
                      />
                      <span className="text-xs font-medium text-white/80 light:!text-zinc-700">
                        {imageProgress}%
                      </span>
                    </>
                  ) : (
                    <>
                      <FiUploadCloud
                        size={18}
                        className="text-[#edff52] light:!text-[#718400]"
                        aria-hidden="true"
                      />
                      <span className="text-xs font-medium text-white/80 light:!text-zinc-700">
                        {copy.labels.addImage}
                      </span>
                      <span className="text-[11px] text-white/45 light:!text-zinc-500">
                        {copy.labels.uploadImagesHint.replace(
                          "{max}",
                          String(maxImagesAllowed),
                        )}
                      </span>
                    </>
                  )}
                </button>
              ) : (
                <div className="grid grid-cols-4 gap-2">
                  {characterImages.map((img, idx) => (
                    <div
                      key={`${img.url}-${idx}`}
                      className="group relative aspect-square overflow-hidden rounded-lg border border-white/10 bg-black light:!border-zinc-200"
                    >
                      <img
                        src={img.url}
                        alt={img.name || copy.defaults.selectedImage}
                        className="h-full w-full object-cover"
                      />
                      <button
                        type="button"
                        title={copy.titles.removeImage}
                        aria-label={copy.titles.removeImage}
                        onClick={() => handleRemoveImage(idx)}
                        className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-black/75 text-white opacity-90 transition hover:bg-red-500 light:!text-white"
                      >
                        <FiX size={11} aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                  {characterImages.length < maxImagesAllowed && (
                    <button
                      type="button"
                      onClick={() =>
                        !isImageUploading && imagesInputRef.current?.click()
                      }
                      title={copy.titles.uploadImage}
                      className="flex aspect-square flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-white/15 bg-white/[0.03] text-white/55 transition hover:border-[#edff52]/50 hover:text-[#edff52] light:!border-zinc-300 light:!bg-white light:!text-zinc-600 light:hover:!text-[#718400]"
                    >
                      {isImageUploading ? (
                        <FiLoader
                          size={14}
                          className="animate-spin"
                          aria-hidden="true"
                        />
                      ) : (
                        <>
                          <span className="text-base leading-none">+</span>
                          <span className="text-[10px] font-medium">
                            {copy.labels.addImage}
                          </span>
                        </>
                      )}
                    </button>
                  )}
                </div>
              )}
            </div>

            <UploadedMediaDropdown
              label={copy.assetLibrary.uploadedImages || copy.labels.library}
              type="image"
              items={reusableImages}
              isSelected={(item) =>
                characterImages.some((img) => img.url === item.url)
              }
              onSelect={(item) => {
                if (characterImages.some((img) => img.url === item.url)) {
                  return;
                }
                if (characterImages.length >= maxImagesAllowed) {
                  toast.error(
                    copy.errors.maxImagesExceeded.replace(
                      "{max}",
                      String(maxImagesAllowed),
                    ),
                    { toasterId: MOTION_TOASTER_ID },
                  );
                  return;
                }
                setCharacterImages((prev) => [
                  ...prev,
                  {
                    url: item.url,
                    name: item.name || copy.defaults.selectedImage,
                  },
                ]);
              }}
              onDelete={(item) => handleDeleteAsset("images", item.url)}
              deleteTitle={copy.titles.deleteFromLibrary}
              defaultName={copy.defaults.selectedImage}
              closeOnSelect={false}
            />
          </div>

          {/* Optional Prompt */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <label
                  htmlFor="motion-control-prompt"
                  className="text-xs font-medium text-white/80 light:!text-zinc-700"
                >
                  {copy.labels.promptOptional}
                </label>
                <InfoTooltip
                  text={copy.tooltips.prompt}
                  label={copy.labels.promptOptional}
                />
              </div>
              {prompt && (
                <button
                  type="button"
                  onClick={() => setPrompt("")}
                  className="text-[11px] text-white/45 transition hover:text-white light:!text-zinc-500 light:hover:!text-zinc-900"
                >
                  {copy.actions.clear}
                </button>
              )}
            </div>
            <textarea
              id="motion-control-prompt"
              rows={3}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder={copy.placeholders.prompt}
              className="min-h-[84px] max-h-44 w-full resize-y rounded-lg border border-white/10 bg-[#111112] px-3 py-2 text-xs leading-5 text-white outline-none placeholder:text-white/35 focus:border-[#edff52]/60 light:!border-zinc-200 light:!bg-white light:!text-zinc-900 light:placeholder:!text-zinc-400 light:focus:!border-[#718400]/50"
            />
          </div>

          {/* Aspect Ratio Dropdown */}
          <AspectRatioDropdown
            label={copy.dropdowns.aspectRatio}
            tooltip={copy.tooltips.aspectRatio}
            value={aspectRatio}
            options={availableAspectRatios}
            onChange={setAspectRatio}
          />

          {/* Duration Slider */}
          <div className="space-y-2 rounded-lg border border-white/10 bg-[#111112] p-3 light:!border-zinc-200 light:!bg-white">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-medium text-white/80 light:!text-zinc-700">
                  {copy.labels.duration}
                </span>
                <InfoTooltip
                  text={copy.tooltips.duration
                    .replace("{min}", String(minDurationAllowed))
                    .replace("{max}", String(maxDurationAllowed))}
                  label={copy.labels.duration}
                />
              </div>
              <span className="rounded-md bg-[#edff52]/10 px-2 py-0.5 text-xs font-semibold tabular-nums text-[#edff52] light:!bg-[#718400]/10 light:!text-[#718400]">
                {duration}s
              </span>
            </div>
            <input
              type="range"
              aria-label={copy.labels.duration}
              min={minDurationAllowed}
              max={maxDurationAllowed}
              step={1}
              value={duration}
              onChange={(e) =>
                setDuration(clampDurationForModel(e.target.value, selectedModel))
              }
              className="h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-white/10 accent-[#edff52] light:!bg-zinc-200 light:!accent-[#718400]"
            />
          </div>

          {/* Audio Toggle */}
          <div className="rounded-lg border border-white/10 bg-[#111112] p-3 light:!border-zinc-200 light:!bg-white">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                {generateAudio ? (
                  <FiVolume2
                    size={14}
                    className="text-[#edff52] light:!text-[#718400]"
                    aria-hidden="true"
                  />
                ) : (
                  <FiVolumeX
                    size={14}
                    className="text-white/45 light:!text-zinc-500"
                    aria-hidden="true"
                  />
                )}
                <span className="text-xs font-medium text-white/90 light:!text-zinc-900">
                  {copy.labels.generateAudio}
                </span>
                <InfoTooltip
                  text={copy.tooltips.generateAudio}
                  label={copy.labels.generateAudio}
                />
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={generateAudio}
                aria-label={copy.labels.generateAudio}
                onClick={() => setGenerateAudio((prev) => !prev)}
                className={`relative h-6 w-11 shrink-0 rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#edff52]/70 ${
                  generateAudio
                    ? "border-[#edff52] bg-[#edff52]"
                    : "border-white/30 bg-white/20 hover:bg-white/25 light:!border-zinc-400 light:!bg-zinc-300"
                }`}
              >
                <span
                  className={`absolute left-0.5 top-0.5 h-4 w-4 rounded-full border transition-transform ${
                    generateAudio
                      ? "translate-x-5 border-zinc-900 bg-zinc-900 shadow-sm"
                      : "translate-x-0 border-white/70 bg-white light:!border-zinc-500"
                  }`}
                />
              </button>
            </div>
          </div>

          {/* Model-Specific Options: Bitrate / Quality / Seed */}
          <div className="space-y-3 rounded-lg border border-white/10 bg-[#111112] p-3 light:!border-zinc-200 light:!bg-white">
            {selectedModel?.supportsBitrate && (
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-medium text-white/90 light:!text-zinc-900">
                      {copy.labels.highBitrate}
                    </span>
                    <InfoTooltip
                      text={copy.tooltips.highBitrate}
                      label={copy.labels.highBitrate}
                    />
                  </div>
                  <p className="mt-0.5 text-[10px] text-white/45 light:!text-zinc-500">
                    {copy.labels.highBitrateDesc}
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={highBitrate}
                  aria-label={copy.labels.highBitrate}
                  onClick={() => setHighBitrate((prev) => !prev)}
                  className={`relative h-6 w-11 shrink-0 rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#edff52]/70 ${
                    highBitrate
                      ? "border-[#edff52] bg-[#edff52]"
                      : "border-white/30 bg-white/20 hover:bg-white/25 light:!border-zinc-400 light:!bg-zinc-300"
                  }`}
                >
                  <span
                    className={`absolute left-0.5 top-0.5 h-4 w-4 rounded-full border transition-transform ${
                      highBitrate
                        ? "translate-x-5 border-zinc-900 bg-zinc-900 shadow-sm"
                        : "translate-x-0 border-white/70 bg-white light:!border-zinc-500"
                    }`}
                  />
                </button>
              </div>
            )}

            {selectedModel?.supportsQuality && (
              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-medium text-white/80 light:!text-zinc-700">
                    {copy.labels.quality}
                  </span>
                  <InfoTooltip
                    text={copy.tooltips.quality}
                    label={copy.labels.quality}
                  />
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {["high", "basic"].map((q) => (
                    <button
                      key={q}
                      type="button"
                      aria-pressed={quality === q}
                      onClick={() => setQuality(q)}
                      className={`h-8 rounded-lg border text-xs font-medium transition ${
                        quality === q
                          ? "border-[#edff52] bg-[#edff52] text-black"
                          : "border-white/10 bg-[#0d0d0e] text-white/65 hover:border-white/25 hover:text-white light:!border-zinc-200 light:!bg-zinc-50 light:!text-zinc-700"
                      }`}
                    >
                      {q === "high"
                        ? copy.dropdowns.qualityHigh
                        : copy.dropdowns.qualityBasic}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex items-center justify-between gap-3 pt-0.5">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <label
                    htmlFor="motion-control-seed"
                    className="text-xs font-medium text-white/90 light:!text-zinc-900"
                  >
                    {copy.labels.seed}
                  </label>
                  <InfoTooltip
                    text={copy.tooltips.seed}
                    label={copy.labels.seed}
                  />
                </div>
                <span className="text-[10px] text-white/45 light:!text-zinc-500">
                  {copy.labels.randomSeed}
                </span>
              </div>
              <input
                id="motion-control-seed"
                type="number"
                value={seed}
                onChange={(e) => setSeed(Number(e.target.value))}
                placeholder="-1"
                className="h-8 w-24 rounded-lg border border-white/10 bg-[#0d0d0e] px-2.5 text-right text-xs text-white outline-none focus:border-[#edff52]/60 light:!border-zinc-200 light:!bg-zinc-50 light:!text-zinc-900"
              />
            </div>
          </div>
        </div>

        {modelPickerOpen && (
          <MotionControlModelPicker
            models={motionControlModels}
            selectedModelId={selectedModelId}
            onSelectModel={setSelectedModelId}
            onClose={() => setModelPickerOpen(false)}
            copy={copy}
          />
        )}

        {/* Sticky Generate Footer */}
        <div className="shrink-0 border-t border-white/[0.08] bg-[#101011] p-4 light:!border-zinc-200 light:!bg-white">
          {validationError && (
            <div
              role="alert"
              className="mb-3 flex items-start justify-between gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300 light:!text-red-700"
            >
              <span className="min-w-0 flex-1 break-words">
                {validationError}
              </span>
              <button
                type="button"
                onClick={() => setValidationError(null)}
                aria-label={copy.actions.close}
                className="shrink-0 opacity-70 hover:opacity-100"
              >
                <FiX size={14} aria-hidden="true" />
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={handleGenerate}
            disabled={
              isGenerating ||
              videoState === UPLOAD_STATE.UPLOADING ||
              isImageUploading
            }
            className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#edff52] px-4 text-sm font-medium text-black transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isGenerating ? (
              <>
                <FiLoader className="animate-spin" aria-hidden="true" />
                <span>{copy.buttons.generating}</span>
              </>
            ) : (
              <>
                <FiSliders aria-hidden="true" />
                <span>{copy.buttons.generate}</span>
                {costParams && (
                  <GenerationCost
                    generate={processMotionControl}
                    params={costParams}
                  />
                )}
              </>
            )}
          </button>
        </div>
      </aside>

      {/* ================================================================= */}
      {/* RIGHT WORKSPACE: History / Asset Library / How It Works           */}
      {/* ================================================================= */}
      <main className="flex min-w-0 flex-1 flex-col bg-[#09090a] xl:h-full xl:min-h-0 light:!bg-slate-50">
        {/* Workspace Switcher Bar */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2.5 border-b border-white/[0.08] px-4 py-3 sm:px-6 light:!border-zinc-200 light:!bg-white/70">
          <div
            role="tablist"
            aria-label={copy.workspace.tabs}
            className="flex items-center gap-1 rounded-lg border border-white/[0.08] bg-[#101011] p-1 light:!border-zinc-200 light:!bg-zinc-100"
          >
            <button
              type="button"
              role="tab"
              aria-selected={workspaceView === "history"}
              onClick={() => setWorkspaceView("history")}
              className={`inline-flex h-7 items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition ${
                workspaceView === "history"
                  ? "bg-[#edff52] text-black"
                  : "text-white/60 hover:text-white light:!text-zinc-600 light:hover:!text-zinc-900"
              }`}
            >
              {isGenerating && (
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-current" />
              )}
              <FiClock size={12} aria-hidden="true" />
              <span>{copy.workspace.history}</span>
              {history.length > 0 && (
                <span
                  className={`rounded-md px-1.5 py-0.2 text-[10px] ${
                    workspaceView === "history"
                      ? "bg-black/15 text-black"
                      : "bg-white/10 text-white/70 light:!bg-zinc-200 light:!text-zinc-700"
                  }`}
                >
                  {history.length}
                </span>
              )}
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={workspaceView === "library"}
              onClick={() => setWorkspaceView("library")}
              className={`inline-flex h-7 items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition ${
                workspaceView === "library"
                  ? "bg-[#edff52] text-black"
                  : "text-white/60 hover:text-white light:!text-zinc-600 light:hover:!text-zinc-900"
              }`}
            >
              <FiFolder size={12} aria-hidden="true" />
              <span>{copy.workspace.library}</span>
              {savedEntries.length > 0 && (
                <span
                  className={`rounded-md px-1.5 py-0.2 text-[10px] ${
                    workspaceView === "library"
                      ? "bg-black/15 text-black"
                      : "bg-white/10 text-white/70 light:!bg-zinc-200 light:!text-zinc-700"
                  }`}
                >
                  {savedEntries.length}
                </span>
              )}
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={workspaceView === "how"}
              onClick={() => setWorkspaceView("how")}
              className={`inline-flex h-7 items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition ${
                workspaceView === "how"
                  ? "bg-[#edff52] text-black"
                  : "text-white/60 hover:text-white light:!text-zinc-600 light:hover:!text-zinc-900"
              }`}
            >
              <FiInfo size={12} aria-hidden="true" />
              <span>{copy.workspace.howItWorks}</span>
            </button>
          </div>

          {workspaceView === "history" && (
            <div className="flex items-center gap-2">
              <div className="flex items-center rounded-lg border border-white/[0.08] bg-[#101011] p-0.5 light:!border-zinc-200 light:!bg-zinc-100">
                <button
                  type="button"
                  onClick={() => setHistoryFilter("all")}
                  className={`h-7 rounded-lg px-2.5 text-xs font-medium transition ${
                    historyFilter === "all"
                      ? "bg-[#edff52] text-black"
                      : "text-white/60 hover:text-white light:!text-zinc-600"
                  }`}
                >
                  {copy.workspace.allFilter} ({history.length})
                </button>
                <button
                  type="button"
                  onClick={() => setHistoryFilter("saved")}
                  className={`h-7 rounded-lg px-2.5 text-xs font-medium transition ${
                    historyFilter === "saved"
                      ? "bg-[#edff52] text-black"
                      : "text-white/60 hover:text-white light:!text-zinc-600"
                  }`}
                >
                  {copy.workspace.savedFilter} (
                  {
                    history.filter((e, i) =>
                      savedKeySet.has(String(e.id || e.url || i)),
                    ).length
                  }
                  )
                </button>
              </div>
              <button
                type="button"
                onClick={() =>
                  setHistoryLayout((l) => (l === "grid" ? "list" : "grid"))
                }
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 text-white/55 transition hover:border-white/25 hover:text-white light:!border-zinc-200 light:!bg-white light:!text-zinc-600"
                aria-label={
                  historyLayout === "grid"
                    ? copy.workspace.showList
                    : copy.workspace.showGrid
                }
                title={
                  historyLayout === "grid"
                    ? copy.workspace.showList
                    : copy.workspace.showGrid
                }
              >
                {historyLayout === "grid" ? (
                  <FiList aria-hidden="true" />
                ) : (
                  <FiGrid aria-hidden="true" />
                )}
              </button>
            </div>
          )}
        </div>

        {/* Workspace Content */}
        <div className="custom-scrollbar min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6">
          {/* --------------------------------------------------------------- */}
          {/* HISTORY VIEW                                                    */}
          {/* --------------------------------------------------------------- */}
          {workspaceView === "history" && (
            <div className="space-y-4 pb-8">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h1 className="text-xl font-medium tracking-tight">
                    {copy.workspace.historyTitle}
                  </h1>
                  <p className="mt-1 text-xs leading-5 text-white/50 light:!text-zinc-600">
                    {copy.workspace.historyDescription}
                  </p>
                </div>
                <span className="text-xs text-white/45 light:!text-zinc-500">
                  {copy.workspace.resultCount.replace(
                    "{count}",
                    String(visibleHistory.length),
                  )}
                </span>
              </div>

              {history.length > 0 && (
                <label className="relative block w-full sm:max-w-sm">
                  <FiSearch
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-white/35 light:!text-zinc-400"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={historyQuery}
                    onChange={(e) => setHistoryQuery(e.target.value)}
                    placeholder={copy.workspace.searchPlaceholder}
                    aria-label={copy.workspace.searchPlaceholder}
                    className="h-9 w-full rounded-lg border border-white/10 bg-[#111112] pl-9 pr-3 text-xs text-white outline-none placeholder:text-white/35 focus:border-[#edff52]/60 light:!border-zinc-200 light:!bg-white light:!text-zinc-900 light:placeholder:!text-zinc-400"
                  />
                </label>
              )}

              {visibleHistory.length > 0 || isGenerating ? (
                <div
                  className={`grid w-full grid-cols-1 gap-3 animate-fade-in-up ${
                    historyLayout === "grid"
                      ? "md:grid-cols-2 2xl:grid-cols-3"
                      : ""
                  }`}
                >
                  {/* Inline Generating Card */}
                  {isGenerating && (
                    <div
                      role="status"
                      aria-live="polite"
                      className={`flex flex-col overflow-hidden rounded-xl border border-[#edff52]/35 bg-[#101011] light:!border-[#718400]/35 light:!bg-white ${
                        historyLayout === "list" ? "md:flex-row" : ""
                      }`}
                    >
                      <div
                        className={`flex aspect-video w-full flex-col items-center justify-center gap-3 bg-[#0c0c0e] px-4 text-center light:!bg-zinc-50 ${
                          historyLayout === "list" ? "md:w-64 md:shrink-0" : ""
                        }`}
                      >
                        <div className="relative flex h-12 w-12 items-center justify-center">
                          <div className="absolute inset-0 animate-spin rounded-full border-2 border-white/10 border-t-[#edff52] light:!border-zinc-300 light:!border-t-[#718400]" />
                          <FiSliders
                            size={18}
                            className="animate-pulse text-[#edff52] light:!text-[#718400]"
                            aria-hidden="true"
                          />
                        </div>
                        <div className="space-y-1">
                          <div className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#edff52] light:!text-[#718400]">
                            {copy.workspace.generatingTitle}
                          </div>
                          <div className="text-[11px] text-white/50 light:!text-zinc-500">
                            {copy.workspace.generatingSubtitle
                              .replace("{ratio}", aspectRatio)
                              .replace("{elapsed}", String(elapsedTime))}
                          </div>
                        </div>
                      </div>
                      <div
                        className={`flex flex-1 flex-col justify-between gap-2 border-t border-white/5 bg-black/80 p-3 backdrop-blur-sm light:!border-zinc-100 light:!bg-white ${
                          historyLayout === "list"
                            ? "md:min-w-0 md:border-l md:border-t-0"
                            : ""
                        }`}
                      >
                        <p className="line-clamp-2 text-xs leading-relaxed text-white/75 light:!text-zinc-700">
                          {prompt.trim() ||
                            (mode === "objects_swap"
                              ? copy.modes.objectsSwap
                              : copy.modes.motionTransfer)}
                        </p>
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <span className="rounded-lg border border-[#edff52]/25 bg-[#edff52]/10 px-2 py-0.5 text-[10px] font-medium text-[#edff52] light:!border-[#718400]/25 light:!bg-[#718400]/10 light:!text-[#718400]">
                            {mode === "objects_swap"
                              ? copy.badges.objectsSwap
                              : copy.badges.motionTransfer}
                          </span>
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#edff52] light:!text-[#718400]">
                            <FiLoader
                              size={11}
                              className="animate-spin"
                              aria-hidden="true"
                            />
                            <span>{copy.buttons.generating}</span>
                          </span>
                        </div>
                      </div>
                    </div>
                  )}

                  {visibleHistory.map((entry, idx) => {
                    const entryKey = String(entry.id || entry.url || idx);
                    const isSaved = savedKeySet.has(entryKey);
                    const isArmedDelete = armedDeleteId === entryKey;
                    const listView = historyLayout === "list";

                    return (
                      <div
                        key={entryKey}
                        onClick={() => setFullscreenUrl(entry.url)}
                        className={`group relative flex cursor-pointer flex-col overflow-hidden rounded-xl border border-white/[0.08] bg-[#101011] transition-colors hover:border-white/20 light:!border-zinc-200 light:!bg-white ${
                          listView ? "md:flex-row" : ""
                        }`}
                      >
                        <div
                          className={`relative aspect-video w-full overflow-hidden bg-black/40 light:!bg-zinc-100 ${
                            listView ? "md:w-64 md:shrink-0" : ""
                          }`}
                        >
                          <video
                            src={entry.url}
                            className="h-full w-full object-cover transition-opacity hover:opacity-90"
                            controls={false}
                            loop
                            muted
                            playsInline
                            onMouseOver={(e) => e.currentTarget.play()}
                            onMouseOut={(e) => {
                              e.currentTarget.pause();
                              e.currentTarget.currentTime = 0;
                            }}
                          />

                          {/* Hover overlay actions */}
                          <div className="absolute right-2 top-2 z-10 hidden flex-col gap-2 opacity-0 transition-opacity group-hover:opacity-100 md:flex">
                            <GenerationCopyButtons
                              prompt={entry.prompt}
                              onCopyError={onGenerationError}
                            />
                            <button
                              type="button"
                              title={copy.buttons.useAsVideo}
                              aria-label={copy.buttons.useAsVideo}
                              onClick={(e) => {
                                e.stopPropagation();
                                setVideoUrl(entry.url);
                                setVideoName(copy.defaults.selectedVideo);
                                setVideoState(UPLOAD_STATE.READY);
                                toast.success(copy.actions.loadedAsVideo, {
                                  toasterId: MOTION_TOASTER_ID,
                                });
                              }}
                              className="flex h-8 w-8 items-center justify-center rounded-full border border-white/10 bg-black/60 text-[#edff52] backdrop-blur-md transition-all hover:bg-[#edff52] hover:text-black light:!text-[#edff52] light:hover:!text-black"
                            >
                              <FiRepeat size={13} aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              title={copy.buttons.download}
                              aria-label={copy.buttons.download}
                              onClick={(e) => {
                                e.stopPropagation();
                                downloadFile(
                                  entry.url,
                                  `motion-control-${entry.id || idx}.mp4`,
                                );
                              }}
                              className="flex h-8 w-8 items-center justify-center rounded-full border border-white/10 bg-black/60 text-white backdrop-blur-md transition-all hover:bg-[#edff52] hover:text-black light:!text-white light:hover:!text-black"
                            >
                              <FiDownload size={13} aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              title={
                                isArmedDelete
                                  ? copy.actions.confirmDelete
                                  : copy.buttons.delete
                              }
                              aria-label={
                                isArmedDelete
                                  ? copy.actions.confirmDelete
                                  : copy.buttons.delete
                              }
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeleteHistory(entryKey);
                              }}
                              className={`flex h-8 w-8 items-center justify-center rounded-lg border transition ${
                                isArmedDelete
                                  ? "border-red-400 bg-red-500 text-white"
                                  : "border-white/10 bg-black/60 text-red-300 hover:border-red-400/40 hover:bg-red-500 hover:text-white light:!text-red-300"
                              }`}
                            >
                              {isArmedDelete ? (
                                <FiCheck size={13} aria-hidden="true" />
                              ) : (
                                <FiTrash2 size={13} aria-hidden="true" />
                              )}
                            </button>
                          </div>

                          <MobileGenerationActions
                            prompt={entry.prompt}
                            onCopyError={onGenerationError}
                            actions={[
                              {
                                kind: "extend",
                                label: copy.buttons.useAsVideo,
                                onSelect: () => {
                                  setVideoUrl(entry.url);
                                  setVideoName(copy.defaults.selectedVideo);
                                  setVideoState(UPLOAD_STATE.READY);
                                  toast.success(copy.actions.loadedAsVideo, {
                                    toasterId: MOTION_TOASTER_ID,
                                  });
                                },
                              },
                              {
                                kind: "download",
                                label: copy.buttons.download,
                                onSelect: () =>
                                  downloadFile(
                                    entry.url,
                                    `motion-control-${entry.id || idx}.mp4`,
                                  ),
                              },
                              {
                                kind: "delete",
                                label: copy.buttons.delete,
                                danger: true,
                                onSelect: () => handleDeleteHistory(entryKey),
                              },
                            ]}
                          />
                        </div>

                        <div
                          className={`flex flex-1 flex-col justify-between gap-2 border-t border-white/5 bg-black/80 p-3 backdrop-blur-sm light:!border-zinc-100 light:!bg-white ${
                            listView
                              ? "md:min-w-0 md:border-l md:border-t-0"
                              : ""
                          }`}
                        >
                          <p
                            className="line-clamp-2 text-xs leading-relaxed text-white/75 light:!text-zinc-700"
                            title={entry.prompt}
                          >
                            {entry.prompt}
                          </p>
                          <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="whitespace-nowrap rounded-lg border border-[#edff52]/20 bg-[#edff52]/10 px-2 py-0.5 text-[10px] font-medium text-[#edff52] light:!border-[#718400]/25 light:!bg-[#718400]/10 light:!text-[#718400]">
                                {entry.mode === "objects_swap"
                                  ? copy.badges.objectsSwap
                                  : copy.badges.motionTransfer}
                              </span>
                              <span className="text-[10px] text-white/45 light:!text-zinc-500">
                                {entry.duration ? `${entry.duration}s • ` : ""}
                                {entry.aspectRatio || "16:9"}
                              </span>
                            </div>

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleSaveEntry(entry, idx);
                              }}
                              title={
                                isSaved
                                  ? copy.workspace.removeFromLibrary
                                  : copy.workspace.saveToLibrary
                              }
                              className={`inline-flex h-7 items-center gap-1.5 rounded-lg border px-2 text-[11px] transition ${
                                isSaved
                                  ? "border-[#edff52]/30 bg-[#edff52]/[0.08] text-[#edff52] light:!border-[#718400]/30 light:!bg-[#718400]/10 light:!text-[#718400]"
                                  : "border-white/10 text-white/55 hover:border-white/20 hover:text-white light:!border-zinc-200 light:!text-zinc-600"
                              }`}
                            >
                              {isSaved ? (
                                <FiCheck aria-hidden="true" />
                              ) : (
                                <FiBookmark aria-hidden="true" />
                              )}
                              <span>
                                {isSaved
                                  ? copy.workspace.saved
                                  : copy.workspace.save}
                              </span>
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="flex min-h-[260px] flex-col items-center justify-center rounded-xl border border-dashed border-white/10 bg-[#101011] px-5 py-8 text-center light:!border-zinc-200 light:!bg-white">
                  <span className="mb-3 flex h-10 w-10 items-center justify-center rounded-lg bg-white/[0.05] text-[#edff52] light:!bg-zinc-100 light:!text-[#718400]">
                    {history.length > 0 ? (
                      <FiSearch size={18} aria-hidden="true" />
                    ) : (
                      <FiSliders size={18} aria-hidden="true" />
                    )}
                  </span>
                  <h2 className="text-sm font-medium">
                    {history.length > 0
                      ? copy.workspace.noMatches
                      : copy.workspace.emptyTitle}
                  </h2>
                  <p className="mt-1.5 max-w-md text-xs leading-5 text-white/45 light:!text-zinc-500">
                    {history.length > 0
                      ? copy.workspace.noMatchesDescription
                      : copy.workspace.emptyDescription}
                  </p>
                  {history.length > 0 ? (
                    <button
                      type="button"
                      onClick={() => {
                        setHistoryQuery("");
                        setHistoryFilter("all");
                      }}
                      className="mt-3 rounded-lg border border-white/10 px-3 py-2 text-xs font-medium text-white/65 transition hover:border-white/25 hover:text-white light:!border-zinc-200 light:!text-zinc-700"
                    >
                      {copy.workspace.clearFilters}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => videoInputRef.current?.click()}
                      className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-[#edff52] px-3.5 py-2 text-xs font-medium text-black transition hover:brightness-95"
                    >
                      <FiVideo size={14} aria-hidden="true" />
                      <span>{copy.labels.referenceVideo}</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* --------------------------------------------------------------- */}
          {/* LIBRARY VIEW (Featured Model Showcase, Model Cards, Asset Lib)  */}
          {/* --------------------------------------------------------------- */}
          {workspaceView === "library" && (
            <div className="flex flex-col gap-6 pb-8">
              {selectedModel && (
                <section
                  className="grid overflow-hidden rounded-xl border border-white/[0.08] bg-[#111112] light:!border-zinc-200 light:!bg-white lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]"
                  aria-labelledby="motion-featured-model-title"
                >
                  <div className="flex min-w-0 flex-col justify-center p-5 sm:p-7">
                    <span className="mb-3 w-fit rounded border border-white/10 px-2 py-1 text-[10px] font-medium text-white/50 light:!border-zinc-200 light:!text-zinc-500">
                      {copy.workspace.featuredModel}
                    </span>
                    <h1
                      id="motion-featured-model-title"
                      className="max-w-xl text-3xl font-semibold uppercase leading-[1.02] tracking-tight sm:text-5xl"
                    >
                      {selectedModel.name}
                    </h1>
                    <p className="mt-3 max-w-xl text-sm leading-6 text-white/55 light:!text-zinc-600">
                      {selectedModel.description ||
                        copy.workspace.featuredDescription}
                    </p>
                    <div className="mt-5 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setWorkspaceView("history")}
                        className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#edff52] px-3.5 text-xs font-medium text-black transition hover:brightness-95"
                      >
                        {copy.workspace.useModel}
                        <FiArrowDown aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setWorkspaceView("how")}
                        className="inline-flex h-9 items-center gap-2 rounded-lg border border-white/10 px-3.5 text-xs font-medium text-white/75 transition hover:border-white/20 hover:text-white light:!border-zinc-200 light:!text-zinc-700 light:hover:!bg-zinc-50"
                      >
                        {copy.workspace.howItWorks}
                        <FiInfo aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                  <div className="relative min-h-[220px] overflow-hidden bg-black/20 sm:min-h-[300px] light:!bg-zinc-100">
                    <MotionModelPreviewMedia
                      modelId={selectedModel.id}
                      alt={selectedModel.name}
                      autoPlay
                      className="absolute inset-0 h-full w-full object-cover"
                    />
                    <span className="video-model-card-overlay absolute left-3 top-3 rounded bg-black/60 px-2 py-1 text-[10px] text-white backdrop-blur-sm light:!text-white">
                      {copy.dropdowns.providerName || "ByteDance"}
                    </span>
                  </div>
                </section>
              )}

              <section aria-labelledby="motion-library-models-title">
                <div className="mb-2.5 flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <h2
                      id="motion-library-models-title"
                      className="text-2xl font-semibold uppercase tracking-tight"
                    >
                      {copy.workspace.moreLikeThis}
                    </h2>
                    <p className="mt-1 text-xs leading-5 text-white/50 light:!text-zinc-600">
                      {copy.workspace.exploreModelsDescription}
                    </p>
                  </div>
                  <span className="text-xs text-white/40 light:!text-zinc-500">
                    {copy.workspace.modelCount.replace(
                      "{count}",
                      String(motionControlModels.length),
                    )}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
                  {motionControlModels.map((model) => {
                    const isSelected = model.id === selectedModelId;
                    return (
                      <button
                        key={model.id}
                        type="button"
                        aria-pressed={isSelected}
                        onMouseEnter={() => setHoveredLibraryModelId(model.id)}
                        onMouseLeave={() =>
                          setHoveredLibraryModelId((prev) =>
                            prev === model.id ? null : prev,
                          )
                        }
                        onFocus={() => setHoveredLibraryModelId(model.id)}
                        onBlur={() =>
                          setHoveredLibraryModelId((prev) =>
                            prev === model.id ? null : prev,
                          )
                        }
                        onClick={() => {
                          setSelectedModelId(model.id);
                          setModelPickerOpen(false);
                        }}
                        className={`group relative isolate block w-full overflow-hidden rounded-xl border bg-[#111112] text-left transition [contain:paint] light:!bg-white ${
                          isSelected
                            ? "border-[#edff52] ring-1 ring-[#edff52]/40 light:!border-[#718400] light:!ring-[#718400]/30"
                            : "border-white/[0.08] hover:border-white/20 light:!border-zinc-200 light:hover:!border-zinc-300"
                        }`}
                      >
                        <span className="relative isolate block aspect-[4/3] overflow-hidden bg-black/30 [contain:paint] light:!bg-zinc-100">
                          <MotionModelPreviewMedia
                            modelId={model.id}
                            alt={model.name}
                            active={hoveredLibraryModelId === model.id}
                            className="absolute inset-0 h-full w-full object-cover object-center transition-transform duration-300 group-hover:scale-[1.03]"
                          />
                          <span className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/5 to-transparent opacity-80 transition group-hover:opacity-100" />
                          <span className="video-model-preview-caption absolute inset-x-0 bottom-0 block truncate px-3 pb-3 pt-8 text-xs font-medium text-white light:[&.video-model-preview-caption]:!text-white">
                            {model.name}
                          </span>
                          {isSelected && (
                            <span className="absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full bg-[#edff52] text-black">
                              <FiCheck size={14} aria-hidden="true" />
                            </span>
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>

              {savedEntries.length > 0 && (
                <section
                  aria-labelledby="motion-saved-library-title"
                  className="pt-2"
                >
                  <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
                    <div>
                      <h2
                        id="motion-saved-library-title"
                        className="text-lg font-medium tracking-tight"
                      >
                        {copy.workspace.libraryTitle}
                      </h2>
                      <p className="mt-1 text-xs leading-5 text-white/50 light:!text-zinc-600">
                        {copy.workspace.libraryDescription}
                      </p>
                    </div>
                    <span className="text-xs text-white/45 light:!text-zinc-500">
                      {copy.workspace.resultCount.replace(
                        "{count}",
                        String(savedEntries.length),
                      )}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2 2xl:grid-cols-3">
                    {savedEntries.map(({ entry, idx, key }) => (
                      <div
                        key={key}
                        onClick={() => setFullscreenUrl(entry.url)}
                        className="group relative flex cursor-pointer flex-col overflow-hidden rounded-xl border border-white/[0.08] bg-[#101011] transition-colors hover:border-white/20 light:!border-zinc-200 light:!bg-white"
                      >
                        <video
                          src={entry.url}
                          className="aspect-video w-full bg-black/40 object-cover transition-opacity hover:opacity-85"
                          controls={false}
                          loop
                          muted
                          playsInline
                          onMouseOver={(e) => e.currentTarget.play()}
                          onMouseOut={(e) => {
                            e.currentTarget.pause();
                            e.currentTarget.currentTime = 0;
                          }}
                        />
                        <div className="flex items-center justify-between gap-2 border-t border-white/[0.06] p-3 light:!border-zinc-100">
                          <span className="truncate text-xs font-medium text-white light:!text-zinc-900">
                            {entry.prompt || entry.model || copy.badges.motionControl}
                          </span>
                          <div className="flex shrink-0 items-center gap-1.5">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                downloadFile(
                                  entry.url,
                                  `motion-control-${entry.id || idx}.mp4`,
                                );
                              }}
                              aria-label={copy.buttons.download}
                              className="flex h-7 w-7 items-center justify-center rounded-md border border-white/10 text-white/60 transition hover:border-white/25 hover:text-white light:!border-zinc-200 light:!text-zinc-600"
                            >
                              <FiDownload size={12} aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleSaveEntry(entry, idx);
                              }}
                              aria-label={copy.workspace.removeFromLibrary}
                              className="flex h-7 items-center gap-1 rounded-md border border-[#edff52]/30 bg-[#edff52]/10 px-2 text-[11px] text-[#edff52] light:!border-[#718400]/30 light:!bg-[#718400]/10 light:!text-[#718400]"
                            >
                              <FiCheck size={11} aria-hidden="true" />
                              {copy.workspace.saved}
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </div>
          )}

          {/* --------------------------------------------------------------- */}
          {/* HOW IT WORKS VIEW                                               */}
          {/* --------------------------------------------------------------- */}
          {workspaceView === "how" && (
            <section
              className="animate-fade-in-up pb-6"
              aria-labelledby="motion-control-how-title"
            >
              <p className="mb-2 text-xs font-medium uppercase tracking-wide text-[#edff52] light:!text-[#718400]">
                {copy.workspace.howItWorks}
              </p>
              <h2
                id="motion-control-how-title"
                className="text-xl font-medium tracking-tight"
              >
                {copy.workspace.howTitle}
              </h2>
              <p className="mt-1.5 max-w-2xl text-sm leading-5 text-white/50 light:!text-zinc-600">
                {copy.workspace.howDescription}
              </p>
              <div className="mt-5 grid gap-3 md:grid-cols-3">
                {copy.workspace.steps.map((step, index) => (
                  <article
                    key={step.title}
                    className="rounded-xl border border-white/[0.08] bg-[#111112] p-4 light:!border-zinc-200 light:!bg-white"
                  >
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#edff52] text-sm font-medium text-black">
                      {index + 1}
                    </span>
                    <h3 className="mt-3 text-sm font-medium">{step.title}</h3>
                    <p className="mt-1.5 text-xs leading-5 text-white/50 light:!text-zinc-600">
                      {step.description}
                    </p>
                  </article>
                ))}
              </div>
            </section>
          )}
        </div>
      </main>

      {/* ================================================================= */}
      {/* FULLSCREEN VIDEO MODAL                                            */}
      {/* ================================================================= */}
      {fullscreenUrl && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/95 p-4 backdrop-blur-sm animate-fade-in light:!bg-black/90"
          onClick={() => setFullscreenUrl(null)}
        >
          <button
            type="button"
            onClick={() => setFullscreenUrl(null)}
            aria-label={copy.actions.close}
            className="absolute right-4 top-4 z-10 flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white transition-all hover:bg-white/20 light:!text-white"
          >
            <FiX size={20} aria-hidden="true" />
          </button>

          <div
            className="flex max-h-[90vh] max-w-4xl flex-col items-center gap-3"
            onClick={(e) => e.stopPropagation()}
          >
            <video
              src={fullscreenUrl}
              controls
              autoPlay
              playsInline
              className="max-h-[76vh] w-auto max-w-full rounded-xl border border-white/10 bg-black shadow-2xl"
            />
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setVideoUrl(fullscreenUrl);
                  setVideoName(copy.defaults.selectedVideo);
                  setVideoState(UPLOAD_STATE.READY);
                  toast.success(copy.actions.loadedAsVideo, {
                    toasterId: MOTION_TOASTER_ID,
                  });
                }}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/15 bg-white/10 px-3 text-xs font-medium text-white transition hover:bg-[#edff52] hover:text-black light:!text-white light:hover:!text-black"
              >
                <FiRepeat size={13} aria-hidden="true" />
                <span>{copy.buttons.useAsVideo}</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadFile(fullscreenUrl, `motion-control-${Date.now()}.mp4`)
                }
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/15 bg-white/10 px-3 text-xs font-medium text-white transition hover:bg-[#edff52] hover:text-black light:!text-white light:hover:!text-black"
              >
                <FiDownload size={13} aria-hidden="true" />
                <span>{copy.buttons.download}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <Toaster
        toasterId={MOTION_TOASTER_ID}
        position="top-right"
        containerStyle={{ zIndex: 99999 }}
        toastOptions={{
          duration: 5000,
          style: {
            background: "#18181b",
            color: "#ffffff",
            border: "1px solid rgba(255,255,255,0.15)",
            fontSize: "13px",
            borderRadius: "12px",
            boxShadow: "0 10px 30px rgba(0,0,0,0.6)",
            maxWidth: "440px",
            wordBreak: "break-word",
            whiteSpace: "pre-wrap",
            padding: "12px 16px",
          },
        }}
      />
    </div>
  );
}
