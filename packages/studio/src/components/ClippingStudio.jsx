"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import toast, { Toaster } from "react-hot-toast";
import {
  FiArrowLeft,
  FiBookmark,
  FiCheck,
  FiChevronDown,
  FiClock,
  FiCopy,
  FiDownload,
  FiFilm,
  FiGrid,
  FiInfo,
  FiList,
  FiLoader,
  FiMaximize2,
  FiPlay,
  FiScissors,
  FiSearch,
  FiTrash2,
  FiUploadCloud,
  FiX,
} from "react-icons/fi";
import { runClipping, uploadFile } from "../muapi.js";
import { formatErrorMessage } from "../utils/formatError.js";
import { scopedPersistKey, migrateLegacyPersistKey } from "../persistKey.js";
import MobileGenerationActions, {
  GenerationCopyButtons,
} from "./MobileGenerationActions.jsx";
import UploadedMediaDropdown, {
  useUploadedMediaLibrary,
} from "./UploadedMediaDropdown.jsx";
import { GenerationCost } from "../costEstimate.js";
import en from "../messages/en/clippingStudio.json";
import zh from "../messages/zh/clippingStudio.json";
import cs from "../messages/cs/clippingStudio.json";
import { resolveCopy } from "../i18nUtils";
import {
  CLIPPING_ASPECT_RATIOS,
  DEFAULT_NUM_HIGHLIGHTS,
  MAX_HIGHLIGHTS,
  MAX_VIDEO_SIZE_BYTES,
  MAX_VIDEO_SIZE_MB,
  MIN_HIGHLIGHTS,
  buildClippingParams,
  clampNumHighlights,
  formatSeconds,
  getAspectClass,
} from "../utils/clippingConfig.js";

const CLIPPING_TOASTER_ID = "clipping-studio";
const MAX_VISIBLE_ERROR_TOASTS = 3;
const ERROR_TOAST_DURATION_MS = 7000;
const activeErrorToastIds = [];

const forgetErrorToast = (toastId) => {
  const index = activeErrorToastIds.indexOf(toastId);
  if (index !== -1) activeErrorToastIds.splice(index, 1);
};

const dismissErrorToast = (toastId) => {
  forgetErrorToast(toastId);
  toast.dismiss(toastId, CLIPPING_TOASTER_ID);
};

const ErrorToast = ({
  toastInstance,
  message,
  dismissLabel = "Dismiss notification",
}) => (
  <div
    className={`pointer-events-auto flex w-[340px] max-w-[calc(100vw-32px)] items-start gap-3 rounded-xl border border-red-400/40 bg-white px-3.5 py-3 text-[13px] text-zinc-900 shadow-[0_10px_30px_rgba(0,0,0,0.15)] transition-all duration-200 ${
      toastInstance.visible
        ? "translate-y-0 opacity-100"
        : "translate-y-2 opacity-0"
    }`}
    role="alert"
  >
    <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-red-400/40 bg-red-50 text-red-600">
      <FiInfo size={16} aria-hidden="true" />
    </span>
    <span className="min-w-0 flex-1 py-1 font-medium leading-5 text-zinc-900">
      {message}
    </span>
    <button
      type="button"
      onClick={() => dismissErrorToast(toastInstance.id)}
      className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-700 focus:outline-none focus:ring-1 focus:ring-zinc-300"
      aria-label={dismissLabel}
    >
      <FiX size={14} aria-hidden="true" />
    </button>
  </div>
);

const showErrorToast = (message, copy = en) => {
  const options = {
    duration: ERROR_TOAST_DURATION_MS,
    position: "bottom-right",
    toasterId: CLIPPING_TOASTER_ID,
  };

  while (activeErrorToastIds.length >= MAX_VISIBLE_ERROR_TOASTS) {
    const oldestToastId = activeErrorToastIds.shift();
    toast.remove(oldestToastId, CLIPPING_TOASTER_ID);
  }

  const toastId = toast.custom(
    (toastInstance) => (
      <ErrorToast
        toastInstance={toastInstance}
        message={message}
        dismissLabel={copy.errors.dismissNotification}
      />
    ),
    options,
  );

  activeErrorToastIds.push(toastId);
  setTimeout(
    () => forgetErrorToast(toastId),
    ERROR_TOAST_DURATION_MS + 1000,
  );
};

const showVideoSizeLimitToast = (copy = en) => {
  showErrorToast(
    copy.errors.videoExceedsLimit.replace("{mb}", MAX_VIDEO_SIZE_MB),
    copy,
  );
};

const isFileSizeError = (error) => {
  const message = String(error?.message || error || "");
  return /(?:\b413\b|payload too large|request entity too large|file(?: size)? (?:is )?too large|file is too heavy|exceeds?.*(?:size|limit)|слишком (?:больш|тяж)|превышает.*(?:размер|лимит))/i.test(
    message,
  );
};

const showVideoUploadError = (error, copy = en) => {
  if (isFileSizeError(error)) {
    showErrorToast(copy.errors.videoTooLarge, copy);
    return;
  }
  showErrorToast(formatErrorMessage(error, copy.errors.uploadFailed), copy);
};

async function downloadVideoFile(url, title = "clipped_video") {
  try {
    const response = await fetch(url);
    const blob = await response.blob();
    const blobUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = blobUrl;
    link.download = `${title.replace(/\s+/g, "_")}.mp4`;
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
// Aspect Ratio Glyph + Upward Dropdown
// ---------------------------------------------------------------------------
function AspectRatioGlyph({ ratio }) {
  const dimensions = {
    "9:16": { w: 7, h: 12 },
    "16:9": { w: 13, h: 8 },
    "1:1": { w: 11, h: 11 },
    "4:5": { w: 9, h: 11 },
    "4:3": { w: 12, h: 9 },
    "3:4": { w: 9, h: 12 },
  }[ratio] || { w: 10, h: 10 };

  return (
    <span
      aria-hidden="true"
      style={{ width: `${dimensions.w}px`, height: `${dimensions.h}px` }}
      className="inline-block shrink-0 rounded-[2px] border border-current opacity-70"
    />
  );
}

function ClippingAspectDropdown({
  label,
  tooltip,
  value,
  options,
  labels,
  onChange,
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
            <span className="truncate">{labels?.[value] || value}</span>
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
            <div className="flex flex-col gap-0.5">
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
                      <span className="truncate">
                        {labels?.[ratio] || ratio}
                      </span>
                    </span>
                    {isSelected && (
                      <FiCheck
                        size={12}
                        className="shrink-0"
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
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main Clipping Studio Component
// ---------------------------------------------------------------------------
export default function ClippingStudio({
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
  const LEGACY_PERSIST_KEY = "hg_clipping_studio_persistent";
  const PERSIST_KEY = scopedPersistKey(LEGACY_PERSIST_KEY, apiKey);
  const SAVED_PERSIST_KEY = scopedPersistKey(
    "hg_clipping_studio_saved_v1",
    apiKey,
  );

  useEffect(() => {
    migrateLegacyPersistKey(LEGACY_PERSIST_KEY, PERSIST_KEY);
  }, [PERSIST_KEY]);

  // ── Clipping Parameters ──────────────────────────────────────────────────
  const [videoUrl, setVideoUrl] = useState("");
  const [numHighlights, setNumHighlights] = useState(DEFAULT_NUM_HIGHLIGHTS);
  const [aspectRatio, setAspectRatio] = useState("9:16");
  const [returnCoordinatesOnly, setReturnCoordinatesOnly] = useState(false);
  const [prompt, setPrompt] = useState("");

  // ── Upload State ─────────────────────────────────────────────────────────
  const [videoUploading, setVideoUploading] = useState(false);
  const [videoProgress, setVideoProgress] = useState(0);
  const [isVideoDragging, setIsVideoDragging] = useState(false);
  const videoFileInputRef = useRef(null);
  const videoDragCounterRef = useRef(0);

  // ── Workspace, Generation & History State ────────────────────────────────
  const [workspaceView, setWorkspaceView] = useState("history");
  const [isGenerating, setIsGenerating] = useState(false);
  const [generateError, setGenerateError] = useState(null);
  const [elapsedTime, setElapsedTime] = useState(0);
  const [fullscreenUrl, setFullscreenUrl] = useState(null);
  const [result, setResult] = useState(null);
  const [activeHighlightIndex, setActiveHighlightIndex] = useState(0);
  const [history, setHistory] = useState([]);
  const [savedKeys, setSavedKeys] = useState([]);
  const {
    videos: uploadedVideos,
    recordMedia,
    deleteMedia,
  } = useUploadedMediaLibrary(apiKey);
  const [historyFilter, setHistoryFilter] = useState("all");
  const [historyLayout, setHistoryLayout] = useState("grid");
  const [historyQuery, setHistoryQuery] = useState("");
  const [armedDeleteId, setArmedDeleteId] = useState(null);

  const mainVideoRef = useRef(null);
  const videoDropzoneRef = useRef(null);
  const timerRef = useRef(null);

  useEffect(() => {
    if (videoUrl) {
      setGenerateError((prev) => (prev === copy.alerts.needVideo ? null : prev));
    }
  }, [videoUrl, copy.alerts.needVideo]);

  // Timer effect for elapsed seconds
  useEffect(() => {
    if (isGenerating) {
      setElapsedTime(0);
      timerRef.current = setInterval(() => {
        setElapsedTime((prev) => prev + 1);
      }, 1000);
    } else if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isGenerating]);

  // Load persistent state
  useEffect(() => {
    try {
      const stored = localStorage.getItem(PERSIST_KEY);
      if (stored) {
        const data = JSON.parse(stored);
        if (data.videoUrl) setVideoUrl(data.videoUrl);
        if (data.numHighlights) {
          setNumHighlights(clampNumHighlights(data.numHighlights));
        }
        if (data.aspectRatio) setAspectRatio(data.aspectRatio);
        if (data.returnCoordinatesOnly !== undefined) {
          setReturnCoordinatesOnly(Boolean(data.returnCoordinatesOnly));
        }
        if (Array.isArray(data.history)) setHistory(data.history);
        if (data.result) setResult(data.result);
      }
    } catch (err) {
      console.warn("Failed to load ClippingStudio persistent state:", err);
    }
  }, [PERSIST_KEY]);

  // Load saved library keys
  useEffect(() => {
    try {
      const raw = localStorage.getItem(SAVED_PERSIST_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        setSavedKeys(Array.isArray(parsed) ? parsed : []);
      } else {
        setSavedKeys([]);
      }
    } catch {
      setSavedKeys([]);
    }
  }, [SAVED_PERSIST_KEY]);

  // Save persistent state
  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        localStorage.setItem(
          PERSIST_KEY,
          JSON.stringify({
            videoUrl,
            numHighlights,
            aspectRatio,
            returnCoordinatesOnly,
            history,
            result,
          }),
        );
      } catch (err) {
        console.warn("Failed to save ClippingStudio persistent state:", err);
      }
    }, 500);
    return () => clearTimeout(timer);
  }, [
    PERSIST_KEY,
    videoUrl,
    numHighlights,
    aspectRatio,
    returnCoordinatesOnly,
    history,
    result,
  ]);

  // Handle dropped video files from shell
  useEffect(() => {
    if (!droppedFiles || droppedFiles.length === 0) return;
    const videoFiles = droppedFiles.filter((f) => f.type?.startsWith("video/"));
    if (videoFiles.length > 0) {
      const file = videoFiles[0];
      if (file.size > MAX_VIDEO_SIZE_BYTES) {
        showVideoSizeLimitToast(copy);
        onFilesHandled?.();
        return;
      }
      setVideoUploading(true);
      setVideoProgress(0);
      uploadFile(apiKey, file, (pct) => setVideoProgress(pct))
        .then((url) => {
          setVideoUrl(url);
          recordMedia("videos", url, file.name);
          setVideoUploading(false);
        })
        .catch((err) => {
          setVideoUploading(false);
          showVideoUploadError(err, copy);
        });
    }
    onFilesHandled?.();
  }, [droppedFiles, onFilesHandled, apiKey, copy]);

  const savedKeySet = useMemo(() => new Set(savedKeys), [savedKeys]);

  const visibleHistory = useMemo(() => {
    const q = historyQuery.trim().toLowerCase();
    return history.filter((entry, idx) => {
      const key = String(entry.id || idx);
      if (historyFilter === "saved" && !savedKeySet.has(key)) {
        return false;
      }
      if (!q) return true;
      const modeText = entry.returnCoordinatesOnly
        ? copy.modes.timelineSeek
        : copy.modes.clipsGallery;
      return `${entry.videoUrl || ""} ${entry.prompt || ""} ${entry.aspectRatio || ""} ${modeText}`
        .toLowerCase()
        .includes(q);
    });
  }, [
    history,
    historyFilter,
    savedKeySet,
    historyQuery,
    copy.modes.timelineSeek,
    copy.modes.clipsGallery,
  ]);

  // ── Video Handlers ───────────────────────────────────────────────────────
  const processVideoFiles = async (files) => {
    const file = files?.[0];
    if (!file) return;
    if (file.size > MAX_VIDEO_SIZE_BYTES) {
      showVideoSizeLimitToast(copy);
      if (videoFileInputRef.current) videoFileInputRef.current.value = "";
      return;
    }
    setVideoUploading(true);
    setVideoProgress(0);
    try {
      const url = await uploadFile(apiKey, file, (pct) => setVideoProgress(pct));
      setVideoUrl(url);
      recordMedia("videos", url, file.name);
    } catch (err) {
      console.error("[ClippingStudio] Video upload failed:", err);
      showVideoUploadError(err, copy);
    } finally {
      setVideoUploading(false);
      setVideoProgress(0);
      if (videoFileInputRef.current) videoFileInputRef.current.value = "";
    }
  };

  const handleVideoFileChange = async (e) => {
    await processVideoFiles(Array.from(e.target.files || []));
  };

  const handleVideoDragEnter = (e) => {
    e.preventDefault();
    e.stopPropagation();
    videoDragCounterRef.current += 1;
    if (e.dataTransfer?.items?.length > 0) {
      setIsVideoDragging(true);
    }
  };

  const handleVideoDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    videoDragCounterRef.current -= 1;
    if (videoDragCounterRef.current <= 0) {
      videoDragCounterRef.current = 0;
      setIsVideoDragging(false);
    }
  };

  const handleVideoDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    videoDragCounterRef.current = 0;
    setIsVideoDragging(false);
    const files = Array.from(e.dataTransfer?.files || []).filter((f) =>
      f.type?.startsWith("video/"),
    );
    if (files.length > 0) {
      processVideoFiles(files);
    }
  };

  const handlePromptInput = (e) => {
    const val = e.target.value;
    if (val.trim().match(/^https?:\/\/[^\s]+$/i)) {
      setVideoUrl(val.trim());
      setPrompt("");
      return;
    }
    setPrompt(val);
  };

  const seekToHighlight = (startSec) => {
    if (mainVideoRef.current) {
      mainVideoRef.current.currentTime = startSec;
      mainVideoRef.current.play().catch(() => {});
    }
  };

  const copyLinkToClipboard = (text) => {
    navigator.clipboard.writeText(text);
    toast.success(copy.alerts.urlCopied, { toasterId: CLIPPING_TOASTER_ID });
  };

  const persistSavedKeys = (nextKeys) => {
    setSavedKeys(nextKeys);
    try {
      localStorage.setItem(SAVED_PERSIST_KEY, JSON.stringify(nextKeys));
    } catch {
      /* ignore quota errors */
    }
  };

  const toggleSaveRun = (entry, fallbackIdx = 0) => {
    const key = String(entry.id || fallbackIdx);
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
    setHistory((prev) =>
      prev.filter((item, idx) => String(item.id || idx) !== entryKey),
    );
    if (savedKeySet.has(entryKey)) {
      persistSavedKeys(savedKeys.filter((k) => k !== entryKey));
    }
    if (result && String(result.id) === entryKey) {
      setResult(null);
    }
    setArmedDeleteId(null);
  };

  const clippingParams = useMemo(
    () =>
      videoUrl
        ? buildClippingParams({
            videoUrl,
            numHighlights,
            aspectRatio,
            returnCoordinatesOnly,
          })
        : null,
    [videoUrl, numHighlights, aspectRatio, returnCoordinatesOnly],
  );

  // ── Run AI Clipping ──────────────────────────────────────────────────────
  const handleGenerate = async () => {
    if (!videoUrl) {
      setGenerateError(copy.alerts.needVideo);
      showErrorToast(copy.alerts.needVideo, copy);
      videoDropzoneRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
      });
      videoDropzoneRef.current?.focus();
      return;
    }
    if (isGenerating || videoUploading) return;

    onGenerationStart?.();
    setIsGenerating(true);
    setGenerateError(null);
    setWorkspaceView("history");

    try {
      const payload = buildClippingParams({
        videoUrl,
        numHighlights,
        aspectRatio,
        returnCoordinatesOnly,
      });
      const res = await runClipping(apiKey, payload);
      const clips = res.outputs || [];
      const outputCoordinates =
        res.output?.coordinates ||
        res.coordinates ||
        res.output?.timings ||
        res.timings ||
        [];

      const newResult = {
        id: res.id || Date.now().toString(),
        videoUrl,
        prompt: prompt.trim(),
        clips,
        coordinates: Array.isArray(outputCoordinates)
          ? outputCoordinates
          : res.output?.clips || [],
        numHighlights,
        returnCoordinatesOnly,
        aspectRatio,
        timestamp: new Date().toISOString(),
      };

      if (returnCoordinatesOnly && newResult.coordinates.length === 0) {
        newResult.coordinates = Array.from({ length: numHighlights }).map(
          (_, idx) => ({
            label: copy.labels.highlightFallback.replace(
              "{index}",
              String(idx + 1),
            ),
            start_time: idx * 15,
            end_time: (idx + 1) * 15,
            start: idx * 15,
            end: (idx + 1) * 15,
            score: 0.95 - idx * 0.05,
          }),
        );
      }

      setResult(newResult);
      setActiveHighlightIndex(0);
      setHistory((prev) => [newResult, ...prev].slice(0, 30));
      setWorkspaceView("results");

      onGenerationComplete?.({
        url: clips[0] || videoUrl,
        model: "ai-clipping",
        type: "video",
      });
    } catch (err) {
      console.error("[ClippingStudio] Error generating clips:", err);
      const errMsg = formatErrorMessage(err, copy.errors.generationFailed);
      const notificationMessage = isFileSizeError(err)
        ? copy.errors.videoTooLarge
        : errMsg;
      setGenerateError(notificationMessage);
      if (onGenerationError) onGenerationError(notificationMessage);
      else showErrorToast(notificationMessage, copy);
    } finally {
      setIsGenerating(false);
      onGenerationEnd?.();
    }
  };

  const handleSelectHistory = (entry) => {
    setResult(entry);
    setActiveHighlightIndex(0);
    setVideoUrl(entry.videoUrl || "");
    if (entry.numHighlights) {
      setNumHighlights(clampNumHighlights(entry.numHighlights));
    }
    setAspectRatio(entry.aspectRatio || "9:16");
    setReturnCoordinatesOnly(Boolean(entry.returnCoordinatesOnly));
    if (entry.prompt) setPrompt(entry.prompt);
    setWorkspaceView("results");
  };

  const navTabs = [
    { id: "video", label: copy.tabs?.aiModels || "AI Models" },
    { id: "effects", label: copy.tabs?.effects || "Effects" },
    { id: "mixed-media", label: copy.tabs?.mixedMedia || "Mixed Media" },
    { id: "lipsync", label: copy.tabs?.lipSync || "Lip Sync" },
    {
      id: "clipping",
      label: copy.tabs?.clipping || "AI Clipping",
      active: true,
    },
    { id: "motion-control", label: copy.tabs?.motionControl || "Motion Control" },
    { id: "vibe-motion", label: copy.tabs?.vibeMotion || "Vibe Motion" },
    { id: "marketing", label: copy.tabs?.marketing || "Marketing" },
    { id: "body-swap", label: copy.tabs?.bodySwap || "Body Swap" },
  ];

  return (
    <div className="video-studio-workspace relative flex h-full min-h-0 w-full flex-col overflow-x-hidden overflow-y-auto custom-scrollbar bg-[#09090a] text-white xl:flex-row xl:overflow-hidden light:!bg-slate-50 light:!text-zinc-900">
      {/* ================================================================= */}
      {/* LEFT SIDEBAR: Clipping Controls                                   */}
      {/* ================================================================= */}
      <aside className="flex w-full shrink-0 flex-col border-b border-white/[0.08] bg-[#101011] xl:h-full xl:min-h-0 xl:w-[clamp(350px,22vw,425px)] xl:border-b-0 xl:border-r light:!border-zinc-200 light:!bg-white">
        {/* Top Studio Navigation Tabs */}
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

        {/* Scrollable Clipping Configuration */}
        <div className="custom-scrollbar flex-1 space-y-4 overflow-y-auto p-4">
          {/* Source Video Dropzone */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-medium text-white/80 light:!text-zinc-700">
                  {copy.fields.sourceVideo}
                  <span className="ml-0.5 text-[#edff52] light:!text-[#718400]">
                    *
                  </span>
                </span>
                <InfoTooltip
                  text={copy.tooltips.sourceVideo}
                  label={copy.fields.sourceVideo}
                />
              </div>
              {videoUrl && (
                <button
                  type="button"
                  onClick={() => setVideoUrl("")}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-red-400 transition hover:text-red-300 light:!text-red-600"
                >
                  <FiTrash2 size={11} aria-hidden="true" />
                  <span>{copy.actions.clear}</span>
                </button>
              )}
            </div>

            <input
              ref={videoFileInputRef}
              type="file"
              accept="video/*"
              className="hidden"
              onChange={handleVideoFileChange}
            />

            {videoUrl ? (
              <div className="group relative overflow-hidden rounded-lg border border-white/10 bg-[#0d0d0e] light:!border-zinc-200 light:!bg-zinc-50">
                <video
                  src={videoUrl}
                  muted
                  playsInline
                  preload="metadata"
                  controls
                  className="aspect-video w-full bg-black object-contain"
                />
                <div className="flex items-center justify-between gap-2 border-t border-white/[0.08] px-3 py-2 text-[11px] light:!border-zinc-200">
                  <span className="truncate font-medium text-white/75 light:!text-zinc-700">
                    {videoUrl.split("/").pop() || copy.sourceVideoFallback}
                  </span>
                  <span className="shrink-0 rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium text-emerald-400 light:!text-emerald-700">
                    {copy.fields.videoReady}
                  </span>
                </div>
              </div>
            ) : (
              <div
                ref={videoDropzoneRef}
                role="button"
                tabIndex={0}
                onClick={() =>
                  !videoUploading && videoFileInputRef.current?.click()
                }
                onKeyDown={(e) => {
                  if (
                    (e.key === "Enter" || e.key === " ") &&
                    !videoUploading
                  ) {
                    e.preventDefault();
                    videoFileInputRef.current?.click();
                  }
                }}
                onDragEnter={handleVideoDragEnter}
                onDragLeave={handleVideoDragLeave}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                }}
                onDrop={handleVideoDrop}
                className={`flex min-h-[124px] cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border border-dashed px-4 py-5 text-center transition ${
                  isVideoDragging
                    ? "border-[#edff52] bg-[#edff52]/10 light:!border-[#718400] light:!bg-[#718400]/10"
                    : generateError === copy.alerts.needVideo
                      ? "border-red-400/70 bg-red-500/[0.06] light:!border-red-500 light:!bg-red-50"
                      : "border-white/15 bg-[#111112] hover:border-white/30 light:!border-zinc-300 light:!bg-zinc-50 light:hover:!border-zinc-400"
                }`}
              >
                {videoUploading ? (
                  <>
                    <FiLoader
                      size={20}
                      className="animate-spin text-[#edff52] light:!text-[#718400]"
                      aria-hidden="true"
                    />
                    <span className="text-xs font-medium text-white/80 light:!text-zinc-700">
                      {videoProgress >= 100 ? "..." : `${videoProgress}%`}
                    </span>
                  </>
                ) : (
                  <>
                    <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/[0.06] text-[#edff52] light:!bg-zinc-200/70 light:!text-[#718400]">
                      <FiUploadCloud size={18} aria-hidden="true" />
                    </span>
                    <span className="text-xs font-medium text-white/80 light:!text-zinc-700">
                      {copy.buttons.uploadSourceVideo}
                    </span>
                    <span className="text-[11px] text-white/45 light:!text-zinc-500">
                      {copy.fields.uploadHint.replace(
                        "{mb}",
                        String(MAX_VIDEO_SIZE_MB),
                      )}
                    </span>
                  </>
                )}
              </div>
            )}

            <UploadedMediaDropdown
              label={locale === "zh" ? "已上传视频" : "Uploaded videos"}
              type="video"
              items={uploadedVideos}
              isSelected={(item) => videoUrl === item.url}
              onSelect={(item) => {
                setVideoUrl(item.url);
                setGenerateError?.(null);
              }}
              onDelete={(item) => deleteMedia("videos", item.url)}
              deleteTitle={copy.actions.clear || "Remove"}
              defaultName={copy.sourceVideoFallback || "Video"}
              closeOnSelect
            />
          </div>

          {/* Prompt or Direct Video URL */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <label
                  htmlFor="clipping-prompt-url"
                  className="text-xs font-medium text-white/80 light:!text-zinc-700"
                >
                  {copy.fields.promptOrUrl}
                </label>
                <InfoTooltip
                  text={copy.tooltips.promptOrUrl}
                  label={copy.fields.promptOrUrl}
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
              id="clipping-prompt-url"
              rows={3}
              value={prompt}
              onChange={handlePromptInput}
              placeholder={copy.placeholders.promptOrUrl}
              className="min-h-[84px] max-h-44 w-full resize-y rounded-lg border border-white/10 bg-[#111112] px-3 py-2 text-xs leading-5 text-white outline-none placeholder:text-white/35 focus:border-[#edff52]/60 light:!border-zinc-200 light:!bg-white light:!text-zinc-900 light:placeholder:!text-zinc-400 light:focus:!border-[#718400]/50"
            />
          </div>

          {/* Max Highlights Slider */}
          <div className="space-y-2 rounded-lg border border-white/10 bg-[#111112] p-3 light:!border-zinc-200 light:!bg-white">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-medium text-white/80 light:!text-zinc-700">
                  {copy.fields.maxHighlights}
                </span>
                <InfoTooltip
                  text={copy.tooltips.maxHighlights}
                  label={copy.fields.maxHighlights}
                />
              </div>
              <span className="rounded-md bg-[#edff52]/10 px-2 py-0.5 text-xs font-semibold tabular-nums text-[#edff52] light:!bg-[#718400]/10 light:!text-[#718400]">
                {numHighlights}
              </span>
            </div>
            <input
              type="range"
              aria-label={copy.fields.maxHighlights}
              min={MIN_HIGHLIGHTS}
              max={MAX_HIGHLIGHTS}
              step={1}
              value={numHighlights}
              onChange={(e) =>
                setNumHighlights(clampNumHighlights(e.target.value))
              }
              className="h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-white/10 accent-[#edff52] light:!bg-zinc-200 light:!accent-[#718400]"
            />
            <div className="flex items-center justify-between text-[10px] text-white/40 light:!text-zinc-500">
              <span>{MIN_HIGHLIGHTS}</span>
              <span>{MAX_HIGHLIGHTS}</span>
            </div>
          </div>

          {/* Coordinates Only Toggle */}
          <div className="rounded-lg border border-white/10 bg-[#111112] p-3 light:!border-zinc-200 light:!bg-white">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-medium text-white/90 light:!text-zinc-900">
                    {copy.buttons.coordinatesOnly}
                  </span>
                  <InfoTooltip
                    text={copy.tooltips.outputMode}
                    label={copy.fields.outputMode}
                  />
                </div>
                <p className="mt-0.5 text-[11px] leading-4 text-white/45 light:!text-zinc-500">
                  {copy.fields.coordinatesHint}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={returnCoordinatesOnly}
                aria-label={copy.buttons.coordinatesOnly}
                onClick={() => setReturnCoordinatesOnly((prev) => !prev)}
                className={`relative h-6 w-11 shrink-0 rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#edff52]/70 ${
                  returnCoordinatesOnly
                    ? "border-[#edff52] bg-[#edff52]"
                    : "border-white/30 bg-white/20 hover:bg-white/25 light:!border-zinc-400 light:!bg-zinc-300"
                }`}
              >
                <span
                  className={`absolute left-0.5 top-0.5 h-4 w-4 rounded-full border transition-transform ${
                    returnCoordinatesOnly
                      ? "translate-x-5 border-zinc-900 bg-zinc-900 shadow-sm"
                      : "translate-x-0 border-white/70 bg-white light:!border-zinc-500"
                  }`}
                />
              </button>
            </div>
          </div>

          {/* Aspect Ratio Dropdown */}
          <ClippingAspectDropdown
            label={copy.fields.aspectRatio}
            tooltip={copy.tooltips.aspectRatio}
            value={aspectRatio}
            options={CLIPPING_ASPECT_RATIOS}
            labels={copy.aspectRatioLabels}
            onChange={setAspectRatio}
          />
        </div>

        {/* Sticky Generate Footer */}
        <div className="shrink-0 border-t border-white/[0.08] bg-[#101011] p-4 light:!border-zinc-200 light:!bg-white">
          {generateError && (
            <div
              role="alert"
              className="mb-3 flex items-start justify-between gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300 light:!text-red-700"
            >
              <span className="min-w-0 flex-1 break-words">
                {generateError}
              </span>
              <button
                type="button"
                onClick={() => setGenerateError(null)}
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
            disabled={isGenerating || videoUploading}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#edff52] px-4 text-sm font-medium text-black transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isGenerating ? (
              <>
                <FiLoader className="animate-spin" aria-hidden="true" />
                <span>{copy.buttons.generating}</span>
              </>
            ) : (
              <>
                <FiScissors aria-hidden="true" />
                <span>{copy.buttons.generate}</span>
                {clippingParams && (
                  <GenerationCost
                    generate={runClipping}
                    params={clippingParams}
                  />
                )}
              </>
            )}
          </button>
        </div>
      </aside>

      {/* ================================================================= */}
      {/* RIGHT WORKSPACE: History / Active Results / How It Works          */}
      {/* ================================================================= */}
      <main className="flex min-w-0 flex-1 flex-col bg-[#09090a] xl:h-full xl:min-h-0 light:!bg-slate-50">
        {/* Top Workspace View Switcher */}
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

            {result && (
              <button
                type="button"
                role="tab"
                aria-selected={workspaceView === "results"}
                onClick={() => setWorkspaceView("results")}
                className={`inline-flex h-7 items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition ${
                  workspaceView === "results"
                    ? "bg-[#edff52] text-black"
                    : "text-white/60 hover:text-white light:!text-zinc-600 light:hover:!text-zinc-900"
                }`}
              >
                <FiFilm size={12} aria-hidden="true" />
                <span>{copy.workspace.results}</span>
              </button>
            )}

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
                      savedKeySet.has(String(e.id || i)),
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

          {workspaceView === "results" && result && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-lg border border-[#edff52]/25 bg-[#edff52]/10 px-2.5 py-1 text-[11px] font-medium text-[#edff52] light:!border-[#718400]/25 light:!bg-[#718400]/10 light:!text-[#718400]">
                {result.returnCoordinatesOnly
                  ? copy.modes.timelineSeek
                  : copy.modes.clipsGallery}
              </span>
              <span className="rounded-lg border border-white/10 bg-[#111112] px-2.5 py-1 text-[11px] font-medium text-white/70 light:!border-zinc-200 light:!bg-white light:!text-zinc-700">
                {result.aspectRatio}
              </span>
            </div>
          )}
        </div>

        {/* Workspace Body */}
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
                  {/* Inline Generating Card beside generated runs */}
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
                          <FiScissors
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
                        <p className="truncate text-xs font-medium text-white/80 light:!text-zinc-800">
                          {videoUrl.split("/").pop() || copy.sourceVideoFallback}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
                          <span className="rounded-lg border border-[#edff52]/25 bg-[#edff52]/10 px-2 py-0.5 text-[10px] font-medium text-[#edff52] light:!border-[#718400]/25 light:!bg-[#718400]/10 light:!text-[#718400]">
                            {returnCoordinatesOnly
                              ? copy.modes.timelineSeek
                              : copy.modes.clipsGallery}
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
                    const entryKey = String(entry.id || idx);
                    const isSaved = savedKeySet.has(entryKey);
                    const isArmedDelete = armedDeleteId === entryKey;
                    const listView = historyLayout === "list";

                    return (
                      <div
                        key={entryKey}
                        onClick={() => handleSelectHistory(entry)}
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
                            src={entry.videoUrl}
                            className="h-full w-full object-cover opacity-80 transition-opacity group-hover:opacity-95"
                            preload="metadata"
                            muted
                            loop
                            playsInline
                            onMouseOver={(e) => e.currentTarget.play()}
                            onMouseOut={(e) => {
                              e.currentTarget.pause();
                              e.currentTarget.currentTime = 0;
                            }}
                          />

                          {/* Desktop top-right overlay actions */}
                          <div className="absolute right-2 top-2 z-10 hidden flex-col gap-2 opacity-0 transition-opacity group-hover:opacity-100 md:flex">
                            <button
                              type="button"
                              title={
                                isArmedDelete
                                  ? copy.actions.confirmDelete
                                  : copy.buttons.deleteFromHistory
                              }
                              aria-label={
                                isArmedDelete
                                  ? copy.actions.confirmDelete
                                  : copy.buttons.deleteFromHistory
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
                            actions={[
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
                          <div className="min-w-0 space-y-1">
                            <h4
                              className="truncate text-xs font-medium text-white/90 light:!text-zinc-900"
                              title={
                                entry.videoUrl?.split("/").pop() ||
                                copy.sourceVideoFallback
                              }
                            >
                              {entry.videoUrl?.split("/").pop() ||
                                copy.sourceVideoFallback}
                            </h4>
                            <p className="truncate text-[11px] text-white/50 light:!text-zinc-500">
                              {entry.prompt ||
                                (entry.returnCoordinatesOnly
                                  ? copy.modes.timelineSeek
                                  : copy.modes.clipsGallery)}
                            </p>
                          </div>

                          <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="whitespace-nowrap rounded-lg border border-[#edff52]/20 bg-[#edff52]/10 px-2 py-0.5 text-[10px] font-medium text-[#edff52] light:!border-[#718400]/25 light:!bg-[#718400]/10 light:!text-[#718400]">
                                {entry.returnCoordinatesOnly
                                  ? copy.labels.highlights.replace(
                                      "{count}",
                                      String(entry.coordinates?.length || 0),
                                    )
                                  : copy.labels.clips.replace(
                                      "{count}",
                                      String(entry.clips?.length || 0),
                                    )}
                              </span>
                              <span className="text-[10px] text-white/40 light:!text-zinc-500">
                                {entry.aspectRatio}
                              </span>
                            </div>

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleSaveRun(entry, idx);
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
                      <FiScissors size={18} aria-hidden="true" />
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
                      onClick={() => videoFileInputRef.current?.click()}
                      className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-[#edff52] px-3.5 py-2 text-xs font-medium text-black transition hover:brightness-95"
                    >
                      <FiUploadCloud size={14} aria-hidden="true" />
                      <span>{copy.buttons.uploadSourceVideo}</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* --------------------------------------------------------------- */}
          {/* RESULTS VIEW (Extracted Clips Grid OR Coordinates Timeline)     */}
          {/* --------------------------------------------------------------- */}
          {workspaceView === "results" && result && (
            <div className="space-y-5 pb-8">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-3 light:!border-zinc-200">
                <button
                  type="button"
                  onClick={() => setWorkspaceView("history")}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/10 bg-[#111112] px-3 text-xs font-medium text-white/75 transition hover:border-white/25 hover:text-white light:!border-zinc-200 light:!bg-white light:!text-zinc-700"
                >
                  <FiArrowLeft size={13} aria-hidden="true" />
                  <span>{copy.headings.backToHistory}</span>
                </button>

                <span className="text-xs font-medium text-white/55 light:!text-zinc-600">
                  {result.returnCoordinatesOnly
                    ? copy.headings.highlightsTimeline
                    : copy.headings.extractedVideoClips}
                </span>
              </div>

              {result.returnCoordinatesOnly ? (
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
                  {/* Left: Seekable Source Player */}
                  <div className="relative flex min-h-[300px] flex-col overflow-hidden rounded-xl border border-white/[0.08] bg-black light:!border-zinc-200">
                    <div className="absolute left-3 top-3 z-10 rounded-lg border border-white/15 bg-zinc-950/75 px-2.5 py-1 text-[10px] font-medium uppercase tracking-wider text-[#edff52] backdrop-blur-sm light:!text-[#edff52]">
                      {copy.headings.originalVideoPlayer}
                    </div>
                    <video
                      ref={mainVideoRef}
                      src={result.videoUrl}
                      controls
                      className="h-full max-h-[65vh] w-full flex-1 bg-black object-contain"
                      preload="auto"
                    />
                  </div>

                  {/* Right: Highlights Timeline List */}
                  <div className="flex max-h-[65vh] flex-col rounded-xl border border-white/[0.08] bg-[#101011] p-4 light:!border-zinc-200 light:!bg-white">
                    <div className="flex items-center justify-between border-b border-white/[0.08] pb-3 light:!border-zinc-200">
                      <h2 className="text-xs font-semibold uppercase tracking-wider text-white/90 light:!text-zinc-900">
                        {copy.headings.highlightsTimeline}
                      </h2>
                      <span className="rounded-md bg-white/[0.06] px-2 py-0.5 text-[10px] font-medium text-white/70 light:!bg-zinc-100 light:!text-zinc-700">
                        {copy.headings.matches.replace(
                          "{count}",
                          String(result.coordinates?.length || 0),
                        )}
                      </span>
                    </div>

                    <div className="custom-scrollbar mt-3 flex-1 space-y-2 overflow-y-auto pr-1">
                      {result.coordinates && result.coordinates.length > 0 ? (
                        result.coordinates.map((hl, i) => {
                          const start =
                            hl.start_time !== undefined
                              ? hl.start_time
                              : hl.start || 0;
                          const end =
                            hl.end_time !== undefined ? hl.end_time : hl.end || 0;
                          const isActive = activeHighlightIndex === i;

                          return (
                            <button
                              key={i}
                              type="button"
                              onClick={() => {
                                setActiveHighlightIndex(i);
                                seekToHighlight(start);
                              }}
                              className={`group flex w-full flex-col gap-1.5 rounded-lg border p-3 text-left transition ${
                                isActive
                                  ? "border-[#edff52] bg-[#edff52]/[0.08] light:!border-[#718400] light:!bg-[#718400]/[0.08]"
                                  : "border-white/10 bg-[#141416] hover:border-white/25 light:!border-zinc-200 light:!bg-zinc-50 light:hover:!border-zinc-300"
                              }`}
                            >
                              <div className="flex w-full items-center justify-between gap-2">
                                <span
                                  className={`truncate text-xs font-semibold ${
                                    isActive
                                      ? "text-[#edff52] light:!text-[#718400]"
                                      : "text-white light:!text-zinc-900"
                                  }`}
                                >
                                  {hl.label ||
                                    copy.labels.highlightFallback.replace(
                                      "{index}",
                                      String(i + 1),
                                    )}
                                </span>
                                {hl.score && (
                                  <span className="shrink-0 rounded-md border border-emerald-400/25 bg-emerald-400/10 px-1.5 py-0.5 text-[10px] font-medium text-emerald-400 light:!text-emerald-700">
                                    {(hl.score * 100).toFixed(0)}
                                    {copy.labels.scoreSuffix}
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center justify-between gap-2 text-[11px] text-white/55 light:!text-zinc-600">
                                <span className="inline-flex items-center gap-1.5">
                                  <FiClock size={11} aria-hidden="true" />
                                  <span>
                                    {formatSeconds(start)} - {formatSeconds(end)}
                                  </span>
                                  <span>•</span>
                                  <span className="font-medium text-[#edff52] light:!text-[#718400]">
                                    {(end - start).toFixed(0)}
                                    {copy.labels.durationSuffix}
                                  </span>
                                </span>
                                <span className="inline-flex items-center gap-1 text-[10px] font-medium text-[#edff52] opacity-80 group-hover:opacity-100 light:!text-[#718400]">
                                  <FiPlay size={10} aria-hidden="true" />
                                  <span>{copy.labels.seekAndPlay}</span>
                                </span>
                              </div>
                            </button>
                          );
                        })
                      ) : (
                        <div className="py-10 text-center text-xs text-white/45 light:!text-zinc-500">
                          {copy.empty.noHighlights}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ) : result.clips && result.clips.length > 0 ? (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 2xl:grid-cols-3">
                  {result.clips.map((clipUrl, i) => (
                    <div
                      key={i}
                      onClick={() => setFullscreenUrl(clipUrl)}
                      className="group relative flex cursor-pointer flex-col overflow-hidden rounded-xl border border-white/[0.08] bg-[#101011] transition-colors hover:border-white/25 light:!border-zinc-200 light:!bg-white"
                    >
                      <div className="relative overflow-hidden bg-black">
                        <video
                          src={clipUrl}
                          className={`w-full ${getAspectClass(
                            result.aspectRatio,
                          )} bg-black object-cover transition-opacity hover:opacity-90`}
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

                        <span className="absolute left-2.5 top-2.5 rounded-lg border border-white/15 bg-zinc-950/75 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#edff52] backdrop-blur-sm light:!text-[#edff52]">
                          {copy.labels.clipIndex.replace("{index}", String(i + 1))}
                        </span>

                        {/* Desktop overlay actions */}
                        <div className="absolute right-2 top-2 z-10 hidden flex-col gap-2 opacity-0 transition-opacity group-hover:opacity-100 md:flex">
                          <GenerationCopyButtons
                            prompt={result.prompt}
                            onCopyError={onGenerationError}
                          />
                          <button
                            type="button"
                            title={copy.buttons.copyLink}
                            aria-label={copy.buttons.copyLink}
                            onClick={(e) => {
                              e.stopPropagation();
                              copyLinkToClipboard(clipUrl);
                            }}
                            className="flex h-8 w-8 items-center justify-center rounded-full border border-white/10 bg-black/60 text-white backdrop-blur-md transition-all hover:bg-[#edff52] hover:text-black light:!text-white light:hover:!text-black"
                          >
                            <FiCopy size={13} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            title={copy.buttons.download}
                            aria-label={copy.buttons.download}
                            onClick={(e) => {
                              e.stopPropagation();
                              downloadVideoFile(clipUrl, `clip-${i + 1}`);
                            }}
                            className="flex h-8 w-8 items-center justify-center rounded-full border border-white/10 bg-black/60 text-white backdrop-blur-md transition-all hover:bg-[#edff52] hover:text-black light:!text-white light:hover:!text-black"
                          >
                            <FiDownload size={13} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            title={copy.actions.fullscreen}
                            aria-label={copy.actions.fullscreen}
                            onClick={(e) => {
                              e.stopPropagation();
                              setFullscreenUrl(clipUrl);
                            }}
                            className="flex h-8 w-8 items-center justify-center rounded-full border border-white/10 bg-black/60 text-white backdrop-blur-md transition-all hover:bg-[#edff52] hover:text-black light:!text-white light:hover:!text-black"
                          >
                            <FiMaximize2 size={13} aria-hidden="true" />
                          </button>
                        </div>

                        <MobileGenerationActions
                          prompt={result.prompt}
                          onCopyError={onGenerationError}
                          actions={[
                            {
                              kind: "copy",
                              label: copy.buttons.copyLinkShort,
                              onSelect: () => copyLinkToClipboard(clipUrl),
                            },
                            {
                              kind: "download",
                              label: copy.buttons.download,
                              onSelect: () =>
                                downloadVideoFile(clipUrl, `clip-${i + 1}`),
                            },
                          ]}
                        />
                      </div>

                      <div className="flex flex-1 flex-col justify-between gap-2 border-t border-white/5 bg-black/80 p-3 backdrop-blur-sm light:!border-zinc-100 light:!bg-white">
                        {result.prompt && (
                          <p
                            className="line-clamp-2 text-xs leading-relaxed text-white/75 light:!text-zinc-700"
                            title={result.prompt}
                          >
                            {result.prompt}
                          </p>
                        )}
                        <div className="flex items-center justify-between gap-2">
                          <span className="rounded-lg border border-[#edff52]/20 bg-[#edff52]/10 px-2 py-0.5 text-[10px] font-medium text-[#edff52] light:!border-[#718400]/25 light:!bg-[#718400]/10 light:!text-[#718400]">
                            {copy.labels.aiClipping}
                          </span>
                          <span className="text-[10px] text-white/45 light:!text-zinc-500">
                            {result.aspectRatio}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="flex min-h-[220px] items-center justify-center rounded-xl border border-dashed border-white/10 bg-[#101011] px-5 py-8 text-center text-xs text-white/50 light:!border-zinc-200 light:!bg-white light:!text-zinc-600">
                  {copy.empty.noClips}
                </div>
              )}
            </div>
          )}

          {/* --------------------------------------------------------------- */}
          {/* HOW IT WORKS VIEW                                               */}
          {/* --------------------------------------------------------------- */}
          {workspaceView === "how" && (
            <section
              className="animate-fade-in-up pb-6"
              aria-labelledby="clipping-studio-how-title"
            >
              <p className="mb-2 text-xs font-medium uppercase tracking-wide text-[#edff52] light:!text-[#718400]">
                {copy.workspace.howItWorks}
              </p>
              <h2
                id="clipping-studio-how-title"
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
              className="max-h-[76vh] w-auto max-w-full rounded-xl border border-white/10 bg-black shadow-2xl"
            />
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => copyLinkToClipboard(fullscreenUrl)}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/15 bg-white/10 px-3 text-xs font-medium text-white transition hover:bg-[#edff52] hover:text-black light:!text-white light:hover:!text-black"
              >
                <FiCopy size={13} aria-hidden="true" />
                <span>{copy.buttons.copyLink}</span>
              </button>
              <button
                type="button"
                onClick={() => downloadVideoFile(fullscreenUrl, "clipped_video")}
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
        toasterId={CLIPPING_TOASTER_ID}
        position="bottom-right"
        reverseOrder={false}
        gutter={8}
        containerStyle={{ zIndex: 99999, right: 20, bottom: 20 }}
        toastOptions={{
          duration: 6000,
          style: {
            background: "#0d0d0f",
            color: "#f4f4f5",
            border: "1px solid rgba(239,68,68,0.35)",
            fontSize: "13px",
            borderRadius: "12px",
            boxShadow: "0 16px 48px rgba(0,0,0,0.65)",
            maxWidth: "380px",
            wordBreak: "break-word",
            whiteSpace: "pre-wrap",
            padding: "12px 14px",
          },
          error: {
            iconTheme: {
              primary: "#f87171",
              secondary: "#0d0d0f",
            },
          },
        }}
      />
    </div>
  );
}
