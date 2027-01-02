"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import toast, { Toaster } from "react-hot-toast";
import {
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
  FiZap,
} from "react-icons/fi";
import {
  runMotionGraphics,
  runMotionGraphicsEdit,
  uploadFile,
} from "../muapi.js";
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
  DEFAULT_DURATION_SECONDS,
  MAX_DURATION_SECONDS,
  MAX_IMAGES,
  MAX_IMAGE_SIZE_BYTES,
  MAX_VIDEOS,
  MAX_VIDEO_SIZE_BYTES,
  MIN_DURATION_SECONDS,
  VIBE_MOTION_ASPECT_RATIOS,
  VIBE_MOTION_CATEGORIES,
  VIBE_MOTION_PREVIEW_URLS,
  buildVibeMotionPayload,
  clampDurationSeconds,
  isStaleRemixError,
  requiresImagesForCategory,
  validateVibeMotionInputs,
} from "../utils/vibeMotionConfig.js";
import en from "../messages/en/vibeMotionStudio.json";
import zh from "../messages/zh/vibeMotionStudio.json";
import cs from "../messages/cs/vibeMotionStudio.json";
import { resolveCopy } from "../i18nUtils";

const VIBE_TOASTER_ID = "vibe-motion-studio";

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
// Aspect Ratio Proportion Glyph & Minimal Upward Dropdown
// ---------------------------------------------------------------------------
function AspectRatioGlyph({ ratio }) {
  const dimensions = {
    "16:9": { w: 13, h: 8 },
    "9:16": { w: 7, h: 12 },
    "1:1": { w: 11, h: 11 },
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
                    className={`flex min-h-8 w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium transition ${
                      isSelected
                        ? "bg-[#edff52]/10 text-[#edff52] light:!bg-[#718400]/[0.08] light:!text-[#718400]"
                        : "text-white/75 hover:bg-white/[0.06] hover:text-white light:!text-zinc-700 light:hover:!bg-zinc-100 light:hover:!text-zinc-900"
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      {showAspectGlyph && <AspectRatioGlyph ratio={opt.value} />}
                      <span className="truncate">{opt.label}</span>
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

const LIBRARY_SHOWCASE_PRESETS = [
  {
    id: "infographics",
    image: VIBE_MOTION_PREVIEW_URLS.generate,
  },
  {
    id: "text-animation",
    image: VIBE_MOTION_PREVIEW_URLS.edit,
  },
  {
    id: "logo",
    image: VIBE_MOTION_PREVIEW_URLS.generate,
  },
  {
    id: "slideshow",
    image: VIBE_MOTION_PREVIEW_URLS.edit,
  },
];

// ---------------------------------------------------------------------------
// Main Vibe Motion Studio Component
// ---------------------------------------------------------------------------
export default function VibeMotionStudio({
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
  const LEGACY_PERSIST_KEY = "hg_vibe_motion_studio_persistent";
  const PERSIST_KEY = scopedPersistKey(LEGACY_PERSIST_KEY, apiKey);
  const SAVED_PERSIST_KEY = scopedPersistKey(
    "hg_vibe_motion_saved_v1",
    apiKey,
  );

  useEffect(() => {
    migrateLegacyPersistKey(LEGACY_PERSIST_KEY, PERSIST_KEY);
  }, [PERSIST_KEY]);

  // ── Mode & Params ────────────────────────────────────────────────────────
  const [mode, setMode] = useState("generate"); // 'generate' | 'edit'
  const [editSourceId, setEditSourceId] = useState("");
  const [editSourceMenuOpen, setEditSourceMenuOpen] = useState(false);
  const editSourceDropdownRef = useRef(null);

  const [prompt, setPrompt] = useState("");
  const [category, setCategory] = useState("auto");
  const [aspectRatio, setAspectRatio] = useState("16:9");
  const [duration, setDuration] = useState(DEFAULT_DURATION_SECONDS);

  // ── Media Uploads (Images max 6, Videos max 2) ───────────────────────────
  const [images, setImages] = useState([]);
  const [isImageUploading, setIsImageUploading] = useState(false);
  const [imageProgress, setImageProgress] = useState(0);
  const [isImagesDragging, setIsImagesDragging] = useState(false);

  const [videos, setVideos] = useState([]);
  const [isVideoUploading, setIsVideoUploading] = useState(false);
  const [videoProgress, setVideoProgress] = useState(0);
  const [isVideosDragging, setIsVideosDragging] = useState(false);

  const imagesInputRef = useRef(null);
  const videosInputRef = useRef(null);
  const imagesDragCounterRef = useRef(0);
  const videosDragCounterRef = useRef(0);
  const textareaRef = useRef(null);

  const {
    images: libraryImages,
    videos: libraryVideos,
    recordMedia,
    deleteMedia,
  } = useUploadedMediaLibrary(apiKey);

  // ── Workspace, Generation & History ──────────────────────────────────────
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

  const timerRef = useRef(null);
  const pendingRequestId = useRef(null);

  const isEditMode = mode === "edit";
  const imagesRequired = !isEditMode && requiresImagesForCategory(category);

  // Load persisted history & saved bookmarks (scoped properly by PERSIST_KEY)
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(PERSIST_KEY) || "[]");
      if (Array.isArray(saved)) {
        const restored = saved.map(({ canEdit, ...rest }) => rest);
        setHistory(restored);
      } else {
        setHistory([]);
      }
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

  const saveHistory = useCallback(
    (items) => {
      setHistory(items);
      const stripped = items.map(({ canEdit, ...rest }) => rest);
      try {
        localStorage.setItem(PERSIST_KEY, JSON.stringify(stripped));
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

  // Cleanup timer
  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  // Dismiss edit source menu or fullscreen overlay on Escape / outside click
  useEffect(() => {
    if (!editSourceMenuOpen && !fullscreenUrl) return undefined;
    const handleOutside = (e) => {
      if (
        editSourceMenuOpen &&
        editSourceDropdownRef.current &&
        !editSourceDropdownRef.current.contains(e.target)
      ) {
        setEditSourceMenuOpen(false);
      }
    };
    const handleEscape = (e) => {
      if (e.key === "Escape") {
        setEditSourceMenuOpen(false);
        setFullscreenUrl(null);
      }
    };
    window.addEventListener("pointerdown", handleOutside);
    window.addEventListener("keydown", handleEscape);
    return () => {
      window.removeEventListener("pointerdown", handleOutside);
      window.removeEventListener("keydown", handleEscape);
    };
  }, [editSourceMenuOpen, fullscreenUrl]);

  // Clear armed delete confirmation automatically
  useEffect(() => {
    if (!armedDeleteId) return undefined;
    const timer = setTimeout(() => setArmedDeleteId(null), 3500);
    return () => clearTimeout(timer);
  }, [armedDeleteId]);

  const buildErrorMessages = useCallback(
    () => ({
      missingPrompt: copy.errors.missingPrompt,
      missingEditSource: copy.errors.missingEditSource,
      missingEditPrompt: copy.errors.missingEditPrompt,
      missingImagesForCategory: copy.errors.missingImagesForCategory.replace(
        "{category}",
        copy.categories?.[category] || category,
      ),
    }),
    [copy.errors, copy.categories, category],
  );

  // Auto-clear validation error once required inputs become valid
  useEffect(() => {
    if (!validationError) return;
    const check = validateVibeMotionInputs(
      { mode, prompt, category, images, editSourceId },
      buildErrorMessages(),
    );
    if (!check) setValidationError(null);
  }, [validationError, mode, prompt, category, images, editSourceId, buildErrorMessages]);

  // ── Media Upload Handlers ────────────────────────────────────────────────
  const handleAddImages = useCallback(
    async (files) => {
      const incoming = Array.from(files || []).filter((f) =>
        f.type?.startsWith("image/"),
      );
      if (incoming.length === 0) return;

      const available = MAX_IMAGES - images.length;
      if (available <= 0) {
        toast.error(
          copy.errors.maxImagesExceeded.replace("{max}", String(MAX_IMAGES)),
          { toasterId: VIBE_TOASTER_ID },
        );
        return;
      }

      const toUpload = incoming.slice(0, available);
      for (const file of toUpload) {
        if (file.size > MAX_IMAGE_SIZE_BYTES) {
          toast.error(copy.errors.imageTooLarge, { toasterId: VIBE_TOASTER_ID });
          continue;
        }
        setIsImageUploading(true);
        setImageProgress(0);
        try {
          const url = await uploadFile(apiKey, file, setImageProgress);
          if (url) {
            recordMedia("images", url, file.name);
            setImages((prev) =>
              prev.length < MAX_IMAGES && !prev.some((i) => i.url === url)
                ? [...prev, { url, name: file.name }]
                : prev,
            );
          }
        } catch (err) {
          toast.error(
            copy.errors.imageUploadFailed.replace(
              "{message}",
              formatErrorMessage(err),
            ),
            { toasterId: VIBE_TOASTER_ID },
          );
        } finally {
          setIsImageUploading(false);
          setImageProgress(0);
        }
      }
    },
    [apiKey, images.length, copy.errors, recordMedia],
  );

  const handleAddVideos = useCallback(
    async (files) => {
      const incoming = Array.from(files || []).filter((f) =>
        f.type?.startsWith("video/"),
      );
      if (incoming.length === 0) return;

      const available = MAX_VIDEOS - videos.length;
      if (available <= 0) {
        toast.error(
          copy.errors.maxVideosExceeded.replace("{max}", String(MAX_VIDEOS)),
          { toasterId: VIBE_TOASTER_ID },
        );
        return;
      }

      const toUpload = incoming.slice(0, available);
      for (const file of toUpload) {
        if (file.size > MAX_VIDEO_SIZE_BYTES) {
          toast.error(copy.errors.videoTooLarge, { toasterId: VIBE_TOASTER_ID });
          continue;
        }
        setIsVideoUploading(true);
        setVideoProgress(0);
        try {
          const url = await uploadFile(apiKey, file, setVideoProgress);
          if (url) {
            recordMedia("videos", url, file.name);
            setVideos((prev) =>
              prev.length < MAX_VIDEOS && !prev.some((v) => v.url === url)
                ? [...prev, { url, name: file.name }]
                : prev,
            );
          }
        } catch (err) {
          toast.error(
            copy.errors.videoUploadFailed.replace(
              "{message}",
              formatErrorMessage(err),
            ),
            { toasterId: VIBE_TOASTER_ID },
          );
        } finally {
          setIsVideoUploading(false);
          setVideoProgress(0);
        }
      }
    },
    [apiKey, videos.length, copy.errors, recordMedia],
  );

  // Shell drag-and-drop files
  useEffect(() => {
    if (!droppedFiles || droppedFiles.length === 0) return;
    const files = Array.from(droppedFiles);
    const imgFiles = files.filter((f) => f.type?.startsWith("image/"));
    const vidFiles = files.filter((f) => f.type?.startsWith("video/"));
    if (imgFiles.length > 0) handleAddImages(imgFiles);
    if (vidFiles.length > 0) handleAddVideos(vidFiles);
    onFilesHandled?.();
  }, [droppedFiles, onFilesHandled, handleAddImages, handleAddVideos]);

  // ── Remix / Filter Helpers ───────────────────────────────────────────────
  const editSources = useMemo(
    () => history.filter((h) => h.requestId && h.canEdit !== false),
    [history],
  );

  const sourceEntry = useMemo(
    () => editSources.find((h) => h.requestId === editSourceId) || null,
    [editSources, editSourceId],
  );

  const selectRemixEntry = useCallback(
    (entry) => {
      if (!entry?.requestId) return;
      setMode("edit");
      setEditSourceId(entry.requestId);
      if (entry.aspectRatio && VIBE_MOTION_ASPECT_RATIOS.includes(entry.aspectRatio)) {
        setAspectRatio(entry.aspectRatio);
      }
      if (entry.duration) {
        setDuration(clampDurationSeconds(entry.duration));
      }
      setWorkspaceView("history");
      setTimeout(() => textareaRef.current?.focus(), 50);
    },
    [],
  );

  const savedKeySet = useMemo(() => new Set(savedKeys), [savedKeys]);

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

  const visibleHistory = useMemo(() => {
    const q = historyQuery.trim().toLowerCase();
    return history.filter((entry, idx) => {
      const entryKey = String(entry.id || entry.url || idx);
      if (historyFilter === "saved" && !savedKeySet.has(entryKey)) {
        return false;
      }
      if (!q) return true;
      const modeText =
        entry.mode === "edit" ? copy.card.modeEdit : copy.card.modeGenerated;
      const catLabel = entry.category
        ? copy.categories?.[entry.category] || entry.category
        : "";
      return `${entry.prompt || ""} ${catLabel} ${entry.aspectRatio || ""} ${modeText}`
        .toLowerCase()
        .includes(q);
    });
  }, [
    history,
    historyFilter,
    savedKeySet,
    historyQuery,
    copy.card.modeEdit,
    copy.card.modeGenerated,
    copy.categories,
  ]);

  const costParams = useMemo(() => {
    if (isEditMode) {
      if (!editSourceId) return null;
      return buildVibeMotionPayload({
        mode: "edit",
        prompt: prompt.trim() || "preview",
        aspectRatio,
        duration,
        editSourceId,
      });
    }
    if (imagesRequired && images.length === 0) return null;
    return buildVibeMotionPayload({
      mode: "generate",
      prompt: prompt.trim() || "preview",
      category,
      images,
      videos,
      aspectRatio,
      duration,
    });
  }, [
    isEditMode,
    editSourceId,
    prompt,
    aspectRatio,
    duration,
    imagesRequired,
    images,
    category,
    videos,
  ]);

  // ── Submit Generation ────────────────────────────────────────────────────
  const handleGenerate = async () => {
    if (isGenerating || isImageUploading || isVideoUploading) return;

    const err = validateVibeMotionInputs(
      { mode, prompt, category, images, editSourceId },
      buildErrorMessages(),
    );
    if (err) {
      setValidationError(err);
      return;
    }
    setValidationError(null);

    const payload = buildVibeMotionPayload({
      mode,
      prompt,
      category,
      images,
      videos,
      aspectRatio,
      duration,
      editSourceId,
    });

    onGenerationStart?.();
    setIsGenerating(true);
    setElapsedTime(0);
    setWorkspaceView("history");
    timerRef.current = setInterval(() => {
      setElapsedTime((t) => t + 1);
    }, 1000);

    try {
      const fn = isEditMode ? runMotionGraphicsEdit : runMotionGraphics;
      const result = await fn(apiKey, {
        ...payload,
        onRequestId: (id) => {
          pendingRequestId.current = id;
        },
      });

      const videoUrl =
        result?.output?.video || result?.url || result?.outputs?.[0];
      if (!videoUrl) {
        throw new Error(copy.errors.noOutputUrl);
      }

      const requestId =
        result?.id || result?.request_id || pendingRequestId.current;

      const newEntry = {
        id: requestId || `vm-${Date.now()}`,
        requestId,
        url: videoUrl,
        prompt: prompt.trim(),
        category: isEditMode ? undefined : category,
        aspectRatio,
        duration,
        mode: isEditMode ? "edit" : "generate",
        sourceId: isEditMode ? editSourceId : null,
        timestamp: Date.now(),
        canEdit: true,
      };

      saveHistory([newEntry, ...history].slice(0, 30));
      onGenerationComplete?.({ url: videoUrl, type: "video", ...newEntry });
      toast.success(
        isEditMode
          ? copy.actions.remixedSuccess
          : copy.actions.generatedSuccess,
        { toasterId: VIBE_TOASTER_ID },
      );
    } catch (error) {
      const raw = error?.message || "";
      if (isStaleRemixError(raw)) {
        // Mark the failing source entry in memory as un-remixable and exit edit mode
        if (editSourceId) {
          setHistory((prev) =>
            prev.map((item) =>
              item.requestId === editSourceId
                ? { ...item, canEdit: false }
                : item,
            ),
          );
        }
        toast.error(copy.errors.staleEditUnavailable, {
          toasterId: VIBE_TOASTER_ID,
        });
        onGenerationError?.(copy.errors.staleEditUnavailable);
        setMode("generate");
        setEditSourceId("");
      } else {
        const msg = formatErrorMessage(error) || copy.errors.generationFailed;
        toast.error(msg, { toasterId: VIBE_TOASTER_ID });
        onGenerationError?.(msg);
      }
    } finally {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      setIsGenerating(false);
      onGenerationEnd?.();
    }
  };

  const toggleSaveEntry = (entry, idx) => {
    const key = String(entry.id || entry.url || idx);
    const next = savedKeySet.has(key)
      ? savedKeys.filter((k) => k !== key)
      : [key, ...savedKeys];
    persistSavedKeys(next);
  };

  const handleDeleteHistory = (entryKey) => {
    if (armedDeleteId !== entryKey) {
      setArmedDeleteId(entryKey);
      return;
    }
    setArmedDeleteId(null);
    const nextHistory = history.filter(
      (item, i) => String(item.id || item.url || i) !== entryKey,
    );
    saveHistory(nextHistory);
    if (savedKeySet.has(entryKey)) {
      persistSavedKeys(savedKeys.filter((k) => k !== entryKey));
    }
    if (editSourceId && !nextHistory.some((h) => h.requestId === editSourceId)) {
      setEditSourceId("");
      if (isEditMode) setMode("generate");
    }
  };

  const categoryOptions = useMemo(
    () =>
      VIBE_MOTION_CATEGORIES.map((id) => ({
        value: id,
        label: copy.categories?.[id] || id,
      })),
    [copy.categories],
  );

  const aspectRatioOptions = useMemo(
    () =>
      VIBE_MOTION_ASPECT_RATIOS.map((ratio) => ({
        value: ratio,
        label: ratio,
      })),
    [],
  );

  const navTabs = [
    { id: "video", label: copy.tabs?.aiModels || "AI Models" },
    { id: "effects", label: copy.tabs?.effects || "Effects" },
    { id: "mixed-media", label: copy.tabs?.mixedMedia || "Mixed Media" },
    { id: "lipsync", label: copy.tabs?.lipSync || "Lip Sync" },
    { id: "clipping", label: copy.tabs?.clipping || "AI Clipping" },
    { id: "motion-control", label: copy.tabs?.motionControl || "Motion Control" },
    {
      id: "vibe-motion",
      label: copy.tabs?.vibeMotion || "Vibe Motion",
      active: true,
    },
    { id: "marketing", label: copy.tabs?.marketing || "Marketing" },
    { id: "body-swap", label: copy.tabs?.bodySwap || "Body Swap" },
  ];

  const activePreviewUrl = isEditMode
    ? VIBE_MOTION_PREVIEW_URLS.edit
    : VIBE_MOTION_PREVIEW_URLS.generate;
  const activeEngineLabel = isEditMode
    ? copy.labels.engineEdit
    : copy.labels.engineGenerate;

  return (
    <div className="video-studio-workspace relative flex h-full min-h-0 w-full flex-col overflow-x-hidden overflow-y-auto custom-scrollbar bg-[#09090a] text-white xl:flex-row xl:overflow-hidden light:!bg-slate-50 light:!text-zinc-900">
      {/* ================================================================= */}
      {/* LEFT SIDEBAR: Vibe Motion Settings                                */}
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
          {/* Engine Card & Mode Switcher */}
          <section className="space-y-2" aria-label={copy.labels.model}>
            <div className="flex items-center gap-1.5">
              <h3 className="text-xs font-medium text-white/55 light:!text-zinc-600">
                {copy.labels.model}
              </h3>
              <InfoTooltip
                text={copy.tooltips.model}
                label={copy.labels.model}
              />
            </div>

            <div className="space-y-3 rounded-lg border border-white/[0.08] bg-[#0d0d0e] p-2 light:!border-zinc-200 light:!bg-zinc-50">
              <div className="relative block h-[136px] w-full overflow-hidden rounded-lg border border-white/10 light:!border-zinc-200">
                <img
                  src={activePreviewUrl}
                  alt={activeEngineLabel}
                  className="absolute inset-0 h-full w-full object-cover"
                />
                <span className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-black/15" />
                <span className="video-model-card-overlay absolute left-3 top-3 rounded border border-white/15 bg-black/45 px-2 py-1 text-[10px] text-white/85 backdrop-blur-sm">
                  {copy.labels.providerName}
                </span>
                <span className="video-model-card-overlay absolute right-3 top-3 inline-flex items-center gap-1 rounded-lg bg-black/60 px-2.5 py-1 text-[10px] font-medium text-white backdrop-blur-sm">
                  <FiZap size={10} className="text-[#edff52]" aria-hidden="true" />
                  <span>{copy.labels.runtimeBadge}</span>
                </span>
                <span className="video-model-card-overlay absolute inset-x-3 bottom-3 truncate text-left text-sm font-medium text-white">
                  {activeEngineLabel}
                </span>
              </div>

              {/* Generate / Edit Mode Toggle */}
              <div className="grid grid-cols-2 gap-1 rounded-lg border border-white/[0.06] bg-[#141416] p-1 light:!border-zinc-200 light:!bg-white">
                <button
                  type="button"
                  aria-pressed={!isEditMode}
                  onClick={() => setMode("generate")}
                  className={`flex items-center justify-center rounded-md py-1.5 text-[11px] font-medium transition ${
                    !isEditMode
                      ? "bg-[#edff52] text-black"
                      : "text-white/60 hover:text-white light:!text-zinc-600 light:hover:!text-zinc-900"
                  }`}
                >
                  {copy.modeToggle.generate}
                </button>
                <button
                  type="button"
                  aria-pressed={isEditMode}
                  onClick={() => {
                    setMode("edit");
                    if (!editSourceId && editSources[0]?.requestId) {
                      selectRemixEntry(editSources[0]);
                    }
                  }}
                  className={`flex items-center justify-center rounded-md py-1.5 text-[11px] font-medium transition ${
                    isEditMode
                      ? "bg-[#edff52] text-black"
                      : "text-white/60 hover:text-white light:!text-zinc-600 light:hover:!text-zinc-900"
                  }`}
                >
                  {copy.modeToggle.edit}
                </button>
              </div>
            </div>
          </section>

          {/* Edit Source Selector (shown only in Edit / Remix mode) */}
          {isEditMode && (
            <div ref={editSourceDropdownRef} className="space-y-1.5">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-medium text-white/80 light:!text-zinc-700">
                  {copy.labels.editSource}
                  <span className="ml-0.5 text-[#edff52] light:!text-[#718400]">
                    *
                  </span>
                </span>
                <InfoTooltip
                  text={copy.tooltips.editSource}
                  label={copy.labels.editSource}
                />
              </div>

              {editSources.length === 0 ? (
                <div className="rounded-lg border border-dashed border-white/15 bg-[#111112] px-3 py-2.5 text-[11px] text-white/55 light:!border-zinc-300 light:!bg-zinc-50 light:!text-zinc-600">
                  {copy.labels.noEditSources}
                </div>
              ) : (
                <div className="relative">
                  <button
                    type="button"
                    aria-haspopup="listbox"
                    aria-expanded={editSourceMenuOpen}
                    onClick={() => setEditSourceMenuOpen((prev) => !prev)}
                    className={`flex h-10 w-full items-center justify-between gap-2 rounded-lg border px-3 text-left text-xs font-medium transition ${
                      validationError && !editSourceId
                        ? "border-red-400/70 bg-red-500/[0.06] text-white light:!border-red-500 light:!bg-red-50 light:!text-zinc-900"
                        : "border-white/10 bg-[#111112] text-white/85 hover:border-white/25 light:!border-zinc-200 light:!bg-white light:!text-zinc-800"
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <FiRepeat
                        size={12}
                        className="shrink-0 text-[#edff52] light:!text-[#718400]"
                        aria-hidden="true"
                      />
                      <span className="truncate">
                        {sourceEntry
                          ? sourceEntry.prompt || copy.card.noPrompt
                          : copy.controls.pickSource}
                      </span>
                    </span>
                    <FiChevronDown
                      size={13}
                      aria-hidden="true"
                      className={`shrink-0 text-current/50 transition-transform ${
                        editSourceMenuOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>

                  {editSourceMenuOpen && (
                    <div
                      role="listbox"
                      aria-label={copy.labels.editSource}
                      className="audio-dropdown-panel absolute left-0 right-0 top-full z-50 mt-1.5 rounded-xl border border-white/10 bg-[#141417] p-1.5 shadow-2xl light:!border-zinc-200 light:!bg-white"
                    >
                      <div className="custom-scrollbar flex max-h-56 flex-col gap-1 overflow-y-auto">
                        {editSources.map((src) => {
                          const selected = src.requestId === editSourceId;
                          return (
                            <button
                              key={src.requestId}
                              type="button"
                              role="option"
                              aria-selected={selected}
                              onClick={() => {
                                selectRemixEntry(src);
                                setEditSourceMenuOpen(false);
                              }}
                              className={`flex w-full items-center gap-2.5 rounded-lg p-1.5 text-left transition ${
                                selected
                                  ? "bg-[#edff52]/10 light:!bg-[#718400]/[0.08]"
                                  : "hover:bg-white/[0.06] light:hover:!bg-zinc-100"
                              }`}
                            >
                              <video
                                src={src.url}
                                muted
                                playsInline
                                preload="metadata"
                                className="h-8 w-12 shrink-0 rounded bg-black object-cover"
                              />
                              <div className="min-w-0 flex-1">
                                <div
                                  className={`truncate text-xs font-medium ${
                                    selected
                                      ? "text-[#edff52] light:!text-[#718400]"
                                      : "text-white/85 light:!text-zinc-800"
                                  }`}
                                >
                                  {src.prompt || copy.card.noPrompt}
                                </div>
                                <div className="text-[10px] text-white/45 light:!text-zinc-500">
                                  {src.aspectRatio} · {src.duration}s
                                </div>
                              </div>
                              {selected && (
                                <FiCheck
                                  size={12}
                                  className="shrink-0 text-[#edff52] light:!text-[#718400]"
                                  aria-hidden="true"
                                />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Prompt / Edit Instruction */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <label
                  htmlFor="vibe-motion-prompt"
                  className="text-xs font-medium text-white/80 light:!text-zinc-700"
                >
                  {isEditMode ? copy.labels.editPrompt : copy.labels.prompt}
                  <span className="ml-0.5 text-[#edff52] light:!text-[#718400]">
                    *
                  </span>
                </label>
                <InfoTooltip
                  text={isEditMode ? copy.tooltips.editPrompt : copy.tooltips.prompt}
                  label={isEditMode ? copy.labels.editPrompt : copy.labels.prompt}
                />
              </div>
              <span className="text-[10px] text-white/40 light:!text-zinc-500">
                {copy.controls.shortcutHint}
              </span>
            </div>
            <textarea
              id="vibe-motion-prompt"
              ref={textareaRef}
              rows={4}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                  e.preventDefault();
                  handleGenerate();
                }
              }}
              placeholder={
                isEditMode ? copy.placeholder.edit : copy.placeholder.generate
              }
              className={`min-h-[104px] max-h-48 w-full resize-y rounded-lg border px-3 py-2.5 text-xs leading-5 text-white outline-none placeholder:text-white/35 focus:border-[#edff52]/60 light:!text-zinc-900 light:placeholder:!text-zinc-400 ${
                validationError && !prompt.trim()
                  ? "border-red-400/70 bg-red-500/[0.06] light:!border-red-500 light:!bg-red-50"
                  : "border-white/10 bg-[#0d0d0e] light:!border-zinc-200 light:!bg-zinc-50"
              }`}
            />
          </div>

          {/* Generate-only Category + Optional/Required Media */}
          {!isEditMode && (
            <>
              <SidebarSelectDropdown
                label={copy.labels.category}
                tooltip={copy.tooltips.category}
                value={category}
                options={categoryOptions}
                onChange={setCategory}
              />

              {/* Images Upload (Optional, or Required for slideshow/showcase/reel) */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-medium text-white/80 light:!text-zinc-700">
                      {copy.labels.images}
                      {imagesRequired && (
                        <span className="ml-0.5 text-[#edff52] light:!text-[#718400]">
                          *
                        </span>
                      )}
                    </span>
                    <InfoTooltip
                      text={copy.tooltips.images.replace(
                        "{max}",
                        String(MAX_IMAGES),
                      )}
                      label={copy.labels.images}
                    />
                  </div>
                  <span className="shrink-0 text-[11px] text-white/45 light:!text-zinc-500">
                    {images.length}/{MAX_IMAGES}
                  </span>
                </div>

                {imagesRequired && images.length === 0 && (
                  <p className="text-[11px] font-medium text-[#edff52]/90 light:!text-[#718400]">
                    {copy.labels.imagesRequiredHint}
                  </p>
                )}

                <input
                  ref={imagesInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    const files = Array.from(e.target.files || []);
                    e.target.value = "";
                    handleAddImages(files);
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
                    handleAddImages(e.dataTransfer?.files || []);
                  }}
                  className={`rounded-lg border p-2.5 transition ${
                    isImagesDragging
                      ? "border-[#edff52] bg-[#edff52]/10 light:!border-[#718400] light:!bg-[#718400]/10"
                      : validationError && imagesRequired && images.length === 0
                        ? "border-dashed border-red-400/70 bg-red-500/[0.06] light:!border-red-500 light:!bg-red-50"
                        : images.length > 0
                          ? "border-white/10 bg-[#0d0d0e] light:!border-zinc-200 light:!bg-zinc-50"
                          : "border-dashed border-white/15 bg-[#111112] light:!border-zinc-300 light:!bg-zinc-50"
                  }`}
                >
                  {images.length === 0 ? (
                    <button
                      type="button"
                      onClick={() =>
                        !isImageUploading && imagesInputRef.current?.click()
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
                            {copy.labels.uploadImagesHint.replace(
                              "{max}",
                              String(MAX_IMAGES),
                            )}
                          </span>
                        </>
                      )}
                    </button>
                  ) : (
                    <div className="grid grid-cols-3 gap-2">
                      {images.map((img, idx) => (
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
                            title={copy.labels.remove}
                            aria-label={copy.labels.remove}
                            onClick={() =>
                              setImages((prev) =>
                                prev.filter((_, i) => i !== idx),
                              )
                            }
                            className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-black/75 text-white opacity-90 transition hover:bg-red-500 light:!text-white"
                          >
                            <FiX size={11} aria-hidden="true" />
                          </button>
                        </div>
                      ))}
                      {images.length < MAX_IMAGES && (
                        <button
                          type="button"
                          onClick={() =>
                            !isImageUploading && imagesInputRef.current?.click()
                          }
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
                  label={copy.labels.uploadedImages}
                  type="image"
                  items={libraryImages}
                  isSelected={(item) => images.some((i) => i.url === item.url)}
                  onSelect={(item) => {
                    if (images.some((i) => i.url === item.url)) return;
                    if (images.length >= MAX_IMAGES) {
                      toast.error(
                        copy.errors.maxImagesExceeded.replace(
                          "{max}",
                          String(MAX_IMAGES),
                        ),
                        { toasterId: VIBE_TOASTER_ID },
                      );
                      return;
                    }
                    setImages((prev) => [
                      ...prev,
                      {
                        url: item.url,
                        name: item.name || copy.defaults.selectedImage,
                      },
                    ]);
                  }}
                  onDelete={(item) => deleteMedia("images", item.url)}
                  deleteTitle={copy.labels.remove}
                  defaultName={copy.defaults.selectedImage}
                  closeOnSelect={false}
                />
              </div>

              {/* Background / Showcase Video Clips (up to 2) */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-medium text-white/80 light:!text-zinc-700">
                      {copy.labels.videos}
                    </span>
                    <InfoTooltip
                      text={copy.tooltips.videos.replace(
                        "{max}",
                        String(MAX_VIDEOS),
                      )}
                      label={copy.labels.videos}
                    />
                  </div>
                  <span className="shrink-0 text-[11px] text-white/45 light:!text-zinc-500">
                    {videos.length}/{MAX_VIDEOS}
                  </span>
                </div>

                <input
                  ref={videosInputRef}
                  type="file"
                  accept="video/*"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    const files = Array.from(e.target.files || []);
                    e.target.value = "";
                    handleAddVideos(files);
                  }}
                />

                <div
                  onDragEnter={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    videosDragCounterRef.current += 1;
                    if (e.dataTransfer?.items?.length) setIsVideosDragging(true);
                  }}
                  onDragLeave={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    videosDragCounterRef.current -= 1;
                    if (videosDragCounterRef.current <= 0) {
                      videosDragCounterRef.current = 0;
                      setIsVideosDragging(false);
                    }
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    videosDragCounterRef.current = 0;
                    setIsVideosDragging(false);
                    handleAddVideos(e.dataTransfer?.files || []);
                  }}
                  className={`rounded-lg border p-2.5 transition ${
                    isVideosDragging
                      ? "border-[#edff52] bg-[#edff52]/10 light:!border-[#718400] light:!bg-[#718400]/10"
                      : videos.length > 0
                        ? "border-white/10 bg-[#0d0d0e] light:!border-zinc-200 light:!bg-zinc-50"
                        : "border-dashed border-white/15 bg-[#111112] light:!border-zinc-300 light:!bg-zinc-50"
                  }`}
                >
                  {videos.length === 0 ? (
                    <button
                      type="button"
                      onClick={() =>
                        !isVideoUploading && videosInputRef.current?.click()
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
                            {copy.labels.uploadVideoHint.replace(
                              "{max}",
                              String(MAX_VIDEOS),
                            )}
                          </span>
                        </>
                      )}
                    </button>
                  ) : (
                    <div className="grid grid-cols-3 gap-2">
                      {videos.map((vid, idx) => (
                        <div
                          key={`${vid.url}-${idx}`}
                          className="group relative aspect-square overflow-hidden rounded-lg border border-white/10 bg-black light:!border-zinc-200"
                        >
                          <video
                            src={vid.url}
                            muted
                            loop
                            playsInline
                            preload="metadata"
                            aria-label={vid.name || copy.defaults.selectedVideo}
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
                            onClick={() =>
                              setVideos((prev) =>
                                prev.filter((_, i) => i !== idx),
                              )
                            }
                            className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-black/75 text-white opacity-90 transition hover:bg-red-500 light:!text-white"
                          >
                            <FiX size={11} aria-hidden="true" />
                          </button>
                        </div>
                      ))}
                      {videos.length < MAX_VIDEOS && (
                        <button
                          type="button"
                          onClick={() =>
                            !isVideoUploading && videosInputRef.current?.click()
                          }
                          className="flex aspect-square flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-white/15 bg-white/[0.03] text-white/55 transition hover:border-[#edff52]/50 hover:text-[#edff52] light:!border-zinc-300 light:!bg-white light:!text-zinc-600 light:hover:!text-[#718400]"
                        >
                          {isVideoUploading ? (
                            <FiLoader
                              size={14}
                              className="animate-spin"
                              aria-hidden="true"
                            />
                          ) : (
                            <>
                              <span className="text-base leading-none">+</span>
                              <span className="text-[10px] font-medium">
                                {copy.labels.addVideo}
                              </span>
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <UploadedMediaDropdown
                  label={copy.labels.uploadedVideos}
                  type="video"
                  items={libraryVideos}
                  isSelected={(item) => videos.some((v) => v.url === item.url)}
                  onSelect={(item) => {
                    if (videos.some((v) => v.url === item.url)) return;
                    if (videos.length >= MAX_VIDEOS) {
                      toast.error(
                        copy.errors.maxVideosExceeded.replace(
                          "{max}",
                          String(MAX_VIDEOS),
                        ),
                        { toasterId: VIBE_TOASTER_ID },
                      );
                      return;
                    }
                    setVideos((prev) => [
                      ...prev,
                      {
                        url: item.url,
                        name: item.name || copy.defaults.selectedVideo,
                      },
                    ]);
                  }}
                  onDelete={(item) => deleteMedia("videos", item.url)}
                  deleteTitle={copy.labels.remove}
                  defaultName={copy.defaults.selectedVideo}
                  closeOnSelect={false}
                />
              </div>
            </>
          )}

          {/* Aspect Ratio (Upward Dropdown) */}
          <SidebarSelectDropdown
            label={copy.labels.aspectRatio}
            tooltip={copy.tooltips.aspectRatio}
            value={aspectRatio}
            options={aspectRatioOptions}
            onChange={setAspectRatio}
            openUpward
            showAspectGlyph
          />

          {/* Duration Slider (5–30s) */}
          <div className="space-y-2 rounded-lg border border-white/10 bg-[#111112] p-3 light:!border-zinc-200 light:!bg-white">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-medium text-white/80 light:!text-zinc-700">
                  {copy.labels.duration}
                </span>
                <InfoTooltip
                  text={copy.tooltips.duration
                    .replace("{min}", String(MIN_DURATION_SECONDS))
                    .replace("{max}", String(MAX_DURATION_SECONDS))}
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
              min={MIN_DURATION_SECONDS}
              max={MAX_DURATION_SECONDS}
              step={1}
              value={duration}
              onChange={(e) => setDuration(clampDurationSeconds(e.target.value))}
              className="h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-white/10 accent-[#edff52] light:!bg-zinc-200 light:!accent-[#718400]"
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
            disabled={isGenerating || isImageUploading || isVideoUploading}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#edff52] px-4 text-sm font-medium text-black transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isGenerating ? (
              <>
                <FiLoader className="animate-spin" aria-hidden="true" />
                <span>
                  {isEditMode
                    ? copy.generateButton.remixing
                    : copy.generateButton.generating}
                </span>
              </>
            ) : (
              <>
                <FiSliders aria-hidden="true" />
                <span>
                  {isEditMode
                    ? copy.generateButton.remix
                    : copy.generateButton.generate}
                </span>
                {costParams && (
                  <GenerationCost
                    generate={isEditMode ? runMotionGraphicsEdit : runMotionGraphics}
                    params={costParams}
                  />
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
        {/* Workspace Switcher Bar (unified yellow pills) */}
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
                  : "text-white/60 hover:text-white light:!text-zinc-600 light:hover:!text-zinc-900"
              }`}
            >
              <FiClock size={12} aria-hidden="true" />
              <span>{copy.workspace.history}</span>
              {history.length > 0 && (
                <span
                  className={`rounded-md px-1.5 py-0.5 text-[10px] ${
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
                  : "text-white/60 hover:text-white light:!text-zinc-600 light:hover:!text-zinc-900"
              }`}
            >
              <FiFolder size={12} aria-hidden="true" />
              <span>{copy.workspace.library}</span>
              {savedEntries.length > 0 && (
                <span
                  className={`rounded-md px-1.5 py-0.5 text-[10px] ${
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
              className={`inline-flex h-7 shrink-0 items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition ${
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
                  {copy.workspace.savedFilter} ({savedEntries.length})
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

        {/* Scrollable Right Content */}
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
                          <FiZap
                            size={18}
                            className="animate-pulse text-[#edff52] light:!text-[#718400]"
                            aria-hidden="true"
                          />
                        </div>
                        <div className="space-y-1">
                          <div className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#edff52] light:!text-[#718400]">
                            {isEditMode
                              ? copy.workspace.remixingTitle
                              : copy.workspace.generatingTitle}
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
                          {prompt.trim() || copy.card.noPrompt}
                        </p>
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <span className="rounded-lg border border-[#edff52]/25 bg-[#edff52]/10 px-2 py-0.5 text-[10px] font-medium text-[#edff52] light:!border-[#718400]/25 light:!bg-[#718400]/10 light:!text-[#718400]">
                            {isEditMode
                              ? copy.card.modeEdit
                              : copy.card.modeGenerated}
                          </span>
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#edff52] light:!text-[#718400]">
                            <FiLoader
                              size={11}
                              className="animate-spin"
                              aria-hidden="true"
                            />
                            <span>
                              {isEditMode
                                ? copy.generateButton.remixing
                                : copy.generateButton.generating}
                            </span>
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
                    const canRemix = Boolean(
                      entry.requestId && entry.canEdit !== false,
                    );

                    return (
                      <div
                        key={entryKey}
                        onClick={() => setFullscreenUrl(entry.url)}
                        className={`group relative flex cursor-pointer flex-col overflow-hidden rounded-xl border border-white/[0.08] bg-[#101011] transition-colors hover:border-white/20 light:!border-zinc-200 light:!bg-white ${
                          listView ? "md:flex-row" : ""
                        }`}
                      >
                        <div
                          className={`relative aspect-video w-full overflow-hidden bg-black/40 ${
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
                            onMouseOver={(e) =>
                              e.currentTarget.play()?.catch(() => {})
                            }
                            onMouseOut={(e) => {
                              e.currentTarget.pause();
                              e.currentTarget.currentTime = 0;
                            }}
                          />

                          {/* Hover actions */}
                          <div className="absolute right-2 top-2 z-10 hidden flex-col gap-2 opacity-0 transition-opacity group-hover:opacity-100 md:flex">
                            <GenerationCopyButtons
                              prompt={entry.prompt}
                              onCopyError={onGenerationError}
                            />
                            {canRemix && (
                              <button
                                type="button"
                                title={copy.actions.remixThis}
                                aria-label={copy.actions.remixThis}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  selectRemixEntry(entry);
                                }}
                                className="flex h-8 w-8 items-center justify-center rounded-full border border-white/10 bg-black/60 text-[#edff52] backdrop-blur-md transition-all hover:bg-[#edff52] hover:text-black light:!text-[#edff52] light:hover:!text-black"
                              >
                                <FiRepeat size={13} aria-hidden="true" />
                              </button>
                            )}
                            <button
                              type="button"
                              title={copy.actions.download}
                              aria-label={copy.actions.download}
                              onClick={(e) => {
                                e.stopPropagation();
                                downloadFile(
                                  entry.url,
                                  `vibe-motion-${entry.id || idx}.mp4`,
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
                                  : copy.actions.delete
                              }
                              aria-label={
                                isArmedDelete
                                  ? copy.actions.confirmDelete
                                  : copy.actions.delete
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
                                kind: "download",
                                label: copy.actions.download,
                                onSelect: () =>
                                  downloadFile(
                                    entry.url,
                                    `vibe-motion-${entry.id || idx}.mp4`,
                                  ),
                              },
                              canRemix && {
                                kind: "remix",
                                label: copy.actions.remixThis,
                                onSelect: () => selectRemixEntry(entry),
                              },
                              {
                                kind: "delete",
                                label: copy.actions.delete,
                                danger: true,
                                onSelect: () => handleDeleteHistory(entryKey),
                              },
                            ].filter(Boolean)}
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
                            {entry.prompt || copy.card.noPrompt}
                          </p>
                          <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="whitespace-nowrap rounded-lg border border-[#edff52]/20 bg-[#edff52]/10 px-2 py-0.5 text-[10px] font-medium text-[#edff52] light:!border-[#718400]/25 light:!bg-[#718400]/10 light:!text-[#718400]">
                                {entry.mode === "edit"
                                  ? copy.card.modeEdit
                                  : copy.card.modeGenerated}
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
                      <FiZap size={18} aria-hidden="true" />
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
                      onClick={() => textareaRef.current?.focus()}
                      className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-[#edff52] px-3.5 py-2 text-xs font-medium text-black transition hover:brightness-95"
                    >
                      <FiSliders size={13} aria-hidden="true" />
                      <span>{copy.workspace.useModel}</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* --------------------------------------------------------------- */}
          {/* LIBRARY VIEW (Featured Engine, Categories, Saved Videos)        */}
          {/* --------------------------------------------------------------- */}
          {workspaceView === "library" && (
            <div className="flex flex-col gap-6 pb-8">
              <section
                className="grid overflow-hidden rounded-xl border border-white/[0.08] bg-[#111112] light:!border-zinc-200 light:!bg-white lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]"
                aria-labelledby="vibe-featured-model-title"
              >
                <div className="flex min-w-0 flex-col justify-center p-5 sm:p-7">
                  <span className="mb-3 w-fit rounded border border-white/10 px-2 py-1 text-[10px] font-medium text-white/50 light:!border-zinc-200 light:!text-zinc-500">
                    {copy.workspace.featuredModel}
                  </span>
                  <h1
                    id="vibe-featured-model-title"
                    className="max-w-xl text-3xl font-semibold uppercase leading-[1.02] tracking-tight sm:text-5xl"
                  >
                    {activeEngineLabel}
                  </h1>
                  <p className="mt-3 max-w-xl text-sm leading-6 text-white/55 light:!text-zinc-600">
                    {copy.workspace.featuredDescription}
                  </p>
                  <div className="mt-5 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setMode("generate");
                        setTimeout(() => textareaRef.current?.focus(), 50);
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
                <div className="relative min-h-[220px] overflow-hidden bg-black/20 sm:min-h-[300px] light:!bg-zinc-100">
                  <img
                    src={activePreviewUrl}
                    alt={activeEngineLabel}
                    className="absolute inset-0 h-full w-full object-cover"
                  />
                  <span className="video-model-card-overlay absolute left-3 top-3 rounded bg-black/60 px-2 py-1 text-[10px] text-white backdrop-blur-sm light:!text-white">
                    {copy.labels.providerName}
                  </span>
                </div>
              </section>

              <section aria-labelledby="vibe-library-categories-title">
                <div className="mb-2.5 flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <h2
                      id="vibe-library-categories-title"
                      className="text-2xl font-semibold uppercase tracking-tight"
                    >
                      {copy.workspace.moreLikeThis}
                    </h2>
                    <p className="mt-1 text-xs leading-5 text-white/50 light:!text-zinc-600">
                      {copy.workspace.exploreCategoriesDescription}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                  {LIBRARY_SHOWCASE_PRESETS.map((preset) => {
                    const isSelected = !isEditMode && category === preset.id;
                    const presetLabel = copy.categories?.[preset.id] || preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => {
                          setMode("generate");
                          setCategory(preset.id);
                        }}
                        className={`group relative isolate block w-full overflow-hidden rounded-xl border bg-[#111112] text-left transition [contain:paint] light:!bg-white ${
                          isSelected
                            ? "border-[#edff52] ring-1 ring-[#edff52]/40 light:!border-[#718400] light:!ring-[#718400]/30"
                            : "border-white/[0.08] hover:border-white/20 light:!border-zinc-200 light:hover:!border-zinc-300"
                        }`}
                      >
                        <span className="relative isolate block aspect-[4/3] overflow-hidden bg-black/30 [contain:paint] light:!bg-zinc-100">
                          <img
                            src={preset.image}
                            alt={presetLabel}
                            loading="lazy"
                            className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                          />
                          <span className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/5 to-transparent opacity-80 transition group-hover:opacity-100" />
                          <span className="video-model-preview-caption absolute inset-x-0 bottom-0 block truncate px-3 pb-3 pt-8 text-xs font-medium text-white light:[&.video-model-preview-caption]:!text-white">
                            {presetLabel}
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
                  aria-labelledby="vibe-saved-library-title"
                  className="pt-2"
                >
                  <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
                    <div>
                      <h2
                        id="vibe-saved-library-title"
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
                            {entry.prompt || copy.card.noPrompt}
                          </span>
                          <div className="flex shrink-0 items-center gap-1.5">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                downloadFile(
                                  entry.url,
                                  `vibe-motion-${entry.id || idx}.mp4`,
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
              aria-labelledby="vibe-motion-how-title"
            >
              <p className="mb-2 text-xs font-medium uppercase tracking-wide text-[#edff52] light:!text-[#718400]">
                {copy.workspace.howItWorks}
              </p>
              <h2
                id="vibe-motion-how-title"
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
                onClick={() =>
                  downloadFile(fullscreenUrl, `vibe-motion-${Date.now()}.mp4`)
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
        toasterId={VIBE_TOASTER_ID}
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
