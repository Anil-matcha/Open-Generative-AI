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
  FiMusic,
  FiPause,
  FiPlay,
  FiSearch,
  FiTrash2,
  FiUploadCloud,
  FiVideo,
  FiVolume2,
  FiVolumeX,
  FiX,
} from "react-icons/fi";
import { generateAudio, uploadFile } from "../muapi.js";
import { formatErrorMessage } from "../utils/formatError.js";
import {
  buildAudioPayload,
  createEmptyAudioItem,
  getEnumOptions,
  getNumericSpec,
  getSelectedEnumLabel,
  groupAudioModelsByProvider,
  resolveAudioProvider,
  sanitizeParamsForModel,
  validateAudioParams,
} from "../utils/audioParams.js";
import { scopedPersistKey, migrateLegacyPersistKey } from "../persistKey.js";
import { audioModels, getAudioModelById } from "../models.js";
import { GenerationCost } from "../costEstimate.js";
import UploadedMediaDropdown, {
  useUploadedMediaLibrary,
} from "./UploadedMediaDropdown.jsx";
import { recordUploadedMedia } from "../utils/uploadedMediaLibrary.js";
import en from "../messages/en/audioStudio.json";
import zh from "../messages/zh/audioStudio.json";
import cs from "../messages/cs/audioStudio.json";
import { resolveCopy } from "../i18nUtils";

const UPLOAD_STATE = {
  IDLE: "idle",
  UPLOADING: "uploading",
  READY: "ready",
};

const FIELD_INPUT_CLASS =
  "w-full rounded-lg border border-white/10 bg-[#0d0d0e] px-3 py-2 text-xs text-white outline-none transition placeholder:text-white/35 focus:border-[#edff52]/60 light:!border-zinc-200 light:!bg-zinc-50 light:!text-zinc-900 light:placeholder:!text-zinc-400";

function classifyAudioModel(model) {
  const id = String(model?.id || "").toLowerCase();
  if (
    id.includes("voice-clone") ||
    id.includes("convert-to-wav") ||
    id.includes("stem-separation") ||
    id.includes("passthrough")
  ) {
    return "tools";
  }
  if (id.includes("speech") || id.includes("tts") || id.includes("dialogue") || id.includes("elevenlabs") || id.includes("fish")) {
    return "speech";
  }
  return "music";
}

function getModelProviderLabel(model) {
  return resolveAudioProvider(model).name;
}

// ---------------------------------------------------------------------------
// Viewport-safe 'i' Info Tooltip (shows parameter / model descriptions on hover)
// ---------------------------------------------------------------------------
function InfoTooltip({ text, label }) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState({ top: 0, left: 0, below: false });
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

function FieldLabel({ label, required = false, description, compact = false, htmlFor }) {
  return (
    <div className="flex items-center gap-1.5 min-w-0">
      <label
        htmlFor={htmlFor}
        className={`${compact ? "text-[11px]" : "text-xs"} font-medium text-white/65 light:!text-zinc-600 truncate`}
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
// Single File Uploader Component (Audio, Video, or Image Reference)
// ---------------------------------------------------------------------------
function AudioFileUploader({
  label,
  value,
  onChange,
  apiKey,
  copy = en,
  mediaKind = "audio",
  required = false,
  description,
  hideLabel = false,
}) {
  const [uploadState, setUploadState] = useState(value ? UPLOAD_STATE.READY : UPLOAD_STATE.IDLE);
  const [progress, setProgress] = useState(0);
  const [fileName, setFileName] = useState(value ? String(value).split("/").pop().slice(-30) : "");
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef(null);
  const dragCounterRef = useRef(0);
  const {
    images: uploadedImages,
    videos: uploadedVideos,
    audio: uploadedAudios,
    recordMedia,
    deleteMedia,
  } = useUploadedMediaLibrary(apiKey);
  const mediaBucket =
    mediaKind === "video" ? "videos" : mediaKind === "image" ? "images" : "audio";
  const reusableItems =
    mediaKind === "video"
      ? uploadedVideos
      : mediaKind === "image"
        ? uploadedImages
        : uploadedAudios;

  const acceptAttr = mediaKind === "video" ? "video/*" : mediaKind === "image" ? "image/*" : "audio/*";
  const maxBytes = mediaKind === "video" ? 100 * 1024 * 1024 : mediaKind === "image" ? 10 * 1024 * 1024 : 20 * 1024 * 1024;
  const uploadPromptText =
    mediaKind === "video"
      ? copy.uploader.uploadVideoPrompt
      : mediaKind === "image"
        ? copy.uploader.uploadImagePrompt
        : copy.uploader.uploadPrompt;
  const uploadHintText =
    mediaKind === "video"
      ? copy.uploader.uploadVideoHint
      : mediaKind === "image"
        ? copy.uploader.uploadImageHint
        : copy.uploader.uploadHint;
  const sizeLimitMessage =
    mediaKind === "video"
      ? copy.uploader.videoSizeLimitError
      : mediaKind === "image"
        ? copy.uploader.imageSizeLimitError
        : copy.uploader.sizeLimitError;

  useEffect(() => {
    if (!value) {
      setUploadState(UPLOAD_STATE.IDLE);
      setFileName("");
      setProgress(0);
    } else {
      setUploadState(UPLOAD_STATE.READY);
      setFileName(String(value).split("/").pop().slice(-30));
    }
  }, [value]);

  const handleUpload = async (files) => {
    const file = files?.[0];
    if (!file) return;

    if (file.size > maxBytes) {
      toast.error(sizeLimitMessage, { toasterId: "audio-studio" });
      return;
    }

    setUploadState(UPLOAD_STATE.UPLOADING);
    setProgress(0);

    try {
      const url = await uploadFile(apiKey, file, (pct) => {
        setProgress(pct);
      });
      setFileName(file.name);
      setUploadState(UPLOAD_STATE.READY);
      recordMedia(mediaBucket, url, file.name);
      onChange(url);
    } catch (err) {
      setUploadState(UPLOAD_STATE.IDLE);
      toast.error(copy.uploader.uploadFailedError.replace("{message}", err.message), { toasterId: "audio-studio" });
    } finally {
      setProgress(0);
    }
  };

  const handleInputChange = (e) => {
    handleUpload(Array.from(e.target.files || []));
    e.target.value = "";
  };

  const clearFile = (e) => {
    e.stopPropagation();
    onChange("");
  };

  const handleDragEnter = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (uploadState !== UPLOAD_STATE.IDLE) return;
    dragCounterRef.current += 1;
    if (e.dataTransfer?.items && e.dataTransfer.items.length > 0) {
      setIsDragging(true);
    }
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (uploadState !== UPLOAD_STATE.IDLE) return;
    dragCounterRef.current -= 1;
    if (dragCounterRef.current <= 0) {
      dragCounterRef.current = 0;
      setIsDragging(false);
    }
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current = 0;
    setIsDragging(false);
    if (uploadState !== UPLOAD_STATE.IDLE) return;
    const files = e.dataTransfer?.files;
    if (files && files.length > 0) {
      handleUpload(Array.from(files));
    }
  };

  const KindIcon = mediaKind === "video" ? FiVideo : mediaKind === "image" ? FiImage : FiMusic;

  return (
    <div className="space-y-1.5">
      {!hideLabel && (
        <div className="flex items-center justify-between gap-2">
          <FieldLabel label={label} required={required} description={description} />
          {uploadState === UPLOAD_STATE.READY && (
            <button
              type="button"
              onClick={clearFile}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-red-400 transition-colors hover:text-red-300"
            >
              <FiTrash2 size={11} aria-hidden="true" />
              {copy.uploader.clear}
            </button>
          )}
        </div>
      )}

      <div
        role="button"
        tabIndex={0}
        onClick={() => uploadState === UPLOAD_STATE.IDLE && fileInputRef.current?.click()}
        onKeyDown={(e) => {
          if ((e.key === "Enter" || e.key === " ") && uploadState === UPLOAD_STATE.IDLE) {
            e.preventDefault();
            fileInputRef.current?.click();
          }
        }}
        onDragEnter={handleDragEnter}
        onDragLeave={handleDragLeave}
        onDragOver={handleDragOver}
        onDrop={handleDrop}
        className={`group relative flex items-center gap-3 rounded-lg border px-3 py-2.5 transition-colors cursor-pointer ${
          isDragging
            ? "border-[#edff52] bg-[#edff52]/10"
            : uploadState === UPLOAD_STATE.READY
              ? "border-[#edff52]/40 bg-[#edff52]/[0.06] light:!border-[#718400]/40 light:!bg-[#718400]/[0.06]"
              : "border-dashed border-white/15 bg-white/[0.02] hover:border-[#edff52]/45 hover:bg-white/[0.04] light:!border-zinc-300 light:!bg-zinc-50 light:hover:!border-[#718400]/50 light:hover:!bg-zinc-100"
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept={acceptAttr}
          className="hidden"
          onChange={handleInputChange}
        />

        {uploadState === UPLOAD_STATE.IDLE && (
          <>
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/[0.06] text-white/60 transition-colors group-hover:text-[#edff52] light:!bg-zinc-100 light:!text-zinc-500 light:group-hover:!text-[#718400]">
              <FiUploadCloud size={16} aria-hidden="true" />
            </span>
            <div className="min-w-0 text-left">
              <div className="truncate text-xs font-medium text-white/85 light:!text-zinc-800">{uploadPromptText}</div>
              <div className="mt-0.5 text-[10px] text-white/45 light:!text-zinc-500">{uploadHintText}</div>
            </div>
          </>
        )}

        {uploadState === UPLOAD_STATE.UPLOADING && (
          <div className="flex w-full items-center gap-3">
            <FiLoader size={16} className="shrink-0 animate-spin text-[#edff52] light:!text-[#718400]" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <div className="mb-1 flex justify-between text-[11px] font-medium text-white/85 light:!text-zinc-800">
                <span>{copy.uploader.uploading}</span>
                <span>{progress}%</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-white/10 light:!bg-zinc-200">
                <div className="h-full bg-[#edff52] transition-all duration-300 light:!bg-[#718400]" style={{ width: `${progress}%` }} />
              </div>
            </div>
          </div>
        )}

        {uploadState === UPLOAD_STATE.READY && (
          <>
            {mediaKind === "image" && value ? (
              <img
                src={value}
                alt={fileName || label}
                className="h-9 w-9 shrink-0 rounded-md border border-white/15 object-cover light:!border-zinc-300"
              />
            ) : (
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-[#edff52]/15 text-[#edff52] light:!bg-[#718400]/15 light:!text-[#718400]">
                <KindIcon size={16} aria-hidden="true" />
              </span>
            )}
            <div className="min-w-0 flex-1 text-left">
              <div className="truncate text-xs font-medium text-white light:!text-zinc-900">{fileName}</div>
              <div className="text-[10px] font-medium text-[#edff52] light:!text-[#718400]">{copy.uploader.ready}</div>
            </div>
            {hideLabel && (
              <button
                type="button"
                onClick={clearFile}
                aria-label={copy.uploader.clear}
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-white/50 transition hover:bg-white/10 hover:text-red-400 light:!text-zinc-500 light:hover:!bg-zinc-200"
              >
                <FiTrash2 size={13} aria-hidden="true" />
              </button>
            )}
          </>
        )}
      </div>

      <UploadedMediaDropdown
        label={
          mediaKind === "video"
            ? copy.uploader.uploadedVideos || "Uploaded videos"
            : mediaKind === "image"
              ? copy.uploader.uploadedImages || "Uploaded images"
              : copy.uploader.uploadedAudio || "Uploaded audio"
        }
        type={mediaKind}
        items={reusableItems}
        isSelected={(item) => value === item.url}
        onSelect={(item) => onChange(item.url)}
        onDelete={(item) => deleteMedia(mediaBucket, item.url)}
        deleteTitle={copy.uploader.clear || "Remove"}
        defaultName={label || "Media"}
        closeOnSelect
      />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Multiple File Uploader Component (for audios_list / videos_list)
// ---------------------------------------------------------------------------
function AudioListUploader({
  label,
  value = [],
  onChange,
  apiKey,
  maxItems = 2,
  copy = en,
  mediaKind = "audio",
  required = false,
  description,
}) {
  const items = Array.isArray(value) ? value.filter(Boolean) : [];
  const slotCount = items.length < maxItems ? items.length + 1 : maxItems;

  const handleItemChange = (index, url) => {
    const next = [...items];
    if (url) {
      next[index] = url;
    } else {
      next.splice(index, 1);
    }
    onChange(next.filter(Boolean));
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <FieldLabel label={label} required={required} description={description} />
        <span className="shrink-0 text-[10px] text-white/40 light:!text-zinc-500">
          {items.length}/{maxItems}
        </span>
      </div>
      <div className="space-y-2">
        {Array.from({ length: slotCount }).map((_, i) => (
          <AudioFileUploader
            key={`${mediaKind}-${i}`}
            label={(mediaKind === "video" ? copy.uploader.itemLabel : copy.uploader.trackLabel).replace("{index}", i + 1)}
            value={items[i] || ""}
            onChange={(url) => handleItemChange(i, url)}
            apiKey={apiKey}
            copy={copy}
            mediaKind={mediaKind}
            hideLabel={Boolean(items[i])}
          />
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Searchable Enum Dropdown Component (matches Image & Video Studio menus)
// ---------------------------------------------------------------------------
function AudioEnumDropdown({ label, schema, value, onChange, copy = en, required = false, compact = false }) {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState("");
  const containerRef = useRef(null);

  const options = useMemo(() => getEnumOptions(schema), [schema]);
  const showSearch = Boolean(schema?.typing) || options.length > 8;
  const filteredOptions = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return options;
    return options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(query) ||
        String(opt.value).toLowerCase().includes(query),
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
  const selectedLabel = getSelectedEnumLabel(schema, value, copy.sidebar.selectOption);
  const trimmedSearch = search.trim();
  const canUseCustom =
    Boolean(schema?.typing) &&
    trimmedSearch.length > 0 &&
    !options.some((opt) => String(opt.value) === trimmedSearch);

  return (
    <div ref={containerRef} className={`${compact ? "space-y-1" : "space-y-1.5"} relative`}>
      <FieldLabel label={label} required={required} description={schema?.description} compact={compact} />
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
        <span className={`min-w-0 truncate ${compact ? "text-xs" : "text-sm"} ${hasValue ? "" : "text-white/40 light:!text-zinc-400"}`}>
          {selectedLabel}
        </span>
        <FiChevronDown
          aria-hidden="true"
          className={`shrink-0 text-current/50 transition-transform ${isOpen ? "rotate-180" : ""}`}
        />
      </button>

      {isOpen && (
        <div className="audio-dropdown-panel absolute left-0 right-0 mt-1.5 z-50 rounded-lg border border-white/10 bg-[#141417] p-1.5 shadow-2xl light:!border-zinc-200 light:!bg-white">
          {showSearch && (
            <div className="relative mb-1.5">
              <FiSearch className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-white/35 light:!text-zinc-400" size={12} aria-hidden="true" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={copy.sidebar.searchOptions}
                aria-label={copy.sidebar.searchOptions}
                className="w-full rounded-md border border-white/10 bg-[#0d0d0e] pl-8 pr-2.5 py-1.5 text-xs text-white outline-none placeholder:text-white/35 focus:border-[#edff52]/60 light:!border-zinc-200 light:!bg-zinc-50 light:!text-zinc-900"
              />
            </div>
          )}
          <div className="flex max-h-56 flex-col gap-0.5 overflow-y-auto custom-scrollbar">
            {!required && hasValue && (
              <button
                type="button"
                onClick={() => {
                  onChange("");
                  setIsOpen(false);
                }}
                className="flex min-h-8 w-full items-center rounded-md px-2.5 py-1.5 text-left text-xs font-medium text-white/50 transition hover:bg-white/[0.06] hover:text-white light:!text-zinc-500 light:hover:!bg-zinc-100 light:hover:!text-zinc-900"
              >
                {copy.sidebar.clearOption}
              </button>
            )}
            {canUseCustom && (
              <button
                type="button"
                onClick={() => {
                  onChange(trimmedSearch);
                  setIsOpen(false);
                }}
                className="flex min-h-8 w-full items-center rounded-md bg-[#edff52]/10 px-2.5 py-1.5 text-left text-xs font-medium text-[#edff52] hover:bg-[#edff52]/20 light:!bg-[#718400]/10 light:!text-[#718400]"
              >
                {copy.sidebar.useCustomValue.replace("{value}", trimmedSearch)}
              </button>
            )}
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
            {filteredOptions.length === 0 && !canUseCustom && (
              <p className="px-3 py-3 text-center text-xs text-white/45 light:!text-zinc-500">
                {copy.sidebar.noOptions}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Object Array Editor Component (speakers, dialogue_turns, dialogue)
// ---------------------------------------------------------------------------
function AudioObjectArrayField({ fieldKey, schema, value, onChange, allParams, copy = en, required = false }) {
  const items = Array.isArray(value) ? value : [];
  const itemSchema = schema?.items || {};
  const properties = itemSchema.properties || {};
  const itemRequired = new Set(Array.isArray(itemSchema.required) ? itemSchema.required : []);
  const maxItems = schema?.maxItems ?? Infinity;
  const exampleItems = Array.isArray(schema?.examples?.[0]) ? schema.examples[0] : null;
  const label = schema?.title || fieldKey;

  const handleAdd = () => {
    if (items.length >= maxItems) return;
    const nextItem = createEmptyAudioItem(itemSchema);
    if (fieldKey === "speakers" && !nextItem.speaker_id) {
      nextItem.speaker_id = `Speaker ${items.length + 1}`;
    } else if (fieldKey === "dialogue_turns" && !nextItem.speaker_id) {
      const speakers = Array.isArray(allParams?.speakers) ? allParams.speakers : [];
      const suggested = speakers[items.length % Math.max(speakers.length, 1)]?.speaker_id;
      nextItem.speaker_id = suggested || "Speaker 1";
    }
    onChange([...items, nextItem]);
  };

  const handleUpdate = (index, propKey, propValue) => {
    onChange(
      items.map((item, idx) => (idx === index ? { ...item, [propKey]: propValue } : item)),
    );
  };

  const handleRemove = (index) => {
    onChange(items.filter((_, idx) => idx !== index));
  };

  return (
    <div className="space-y-2.5 rounded-lg border border-white/10 bg-[#0d0d0e] p-3 light:!border-zinc-200 light:!bg-zinc-50">
      <div className="flex items-center justify-between gap-2">
        <FieldLabel label={label} required={required} description={schema?.description} />
        {exampleItems && (
          <button
            type="button"
            onClick={() => onChange(exampleItems.map((entry) => ({ ...entry })))}
            className="shrink-0 text-[11px] font-medium text-[#edff52] transition hover:underline light:!text-[#718400]"
          >
            {copy.sidebar.loadExample}
          </button>
        )}
      </div>

      {items.length === 0 && (
        <p className="rounded-md border border-dashed border-white/10 px-3 py-2 text-[11px] text-white/45 light:!border-zinc-300 light:!text-zinc-500">
          {copy.sidebar.emptyArray}
        </p>
      )}

      <div className="space-y-2.5">
        {items.map((item, index) => (
          <div
            key={index}
            className="space-y-2 rounded-lg border border-white/[0.08] bg-[#141416] p-2.5 light:!border-zinc-200 light:!bg-white"
          >
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-medium text-white/45 light:!text-zinc-500">
                #{index + 1}
              </span>
              <button
                type="button"
                onClick={() => handleRemove(index)}
                className="text-[11px] font-medium text-red-400 transition hover:text-red-300"
              >
                {copy.sidebar.removeItem}
              </button>
            </div>
            {Object.entries(properties).map(([propKey, propSchema]) => {
              const propLabel = propSchema.title || propKey;
              const isPropReq = itemRequired.has(propKey);
              const propVal = item?.[propKey] ?? "";

              if (propSchema.enum) {
                return (
                  <AudioEnumDropdown
                    key={propKey}
                    label={propLabel}
                    schema={propSchema}
                    value={propVal}
                    onChange={(nextVal) => handleUpdate(index, propKey, nextVal)}
                    copy={copy}
                    required={isPropReq}
                    compact
                  />
                );
              }

              if (propSchema.type === "boolean") {
                return (
                  <div key={propKey} className="flex items-center justify-between gap-3 py-1">
                    <FieldLabel label={propLabel} required={isPropReq} description={propSchema.description} compact />
                    <button
                      type="button"
                      role="switch"
                      aria-checked={Boolean(propVal)}
                      onClick={() => handleUpdate(index, propKey, !propVal)}
                      className={`relative h-6 w-11 shrink-0 rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#edff52]/70 ${
                        propVal
                          ? "border-[#edff52] bg-[#edff52]"
                          : "border-white/30 bg-white/20 hover:bg-white/25 light:!border-zinc-400 light:!bg-zinc-300"
                      }`}
                    >
                      <span
                        className={`absolute left-0.5 top-0.5 h-4 w-4 rounded-full border transition-transform ${
                          propVal
                            ? "translate-x-5 border-zinc-900 bg-zinc-900 shadow-sm"
                            : "translate-x-0 border-white/70 bg-white light:!border-zinc-500"
                        }`}
                      />
                    </button>
                  </div>
                );
              }

              if (propKey === "text" || propKey === "audio_profile") {
                return (
                  <div key={propKey} className="space-y-1">
                    <FieldLabel label={propLabel} required={isPropReq} description={propSchema.description} compact />
                    <textarea
                      rows={2}
                      value={propVal}
                      onChange={(e) => handleUpdate(index, propKey, e.target.value)}
                      placeholder={propSchema.title || propKey}
                      className="w-full rounded-lg border border-white/10 bg-[#0d0d0e] px-2.5 py-2 text-xs text-white outline-none placeholder:text-white/30 focus:border-[#edff52]/60 resize-y light:!border-zinc-200 light:!bg-zinc-50 light:!text-zinc-900 light:placeholder:!text-zinc-400"
                    />
                  </div>
                );
              }

              const numSpec = getNumericSpec(propSchema);
              return (
                <div key={propKey} className="space-y-1">
                  <FieldLabel label={propLabel} required={isPropReq} description={propSchema.description} compact />
                  <input
                    type={numSpec.isNumeric ? "number" : "text"}
                    min={numSpec.min}
                    max={numSpec.max}
                    step={numSpec.isNumeric ? numSpec.step : undefined}
                    value={propVal}
                    onChange={(e) =>
                      handleUpdate(
                        index,
                        propKey,
                        numSpec.isNumeric
                          ? (e.target.value === "" ? "" : parseFloat(e.target.value))
                          : e.target.value,
                      )
                    }
                    placeholder={propSchema.title || propKey}
                    className={FIELD_INPUT_CLASS}
                  />
                </div>
              );
            })}
          </div>
        ))}
      </div>

      {items.length < maxItems && (
        <button
          type="button"
          onClick={handleAdd}
          className="w-full rounded-lg border border-dashed border-white/15 py-2 text-xs font-medium text-white/60 transition hover:border-[#edff52]/50 hover:text-[#edff52] light:!border-zinc-300 light:!text-zinc-600 light:hover:!border-[#718400]/50 light:hover:!text-[#718400]"
        >
          + {copy.sidebar.addItem.replace("{field}", label)}
        </button>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Full-Sidebar Provider-Grouped Audio Model Picker (matches Image & Video Studio)
// ---------------------------------------------------------------------------
function AudioModelPicker({ selectedModelId, onSelect, onClose, copy = en }) {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const selectedModel = getAudioModelById(selectedModelId);
  const selectedProviderId = resolveAudioProvider(selectedModel).id;
  const [expandedProviders, setExpandedProviders] = useState(
    () => new Set([selectedProviderId]),
  );

  const categories = [
    { id: "all", label: copy.sidebar.categoryAll },
    { id: "music", label: copy.sidebar.categoryMusic },
    { id: "speech", label: copy.sidebar.categorySpeech },
    { id: "tools", label: copy.sidebar.categoryTools },
  ];
  const activeCategory = categories.find((cat) => cat.id === category) || categories[0];

  const filteredModels = useMemo(() => {
    const q = search.trim().toLowerCase();
    return audioModels.filter((model) => {
      if (category !== "all" && classifyAudioModel(model) !== category) return false;
      if (!q) return true;
      const provider = resolveAudioProvider(model);
      const haystack = `${model.name} ${model.id} ${provider.name} ${model.description || ""}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [search, category]);

  const groupedProviders = useMemo(
    () => groupAudioModelsByProvider(filteredModels),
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

  const modelsSuffix = copy.sidebar.modelsSuffix || "models";

  return (
    <div
      role="dialog"
      aria-label={copy.sidebar.modelLabel}
      onClick={(e) => e.stopPropagation()}
      className="fixed inset-x-0 top-[112px] bottom-[77px] z-[80] flex min-h-0 flex-col overflow-hidden bg-[#0c0c0f] p-4 xl:absolute xl:inset-x-0 xl:top-12 xl:bottom-[77px] xl:z-50 light:!bg-white"
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-white/65 light:!text-zinc-600">
          {copy.sidebar.modelLabel}
        </span>
        <button
          type="button"
          aria-label={copy.sidebar.close}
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
              placeholder={copy.sidebar.searchModels}
              aria-label={copy.sidebar.searchModels}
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
              {copy.sidebar.noModelsFound}
            </div>
          ) : (
            groupedProviders.map((group) => {
              const isExpanded = Boolean(search.trim()) || expandedProviders.has(group.id);
              const groupDomId = `audio-model-provider-${group.id}`;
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
                              onSelect(model.id);
                              onClose();
                            }}
                            className={`flex w-full min-w-0 items-center justify-between rounded-lg border border-transparent px-2.5 py-2 text-left transition-colors hover:border-white/10 hover:bg-white/5 light:hover:!border-zinc-200 light:hover:!bg-zinc-50 ${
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
// Custom Audio Player with Waveform Animation (Dark + Light theme)
// ---------------------------------------------------------------------------
function PremiumAudioPlayer({ url, title, copy = en }) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const audioRef = useRef(null);
  const progressBarRef = useRef(null);
  const visualizerIntervalRef = useRef(null);
  const [visualizerHeights, setVisualizerHeights] = useState(Array(20).fill(14));

  useEffect(() => {
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);
    if (audioRef.current) {
      audioRef.current.load();
    }
  }, [url]);

  const onTimeUpdate = () => {
    if (audioRef.current) setCurrentTime(audioRef.current.currentTime);
  };

  const onLoadedMetadata = () => {
    if (audioRef.current) setDuration(audioRef.current.duration);
  };

  const onAudioEnded = () => {
    setIsPlaying(false);
    setCurrentTime(0);
  };

  const togglePlay = () => {
    if (!audioRef.current) return;
    if (isPlaying) {
      audioRef.current.pause();
      setIsPlaying(false);
    } else {
      audioRef.current
        .play()
        .then(() => setIsPlaying(true))
        .catch((err) => console.error("Audio playback error:", err));
    }
  };

  useEffect(() => {
    if (isPlaying) {
      visualizerIntervalRef.current = setInterval(() => {
        setVisualizerHeights(Array(20).fill(0).map(() => Math.floor(Math.random() * 34) + 8));
      }, 100);
    } else {
      if (visualizerIntervalRef.current) clearInterval(visualizerIntervalRef.current);
      setVisualizerHeights(Array(20).fill(12));
    }
    return () => {
      if (visualizerIntervalRef.current) clearInterval(visualizerIntervalRef.current);
    };
  }, [isPlaying]);

  const handleVolumeChange = (e) => {
    const val = parseFloat(e.target.value);
    setVolume(val);
    if (audioRef.current) audioRef.current.volume = val;
    setIsMuted(val === 0);
  };

  const toggleMute = () => {
    if (!audioRef.current) return;
    if (isMuted) {
      audioRef.current.volume = volume;
      setIsMuted(false);
    } else {
      audioRef.current.volume = 0;
      setIsMuted(true);
    }
  };

  const handleScrub = (e) => {
    if (!audioRef.current || duration === 0) return;
    const rect = progressBarRef.current.getBoundingClientRect();
    const pos = (e.clientX - rect.left) / rect.width;
    const seekTime = Math.min(Math.max(pos * duration, 0), duration);
    audioRef.current.currentTime = seekTime;
    setCurrentTime(seekTime);
  };

  const formatTime = (time) => {
    if (Number.isNaN(time)) return "0:00";
    const minutes = Math.floor(time / 60);
    const seconds = Math.floor(time % 60);
    return `${minutes}:${seconds < 10 ? "0" : ""}${seconds}`;
  };

  const downloadAudio = async () => {
    try {
      const response = await fetch(url);
      const blob = await response.blob();
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = blobUrl;
      a.download = title ? `${title.replace(/\s+/g, "_")}.mp3` : "generated_audio.mp3";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(blobUrl);
    } catch {
      window.open(url, "_blank");
    }
  };

  return (
    <div className="w-full space-y-5 rounded-xl border border-white/[0.08] bg-[#111112] p-6 shadow-xl light:!border-zinc-200 light:!bg-white">
      <audio
        ref={audioRef}
        src={url}
        onTimeUpdate={onTimeUpdate}
        onLoadedMetadata={onLoadedMetadata}
        onEnded={onAudioEnded}
        preload="auto"
      />

      <div className="relative flex flex-col items-center justify-center overflow-hidden rounded-lg border border-white/[0.07] bg-[#0a0a0c] py-7 light:!border-zinc-200 light:!bg-zinc-50">
        <div className="mb-4 flex h-12 items-center justify-center gap-1.5">
          {visualizerHeights.map((h, i) => (
            <div
              key={i}
              className="w-1.5 rounded-full bg-gradient-to-t from-[#edff52] to-amber-200 transition-all duration-100 light:from-[#718400] light:to-[#a3bd00]"
              style={{ height: `${h}px` }}
            />
          ))}
        </div>
        <div className="relative z-10 max-w-full px-4 text-center">
          <span className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.18em] text-[#edff52] light:!text-[#718400]">
            {copy.player.nowPlaying}
          </span>
          <p className="max-w-md truncate text-base font-semibold text-white light:!text-zinc-900">
            {title || copy.player.defaultTitle}
          </p>
        </div>
      </div>

      <div className="space-y-4">
        <div className="flex items-center gap-3">
          <span className="w-10 text-right text-xs font-medium text-white/60 light:!text-zinc-600">
            {formatTime(currentTime)}
          </span>
          <div
            ref={progressBarRef}
            onClick={handleScrub}
            className="group relative h-2 flex-1 cursor-pointer rounded-full bg-white/10 transition-colors hover:bg-white/15 light:!bg-zinc-200 light:hover:!bg-zinc-300"
          >
            <div
              className="absolute bottom-0 left-0 top-0 rounded-full bg-[#edff52] transition-all light:!bg-[#718400]"
              style={{ width: `${(currentTime / (duration || 1)) * 100}%` }}
            />
            <div
              className="pointer-events-none absolute -top-[3px] h-3.5 w-3.5 rounded-full bg-white opacity-0 shadow-md transition-opacity group-hover:opacity-100"
              style={{ left: `calc(${(currentTime / (duration || 1)) * 100}% - 7px)` }}
            />
          </div>
          <span className="w-10 text-left text-xs font-medium text-white/60 light:!text-zinc-600">
            {formatTime(duration)}
          </span>
        </div>

        <div className="flex items-center justify-between pt-1">
          <div className="group/volume flex w-28 items-center gap-2">
            <button
              onClick={toggleMute}
              className="rounded-lg border border-white/10 bg-white/[0.04] p-2 text-white/75 transition hover:border-white/25 hover:text-white light:!border-zinc-200 light:!bg-zinc-50 light:!text-zinc-700 light:hover:!bg-zinc-100"
              title={copy.player.muteUnmute}
              type="button"
            >
              {isMuted ? <FiVolumeX size={15} /> : <FiVolume2 size={15} />}
            </button>
            <input
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={isMuted ? 0 : volume}
              onChange={handleVolumeChange}
              className="h-1 w-16 cursor-pointer appearance-none rounded bg-white/15 accent-[#edff52] opacity-0 transition-opacity group-hover/volume:opacity-100 light:!bg-zinc-300 light:accent-[#718400]"
            />
          </div>

          <button
            onClick={togglePlay}
            className="flex h-11 w-11 items-center justify-center rounded-full bg-[#edff52] text-black transition hover:brightness-95 active:scale-95"
            title={isPlaying ? copy.player.pause : copy.player.play}
            type="button"
          >
            {isPlaying ? <FiPause size={18} /> : <FiPlay size={18} className="ml-0.5" />}
          </button>

          <button
            onClick={downloadAudio}
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-white/10 bg-white/[0.04] px-3.5 text-xs font-medium text-white transition hover:border-white/25 hover:bg-white/[0.08] light:!border-zinc-200 light:!bg-zinc-50 light:!text-zinc-800 light:hover:!bg-zinc-100"
            title={copy.player.download}
            type="button"
          >
            <FiDownload size={13} aria-hidden="true" />
            <span>{copy.player.save}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main Audio Studio Component
// ---------------------------------------------------------------------------
export default function AudioStudio({
  apiKey,
  onGenerationStart,
  onGenerationEnd,
  onGenerationComplete,
  onGenerationError,
  historyItems,
  droppedFiles,
  onFilesHandled,
  locale = "en",
}) {
  const copy = useMemo(() => resolveCopy(en, { zh, cs }[locale], locale), [locale]);
  const LEGACY_PERSIST_KEY = "hg_audio_studio_persistent";
  const PERSIST_KEY = scopedPersistKey(LEGACY_PERSIST_KEY, apiKey);
  const LIBRARY_PERSIST_KEY = scopedPersistKey("hg_audio_studio_library_v1", apiKey);
  useEffect(() => {
    migrateLegacyPersistKey(LEGACY_PERSIST_KEY, PERSIST_KEY);
  }, [PERSIST_KEY]);

  const defaultModelId = audioModels[0]?.id ?? "";
  const [selectedModelId, setSelectedModelId] = useState(defaultModelId);
  const [params, setParams] = useState(() =>
    sanitizeParamsForModel(getAudioModelById(defaultModelId), {}, { preserveShared: false }),
  );
  const [modelPickerOpen, setModelPickerOpen] = useState(false);
  const [workspaceView, setWorkspaceView] = useState("history"); // 'history' | 'library' | 'how'
  const [showModelExamples, setShowModelExamples] = useState(true);
  const [historyQuery, setHistoryQuery] = useState("");
  const [historyLayout, setHistoryLayout] = useState("grid");
  const [savedLibrary, setSavedLibrary] = useState([]);
  const [restoredLibraryKey, setRestoredLibraryKey] = useState(null);
  const [armedDeleteId, setArmedDeleteId] = useState(null);
  const [failedImages, setFailedImages] = useState(() => new Set());
  const sidebarRef = useRef(null);
  const prevModelRef = useRef(getAudioModelById(defaultModelId));
  const skipNextModelSyncRef = useRef(false);

  const [isGenerating, setIsGenerating] = useState(false);
  const [validationError, setValidationError] = useState(null);
  const [generateError, setGenerateError] = useState(null);
  const [activeResultUrl, setActiveResultUrl] = useState(null);
  const [activeResultTitle, setActiveResultTitle] = useState("");
  const [view, setView] = useState("input"); // 'input' | 'result'

  const [internalHistory, setInternalHistory] = useState([]);
  const history = historyItems ?? internalHistory;

  const selectedModel = getAudioModelById(selectedModelId);

  useEffect(() => {
    if (!validationError || !selectedModel) return;
    if (!validateAudioParams(selectedModel, params, copy.sidebar)) {
      setValidationError(null);
    }
  }, [validationError, selectedModel, params, copy.sidebar]);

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
      console.warn("Failed to save AudioStudio library:", err);
    }
  }, [LIBRARY_PERSIST_KEY, savedLibrary, restoredLibraryKey]);

  useEffect(() => {
    if (!modelPickerOpen) return undefined;
    const handleEscape = (e) => {
      if (e.key === "Escape") setModelPickerOpen(false);
    };
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [modelPickerOpen]);

  // Reset / carry compatible params on model switch
  useEffect(() => {
    if (!selectedModel) return;
    if (skipNextModelSyncRef.current) {
      skipNextModelSyncRef.current = false;
      prevModelRef.current = selectedModel;
      return;
    }
    if (prevModelRef.current?.id === selectedModel.id) return;
    const prevInputs = prevModelRef.current?.inputs || null;
    setParams((prev) =>
      sanitizeParamsForModel(selectedModel, prev, {
        preserveShared: true,
        isSameModel: false,
        prevInputs,
      }),
    );
    prevModelRef.current = selectedModel;
  }, [selectedModel]);

  // Persistence: Load
  useEffect(() => {
    try {
      const stored = localStorage.getItem(PERSIST_KEY);
      if (stored) {
        const data = JSON.parse(stored);
        const restoredModel =
          (data.selectedModelId && getAudioModelById(data.selectedModelId)) ||
          getAudioModelById(defaultModelId);
        if (restoredModel) {
          if (restoredModel.id !== selectedModelId) {
            skipNextModelSyncRef.current = true;
            setSelectedModelId(restoredModel.id);
          }
          prevModelRef.current = restoredModel;
          setParams(
            sanitizeParamsForModel(restoredModel, data.params || {}, {
              preserveShared: true,
              isSameModel: true,
            }),
          );
        }
        if (Array.isArray(data.internalHistory)) {
          setInternalHistory(data.internalHistory);
          if (data.internalHistory.length > 0) setShowModelExamples(false);
        }
        if (data.activeResultUrl) {
          setActiveResultUrl(data.activeResultUrl);
          setShowModelExamples(false);
        }
        if (data.activeResultTitle) setActiveResultTitle(data.activeResultTitle);
        if (data.view) setView(data.view);
      }
    } catch (err) {
      console.warn("Failed to load AudioStudio persistence:", err);
    }
  }, [PERSIST_KEY]);

  // Persistence: Save
  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        const state = {
          selectedModelId,
          params,
          internalHistory,
          activeResultUrl,
          activeResultTitle,
          view,
        };
        localStorage.setItem(PERSIST_KEY, JSON.stringify(state));
      } catch (err) {
        console.warn("Failed to save AudioStudio persistence:", err);
      }
    }, 500);
    return () => clearTimeout(timer);
  }, [PERSIST_KEY, selectedModelId, params, internalHistory, activeResultUrl, activeResultTitle, view]);

  // Dropped files
  useEffect(() => {
    if (!droppedFiles || droppedFiles.length === 0) return;
    if (selectedModel) {
      const entries = Object.entries(selectedModel.inputs || {});
      const audioFiles = droppedFiles.filter((f) => f.type.startsWith("audio/"));
      const imageFiles = droppedFiles.filter((f) => f.type.startsWith("image/"));
      const videoFiles = droppedFiles.filter((f) => f.type.startsWith("video/"));

      const uploadTarget = (fieldSchemaEntry, file, isList) => {
        if (!fieldSchemaEntry || !file) return;
        const [key, schema] = fieldSchemaEntry;
        uploadFile(apiKey, file, () => {})
          .then((url) => {
            const mediaBucket =
              schema.field === "image"
                ? "images"
                : schema.field === "videos_list"
                  ? "videos"
                  : "audio";
            recordUploadedMedia(apiKey, mediaBucket, url, file.name);
            setParams((prev) => {
              if (!isList) return { ...prev, [key]: url };
              const maxItems = schema.maxItems || 2;
              const currentList = Array.isArray(prev[key]) ? [...prev[key]] : [];
              if (currentList.length < maxItems) currentList.push(url);
              return { ...prev, [key]: currentList };
            });
          })
          .catch((err) =>
            toast.error(copy.generate.droppedFileUploadError.replace("{message}", err.message), { toasterId: "audio-studio" }),
          );
      };

      if (audioFiles.length > 0) {
        const singleAudio = entries.find(([, s]) => s.field === "audio");
        const listAudio = entries.find(([, s]) => s.field === "audios_list");
        if (singleAudio) uploadTarget(singleAudio, audioFiles[0], false);
        else if (listAudio) uploadTarget(listAudio, audioFiles[0], true);
      } else if (imageFiles.length > 0) {
        const singleImage = entries.find(([, s]) => s.field === "image");
        if (singleImage) uploadTarget(singleImage, imageFiles[0], false);
      } else if (videoFiles.length > 0) {
        const listVideo = entries.find(([, s]) => s.field === "videos_list");
        if (listVideo) uploadTarget(listVideo, videoFiles[0], true);
      }
    }
    onFilesHandled?.();
  }, [droppedFiles, onFilesHandled, selectedModel, apiKey, copy]);

  const addToInternalHistory = useCallback((entry) => {
    setInternalHistory((prev) => [entry, ...prev].slice(0, 30));
  }, []);

  const savedEntryKeys = useMemo(
    () => new Set(savedLibrary.map((item) => String(item.id || item.url))),
    [savedLibrary],
  );

  const toggleSavedAudio = useCallback((entry) => {
    const key = String(entry.id || entry.url);
    setSavedLibrary((prev) => {
      const exists = prev.some((item) => String(item.id || item.url) === key);
      return exists ? prev.filter((item) => String(item.id || item.url) !== key) : [entry, ...prev].slice(0, 60);
    });
  }, []);

  const handleSelectHistory = (entry) => {
    setActiveResultUrl(entry.url);
    setActiveResultTitle(entry.title || entry.prompt || copy.player.defaultTitle);
    setView("result");
    setGenerateError(null);
    setShowModelExamples(false);
    setWorkspaceView("history");
  };

  const handleDeleteHistory = (entryId) => {
    if (armedDeleteId !== entryId) {
      setArmedDeleteId(entryId);
      return;
    }
    setArmedDeleteId(null);
    setInternalHistory((prev) => prev.filter((item, idx) => String(item.id || idx) !== entryId));
  };

  const downloadTrackUrl = async (url, title) => {
    try {
      const response = await fetch(url);
      const blob = await response.blob();
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = blobUrl;
      a.download = title ? `${title.replace(/\s+/g, "_")}.mp3` : "generated_audio.mp3";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(blobUrl);
    } catch {
      window.open(url, "_blank");
    }
  };

  const handleGenerate = async () => {
    if (!selectedModel) return;

    const err = validateAudioParams(selectedModel, params, copy.sidebar);
    if (err) {
      setValidationError(err);
      toast.error(err, { id: "audio-validation", toasterId: "audio-studio" });
      return;
    }

    onGenerationStart?.();
    setIsGenerating(true);
    setValidationError(null);
    setGenerateError(null);
    setWorkspaceView("history");
    setShowModelExamples(false);

    try {
      const audioParams = {
        ...buildAudioPayload(selectedModel, params),
        _modelId: selectedModelId,
      };

      const res = await generateAudio(apiKey, audioParams);

      if (!res?.url) {
        throw new Error(copy.generate.noUrlError);
      }

      const title = params.title || params.prompt || `Generated ${selectedModel.name}`;
      const entry = {
        id: res.id || Date.now().toString(),
        url: res.url,
        title,
        prompt: params.prompt || "",
        model: selectedModelId,
        timestamp: new Date().toISOString(),
      };

      if (!historyItems) addToInternalHistory(entry);

      setActiveResultUrl(res.url);
      setActiveResultTitle(title);
      setView("result");

      if (onGenerationComplete) {
        onGenerationComplete({
          url: res.url,
          model: selectedModelId,
          prompt: params.prompt,
          type: "audio",
        });
      }
    } catch (e) {
      console.error("[AudioStudio]", e);
      const errMsg = formatErrorMessage(e, copy.generate.genericError);
      setGenerateError(errMsg);
      if (onGenerationError) onGenerationError(errMsg);
      else toast.error(errMsg, { toasterId: "audio-studio" });
    } finally {
      setIsGenerating(false);
      onGenerationEnd?.();
    }
  };

  const handleNew = () => {
    setView("input");
    setGenerateError(null);
    setActiveResultUrl(null);
    setActiveResultTitle("");
  };

  const selectedProvider = resolveAudioProvider(selectedModel);
  const previewModels = useMemo(() => {
    const withPreview = audioModels.filter(
      (m) => m.image_url || m.example_url || m.previewUrl,
    );
    return [
      ...withPreview.filter((m) => resolveAudioProvider(m).id === selectedProvider.id),
      ...withPreview.filter((m) => resolveAudioProvider(m).id !== selectedProvider.id),
    ];
  }, [selectedProvider.id]);

  const visibleHistory = useMemo(() => {
    const q = historyQuery.trim().toLowerCase();
    if (!q) return history;
    return history.filter((entry) =>
      [entry.title, entry.prompt, entry.model].some((v) =>
        String(v || "").toLowerCase().includes(q),
      ),
    );
  }, [history, historyQuery]);

  const selectedModelImage = selectedModel?.image_url || selectedModel?.example_url || selectedModel?.previewUrl;
  const markImageFailed = useCallback((url) => {
    if (!url) return;
    setFailedImages((prev) => {
      if (prev.has(url)) return prev;
      const next = new Set(prev);
      next.add(url);
      return next;
    });
  }, []);

  return (
    <div className="video-studio-workspace relative flex h-full min-h-0 w-full flex-col overflow-x-hidden overflow-y-auto custom-scrollbar bg-[#09090a] text-white xl:flex-row xl:overflow-hidden light:!bg-slate-50 light:!text-zinc-900">
      {/* ─── LEFT SIDEBAR CONTROLS (matches Image & Video Studio) ─── */}
      <aside
        ref={sidebarRef}
        className={`${history.length > 0 ? "order-2 h-auto" : "order-1 h-full"} relative flex min-h-0 max-h-none w-full shrink-0 flex-col border-b border-white/[0.08] bg-[#101011] xl:order-1 xl:h-full xl:w-[clamp(350px,22vw,425px)] xl:border-b-0 xl:border-r light:!border-zinc-200 light:!bg-white`}
      >
        <nav
          className="flex h-12 min-w-0 shrink-0 items-stretch gap-4 border-b border-white/[0.08] px-4 light:!border-zinc-200"
          aria-label={copy.result.emptyHeading}
        >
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
            {copy.sidebar.aiModelsTab}
            <span className="absolute inset-x-0 bottom-0 h-0.5 bg-[#edff52] light:!bg-[#718400]" />
          </button>
        </nav>

        <div className="min-h-0 min-w-0 flex-1 space-y-4 overflow-x-hidden overflow-y-auto custom-scrollbar p-4">
          {/* Model Card */}
          <section className="space-y-2" aria-label={copy.sidebar.modelLabel}>
            <div className="flex items-center gap-1.5">
              <h3 className="text-xs font-medium text-white/55 light:!text-zinc-600">
                {copy.sidebar.modelLabel}
              </h3>
              <InfoTooltip
                text={selectedModel?.description}
                label={selectedModel?.name || copy.sidebar.modelLabel}
              />
            </div>

            <div className="space-y-3 rounded-lg border border-white/[0.08] bg-[#0d0d0e] p-2 light:!border-zinc-200 light:!bg-zinc-50">
              <button
                type="button"
                onClick={() => setModelPickerOpen((prev) => !prev)}
                aria-haspopup="dialog"
                aria-expanded={modelPickerOpen}
                className={`group/model relative block h-[136px] w-full overflow-hidden rounded-lg border text-left transition-colors ${
                  modelPickerOpen
                    ? "border-[#edff52]/50 light:!border-[#718400]/45"
                    : "border-white/10 hover:border-white/25 light:!border-zinc-200 light:hover:!border-zinc-300"
                }`}
              >
                {selectedModelImage && !failedImages.has(selectedModelImage) ? (
                  <img
                    src={selectedModelImage}
                    alt=""
                    onError={() => markImageFailed(selectedModelImage)}
                    className="absolute inset-0 h-full w-full object-cover"
                  />
                ) : (
                  <span className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-[#edff52]/10 via-[#151516] to-[#050505] text-[#edff52] light:from-[#edff52]/25 light:via-zinc-100 light:to-white light:text-[#718400]">
                    <FiMusic size={28} aria-hidden="true" />
                  </span>
                )}
                <span className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-black/10" />
                <span className="video-model-card-overlay absolute left-3 top-3 rounded border border-white/15 bg-black/45 px-2 py-1 text-[10px] text-white/80 backdrop-blur-sm">
                  {getModelProviderLabel(selectedModel)}
                </span>
                <span className="video-model-card-overlay absolute right-3 top-3 inline-flex items-center gap-1.5 rounded-lg bg-black/60 px-2.5 py-1.5 text-[11px] font-medium text-white backdrop-blur-sm">
                  {copy.sidebar.changeModel}
                  <FiArrowDown className="-rotate-90" aria-hidden="true" />
                </span>
                <span className="video-model-card-overlay absolute inset-x-3 bottom-3 truncate text-left text-sm font-medium text-white">
                  {selectedModel?.name ?? copy.sidebar.selectModel}
                </span>
              </button>
            </div>
          </section>

          {/* Dynamic Parameters (descriptions moved into 'i' hover tooltips) */}
          <div className="flex flex-col gap-3">
            {selectedModel &&
              Object.entries(selectedModel.inputs || {}).map(([key, schema]) => {
                const isRequired =
                  Array.isArray(selectedModel.required) && selectedModel.required.includes(key);
                const fieldLabel =
                  schema.title || (key === "prompt" ? copy.sidebar.lyricsPromptLabel : key);

                // Single media upload (audio, video, reference image)
                if (schema.type === "string" && ["audio", "video", "image"].includes(schema.field)) {
                  return (
                    <AudioFileUploader
                      key={key}
                      label={schema.title || key}
                      value={params[key] || ""}
                      onChange={(url) => setParams((prev) => ({ ...prev, [key]: url || "" }))}
                      apiKey={apiKey}
                      copy={copy}
                      mediaKind={schema.field}
                      required={isRequired}
                      description={schema.description}
                    />
                  );
                }

                // Media list upload (audios_list or videos_list)
                if (schema.type === "array" && ["audios_list", "videos_list"].includes(schema.field)) {
                  return (
                    <AudioListUploader
                      key={key}
                      label={schema.title || key}
                      value={params[key] || []}
                      onChange={(urls) => setParams((prev) => ({ ...prev, [key]: urls }))}
                      apiKey={apiKey}
                      maxItems={schema.maxItems || 2}
                      copy={copy}
                      mediaKind={schema.field === "videos_list" ? "video" : "audio"}
                      required={isRequired}
                      description={schema.description}
                    />
                  );
                }

                // Structured object arrays (speakers, dialogue_turns, dialogue)
                if (schema.type === "array" && schema.items?.type === "object") {
                  return (
                    <AudioObjectArrayField
                      key={key}
                      fieldKey={key}
                      schema={schema}
                      value={params[key]}
                      onChange={(nextArr) => setParams((prev) => ({ ...prev, [key]: nextArr }))}
                      allParams={params}
                      copy={copy}
                      required={isRequired}
                    />
                  );
                }

                // Boolean switch (matches ModelParameterControls)
                if (schema.type === "boolean") {
                  return (
                    <div
                      key={key}
                      className="flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-[#0d0d0e] px-3 py-2.5 light:!border-zinc-200 light:!bg-zinc-50"
                    >
                      <FieldLabel
                        label={schema.title || key}
                        required={isRequired}
                        description={schema.description}
                      />
                      <button
                        type="button"
                        role="switch"
                        aria-label={schema.title || key}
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

                // Enum dropdown
                if (schema.enum) {
                  return (
                    <AudioEnumDropdown
                      key={key}
                      label={schema.title || key}
                      schema={schema}
                      value={params[key]}
                      onChange={(nextVal) => setParams((prev) => ({ ...prev, [key]: nextVal }))}
                      copy={copy}
                      required={isRequired}
                    />
                  );
                }

                // Numeric range slider
                const { isNumeric, isInteger, min, max, hasRange, step } = getNumericSpec(schema);
                if (isNumeric && hasRange) {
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
                        <FieldLabel
                          label={schema.title || key}
                          required={isRequired}
                          description={schema.description}
                        />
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

                // Multiline textareas (prompt, lyrics, script, scene, sample_context, description)
                const stringExamples = Array.isArray(schema.examples)
                  ? schema.examples.filter((ex) => typeof ex === "string" && ex.trim() !== "")
                  : [];
                const isMultiline = [
                  "prompt",
                  "lyrics",
                  "script",
                  "scene",
                  "sample_context",
                  "description",
                ].includes(key);
                if (isMultiline) {
                  return (
                    <div key={key} className="space-y-1.5">
                      <FieldLabel
                        label={fieldLabel}
                        required={isRequired}
                        description={schema.description}
                      />
                      <textarea
                        value={params[key] || ""}
                        maxLength={schema.maxLength}
                        onChange={(e) => setParams((prev) => ({ ...prev, [key]: e.target.value }))}
                        rows={4}
                        placeholder={
                          schema.placeholder || stringExamples[0] || copy.sidebar.promptPlaceholder
                        }
                        className={`min-h-[112px] max-h-56 w-full resize-y rounded-lg border px-3 py-2.5 text-xs leading-5 text-white outline-none placeholder:text-white/35 focus:border-[#edff52]/60 light:!text-zinc-900 light:placeholder:!text-zinc-400 ${
                          validationError &&
                          isRequired &&
                          !String(params[key] || "").trim()
                            ? "border-red-400/70 bg-red-500/[0.06] light:!border-red-500 light:!bg-red-50"
                            : "border-white/10 bg-[#0d0d0e] light:!border-zinc-200 light:!bg-zinc-50"
                        }`}
                      />
                    </div>
                  );
                }

                // Standard text or unbounded numeric input
                return (
                  <div key={key} className="space-y-1.5">
                    <FieldLabel
                      label={fieldLabel}
                      required={isRequired}
                      description={schema.description}
                    />
                    <input
                      type={isNumeric ? "number" : "text"}
                      min={min}
                      max={max}
                      step={isNumeric ? step : undefined}
                      maxLength={!isNumeric ? schema.maxLength : undefined}
                      value={params[key] !== undefined ? params[key] : ""}
                      placeholder={
                        schema.placeholder ||
                        stringExamples[0] ||
                        copy.sidebar.fieldPlaceholder.replace("{field}", fieldLabel)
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
        </div>

        {/* Full-sidebar Model Picker overlay */}
        {modelPickerOpen && (
          <AudioModelPicker
            selectedModelId={selectedModelId}
            onSelect={(id) => setSelectedModelId(id)}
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
                aria-label="Close"
                className="shrink-0 opacity-70 hover:opacity-100"
              >
                <FiX size={14} aria-hidden="true" />
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={handleGenerate}
            disabled={isGenerating || !selectedModel}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#edff52] px-4 text-sm font-medium text-black transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isGenerating ? (
              <>
                <FiLoader size={15} className="animate-spin" aria-hidden="true" />
                <span>{copy.generate.generating}</span>
              </>
            ) : (
              <>
                <span>{copy.generate.cta}</span>
                <GenerationCost
                  generate={generateAudio}
                  params={selectedModel ? { ...buildAudioPayload(selectedModel, params), _modelId: selectedModelId } : null}
                />
              </>
            )}
          </button>
        </div>
      </aside>

      {/* ─── RIGHT WORKSPACE PANEL (matches Image & Video Studio) ─── */}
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

          {/* Active Player / Error Banner */}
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
                <div className="w-full max-w-2xl space-y-3">
                  <div className="flex items-center justify-between px-1">
                    <button
                      onClick={handleNew}
                      className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-[#111112] px-3 py-1.5 text-xs font-medium text-white/75 transition hover:border-white/25 hover:text-white light:!border-zinc-200 light:!bg-white light:!text-zinc-700 light:hover:!text-zinc-900"
                      type="button"
                    >
                      <FiArrowDown className="rotate-90" size={12} aria-hidden="true" />
                      <span>{copy.result.newGeneration}</span>
                    </button>
                    <span className="inline-flex items-center gap-2 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-3 py-1 text-[11px] font-medium text-emerald-400 light:!text-emerald-700">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                      {copy.result.success}
                    </span>
                  </div>
                  <PremiumAudioPlayer url={activeResultUrl} title={activeResultTitle} copy={copy} />
                </div>
              )}
            </section>
          )}

          {/* Library View OR Initial Showcase View */}
          {(workspaceView === "library" ||
            (workspaceView === "history" && showModelExamples && history.length === 0 && !isGenerating && !activeResultUrl && !generateError)) && (
            <div className="flex flex-col gap-6 pb-6">
              {selectedModel && (
                <section
                  className="grid overflow-hidden rounded-xl border border-white/[0.08] bg-[#111112] light:!border-zinc-200 light:!bg-white lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]"
                  aria-labelledby="audio-featured-model-title"
                >
                  <div className="flex min-w-0 flex-col justify-center p-5 sm:p-7">
                    <span className="mb-3 w-fit rounded border border-white/10 px-2 py-1 text-[10px] font-medium text-white/50 light:!border-zinc-200 light:!text-zinc-500">
                      {copy.workspace.featuredModel}
                    </span>
                    <h1
                      id="audio-featured-model-title"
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
                    {selectedModelImage && !failedImages.has(selectedModelImage) ? (
                      <img
                        src={selectedModelImage}
                        alt={selectedModel.name}
                        onError={() => markImageFailed(selectedModelImage)}
                        className="absolute inset-0 h-full w-full object-cover"
                      />
                    ) : (
                      <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#edff52]/10 via-[#151516] to-[#08080a] p-4 text-center light:from-[#edff52]/20 light:via-zinc-100 light:to-white">
                        <span className={`flex h-11 w-11 items-center justify-center overflow-hidden rounded-xl border ${selectedProvider.bg} light:!border-zinc-200 light:!bg-white`}>
                          {selectedProvider.logo ? (
                            <img
                              src={selectedProvider.logo}
                              alt=""
                              aria-hidden="true"
                              className={`h-full w-full object-contain p-2 ${selectedProvider.invert ? "invert" : ""}`}
                            />
                          ) : (
                            <FiMusic size={20} aria-hidden="true" />
                          )}
                        </span>
                      </div>
                    )}
                    <span className="video-model-card-overlay absolute left-3 top-3 rounded bg-black/60 px-2 py-1 text-[10px] text-white backdrop-blur-sm light:!text-white">
                      {getModelProviderLabel(selectedModel)}
                    </span>
                  </div>
                </section>
              )}

              <section aria-labelledby="audio-library-models-title">
                <div className="mb-2.5 flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <h2
                      id="audio-library-models-title"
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

                <div className="columns-2 gap-2.5 md:columns-3 xl:columns-4">
                  {previewModels.map((model, index) => {
                    const isSelected = model.id === selectedModelId;
                    const thumb = model.image_url || model.example_url || model.previewUrl;
                    const hasValidThumb = thumb && !failedImages.has(thumb);
                    return (
                      <button
                        key={model.id}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => {
                          setSelectedModelId(model.id);
                          setModelPickerOpen(false);
                        }}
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
                                : "aspect-video"
                          }`}
                        >
                          {hasValidThumb ? (
                            <img
                              src={thumb}
                              alt=""
                              loading="lazy"
                              onError={() => markImageFailed(thumb)}
                              className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                            />
                          ) : (
                            <span className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-[#edff52]/10 via-[#151516] to-[#050505] text-[#edff52] light:from-[#edff52]/25 light:via-zinc-100 light:to-white light:text-[#718400]">
                              <FiMusic size={28} aria-hidden="true" />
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

              {/* Saved Audio Tracks in Library */}
              {workspaceView === "library" && (
                <section aria-labelledby="audio-saved-library-title" className="pt-2">
                  <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
                    <div>
                      <h2
                        id="audio-saved-library-title"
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
                      {savedLibrary.map((entry, idx) => {
                        const isPlayingEntry = activeResultUrl === entry.url && view === "result";
                        return (
                          <div
                            key={entry.id || entry.url || idx}
                            onClick={() => handleSelectHistory(entry)}
                            className={`flex cursor-pointer flex-col justify-between gap-3 rounded-xl border p-4 transition ${
                              isPlayingEntry
                                ? "border-[#edff52]/55 bg-[#edff52]/[0.06] light:!border-[#718400]/50"
                                : "border-white/[0.08] bg-[#111112] hover:border-white/25 light:!border-zinc-200 light:!bg-white"
                            }`}
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#edff52]/15 text-[#edff52] light:!bg-[#718400]/15 light:!text-[#718400]">
                                  <FiPlay size={13} aria-hidden="true" />
                                </span>
                                <div className="min-w-0">
                                  <p className="truncate text-xs font-medium text-white light:!text-zinc-900">
                                    {entry.title || entry.prompt || copy.history.untitled}
                                  </p>
                                  <span className="text-[10px] uppercase tracking-wider text-white/45 light:!text-zinc-500">
                                    {entry.model || copy.history.fallbackModel}
                                  </span>
                                </div>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    downloadTrackUrl(entry.url, entry.title);
                                  }}
                                  aria-label={copy.player.download}
                                  className="flex h-7 w-7 items-center justify-center rounded-md border border-white/10 text-white/60 transition hover:border-white/25 hover:text-white light:!border-zinc-200 light:!text-zinc-600"
                                >
                                  <FiDownload size={12} aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    toggleSavedAudio(entry);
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
                        );
                      })}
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
            <section className="animate-fade-in-up pb-6" aria-labelledby="audio-studio-how-title">
              <p className="mb-2 text-xs font-medium uppercase tracking-wide text-[#edff52] light:!text-[#718400]">
                {copy.workspace.howItWorks}
              </p>
              <h2 id="audio-studio-how-title" className="text-xl font-medium tracking-tight">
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
                <section className="mb-4" aria-labelledby="audio-history-title">
                  <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
                    <div>
                      <h1 id="audio-history-title" className="text-xl font-medium tracking-tight">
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
                        placeholder={copy.workspace.searchAudio}
                        aria-label={copy.workspace.searchAudio}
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
                      className="flex flex-col justify-between gap-3 rounded-xl border border-[#edff52]/35 bg-[#111112] p-4 light:!border-[#718400]/35 light:!bg-white"
                    >
                      <div className="flex items-start gap-3">
                        <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#edff52]/10 text-[#edff52] light:!bg-[#718400]/10 light:!text-[#718400]">
                          <FiLoader size={16} className="animate-spin" aria-hidden="true" />
                        </span>
                        <div className="min-w-0">
                          <p className="line-clamp-2 text-xs font-medium leading-snug text-white light:!text-zinc-900">
                            {String(params.prompt || params.lyrics || params.text || "").trim() ||
                              copy.result.loadingHeading}
                          </p>
                          <span className="mt-0.5 block text-[10px] text-white/50 light:!text-zinc-500">
                            {copy.result.loadingSubtext}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-2.5 light:!border-zinc-100">
                        <span className="rounded-md border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[10px] font-medium text-white/60 light:!border-zinc-200 light:!bg-zinc-50 light:!text-zinc-600">
                          {selectedModel?.name || selectedModelId || copy.history.fallbackModel}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#edff52] light:!text-[#718400]">
                          <FiMusic size={11} className="animate-pulse" aria-hidden="true" />
                          <span>{copy.generate.generating}</span>
                        </span>
                      </div>
                    </div>
                  )}
                  {visibleHistory.map((entry, idx) => {
                    const entryKey = String(entry.id || entry.url || idx);
                    const isActive = activeResultUrl === entry.url && view === "result";
                    const isSaved = savedEntryKeys.has(String(entry.id || entry.url));
                    const isArmedDelete = armedDeleteId === entryKey;
                    return (
                      <div
                        key={entryKey}
                        onClick={() => handleSelectHistory(entry)}
                        className={`group flex cursor-pointer flex-col justify-between gap-3 rounded-xl border p-4 transition ${
                          isActive
                            ? "border-[#edff52]/55 bg-[#edff52]/[0.06] light:!border-[#718400]/50 light:!bg-[#718400]/[0.06]"
                            : "border-white/[0.08] bg-[#111112] hover:border-white/25 light:!border-zinc-200 light:!bg-white light:hover:!border-zinc-300"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                                isActive
                                  ? "bg-[#edff52] text-black"
                                  : "bg-white/[0.06] text-white/70 light:!bg-zinc-100 light:!text-zinc-600"
                              }`}
                            >
                              {isActive ? <FiVolume2 size={15} aria-hidden="true" /> : <FiPlay size={14} aria-hidden="true" />}
                            </span>
                            <div className="min-w-0">
                              <p className="line-clamp-2 text-xs font-medium leading-snug text-white light:!text-zinc-900">
                                {entry.title || entry.prompt || copy.history.untitled}
                              </p>
                              {entry.timestamp && (
                                <span className="mt-0.5 block text-[10px] text-white/40 light:!text-zinc-500">
                                  {new Date(entry.timestamp).toLocaleString(locale)}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-2.5 light:!border-zinc-100">
                          <span className="rounded-md border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[10px] font-medium text-white/60 light:!border-zinc-200 light:!bg-zinc-50 light:!text-zinc-600">
                            {entry.model || copy.history.fallbackModel}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                downloadTrackUrl(entry.url, entry.title);
                              }}
                              title={copy.player.download}
                              aria-label={copy.player.download}
                              className="flex h-7 w-7 items-center justify-center rounded-md border border-white/10 text-white/55 transition hover:border-white/25 hover:text-white light:!border-zinc-200 light:!text-zinc-600"
                            >
                              <FiDownload size={12} aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleSavedAudio(entry);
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
                                title={isArmedDelete ? copy.history.confirmDelete : copy.history.delete}
                                aria-label={isArmedDelete ? copy.history.confirmDelete : copy.history.delete}
                                className={`inline-flex h-7 items-center gap-1 rounded-md border px-2 text-[11px] transition ${
                                  isArmedDelete
                                    ? "border-red-400/50 bg-red-500/15 text-red-300 light:!text-red-600"
                                    : "border-white/10 text-white/55 hover:border-red-400/35 hover:text-red-300 light:!border-zinc-200 light:!text-zinc-600"
                                }`}
                              >
                                <FiTrash2 size={11} aria-hidden="true" />
                                {isArmedDelete && <span>{copy.history.confirmDelete}</span>}
                              </button>
                            )}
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

      <Toaster
        toasterId="audio-studio"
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
