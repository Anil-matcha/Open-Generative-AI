"use client";

import { useState, useEffect, useRef, useCallback, useMemo, useId } from "react";
import toast, { Toaster } from "react-hot-toast";
import { FiArrowDown, FiArrowRight, FiBookmark, FiCheck, FiChevronDown, FiClock, FiDownload, FiFolder, FiGrid, FiImage, FiInfo, FiList, FiLoader, FiPause, FiPlay, FiRotateCcw, FiSearch, FiTrash2, FiUploadCloud, FiVideo, FiX } from "react-icons/fi";
import { generateVideo, generateI2V, processV2V, uploadFile } from "../muapi.js";
import { GenerationCost } from "../costEstimate.js";
import { formatErrorMessage } from "../utils/formatError.js";
import { scopedPersistKey, migrateLegacyPersistKey } from "../persistKey.js";
import DrawModal from "./DrawModal.jsx";
import ModelParameterControls from "./ModelParameterControls.jsx";
import { VideoOptionControl, VideoSettingsControl } from "./VideoModelControls.jsx";
import MobileGenerationActions, {
  GenerationCopyButtons,
} from "./MobileGenerationActions.jsx";
import UploadedMediaDropdown, {
  useUploadedMediaLibrary,
} from "./UploadedMediaDropdown.jsx";
import {
  t2vModels,
  getDurationsForModel,
  getResolutionsForVideoModel,
  getAspectRatiosForI2VModel,
  getDurationsForI2VModel,
  getResolutionsForI2VModel,
  getEffectsForI2VModel,
  getDefaultEffectForI2VModel,
} from "../models.js";
import {
  getFamilyVariant,
  videoModelCatalog,
  videoModelMenuEntries as videoModelPickerEntries,
  videoModelMenuEntryByVariantId as videoModelPickerEntryByVariantId,
} from "../modelFamilies.js";
import { getSeedanceEndpointResolution, getSeedanceToolConfiguration } from "../seedanceModels.js";
import { getVeoToolConfiguration } from "../veoModels.js";
import { getGroupedVideoConfiguration, getGroupedVideoCopyKey, getGroupedVideoVariantOptions } from "../groupedVideoModels.js";
import {
  getVideoCommonOptions,
  getVideoCommonValues,
  buildVideoCommonPayload,
} from "../videoModelParameters.js";
import {
  getGroupedVideoResolutionOptions,
  planGroupedVideoSelection,
  getGroupedVideoSelectionAdjustments,
} from "../groupedVideoParameters.js";
import { migrateSeedanceResolutionSelection } from "../seedanceParameters.js";
import { getVideoAspectRatioLabel, getVideoDurationLabel, getVideoModeDescription } from "../videoModelCopy.js";
import {
  buildReferenceParams,
  getModelMediaCapabilities,
  recordGenerationSource,
  shouldDisableVideoPrompt,
} from "../modelCapabilities.js";
import {
  buildSupplementalInputPayload,
  createModelParameterValues,
  getSupplementalModelInputs,
  mergeModelParameterValues,
} from "../modelParameters.js";
import { getCompatibleContinuationSources, getContinuationConfig, isContinuationSourceModel } from "../videoToolCapabilities.js";
import {
  appendVideoWorkflowMedia,
  buildVideoWorkflowMediaParams,
  getVideoWorkflowControlLabel,
  getVideoWorkflowControlState,
  getVideoWorkflowDraftKey,
  getVideoWorkflowFamily,
  getVideoWorkflowMediaConfig,
  getVideoWorkflowMediaSlots,
  migrateVideoWorkflowMediaDrafts,
  getVideoWorkflowSlotRemaining,
  inferVideoWorkflowId,
  legacyVideoMediaToWorkflowDraft,
  projectVideoWorkflowMedia,
  removeVideoWorkflowMedia,
  resolvePersistedVideoWorkflowSelection,
  resolveVideoBaseVariant,
  resolveVideoWorkflowVariant,
  validateVideoWorkflowMedia,
} from "../videoWorkflows.js";
import {
  PROMPT_MEDIA_PREVIEW_CLASS,
  PromptAction,
  PromptChevronIcon,
  PromptControls,
  PromptMenuItem,
  PromptMenuList,
  PromptPopover,
  PromptPopoverHeader,
  PromptTextarea,
  promptControlClassName,
  promptMediaButtonClassName,
} from "./prompt/PromptComposer.jsx";
import usePromptMenu from "./prompt/usePromptMenu.js";
import en from "../messages/en/videoStudio.json";
import zh from "../messages/zh/videoStudio.json";
import cs from "../messages/cs/videoStudio.json";
import { resolveCopy } from "../i18nUtils";

async function downloadFile(url, filename) {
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

function mergeReferenceUrls(current, incoming, limit) {
  return [...new Set([...current, ...incoming])].slice(0, limit);
}

const EMPTY_WORKFLOW_MEDIA_DRAFT = Object.freeze({});

function workflowContextKey(familyId, workflowId) {
  return `${familyId}:${workflowId || "base"}`;
}

function isSameSelection(left, right) {
  return (
    left?.selectedFamilyId === right?.selectedFamilyId &&
    left?.selectedModel === right?.selectedModel &&
    left?.selectedWorkflowId === right?.selectedWorkflowId
  );
}

function ReferenceMediaLabel({ label, required = false }) {
  if (!label) return null;
  return (
    <span
      className={`flex min-h-6 max-w-[88px] items-start justify-center text-balance text-center text-[10px] font-medium leading-3 ${
        required ? "text-white/60" : "text-white/45"
      }`}
    >
      {label}
      {required && (
        <span className="ml-0.5 text-[#22d3ee]" aria-hidden="true">
          *
        </span>
      )}
    </span>
  );
}

function ReferencePreview({
  type,
  url,
  index,
  onRemove,
  label = null,
  description = null,
  card = false,
  copy = en,
}) {
  const audioRef = useRef(null);
  const [audioPlaying, setAudioPlaying] = useState(false);
  const [audioError, setAudioError] = useState(false);
  const mediaLabel = label || (type === "image" ? copy.media.image : type === "video" ? copy.media.video : copy.media.audio);
  const actionLabel = description || mediaLabel;

  const toggleAudioPlayback = async () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (!audio.paused && !audio.ended) {
      audio.pause();
      return;
    }
    setAudioError(false);
    try {
      await audio.play();
    } catch {
      setAudioPlaying(false);
      setAudioError(true);
    }
  };

  if (card) {
    return (
      <div className="group relative aspect-[4/3] min-w-0 overflow-hidden rounded-lg border border-white/10 bg-[#151516] light:!border-zinc-200 light:!bg-zinc-100">
        {type === "image" ? (
          <img src={url} alt="" className="absolute inset-0 h-full w-full object-cover" />
        ) : type === "video" ? (
          <video src={url} className="absolute inset-0 h-full w-full object-cover" muted />
        ) : (
          <div className="absolute inset-x-0 top-3 flex flex-col items-center gap-2 bg-gradient-to-b from-white/[0.03] to-transparent text-white/65 light:!from-zinc-50 light:!text-zinc-600">
            <audio
              ref={audioRef}
              src={url}
              preload="metadata"
              aria-label={mediaLabel}
              onPlay={() => { setAudioPlaying(true); setAudioError(false); }}
              onPause={() => setAudioPlaying(false)}
              onEnded={() => setAudioPlaying(false)}
              onError={() => { setAudioPlaying(false); setAudioError(true); }}
              className="sr-only"
            />
            <button
              type="button"
              aria-label={audioPlaying ? copy.media.pauseAudio : copy.media.playAudio}
              aria-pressed={audioPlaying}
              onClick={toggleAudioPlayback}
              className="flex h-10 w-10 items-center justify-center rounded-full bg-[#edff52] text-black shadow-sm transition hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#edff52]/70"
            >
              {audioPlaying ? <FiPause size={17} aria-hidden="true" /> : <FiPlay size={17} aria-hidden="true" className="translate-x-px" />}
            </button>
            {audioError && <span role="status" className="max-w-[90%] truncate text-[10px] text-rose-500" title={copy.errors.audioPlaybackFailed}>{copy.errors.audioPlaybackFailed}</span>}
          </div>
        )}
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent px-2.5 pb-2 pt-8">
          <span className="block truncate text-[11px] font-medium text-white" title={mediaLabel}>{mediaLabel}</span>
        </div>
        <button
          type="button"
          aria-label={`${copy.media.removePrefix} ${actionLabel}`}
          title={`${copy.media.removePrefix} ${actionLabel}`}
          onClick={() => onRemove(index)}
          className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-lg border border-white/15 bg-black/60 text-white/90 transition hover:bg-black/80"
        >
          <FiX size={14} aria-hidden="true" />
        </button>
      </div>
    );
  }

  return (
    <div className="flex min-w-[60px] flex-col items-center gap-1.5">
      <div className={PROMPT_MEDIA_PREVIEW_CLASS}>
        {type === "image" ? (
          <img src={url} alt="" className="w-full h-full object-cover" />
        ) : type === "video" ? (
          <video src={url} className="w-full h-full object-cover" muted />
        ) : (
          <div className="h-full w-full bg-white/5" aria-hidden="true" />
        )}
        <button
          type="button"
          aria-label={`${copy.media.removePrefix} ${actionLabel}`}
          title={`${copy.media.removePrefix} ${actionLabel}`}
          onClick={() => onRemove(index)}
          className="absolute top-0.5 right-0.5 w-4 h-4 bg-black/60 hover:bg-black rounded-full flex items-center justify-center text-white/85 hover:text-white text-[8px] border border-white/5"
        >
          ×
        </button>
      </div>
      <ReferenceMediaLabel label={mediaLabel} />
    </div>
  );
}

function ReferenceUploadButton({
  inputRef,
  accept,
  multiple,
  onChange,
  onClick,
  title,
  uploading,
  progress,
  type,
  label = null,
  card = false,
  required = false,
  disabled = false,
  copy = en,
}) {
  const localInputRef = useRef(null);
  const resolvedInputRef = inputRef || localInputRef;
  const announcedProgress = Math.min(
    100,
    Math.max(0, Math.floor(progress / 10) * 10),
  );
  const [isUploadDragging, setIsUploadDragging] = useState(false);
  const uploadDragCounterRef = useRef(0);
  const acceptPrefixes = (accept || "")
    .split(",")
    .map((token) => token.trim())
    .filter(Boolean);
  const fileMatchesAccept = (file) => {
    if (acceptPrefixes.length === 0) return true;
    return acceptPrefixes.some((token) => {
      if (token.endsWith("/*")) {
        return file.type?.startsWith(token.slice(0, -1));
      }
      if (token.startsWith(".")) {
        return file.name?.toLowerCase().endsWith(token.toLowerCase());
      }
      return file.type === token;
    });
  };

  const handleUploadDragEnter = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (disabled || uploading) return;
    uploadDragCounterRef.current += 1;
    if (e.dataTransfer?.items && e.dataTransfer.items.length > 0) {
      setIsUploadDragging(true);
    }
  };

  const handleUploadDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    uploadDragCounterRef.current -= 1;
    if (uploadDragCounterRef.current <= 0) {
      uploadDragCounterRef.current = 0;
      setIsUploadDragging(false);
    }
  };

  const handleUploadDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleUploadDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    uploadDragCounterRef.current = 0;
    setIsUploadDragging(false);
    if (disabled || uploading) return;
    const droppedFiles = Array.from(e.dataTransfer?.files || []).filter(
      fileMatchesAccept,
    );
    if (droppedFiles.length === 0) return;
    const filesToUse = multiple ? droppedFiles : [droppedFiles[0]];
    onChange?.({ target: { files: filesToUse, value: "" } });
  };

  return (
    <div
      className={
        card
          ? "relative min-w-0"
          : label
          ? "relative flex min-w-[60px] flex-col items-center gap-1.5"
          : "relative"
      }
    >
      <input
        ref={resolvedInputRef}
        type="file"
        accept={accept}
        multiple={multiple}
        className="hidden"
        onChange={onChange}
      />
      <button
        type="button"
        title={title}
        aria-label={title}
        aria-busy={uploading || undefined}
        disabled={disabled}
        onClick={onClick || (() => resolvedInputRef.current?.click())}
        onDragEnter={handleUploadDragEnter}
        onDragLeave={handleUploadDragLeave}
        onDragOver={handleUploadDragOver}
        onDrop={handleUploadDrop}
        className={card
          ? `group relative flex min-h-[112px] w-full flex-col items-center justify-center gap-2 overflow-hidden rounded-lg border border-dashed border-white/15 bg-white/[0.02] px-3 py-3 text-center transition-colors hover:border-primary/40 hover:bg-white/[0.04] light:!border-zinc-300 light:!bg-zinc-50 light:hover:!border-[#718400]/50 light:hover:!bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-50${isUploadDragging ? " !border-primary !bg-primary/10 ring-2 ring-primary/30" : ""}`
          : `${promptMediaButtonClassName()} disabled:cursor-not-allowed disabled:opacity-50${
            isUploadDragging ? " ring-2 ring-primary border-primary bg-primary/10" : ""
          }`}
      >
        {uploading ? (
          card ? (
            <span className="flex flex-col items-center gap-1 text-primary">
              <FiLoader size={20} className="animate-spin" aria-hidden="true" />
              <span className="text-[10px] font-medium">{progress}%</span>
            </span>
          ) : (
            <div className="absolute inset-0 z-20 flex h-full w-full flex-col items-center justify-center bg-black/80 backdrop-blur-[2px]">
              <FiLoader size={24} className="animate-spin text-primary" aria-hidden="true" />
              <span className="text-[9px] font-medium leading-none text-primary">{progress}%</span>
            </div>
          )
        ) : card ? (
          <>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/[0.06] text-white/60 transition-colors group-hover:text-primary light:!bg-zinc-100 light:!text-zinc-500 light:group-hover:!text-[#718400]">
              <FiUploadCloud size={17} aria-hidden="true" />
            </span>
            <span className="max-w-full truncate text-xs font-medium text-white/85 light:!text-zinc-800">
              {label || (type === "image" ? copy.media.image : type === "video" ? copy.media.video : copy.media.audio)}
              {required && <span className="ml-0.5 text-primary" aria-hidden="true">*</span>}
            </span>
            <span className="text-[10px] text-white/45 light:!text-zinc-500">{copy.upload.dropOrChoose}</span>
          </>
        ) : type === "video" ? (
          <FiVideo className="text-white/40 transition-colors group-hover:text-[#22d3ee]" size={16} aria-hidden="true" />
        ) : type === "audio" ? (
          <FiUploadCloud className="text-white/40 transition-colors group-hover:text-[#22d3ee]" size={16} aria-hidden="true" />
        ) : (
          <FiImage className="text-white/40 transition-colors group-hover:text-[#22d3ee]" size={16} aria-hidden="true" />
        )}
      </button>
      <span
        className="sr-only"
        role="status"
        aria-live="polite"
        aria-atomic="true"
      >
        {uploading ? copy.upload.uploadingProgress.replace('{title}', title).replace('{progress}', announcedProgress) : ""}
      </span>
      {!card && <ReferenceMediaLabel label={label} required={required} />}
    </div>
  );
}

const VideoIconSvg = ({ className }) => (
  <FiVideo size={18} className={className} aria-hidden="true" />
);

const VideoReadySvg = () => (
  <FiCheck size={18} className="text-[#edff52] light:!text-[#718400]" aria-hidden="true" />
);

// ── Dropdown components ───────────────────────────────────────────────────────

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
  magi: "https://cdn.muapi.ai/models/magi.png"
};

const invertLogos = ['openai', 'blackforest', 'runway', 'ideogram', 'lightricks', 'grok'];

function seedanceToolLabel(tool, copy, includeAction = false) {
  return [
    includeAction ? copy.seedance.toolNames[tool.group] : null,
    copy.seedance.toolVariants[tool.variant],
    tool.resolution,
  ].filter(Boolean).join(" · ");
}

function ModelDropdown({ selectedModel, onSelect, onClose, copy = en }) {
  const [search, setSearch] = useState("");
  const selectedEntry = videoModelPickerEntryByVariantId.get(selectedModel);
  const selectedProviderId = selectedEntry?.family.provider || "muapi";
  const [expandedProviders, setExpandedProviders] = useState(() => new Set([selectedProviderId]));
  const modelCategories = [
    { id: "all", label: copy.categories.all, entries: videoModelPickerEntries },
    {
      id: "t2v",
      label: copy.categories.t2v,
      entries: videoModelPickerEntries.filter((entry) => entry.variantsByMode.t2v && !getVeoToolConfiguration(entry.defaultVariant.model.id)),
    },
    {
      id: "i2v",
      label: copy.categories.i2v,
      entries: videoModelPickerEntries.filter((entry) => entry.variantsByMode.i2v),
    },
    {
      id: "v2v",
      label: copy.categories.v2v,
      entries: videoModelPickerEntries.filter((entry) => entry.variantsByMode.v2v || getVeoToolConfiguration(entry.defaultVariant.model.id)),
    },
  ];
  const [selectedCategory, setSelectedCategory] = useState("all");
  const activeCategory = modelCategories.find((category) => category.id === selectedCategory) || modelCategories[0];

  const getProviderStyle = (provider) => {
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
  };

  const filtered = activeCategory.entries.filter((entry) =>
    entry.searchText.includes(search.trim().toLowerCase()),
  );
  const groupedProviders = [];
  const providerGroups = new Map();

  for (const entry of filtered) {
    const providerId = entry.family.provider || "muapi";
    const providerName = entry.family.provider_name
      || providerId.replace(/[-_]/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
    const seedanceTool = getSeedanceToolConfiguration(entry.defaultVariant.model.id);
    const veoTool = getVeoToolConfiguration(entry.defaultVariant.model.id);
    const label = seedanceTool
      ? seedanceToolLabel(seedanceTool, copy)
      : veoTool
        ? copy.veo.toolNames[veoTool.key] || entry.name
        : entry.name;

    let group = providerGroups.get(providerId);
    if (!group) {
      group = { id: providerId, name: providerName, entries: [] };
      providerGroups.set(providerId, group);
      groupedProviders.push(group);
    }
    group.entries.push({ entry, label });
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
        className={"flex w-full min-w-0 items-center justify-between rounded-lg border border-transparent px-2.5 py-2 text-left transition-colors hover:border-white/10 hover:bg-white/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary light:hover:!border-zinc-200 light:hover:!bg-zinc-50 " + (
          isSelected ? "border-[#edff52]/35 bg-[#edff52]/[0.08] light:!border-[#718400]/25 light:!bg-[#718400]/[0.07]" : ""
        )}
      >
        <span className="min-w-0 truncate text-xs font-medium tracking-tight text-[color:var(--ff-ink)]">{label}</span>
        {isSelected && <FiCheck className="ml-2 shrink-0 text-[#edff52] light:!text-[#718400]" aria-hidden="true" />}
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
              className={"shrink-0 rounded-lg border px-2.5 py-1.5 text-[10px] font-medium transition-colors " + (
                selectedCategory === category.id
                  ? "border-[#edff52] bg-[#edff52] text-black light:!text-zinc-900"
                  : "border-white/[0.04] bg-white/[0.02] text-white/50 hover:bg-white/5 hover:text-white light:!border-zinc-200 light:!bg-white light:!text-zinc-500 light:hover:!bg-zinc-50 light:hover:!text-zinc-900"
              )}
            >
              {category.label}
            </button>
          ))}
        </div>
        <label className="flex min-w-0 items-center gap-2 rounded-lg border border-white/5 bg-white/5 px-3 py-2 transition-colors focus-within:border-[#edff52]/50 light:focus-within:!border-[#718400]/50 light:!border-zinc-200 light:!bg-white">
          <FiSearch className="shrink-0 text-white/40" size={14} aria-hidden="true" />
          <input
            type="text"
            placeholder={copy.search.placeholder}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            onClick={(event) => event.stopPropagation()}
            className="video-model-search-input min-w-0 w-full border-none bg-transparent p-0 text-xs text-white outline-none focus:ring-0 placeholder:text-white/35 light:placeholder:!text-zinc-400"
          />
        </label>
      </div>

      <div className="flex shrink-0 items-center justify-between px-2 py-1 text-xs font-medium text-secondary">
        <span>{activeCategory.label} models</span>
        <span className="rounded-full bg-white/[0.06] px-1.5 py-0.5 text-[10px] text-white/50 light:!bg-zinc-100 light:!text-zinc-500">
          {filtered.length}
        </span>
      </div>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2 overflow-x-hidden overflow-y-auto custom-scrollbar pr-1 pb-2">
        {groupedProviders.length === 0 ? (
          <div className="py-6 text-center text-xs text-white/40 light:!text-zinc-500">No models found</div>
        ) : (
          groupedProviders.map((group) => {
            const isExpanded = Boolean(search.trim()) || expandedProviders.has(group.id);
            const providerStyle = getProviderStyle(group.id);
            const groupId = "video-model-provider-" + group.id;
            return (
              <section key={group.id} className="shrink-0 overflow-hidden rounded-lg border border-white/[0.08] bg-[#111112] light:!border-zinc-200 light:!bg-white">
                <button
                  type="button"
                  aria-expanded={isExpanded}
                  aria-controls={groupId}
                  aria-label={group.name + ", " + group.entries.length + " models"}
                  onClick={() => toggleProvider(group.id)}
                  className="flex py-2 w-full min-w-0 items-center gap-2.5 px-2.5 py-2 text-left transition-colors hover:bg-white/[0.04] light:hover:!bg-zinc-50"
                >
                  <span className={"flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-lg border text-[10px] font-medium " + providerStyle.bg + " light:!border-zinc-200 light:!bg-zinc-100 light:!text-zinc-700"}>
                    {PROVIDER_LOGOS[group.id] ? (
                      <img
                        src={PROVIDER_LOGOS[group.id]}
                        alt=""
                        aria-hidden="true"
                        className={"h-full w-full object-contain p-1 " + (invertLogos.includes(group.id) ? "invert" : "")}
                      />
                    ) : providerStyle.text}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-xs font-medium text-[color:var(--ff-ink)]">{group.name}</span>
                  <span className="rounded-full bg-white/[0.06] px-1.5 py-0.5 text-[10px] text-white/50 light:!bg-zinc-100 light:!text-zinc-500">{group.entries.length}</span>
                  <FiChevronDown className={"shrink-0 text-white/45 transition-transform light:!text-zinc-500 " + (isExpanded ? "rotate-180" : "")} size={14} aria-hidden="true" />
                </button>
                {isExpanded && (
                  <div id={groupId} role="group" aria-label={group.name} className="space-y-0.5 border-t border-white/[0.06] p-1 light:!border-zinc-100">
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
// ── Control button ────────────────────────────────────────────────────────────

// ── Dropdown panel ─────────────────────────────────────────────────────────────
// Rendered inside a `relative` wrapper div; floats above the anchor button.

// ── Main component ────────────────────────────────────────────────────────────

export default function VideoStudio({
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
  const LEGACY_PERSIST_KEY = "hg_video_studio_persistent";
  const PERSIST_KEY = scopedPersistKey(LEGACY_PERSIST_KEY, apiKey);
  const LIBRARY_PERSIST_KEY = scopedPersistKey("hg_video_studio_library", apiKey);
  useEffect(() => {
    migrateLegacyPersistKey(LEGACY_PERSIST_KEY, PERSIST_KEY);
  }, [PERSIST_KEY]);

  // ── generation state ──
  const [imageMode, setImageMode] = useState(false); // i2v
  const [v2vMode, setV2vMode] = useState(false);
  const [selectedWorkflowId, setSelectedWorkflowId] = useState(null);

  // ── model / params ──
  const defaultModel = t2vModels[0];
  const defaultFamily = videoModelCatalog.familyByVariantId.get(defaultModel.id);
  const [selectedModel, setSelectedModel] = useState(defaultModel.id);
  const [selectedFamilyId, setSelectedFamilyId] = useState(defaultFamily.id);
  const [selectedAr, setSelectedAr] = useState(
    defaultModel.inputs?.aspect_ratio?.default || "16:9",
  );
  const [selectedDuration, setSelectedDuration] = useState(
    defaultModel.inputs?.duration?.default || 5,
  );
  const [selectedResolution, setSelectedResolution] = useState(
    defaultModel.inputs?.resolution?.default || "",
  );
  const [selectedQuality, setSelectedQuality] = useState(
    defaultModel.inputs?.quality?.default || "",
  );
  const [selectedEffect, setSelectedEffect] = useState("");
  const [modelParameterValues, setModelParameterValues] = useState(() =>
    createModelParameterValues(defaultModel),
  );

  // ── upload progress ──
  const [imageProgress, setImageProgress] = useState(0);
  const [videoProgress, setVideoProgress] = useState(0);

  // ── control visibility ──
  const [showEffect, setShowEffect] = useState(false);

  // ── uploads ──
  const [uploadedImageUrls, setUploadedImageUrls] = useState([]);
  const [imageUploading, setImageUploading] = useState(false);
  const [uploadedEndImageUrl, setUploadedEndImageUrl] = useState(null);
  const [endImageUploading, setEndImageUploading] = useState(false);
  const [endImageProgress, setEndImageProgress] = useState(0);
  const [uploadedVideoUrls, setUploadedVideoUrls] = useState([]);
  const [videoUploading, setVideoUploading] = useState(false);
  const [uploadedAudioUrls, setUploadedAudioUrls] = useState([]);
  const [audioUploading, setAudioUploading] = useState(false);
  const [audioProgress, setAudioProgress] = useState(0);
  const {
    images: libraryImages,
    videos: libraryVideos,
    audio: libraryAudios,
    recordMedia,
    deleteMedia,
  } = useUploadedMediaLibrary(apiKey);
  const [workflowMediaDrafts, setWorkflowMediaDrafts] = useState({});
  const [workflowUploadSlotId, setWorkflowUploadSlotId] = useState(null);
  const mediaUploading = imageUploading || endImageUploading || videoUploading ||
    audioUploading || Boolean(workflowUploadSlotId);
  const uploadedImageUrl = uploadedImageUrls[0] || null;
  const uploadedVideoUrl = uploadedVideoUrls[0] || null;

  // ── generation / canvas ──
  const [generating, setGenerating] = useState(false);
  const [validationError, setValidationError] = useState(null);
  const [generateError, setGenerateError] = useState(null);
  const [fullscreenUrl, setFullscreenUrl] = useState(null);
  const [canvasUrl, setCanvasUrl] = useState(null);
  const [canvasModel, setCanvasModel] = useState(null);
  const [showCanvas, setShowCanvas] = useState(false);
  const [isDrawModalOpen, setIsDrawModalOpen] = useState(false);
  const [generationSources, setGenerationSources] = useState({});
  const [selectedVeoSourceId, setSelectedVeoSourceId] = useState("");

  // ── history ──
  const [localHistory, setLocalHistory] = useState([]);
  const [activeHistoryIdx, setActiveHistoryIdx] = useState(0);
  const [workspaceView, setWorkspaceView] = useState("history");
  const [showModelExamples, setShowModelExamples] = useState(true);
  const [creatorModeTab, setCreatorModeTab] = useState("create");
  const [savedVideos, setSavedVideos] = useState([]);
  const [restoredLibraryKey, setRestoredLibraryKey] = useState(null);
  const [historyQuery, setHistoryQuery] = useState("");
  const [historyStatusFilter, setHistoryStatusFilter] = useState("all");
  const [historyLayout, setHistoryLayout] = useState("grid");

  useEffect(() => {
    try {
      const stored = JSON.parse(window.localStorage.getItem(LIBRARY_PERSIST_KEY) || "[]");
      setSavedVideos(Array.isArray(stored) ? stored.slice(0, 50) : []);
    } catch {
      setSavedVideos([]);
    }
    setRestoredLibraryKey(LIBRARY_PERSIST_KEY);
  }, [LIBRARY_PERSIST_KEY]);

  useEffect(() => {
    if (restoredLibraryKey !== LIBRARY_PERSIST_KEY) return;
    try {
      window.localStorage.setItem(LIBRARY_PERSIST_KEY, JSON.stringify(savedVideos.slice(0, 50)));
    } catch {
      // Saving to the library is best-effort when browser storage is unavailable.
    }
  }, [LIBRARY_PERSIST_KEY, restoredLibraryKey, savedVideos]);

  // ── dropdown ──
  const [openDropdown, setOpenDropdown] = useState(null);

  // ── prompt ──
  const [prompt, setPrompt] = useState("");

  useEffect(() => {
    if (validationError) setValidationError(null);
    // Clear previous validation warning once user updates required inputs
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prompt, uploadedImageUrls, uploadedVideoUrls, uploadedAudioUrls, workflowMediaDrafts, selectedModel, imageMode, v2vMode, selectedWorkflowId]);

  // ── refs ──
  const containerRef = useRef(null);
  const textareaRef = useRef(null);
  const dropdownRef = useRef(null);
  const parameterDropdownRef = useRef(null);
  const modelPickerRef = useRef(null);
  const imageFileInputRef = useRef(null);
  const endImageFileInputRef = useRef(null);
  const videoFileInputRef = useRef(null);
  const audioFileInputRef = useRef(null);
  const resultVideoRef = useRef(null);
  const workflowControlId = useId();
  const workflowMenuId = `${workflowControlId}-menu`;
  const hasRestored = useRef(false);
  const selectionRef = useRef(null);
  selectionRef.current = {
    selectedFamilyId,
    selectedModel,
    selectedWorkflowId,
    imageMode,
    v2vMode,
  };
  const workflowVariantPreferencesRef = useRef(new Map());
  const workflowUploadSlotRef = useRef(null);
  const workflowDraftSessionRef = useRef(0);
  const mediaRef = useRef(null);
  mediaRef.current = {
    imageUrls: uploadedImageUrls,
    endImageUrl: uploadedEndImageUrl,
    videoUrls: uploadedVideoUrls,
    audioUrls: uploadedAudioUrls,
  };
  const workflowMediaDraftsRef = useRef(workflowMediaDrafts);
  workflowMediaDraftsRef.current = workflowMediaDrafts;
  const commonParameterValuesRef = useRef(null);
  commonParameterValuesRef.current = {
    ...modelParameterValues,
    aspectRatio: selectedAr,
    duration: selectedDuration,
    resolution: selectedResolution,
    quality: selectedQuality,
  };

  // ── derived data ──
  const history = historyItems ?? localHistory;
  const savedVideoIds = useMemo(
    () => new Set(savedVideos.map((entry) => String(entry.id || entry.url))),
    [savedVideos],
  );
  const sourceVideos = workspaceView === "library" ? savedVideos : history;
  const visibleVideos = useMemo(() => {
    const query = (workspaceView === "history" ? historyQuery : "").trim().toLowerCase();
    return sourceVideos.filter((entry) => {
      const status = String(entry.status || (entry.url ? "completed" : "processing")).toLowerCase();
      const matchesStatus = workspaceView === "library" || historyStatusFilter === "all" ||
        (historyStatusFilter === "processing" && ["submitting", "processing", "queued", "pending"].includes(status)) ||
        (historyStatusFilter === "completed" && status === "completed") ||
        (historyStatusFilter === "failed" && ["failed", "interrupted", "error"].includes(status));
      const searchable = `${entry.prompt || ""} ${entry.model || ""} ${entry.id || ""}`.toLowerCase();
      return matchesStatus && (!query || searchable.includes(query));
    });
  }, [sourceVideos, historyQuery, historyStatusFilter, workspaceView]);

  const toggleSavedVideo = useCallback((entry) => {
    const id = String(entry.id || entry.url);
    setSavedVideos((previous) => previous.some((item) => String(item.id || item.url) === id)
      ? previous.filter((item) => String(item.id || item.url) !== id)
      : [entry, ...previous].slice(0, 50));
  }, []);

  // See ImageStudio's handleDeleteEntry: when historyItems is server-backed
  // (White Label / backfilled sessions), localHistory isn't what's rendered,
  // so removal has to go through the parent to delete server-side and
  // update the same state `history` reads from.
  const handleDeleteEntry = useCallback(async (entry, idx) => {
    if (historyItems && onDeleteHistoryItem) {
      await onDeleteHistoryItem(entry);
    } else {
      setLocalHistory((prev) => prev.filter((_, i) => i !== idx));
    }
  }, [historyItems, onDeleteHistoryItem]);

  const getCurrentModel = useCallback(
    () => videoModelCatalog.variantById.get(selectedModel)?.model,
    [selectedModel],
  );

  const isMotionControlSelection = useCallback(
    (modelId, isV2v) => {
      if (!isV2v) return false;
      const m = videoModelCatalog.variantById.get(modelId)?.model;
      return !!m?.imageField;
    },
    [],
  );

  // ── update controls when the selected model changes ─────────────────────
  const applyControlsForModel = useCallback(
    (modelId, isImageMode) => {
      const model = videoModelCatalog.variantById.get(modelId)?.model;
      const values = getVideoCommonValues(model, commonParameterValuesRef.current);
      if (values.aspectRatio !== undefined) setSelectedAr(values.aspectRatio);
      if (values.duration !== undefined) setSelectedDuration(values.duration);
      if (values.resolution !== undefined) setSelectedResolution(values.resolution);
      else {
        const fixedResolution = getSeedanceEndpointResolution(modelId);
        if (fixedResolution !== undefined) setSelectedResolution(fixedResolution);
      }
      if (values.quality !== undefined) setSelectedQuality(values.quality);
      else setSelectedQuality("");

      const effects = isImageMode ? getEffectsForI2VModel(modelId) : [];
      if (effects.length > 0) {
        setSelectedEffect(getDefaultEffectForI2VModel(modelId) || effects[0]);
        setShowEffect(true);
      } else {
        setSelectedEffect("");
        setShowEffect(false);
      }
    },
    [],
  );

  const selectedFamily =
    videoModelCatalog.familyById.get(selectedFamilyId) || defaultFamily;
  const currentFamilyMode = v2vMode ? "v2v" : imageMode ? "i2v" : "t2v";
  const selectedPickerEntry = videoModelPickerEntryByVariantId.get(selectedModel);
  const isGroupedPickerEntry = Boolean(selectedPickerEntry?.groupedVideo);
  const workflowFamily = isGroupedPickerEntry ? getVideoWorkflowFamily(selectedFamilyId) : null;
  const selectedWorkflow = selectedWorkflowId
    ? workflowFamily?.workflowById.get(selectedWorkflowId) || null
    : null;
  const groupedConfiguration = isGroupedPickerEntry ? getGroupedVideoConfiguration(selectedModel) : null;
  const groupCopyKey = getGroupedVideoCopyKey(selectedFamilyId);
  const providerCopy = copy[groupCopyKey] || copy.seedance;
  const groupCopy = useMemo(() => ({
    ...copy.modelControls,
    ...providerCopy,
    fields: { ...copy.modelControls.fields, ...providerCopy.fields },
    adjustments: { ...copy.modelControls.adjustments, ...providerCopy.adjustments },
  }), [copy, providerCopy]);
  const workflowControlState = groupedConfiguration && workflowFamily
    ? { kind: "menu", workflow: null }
    : getVideoWorkflowControlState(
    workflowFamily,
    selectedModel,
  );
  const workflowMediaDraftKey = selectedWorkflowId
    ? getVideoWorkflowDraftKey(selectedFamilyId, selectedWorkflowId)
    : null;
  const selectedVariant = videoModelCatalog.variantById.get(selectedModel);
  const activeWorkflowMediaDraft = useMemo(
    () => workflowMediaDraftKey
      ? projectVideoWorkflowMedia(
          selectedVariant?.model,
          selectedWorkflowId,
          workflowMediaDrafts[workflowMediaDraftKey] || EMPTY_WORKFLOW_MEDIA_DRAFT,
        )
      : null,
    [
      selectedVariant,
      selectedWorkflowId,
      workflowMediaDraftKey,
      workflowMediaDrafts,
    ],
  );
  const selectedTool = getSeedanceToolConfiguration(selectedModel);
  const selectedVeoTool = getVeoToolConfiguration(selectedModel);
  const continuationConfig = getContinuationConfig(selectedModel);
  const veoSources = useMemo(() => continuationConfig
    ? getCompatibleContinuationSources(selectedModel, history) : [],
  [selectedModel, continuationConfig, history]);
  const selectedVeoSource = veoSources.find((entry) => entry.requestId === selectedVeoSourceId) || veoSources[0];
  const selectedPickerLabel = selectedTool
    ? seedanceToolLabel(selectedTool, copy, true)
    : selectedVeoTool ? copy.veo.toolNames[selectedVeoTool.key]
    : selectedPickerEntry?.name || selectedFamily.name;
  const exampleCards = useMemo(() => {
    const providerId = selectedFamily?.provider || "muapi";
    const cards = [...videoModelCatalog.variantById.values()]
      .filter((variant) => (variant.model?.provider || "muapi") === providerId)
      .map((variant) => {
        const model = variant?.model;
        const family = videoModelCatalog.familyByVariantId.get(model?.id) || selectedFamily;
        const previewUrl = model?.image_url || model?.imageUrl || model?.example_url || model?.exampleUrl;
        if (!variant) return null;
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
      .map((variant) => variant?.model?.image_url || variant?.model?.imageUrl || variant?.model?.example_url || variant?.model?.exampleUrl)
      .find(Boolean);
    const providerPreview = cards.find(
      (card) => card.previewUrl,
    )?.previewUrl;
    const selectedModelPreview = selectedVariant?.model?.image_url || selectedVariant?.model?.imageUrl ||
      selectedVariant?.model?.example_url || selectedVariant?.model?.exampleUrl ||
      selectedPickerEntry?.defaultVariant?.model?.image_url || selectedPickerEntry?.defaultVariant?.model?.imageUrl ||
      selectedPickerEntry?.defaultVariant?.model?.example_url || selectedPickerEntry?.defaultVariant?.model?.exampleUrl ||
      familyPreview || providerPreview;
    const selectedCard = selectedVariant ? {
      key: `selected-${selectedModel}`,
      modelId: selectedModel,
      variant: selectedVariant,
      family: selectedFamily,
      name: selectedVariant.model.name || selectedPickerLabel,
      model: selectedVariant.model,
      previewUrl: selectedModelPreview,
    } : null;
    const ordered = selectedCard
      ? [selectedCard, ...cards.filter((card) => card.modelId !== selectedModel)]
      : cards;
    return ordered;
  }, [selectedModel, selectedVariant, selectedFamily, selectedPickerEntry, selectedPickerLabel]);
  const featuredExample = exampleCards[0] || null;
  const selectedModelPreviewCard = exampleCards.find((card) => card.modelId === selectedModel) || null;
  const relatedExamples = featuredExample
    ? exampleCards.filter((card) => card.key !== featuredExample.key)
    : exampleCards;
  const handleLoadVideoExample = (example) => {
    if (example?.variant) handleSelectProviderModel(example);
    const samplePrompt = example?.model?.inputs?.prompt?.examples?.[0];
    if (samplePrompt) setPrompt(String(samplePrompt));
    setOpenDropdown(null);
    setWorkspaceView("history");
    setShowModelExamples(true);
    requestAnimationFrame(() => textareaRef.current?.focus());
  };
  const renderVideoExamplePreview = (example, className, featured = false) => {
    const url = example?.previewUrl;
    if (!url) return <span className={`${className} flex items-center justify-center text-xs text-white/40 light:!text-zinc-500`}>{copy.workspace.previewUnavailable}</span>;
    const isVideoUrl = (value) => /\.(mp4|webm|mov|m4v)(?:$|[?#])/i.test(value || "");
    const isVideo = isVideoUrl(url);
    if (!isVideo) {
      return <img src={url} alt={example.name} loading={featured ? "eager" : "lazy"} className={className} />;
    }

    if (!featured) {
      const familyStill = Object.values(example.family?.variants || {})
        .flat()
        .flatMap((variant) => [
          variant?.model?.image_url,
          variant?.model?.imageUrl,
          variant?.model?.example_url,
          variant?.model?.exampleUrl,
        ])
        .find((candidate) => candidate && !isVideoUrl(candidate));
      if (familyStill) {
        return <img src={familyStill} alt={example.name} loading="lazy" className={className} />;
      }
      return (
        <span className={`${className} flex items-center justify-center bg-[#171719] text-white/50 light:!bg-zinc-100 light:!text-zinc-500`} aria-label={`${example.name} ${copy.workspace.previewUnavailable}`}>
          <FiPlay size={20} aria-hidden="true" />
        </span>
      );
    }

    return (
      <video
        src={url}
        aria-label={`${example.name} ${copy.workspace.examplePreview}`}
        className={className}
        autoPlay
        controls
        loop
        muted
        playsInline
        preload="metadata"
      />
    );
  };
  const getSelectionPlan = useCallback((options = {}) => planGroupedVideoSelection({
    familyId: selectedFamilyId,
    workflowId: selectedWorkflowId,
    currentWorkflowId: selectedWorkflowId,
    media: activeWorkflowMediaDraft,
    currentModelId: selectedModel,
    nativeResolution: selectedResolution,
    commonValues: {
      ...modelParameterValues,
      aspectRatio: selectedAr, duration: selectedDuration,
      quality: selectedQuality,
    },
    ...options,
  }), [selectedFamilyId, selectedWorkflowId, selectedModel, selectedResolution, selectedAr, selectedDuration, selectedQuality, modelParameterValues, activeWorkflowMediaDraft]);
  const describeSelectionAdjustments = useCallback((adjustments) => {
    const valueLabel = (key, value) => {
      if (key === "duration") return getVideoDurationLabel(value, groupCopy);
      if (key === "aspectRatio") return getVideoAspectRatioLabel(value, groupCopy);
      if (key === "profile") return groupCopy.profiles[value]?.label || value;
      if (key === "speed") return groupCopy.speeds[value] || value;
      if (key === "resolution" && value === "default") return groupCopy.defaultResolution;
      return String(value).toLowerCase() === "4k" ? "4K" : value;
    };
    return adjustments.map(({ key, to }) =>
      groupCopy.adjustments[key].replace("{value}", valueLabel(key, to))).join(" · ");
  }, [groupCopy]);
  const groupedVariantOptions = useMemo(() => groupedConfiguration
    ? getGroupedVideoVariantOptions(selectedFamilyId, selectedWorkflowId, selectedModel)
      .filter((field) => field.key !== "resolution")
      .map((field) => ({
        ...field,
        options: field.options.map((option) => {
          const plan = getSelectionPlan({ changes: { [field.key]: option.value } });
          return {
            ...option,
            description: field.key === "speed"
              ? groupCopy.speedDescriptions?.[option.value]
              : option.description,
            disabled: !plan,
            adjustmentDescription: plan ? describeSelectionAdjustments(plan.adjustments) : "",
          };
        }),
      }))
    : [], [groupedConfiguration, selectedFamilyId, selectedWorkflowId, selectedModel, getSelectionPlan, describeSelectionAdjustments, groupCopy]);
  const groupedProfile = groupedVariantOptions.find((field) => field.key === "profile");
  const groupedSpeed = groupedVariantOptions.find((field) => field.key === "speed");
  const groupedResolution = useMemo(() => {
    if (!groupedConfiguration) return null;
    const field = getGroupedVideoResolutionOptions(selectedFamilyId, selectedWorkflowId, selectedModel, selectedResolution, {
      aspectRatio: selectedAr, duration: selectedDuration, quality: selectedQuality,
    });
    return {
      ...field,
      key: "resolution",
      ...(groupCopyKey === "seedance" && !field.value && selectedWorkflowId !== "extend_uploaded_video"
        ? { label: groupCopy.defaultResolution } : {}),
      options: field.options.map((option) => {
        const adjustments = option.disabled ? [] : getGroupedVideoSelectionAdjustments({
          currentModelId: selectedModel, nativeResolution: selectedResolution,
          currentWorkflowId: selectedWorkflowId, media: activeWorkflowMediaDraft,
          commonValues: { ...modelParameterValues, aspectRatio: selectedAr, duration: selectedDuration, quality: selectedQuality },
          selection: option, changes: { resolution: option.value },
        });
        return { ...option, adjustmentDescription: describeSelectionAdjustments(adjustments) };
      }),
    };
  }, [groupedConfiguration, selectedFamilyId, selectedWorkflowId, selectedModel, selectedResolution, selectedAr, selectedDuration, selectedQuality, modelParameterValues, describeSelectionAdjustments, groupCopy, groupCopyKey, activeWorkflowMediaDraft]);
  const commonOptions = useMemo(
    () => getVideoCommonOptions(selectedVariant?.model, {
      ...modelParameterValues, aspectRatio: selectedAr, duration: selectedDuration,
      resolution: selectedResolution, quality: selectedQuality,
    }), [selectedVariant, modelParameterValues, selectedAr, selectedDuration, selectedResolution, selectedQuality],
  );
  useEffect(() => {
    const values = getVideoCommonValues(selectedVariant?.model, {
      ...modelParameterValues,
      aspectRatio: selectedAr,
      duration: selectedDuration,
      resolution: selectedResolution,
      quality: selectedQuality,
    });
    if (values.aspectRatio !== undefined && values.aspectRatio !== selectedAr) setSelectedAr(values.aspectRatio);
    if (values.duration !== undefined && values.duration !== selectedDuration) setSelectedDuration(values.duration);
    if (values.resolution !== undefined && values.resolution !== selectedResolution) setSelectedResolution(values.resolution);
    if (values.quality !== undefined && values.quality !== selectedQuality) setSelectedQuality(values.quality);
  }, [selectedVariant, modelParameterValues, selectedAr, selectedDuration, selectedResolution, selectedQuality]);
  const aspectRatioHelp = groupCopy[selectedVariant?.model.inputs?.aspect_ratio?.descriptionKey];
  const groupedModes = useMemo(() => groupedConfiguration && workflowFamily
    ? [...(workflowFamily.hasBase ? [{ id: null }] : []), ...workflowFamily.workflows].map((workflow) => {
        const plan = getSelectionPlan({ workflowId: workflow.id });
        return {
          id: workflow.id,
          label: groupCopy.modes[workflow.id || "text"],
          description: getVideoModeDescription(
            videoModelCatalog.variantById.get(plan?.selection.modelId)?.model,
            workflow.id, groupCopy,
          ),
          adjustmentDescription: plan ? describeSelectionAdjustments(plan.adjustments) : "",
          disabled: !plan,
        };
      })
    : [], [groupedConfiguration, workflowFamily, getSelectionPlan, describeSelectionAdjustments, groupCopy]);
  const promptDisabled = Boolean(selectedVariant?.model && selectedVariant.model.hasPrompt === false) ||
    Boolean(selectedVeoTool && !selectedVariant?.model.inputs?.prompt) ||
    shouldDisableVideoPrompt(
      selectedVariant?.model,
      currentFamilyMode,
    );
  const workflowMediaSlots = useMemo(
    () => selectedWorkflowId
      ? getVideoWorkflowMediaSlots(selectedVariant?.model, selectedWorkflowId)
      : [],
    [selectedVariant, selectedWorkflowId],
  );
  const currentModelCapabilities = getModelMediaCapabilities(selectedVariant?.model);
  const supplementalInputs = useMemo(
    () => {
      const inputs = getSupplementalModelInputs(selectedVariant?.model);
      return groupedConfiguration
        ? inputs.filter(({ key }) => key !== "omni_reference_task_type").map(({ key, schema }) => ({
            key, schema: {
              ...schema, ...groupCopy.fields[key],
              ...(schema.descriptionKey ? { description: groupCopy[schema.descriptionKey] } : {}),
              ...(key === "generate_audio" && selectedWorkflowId === "edit_video" ? groupCopy.editAudio : {}),
            },
          }))
        : inputs;
    }, [selectedVariant, groupedConfiguration, selectedWorkflowId, groupCopy],
  );
  const supplementalNonToggleInputs = useMemo(
    () => supplementalInputs.filter(({ key, schema }) => schema.type !== "boolean" && key !== "seed"),
    [supplementalInputs],
  );
  const supplementalToggleInputs = useMemo(
    () => supplementalInputs.filter(({ key, schema }) => schema.type === "boolean" && key !== "seed"),
    [supplementalInputs],
  );
  const supplementalAdvancedInputs = useMemo(
    () => supplementalInputs.filter(({ key }) => key === "seed"),
    [supplementalInputs],
  );
  const handleModelParameterChange = useCallback((key, value) => {
    setModelParameterValues((values) => ({ ...values, [key]: value }));
    if (key === "dynamic_range" && value === "hdr") {
      const target4k = commonOptions.resolutions.find(
        (res) => String(res).toLowerCase() === "4k",
      );
      if (target4k && String(selectedResolution || "").toLowerCase() !== "4k") {
        setSelectedResolution(target4k);
        commonParameterValuesRef.current = {
          ...commonParameterValuesRef.current,
          resolution: target4k,
        };
      }
    }
    if (selectedVariant?.model.commonParameterRules || Object.values(selectedVariant?.model.inputs || {}).some((schema) => schema.enum_dependencies)) {
      commonParameterValuesRef.current = { ...commonParameterValuesRef.current, [key]: value };
      applyControlsForModel(selectedModel, imageMode, v2vMode);
    }
  }, [selectedVariant, selectedModel, imageMode, v2vMode, applyControlsForModel, commonOptions.resolutions, selectedResolution]);

  const applySelectedVariant = useCallback(
    (variant, mode, family, workflowId = null) => {
      const model = variant.model;
      const nextV2VMode = mode === "v2v";
      const nextImageMode = mode === "i2v";

      const previous = selectionRef.current;
      const previousModel = previous?.selectedModel
        ? videoModelCatalog.variantById.get(previous.selectedModel)?.model
        : null;
      if (model.inputs?.aspect_ratio?.allowEmpty && !previousModel?.inputs?.aspect_ratio?.allowEmpty) {
        commonParameterValuesRef.current = { ...commonParameterValuesRef.current, aspectRatio: "" };
      }
      if (previous?.selectedFamilyId && previous?.selectedModel) {
        workflowVariantPreferencesRef.current.set(
          workflowContextKey(previous.selectedFamilyId, previous.selectedWorkflowId),
          previous.selectedModel,
        );
      }
      workflowVariantPreferencesRef.current.set(
        workflowContextKey(family.id, workflowId),
        model.id,
      );

      selectionRef.current = {
        selectedFamilyId: family.id,
        selectedModel: model.id,
        selectedWorkflowId: workflowId,
        imageMode: nextImageMode,
        v2vMode: nextV2VMode,
      };
      setSelectedFamilyId(family.id);
      setSelectedModel(model.id);
      setSelectedWorkflowId(workflowId);
      setModelParameterValues((values) =>
        mergeModelParameterValues(model, values),
      );
      setV2vMode(nextV2VMode);
      setImageMode(nextImageMode);
      applyControlsForModel(model.id, nextImageMode, nextV2VMode);
    },
    [applyControlsForModel],
  );

  const reconcileReferencesForModel = useCallback((model) => {
    const capabilities = getModelMediaCapabilities(model);
    setUploadedImageUrls((urls) => urls.slice(0, capabilities.image.maxItems));
    setUploadedVideoUrls((urls) => urls.slice(0, capabilities.video.maxItems));
    setUploadedAudioUrls((urls) => urls.slice(0, capabilities.audio.maxItems));
    if (!capabilities.image.separateLastItem) setUploadedEndImageUrl(null);
  }, []);

  const applyUserSelectedVariant = useCallback(
    (variant, mode, family, workflowId = null) => {
      if (workflowId) {
        const draftKey = getVideoWorkflowDraftKey(family.id, workflowId);
        const previous = selectionRef.current;
        const sourceWorkflowId = previous?.selectedFamilyId === family.id
          ? previous.selectedWorkflowId : null;
        const sourceDraftKey = sourceWorkflowId
          ? getVideoWorkflowDraftKey(family.id, sourceWorkflowId) : null;
        const sourceModel = sourceDraftKey
          ? videoModelCatalog.variantById.get(previous.selectedModel)?.model : null;
        const legacyMedia = mediaRef.current;
        setWorkflowMediaDrafts((drafts) => {
          if (drafts[draftKey]) return drafts;
          // Seed a new mode from matching active slots; keep existing drafts intact.
          const media = sourceDraftKey
            ? projectVideoWorkflowMedia(sourceModel, sourceWorkflowId, drafts[sourceDraftKey])
            : legacyMedia;
          return {
            ...drafts,
            [draftKey]: projectVideoWorkflowMedia(
              variant.model,
              workflowId,
              media,
            ),
          };
        });
      } else {
        reconcileReferencesForModel(variant.model);
      }
      if (shouldDisableVideoPrompt(variant.model, mode)) {
        setPrompt("");
      }
      applySelectedVariant(variant, mode, family, workflowId);
    },
    [applySelectedVariant, reconcileReferencesForModel],
  );

  // ── Persistence: Load ────────────────────────────────────────────────────
  useEffect(() => {
    try {
      const stored = localStorage.getItem(PERSIST_KEY);
      if (stored) {
        const data = JSON.parse(stored);
        let restoredMode = data.v2vMode ? "v2v" : data.imageMode ? "i2v" : "t2v";
        let restoredModelId = data.selectedModel || defaultModel.id;
        let restoredWorkflowId = null;
        let restoredModel = defaultModel;
        let restoredFamilyId = defaultFamily.id;
        let restoredResolution = data.selectedResolution;
        if (data.selectedModel) {
          const legacyRes = typeof data.selectedModel === "string"
            ? data.selectedModel.match(/-(480p|720p|1080p|4k)$/i)?.[1]
            : undefined;
          const restored = resolvePersistedVideoWorkflowSelection(
            data.selectedModel,
            null,
          );
          if (restored.family && restored.variant) {
            restoredModelId = restored.variant.model.id;
            restoredMode = restored.variant.mode;
            restoredWorkflowId = null;
            restoredModel = restored.variant.model;
            restoredFamilyId = restored.family.id;
            const candidateRes = legacyRes || restoredResolution;
            const resOptions = restoredModel.inputs?.resolution?.enum || [];
            if (candidateRes && resOptions.length > 0) {
              const matchedRes = resOptions.find(
                (opt) => String(opt).toLowerCase() === String(candidateRes).toLowerCase(),
              );
              if (matchedRes) restoredResolution = matchedRes;
            }
            setSelectedModel(restoredModelId);
            setSelectedFamilyId(restored.family.id);
            setSelectedWorkflowId(null);
            setModelParameterValues(
              mergeModelParameterValues(
                restoredModel,
                data.modelParameterValues || {},
              ),
            );
          }
        }
        setImageMode(restoredMode === "i2v");
        setV2vMode(restoredMode === "v2v");
        if (data.selectedAr) setSelectedAr(data.selectedAr);
        if (data.selectedDuration) {
          const allowed = getGroupedVideoConfiguration(restoredModelId)
            ? []
            : (restoredMode === "i2v" ? getDurationsForI2VModel : getDurationsForModel)(restoredModelId);
          if (allowed.length === 0 || allowed.includes(data.selectedDuration)) {
            setSelectedDuration(data.selectedDuration);
          }
        }
        if (restoredResolution) setSelectedResolution(restoredResolution);
        if (data.selectedQuality) setSelectedQuality(data.selectedQuality);
        if (data.selectedEffect) setSelectedEffect(data.selectedEffect);
        if (data.selectedVeoSourceId) setSelectedVeoSourceId(data.selectedVeoSourceId);
        if (data.uploadedImageUrls) {
          setUploadedImageUrls(data.uploadedImageUrls);
        } else if (data.uploadedImageUrl) {
          setUploadedImageUrls([data.uploadedImageUrl]);
        }
        if (data.uploadedEndImageUrl) setUploadedEndImageUrl(data.uploadedEndImageUrl);
        if (data.uploadedVideoUrls) {
          setUploadedVideoUrls(data.uploadedVideoUrls);
        } else if (data.uploadedVideoUrl) {
          setUploadedVideoUrls([data.uploadedVideoUrl]);
        }
        if (data.uploadedAudioUrls) setUploadedAudioUrls(data.uploadedAudioUrls);
        const persistedDrafts =
          data.workflowMediaDrafts && typeof data.workflowMediaDrafts === "object"
            ? migrateVideoWorkflowMediaDrafts(data.workflowMediaDrafts)
            : {};
        if (restoredWorkflowId) {
          const draftKey = getVideoWorkflowDraftKey(
            restoredFamilyId,
            restoredWorkflowId,
          );
          if (!data.selectedWorkflowId || !persistedDrafts[draftKey]) {
            persistedDrafts[draftKey] = legacyVideoMediaToWorkflowDraft(
              restoredModel,
              restoredWorkflowId,
              {
                imageUrls: data.uploadedImageUrls ||
                  (data.uploadedImageUrl ? [data.uploadedImageUrl] : []),
                endImageUrl: data.uploadedEndImageUrl ||
                  (restoredWorkflowId === "keyframes" ? data.uploadedImageUrls?.[1] : null),
                videoUrls: data.uploadedVideoUrls ||
                  (data.uploadedVideoUrl ? [data.uploadedVideoUrl] : []),
                audioUrls: data.uploadedAudioUrls || [],
              },
            );
          }
        }
        setWorkflowMediaDrafts(persistedDrafts);
        if (data.prompt) setPrompt(data.prompt);
        if (data.localHistory) setLocalHistory(data.localHistory);

        // Update control visibility based on restored model/mode
        commonParameterValuesRef.current = {
          ...data.modelParameterValues,
          aspectRatio: data.selectedAr,
          duration: data.selectedDuration,
          resolution: restoredResolution,
          quality: data.selectedQuality,
        };
        applyControlsForModel(
          restoredModelId,
          restoredMode === "i2v",
          restoredMode === "v2v",
        );
      }
    } catch (err) {
      console.warn("Failed to load VideoStudio persistence:", err);
    } finally {
      hasRestored.current = true;
    }
  }, [applyControlsForModel, defaultModel.id]);

  // ── Persistence: Save ────────────────────────────────────────────────────
  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        const state = {
          imageMode,
          v2vMode,
          selectedWorkflowId,
          selectedModel,
          selectedFamilyId,
          selectedAr,
          selectedDuration,
          selectedResolution,
          selectedQuality,
          selectedEffect,
          selectedVeoSourceId,
          modelParameterValues,
          uploadedImageUrls,
          uploadedEndImageUrl,
          uploadedVideoUrls,
          uploadedAudioUrls,
          workflowMediaDrafts,
          prompt,
          localHistory,
        };
        localStorage.setItem(PERSIST_KEY, JSON.stringify(state));
      } catch (err) {
        console.warn("Failed to save VideoStudio persistence:", err);
      }
    }, 500); // 500ms debounce
    return () => clearTimeout(timer);
  }, [
    imageMode,
    v2vMode,
    selectedWorkflowId,
    selectedModel,
    selectedFamilyId,
    selectedAr,
    selectedDuration,
    selectedResolution,
    selectedQuality,
    selectedEffect,
    selectedVeoSourceId,
    modelParameterValues,
    uploadedImageUrls,
    uploadedEndImageUrl,
    uploadedVideoUrls,
    uploadedAudioUrls,
    workflowMediaDrafts,
    prompt,
    localHistory,
  ]);

  // ── Derived UI values ────────────────────────────────────────────────────

  const resolveMediaTarget = useCallback((mediaType) => {
    const selection = selectionRef.current;
    const family = videoModelCatalog.familyById.get(selection.selectedFamilyId);
    const currentVariant = videoModelCatalog.variantById.get(selection.selectedModel);
    const currentCapabilities = getModelMediaCapabilities(currentVariant?.model);
    if (currentCapabilities[mediaType].maxItems > 0) {
      return {
        family,
        mode: selection.v2vMode ? "v2v" : selection.imageMode ? "i2v" : "t2v",
        variant: currentVariant,
      };
    }

    const entry = videoModelPickerEntryByVariantId.get(selection.selectedModel);
    const targetMode = mediaType === "image" ? "i2v" : mediaType === "video" ? "v2v" : null;
    if (!targetMode || (mediaType === "image" && selection.v2vMode)) return null;
    const pairedVariant = entry?.variantsByMode?.[targetMode];
    if (pairedVariant && mediaType === "image") {
      return { family, mode: targetMode, variant: pairedVariant };
    }
    return null;
  }, []);

  const applyReferenceUrls = useCallback(
    (mediaType, urls, target = null, selectionAtStart = null) => {
      const validUrls = urls.filter(Boolean);
      if (validUrls.length === 0) return;
      if (selectionAtStart && !isSameSelection(selectionAtStart, selectionRef.current)) {
        toast.error(copy.errors.modelChangedDuringUpload, { toasterId: "video-studio" });
        return;
      }
      const resolvedTarget = target || resolveMediaTarget(mediaType);
      if (!resolvedTarget) {
        const family = videoModelCatalog.familyById.get(selectionRef.current.selectedFamilyId);
        toast.error(copy.errors.modelDoesNotSupportReference.replace('{family}', family.name).replace('{mediaType}', mediaType), { toasterId: "video-studio" });
        return;
      }

      if (resolvedTarget.workflowId) {
        const targetWorkflowId = resolvedTarget.workflowId;
        const draftKey = getVideoWorkflowDraftKey(
          resolvedTarget.family.id,
          targetWorkflowId,
        );
        const slot = getVideoWorkflowMediaSlots(
          resolvedTarget.variant.model,
          targetWorkflowId,
        ).find((item) => item.mediaType === mediaType);
        if (slot) {
          const appendUploads = (drafts) =>
            appendVideoWorkflowMedia(
              drafts,
              draftKey,
              slot,
              validUrls,
              projectVideoWorkflowMedia(
                resolvedTarget.variant.model,
                targetWorkflowId,
                drafts[draftKey] || {},
              ),
            );
          workflowMediaDraftsRef.current = appendUploads(workflowMediaDraftsRef.current);
          setWorkflowMediaDrafts(appendUploads);
        }
        applySelectedVariant(
          resolvedTarget.variant,
          resolvedTarget.mode,
          resolvedTarget.family,
          targetWorkflowId,
        );
        return;
      }

      const isCurrentVariant =
        resolvedTarget.variant.model.id === selectionRef.current.selectedModel;
      if (!isCurrentVariant) {
        reconcileReferencesForModel(resolvedTarget.variant.model);
        applySelectedVariant(
          resolvedTarget.variant,
          resolvedTarget.mode,
          resolvedTarget.family,
        );
      }

      const activeWorkflowId = selectionRef.current.selectedWorkflowId;
      const workflowConfig = activeWorkflowId
        ? getVideoWorkflowMediaConfig(resolvedTarget.variant.model, activeWorkflowId)
        : null;
      const limit = workflowConfig
        ? mediaType === "image"
          ? workflowConfig.imageLimit
          : mediaType === "video"
            ? workflowConfig.videoLimit
            : workflowConfig.audioLimit
        : getModelMediaCapabilities(resolvedTarget.variant.model)[mediaType].maxItems;
      const setter = mediaType === "image"
        ? setUploadedImageUrls
        : mediaType === "video"
          ? setUploadedVideoUrls
          : setUploadedAudioUrls;
      setter((current) => mergeReferenceUrls(current, validUrls, limit));
    },
    [applySelectedVariant, reconcileReferencesForModel, resolveMediaTarget],
  );

  const handleDrawReference = useCallback(
    (entry) => {
      if (!selectedWorkflowId) {
        applyReferenceUrls("image", [entry?.url]);
        return;
      }
      const slot = workflowMediaSlots.find((item) => {
        return (
          item.mediaType === "image" &&
          item.acceptDrop !== false &&
          getVideoWorkflowSlotRemaining(item, activeWorkflowMediaDraft) > 0
        );
      });
      if (!slot || !workflowMediaDraftKey || !entry?.url) {
        toast.error(copy.errors.sourceDoesNotAcceptImages, { toasterId: "video-studio" });
        return;
      }
      setWorkflowMediaDrafts((drafts) => {
        const draft = drafts[workflowMediaDraftKey] || {};
        const activeDraft = projectVideoWorkflowMedia(
          selectedVariant?.model,
          selectedWorkflowId,
          draft,
        );
        return appendVideoWorkflowMedia(
          drafts,
          workflowMediaDraftKey,
          slot,
          [entry.url],
          activeDraft,
        );
      });
    },
    [
      activeWorkflowMediaDraft,
      applyReferenceUrls,
      selectedWorkflowId,
      selectedVariant,
      workflowMediaDraftKey,
      workflowMediaSlots,
    ],
  );

  const uploadFiles = useCallback(
    async (files, { label, maxBytes, setUploading, setProgress }) => {
      const selectedFiles = Array.from(files);
      const tooLarge = selectedFiles.find((file) => file.size > maxBytes);
      if (tooLarge) {
        toast.error(copy.errors.labelExceedsLimit.replace('{label}', label).replace('{limit}', Math.round(maxBytes / 1024 / 1024)), { toasterId: "video-studio" });
        return [];
      }
      setUploading(true);
      setProgress(0);
      try {
        const progress = new Array(selectedFiles.length).fill(0);
        const results = await Promise.allSettled(
          selectedFiles.map((file, index) =>
            uploadFile(apiKey, file, (value) => {
              progress[index] = value;
              setProgress(
                Math.round(progress.reduce((sum, item) => sum + item, 0) / progress.length),
              );
            }),
          ),
        );
        const failures = results.flatMap((result, index) =>
          result.status === "rejected"
            ? [`${selectedFiles[index].name}: ${result.reason?.message || result.reason}`]
            : [],
        );
        if (failures.length > 0) {
          toast.error(copy.errors.labelUploadFailed
            .replace('{label}', label)
            .replace('{message}', failures.join('\n')), { toasterId: "video-studio" });
        }
        return results.flatMap((result, index) => {
          if (result.status !== "fulfilled" || !result.value) return [];
          const file = selectedFiles[index];
          const bucket = file?.type?.startsWith("video/")
            ? "videos"
            : file?.type?.startsWith("audio/")
              ? "audio"
              : "images";
          recordMedia(bucket, result.value, file?.name || "");
          return [result.value];
        });
      } catch (err) {
        console.error(`[VideoStudio] ${label} upload failed:`, err);
        toast.error(copy.errors.labelUploadFailed.replace('{label}', label).replace('{message}', err.message), { toasterId: "video-studio" });
        return [];
      } finally {
        setUploading(false);
        setProgress(0);
      }
    },
    [apiKey, copy.errors.labelExceedsLimit, copy.errors.labelUploadFailed, recordMedia],
  );

  const uploadWorkflowSlotFiles = useCallback(
    async (draftKey, slot, files, context = null) => {
      if (!draftKey || !slot || workflowUploadSlotRef.current) return;
      const selectionAtStart = context?.selection || { ...selectionRef.current };
      const targetModel = videoModelCatalog.variantById.get(
        selectionAtStart.selectedModel,
      )?.model;
      const workflowIdAtStart = selectionAtStart.selectedWorkflowId;
      const draftSession = context?.session ?? workflowDraftSessionRef.current;
      const currentDraft = workflowMediaDraftsRef.current[draftKey] || {};
      const activeDraft = projectVideoWorkflowMedia(
        targetModel,
        workflowIdAtStart,
        currentDraft,
      );
      const remaining = getVideoWorkflowSlotRemaining(slot, activeDraft);
      if (remaining === 0) return;

      const selectedFiles = Array.from(files).slice(0, remaining);
      if (selectedFiles.length === 0) return;
      const options = slot.mediaType === "image"
        ? { label: slot.label, maxBytes: 10 * 1024 * 1024, setUploading: setImageUploading, setProgress: setImageProgress }
        : slot.mediaType === "video"
          ? { label: slot.label, maxBytes: 50 * 1024 * 1024, setUploading: setVideoUploading, setProgress: setVideoProgress }
          : { label: slot.label, maxBytes: 50 * 1024 * 1024, setUploading: setAudioUploading, setProgress: setAudioProgress };

      const uploadKey = `${draftKey}:${slot.id}`;
      workflowUploadSlotRef.current = uploadKey;
      setWorkflowUploadSlotId(uploadKey);
      try {
        const urls = await uploadFiles(selectedFiles, options);
        if (
          urls.length > 0 &&
          draftSession === workflowDraftSessionRef.current
        ) {
          const appendUploads = (drafts) => appendVideoWorkflowMedia(
            drafts, draftKey, slot, urls,
            projectVideoWorkflowMedia(targetModel, workflowIdAtStart, drafts[draftKey] || {}),
          );
          // Keep upload capacity current without overwriting queued draft edits.
          workflowMediaDraftsRef.current = appendUploads(workflowMediaDraftsRef.current);
          setWorkflowMediaDrafts(appendUploads);
        }
      } finally {
        workflowUploadSlotRef.current = null;
        setWorkflowUploadSlotId(null);
      }
    },
    [uploadFiles],
  );

  const uploadDroppedWorkflowFiles = useCallback(
    async (files) => {
      if (!workflowMediaDraftKey) return;
      const dropSession = workflowDraftSessionRef.current;
      const dropSelection = { ...selectionRef.current };
      const dropModel = videoModelCatalog.variantById.get(
        dropSelection.selectedModel,
      )?.model;
      const remainingFiles = Array.from(files);
      for (const slot of workflowMediaSlots) {
        if (dropSession !== workflowDraftSessionRef.current) break;
        if (slot.acceptDrop === false) continue;
        const matching = remainingFiles.filter((file) =>
          file.type.startsWith(`${slot.mediaType}/`),
        );
        if (matching.length === 0) continue;
        const currentDraft = workflowMediaDraftsRef.current[workflowMediaDraftKey] || {};
        const activeDraft = projectVideoWorkflowMedia(
          dropModel,
          dropSelection.selectedWorkflowId,
          currentDraft,
        );
        const capacity = getVideoWorkflowSlotRemaining(slot, activeDraft);
        if (capacity === 0) continue;
        const batch = matching.slice(0, capacity);
        await uploadWorkflowSlotFiles(workflowMediaDraftKey, slot, batch, {
          selection: dropSelection,
          session: dropSession,
        });
        if (dropSession !== workflowDraftSessionRef.current) break;
        for (const file of batch) {
          const index = remainingFiles.indexOf(file);
          if (index >= 0) remainingFiles.splice(index, 1);
        }
      }
    },
    [uploadWorkflowSlotFiles, workflowMediaDraftKey, workflowMediaSlots],
  );

  const removeWorkflowMedia = useCallback((slotId, index) => {
    if (!workflowMediaDraftKey) return;
    const nextDrafts = removeVideoWorkflowMedia(
      workflowMediaDraftsRef.current,
      workflowMediaDraftKey,
      slotId,
      index,
    );
    workflowMediaDraftsRef.current = nextDrafts;
    setWorkflowMediaDrafts(nextDrafts);

    const remainingStartFrames = nextDrafts[workflowMediaDraftKey]?.startFrame || [];
    const activeWorkflowFamily = getVideoWorkflowFamily(selectedFamilyId);
    if (
      selectedWorkflowId === "animate_image" &&
      slotId === "startFrame" &&
      remainingStartFrames.length === 0 &&
      activeWorkflowFamily?.hasBase
    ) {
      const baseVariant = resolveVideoBaseVariant(
        selectedFamilyId,
        selectedModel,
        workflowVariantPreferencesRef.current.get(
          workflowContextKey(selectedFamilyId, null),
        ),
      );
      if (baseVariant && activeWorkflowFamily.family) {
        applySelectedVariant(
          baseVariant,
          "t2v",
          activeWorkflowFamily.family,
          null,
        );
      }
    }
  }, [
    applySelectedVariant,
    selectedFamilyId,
    selectedModel,
    selectedWorkflowId,
    workflowMediaDraftKey,
  ]);

  const uploadReferences = useCallback(
    async (mediaType, files) => {
      const selectionAtStart = { ...selectionRef.current };
      const target = resolveMediaTarget(mediaType);
      if (!target) {
        const family = videoModelCatalog.familyById.get(selectionRef.current.selectedFamilyId);
        toast.error(`${family.name} does not support ${mediaType} references.`, { toasterId: "video-studio" });
        return;
      }
      const capability = getModelMediaCapabilities(target.variant.model)[mediaType];
      const targetWorkflowId = selectionAtStart.selectedWorkflowId || target.workflowId;
      const workflowConfig = targetWorkflowId
        ? getVideoWorkflowMediaConfig(
            target.variant.model,
            targetWorkflowId,
          )
        : null;
      const currentUrls = mediaType === "image"
        ? mediaRef.current.imageUrls
        : mediaType === "video"
          ? mediaRef.current.videoUrls
          : mediaRef.current.audioUrls;
      const configuredLimit = workflowConfig
        ? mediaType === "image"
          ? workflowConfig.imageLimit
          : mediaType === "video"
            ? workflowConfig.videoLimit
            : workflowConfig.audioLimit
        : capability.maxItems;
      const mainLimit =
        mediaType === "image" &&
        (capability.separateLastItem || workflowConfig?.separateEndImage)
          ? Math.min(configuredLimit, 1)
          : configuredLimit;
      const remaining = Math.max(mainLimit - currentUrls.length, 0);
      if (remaining === 0) return;

      const options = mediaType === "image"
        ? { label: copy.media.image, maxBytes: 10 * 1024 * 1024, setUploading: setImageUploading, setProgress: setImageProgress }
        : mediaType === "video"
          ? { label: copy.media.video, maxBytes: 50 * 1024 * 1024, setUploading: setVideoUploading, setProgress: setVideoProgress }
          : { label: copy.media.audio, maxBytes: 50 * 1024 * 1024, setUploading: setAudioUploading, setProgress: setAudioProgress };
      const urls = await uploadFiles(Array.from(files).slice(0, remaining), options);
      applyReferenceUrls(mediaType, urls, target, selectionAtStart);
    },
    [applyReferenceUrls, resolveMediaTarget, uploadFiles],
  );

  // ── Handle Dropped Files ────────────────────────────────────────────────
  useEffect(() => {
    if (droppedFiles && droppedFiles.length > 0) {
      if (selectedWorkflowId) {
        if (workflowUploadSlotRef.current) {
          toast.error(copy.errors.waitForCurrentUpload, { toasterId: "video-studio" });
          onFilesHandled?.();
          return;
        }
        void uploadDroppedWorkflowFiles(droppedFiles);
        onFilesHandled?.();
        return;
      }
      const imageFiles = droppedFiles.filter(f => f.type.startsWith('image/'));
      const videoFiles = droppedFiles.filter(f => f.type.startsWith('video/'));
      const audioFiles = droppedFiles.filter(f => f.type.startsWith('audio/'));
      
      if (videoFiles.length > 0) {
        uploadReferences("video", videoFiles);
      } else if (imageFiles.length > 0) {
        uploadReferences("image", imageFiles);
      } else if (audioFiles.length > 0) {
        uploadReferences("audio", audioFiles);
      }
      onFilesHandled?.();
    }
  }, [
    droppedFiles,
    onFilesHandled,
    selectedWorkflowId,
    uploadDroppedWorkflowFiles,
    uploadReferences,
  ]);

  // Initialise controls for default model on mount
  useEffect(() => {
    if (hasRestored.current) return;
    applyControlsForModel(defaultModel.id, false, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── close dropdown on outside click ─────────────────────────────────────
  useEffect(() => {
    if (!openDropdown) return;
    const handler = (e) => {
      if (
        !dropdownRef.current?.contains(e.target)
        && !parameterDropdownRef.current?.contains(e.target)
        && !modelPickerRef.current?.contains(e.target)
      ) {
        setOpenDropdown(null);
      }
    };
    window.addEventListener("click", handler);
    return () => window.removeEventListener("click", handler);
  }, [openDropdown]);

  const handlePromptInput = (e) => {
    setPrompt(e.target.value);
  };

  // ── image upload ─────────────────────────────────────────────────────────
  const handleImageFileChange = async (e) => {
    const files = Array.from(e.target.files);
    if (files.length === 0) return;
    try {
      await uploadReferences("image", files);
    } finally {
      if (imageFileInputRef.current) imageFileInputRef.current.value = "";
    }
  };

  const removeImageAtIndex = (idx) => {
    const nextUrls = uploadedImageUrls.filter((_, i) => i !== idx);
    setUploadedImageUrls(nextUrls);
    if (nextUrls.length === 0) {
      if (workflowFamily) return;
      if (isMotionControlSelection(selectedModel, v2vMode)) return;
      if (currentFamilyMode === "t2v" && currentModelCapabilities.image.maxItems > 0) return;
      const t2vTarget = videoModelPickerEntryByVariantId.get(selectedModel)?.variantsByMode?.t2v;
      if (t2vTarget && currentFamilyMode === "i2v") {
        const family = videoModelCatalog.familyById.get(selectedFamilyId);
        applyUserSelectedVariant(t2vTarget, "t2v", family);
      }
    }
  };

  // ── end-frame upload (FLF i2v models) ──────────────────────────────────────
  const handleEndImageFileChange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      toast.error(copy.errors.imageExceeds10MB, { toasterId: "video-studio" });
      return;
    }
    setEndImageUploading(true);
    setEndImageProgress(0);
    const selectionAtStart = { ...selectionRef.current };
    try {
      const url = await uploadFile(apiKey, file, (pct) => {
        setEndImageProgress(pct);
      });
      recordMedia("images", url, file.name);
      const latestModel = videoModelCatalog.variantById.get(
        selectionRef.current.selectedModel,
      )?.model;
      if (
        isSameSelection(selectionAtStart, selectionRef.current) &&
        (selectionRef.current.selectedWorkflowId === "keyframes" ||
          getModelMediaCapabilities(latestModel).image.separateLastItem)
      ) {
        setUploadedEndImageUrl(url);
      }
    } catch (err) {
      toast.error(`End frame upload failed: ${err.message}`, { toasterId: "video-studio" });
    } finally {
      setEndImageUploading(false);
      setEndImageProgress(0);
      if (endImageFileInputRef.current) endImageFileInputRef.current.value = "";
    }
  };

  const clearEndImage = () => setUploadedEndImageUrl(null);

  // ── video upload ─────────────────────────────────────────────────────────
  const handleVideoFileChange = async (e) => {
    const files = Array.from(e.target.files);
    if (files.length === 0) return;
    try {
      await uploadReferences("video", files);
    } finally {
      if (videoFileInputRef.current) videoFileInputRef.current.value = "";
    }
  };

  const removeVideoAtIndex = (index) => {
    const nextUrls = uploadedVideoUrls.filter((_, itemIndex) => itemIndex !== index);
    setUploadedVideoUrls(nextUrls);
    if (workflowFamily) return;
    if (nextUrls.length > 0 || currentFamilyMode !== "v2v") return;
    const family = videoModelCatalog.familyById.get(selectedFamilyId);
    const target = getFamilyVariant(videoModelCatalog, family, "t2v", selectedModel);
    if (target) applyUserSelectedVariant(target, "t2v", family);
  };

  const handleAudioFileChange = async (e) => {
    const files = Array.from(e.target.files);
    if (files.length === 0) return;
    try {
      await uploadReferences("audio", files);
    } finally {
      if (audioFileInputRef.current) audioFileInputRef.current.value = "";
    }
  };

  const removeAudioAtIndex = (index) => {
    setUploadedAudioUrls((urls) => urls.filter((_, itemIndex) => itemIndex !== index));
  };

  const handleGroupedSelection = useCallback((plan, family, workflowId) => {
    if (!plan) {
      toast.error(groupCopy.incompatible, { toasterId: "video-studio" });
      return;
    }
    const { selection, adjustments } = plan;
    const target = videoModelCatalog.variantById.get(selection.modelId);
    if (selection.resolution !== undefined) {
      commonParameterValuesRef.current = { ...commonParameterValuesRef.current, resolution: selection.resolution };
    }
    applyUserSelectedVariant(target, target.mode, family, workflowId);
    if (selection.resolution !== undefined) setSelectedResolution(selection.resolution);
    if (adjustments.length) {
      toast(describeSelectionAdjustments(adjustments), { toasterId: "video-studio" });
    }
  }, [applyUserSelectedVariant, describeSelectionAdjustments, groupCopy]);

  // ── model selection from dropdown ─────────────────────────────────────────
  const handleModelSelect = useCallback(
    (pickerEntry, category = "all") => {
      const { family, variantsByMode, defaultVariant } = pickerEntry;
      if (pickerEntry.groupedVideo) {
        // Reopening the model picker must not reset a configured version.
        if (family.id === selectedFamilyId &&
            (category === "all" || (category === currentFamilyMode &&
              (category !== "t2v" || !selectedWorkflowId))) &&
            pickerEntry.variantIds.has(selectedModel)) return;
        const candidate = category !== "all"
          ? variantsByMode[category]
          : variantsByMode[currentFamilyMode] || defaultVariant;
        if (!candidate) return;
        const targetFamily = getVideoWorkflowFamily(family.id);
        const workflowId = category === "all" && selectedWorkflowId &&
          targetFamily?.workflowById.has(selectedWorkflowId)
          ? selectedWorkflowId
          : inferVideoWorkflowId(family.id, candidate.model.id);
        const remembered = workflowVariantPreferencesRef.current.get(
          workflowContextKey(family.id, workflowId),
        );
        const plan = getSelectionPlan({
          familyId: family.id,
          workflowId,
          currentModelId: family.id === selectedFamilyId ? selectedModel : remembered,
          nativeResolution: family.id === selectedFamilyId ? selectedResolution : undefined,
        });
        handleGroupedSelection(plan, family, workflowId);
        return;
      }
      const target = category !== "all"
        ? category === "v2v" && getVeoToolConfiguration(defaultVariant.model.id)
          ? defaultVariant : variantsByMode[category]
        : variantsByMode[currentFamilyMode] || defaultVariant;
      if (!target) return;

      const targetWorkflowFamily = pickerEntry.groupedVideo ? getVideoWorkflowFamily(family.id) : null;
      if (targetWorkflowFamily) {
        const workflowId = targetWorkflowFamily.base.variantIds.has(target.model.id) ||
          targetWorkflowFamily.unmanagedVariantIds.has(target.model.id)
          ? null
          : inferVideoWorkflowId(family.id, target.model.id, {
              preferredWorkflowId: family.id === selectedFamilyId
                ? selectedWorkflowId
                : null,
            });
        applyUserSelectedVariant(target, target.mode, family, workflowId);
        return;
      }

      applyUserSelectedVariant(target, target.mode, family);
    },
    [
      applyUserSelectedVariant,
      handleGroupedSelection,
      getSelectionPlan,
      currentFamilyMode,
      selectedFamilyId,
      selectedWorkflowId,
      selectedModel,
      selectedResolution,
    ],
  );

  const handleSelectProviderModel = useCallback((example) => {
    const variant = example?.variant || videoModelCatalog.variantById.get(example?.modelId);
    const family = variant && videoModelCatalog.familyByVariantId.get(variant.model.id);
    if (!variant || !family) return;
    const workflowFamily = getVideoWorkflowFamily(family.id);
    const workflowId = workflowFamily &&
      !workflowFamily.base.variantIds.has(variant.model.id) &&
      !workflowFamily.unmanagedVariantIds.has(variant.model.id)
      ? inferVideoWorkflowId(family.id, variant.model.id, {
          preferredWorkflowId: family.id === selectedFamilyId ? selectedWorkflowId : null,
        })
      : null;
    applyUserSelectedVariant(variant, variant.mode, family, workflowId);
    setOpenDropdown(null);
    setCreatorModeTab("create");
  }, [applyUserSelectedVariant, selectedFamilyId, selectedWorkflowId]);

  const handleWorkflowSelect = useCallback((workflowId) => {
    if (getGroupedVideoConfiguration(selectedModel)) {
      handleGroupedSelection(getSelectionPlan({ workflowId }), selectedFamily, workflowId);
      return;
    }
    const preferred = workflowVariantPreferencesRef.current.get(
      workflowContextKey(selectedFamilyId, workflowId),
    );
    const target = resolveVideoWorkflowVariant(
      selectedFamilyId,
      workflowId,
      selectedModel,
      preferred,
    );
    if (target) {
      applyUserSelectedVariant(target, target.mode, selectedFamily, workflowId);
    }
  }, [applyUserSelectedVariant, selectedFamily, selectedFamilyId, selectedModel, getSelectionPlan, handleGroupedSelection]);

  const clearWorkflow = useCallback(() => {
    if (getGroupedVideoConfiguration(selectedModel)) {
      handleGroupedSelection(getSelectionPlan({ workflowId: null }), selectedFamily, null);
      return;
    }
    const preferred = workflowVariantPreferencesRef.current.get(
      workflowContextKey(selectedFamilyId, null),
    );
    const target = resolveVideoBaseVariant(
      selectedFamilyId,
      selectedModel,
      preferred,
    );
    if (target) applyUserSelectedVariant(target, target.mode, selectedFamily, null);
  }, [applyUserSelectedVariant, selectedFamily, selectedFamilyId, selectedModel, getSelectionPlan, handleGroupedSelection]);

  const handleGroupedOptionChange = useCallback((key, value) => {
    handleGroupedSelection(getSelectionPlan({ changes: { [key]: value } }), selectedFamily, selectedWorkflowId);
  }, [selectedFamily, selectedWorkflowId, getSelectionPlan, handleGroupedSelection]);

  const handleGroupedResolutionChange = useCallback((option) => {
    if (option.disabled) return;
    const nextRes = String(option.resolution || option.value || "").toLowerCase();
    if (nextRes !== "4k" && modelParameterValues.dynamic_range === "hdr") {
      setModelParameterValues((values) =>
        values.dynamic_range === "hdr" ? { ...values, dynamic_range: "sdr" } : values,
      );
      commonParameterValuesRef.current = {
        ...commonParameterValuesRef.current,
        dynamic_range: "sdr",
      };
    }
    const adjustments = getGroupedVideoSelectionAdjustments({
      currentModelId: selectedModel,
      currentWorkflowId: selectedWorkflowId,
      media: activeWorkflowMediaDraft,
      nativeResolution: selectedResolution,
      commonValues: commonParameterValuesRef.current,
      selection: option,
      changes: { resolution: option.value },
    });
    handleGroupedSelection({ selection: option, adjustments }, selectedFamily, selectedWorkflowId);
    setOpenDropdown(null);
  }, [handleGroupedSelection, selectedFamily, selectedWorkflowId, selectedModel, selectedResolution, activeWorkflowMediaDraft, modelParameterValues.dynamic_range]);

  // ── add to local history ──────────────────────────────────────────────────
  const addToLocalHistory = useCallback((entry) => {
    setLocalHistory((prev) => [entry, ...prev].slice(0, 30));
    setActiveHistoryIdx(0);
    setShowModelExamples(false);
    setWorkspaceView("history");
  }, []);

  // ── show result in canvas ─────────────────────────────────────────────────
  const showVideoInCanvas = useCallback((url, model) => {
    setCanvasUrl(url);
    setCanvasModel(model);
    setShowCanvas(true);
  }, []);

  // ── generate ──────────────────────────────────────────────────────────────
  // The request Generate will send; also used for the price on its button.
  const buildVideoRequest = () => {
    const currentModel = getCurrentModel();
    const grouped = getGroupedVideoConfiguration(selectedModel);
    const activeParameterValues = createModelParameterValues(currentModel, modelParameterValues);
    const generationParameterValues = grouped && currentModel.inputs?.omni_reference_task_type
      ? { ...activeParameterValues, omni_reference_task_type: "auto" }
      : activeParameterValues;
    const commonParams = buildVideoCommonPayload(currentModel, {
      ...generationParameterValues,
      aspectRatio: selectedAr, duration: selectedDuration,
      resolution: selectedResolution, quality: selectedQuality,
    });
    const groupedHistorySettings = grouped ? {
      ...currentModel.fixedParameters,
      ...commonParams,
      workflowId: selectedWorkflowId,
      modelParameterValues: { ...generationParameterValues },
    } : {};
    const isExtendMode = currentModel?.requiresRequestId;
    const capabilities = getModelMediaCapabilities(currentModel);
    const requestSource = continuationConfig ? selectedVeoSource : generationSources[selectedFamily.id];
    const trimmedPrompt = promptDisabled ? "" : prompt.trim();
    const workflowMedia = selectedWorkflowId
      ? activeWorkflowMediaDraft || {}
      : {
          imageUrls: uploadedImageUrls,
          endImageUrl: uploadedEndImageUrl,
          videoUrls: uploadedVideoUrls,
          audioUrls: uploadedAudioUrls,
        };

    const referenceParams = selectedWorkflowId
      ? buildVideoWorkflowMediaParams(currentModel, selectedWorkflowId, workflowMedia)
      : buildReferenceParams(currentModel, workflowMedia);
    const params = {
      model: selectedModel,
      ...buildSupplementalInputPayload(currentModel, generationParameterValues),
      ...commonParams,
      ...referenceParams,
    };
    let generate = generateVideo;
    let aspectRatios = [];
    if (v2vMode) {
      generate = processV2V;
      if (currentModel?.hasPrompt && trimmedPrompt) params.prompt = trimmedPrompt;
    } else if (imageMode) {
      generate = generateI2V;
      if (trimmedPrompt) params.prompt = trimmedPrompt;
      aspectRatios = getAspectRatiosForI2VModel(selectedModel);
      if (!grouped && aspectRatios.length > 0 && selectedAr) params.aspect_ratio = selectedAr;
      const durations = getDurationsForI2VModel(selectedModel);
      if (!grouped && durations.length > 0) params.duration = selectedDuration;
      const resolutions = getResolutionsForI2VModel(selectedModel);
      if (!grouped && resolutions.length > 0) params.resolution = selectedResolution;
      if (!grouped && selectedQuality) params.quality = selectedQuality;
      if (showEffect && selectedEffect) params.name = selectedEffect;
    } else {
      // T2V (including extend mode)
      if (trimmedPrompt) params.prompt = trimmedPrompt;
      if (isExtendMode) {
        params.request_id = requestSource?.requestId;
      } else if (!grouped && selectedAr) {
        params.aspect_ratio = selectedAr;
      }
      const durations = getDurationsForModel(selectedModel);
      if (!grouped && durations.length > 0) params.duration = selectedDuration;
      const resolutions = getResolutionsForVideoModel(selectedModel);
      if (!grouped && resolutions.length > 0) params.resolution = selectedResolution;
      if (!grouped && !selectedVeoTool && selectedQuality) params.quality = selectedQuality;
    }
    return {
      generate, params, commonParams, currentModel, grouped, groupedHistorySettings, isExtendMode,
      capabilities, requestSource, trimmedPrompt, workflowMedia, aspectRatios,
    };
  };

  const handleGenerate = useCallback(async () => {
    if (mediaUploading || workflowUploadSlotRef.current) {
      toast.error(copy.errors.waitForCurrentUpload, {
        id: "video-validation",
        toasterId: "video-studio",
      });
      return;
    }
    const {
      generate, params, commonParams, currentModel, grouped, groupedHistorySettings, isExtendMode,
      capabilities, requestSource, trimmedPrompt, workflowMedia, aspectRatios,
    } = buildVideoRequest();

    const failValidation = (msg, focusPrompt = false) => {
      setValidationError(msg);
      toast.error(msg, { id: "video-validation", toasterId: "video-studio" });
      if (focusPrompt) textareaRef.current?.focus();
    };

    if (!selectedWorkflowId && uploadedVideoUrls.length > 0 && capabilities.video.maxItems === 0) {
      failValidation(`${selectedFamily.name} does not support video references.`);
      return;
    }
    if (!selectedWorkflowId && uploadedImageUrls.length > 0 && capabilities.image.maxItems === 0) {
      failValidation(`${selectedFamily.name} does not support image references.`);
      return;
    }
    if (!selectedWorkflowId && uploadedAudioUrls.length > 0 && capabilities.audio.maxItems === 0) {
      failValidation(`${selectedFamily.name} does not support audio references.`);
      return;
    }
    if ((currentModel?.promptRequired || continuationConfig?.promptRequired) && !trimmedPrompt) {
      failValidation(copy.errors.noPromptForModel, true);
      return;
    }

    if (selectedWorkflowId) {
      const validation = validateVideoWorkflowMedia(
        selectedWorkflowId,
        workflowMedia,
        currentModel,
      );
      if (!validation.valid) {
        failValidation(validation.message);
        return;
      }
    } else if (v2vMode) {
      if (!uploadedVideoUrl) {
        failValidation(copy.errors.uploadVideoFirst);
        return;
      }
      if (currentModel?.imageField && !currentModel?.imageOptional && !uploadedImageUrl) {
        failValidation(copy.errors.uploadReferenceImageForMotion);
        return;
      }
    } else if (isExtendMode) {
      if (!requestSource?.requestId || (continuationConfig && !isContinuationSourceModel(currentModel, requestSource.modelId))) {
        failValidation(
          continuationConfig?.emptySourceMessage ||
          copy.errors.noContinuationSource.replace("{family}", selectedFamily.name),
        );
        return;
      }
    } else if (imageMode) {
      const requiresImage =
        currentModel?.imageField && !currentModel?.imageOptional;
      if (requiresImage && uploadedImageUrls.length === 0) {
        failValidation(copy.errors.uploadAtLeastOneReferenceImage);
        return;
      }
    } else {
      if (!trimmedPrompt) {
        failValidation(copy.errors.enterPromptToGenerate, true);
        return;
      }
    }

    if (
      params.dynamic_range === "hdr" &&
      String(params.resolution || "").toLowerCase() !== "4k"
    ) {
      failValidation("HDR is only available at 4K resolution.");
      return;
    }

    if (
      params.last_image &&
      currentModel?.lastImageRequiresResolution &&
      String(params.resolution || "").toLowerCase() !==
        String(currentModel.lastImageRequiresResolution).toLowerCase()
    ) {
      failValidation(
        `Last frame image is only supported at ${currentModel.lastImageRequiresResolution} resolution.`,
      );
      return;
    }

    if (
      selectedModel === "seed-audio-1.5-video-translation" &&
      params.subtitle_url &&
      Array.isArray(params.glossaries) &&
      params.glossaries.length > 0
    ) {
      failValidation("Subtitle URL cannot be combined with Glossaries. Clear one before generating.");
      return;
    }

    setValidationError(null);
    onGenerationStart?.();
    setGenerating(true);
    setGenerateError(null);
    setWorkspaceView("history");
    setShowModelExamples(false);

    try {
      let res;

      if (v2vMode) {
        // V2V: dedicated processV2V handles single-input tools (e.g. watermark
        // remover) and motion-control models (which take video + image + prompt)
        res = await generate(apiKey, params);
        if (!res?.url) throw new Error(copy.errors.noVideoUrlReturned);

        const genId = res.request_id || res.id || Date.now().toString();
        const entry = {
          id: genId,
          url: res.url,
          prompt: currentModel?.hasPrompt ? trimmedPrompt : "",
          model: selectedModel,
          ...commonParams,
          ...groupedHistorySettings,
          timestamp: new Date().toISOString(),
        };
        addToLocalHistory(entry);
        showVideoInCanvas(res.url, selectedModel);
        if (onGenerationComplete)
          onGenerationComplete({
            url: res.url,
            model: selectedModel,
            prompt: currentModel?.hasPrompt ? trimmedPrompt : "",
            type: "video",
          });
      } else if (imageMode) {
        res = await generate(apiKey, params);
        if (!res?.url) throw new Error(copy.errors.noVideoUrlReturned);

        const genId = res.request_id || res.id || Date.now().toString();
        setGenerationSources((sources) =>
          recordGenerationSource(sources, selectedFamily.id, genId, selectedModel),
        );
        const entry = {
          id: genId,
          url: res.url,
          prompt: trimmedPrompt,
          model: selectedModel,
          ...commonParams,
          ...groupedHistorySettings,
          timestamp: new Date().toISOString(),
        };
        addToLocalHistory(entry);
        showVideoInCanvas(res.url, selectedModel);
        if (onGenerationComplete)
          onGenerationComplete({
            url: res.url,
            model: selectedModel,
            prompt: trimmedPrompt,
            type: "video",
          });
      } else {
        res = await generate(apiKey, params);
        if (!res?.url) throw new Error(copy.errors.noVideoUrlReturned);

        const genId = res.request_id || res.id || Date.now().toString();
        setGenerationSources((sources) =>
          recordGenerationSource(sources, selectedFamily.id, genId, selectedModel),
        );
        const entry = {
          id: genId,
          url: res.url,
          prompt: trimmedPrompt,
          model: selectedModel,
          ...commonParams,
          ...groupedHistorySettings,
          timestamp: new Date().toISOString(),
        };
        addToLocalHistory(entry);
        showVideoInCanvas(res.url, selectedModel);
        if (onGenerationComplete)
          onGenerationComplete({
            url: res.url,
            model: selectedModel,
            prompt: trimmedPrompt,
            type: "video",
          });
      }
    } catch (e) {
      console.error("[VideoStudio]", e);
      const errMsg = formatErrorMessage(e, copy.errors.videoGenerationFailed);
      if (onGenerationError) onGenerationError(errMsg);
      else toast.error(errMsg, { toasterId: "video-studio" });
    } finally {
      setGenerating(false);
      onGenerationEnd?.();
    }
  }, [
    apiKey,
    copy,
    prompt,
    promptDisabled,
    v2vMode,
    imageMode,
    selectedWorkflowId,
    selectedModel,
    selectedFamily,
    selectedAr,
    selectedDuration,
    selectedResolution,
    selectedQuality,
    selectedEffect,
    modelParameterValues,
    showEffect,
    uploadedImageUrls,
    uploadedEndImageUrl,
    uploadedVideoUrls,
    uploadedAudioUrls,
    activeWorkflowMediaDraft,
    generationSources,
    selectedVeoTool,
    selectedVeoSource,
    continuationConfig,
    mediaUploading,
    getCurrentModel,
    addToLocalHistory,
    showVideoInCanvas,
    onGenerationComplete,
    onGenerationEnd,
    onGenerationError,
    onGenerationStart,
  ]);

  const buildCostRequest = () => {
    try {
      const { generate, params } = buildVideoRequest();
      return { generate, params };
    } catch {
      return { params: null }; // inputs still incomplete
    }
  };

  // ── reset to prompt bar ───────────────────────────────────────────────────
  const resetToPromptBar = useCallback(() => {
    setShowCanvas(false);
  }, []);

  const handleNewPrompt = useCallback(() => {
    resetToPromptBar();
    setPrompt("");
    setUploadedImageUrls([]);
    setUploadedEndImageUrl(null);
    setUploadedVideoUrls([]);
    setUploadedAudioUrls([]);
    workflowDraftSessionRef.current += 1;
    setWorkflowMediaDrafts({});
    const first = t2vModels[0];
    const family = videoModelCatalog.familyByVariantId.get(first.id);
    const variant = videoModelCatalog.variantById.get(first.id);
    applyUserSelectedVariant(variant, "t2v", family);
    setTimeout(() => textareaRef.current?.focus(), 50);
  }, [applyUserSelectedVariant, resetToPromptBar]);

  const handleExtend = useCallback((requestId, sourceModelId) => {
    if (!requestId) return;
    resetToPromptBar();
    setPrompt("");
    setUploadedImageUrls([]);
    setUploadedEndImageUrl(null);
    setUploadedVideoUrls([]);
    setUploadedAudioUrls([]);
    const family = videoModelCatalog.familyById.get("seedance-2");
    const target = videoModelCatalog.variantById.get("seedance-2-extend");
    setGenerationSources((sources) =>
      recordGenerationSource(sources, family.id, requestId, sourceModelId),
    );
    applyUserSelectedVariant(target, "t2v", family);
    setTimeout(() => textareaRef.current?.focus(), 50);
  }, [applyUserSelectedVariant, resetToPromptBar]);

  // ── derived UI values ────────────────────────────────────────────────────
  const currentModelObj = selectedVariant?.model;
  const isExtendMode = currentModelObj?.requiresRequestId;
  const continuationSource = generationSources[selectedFamily.id];
  const hasContinuationSource = continuationSource?.requestId &&
    (!selectedTool || isContinuationSourceModel(currentModelObj, continuationSource.modelId));
  const isMotionControlModel = isMotionControlSelection(selectedModel, v2vMode);
  const workflowMediaConfig = selectedWorkflowId
    ? getVideoWorkflowMediaConfig(currentModelObj, selectedWorkflowId)
    : null;
  const pairedI2VVariant = !v2vMode ? selectedPickerEntry?.variantsByMode?.i2v : null;
  const canUploadImageReference = workflowMediaConfig
    ? workflowMediaConfig.imageLimit > 0
    : workflowFamily
      ? currentModelCapabilities.image.maxItems > 0
      : currentModelCapabilities.image.maxItems > 0 || Boolean(pairedI2VVariant);
  const imageTargetVariant = workflowFamily
    ? selectedVariant
    : currentModelCapabilities.image.maxItems > 0
      ? selectedVariant
      : pairedI2VVariant || null;
  const imageUploadCapability = getModelMediaCapabilities(imageTargetVariant?.model).image;
  const imageUploadLimit = workflowMediaConfig
    ? workflowMediaConfig.imageLimit
    : imageUploadCapability.separateLastItem
      ? 1
      : imageUploadCapability.maxItems;
  const videoTargetVariant = workflowFamily
    ? selectedVariant
    : currentModelCapabilities.video.maxItems > 0
      ? selectedVariant
      : getFamilyVariant(videoModelCatalog, selectedFamily, "v2v", selectedModel);
  const videoUploadLimit = workflowMediaConfig
    ? workflowMediaConfig.videoLimit
    : getModelMediaCapabilities(videoTargetVariant?.model).video.maxItems;
  const audioUploadLimit = workflowMediaConfig
    ? workflowMediaConfig.audioLimit
    : currentModelCapabilities.audio.maxItems;
  const showEndImageUpload = workflowMediaConfig
    ? workflowMediaConfig.separateEndImage
    : imageUploadCapability.separateLastItem;
  const promptPlaceholder = selectedWorkflowId === "edit_video"
    ? copy.placeholders.editVideo
    : selectedWorkflowId === "extend_uploaded_video"
      ? copy.placeholders.continueVideo
      : selectedWorkflowId === "motion_transfer"
        ? currentModelObj?.promptRequired
          ? copy.placeholders.motion
          : copy.placeholders.motionOptional
        : v2vMode
          ? currentModelObj?.imageField
            ? currentModelObj?.promptRequired
              ? copy.placeholders.motion
              : copy.placeholders.motionOptional
            : copy.placeholders.videoReadyRemoveWatermark
          : imageMode
            ? currentModelObj?.promptRequired
              ? copy.placeholders.motionOrEffect
              : copy.placeholders.motionOrEffectOptional
            : isExtendMode
              ? continuationConfig?.promptRequired
                ? copy.placeholders.continueVideo
                : copy.placeholders.optionalContinueVideo
              : copy.placeholders.describeVideo;

  const uploadedReferenceCards = selectedWorkflowId
    ? workflowMediaSlots.flatMap((slot) => {
        const values = activeWorkflowMediaDraft?.[slot.id] || [];
        return values.map((url, index) => (
          <ReferencePreview
            key={`${slot.id}:${index}:${url}`}
            copy={copy}
            card
            type={slot.mediaType}
            url={url}
            index={index}
            onRemove={(itemIndex) => removeWorkflowMedia(slot.id, itemIndex)}
            label={values.length > 1 ? `${slot.label} · ${index + 1}` : slot.label}
            description={values.length > 1 ? `${slot.description} ${index + 1}` : slot.description}
          />
        ));
      })
    : [
        ...uploadedImageUrls.map((url, index) => (
          <ReferencePreview
            key={`image:${url}`}
            copy={copy}
            card
            type="image"
            url={url}
            index={index}
            onRemove={removeImageAtIndex}
            label={uploadedImageUrls.length > 1 ? `${copy.media.image} · ${index + 1}` : copy.media.image}
          />
        )),
        ...(uploadedEndImageUrl ? [
          <ReferencePreview
            key={`end-image:${uploadedEndImageUrl}`}
            copy={copy}
            card
            type="image"
            url={uploadedEndImageUrl}
            index={0}
            onRemove={clearEndImage}
            label={copy.media.endFrame}
          />,
        ] : []),
        ...uploadedVideoUrls.map((url, index) => (
          <ReferencePreview
            key={`video:${url}`}
            copy={copy}
            card
            type="video"
            url={url}
            index={index}
            onRemove={removeVideoAtIndex}
            label={uploadedVideoUrls.length > 1 ? `${copy.media.video} · ${index + 1}` : copy.media.video}
          />
        )),
        ...uploadedAudioUrls.map((url, index) => (
          <ReferencePreview
            key={`audio:${url}`}
            copy={copy}
            card
            type="audio"
            url={url}
            index={index}
            onRemove={removeAudioAtIndex}
            label={uploadedAudioUrls.length > 1 ? `${copy.media.audio} · ${index + 1}` : copy.media.audio}
          />
        )),
      ];

  const referenceUploadCards = selectedWorkflowId
    ? workflowMediaSlots.map((slot) => {
        const remaining = getVideoWorkflowSlotRemaining(slot, activeWorkflowMediaDraft);
        if (remaining <= 0) return null;
        const uploadKey = `${workflowMediaDraftKey}:${slot.id}`;
        const uploading = workflowUploadSlotId === uploadKey;
        const progress = slot.mediaType === "image"
          ? imageProgress
          : slot.mediaType === "video"
            ? videoProgress
            : audioProgress;
        return (
          <ReferenceUploadButton
            key={slot.id}
            copy={copy}
            card
            accept={`${slot.mediaType}/*`}
            multiple={remaining > 1}
            onChange={async (event) => {
              const files = Array.from(event.target.files || []);
              event.target.value = "";
              await uploadWorkflowSlotFiles(workflowMediaDraftKey, slot, files);
            }}
            title={`${slot.description || slot.label}${slot.required ? " (required)" : " (optional)"}`}
            uploading={uploading}
            progress={progress}
            type={slot.mediaType}
            label={slot.label}
            required={slot.required}
            disabled={Boolean(workflowUploadSlotId)}
          />
        );
      })
    : [
        ...(canUploadImageReference && uploadedImageUrls.length < imageUploadLimit ? [
          <ReferenceUploadButton
            key="image-upload"
            copy={copy}
            card
            inputRef={imageFileInputRef}
            accept="image/*"
            multiple={imageUploadLimit - uploadedImageUrls.length > 1}
            onChange={handleImageFileChange}
            onClick={() => imageFileInputRef.current?.click()}
            title={selectedWorkflowId === "keyframes"
              ? copy.upload.uploadStartFrame
              : copy.upload.uploadUpToReferenceImages.replace("{count}", imageUploadLimit)}
            uploading={imageUploading}
            progress={imageProgress}
            type="image"
            label={selectedWorkflowId === "keyframes" ? copy.upload.uploadStartFrame : copy.media.image}
          />,
        ] : []),
        ...(showEndImageUpload && !uploadedEndImageUrl ? [
          <ReferenceUploadButton
            key="end-image-upload"
            copy={copy}
            card
            inputRef={endImageFileInputRef}
            accept="image/*"
            multiple={false}
            onChange={handleEndImageFileChange}
            onClick={() => endImageFileInputRef.current?.click()}
            title={copy.upload.uploadEndFrame}
            uploading={endImageUploading}
            progress={endImageProgress}
            type="image"
            label={copy.media.endFrame}
          />,
        ] : []),
        ...(videoUploadLimit > 0 && uploadedVideoUrls.length < videoUploadLimit ? [
          <ReferenceUploadButton
            key="video-upload"
            copy={copy}
            card
            inputRef={videoFileInputRef}
            accept="video/*"
            multiple={videoUploadLimit - uploadedVideoUrls.length > 1}
            onChange={handleVideoFileChange}
            onClick={() => videoFileInputRef.current?.click()}
            title={`Upload up to ${videoUploadLimit} reference videos`}
            uploading={videoUploading}
            progress={videoProgress}
            type="video"
            label={copy.media.video}
          />,
        ] : []),
        ...(audioUploadLimit > 0 && uploadedAudioUrls.length < audioUploadLimit ? [
          <ReferenceUploadButton
            key="audio-upload"
            copy={copy}
            card
            inputRef={audioFileInputRef}
            accept="audio/*"
            multiple={audioUploadLimit - uploadedAudioUrls.length > 1}
            onChange={handleAudioFileChange}
            onClick={() => audioFileInputRef.current?.click()}
            title={`Upload up to ${audioUploadLimit} reference audio files`}
            uploading={audioUploading}
            progress={audioProgress}
            type="audio"
            label={copy.media.audio}
          />,
        ] : []),
      ];
  const hasUploadedReferenceMedia = uploadedReferenceCards.length > 0;
  const hasReferenceMediaUploadInputs = referenceUploadCards.some(Boolean);
  const hasReferenceMedia = hasUploadedReferenceMedia || hasReferenceMediaUploadInputs;
  const canPickImage = Boolean(
    (canUploadImageReference && uploadedImageUrls.length < imageUploadLimit) ||
      (showEndImageUpload && !uploadedEndImageUrl) ||
      (selectedWorkflowId &&
        workflowMediaSlots.some(
          (slot) =>
            slot.mediaType === "image" &&
            getVideoWorkflowSlotRemaining(slot, activeWorkflowMediaDraft) > 0,
        )),
  );
  const canPickVideo = Boolean(
    (videoUploadLimit > 0 && uploadedVideoUrls.length < videoUploadLimit) ||
      (selectedWorkflowId &&
        workflowMediaSlots.some(
          (slot) =>
            slot.mediaType === "video" &&
            getVideoWorkflowSlotRemaining(slot, activeWorkflowMediaDraft) > 0,
        )),
  );
  const canPickAudio = Boolean(
    (audioUploadLimit > 0 && uploadedAudioUrls.length < audioUploadLimit) ||
      (selectedWorkflowId &&
        workflowMediaSlots.some(
          (slot) =>
            slot.mediaType === "audio" &&
            getVideoWorkflowSlotRemaining(slot, activeWorkflowMediaDraft) > 0,
        )),
  );
  const handleSelectLibraryMedia = useCallback(
    (mediaType, url) => {
      if (!url) return;
      if (selectedWorkflowId && workflowMediaDraftKey) {
        const slot = workflowMediaSlots.find(
          (s) =>
            s.mediaType === mediaType &&
            getVideoWorkflowSlotRemaining(s, activeWorkflowMediaDraft) > 0,
        );
        if (slot) {
          const targetModel = videoModelCatalog.variantById.get(
            selectionRef.current.selectedModel,
          )?.model;
          const appendUploads = (drafts) =>
            appendVideoWorkflowMedia(
              drafts,
              workflowMediaDraftKey,
              slot,
              [url],
              projectVideoWorkflowMedia(
                targetModel,
                selectedWorkflowId,
                drafts[workflowMediaDraftKey] || {},
              ),
            );
          workflowMediaDraftsRef.current = appendUploads(
            workflowMediaDraftsRef.current,
          );
          setWorkflowMediaDrafts(appendUploads);
          return;
        }
      }
      if (
        mediaType === "image" &&
        !(canUploadImageReference && uploadedImageUrls.length < imageUploadLimit) &&
        showEndImageUpload &&
        !uploadedEndImageUrl
      ) {
        setUploadedEndImageUrl(url);
        return;
      }
      applyReferenceUrls(mediaType, [url]);
    },
    [
      selectedWorkflowId,
      workflowMediaDraftKey,
      workflowMediaSlots,
      activeWorkflowMediaDraft,
      canUploadImageReference,
      uploadedImageUrls.length,
      imageUploadLimit,
      showEndImageUpload,
      uploadedEndImageUrl,
      applyReferenceUrls,
    ],
  );
  const hasAdditionalVideoParameters = Boolean(
    groupedSpeed?.options.length > 1 ||
    groupedProfile?.options.length ||
    supplementalInputs.length ||
    commonOptions.qualities.length ||
    commonOptions.aspectRatios.length ||
    showEffect ||
    commonOptions.durations.length ||
    groupedResolution?.options.length ||
    groupedResolution?.label ||
    commonOptions.resolutions.length ||
    canUploadImageReference,
  );

  const {
    triggerRef: workflowTriggerRef,
    menuRef: workflowMenuRef,
    focusTargetRef: workflowMenuFocusTargetRef,
    onTriggerKeyDown: handleWorkflowTriggerKeyDown,
    onMenuKeyDown: handleWorkflowMenuKeyDown,
    closeMenu: closeWorkflowMenu,
  } = usePromptMenu({
    open: openDropdown === "workflow",
    onOpen: () => setOpenDropdown("workflow"),
    onClose: () => setOpenDropdown(null),
    selectionKey: selectedWorkflowId,
  });

  const toggleDropdown = (type) => (e) => {
    e.stopPropagation();
    setOpenDropdown((prev) => (prev === type ? null : type));
  };

  const handleCreatorModeChange = (mode) => {
    setCreatorModeTab(mode);
    setOpenDropdown(null);
    setShowModelExamples(true);
    if (mode === "templates") {
      setWorkspaceView("history");
      return;
    }
    setWorkspaceView("history");
    if (mode === "create") {
      if (selectedWorkflowId) {
        clearWorkflow();
        return;
      }
      const baseVariant = getFamilyVariant(videoModelCatalog, selectedFamily, "t2v", selectedModel);
      if (baseVariant) applyUserSelectedVariant(baseVariant, "t2v", selectedFamily);
      else setOpenDropdown("model");
      return;
    }

    if (mode === "edit") {
      if (workflowFamily?.workflowById.has("edit_video")) {
        handleWorkflowSelect("edit_video");
        return;
      }
      const editEntry = videoModelPickerEntries.find((entry) =>
        entry.variantsByMode.v2v && /edit video|video edit/.test(`${entry.name} ${entry.searchText}`.toLowerCase()),
      );
      if (editEntry) handleModelSelect(editEntry, "v2v");
      else setOpenDropdown("model");
      return;
    }

    if (mode === "motion") {
      const motionWorkflowId = [...(workflowFamily?.workflowById.keys() || [])]
        .find((workflowId) => /motion/.test(workflowId));
      if (motionWorkflowId) {
        handleWorkflowSelect(motionWorkflowId);
        return;
      }
      const motionEntry = videoModelPickerEntries.find((entry) =>
        entry.variantsByMode.v2v && /motion[ -]?control/.test(`${entry.name} ${entry.searchText}`.toLowerCase()),
      );
      if (motionEntry) handleModelSelect(motionEntry, "v2v");
      else setOpenDropdown("model");
    }
  };

  // ── render ────────────────────────────────────────────────────────────────
  return (
    <div
      ref={containerRef}
      className="video-studio-workspace relative flex h-full min-h-0 w-full flex-col overflow-x-hidden overflow-y-auto custom-scrollbar bg-[#09090a] text-white xl:flex-row xl:overflow-hidden light:!bg-slate-50 light:!text-zinc-900"
    >
      {/* ── CENTRAL GALLERY AREA ── */}
      <main className={`${history.length > 0 ? "order-1 min-h-0" : "order-2 min-h-full"} min-w-0 w-full flex-none overflow-y-auto custom-scrollbar bg-[#09090a] xl:order-2 xl:min-h-0 xl:w-auto xl:flex-1 light:!bg-slate-50`}>
        <div className="mx-auto flex min-h-full w-full max-w-[1600px] flex-col p-4">
          <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <nav className="flex w-fit max-w-full items-center gap-1 overflow-x-auto rounded-lg border border-white/[0.08] bg-[#101011] p-1 light:!border-zinc-200 light:!bg-zinc-100" role="tablist" aria-label={copy.workspace.tabs}>
              {[
                { id: "history", label: copy.workspace.history, icon: <FiClock aria-hidden="true" />, count: history.length },
                { id: "library", label: copy.workspace.library, icon: <FiFolder aria-hidden="true" />, count: exampleCards.length },
                { id: "how", label: copy.workspace.howItWorks, icon: <FiInfo aria-hidden="true" /> },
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
                  {tab.icon}<span>{tab.label}</span>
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

          {workspaceView === "history" && (!showModelExamples || generating) && (history.length > 0 || generating) && (
            <section className="mb-4" aria-labelledby="video-history-title">
              <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h1 id="video-history-title" className="text-xl font-medium tracking-tight">{copy.workspace.historyTitle}</h1>
                  <p className="mt-1 text-xs leading-5 text-white/50">{copy.workspace.historyDescription}</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-white/45">{copy.workspace.resultCount.replace("{count}", String(visibleVideos.length))}</span>
                  <button type="button" onClick={() => setHistoryLayout((layout) => layout === "grid" ? "list" : "grid")} className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 text-white/55 transition hover:border-white/25 hover:text-white" aria-label={historyLayout === "grid" ? copy.workspace.showList : copy.workspace.showGrid} title={historyLayout === "grid" ? copy.workspace.showList : copy.workspace.showGrid}>
                    {historyLayout === "grid" ? <FiList aria-hidden="true" /> : <FiGrid aria-hidden="true" />}
                  </button>
                </div>
              </div>
              <div className="flex flex-col gap-2">
                <label className="relative block w-full sm:max-w-sm">
                  <FiSearch className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-white/35" aria-hidden="true" />
                  <input type="search" value={historyQuery} onChange={(event) => setHistoryQuery(event.target.value)} placeholder={copy.workspace.searchVideos} aria-label={copy.workspace.searchVideos} className="h-9 w-full rounded-lg border border-white/10 bg-[#111112] pl-9 pr-3 text-xs text-white outline-none placeholder:text-white/35 focus:border-[#edff52]/60 light:!border-zinc-200 light:!bg-white light:!text-zinc-900 light:placeholder:!text-zinc-400" />
                </label>
                <div className="flex gap-1.5 overflow-x-auto pb-1" aria-label={copy.workspace.history}>
                  {[["all", copy.workspace.allStatuses], ["completed", copy.workspace.completedStatus], ["processing", copy.workspace.processingStatus], ["failed", copy.workspace.failedStatus]].map(([value, label]) => (
                    <button key={value} type="button" aria-pressed={historyStatusFilter === value} onClick={() => setHistoryStatusFilter(value)} className={`shrink-0 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${historyStatusFilter === value ? "border-[#edff52] bg-[#edff52] text-black" : "border-white/10 text-white/55 hover:text-white"}`}>{label}</button>
                  ))}
                </div>
              </div>
            </section>
          )}
          {workspaceView === "library" && featuredExample && (
            <section className="mb-5 grid overflow-hidden rounded-xl border border-white/[0.08] bg-[#111112] light:!border-zinc-200 light:!bg-white lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]" aria-labelledby="video-library-featured-model-title">
              <div className="flex min-w-0 flex-col justify-center p-5 sm:p-7">
                <span className="mb-3 w-fit rounded border border-white/10 px-2 py-1 text-[10px] font-medium text-white/50 light:!border-zinc-200 light:!text-zinc-500">{copy.workspace.featuredExample}</span>
                <h1 id="video-library-featured-model-title" className="max-w-xl text-3xl font-semibold uppercase leading-[1.02] tracking-tight sm:text-5xl">{featuredExample.name}</h1>
                <p className="mt-3 max-w-xl text-sm leading-6 text-white/55 light:!text-zinc-600">{featuredExample.model.description || copy.workspace.featuredDescription}</p>
                <div className="mt-5 flex flex-wrap gap-2">
                  <button type="button" onClick={() => handleSelectProviderModel(featuredExample)} className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#edff52] px-3.5 text-xs font-medium text-black transition hover:brightness-95">{copy.workspace.useModel}<FiArrowDown aria-hidden="true" /></button>
                  <button type="button" onClick={() => setWorkspaceView("how")} className="inline-flex h-9 items-center gap-2 rounded-lg border border-white/10 px-3.5 text-xs font-medium text-white/75 transition hover:border-white/20 hover:text-white light:!border-zinc-200 light:!text-zinc-700 light:hover:!bg-zinc-50">{copy.workspace.howItWorks}<FiInfo aria-hidden="true" /></button>
                </div>
              </div>
              <div className="relative min-h-[220px] overflow-hidden bg-black/20 sm:min-h-[300px] light:!bg-zinc-100">
                {renderVideoExamplePreview(featuredExample, "absolute inset-0 h-full w-full object-cover", true)}
                <span className="absolute left-3 top-3 rounded bg-black/60 px-2 py-1 text-[10px] text-white backdrop-blur-sm light:!text-white">{featuredExample.family.provider_name || featuredExample.family.provider || "OpenGen"}</span>
              </div>
            </section>
          )}

          {workspaceView === "library" && (
            <section className="mb-5" aria-labelledby="video-library-models-title">
              <div className="mb-2.5 flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h2 id="video-library-models-title" className="text-2xl font-semibold uppercase tracking-tight">{copy.workspace.moreLikeThis}</h2>
                  <p className="mt-1 text-xs leading-5 text-white/50 light:!text-zinc-600">
                    {copy.workspace.providerModelsDescription.replace("{provider}", selectedFamily.provider_name || selectedFamily.provider || "Muapi")}
                  </p>
                </div>
                <span className="text-xs text-white/40 light:!text-zinc-500">{copy.workspace.modelCount.replace("{count}", String(exampleCards.length))}</span>
              </div>
              <div className="columns-2 gap-2.5 md:columns-3 xl:columns-4">
                {exampleCards.map((example, index) => {
                  const isSelected = example.modelId === selectedModel;
                  return (
                    <button
                      key={example.key}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => handleSelectProviderModel(example)}
                      className={`group relative isolate mb-2.5 inline-block w-full break-inside-avoid overflow-hidden rounded-xl border bg-[#111112] text-left transition [contain:paint] light:!bg-white ${isSelected ? "border-[#edff52] ring-1 ring-[#edff52]/40 light:!border-[#718400] light:!ring-[#718400]/30" : "border-white/[0.08] hover:border-white/20 light:!border-zinc-200 light:hover:!border-zinc-300"}`}
                    >
                      <span className={`relative isolate block overflow-hidden bg-black/30 [contain:paint] light:!bg-zinc-100 ${index % 5 === 0 ? "aspect-[4/5]" : index % 5 === 1 ? "aspect-[5/4]" : "aspect-video"}`}>
                        {renderVideoExamplePreview(example, "absolute inset-0 h-full w-full object-cover")}
                        <span className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/5 to-transparent opacity-80 transition group-hover:opacity-100" />
                        <span className="video-model-preview-caption absolute inset-x-0 bottom-0 block truncate px-3 pb-3 pt-8 text-xs font-medium text-white light:[&.video-model-preview-caption]:!text-white">{example.name}</span>
                        {isSelected && <span className="absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full bg-[#edff52] text-black"><FiCheck size={14} aria-hidden="true" /></span>}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {workspaceView === "history" && showModelExamples && !generating ? (
            <div className="flex flex-col gap-7 pb-6">
              {featuredExample && (
                <section className="grid overflow-hidden rounded-xl border border-white/[0.08] bg-[#111112] light:!border-zinc-200 light:!bg-white lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]" aria-labelledby="video-featured-example-title">
                  <div className="flex min-w-0 flex-col justify-center p-5 sm:p-7">
                    <span className="mb-3 w-fit rounded border border-white/10 px-2 py-1 text-[10px] font-medium text-white/50 light:!border-zinc-200 light:!text-zinc-500">{copy.workspace.featuredExample}</span>
                    <h1 id="video-featured-example-title" className="max-w-xl text-3xl font-semibold uppercase leading-[1.02] tracking-tight sm:text-5xl">{featuredExample.name}</h1>
                    <p className="mt-3 max-w-xl text-sm leading-6 text-white/55 light:!text-zinc-600">{featuredExample.model.description || copy.workspace.featuredDescription}</p>
                    <div className="mt-5 flex flex-wrap gap-2">
                      <button type="button" onClick={() => handleLoadVideoExample(featuredExample)} className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#edff52] px-3.5 text-xs font-medium text-black transition hover:brightness-95">{copy.workspace.useModel}<FiArrowDown aria-hidden="true" /></button>
                      <button type="button" onClick={() => setWorkspaceView("how")} className="inline-flex h-9 items-center gap-2 rounded-lg border border-white/10 px-3.5 text-xs font-medium text-white/75 transition hover:border-white/20 hover:text-white light:!border-zinc-200 light:!text-zinc-700 light:hover:!bg-zinc-50">{copy.workspace.howItWorks}<FiInfo aria-hidden="true" /></button>
                    </div>
                  </div>
                  <div className="relative min-h-[220px] overflow-hidden bg-black/20 sm:min-h-[300px] light:!bg-zinc-100">
                    {renderVideoExamplePreview(featuredExample, "absolute inset-0 h-full w-full object-cover", true)}
                    <span className="absolute left-3 top-3 rounded bg-black/60 px-2 py-1 text-[10px] text-white backdrop-blur-sm">{featuredExample.family.provider_name || featuredExample.family.provider || "OpenGen"}</span>
                  </div>
                </section>
              )}

              {relatedExamples.length > 0 && (
                <section aria-labelledby="video-more-examples-title">
                  <div className="mb-3 flex items-end justify-between gap-3">
                    <div>
                      <h2 id="video-more-examples-title" className="text-2xl font-semibold uppercase tracking-tight">{copy.workspace.moreLikeThis}</h2>
                    </div>
                    <span className="text-xs text-white/40 light:!text-zinc-500">{relatedExamples.length} {copy.workspace.examples}</span>
                  </div>
                  <div className="columns-2 gap-2.5 md:columns-3 xl:columns-4">
                    {relatedExamples.map((example, index) => (
                      <button key={example.key} type="button" onClick={() => handleLoadVideoExample(example)} className="group relative isolate mb-2.5 inline-block w-full break-inside-avoid overflow-hidden rounded-xl border border-white/[0.08] bg-[#111112] text-left transition [contain:paint] hover:border-white/20 light:!border-zinc-200 light:!bg-white light:hover:!border-zinc-300">
                        <span className={`relative isolate block overflow-hidden bg-black/30 [contain:paint] light:!bg-zinc-100 ${index % 5 === 0 ? "aspect-[4/5]" : index % 5 === 1 ? "aspect-[5/4]" : "aspect-video"}`}>
                          {renderVideoExamplePreview(example, "absolute inset-0 h-full w-full object-cover")}
                          <span className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/5 to-transparent opacity-80 transition group-hover:opacity-100" />
                          <span className="video-model-preview-caption absolute inset-x-0 bottom-0 block truncate px-3 pb-3 pt-8 text-xs font-medium text-white light:[&.video-model-preview-caption]:!text-white">{example.name}</span>
                        </span>
                      </button>
                    ))}
                  </div>
                </section>
              )}
            </div>
          ) : workspaceView === "how" ? (
            <section className="animate-fade-in-up" aria-labelledby="video-studio-how-title">
              <p className="mb-2 text-xs font-medium uppercase tracking-wide text-[#edff52]">{copy.workspace.howItWorks}</p>
              <h2 id="video-studio-how-title" className="text-xl font-medium tracking-tight">{copy.workspace.howTitle}</h2>
              <p className="mt-1.5 max-w-2xl text-sm leading-5 text-white/50">{copy.workspace.howDescription}</p>
              <div className="mt-5 grid gap-3 md:grid-cols-3">
                {copy.workspace.steps.map((step, index) => (
                  <article key={step.title} className="rounded-xl border border-white/[0.08] bg-[#111112] p-4 light:!border-zinc-200 light:!bg-white">
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#edff52] text-sm font-medium text-black">{index + 1}</span>
                    <h3 className="mt-3 text-sm font-medium">{step.title}</h3>
                    <p className="mt-1.5 text-xs leading-5 text-white/50">{step.description}</p>
                  </article>
                ))}
              </div>
            </section>
          ) : workspaceView === "library" && visibleVideos.length === 0 ? null : (visibleVideos.length > 0 || (workspaceView === "history" && generating && (historyStatusFilter === "all" || historyStatusFilter === "processing"))) ? (
          <>
          {workspaceView === "library" && (
            <section className="mb-3 flex flex-wrap items-end justify-between gap-3" aria-labelledby="video-saved-library-title">
              <div>
                <h2 id="video-saved-library-title" className="text-lg font-medium tracking-tight">{copy.workspace.libraryTitle}</h2>
                <p className="mt-1 text-xs leading-5 text-white/50 light:!text-zinc-600">{copy.workspace.libraryDescription}</p>
              </div>
              <span className="text-xs text-white/45 light:!text-zinc-500">{copy.workspace.resultCount.replace("{count}", String(visibleVideos.length))}</span>
            </section>
          )}
          <div className={`grid w-full grid-cols-1 gap-3 animate-fade-in-up ${workspaceView === "library" || historyLayout === "grid" ? "md:grid-cols-2 2xl:grid-cols-3" : ""}`}>
            {workspaceView === "history" && generating && (historyStatusFilter === "all" || historyStatusFilter === "processing") && (
              <div
                role="status"
                aria-live="polite"
                className={`flex flex-col overflow-hidden rounded-xl border border-[#edff52]/35 bg-[#101011] light:!border-[#718400]/35 light:!bg-white ${historyLayout === "list" ? "md:flex-row" : ""}`}
              >
                <div className={`flex aspect-video w-full flex-col items-center justify-center gap-3 bg-[#0c0c0e] px-4 text-center light:!bg-zinc-50 ${historyLayout === "list" ? "md:w-64 md:shrink-0" : ""}`}>
                  <div className="relative flex h-12 w-12 items-center justify-center">
                    <div className="absolute inset-0 animate-spin rounded-full border-2 border-white/10 border-t-[#edff52] light:!border-zinc-300 light:!border-t-[#718400]" />
                    <FiVideo size={18} className="animate-pulse text-[#edff52] light:!text-[#718400]" aria-hidden="true" />
                  </div>
                  <div className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#edff52] light:!text-[#718400]">
                    {copy.controls.generating}
                  </div>
                </div>
                <div className={`flex flex-1 flex-col justify-between gap-2 border-t border-white/5 bg-black/80 p-3 backdrop-blur-sm light:!border-zinc-100 light:!bg-white ${historyLayout === "list" ? "md:min-w-0 md:border-l md:border-t-0" : ""}`}>
                  <p className="text-white/70 text-xs line-clamp-3 leading-relaxed light:!text-zinc-700" title={prompt}>
                    {prompt.trim() || copy.gallery.noPromptProvided}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="whitespace-nowrap rounded-lg border border-primary/20 bg-primary/10 px-2 py-0.5 text-[10px] font-medium capitalize text-primary">
                        {selectedFamily?.name || selectedModel?.replace("-", " ") || copy.gallery.fallbackTitle}
                      </span>
                      {selectedResolution && (
                        <span className="text-[10px] text-white/40 light:!text-zinc-500">{selectedResolution}</span>
                      )}
                      {selectedDuration && (
                        <span className="text-[10px] text-white/40 light:!text-zinc-500">{selectedDuration}s</span>
                      )}
                    </div>
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#edff52] light:!text-[#718400]">
                      <FiLoader size={11} className="animate-spin" aria-hidden="true" />
                      <span>{copy.workspace.processingStatus}</span>
                    </span>
                  </div>
                </div>
              </div>
            )}
            {visibleVideos.map((entry, idx) => {
              const isSeedance2 = isContinuationSourceModel("seedance-2-extend", entry.model);
              const isSaved = savedVideoIds.has(String(entry.id || entry.url));
              const listView = workspaceView === "history" && historyLayout === "list";
              return (
                <div
                  key={entry.id || idx}
                  className={`group relative flex cursor-pointer flex-col overflow-hidden rounded-xl border border-white/[0.08] bg-[#101011] transition-colors hover:border-white/20 light:!border-zinc-200 light:!bg-white ${listView ? "md:flex-row" : ""}`}
                  onClick={() => setFullscreenUrl(entry.url)}
                >
                  <video
                    src={entry.url}
                    className={`aspect-video w-full object-cover bg-black/40 transition-opacity hover:opacity-80 ${listView ? "md:w-64 md:shrink-0" : ""}`}
                    controls={false}
                    loop
                    muted
                    playsInline
                    onMouseOver={(e) => e.target.play()}
                    onMouseOut={(e) => {
                      e.target.pause();
                      e.target.currentTime = 0;
                    }}
                  />

                  {/* Overlay actions */}
                  <div className="absolute top-2 right-2 hidden md:flex flex-col gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                    <GenerationCopyButtons
                      prompt={entry.prompt}
                      onCopyError={onGenerationError}
                    />
                    <button
                      type="button"
                      title={copy.gallery.download}
                      onClick={(e) => {
                        e.stopPropagation();
                        downloadFile(entry.url, `video-${entry.id || idx}.mp4`);
                      }}
                      className="p-2 bg-black/60 backdrop-blur-md rounded-full text-white hover:bg-primary hover:text-black transition-all border border-white/10"
                    >
                      <FiDownload size={14} aria-hidden="true" />
                    </button>
                    {isSeedance2 && (
                      <button
                        type="button"
                        title={copy.gallery.extendSeedance}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleExtend(entry.id, entry.model);
                        }}
                        className="p-2 bg-black/60 backdrop-blur-md rounded-full text-white hover:bg-primary hover:text-black transition-all border border-white/10"
                      >
                        <FiArrowRight size={14} aria-hidden="true" />
                      </button>
                    )}
                    {workspaceView !== "library" && <button
                      type="button"
                      title={copy.gallery.delete}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (confirm(copy.gallery.confirmDelete)) {
                          handleDeleteEntry(entry, idx).catch((err) => {
                            onGenerationError?.(err.message || copy.errors.deleteItemFailed);
                          });
                        }
                      }}
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-black/60 text-red-300 transition hover:border-red-400/40 hover:bg-red-500 hover:text-white"
                    >
                      <FiTrash2 size={14} aria-hidden="true" />
                    </button>}
                  </div>
                  <MobileGenerationActions
                    prompt={entry.prompt}
                    onCopyError={onGenerationError}
                    actions={[
                      {
                        kind: "download",
                        label: copy.gallery.download,
                        onSelect: () =>
                          downloadFile(entry.url, `video-${entry.id || idx}.mp4`),
                      },
                      isSeedance2 && {
                        kind: "extend",
                        label: copy.gallery.extend,
                        onSelect: () => handleExtend(entry.id, entry.model),
                      },
                      workspaceView !== "library" && {
                        kind: "delete",
                        label: copy.gallery.delete,
                        danger: true,
                        onSelect: () => {
                          if (confirm(copy.gallery.confirmDelete)) {
                            handleDeleteEntry(entry, idx).catch((err) => {
                              onGenerationError?.(err.message || copy.errors.deleteItemFailed);
                            });
                          }
                        },
                      },
                    ]}
                  />

                  {/* Prompt & Details */}
                  <div className={`flex flex-1 flex-col justify-between gap-2 border-t border-white/5 bg-black/80 p-3 backdrop-blur-sm ${listView ? "md:min-w-0 md:border-l md:border-t-0" : ""}`}>
                    <p className="text-white/70 text-xs line-clamp-3 leading-relaxed" title={entry.prompt}>
                      {entry.prompt || copy.gallery.noPromptProvided}
                    </p>
                    <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="whitespace-nowrap rounded-lg border border-primary/20 bg-primary/10 px-2 py-0.5 text-[10px] font-medium capitalize text-primary">
                          {entry.model?.replace("-", " ") || copy.gallery.fallbackTitle}
                        </span>
                        <div className="flex gap-2">
                          {entry.resolution && (
                            <span className="text-[10px] text-white/40">{entry.resolution}</span>
                          )}
                          {entry.duration && (
                            <span className="text-[10px] text-white/40">{entry.duration}s</span>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(event) => { event.stopPropagation(); toggleSavedVideo(entry); }}
                        title={isSaved ? copy.workspace.removeFromLibrary : copy.workspace.saveToLibrary}
                        aria-label={isSaved ? copy.workspace.removeFromLibrary : copy.workspace.saveToLibrary}
                        className={`inline-flex h-7 items-center gap-1.5 rounded-lg border px-2 text-[11px] transition ${isSaved ? "border-[#edff52]/30 bg-[#edff52]/[0.08] text-[#edff52]" : "border-white/10 text-white/55 hover:border-white/20 hover:text-white"}`}
                      >
                        {isSaved ? <FiCheck aria-hidden="true" /> : <FiBookmark aria-hidden="true" />}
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
              {sourceVideos.length > 0 ? <FiSearch size={17} aria-hidden="true" /> : workspaceView === "library" ? <FiFolder size={17} aria-hidden="true" /> : <FiClock size={17} aria-hidden="true" />}
            </span>
            <h2 className="text-sm font-medium">{sourceVideos.length > 0 ? copy.workspace.noHistoryMatches : workspaceView === "library" ? copy.workspace.libraryEmptyTitle : copy.workspace.historyEmptyTitle}</h2>
            <p className="mt-1.5 max-w-md text-xs leading-5 text-white/45">{sourceVideos.length > 0 ? copy.workspace.noHistoryMatchesDescription : workspaceView === "library" ? copy.workspace.libraryEmptyDescription : copy.workspace.historyEmptyDescription}</p>
            {sourceVideos.length > 0 ? (
              <button type="button" onClick={() => { setHistoryQuery(""); setHistoryStatusFilter("all"); }} className="mt-3 rounded-lg border border-white/10 px-3 py-2 text-xs font-medium text-white/65 transition hover:border-white/25 hover:text-white">{copy.workspace.clearFilters}</button>
            ) : workspaceView === "history" ? (
              <button type="button" onClick={() => promptDisabled ? setOpenDropdown("model") : textareaRef.current?.focus()} className="mt-3 rounded-lg bg-[#edff52] px-3.5 py-2 text-xs font-medium text-black transition hover:brightness-95">{copy.workspace.startCreating}</button>
            ) : null}
          </div>
        )}
        </div>
      </main>

      {/* ── BOTTOM PROMPT BAR ── */}
      <aside className={`${history.length > 0 ? "order-2 h-auto" : "order-1 h-full"} relative flex min-h-0 max-h-none w-full shrink-0 flex-col border-b border-white/[0.08] bg-[#101011] xl:order-1 xl:h-full xl:w-[clamp(350px,22vw,425px)] xl:border-b-0 xl:border-r light:!border-zinc-200 light:!bg-white`}>
          <nav className="scrollbar-none flex h-12 min-w-0 shrink-0 items-stretch gap-3 overflow-x-auto border-b border-white/[0.08] px-3 sm:gap-4 sm:px-4 light:!border-zinc-200" aria-label={copy.workspace.creatorModes}>
            {[
              ["create", copy.workspace.aiModels],
              ["effects", copy.workspace.effects],
              ["mixed-media", copy.workspace.mixedMedia || "Mixed Media"],
              ["lipsync", copy.workspace.lipSync || "Lip Sync"],
              ["clipping", copy.workspace.clipping || "AI Clipping"],
              ["motion-control", copy.workspace.motionControl || "Motion Control"],
              ["vibe-motion", copy.workspace.vibeMotion || "Vibe Motion"],
              ["marketing", copy.workspace.marketing || "Marketing"],
              ["body-swap", copy.workspace.bodySwap || "Body Swap"],
            ].map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                aria-pressed={mode === "create" ? creatorModeTab === "create" : false}
                onClick={() =>
                  mode === "create"
                    ? handleCreatorModeChange("create")
                    : onNavigateTab?.(mode)
                }
                className={`relative shrink-0 whitespace-nowrap text-xs font-medium transition-colors ${(mode === "create" && creatorModeTab === "create") ? "text-[#edff52] light:!text-[#718400]" : "text-white/55 hover:text-white light:!text-zinc-500 light:hover:!text-zinc-900"}`}
              >
                {label}
                {mode === "create" && creatorModeTab === "create" && <span className="absolute inset-x-0 bottom-0 h-0.5 bg-[#edff52] light:!bg-[#718400]" />}
              </button>
            ))}
          </nav>
          <div className="min-h-0 min-w-0 flex-1 space-y-4 overflow-x-hidden overflow-y-auto custom-scrollbar p-4">
          <section className="space-y-2" aria-label={copy.dropdowns.model}>
            <h3 className="text-xs font-medium text-white/55">{copy.dropdowns.model}</h3>
            <div className="rounded-lg border border-white/[0.08] bg-[#0d0d0e] p-2 light:!border-zinc-200 light:!bg-zinc-50">
          <PromptControls ref={dropdownRef}>
              {/* Model btn */}
              <div className="relative w-full">
                <button
                  type="button"
                  onClick={toggleDropdown("model")}
                  aria-haspopup="dialog"
                  aria-expanded={openDropdown === "model"}
                  className={`group/model relative block h-[136px] w-full overflow-hidden rounded-lg border text-left transition-colors ${openDropdown === "model" ? "border-[#edff52]/50 light:!border-[#718400]/45" : "border-white/10 hover:border-white/25 light:!border-zinc-200 light:hover:!border-zinc-300"}`}
                >
                  {selectedModelPreviewCard?.previewUrl ? (
                    renderVideoExamplePreview(selectedModelPreviewCard, "absolute inset-0 h-full w-full object-cover")
                  ) : (
                    <span className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-[#edff52]/10 via-[#151516] to-[#050505] text-[#edff52] light:from-[#edff52]/25 light:via-zinc-100 light:to-white">
                      <FiVideo size={28} aria-hidden="true" />
                    </span>
                  )}
                  <span className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-black/10" />
                  <span className="video-model-card-overlay absolute left-3 top-3 rounded border border-white/15 bg-black/45 px-2 py-1 text-[10px] text-white/80 backdrop-blur-sm">
                    {selectedFamily.provider_name || selectedFamily.provider || "OpenGen"}
                  </span>
                  <span className="video-model-card-overlay absolute right-3 top-3 inline-flex items-center gap-1.5 rounded-lg bg-black/60 px-2.5 py-1.5 text-[11px] font-medium text-white backdrop-blur-sm">
                    {copy.workspace.changeModel}<FiArrowDown className="-rotate-90" aria-hidden="true" />
                  </span>
                  <span className="video-model-card-overlay absolute inset-x-3 bottom-3 truncate text-left text-sm font-medium text-white">{selectedPickerLabel}</span>
                </button>
              </div>

              {workflowControlState.kind !== "hidden" && (
                <div className="relative flex w-full min-w-0 flex-col gap-2">
                  <span className="text-xs font-medium text-white/65 light:!text-zinc-600">{copy.dropdowns.source}</span>
                  <button
                    type="button"
                    ref={workflowTriggerRef}
                    id={workflowControlId}
                    aria-haspopup={
                      workflowControlState.kind === "menu" ? "menu" : undefined
                    }
                    aria-controls={
                      workflowControlState.kind === "menu" ? workflowMenuId : undefined
                    }
                    aria-expanded={
                      workflowControlState.kind === "menu"
                        ? openDropdown === "workflow"
                        : undefined
                    }
                    aria-pressed={
                      workflowControlState.kind === "direct"
                        ? Boolean(selectedWorkflowId)
                        : undefined
                    }
                    onClick={(event) => {
                      if (workflowControlState.kind === "direct") {
                        event.stopPropagation();
                        if (selectedWorkflowId) {
                          clearWorkflow();
                        } else if (workflowControlState.workflow) {
                          handleWorkflowSelect(workflowControlState.workflow.id);
                        }
                        setOpenDropdown(null);
                        return;
                      }
                      event.stopPropagation();
                      if (openDropdown === "workflow") {
                        setOpenDropdown(null);
                        return;
                      }
                      workflowMenuFocusTargetRef.current = "selected";
                      setOpenDropdown("workflow");
                    }}
                    onKeyDown={
                      workflowControlState.kind === "menu"
                        ? handleWorkflowTriggerKeyDown
                        : undefined
                    }
                    className={`flex py-2 w-full min-w-0 items-center justify-between gap-3 rounded-lg border px-3 text-left text-sm outline-none transition ${openDropdown === "workflow" ? "border-[#edff52]/55 bg-[#edff52]/[0.06] text-white light:!border-[#718400]/45 light:!bg-[#718400]/[0.06] light:!text-zinc-900" : "border-white/10 bg-[#111] text-white hover:border-white/20 light:!border-zinc-200 light:!bg-white light:!text-zinc-900 light:hover:!border-zinc-300"}`}
                  >
                    <span className="min-w-0 truncate">
                      {groupedConfiguration
                        ? groupCopy.modes[selectedWorkflowId || "text"]
                        : getVideoWorkflowControlLabel(selectedWorkflow)}
                    </span>
                    {workflowControlState.kind === "menu" && (
                      <FiChevronDown
                        aria-hidden="true"
                        className={`shrink-0 text-current/50 transition-transform ${openDropdown === "workflow" ? "rotate-180" : ""}`}
                      />
                    )}
                  </button>
                  {workflowControlState.kind === "menu" && openDropdown === "workflow" && (
                    <PromptPopover
                      positionClassName="absolute bottom-full left-0 z-50 mb-2"
                      className="w-full !rounded-lg !p-1.5"
                      fitViewport
                      solid
                      style={{ maxHeight: "min(60vh, 360px)" }}
                      onClick={(event) => event.stopPropagation()}
                    >
                      <div
                        ref={workflowMenuRef}
                        id={workflowMenuId}
                        role="menu"
                        aria-labelledby={workflowControlId}
                        onKeyDown={handleWorkflowMenuKeyDown}
                        className="flex max-h-[min(58vh,340px)] flex-col gap-1 overflow-y-auto custom-scrollbar"
                      >
                        {(groupedConfiguration ? groupedModes : workflowFamily.workflows).map((workflow) => {
                          const isSelected = selectedWorkflowId === workflow.id;
                          return (
                            <button
                              key={workflow.id || "text"}
                              type="button"
                              role="menuitemradio"
                              aria-checked={isSelected}
                              disabled={workflow.disabled}
                              className={`flex min-h-9 w-full items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left text-xs transition disabled:cursor-not-allowed disabled:opacity-40 ${isSelected ? "bg-[#edff52]/10 text-[#edff52] light:!bg-[#718400]/[0.08] light:!text-[#718400]" : "text-white/75 hover:bg-white/[0.06] hover:text-white light:!text-zinc-700 light:hover:!bg-zinc-100 light:hover:!text-zinc-900"}`}
                              onClick={(event) => {
                                event.stopPropagation();
                                if (workflow.id === null) clearWorkflow();
                                else handleWorkflowSelect(workflow.id);
                                closeWorkflowMenu(true);
                              }}
                            >
                              <span className="min-w-0">
                                <span className="block truncate">{workflow.label}</span>
                                {groupedConfiguration && (workflow.description || workflow.adjustmentDescription) && (
                                  <span className="mt-0.5 block whitespace-normal text-[10px] leading-relaxed text-white/45 light:!text-zinc-500">
                                    {workflow.description}
                                    {workflow.adjustmentDescription && (
                                      <span className="block text-[#edff52]/75 light:!text-[#718400]">{workflow.adjustmentDescription}</span>
                                    )}
                                  </span>
                                )}
                              </span>
                            </button>
                          );
                        })}
                        {!groupedConfiguration && selectedWorkflow && workflowFamily?.hasBase && (
                          <div className="mt-1 border-t border-white/[0.06] pt-1 light:!border-zinc-200">
                            <button
                              type="button"
                              role="menuitemradio"
                              aria-checked={false}
                              onClick={(event) => {
                                event.stopPropagation();
                                clearWorkflow();
                                closeWorkflowMenu(true);
                              }}
                              className="flex min-h-9 w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs text-white/55 transition hover:bg-white/[0.06] hover:text-white focus:outline-none focus-visible:bg-white/[0.06] focus-visible:text-white light:!text-zinc-600 light:hover:!bg-zinc-100 light:hover:!text-zinc-900"
                            >
                              <FiRotateCcw size={13} aria-hidden="true" />
                              <span>{copy.dropdowns.baseGeneration}</span>
                            </button>
                          </div>
                        )}
                      </div>
                    </PromptPopover>
                  )}
                </div>
              )}

          </PromptControls>
            </div>
          </section>
          <div className="flex flex-col gap-3">
            {/* Prompt textarea */}
            <div className="flex flex-col gap-1.5">
              {!promptDisabled && (
                <>
                  <label htmlFor="video-studio-prompt" className="text-xs font-medium text-white/65">
                    {copy.workspace.promptLabel}{currentModelObj?.promptRequired ? <span className="ml-1 text-[#edff52]">*</span> : null}
                  </label>
                  <PromptTextarea
                    id="video-studio-prompt"
                    ref={textareaRef}
                    value={prompt}
                    onChange={handlePromptInput}
                    placeholder={promptPlaceholder}
                    disabled={promptDisabled}
                    rows={4}
                    className={`!min-h-[112px] !max-h-56 !resize-y !rounded-lg !border !border-solid !px-3 !py-2.5 !text-xs !leading-5 placeholder:!text-white/35 focus:!border-[#edff52]/60 light:!text-zinc-900 light:placeholder:!text-zinc-400 ${
                      validationError && !prompt.trim() && (currentModelObj?.promptRequired || (!imageMode && !v2vMode && !selectedWorkflowId))
                        ? "!border-red-400/70 !bg-red-500/[0.06] light:!border-red-500 light:!bg-red-50"
                        : "!border-white/10 !bg-[#0d0d0e] light:!border-zinc-200 light:!bg-zinc-50"
                    }`}
                  />
                </>
              )}
            </div>

            {hasReferenceMedia && (
              <section className="flex flex-col gap-3" aria-label={copy.workspace.referenceMedia}>
                <h3 className="text-xs font-medium text-white/55">{copy.workspace.referenceMedia}</h3>

                {hasUploadedReferenceMedia && (
                  <div className="flex flex-col gap-2">
                    <h4 className="text-[11px] font-medium text-white/45">{copy.workspace.uploadedMedia}</h4>
                    <div className="grid grid-cols-[repeat(auto-fit,minmax(136px,1fr))] items-start gap-2.5">
                      {uploadedReferenceCards}
                    </div>
                  </div>
                )}

                {hasReferenceMediaUploadInputs && (
                  <div className="flex flex-col gap-2">
                    <h4 className="text-[11px] font-medium text-white/45">{copy.workspace.addMedia}</h4>
                    <div className="grid grid-cols-[repeat(auto-fit,minmax(136px,1fr))] items-start gap-2.5">
                      {referenceUploadCards}
                    </div>
                    {canPickImage && (
                      <UploadedMediaDropdown
                        label={locale === "zh" ? "已上传图片" : "Uploaded images"}
                        type="image"
                        items={libraryImages}
                        isSelected={(item) =>
                          selectedWorkflowId
                            ? workflowMediaSlots.some(
                                (slot) =>
                                  slot.mediaType === "image" &&
                                  (activeWorkflowMediaDraft?.[slot.id] || []).includes(item.url),
                              )
                            : uploadedImageUrls.includes(item.url) ||
                              uploadedEndImageUrl === item.url
                        }
                        onSelect={(item) => handleSelectLibraryMedia("image", item.url)}
                        onDelete={(item) => deleteMedia("images", item.url)}
                        defaultName={copy.media.image || "Image"}
                        closeOnSelect={imageUploadLimit <= 1}
                      />
                    )}
                    {canPickVideo && (
                      <UploadedMediaDropdown
                        label={locale === "zh" ? "已上传视频" : "Uploaded videos"}
                        type="video"
                        items={libraryVideos}
                        isSelected={(item) => uploadedVideoUrls.includes(item.url)}
                        onSelect={(item) => handleSelectLibraryMedia("video", item.url)}
                        onDelete={(item) => deleteMedia("videos", item.url)}
                        defaultName={copy.media.video || "Video"}
                        closeOnSelect
                      />
                    )}
                    {canPickAudio && (
                      <UploadedMediaDropdown
                        label={locale === "zh" ? "已上传音频" : "Uploaded audio"}
                        type="audio"
                        items={libraryAudios}
                        isSelected={(item) => uploadedAudioUrls.includes(item.url)}
                        onSelect={(item) => handleSelectLibraryMedia("audio", item.url)}
                        onDelete={(item) => deleteMedia("audio", item.url)}
                        defaultName={copy.media.audio || "Audio"}
                        closeOnSelect
                      />
                    )}
                  </div>
                )}
              </section>
            )}

            {hasAdditionalVideoParameters && (
              <section ref={parameterDropdownRef} className="flex flex-col gap-2.5">
                <div className="flex flex-col gap-3">
                  {groupedSpeed && (
                    <VideoOptionControl
                      label={groupCopy.speed}
                      field={groupedSpeed}
                      open={openDropdown === "generation-speed"}
                      onToggle={toggleDropdown("generation-speed")}
                      onSelect={(option) => {
                        handleGroupedOptionChange("speed", option.value);
                        setOpenDropdown(null);
                      }}
                      copy={groupCopy}
                    />
                  )}

                  {groupedConfiguration ? (
                    <VideoSettingsControl
                      profile={groupedProfile}
                      qualities={commonOptions.qualities}
                      quality={selectedQuality}
                      onProfileChange={(value) => handleGroupedOptionChange("profile", value)}
                      onQualityChange={setSelectedQuality}
                      inputs={supplementalNonToggleInputs}
                      values={modelParameterValues}
                      onChange={handleModelParameterChange}
                      openProfile={openDropdown === "profile"}
                      onToggleProfile={toggleDropdown("profile")}
                      openQuality={openDropdown === "quality"}
                      onToggleQuality={toggleDropdown("quality")}
                      copy={groupCopy}
                    />
                  ) : (
                    <ModelParameterControls
                      inline
                      inputs={supplementalNonToggleInputs}
                      values={modelParameterValues}
                      onChange={handleModelParameterChange}
                    />
                  )}

                  {!groupedConfiguration && commonOptions.qualities.length > 0 && (
                    <VideoOptionControl
                      label={copy.modelControls.quality}
                      field={{
                        key: "quality",
                        value: selectedQuality,
                        options: commonOptions.qualities.map((value) => ({ value, label: String(value) })),
                      }}
                      open={openDropdown === "quality"}
                      onToggle={toggleDropdown("quality")}
                      onSelect={(option) => {
                        setSelectedQuality(option.value);
                        setOpenDropdown(null);
                      }}
                      copy={groupCopy}
                    />
                  )}

                  {commonOptions.aspectRatios.length > 0 && (
                    <VideoOptionControl
                      label={copy.dropdowns.aspectRatio}
                      hint={aspectRatioHelp}
                      field={{
                        key: "aspect_ratio",
                        value: selectedAr,
                        options: commonOptions.aspectRatios.map((value) => ({
                          value,
                          label: getVideoAspectRatioLabel(value, groupCopy),
                        })),
                      }}
                      open={openDropdown === "ar"}
                      onToggle={toggleDropdown("ar")}
                      onSelect={(option) => {
                        setSelectedAr(option.value);
                        setOpenDropdown(null);
                      }}
                      copy={groupCopy}
                    />
                  )}

                  {showEffect && (
                    <VideoOptionControl
                      label={copy.dropdowns.effectType}
                      field={{
                        key: "effect",
                        value: selectedEffect,
                        options: getEffectsForI2VModel(selectedModel).map((value) => ({ value, label: value })),
                      }}
                      open={openDropdown === "effect"}
                      onToggle={toggleDropdown("effect")}
                      onSelect={(option) => {
                        setSelectedEffect(option.value);
                        setOpenDropdown(null);
                      }}
                      copy={groupCopy}
                    />
                  )}

                  {commonOptions.durations.length > 0 && (
                    <VideoOptionControl
                      label={selectedWorkflowId === "extend_uploaded_video" ? groupCopy.extensionDuration : copy.dropdowns.duration}
                      field={{
                        key: "duration",
                        value: selectedDuration,
                        options: commonOptions.durations.map((value) => ({ value, label: getVideoDurationLabel(value, groupCopy) })),
                      }}
                      open={openDropdown === "duration"}
                      onToggle={toggleDropdown("duration")}
                      onSelect={(option) => {
                        setSelectedDuration(option.value);
                        setOpenDropdown(null);
                      }}
                      copy={groupCopy}
                    />
                  )}

                  {(groupedConfiguration ? Boolean(groupedResolution?.options.length || groupedResolution?.label) : commonOptions.resolutions.length > 0) && (
                    <div className="flex min-w-0 flex-col gap-2">
                      <VideoOptionControl
                        label={copy.dropdowns.resolution}
                        field={groupedConfiguration ? groupedResolution : {
                          key: "resolution",
                          value: selectedResolution,
                          options: commonOptions.resolutions.map((value) => ({ value, label: String(value) })),
                        }}
                        open={openDropdown === "resolution"}
                        onToggle={toggleDropdown("resolution")}
                        onSelect={groupedConfiguration ? handleGroupedResolutionChange : (option) => {
                          setSelectedResolution(option.value);
                          setOpenDropdown(null);
                        }}
                        copy={groupCopy}
                      />
                      {groupedConfiguration && groupedConfiguration.profile === "legacy" && groupedConfiguration.resolution !== "default" && (
                        <button type="button" onClick={() => handleGroupedOptionChange("resolution", "default")} className="self-start text-[11px] text-white/50 underline-offset-2 transition hover:text-white hover:underline light:!text-zinc-500 light:hover:!text-zinc-900">
                          {groupCopy.restoreDefaultResolution}
                        </button>
                      )}
                    </div>
                  )}

                  {supplementalToggleInputs.length > 0 && (
                    <ModelParameterControls
                      inline
                      inputs={supplementalToggleInputs}
                      values={modelParameterValues}
                      onChange={handleModelParameterChange}
                    />
                  )}

                  {supplementalAdvancedInputs.length > 0 && (
                    <ModelParameterControls
                      inline
                      inputs={supplementalAdvancedInputs}
                      values={modelParameterValues}
                      onChange={handleModelParameterChange}
                      advancedKeys={["seed"]}
                      advancedLabel={(groupedConfiguration ? groupCopy.advanced : null) || copy.modelControls.advanced || "Advanced"}
                    />
                  )}

                  {canUploadImageReference && (
                    <div className="flex min-w-0 flex-col justify-end">
                      <button
                        type="button"
                        onClick={() => setIsDrawModalOpen(true)}
                        className="flex h-11 w-full items-center justify-center rounded-lg border border-white/10 bg-[#111] px-3 text-xs font-medium text-white/70 transition hover:border-white/20 hover:text-white light:!border-zinc-200 light:!bg-white light:!text-zinc-700 light:hover:!border-zinc-300 light:hover:!text-zinc-900"
                      >
                        {copy.controls.draw}
                      </button>
                    </div>
                  )}
                </div>
              </section>
            )}

          </div>

          {/* Extend banner */}
          {continuationConfig ? (
            <div className="mx-3 rounded-lg border border-primary/10 bg-primary/5 px-3 py-2">
              {selectedVeoSource ? (
                <div className="flex min-w-0 flex-col gap-1.5 text-xs text-white/70">
                  <span className="font-medium">
                    {selectedVeoTool ? copy.veo.sourceVideo : continuationConfig.sourceLabel}
                  </span>
                  <div className="relative">
                    <button type="button" aria-haspopup="menu" aria-expanded={openDropdown === "veo-source"} onClick={toggleDropdown("veo-source")} className={`${promptControlClassName({ active: openDropdown === "veo-source", className: "w-full justify-between rounded-lg" })}`}>
                      <span className="min-w-0 truncate text-left">
                        {selectedVeoSource.prompt || (selectedVeoTool ? copy.veo.tools : selectedVeoSource.model)}
                      </span>
                      <PromptChevronIcon />
                    </button>
                    {openDropdown === "veo-source" && (
                      <PromptPopover fitViewport solid className="w-[min(360px,calc(100vw-2rem))] max-h-56" onClick={(event) => event.stopPropagation()}>
                        <PromptPopoverHeader>
                          {selectedVeoTool ? copy.veo.sourceVideo : continuationConfig.sourceLabel}
                        </PromptPopoverHeader>
                        <PromptMenuList>
                          {veoSources.map((entry, index) => (
                            <PromptMenuItem key={entry.requestId} selected={entry.requestId === selectedVeoSource.requestId} wrapDescription description={entry.prompt || entry.model} onClick={() => { setSelectedVeoSourceId(entry.requestId); setOpenDropdown(null); }}>
                              {`${index + 1}. ${entry.prompt || entry.model || "Source video"}`}
                            </PromptMenuItem>
                          ))}
                        </PromptMenuList>
                      </PromptPopover>
                    )}
                  </div>
                </div>
              ) : (
                <p className="text-xs text-white/60">
                  {selectedVeoTool ? copy.veo.sourceHelp[selectedVeoTool.key] : continuationConfig.emptySourceMessage}
                </p>
              )}
            </div>
          ) : isExtendMode && (
            <div className="flex items-center gap-2 px-3 py-1.5 mx-3 bg-primary/5 border border-primary/10 rounded-lg text-[10px] text-primary/80 font-medium tracking-tight">
              <FiArrowRight size={13} aria-hidden="true" />
              <span>{hasContinuationSource
                ? copy.extend.continuingGeneration.replace('{family}', selectedFamily.name)
                : copy.errors.noContinuationSource.replace("{family}", selectedFamily.name)}</span>
            </div>
          )}

          {groupedConfiguration && selectedVariant.model.aspectRatioMode === "inherited" && (
            <p className="px-2 text-[10px] text-white/40">{groupCopy.inheritedFormat}</p>
          )}
          {groupedConfiguration && selectedWorkflowId === "extend_uploaded_video" && groupedResolution.options.length === 0 && (
            <p className="px-2 text-[10px] text-white/40">{groupCopy.inheritedVideoResolution}</p>
          )}
          {groupedResolution?.label && (
            <p className="px-2 text-[10px] text-white/40">{groupCopy.resolutionUnknown}</p>
          )}


          </div>

          {openDropdown === "model" && (
            <PromptPopover
              ref={modelPickerRef}
              role="dialog"
              aria-label={copy.dropdowns.model}
              onClick={(event) => event.stopPropagation()}
              positionClassName="fixed inset-x-0 top-[112px] bottom-[77px] z-[80] xl:absolute xl:inset-x-0 xl:top-12 xl:bottom-[77px] xl:z-50"
              className="!flex !min-h-0 !w-auto !max-w-none !max-h-none !flex-col !overflow-hidden !rounded-none !p-4 !shadow-none !backdrop-blur-none !bg-[#0c0c0f] light:!bg-white xl:!w-full"
              solid
            >
              <PromptPopoverHeader className="flex items-center justify-between">
                <span>{copy.dropdowns.model}</span>
                <button
                  type="button"
                  aria-label="Close model picker"
                  onClick={() => setOpenDropdown(null)}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-white/55 transition hover:bg-white/5 hover:text-white light:!text-zinc-500 light:hover:!bg-zinc-100 light:hover:!text-zinc-900"
                >
                  <FiX size={15} aria-hidden="true" />
                </button>
              </PromptPopoverHeader>
              <ModelDropdown
                selectedModel={selectedModel}
                onSelect={handleModelSelect}
                onClose={() => setOpenDropdown(null)}
                copy={copy}
              />
            </PromptPopover>
          )}

            {/* Generate button */}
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
              disabled={generating || mediaUploading || (selectedTool?.group === "continueGenerated" && !hasContinuationSource) || (Boolean(continuationConfig) && !selectedVeoSource)}
            >
              {generating ? (
                <>
                  <span className="animate-spin inline-block text-black">
                    ◌
                  </span>{" "}
                  {copy.controls.generating}
                </>
              ) : (
                <>
                  <span>{copy.controls.generate}</span>
                  <GenerationCost {...buildCostRequest()} />
                </>
              )}
            </PromptAction>
          </div>
      </aside>

      {/* ── FULLSCREEN VIDEO MODAL ── */}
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
          <video 
            src={fullscreenUrl} 
            controls 
            autoPlay 
            loop 
            className="max-w-[95vw] max-h-[95vh] rounded-2xl shadow-2xl object-contain animate-scale-up" 
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}

      <DrawModal
        isOpen={isDrawModalOpen}
        onClose={() => setIsDrawModalOpen(false)}
        apiKey={apiKey}
        batchSize={1}
        onAddHistoryItem={handleDrawReference}
      />
      <Toaster toasterId="video-studio" position="top-right" containerStyle={{ zIndex: 99999 }} toastOptions={{ duration: 5000, style: { background: '#18181b', color: '#ffffff', border: '1px solid rgba(255,255,255,0.15)', fontSize: '13px', borderRadius: '12px', boxShadow: '0 10px 30px rgba(0,0,0,0.6)', maxWidth: '440px', wordBreak: 'break-word', whiteSpace: 'pre-wrap', padding: '12px 16px' } }} />
    </div>
  );
}
