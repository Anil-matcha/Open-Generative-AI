"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import toast, { Toaster } from "react-hot-toast";
import {
  FiArrowDown,
  FiBookmark,
  FiCheck,
  FiChevronDown,
  FiChevronLeft,
  FiChevronRight,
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
  FiUser,
  FiVideo,
  FiX,
} from "react-icons/fi";
import { generateMarketingStudioAd, uploadFile } from "../muapi.js";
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
  MARKETING_ASPECT_RATIOS,
  MARKETING_AVATARS,
  MARKETING_FORMATS,
  MARKETING_RESOLUTIONS,
  MAX_ADDITIONAL_IMAGES,
  MAX_DURATION_SECONDS,
  MAX_IMAGE_SIZE_BYTES,
  MIN_DURATION_SECONDS,
  buildMarketingPayload,
  clampMarketingDuration,
  normalizeMarketingAspectRatio,
  normalizeMarketingResolution,
  validateMarketingInputs,
} from "../utils/marketingConfig.js";
import en from "../messages/en/marketingStudio.json";
import zh from "../messages/zh/marketingStudio.json";
import cs from "../messages/cs/marketingStudio.json";
import { resolveCopy } from "../i18nUtils";

const MARKETING_TOASTER_ID = "marketing-studio";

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
// Main Marketing Studio Component
// ---------------------------------------------------------------------------
export default function MarketingStudio({
  apiKey,
  droppedFiles,
  onFilesHandled,
  onGenerationStart,
  onGenerationEnd,
  onGenerationComplete,
  onGenerationError,
  onNavigateTab,
  historyItems,
  locale = "en",
}) {
  const copy = useMemo(() => resolveCopy(en, { zh, cs }[locale], locale), [locale]);
  const LEGACY_PERSIST_KEY = "hg_marketing_studio_persistent";
  const PERSIST_KEY = scopedPersistKey(LEGACY_PERSIST_KEY, apiKey);
  const SAVED_PERSIST_KEY = scopedPersistKey("hg_marketing_saved_v1", apiKey);

  useEffect(() => {
    migrateLegacyPersistKey(LEGACY_PERSIST_KEY, PERSIST_KEY);
  }, [PERSIST_KEY]);

  // ── Params & Media State ─────────────────────────────────────────────────
  const [prompt, setPrompt] = useState("");
  const [selectedFormatName, setSelectedFormatName] = useState(
    MARKETING_FORMATS[0].name,
  );
  const [selectedFormatUrl, setSelectedFormatUrl] = useState(
    MARKETING_FORMATS[0].url,
  );
  const [ratio, setRatio] = useState("9:16");
  const [res, setRes] = useState("1080p");
  const [duration, setDuration] = useState(DEFAULT_DURATION_SECONDS);

  const [productImage, setProductImage] = useState("");
  const [avatarImage, setAvatarImage] = useState("");
  const [additionalImages, setAdditionalImages] = useState([]);

  const [isProductUploading, setIsProductUploading] = useState(false);
  const [productProgress, setProductProgress] = useState(0);
  const [isAvatarUploading, setIsAvatarUploading] = useState(false);
  const [avatarProgress, setAvatarProgress] = useState(0);
  const [isRefUploading, setIsRefUploading] = useState(false);
  const [refProgress, setRefProgress] = useState(0);

  const [isProductDragging, setIsProductDragging] = useState(false);
  const [isAvatarDragging, setIsAvatarDragging] = useState(false);
  const [isRefsDragging, setIsRefsDragging] = useState(false);
  const productDragCounterRef = useRef(0);
  const avatarDragCounterRef = useRef(0);
  const refsDragCounterRef = useRef(0);

  const productInputRef = useRef(null);
  const avatarInputRef = useRef(null);
  const refsInputRef = useRef(null);
  const textareaRef = useRef(null);
  const avatarPickerRef = useRef(null);

  const {
    images: libraryImages,
    recordMedia,
    deleteMedia,
  } = useUploadedMediaLibrary(apiKey);

  // ── History / Saved / UI State ───────────────────────────────────────────
  const [localHistory, setLocalHistory] = useState([]);
  const history = historyItems ?? localHistory;
  const [savedKeys, setSavedKeys] = useState([]);
  const [workspaceView, setWorkspaceView] = useState("history");
  const [historyFilter, setHistoryFilter] = useState("all");
  const [historyLayout, setHistoryLayout] = useState("grid");
  const [historyQuery, setHistoryQuery] = useState("");

  const [formatPickerOpen, setFormatPickerOpen] = useState(false);
  const [avatarPickerOpen, setAvatarPickerOpen] = useState(false);

  const [isGenerating, setIsGenerating] = useState(false);
  const [elapsedTime, setElapsedTime] = useState(0);
  const timerRef = useRef(null);
  const [validationError, setValidationError] = useState(null);
  const [armedDeleteId, setArmedDeleteId] = useState(null);
  const [fullscreenUrl, setFullscreenUrl] = useState(null);
  const [previewAvatar, setPreviewAvatar] = useState(null);
  const [slideDirection, setSlideDirection] = useState("next");

  const hydratedKeyRef = useRef(null);

  // ── Persistence (scoped per API key, guarded before save) ────────────────
  useEffect(() => {
    hydratedKeyRef.current = null;
    try {
      const raw = localStorage.getItem(PERSIST_KEY);
      if (raw) {
        const data = JSON.parse(raw);
        setPrompt(typeof data.prompt === "string" ? data.prompt : "");
        const loadedParams = data.params || {};
        setRatio(normalizeMarketingAspectRatio(loadedParams.ratio));
        setRes(normalizeMarketingResolution(loadedParams.res));
        setDuration(clampMarketingDuration(loadedParams.duration));

        const matchedFormat =
          MARKETING_FORMATS.find(
            (f) =>
              f.name === loadedParams.format || f.url === loadedParams.videoUrl,
          ) || MARKETING_FORMATS[0];
        setSelectedFormatName(matchedFormat.name);
        setSelectedFormatUrl(matchedFormat.url);

        setProductImage(
          typeof data.productImage === "string" ? data.productImage : "",
        );
        setAvatarImage(
          typeof data.avatarImage === "string" ? data.avatarImage : "",
        );
        setAdditionalImages(
          Array.isArray(data.additionalImages)
            ? data.additionalImages.filter(Boolean).slice(0, MAX_ADDITIONAL_IMAGES)
            : [],
        );
        const restored = Array.isArray(data.localHistory)
          ? data.localHistory
          : Array.isArray(data.history)
            ? data.history
            : [];
        setLocalHistory(restored);
      } else {
        setPrompt("");
        setRatio("9:16");
        setRes("1080p");
        setDuration(DEFAULT_DURATION_SECONDS);
        setSelectedFormatName(MARKETING_FORMATS[0].name);
        setSelectedFormatUrl(MARKETING_FORMATS[0].url);
        setProductImage("");
        setAvatarImage("");
        setAdditionalImages([]);
        setLocalHistory([]);
      }
    } catch {
      // Ignore corrupt storage entries.
    }

    try {
      const rawSaved = localStorage.getItem(SAVED_PERSIST_KEY);
      const parsed = rawSaved ? JSON.parse(rawSaved) : [];
      setSavedKeys(Array.isArray(parsed) ? parsed : []);
    } catch {
      setSavedKeys([]);
    }

    hydratedKeyRef.current = PERSIST_KEY;
  }, [PERSIST_KEY, SAVED_PERSIST_KEY]);

  useEffect(() => {
    if (hydratedKeyRef.current !== PERSIST_KEY) return undefined;
    const timer = setTimeout(() => {
      try {
        localStorage.setItem(
          PERSIST_KEY,
          JSON.stringify({
            prompt,
            params: {
              ratio,
              res,
              duration,
              format: selectedFormatName,
              videoUrl: selectedFormatUrl,
            },
            productImage,
            avatarImage,
            additionalImages,
            localHistory,
          }),
        );
      } catch {
        // Ignore storage quota errors.
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [
    PERSIST_KEY,
    prompt,
    ratio,
    res,
    duration,
    selectedFormatName,
    selectedFormatUrl,
    productImage,
    avatarImage,
    additionalImages,
    localHistory,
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

  // Close popovers & modals on Escape / outside click
  useEffect(() => {
    if (!formatPickerOpen && !avatarPickerOpen) return undefined;
    const handleOutside = (e) => {
      if (
        avatarPickerOpen &&
        avatarPickerRef.current &&
        !avatarPickerRef.current.contains(e.target)
      ) {
        setAvatarPickerOpen(false);
      }
    };
    const handleEscape = (e) => {
      if (e.key === "Escape") {
        setFormatPickerOpen(false);
        setAvatarPickerOpen(false);
      }
    };
    window.addEventListener("pointerdown", handleOutside);
    window.addEventListener("keydown", handleEscape);
    return () => {
      window.removeEventListener("pointerdown", handleOutside);
      window.removeEventListener("keydown", handleEscape);
    };
  }, [formatPickerOpen, avatarPickerOpen]);

  useEffect(() => {
    if (!fullscreenUrl && !previewAvatar) return undefined;
    const handleEscape = (e) => {
      if (e.key === "Escape") {
        setFullscreenUrl(null);
        setPreviewAvatar(null);
      }
    };
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [fullscreenUrl, previewAvatar]);

  // Clear inline validation banner once required inputs are provided
  useEffect(() => {
    if (validationError) setValidationError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prompt, productImage]);

  // ── Upload Handlers ──────────────────────────────────────────────────────
  const validateImageFile = useCallback(
    (file) => {
      if (!file) return false;
      if (file.type && !file.type.startsWith("image/")) {
        toast.error(copy.errors.invalidImageType, {
          toasterId: MARKETING_TOASTER_ID,
        });
        return false;
      }
      if (file.size > MAX_IMAGE_SIZE_BYTES) {
        toast.error(copy.errors.imageTooLarge, {
          toasterId: MARKETING_TOASTER_ID,
        });
        return false;
      }
      return true;
    },
    [copy.errors.imageTooLarge, copy.errors.invalidImageType],
  );

  const handleUploadSingle = useCallback(
    async (file, target) => {
      if (!validateImageFile(file)) return;
      const setUploading =
        target === "product" ? setIsProductUploading : setIsAvatarUploading;
      const setProgress =
        target === "product" ? setProductProgress : setAvatarProgress;

      setUploading(true);
      setProgress(0);
      try {
        const url = await uploadFile(apiKey, file, (pct) => setProgress(pct));
        if (target === "product") {
          setProductImage(url);
        } else {
          setAvatarImage(url);
        }
        recordMedia("images", {
          url,
          name:
            file.name ||
            (target === "product"
              ? copy.defaults.selectedProduct
              : copy.defaults.selectedAvatar),
        });
      } catch (err) {
        toast.error(formatErrorMessage(err) || copy.errors.uploadFailed, {
          toasterId: MARKETING_TOASTER_ID,
        });
      } finally {
        setUploading(false);
        setProgress(0);
      }
    },
    [
      apiKey,
      copy.defaults.selectedAvatar,
      copy.defaults.selectedProduct,
      copy.errors.uploadFailed,
      recordMedia,
      validateImageFile,
    ],
  );

  const handleAddReferences = useCallback(
    async (fileList) => {
      const files = Array.from(fileList || []).filter(Boolean);
      if (files.length === 0) return;

      const available = MAX_ADDITIONAL_IMAGES - additionalImages.length;
      if (available <= 0) {
        toast.error(
          copy.errors.maxReferencesExceeded.replace(
            "{max}",
            String(MAX_ADDITIONAL_IMAGES),
          ),
          { toasterId: MARKETING_TOASTER_ID },
        );
        return;
      }

      const validFiles = files.filter(validateImageFile);
      const selectedFiles = validFiles.slice(0, available);
      if (validFiles.length > available) {
        toast.error(
          copy.errors.maxReferencesExceeded.replace(
            "{max}",
            String(MAX_ADDITIONAL_IMAGES),
          ),
          { toasterId: MARKETING_TOASTER_ID },
        );
      }
      if (selectedFiles.length === 0) return;

      setIsRefUploading(true);
      setRefProgress(0);
      try {
        for (const file of selectedFiles) {
          const url = await uploadFile(apiKey, file, (pct) =>
            setRefProgress(pct),
          );
          setAdditionalImages((prev) => {
            if (prev.includes(url) || prev.length >= MAX_ADDITIONAL_IMAGES) {
              return prev;
            }
            return [...prev, url];
          });
          recordMedia("images", {
            url,
            name: file.name || copy.defaults.selectedReference,
          });
        }
      } catch (err) {
        toast.error(formatErrorMessage(err) || copy.errors.uploadFailed, {
          toasterId: MARKETING_TOASTER_ID,
        });
      } finally {
        setIsRefUploading(false);
        setRefProgress(0);
      }
    },
    [
      additionalImages.length,
      apiKey,
      copy.defaults.selectedReference,
      copy.errors.maxReferencesExceeded,
      copy.errors.uploadFailed,
      recordMedia,
      validateImageFile,
    ],
  );

  // Consume files dropped via StandaloneShell
  useEffect(() => {
    if (!droppedFiles || droppedFiles.length === 0) return;
    const files = Array.from(droppedFiles).filter(
      (f) => !f.type || f.type.startsWith("image/"),
    );
    if (files.length === 0) {
      onFilesHandled?.();
      return;
    }

    (async () => {
      let remaining = files;
      if (!productImage && remaining[0]) {
        await handleUploadSingle(remaining[0], "product");
        remaining = remaining.slice(1);
      }
      if (remaining.length > 0) {
        await handleAddReferences(remaining);
      }
      onFilesHandled?.();
    })();
  }, [
    droppedFiles,
    handleAddReferences,
    handleUploadSingle,
    onFilesHandled,
    productImage,
  ]);

  // ── Ad Payload & Generation ──────────────────────────────────────────────
  const costParams = useMemo(
    () =>
      buildMarketingPayload({
        prompt,
        ratio,
        res,
        duration,
        productImage,
        avatarImage,
        additionalImages,
        videoUrl: selectedFormatUrl,
      }),
    [
      additionalImages,
      avatarImage,
      duration,
      productImage,
      prompt,
      ratio,
      res,
      selectedFormatUrl,
    ],
  );

  const handleGenerate = async () => {
    if (isGenerating) return;
    const check = validateMarketingInputs({ prompt, productImage });
    if (!check.valid) {
      const msg = copy.errors[check.errorKey] || copy.errors.missingScript;
      setValidationError(msg);
      toast.error(msg, { toasterId: MARKETING_TOASTER_ID });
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
      const payload = buildMarketingPayload({
        prompt,
        ratio,
        res,
        duration,
        productImage,
        avatarImage,
        additionalImages,
        videoUrl: selectedFormatUrl,
      });

      const result = await generateMarketingStudioAd(apiKey, payload);

      if (result?.url) {
        const entry = {
          id: result.request_id || Date.now(),
          requestId: result.request_id || "",
          url: result.url,
          prompt: payload.prompt,
          format: selectedFormatName,
          videoUrl: selectedFormatUrl,
          ratio: payload.aspect_ratio,
          res: payload.resolution,
          duration: payload.duration,
          productImage,
          avatarImage,
          additionalImages,
          timestamp: new Date().toISOString(),
        };
        if (!historyItems) {
          setLocalHistory((prev) => [entry, ...prev].slice(0, 40));
        }
        onGenerationComplete?.({ url: result.url, type: "video" });
      }
    } catch (err) {
      const message =
        formatErrorMessage(err) || copy.errors.generationFailed;
      toast.error(message, { toasterId: MARKETING_TOASTER_ID });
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
      if (entry.prompt) setPrompt(entry.prompt);
      if (entry.format || entry.videoUrl) {
        const match = MARKETING_FORMATS.find(
          (f) => f.name === entry.format || f.url === entry.videoUrl,
        );
        if (match) {
          setSelectedFormatName(match.name);
          setSelectedFormatUrl(match.url);
        }
      }
      if (entry.ratio) setRatio(normalizeMarketingAspectRatio(entry.ratio));
      if (entry.res) setRes(normalizeMarketingResolution(entry.res));
      if (entry.duration) setDuration(clampMarketingDuration(entry.duration));
      if (entry.productImage) setProductImage(entry.productImage);
      if (entry.avatarImage !== undefined) setAvatarImage(entry.avatarImage);
      if (Array.isArray(entry.additionalImages)) {
        setAdditionalImages(entry.additionalImages.slice(0, MAX_ADDITIONAL_IMAGES));
      }
      setTimeout(() => textareaRef.current?.focus(), 50);
      toast.success(copy.card.reusedToast, {
        toasterId: MARKETING_TOASTER_ID,
      });
    },
    [copy.card.reusedToast],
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
      setLocalHistory((prev) =>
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

  // ── Derived Views & Options ──────────────────────────────────────────────
  const activeFormat = useMemo(
    () =>
      MARKETING_FORMATS.find(
        (f) => f.name === selectedFormatName || f.url === selectedFormatUrl,
      ) || MARKETING_FORMATS[0],
    [selectedFormatName, selectedFormatUrl],
  );

  const selectedAvatarPreset = useMemo(
    () => MARKETING_AVATARS.find((a) => a.url === avatarImage) || null,
    [avatarImage],
  );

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
        return [entry.prompt, entry.format, entry.ratio, entry.res]
          .filter(Boolean)
          .some((field) => String(field).toLowerCase().includes(q));
      });
  }, [history, historyFilter, historyQuery, savedKeySet]);

  const ratioOptions = useMemo(
    () =>
      MARKETING_ASPECT_RATIOS.map((val) => ({
        value: val,
        label: val,
      })),
    [],
  );

  const resOptions = useMemo(
    () =>
      MARKETING_RESOLUTIONS.map((val) => ({
        value: val,
        label: val.toUpperCase(),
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
    { id: "vibe-motion", label: copy.tabs?.vibeMotion || "Vibe Motion" },
    {
      id: "marketing",
      label: copy.tabs?.marketing || "Marketing",
      active: true,
    },
    { id: "body-swap", label: copy.tabs?.bodySwap || "Body Swap" },
  ];

  const renderInlineProgressCard = (isList) => (
    <article
      className={`overflow-hidden rounded-xl border border-[#edff52]/35 bg-[#101011] light:!border-[#718400]/35 light:!bg-white ${
        isList ? "flex flex-col sm:flex-row" : "flex flex-col"
      }`}
    >
      <div
        className={`relative flex items-center justify-center bg-black/50 light:!bg-zinc-100 ${
          isList ? "aspect-video w-full sm:w-56 shrink-0" : "aspect-video w-full"
        }`}
      >
        <div className="flex flex-col items-center gap-2 text-center px-3">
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
            {activeFormat.name}
          </span>
          <span className="text-white/45 light:!text-zinc-500">
            {res.toUpperCase()} · {ratio} · {duration}s
          </span>
        </div>
      </div>
    </article>
  );

  return (
    <div className="video-studio-workspace relative flex h-full min-h-0 w-full flex-col overflow-x-hidden overflow-y-auto custom-scrollbar bg-[#09090a] text-white xl:flex-row xl:overflow-hidden light:!bg-slate-50 light:!text-zinc-900">
      {/* ================================================================= */}
      {/* LEFT SIDEBAR: Marketing Ad Creator                                */}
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
          {/* Ad Format Selector Card */}
          <section className="space-y-2" aria-label={copy.labels.format}>
            <div className="flex items-center gap-1.5">
              <h3 className="text-xs font-medium text-white/55 light:!text-zinc-600">
                {copy.labels.format}
              </h3>
              <InfoTooltip
                text={copy.tooltips.format}
                label={copy.labels.format}
              />
            </div>

            <div className="rounded-lg border border-white/[0.08] bg-[#0d0d0e] p-2 light:!border-zinc-200 light:!bg-zinc-50">
              <button
                type="button"
                aria-haspopup="dialog"
                aria-expanded={formatPickerOpen}
                onClick={() => setFormatPickerOpen((prev) => !prev)}
                className={`group/model relative block h-[136px] w-full overflow-hidden rounded-lg border text-left transition-colors ${
                  formatPickerOpen
                    ? "border-[#edff52]/50 light:!border-[#718400]/45"
                    : "border-white/10 hover:border-white/25 light:!border-zinc-200 light:hover:!border-zinc-300"
                }`}
              >
                <video
                  src={activeFormat.url}
                  muted
                  loop
                  playsInline
                  preload="metadata"
                  onMouseOver={(e) => e.currentTarget.play()?.catch(() => {})}
                  onMouseOut={(e) => {
                    e.currentTarget.pause();
                    e.currentTarget.currentTime = 0;
                  }}
                  className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover/model:scale-[1.03]"
                />
                <span className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-black/10" />
                <span className="video-model-card-overlay absolute left-3 top-3 rounded border border-white/15 bg-black/45 px-2 py-1 text-[10px] text-white/80 backdrop-blur-sm">
                  {copy.labels.providerName}
                </span>
                <span className="video-model-card-overlay absolute right-3 top-3 inline-flex items-center gap-1.5 rounded-lg bg-black/60 px-2.5 py-1.5 text-[11px] font-medium text-white backdrop-blur-sm">
                  {copy.labels.change}
                  <FiArrowDown className="-rotate-90" aria-hidden="true" />
                </span>
                <span className="video-model-card-overlay absolute inset-x-3 bottom-3 truncate text-left text-sm font-medium text-white">
                  {activeFormat.name}
                </span>
              </button>
            </div>
          </section>

          {/* Ad Script Prompt (Required) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <label
                  htmlFor="marketing-ad-script"
                  className="text-xs font-medium text-white/80 light:!text-zinc-700"
                >
                  {copy.labels.script}
                  <span className="ml-0.5 text-[#edff52] light:!text-[#718400]">
                    *
                  </span>
                </label>
                <InfoTooltip
                  text={copy.tooltips.script}
                  label={copy.labels.script}
                />
              </div>
              <span className="text-[10px] text-white/35 light:!text-zinc-500">
                {copy.labels.shortcutHint}
              </span>
            </div>

            <textarea
              id="marketing-ad-script"
              ref={textareaRef}
              rows={4}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                  e.preventDefault();
                  handleGenerate();
                }
              }}
              placeholder={copy.prompt.placeholder}
              className={`w-full resize-y rounded-lg border px-3 py-2.5 text-xs leading-relaxed text-white outline-none placeholder:text-white/30 transition light:!text-zinc-900 light:placeholder:!text-zinc-400 ${
                validationError && !prompt.trim()
                  ? "border-red-400/70 bg-red-500/[0.06] light:!border-red-500 light:!bg-red-50"
                  : "border-white/10 bg-[#111112] focus:border-[#edff52]/60 light:!border-zinc-200 light:!bg-white light:focus:!border-[#718400]"
              }`}
            />
          </div>

          {/* Product Image Upload (Required @image1) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-medium text-white/80 light:!text-zinc-700">
                  {copy.labels.productImage}
                  <span className="ml-0.5 text-[#edff52] light:!text-[#718400]">
                    *
                  </span>
                </span>
                <InfoTooltip
                  text={copy.tooltips.productImage}
                  label={copy.labels.productImage}
                />
              </div>
              <span className="shrink-0 text-[11px] text-white/45 light:!text-zinc-500">
                {productImage ? "1/1" : "0/1"}
              </span>
            </div>

            <input
              ref={productInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) handleUploadSingle(file, "product");
              }}
            />

            <div
              onDragEnter={(e) => {
                e.preventDefault();
                e.stopPropagation();
                productDragCounterRef.current += 1;
                if (e.dataTransfer?.items?.length) setIsProductDragging(true);
              }}
              onDragLeave={(e) => {
                e.preventDefault();
                e.stopPropagation();
                productDragCounterRef.current -= 1;
                if (productDragCounterRef.current <= 0) {
                  productDragCounterRef.current = 0;
                  setIsProductDragging(false);
                }
              }}
              onDragOver={(e) => {
                e.preventDefault();
                e.stopPropagation();
              }}
              onDrop={(e) => {
                e.preventDefault();
                e.stopPropagation();
                productDragCounterRef.current = 0;
                setIsProductDragging(false);
                const file = e.dataTransfer?.files?.[0];
                if (file) handleUploadSingle(file, "product");
              }}
              className={`rounded-lg border p-2.5 transition ${
                isProductDragging
                  ? "border-[#edff52] bg-[#edff52]/10 light:!border-[#718400] light:!bg-[#718400]/10"
                  : validationError && !productImage
                    ? "border-dashed border-red-400/70 bg-red-500/[0.06] light:!border-red-500 light:!bg-red-50"
                    : productImage
                      ? "border-white/10 bg-[#0d0d0e] light:!border-zinc-200 light:!bg-zinc-50"
                      : "border-dashed border-white/15 bg-[#111112] light:!border-zinc-300 light:!bg-zinc-50"
              }`}
            >
              {!productImage ? (
                <button
                  type="button"
                  onClick={() =>
                    !isProductUploading && productInputRef.current?.click()
                  }
                  className="flex min-h-[72px] w-full flex-col items-center justify-center gap-1.5 text-center"
                >
                  {isProductUploading ? (
                    <>
                      <FiLoader
                        size={18}
                        className="animate-spin text-[#edff52] light:!text-[#718400]"
                        aria-hidden="true"
                      />
                      <span className="text-xs font-medium text-white/80 light:!text-zinc-700">
                        {productProgress}%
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
                        {copy.labels.addProduct}
                      </span>
                      <span className="text-[11px] text-white/45 light:!text-zinc-500">
                        {copy.labels.uploadProductHint}
                      </span>
                    </>
                  )}
                </button>
              ) : (
                <div className="flex items-center gap-3">
                  <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-lg border border-white/10 bg-black light:!border-zinc-200">
                    <img
                      src={productImage}
                      alt={copy.defaults.selectedProduct}
                      className="h-full w-full object-cover"
                    />
                    <button
                      type="button"
                      title={copy.labels.remove}
                      aria-label={copy.labels.remove}
                      onClick={() => setProductImage("")}
                      className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-black/75 text-white opacity-90 transition hover:bg-red-500 light:!text-white"
                    >
                      <FiX size={11} aria-hidden="true" />
                    </button>
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="truncate text-xs font-medium text-white/85 light:!text-zinc-800">
                      {copy.defaults.selectedProduct}
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        !isProductUploading && productInputRef.current?.click()
                      }
                      className="text-[11px] font-medium text-[#edff52] hover:underline light:!text-[#718400]"
                    >
                      {copy.labels.change}
                    </button>
                  </div>
                </div>
              )}
            </div>

            <UploadedMediaDropdown
              label={copy.labels.uploadedImages}
              type="image"
              items={libraryImages}
              selectedUrl={productImage}
              onSelect={(item) => setProductImage(item.url)}
              onDelete={(item) => {
                if (productImage === item.url) setProductImage("");
                deleteMedia("images", item.url);
              }}
              deleteTitle={copy.labels.remove}
              defaultName={copy.defaults.selectedProduct}
            />
          </div>

          {/* Presenter Avatar (Optional @image2: built-in presets or custom upload) */}
          <div ref={avatarPickerRef} className="relative space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-medium text-white/80 light:!text-zinc-700">
                  {copy.labels.avatar}
                </span>
                <InfoTooltip
                  text={copy.tooltips.avatar}
                  label={copy.labels.avatar}
                />
              </div>
              <button
                type="button"
                aria-haspopup="listbox"
                aria-expanded={avatarPickerOpen}
                onClick={() => setAvatarPickerOpen((prev) => !prev)}
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium transition ${
                  avatarPickerOpen
                    ? "border-[#edff52]/60 bg-[#edff52]/10 text-[#edff52] light:!border-[#718400]/50 light:!bg-[#718400]/10 light:!text-[#718400]"
                    : "border-white/10 bg-[#141417] text-white/75 hover:border-white/25 hover:text-white light:!border-zinc-200 light:!bg-zinc-100 light:!text-zinc-700"
                }`}
              >
                <FiUser size={11} aria-hidden="true" />
                <span>{copy.labels.avatarPresets}</span>
                <FiChevronDown
                  size={11}
                  className={`transition-transform ${
                    avatarPickerOpen ? "rotate-180" : ""
                  }`}
                  aria-hidden="true"
                />
              </button>
            </div>

            {avatarPickerOpen && (
              <div
                role="listbox"
                aria-label={copy.labels.avatarPresets}
                className="absolute left-0 right-0 top-7 z-50 rounded-xl border border-white/10 bg-[#141417] p-2 shadow-2xl light:!border-zinc-200 light:!bg-white"
              >
                <div className="custom-scrollbar grid max-h-64 grid-cols-4 gap-2 overflow-y-auto p-0.5">
                  {MARKETING_AVATARS.map((av) => {
                    const isSelected = avatarImage === av.url;
                    return (
                      <div
                        key={av.id}
                        role="option"
                        aria-selected={isSelected}
                        onClick={() => {
                          setAvatarImage(isSelected ? "" : av.url);
                          setAvatarPickerOpen(false);
                        }}
                        className={`group relative aspect-[3/4] cursor-pointer overflow-hidden rounded-lg border transition ${
                          isSelected
                            ? "border-[#edff52] ring-1 ring-[#edff52]/40 light:!border-[#718400] light:!ring-[#718400]/30"
                            : "border-white/10 hover:border-white/30 light:!border-zinc-200"
                        }`}
                      >
                        <img
                          src={av.url}
                          alt={av.name}
                          className="h-full w-full object-cover"
                        />
                        <span className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />
                        <span className="video-model-preview-caption absolute inset-x-1.5 bottom-1 truncate text-[10px] font-medium text-white light:[&.video-model-preview-caption]:!text-white">
                          {av.name}
                        </span>
                        <button
                          type="button"
                          title={copy.labels.enlargePreview}
                          aria-label={copy.labels.enlargePreview}
                          onClick={(e) => {
                            e.stopPropagation();
                            setPreviewAvatar(av);
                          }}
                          className="absolute left-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-black/70 text-white opacity-0 transition group-hover:opacity-100 hover:bg-[#edff52] hover:text-black light:!text-white"
                        >
                          <FiMaximize2 size={10} aria-hidden="true" />
                        </button>
                        {isSelected && (
                          <span className="absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded-full bg-[#edff52] text-black">
                            <FiCheck size={10} aria-hidden="true" />
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <input
              ref={avatarInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) handleUploadSingle(file, "avatar");
              }}
            />

            <div
              onDragEnter={(e) => {
                e.preventDefault();
                e.stopPropagation();
                avatarDragCounterRef.current += 1;
                if (e.dataTransfer?.items?.length) setIsAvatarDragging(true);
              }}
              onDragLeave={(e) => {
                e.preventDefault();
                e.stopPropagation();
                avatarDragCounterRef.current -= 1;
                if (avatarDragCounterRef.current <= 0) {
                  avatarDragCounterRef.current = 0;
                  setIsAvatarDragging(false);
                }
              }}
              onDragOver={(e) => {
                e.preventDefault();
                e.stopPropagation();
              }}
              onDrop={(e) => {
                e.preventDefault();
                e.stopPropagation();
                avatarDragCounterRef.current = 0;
                setIsAvatarDragging(false);
                const file = e.dataTransfer?.files?.[0];
                if (file) handleUploadSingle(file, "avatar");
              }}
              className={`rounded-lg border p-2.5 transition ${
                isAvatarDragging
                  ? "border-[#edff52] bg-[#edff52]/10 light:!border-[#718400] light:!bg-[#718400]/10"
                  : avatarImage
                    ? "border-white/10 bg-[#0d0d0e] light:!border-zinc-200 light:!bg-zinc-50"
                    : "border-dashed border-white/15 bg-[#111112] light:!border-zinc-300 light:!bg-zinc-50"
              }`}
            >
              {!avatarImage ? (
                <button
                  type="button"
                  onClick={() =>
                    !isAvatarUploading && avatarInputRef.current?.click()
                  }
                  className="flex min-h-[60px] w-full flex-col items-center justify-center gap-1 text-center"
                >
                  {isAvatarUploading ? (
                    <>
                      <FiLoader
                        size={16}
                        className="animate-spin text-[#edff52] light:!text-[#718400]"
                        aria-hidden="true"
                      />
                      <span className="text-xs font-medium text-white/80 light:!text-zinc-700">
                        {avatarProgress}%
                      </span>
                    </>
                  ) : (
                    <>
                      <FiUser
                        size={16}
                        className="text-[#edff52] light:!text-[#718400]"
                        aria-hidden="true"
                      />
                      <span className="text-xs font-medium text-white/80 light:!text-zinc-700">
                        {copy.labels.uploadAvatar}
                      </span>
                      <span className="text-[11px] text-white/45 light:!text-zinc-500">
                        {copy.labels.uploadAvatarHint}
                      </span>
                    </>
                  )}
                </button>
              ) : (
                <div className="flex items-center gap-3">
                  <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-lg border border-white/10 bg-black light:!border-zinc-200">
                    <img
                      src={avatarImage}
                      alt={
                        selectedAvatarPreset?.name || copy.labels.customAvatar
                      }
                      className="h-full w-full object-cover"
                    />
                    <button
                      type="button"
                      title={copy.labels.remove}
                      aria-label={copy.labels.remove}
                      onClick={() => setAvatarImage("")}
                      className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-black/75 text-white opacity-90 transition hover:bg-red-500 light:!text-white"
                    >
                      <FiX size={11} aria-hidden="true" />
                    </button>
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="truncate text-xs font-medium text-white/85 light:!text-zinc-800">
                      {selectedAvatarPreset?.name || copy.labels.customAvatar}
                    </p>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() =>
                          setPreviewAvatar(
                            selectedAvatarPreset || {
                              id: "custom",
                              name: copy.labels.customAvatar,
                              url: avatarImage,
                            },
                          )
                        }
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-white/60 hover:text-white light:!text-zinc-600 light:hover:!text-zinc-900"
                      >
                        <FiMaximize2 size={10} aria-hidden="true" />
                        <span>{copy.labels.enlargePreview}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          !isAvatarUploading && avatarInputRef.current?.click()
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
              selectedUrl={avatarImage}
              onSelect={(item) => setAvatarImage(item.url)}
              onDelete={(item) => {
                if (avatarImage === item.url) setAvatarImage("");
                deleteMedia("images", item.url);
              }}
              deleteTitle={copy.labels.remove}
              defaultName={copy.defaults.selectedAvatar}
            />
          </div>

          {/* Additional Reference Images (0/6 Grid matching VibeMotionStudio) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-medium text-white/80 light:!text-zinc-700">
                  {copy.labels.references}
                </span>
                <InfoTooltip
                  text={copy.tooltips.references.replace(
                    "{max}",
                    String(MAX_ADDITIONAL_IMAGES),
                  )}
                  label={copy.labels.references}
                />
              </div>
              <span className="shrink-0 text-[11px] text-white/45 light:!text-zinc-500">
                {additionalImages.length}/{MAX_ADDITIONAL_IMAGES}
              </span>
            </div>

            <input
              ref={refsInputRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => {
                const files = Array.from(e.target.files || []);
                e.target.value = "";
                handleAddReferences(files);
              }}
            />

            <div
              onDragEnter={(e) => {
                e.preventDefault();
                e.stopPropagation();
                refsDragCounterRef.current += 1;
                if (e.dataTransfer?.items?.length) setIsRefsDragging(true);
              }}
              onDragLeave={(e) => {
                e.preventDefault();
                e.stopPropagation();
                refsDragCounterRef.current -= 1;
                if (refsDragCounterRef.current <= 0) {
                  refsDragCounterRef.current = 0;
                  setIsRefsDragging(false);
                }
              }}
              onDragOver={(e) => {
                e.preventDefault();
                e.stopPropagation();
              }}
              onDrop={(e) => {
                e.preventDefault();
                e.stopPropagation();
                refsDragCounterRef.current = 0;
                setIsRefsDragging(false);
                handleAddReferences(e.dataTransfer?.files || []);
              }}
              className={`rounded-lg border p-2.5 transition ${
                isRefsDragging
                  ? "border-[#edff52] bg-[#edff52]/10 light:!border-[#718400] light:!bg-[#718400]/10"
                  : additionalImages.length > 0
                    ? "border-white/10 bg-[#0d0d0e] light:!border-zinc-200 light:!bg-zinc-50"
                    : "border-dashed border-white/15 bg-[#111112] light:!border-zinc-300 light:!bg-zinc-50"
              }`}
            >
              {additionalImages.length === 0 ? (
                <button
                  type="button"
                  onClick={() =>
                    !isRefUploading && refsInputRef.current?.click()
                  }
                  className="flex min-h-[72px] w-full flex-col items-center justify-center gap-1.5 text-center"
                >
                  {isRefUploading ? (
                    <>
                      <FiLoader
                        size={18}
                        className="animate-spin text-[#edff52] light:!text-[#718400]"
                        aria-hidden="true"
                      />
                      <span className="text-xs font-medium text-white/80 light:!text-zinc-700">
                        {refProgress}%
                      </span>
                    </>
                  ) : (
                    <>
                      <FiImage
                        size={18}
                        className="text-[#edff52] light:!text-[#718400]"
                        aria-hidden="true"
                      />
                      <span className="text-xs font-medium text-white/80 light:!text-zinc-700">
                        {copy.labels.addImage}
                      </span>
                      <span className="text-[11px] text-white/45 light:!text-zinc-500">
                        {copy.labels.uploadReferencesHint.replace(
                          "{max}",
                          String(MAX_ADDITIONAL_IMAGES),
                        )}
                      </span>
                    </>
                  )}
                </button>
              ) : (
                <div className="grid grid-cols-3 gap-2">
                  {additionalImages.map((url, idx) => (
                    <div
                      key={`${url}-${idx}`}
                      className="group relative aspect-square overflow-hidden rounded-lg border border-white/10 bg-black light:!border-zinc-200"
                    >
                      <img
                        src={url}
                        alt={copy.defaults.selectedReference}
                        className="h-full w-full object-cover"
                      />
                      <button
                        type="button"
                        title={copy.labels.remove}
                        aria-label={copy.labels.remove}
                        onClick={() =>
                          setAdditionalImages((prev) =>
                            prev.filter((_, i) => i !== idx),
                          )
                        }
                        className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-black/75 text-white opacity-90 transition hover:bg-red-500 light:!text-white"
                      >
                        <FiX size={11} aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                  {additionalImages.length < MAX_ADDITIONAL_IMAGES && (
                    <button
                      type="button"
                      onClick={() =>
                        !isRefUploading && refsInputRef.current?.click()
                      }
                      className="flex aspect-square flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-white/15 bg-white/[0.03] text-white/55 transition hover:border-[#edff52]/50 hover:text-[#edff52] light:!border-zinc-300 light:!bg-white light:!text-zinc-600 light:hover:!text-[#718400]"
                    >
                      {isRefUploading ? (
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
              isSelected={(item) => additionalImages.includes(item.url)}
              onSelect={(item) => {
                if (additionalImages.includes(item.url)) return;
                if (additionalImages.length >= MAX_ADDITIONAL_IMAGES) {
                  toast.error(
                    copy.errors.maxReferencesExceeded.replace(
                      "{max}",
                      String(MAX_ADDITIONAL_IMAGES),
                    ),
                    { toasterId: MARKETING_TOASTER_ID },
                  );
                  return;
                }
                setAdditionalImages((prev) => [...prev, item.url]);
              }}
              onDelete={(item) => {
                setAdditionalImages((prev) =>
                  prev.filter((url) => url !== item.url),
                );
                deleteMedia("images", item.url);
              }}
              deleteTitle={copy.labels.remove}
              defaultName={copy.defaults.selectedReference}
              closeOnSelect={false}
            />
          </div>

          {/* Aspect Ratio (Upward Dropdown) */}
          <SidebarSelectDropdown
            label={copy.labels.aspectRatio}
            tooltip={copy.tooltips.aspectRatio}
            value={ratio}
            options={ratioOptions}
            onChange={setRatio}
            openUpward
            showAspectGlyph
          />

          {/* Resolution (Upward Dropdown) */}
          <SidebarSelectDropdown
            label={copy.labels.resolution}
            tooltip={copy.tooltips.resolution}
            value={res}
            options={resOptions}
            onChange={setRes}
            openUpward
          />

          {/* Duration Slider (4–15s) */}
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
              onChange={(e) => setDuration(clampMarketingDuration(e.target.value))}
              className="h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-white/10 accent-[#edff52] light:!bg-zinc-200 light:!accent-[#718400]"
            />
          </div>
        </div>

        {formatPickerOpen && (
          <div
            role="dialog"
            aria-label={copy.labels.selectFormat || copy.labels.format}
            onClick={(e) => e.stopPropagation()}
            className="fixed inset-x-0 top-[112px] bottom-[77px] z-[80] flex min-h-0 flex-col overflow-hidden bg-[#0c0c0f] p-4 xl:absolute xl:inset-x-0 xl:top-12 xl:bottom-[77px] xl:z-50 light:!bg-white"
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-white/65 light:!text-zinc-600">
                {copy.labels.selectFormat || copy.labels.format}
              </span>
              <button
                type="button"
                aria-label={copy.actions.close}
                onClick={() => setFormatPickerOpen(false)}
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-white/55 transition hover:bg-white/5 hover:text-white light:!text-zinc-500 light:hover:!bg-zinc-100 light:hover:!text-zinc-900"
              >
                <FiX size={15} aria-hidden="true" />
              </button>
            </div>

            <div className="custom-scrollbar min-h-0 flex-1 overflow-y-auto pr-0.5">
              <div className="grid grid-cols-2 gap-2.5">
                {MARKETING_FORMATS.map((fmt) => {
                  const isSelected = fmt.name === activeFormat.name;
                  return (
                    <button
                      key={fmt.id}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => {
                        setSelectedFormatName(fmt.name);
                        setSelectedFormatUrl(fmt.url);
                        setFormatPickerOpen(false);
                      }}
                      className={`group relative overflow-hidden rounded-lg border text-left transition ${
                        isSelected
                          ? "border-[#edff52] ring-1 ring-[#edff52]/40 light:!border-[#718400] light:!ring-[#718400]/30"
                          : "border-white/10 hover:border-white/25 light:!border-zinc-200 light:hover:!border-zinc-300"
                      }`}
                    >
                      <div className="relative aspect-[3/4] bg-black">
                        <video
                          src={fmt.url}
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
                        <span className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-transparent" />
                        <span className="video-model-preview-caption absolute inset-x-2 bottom-2 truncate text-xs font-medium text-white light:[&.video-model-preview-caption]:!text-white">
                          {fmt.name}
                        </span>
                        {isSelected && (
                          <span className="absolute right-2 top-2 flex h-5 w-5 items-center justify-center rounded-full bg-[#edff52] text-black">
                            <FiCheck size={11} aria-hidden="true" />
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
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
              isProductUploading ||
              isAvatarUploading ||
              isRefUploading
            }
            className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#edff52] px-4 text-sm font-medium text-black transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isGenerating ? (
              <>
                <FiLoader className="animate-spin" aria-hidden="true" />
                <span>{copy.generateButton.generating}</span>
              </>
            ) : (
              <>
                <FiSliders aria-hidden="true" />
                <span>{copy.generateButton.generate}</span>
                <GenerationCost
                  generate={generateMarketingStudioAd}
                  params={costParams}
                />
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
                    onClick={() => textareaRef.current?.focus()}
                    className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[#edff52] px-3.5 py-2 text-xs font-medium text-black transition hover:brightness-95"
                  >
                    <FiSliders size={13} aria-hidden="true" />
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
                                    `marketing-ad-${entry.id || idx}.mp4`,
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
                                {entry.format || copy.card.badge}
                              </span>
                              {entry.res && (
                                <span className="rounded border border-white/10 px-1.5 py-0.5 text-white/60 light:!border-zinc-200 light:!text-zinc-600">
                                  {String(entry.res).toUpperCase()}
                                </span>
                              )}
                              {(entry.ratio || entry.duration) && (
                                <span className="text-white/45 light:!text-zinc-500">
                                  {[
                                    entry.ratio,
                                    entry.duration ? `${entry.duration}s` : null,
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
                            <div className="flex items-center gap-1">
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
                                    `marketing-ad-${entry.id || idx}.mp4`,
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
              {/* Featured Format Hero */}
              <section
                className="grid overflow-hidden rounded-xl border border-white/[0.08] bg-[#111112] light:!border-zinc-200 light:!bg-white lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]"
                aria-labelledby="marketing-library-featured-title"
              >
                <div className="flex min-w-0 flex-col justify-center p-5 sm:p-7">
                  <span className="mb-3 w-fit rounded border border-white/10 px-2 py-1 text-[10px] font-medium text-white/50 light:!border-zinc-200 light:!text-zinc-500">
                    {copy.workspace.featuredExample}
                  </span>
                  <h1
                    id="marketing-library-featured-title"
                    className="max-w-xl text-3xl font-semibold uppercase leading-[1.02] tracking-tight sm:text-5xl"
                  >
                    {activeFormat.name}
                  </h1>
                  <p className="mt-3 max-w-xl text-sm leading-6 text-white/55 light:!text-zinc-600">
                    {copy.workspace.featuredDescription}
                  </p>
                  <div className="mt-5 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setTimeout(() => textareaRef.current?.focus(), 50);
                      }}
                      className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#edff52] px-3.5 text-xs font-medium text-black transition hover:brightness-95"
                    >
                      {copy.workspace.useFormat}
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
                  <video
                    src={activeFormat.url}
                    muted
                    loop
                    playsInline
                    preload="metadata"
                    onMouseOver={(e) => e.currentTarget.play()?.catch(() => {})}
                    onMouseOut={(e) => {
                      e.currentTarget.pause();
                      e.currentTarget.currentTime = 0;
                    }}
                    className="absolute inset-0 h-full w-full object-cover"
                  />
                  <span className="video-model-card-overlay absolute left-3 top-3 rounded bg-black/60 px-2 py-1 text-[10px] text-white backdrop-blur-sm light:!text-white">
                    {copy.labels.providerName}
                  </span>
                </div>
              </section>

              {/* More Like This: Video Format Presets */}
              <section aria-labelledby="marketing-library-formats-title">
                <div className="mb-2.5 flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <h2
                      id="marketing-library-formats-title"
                      className="text-2xl font-semibold uppercase tracking-tight"
                    >
                      {copy.workspace.moreLikeThis}
                    </h2>
                    <p className="mt-1 text-xs leading-5 text-white/50 light:!text-zinc-600">
                      {copy.workspace.exploreFormatsDescription}
                    </p>
                  </div>
                  <span className="text-xs text-white/40 light:!text-zinc-500">
                    {copy.labels.formatsCount.replace(
                      "{count}",
                      String(MARKETING_FORMATS.length),
                    )}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
                  {MARKETING_FORMATS.map((fmt) => {
                    const isSelected = activeFormat.name === fmt.name;
                    return (
                      <button
                        key={fmt.id}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => {
                          setSelectedFormatName(fmt.name);
                          setSelectedFormatUrl(fmt.url);
                        }}
                        className={`group relative isolate block w-full overflow-hidden rounded-xl border bg-[#111112] text-left transition [contain:paint] light:!bg-white ${
                          isSelected
                            ? "border-[#edff52] ring-1 ring-[#edff52]/40 light:!border-[#718400] light:!ring-[#718400]/30"
                            : "border-white/[0.08] hover:border-white/20 light:!border-zinc-200 light:hover:!border-zinc-300"
                        }`}
                      >
                        <span className="relative isolate block aspect-[3/4] overflow-hidden bg-black [contain:paint]">
                          <video
                            src={fmt.url}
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
                            className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                          />
                          <span className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-black/5 to-transparent opacity-80 transition group-hover:opacity-100" />
                          <span className="video-model-preview-caption absolute inset-x-0 bottom-0 block truncate px-3 pb-3 pt-8 text-xs font-medium text-white light:[&.video-model-preview-caption]:!text-white">
                            {fmt.name}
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

              {/* Built-in Presenter Avatars Showcase */}
              <section aria-labelledby="marketing-library-avatars-title">
                <div className="mb-2.5 flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <h2
                      id="marketing-library-avatars-title"
                      className="text-lg font-medium tracking-tight"
                    >
                      {copy.workspace.avatarsTitle}
                    </h2>
                    <p className="mt-1 text-xs leading-5 text-white/50 light:!text-zinc-600">
                      {copy.workspace.exploreAvatarsDescription}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {MARKETING_AVATARS.map((av) => {
                    const isSelected = avatarImage === av.url;
                    return (
                      <div
                        key={av.id}
                        role="button"
                        tabIndex={0}
                        aria-pressed={isSelected}
                        onClick={() => setAvatarImage(isSelected ? "" : av.url)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            setAvatarImage(isSelected ? "" : av.url);
                          }
                        }}
                        className={`group relative isolate block w-full cursor-pointer overflow-hidden rounded-xl border bg-[#111112] text-left transition [contain:paint] light:!bg-white ${
                          isSelected
                            ? "border-[#edff52] ring-1 ring-[#edff52]/40 light:!border-[#718400] light:!ring-[#718400]/30"
                            : "border-white/[0.08] hover:border-white/20 light:!border-zinc-200 light:hover:!border-zinc-300"
                        }`}
                      >
                        <div className="relative aspect-[3/4] overflow-hidden bg-black/30 light:!bg-zinc-100">
                          <img
                            src={av.url}
                            alt={av.name}
                            loading="lazy"
                            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                          />
                          <span className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
                          <span className="video-model-preview-caption absolute inset-x-0 bottom-0 block truncate px-3 pb-2.5 pt-6 text-xs font-medium text-white light:[&.video-model-preview-caption]:!text-white">
                            {av.name}
                          </span>
                          <button
                            type="button"
                            title={copy.labels.enlargePreview}
                            aria-label={copy.labels.enlargePreview}
                            onClick={(e) => {
                              e.stopPropagation();
                              setPreviewAvatar(av);
                            }}
                            className="absolute left-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-black/65 text-white opacity-0 transition group-hover:opacity-100 hover:bg-[#edff52] hover:text-black light:!text-white"
                          >
                            <FiMaximize2 size={12} aria-hidden="true" />
                          </button>
                          {isSelected && (
                            <span className="absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full bg-[#edff52] text-black">
                              <FiCheck size={14} aria-hidden="true" />
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Saved Ad Videos */}
              {savedEntries.length > 0 && (
                <section
                  aria-labelledby="marketing-saved-library-title"
                  className="pt-2"
                >
                  <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
                    <div>
                      <h2
                        id="marketing-saved-library-title"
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
                                  `marketing-ad-${entry.id || idx}.mp4`,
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
              aria-labelledby="marketing-how-title"
            >
              <p className="mb-2 text-xs font-medium uppercase tracking-wide text-[#edff52] light:!text-[#718400]">
                {copy.workspace.howItWorks}
              </p>
              <h2
                id="marketing-how-title"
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
                  downloadFile(fullscreenUrl, `marketing-ad-${Date.now()}.mp4`)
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

      {/* ================================================================= */}
      {/* AVATAR FULLSCREEN LIGHTBOX CAROUSEL                               */}
      {/* ================================================================= */}
      {previewAvatar && (
        <div
          className="fixed inset-0 z-[110] flex select-none items-center justify-center bg-black/80 p-4 backdrop-blur-md animate-fade-in"
          onClick={() => setPreviewAvatar(null)}
        >
          <button
            type="button"
            aria-label={copy.actions.close}
            onClick={(e) => {
              e.stopPropagation();
              setPreviewAvatar(null);
            }}
            className="absolute right-4 top-4 z-50 flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white transition hover:bg-white/20 light:!text-white"
          >
            <FiX size={20} aria-hidden="true" />
          </button>

          <style>{`
            @keyframes marketing-slide-next {
              0% { transform: translateX(60px) scale(0.96); opacity: 0.5; }
              100% { transform: translateX(0) scale(1); opacity: 1; }
            }
            @keyframes marketing-slide-prev {
              0% { transform: translateX(-60px) scale(0.96); opacity: 0.5; }
              100% { transform: translateX(0) scale(1); opacity: 1; }
            }
            .marketing-animate-slide-next {
              animation: marketing-slide-next 280ms cubic-bezier(0.16, 1, 0.3, 1) forwards;
            }
            .marketing-animate-slide-prev {
              animation: marketing-slide-prev 280ms cubic-bezier(0.16, 1, 0.3, 1) forwards;
            }
          `}</style>

          {previewAvatar.id !== "custom" && (
            <button
              type="button"
              aria-label={copy.actions.previousAvatar}
              onClick={(e) => {
                e.stopPropagation();
                const currentIndex = MARKETING_AVATARS.findIndex(
                  (a) => a.id === previewAvatar.id,
                );
                if (currentIndex !== -1) {
                  setSlideDirection("prev");
                  setPreviewAvatar(
                    MARKETING_AVATARS[
                      (currentIndex - 1 + MARKETING_AVATARS.length) %
                        MARKETING_AVATARS.length
                    ],
                  );
                }
              }}
              className="absolute left-4 z-50 flex h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white transition hover:bg-[#edff52] hover:text-black light:!text-white sm:left-6"
            >
              <FiChevronLeft size={22} aria-hidden="true" />
            </button>
          )}

          {previewAvatar.id !== "custom" && (
            <button
              type="button"
              aria-label={copy.actions.nextAvatar}
              onClick={(e) => {
                e.stopPropagation();
                const currentIndex = MARKETING_AVATARS.findIndex(
                  (a) => a.id === previewAvatar.id,
                );
                if (currentIndex !== -1) {
                  setSlideDirection("next");
                  setPreviewAvatar(
                    MARKETING_AVATARS[
                      (currentIndex + 1) % MARKETING_AVATARS.length
                    ],
                  );
                }
              }}
              className="absolute right-4 z-50 flex h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white transition hover:bg-[#edff52] hover:text-black light:!text-white sm:right-6"
            >
              <FiChevronRight size={22} aria-hidden="true" />
            </button>
          )}

          <div className="relative flex max-w-[92vw] items-center justify-center gap-6 md:gap-10">
            {previewAvatar.id !== "custom" && (
              <div
                onClick={(e) => {
                  e.stopPropagation();
                  const currentIndex = MARKETING_AVATARS.findIndex(
                    (a) => a.id === previewAvatar.id,
                  );
                  if (currentIndex !== -1) {
                    setSlideDirection("prev");
                    setPreviewAvatar(
                      MARKETING_AVATARS[
                        (currentIndex - 1 + MARKETING_AVATARS.length) %
                          MARKETING_AVATARS.length
                      ],
                    );
                  }
                }}
                className="hidden max-h-[50vh] max-w-[14vw] scale-90 cursor-pointer overflow-hidden rounded-xl border border-white/10 bg-[#101011]/60 opacity-50 transition hover:opacity-75 md:flex"
              >
                <img
                  src={
                    MARKETING_AVATARS[
                      (MARKETING_AVATARS.findIndex(
                        (a) => a.id === previewAvatar.id,
                      ) -
                        1 +
                        MARKETING_AVATARS.length) %
                        MARKETING_AVATARS.length
                    ].url
                  }
                  alt={copy.alt.previousAvatar}
                  className="aspect-[3/4] h-full w-full object-cover"
                />
              </div>
            )}

            <div
              key={previewAvatar.id}
              onClick={(e) => e.stopPropagation()}
              className={`relative z-10 flex max-h-[85vh] max-w-[85vw] flex-col items-center md:max-w-[44vw] ${
                slideDirection === "next"
                  ? "marketing-animate-slide-next"
                  : "marketing-animate-slide-prev"
              }`}
            >
              <div className="relative overflow-hidden rounded-2xl border border-white/15 bg-[#101011] shadow-2xl">
                <img
                  src={previewAvatar.url}
                  alt={previewAvatar.name}
                  className="max-h-[68vh] max-w-[80vw] object-contain md:max-w-[40vw]"
                />
                <div className="absolute bottom-0 left-0 right-0 flex flex-col items-center justify-end gap-3 bg-gradient-to-t from-black/90 via-black/50 to-transparent p-4 pt-10">
                  <h2 className="text-lg font-semibold uppercase tracking-wide text-white light:!text-white">
                    {previewAvatar.name}
                  </h2>
                  <button
                    type="button"
                    onClick={() => {
                      setAvatarImage(previewAvatar.url);
                      setPreviewAvatar(null);
                      setAvatarPickerOpen(false);
                    }}
                    className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#edff52] px-5 py-2 text-xs font-medium text-black shadow-lg transition hover:brightness-95"
                  >
                    <FiCheck size={14} aria-hidden="true" />
                    <span>{copy.actions.selectAvatar}</span>
                  </button>
                </div>
              </div>
            </div>

            {previewAvatar.id !== "custom" && (
              <div
                onClick={(e) => {
                  e.stopPropagation();
                  const currentIndex = MARKETING_AVATARS.findIndex(
                    (a) => a.id === previewAvatar.id,
                  );
                  if (currentIndex !== -1) {
                    setSlideDirection("next");
                    setPreviewAvatar(
                      MARKETING_AVATARS[
                        (currentIndex + 1) % MARKETING_AVATARS.length
                      ],
                    );
                  }
                }}
                className="hidden max-h-[50vh] max-w-[14vw] scale-90 cursor-pointer overflow-hidden rounded-xl border border-white/10 bg-[#101011]/60 opacity-50 transition hover:opacity-75 md:flex"
              >
                <img
                  src={
                    MARKETING_AVATARS[
                      (MARKETING_AVATARS.findIndex(
                        (a) => a.id === previewAvatar.id,
                      ) +
                        1) %
                        MARKETING_AVATARS.length
                    ].url
                  }
                  alt={copy.alt.nextAvatar}
                  className="aspect-[3/4] h-full w-full object-cover"
                />
              </div>
            )}
          </div>
        </div>
      )}

      <Toaster
        toasterId={MARKETING_TOASTER_ID}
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
