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
  FiX,
} from "react-icons/fi";
import { processRecast, uploadFile } from "../muapi.js";
import {
  getAspectRatiosForRecastModel,
  getRecastModelById,
  recastModels,
} from "../models.js";
import { formatErrorMessage } from "../utils/formatError.js";
import { scopedPersistKey, migrateLegacyPersistKey } from "../persistKey.js";
import MobileGenerationActions, {
  GenerationCopyButtons,
} from "./MobileGenerationActions.jsx";
import UploadedMediaDropdown, {
  useUploadedMediaLibrary,
} from "./UploadedMediaDropdown.jsx";
import { GenerationCost } from "../costEstimate.js";
import {
  MAX_IMAGE_SIZE_BYTES,
  MAX_VIDEO_SIZE_BYTES,
  RECAST_MODEL_MEDIA,
  RECAST_PROVIDER_META,
  buildRecastPayload,
  isImageMediaUrl,
  validateRecastInputs,
} from "../utils/recastConfig.js";
import en from "../messages/en/recastStudio.json";
import zh from "../messages/zh/recastStudio.json";
import cs from "../messages/cs/recastStudio.json";
import { resolveCopy } from "../i18nUtils";

const RECAST_TOASTER_ID = "recast-body-swap-studio";

async function downloadFile(url, filename) {
  try {
    const response = await fetch(url);
    const blob = await response.blob();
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
    width: 264,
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
// Aspect Ratio Proportion Glyph & Minimal Sidebar Select Dropdown
// ---------------------------------------------------------------------------
function AspectRatioGlyph({ ratio }) {
  const dimensions = {
    "21:9": { w: 14, h: 6 },
    "16:9": { w: 13, h: 8 },
    "4:3": { w: 12, h: 9 },
    "1:1": { w: 11, h: 11 },
    "3:4": { w: 9, h: 12 },
    "9:16": { w: 7, h: 12 },
  }[ratio] || { w: 11, h: 9 };

  return (
    <span
      aria-hidden="true"
      style={{ width: `${dimensions.w}px`, height: `${dimensions.h}px` }}
      className="inline-block shrink-0 rounded-[2px] border border-current opacity-70"
    />
  );
}

function SidebarSelectDropdown({
  label,
  tooltip,
  value,
  options,
  onChange,
  openUpward = false,
  showAspectGlyph = false,
}) {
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

  const activeOption =
    options.find((opt) => opt.value === value) || options[0] || { label: value };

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
          className={`flex h-9 w-full items-center justify-between gap-2 rounded-lg border px-3 text-xs font-medium transition ${
            isOpen
              ? "border-[#edff52]/55 bg-[#edff52]/[0.06] text-white light:!border-[#718400]/50 light:!bg-[#718400]/[0.06] light:!text-zinc-900"
              : "border-white/10 bg-[#111112] text-white/85 hover:border-white/25 light:!border-zinc-200 light:!bg-white light:!text-zinc-800 light:hover:!border-zinc-300"
          }`}
        >
          <span className="flex min-w-0 items-center gap-2">
            {showAspectGlyph && <AspectRatioGlyph ratio={value} />}
            <span className="truncate">{activeOption.label}</span>
          </span>
          <FiChevronDown
            size={13}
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
            className={`audio-dropdown-panel absolute left-0 right-0 z-50 rounded-lg border border-white/10 bg-[#141417] p-1.5 shadow-2xl light:!border-zinc-200 light:!bg-white ${
              openUpward ? "bottom-full mb-1.5" : "top-full mt-1.5"
            }`}
          >
            <div className="custom-scrollbar flex max-h-60 flex-col gap-0.5 overflow-y-auto">
              {options.map((opt) => {
                const isSelected = opt.value === value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => {
                      onChange(opt.value);
                      setIsOpen(false);
                    }}
                    className={`flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left text-xs transition ${
                      isSelected
                        ? "bg-[#edff52] font-medium text-black"
                        : "text-white/75 hover:bg-white/[0.06] hover:text-white light:!text-zinc-700 light:hover:!bg-zinc-100"
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      {showAspectGlyph && <AspectRatioGlyph ratio={opt.value} />}
                      <span className="truncate">{opt.label}</span>
                    </span>
                    {isSelected && <FiCheck size={12} aria-hidden="true" />}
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
// Provider-grouped Model Picker Popover
// ---------------------------------------------------------------------------
function RecastModelPicker({
  selectedModelId,
  onSelect,
  onClose,
  copy,
}) {
  const [query, setQuery] = useState("");
  const [providerFilter, setProviderFilter] = useState("all");
  const [collapsedProviders, setCollapsedProviders] = useState({});

  useEffect(() => {
    const handleEscape = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [onClose]);

  const providerTabs = [
    { id: "all", label: copy.labels.allModels || "All" },
    ...Object.values(RECAST_PROVIDER_META).map((meta) => ({
      id: meta.key,
      label: meta.name,
    })),
  ];
  const activeTab =
    providerTabs.find((t) => t.id === providerFilter) || providerTabs[0];

  const { filteredCount, groups } = useMemo(() => {
    const q = query.trim().toLowerCase();
    const map = new Map();
    let total = 0;

    for (const m of recastModels) {
      const pKey = m.provider || RECAST_MODEL_MEDIA[m.id]?.providerKey || "kling";
      if (providerFilter !== "all" && pKey !== providerFilter) continue;
      const meta = RECAST_PROVIDER_META[pKey] || {
        key: pKey,
        name: m.provider_name || pKey,
      };
      if (
        q &&
        !`${m.name} ${m.id} ${meta.name} ${m.description || ""}`
          .toLowerCase()
          .includes(q)
      ) {
        continue;
      }
      if (!map.has(meta.key)) {
        map.set(meta.key, { meta, items: [] });
      }
      map.get(meta.key).items.push(m);
      total += 1;
    }
    return { filteredCount: total, groups: Array.from(map.values()) };
  }, [providerFilter, query]);

  const modelsSuffix = copy.labels.modelsSuffix || "models";

  return (
    <div
      role="dialog"
      aria-label={copy.labels.selectModel || copy.labels.model}
      onClick={(e) => e.stopPropagation()}
      className="fixed inset-x-0 top-[112px] bottom-[77px] z-[80] flex min-h-0 flex-col overflow-hidden bg-[#0c0c0f] p-4 xl:absolute xl:inset-x-0 xl:top-12 xl:bottom-[77px] xl:z-50 light:!bg-white"
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-white/65 light:!text-zinc-600">
          {copy.labels.selectModel || copy.labels.model}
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
            {providerTabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                aria-pressed={providerFilter === tab.id}
                onClick={() => setProviderFilter(tab.id)}
                className={`shrink-0 rounded-lg border px-2.5 py-1.5 text-[10px] font-medium transition-colors ${
                  providerFilter === tab.id
                    ? "border-[#edff52] bg-[#edff52] text-black light:!text-zinc-900"
                    : "border-white/[0.04] bg-white/[0.02] text-white/50 hover:bg-white/5 hover:text-white light:!border-zinc-200 light:!bg-white light:!text-zinc-500 light:hover:!bg-zinc-50 light:hover:!text-zinc-900"
                }`}
              >
                {tab.label}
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
              placeholder={copy.labels.searchModels}
              aria-label={copy.labels.searchModels}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onClick={(e) => e.stopPropagation()}
              className="video-model-search-input min-w-0 w-full border-none bg-transparent p-0 text-xs text-white outline-none focus:ring-0 placeholder:text-white/35 light:!text-zinc-900 light:placeholder:!text-zinc-400"
            />
          </label>
        </div>

        <div className="flex shrink-0 items-center justify-between px-2 py-1 text-xs font-medium text-secondary">
          <span>
            {activeTab.label} {modelsSuffix}
          </span>
          <span className="rounded-full bg-white/[0.06] px-1.5 py-0.5 text-[10px] text-white/50 light:!bg-zinc-100 light:!text-zinc-500">
            {filteredCount}
          </span>
        </div>

        <div className="custom-scrollbar flex min-h-0 min-w-0 flex-1 flex-col gap-2 overflow-y-auto overflow-x-hidden pr-1 pb-2">
          {groups.length === 0 ? (
            <div className="py-6 text-center text-xs text-white/40 light:!text-zinc-500">
              {copy.labels.noModelsFound}
            </div>
          ) : (
            groups.map(({ meta, items }) => {
              const isExpanded =
                Boolean(query.trim()) || !collapsedProviders[meta.key];
              const groupDomId = `recast-model-provider-${meta.key}`;
              return (
                <section
                  key={meta.key}
                  className="shrink-0 overflow-hidden rounded-lg border border-white/[0.08] bg-[#111112] light:!border-zinc-200 light:!bg-white"
                >
                  <button
                    type="button"
                    aria-expanded={isExpanded}
                    aria-controls={groupDomId}
                    aria-label={`${meta.name}, ${items.length} ${modelsSuffix}`}
                    onClick={() =>
                      setCollapsedProviders((prev) => ({
                        ...prev,
                        [meta.key]: !prev[meta.key],
                      }))
                    }
                    className="flex w-full min-w-0 items-center gap-2.5 px-2.5 py-2 text-left transition-colors hover:bg-white/[0.04] light:hover:!bg-zinc-50"
                  >
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-sky-500/25 bg-sky-500/10 text-[10px] font-medium text-sky-400 light:!border-zinc-200 light:!bg-zinc-100 light:!text-zinc-700">
                      {meta.logo ? (
                        <img
                          src={meta.logo}
                          alt=""
                          aria-hidden="true"
                          className="h-full w-full object-contain p-1"
                        />
                      ) : (
                        <span>{meta.name.slice(0, 2).toUpperCase()}</span>
                      )}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-xs font-medium text-white light:!text-zinc-900">
                      {meta.name}
                    </span>
                    <span className="rounded-full bg-white/[0.06] px-1.5 py-0.5 text-[10px] text-white/50 light:!bg-zinc-100 light:!text-zinc-500">
                      {items.length}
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
                      aria-label={meta.name}
                      className="space-y-0.5 border-t border-white/[0.06] p-1 light:!border-zinc-100"
                    >
                      {items.map((model) => {
                        const isSelected = model.id === selectedModelId;
                        return (
                          <button
                            key={model.id}
                            type="button"
                            aria-pressed={isSelected}
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelect(model);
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
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

function ModelPreviewMedia({ model, className }) {
  const media = RECAST_MODEL_MEDIA[model?.id] || {};
  const videoUrl =
    media.previewVideoUrl ||
    (model?.example_url && /\.(mp4|webm|mov)(\?|#|$)/i.test(model.example_url)
      ? model.example_url
      : null);
  const imageUrl = media.previewImageUrl || model?.image_url || model?.example_url;

  if (videoUrl) {
    return (
      <video
        src={videoUrl}
        poster={imageUrl || undefined}
        muted
        loop
        playsInline
        preload="metadata"
        onMouseOver={(e) => e.currentTarget.play()?.catch(() => {})}
        onMouseOut={(e) => {
          e.currentTarget.pause();
          e.currentTarget.currentTime = 0;
        }}
        className={className}
      />
    );
  }
  return <img src={imageUrl} alt={model?.name || ""} className={className} />;
}

// ---------------------------------------------------------------------------
// Main Recast / Body Swap Studio Component
// ---------------------------------------------------------------------------
export default function RecastStudio({
  apiKey,
  onGenerationStart,
  onGenerationEnd,
  onGenerationComplete,
  onGenerationError,
  onNavigateTab,
  historyItems,
  droppedFiles,
  onFilesHandled,
  locale = "en",
}) {
  const copy = useMemo(() => resolveCopy(en, { zh, cs }[locale], locale), [locale]);
  const LEGACY_PERSIST_KEY = "hg_recast_studio_persistent";
  const PERSIST_KEY = scopedPersistKey(LEGACY_PERSIST_KEY, apiKey);
  const SAVED_PERSIST_KEY = scopedPersistKey("hg_recast_saved_v1", apiKey);

  useEffect(() => {
    migrateLegacyPersistKey(LEGACY_PERSIST_KEY, PERSIST_KEY);
  }, [PERSIST_KEY]);

  // ── Model & Parameter State ──────────────────────────────────────────────
  const defaultModel = recastModels[0];
  const [selectedModelId, setSelectedModelId] = useState(
    defaultModel?.id || "kling-v3.0-pro-recast",
  );
  const [aspectRatio, setAspectRatio] = useState("16:9");
  const [characterOrientation, setCharacterOrientation] = useState("image");
  const [keepOriginalSound, setKeepOriginalSound] = useState(true);
  const [wanMode, setWanMode] = useState("animate");
  const [wanResolution, setWanResolution] = useState("480p");
  const [prompt, setPrompt] = useState("");

  // ── Media State ──────────────────────────────────────────────────────────
  const [videoUrl, setVideoUrl] = useState("");
  const [videoName, setVideoName] = useState("");
  const [isVideoUploading, setIsVideoUploading] = useState(false);
  const [videoProgress, setVideoProgress] = useState(0);

  const [imageUrl, setImageUrl] = useState("");
  const [imageName, setImageName] = useState("");
  const [isImageUploading, setIsImageUploading] = useState(false);
  const [imageProgress, setImageProgress] = useState(0);

  const [isVideoDragging, setIsVideoDragging] = useState(false);
  const [isImageDragging, setIsImageDragging] = useState(false);
  const videoDragCounterRef = useRef(0);
  const imageDragCounterRef = useRef(0);

  const videoInputRef = useRef(null);
  const imageInputRef = useRef(null);
  const textareaRef = useRef(null);

  const {
    videos: libraryVideos,
    images: libraryImages,
    recordMedia,
    deleteMedia,
  } = useUploadedMediaLibrary(apiKey);

  // ── Workspace & History State ────────────────────────────────────────────
  const [internalHistory, setInternalHistory] = useState([]);
  const history = historyItems ?? internalHistory;
  const [savedKeys, setSavedKeys] = useState([]);
  const [workspaceView, setWorkspaceView] = useState("history");
  const [historyFilter, setHistoryFilter] = useState("all");
  const [historyLayout, setHistoryLayout] = useState("grid");
  const [historyQuery, setHistoryQuery] = useState("");
  const [modelPickerOpen, setModelPickerOpen] = useState(false);

  const [isGenerating, setIsGenerating] = useState(false);
  const [elapsedTime, setElapsedTime] = useState(0);
  const timerRef = useRef(null);
  const [validationError, setValidationError] = useState(null);
  const [armedDeleteId, setArmedDeleteId] = useState(null);
  const [fullscreenUrl, setFullscreenUrl] = useState(null);

  const hydratedKeyRef = useRef(null);

  // ── Persistence: Scoped Load & Save ──────────────────────────────────────
  useEffect(() => {
    hydratedKeyRef.current = null;
    try {
      const raw = localStorage.getItem(PERSIST_KEY);
      if (raw) {
        const data = JSON.parse(raw);
        const restoredModel = getRecastModelById(data.selectedModelId);
        setSelectedModelId(restoredModel?.id || defaultModel?.id || "kling-v3.0-pro-recast");
        setAspectRatio(data.selectedAspectRatio || data.aspectRatio || "16:9");
        setCharacterOrientation(
          data.characterOrientation === "video" ? "video" : "image",
        );
        setKeepOriginalSound(
          typeof data.keepOriginalSound === "boolean"
            ? data.keepOriginalSound
            : true,
        );
        setWanMode(data.wanMode === "replace" ? "replace" : "animate");
        setWanResolution(data.wanResolution === "720p" ? "720p" : "480p");
        setVideoUrl(typeof data.videoUrl === "string" ? data.videoUrl : "");
        setVideoName(typeof data.videoName === "string" ? data.videoName : "");
        setImageUrl(typeof data.imageUrl === "string" ? data.imageUrl : "");
        setImageName(typeof data.imageName === "string" ? data.imageName : "");
        setPrompt(typeof data.prompt === "string" ? data.prompt : "");
        setInternalHistory(
          Array.isArray(data.internalHistory) ? data.internalHistory : [],
        );
      } else {
        setSelectedModelId(defaultModel?.id || "kling-v3.0-pro-recast");
        setAspectRatio("16:9");
        setCharacterOrientation("image");
        setKeepOriginalSound(true);
        setWanMode("animate");
        setWanResolution("480p");
        setVideoUrl("");
        setVideoName("");
        setImageUrl("");
        setImageName("");
        setPrompt("");
        setInternalHistory([]);
      }
    } catch {
      // Ignore corrupt storage.
    }

    try {
      const rawSaved = localStorage.getItem(SAVED_PERSIST_KEY);
      const parsed = rawSaved ? JSON.parse(rawSaved) : [];
      setSavedKeys(Array.isArray(parsed) ? parsed : []);
    } catch {
      setSavedKeys([]);
    }

    hydratedKeyRef.current = PERSIST_KEY;
  }, [PERSIST_KEY, SAVED_PERSIST_KEY, defaultModel?.id]);

  useEffect(() => {
    if (hydratedKeyRef.current !== PERSIST_KEY) return undefined;
    const timer = setTimeout(() => {
      try {
        localStorage.setItem(
          PERSIST_KEY,
          JSON.stringify({
            selectedModelId,
            selectedAspectRatio: aspectRatio,
            characterOrientation,
            keepOriginalSound,
            wanMode,
            wanResolution,
            videoUrl,
            videoName,
            imageUrl,
            imageName,
            prompt,
            internalHistory,
          }),
        );
      } catch {
        // Ignore storage quota errors.
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [
    PERSIST_KEY,
    selectedModelId,
    aspectRatio,
    characterOrientation,
    keepOriginalSound,
    wanMode,
    wanResolution,
    videoUrl,
    videoName,
    imageUrl,
    imageName,
    prompt,
    internalHistory,
  ]);

  const persistSavedKeys = useCallback(
    (next) => {
      setSavedKeys(next);
      try {
        localStorage.setItem(SAVED_PERSIST_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors.
      }
    },
    [SAVED_PERSIST_KEY],
  );

  useEffect(() => {
    if (!armedDeleteId) return undefined;
    const timer = setTimeout(() => setArmedDeleteId(null), 4000);
    return () => clearTimeout(timer);
  }, [armedDeleteId]);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!fullscreenUrl) return undefined;
    const handleEscape = (e) => {
      if (e.key === "Escape") setFullscreenUrl(null);
    };
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [fullscreenUrl]);

  useEffect(() => {
    if (validationError) setValidationError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [videoUrl, imageUrl, selectedModelId]);

  // ── Derived Model Capabilities ───────────────────────────────────────────
  const selectedModel = useMemo(
    () => getRecastModelById(selectedModelId) || recastModels[0],
    [selectedModelId],
  );

  const aspectOptions = useMemo(
    () => getAspectRatiosForRecastModel(selectedModel?.id),
    [selectedModel?.id],
  );
  const showPrompt = Boolean(selectedModel?.hasPrompt);
  const showAspect = aspectOptions.length > 0;
  const showOrientation = Boolean(selectedModel?.inputs?.character_orientation);
  const showKeepSound = Boolean(selectedModel?.inputs?.keep_original_sound);
  const showWanMode = Boolean(selectedModel?.inputs?.mode);
  const showWanResolution = Boolean(selectedModel?.inputs?.resolution);

  const handleModelSelect = useCallback((model) => {
    if (!model) return;
    setSelectedModelId(model.id);
    const ratios = getAspectRatiosForRecastModel(model.id);
    if (ratios.length > 0) {
      setAspectRatio(model.inputs?.aspect_ratio?.default ?? ratios[0]);
    }
    if (model.inputs?.character_orientation?.default) {
      setCharacterOrientation(model.inputs.character_orientation.default);
    }
    if (typeof model.inputs?.keep_original_sound?.default === "boolean") {
      setKeepOriginalSound(model.inputs.keep_original_sound.default);
    }
    if (model.inputs?.mode?.default) {
      setWanMode(model.inputs.mode.default);
    }
    if (model.inputs?.resolution?.default) {
      setWanResolution(model.inputs.resolution.default);
    }
  }, []);

  // ── Upload Handlers ──────────────────────────────────────────────────────
  const handleVideoUpload = useCallback(
    async (file) => {
      if (!file) return;
      if (file.type && !file.type.startsWith("video/")) {
        toast.error(copy.errors.invalidVideoType, {
          toasterId: RECAST_TOASTER_ID,
        });
        return;
      }
      if (file.size > MAX_VIDEO_SIZE_BYTES) {
        toast.error(copy.errors.videoTooLarge, {
          toasterId: RECAST_TOASTER_ID,
        });
        return;
      }

      setIsVideoUploading(true);
      setVideoProgress(0);
      try {
        const url = await uploadFile(apiKey, file, (pct) => setVideoProgress(pct));
        setVideoUrl(url);
        setVideoName(file.name || copy.defaults.selectedVideo);
        recordMedia("videos", {
          url,
          name: file.name || copy.defaults.selectedVideo,
        });
      } catch (err) {
        toast.error(formatErrorMessage(err) || copy.errors.videoUploadFailed, {
          toasterId: RECAST_TOASTER_ID,
        });
      } finally {
        setIsVideoUploading(false);
        setVideoProgress(0);
      }
    },
    [
      apiKey,
      copy.defaults.selectedVideo,
      copy.errors.invalidVideoType,
      copy.errors.videoTooLarge,
      copy.errors.videoUploadFailed,
      recordMedia,
    ],
  );

  const handleImageUpload = useCallback(
    async (file) => {
      if (!file) return;
      if (file.type && !file.type.startsWith("image/")) {
        toast.error(copy.errors.invalidImageType, {
          toasterId: RECAST_TOASTER_ID,
        });
        return;
      }
      if (file.size > MAX_IMAGE_SIZE_BYTES) {
        toast.error(copy.errors.imageTooLarge, {
          toasterId: RECAST_TOASTER_ID,
        });
        return;
      }

      setIsImageUploading(true);
      setImageProgress(0);
      try {
        const url = await uploadFile(apiKey, file, (pct) => setImageProgress(pct));
        setImageUrl(url);
        setImageName(file.name || copy.defaults.selectedImage);
        recordMedia("images", {
          url,
          name: file.name || copy.defaults.selectedImage,
        });
      } catch (err) {
        toast.error(formatErrorMessage(err) || copy.errors.imageUploadFailed, {
          toasterId: RECAST_TOASTER_ID,
        });
      } finally {
        setIsImageUploading(false);
        setImageProgress(0);
      }
    },
    [
      apiKey,
      copy.defaults.selectedImage,
      copy.errors.imageTooLarge,
      copy.errors.imageUploadFailed,
      copy.errors.invalidImageType,
      recordMedia,
    ],
  );

  // Consume dropped files from StandaloneShell
  useEffect(() => {
    if (!droppedFiles || droppedFiles.length === 0) return;
    const files = Array.from(droppedFiles);
    const videoFile = files.find((f) => f.type?.startsWith("video/"));
    const imageFile = files.find((f) => f.type?.startsWith("image/"));

    (async () => {
      if (videoFile) await handleVideoUpload(videoFile);
      if (imageFile) await handleImageUpload(imageFile);
      onFilesHandled?.();
    })();
  }, [droppedFiles, handleImageUpload, handleVideoUpload, onFilesHandled]);

  // ── Generation ───────────────────────────────────────────────────────────
  const costParams = useMemo(() => {
    if (!videoUrl || !imageUrl) return null;
    return buildRecastPayload({
      model: selectedModel,
      videoUrl,
      imageUrl,
      prompt,
      aspectRatio,
      characterOrientation,
      keepOriginalSound,
      mode: wanMode,
      resolution: wanResolution,
    });
  }, [
    aspectRatio,
    characterOrientation,
    imageUrl,
    keepOriginalSound,
    prompt,
    selectedModel,
    videoUrl,
    wanMode,
    wanResolution,
  ]);

  const handleGenerate = async () => {
    if (isGenerating) return;
    const check = validateRecastInputs({ videoUrl, imageUrl });
    if (!check.valid) {
      const msg = copy.errors[check.errorKey] || copy.errors.missingVideo;
      setValidationError(msg);
      toast.error(msg, { toasterId: RECAST_TOASTER_ID });
      return;
    }

    setValidationError(null);
    onGenerationStart?.();
    setIsGenerating(true);
    setElapsedTime(0);
    setWorkspaceView("history");
    timerRef.current = setInterval(() => {
      setElapsedTime((t) => t + 1);
    }, 1000);

    try {
      const payload = buildRecastPayload({
        model: selectedModel,
        videoUrl,
        imageUrl,
        prompt,
        aspectRatio,
        characterOrientation,
        keepOriginalSound,
        mode: wanMode,
        resolution: wanResolution,
      });

      const res = await processRecast(apiKey, payload);
      if (!res?.url) throw new Error(copy.errors.generationFailed);

      const entry = {
        id: res.request_id || res.id || String(Date.now()),
        url: res.url,
        prompt: payload.prompt || "",
        modelId: selectedModel.id,
        model: selectedModel.name,
        videoUrl,
        imageUrl,
        aspectRatio: payload.aspect_ratio,
        characterOrientation: payload.character_orientation,
        keepOriginalSound: payload.keep_original_sound,
        wanMode: payload.mode,
        wanResolution: payload.resolution,
        timestamp: new Date().toISOString(),
      };

      if (!historyItems) {
        setInternalHistory((prev) => [entry, ...prev].slice(0, 40));
      }

      onGenerationComplete?.({
        url: res.url,
        model: selectedModel.id,
        prompt: payload.prompt || "",
        type: "recast",
      });
    } catch (err) {
      const message =
        formatErrorMessage(err) || copy.errors.generationFailed;
      toast.error(message, { toasterId: RECAST_TOASTER_ID });
      onGenerationError?.(message.slice(0, 120));
    } finally {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      setIsGenerating(false);
      onGenerationEnd?.();
    }
  };

  // ── Reuse / Save / Delete Helpers ────────────────────────────────────────
  const reuseEntry = useCallback(
    (entry) => {
      const targetModel =
        getRecastModelById(entry.modelId) ||
        recastModels.find((m) => m.name === entry.model);
      if (targetModel) setSelectedModelId(targetModel.id);
      if (typeof entry.prompt === "string") setPrompt(entry.prompt);
      if (entry.videoUrl) {
        setVideoUrl(entry.videoUrl);
        setVideoName(copy.defaults.selectedVideo);
      }
      if (entry.imageUrl) {
        setImageUrl(entry.imageUrl);
        setImageName(copy.defaults.selectedImage);
      }
      if (entry.aspectRatio) setAspectRatio(entry.aspectRatio);
      if (entry.characterOrientation) {
        setCharacterOrientation(entry.characterOrientation);
      }
      if (typeof entry.keepOriginalSound === "boolean") {
        setKeepOriginalSound(entry.keepOriginalSound);
      }
      if (entry.wanMode) setWanMode(entry.wanMode);
      if (entry.wanResolution) setWanResolution(entry.wanResolution);

      toast.success(copy.card.reusedToast, {
        toasterId: RECAST_TOASTER_ID,
      });
      if (targetModel?.hasPrompt) {
        setTimeout(() => textareaRef.current?.focus(), 50);
      }
    },
    [
      copy.card.reusedToast,
      copy.defaults.selectedImage,
      copy.defaults.selectedVideo,
    ],
  );

  const savedKeySet = useMemo(() => new Set(savedKeys), [savedKeys]);

  const toggleSaveEntry = (entry, idx) => {
    const key = String(entry.id || entry.url || idx);
    if (savedKeySet.has(key)) {
      persistSavedKeys(savedKeys.filter((k) => k !== key));
    } else {
      persistSavedKeys([key, ...savedKeys]);
    }
  };

  const handleDeleteEntry = (entry, idx) => {
    const entryKey = String(entry.id || entry.url || idx);
    if (armedDeleteId !== entryKey) {
      setArmedDeleteId(entryKey);
      return;
    }
    setArmedDeleteId(null);
    if (!historyItems) {
      setInternalHistory((prev) =>
        prev.filter((item, i) => String(item.id || item.url || i) !== entryKey),
      );
    }
    if (savedKeySet.has(entryKey)) {
      persistSavedKeys(savedKeys.filter((k) => k !== entryKey));
    }
    if (fullscreenUrl && entry.url === fullscreenUrl) {
      setFullscreenUrl(null);
    }
  };

  // ── Derived Lists & Options ──────────────────────────────────────────────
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

  const filteredHistory = useMemo(() => {
    const q = historyQuery.trim().toLowerCase();
    return history
      .map((entry, idx) => ({
        entry,
        idx,
        key: String(entry.id || entry.url || idx),
      }))
      .filter(({ entry, key }) => {
        if (historyFilter === "saved" && !savedKeySet.has(key)) return false;
        if (!q) return true;
        return [
          entry.prompt,
          entry.model,
          entry.wanMode,
          entry.aspectRatio,
          entry.characterOrientation,
        ]
          .filter(Boolean)
          .some((field) => String(field).toLowerCase().includes(q));
      });
  }, [history, historyFilter, historyQuery, savedKeySet]);

  const aspectDropdownOptions = useMemo(
    () => aspectOptions.map((r) => ({ value: r, label: r })),
    [aspectOptions],
  );

  const orientationOptions = useMemo(
    () => [
      { value: "image", label: copy.labels.orientationImage },
      { value: "video", label: copy.labels.orientationVideo },
    ],
    [copy.labels.orientationImage, copy.labels.orientationVideo],
  );

  const resolutionOptions = useMemo(
    () =>
      (selectedModel?.inputs?.resolution?.enum || ["480p", "720p"]).map(
        (val) => ({ value: val, label: val }),
      ),
    [selectedModel?.inputs?.resolution?.enum],
  );

  const navTabs = [
    { id: "video", label: copy.tabs?.aiModels || "AI Models" },
    { id: "effects", label: copy.tabs?.effects || "Effects" },
    { id: "mixed-media", label: copy.tabs?.mixedMedia || "Mixed Media" },
    { id: "lipsync", label: copy.tabs?.lipSync || "Lip Sync" },
    { id: "clipping", label: copy.tabs?.clipping || "AI Clipping" },
    { id: "motion-control", label: copy.tabs?.motionControl || "Motion Control" },
    { id: "vibe-motion", label: copy.tabs?.vibeMotion || "Vibe Motion" },
    { id: "marketing", label: copy.tabs?.marketing || "Marketing" },
    {
      id: "body-swap",
      label: copy.tabs?.bodySwap || "Body Swap",
      active: true,
    },
  ];

  const activeProviderName =
    selectedModel?.provider_name ||
    RECAST_PROVIDER_META[RECAST_MODEL_MEDIA[selectedModel?.id]?.providerKey]
      ?.name ||
    "Muapi";

  const renderInlineProgressCard = (isList) => (
    <article
      className={`overflow-hidden rounded-xl border border-[#edff52]/35 bg-[#101011] light:!border-[#718400]/35 light:!bg-white ${
        isList ? "flex flex-col sm:flex-row" : "flex flex-col"
      }`}
    >
      <div
        className={`relative flex items-center justify-center bg-black/50 light:!bg-zinc-100 ${
          isList ? "aspect-video w-full shrink-0 sm:w-56" : "aspect-video w-full"
        }`}
      >
        <div className="flex flex-col items-center gap-2 px-3 text-center">
          <div className="flex h-10 w-10 items-center justify-center rounded-full border border-[#edff52]/40 bg-[#edff52]/10 text-[#edff52] light:!border-[#718400]/40 light:!bg-[#718400]/10 light:!text-[#718400]">
            <FiLoader size={18} className="animate-spin" aria-hidden="true" />
          </div>
          <span className="text-[11px] font-medium tabular-nums text-white/80 light:!text-zinc-700">
            {elapsedTime}s
          </span>
        </div>
      </div>
      <div className="flex min-w-0 flex-1 flex-col justify-between gap-2 p-3">
        <div>
          <p className="text-xs font-medium text-white light:!text-zinc-900">
            {copy.workspace.generatingTitle}
          </p>
          <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-white/50 light:!text-zinc-600">
            {copy.workspace.generatingSubtitle.replace(
              "{elapsed}",
              String(elapsedTime),
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
          <span className="rounded bg-[#edff52]/15 px-1.5 py-0.5 font-medium text-[#edff52] light:!bg-[#718400]/15 light:!text-[#718400]">
            {selectedModel?.name}
          </span>
        </div>
      </div>
    </article>
  );

  return (
    <div className="video-studio-workspace relative flex h-full min-h-0 w-full flex-col overflow-x-hidden overflow-y-auto custom-scrollbar bg-[#09090a] text-white xl:flex-row xl:overflow-hidden light:!bg-slate-50 light:!text-zinc-900">
      {/* ================================================================= */}
      {/* LEFT SIDEBAR: Body Swap Controls                                  */}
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

        {/* Scrollable Sidebar Controls */}
        <div className="custom-scrollbar flex-1 space-y-4 overflow-y-auto p-4">
          {/* Model Hero Card */}
          <section className="space-y-2" aria-label={copy.labels.model}>
            <div className="flex items-center gap-1.5">
              <h3 className="text-xs font-medium text-white/55 light:!text-zinc-600">
                {copy.labels.model}
              </h3>
              <InfoTooltip
                text={selectedModel?.description || copy.tooltips.model}
                label={selectedModel?.name || copy.labels.model}
              />
            </div>

            <div className="rounded-lg border border-white/[0.08] bg-[#0d0d0e] p-2 light:!border-zinc-200 light:!bg-zinc-50">
              <button
                type="button"
                aria-haspopup="dialog"
                aria-expanded={modelPickerOpen}
                onClick={() => setModelPickerOpen((prev) => !prev)}
                className={`group/model relative block h-[136px] w-full overflow-hidden rounded-lg border text-left transition-colors ${
                  modelPickerOpen
                    ? "border-[#edff52]/50 light:!border-[#718400]/45"
                    : "border-white/10 hover:border-white/25 light:!border-zinc-200 light:hover:!border-zinc-300"
                }`}
              >
                <ModelPreviewMedia
                  model={selectedModel}
                  className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover/model:scale-[1.03]"
                />
                <span className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-black/10" />
                <span className="video-model-card-overlay absolute left-3 top-3 rounded border border-white/15 bg-black/45 px-2 py-1 text-[10px] text-white/80 backdrop-blur-sm">
                  {activeProviderName}
                </span>
                <span className="video-model-card-overlay absolute right-3 top-3 inline-flex items-center gap-1.5 rounded-lg bg-black/60 px-2.5 py-1.5 text-[11px] font-medium text-white backdrop-blur-sm">
                  {copy.labels.change}
                  <FiArrowDown className="-rotate-90" aria-hidden="true" />
                </span>
                <span className="video-model-card-overlay absolute inset-x-3 bottom-3 truncate text-left text-sm font-medium text-white">
                  {selectedModel?.name}
                </span>
              </button>
            </div>
          </section>

          {/* Source Video Upload (Required) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-medium text-white/80 light:!text-zinc-700">
                  {copy.labels.video}
                  <span className="ml-0.5 text-[#edff52] light:!text-[#718400]">
                    *
                  </span>
                </span>
                <InfoTooltip
                  text={copy.tooltips.video}
                  label={copy.labels.video}
                />
              </div>
              <span className="shrink-0 text-[11px] text-white/45 light:!text-zinc-500">
                {videoUrl ? "1/1" : "0/1"}
              </span>
            </div>

            <input
              ref={videoInputRef}
              type="file"
              accept="video/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) handleVideoUpload(file);
              }}
            />

            <div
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
                const file = e.dataTransfer?.files?.[0];
                if (file) handleVideoUpload(file);
              }}
              className={`rounded-lg border p-2.5 transition ${
                isVideoDragging
                  ? "border-[#edff52] bg-[#edff52]/10 light:!border-[#718400] light:!bg-[#718400]/10"
                  : validationError && !videoUrl
                    ? "border-dashed border-red-400/70 bg-red-500/[0.06] light:!border-red-500 light:!bg-red-50"
                    : videoUrl
                      ? "border-white/10 bg-[#0d0d0e] light:!border-zinc-200 light:!bg-zinc-50"
                      : "border-dashed border-white/15 bg-[#111112] light:!border-zinc-300 light:!bg-zinc-50"
              }`}
            >
              {!videoUrl ? (
                <button
                  type="button"
                  onClick={() =>
                    !isVideoUploading && videoInputRef.current?.click()
                  }
                  className="flex min-h-[72px] w-full flex-col items-center justify-center gap-1.5 text-center"
                >
                  {isVideoUploading ? (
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
                      <FiVideo
                        size={18}
                        className="text-[#edff52] light:!text-[#718400]"
                        aria-hidden="true"
                      />
                      <span className="text-xs font-medium text-white/80 light:!text-zinc-700">
                        {copy.labels.addVideo}
                      </span>
                      <span className="text-[11px] text-white/45 light:!text-zinc-500">
                        {copy.labels.uploadVideoHint}
                      </span>
                    </>
                  )}
                </button>
              ) : (
                <div className="flex items-center gap-3">
                  <div className="relative h-16 w-24 shrink-0 overflow-hidden rounded-lg border border-white/10 bg-black light:!border-zinc-200">
                    <video
                      src={videoUrl}
                      muted
                      loop
                      playsInline
                      preload="metadata"
                      onMouseOver={(e) =>
                        e.currentTarget.play()?.catch(() => {})
                      }
                      onMouseOut={(e) => {
                        e.currentTarget.pause();
                        e.currentTarget.currentTime = 0;
                      }}
                      className="h-full w-full object-cover"
                    />
                    <button
                      type="button"
                      title={copy.labels.remove}
                      aria-label={copy.labels.remove}
                      onClick={() => {
                        setVideoUrl("");
                        setVideoName("");
                      }}
                      className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-black/75 text-white opacity-90 transition hover:bg-red-500 light:!text-white"
                    >
                      <FiX size={11} aria-hidden="true" />
                    </button>
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="truncate text-xs font-medium text-white/85 light:!text-zinc-800">
                      {videoName || copy.defaults.selectedVideo}
                    </p>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setFullscreenUrl(videoUrl)}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-white/60 hover:text-white light:!text-zinc-600 light:hover:!text-zinc-900"
                      >
                        <FiMaximize2 size={10} aria-hidden="true" />
                        <span>{copy.labels.enlargePreview}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          !isVideoUploading && videoInputRef.current?.click()
                        }
                        className="text-[11px] font-medium text-[#edff52] hover:underline light:!text-[#718400]"
                      >
                        {copy.labels.change}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <UploadedMediaDropdown
              label={copy.labels.uploadedVideos}
              type="video"
              items={libraryVideos}
              selectedUrl={videoUrl}
              onSelect={(item) => {
                setVideoUrl(item.url);
                setVideoName(item.name || copy.defaults.selectedVideo);
              }}
              onDelete={(item) => {
                if (videoUrl === item.url) {
                  setVideoUrl("");
                  setVideoName("");
                }
                deleteMedia("videos", item.url);
              }}
              deleteTitle={copy.labels.remove}
              defaultName={copy.defaults.selectedVideo}
            />
          </div>

          {/* Character Image Upload (Required) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-medium text-white/80 light:!text-zinc-700">
                  {copy.labels.characterImage}
                  <span className="ml-0.5 text-[#edff52] light:!text-[#718400]">
                    *
                  </span>
                </span>
                <InfoTooltip
                  text={copy.tooltips.characterImage}
                  label={copy.labels.characterImage}
                />
              </div>
              <span className="shrink-0 text-[11px] text-white/45 light:!text-zinc-500">
                {imageUrl ? "1/1" : "0/1"}
              </span>
            </div>

            <input
              ref={imageInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) handleImageUpload(file);
              }}
            />

            <div
              onDragEnter={(e) => {
                e.preventDefault();
                e.stopPropagation();
                imageDragCounterRef.current += 1;
                if (e.dataTransfer?.items?.length) setIsImageDragging(true);
              }}
              onDragLeave={(e) => {
                e.preventDefault();
                e.stopPropagation();
                imageDragCounterRef.current -= 1;
                if (imageDragCounterRef.current <= 0) {
                  imageDragCounterRef.current = 0;
                  setIsImageDragging(false);
                }
              }}
              onDragOver={(e) => {
                e.preventDefault();
                e.stopPropagation();
              }}
              onDrop={(e) => {
                e.preventDefault();
                e.stopPropagation();
                imageDragCounterRef.current = 0;
                setIsImageDragging(false);
                const file = e.dataTransfer?.files?.[0];
                if (file) handleImageUpload(file);
              }}
              className={`rounded-lg border p-2.5 transition ${
                isImageDragging
                  ? "border-[#edff52] bg-[#edff52]/10 light:!border-[#718400] light:!bg-[#718400]/10"
                  : validationError && !imageUrl
                    ? "border-dashed border-red-400/70 bg-red-500/[0.06] light:!border-red-500 light:!bg-red-50"
                    : imageUrl
                      ? "border-white/10 bg-[#0d0d0e] light:!border-zinc-200 light:!bg-zinc-50"
                      : "border-dashed border-white/15 bg-[#111112] light:!border-zinc-300 light:!bg-zinc-50"
              }`}
            >
              {!imageUrl ? (
                <button
                  type="button"
                  onClick={() =>
                    !isImageUploading && imageInputRef.current?.click()
                  }
                  className="flex min-h-[72px] w-full flex-col items-center justify-center gap-1.5 text-center"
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
                        {copy.labels.uploadImageHint}
                      </span>
                    </>
                  )}
                </button>
              ) : (
                <div className="flex items-center gap-3">
                  <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-lg border border-white/10 bg-black light:!border-zinc-200">
                    <img
                      src={imageUrl}
                      alt={imageName || copy.defaults.selectedImage}
                      className="h-full w-full object-cover"
                    />
                    <button
                      type="button"
                      title={copy.labels.remove}
                      aria-label={copy.labels.remove}
                      onClick={() => {
                        setImageUrl("");
                        setImageName("");
                      }}
                      className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-black/75 text-white opacity-90 transition hover:bg-red-500 light:!text-white"
                    >
                      <FiX size={11} aria-hidden="true" />
                    </button>
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="truncate text-xs font-medium text-white/85 light:!text-zinc-800">
                      {imageName || copy.defaults.selectedImage}
                    </p>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setFullscreenUrl(imageUrl)}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-white/60 hover:text-white light:!text-zinc-600 light:hover:!text-zinc-900"
                      >
                        <FiMaximize2 size={10} aria-hidden="true" />
                        <span>{copy.labels.enlargePreview}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          !isImageUploading && imageInputRef.current?.click()
                        }
                        className="text-[11px] font-medium text-[#edff52] hover:underline light:!text-[#718400]"
                      >
                        {copy.labels.change}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <UploadedMediaDropdown
              label={copy.labels.uploadedImages}
              type="image"
              items={libraryImages}
              selectedUrl={imageUrl}
              onSelect={(item) => {
                setImageUrl(item.url);
                setImageName(item.name || copy.defaults.selectedImage);
              }}
              onDelete={(item) => {
                if (imageUrl === item.url) {
                  setImageUrl("");
                  setImageName("");
                }
                deleteMedia("images", item.url);
              }}
              deleteTitle={copy.labels.remove}
              defaultName={copy.defaults.selectedImage}
            />
          </div>

          {/* Prompt (Shown only when model.hasPrompt is true) */}
          {showPrompt && (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <label
                    htmlFor="recast-prompt"
                    className="text-xs font-medium text-white/80 light:!text-zinc-700"
                  >
                    {copy.labels.prompt}
                  </label>
                  <InfoTooltip
                    text={copy.tooltips.prompt}
                    label={copy.labels.prompt}
                  />
                </div>
                <span className="text-[10px] text-white/35 light:!text-zinc-500">
                  {copy.labels.shortcutHint}
                </span>
              </div>

              <textarea
                id="recast-prompt"
                ref={textareaRef}
                rows={3}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                onKeyDown={(e) => {
                  if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                    e.preventDefault();
                    handleGenerate();
                  }
                }}
                placeholder={copy.placeholders.prompt}
                className="w-full resize-y rounded-lg border border-white/10 bg-[#111112] px-3 py-2 text-xs leading-relaxed text-white outline-none transition placeholder:text-white/30 focus:border-[#edff52]/60 light:!border-zinc-200 light:!bg-white light:!text-zinc-900 light:placeholder:!text-zinc-400 light:focus:!border-[#718400]"
              />
            </div>
          )}

          {/* Wan2.2 Animate Mode (Animate vs Replace) */}
          {showWanMode && (
            <div className="space-y-2">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-medium text-white/80 light:!text-zinc-700">
                  {copy.labels.mode}
                </span>
                <InfoTooltip
                  text={copy.tooltips.mode}
                  label={copy.labels.mode}
                />
              </div>
              <div className="grid grid-cols-2 gap-1 rounded-lg border border-white/[0.06] bg-[#141416] p-1 light:!border-zinc-200 light:!bg-white">
                {[
                  { id: "animate", label: copy.labels.modeAnimate },
                  { id: "replace", label: copy.labels.modeReplace },
                ].map((opt) => {
                  const active = wanMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setWanMode(opt.id)}
                      className={`flex items-center justify-center rounded-md py-1.5 text-[11px] font-medium transition ${
                        active
                          ? "bg-[#edff52] text-black"
                          : "text-white/60 hover:text-white light:!text-zinc-600 light:hover:!text-zinc-900"
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] leading-relaxed text-white/45 light:!text-zinc-500">
                {wanMode === "replace"
                  ? copy.labels.modeReplaceDesc
                  : copy.labels.modeAnimateDesc}
              </p>
            </div>
          )}

          {/* Wan2.2 Animate Resolution */}
          {showWanResolution && (
            <SidebarSelectDropdown
              label={copy.labels.resolution}
              tooltip={copy.tooltips.resolution}
              value={wanResolution}
              options={resolutionOptions}
              onChange={setWanResolution}
              openUpward
            />
          )}

          {/* Runway Act Two Aspect Ratio */}
          {showAspect && (
            <SidebarSelectDropdown
              label={copy.labels.aspectRatio}
              tooltip={copy.tooltips.aspectRatio}
              value={aspectRatio}
              options={aspectDropdownOptions}
              onChange={setAspectRatio}
              openUpward
              showAspectGlyph
            />
          )}

          {/* Kling 3.0 Pro Character Orientation */}
          {showOrientation && (
            <SidebarSelectDropdown
              label={copy.labels.orientation}
              tooltip={copy.tooltips.orientation}
              value={characterOrientation}
              options={orientationOptions}
              onChange={setCharacterOrientation}
              openUpward
            />
          )}

          {/* Kling 3.0 Pro Keep Original Sound Switch */}
          {showKeepSound && (
            <div className="flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-[#111112] px-3 py-2.5 light:!border-zinc-200 light:!bg-white">
              <div className="flex min-w-0 items-center gap-1.5">
                <span className="text-xs font-medium text-white/90 light:!text-zinc-900">
                  {copy.labels.keepOriginalSound}
                </span>
                <InfoTooltip
                  text={copy.tooltips.keepOriginalSound}
                  label={copy.labels.keepOriginalSound}
                />
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={keepOriginalSound}
                aria-label={copy.labels.keepOriginalSound}
                onClick={() => setKeepOriginalSound((prev) => !prev)}
                className={`relative h-6 w-11 shrink-0 rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#edff52]/70 ${
                  keepOriginalSound
                    ? "border-[#edff52] bg-[#edff52]"
                    : "border-white/30 bg-white/20 hover:bg-white/25 light:!border-zinc-400 light:!bg-zinc-300"
                }`}
              >
                <span
                  className={`absolute left-0.5 top-0.5 h-4 w-4 rounded-full border transition-transform ${
                    keepOriginalSound
                      ? "translate-x-5 border-zinc-900 bg-zinc-900 shadow-sm"
                      : "translate-x-0 border-white/70 bg-white light:!border-zinc-500"
                  }`}
                />
              </button>
            </div>
          )}
        </div>

        {modelPickerOpen && (
          <RecastModelPicker
            selectedModelId={selectedModel?.id}
            onSelect={handleModelSelect}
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
            disabled={isGenerating || isVideoUploading || isImageUploading}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#edff52] px-4 text-sm font-medium text-black transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isGenerating ? (
              <>
                <FiLoader className="animate-spin" aria-hidden="true" />
                <span>{copy.generateButton.swapping}</span>
              </>
            ) : (
              <>
                <FiSliders aria-hidden="true" />
                <span>{copy.generateButton.swapBody}</span>
                {costParams && (
                  <GenerationCost generate={processRecast} params={costParams} />
                )}
              </>
            )}
          </button>
        </div>
      </aside>

      {/* ================================================================= */}
      {/* RIGHT WORKSPACE: History / Library / How It Works                 */}
      {/* ================================================================= */}
      <main className="flex min-w-0 flex-1 flex-col bg-[#09090a] xl:h-full xl:min-h-0 light:!bg-slate-50">
        {/* Workspace Switcher Bar */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2.5 border-b border-white/[0.08] px-4 py-3 sm:px-6 light:!border-zinc-200 light:!bg-white/70">
          <div
            role="tablist"
            aria-label={copy.workspace.tabs}
            className="flex w-fit max-w-full items-center gap-1 overflow-x-auto rounded-lg border border-white/[0.08] bg-[#101011] p-1 light:!border-zinc-200 light:!bg-zinc-100"
          >
            <button
              type="button"
              role="tab"
              aria-selected={workspaceView === "history"}
              onClick={() => setWorkspaceView("history")}
              className={`inline-flex h-7 shrink-0 items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition ${
                workspaceView === "history"
                  ? "bg-[#edff52] text-black"
                  : "text-white/55 hover:text-white light:!text-zinc-600 light:hover:!text-zinc-900"
              }`}
            >
              <FiClock size={12} aria-hidden="true" />
              <span>{copy.workspace.history}</span>
              {history.length > 0 && (
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] leading-none ${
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
              className={`inline-flex h-7 shrink-0 items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition ${
                workspaceView === "library"
                  ? "bg-[#edff52] text-black"
                  : "text-white/55 hover:text-white light:!text-zinc-600 light:hover:!text-zinc-900"
              }`}
            >
              <FiFolder size={12} aria-hidden="true" />
              <span>{copy.workspace.library}</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={workspaceView === "how"}
              onClick={() => setWorkspaceView("how")}
              className={`inline-flex h-7 shrink-0 items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition ${
                workspaceView === "how"
                  ? "bg-[#edff52] text-black"
                  : "text-white/55 hover:text-white light:!text-zinc-600 light:hover:!text-zinc-900"
              }`}
            >
              <FiInfo size={12} aria-hidden="true" />
              <span>{copy.workspace.howItWorks}</span>
            </button>
          </div>
        </div>

        {/* Scrollable Right Content */}
        <div className="custom-scrollbar min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6">
          {/* --------------------------------------------------------------- */}
          {/* HISTORY VIEW                                                    */}
          {/* --------------------------------------------------------------- */}
          {workspaceView === "history" && (
            <section className="space-y-4">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h2 className="text-lg font-medium tracking-tight">
                    {copy.workspace.historyTitle}
                  </h2>
                  <p className="mt-1 text-xs leading-5 text-white/50 light:!text-zinc-600">
                    {copy.workspace.historyDescription}
                  </p>
                </div>
                <span className="text-xs text-white/45 light:!text-zinc-500">
                  {copy.workspace.resultCount.replace(
                    "{count}",
                    String(filteredHistory.length),
                  )}
                </span>
              </div>

              {(history.length > 0 || isGenerating) && (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
                    <FiSearch
                      size={13}
                      aria-hidden="true"
                      className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-white/35 light:!text-zinc-400"
                    />
                    <input
                      type="text"
                      value={historyQuery}
                      onChange={(e) => setHistoryQuery(e.target.value)}
                      placeholder={copy.workspace.searchPlaceholder}
                      aria-label={copy.workspace.searchPlaceholder}
                      className="h-9 w-full rounded-lg border border-white/10 bg-[#111112] pl-8 pr-3 text-xs text-white outline-none placeholder:text-white/35 focus:border-[#edff52]/60 light:!border-zinc-200 light:!bg-white light:!text-zinc-900"
                    />
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="inline-flex rounded-lg border border-white/10 bg-[#111112] p-0.5 light:!border-zinc-200 light:!bg-white">
                      {[
                        ["all", copy.workspace.allFilter],
                        ["saved", copy.workspace.savedFilter],
                      ].map(([id, label]) => (
                        <button
                          key={id}
                          type="button"
                          onClick={() => setHistoryFilter(id)}
                          className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                            historyFilter === id
                              ? "bg-[#edff52] text-black"
                              : "text-white/55 hover:text-white light:!text-zinc-600"
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>

                    <div className="inline-flex rounded-lg border border-white/10 bg-[#111112] p-0.5 light:!border-zinc-200 light:!bg-white">
                      <button
                        type="button"
                        aria-label={copy.workspace.showGrid}
                        onClick={() => setHistoryLayout("grid")}
                        className={`rounded-md p-1.5 transition ${
                          historyLayout === "grid"
                            ? "bg-[#edff52] text-black"
                            : "text-white/50 hover:text-white light:!text-zinc-500"
                        }`}
                      >
                        <FiGrid size={13} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        aria-label={copy.workspace.showList}
                        onClick={() => setHistoryLayout("list")}
                        className={`rounded-md p-1.5 transition ${
                          historyLayout === "list"
                            ? "bg-[#edff52] text-black"
                            : "text-white/50 hover:text-white light:!text-zinc-500"
                        }`}
                      >
                        <FiList size={13} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {history.length === 0 && !isGenerating ? (
                <div className="flex min-h-[380px] flex-col items-center justify-center rounded-xl border border-dashed border-white/10 bg-[#101011] px-6 py-12 text-center light:!border-zinc-200 light:!bg-white">
                  <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl border border-white/10 bg-white/[0.03] text-[#edff52] light:!border-zinc-200 light:!bg-zinc-50 light:!text-[#718400]">
                    <FiVideo size={22} aria-hidden="true" />
                  </div>
                  <h3 className="text-sm font-medium text-white light:!text-zinc-900">
                    {copy.workspace.emptyTitle}
                  </h3>
                  <p className="mt-1.5 max-w-md text-xs leading-relaxed text-white/50 light:!text-zinc-600">
                    {copy.workspace.emptyDescription}
                  </p>
                  <button
                    type="button"
                    onClick={() => videoInputRef.current?.click()}
                    className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[#edff52] px-3.5 py-2 text-xs font-medium text-black transition hover:brightness-95"
                  >
                    <FiUploadCloud size={13} aria-hidden="true" />
                    <span>{copy.workspace.createFirst}</span>
                  </button>
                </div>
              ) : filteredHistory.length === 0 && !isGenerating ? (
                <div className="flex min-h-[260px] flex-col items-center justify-center rounded-xl border border-dashed border-white/10 bg-[#101011] p-8 text-center light:!border-zinc-200 light:!bg-white">
                  <p className="text-xs font-medium text-white/75 light:!text-zinc-700">
                    {copy.workspace.noMatches}
                  </p>
                  <p className="mt-1 text-[11px] text-white/45 light:!text-zinc-500">
                    {copy.workspace.noMatchesDescription}
                  </p>
                </div>
              ) : (
                <div
                  className={
                    historyLayout === "list"
                      ? "space-y-3"
                      : "grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3"
                  }
                >
                  {isGenerating &&
                    renderInlineProgressCard(historyLayout === "list")}

                  {filteredHistory.map(({ entry, idx, key }) => {
                    const isSaved = savedKeySet.has(key);
                    const isArmed = armedDeleteId === key;
                    return (
                      <article
                        key={key}
                        onClick={() => setFullscreenUrl(entry.url)}
                        className={`group relative cursor-pointer overflow-hidden rounded-xl border border-white/[0.08] bg-[#101011] transition hover:border-[#edff52]/40 light:!border-zinc-200 light:!bg-white ${
                          historyLayout === "list"
                            ? "flex flex-col sm:flex-row"
                            : "flex flex-col"
                        }`}
                      >
                        <div
                          className={`relative bg-black ${
                            historyLayout === "list"
                              ? "aspect-video w-full shrink-0 sm:w-56"
                              : "aspect-video w-full"
                          }`}
                        >
                          <video
                            src={entry.url}
                            muted
                            loop
                            playsInline
                            preload="metadata"
                            onMouseOver={(e) =>
                              e.currentTarget.play()?.catch(() => {})
                            }
                            onMouseOut={(e) => {
                              e.currentTarget.pause();
                              e.currentTarget.currentTime = 0;
                            }}
                            className="h-full w-full object-cover"
                          />

                          <div className="absolute right-2 top-2 hidden items-center gap-1 opacity-0 transition group-hover:opacity-100 md:flex">
                            <GenerationCopyButtons
                              prompt={entry.prompt}
                              onCopyError={onGenerationError}
                            />
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setFullscreenUrl(entry.url);
                              }}
                              aria-label={copy.labels.enlargePreview}
                              className="flex h-7 w-7 items-center justify-center rounded-full border border-white/15 bg-black/70 text-white transition hover:bg-[#edff52] hover:text-black light:!text-white"
                            >
                              <FiMaximize2 size={12} aria-hidden="true" />
                            </button>
                          </div>

                          <MobileGenerationActions
                            prompt={entry.prompt}
                            onCopyError={onGenerationError}
                            actions={[
                              {
                                kind: "download",
                                label: copy.actions.download,
                                onSelect: () =>
                                  downloadFile(
                                    entry.url,
                                    `bodyswap-${entry.id || idx}.mp4`,
                                  ),
                              },
                              {
                                kind: "delete",
                                label: copy.actions.delete,
                                danger: true,
                                onSelect: () => handleDeleteEntry(entry, idx),
                              },
                            ]}
                          />
                        </div>

                        <div className="flex min-w-0 flex-1 flex-col justify-between gap-2.5 p-3">
                          <div className="space-y-1.5">
                            <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                              <span className="rounded bg-[#edff52]/15 px-1.5 py-0.5 font-medium text-[#edff52] light:!bg-[#718400]/15 light:!text-[#718400]">
                                {entry.model || copy.card.badge}
                              </span>
                              {(entry.aspectRatio ||
                                entry.characterOrientation ||
                                entry.wanMode) && (
                                <span className="text-white/45 light:!text-zinc-500">
                                  {[
                                    entry.aspectRatio,
                                    entry.characterOrientation,
                                    entry.wanMode,
                                    entry.wanResolution,
                                  ]
                                    .filter(Boolean)
                                    .join(" · ")}
                                </span>
                              )}
                            </div>
                            <p className="line-clamp-2 text-xs leading-relaxed text-white/80 light:!text-zinc-700">
                              {entry.prompt || copy.card.noPrompt}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-1.5 border-t border-white/[0.06] pt-2 light:!border-zinc-100">
                            <div className="flex flex-wrap items-center gap-1">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  reuseEntry(entry);
                                }}
                                className="inline-flex h-7 items-center gap-1 rounded-md border border-white/10 px-2 text-[11px] font-medium text-white/75 transition hover:border-[#edff52]/50 hover:text-[#edff52] light:!border-zinc-200 light:!text-zinc-700 light:hover:!border-[#718400]/50 light:hover:!text-[#718400]"
                              >
                                <FiRepeat size={11} aria-hidden="true" />
                                <span>{copy.card.reuse}</span>
                              </button>

                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setVideoUrl(entry.url);
                                  setVideoName(copy.defaults.resultVideo);
                                }}
                                className="inline-flex h-7 items-center gap-1 rounded-md border border-white/10 px-2 text-[11px] font-medium text-white/65 transition hover:border-white/25 hover:text-white light:!border-zinc-200 light:!text-zinc-600"
                              >
                                <FiVideo size={11} aria-hidden="true" />
                                <span>{copy.card.useAsVideo}</span>
                              </button>

                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleSaveEntry(entry, idx);
                                }}
                                className={`inline-flex h-7 items-center gap-1 rounded-md border px-2 text-[11px] font-medium transition ${
                                  isSaved
                                    ? "border-[#edff52]/40 bg-[#edff52]/10 text-[#edff52] light:!border-[#718400]/40 light:!bg-[#718400]/10 light:!text-[#718400]"
                                    : "border-white/10 text-white/65 hover:text-white light:!border-zinc-200 light:!text-zinc-600"
                                }`}
                              >
                                <FiBookmark size={11} aria-hidden="true" />
                                <span>
                                  {isSaved
                                    ? copy.workspace.saved
                                    : copy.workspace.saveToLibrary}
                                </span>
                              </button>
                            </div>

                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                aria-label={copy.actions.download}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  downloadFile(
                                    entry.url,
                                    `bodyswap-${entry.id || idx}.mp4`,
                                  );
                                }}
                                className="flex h-7 w-7 items-center justify-center rounded-md border border-white/10 text-white/65 transition hover:border-white/25 hover:text-white light:!border-zinc-200 light:!text-zinc-600"
                              >
                                <FiDownload size={12} aria-hidden="true" />
                              </button>

                              <button
                                type="button"
                                aria-label={copy.actions.delete}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDeleteEntry(entry, idx);
                                }}
                                className={`inline-flex h-7 items-center gap-1 rounded-md border px-2 text-[11px] font-medium transition ${
                                  isArmed
                                    ? "border-red-500 bg-red-500 text-white light:!text-white"
                                    : "border-white/10 text-white/55 hover:border-red-400/50 hover:text-red-400 light:!border-zinc-200 light:!text-zinc-500"
                                }`}
                              >
                                <FiTrash2 size={11} aria-hidden="true" />
                                {isArmed && (
                                  <span>{copy.actions.confirmDelete}</span>
                                )}
                              </button>
                            </div>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* --------------------------------------------------------------- */}
          {/* LIBRARY VIEW                                                    */}
          {/* --------------------------------------------------------------- */}
          {workspaceView === "library" && (
            <div className="space-y-6 pb-8">
              {/* Featured Model Hero */}
              <section
                className="grid overflow-hidden rounded-xl border border-white/[0.08] bg-[#111112] light:!border-zinc-200 light:!bg-white lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]"
                aria-labelledby="recast-library-featured-title"
              >
                <div className="flex min-w-0 flex-col justify-center p-5 sm:p-7">
                  <span className="mb-3 w-fit rounded border border-white/10 px-2 py-1 text-[10px] font-medium text-white/50 light:!border-zinc-200 light:!text-zinc-500">
                    {copy.workspace.featuredExample}
                  </span>
                  <h1
                    id="recast-library-featured-title"
                    className="max-w-xl text-3xl font-semibold uppercase leading-[1.02] tracking-tight sm:text-5xl"
                  >
                    {selectedModel?.name}
                  </h1>
                  <p className="mt-3 max-w-xl text-sm leading-6 text-white/55 light:!text-zinc-600">
                    {selectedModel?.description ||
                      copy.workspace.featuredDescription}
                  </p>
                  <div className="mt-5 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (selectedModel?.hasPrompt) {
                          setTimeout(() => textareaRef.current?.focus(), 50);
                        } else {
                          videoInputRef.current?.click();
                        }
                      }}
                      className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#edff52] px-3.5 text-xs font-medium text-black transition hover:brightness-95"
                    >
                      {copy.workspace.useModel}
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
                <div className="relative min-h-[220px] overflow-hidden bg-black sm:min-h-[300px]">
                  <ModelPreviewMedia
                    model={selectedModel}
                    className="absolute inset-0 h-full w-full object-cover"
                  />
                  <span className="video-model-card-overlay absolute left-3 top-3 rounded bg-black/60 px-2 py-1 text-[10px] text-white backdrop-blur-sm light:!text-white">
                    {activeProviderName}
                  </span>
                </div>
              </section>

              {/* More Like This: Body Swap Engines */}
              <section aria-labelledby="recast-library-models-title">
                <div className="mb-2.5 flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <h2
                      id="recast-library-models-title"
                      className="text-2xl font-semibold uppercase tracking-tight"
                    >
                      {copy.workspace.moreLikeThis}
                    </h2>
                    <p className="mt-1 text-xs leading-5 text-white/50 light:!text-zinc-600">
                      {copy.workspace.exploreModelsDescription}
                    </p>
                  </div>
                  <span className="text-xs text-white/40 light:!text-zinc-500">
                    {copy.labels.modelsCount.replace(
                      "{count}",
                      String(recastModels.length),
                    )}
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {recastModels.map((model) => {
                    const isSelected = selectedModel?.id === model.id;
                    const pName =
                      model.provider_name ||
                      RECAST_PROVIDER_META[
                        RECAST_MODEL_MEDIA[model.id]?.providerKey
                      ]?.name ||
                      "Muapi";
                    return (
                      <button
                        key={model.id}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => handleModelSelect(model)}
                        className={`group relative isolate block w-full overflow-hidden rounded-xl border bg-[#111112] text-left transition [contain:paint] light:!bg-white ${
                          isSelected
                            ? "border-[#edff52] ring-1 ring-[#edff52]/40 light:!border-[#718400] light:!ring-[#718400]/30"
                            : "border-white/[0.08] hover:border-white/20 light:!border-zinc-200 light:hover:!border-zinc-300"
                        }`}
                      >
                        <span className="relative isolate block aspect-[4/3] overflow-hidden bg-black [contain:paint]">
                          <ModelPreviewMedia
                            model={model}
                            className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                          />
                          <span className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-transparent opacity-85 transition group-hover:opacity-100" />
                          <span className="video-model-card-overlay absolute left-2.5 top-2.5 rounded bg-black/60 px-2 py-0.5 text-[10px] text-white backdrop-blur-sm light:!text-white">
                            {pName}
                          </span>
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

              {/* Saved Body Swap Videos */}
              {savedEntries.length > 0 && (
                <section
                  aria-labelledby="recast-saved-library-title"
                  className="pt-2"
                >
                  <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
                    <div>
                      <h2
                        id="recast-saved-library-title"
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
                          onMouseOver={(e) =>
                            e.currentTarget.play()?.catch(() => {})
                          }
                          onMouseOut={(e) => {
                            e.currentTarget.pause();
                            e.currentTarget.currentTime = 0;
                          }}
                        />
                        <div className="flex items-center justify-between gap-2 border-t border-white/[0.06] p-3 light:!border-zinc-100">
                          <span className="truncate text-xs font-medium text-white light:!text-zinc-900">
                            {entry.prompt || entry.model || copy.card.noPrompt}
                          </span>
                          <div className="flex shrink-0 items-center gap-1.5">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                downloadFile(
                                  entry.url,
                                  `bodyswap-${entry.id || idx}.mp4`,
                                );
                              }}
                              aria-label={copy.actions.download}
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
              aria-labelledby="recast-how-title"
            >
              <p className="mb-2 text-xs font-medium uppercase tracking-wide text-[#edff52] light:!text-[#718400]">
                {copy.workspace.howItWorks}
              </p>
              <h2
                id="recast-how-title"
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
      {/* FULLSCREEN MEDIA MODAL                                            */}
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
            {isImageMediaUrl(fullscreenUrl) ? (
              <img
                src={fullscreenUrl}
                alt={copy.defaults.selectedImage}
                className="max-h-[76vh] w-auto max-w-full rounded-xl border border-white/10 bg-black object-contain shadow-2xl"
              />
            ) : (
              <video
                src={fullscreenUrl}
                controls
                autoPlay
                playsInline
                className="max-h-[76vh] w-auto max-w-full rounded-xl border border-white/10 bg-black shadow-2xl"
              />
            )}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  downloadFile(
                    fullscreenUrl,
                    isImageMediaUrl(fullscreenUrl)
                      ? `character-${Date.now()}.png`
                      : `bodyswap-${Date.now()}.mp4`,
                  )
                }
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/15 bg-white/10 px-3 text-xs font-medium text-white transition hover:bg-[#edff52] hover:text-black light:!text-white light:hover:!text-black"
              >
                <FiDownload size={13} aria-hidden="true" />
                <span>{copy.actions.download}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <Toaster
        toasterId={RECAST_TOASTER_ID}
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
