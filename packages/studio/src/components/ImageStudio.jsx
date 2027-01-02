"use client";

import { useState, useEffect, useRef, useCallback, useMemo, useId } from "react";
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
  FiSearch,
  FiTrash2,
  FiUploadCloud,
  FiX,
} from "react-icons/fi";
import { fetchGenerationResult, generateImage, generateI2I, uploadFile } from "../muapi.js";
import { formatErrorMessage } from "../utils/formatError.js";
import { appendReferenceUrls, remainingReferenceSlots } from "../utils/referenceUrls.js";
import { scopedPersistKey, migrateLegacyPersistKey } from "../persistKey.js";
import {
  isGenerationFinished,
  removePendingGenerations,
  resumePendingGenerations,
  savePendingGeneration,
} from "../utils/pendingGenerations.js";
import { buildImageSizePayload } from "../imageSizing.js";
import {
  getImageInputContract,
  getImageInputValidationError,
} from "../imageInputContracts.js";
import { GenerationCost } from "../costEstimate.js";
import DrawModal from "./DrawModal.jsx";
import ModelParameterControls from "./ModelParameterControls.jsx";
import { VideoOptionControl } from "./VideoModelControls.jsx";
import MobileGenerationActions, {
  GenerationCopyButtons,
} from "./MobileGenerationActions.jsx";
import UploadedMediaDropdown, {
  useUploadedMediaLibrary,
} from "./UploadedMediaDropdown.jsx";
import {
  t2iModels,
  getAspectRatiosForModel,
  getResolutionsForModel,
  getQualityFieldForModel,
  getAspectRatiosForI2IModel,
  getResolutionsForI2IModel,
  getQualityFieldForI2IModel,
  getMaxImagesForI2IModel,
  getEffectsForI2IModel,
  getDefaultEffectForI2IModel,
  getI2IModelById,
} from "../models.js";
import {
  getFamilyVariant,
  getImageReferenceVariant,
  imageModelCatalog,
  imageModelPickerEntries,
  imageModelPickerEntryByVariantId,
} from "../modelFamilies.js";
import {
  buildReferenceParams,
  getModelMediaCapabilities,
} from "../modelCapabilities.js";
import {
  buildSupplementalInputPayload,
  createModelParameterValues,
  getSupplementalModelInputs,
  mergeModelParameterValues,
} from "../modelParameters.js";
import {
  PromptAction,
  PromptPopover,
  PromptPopoverHeader,
  PromptTextarea,
} from "./prompt/PromptComposer.jsx";
import en from "../messages/en/imageStudio.json";
import zh from "../messages/zh/imageStudio.json";
import cs from "../messages/cs/imageStudio.json";
import { resolveCopy } from "../i18nUtils";

// ─── helpers ────────────────────────────────────────────────────────────────

async function downloadImage(url, filename) {
  try {
    const response = await fetch(url);
    const blob = await response.blob();
    const blobUrl = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = blobUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(blobUrl);
  } catch {
    window.open(url, "_blank");
  }
}

const PROVIDER_LOGOS = {
  openai: "https://cdn.muapi.ai/models/openai.png",
  google: "https://cdn.muapi.ai/models/gemini.png",
  kling: "https://cdn.muapi.ai/models/kling.png",
  alibaba: "https://cdn.muapi.ai/models/alibaba.png",
  bytedance: "https://cdn.muapi.ai/models/bytedance.png",
  blackforest: "https://cdn.muapi.ai/models/bfl.png",
  minimax: "https://cdn.muapi.ai/models/minimax.png",
  suno: "https://cdn.muapi.ai/models/suno.png",
  anthropic: "https://cdn.muapi.ai/models/claude.png",
  meshy: "https://cdn.muapi.ai/models/meshy-3.png",
  tripo3d: "https://cdn.muapi.ai/models/tripo3d.png",
  grok: "https://cdn.muapi.ai/models/xai.png",
  muapi: "https://cdn.muapi.ai/models/muapi.png",
  midjourney: "https://cdn.muapi.ai/models/midjourney.png",
  vidu: "https://cdn.muapi.ai/models/vidu.png",
  runway: "https://cdn.muapi.ai/models/runway.png",
  luma: "https://cdn.muapi.ai/models/luma.png",
  ideogram: "https://cdn.muapi.ai/models/ideogram.png",
  leonardoai: "https://cdn.muapi.ai/models/leonardoai.png",
  hunyuan: "https://cdn.muapi.ai/models/hunyuan.png",
  hidream: "https://cdn.muapi.ai/models/hidream.png",
  lightricks: "https://cdn.muapi.ai/models/lightricks.png",
  pixverse: "https://cdn.muapi.ai/models/pixverse.png",
  reve: "https://cdn.muapi.ai/models/reve.png",
  stability: "https://cdn.muapi.ai/models/stability.png",
  meta: "https://cdn.muapi.ai/models/meta-logo.png",
  magi: "https://cdn.muapi.ai/models/magi.png",
};

const invertLogos = ["openai", "blackforest", "runway", "ideogram", "lightricks", "grok"];

function getProviderStyle(provider) {
  switch (provider) {
    case "grok":
      return { text: "xI", bg: "bg-orange-500/10 text-orange-400 border-orange-500/25" };
    case "openai":
      return { text: "O", bg: "bg-emerald-500/10 text-emerald-400 border-emerald-500/25" };
    case "google":
      return { text: "G", bg: "bg-blue-500/10 text-blue-400 border-blue-500/25" };
    case "blackforest":
      return { text: "BF", bg: "bg-amber-500/10 text-amber-400 border-amber-500/25" };
    case "bytedance":
      return { text: "BD", bg: "bg-purple-500/10 text-purple-400 border-purple-500/25" };
    case "midjourney":
      return { text: "MJ", bg: "bg-indigo-500/10 text-indigo-400 border-indigo-500/25" };
    case "kling":
      return { text: "KL", bg: "bg-rose-500/10 text-rose-400 border-rose-500/25" };
    case "vidu":
      return { text: "VD", bg: "bg-cyan-500/10 text-cyan-400 border-cyan-500/25" };
    case "minimax":
      return { text: "MX", bg: "bg-pink-500/10 text-pink-400 border-pink-500/25" };
    case "ideogram":
      return { text: "ID", bg: "bg-yellow-500/10 text-yellow-400 border-yellow-500/25" };
    case "luma":
      return { text: "LM", bg: "bg-teal-500/10 text-teal-400 border-teal-500/25" };
    case "alibaba":
      return { text: "AL", bg: "bg-sky-500/10 text-sky-400 border-sky-500/25" };
    case "leonardoai":
      return { text: "LE", bg: "bg-violet-500/10 text-violet-400 border-violet-500/25" };
    case "stability":
      return { text: "SD", bg: "bg-fuchsia-500/10 text-fuchsia-400 border-fuchsia-500/25" };
    case "meta":
      return { text: "MT", bg: "bg-blue-500/10 text-blue-400 border-blue-500/25" };
    case "magi":
      return { text: "MG", bg: "bg-violet-500/10 text-violet-400 border-violet-500/25" };
    default: {
      const name = provider ? provider.toUpperCase() : "AI";
      return { text: name.substring(0, 2), bg: "bg-primary/10 text-primary border-primary/25" };
    }
  }
}

// ─── Reference media cards ──────────────────────────────────────────────────

function ReferencePreview({ url, index, onRemove, label, copy = en }) {
  return (
    <div className="group relative aspect-[4/3] min-w-0 overflow-hidden rounded-lg border border-white/10 bg-[#151516] light:!border-zinc-200 light:!bg-zinc-100">
      <img src={url} alt="" className="absolute inset-0 h-full w-full object-cover" />
      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent px-2.5 pb-2 pt-8">
        <span className="block truncate text-[11px] font-medium text-white" title={label}>
          {label}
        </span>
      </div>
      <button
        type="button"
        aria-label={`${copy.media.removePrefix} ${label}`}
        title={`${copy.media.removePrefix} ${label}`}
        onClick={() => onRemove(index)}
        className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-lg border border-white/15 bg-black/60 text-white/90 transition hover:bg-black/80"
      >
        <FiX size={14} aria-hidden="true" />
      </button>
    </div>
  );
}

function ReferenceUploadButton({
  inputRef,
  multiple,
  onFiles,
  title,
  uploading,
  progress,
  label,
  required = false,
  disabled = false,
  copy = en,
}) {
  const localInputRef = useRef(null);
  const resolvedInputRef = inputRef || localInputRef;
  const [isUploadDragging, setIsUploadDragging] = useState(false);
  const uploadDragCounterRef = useRef(0);
  const announcedProgress = Math.min(100, Math.max(0, Math.floor(progress / 10) * 10));

  const handleDragEnter = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (disabled || uploading) return;
    uploadDragCounterRef.current += 1;
    if (e.dataTransfer?.items && e.dataTransfer.items.length > 0) {
      setIsUploadDragging(true);
    }
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    uploadDragCounterRef.current -= 1;
    if (uploadDragCounterRef.current <= 0) {
      uploadDragCounterRef.current = 0;
      setIsUploadDragging(false);
    }
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    uploadDragCounterRef.current = 0;
    setIsUploadDragging(false);
    if (disabled || uploading) return;
    const files = Array.from(e.dataTransfer?.files || []).filter((f) =>
      f.type.startsWith("image/"),
    );
    if (files.length > 0) {
      onFiles(multiple ? files : [files[0]]);
    }
  };

  return (
    <div className="relative min-w-0">
      <input
        ref={resolvedInputRef}
        type="file"
        accept="image/*"
        multiple={multiple}
        className="hidden"
        onChange={(e) => {
          const files = Array.from(e.target.files || []);
          e.target.value = "";
          if (files.length > 0) onFiles(files);
        }}
      />
      <button
        type="button"
        title={title}
        aria-label={title}
        aria-busy={uploading || undefined}
        disabled={disabled}
        onClick={() => resolvedInputRef.current?.click()}
        onDragEnter={handleDragEnter}
        onDragLeave={handleDragLeave}
        onDragOver={handleDragOver}
        onDrop={handleDrop}
        className={`group relative flex min-h-[112px] w-full flex-col items-center justify-center gap-2 overflow-hidden rounded-lg border border-dashed border-white/15 bg-white/[0.02] px-3 py-3 text-center transition-colors hover:border-primary/40 hover:bg-white/[0.04] light:!border-zinc-300 light:!bg-zinc-50 light:hover:!border-[#718400]/50 light:hover:!bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-50${
          isUploadDragging ? " !border-primary !bg-primary/10 ring-2 ring-primary/30" : ""
        }`}
      >
        {uploading ? (
          <span className="flex flex-col items-center gap-1 text-primary">
            <FiLoader size={20} className="animate-spin" aria-hidden="true" />
            <span className="text-[10px] font-medium">{progress}%</span>
          </span>
        ) : (
          <>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/[0.06] text-white/60 transition-colors group-hover:text-primary light:!bg-zinc-100 light:!text-zinc-500 light:group-hover:!text-[#718400]">
              <FiUploadCloud size={17} aria-hidden="true" />
            </span>
            <span className="max-w-full truncate text-xs font-medium text-white/85 light:!text-zinc-800">
              {label}
              {required && (
                <span className="ml-0.5 text-primary" aria-hidden="true">
                  *
                </span>
              )}
            </span>
            <span className="text-[10px] text-white/45 light:!text-zinc-500">
              {copy.upload.dropOrChoose}
            </span>
          </>
        )}
      </button>
      <span className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {uploading
          ? copy.upload.uploadingProgress
              .replace("{title}", title)
              .replace("{progress}", announcedProgress)
          : ""}
      </span>
    </div>
  );
}

// ─── ModelDropdown (accordion by provider, matching VideoStudio) ─────────────

function ModelDropdown({ selectedModel, onSelect, onClose, copy = en }) {
  const t = copy.modelDropdown;
  const [search, setSearch] = useState("");
  const selectedEntry = imageModelPickerEntryByVariantId.get(selectedModel);
  const selectedProviderId = selectedEntry?.family.provider || "muapi";
  const [expandedProviders, setExpandedProviders] = useState(
    () => new Set([selectedProviderId]),
  );

  const modelCategories = [
    { id: "all", label: t.categoryAll, entries: imageModelPickerEntries },
    {
      id: "t2i",
      label: t.categoryT2I,
      entries: imageModelPickerEntries.filter((entry) => entry.variantsByMode.t2i),
    },
    {
      id: "i2i",
      label: t.categoryI2I,
      entries: imageModelPickerEntries.filter((entry) => entry.variantsByMode.i2i),
    },
  ];
  const [selectedCategory, setSelectedCategory] = useState("all");
  const activeCategory =
    modelCategories.find((category) => category.id === selectedCategory) || modelCategories[0];

  const filtered = activeCategory.entries.filter((entry) =>
    entry.searchText.includes(search.trim().toLowerCase()),
  );

  const groupedProviders = [];
  const providerGroups = new Map();
  for (const entry of filtered) {
    const providerId = entry.family.provider || "muapi";
    const providerName =
      entry.family.provider_name ||
      providerId.replace(/[-_]/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
    let group = providerGroups.get(providerId);
    if (!group) {
      group = { id: providerId, name: providerName, entries: [] };
      providerGroups.set(providerId, group);
      groupedProviders.push(group);
    }
    group.entries.push({ entry, label: entry.name });
  }

  const toggleProvider = (providerId) => {
    setExpandedProviders((current) => {
      const next = new Set(current);
      if (next.has(providerId)) next.delete(providerId);
      else next.add(providerId);
      return next;
    });
  };

  const renderItem = ({ entry, label }) => {
    const isSelected = selectedEntry === entry;
    return (
      <button
        key={entry.id}
        type="button"
        aria-pressed={isSelected}
        onClick={(event) => {
          event.stopPropagation();
          onSelect(entry, activeCategory.id);
          onClose();
        }}
        className={
          "flex w-full min-w-0 items-center justify-between rounded-lg border border-transparent px-2.5 py-2 text-left transition-colors hover:border-white/10 hover:bg-white/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary light:hover:!border-zinc-200 light:hover:!bg-zinc-50 " +
          (isSelected
            ? "border-[#edff52]/35 bg-[#edff52]/[0.08] light:!border-[#718400]/25 light:!bg-[#718400]/[0.07]"
            : "")
        }
      >
        <span className="min-w-0 truncate text-xs font-medium tracking-tight text-[color:var(--ff-ink)]">
          {label}
        </span>
        {isSelected && (
          <FiCheck
            className="ml-2 shrink-0 text-[#edff52] light:!text-[#718400]"
            aria-hidden="true"
          />
        )}
      </button>
    );
  };

  return (
    <div className="flex min-h-0 min-w-0 max-w-full flex-1 flex-col gap-2 overflow-hidden">
      <div className="shrink-0 space-y-2 border-b border-white/5 px-1 pb-2">
        <div className="flex min-w-0 gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden pb-0.5">
          {modelCategories.map((category) => (
            <button
              key={category.id}
              type="button"
              aria-pressed={selectedCategory === category.id}
              onClick={() => setSelectedCategory(category.id)}
              className={
                "shrink-0 rounded-lg border px-2.5 py-1.5 text-[10px] font-medium transition-colors " +
                (selectedCategory === category.id
                  ? "border-[#edff52] bg-[#edff52] text-black light:!text-zinc-900"
                  : "border-white/[0.04] bg-white/[0.02] text-white/50 hover:bg-white/5 hover:text-white light:!border-zinc-200 light:!bg-white light:!text-zinc-500 light:hover:!bg-zinc-50 light:hover:!text-zinc-900")
              }
            >
              {category.label}
            </button>
          ))}
        </div>
        <label className="flex min-w-0 items-center gap-2 rounded-lg border border-white/5 bg-white/5 px-3 py-2 transition-colors focus-within:border-[#edff52]/50 light:focus-within:!border-[#718400]/50 light:!border-zinc-200 light:!bg-white">
          <FiSearch className="shrink-0 text-white/40" size={14} aria-hidden="true" />
          <input
            type="text"
            placeholder={t.searchPlaceholder}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            onClick={(event) => event.stopPropagation()}
            className="video-model-search-input min-w-0 w-full border-none bg-transparent p-0 text-xs text-white outline-none focus:ring-0 placeholder:text-white/35 light:placeholder:!text-zinc-400"
          />
        </label>
      </div>

      <div className="flex shrink-0 items-center justify-between px-2 py-1 text-xs font-medium text-secondary">
        <span>
          {activeCategory.label} {t.modelsSuffix}
        </span>
        <span className="rounded-full bg-white/[0.06] px-1.5 py-0.5 text-[10px] text-white/50 light:!bg-zinc-100 light:!text-zinc-500">
          {filtered.length}
        </span>
      </div>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2 overflow-x-hidden overflow-y-auto custom-scrollbar pr-1 pb-2">
        {groupedProviders.length === 0 ? (
          <div className="py-6 text-center text-xs text-white/40 light:!text-zinc-500">
            {t.noModelsFound}
          </div>
        ) : (
          groupedProviders.map((group) => {
            const isExpanded = Boolean(search.trim()) || expandedProviders.has(group.id);
            const providerStyle = getProviderStyle(group.id);
            const groupId = `image-model-provider-${group.id}`;
            return (
              <section
                key={group.id}
                className="shrink-0 overflow-hidden rounded-lg border border-white/[0.08] bg-[#111112] light:!border-zinc-200 light:!bg-white"
              >
                <button
                  type="button"
                  aria-expanded={isExpanded}
                  aria-controls={groupId}
                  aria-label={`${group.name}, ${group.entries.length} ${t.modelsSuffix}`}
                  onClick={() => toggleProvider(group.id)}
                  className="flex w-full min-w-0 items-center gap-2.5 px-2.5 py-2 text-left transition-colors hover:bg-white/[0.04] light:hover:!bg-zinc-50"
                >
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-lg border text-[10px] font-medium ${providerStyle.bg} light:!border-zinc-200 light:!bg-zinc-100 light:!text-zinc-700`}
                  >
                    {PROVIDER_LOGOS[group.id] ? (
                      <img
                        src={PROVIDER_LOGOS[group.id]}
                        alt=""
                        aria-hidden="true"
                        className={`h-full w-full object-contain p-1 ${invertLogos.includes(group.id) ? "invert" : ""}`}
                      />
                    ) : (
                      providerStyle.text
                    )}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-xs font-medium text-[color:var(--ff-ink)]">
                    {group.name}
                  </span>
                  <span className="rounded-full bg-white/[0.06] px-1.5 py-0.5 text-[10px] text-white/50 light:!bg-zinc-100 light:!text-zinc-500">
                    {group.entries.length}
                  </span>
                  <FiChevronDown
                    className={`shrink-0 text-white/45 transition-transform light:!text-zinc-500 ${isExpanded ? "rotate-180" : ""}`}
                    size={14}
                    aria-hidden="true"
                  />
                </button>
                {isExpanded && (
                  <div
                    id={groupId}
                    role="group"
                    aria-label={group.name}
                    className="space-y-0.5 border-t border-white/[0.06] p-1 light:!border-zinc-100"
                  >
                    {group.entries.map(renderItem)}
                  </div>
                )}
              </section>
            );
          })
        )}
      </div>
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────

export default function ImageStudio({
  apiKey,
  onGenerationStart,
  onGenerationEnd,
  onGenerationComplete,
  onGenerationError,
  historyItems,
  onDeleteHistoryItem,
  droppedFiles,
  onFilesHandled,
  locale = "en",
  onNavigateTab,
}) {
  const copy = useMemo(() => resolveCopy(en, { zh, cs }[locale], locale), [locale]);
  const LEGACY_PERSIST_KEY = "hg_image_studio_persistent";
  const PERSIST_KEY = scopedPersistKey(LEGACY_PERSIST_KEY, apiKey);
  const LIBRARY_PERSIST_KEY = scopedPersistKey("hg_image_studio_library", apiKey);
  const PENDING_KEY = scopedPersistKey("hg_image_studio_pending", apiKey);
  useEffect(() => {
    migrateLegacyPersistKey(LEGACY_PERSIST_KEY, PERSIST_KEY);
  }, [PERSIST_KEY]);

  // ── Model state ─────────────────────────────────────────────────────────
  const initialFamily = imageModelCatalog.familyByVariantId.get(t2iModels[0].id);
  const [imageMode, setImageMode] = useState(false); // false=t2i, true=i2i
  const [selectedModelId, setSelectedModelId] = useState(t2iModels[0].id);
  const [selectedFamilyId, setSelectedFamilyId] = useState(initialFamily.id);
  const [selectedAr, setSelectedAr] = useState(
    t2iModels[0].inputs?.aspect_ratio?.default || "1:1",
  );
  const [selectedQuality, setSelectedQuality] = useState(() => {
    const resolutions = getResolutionsForModel(t2iModels[0].id);
    return resolutions[0] || null;
  });
  const [selectedEffect, setSelectedEffect] = useState("");
  const [modelParameterValues, setModelParameterValues] = useState(() =>
    createModelParameterValues(t2iModels[0]),
  );

  // ── Prompt / upload state ───────────────────────────────────────────────
  const [prompt, setPrompt] = useState("");
  const [uploadedImageUrls, setUploadedImageUrls] = useState([]);
  const [swapImageUrl, setSwapImageUrl] = useState(null);
  const [auxiliaryImageUrls, setAuxiliaryImageUrls] = useState({});
  const [uploadHistory, setUploadHistory] = useState([]); // [{id, name, url, progress}]
  const [imageUploading, setImageUploading] = useState(false);
  const [imageProgress, setImageProgress] = useState(0);
  const [swapUploading, setSwapUploading] = useState(false);
  const [swapProgress, setSwapProgress] = useState(0);
  const [auxUploadingField, setAuxUploadingField] = useState(null);
  const [auxProgress, setAuxProgress] = useState(0);
  const {
    images: libraryImages,
    recordMedia,
    deleteMedia,
  } = useUploadedMediaLibrary(apiKey);

  // ── UI / workspace state ────────────────────────────────────────────────
  const [dropdownOpen, setDropdownOpen] = useState(null); // 'model' | 'mode' | 'ar' | 'quality' | 'effect' | 'recent' | null
  const [generating, setGenerating] = useState(false);
  const [validationError, setValidationError] = useState(null);
  const [fullscreenUrl, setFullscreenUrl] = useState(null);
  const [isDrawModalOpen, setIsDrawModalOpen] = useState(false);
  const [batchSize, setBatchSize] = useState(1);

  // ── History & library state ─────────────────────────────────────────────
  const [localHistory, setLocalHistory] = useState([]);
  const [workspaceView, setWorkspaceView] = useState("history");
  const [showModelExamples, setShowModelExamples] = useState(true);
  const [savedImages, setSavedImages] = useState([]);
  const [restoredLibraryKey, setRestoredLibraryKey] = useState(null);
  const [historyQuery, setHistoryQuery] = useState("");
  const [historyStatusFilter, setHistoryStatusFilter] = useState("all");
  const [historyLayout, setHistoryLayout] = useState("grid");

  // ── Refs ────────────────────────────────────────────────────────────────
  const textareaRef = useRef(null);
  const dropdownRef = useRef(null);
  const parameterDropdownRef = useRef(null);
  const modelPickerRef = useRef(null);
  const recentPickerRef = useRef(null);
  const imageFileInputRef = useRef(null);
  const swapFileInputRef = useRef(null);
  const hasRestored = useRef(false);
  const selectionRef = useRef(null);
  selectionRef.current = { imageMode, selectedFamilyId, selectedModelId };
  const promptControlId = useId();

  const mediaUploading = imageUploading || swapUploading || Boolean(auxUploadingField);

  useEffect(() => {
    if (validationError) setValidationError(null);
    // Clear previous validation warning once user updates required inputs
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prompt, uploadedImageUrls, swapImageUrl, auxiliaryImageUrls, modelParameterValues, selectedModelId, imageMode]);
  const history = historyItems ?? localHistory;

  const savedImageIds = useMemo(
    () => new Set(savedImages.map((entry) => String(entry.id || entry.url))),
    [savedImages],
  );
  const sourceImages = workspaceView === "library" ? savedImages : history;
  const visibleImages = useMemo(() => {
    const query = (workspaceView === "history" ? historyQuery : "").trim().toLowerCase();
    return sourceImages.filter((entry) => {
      const status = String(entry.status || (entry.url ? "completed" : "processing")).toLowerCase();
      const matchesStatus =
        workspaceView === "library" ||
        historyStatusFilter === "all" ||
        (historyStatusFilter === "processing" &&
          ["submitting", "processing", "queued", "pending"].includes(status)) ||
        (historyStatusFilter === "completed" && status === "completed") ||
        (historyStatusFilter === "failed" && ["failed", "interrupted", "error"].includes(status));
      const searchable = `${entry.prompt || ""} ${entry.model || ""} ${entry.id || ""}`.toLowerCase();
      return matchesStatus && (!query || searchable.includes(query));
    });
  }, [sourceImages, historyQuery, historyStatusFilter, workspaceView]);

  const toggleSavedImage = useCallback((entry) => {
    const id = String(entry.id || entry.url);
    setSavedImages((previous) =>
      previous.some((item) => String(item.id || item.url) === id)
        ? previous.filter((item) => String(item.id || item.url) !== id)
        : [entry, ...previous].slice(0, 50),
    );
  }, []);

  const handleDeleteEntry = useCallback(
    async (entry, idx) => {
      if (historyItems && onDeleteHistoryItem) {
        await onDeleteHistoryItem(entry);
      } else {
        if (entry.requestId) removePendingGenerations(PENDING_KEY, [entry.requestId]);
        setLocalHistory((prev) => prev.filter((_, i) => i !== idx));
      }
    },
    [historyItems, onDeleteHistoryItem, PENDING_KEY],
  );

  // ── Library persistence ─────────────────────────────────────────────────
  useEffect(() => {
    try {
      const stored = JSON.parse(window.localStorage.getItem(LIBRARY_PERSIST_KEY) || "[]");
      setSavedImages(Array.isArray(stored) ? stored.slice(0, 50) : []);
    } catch {
      setSavedImages([]);
    }
    setRestoredLibraryKey(LIBRARY_PERSIST_KEY);
  }, [LIBRARY_PERSIST_KEY]);

  useEffect(() => {
    if (restoredLibraryKey !== LIBRARY_PERSIST_KEY) return;
    try {
      window.localStorage.setItem(LIBRARY_PERSIST_KEY, JSON.stringify(savedImages.slice(0, 50)));
    } catch {
      // Saving to the library is best-effort when browser storage is unavailable.
    }
  }, [LIBRARY_PERSIST_KEY, restoredLibraryKey, savedImages]);

  // ── Studio persistence: Load ────────────────────────────────────────────
  useEffect(() => {
    hasRestored.current = false;
    try {
      const stored = localStorage.getItem(PERSIST_KEY);
      if (stored) {
        const data = JSON.parse(stored);
        if (data.imageMode !== undefined) setImageMode(data.imageMode);
        if (data.selectedModelId) {
          const restoredFamily = imageModelCatalog.familyByVariantId.get(data.selectedModelId);
          const restoredVariant = imageModelCatalog.variantById.get(data.selectedModelId);
          if (restoredFamily) {
            setSelectedModelId(data.selectedModelId);
            setSelectedFamilyId(restoredFamily.id);
            setModelParameterValues(
              mergeModelParameterValues(
                restoredVariant?.model,
                data.modelParameterValues || {},
              ),
            );
          }
        }
        if (data.selectedAr) setSelectedAr(data.selectedAr);
        if (data.selectedQuality) setSelectedQuality(data.selectedQuality);
        if (data.selectedEffect) setSelectedEffect(data.selectedEffect);
        if (data.prompt) setPrompt(data.prompt);
        if (data.uploadedImageUrls) setUploadedImageUrls(data.uploadedImageUrls);
        if (data.uploadHistory) setUploadHistory(data.uploadHistory);
        if (data.batchSize) setBatchSize(data.batchSize);
        if (data.localHistory) {
          setLocalHistory(data.localHistory);
          if (Array.isArray(data.localHistory) && data.localHistory.length > 0) {
            setShowModelExamples(false);
          }
        }
      }
    } catch (err) {
      console.warn("Failed to load ImageStudio persistence:", err);
    } finally {
      hasRestored.current = true;
    }
  }, [PERSIST_KEY]);

  // ── Studio persistence: Save ────────────────────────────────────────────
  useEffect(() => {
    if (!hasRestored.current) return;
    const timer = setTimeout(() => {
      try {
        const state = {
          imageMode,
          selectedModelId,
          selectedFamilyId,
          selectedAr,
          selectedQuality,
          selectedEffect,
          modelParameterValues,
          prompt,
          uploadedImageUrls,
          uploadHistory,
          batchSize,
          localHistory,
        };
        localStorage.setItem(PERSIST_KEY, JSON.stringify(state));
        // Results are safely in the saved gallery now, so stop tracking them.
        removePendingGenerations(PENDING_KEY, localHistory.map((entry) => entry.requestId));
      } catch (err) {
        console.warn("Failed to save ImageStudio persistence:", err);
      }
    }, 500);
    return () => clearTimeout(timer);
  }, [
    PERSIST_KEY,
    imageMode,
    selectedModelId,
    selectedFamilyId,
    selectedAr,
    selectedQuality,
    selectedEffect,
    modelParameterValues,
    prompt,
    uploadedImageUrls,
    uploadHistory,
    batchSize,
    localHistory,
  ]);

  // ── Close dropdown on outside click ─────────────────────────────────────
  useEffect(() => {
    if (!dropdownOpen) return;
    const handler = (e) => {
      if (
        !dropdownRef.current?.contains(e.target) &&
        !parameterDropdownRef.current?.contains(e.target) &&
        !modelPickerRef.current?.contains(e.target)
      ) {
        setDropdownOpen(null);
      }
    };
    window.addEventListener("click", handler);
    return () => window.removeEventListener("click", handler);
  }, [dropdownOpen]);

  // ── Derived: current model lists & helpers ───────────────────────────────
  const currentAspectRatios = imageMode
    ? getAspectRatiosForI2IModel(selectedModelId)
    : getAspectRatiosForModel(selectedModelId);
  const currentResolutions = imageMode
    ? getResolutionsForI2IModel(selectedModelId)
    : getResolutionsForModel(selectedModelId);
  const currentQualityField = imageMode
    ? getQualityFieldForI2IModel(selectedModelId)
    : getQualityFieldForModel(selectedModelId);
  const showQualityBtn = currentResolutions.length > 0;
  const currentEffects = imageMode ? getEffectsForI2IModel(selectedModelId) : [];
  const showEffectBtn = currentEffects.length > 0;
  const selectedFamily = imageModelCatalog.familyById.get(selectedFamilyId) || initialFamily;
  const selectedPickerEntry = imageModelPickerEntryByVariantId.get(selectedModelId);
  const selectedModelDisplayName = selectedPickerEntry?.name || selectedFamily.name;
  const currentMode = imageMode ? "i2i" : "t2i";
  const selectedVariant = imageModelCatalog.variantById.get(selectedModelId);
  const imageInputContract = getImageInputContract(
    selectedVariant?.model,
    currentMode,
    modelParameterValues,
  );
  const primaryImageAllowed = imageInputContract.primaryImageAllowed !== false;
  const auxiliaryInputs = imageInputContract.auxiliaryImages.filter(
    ({ field }) => field !== selectedVariant?.model?.swapField,
  );
  const supplementalInputs = getSupplementalModelInputs(
    selectedVariant?.model,
    buildImageSizePayload(selectedVariant?.model, selectedAr),
  );
  const visibleSupplementalInputs =
    selectedModelId === "kling-4.0-long-image" &&
    (modelParameterValues.skill || "ecommerce") === "webpage"
      ? supplementalInputs.filter(({ key }) => key !== "length")
      : supplementalInputs;
  const primarySupplementalInputs = visibleSupplementalInputs.filter(({ key }) => key !== "seed");
  const advancedSupplementalInputs = visibleSupplementalInputs.filter(({ key }) => key === "seed");
  const referenceVariant = getImageReferenceVariant(
    imageModelCatalog,
    selectedFamily,
    selectedModelId,
  );
  const referenceImageLimit = referenceVariant
    ? getModelMediaCapabilities(referenceVariant.model).image.maxItems
    : 1;
  const swapFieldEnabled = Boolean(imageMode && getI2IModelById(selectedModelId)?.swapField);
  const supportsModeSwitch = Boolean(selectedFamily.supports.t2i && selectedFamily.supports.i2i);
  const promptRequired = !imageMode || Boolean(selectedVariant?.model?.promptRequired);

  // ── Example cards (for Model Card, Featured Hero & Library) ─────────────
  const exampleCards = useMemo(() => {
    const providerId = selectedFamily?.provider || "muapi";
    const cards = [...imageModelCatalog.variantById.values()]
      .filter((variant) => (variant.model?.provider || "muapi") === providerId)
      .map((variant) => {
        const model = variant?.model;
        if (!model) return null;
        const family = imageModelCatalog.familyByVariantId.get(model.id) || selectedFamily;
        const previewUrl =
          model.image_url || model.imageUrl || model.example_url || model.exampleUrl;
        return {
          key: model.id,
          modelId: model.id,
          variant,
          family,
          name: model.name || model.id,
          model,
          previewUrl,
        };
      })
      .filter(Boolean);
    const familyPreview = Object.values(selectedFamily?.variants || {})
      .flat()
      .map(
        (variant) =>
          variant?.model?.image_url ||
          variant?.model?.imageUrl ||
          variant?.model?.example_url ||
          variant?.model?.exampleUrl,
      )
      .find(Boolean);
    const providerPreview = cards.find((card) => card.previewUrl)?.previewUrl;
    const selectedModelPreview =
      selectedVariant?.model?.image_url ||
      selectedVariant?.model?.imageUrl ||
      selectedVariant?.model?.example_url ||
      selectedVariant?.model?.exampleUrl ||
      selectedPickerEntry?.defaultVariant?.model?.image_url ||
      selectedPickerEntry?.defaultVariant?.model?.imageUrl ||
      selectedPickerEntry?.defaultVariant?.model?.example_url ||
      selectedPickerEntry?.defaultVariant?.model?.exampleUrl ||
      familyPreview ||
      providerPreview;
    const selectedCard = selectedVariant
      ? {
          key: `selected-${selectedModelId}`,
          modelId: selectedModelId,
          variant: selectedVariant,
          family: selectedFamily,
          name: selectedVariant.model.name || selectedModelDisplayName,
          model: selectedVariant.model,
          previewUrl: selectedModelPreview,
        }
      : null;
    return selectedCard
      ? [selectedCard, ...cards.filter((card) => card.modelId !== selectedModelId)]
      : cards;
  }, [selectedModelId, selectedVariant, selectedFamily, selectedPickerEntry, selectedModelDisplayName]);

  const featuredExample = exampleCards[0] || null;
  const selectedModelPreviewCard =
    exampleCards.find((card) => card.modelId === selectedModelId) || null;
  const relatedExamples = featuredExample
    ? exampleCards.filter((card) => card.key !== featuredExample.key)
    : exampleCards;

  const renderImageExamplePreview = (example, className, featured = false) => {
    const url = example?.previewUrl;
    if (url) {
      return (
        <img
          src={url}
          alt={example.name}
          loading={featured ? "eager" : "lazy"}
          className={className}
        />
      );
    }
    const providerId = example?.family?.provider || "muapi";
    const providerStyle = getProviderStyle(providerId);
    return (
      <span
        className={`${className} flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#edff52]/10 via-[#151516] to-[#08080a] p-4 text-center light:from-[#edff52]/20 light:via-zinc-100 light:to-white`}
      >
        <span
          className={`flex h-11 w-11 items-center justify-center overflow-hidden rounded-xl border ${providerStyle.bg} light:!border-zinc-200 light:!bg-white`}
        >
          {PROVIDER_LOGOS[providerId] ? (
            <img
              src={PROVIDER_LOGOS[providerId]}
              alt=""
              aria-hidden="true"
              className={`h-full w-full object-contain p-2 ${invertLogos.includes(providerId) ? "invert" : ""}`}
            />
          ) : (
            <FiImage size={20} aria-hidden="true" />
          )}
        </span>
        {featured && (
          <span className="max-w-[80%] truncate text-xs font-medium text-white/55 light:!text-zinc-500">
            {example?.name}
          </span>
        )}
      </span>
    );
  };

  // ── Variant switching ───────────────────────────────────────────────────
  const applySelectedVariant = useCallback((variant, mode, family) => {
    const model = variant.model;
    const nextImageMode = mode === "i2i";
    const ars = nextImageMode
      ? getAspectRatiosForI2IModel(model.id)
      : getAspectRatiosForModel(model.id);
    const resolutions = nextImageMode
      ? getResolutionsForI2IModel(model.id)
      : getResolutionsForModel(model.id);

    selectionRef.current = {
      imageMode: nextImageMode,
      selectedFamilyId: family.id,
      selectedModelId: model.id,
    };
    setImageMode(nextImageMode);
    setSelectedFamilyId(family.id);
    setSelectedModelId(model.id);
    setModelParameterValues((values) => mergeModelParameterValues(model, values));
    setSelectedAr(ars[0] || "1:1");
    setSelectedQuality(resolutions[0] || null);

    if (nextImageMode) {
      const effects = getEffectsForI2IModel(model.id);
      setSelectedEffect(
        effects.length > 0 ? getDefaultEffectForI2IModel(model.id) || effects[0] : "",
      );
    } else {
      setSelectedEffect("");
    }
  }, []);

  const applyUserSelectedVariant = useCallback(
    (variant, mode, family) => {
      if (mode === "t2i") {
        setUploadedImageUrls([]);
      } else {
        const maxImages = getMaxImagesForI2IModel(variant.model.id);
        setUploadedImageUrls((urls) => urls.slice(0, maxImages));
      }
      setSwapImageUrl(null);
      setAuxiliaryImageUrls({});
      applySelectedVariant(variant, mode, family);
    },
    [applySelectedVariant],
  );

  // ── Upload handlers ─────────────────────────────────────────────────────
  const handleUploadSelect = useCallback(
    ({ url, urls, append = false }) => {
      const newUrls = urls || [url];
      const selection = selectionRef.current;
      const family = imageModelCatalog.familyById.get(selection.selectedFamilyId);
      const target = getImageReferenceVariant(
        imageModelCatalog,
        family,
        selection.selectedModelId,
      );
      if (!target) {
        toast.error(copy.errors.noImageReferenceSupport.replace("{name}", family.name), {
          toasterId: "image-studio",
        });
        return;
      }

      const limit = getModelMediaCapabilities(target.model).image.maxItems;
      setUploadedImageUrls((current) =>
        append ? appendReferenceUrls(current, newUrls, limit) : newUrls.slice(0, limit),
      );
      const modeNow = selection.imageMode ? "i2i" : "t2i";
      if (target.model.id !== selection.selectedModelId || target.mode !== modeNow) {
        applySelectedVariant(target, target.mode, family);
      }
    },
    [applySelectedVariant, copy.errors.noImageReferenceSupport],
  );

  const handleUploadClear = useCallback(() => {
    setUploadedImageUrls([]);
    const selection = selectionRef.current;
    const family = imageModelCatalog.familyById.get(selection.selectedFamilyId);
    const target = getFamilyVariant(
      imageModelCatalog,
      family,
      "t2i",
      selection.selectedModelId,
    );
    if (target) applySelectedVariant(target, "t2i", family);
  }, [applySelectedVariant]);

  const removeUploadedImageAt = (idx) => {
    const next = uploadedImageUrls.filter((_, i) => i !== idx);
    setUploadedImageUrls(next);
    if (next.length === 0) handleUploadClear();
  };

  const uploadReferenceFiles = useCallback(
    async (files) => {
      const selectedFiles = Array.from(files).filter((f) => f.type.startsWith("image/"));
      if (selectedFiles.length === 0) return;
      const MAX_IMAGE_SIZE = 10 * 1024 * 1024;
      const tooLarge = selectedFiles.filter((f) => f.size > MAX_IMAGE_SIZE);
      if (tooLarge.length > 0) {
        toast.error(
          copy.uploadButton.tooLargeAlert.replace(
            "{names}",
            tooLarge.map((f) => f.name).join(", "),
          ),
          { toasterId: "image-studio" },
        );
        return;
      }
      const selection = selectionRef.current;
      const family = imageModelCatalog.familyById.get(selection.selectedFamilyId);
      const target = getImageReferenceVariant(
        imageModelCatalog,
        family,
        selection.selectedModelId,
      );
      if (!target) {
        toast.error(copy.errors.noImageReferenceSupport.replace("{name}", family.name), {
          toasterId: "image-studio",
        });
        return;
      }
      const limit = getModelMediaCapabilities(target.model).image.maxItems;
      const room = remainingReferenceSlots(uploadedImageUrls, limit);
      if (room === 0) {
        toast.error(copy.uploadButton.addUpToImages.replace("{max}", limit), {
          toasterId: "image-studio",
        });
        return;
      }
      const toUpload = selectedFiles.slice(0, room);
      setImageUploading(true);
      setImageProgress(0);
      try {
        const progress = new Array(toUpload.length).fill(0);
        const uploadedUrls = await Promise.all(
          toUpload.map(async (file, index) => {
            const url = await uploadFile(apiKey, file, (pct) => {
              progress[index] = pct;
              setImageProgress(
                Math.round(progress.reduce((sum, val) => sum + val, 0) / progress.length),
              );
            });
            recordMedia("images", url, file.name);
            setUploadHistory((prev) => {
              const filtered = prev.filter((item) => item.url !== url);
              return [{ id: `${Date.now()}-${index}`, name: file.name, url, progress: 100 }, ...filtered].slice(0, 30);
            });
            return url;
          }),
        );
        handleUploadSelect({ urls: uploadedUrls, append: true });
      } catch (err) {
        toast.error(copy.uploadButton.uploadFailedAlert.replace("{message}", err.message), {
          toasterId: "image-studio",
        });
      } finally {
        setImageUploading(false);
        setImageProgress(0);
      }
    },
    [apiKey, copy, handleUploadSelect, uploadedImageUrls],
  );

  const uploadSwapFaceFiles = useCallback(
    async (files) => {
      const file = Array.from(files).find((f) => f.type.startsWith("image/"));
      if (!file) return;
      if (file.size > 10 * 1024 * 1024) {
        toast.error(copy.uploadButton.tooLargeAlert.replace("{names}", file.name), {
          toasterId: "image-studio",
        });
        return;
      }
      setSwapUploading(true);
      setSwapProgress(0);
      try {
        const url = await uploadFile(apiKey, file, (pct) => setSwapProgress(pct));
        recordMedia("images", url, file.name);
        setSwapImageUrl(url);
      } catch (err) {
        toast.error(copy.uploadButton.uploadFailedAlert.replace("{message}", err.message), {
          toasterId: "image-studio",
        });
      } finally {
        setSwapUploading(false);
        setSwapProgress(0);
      }
    },
    [apiKey, copy.uploadButton.tooLargeAlert, copy.uploadButton.uploadFailedAlert],
  );

  const uploadAuxiliaryFiles = useCallback(
    async (field, files) => {
      const file = Array.from(files).find((f) => f.type.startsWith("image/"));
      if (!file) return;
      if (file.size > 10 * 1024 * 1024) {
        toast.error(copy.uploadButton.tooLargeAlert.replace("{names}", file.name), {
          toasterId: "image-studio",
        });
        return;
      }
      setAuxUploadingField(field);
      setAuxProgress(0);
      try {
        const url = await uploadFile(apiKey, file, (pct) => setAuxProgress(pct));
        recordMedia("images", url, file.name);
        setAuxiliaryImageUrls((prev) => ({ ...prev, [field]: url }));
      } catch (err) {
        toast.error(copy.uploadButton.uploadFailedAlert.replace("{message}", err.message), {
          toasterId: "image-studio",
        });
      } finally {
        setAuxUploadingField(null);
        setAuxProgress(0);
      }
    },
    [apiKey, copy.uploadButton.tooLargeAlert, copy.uploadButton.uploadFailedAlert],
  );

  // ── Handle Dropped Files ────────────────────────────────────────────────
  useEffect(() => {
    if (droppedFiles && droppedFiles.length > 0) {
      const imageFiles = droppedFiles.filter((f) => f.type.startsWith("image/"));
      if (imageFiles.length > 0) {
        if (mediaUploading) {
          toast.error(copy.errors.waitForCurrentUpload, { toasterId: "image-studio" });
        } else {
          void uploadReferenceFiles(imageFiles);
        }
      }
      onFilesHandled?.();
    }
  }, [droppedFiles, onFilesHandled, mediaUploading, uploadReferenceFiles, copy.errors.waitForCurrentUpload]);

  // ── Model selection ─────────────────────────────────────────────────────
  const handleModelSelect = (pickerEntry, category = "all") => {
    const { family, variantsByMode, defaultVariant } = pickerEntry;
    const target =
      category !== "all"
        ? variantsByMode[category]
        : uploadedImageUrls.length > 0 && variantsByMode.i2i
          ? variantsByMode.i2i
          : variantsByMode[currentMode] || defaultVariant;
    if (!target) return;

    applyUserSelectedVariant(target, target.mode, family);
  };

  const handleSelectProviderModel = useCallback(
    (example) => {
      const variant = example?.variant || imageModelCatalog.variantById.get(example?.modelId);
      const family = variant && imageModelCatalog.familyByVariantId.get(variant.model.id);
      if (!variant || !family) return;
      applyUserSelectedVariant(variant, variant.mode, family);
      setDropdownOpen(null);
    },
    [applyUserSelectedVariant],
  );

  const handleLoadImageExample = (example) => {
    if (example?.variant) handleSelectProviderModel(example);
    const samplePrompt = example?.model?.inputs?.prompt?.examples?.[0];
    if (samplePrompt) setPrompt(String(samplePrompt));
    setDropdownOpen(null);
    setWorkspaceView("history");
    setShowModelExamples(history.length === 0);
    requestAnimationFrame(() => textareaRef.current?.focus());
  };

  const handleModeSwitch = (mode) => {
    if (mode === currentMode) return;
    const target = getFamilyVariant(imageModelCatalog, selectedFamily, mode, selectedModelId);
    if (!target) return;
    applyUserSelectedVariant(target, mode, selectedFamily);
  };

  // ── History helpers ─────────────────────────────────────────────────────
  const addToHistory = useCallback(
    (entry) => {
      if (!historyItems) {
        setLocalHistory((prev) => [
          entry,
          ...prev
            .filter((item) => !entry.requestId || item.requestId !== entry.requestId)
            .slice(0, 49),
        ]);
      }
      setShowModelExamples(false);
      setWorkspaceView("history");
    },
    [historyItems],
  );

  // ── Resume generations interrupted by a reload ───────────────────────────
  const resumeStartedRef = useRef(false);
  useEffect(() => {
    // Server-backed galleries (historyItems) recover finished jobs themselves.
    if (resumeStartedRef.current || !apiKey || historyItems) return;
    resumeStartedRef.current = true;

    resumePendingGenerations({
      storageKey: PENDING_KEY,
      fetchResult: async (requestId) => {
        onGenerationStart?.();
        try {
          return await fetchGenerationResult(apiKey, requestId);
        } finally {
          onGenerationEnd?.();
        }
      },
      onResult: (job, result) => {
        addToHistory({
          ...job.entry,
          id: result.id || job.requestId,
          requestId: job.requestId,
          url: result.url,
          timestamp: new Date().toISOString(),
        });
        onGenerationComplete?.({
          url: result.url,
          model: job.entry?.model,
          prompt: job.entry?.prompt,
          type: "image",
        });
      },
      onError: (error) => {
        console.error("[ImageStudio] Resumed generation failed:", error);
        const message = formatErrorMessage(error, copy.errors.generationFailed);
        if (onGenerationError) onGenerationError(message);
        else toast.error(message, { toasterId: "image-studio" });
      },
    });
    // Runs once per mount; the parent remounts the studio when the key changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Generation ───────────────────────────────────────────────────────────
  // Shared by Generate and the price shown on its button.
  const buildGenerationParams = () => {
    const supplementalPayload = buildSupplementalInputPayload(
      selectedVariant?.model,
      modelParameterValues,
    );
    if (
      selectedModelId === "kling-4.0-long-image" &&
      (modelParameterValues.skill || "ecommerce") === "webpage"
    ) {
      delete supplementalPayload.length;
    }
    const genParams = {
      model: selectedModelId,
      ...supplementalPayload,
      ...(imageMode
        ? primaryImageAllowed
          ? { images_list: uploadedImageUrls, image_url: uploadedImageUrls[0] }
          : {}
        : buildReferenceParams(selectedVariant?.model, { imageUrls: uploadedImageUrls })),
      ...(currentAspectRatios.length > 0 && selectedAr ? { aspect_ratio: selectedAr } : {}),
    };
    if (imageMode && swapImageUrl) genParams.swap_url = swapImageUrl;
    for (const { field } of auxiliaryInputs) {
      if (auxiliaryImageUrls[field]) genParams[field] = auxiliaryImageUrls[field];
    }
    if (!imageMode || prompt.trim()) genParams.prompt = prompt.trim();
    if (currentQualityField && selectedQuality) {
      genParams[currentQualityField] = selectedQuality;
    }
    if (imageMode && showEffectBtn && selectedEffect) genParams.name = selectedEffect;
    return genParams;
  };

  const buildCostParams = () => {
    try {
      return buildGenerationParams();
    } catch {
      return null; // inputs still incomplete
    }
  };
  const handleGenerate = async () => {
    if (generating) return;
    if (mediaUploading) {
      toast.error(copy.errors.waitForCurrentUpload, {
        id: "image-validation",
        toasterId: "image-studio",
      });
      return;
    }

    const failValidation = (msg, focusPrompt = false) => {
      setValidationError(msg);
      toast.error(msg, { id: "image-validation", toasterId: "image-studio" });
      if (focusPrompt) textareaRef.current?.focus();
    };

    const effectiveAuxiliary = {
      ...auxiliaryImageUrls,
      ...(swapImageUrl && selectedVariant?.model?.swapField
        ? { [selectedVariant.model.swapField]: swapImageUrl }
        : {}),
    };
    if (!imageMode) {
      const imageCapability = getModelMediaCapabilities(selectedVariant?.model).image;
      if (uploadedImageUrls.length > 0 && imageCapability.maxItems === 0) {
        failValidation(copy.errors.noImageReferenceSupport.replace("{name}", selectedModelDisplayName));
        return;
      }
      if (!prompt.trim()) {
        failValidation(copy.errors.enterPromptFirst, true);
        return;
      }
    }

    const contractError = getImageInputValidationError(selectedVariant?.model, currentMode, {
      prompt,
      primaryImageUrls: uploadedImageUrls,
      auxiliaryImageUrls: effectiveAuxiliary,
      parameterValues: modelParameterValues,
    });
    if (contractError) {
      failValidation(contractError, contractError.toLowerCase().includes("prompt"));
      return;
    }

    if (
      (selectedModelId === "kling-4.0-text-to-image" || selectedModelId === "kling-4.0-image-edit") &&
      selectedVariant?.model?.inputs?.count
    ) {
      const modeValue = modelParameterValues.mode || "default";
      const countValue = Number(modelParameterValues.count ?? 1);
      if (modeValue === "series" && (countValue < 2 || countValue > 10)) {
        failValidation("Series mode requires 2 to 10 images.");
        return;
      }
      if (modeValue === "default" && (countValue < 1 || countValue > 9)) {
        failValidation("Default mode supports 1 to 9 images.");
        return;
      }
    }

    if (
      (selectedModelId === "kling-4.0-image-edit" || selectedModelId === "kling-4.0-image-set") &&
      uploadedImageUrls.length + (Array.isArray(modelParameterValues.elements) ? modelParameterValues.elements.length : 0) > 10
    ) {
      failValidation("Reference images plus elements cannot exceed 10.");
      return;
    }

    setValidationError(null);
    onGenerationStart?.();
    setGenerating(true);
    setWorkspaceView("history");
    setShowModelExamples(false);

    // Saved as soon as the job is accepted, before the first status check.
    const trackPending = async (generate, genParams) => {
      if (historyItems) return generate(apiKey, genParams);
      let requestId;
      try {
        const res = await generate(apiKey, {
          ...genParams,
          onRequestId: (id) => {
            requestId = id;
            savePendingGeneration(PENDING_KEY, {
              requestId: id,
              entry: { prompt: prompt.trim(), model: selectedModelId, aspect_ratio: selectedAr },
            });
          },
        });
        if (requestId && !res?.url) removePendingGenerations(PENDING_KEY, [requestId]);
        return res;
      } catch (error) {
        if (requestId && isGenerationFinished(error)) {
          removePendingGenerations(PENDING_KEY, [requestId]);
        }
        throw error;
      }
    };

    try {
      const results = await Promise.all(
        Array.from({ length: batchSize }).map(async () => {
          return await trackPending(imageMode ? generateI2I : generateImage, buildGenerationParams());
        }),
      );

      results.forEach((res) => {
        const outputUrls = Array.isArray(res?.outputs) && res.outputs.length > 0
          ? res.outputs.filter(Boolean)
          : res?.url
            ? [res.url]
            : [];
        const baseId = res?.id || Math.random().toString(36).substring(7);
        outputUrls.forEach((outputUrl, outputIndex) => {
          const entry = {
            id: outputUrls.length > 1 ? `${baseId}-${outputIndex + 1}` : baseId,
            requestId: res.request_id,
            url: outputUrl,
            prompt: prompt.trim(),
            model: selectedModelId,
            ...(currentAspectRatios.length > 0 && selectedAr ? { aspect_ratio: selectedAr } : {}),
            timestamp: new Date().toISOString(),
          };
          addToHistory(entry);
          onGenerationComplete?.({
            url: outputUrl,
            model: selectedModelId,
            prompt: prompt.trim(),
            type: "image",
          });
        });
      });
    } catch (e) {
      console.error("[ImageStudio] Generation failed:", e);
      const errMsg = formatErrorMessage(e, copy.errors.generationFailed);
      if (onGenerationError) onGenerationError(errMsg);
      else toast.error(errMsg, { toasterId: "image-studio" });
    } finally {
      setGenerating(false);
      onGenerationEnd?.();
    }
  };

  const placeholderText =
    uploadedImageUrls.length > 1
      ? copy.promptBar.placeholderMultiImage.replace("{count}", uploadedImageUrls.length)
      : imageMode
        ? copy.promptBar.placeholderI2I
        : copy.promptBar.placeholderT2I;

  const toggleDropdown = (type) => (e) => {
    e.stopPropagation();
    setDropdownOpen((prev) => (prev === type ? null : type));
  };

  const mergedUploadedImages = useMemo(() => {
    const seen = new Set();
    const list = [];
    for (const item of [...uploadHistory, ...libraryImages]) {
      if (item?.url && !seen.has(item.url)) {
        seen.add(item.url);
        list.push(item);
      }
    }
    return list;
  }, [uploadHistory, libraryImages]);

  const hasAuxiliaryUploadUrls = auxiliaryInputs.some(({ field }) => Boolean(auxiliaryImageUrls[field]));
  const hasReferenceMedia = Boolean(
    (referenceVariant && primaryImageAllowed) ||
      (primaryImageAllowed && uploadedImageUrls.length > 0) ||
      swapFieldEnabled ||
      auxiliaryInputs.length > 0,
  );

  // ── Render ───────────────────────────────────────────────────────────────
  return (
    <div className="video-studio-workspace relative flex h-full min-h-0 w-full flex-col overflow-x-hidden overflow-y-auto custom-scrollbar bg-[#09090a] text-white xl:flex-row xl:overflow-hidden light:!bg-slate-50 light:!text-zinc-900">
      {/* ── CENTRAL GALLERY AREA ── */}
      <main className={`${history.length > 0 ? "order-1 min-h-0" : "order-2 min-h-full"} min-w-0 w-full flex-none overflow-y-auto custom-scrollbar bg-[#09090a] xl:order-2 xl:min-h-0 xl:w-auto xl:flex-1 light:!bg-slate-50`}>
        <div className="mx-auto flex min-h-full w-full max-w-[1600px] flex-col p-4">
          <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <nav
              className="flex w-fit max-w-full items-center gap-1 overflow-x-auto rounded-lg border border-white/[0.08] bg-[#101011] p-1 light:!border-zinc-200 light:!bg-zinc-100"
              role="tablist"
              aria-label={copy.workspace.tabs}
            >
              {[
                {
                  id: "history",
                  label: copy.workspace.history,
                  icon: <FiClock aria-hidden="true" />,
                  count: history.length,
                },
                {
                  id: "library",
                  label: copy.workspace.library,
                  icon: <FiFolder aria-hidden="true" />,
                  count: exampleCards.length,
                },
                {
                  id: "how",
                  label: copy.workspace.howItWorks,
                  icon: <FiInfo aria-hidden="true" />,
                },
              ].map((tab) => {
                const isActive = workspaceView === tab.id;
                return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => {
                    setWorkspaceView(tab.id);
                    setShowModelExamples(false);
                  }}
                  className={`inline-flex h-7 shrink-0 items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition ${
                    isActive
                      ? "bg-[#edff52] text-black"
                      : "text-white/60 hover:text-white light:!text-zinc-600 light:hover:!text-zinc-900"
                  }`}
                >
                  {tab.icon}
                  <span>{tab.label}</span>
                  {tab.count !== undefined && (
                    <span
                      className={`rounded-md px-1.5 py-0.5 text-[10px] ${
                        isActive
                          ? "bg-black/15 text-black"
                          : "bg-white/10 text-white/70 light:!bg-zinc-200 light:!text-zinc-700"
                      }`}
                    >
                      {tab.count}
                    </span>
                  )}
                </button>
                );
              })}
            </nav>
          </header>

          {workspaceView === "history" && (!showModelExamples || history.length > 0 || generating) && (history.length > 0 || generating) && (
            <section className="mb-4" aria-labelledby="image-history-title">
              <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h1 id="image-history-title" className="text-xl font-medium tracking-tight">
                    {copy.workspace.historyTitle}
                  </h1>
                  <p className="mt-1 text-xs leading-5 text-white/50">
                    {copy.workspace.historyDescription}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-white/45">
                    {copy.workspace.resultCount.replace("{count}", String(visibleImages.length))}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setHistoryLayout((layout) => (layout === "grid" ? "list" : "grid"))
                    }
                    className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 text-white/55 transition hover:border-white/25 hover:text-white"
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
              </div>
              <div className="flex flex-col gap-2">
                <label className="relative block w-full sm:max-w-sm">
                  <FiSearch
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-white/35"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={historyQuery}
                    onChange={(event) => setHistoryQuery(event.target.value)}
                    placeholder={copy.workspace.searchImages}
                    aria-label={copy.workspace.searchImages}
                    className="h-9 w-full rounded-lg border border-white/10 bg-[#111112] pl-9 pr-3 text-xs text-white outline-none placeholder:text-white/35 focus:border-[#edff52]/60 light:!border-zinc-200 light:!bg-white light:!text-zinc-900 light:placeholder:!text-zinc-400"
                  />
                </label>
                <div className="flex gap-1.5 overflow-x-auto pb-1" aria-label={copy.workspace.history}>
                  {[
                    ["all", copy.workspace.allStatuses],
                    ["completed", copy.workspace.completedStatus],
                    ["processing", copy.workspace.processingStatus],
                    ["failed", copy.workspace.failedStatus],
                  ].map(([value, label]) => (
                    <button
                      key={value}
                      type="button"
                      aria-pressed={historyStatusFilter === value}
                      onClick={() => setHistoryStatusFilter(value)}
                      className={`shrink-0 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                        historyStatusFilter === value
                          ? "border-[#edff52] bg-[#edff52] text-black"
                          : "border-white/10 text-white/55 hover:text-white"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </section>
          )}

          {workspaceView === "library" && featuredExample && (
            <section
              className="mb-5 grid overflow-hidden rounded-xl border border-white/[0.08] bg-[#111112] light:!border-zinc-200 light:!bg-white lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]"
              aria-labelledby="image-library-featured-model-title"
            >
              <div className="flex min-w-0 flex-col justify-center p-5 sm:p-7">
                <span className="mb-3 w-fit rounded border border-white/10 px-2 py-1 text-[10px] font-medium text-white/50 light:!border-zinc-200 light:!text-zinc-500">
                  {copy.workspace.featuredExample}
                </span>
                <h1
                  id="image-library-featured-model-title"
                  className="max-w-xl text-3xl font-semibold uppercase leading-[1.02] tracking-tight sm:text-5xl"
                >
                  {featuredExample.name}
                </h1>
                <p className="mt-3 max-w-xl text-sm leading-6 text-white/55 light:!text-zinc-600">
                  {featuredExample.model.description || copy.workspace.featuredDescription}
                </p>
                <div className="mt-5 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => handleSelectProviderModel(featuredExample)}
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
                {renderImageExamplePreview(
                  featuredExample,
                  "absolute inset-0 h-full w-full object-cover",
                  true,
                )}
                <span className="absolute left-3 top-3 rounded bg-black/60 px-2 py-1 text-[10px] text-white backdrop-blur-sm light:!text-white">
                  {featuredExample.family.provider_name || featuredExample.family.provider || "OpenGen"}
                </span>
              </div>
            </section>
          )}

          {workspaceView === "library" && (
            <section className="mb-5" aria-labelledby="image-library-models-title">
              <div className="mb-2.5 flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h2
                    id="image-library-models-title"
                    className="text-2xl font-semibold uppercase tracking-tight"
                  >
                    {copy.workspace.moreLikeThis}
                  </h2>
                  <p className="mt-1 text-xs leading-5 text-white/50 light:!text-zinc-600">
                    {copy.workspace.providerModelsDescription.replace(
                      "{provider}",
                      selectedFamily.provider_name || selectedFamily.provider || "Muapi",
                    )}
                  </p>
                </div>
                <span className="text-xs text-white/40 light:!text-zinc-500">
                  {copy.workspace.modelCount.replace("{count}", String(exampleCards.length))}
                </span>
              </div>
              <div className="columns-2 gap-2.5 md:columns-3 xl:columns-4">
                {exampleCards.map((example, index) => {
                  const isSelected = example.modelId === selectedModelId;
                  return (
                    <button
                      key={example.key}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => handleSelectProviderModel(example)}
                      className={`group relative isolate mb-2.5 inline-block w-full break-inside-avoid overflow-hidden rounded-xl border bg-[#111112] text-left transition [contain:paint] light:!bg-white ${
                        isSelected
                          ? "border-[#edff52] ring-1 ring-[#edff52]/40 light:!border-[#718400] light:!ring-[#718400]/30"
                          : "border-white/[0.08] hover:border-white/20 light:!border-zinc-200 light:hover:!border-zinc-300"
                      }`}
                    >
                      <span
                        className={`relative isolate block overflow-hidden bg-black/30 [contain:paint] light:!bg-zinc-100 ${
                          index % 5 === 0
                            ? "aspect-[4/5]"
                            : index % 5 === 1
                              ? "aspect-[5/4]"
                              : "aspect-square"
                        }`}
                      >
                        {renderImageExamplePreview(
                          example,
                          "absolute inset-0 h-full w-full object-cover",
                        )}
                        <span className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/5 to-transparent opacity-80 transition group-hover:opacity-100" />
                        <span className="video-model-preview-caption absolute inset-x-0 bottom-0 block truncate px-3 pb-3 pt-8 text-xs font-medium text-white light:[&.video-model-preview-caption]:!text-white">
                          {example.name}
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
          )}

          {workspaceView === "history" && showModelExamples && history.length === 0 && !generating ? (
            <div className="flex flex-col gap-7 pb-6">
              {featuredExample && (
                <section
                  className="grid overflow-hidden rounded-xl border border-white/[0.08] bg-[#111112] light:!border-zinc-200 light:!bg-white lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]"
                  aria-labelledby="image-featured-example-title"
                >
                  <div className="flex min-w-0 flex-col justify-center p-5 sm:p-7">
                    <span className="mb-3 w-fit rounded border border-white/10 px-2 py-1 text-[10px] font-medium text-white/50 light:!border-zinc-200 light:!text-zinc-500">
                      {copy.workspace.featuredExample}
                    </span>
                    <h1
                      id="image-featured-example-title"
                      className="max-w-xl text-3xl font-semibold uppercase leading-[1.02] tracking-tight sm:text-5xl"
                    >
                      {featuredExample.name}
                    </h1>
                    <p className="mt-3 max-w-xl text-sm leading-6 text-white/55 light:!text-zinc-600">
                      {featuredExample.model.description || copy.workspace.featuredDescription}
                    </p>
                    <div className="mt-5 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => handleLoadImageExample(featuredExample)}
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
                    {renderImageExamplePreview(
                      featuredExample,
                      "absolute inset-0 h-full w-full object-cover",
                      true,
                    )}
                    <span className="absolute left-3 top-3 rounded bg-black/60 px-2 py-1 text-[10px] text-white backdrop-blur-sm">
                      {featuredExample.family.provider_name ||
                        featuredExample.family.provider ||
                        "OpenGen"}
                    </span>
                  </div>
                </section>
              )}

              {relatedExamples.length > 0 && (
                <section aria-labelledby="image-more-examples-title">
                  <div className="mb-3 flex items-end justify-between gap-3">
                    <div>
                      <h2
                        id="image-more-examples-title"
                        className="text-2xl font-semibold uppercase tracking-tight"
                      >
                        {copy.workspace.moreLikeThis}
                      </h2>
                    </div>
                    <span className="text-xs text-white/40 light:!text-zinc-500">
                      {relatedExamples.length} {copy.workspace.examples}
                    </span>
                  </div>
                  <div className="columns-2 gap-2.5 md:columns-3 xl:columns-4">
                    {relatedExamples.map((example, index) => (
                      <button
                        key={example.key}
                        type="button"
                        onClick={() => handleLoadImageExample(example)}
                        className="group relative isolate mb-2.5 inline-block w-full break-inside-avoid overflow-hidden rounded-xl border border-white/[0.08] bg-[#111112] text-left transition [contain:paint] hover:border-white/20 light:!border-zinc-200 light:!bg-white light:hover:!border-zinc-300"
                      >
                        <span
                          className={`relative isolate block overflow-hidden bg-black/30 [contain:paint] light:!bg-zinc-100 ${
                            index % 5 === 0
                              ? "aspect-[4/5]"
                              : index % 5 === 1
                                ? "aspect-[5/4]"
                                : "aspect-square"
                          }`}
                        >
                          {renderImageExamplePreview(
                            example,
                            "absolute inset-0 h-full w-full object-cover",
                          )}
                          <span className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/5 to-transparent opacity-80 transition group-hover:opacity-100" />
                          <span className="video-model-preview-caption absolute inset-x-0 bottom-0 block truncate px-3 pb-3 pt-8 text-xs font-medium text-white light:[&.video-model-preview-caption]:!text-white">
                            {example.name}
                          </span>
                        </span>
                      </button>
                    ))}
                  </div>
                </section>
              )}
            </div>
          ) : workspaceView === "how" ? (
            <section className="animate-fade-in-up" aria-labelledby="image-studio-how-title">
              <p className="mb-2 text-xs font-medium uppercase tracking-wide text-[#edff52]">
                {copy.workspace.howItWorks}
              </p>
              <h2 id="image-studio-how-title" className="text-xl font-medium tracking-tight">
                {copy.workspace.howTitle}
              </h2>
              <p className="mt-1.5 max-w-2xl text-sm leading-5 text-white/50">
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
                    <p className="mt-1.5 text-xs leading-5 text-white/50">{step.description}</p>
                  </article>
                ))}
              </div>
            </section>
          ) : workspaceView === "library" && visibleImages.length === 0 ? null : (visibleImages.length > 0 || (workspaceView === "history" && generating && (historyStatusFilter === "all" || historyStatusFilter === "processing"))) ? (
            <>
              {workspaceView === "library" && (
                <section
                  className="mb-3 flex flex-wrap items-end justify-between gap-3"
                  aria-labelledby="image-saved-library-title"
                >
                  <div>
                    <h2
                      id="image-saved-library-title"
                      className="text-lg font-medium tracking-tight"
                    >
                      {copy.workspace.libraryTitle}
                    </h2>
                    <p className="mt-1 text-xs leading-5 text-white/50 light:!text-zinc-600">
                      {copy.workspace.libraryDescription}
                    </p>
                  </div>
                  <span className="text-xs text-white/45 light:!text-zinc-500">
                    {copy.workspace.resultCount.replace("{count}", String(visibleImages.length))}
                  </span>
                </section>
              )}
              <div
                className={`grid w-full grid-cols-1 gap-3 animate-fade-in-up ${
                  workspaceView === "library" || historyLayout === "grid"
                    ? "md:grid-cols-2 2xl:grid-cols-3"
                    : ""
                }`}
              >
                {workspaceView === "history" &&
                  generating &&
                  (historyStatusFilter === "all" || historyStatusFilter === "processing") &&
                  Array.from({ length: Math.max(1, batchSize) }).map((_, slotIdx) => (
                    <div
                      key={`generating-${slotIdx}`}
                      role="status"
                      aria-live="polite"
                      className={`flex flex-col overflow-hidden rounded-xl border border-[#edff52]/35 bg-[#101011] light:!border-[#718400]/35 light:!bg-white ${
                        historyLayout === "list" ? "md:flex-row" : ""
                      }`}
                    >
                      <div
                        className={`flex aspect-square w-full flex-col items-center justify-center gap-3 bg-[#0c0c0e] px-4 text-center light:!bg-zinc-50 ${
                          historyLayout === "list" ? "md:w-64 md:shrink-0" : ""
                        }`}
                      >
                        <div className="relative flex h-12 w-12 items-center justify-center">
                          <div className="absolute inset-0 animate-spin rounded-full border-2 border-white/10 border-t-[#edff52] light:!border-zinc-300 light:!border-t-[#718400]" />
                          <FiImage
                            size={18}
                            className="animate-pulse text-[#edff52] light:!text-[#718400]"
                            aria-hidden="true"
                          />
                        </div>
                        <div className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#edff52] light:!text-[#718400]">
                          {copy.promptBar.generating}
                        </div>
                      </div>
                      <div
                        className={`flex flex-1 flex-col justify-between gap-2 border-t border-white/5 bg-black/80 p-3 backdrop-blur-sm light:!border-zinc-100 light:!bg-white ${
                          historyLayout === "list" ? "md:min-w-0 md:border-l md:border-t-0" : ""
                        }`}
                      >
                        <p
                          className="text-white/70 text-xs line-clamp-3 leading-relaxed light:!text-zinc-700"
                          title={prompt}
                        >
                          {prompt.trim() || copy.gallery.noPrompt}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="whitespace-nowrap rounded-lg border border-primary/20 bg-primary/10 px-2 py-0.5 text-[10px] font-medium capitalize text-primary">
                              {selectedModelDisplayName ||
                                selectedModelId?.replace("-", " ") ||
                                copy.gallery.modelFallback}
                            </span>
                            {selectedAr && (
                              <span className="text-[10px] text-white/40 light:!text-zinc-500">
                                {selectedAr}
                              </span>
                            )}
                          </div>
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#edff52] light:!text-[#718400]">
                            <FiLoader size={11} className="animate-spin" aria-hidden="true" />
                            <span>{copy.workspace.processingStatus}</span>
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                {visibleImages.map((entry, idx) => {
                  const isSaved = savedImageIds.has(String(entry.id || entry.url));
                  const listView = workspaceView === "history" && historyLayout === "list";
                  return (
                    <div
                      key={entry.id || idx}
                      className={`group relative flex cursor-pointer flex-col overflow-hidden rounded-xl border border-white/[0.08] bg-[#101011] transition-colors hover:border-white/20 light:!border-zinc-200 light:!bg-white ${
                        listView ? "md:flex-row" : ""
                      }`}
                      onClick={() => setFullscreenUrl(entry.url)}
                    >
                      <img
                        src={entry.url}
                        alt={entry.prompt?.substring(0, 30) || copy.gallery.generatedImageAlt}
                        className={`aspect-square w-full object-cover bg-black/40 transition-opacity hover:opacity-85 ${
                          listView ? "md:w-64 md:shrink-0" : ""
                        }`}
                      />

                      {/* Overlay actions */}
                      <div className="absolute top-2 right-2 hidden md:flex flex-col gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                        <GenerationCopyButtons
                          prompt={entry.prompt}
                          imageUrl={entry.url}
                          onCopyError={onGenerationError}
                        />
                        <button
                          type="button"
                          title={copy.gallery.download}
                          onClick={(e) => {
                            e.stopPropagation();
                            downloadImage(entry.url, `muapi-${entry.id || idx}.jpg`);
                          }}
                          className="p-2 bg-black/60 backdrop-blur-md rounded-full text-white hover:bg-primary hover:text-black transition-all border border-white/10"
                        >
                          <FiDownload size={14} aria-hidden="true" />
                        </button>
                        {workspaceView !== "library" && (
                          <button
                            type="button"
                            title={copy.gallery.delete}
                            onClick={(e) => {
                              e.stopPropagation();
                              if (confirm(copy.gallery.deleteConfirm)) {
                                handleDeleteEntry(entry, idx).catch((err) => {
                                  onGenerationError?.(err.message || copy.gallery.deleteFailed);
                                });
                              }
                            }}
                            className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-black/60 text-red-300 transition hover:border-red-400/40 hover:bg-red-500 hover:text-white"
                          >
                            <FiTrash2 size={14} aria-hidden="true" />
                          </button>
                        )}
                      </div>
                      <MobileGenerationActions
                        prompt={entry.prompt}
                        imageUrl={entry.url}
                        onCopyError={onGenerationError}
                        actions={[
                          {
                            kind: "download",
                            label: copy.gallery.download,
                            onSelect: () =>
                              downloadImage(entry.url, `muapi-${entry.id || idx}.jpg`),
                          },
                          workspaceView !== "library" && {
                            kind: "delete",
                            label: copy.gallery.delete,
                            danger: true,
                            onSelect: () => {
                              if (confirm(copy.gallery.deleteConfirm)) {
                                handleDeleteEntry(entry, idx).catch((err) => {
                                  onGenerationError?.(err.message || copy.gallery.deleteFailed);
                                });
                              }
                            },
                          },
                        ]}
                      />

                      {/* Prompt & Details */}
                      <div
                        className={`flex flex-1 flex-col justify-between gap-2 border-t border-white/5 bg-black/80 p-3 backdrop-blur-sm ${
                          listView ? "md:min-w-0 md:border-l md:border-t-0" : ""
                        }`}
                      >
                        <p
                          className="text-white/70 text-xs line-clamp-3 leading-relaxed"
                          title={entry.prompt}
                        >
                          {entry.prompt || copy.gallery.noPrompt}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="whitespace-nowrap rounded-lg border border-primary/20 bg-primary/10 px-2 py-0.5 text-[10px] font-medium capitalize text-primary">
                              {entry.model?.replace("-", " ") || copy.gallery.modelFallback}
                            </span>
                            {entry.aspect_ratio && (
                              <span className="text-[10px] text-white/40">{entry.aspect_ratio}</span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation();
                              toggleSavedImage(entry);
                            }}
                            title={
                              isSaved
                                ? copy.workspace.removeFromLibrary
                                : copy.workspace.saveToLibrary
                            }
                            aria-label={
                              isSaved
                                ? copy.workspace.removeFromLibrary
                                : copy.workspace.saveToLibrary
                            }
                            className={`inline-flex h-7 items-center gap-1.5 rounded-lg border px-2 text-[11px] transition ${
                              isSaved
                                ? "border-[#edff52]/30 bg-[#edff52]/[0.08] text-[#edff52]"
                                : "border-white/10 text-white/55 hover:border-white/20 hover:text-white"
                            }`}
                          >
                            {isSaved ? (
                              <FiCheck aria-hidden="true" />
                            ) : (
                              <FiBookmark aria-hidden="true" />
                            )}
                            {isSaved ? copy.workspace.saved : copy.workspace.save}
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            <div className="flex min-h-[200px] flex-col items-center justify-center rounded-xl border border-dashed border-white/10 bg-[#101011] px-5 py-7 text-center animate-fade-in-up light:!border-zinc-200 light:!bg-white">
              <span className="mb-3 flex h-9 w-9 items-center justify-center rounded-lg bg-white/[0.05] text-[#edff52]">
                {sourceImages.length > 0 ? (
                  <FiSearch size={17} aria-hidden="true" />
                ) : workspaceView === "library" ? (
                  <FiFolder size={17} aria-hidden="true" />
                ) : (
                  <FiClock size={17} aria-hidden="true" />
                )}
              </span>
              <h2 className="text-sm font-medium">
                {sourceImages.length > 0
                  ? copy.workspace.noHistoryMatches
                  : workspaceView === "library"
                    ? copy.workspace.libraryEmptyTitle
                    : copy.workspace.historyEmptyTitle}
              </h2>
              <p className="mt-1.5 max-w-md text-xs leading-5 text-white/45">
                {sourceImages.length > 0
                  ? copy.workspace.noHistoryMatchesDescription
                  : workspaceView === "library"
                    ? copy.workspace.libraryEmptyDescription
                    : copy.workspace.historyEmptyDescription}
              </p>
              {sourceImages.length > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    setHistoryQuery("");
                    setHistoryStatusFilter("all");
                  }}
                  className="mt-3 rounded-lg border border-white/10 px-3 py-2 text-xs font-medium text-white/65 transition hover:border-white/25 hover:text-white"
                >
                  {copy.workspace.clearFilters}
                </button>
              ) : workspaceView === "history" ? (
                <button
                  type="button"
                  onClick={() => textareaRef.current?.focus()}
                  className="mt-3 rounded-lg bg-[#edff52] px-3.5 py-2 text-xs font-medium text-black transition hover:brightness-95"
                >
                  {copy.workspace.startCreating}
                </button>
              ) : null}
            </div>
          )}
        </div>
      </main>

      {/* ── LEFT SIDEBAR CONTROLS ── */}
      <aside className={`${history.length > 0 ? "order-2 h-auto" : "order-1 h-full"} relative flex min-h-0 max-h-none w-full shrink-0 flex-col border-b border-white/[0.08] bg-[#101011] xl:order-1 xl:h-full xl:w-[clamp(350px,22vw,425px)] xl:border-b-0 xl:border-r light:!border-zinc-200 light:!bg-white`}>
        <nav
          className="scrollbar-none flex h-12 min-w-0 shrink-0 items-stretch gap-3 overflow-x-auto border-b border-white/[0.08] px-3 sm:gap-4 sm:px-4 light:!border-zinc-200"
          aria-label={copy.workspace.creatorModes}
        >
          <button
            type="button"
            aria-pressed="true"
            onClick={() => {
              setDropdownOpen(null);
              setShowModelExamples(history.length === 0);
              setWorkspaceView("history");
            }}
            className="relative shrink-0 whitespace-nowrap text-xs font-medium text-[#edff52] transition-colors light:!text-[#718400]"
          >
            {copy.workspace.aiModels}
            <span className="absolute inset-x-0 bottom-0 h-0.5 bg-[#edff52] light:!bg-[#718400]" />
          </button>
          {onNavigateTab && (
            <>
              <button
                type="button"
                aria-pressed="false"
                onClick={() => onNavigateTab("styles")}
                className="relative shrink-0 whitespace-nowrap text-xs font-medium text-white/55 transition-colors hover:text-white light:!text-zinc-500 light:hover:!text-zinc-900"
              >
                {copy.workspace.styles || (locale === "zh" ? "风格" : "Styles")}
              </button>
              <button
                type="button"
                aria-pressed="false"
                onClick={() => onNavigateTab("image-effects")}
                className="relative shrink-0 whitespace-nowrap text-xs font-medium text-white/55 transition-colors hover:text-white light:!text-zinc-500 light:hover:!text-zinc-900"
              >
                {copy.workspace.effects}
              </button>
              <button
                type="button"
                aria-pressed="false"
                onClick={() => onNavigateTab("layers")}
                className="relative shrink-0 whitespace-nowrap text-xs font-medium text-white/55 transition-colors hover:text-white light:!text-zinc-500 light:hover:!text-zinc-900"
              >
                {copy.workspace.layers}
              </button>
              <button
                type="button"
                aria-pressed="false"
                onClick={() => onNavigateTab("cinema")}
                className="relative shrink-0 whitespace-nowrap text-xs font-medium text-white/55 transition-colors hover:text-white light:!text-zinc-500 light:hover:!text-zinc-900"
              >
                {copy.workspace.cinema || "Cinema Studio"}
              </button>
              <button
                type="button"
                aria-pressed="false"
                onClick={() => onNavigateTab("ai-influencer")}
                className="relative shrink-0 whitespace-nowrap text-xs font-medium text-white/55 transition-colors hover:text-white light:!text-zinc-500 light:hover:!text-zinc-900"
              >
                {copy.workspace.aiInfluencer || "AI Influencer"}
              </button>
            </>
          )}
        </nav>

        <div className="min-h-0 min-w-0 flex-1 space-y-4 overflow-x-hidden overflow-y-auto custom-scrollbar p-4">
          {/* Model card */}
          <section className="space-y-2" aria-label={copy.popovers.model}>
            <h3 className="text-xs font-medium text-white/55">{copy.popovers.model}</h3>
            <div className="space-y-3 rounded-lg border border-white/[0.08] bg-[#0d0d0e] p-2 light:!border-zinc-200 light:!bg-zinc-50">
              <div ref={dropdownRef} className="relative w-full space-y-3">
                <button
                  type="button"
                  onClick={toggleDropdown("model")}
                  aria-haspopup="dialog"
                  aria-expanded={dropdownOpen === "model"}
                  className={`group/model relative block h-[136px] w-full overflow-hidden rounded-lg border text-left transition-colors ${
                    dropdownOpen === "model"
                      ? "border-[#edff52]/50 light:!border-[#718400]/45"
                      : "border-white/10 hover:border-white/25 light:!border-zinc-200 light:hover:!border-zinc-300"
                  }`}
                >
                  {selectedModelPreviewCard?.previewUrl ? (
                    renderImageExamplePreview(
                      selectedModelPreviewCard,
                      "absolute inset-0 h-full w-full object-cover",
                    )
                  ) : (
                    <span className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-[#edff52]/10 via-[#151516] to-[#050505] text-[#edff52] light:from-[#edff52]/25 light:via-zinc-100 light:to-white">
                      <FiImage size={28} aria-hidden="true" />
                    </span>
                  )}
                  <span className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-black/10" />
                  <span className="video-model-card-overlay absolute left-3 top-3 rounded border border-white/15 bg-black/45 px-2 py-1 text-[10px] text-white/80 backdrop-blur-sm">
                    {selectedFamily.provider_name || selectedFamily.provider || "OpenGen"}
                  </span>
                  <span className="video-model-card-overlay absolute right-3 top-3 inline-flex items-center gap-1.5 rounded-lg bg-black/60 px-2.5 py-1.5 text-[11px] font-medium text-white backdrop-blur-sm">
                    {copy.workspace.changeModel}
                    <FiArrowDown className="-rotate-90" aria-hidden="true" />
                  </span>
                  <span className="video-model-card-overlay absolute inset-x-3 bottom-3 truncate text-left text-sm font-medium text-white">
                    {selectedModelDisplayName}
                  </span>
                </button>

                {supportsModeSwitch && (
                  <VideoOptionControl
                    label={copy.popovers.mode}
                    field={{
                      key: "mode",
                      value: currentMode,
                      options: [
                        {
                          value: "t2i",
                          label: copy.modelControls.modes.t2i,
                          description: copy.modelControls.modeDescriptions.t2i,
                        },
                        {
                          value: "i2i",
                          label: copy.modelControls.modes.i2i,
                          description: copy.modelControls.modeDescriptions.i2i,
                        },
                      ],
                    }}
                    open={dropdownOpen === "mode"}
                    onToggle={toggleDropdown("mode")}
                    onSelect={(option) => {
                      handleModeSwitch(option.value);
                      setDropdownOpen(null);
                    }}
                    copy={copy.modelControls}
                  />
                )}
              </div>
            </div>
          </section>

          <div className="flex flex-col gap-3">
            {/* Prompt textarea */}
            <div className="flex flex-col gap-1.5">
              <label htmlFor={promptControlId} className="text-xs font-medium text-white/65">
                {copy.workspace.promptLabel}
                {promptRequired ? <span className="ml-1 text-[#edff52]">*</span> : null}
              </label>
              <PromptTextarea
                id={promptControlId}
                ref={textareaRef}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder={placeholderText}
                rows={4}
                className={`!min-h-[112px] !max-h-56 !resize-y !rounded-lg !border !border-solid !px-3 !py-2.5 !text-xs !leading-5 placeholder:!text-white/35 focus:!border-[#edff52]/60 light:!text-zinc-900 light:placeholder:!text-zinc-400 ${
                  validationError && !imageMode && !prompt.trim()
                    ? "!border-red-400/70 !bg-red-500/[0.06] light:!border-red-500 light:!bg-red-50"
                    : "!border-white/10 !bg-[#0d0d0e] light:!border-zinc-200 light:!bg-zinc-50"
                }`}
              />
            </div>

            {/* Reference Media */}
            {hasReferenceMedia && (
              <section className="flex flex-col gap-3" aria-label={copy.workspace.referenceMedia}>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-medium text-white/55">
                    {copy.workspace.referenceMedia}
                  </h3>
                </div>

                {((primaryImageAllowed && uploadedImageUrls.length > 0) || swapImageUrl || hasAuxiliaryUploadUrls) && (
                  <div className="flex flex-col gap-2">
                    <h4 className="text-[11px] font-medium text-white/45">
                      {copy.workspace.uploadedMedia}
                    </h4>
                    <div className="grid grid-cols-[repeat(auto-fit,minmax(136px,1fr))] items-start gap-2.5">
                      {primaryImageAllowed && uploadedImageUrls.map((url, idx) => (
                        <ReferencePreview
                          key={`${url}-${idx}`}
                          url={url}
                          index={idx}
                          onRemove={removeUploadedImageAt}
                          label={
                            uploadedImageUrls.length > 1
                              ? `${copy.media.image} · ${idx + 1}`
                              : copy.media.image
                          }
                          copy={copy}
                        />
                      ))}
                      {swapImageUrl && (
                        <ReferencePreview
                          url={swapImageUrl}
                          index={0}
                          onRemove={() => setSwapImageUrl(null)}
                          label={copy.media.swapFace}
                          copy={copy}
                        />
                      )}
                      {auxiliaryInputs.map(({ field, label }) =>
                        auxiliaryImageUrls[field] ? (
                          <ReferencePreview
                            key={field}
                            url={auxiliaryImageUrls[field]}
                            index={0}
                            onRemove={() =>
                              setAuxiliaryImageUrls((prev) => ({ ...prev, [field]: "" }))
                            }
                            label={label}
                            copy={copy}
                          />
                        ) : null,
                      )}
                    </div>
                    <UploadedMediaDropdown
                      label={locale === "zh" ? "已上传图片" : "Uploaded images"}
                      type="image"
                      items={mergedUploadedImages}
                      isSelected={(item) =>
                        (primaryImageAllowed && uploadedImageUrls.includes(item.url)) ||
                        swapImageUrl === item.url ||
                        auxiliaryInputs.some(({ field }) => auxiliaryImageUrls[field] === item.url)
                      }
                      onSelect={(item) => {
                        if (
                          primaryImageAllowed &&
                          referenceVariant &&
                          uploadedImageUrls.length < referenceImageLimit
                        ) {
                          handleUploadSelect({ urls: [item.url], append: true });
                        } else if (swapFieldEnabled && !swapImageUrl) {
                          setSwapImageUrl(item.url);
                        } else {
                          const openAux = auxiliaryInputs.find(
                            ({ field }) => !auxiliaryImageUrls[field],
                          );
                          if (openAux) {
                            setAuxiliaryImageUrls((prev) => ({
                              ...prev,
                              [openAux.field]: item.url,
                            }));
                          }
                        }
                      }}
                      onDelete={(item) => {
                        deleteMedia("images", item.url);
                        setUploadHistory((prev) =>
                          prev.filter((h) => h.url !== item.url),
                        );
                      }}
                      deleteTitle={copy.uploadButton.removeFromHistory || "Remove"}
                      defaultName={copy.media.image || "Image"}
                      closeOnSelect={referenceImageLimit <= 1}
                    />
                  </div>
                )}

                {((primaryImageAllowed && referenceVariant && uploadedImageUrls.length < referenceImageLimit) ||
                  (swapFieldEnabled && !swapImageUrl) ||
                  auxiliaryInputs.some(({ field }) => !auxiliaryImageUrls[field])) && (
                  <div className="flex flex-col gap-2">
                    <h4 className="text-[11px] font-medium text-white/45">
                      {copy.workspace.addMedia}
                    </h4>
                    <div className="grid grid-cols-[repeat(auto-fit,minmax(136px,1fr))] items-start gap-2.5">
                      {primaryImageAllowed && referenceVariant && uploadedImageUrls.length < referenceImageLimit && (
                        <ReferenceUploadButton
                          inputRef={imageFileInputRef}
                          multiple={referenceImageLimit - uploadedImageUrls.length > 1}
                          onFiles={uploadReferenceFiles}
                          title={
                            referenceImageLimit > 1
                              ? copy.upload.uploadUpToReferenceImages.replace(
                                  "{count}",
                                  String(referenceImageLimit),
                                )
                              : copy.upload.uploadReference
                          }
                          uploading={imageUploading}
                          progress={imageProgress}
                          label={
                            referenceImageLimit > 1
                              ? `${copy.media.image} (${uploadedImageUrls.length}/${referenceImageLimit})`
                              : copy.media.image
                          }
                          required={imageInputContract.primaryImageRequired}
                          copy={copy}
                        />
                      )}
                      {swapFieldEnabled && !swapImageUrl && (
                        <ReferenceUploadButton
                          inputRef={swapFileInputRef}
                          multiple={false}
                          onFiles={uploadSwapFaceFiles}
                          title={copy.upload.uploadSwapFace}
                          uploading={swapUploading}
                          progress={swapProgress}
                          label={copy.promptBar.swapFaceLabel}
                          required
                          copy={copy}
                        />
                      )}
                      {auxiliaryInputs.map(({ field, label, required }) =>
                        !auxiliaryImageUrls[field] ? (
                          <ReferenceUploadButton
                            key={field}
                            multiple={false}
                            onFiles={(files) => uploadAuxiliaryFiles(field, files)}
                            title={label}
                            uploading={auxUploadingField === field}
                            progress={auxUploadingField === field ? auxProgress : 0}
                            label={label}
                            required={required}
                            copy={copy}
                          />
                        ) : null,
                      )}
                    </div>
                    <UploadedMediaDropdown
                      label={locale === "zh" ? "已上传图片" : "Uploaded images"}
                      type="image"
                      items={mergedUploadedImages}
                      isSelected={(item) =>
                        (primaryImageAllowed && uploadedImageUrls.includes(item.url)) ||
                        swapImageUrl === item.url ||
                        auxiliaryInputs.some(({ field }) => auxiliaryImageUrls[field] === item.url)
                      }
                      onSelect={(item) => {
                        if (
                          primaryImageAllowed &&
                          referenceVariant &&
                          uploadedImageUrls.length < referenceImageLimit
                        ) {
                          handleUploadSelect({ urls: [item.url], append: true });
                        } else if (swapFieldEnabled && !swapImageUrl) {
                          setSwapImageUrl(item.url);
                        } else {
                          const openAux = auxiliaryInputs.find(
                            ({ field }) => !auxiliaryImageUrls[field],
                          );
                          if (openAux) {
                            setAuxiliaryImageUrls((prev) => ({
                              ...prev,
                              [openAux.field]: item.url,
                            }));
                          }
                        }
                      }}
                      onDelete={(item) => {
                        deleteMedia("images", item.url);
                        setUploadHistory((prev) =>
                          prev.filter((h) => h.url !== item.url),
                        );
                      }}
                      deleteTitle={copy.uploadButton.removeFromHistory || "Remove"}
                      defaultName={copy.media.image || "Image"}
                      closeOnSelect={referenceImageLimit <= 1}
                    />
                  </div>
                )}
              </section>
            )}

            {/* Model parameters & settings */}
            <section ref={parameterDropdownRef} className="flex flex-col gap-3">
              <ModelParameterControls
                inline
                inputs={primarySupplementalInputs}
                values={modelParameterValues}
                onChange={(key, value) =>
                  setModelParameterValues((values) => {
                    const next = { ...values, [key]: value };
                    if (
                      key === "mode" &&
                      selectedVariant?.model?.inputs?.count
                    ) {
                      const countValue = Number(next.count ?? 1);
                      if (value === "series" && countValue < 2) next.count = 2;
                      if (value === "default" && countValue > 9) next.count = 9;
                    }
                    return next;
                  })
                }
              />

              {currentAspectRatios.length > 0 && (
                <VideoOptionControl
                  label={copy.popovers.aspectRatio}
                  field={{
                    key: "aspect_ratio",
                    value: selectedAr,
                    options: currentAspectRatios.map((value) => ({
                      value,
                      label: String(value),
                    })),
                  }}
                  open={dropdownOpen === "ar"}
                  onToggle={toggleDropdown("ar")}
                  onSelect={(option) => {
                    setSelectedAr(option.value);
                    setDropdownOpen(null);
                  }}
                  copy={copy.modelControls}
                />
              )}

              {showQualityBtn && (
                <VideoOptionControl
                  label={copy.popovers.resolution}
                  field={{
                    key: "resolution",
                    value: selectedQuality || currentResolutions[0],
                    options: currentResolutions.map((value) => ({
                      value,
                      label: String(value),
                    })),
                  }}
                  open={dropdownOpen === "quality"}
                  onToggle={toggleDropdown("quality")}
                  onSelect={(option) => {
                    setSelectedQuality(option.value);
                    setDropdownOpen(null);
                  }}
                  copy={copy.modelControls}
                />
              )}

              {showEffectBtn && (
                <VideoOptionControl
                  label={copy.popovers.effectType}
                  field={{
                    key: "effect",
                    value: selectedEffect || currentEffects[0],
                    options: currentEffects.map((value) => ({
                      value,
                      label: String(value),
                    })),
                  }}
                  open={dropdownOpen === "effect"}
                  onToggle={toggleDropdown("effect")}
                  onSelect={(option) => {
                    setSelectedEffect(option.value);
                    setDropdownOpen(null);
                  }}
                  copy={copy.modelControls}
                />
              )}

              {/* Batch size selector */}
              <VideoOptionControl
                label={copy.popovers.batchSize}
                field={{
                  key: "batch_size",
                  value: batchSize,
                  options: [1, 2, 3, 4].map((count) => ({
                    value: count,
                    label: String(count),
                  })),
                }}
                open={dropdownOpen === "batch"}
                onToggle={toggleDropdown("batch")}
                onSelect={(option) => {
                  setBatchSize(Number(option.value));
                  setDropdownOpen(null);
                }}
                copy={copy.modelControls}
              />

              {advancedSupplementalInputs.length > 0 && (
                <ModelParameterControls
                  inline
                  inputs={advancedSupplementalInputs}
                  values={modelParameterValues}
                  onChange={(key, value) =>
                    setModelParameterValues((values) => ({ ...values, [key]: value }))
                  }
                  advancedKeys={["seed"]}
                  advancedLabel={copy.modelControls.advanced}
                />
              )}

              {/* Draw button */}
              <div className="flex min-w-0 flex-col justify-end">
                <button
                  type="button"
                  onClick={() => setIsDrawModalOpen(true)}
                  className="flex py-2 w-full items-center justify-center rounded-lg border border-white/10 bg-[#111] px-3 text-xs font-medium text-white/70 transition hover:border-white/20 hover:text-white light:!border-zinc-200 light:!bg-white light:!text-zinc-700 light:hover:!border-zinc-300 light:hover:!text-zinc-900"
                >
                  {copy.promptBar.drawButton}
                </button>
              </div>
            </section>
          </div>
        </div>

        {/* Full-sidebar Model Picker */}
        {dropdownOpen === "model" && (
          <PromptPopover
            ref={modelPickerRef}
            role="dialog"
            aria-label={copy.popovers.model}
            onClick={(event) => event.stopPropagation()}
            positionClassName="fixed inset-x-0 top-[112px] bottom-[77px] z-[80] xl:absolute xl:inset-x-0 xl:top-12 xl:bottom-[77px] xl:z-50"
            className="!flex !min-h-0 !w-auto !max-w-none !max-h-none !flex-col !overflow-hidden !rounded-none !p-4 !shadow-none !backdrop-blur-none !bg-[#0c0c0f] light:!bg-white xl:!w-full"
            solid
          >
            <PromptPopoverHeader className="flex items-center justify-between">
              <span>{copy.popovers.model}</span>
              <button
                type="button"
                aria-label="Close model picker"
                onClick={() => setDropdownOpen(null)}
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-white/55 transition hover:bg-white/5 hover:text-white light:!text-zinc-500 light:hover:!bg-zinc-100 light:hover:!text-zinc-900"
              >
                <FiX size={15} aria-hidden="true" />
              </button>
            </PromptPopoverHeader>
            <ModelDropdown
              selectedModel={selectedModelId}
              onSelect={handleModelSelect}
              onClose={() => setDropdownOpen(null)}
              copy={copy}
            />
          </PromptPopover>
        )}

        {/* Sticky Generate Footer */}
        <div className="shrink-0 border-t border-white/[0.08] bg-[#101011] p-4 light:!border-zinc-200 light:!bg-white">
          {validationError && (
            <div
              role="alert"
              className="mb-3 flex items-start justify-between gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300 light:!text-red-700"
            >
              <span className="min-w-0 flex-1 break-words">{validationError}</span>
              <button
                type="button"
                onClick={() => setValidationError(null)}
                aria-label="Close"
                className="shrink-0 opacity-70 hover:opacity-100"
              >
                <FiX size={14} aria-hidden="true" />
              </button>
            </div>
          )}

          <PromptAction
            className="!h-11 !w-full !transform-none !rounded-lg !border-0 !bg-[#edff52] !px-4 !text-sm !font-medium !text-black !shadow-none hover:!brightness-95 hover:!scale-100 active:!scale-100"
            onClick={handleGenerate}
            disabled={generating || mediaUploading}
          >
            {generating ? (
              <>
                <span className="animate-spin inline-block text-black">◌</span>{" "}
                {copy.promptBar.generating}
              </>
            ) : (
              <>
                <span>{copy.promptBar.generateButton}</span>
                <GenerationCost
                  generate={imageMode ? generateI2I : generateImage}
                  params={buildCostParams()}
                  count={batchSize}
                />
              </>
            )}
          </PromptAction>
        </div>
      </aside>

      {/* ── FULLSCREEN IMAGE MODAL ── */}
      {fullscreenUrl && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/95 backdrop-blur-sm animate-fade-in"
          onClick={() => setFullscreenUrl(null)}
        >
          <button
            type="button"
            className="absolute top-6 right-6 p-3 bg-white/10 hover:bg-white/20 rounded-full text-white transition-colors border border-white/10"
            onClick={(e) => {
              e.stopPropagation();
              setFullscreenUrl(null);
            }}
          >
            <FiX size={24} aria-hidden="true" />
          </button>
          <img
            src={fullscreenUrl}
            alt={copy.fullscreen.previewAlt}
            className="max-w-[95vw] max-h-[95vh] rounded-2xl shadow-2xl object-contain animate-scale-up"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}

      {/* ── DRAW CANVAS MODAL ── */}
      <DrawModal
        isOpen={isDrawModalOpen}
        onClose={() => setIsDrawModalOpen(false)}
        apiKey={apiKey}
        batchSize={1}
        onAddHistoryItem={addToHistory}
      />
      <Toaster
        toasterId="image-studio"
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
