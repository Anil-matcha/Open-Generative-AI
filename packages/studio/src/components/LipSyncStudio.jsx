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
  FiMaximize2,
  FiMusic,
  FiPause,
  FiPlay,
  FiSearch,
  FiTrash2,
  FiUploadCloud,
  FiVideo,
  FiX,
} from "react-icons/fi";
import { processLipSync, uploadFile } from "../muapi.js";
import { formatErrorMessage } from "../utils/formatError.js";
import {
  buildLipSyncPayload,
  getLipSyncEnumOptions,
  getLipSyncNumericSpec,
  getLipSyncPreviewMedia,
  getLipSyncRequiredFields,
  groupLipSyncModelsByProvider,
  resolveLipSyncProvider,
  sanitizeLipSyncParams,
  validateLipSyncParams,
} from "../utils/lipSyncParams.js";
import { scopedPersistKey, migrateLegacyPersistKey } from "../persistKey.js";
import MobileGenerationActions, {
  GenerationCopyButtons,
} from "./MobileGenerationActions.jsx";
import UploadedMediaDropdown, {
  useUploadedMediaLibrary,
} from "./UploadedMediaDropdown.jsx";
import {
  lipsyncModels,
  imageLipSyncModels,
  videoLipSyncModels,
  getLipSyncModelById,
} from "../models.js";
import { GenerationCost } from "../costEstimate.js";
import en from "../messages/en/lipSyncStudio.json";
import zh from "../messages/zh/lipSyncStudio.json";
import cs from "../messages/cs/lipSyncStudio.json";
import { resolveCopy } from "../i18nUtils";

const UPLOAD_STATE = {
  IDLE: "idle",
  UPLOADING: "uploading",
  READY: "ready",
};

const FIELD_INPUT_CLASS =
  "w-full rounded-lg border border-white/10 bg-[#0d0d0e] px-3 py-2 text-xs text-white outline-none transition placeholder:text-white/35 focus:border-[#edff52]/60 light:!border-zinc-200 light:!bg-zinc-50 light:!text-zinc-900 light:placeholder:!text-zinc-400";

const isAudioFile = (file) => {
  if (!file) return false;
  if (file.type && file.type.startsWith("audio/")) return true;
  const ext = file.name?.split(".").pop()?.toLowerCase();
  return ["mp3", "wav", "ogg", "m4a", "aac", "flac", "wma"].includes(ext);
};

const isImageFile = (file) => {
  if (!file) return false;
  if (file.type && file.type.startsWith("image/")) return true;
  const ext = file.name?.split(".").pop()?.toLowerCase();
  return ["jpg", "jpeg", "png", "webp", "avif", "gif", "bmp"].includes(ext);
};

const isVideoFile = (file) => {
  if (!file) return false;
  if (file.type && file.type.startsWith("video/")) return true;
  const ext = file.name?.split(".").pop()?.toLowerCase();
  return ["mp4", "mov", "webm", "mkv", "avi"].includes(ext);
};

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

// ---------------------------------------------------------------------------
// Viewport-safe 'i' Info Tooltip
// ---------------------------------------------------------------------------
function InfoTooltip({ text, label }) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState({ top: 0, left: 0, below: false, width: 256 });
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
    const left = Math.min(Math.max(12, rect.left - 8), window.innerWidth - width - 12);
    setCoords({ top, left, below, width });
  };

  const show = () => {
    updateCoords();
    setOpen(true);
  };

  const hide = () => setOpen(false);

  return (
    <span className="relative inline-flex items-center">
      <button
        ref={triggerRef}
        type="button"
        aria-label={label ? `${label}: ${text}` : text}
        aria-describedby={open ? tooltipId : undefined}
        onMouseEnter={show}
        onMouseLeave={hide}
        onFocus={show}
        onBlur={hide}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (open) hide();
          else show();
        }}
        className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-white/40 transition-colors hover:bg-white/[0.08] hover:text-[#edff52] focus-visible:text-[#edff52] focus-visible:outline-none light:!text-zinc-400 light:hover:!bg-zinc-200/70 light:hover:!text-[#718400]"
      >
        <FiInfo size={12} aria-hidden="true" />
      </button>
      {open && (
        <span
          id={tooltipId}
          role="tooltip"
          style={{
            position: "fixed",
            top: coords.top,
            left: coords.left,
            width: coords.width,
            transform: coords.below ? "translateY(0)" : "translateY(-100%)",
          }}
          className="pointer-events-none z-[120] rounded-lg border border-zinc-200 bg-white px-3 py-2 text-[11px] font-normal normal-case tracking-normal leading-relaxed text-zinc-900 shadow-2xl light:!border-zinc-700 light:!bg-zinc-900 light:!text-white"
        >
          {text}
        </span>
      )}
    </span>
  );
}

function FieldLabel({ label, required = false, description, htmlFor }) {
  return (
    <div className="flex min-w-0 items-center gap-1.5">
      <label
        htmlFor={htmlFor}
        className="truncate text-xs font-medium text-white/65 light:!text-zinc-600"
      >
        {label}
        {required && (
          <span className="ml-1 text-[#edff52] light:!text-[#718400]" aria-hidden="true">
            *
          </span>
        )}
      </label>
      <InfoTooltip text={description} label={label} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Media Dropzone Card (Portrait Image, Source Video, or Audio Track)
// ---------------------------------------------------------------------------
function MediaDropzone({
  mediaKind,
  label,
  accept,
  promptText,
  hintText,
  uploadState,
  progress,
  fileName,
  previewUrl,
  required = false,
  invalid = false,
  description,
  onUpload,
  onClear,
  copy = en,
}) {
  const inputRef = useRef(null);
  const audioRef = useRef(null);
  const dragCounterRef = useRef(0);
  const [isDragging, setIsDragging] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);

  useEffect(() => {
    if (uploadState !== UPLOAD_STATE.READY) {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
      }
      setIsPlaying(false);
    }
  }, [uploadState, previewUrl]);

  const togglePlayAudio = (e) => {
    e.stopPropagation();
    if (!audioRef.current) return;
    if (isPlaying) audioRef.current.pause();
    else audioRef.current.play().catch(console.warn);
  };

  const isAccepted = (file) => {
    if (mediaKind === "audio") return isAudioFile(file);
    if (mediaKind === "video") return isVideoFile(file);
    return isImageFile(file);
  };

  const KindIcon = mediaKind === "video" ? FiVideo : mediaKind === "image" ? FiImage : FiMusic;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <FieldLabel label={label} required={required} description={description} />
        {uploadState === UPLOAD_STATE.READY && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (audioRef.current) {
                audioRef.current.pause();
                audioRef.current.currentTime = 0;
              }
              setIsPlaying(false);
              onClear();
            }}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-red-400 transition-colors hover:text-red-300"
          >
            <FiTrash2 size={11} aria-hidden="true" />
            {copy.media.clear}
          </button>
        )}
      </div>

      <div
        role="button"
        tabIndex={0}
        onClick={() => {
          if (uploadState === UPLOAD_STATE.IDLE) inputRef.current?.click();
          else if (uploadState === UPLOAD_STATE.READY && mediaKind === "audio") {
            if (audioRef.current) {
              if (isPlaying) audioRef.current.pause();
              else audioRef.current.play().catch(console.warn);
            }
          }
        }}
        onKeyDown={(e) => {
          if ((e.key === "Enter" || e.key === " ") && uploadState === UPLOAD_STATE.IDLE) {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDragEnter={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (uploadState !== UPLOAD_STATE.IDLE) return;
          dragCounterRef.current += 1;
          if (e.dataTransfer?.items?.length) setIsDragging(true);
        }}
        onDragLeave={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (uploadState !== UPLOAD_STATE.IDLE) return;
          dragCounterRef.current -= 1;
          if (dragCounterRef.current <= 0) {
            dragCounterRef.current = 0;
            setIsDragging(false);
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          e.stopPropagation();
        }}
        onDrop={(e) => {
          e.preventDefault();
          e.stopPropagation();
          dragCounterRef.current = 0;
          setIsDragging(false);
          if (uploadState === UPLOAD_STATE.UPLOADING) return;
          const files = Array.from(e.dataTransfer?.files || []).filter(isAccepted);
          if (files.length > 0) onUpload(files);
        }}
        className={`group relative flex items-center gap-3 rounded-lg border px-3 py-2.5 transition-colors cursor-pointer ${
          isDragging
            ? "border-[#edff52] bg-[#edff52]/10"
            : uploadState === UPLOAD_STATE.READY
              ? "border-[#edff52]/40 bg-[#edff52]/[0.06] light:!border-[#718400]/40 light:!bg-[#718400]/[0.06]"
              : invalid
                ? "border-dashed border-red-400/70 bg-red-500/[0.06] light:!border-red-500 light:!bg-red-50"
                : "border-dashed border-white/15 bg-white/[0.02] hover:border-[#edff52]/45 hover:bg-white/[0.04] light:!border-zinc-300 light:!bg-zinc-50 light:hover:!border-[#718400]/50 light:hover:!bg-zinc-100"
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept={accept}
          className="hidden"
          onClick={(e) => e.stopPropagation()}
          onChange={(e) => {
            const files = Array.from(e.target.files || []);
            e.target.value = "";
            if (files.length > 0) onUpload(files);
          }}
        />

        {uploadState === UPLOAD_STATE.IDLE && (
          <>
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/[0.06] text-white/60 transition-colors group-hover:text-[#edff52] light:!bg-zinc-100 light:!text-zinc-500 light:group-hover:!text-[#718400]">
              <FiUploadCloud size={16} aria-hidden="true" />
            </span>
            <div className="min-w-0 text-left">
              <div className="truncate text-xs font-medium text-white/85 light:!text-zinc-800">
                {promptText}
              </div>
              <div className="mt-0.5 text-[10px] text-white/45 light:!text-zinc-500">
                {hintText}
              </div>
            </div>
          </>
        )}

        {uploadState === UPLOAD_STATE.UPLOADING && (
          <div className="flex w-full items-center gap-3">
            <FiLoader size={16} className="shrink-0 animate-spin text-[#edff52] light:!text-[#718400]" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <div className="mb-1 flex justify-between text-[11px] font-medium text-white/85 light:!text-zinc-800">
                <span>{copy.media.uploading}</span>
                <span>{progress}%</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-white/10 light:!bg-zinc-200">
                <div
                  className="h-full bg-[#edff52] transition-all duration-300 light:!bg-[#718400]"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          </div>
        )}

        {uploadState === UPLOAD_STATE.READY && (
          <>
            {mediaKind === "image" && previewUrl ? (
              <img
                src={previewUrl}
                alt={fileName || label}
                className="h-9 w-9 shrink-0 rounded-md border border-white/15 object-cover light:!border-zinc-300"
              />
            ) : mediaKind === "video" && previewUrl ? (
              <video
                src={previewUrl}
                muted
                className="h-9 w-9 shrink-0 rounded-md border border-white/15 object-cover light:!border-zinc-300"
              />
            ) : (
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-[#edff52]/15 text-[#edff52] light:!bg-[#718400]/15 light:!text-[#718400]">
                {mediaKind === "audio" && previewUrl ? (
                  <>
                    <audio
                      ref={audioRef}
                      src={previewUrl}
                      onEnded={() => setIsPlaying(false)}
                      onPause={() => setIsPlaying(false)}
                      onPlay={() => setIsPlaying(true)}
                    />
                    <button
                      type="button"
                      onClick={togglePlayAudio}
                      aria-label={isPlaying ? copy.media.pause : copy.media.play}
                      className="flex h-full w-full items-center justify-center"
                    >
                      {isPlaying ? <FiPause size={14} /> : <FiPlay size={14} className="ml-0.5" />}
                    </button>
                  </>
                ) : (
                  <KindIcon size={16} aria-hidden="true" />
                )}
              </span>
            )}
            <div className="min-w-0 flex-1 text-left">
              <div className="truncate text-xs font-medium text-white light:!text-zinc-900">
                {fileName || label}
              </div>
              <div className="text-[10px] font-medium text-[#edff52] light:!text-[#718400]">
                {copy.media.ready}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Searchable Enum Dropdown (matches Image, Video & Audio Studios)
// ---------------------------------------------------------------------------
function LipSyncEnumDropdown({ label, schema, value, onChange, copy = en, required = false }) {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState("");
  const containerRef = useRef(null);

  const options = useMemo(() => getLipSyncEnumOptions(schema), [schema]);
  const showSearch = options.length > 8;
  const filteredOptions = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(q) ||
        String(opt.value).toLowerCase().includes(q),
    );
  }, [options, search]);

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

  const hasValue = value !== undefined && value !== null && value !== "";
  const matchedOption = options.find((opt) => String(opt.value) === String(value));
  const selectedLabel = matchedOption?.label ?? (hasValue ? String(value) : copy.model.selectOption);

  return (
    <div ref={containerRef} className="relative space-y-1.5">
      <FieldLabel label={label} required={required} description={schema?.description} />
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        onClick={() => {
          setSearch("");
          setIsOpen((prev) => !prev);
        }}
        className={`flex py-2 w-full min-w-0 items-center justify-between gap-3 rounded-lg border px-3 text-left text-sm outline-none transition ${
          isOpen
            ? "border-[#edff52]/55 bg-[#edff52]/[0.06] text-white light:!border-[#718400]/45 light:!bg-[#718400]/[0.06] light:!text-zinc-900"
            : "border-white/10 bg-[#111] text-white hover:border-white/20 light:!border-zinc-200 light:!bg-white light:!text-zinc-900 light:hover:!border-zinc-300"
        }`}
      >
        <span className={`min-w-0 truncate text-sm ${hasValue ? "" : "text-white/40 light:!text-zinc-400"}`}>
          {selectedLabel}
        </span>
        <FiChevronDown
          aria-hidden="true"
          className={`shrink-0 text-current/50 transition-transform ${isOpen ? "rotate-180" : ""}`}
        />
      </button>

      {isOpen && (
        <div className="audio-dropdown-panel absolute left-0 right-0 z-50 mt-1.5 rounded-lg border border-white/10 bg-[#141417] p-1.5 shadow-2xl light:!border-zinc-200 light:!bg-white">
          {showSearch && (
            <div className="relative mb-1.5">
              <FiSearch className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-white/35 light:!text-zinc-400" size={12} aria-hidden="true" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={copy.model.searchOptions}
                aria-label={copy.model.searchOptions}
                className="w-full rounded-md border border-white/10 bg-[#0d0d0e] py-1.5 pl-8 pr-2.5 text-xs text-white outline-none placeholder:text-white/35 focus:border-[#edff52]/60 light:!border-zinc-200 light:!bg-zinc-50 light:!text-zinc-900"
              />
            </div>
          )}
          <div className="flex max-h-56 flex-col gap-0.5 overflow-y-auto custom-scrollbar">
            {filteredOptions.map((opt) => {
              const isSelected = hasValue && String(value) === String(opt.value);
              return (
                <button
                  key={String(opt.value)}
                  type="button"
                  onClick={() => {
                    onChange(opt.value);
                    setIsOpen(false);
                  }}
                  className={`flex min-h-8 w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-xs font-medium transition ${
                    isSelected
                      ? "bg-[#edff52]/10 text-[#edff52] light:!bg-[#718400]/[0.08] light:!text-[#718400]"
                      : "text-white/75 hover:bg-white/[0.06] hover:text-white light:!text-zinc-700 light:hover:!bg-zinc-100 light:hover:!text-zinc-900"
                  }`}
                >
                  <span className="truncate">{opt.label}</span>
                  {isSelected && <FiCheck size={12} className="shrink-0" aria-hidden="true" />}
                </button>
              );
            })}
            {filteredOptions.length === 0 && (
              <p className="px-3 py-3 text-center text-xs text-white/45 light:!text-zinc-500">
                {copy.model.noOptions}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Full-Sidebar Provider-Grouped LipSync Model Picker
// ---------------------------------------------------------------------------
function LipSyncModelPicker({ selectedModelId, onSelect, onClose, copy = en }) {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const selectedModel = getLipSyncModelById(selectedModelId);
  const selectedProviderId = resolveLipSyncProvider(selectedModel).id;
  const [expandedProviders, setExpandedProviders] = useState(
    () => new Set([selectedProviderId]),
  );

  const categories = [
    { id: "all", label: copy.modes.all },
    { id: "image", label: copy.modes.portraitImage },
    { id: "video", label: copy.modes.video },
  ];
  const activeCategory = categories.find((c) => c.id === category) || categories[0];

  const filteredModels = useMemo(() => {
    const q = search.trim().toLowerCase();
    return lipsyncModels.filter((model) => {
      if (category !== "all" && model.category !== category) return false;
      if (!q) return true;
      const provider = resolveLipSyncProvider(model);
      const haystack = `${model.name} ${model.id} ${provider.name} ${model.description || ""}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [search, category]);

  const groupedProviders = useMemo(
    () => groupLipSyncModelsByProvider(filteredModels),
    [filteredModels],
  );

  const toggleProvider = (providerId) => {
    setExpandedProviders((current) => {
      const next = new Set(current);
      if (next.has(providerId)) next.delete(providerId);
      else next.add(providerId);
      return next;
    });
  };

  const modelsSuffix = copy.model.modelsSuffix || "models";

  return (
    <div
      role="dialog"
      aria-label={copy.model.dropdownTitle}
      onClick={(e) => e.stopPropagation()}
      className="fixed inset-x-0 top-[112px] bottom-[77px] z-[80] flex min-h-0 flex-col overflow-hidden bg-[#0c0c0f] p-4 xl:absolute xl:inset-x-0 xl:top-12 xl:bottom-[77px] xl:z-50 light:!bg-white"
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-white/65 light:!text-zinc-600">
          {copy.model.dropdownTitle}
        </span>
        <button
          type="button"
          aria-label={copy.model.close}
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
            <FiSearch className="shrink-0 text-white/40 light:!text-zinc-400" size={14} aria-hidden="true" />
            <input
              type="text"
              placeholder={copy.model.searchModels}
              aria-label={copy.model.searchModels}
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
          {groupedProviders.length === 0 ? (
            <div className="py-6 text-center text-xs text-white/40 light:!text-zinc-500">
              {copy.model.noModelsFound}
            </div>
          ) : (
            groupedProviders.map((group) => {
              const isExpanded = Boolean(search.trim()) || expandedProviders.has(group.id);
              const groupDomId = `lipsync-model-provider-${group.id}`;
              return (
                <section
                  key={group.id}
                  className="shrink-0 overflow-hidden rounded-lg border border-white/[0.08] bg-[#111112] light:!border-zinc-200 light:!bg-white"
                >
                  <button
                    type="button"
                    aria-expanded={isExpanded}
                    aria-controls={groupDomId}
                    aria-label={`${group.name}, ${group.models.length} ${modelsSuffix}`}
                    onClick={() => toggleProvider(group.id)}
                    className="flex w-full min-w-0 items-center gap-2.5 px-2.5 py-2 text-left transition-colors hover:bg-white/[0.04] light:hover:!bg-zinc-50"
                  >
                    <span
                      className={`flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-lg border text-[10px] font-medium ${group.bg} light:!border-zinc-200 light:!bg-zinc-100 light:!text-zinc-700`}
                    >
                      {group.logo ? (
                        <img
                          src={group.logo}
                          alt=""
                          aria-hidden="true"
                          className={`h-full w-full object-contain p-1 ${group.invert ? "invert" : ""}`}
                        />
                      ) : (
                        group.text
                      )}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-xs font-medium text-white light:!text-zinc-900">
                      {group.name}
                    </span>
                    <span className="rounded-full bg-white/[0.06] px-1.5 py-0.5 text-[10px] text-white/50 light:!bg-zinc-100 light:!text-zinc-500">
                      {group.models.length}
                    </span>
                    <FiChevronDown
                      className={`shrink-0 text-white/45 transition-transform light:!text-zinc-500 ${isExpanded ? "rotate-180" : ""}`}
                      size={14}
                      aria-hidden="true"
                    />
                  </button>
                  {isExpanded && (
                    <div
                      id={groupDomId}
                      role="group"
                      aria-label={group.name}
                      className="space-y-0.5 border-t border-white/[0.06] p-1 light:!border-zinc-100"
                    >
                      {group.models.map((model) => {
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

// ---------------------------------------------------------------------------
// Main LipSync Studio Component
// ---------------------------------------------------------------------------
export default function LipSyncStudio({
  apiKey,
  onGenerationStart,
  onGenerationEnd,
  onGenerationComplete,
  onGenerationError,
  historyItems,
  droppedFiles,
  onFilesHandled,
  onNavigateTab,
  locale = "en",
}) {
  const copy = useMemo(() => resolveCopy(en, { zh, cs }[locale], locale), [locale]);
  const LEGACY_PERSIST_KEY = "hg_lipsync_studio_persistent";
  const PERSIST_KEY = scopedPersistKey(LEGACY_PERSIST_KEY, apiKey);
  const LIBRARY_PERSIST_KEY = scopedPersistKey("hg_lipsync_studio_library_v1", apiKey);
  useEffect(() => {
    migrateLegacyPersistKey(LEGACY_PERSIST_KEY, PERSIST_KEY);
  }, [PERSIST_KEY]);

  const firstModel = imageLipSyncModels[0] || lipsyncModels[0];
  const [selectedModelId, setSelectedModelId] = useState(firstModel?.id ?? "");
  const [inputMode, setInputMode] = useState(firstModel?.category === "video" ? "video" : "image");
  const [params, setParams] = useState(() =>
    sanitizeLipSyncParams(firstModel, {}, { preservePrompt: false }),
  );

  // Media uploads
  const [imageState, setImageState] = useState(UPLOAD_STATE.IDLE);
  const [imageName, setImageName] = useState("");
  const [imageUrl, setImageUrl] = useState(null);
  const [imageProgress, setImageProgress] = useState(0);

  const [videoState, setVideoState] = useState(UPLOAD_STATE.IDLE);
  const [videoName, setVideoName] = useState("");
  const [videoUrl, setVideoUrl] = useState(null);
  const [videoProgress, setVideoProgress] = useState(0);

  const [audioState, setAudioState] = useState(UPLOAD_STATE.IDLE);
  const [audioName, setAudioName] = useState("");
  const [audioUrl, setAudioUrl] = useState(null);
  const [audioProgress, setAudioProgress] = useState(0);
  const {
    images: uploadedImages,
    videos: uploadedVideos,
    audio: uploadedAudios,
    recordMedia,
    deleteMedia,
  } = useUploadedMediaLibrary(apiKey);

  // Workspace UI
  const [modelPickerOpen, setModelPickerOpen] = useState(false);
  const [workspaceView, setWorkspaceView] = useState("history"); // 'history' | 'library' | 'how'
  const [showModelExamples, setShowModelExamples] = useState(true);
  const [historyQuery, setHistoryQuery] = useState("");
  const [historyLayout, setHistoryLayout] = useState("grid");
  const [savedLibrary, setSavedLibrary] = useState([]);
  const [restoredLibraryKey, setRestoredLibraryKey] = useState(null);
  const [armedDeleteId, setArmedDeleteId] = useState(null);
  const [failedImages, setFailedImages] = useState(() => new Set());
  const [fullscreenUrl, setFullscreenUrl] = useState(null);

  // Generation state
  const [isGenerating, setIsGenerating] = useState(false);
  const [validationError, setValidationError] = useState(null);
  const [generateError, setGenerateError] = useState(null);
  const [activeResultUrl, setActiveResultUrl] = useState(null);
  const [view, setView] = useState("input"); // 'input' | 'result'

  const [internalHistory, setInternalHistory] = useState([]);
  const history = historyItems ?? internalHistory;
  const hasRestored = useRef(false);

  const selectedModel = getLipSyncModelById(selectedModelId) || firstModel;
  const selectedProvider = resolveLipSyncProvider(selectedModel);
  const requiredFields = useMemo(
    () => new Set(getLipSyncRequiredFields(selectedModel)),
    [selectedModel],
  );

  useEffect(() => {
    if (!validationError) return;
    const remaining = validateLipSyncParams(
      selectedModel,
      { audioUrl, imageUrl, videoUrl, params },
      copy.errors,
    );
    if (!remaining) setValidationError(null);
  }, [validationError, selectedModel, audioUrl, imageUrl, videoUrl, params, copy.errors]);

  // Load saved library
  useEffect(() => {
    try {
      const storedLib = JSON.parse(localStorage.getItem(LIBRARY_PERSIST_KEY) || "[]");
      setSavedLibrary(Array.isArray(storedLib) ? storedLib.slice(0, 60) : []);
    } catch {
      setSavedLibrary([]);
    }
    setRestoredLibraryKey(LIBRARY_PERSIST_KEY);
  }, [LIBRARY_PERSIST_KEY]);

  useEffect(() => {
    if (restoredLibraryKey !== LIBRARY_PERSIST_KEY) return;
    try {
      localStorage.setItem(LIBRARY_PERSIST_KEY, JSON.stringify(savedLibrary.slice(0, 60)));
    } catch (err) {
      console.warn("Failed to save LipSyncStudio library:", err);
    }
  }, [LIBRARY_PERSIST_KEY, savedLibrary, restoredLibraryKey]);

  // Persistence: Load
  useEffect(() => {
    hasRestored.current = false;
    try {
      const stored = localStorage.getItem(PERSIST_KEY);
      if (stored) {
        const data = JSON.parse(stored);
        const restoredModel =
          (data.selectedModelId && getLipSyncModelById(data.selectedModelId)) || firstModel;
        if (restoredModel) {
          setSelectedModelId(restoredModel.id);
          setInputMode(restoredModel.category === "video" ? "video" : "image");
          const savedParams = data.params || {
            prompt: data.prompt || "",
            resolution: data.selectedResolution,
          };
          setParams(sanitizeLipSyncParams(restoredModel, savedParams, { preservePrompt: true }));
        }
        if (data.imageUrl) {
          setImageUrl(data.imageUrl);
          setImageState(UPLOAD_STATE.READY);
        }
        if (data.videoUrl) {
          setVideoUrl(data.videoUrl);
          setVideoState(UPLOAD_STATE.READY);
        }
        if (data.audioUrl) {
          setAudioUrl(data.audioUrl);
          setAudioState(UPLOAD_STATE.READY);
        }
        if (data.imageName) setImageName(data.imageName);
        if (data.videoName) setVideoName(data.videoName);
        if (data.audioName) setAudioName(data.audioName);
        if (Array.isArray(data.internalHistory)) {
          setInternalHistory(data.internalHistory);
          if (data.internalHistory.length > 0) setShowModelExamples(false);
        }
        if (data.activeResultUrl) {
          setActiveResultUrl(data.activeResultUrl);
          setShowModelExamples(false);
        }
        if (data.view) setView(data.view);
      }
    } catch (err) {
      console.warn("Failed to load LipSyncStudio persistence:", err);
    } finally {
      hasRestored.current = true;
    }
  }, [PERSIST_KEY, firstModel]);

  // Persistence: Save
  useEffect(() => {
    if (!hasRestored.current) return;
    const timer = setTimeout(() => {
      try {
        const state = {
          inputMode,
          selectedModelId,
          params,
          imageUrl,
          imageName,
          videoUrl,
          videoName,
          audioUrl,
          audioName,
          internalHistory,
          activeResultUrl,
          view,
        };
        localStorage.setItem(PERSIST_KEY, JSON.stringify(state));
      } catch (err) {
        console.warn("Failed to save LipSyncStudio persistence:", err);
      }
    }, 500);
    return () => clearTimeout(timer);
  }, [
    PERSIST_KEY,
    inputMode,
    selectedModelId,
    params,
    imageUrl,
    imageName,
    videoUrl,
    videoName,
    audioUrl,
    audioName,
    internalHistory,
    activeResultUrl,
    view,
  ]);

  // Escape closes picker or fullscreen modal
  useEffect(() => {
    const handleEscape = (e) => {
      if (e.key !== "Escape") return;
      if (fullscreenUrl) setFullscreenUrl(null);
      else if (modelPickerOpen) setModelPickerOpen(false);
    };
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [fullscreenUrl, modelPickerOpen]);

  // Upload handlers
  const handleImageUpload = useCallback(
    async (files) => {
      const file = Array.isArray(files) ? files[0] : files;
      if (!file) return;
      if (file.size > 10 * 1024 * 1024) {
        toast.error(copy.errors.imageTooLarge, { toasterId: "lipsync-studio" });
        return;
      }
      setImageState(UPLOAD_STATE.UPLOADING);
      setImageProgress(0);
      try {
        const url = await uploadFile(apiKey, file, (pct) => setImageProgress(pct));
        setImageUrl(url);
        setImageName(file.name);
        setImageState(UPLOAD_STATE.READY);
        recordMedia("images", url, file.name);
      } catch (err) {
        setImageState(UPLOAD_STATE.IDLE);
        toast.error(copy.errors.imageUploadFailed.replace("{message}", err.message), { toasterId: "lipsync-studio" });
      } finally {
        setImageProgress(0);
      }
    },
    [apiKey, copy, recordMedia],
  );

  const handleVideoUpload = useCallback(
    async (files) => {
      const file = Array.isArray(files) ? files[0] : files;
      if (!file) return;
      if (file.size > 50 * 1024 * 1024) {
        toast.error(copy.errors.videoTooLarge, { toasterId: "lipsync-studio" });
        return;
      }
      setVideoState(UPLOAD_STATE.UPLOADING);
      setVideoProgress(0);
      try {
        const url = await uploadFile(apiKey, file, (pct) => setVideoProgress(pct));
        setVideoUrl(url);
        setVideoName(file.name);
        setVideoState(UPLOAD_STATE.READY);
        recordMedia("videos", url, file.name);
      } catch (err) {
        setVideoState(UPLOAD_STATE.IDLE);
        toast.error(copy.errors.videoUploadFailed.replace("{message}", err.message), { toasterId: "lipsync-studio" });
      } finally {
        setVideoProgress(0);
      }
    },
    [apiKey, copy, recordMedia],
  );

  const handleAudioUpload = useCallback(
    async (files) => {
      const file = Array.isArray(files) ? files[0] : files;
      if (!file) return;
      if (file.size > 10 * 1024 * 1024) {
        toast.error(copy.errors.audioTooLarge, { toasterId: "lipsync-studio" });
        return;
      }
      setAudioState(UPLOAD_STATE.UPLOADING);
      setAudioProgress(0);
      try {
        const url = await uploadFile(apiKey, file, (pct) => setAudioProgress(pct));
        setAudioUrl(url);
        setAudioName(file.name);
        setAudioState(UPLOAD_STATE.READY);
        recordMedia("audio", url, file.name);
      } catch (err) {
        setAudioState(UPLOAD_STATE.IDLE);
        toast.error(copy.errors.audioUploadFailed.replace("{message}", err.message), { toasterId: "lipsync-studio" });
      } finally {
        setAudioProgress(0);
      }
    },
    [apiKey, copy, recordMedia],
  );

  // Apply model change (syncs mode & resets incompatible parameters)
  const applyModelSelection = useCallback((model) => {
    if (!model) return;
    setSelectedModelId(model.id);
    setInputMode(model.category === "video" ? "video" : "image");
    setParams((prev) => sanitizeLipSyncParams(model, prev, { preservePrompt: true }));
  }, []);

  const switchMode = useCallback(
    (mode) => {
      if (mode === inputMode) return;
      setInputMode(mode);
      const list = mode === "video" ? videoLipSyncModels : imageLipSyncModels;
      if (list[0]) applyModelSelection(list[0]);
    },
    [inputMode, applyModelSelection],
  );

  // Dropped files handler
  useEffect(() => {
    if (!droppedFiles || droppedFiles.length === 0) return;
    const audioFiles = droppedFiles.filter(isAudioFile);
    const videoFiles = droppedFiles.filter(isVideoFile);
    const imageFiles = droppedFiles.filter(isImageFile);

    if (audioFiles.length > 0) handleAudioUpload(audioFiles[0]);
    if (videoFiles.length > 0) {
      if (inputMode !== "video") switchMode("video");
      handleVideoUpload(videoFiles[0]);
    } else if (imageFiles.length > 0) {
      if (inputMode !== "image") switchMode("image");
      handleImageUpload(imageFiles[0]);
    }
    onFilesHandled?.();
  }, [droppedFiles, onFilesHandled, inputMode, switchMode, handleAudioUpload, handleVideoUpload, handleImageUpload]);

  const savedEntryKeys = useMemo(
    () => new Set(savedLibrary.map((item) => String(item.id || item.url))),
    [savedLibrary],
  );

  const toggleSavedVideo = useCallback((entry) => {
    const key = String(entry.id || entry.url);
    setSavedLibrary((prev) => {
      const exists = prev.some((item) => String(item.id || item.url) === key);
      return exists
        ? prev.filter((item) => String(item.id || item.url) !== key)
        : [entry, ...prev].slice(0, 60);
    });
  }, []);

  const handleDeleteHistory = (entryKey) => {
    if (armedDeleteId !== entryKey) {
      setArmedDeleteId(entryKey);
      return;
    }
    setArmedDeleteId(null);
    setInternalHistory((prev) =>
      prev.filter((item, idx) => String(item.id || item.url || idx) !== entryKey),
    );
  };

  // Generation
  const lipSyncCostParams = useMemo(() => {
    if (!selectedModel) return null;
    if (validateLipSyncParams(selectedModel, { audioUrl, imageUrl, videoUrl, params })) {
      return null;
    }
    return {
      ...buildLipSyncPayload(selectedModel, {
        ...params,
        audio_url: audioUrl,
        image_url: imageUrl,
        video_url: videoUrl,
      }),
      model: selectedModel.id,
    };
  }, [selectedModel, audioUrl, imageUrl, videoUrl, params]);

  const handleGenerate = async () => {
    if (!selectedModel) return;
    const err = validateLipSyncParams(
      selectedModel,
      { audioUrl, imageUrl, videoUrl, params },
      copy.errors,
    );
    if (err) {
      setValidationError(err);
      toast.error(err, {
        id: "lipsync-validation",
        toasterId: "lipsync-studio",
      });
      return;
    }

    onGenerationStart?.();
    setIsGenerating(true);
    setValidationError(null);
    setGenerateError(null);
    setWorkspaceView("history");
    setShowModelExamples(false);

    try {
      const payload = {
        ...buildLipSyncPayload(selectedModel, {
          ...params,
          audio_url: audioUrl,
          image_url: imageUrl,
          video_url: videoUrl,
        }),
        model: selectedModel.id,
      };

      const res = await processLipSync(apiKey, payload);
      if (!res?.url) throw new Error(copy.errors.noUrlError);

      const entry = {
        id: res.id || Date.now().toString(),
        url: res.url,
        prompt: params.prompt || "",
        model: selectedModel.id,
        resolution: params.resolution || params.output_resolution || "",
        timestamp: new Date().toISOString(),
      };

      if (!historyItems) {
        setInternalHistory((prev) => [entry, ...prev].slice(0, 30));
      }

      setActiveResultUrl(res.url);
      setView("result");

      if (onGenerationComplete) {
        onGenerationComplete({
          url: res.url,
          model: selectedModel.id,
          prompt: params.prompt || "",
          type: "lipsync",
        });
      }
    } catch (e) {
      console.error("[LipSyncStudio]", e);
      const errMsg = formatErrorMessage(e, copy.errors.generationFailed);
      setGenerateError(errMsg);
      if (onGenerationError) onGenerationError(errMsg);
      else toast.error(errMsg, { toasterId: "lipsync-studio" });
    } finally {
      setIsGenerating(false);
      onGenerationEnd?.();
    }
  };

  const handleNew = () => {
    setView("input");
    setGenerateError(null);
    setActiveResultUrl(null);
  };

  const previewModels = useMemo(() => {
    const withPreview = lipsyncModels.filter((m) => getLipSyncPreviewMedia(m).url);
    return [
      ...withPreview.filter((m) => m.category === inputMode),
      ...withPreview.filter((m) => m.category !== inputMode),
    ];
  }, [inputMode]);

  const visibleHistory = useMemo(() => {
    const q = historyQuery.trim().toLowerCase();
    if (!q) return history;
    return history.filter((entry) =>
      [entry.prompt, entry.model, entry.resolution].some((v) =>
        String(v || "").toLowerCase().includes(q),
      ),
    );
  }, [history, historyQuery]);

  const markMediaFailed = useCallback((url) => {
    if (!url) return;
    setFailedImages((prev) => {
      if (prev.has(url)) return prev;
      const next = new Set(prev);
      next.add(url);
      return next;
    });
  }, []);

  const playPreviewVideo = (container) => {
    const video = container?.querySelector("video");
    if (!video) return;
    const promise = video.play();
    if (promise && typeof promise.catch === "function") promise.catch(() => {});
  };

  const pausePreviewVideo = (container) => {
    const video = container?.querySelector("video");
    if (!video) return;
    video.pause();
    try {
      video.currentTime = 0;
    } catch {
      // Ignore seek errors before metadata finishes loading
    }
  };

  const renderModelPreview = (
    model,
    { featured = false, className = "absolute inset-0 h-full w-full object-cover object-center" } = {},
  ) => {
    const preview = getLipSyncPreviewMedia(model);
    if (preview.isVideo && preview.url && !failedImages.has(preview.url)) {
      return (
        <video
          src={preview.url}
          poster={preview.posterUrl || undefined}
          aria-label={featured ? model?.name : undefined}
          autoPlay={featured}
          controls={featured}
          loop
          muted
          playsInline
          preload="metadata"
          onError={() => markMediaFailed(preview.url)}
          className={className}
        />
      );
    }
    const imageUrlFallback = preview.posterUrl || (!preview.isVideo ? preview.url : "");
    if (imageUrlFallback && !failedImages.has(imageUrlFallback)) {
      return (
        <img
          src={imageUrlFallback}
          alt={featured ? (model?.name || "") : ""}
          loading={featured ? "eager" : "lazy"}
          onError={() => markMediaFailed(imageUrlFallback)}
          className={className}
        />
      );
    }
    return null;
  };

  const dynamicParamEntries = useMemo(
    () =>
      Object.entries(selectedModel?.inputs || {}).filter(
        ([key]) => !["prompt", "image_url", "video_url", "audio_url"].includes(key),
      ),
    [selectedModel],
  );

  const isUploadingAny =
    imageState === UPLOAD_STATE.UPLOADING ||
    videoState === UPLOAD_STATE.UPLOADING ||
    audioState === UPLOAD_STATE.UPLOADING;

  return (
    <div className="video-studio-workspace relative flex h-full min-h-0 w-full flex-col overflow-x-hidden overflow-y-auto custom-scrollbar bg-[#09090a] text-white xl:flex-row xl:overflow-hidden light:!bg-slate-50 light:!text-zinc-900">
      {/* ─── LEFT SIDEBAR CONTROLS (matches Image, Video & Audio Studios) ─── */}
      <aside className={`${history.length > 0 ? "order-2 h-auto" : "order-1 h-full"} relative flex min-h-0 max-h-none w-full shrink-0 flex-col border-b border-white/[0.08] bg-[#101011] xl:order-1 xl:h-full xl:w-[clamp(350px,22vw,425px)] xl:border-b-0 xl:border-r light:!border-zinc-200 light:!bg-white`}>
        <nav
          className="scrollbar-none flex h-12 min-w-0 shrink-0 items-stretch gap-3 overflow-x-auto border-b border-white/[0.08] px-3 sm:gap-4 sm:px-4 light:!border-zinc-200"
          aria-label={copy.model.studioNavigation}
        >
          <button
            type="button"
            aria-pressed="false"
            onClick={() => onNavigateTab?.("video")}
            className="relative shrink-0 whitespace-nowrap text-xs font-medium text-white/55 transition-colors hover:text-white light:!text-zinc-500 light:hover:!text-zinc-900"
          >
            {copy.model.aiModelsTab}
          </button>
          <button
            type="button"
            aria-pressed="false"
            onClick={() => onNavigateTab?.("effects")}
            className="relative shrink-0 whitespace-nowrap text-xs font-medium text-white/55 transition-colors hover:text-white light:!text-zinc-500 light:hover:!text-zinc-900"
          >
            {copy.model.effectsTab}
          </button>
          <button
            type="button"
            aria-pressed="false"
            onClick={() => onNavigateTab?.("mixed-media")}
            className="relative shrink-0 whitespace-nowrap text-xs font-medium text-white/55 transition-colors hover:text-white light:!text-zinc-500 light:hover:!text-zinc-900"
          >
            {copy.model.mixedMediaTab || "Mixed Media"}
          </button>
          <button
            type="button"
            aria-pressed="true"
            onClick={() => {
              setModelPickerOpen(false);
              setWorkspaceView("history");
              setShowModelExamples(history.length === 0 && !activeResultUrl && !isGenerating);
            }}
            className="relative shrink-0 whitespace-nowrap text-xs font-medium text-[#edff52] transition-colors light:!text-[#718400]"
          >
            {copy.model.lipSyncTab}
            <span className="absolute inset-x-0 bottom-0 h-0.5 bg-[#edff52] light:!bg-[#718400]" />
          </button>
          <button
            type="button"
            aria-pressed="false"
            onClick={() => onNavigateTab?.("clipping")}
            className="relative shrink-0 whitespace-nowrap text-xs font-medium text-white/55 transition-colors hover:text-white light:!text-zinc-500 light:hover:!text-zinc-900"
          >
            {copy.model.clippingTab || "AI Clipping"}
          </button>
          <button
            type="button"
            aria-pressed="false"
            onClick={() => onNavigateTab?.("motion-control")}
            className="relative shrink-0 whitespace-nowrap text-xs font-medium text-white/55 transition-colors hover:text-white light:!text-zinc-500 light:hover:!text-zinc-900"
          >
            {copy.model.motionControlTab || "Motion Control"}
          </button>
          <button
            type="button"
            aria-pressed="false"
            onClick={() => onNavigateTab?.("vibe-motion")}
            className="relative shrink-0 whitespace-nowrap text-xs font-medium text-white/55 transition-colors hover:text-white light:!text-zinc-500 light:hover:!text-zinc-900"
          >
            {copy.model.vibeMotionTab || "Vibe Motion"}
          </button>
          <button
            type="button"
            aria-pressed="false"
            onClick={() => onNavigateTab?.("marketing")}
            className="relative shrink-0 whitespace-nowrap text-xs font-medium text-white/55 transition-colors hover:text-white light:!text-zinc-500 light:hover:!text-zinc-900"
          >
            {copy.model.marketingTab || "Marketing"}
          </button>
          <button
            type="button"
            aria-pressed="false"
            onClick={() => onNavigateTab?.("body-swap")}
            className="relative shrink-0 whitespace-nowrap text-xs font-medium text-white/55 transition-colors hover:text-white light:!text-zinc-500 light:hover:!text-zinc-900"
          >
            {copy.model.bodySwapTab || "Body Swap"}
          </button>
        </nav>

        <div className="min-h-0 min-w-0 flex-1 space-y-4 overflow-x-hidden overflow-y-auto custom-scrollbar p-4">
          {/* Model Card */}
          <section className="space-y-2" aria-label={copy.model.label}>
            <div className="flex items-center gap-1.5">
              <h3 className="text-xs font-medium text-white/55 light:!text-zinc-600">
                {copy.model.label}
              </h3>
              <InfoTooltip
                text={selectedModel?.description}
                label={selectedModel?.name || copy.model.label}
              />
            </div>

            <div className="space-y-3 rounded-lg border border-white/[0.08] bg-[#0d0d0e] p-2 light:!border-zinc-200 light:!bg-zinc-50">
              <button
                type="button"
                onClick={() => setModelPickerOpen((prev) => !prev)}
                onMouseEnter={(e) => playPreviewVideo(e.currentTarget)}
                onMouseLeave={(e) => pausePreviewVideo(e.currentTarget)}
                onFocus={(e) => playPreviewVideo(e.currentTarget)}
                onBlur={(e) => pausePreviewVideo(e.currentTarget)}
                aria-haspopup="dialog"
                aria-expanded={modelPickerOpen}
                className={`group/model relative block h-[136px] w-full overflow-hidden rounded-lg border text-left transition-colors ${
                  modelPickerOpen
                    ? "border-[#edff52]/50 light:!border-[#718400]/45"
                    : "border-white/10 hover:border-white/25 light:!border-zinc-200 light:hover:!border-zinc-300"
                }`}
              >
                {renderModelPreview(selectedModel) || (
                  <span className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-[#edff52]/10 via-[#151516] to-[#050505] text-[#edff52] light:from-[#edff52]/25 light:via-zinc-100 light:to-white light:text-[#718400]">
                    <FiVideo size={28} aria-hidden="true" />
                  </span>
                )}
                <span className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-black/10" />
                <span className="video-model-card-overlay absolute left-3 top-3 rounded border border-white/15 bg-black/45 px-2 py-1 text-[10px] text-white/80 backdrop-blur-sm">
                  {selectedProvider.name}
                </span>
                <span className="video-model-card-overlay absolute right-3 top-3 inline-flex items-center gap-1.5 rounded-lg bg-black/60 px-2.5 py-1.5 text-[11px] font-medium text-white backdrop-blur-sm">
                  {copy.model.change}
                  <FiArrowDown className="-rotate-90" aria-hidden="true" />
                </span>
                <span className="video-model-card-overlay absolute inset-x-3 bottom-3 truncate text-left text-sm font-medium text-white">
                  {selectedModel?.name ?? copy.model.selectModel}
                </span>
              </button>

              {/* Mode Segmented Control */}
              <div className="grid grid-cols-2 gap-1 rounded-lg border border-white/[0.06] bg-[#141416] p-1 light:!border-zinc-200 light:!bg-white">
                <button
                  type="button"
                  aria-pressed={inputMode === "image"}
                  onClick={() => switchMode("image")}
                  className={`flex items-center justify-center gap-1.5 rounded-md py-1.5 text-[11px] font-medium transition ${
                    inputMode === "image"
                      ? "bg-[#edff52] text-black"
                      : "text-white/60 hover:text-white light:!text-zinc-600 light:hover:!text-zinc-900"
                  }`}
                >
                  <FiImage size={12} aria-hidden="true" />
                  <span>{copy.modes.portraitImage}</span>
                </button>
                <button
                  type="button"
                  aria-pressed={inputMode === "video"}
                  onClick={() => switchMode("video")}
                  className={`flex items-center justify-center gap-1.5 rounded-md py-1.5 text-[11px] font-medium transition ${
                    inputMode === "video"
                      ? "bg-[#edff52] text-black"
                      : "text-white/60 hover:text-white light:!text-zinc-600 light:hover:!text-zinc-900"
                  }`}
                >
                  <FiVideo size={12} aria-hidden="true" />
                  <span>{copy.modes.video}</span>
                </button>
              </div>
            </div>
          </section>

          {/* Reference Media Uploaders */}
          <section className="space-y-3" aria-label={copy.media.referenceMedia}>
            <h3 className="text-xs font-medium text-white/55 light:!text-zinc-600">
              {copy.media.referenceMedia}
            </h3>

            {inputMode === "image" ? (
              <>
                <MediaDropzone
                  mediaKind="image"
                  label={selectedModel?.inputs?.image_url?.title || copy.media.imageLabel}
                  accept="image/*"
                  promptText={copy.media.uploadImagePrompt}
                  hintText={copy.media.uploadImageHint}
                  uploadState={imageState}
                  progress={imageProgress}
                  fileName={imageName}
                  previewUrl={imageUrl}
                  required={requiredFields.has("image_url")}
                  invalid={Boolean(
                    validationError &&
                      requiredFields.has("image_url") &&
                      !imageUrl,
                  )}
                  description={selectedModel?.inputs?.image_url?.description}
                  onUpload={handleImageUpload}
                  onClear={() => {
                    setImageUrl(null);
                    setImageState(UPLOAD_STATE.IDLE);
                    setImageName("");
                  }}
                  copy={copy}
                />
                <UploadedMediaDropdown
                  label={locale === "zh" ? "已上传图片" : "Uploaded images"}
                  type="image"
                  items={uploadedImages}
                  isSelected={(item) => imageUrl === item.url}
                  onSelect={(item) => {
                    setImageUrl(item.url);
                    setImageName(item.name || copy.media.imageLabel);
                    setImageState(UPLOAD_STATE.READY);
                  }}
                  onDelete={(item) => deleteMedia("images", item.url)}
                  deleteTitle={copy.media.clear || "Remove"}
                  defaultName={copy.media.imageLabel || "Image"}
                  closeOnSelect
                />
              </>
            ) : (
              <>
                <MediaDropzone
                  mediaKind="video"
                  label={selectedModel?.inputs?.video_url?.title || copy.media.videoLabel}
                  accept="video/*"
                  promptText={copy.media.uploadVideoPrompt}
                  hintText={copy.media.uploadVideoHint}
                  uploadState={videoState}
                  progress={videoProgress}
                  fileName={videoName}
                  previewUrl={videoUrl}
                  required={requiredFields.has("video_url")}
                  invalid={Boolean(
                    validationError &&
                      requiredFields.has("video_url") &&
                      !videoUrl,
                  )}
                  description={selectedModel?.inputs?.video_url?.description}
                  onUpload={handleVideoUpload}
                  onClear={() => {
                    setVideoUrl(null);
                    setVideoState(UPLOAD_STATE.IDLE);
                    setVideoName("");
                  }}
                  copy={copy}
                />
                <UploadedMediaDropdown
                  label={locale === "zh" ? "已上传视频" : "Uploaded videos"}
                  type="video"
                  items={uploadedVideos}
                  isSelected={(item) => videoUrl === item.url}
                  onSelect={(item) => {
                    setVideoUrl(item.url);
                    setVideoName(item.name || copy.media.videoLabel);
                    setVideoState(UPLOAD_STATE.READY);
                  }}
                  onDelete={(item) => deleteMedia("videos", item.url)}
                  deleteTitle={copy.media.clear || "Remove"}
                  defaultName={copy.media.videoLabel || "Video"}
                  closeOnSelect
                />
              </>
            )}

            <MediaDropzone
              mediaKind="audio"
              label={selectedModel?.inputs?.audio_url?.title || copy.media.audioLabel}
              accept="audio/*"
              promptText={copy.media.uploadAudioPrompt}
              hintText={copy.media.uploadAudioHint}
              uploadState={audioState}
              progress={audioProgress}
              fileName={audioName}
              previewUrl={audioUrl}
              required={requiredFields.has("audio_url")}
              invalid={Boolean(
                validationError &&
                  requiredFields.has("audio_url") &&
                  !audioUrl,
              )}
              description={selectedModel?.inputs?.audio_url?.description}
              onUpload={handleAudioUpload}
              onClear={() => {
                setAudioUrl(null);
                setAudioState(UPLOAD_STATE.IDLE);
                setAudioName("");
              }}
              copy={copy}
            />
            <UploadedMediaDropdown
              label={locale === "zh" ? "已上传音频" : "Uploaded audio"}
              type="audio"
              items={uploadedAudios}
              isSelected={(item) => audioUrl === item.url}
              onSelect={(item) => {
                setAudioUrl(item.url);
                setAudioName(item.name || copy.media.audioLabel);
                setAudioState(UPLOAD_STATE.READY);
              }}
              onDelete={(item) => deleteMedia("audio", item.url)}
              deleteTitle={copy.media.clear || "Remove"}
              defaultName={copy.media.audioLabel || "Audio"}
              closeOnSelect
            />
          </section>

          {/* Prompt (shown only when supported by the selected model) */}
          {selectedModel?.hasPrompt && (
            <div className="space-y-1.5">
              <FieldLabel
                htmlFor="lipsync-studio-prompt"
                label={copy.prompt.label}
                required={requiredFields.has("prompt")}
                description={selectedModel?.inputs?.prompt?.description}
              />
              <textarea
                id="lipsync-studio-prompt"
                value={params.prompt || ""}
                onChange={(e) => setParams((prev) => ({ ...prev, prompt: e.target.value }))}
                rows={4}
                placeholder={
                  selectedModel?.inputs?.prompt?.examples?.[0] || copy.prompt.placeholder
                }
                className={`min-h-[112px] max-h-56 w-full resize-y rounded-lg border px-3 py-2.5 text-xs leading-5 text-white outline-none placeholder:text-white/35 focus:border-[#edff52]/60 light:!text-zinc-900 light:placeholder:!text-zinc-400 ${
                  validationError &&
                  requiredFields.has("prompt") &&
                  !String(params.prompt || "").trim()
                    ? "border-red-400/70 bg-red-500/[0.06] light:!border-red-500 light:!bg-red-50"
                    : "border-white/10 bg-[#0d0d0e] light:!border-zinc-200 light:!bg-zinc-50"
                }`}
              />
            </div>
          )}

          {/* Dynamic Model Parameters */}
          {dynamicParamEntries.length > 0 && (
            <div className="flex flex-col gap-3">
              {dynamicParamEntries.map(([key, schema]) => {
                const fieldLabel = schema.title || key;

                if (schema.type === "boolean") {
                  return (
                    <div
                      key={key}
                      className="flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-[#0d0d0e] px-3 py-2.5 light:!border-zinc-200 light:!bg-zinc-50"
                    >
                      <FieldLabel
                        label={fieldLabel}
                        description={schema.description}
                      />
                      <button
                        type="button"
                        role="switch"
                        aria-label={fieldLabel}
                        aria-checked={Boolean(params[key])}
                        onClick={() => setParams((prev) => ({ ...prev, [key]: !prev[key] }))}
                        className={`relative h-6 w-11 shrink-0 rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#edff52]/70 ${
                          params[key]
                            ? "border-[#edff52] bg-[#edff52]"
                            : "border-white/30 bg-white/20 hover:bg-white/25 light:!border-zinc-400 light:!bg-zinc-300"
                        }`}
                      >
                        <span
                          className={`absolute left-0.5 top-0.5 h-4 w-4 rounded-full border transition-transform ${
                            params[key]
                              ? "translate-x-5 border-zinc-900 bg-zinc-900 shadow-sm"
                              : "translate-x-0 border-white/70 bg-white light:!border-zinc-500"
                          }`}
                        />
                      </button>
                    </div>
                  );
                }

                if (schema.enum) {
                  return (
                    <LipSyncEnumDropdown
                      key={key}
                      label={fieldLabel}
                      schema={schema}
                      value={params[key]}
                      onChange={(nextVal) => setParams((prev) => ({ ...prev, [key]: nextVal }))}
                      copy={copy}
                      required={requiredFields.has(key)}
                    />
                  );
                }

                const { isNumeric, isInteger, min, max, hasRange, step } = getLipSyncNumericSpec(schema);
                if (isNumeric && hasRange && max - min <= 120) {
                  const currentVal =
                    params[key] !== undefined && params[key] !== ""
                      ? params[key]
                      : (schema.default ?? min);
                  return (
                    <div
                      key={key}
                      className="space-y-2 rounded-lg border border-white/10 bg-[#0d0d0e] p-3 light:!border-zinc-200 light:!bg-zinc-50"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <FieldLabel label={fieldLabel} description={schema.description} />
                        <span className="shrink-0 rounded border border-[#edff52]/25 bg-[#edff52]/10 px-1.5 py-0.5 font-mono text-[11px] font-medium text-[#edff52] light:!border-[#718400]/25 light:!bg-[#718400]/10 light:!text-[#718400]">
                          {currentVal}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="w-6 text-right text-[10px] text-white/40 light:!text-zinc-500">
                          {min}
                        </span>
                        <input
                          type="range"
                          min={min}
                          max={max}
                          step={step}
                          value={currentVal}
                          onChange={(e) => {
                            const parsed = parseFloat(e.target.value);
                            setParams((prev) => ({
                              ...prev,
                              [key]: isInteger ? Math.round(parsed) : parsed,
                            }));
                          }}
                          className="h-1.5 flex-1 cursor-pointer appearance-none rounded-full bg-white/15 accent-[#edff52] light:!bg-zinc-300 light:accent-[#718400]"
                        />
                        <span className="w-6 text-left text-[10px] text-white/40 light:!text-zinc-500">
                          {max}
                        </span>
                      </div>
                    </div>
                  );
                }

                return (
                  <div key={key} className="space-y-1.5">
                    <FieldLabel label={fieldLabel} description={schema.description} />
                    <input
                      type={isNumeric ? "number" : "text"}
                      min={min}
                      max={max}
                      step={isNumeric ? step : undefined}
                      value={params[key] !== undefined ? params[key] : ""}
                      placeholder={
                        schema.default !== undefined ? String(schema.default) : fieldLabel
                      }
                      onChange={(e) => {
                        const rawVal = e.target.value;
                        if (!isNumeric) {
                          setParams((prev) => ({ ...prev, [key]: rawVal }));
                          return;
                        }
                        if (rawVal === "") {
                          setParams((prev) => ({ ...prev, [key]: "" }));
                          return;
                        }
                        const parsed = parseFloat(rawVal);
                        if (!Number.isNaN(parsed)) {
                          setParams((prev) => ({
                            ...prev,
                            [key]: isInteger ? Math.round(parsed) : parsed,
                          }));
                        }
                      }}
                      className={FIELD_INPUT_CLASS}
                    />
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Full-sidebar Model Picker overlay */}
        {modelPickerOpen && (
          <LipSyncModelPicker
            selectedModelId={selectedModelId}
            onSelect={applyModelSelection}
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
              <span className="min-w-0 flex-1 break-words">{validationError}</span>
              <button
                type="button"
                onClick={() => setValidationError(null)}
                aria-label={copy.actions?.close || "Close"}
                className="shrink-0 opacity-70 hover:opacity-100"
              >
                <FiX size={14} aria-hidden="true" />
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={handleGenerate}
            disabled={isGenerating || isUploadingAny || !selectedModel}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#edff52] px-4 text-sm font-medium text-black transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isGenerating ? (
              <>
                <FiLoader size={15} className="animate-spin" aria-hidden="true" />
                <span>{copy.actions.generating}</span>
              </>
            ) : (
              <>
                <span>{copy.actions.generate}</span>
                <GenerationCost generate={processLipSync} params={lipSyncCostParams} />
              </>
            )}
          </button>
        </div>
      </aside>

      {/* ─── RIGHT WORKSPACE PANEL (matches Image, Video & Audio Studios) ─── */}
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
                  count: previewModels.length,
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

          {/* Active Video Result / Error Banner */}
          {workspaceView === "history" && (generateError || (view === "result" && activeResultUrl && !isGenerating)) && (
            <section className="mb-6 flex justify-center">
              {generateError && (
                <div className="flex w-full max-w-md flex-col items-center gap-3 rounded-xl border border-red-500/25 bg-red-500/10 p-6 text-center">
                  <span className="text-xs font-semibold uppercase tracking-wider text-red-400">
                    {copy.result.errorHeading}
                  </span>
                  <p className="text-sm leading-relaxed text-white light:!text-zinc-900">
                    {generateError}
                  </p>
                </div>
              )}

              {view === "result" && activeResultUrl && !isGenerating && !generateError && (
                <div className="w-full max-w-2xl space-y-3 rounded-xl border border-white/[0.08] bg-[#111112] p-4 shadow-xl light:!border-zinc-200 light:!bg-white">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      onClick={handleNew}
                      className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-1.5 text-xs font-medium text-white/75 transition hover:border-white/25 hover:text-white light:!border-zinc-200 light:!bg-zinc-50 light:!text-zinc-700 light:hover:!text-zinc-900"
                      type="button"
                    >
                      <FiArrowDown className="rotate-90" size={12} aria-hidden="true" />
                      <span>{copy.actions.newGeneration}</span>
                    </button>
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-2 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-3 py-1 text-[11px] font-medium text-emerald-400 light:!text-emerald-700">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                        {copy.result.success}
                      </span>
                      <button
                        type="button"
                        onClick={() => downloadFile(activeResultUrl, `lipsync-${Date.now()}.mp4`)}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 text-xs font-medium text-white/80 transition hover:border-white/25 hover:text-white light:!border-zinc-200 light:!bg-zinc-50 light:!text-zinc-700"
                      >
                        <FiDownload size={13} aria-hidden="true" />
                        <span>{copy.actions.download}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setFullscreenUrl(activeResultUrl)}
                        aria-label={copy.actions.fullscreen}
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-white/80 transition hover:border-white/25 hover:text-white light:!border-zinc-200 light:!bg-zinc-50 light:!text-zinc-700"
                      >
                        <FiMaximize2 size={13} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                  <video
                    src={activeResultUrl}
                    controls
                    autoPlay
                    loop
                    className="aspect-video w-full rounded-lg bg-black object-contain"
                  />
                </div>
              )}
            </section>
          )}

          {/* Library View OR Initial Featured Showcase View */}
          {(workspaceView === "library" ||
            (workspaceView === "history" && showModelExamples && history.length === 0 && !isGenerating && !activeResultUrl && !generateError)) && (
            <div className="flex flex-col gap-6 pb-6">
              {selectedModel && (
                <section
                  className="grid overflow-hidden rounded-xl border border-white/[0.08] bg-[#111112] light:!border-zinc-200 light:!bg-white lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]"
                  aria-labelledby="lipsync-featured-model-title"
                >
                  <div className="flex min-w-0 flex-col justify-center p-5 sm:p-7">
                    <span className="mb-3 w-fit rounded border border-white/10 px-2 py-1 text-[10px] font-medium text-white/50 light:!border-zinc-200 light:!text-zinc-500">
                      {copy.workspace.featuredModel}
                    </span>
                    <h1
                      id="lipsync-featured-model-title"
                      className="max-w-xl text-3xl font-semibold uppercase leading-[1.02] tracking-tight sm:text-5xl"
                    >
                      {selectedModel.name}
                    </h1>
                    <p className="mt-3 max-w-xl text-sm leading-6 text-white/55 light:!text-zinc-600">
                      {selectedModel.description || copy.workspace.featuredDescription}
                    </p>
                    <div className="mt-5 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setWorkspaceView("history");
                          setShowModelExamples(false);
                        }}
                        className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#edff52] px-3.5 text-xs font-medium text-black transition hover:brightness-95"
                      >
                        {copy.workspace.useModel}
                        <FiArrowDown aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setWorkspaceView("how");
                          setShowModelExamples(false);
                        }}
                        className="inline-flex h-9 items-center gap-2 rounded-lg border border-white/10 px-3.5 text-xs font-medium text-white/75 transition hover:border-white/20 hover:text-white light:!border-zinc-200 light:!text-zinc-700 light:hover:!bg-zinc-50"
                      >
                        {copy.workspace.howItWorks}
                        <FiInfo aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                  <div className="relative min-h-[220px] overflow-hidden bg-black/20 sm:min-h-[300px] light:!bg-zinc-100">
                    {renderModelPreview(selectedModel, { featured: true }) || (
                      <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-[#edff52]/10 via-[#151516] to-[#08080a] light:from-[#edff52]/20 light:via-zinc-100 light:to-white">
                        <FiVideo size={32} className="text-[#edff52] light:text-[#718400]" aria-hidden="true" />
                      </div>
                    )}
                    <span className="video-model-card-overlay absolute left-3 top-3 rounded bg-black/60 px-2 py-1 text-[10px] text-white backdrop-blur-sm light:!text-white">
                      {selectedProvider.name}
                    </span>
                  </div>
                </section>
              )}

              <section aria-labelledby="lipsync-library-models-title">
                <div className="mb-2.5 flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <h2
                      id="lipsync-library-models-title"
                      className="text-2xl font-semibold uppercase tracking-tight"
                    >
                      {copy.workspace.moreLikeThis}
                    </h2>
                    <p className="mt-1 text-xs leading-5 text-white/50 light:!text-zinc-600">
                      {copy.workspace.exploreModelsDescription}
                    </p>
                  </div>
                  <span className="text-xs text-white/40 light:!text-zinc-500">
                    {copy.workspace.modelCount.replace("{count}", String(previewModels.length))}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
                  {previewModels.map((model) => {
                    const isSelected = model.id === selectedModelId;
                    const mediaNode = renderModelPreview(model, {
                      className: "absolute inset-0 h-full w-full object-cover object-center transition-transform duration-300 group-hover:scale-[1.03]",
                    });
                    return (
                      <button
                        key={model.id}
                        type="button"
                        aria-pressed={isSelected}
                        onMouseEnter={(e) => playPreviewVideo(e.currentTarget)}
                        onMouseLeave={(e) => pausePreviewVideo(e.currentTarget)}
                        onFocus={(e) => playPreviewVideo(e.currentTarget)}
                        onBlur={(e) => pausePreviewVideo(e.currentTarget)}
                        onClick={() => {
                          applyModelSelection(model);
                          setModelPickerOpen(false);
                        }}
                        className={`group relative isolate block w-full overflow-hidden rounded-xl border bg-[#111112] text-left transition [contain:paint] light:!bg-white ${
                          isSelected
                            ? "border-[#edff52] ring-1 ring-[#edff52]/40 light:!border-[#718400] light:!ring-[#718400]/30"
                            : "border-white/[0.08] hover:border-white/20 light:!border-zinc-200 light:hover:!border-zinc-300"
                        }`}
                      >
                        <span className="relative isolate block aspect-[4/3] overflow-hidden bg-black/30 [contain:paint] light:!bg-zinc-100">
                          {mediaNode || (
                            <span className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-[#edff52]/10 via-[#151516] to-[#050505] text-[#edff52] light:from-[#edff52]/25 light:via-zinc-100 light:to-white light:text-[#718400]">
                              <FiVideo size={28} aria-hidden="true" />
                            </span>
                          )}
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

              {/* Saved Videos section in Library */}
              {workspaceView === "library" && (
                <section aria-labelledby="lipsync-saved-library-title" className="pt-2">
                  <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
                    <div>
                      <h2
                        id="lipsync-saved-library-title"
                        className="text-lg font-medium tracking-tight"
                      >
                        {copy.workspace.libraryTitle}
                      </h2>
                      <p className="mt-1 text-xs leading-5 text-white/50 light:!text-zinc-600">
                        {copy.workspace.libraryDescription}
                      </p>
                    </div>
                    <span className="text-xs text-white/45 light:!text-zinc-500">
                      {copy.workspace.resultCount.replace("{count}", String(savedLibrary.length))}
                    </span>
                  </div>

                  {savedLibrary.length > 0 ? (
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-2 2xl:grid-cols-3">
                      {savedLibrary.map((entry, idx) => (
                        <div
                          key={entry.id || entry.url || idx}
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
                            onMouseOver={(e) => e.target.play()}
                            onMouseOut={(e) => {
                              e.target.pause();
                              e.target.currentTime = 0;
                            }}
                          />
                          <div className="flex items-center justify-between gap-2 border-t border-white/[0.06] p-3 light:!border-zinc-100">
                            <span className="truncate text-xs font-medium text-white light:!text-zinc-900">
                              {entry.prompt || entry.model || copy.badges.lipSync}
                            </span>
                            <div className="flex shrink-0 items-center gap-1.5">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  downloadFile(entry.url, `lipsync-${entry.id || idx}.mp4`);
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
                                  toggleSavedVideo(entry);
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
                  ) : (
                    <div className="flex min-h-[160px] flex-col items-center justify-center rounded-xl border border-dashed border-white/10 bg-[#101011] px-5 py-6 text-center light:!border-zinc-200 light:!bg-white">
                      <span className="mb-2.5 flex h-9 w-9 items-center justify-center rounded-lg bg-white/[0.05] text-[#edff52] light:!bg-zinc-100 light:!text-[#718400]">
                        <FiFolder size={17} aria-hidden="true" />
                      </span>
                      <h3 className="text-sm font-medium">{copy.workspace.libraryEmptyTitle}</h3>
                      <p className="mt-1 max-w-md text-xs text-white/45 light:!text-zinc-500">
                        {copy.workspace.libraryEmptyDescription}
                      </p>
                    </div>
                  )}
                </section>
              )}
            </div>
          )}

          {/* How It Works View */}
          {workspaceView === "how" && (
            <section className="animate-fade-in-up pb-6" aria-labelledby="lipsync-studio-how-title">
              <p className="mb-2 text-xs font-medium uppercase tracking-wide text-[#edff52] light:!text-[#718400]">
                {copy.workspace.howItWorks}
              </p>
              <h2 id="lipsync-studio-how-title" className="text-xl font-medium tracking-tight">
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

          {/* History View */}
          {workspaceView === "history" && (!showModelExamples || history.length > 0 || isGenerating) && (
            <>
              {(history.length > 0 || isGenerating) && (
                <section className="mb-4" aria-labelledby="lipsync-history-title">
                  <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
                    <div>
                      <h1 id="lipsync-history-title" className="text-xl font-medium tracking-tight">
                        {copy.workspace.historyTitle}
                      </h1>
                      <p className="mt-1 text-xs leading-5 text-white/50 light:!text-zinc-600">
                        {copy.workspace.historyDescription}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-white/45 light:!text-zinc-500">
                        {copy.workspace.resultCount.replace("{count}", String(visibleHistory.length))}
                      </span>
                      <button
                        type="button"
                        onClick={() => setHistoryLayout((l) => (l === "grid" ? "list" : "grid"))}
                        className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 text-white/55 transition hover:border-white/25 hover:text-white light:!border-zinc-200 light:!text-zinc-600"
                        aria-label={historyLayout === "grid" ? copy.workspace.showList : copy.workspace.showGrid}
                        title={historyLayout === "grid" ? copy.workspace.showList : copy.workspace.showGrid}
                      >
                        {historyLayout === "grid" ? <FiList aria-hidden="true" /> : <FiGrid aria-hidden="true" />}
                      </button>
                    </div>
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
                        placeholder={copy.workspace.searchVideos}
                        aria-label={copy.workspace.searchVideos}
                        className="h-9 w-full rounded-lg border border-white/10 bg-[#111112] pl-9 pr-3 text-xs text-white outline-none placeholder:text-white/35 focus:border-[#edff52]/60 light:!border-zinc-200 light:!bg-white light:!text-zinc-900 light:placeholder:!text-zinc-400"
                      />
                    </label>
                  )}
                </section>
              )}

              {(visibleHistory.length > 0 || isGenerating) ? (
                <div
                  className={`grid w-full grid-cols-1 gap-3 pb-6 ${
                    historyLayout === "grid" ? "md:grid-cols-2 2xl:grid-cols-3" : ""
                  }`}
                >
                  {isGenerating && !generateError && (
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
                          <FiVideo
                            size={18}
                            className="animate-pulse text-[#edff52] light:!text-[#718400]"
                            aria-hidden="true"
                          />
                        </div>
                        <div className="space-y-1">
                          <div className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#edff52] light:!text-[#718400]">
                            {copy.result.loadingHeading}
                          </div>
                          <div className="text-[11px] text-white/50 light:!text-zinc-500">
                            {copy.result.loadingSubtext}
                          </div>
                        </div>
                      </div>
                      <div
                        className={`flex flex-1 flex-col justify-between gap-2 border-t border-white/[0.06] bg-[#111112] p-3 light:!border-zinc-100 light:!bg-white ${
                          historyLayout === "list" ? "md:min-w-0 md:border-l md:border-t-0" : ""
                        }`}
                      >
                        <p className="line-clamp-2 text-xs leading-relaxed text-white/75 light:!text-zinc-700">
                          {String(params.prompt || "").trim() || copy.card.noPrompt}
                        </p>
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <span className="rounded-md border border-[#edff52]/25 bg-[#edff52]/10 px-2 py-0.5 text-[10px] font-medium text-[#edff52] light:!border-[#718400]/25 light:!bg-[#718400]/10 light:!text-[#718400]">
                            {selectedModel?.name || selectedModel?.id || copy.card.badge}
                          </span>
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#edff52] light:!text-[#718400]">
                            <FiLoader size={11} className="animate-spin" aria-hidden="true" />
                            <span>{copy.prompt.generating}</span>
                          </span>
                        </div>
                      </div>
                    </div>
                  )}
                  {visibleHistory.map((entry, idx) => {
                    const entryKey = String(entry.id || entry.url || idx);
                    const isSaved = savedEntryKeys.has(String(entry.id || entry.url));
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
                        <video
                          src={entry.url}
                          className={`aspect-video w-full bg-black/40 object-cover transition-opacity hover:opacity-85 ${
                            listView ? "md:w-64 md:shrink-0" : ""
                          }`}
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

                        {/* Desktop quick overlay actions */}
                        <div className="absolute right-2 top-2 hidden flex-col gap-2 opacity-0 transition-opacity group-hover:opacity-100 md:flex">
                          <GenerationCopyButtons
                            prompt={entry.prompt}
                            onCopyError={onGenerationError}
                          />
                          <button
                            type="button"
                            title={copy.actions.download}
                            onClick={(e) => {
                              e.stopPropagation();
                              downloadFile(entry.url, `lipsync-${entry.id || idx}.mp4`);
                            }}
                            className="rounded-full border border-white/10 bg-black/60 p-2 text-white backdrop-blur-md transition-all hover:bg-[#edff52] hover:text-black"
                          >
                            <FiDownload size={13} aria-hidden="true" />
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
                                downloadFile(entry.url, `lipsync-${entry.id || idx}.mp4`),
                            },
                            !historyItems && {
                              kind: "delete",
                              label: copy.actions.delete,
                              danger: true,
                              onSelect: () => handleDeleteHistory(entryKey),
                            },
                          ]}
                        />

                        <div
                          className={`flex flex-1 flex-col justify-between gap-2 border-t border-white/[0.06] bg-[#111112] p-3 light:!border-zinc-100 light:!bg-white ${
                            listView ? "md:min-w-0 md:border-l md:border-t-0" : ""
                          }`}
                        >
                          <p
                            className="line-clamp-2 text-xs leading-relaxed text-white/75 light:!text-zinc-700"
                            title={entry.prompt}
                          >
                            {entry.prompt || entry.model || copy.badges.lipSync}
                          </p>
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                            <div className="flex items-center gap-2">
                              <span className="rounded-md border border-[#edff52]/25 bg-[#edff52]/10 px-2 py-0.5 text-[10px] font-medium text-[#edff52] light:!border-[#718400]/25 light:!bg-[#718400]/10 light:!text-[#718400]">
                                {entry.model || copy.badges.lipSync}
                              </span>
                              {entry.resolution && (
                                <span className="text-[10px] text-white/45 light:!text-zinc-500">
                                  {entry.resolution}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleSavedVideo(entry);
                                }}
                                title={isSaved ? copy.workspace.removeFromLibrary : copy.workspace.saveToLibrary}
                                className={`inline-flex h-7 items-center gap-1 rounded-md border px-2 text-[11px] transition ${
                                  isSaved
                                    ? "border-[#edff52]/30 bg-[#edff52]/10 text-[#edff52] light:!border-[#718400]/30 light:!bg-[#718400]/10 light:!text-[#718400]"
                                    : "border-white/10 text-white/55 hover:border-white/20 hover:text-white light:!border-zinc-200 light:!text-zinc-600"
                                }`}
                              >
                                {isSaved ? <FiCheck size={11} aria-hidden="true" /> : <FiBookmark size={11} aria-hidden="true" />}
                                <span>{isSaved ? copy.workspace.saved : copy.workspace.save}</span>
                              </button>
                              {!historyItems && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleDeleteHistory(entryKey);
                                  }}
                                  title={isArmedDelete ? copy.actions.confirmDelete : copy.actions.delete}
                                  aria-label={isArmedDelete ? copy.actions.confirmDelete : copy.actions.delete}
                                  className={`inline-flex h-7 items-center gap-1 rounded-md border px-2 text-[11px] transition ${
                                    isArmedDelete
                                      ? "border-red-400/50 bg-red-500/15 text-red-300 light:!text-red-600"
                                      : "border-white/10 text-white/55 hover:border-red-400/35 hover:text-red-300 light:!border-zinc-200 light:!text-zinc-600"
                                  }`}
                                >
                                  <FiTrash2 size={11} aria-hidden="true" />
                                  {isArmedDelete && <span>{copy.actions.confirmDelete}</span>}
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : !isGenerating && !generateError && !activeResultUrl ? (
                <div className="flex min-h-[220px] flex-col items-center justify-center rounded-xl border border-dashed border-white/10 bg-[#101011] px-5 py-7 text-center light:!border-zinc-200 light:!bg-white">
                  <span className="mb-3 flex h-9 w-9 items-center justify-center rounded-lg bg-white/[0.05] text-[#edff52] light:!bg-zinc-100 light:!text-[#718400]">
                    {history.length > 0 ? <FiSearch size={17} aria-hidden="true" /> : <FiClock size={17} aria-hidden="true" />}
                  </span>
                  <h2 className="text-sm font-medium">
                    {history.length > 0 ? copy.workspace.noHistoryMatches : copy.workspace.historyEmptyTitle}
                  </h2>
                  <p className="mt-1.5 max-w-md text-xs leading-5 text-white/45 light:!text-zinc-500">
                    {history.length > 0 ? copy.workspace.noHistoryMatchesDescription : copy.workspace.historyEmptyDescription}
                  </p>
                  {history.length > 0 ? (
                    <button
                      type="button"
                      onClick={() => setHistoryQuery("")}
                      className="mt-3 rounded-lg border border-white/10 px-3 py-2 text-xs font-medium text-white/65 transition hover:border-white/25 hover:text-white light:!border-zinc-200 light:!text-zinc-700"
                    >
                      {copy.workspace.clearFilters}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setShowModelExamples(true)}
                      className="mt-3 rounded-lg bg-[#edff52] px-3.5 py-2 text-xs font-medium text-black transition hover:brightness-95"
                    >
                      {copy.workspace.startCreating}
                    </button>
                  )}
                </div>
              ) : null}
            </>
          )}
        </div>
      </main>

      {/* Fullscreen Video Modal */}
      {fullscreenUrl && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/95 backdrop-blur-sm animate-fade-in"
          onClick={() => setFullscreenUrl(null)}
        >
          <button
            type="button"
            aria-label={copy.actions.close}
            className="absolute right-6 top-6 rounded-full border border-white/10 bg-white/10 p-3 text-white transition-colors hover:bg-white/20"
            onClick={(e) => {
              e.stopPropagation();
              setFullscreenUrl(null);
            }}
          >
            <FiX size={22} aria-hidden="true" />
          </button>
          <video
            src={fullscreenUrl}
            controls
            autoPlay
            loop
            className="max-h-[95vh] max-w-[95vw] rounded-2xl object-contain shadow-2xl animate-scale-up"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}

      <Toaster
        toasterId="lipsync-studio"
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
