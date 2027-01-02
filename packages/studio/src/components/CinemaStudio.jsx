"use client";

import { useState, useEffect, useRef, useCallback, useMemo, useId } from "react";
import toast, { Toaster } from "react-hot-toast";
import {
  FiBookmark,
  FiCamera,
  FiCheck,
  FiChevronDown,
  FiClock,
  FiCopy,
  FiDownload,
  FiFolder,
  FiGrid,
  FiImage,
  FiInfo,
  FiList,
  FiLoader,
  FiSearch,
  FiSliders,
  FiTrash2,
  FiUploadCloud,
  FiX,
} from "react-icons/fi";
import { generateImage, uploadFile } from "../muapi.js";
import { formatErrorMessage } from "../utils/formatError.js";
import {
  APERTURES,
  ASPECT_RATIOS,
  ASSET_URLS,
  CAMERAS,
  CINEMA_PRESETS,
  FOCAL_LENGTHS,
  LENSES,
  RESOLUTIONS,
  buildCinemaPayload,
} from "../utils/cinemaPresets.js";
import { scopedPersistKey, migrateLegacyPersistKey } from "../persistKey.js";
import MobileGenerationActions from "./MobileGenerationActions.jsx";
import UploadedMediaDropdown, {
  useUploadedMediaLibrary,
} from "./UploadedMediaDropdown.jsx";
import { GenerationCost } from "../costEstimate.js";
import en from "../messages/en/cinemaStudio.json";
import zh from "../messages/zh/cinemaStudio.json";
import cs from "../messages/cs/cinemaStudio.json";
import { resolveCopy } from "../i18nUtils";

const UPLOAD_STATE = {
  IDLE: "idle",
  UPLOADING: "uploading",
  READY: "ready",
};

const isImageFile = (file) => {
  if (!file) return false;
  if (file.type && file.type.startsWith("image/")) return true;
  const ext = file.name?.split(".").pop()?.toLowerCase();
  return ["jpg", "jpeg", "png", "webp", "avif", "gif", "bmp"].includes(ext);
};

async function fetchImageAsPngBlob(url) {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Image request failed with status ${response.status}.`);
  }

  const sourceBlob = await response.blob();
  if (sourceBlob.type === "image/png") return sourceBlob;

  const objectUrl = URL.createObjectURL(sourceBlob);
  try {
    const image = await new Promise((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error("Could not decode the image."));
      element.src = objectUrl;
    });

    const canvas = document.createElement("canvas");
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;

    const context = canvas.getContext("2d");
    if (!context) {
      throw new Error("Could not create an image clipboard canvas.");
    }

    context.drawImage(image, 0, 0);
    return await new Promise((resolve, reject) => {
      canvas.toBlob(
        (blob) =>
          blob
            ? resolve(blob)
            : reject(new Error("Could not convert the image to PNG.")),
        "image/png",
      );
    });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

async function downloadShotUrl(url, filename) {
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

function FieldLabel({ label, required = false, description, compact = false, htmlFor }) {
  return (
    <div className="flex min-w-0 items-center gap-1.5">
      <label
        htmlFor={htmlFor}
        className={`${compact ? "text-[11px]" : "text-xs"} truncate font-medium text-white/65 light:!text-zinc-600`}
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
// Searchable Enum Dropdown (matches Image, Video & Audio Studios)
// ---------------------------------------------------------------------------
function CinemaDropdown({
  label,
  options,
  value,
  onChange,
  copy = en,
  description,
  compact = false,
  formatLabel = (v) => String(v),
  getIconUrl,
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState("");
  const containerRef = useRef(null);

  const showSearch = options.length > 7;
  const filteredOptions = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return options;
    return options.filter((opt) =>
      `${opt} ${formatLabel(opt)}`.toLowerCase().includes(q),
    );
  }, [options, search, formatLabel]);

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

  const activeIconUrl = getIconUrl?.(value);

  return (
    <div ref={containerRef} className={compact ? "space-y-1" : "space-y-1.5"}>
      <FieldLabel label={label} description={description} compact={compact} />
      <div className="relative">
        <button
          type="button"
          aria-haspopup="listbox"
          aria-expanded={isOpen}
          onClick={() => {
            setSearch("");
            setIsOpen((prev) => !prev);
          }}
          className={`flex py-2 w-full min-w-0 items-center justify-between gap-2 rounded-lg border px-3 text-left text-sm outline-none transition ${
            isOpen
              ? "border-[#edff52]/55 bg-[#edff52]/[0.06] text-white light:!border-[#718400]/45 light:!bg-[#718400]/[0.06] light:!text-zinc-900"
              : "border-white/10 bg-[#111] text-white hover:border-white/20 light:!border-zinc-200 light:!bg-white light:!text-zinc-900 light:hover:!border-zinc-300"
          }`}
        >
          <span className="flex min-w-0 items-center gap-2">
            {activeIconUrl && (
              <img
                src={activeIconUrl}
                alt=""
                aria-hidden="true"
                className="h-4 w-4 shrink-0 rounded bg-white/[0.06] object-contain p-0.5 light:!bg-zinc-100"
              />
            )}
            <span className={`min-w-0 truncate ${compact ? "text-xs" : "text-sm"}`}>
              {formatLabel(value) || copy.rig.selectOption}
            </span>
          </span>
          <FiChevronDown
            aria-hidden="true"
            className={`shrink-0 text-current/50 transition-transform ${isOpen ? "rotate-180" : ""}`}
          />
        </button>

        {isOpen && (
          <div className="audio-dropdown-panel absolute bottom-full left-0 right-0 z-50 mb-1.5 rounded-lg border border-white/10 bg-[#141417] p-1.5 shadow-2xl light:!border-zinc-200 light:!bg-white">
            {showSearch && (
              <div className="relative mb-1.5">
                <FiSearch className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-white/35 light:!text-zinc-400" size={12} aria-hidden="true" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={copy.rig.searchOptions}
                  aria-label={copy.rig.searchOptions}
                  className="w-full rounded-md border border-white/10 bg-[#0d0d0e] py-1.5 pl-8 pr-2.5 text-xs text-white outline-none placeholder:text-white/35 focus:border-[#edff52]/60 light:!border-zinc-200 light:!bg-zinc-50 light:!text-zinc-900"
                />
              </div>
            )}
            <div className="flex max-h-56 flex-col gap-0.5 overflow-y-auto custom-scrollbar">
              {filteredOptions.map((opt) => {
                const isSelected = String(opt) === String(value);
                const iconUrl = getIconUrl?.(opt);
                return (
                  <button
                    key={String(opt)}
                    type="button"
                    onClick={() => {
                      onChange(opt);
                      setIsOpen(false);
                    }}
                    className={`flex min-h-8 w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-xs font-medium transition ${
                      isSelected
                        ? "bg-[#edff52]/10 text-[#edff52] light:!bg-[#718400]/[0.08] light:!text-[#718400]"
                        : "text-white/75 hover:bg-white/[0.06] hover:text-white light:!text-zinc-700 light:hover:!bg-zinc-100 light:hover:!text-zinc-900"
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      {iconUrl && (
                        <img
                          src={iconUrl}
                          alt=""
                          aria-hidden="true"
                          className="h-5 w-5 shrink-0 rounded bg-white/[0.06] object-contain p-0.5 light:!bg-zinc-100"
                        />
                      )}
                      <span className="truncate">{formatLabel(opt)}</span>
                    </span>
                    {isSelected && <FiCheck size={12} className="shrink-0" aria-hidden="true" />}
                  </button>
                );
              })}
              {filteredOptions.length === 0 && (
                <p className="px-3 py-3 text-center text-xs text-white/45 light:!text-zinc-500">
                  {copy.rig.noOptions}
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Reference Image Dropzone
// ---------------------------------------------------------------------------
function ReferenceFrameDropzone({
  value,
  uploadState,
  progress,
  onUpload,
  onClear,
  copy = en,
}) {
  const inputRef = useRef(null);
  const dragCounterRef = useRef(0);
  const [isDragging, setIsDragging] = useState(false);

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <FieldLabel
          label={copy.referenceImage.label}
          description={copy.referenceImage.description}
        />
        {uploadState === UPLOAD_STATE.READY && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onClear();
            }}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-red-400 transition-colors hover:text-red-300 light:!text-red-600 light:hover:!text-red-700"
          >
            <FiTrash2 size={11} aria-hidden="true" />
            {copy.referenceImage.clear}
          </button>
        )}
      </div>

      <div
        role="button"
        tabIndex={0}
        onClick={() => uploadState === UPLOAD_STATE.IDLE && inputRef.current?.click()}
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
          const files = Array.from(e.dataTransfer?.files || []).filter(isImageFile);
          if (files.length > 0) onUpload(files);
        }}
        className={`group relative flex items-center gap-3 rounded-lg border px-3 py-2.5 transition-colors cursor-pointer ${
          isDragging
            ? "border-[#edff52] bg-[#edff52]/10"
            : uploadState === UPLOAD_STATE.READY
              ? "border-[#edff52]/40 bg-[#edff52]/[0.06] light:!border-[#718400]/40 light:!bg-[#718400]/[0.06]"
              : "border-dashed border-white/15 bg-white/[0.02] hover:border-[#edff52]/45 hover:bg-white/[0.04] light:!border-zinc-300 light:!bg-zinc-50 light:hover:!border-[#718400]/50 light:hover:!bg-zinc-100"
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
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
                {copy.referenceImage.uploadPrompt}
              </div>
              <div className="mt-0.5 text-[10px] text-white/45 light:!text-zinc-500">
                {copy.referenceImage.uploadHint}
              </div>
            </div>
          </>
        )}

        {uploadState === UPLOAD_STATE.UPLOADING && (
          <div className="flex w-full items-center gap-3">
            <FiLoader size={16} className="shrink-0 animate-spin text-[#edff52] light:!text-[#718400]" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <div className="mb-1 flex justify-between text-[11px] font-medium text-white/85 light:!text-zinc-800">
                <span>{copy.referenceImage.uploading}</span>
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

        {uploadState === UPLOAD_STATE.READY && value && (
          <>
            <img
              src={value}
              alt={copy.referenceImage.alt}
              className="h-9 w-9 shrink-0 rounded-md border border-white/15 object-cover light:!border-zinc-300"
            />
            <div className="min-w-0 flex-1 text-left">
              <div className="truncate text-xs font-medium text-white light:!text-zinc-900">
                {copy.referenceImage.alt}
              </div>
              <div className="text-[10px] font-medium text-[#edff52] light:!text-[#718400]">
                {copy.referenceImage.ready}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Minimal 4-Column Optical Configurator Modal (Camera, Lens, Focal, Aperture)
// ---------------------------------------------------------------------------
function OpticalOptionColumn({ title, items, columnKey, value, onChange }) {
  return (
    <section className="flex min-w-0 flex-col">
      <div className="mb-2 flex items-center justify-between px-1">
        <h3 className="text-[11px] font-medium uppercase tracking-wider text-white/45 light:!text-zinc-500">
          {title}
        </h3>
        <span className="text-[11px] font-medium text-[#edff52] light:!text-[#718400]">
          {columnKey === "focal" ? `${value}mm` : value}
        </span>
      </div>

      <div
        role="listbox"
        aria-label={title}
        className={`custom-scrollbar max-h-[296px] overflow-y-auto rounded-xl border border-white/[0.06] bg-[#0b0b0c] p-1.5 light:!border-zinc-200/80 light:!bg-zinc-50/70 ${
          columnKey === "focal" ? "grid grid-cols-2 gap-1.5 sm:grid-cols-1" : "flex flex-col gap-1"
        }`}
      >
        {items.map((item) => {
          const imageUrl = ASSET_URLS[item];
          const selected = String(item) === String(value);

          return (
            <button
              key={item}
              type="button"
              role="option"
              aria-selected={selected}
              onClick={() => onChange(item)}
              className={`flex w-full items-center justify-between gap-2.5 rounded-lg border px-2.5 py-2 text-left transition ${
                selected
                  ? "border-[#edff52]/50 bg-[#edff52]/[0.09] text-white light:!border-[#718400]/45 light:!bg-[#718400]/[0.08] light:!text-zinc-900"
                  : "border-transparent text-white/65 hover:bg-white/[0.05] hover:text-white light:!text-zinc-600 light:hover:!bg-white light:hover:!text-zinc-900"
              }`}
            >
              <span className="flex min-w-0 items-center gap-2.5">
                {imageUrl && (
                  <span
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md p-1 ${
                      selected
                        ? "bg-white/[0.08] light:!bg-white"
                        : "bg-white/[0.03] light:!bg-white/80"
                    }`}
                  >
                    <img
                      src={imageUrl}
                      alt=""
                      aria-hidden="true"
                      className="h-full w-full object-contain"
                    />
                  </span>
                )}
                <span className="truncate text-xs font-medium">
                  {item}
                  {columnKey === "focal" ? "mm" : ""}
                </span>
              </span>
              {selected && (
                <FiCheck
                  size={13}
                  className="shrink-0 text-[#edff52] light:!text-[#718400]"
                  aria-hidden="true"
                />
              )}
            </button>
          );
        })}
      </div>
    </section>
  );
}

function CameraControlsOverlay({
  isOpen,
  onClose,
  settings,
  onSettingsChange,
  copy,
}) {
  const backdropRef = useRef(null);

  const handleBackdropClick = (e) => {
    if (e.target === backdropRef.current) onClose();
  };

  const updateSetting = (key) => (val) => {
    onSettingsChange((prev) => ({ ...prev, [key]: val }));
  };

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const activeCameraImg = ASSET_URLS[settings.camera];
  const activeLensImg = ASSET_URLS[settings.lens];

  return (
    <div
      ref={backdropRef}
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm animate-fade-in light:!bg-zinc-950/35"
      onClick={handleBackdropClick}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="camera-config-title"
        aria-describedby="camera-config-description"
        className="flex max-h-[calc(100vh-2rem)] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-white/[0.08] bg-[#101011] text-white shadow-2xl animate-scale-up light:!border-zinc-200 light:!bg-white light:!text-zinc-900 light:shadow-[0_24px_64px_rgba(15,23,42,0.16)]"
      >
        {/* Minimal Header */}
        <div className="flex items-center justify-between gap-4 border-b border-white/[0.08] px-5 py-4 light:!border-zinc-200">
          <div className="min-w-0">
            <h2
              id="camera-config-title"
              className="text-sm font-semibold tracking-tight text-white light:!text-zinc-900"
            >
              {copy.cameraOverlay.title}
            </h2>
            <p
              id="camera-config-description"
              className="mt-0.5 truncate text-xs text-white/50 light:!text-zinc-500"
            >
              {copy.cameraOverlay.description}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={copy.cameraOverlay.closeAria}
            title={copy.cameraOverlay.close}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/[0.08] text-white/55 transition hover:border-white/20 hover:bg-white/[0.06] hover:text-white light:!border-zinc-200 light:!text-zinc-500 light:hover:!border-zinc-300 light:hover:!bg-zinc-100 light:hover:!text-zinc-900"
          >
            <FiX size={15} aria-hidden="true" />
          </button>
        </div>

        {/* 4-Column Minimal Selector Grid */}
        <div className="custom-scrollbar min-h-0 flex-1 overflow-y-auto p-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-[1.3fr_1.3fr_0.75fr_0.85fr]">
            <OpticalOptionColumn
              title={copy.cameraOverlay.columns.camera}
              items={CAMERAS}
              columnKey="camera"
              value={settings.camera}
              onChange={updateSetting("camera")}
            />
            <OpticalOptionColumn
              title={copy.cameraOverlay.columns.lens}
              items={LENSES}
              columnKey="lens"
              value={settings.lens}
              onChange={updateSetting("lens")}
            />
            <OpticalOptionColumn
              title={copy.cameraOverlay.columns.focalLength}
              items={FOCAL_LENGTHS}
              columnKey="focal"
              value={settings.focal}
              onChange={updateSetting("focal")}
            />
            <OpticalOptionColumn
              title={copy.cameraOverlay.columns.aperture}
              items={APERTURES}
              columnKey="aperture"
              value={settings.aperture}
              onChange={updateSetting("aperture")}
            />
          </div>
        </div>

        {/* Minimal Footer Summary + Done */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] bg-[#0c0c0d] px-5 py-3.5 light:!border-zinc-200 light:!bg-zinc-50">
          <div className="flex min-w-0 items-center gap-2.5 text-xs text-white/65 light:!text-zinc-600">
            {(activeCameraImg || activeLensImg) && (
              <span className="flex shrink-0 items-center gap-1.5 rounded-md border border-white/[0.08] bg-white/[0.04] px-1.5 py-1 light:!border-zinc-200 light:!bg-white">
                {activeCameraImg && (
                  <img src={activeCameraImg} alt="" className="h-4 w-4 object-contain" />
                )}
                {activeLensImg && (
                  <img src={activeLensImg} alt="" className="h-4 w-4 object-contain" />
                )}
              </span>
            )}
            <span className="truncate font-medium text-white/85 light:!text-zinc-800">
              {settings.camera} · {settings.lens} · {settings.focal}mm · {settings.aperture}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-8 shrink-0 items-center justify-center rounded-lg bg-[#edff52] px-4 text-xs font-medium text-black transition hover:brightness-95"
          >
            {copy.cameraOverlay.done || copy.cameraOverlay.close}
          </button>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main Cinema Studio Component (Split-Pane Image/Video Studio Architecture)
// ---------------------------------------------------------------------------
export default function CinemaStudio({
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
  const LEGACY_PERSIST_KEY = "hg_cinema_studio_persistent";
  const PERSIST_KEY = scopedPersistKey(LEGACY_PERSIST_KEY, apiKey);
  const LIBRARY_PERSIST_KEY = scopedPersistKey("hg_cinema_studio_library_v1", apiKey);

  useEffect(() => {
    migrateLegacyPersistKey(LEGACY_PERSIST_KEY, PERSIST_KEY);
  }, [PERSIST_KEY]);

  // ── Rig & Shot Settings ──────────────────────────────────────────────────
  const [settings, setSettings] = useState({
    prompt: "",
    aspect_ratio: "16:9",
    camera: CAMERAS[0],
    lens: LENSES[0],
    focal: 35,
    aperture: "f/1.4",
  });
  const [resolution, setResolution] = useState("2K");
  const [selectedPresetId, setSelectedPresetId] = useState(CINEMA_PRESETS[0]?.id || "");

  // ── Reference Upload State ───────────────────────────────────────────────
  const [uploadedImage, setUploadedImage] = useState(null);
  const [uploadState, setUploadState] = useState(UPLOAD_STATE.IDLE);
  const [imageUploadProgress, setImageUploadProgress] = useState(0);

  // ── Workspace UI State ───────────────────────────────────────────────────
  const [isOverlayOpen, setIsOverlayOpen] = useState(false);
  const [workspaceView, setWorkspaceView] = useState("history"); // 'history' | 'library' | 'how'
  const [showExamples, setShowExamples] = useState(true);
  const [historyQuery, setHistoryQuery] = useState("");
  const [historyLayout, setHistoryLayout] = useState("grid");
  const [savedLibrary, setSavedLibrary] = useState([]);
  const [restoredLibraryKey, setRestoredLibraryKey] = useState(null);
  const [armedDeleteId, setArmedDeleteId] = useState(null);
  const [fullscreenUrl, setFullscreenUrl] = useState(null);

  // ── Generation State ─────────────────────────────────────────────────────
  const [isGenerating, setIsGenerating] = useState(false);
  const [validationError, setValidationError] = useState(null);
  const [generateError, setGenerateError] = useState(null);
  const [internalHistory, setInternalHistory] = useState([]);
  const [copiedPromptIndex, setCopiedPromptIndex] = useState(null);
  const [copiedImageIndex, setCopiedImageIndex] = useState(null);
  const hasRestored = useRef(false);
  const textareaRef = useRef(null);

  // Derive effective history (prop wins over internal)
  const history = historyItems != null ? historyItems : internalHistory;

  // ── Library Persistence ──────────────────────────────────────────────────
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
      console.warn("Failed to save CinemaStudio library:", err);
    }
  }, [LIBRARY_PERSIST_KEY, savedLibrary, restoredLibraryKey]);

  // ── Persistence: Load ────────────────────────────────────────────────────
  useEffect(() => {
    hasRestored.current = false;
    try {
      const stored = localStorage.getItem(PERSIST_KEY);
      if (stored) {
        const data = JSON.parse(stored);
        if (data.settings) setSettings((prev) => ({ ...prev, ...data.settings }));
        if (data.resolution) setResolution(data.resolution);
        if (Array.isArray(data.internalHistory)) {
          setInternalHistory(data.internalHistory);
          if (data.internalHistory.length > 0) setShowExamples(false);
        }
        if (data.uploadedImage) {
          setUploadedImage(data.uploadedImage);
          setUploadState(UPLOAD_STATE.READY);
        }
      }
    } catch (err) {
      console.warn("Failed to load CinemaStudio persistence:", err);
    } finally {
      hasRestored.current = true;
    }
  }, [PERSIST_KEY]);

  // ── Persistence: Save ────────────────────────────────────────────────────
  useEffect(() => {
    if (!hasRestored.current) return;
    const timer = setTimeout(() => {
      try {
        localStorage.setItem(
          PERSIST_KEY,
          JSON.stringify({
            settings,
            resolution,
            internalHistory,
            uploadedImage,
          }),
        );
      } catch (err) {
        console.warn("Failed to save CinemaStudio persistence:", err);
      }
    }, 500);
    return () => clearTimeout(timer);
  }, [PERSIST_KEY, settings, resolution, internalHistory, uploadedImage]);

  useEffect(() => {
    if (!fullscreenUrl) return undefined;
    const handleEsc = (e) => {
      if (e.key === "Escape") setFullscreenUrl(null);
    };
    window.addEventListener("keydown", handleEsc);
    return () => window.removeEventListener("keydown", handleEsc);
  }, [fullscreenUrl]);

  const {
    images: uploadedImages,
    recordMedia,
    deleteMedia,
  } = useUploadedMediaLibrary(apiKey);

  // ── Reference Upload Handler ─────────────────────────────────────────────
  const handleImageUpload = useCallback(
    async (files) => {
      const file = Array.isArray(files) ? files[0] : files;
      if (!file) return;
      if (file.size > 10 * 1024 * 1024) {
        toast.error(copy.referenceImage.tooLarge, { toasterId: "cinema-studio" });
        return;
      }
      setUploadState(UPLOAD_STATE.UPLOADING);
      setImageUploadProgress(0);
      try {
        const url = await uploadFile(apiKey, file, (progress) => {
          setImageUploadProgress(progress);
        });
        if (url) {
          setUploadedImage(url);
          setUploadState(UPLOAD_STATE.READY);
          recordMedia("images", url, file.name);
        } else {
          setUploadState(UPLOAD_STATE.IDLE);
        }
      } catch (err) {
        setUploadState(UPLOAD_STATE.IDLE);
        toast.error(copy.referenceImage.uploadFailed.replace("{message}", err.message), { toasterId: "cinema-studio" });
      } finally {
        setImageUploadProgress(0);
      }
    },
    [apiKey, copy, recordMedia],
  );

  // Dropped files handler
  useEffect(() => {
    if (!droppedFiles || droppedFiles.length === 0) return;
    const imageFile = droppedFiles.find(isImageFile);
    if (imageFile) handleImageUpload(imageFile);
    onFilesHandled?.();
  }, [droppedFiles, onFilesHandled, handleImageUpload]);

  // ── Cost & Payload Builder ───────────────────────────────────────────────
  const buildCinemaParams = useCallback(
    () =>
      buildCinemaPayload({
        prompt: settings.prompt,
        camera: settings.camera,
        lens: settings.lens,
        focal: settings.focal,
        aperture: settings.aperture,
        aspect_ratio: settings.aspect_ratio,
        resolution,
        uploadedImage,
      }),
    [settings, resolution, uploadedImage],
  );

  // ── Generate ─────────────────────────────────────────────────────────────
  const handleGenerate = async () => {
    const basePrompt = settings.prompt.trim();
    if (!basePrompt) {
      setValidationError(copy.errors.missingPrompt);
      toast.error(copy.errors.missingPrompt, {
        id: "cinema-validation",
        toasterId: "cinema-studio",
      });
      textareaRef.current?.focus();
      return;
    }
    if (isGenerating) return;

    onGenerationStart?.();
    setIsGenerating(true);
    setValidationError(null);
    setGenerateError(null);
    setWorkspaceView("history");
    setShowExamples(false);

    try {
      const payload = buildCinemaParams();
      const res = await generateImage(apiKey, payload);

      if (res && res.url) {
        const entry = {
          id: res.id || Date.now().toString(),
          url: res.url,
          timestamp: Date.now(),
          settings: {
            prompt: basePrompt,
            camera: settings.camera,
            lens: settings.lens,
            focal: settings.focal,
            aperture: settings.aperture,
            aspect_ratio: settings.aspect_ratio,
            resolution,
          },
        };

        if (historyItems == null) {
          setInternalHistory((prev) => [entry, ...prev].slice(0, 50));
        }

        if (onGenerationComplete) {
          onGenerationComplete({
            url: res.url,
            model: payload.model,
            prompt: basePrompt,
            type: "cinema",
          });
        }
      } else {
        throw new Error(copy.errors.generationFailed);
      }
    } catch (e) {
      console.error("[CinemaStudio]", e);
      const errMsg = formatErrorMessage(e, copy.errors.generationFailed);
      setGenerateError(errMsg);
      if (onGenerationError) onGenerationError(errMsg);
      else toast.error(errMsg, { toasterId: "cinema-studio" });
    } finally {
      setIsGenerating(false);
      onGenerationEnd?.();
    }
  };

  const applyPreset = (preset) => {
    setSelectedPresetId(preset.id);
    setSettings((prev) => ({
      ...prev,
      camera: preset.camera,
      lens: preset.lens,
      focal: preset.focal,
      aperture: preset.aperture,
      aspect_ratio: preset.aspect_ratio,
      prompt: prev.prompt.trim() ? prev.prompt : preset.samplePrompt,
    }));
    if (preset.resolution) setResolution(preset.resolution);
  };

  const savedEntryKeys = useMemo(
    () => new Set(savedLibrary.map((item) => String(item.id || item.url))),
    [savedLibrary],
  );

  const toggleSavedShot = useCallback((entry) => {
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

  const handleCopyPrompt = useCallback(
    async (promptText, index) => {
      if (!promptText) return;
      try {
        await navigator.clipboard.writeText(promptText);
        setCopiedPromptIndex(index);
        window.setTimeout(() => {
          setCopiedPromptIndex((current) => (current === index ? null : current));
        }, 1600);
      } catch (error) {
        console.error("Failed to copy the prompt:", error);
        toast.error("Could not copy the prompt to the clipboard.", { toasterId: "cinema-studio" });
      }
    },
    [],
  );

  const handleCopyImage = useCallback(
    async (url, index) => {
      if (!url) return;
      try {
        if (
          !window.isSecureContext ||
          !navigator.clipboard?.write ||
          typeof window.ClipboardItem === "undefined"
        ) {
          throw new Error("Image clipboard access requires HTTPS or localhost.");
        }
        await navigator.clipboard.write([
          new window.ClipboardItem({
            "image/png": fetchImageAsPngBlob(url),
          }),
        ]);
        setCopiedImageIndex(index);
        window.setTimeout(() => {
          setCopiedImageIndex((current) => (current === index ? null : current));
        }, 1600);
      } catch (error) {
        console.error("Failed to copy the image:", error);
        toast.error("Could not copy the image. Image copy requires HTTPS or localhost.", { toasterId: "cinema-studio" });
      }
    },
    [],
  );

  const visibleHistory = useMemo(() => {
    const q = historyQuery.trim().toLowerCase();
    if (!q) return history;
    return history.filter((entry) =>
      [
        entry.settings?.prompt,
        entry.settings?.camera,
        entry.settings?.lens,
        entry.settings?.aperture,
      ].some((v) => String(v || "").toLowerCase().includes(q)),
    );
  }, [history, historyQuery]);

  const activeCameraAsset = ASSET_URLS[settings.camera] || ASSET_URLS[CAMERAS[0]];
  const activeLensAsset = ASSET_URLS[settings.lens];
  const featuredPreset =
    CINEMA_PRESETS.find((p) => p.id === selectedPresetId) || CINEMA_PRESETS[0];

  return (
    <div className="video-studio-workspace relative flex h-full min-h-0 w-full flex-col overflow-x-hidden overflow-y-auto custom-scrollbar bg-[#09090a] text-white xl:flex-row xl:overflow-hidden light:!bg-slate-50 light:!text-zinc-900">
      {/* ─── LEFT SIDEBAR CONTROLS (matches Image, Video, Audio & LipSync Studios) ─── */}
      <aside
        className={`${history.length > 0 ? "order-2 h-auto" : "order-1 h-full"} relative flex min-h-0 max-h-none w-full shrink-0 flex-col border-b border-white/[0.08] bg-[#101011] xl:order-1 xl:h-full xl:w-[clamp(350px,22vw,425px)] xl:border-b-0 xl:border-r light:!border-zinc-200 light:!bg-white`}
      >
        <nav
          className="scrollbar-none flex h-12 min-w-0 shrink-0 items-stretch gap-3 overflow-x-auto border-b border-white/[0.08] px-3 sm:gap-4 sm:px-4 light:!border-zinc-200"
          aria-label={copy.tabs.studioNavigation}
        >
          <button
            type="button"
            aria-pressed="false"
            onClick={() => onNavigateTab?.("image")}
            className="relative shrink-0 whitespace-nowrap text-xs font-medium text-white/55 transition-colors hover:text-white light:!text-zinc-500 light:hover:!text-zinc-900"
          >
            {copy.tabs.aiModels}
          </button>
          <button
            type="button"
            aria-pressed="false"
            onClick={() => onNavigateTab?.("styles")}
            className="relative shrink-0 whitespace-nowrap text-xs font-medium text-white/55 transition-colors hover:text-white light:!text-zinc-500 light:hover:!text-zinc-900"
          >
            {copy.tabs.styles || (locale === "zh" ? "风格" : "Styles")}
          </button>
          <button
            type="button"
            aria-pressed="false"
            onClick={() => onNavigateTab?.("image-effects")}
            className="relative shrink-0 whitespace-nowrap text-xs font-medium text-white/55 transition-colors hover:text-white light:!text-zinc-500 light:hover:!text-zinc-900"
          >
            {copy.tabs.effects}
          </button>
          <button
            type="button"
            aria-pressed="false"
            onClick={() => onNavigateTab?.("layers")}
            className="relative shrink-0 whitespace-nowrap text-xs font-medium text-white/55 transition-colors hover:text-white light:!text-zinc-500 light:hover:!text-zinc-900"
          >
            {copy.tabs.layers}
          </button>
          <button
            type="button"
            aria-pressed="true"
            onClick={() => {
              setWorkspaceView("history");
              setShowExamples(history.length === 0 && !isGenerating);
            }}
            className="relative shrink-0 whitespace-nowrap text-xs font-medium text-[#edff52] transition-colors light:!text-[#718400]"
          >
            {copy.tabs.cinema}
            <span className="absolute inset-x-0 bottom-0 h-0.5 bg-[#edff52] light:!bg-[#718400]" />
          </button>
          <button
            type="button"
            aria-pressed="false"
            onClick={() => onNavigateTab?.("ai-influencer")}
            className="relative shrink-0 whitespace-nowrap text-xs font-medium text-white/55 transition-colors hover:text-white light:!text-zinc-500 light:hover:!text-zinc-900"
          >
            {copy.tabs.aiInfluencer || "AI Influencer"}
          </button>
        </nav>

        <div className="min-h-0 min-w-0 flex-1 space-y-4 overflow-x-hidden overflow-y-auto custom-scrollbar p-4">
          {/* Camera Rig Card */}
          <section className="space-y-2" aria-label={copy.rig.label}>
            <div className="flex items-center gap-1.5">
              <h3 className="text-xs font-medium text-white/55 light:!text-zinc-600">
                {copy.rig.label}
              </h3>
              <InfoTooltip text={copy.rig.description} label={copy.rig.label} />
            </div>

            <div className="space-y-3 rounded-lg border border-white/[0.08] bg-[#0d0d0e] p-2 light:!border-zinc-200 light:!bg-zinc-50">
              <button
                type="button"
                onClick={() => setIsOverlayOpen(true)}
                className="group/rig relative flex h-[136px] w-full items-center justify-center overflow-hidden rounded-lg border border-white/10 bg-gradient-to-br from-[#17181d] via-[#101014] to-[#08080a] text-left transition-colors hover:border-[#edff52]/45 light:!border-zinc-200 light:!from-zinc-100 light:!via-zinc-50 light:!to-white light:hover:!border-[#718400]/45"
              >
                <div className="flex items-center justify-center gap-4 px-4 pb-6">
                  {activeCameraAsset && (
                    <img
                      src={activeCameraAsset}
                      alt={settings.camera}
                      className="h-16 w-16 object-contain drop-shadow-xl transition-transform duration-300 group-hover/rig:scale-105"
                    />
                  )}
                  {activeLensAsset && (
                    <img
                      src={activeLensAsset}
                      alt={settings.lens}
                      className="h-14 w-14 object-contain opacity-90 drop-shadow-xl transition-transform duration-300 group-hover/rig:scale-105"
                    />
                  )}
                </div>
                <span className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-black/15 to-transparent light:!from-zinc-100/95 light:!via-zinc-50/50 light:!to-transparent" />
                <span className="absolute left-3 top-3 rounded border border-white/15 bg-zinc-950/75 px-2 py-1 text-[10px] font-medium text-white backdrop-blur-sm light:!border-zinc-200 light:!bg-white/90 light:!text-zinc-800 light:shadow-sm">
                  {settings.focal}mm · {settings.aperture}
                </span>
                <span className="absolute right-3 top-3 inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-zinc-950/75 px-2.5 py-1.5 text-[11px] font-medium text-white backdrop-blur-sm light:!border-zinc-200 light:!bg-white/90 light:!text-zinc-900 light:shadow-sm">
                  <FiSliders size={11} aria-hidden="true" />
                  <span>{copy.rig.change}</span>
                </span>
                <span className="absolute inset-x-3 bottom-2.5 truncate text-left text-xs font-medium text-white light:!text-zinc-900">
                  {settings.camera} · {settings.lens}
                </span>
              </button>
            </div>
          </section>

          {/* Prompt */}
          <div className="space-y-1.5">
            <FieldLabel
              htmlFor="cinema-studio-prompt"
              label={copy.prompt.label}
              required
              description={copy.prompt.description}
            />
            <textarea
              id="cinema-studio-prompt"
              ref={textareaRef}
              value={settings.prompt}
              onChange={(e) => {
                const next = e.target.value;
                setSettings((prev) => ({ ...prev, prompt: next }));
                if (next.trim() && validationError) setValidationError(null);
              }}
              rows={4}
              placeholder={copy.prompt.placeholder}
              className={`min-h-[112px] max-h-56 w-full resize-y rounded-lg border px-3 py-2.5 text-xs leading-5 text-white outline-none placeholder:text-white/35 focus:border-[#edff52]/60 light:!text-zinc-900 light:placeholder:!text-zinc-400 ${
                validationError && !settings.prompt.trim()
                  ? "border-red-400/70 bg-red-500/[0.06] light:!border-red-500 light:!bg-red-50"
                  : "border-white/10 bg-[#0d0d0e] light:!border-zinc-200 light:!bg-zinc-50"
              }`}
            />
          </div>

          {/* Reference Image */}
          <ReferenceFrameDropzone
            value={uploadedImage}
            uploadState={uploadState}
            progress={imageUploadProgress}
            onUpload={handleImageUpload}
            onClear={() => {
              setUploadedImage(null);
              setUploadState(UPLOAD_STATE.IDLE);
            }}
            copy={copy}
          />

          <UploadedMediaDropdown
            label={locale === "zh" ? "已上传图片" : "Uploaded images"}
            type="image"
            items={uploadedImages}
            isSelected={(item) => uploadedImage === item.url}
            onSelect={(item) => {
              setUploadedImage(item.url);
              setUploadState(UPLOAD_STATE.READY);
            }}
            onDelete={(item) => deleteMedia("images", item.url)}
            deleteTitle={copy.cameraOverlay?.close || "Remove"}
            defaultName={copy.referenceImage?.alt || "Reference"}
            closeOnSelect
          />

          {/* Camera & Optical Controls */}
          <CinemaDropdown
            label={copy.rig.cameraLabel}
            options={CAMERAS}
            value={settings.camera}
            onChange={(camera) => setSettings((prev) => ({ ...prev, camera }))}
            getIconUrl={(item) => ASSET_URLS[item]}
            copy={copy}
          />

          <CinemaDropdown
            label={copy.rig.lensLabel}
            options={LENSES}
            value={settings.lens}
            onChange={(lens) => setSettings((prev) => ({ ...prev, lens }))}
            getIconUrl={(item) => ASSET_URLS[item]}
            copy={copy}
          />

          <div className="grid grid-cols-2 gap-3">
            <CinemaDropdown
              label={copy.rig.focalLabel}
              options={FOCAL_LENGTHS}
              value={settings.focal}
              onChange={(focal) => setSettings((prev) => ({ ...prev, focal }))}
              formatLabel={(v) => `${v}mm`}
              compact
              copy={copy}
            />
            <CinemaDropdown
              label={copy.rig.apertureLabel}
              options={APERTURES}
              value={settings.aperture}
              onChange={(aperture) => setSettings((prev) => ({ ...prev, aperture }))}
              getIconUrl={(item) => ASSET_URLS[item]}
              compact
              copy={copy}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <CinemaDropdown
              label={copy.dropdowns.aspectRatio}
              description={copy.dropdowns.aspectRatioDesc}
              options={ASPECT_RATIOS}
              value={settings.aspect_ratio}
              onChange={(aspect_ratio) =>
                setSettings((prev) => ({ ...prev, aspect_ratio }))
              }
              compact
              copy={copy}
            />
            <CinemaDropdown
              label={copy.dropdowns.resolution}
              description={copy.dropdowns.resolutionDesc}
              options={RESOLUTIONS}
              value={resolution}
              onChange={setResolution}
              compact
              copy={copy}
            />
          </div>
        </div>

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
                aria-label={copy.cameraOverlay?.close || "Close"}
                className="shrink-0 opacity-70 hover:opacity-100"
              >
                <FiX size={14} aria-hidden="true" />
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={handleGenerate}
            disabled={isGenerating || uploadState === UPLOAD_STATE.UPLOADING}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#edff52] px-4 text-sm font-medium text-black transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isGenerating ? (
              <>
                <FiLoader size={15} className="animate-spin" aria-hidden="true" />
                <span>{copy.prompt.generating}</span>
              </>
            ) : (
              <>
                <span>{copy.prompt.generate}</span>
                <GenerationCost generate={generateImage} params={buildCinemaParams()} />
              </>
            )}
          </button>
        </div>
      </aside>

      {/* ─── RIGHT WORKSPACE PANEL ─── */}
      <main
        className={`${history.length > 0 ? "order-1 min-h-0" : "order-2 min-h-full"} min-w-0 w-full flex-none overflow-y-auto custom-scrollbar bg-[#09090a] xl:order-2 xl:min-h-0 xl:w-auto xl:flex-1 light:!bg-slate-50`}
      >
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
                  count: CINEMA_PRESETS.length,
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
                    setShowExamples(false);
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

          {/* Error Feedback Banner */}
          {workspaceView === "history" && generateError && (
            <section className="mb-4 flex justify-center">
              <div className="flex w-full max-w-md flex-col items-center gap-3 rounded-xl border border-red-500/25 bg-red-500/10 p-5 text-center">
                <span className="text-xs font-semibold uppercase tracking-wider text-red-400 light:!text-red-600">
                  {copy.result.errorHeading}
                </span>
                <p className="text-sm leading-relaxed text-white light:!text-zinc-900">
                  {generateError}
                </p>
              </div>
            </section>
          )}

          {/* Library View OR Initial Featured Showcase View */}
          {(workspaceView === "library" ||
            (workspaceView === "history" && showExamples && history.length === 0 && !isGenerating && !generateError)) && (
            <div className="flex flex-col gap-6 pb-6">
              {featuredPreset && (
                <section
                  className="grid overflow-hidden rounded-xl border border-white/[0.08] bg-[#111112] light:!border-zinc-200 light:!bg-white lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]"
                  aria-labelledby="cinema-featured-rig-title"
                >
                  <div className="flex min-w-0 flex-col justify-center p-5 sm:p-7">
                    <span className="mb-3 w-fit rounded border border-white/10 px-2 py-1 text-[10px] font-medium text-white/50 light:!border-zinc-200 light:!text-zinc-500">
                      {copy.workspace.featuredRig}
                    </span>
                    <h1
                      id="cinema-featured-rig-title"
                      className="max-w-xl text-3xl font-semibold uppercase leading-[1.02] tracking-tight sm:text-5xl"
                    >
                      {settings.camera}
                    </h1>
                    <p className="mt-3 max-w-xl text-sm leading-6 text-white/55 light:!text-zinc-600">
                      {settings.lens} · {settings.focal}mm · {settings.aperture} · {settings.aspect_ratio} · {resolution}
                    </p>
                    <div className="mt-5 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setIsOverlayOpen(true)}
                        className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#edff52] px-3.5 text-xs font-medium text-black transition hover:brightness-95"
                      >
                        <FiSliders size={13} aria-hidden="true" />
                        <span>{copy.workspace.useRig}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setWorkspaceView("how");
                          setShowExamples(false);
                        }}
                        className="inline-flex h-9 items-center gap-2 rounded-lg border border-white/10 px-3.5 text-xs font-medium text-white/75 transition hover:border-white/20 hover:text-white light:!border-zinc-200 light:!text-zinc-700 light:hover:!bg-zinc-50"
                      >
                        {copy.workspace.howItWorks}
                        <FiInfo aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                  <div className="relative flex min-h-[220px] items-center justify-center overflow-hidden bg-gradient-to-br from-[#1b1c22] via-[#121216] to-[#08080a] p-6 sm:min-h-[300px] light:!from-zinc-100 light:!via-zinc-50 light:!to-white">
                    <div className="flex items-center justify-center gap-6">
                      {activeCameraAsset && (
                        <img
                          src={activeCameraAsset}
                          alt={settings.camera}
                          className="h-32 w-32 object-contain drop-shadow-2xl sm:h-40 sm:w-40"
                        />
                      )}
                      {activeLensAsset && (
                        <img
                          src={activeLensAsset}
                          alt={settings.lens}
                          className="h-24 w-24 object-contain opacity-95 drop-shadow-2xl sm:h-32 sm:w-32"
                        />
                      )}
                    </div>
                    <span className="absolute left-3 top-3 rounded border border-white/10 bg-zinc-950/75 px-2 py-1 text-[10px] font-medium text-white backdrop-blur-sm light:!border-zinc-200 light:!bg-white/90 light:!text-zinc-800 light:shadow-sm">
                      {settings.focal}mm · {settings.aperture}
                    </span>
                  </div>
                </section>
              )}

              <section aria-labelledby="cinema-presets-title">
                <div className="mb-2.5 flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <h2
                      id="cinema-presets-title"
                      className="text-2xl font-semibold uppercase tracking-tight"
                    >
                      {copy.workspace.moreLikeThis}
                    </h2>
                    <p className="mt-1 text-xs leading-5 text-white/50 light:!text-zinc-600">
                      {copy.workspace.explorePresetsDescription}
                    </p>
                  </div>
                  <span className="text-xs text-white/40 light:!text-zinc-500">
                    {copy.workspace.presetCount.replace("{count}", String(CINEMA_PRESETS.length))}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
                  {CINEMA_PRESETS.map((preset) => {
                    const isSelected = preset.id === selectedPresetId;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => applyPreset(preset)}
                        className={`group relative isolate flex flex-col overflow-hidden rounded-xl border bg-[#111112] text-left transition light:!bg-white ${
                          isSelected
                            ? "border-[#edff52] ring-1 ring-[#edff52]/40 light:!border-[#718400] light:!ring-[#718400]/30"
                            : "border-white/[0.08] hover:border-white/20 light:!border-zinc-200 light:hover:!border-zinc-300"
                        }`}
                      >
                        <span className="relative flex aspect-[4/3] w-full items-center justify-center overflow-hidden bg-gradient-to-br from-[#191a20] to-[#0b0b0d] p-5 light:!from-zinc-100 light:!to-white">
                          <img
                            src={preset.image}
                            alt={preset.name}
                            loading="lazy"
                            className="h-24 w-24 -translate-y-2 object-contain drop-shadow-xl transition-transform duration-300 group-hover:scale-110"
                          />
                          <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent px-3 pb-2.5 pt-6 light:!from-zinc-100/95 light:!via-zinc-50/75 light:!to-transparent">
                            <span className="block truncate text-xs font-medium text-white light:!text-zinc-900">
                              {preset.name}
                            </span>
                            <span className="block truncate text-[10px] text-white/65 light:!text-zinc-600">
                              {preset.focal}mm · {preset.aperture} · {preset.aspect_ratio}
                            </span>
                          </span>
                          {isSelected && (
                            <span className="absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full bg-[#edff52] text-black shadow-sm">
                              <FiCheck size={14} aria-hidden="true" />
                            </span>
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Saved Shots in Library (matches Video & Image Studio: hidden when empty) */}
              {workspaceView === "library" && savedLibrary.length > 0 && (
                <section aria-labelledby="cinema-saved-library-title" className="pt-2">
                  <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
                    <div>
                      <h2
                        id="cinema-saved-library-title"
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

                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2 2xl:grid-cols-3">
                    {savedLibrary.map((entry, idx) => (
                      <div
                        key={entry.id || entry.url || idx}
                        onClick={() => setFullscreenUrl(entry.url)}
                        className="group relative flex cursor-pointer flex-col overflow-hidden rounded-xl border border-white/[0.08] bg-[#101011] transition-colors hover:border-white/20 light:!border-zinc-200 light:!bg-white"
                      >
                        <img
                          src={entry.url}
                          alt={copy.card.historyItemAlt.replace("{index}", idx + 1)}
                          className="aspect-[4/3] w-full bg-black/40 object-cover transition-opacity hover:opacity-85 light:!bg-zinc-100"
                        />
                        <div className="flex items-center justify-between gap-2 border-t border-white/[0.06] p-3 light:!border-zinc-100">
                          <span className="truncate text-xs font-medium text-white light:!text-zinc-900">
                            {entry.settings?.prompt || copy.card.noPrompt}
                          </span>
                          <div className="flex shrink-0 items-center gap-1.5">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                downloadShotUrl(entry.url, `cinema-shot-${entry.id || idx}.jpg`);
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
                                toggleSavedShot(entry);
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

          {/* How It Works View */}
          {workspaceView === "how" && (
            <section className="animate-fade-in-up pb-6" aria-labelledby="cinema-studio-how-title">
              <p className="mb-2 text-xs font-medium uppercase tracking-wide text-[#edff52] light:!text-[#718400]">
                {copy.workspace.howItWorks}
              </p>
              <h2 id="cinema-studio-how-title" className="text-xl font-medium tracking-tight">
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
          {workspaceView === "history" && (!showExamples || history.length > 0 || isGenerating) && (
            <>
              {(history.length > 0 || isGenerating) && (
                <section className="mb-4" aria-labelledby="cinema-history-title">
                  <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
                    <div>
                      <h1 id="cinema-history-title" className="text-xl font-medium tracking-tight">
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
                        placeholder={copy.workspace.searchShots}
                        aria-label={copy.workspace.searchShots}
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
                        className={`flex aspect-[4/3] w-full flex-col items-center justify-center gap-3 bg-[#0c0c0e] px-4 text-center light:!bg-zinc-50 ${
                          historyLayout === "list" ? "md:w-64 md:shrink-0" : ""
                        }`}
                      >
                        <div className="relative flex h-12 w-12 items-center justify-center">
                          <div className="absolute inset-0 animate-spin rounded-full border-2 border-white/10 border-t-[#edff52] light:!border-zinc-300 light:!border-t-[#718400]" />
                          <FiCamera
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
                          {settings.prompt.trim() || copy.card.noPrompt}
                        </p>
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="rounded-md border border-[#edff52]/25 bg-[#edff52]/10 px-2 py-0.5 text-[10px] font-medium text-[#edff52] light:!border-[#718400]/25 light:!bg-[#718400]/10 light:!text-[#718400]">
                              {settings.camera}
                            </span>
                            <span className="text-[10px] text-white/45 light:!text-zinc-500">
                              {settings.focal}mm · {settings.aperture}
                            </span>
                          </div>
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#edff52] light:!text-[#718400]">
                            <FiLoader size={11} className="animate-spin" aria-hidden="true" />
                            <span>{copy.prompt.generating}</span>
                          </span>
                        </div>
                      </div>
                    </div>
                  )}
                  {visibleHistory.map((entry, idx) => {
                    const entryKey = String(entry.id || entry.url || entry.timestamp || idx);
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
                        <img
                          src={entry.url}
                          alt={copy.card.historyItemAlt.replace("{index}", idx + 1)}
                          className={`aspect-[4/3] w-full bg-black/40 object-cover transition-opacity hover:opacity-85 light:!bg-zinc-100 ${
                            listView ? "md:w-64 md:shrink-0" : ""
                          }`}
                        />

                        {/* Desktop quick overlay actions */}
                        <div className="absolute right-2 top-2 hidden flex-col gap-2 opacity-0 transition-opacity group-hover:opacity-100 md:flex">
                          <button
                            type="button"
                            title={copiedPromptIndex === idx ? copy.actions.promptCopied : copy.actions.copyPrompt}
                            aria-label={copiedPromptIndex === idx ? copy.actions.promptCopied : copy.actions.copyPrompt}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleCopyPrompt(entry.settings?.prompt, idx);
                            }}
                            className={`flex h-8 w-8 items-center justify-center rounded-full border border-white/10 bg-zinc-950/75 backdrop-blur-md transition-all hover:bg-[#edff52] hover:text-black light:!bg-zinc-950/80 light:hover:!bg-[#edff52] light:hover:!text-black ${
                              copiedPromptIndex === idx ? "text-[#edff52] light:!text-[#edff52]" : "text-white light:!text-white"
                            }`}
                          >
                            {copiedPromptIndex === idx ? <FiCheck size={13} /> : <FiCopy size={13} />}
                          </button>
                          <button
                            type="button"
                            title={copiedImageIndex === idx ? copy.actions.imageCopied : copy.actions.copyImage}
                            aria-label={copiedImageIndex === idx ? copy.actions.imageCopied : copy.actions.copyImage}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleCopyImage(entry.url, idx);
                            }}
                            className={`flex h-8 w-8 items-center justify-center rounded-full border border-white/10 bg-zinc-950/75 backdrop-blur-md transition-all hover:bg-[#edff52] hover:text-black light:!bg-zinc-950/80 light:hover:!bg-[#edff52] light:hover:!text-black ${
                              copiedImageIndex === idx ? "text-[#edff52] light:!text-[#edff52]" : "text-white light:!text-white"
                            }`}
                          >
                            {copiedImageIndex === idx ? <FiCheck size={13} /> : <FiImage size={13} />}
                          </button>
                          <button
                            type="button"
                            title={copy.actions.download}
                            onClick={(e) => {
                              e.stopPropagation();
                              downloadShotUrl(entry.url, `cinema-shot-${entry.id || idx}.jpg`);
                            }}
                            className="flex h-8 w-8 items-center justify-center rounded-full border border-white/10 bg-zinc-950/75 text-white backdrop-blur-md transition-all hover:bg-[#edff52] hover:text-black light:!bg-zinc-950/80 light:!text-white light:hover:!bg-[#edff52] light:hover:!text-black"
                          >
                            <FiDownload size={13} aria-hidden="true" />
                          </button>
                        </div>

                        <MobileGenerationActions
                          actions={[
                            {
                              kind: "text",
                              label: copy.actions.copyPrompt,
                              onSelect: () => handleCopyPrompt(entry.settings?.prompt, idx),
                            },
                            {
                              kind: "image",
                              label: copy.actions.copyImage,
                              onSelect: () => handleCopyImage(entry.url, idx),
                            },
                            {
                              kind: "download",
                              label: copy.actions.download,
                              onSelect: () =>
                                downloadShotUrl(entry.url, `cinema-shot-${entry.id || idx}.jpg`),
                            },
                            historyItems == null && {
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
                            title={entry.settings?.prompt || copy.card.noPrompt}
                          >
                            {entry.settings?.prompt || copy.card.noPrompt}
                          </p>
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="rounded-md border border-[#edff52]/25 bg-[#edff52]/10 px-2 py-0.5 text-[10px] font-medium text-[#edff52] light:!border-[#718400]/25 light:!bg-[#718400]/10 light:!text-[#718400]">
                                {entry.settings?.camera || copy.card.badge}
                              </span>
                              {entry.settings?.focal && (
                                <span className="text-[10px] text-white/45 light:!text-zinc-500">
                                  {entry.settings.focal}mm · {entry.settings.aperture}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleSavedShot(entry);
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
                              {historyItems == null && (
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
              ) : !isGenerating && !generateError ? (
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
                      onClick={() => setShowExamples(true)}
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

      {/* Fullscreen Modal */}
      {fullscreenUrl && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/95 backdrop-blur-sm animate-fade-in light:!bg-black/90"
          onClick={() => setFullscreenUrl(null)}
        >
          <button
            type="button"
            aria-label={copy.cameraOverlay.close}
            className="absolute right-6 top-6 rounded-full border border-white/10 bg-white/10 p-3 text-white transition-colors hover:bg-white/20 light:!border-white/20 light:!bg-white/15 light:!text-white light:hover:!bg-white/25"
            onClick={(e) => {
              e.stopPropagation();
              setFullscreenUrl(null);
            }}
          >
            <FiX size={22} aria-hidden="true" />
          </button>
          <img
            src={fullscreenUrl}
            alt={copy.fullscreen.alt}
            className="max-h-[95vh] max-w-[95vw] rounded-2xl object-contain shadow-2xl animate-scale-up"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}

      {/* Interactive 4-Column Camera Rig Overlay */}
      <CameraControlsOverlay
        isOpen={isOverlayOpen}
        onClose={() => setIsOverlayOpen(false)}
        settings={settings}
        onSettingsChange={setSettings}
        copy={copy}
      />

      <Toaster
        toasterId="cinema-studio"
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
