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
  FiRepeat,
  FiSearch,
  FiSliders,
  FiTrash2,
  FiUploadCloud,
  FiX,
} from "react-icons/fi";
import { generateImageStyle, uploadFile } from "../muapi.js";
import { formatErrorMessage } from "../utils/formatError.js";
import { migrateLegacyPersistKey, scopedPersistKey } from "../persistKey.js";
import MobileGenerationActions, {
  GenerationCopyButtons,
} from "./MobileGenerationActions.jsx";
import UploadedMediaDropdown, {
  useUploadedMediaLibrary,
} from "./UploadedMediaDropdown.jsx";
import {
  DEFAULT_STYLE_ID,
  DEFAULT_STYLE_MODEL,
  MAX_STYLE_REFERENCE_BYTES,
  STYLE_MODELS,
  STYLE_PRESETS,
  STYLE_PROVIDER_META,
  getStyleModelById,
  getStylePresetById,
  validateStyleInputs,
} from "../utils/stylesConfig.js";
import en from "../messages/en/stylesStudio.json";
import zh from "../messages/zh/stylesStudio.json";
import cs from "../messages/cs/stylesStudio.json";
import { resolveCopy } from "../i18nUtils";

const STYLES_TOASTER_ID = "styles-studio";
const RESULTS_PERSIST_KEY = "hg_styles_studio_results_v1";
const LIBRARY_PERSIST_KEY = "hg_styles_studio_library_v1";
const MAX_STORED_IMAGES = 250;

async function downloadFile(url, filename) {
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error("Download failed");
    const blobUrl = URL.createObjectURL(await response.blob());
    const anchor = document.createElement("a");
    anchor.href = blobUrl;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(blobUrl);
  } catch {
    window.open(url, "_blank", "noopener,noreferrer");
  }
}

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
          className="pointer-events-none fixed z-[100] rounded-lg border border-white/15 bg-black px-3 py-2 text-[11px] font-normal leading-relaxed text-white shadow-xl light:!border-zinc-200 light:!bg-white light:!text-zinc-900"
        >
          {text}
        </span>
      )}
    </span>
  );
}

function StudioSwitch({ checked, onChange, label, help }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="flex items-center gap-1.5">
        <span className="text-xs font-medium text-white/80 light:!text-zinc-700">
          {label}
        </span>
        {help && <InfoTooltip text={help} label={label} />}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full p-[3px] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#edff52]/60 ${
          checked
            ? "bg-[#edff52] light:!bg-[#718400]"
            : "bg-white/15 light:!bg-zinc-300"
        }`}
      >
        <span
          className={`pointer-events-none block h-[18px] w-[18px] rounded-full shadow-sm transition-transform duration-150 ${
            checked
              ? "translate-x-[20px] bg-[#0a0a0a] light:!bg-white"
              : "translate-x-0 bg-white light:!bg-white"
          }`}
        />
      </button>
    </div>
  );
}

function AspectRatioGlyph({ ratio }) {
  const dimensions = {
    "21:9": { w: 14, h: 6 },
    "16:9": { w: 13, h: 8 },
    "3:2": { w: 13, h: 9 },
    "4:3": { w: 12, h: 9 },
    "1:1": { w: 11, h: 11 },
    "3:4": { w: 9, h: 12 },
    "2:3": { w: 8, h: 12 },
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
    <div ref={containerRef} className="min-w-0 space-y-1.5">
      <div className="flex items-center gap-1.5">
        <span className="truncate text-xs font-medium text-white/80 light:!text-zinc-700">
          {label}
        </span>
        {tooltip && <InfoTooltip text={tooltip} label={label} />}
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

export default function StylesStudio({
  apiKey,
  locale = "en",
  droppedFiles,
  onFilesHandled,
  onNavigateTab,
  onGenerationStart,
  onGenerationEnd,
  onGenerationComplete,
  onGenerationError,
}) {
  const copy = useMemo(() => resolveCopy(en, { zh, cs }[locale], locale), [locale]);
  const resultsKey = useMemo(
    () => scopedPersistKey(RESULTS_PERSIST_KEY, apiKey),
    [apiKey],
  );
  const libraryKey = useMemo(
    () => scopedPersistKey(LIBRARY_PERSIST_KEY, apiKey),
    [apiKey],
  );

  // Selected style + model
  const [selectedStyleId, setSelectedStyleId] = useState(DEFAULT_STYLE_ID);
  const [selectedModelId, setSelectedModelId] = useState(DEFAULT_STYLE_MODEL);
  const [stylePickerOpen, setStylePickerOpen] = useState(false);
  const [stylePopupStyle, setStylePopupStyle] = useState(null);
  const [modelPickerOpen, setModelPickerOpen] = useState(false);
  const [modelProviderFilter, setModelProviderFilter] = useState("all");
  const [modelSearch, setModelSearch] = useState("");
  const [collapsedProviders, setCollapsedProviders] = useState({});
  const [modelImgErrorId, setModelImgErrorId] = useState(null);

  // Controls
  const [prompt, setPrompt] = useState("a fox reading under a tree at dusk");
  const [styleStrength, setStyleStrength] = useState(0.8);
  const [imageStrength, setImageStrength] = useState(0.8);
  const [enhancePrompt, setEnhancePrompt] = useState(true);
  const [aspectRatio, setAspectRatio] = useState("1:1");
  const [resolution, setResolution] = useState("1k");
  const [seed, setSeed] = useState(-1);

  // Optional Reference Image
  const [referenceImage, setReferenceImage] = useState(null); // { name, previewUrl, url }
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [isImageDragging, setIsImageDragging] = useState(false);

  // Workspace state
  const [generating, setGenerating] = useState(false);
  const [elapsedTime, setElapsedTime] = useState(0);
  const [validationError, setValidationError] = useState(null);
  const [workspaceView, setWorkspaceView] = useState("library");
  const [results, setResults] = useState([]);
  const [library, setLibrary] = useState([]);
  const [historyQuery, setHistoryQuery] = useState("");
  const [historyFilter, setHistoryFilter] = useState("all");
  const [historyLayout, setHistoryLayout] = useState("grid");
  const [armedDeleteId, setArmedDeleteId] = useState(null);
  const [fullscreenImage, setFullscreenImage] = useState(null);

  const imageInputRef = useRef(null);
  const styleTriggerRef = useRef(null);
  const promptInputRef = useRef(null);
  const dragCounterRef = useRef(0);
  const timerRef = useRef(null);

  const { uploadedImages, addUploadedMedia, deleteMedia } =
    useUploadedMediaLibrary(apiKey);

  const selectedStyle = useMemo(
    () => getStylePresetById(selectedStyleId),
    [selectedStyleId],
  );
  const selectedModel = useMemo(
    () => getStyleModelById(selectedModelId),
    [selectedModelId],
  );
  const selectedProvider = useMemo(
    () =>
      STYLE_PROVIDER_META[selectedModel.providerKey] ||
      STYLE_PROVIDER_META.krea,
    [selectedModel.providerKey],
  );

  // Sync aspect ratio / resolution when switching models
  useEffect(() => {
    if (
      Array.isArray(selectedModel.aspectRatios) &&
      !selectedModel.aspectRatios.includes(aspectRatio)
    ) {
      setAspectRatio(selectedModel.defaultAspectRatio || selectedModel.aspectRatios[0]);
    }
    if (
      Array.isArray(selectedModel.resolutions) &&
      !selectedModel.resolutions.includes(resolution)
    ) {
      setResolution(selectedModel.defaultResolution || selectedModel.resolutions[0]);
    }
  }, [selectedModel, aspectRatio, resolution]);

  // Clear prompt validation error as user types
  useEffect(() => {
    if (prompt.trim()) setValidationError(null);
  }, [prompt]);

  // Sync URL query (?style=...) if present
  useEffect(() => {
    if (typeof window === "undefined") return;
    const styleParam = new URLSearchParams(window.location.search).get("style");
    if (styleParam && STYLE_PRESETS.some((item) => item.id === styleParam)) {
      setSelectedStyleId(styleParam);
    }
  }, []);

  // Load persisted history & library
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      migrateLegacyPersistKey(RESULTS_PERSIST_KEY, resultsKey);
      const rawResults = localStorage.getItem(resultsKey);
      const parsedResults = rawResults ? JSON.parse(rawResults) : [];
      if (Array.isArray(parsedResults)) {
        setResults(parsedResults);
        if (parsedResults.length > 0) setWorkspaceView("history");
      }
    } catch {
      setResults([]);
    }
    try {
      migrateLegacyPersistKey(LIBRARY_PERSIST_KEY, libraryKey);
      const rawLib = localStorage.getItem(libraryKey);
      const parsedLib = rawLib ? JSON.parse(rawLib) : [];
      if (Array.isArray(parsedLib)) setLibrary(parsedLib);
    } catch {
      setLibrary([]);
    }
  }, [resultsKey, libraryKey]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      localStorage.setItem(
        resultsKey,
        JSON.stringify(results.slice(0, MAX_STORED_IMAGES)),
      );
    } catch {
      // ignore quota errors
    }
  }, [results, resultsKey]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      localStorage.setItem(
        libraryKey,
        JSON.stringify(library.slice(0, MAX_STORED_IMAGES)),
      );
    } catch {
      // ignore quota errors
    }
  }, [library, libraryKey]);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  // Position floating Style Picker popup beside the sidebar on xl screens
  const updateStylePopupPosition = useCallback(() => {
    if (typeof window === "undefined") return;
    if (window.innerWidth < 1280) {
      setStylePopupStyle(null);
      return;
    }
    const rect = styleTriggerRef.current?.getBoundingClientRect();
    const gap = 16;
    const width = Math.min(760, Math.max(460, window.innerWidth - 460));
    const left = rect
      ? Math.min(rect.right + gap, window.innerWidth - width - 16)
      : 420;
    const top = Math.max(72, Math.min(rect ? rect.top - 120 : 88, window.innerHeight - 540));
    const maxHeight = Math.max(360, window.innerHeight - top - 20);
    setStylePopupStyle({
      left: `${Math.round(left)}px`,
      top: `${Math.round(top)}px`,
      width: `${Math.round(width)}px`,
      maxHeight: `${Math.round(maxHeight)}px`,
    });
  }, []);

  const toggleStylePopup = useCallback(() => {
    setModelPickerOpen(false);
    setStylePickerOpen((prev) => {
      const next = !prev;
      if (next) updateStylePopupPosition();
      return next;
    });
  }, [updateStylePopupPosition]);

  useEffect(() => {
    if (!stylePickerOpen) return undefined;
    const onResize = () => updateStylePopupPosition();
    const onKeyDown = (e) => {
      if (e.key === "Escape") setStylePickerOpen(false);
    };
    window.addEventListener("resize", onResize);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("resize", onResize);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [stylePickerOpen, updateStylePopupPosition]);

  useEffect(() => {
    if (!fullscreenImage) return undefined;
    const onKeyDown = (e) => {
      if (e.key === "Escape") setFullscreenImage(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [fullscreenImage]);

  const updateStyle = useCallback((styleId) => {
    setSelectedStyleId(styleId);
    setStylePickerOpen(false);
    if (typeof window !== "undefined") {
      try {
        const url = new URL(window.location.href);
        url.searchParams.set("style", styleId);
        window.history.replaceState({}, "", url.toString());
      } catch {
        // ignore URL update issues
      }
    }
  }, []);

  const handleImageFile = useCallback(
    async (file) => {
      if (!file) return;
      if (!file.type?.startsWith("image/")) {
        toast.error(copy.errors.imageType, { toasterId: STYLES_TOASTER_ID });
        return;
      }
      if (file.size > MAX_STYLE_REFERENCE_BYTES) {
        toast.error(copy.errors.imageSize, { toasterId: STYLES_TOASTER_ID });
        return;
      }
      if (!apiKey) {
        toast.error(copy.errors.apiKey, { toasterId: STYLES_TOASTER_ID });
        return;
      }

      const localPreviewUrl = URL.createObjectURL(file);
      setReferenceImage({
        name: file.name,
        previewUrl: localPreviewUrl,
        url: "",
      });
      setUploading(true);
      setUploadProgress(0);

      try {
        const remoteUrl = await uploadFile(
          apiKey,
          file,
          (pct) => setUploadProgress(pct),
          { label: file.name },
        );
        if (!remoteUrl) throw new Error(copy.errors.uploadFailed);

        setReferenceImage({
          name: file.name,
          previewUrl: localPreviewUrl,
          url: remoteUrl,
        });
        addUploadedMedia("images", { name: file.name, url: remoteUrl });
        toast.success(copy.messages.imageUploaded, {
          toasterId: STYLES_TOASTER_ID,
        });
      } catch (error) {
        URL.revokeObjectURL(localPreviewUrl);
        setReferenceImage(null);
        const msg = formatErrorMessage(error, copy.errors.uploadFailed);
        toast.error(msg, { toasterId: STYLES_TOASTER_ID });
        onGenerationError?.(msg);
      } finally {
        setUploading(false);
        setUploadProgress(0);
      }
    },
    [apiKey, addUploadedMedia, copy.errors, copy.messages.imageUploaded, onGenerationError],
  );

  // Accept drag-and-drop image files from StandaloneShell
  useEffect(() => {
    if (!droppedFiles || droppedFiles.length === 0) return;
    const firstImage = Array.from(droppedFiles).find((f) =>
      f.type?.startsWith("image/"),
    );
    if (firstImage) {
      handleImageFile(firstImage);
    }
    onFilesHandled?.();
  }, [droppedFiles, handleImageFile, onFilesHandled]);

  const clearReferenceImage = () => {
    if (referenceImage?.previewUrl?.startsWith("blob:")) {
      URL.revokeObjectURL(referenceImage.previewUrl);
    }
    setReferenceImage(null);
  };

  const handleSelectFromLibrary = (item) => {
    if (!item?.url) return;
    setReferenceImage({
      name: item.name || copy.controls.uploadedImageDefault,
      previewUrl: item.url,
      url: item.url,
    });
  };

  const handleGenerate = async () => {
    if (generating || uploading) return;

    if (!apiKey) {
      toast.error(copy.errors.apiKey, { toasterId: STYLES_TOASTER_ID });
      return;
    }

    const validation = validateStyleInputs({ prompt });
    if (!validation.valid) {
      const msg = copy.errors[validation.errorKey] || copy.errors.promptRequired;
      setValidationError(msg);
      toast.error(msg, { toasterId: STYLES_TOASTER_ID });
      promptInputRef.current?.focus();
      return;
    }

    setValidationError(null);
    setGenerating(true);
    setElapsedTime(0);
    setWorkspaceView("history");
    timerRef.current = setInterval(() => {
      setElapsedTime((prev) => prev + 1);
    }, 1000);
    onGenerationStart?.({ label: `${selectedStyle.name} · ${selectedModel.name}` });

    try {
      const result = await generateImageStyle(apiKey, {
        modelId: selectedModel.id,
        styleId: selectedStyle.id,
        prompt,
        imageUrl: selectedModel.supportsImageInput ? referenceImage?.url || "" : "",
        loraStrength: styleStrength,
        imageStrength,
        aspectRatio,
        resolution,
        enhancePrompt,
        seed,
      });

      const imageUrl =
        result?.url || result?.outputs?.[0] || result?.images?.[0];
      if (!imageUrl) {
        throw new Error(copy.errors.generationFailed);
      }

      const entry = {
        id: result.request_id || `${Date.now()}`,
        url: imageUrl,
        styleId: selectedStyle.id,
        modelId: selectedModel.id,
        prompt: prompt.trim(),
        styledPrompt: result.styledPrompt || "",
        referenceUrl: selectedModel.supportsImageInput
          ? referenceImage?.url || ""
          : "",
        styleStrength: selectedModel.supportsLora ? styleStrength : null,
        aspectRatio,
        resolution: selectedModel.resolutions ? resolution : null,
        createdAt: Date.now(),
      };

      setResults((prev) => [entry, ...prev].slice(0, MAX_STORED_IMAGES));
      toast.success(copy.messages.generationComplete, {
        toasterId: STYLES_TOASTER_ID,
      });
      onGenerationComplete?.({ url: imageUrl, label: selectedStyle.name });
    } catch (error) {
      const msg = formatErrorMessage(error, copy.errors.generationFailed);
      toast.error(msg, { toasterId: STYLES_TOASTER_ID });
      onGenerationError?.(msg);
    } finally {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      setGenerating(false);
      onGenerationEnd?.();
    }
  };

  const toggleSaveEntry = (entry) => {
    const key = String(entry.id || entry.url);
    setLibrary((prev) => {
      if (prev.some((item) => String(item.id || item.url) === key)) {
        return prev.filter((item) => String(item.id || item.url) !== key);
      }
      return [entry, ...prev].slice(0, MAX_STORED_IMAGES);
    });
  };

  const handleDeleteEntry = (entry) => {
    const key = String(entry.id || entry.url);
    if (armedDeleteId !== key) {
      setArmedDeleteId(key);
      window.setTimeout(() => {
        setArmedDeleteId((cur) => (cur === key ? null : cur));
      }, 2600);
      return;
    }
    setArmedDeleteId(null);
    setResults((prev) =>
      prev.filter((item) => String(item.id || item.url) !== key),
    );
    toast.success(copy.messages.deleted, { toasterId: STYLES_TOASTER_ID });
  };

  const reuseEntry = (entry) => {
    if (entry.styleId) updateStyle(entry.styleId);
    if (entry.modelId) setSelectedModelId(entry.modelId);
    if (entry.prompt !== undefined) setPrompt(entry.prompt);
    if (typeof entry.styleStrength === "number") {
      setStyleStrength(entry.styleStrength);
    }
    if (entry.aspectRatio) setAspectRatio(entry.aspectRatio);
    if (entry.resolution) setResolution(entry.resolution);
    if (entry.referenceUrl) {
      setReferenceImage({
        name: copy.controls.uploadedImageDefault,
        previewUrl: entry.referenceUrl,
        url: entry.referenceUrl,
      });
    }
  };

  const savedKeySet = useMemo(
    () => new Set(library.map((item) => String(item.id || item.url))),
    [library],
  );

  const filteredResults = useMemo(() => {
    const q = historyQuery.trim().toLowerCase();
    return results.filter((item) => {
      const key = String(item.id || item.url);
      if (historyFilter === "saved" && !savedKeySet.has(key)) return false;
      if (!q) return true;
      const preset = getStylePresetById(item.styleId);
      const model = getStyleModelById(item.modelId);
      return `${preset.name} ${model.name} ${item.prompt || ""}`
        .toLowerCase()
        .includes(q);
    });
  }, [results, historyFilter, savedKeySet, historyQuery]);

  const { modelProviderTabs, filteredModelCount, modelGroups } = useMemo(() => {
    const providerTabs = [
      { id: "all", label: copy.controls.allModels || "All" },
      ...Object.values(STYLE_PROVIDER_META)
        .filter((meta) => STYLE_MODELS.some((m) => m.providerKey === meta.key))
        .map((meta) => ({ id: meta.key, label: meta.name })),
    ];

    const q = modelSearch.trim().toLowerCase();
    const map = new Map();
    let total = 0;

    for (const model of STYLE_MODELS) {
      if (modelProviderFilter !== "all" && model.providerKey !== modelProviderFilter) {
        continue;
      }
      const meta = STYLE_PROVIDER_META[model.providerKey] || {
        key: model.providerKey,
        name: model.providerKey,
      };
      if (
        q &&
        !`${model.name} ${model.id} ${meta.name} ${model.description || ""}`
          .toLowerCase()
          .includes(q)
      ) {
        continue;
      }
      if (!map.has(meta.key)) {
        map.set(meta.key, { meta, items: [] });
      }
      map.get(meta.key).items.push(model);
      total += 1;
    }

    return {
      modelProviderTabs: providerTabs,
      filteredModelCount: total,
      modelGroups: Array.from(map.values()),
    };
  }, [copy.controls.allModels, modelSearch, modelProviderFilter]);

  const navTabs = [
    { id: "image", label: copy.tabs?.aiModels || "AI Models" },
    { id: "styles", label: copy.tabs?.styles || "Styles", active: true },
    { id: "image-effects", label: copy.tabs?.effects || "Effects" },
    { id: "layers", label: copy.tabs?.layers || "Layers Studio" },
    { id: "cinema", label: copy.tabs?.cinema || "Cinema Studio" },
    { id: "ai-influencer", label: copy.tabs?.aiInfluencer || "AI Influencer" },
  ];

  const renderInlineProgressCard = (isList) => (
    <div
      role="status"
      aria-live="polite"
      className={`flex flex-col overflow-hidden rounded-xl border border-[#edff52]/35 bg-[#101011] light:!border-[#718400]/35 light:!bg-white ${
        isList ? "md:flex-row" : ""
      }`}
    >
      <div
        className={`flex aspect-square w-full flex-col items-center justify-center gap-3 bg-[#0c0c0e] px-4 text-center light:!bg-zinc-50 ${
          isList ? "md:w-64 md:shrink-0" : ""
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
            {copy.workspace.generatingCardTitle}
          </div>
          <div className="text-[11px] tabular-nums text-white/50 light:!text-zinc-500">
            {elapsedTime}s
          </div>
        </div>
      </div>
      <div
        className={`flex flex-1 flex-col justify-between gap-2 border-t border-white/5 bg-black/80 p-3 backdrop-blur-sm light:!border-zinc-100 light:!bg-white ${
          isList ? "md:min-w-0 md:border-l md:border-t-0" : ""
        }`}
      >
        <p className="line-clamp-3 text-xs leading-relaxed text-white/70 light:!text-zinc-700">
          {prompt.trim() || selectedStyle.name}
        </p>
        <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="whitespace-nowrap rounded-lg border border-[#edff52]/20 bg-[#edff52]/10 px-2 py-0.5 text-[10px] font-medium text-[#edff52] light:!border-[#718400]/25 light:!bg-[#718400]/10 light:!text-[#718400]">
              {selectedStyle.name}
            </span>
            <span className="text-[10px] text-white/40 light:!text-zinc-500">
              {selectedModel.name}
            </span>
          </div>
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#edff52] light:!text-[#718400]">
            <FiLoader size={11} className="animate-spin" aria-hidden="true" />
            <span>{elapsedTime}s</span>
          </span>
        </div>
      </div>
    </div>
  );

  return (
    <div className="video-studio-workspace relative flex h-full min-h-0 w-full flex-col overflow-x-hidden overflow-y-auto custom-scrollbar bg-[#09090a] text-white xl:flex-row xl:overflow-hidden light:!bg-slate-50 light:!text-zinc-900">
      <Toaster
        id={STYLES_TOASTER_ID}
        position="top-center"
        toastOptions={{
          duration: 3600,
          style: {
            background: "#141416",
            color: "#ffffff",
            border: "1px solid rgba(255,255,255,0.12)",
            fontSize: "12px",
          },
        }}
      />

      {/* ================================================================= */}
      {/* LEFT SIDEBAR: Styles Controls                                     */}
      {/* ================================================================= */}
      <aside className="relative flex w-full shrink-0 flex-col border-b border-white/[0.08] bg-[#101011] xl:h-full xl:min-h-0 xl:w-[clamp(350px,22vw,425px)] xl:border-b-0 xl:border-r light:!border-zinc-200 light:!bg-white">
        {/* Top Image Section Nav */}
        <nav
          aria-label={copy.studioNavigation}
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
          {/* Style Model Picker Card */}
          <section className="space-y-2" aria-label={copy.controls.modelLabel}>
            <div className="flex items-center gap-1.5">
              <h3 className="text-xs font-medium text-white/55 light:!text-zinc-600">
                {copy.controls.modelLabel}
              </h3>
              <InfoTooltip
                text={selectedModel.description}
                label={selectedModel.name}
              />
            </div>

            <div className="rounded-lg border border-white/[0.08] bg-[#0d0d0e] p-2 light:!border-zinc-200 light:!bg-zinc-50">
              <button
                type="button"
                aria-haspopup="dialog"
                aria-expanded={modelPickerOpen}
                onClick={() => {
                  setStylePickerOpen(false);
                  setModelPickerOpen((prev) => !prev);
                }}
                className={`group/model relative block h-[136px] w-full overflow-hidden rounded-lg border text-left transition-colors ${
                  modelPickerOpen
                    ? "border-[#edff52]/50 light:!border-[#718400]/45"
                    : "border-white/10 hover:border-white/25 light:!border-zinc-200 light:hover:!border-zinc-300"
                }`}
              >
                {modelImgErrorId === selectedModel.id || !selectedModel.previewImageUrl ? (
                  <span className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-[#edff52]/10 via-[#151516] to-[#050505]">
                    <img
                      src={selectedProvider.logo}
                      alt={selectedModel.name}
                      className={`h-10 w-10 object-contain opacity-85 ${
                        selectedProvider.invertDark ? "invert light:invert-0" : ""
                      }`}
                    />
                  </span>
                ) : (
                  <img
                    src={selectedModel.previewImageUrl}
                    alt={selectedModel.name}
                    onError={() => setModelImgErrorId(selectedModel.id)}
                    className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover/model:scale-[1.03]"
                  />
                )}
                <span className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-black/15" />
                <span className="video-model-card-overlay absolute left-3 top-3 rounded border border-white/15 bg-black/45 px-2 py-1 text-[10px] text-white/85 backdrop-blur-sm">
                  {selectedProvider.name}
                </span>
                <span className="video-model-card-overlay absolute right-3 top-3 inline-flex items-center gap-1.5 rounded-lg bg-black/60 px-2.5 py-1.5 text-[11px] font-medium text-white backdrop-blur-sm">
                  {copy.controls.change}
                  <FiArrowDown className="-rotate-90" aria-hidden="true" />
                </span>
                <span className="video-model-card-overlay absolute inset-x-3 bottom-3 truncate text-left text-sm font-medium text-white">
                  {selectedModel.name}
                </span>
              </button>
            </div>
          </section>

          {/* Visual Style Picker Card */}
          <section className="space-y-2" aria-label={copy.controls.styleLabel}>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <h3 className="text-xs font-medium text-white/55 light:!text-zinc-600">
                  {copy.controls.styleLabel}
                </h3>
                <InfoTooltip
                  text={selectedStyle.triggerPhrase}
                  label={selectedStyle.name}
                />
              </div>
              <span className="text-[11px] text-white/45 light:!text-zinc-500">
                {copy.controls.styleCount.replace(
                  "{count}",
                  String(STYLE_PRESETS.length),
                )}
              </span>
            </div>

            <div className="rounded-lg border border-white/[0.08] bg-[#0d0d0e] p-2 light:!border-zinc-200 light:!bg-zinc-50">
              <button
                ref={styleTriggerRef}
                type="button"
                aria-haspopup="dialog"
                aria-expanded={stylePickerOpen}
                onClick={toggleStylePopup}
                className={`group/model relative block h-[136px] w-full overflow-hidden rounded-lg border text-left transition-colors ${
                  stylePickerOpen
                    ? "border-[#edff52]/50 light:!border-[#718400]/45"
                    : "border-white/10 hover:border-white/25 light:!border-zinc-200 light:hover:!border-zinc-300"
                }`}
              >
                <img
                  src={selectedStyle.thumb}
                  alt={selectedStyle.name}
                  className="absolute inset-0 h-full w-full object-cover object-center transition-transform duration-300 group-hover/model:scale-[1.03]"
                />
                <span className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-black/10" />
                <span className="video-model-card-overlay absolute left-3 top-3 rounded border border-white/15 bg-black/45 px-2 py-1 text-[10px] text-white/85 backdrop-blur-sm">
                  {copy.controls.styleBadge}
                </span>
                <span className="video-model-card-overlay absolute right-3 top-3 inline-flex items-center gap-1.5 rounded-lg bg-black/60 px-2.5 py-1.5 text-[11px] font-medium text-white backdrop-blur-sm">
                  {copy.controls.change}
                  <FiArrowDown className="-rotate-90" aria-hidden="true" />
                </span>
                <span className="video-model-card-overlay absolute inset-x-3 bottom-3 truncate text-left text-sm font-medium text-white">
                  {selectedStyle.name}
                </span>
              </button>
            </div>
          </section>

          {/* Prompt ("What to draw") */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="styles-studio-prompt"
                className="text-xs font-medium text-white/80 light:!text-zinc-700"
              >
                {copy.controls.promptLabel}
                <span className="ml-0.5 text-[#edff52] light:!text-[#718400]">
                  *
                </span>
              </label>
              <span className="text-[10px] text-white/40 light:!text-zinc-500">
                Ctrl+Enter
              </span>
            </div>
            <textarea
              ref={promptInputRef}
              id="styles-studio-prompt"
              rows={3}
              maxLength={2000}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                  e.preventDefault();
                  handleGenerate();
                }
              }}
              placeholder={copy.controls.promptPlaceholder}
              className={`w-full resize-y rounded-lg border px-3 py-2 text-xs leading-relaxed text-white outline-none transition placeholder:text-white/30 focus:border-[#edff52]/60 light:!text-zinc-900 light:placeholder:!text-zinc-400 light:focus:!border-[#718400] ${
                validationError && !prompt.trim()
                  ? "border-red-400/70 bg-red-500/[0.06] light:!border-red-500 light:!bg-red-50"
                  : "border-white/10 bg-[#111112] light:!border-zinc-200 light:!bg-white"
              }`}
            />
            <p className="text-[11px] leading-relaxed text-white/40 light:!text-zinc-500">
              {copy.controls.promptHint}
            </p>
          </div>

          {/* Style Strength Slider (for LoRA model) */}
          {selectedModel.supportsLora && (
            <div className="space-y-2 rounded-lg border border-white/[0.08] bg-[#0d0d0e] p-3 light:!border-zinc-200 light:!bg-zinc-50">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <label
                    htmlFor="styles-lora-strength"
                    className="text-xs font-medium text-white/80 light:!text-zinc-700"
                  >
                    {copy.controls.styleStrengthLabel}
                  </label>
                  <InfoTooltip
                    text={copy.controls.styleStrengthHelp}
                    label={copy.controls.styleStrengthLabel}
                  />
                </div>
                <span className="rounded bg-white/[0.08] px-1.5 py-0.5 text-[11px] font-medium tabular-nums text-[#edff52] light:!bg-zinc-200 light:!text-[#718400]">
                  {styleStrength.toFixed(2)}
                </span>
              </div>
              <input
                id="styles-lora-strength"
                type="range"
                min={0.3}
                max={1.2}
                step={0.05}
                value={styleStrength}
                onChange={(e) => setStyleStrength(Number(e.target.value))}
                className="h-1.5 w-full cursor-pointer accent-[#edff52] light:accent-[#718400]"
              />
            </div>
          )}

          {/* Optional Reference Image (for Krea 2 models) */}
          {selectedModel.supportsImageInput && (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-medium text-white/80 light:!text-zinc-700">
                    {copy.controls.referenceLabel}
                  </span>
                  <InfoTooltip
                    text={copy.controls.referenceHint}
                    label={copy.controls.referenceLabel}
                  />
                </div>
                {referenceImage?.url && (
                  <button
                    type="button"
                    onClick={clearReferenceImage}
                    disabled={uploading || generating}
                    className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-red-400 transition hover:text-red-300 light:!text-red-600 disabled:opacity-50"
                  >
                    <FiTrash2 size={11} aria-hidden="true" />
                    <span>{copy.controls.removeImage}</span>
                  </button>
                )}
              </div>

              <input
                ref={imageInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file) handleImageFile(file);
                }}
              />

              {referenceImage ? (
                <div className="space-y-2.5">
                  <div className="overflow-hidden rounded-lg border border-white/10 bg-[#0d0d0e] light:!border-zinc-200 light:!bg-zinc-50">
                    <div className="relative flex max-h-40 items-center justify-center bg-black">
                      <img
                        src={referenceImage.previewUrl || referenceImage.url}
                        alt={referenceImage.name}
                        className="max-h-40 w-full object-contain"
                      />
                      {uploading && (
                        <div className="absolute inset-x-0 bottom-0 bg-black/80 p-3 text-xs font-semibold text-white">
                          <div className="mb-1.5 flex items-center justify-between">
                            <span>{copy.controls.uploading}</span>
                            <span>{uploadProgress}%</span>
                          </div>
                          <div className="h-1.5 overflow-hidden rounded-full bg-white/15">
                            <div
                              className="h-full bg-[#edff52] transition-all"
                              style={{ width: `${uploadProgress}%` }}
                            />
                          </div>
                        </div>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2 border-t border-white/[0.08] px-3 py-1.5 text-[11px] light:!border-zinc-200">
                      <span className="truncate font-medium text-white/75 light:!text-zinc-700">
                        {referenceImage.name}
                      </span>
                      <span className="shrink-0 rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium text-emerald-400 light:!text-emerald-700">
                        {copy.controls.ready}
                      </span>
                    </div>
                  </div>

                  {selectedModel.supportsStrength && (
                    <div className="space-y-2 rounded-lg border border-white/[0.08] bg-[#0d0d0e] p-3 light:!border-zinc-200 light:!bg-zinc-50">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <label
                            htmlFor="styles-image-strength"
                            className="text-xs font-medium text-white/80 light:!text-zinc-700"
                          >
                            {copy.controls.imageStrengthLabel}
                          </label>
                          <InfoTooltip
                            text={copy.controls.imageStrengthHelp}
                            label={copy.controls.imageStrengthLabel}
                          />
                        </div>
                        <span className="rounded bg-white/[0.08] px-1.5 py-0.5 text-[11px] font-medium tabular-nums text-[#edff52] light:!bg-zinc-200 light:!text-[#718400]">
                          {imageStrength.toFixed(2)}
                        </span>
                      </div>
                      <input
                        id="styles-image-strength"
                        type="range"
                        min={0.1}
                        max={1}
                        step={0.05}
                        value={imageStrength}
                        onChange={(e) => setImageStrength(Number(e.target.value))}
                        className="h-1.5 w-full cursor-pointer accent-[#edff52] light:accent-[#718400]"
                      />
                    </div>
                  )}
                </div>
              ) : (
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => !uploading && imageInputRef.current?.click()}
                  onKeyDown={(e) => {
                    if ((e.key === "Enter" || e.key === " ") && !uploading) {
                      e.preventDefault();
                      imageInputRef.current?.click();
                    }
                  }}
                  onDragEnter={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    dragCounterRef.current += 1;
                    if (e.dataTransfer?.items?.length) setIsImageDragging(true);
                  }}
                  onDragLeave={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    dragCounterRef.current -= 1;
                    if (dragCounterRef.current <= 0) {
                      dragCounterRef.current = 0;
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
                    dragCounterRef.current = 0;
                    setIsImageDragging(false);
                    const file = e.dataTransfer?.files?.[0];
                    if (file) handleImageFile(file);
                  }}
                  className={`flex min-h-[86px] cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border border-dashed px-4 py-3 text-center transition ${
                    isImageDragging
                      ? "border-[#edff52] bg-[#edff52]/10 light:!border-[#718400] light:!bg-[#718400]/10"
                      : "border-white/15 bg-[#111112] hover:border-white/30 light:!border-zinc-300 light:!bg-zinc-50 light:hover:!border-zinc-400"
                  }`}
                >
                  <FiUploadCloud
                    size={18}
                    className="text-[#edff52] light:!text-[#718400]"
                    aria-hidden="true"
                  />
                  <span className="text-xs font-medium text-white/80 light:!text-zinc-700">
                    {copy.controls.dropImageTitle}
                  </span>
                  <span className="text-[11px] text-white/45 light:!text-zinc-500">
                    {copy.controls.dropImageSub}
                  </span>
                </div>
              )}

              <UploadedMediaDropdown
                label={copy.controls.uploadedImages}
                type="image"
                items={uploadedImages}
                isSelected={(item) => item.url === referenceImage?.url}
                onSelect={handleSelectFromLibrary}
                onDelete={(item) => {
                  const url = typeof item === "string" ? item : item?.url;
                  if (referenceImage?.url === url) clearReferenceImage();
                  if (url) deleteMedia("images", url);
                }}
                deleteTitle={copy.controls.removeImage}
                defaultName={copy.controls.uploadedImageDefault}
                closeOnSelect
              />
            </div>
          )}

          {/* Enhance prompt toggle (for prompt-enhancing models) */}
          {(selectedModel.supportsEnhancePrompt ||
            selectedModel.supportsPromptExtend) && (
            <div className="rounded-lg border border-white/[0.08] bg-[#0d0d0e] p-3 light:!border-zinc-200 light:!bg-zinc-50">
              <StudioSwitch
                checked={enhancePrompt}
                onChange={setEnhancePrompt}
                label={copy.controls.enhancePromptLabel}
                help={copy.controls.enhancePromptHelp}
              />
            </div>
          )}

          {/* Aspect Ratio & Resolution Dropdowns */}
          {(Array.isArray(selectedModel.aspectRatios) ||
            Array.isArray(selectedModel.resolutions)) && (
            <div
              className={`grid gap-2.5 ${
                Array.isArray(selectedModel.aspectRatios) &&
                Array.isArray(selectedModel.resolutions)
                  ? "grid-cols-2"
                  : "grid-cols-1"
              }`}
            >
              {Array.isArray(selectedModel.aspectRatios) && (
                <SidebarSelectDropdown
                  label={copy.controls.aspectRatioLabel}
                  value={aspectRatio}
                  options={selectedModel.aspectRatios.map((ratioOpt) => ({
                    value: ratioOpt,
                    label: ratioOpt,
                  }))}
                  onChange={setAspectRatio}
                  openUpward
                  showAspectGlyph
                />
              )}

              {Array.isArray(selectedModel.resolutions) && (
                <SidebarSelectDropdown
                  label={copy.controls.resolutionLabel}
                  value={resolution}
                  options={selectedModel.resolutions.map((resOpt) => ({
                    value: resOpt,
                    label: resOpt.toUpperCase(),
                  }))}
                  onChange={setResolution}
                  openUpward
                />
              )}
            </div>
          )}

          {/* Seed */}
          {selectedModel.supportsSeed && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <label
                    htmlFor="styles-studio-seed"
                    className="text-xs font-medium text-white/80 light:!text-zinc-700"
                  >
                    {copy.controls.seedLabel}
                  </label>
                  <InfoTooltip
                    text={copy.controls.seedHelp}
                    label={copy.controls.seedLabel}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setSeed(-1)}
                  className="text-[11px] font-medium text-white/50 transition hover:text-[#edff52] light:!text-zinc-500 light:hover:!text-[#718400]"
                >
                  {copy.controls.seedRandom}
                </button>
              </div>
              <input
                id="styles-studio-seed"
                type="number"
                min={-1}
                max={2147483647}
                value={seed}
                onChange={(e) => {
                  const raw = e.target.value;
                  if (raw === "" || raw === "-") {
                    setSeed(-1);
                    return;
                  }
                  const parsed = Number(raw);
                  if (Number.isFinite(parsed)) setSeed(Math.trunc(parsed));
                }}
                className="h-9 w-full rounded-lg border border-white/10 bg-[#111112] px-3 text-xs tabular-nums text-white outline-none transition focus:border-[#edff52]/60 light:!border-zinc-200 light:!bg-white light:!text-zinc-900 light:focus:!border-[#718400]"
              />
            </div>
          )}
        </div>

        {/* Model Picker Overlay Drawer */}
        {modelPickerOpen && (
          <div
            role="dialog"
            aria-label={copy.controls.selectModel}
            onClick={(e) => e.stopPropagation()}
            className="fixed inset-x-0 top-[112px] bottom-[77px] z-[80] flex min-h-0 flex-col overflow-hidden bg-[#0c0c0f] p-4 xl:absolute xl:inset-x-0 xl:top-12 xl:bottom-[77px] xl:z-50 light:!bg-white"
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-white/65 light:!text-zinc-600">
                {copy.controls.selectModel}
              </span>
              <button
                type="button"
                aria-label={copy.actions.close}
                onClick={() => setModelPickerOpen(false)}
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-white/55 transition hover:bg-white/5 hover:text-white light:!text-zinc-500 light:hover:!bg-zinc-100 light:hover:!text-zinc-900"
              >
                <FiX size={15} aria-hidden="true" />
              </button>
            </div>

            <div className="flex min-h-0 min-w-0 max-w-full flex-1 flex-col gap-2 overflow-hidden">
              <div className="shrink-0 space-y-2 border-b border-white/5 px-1 pb-2 light:!border-zinc-200">
                <div className="flex min-w-0 gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                  {modelProviderTabs.map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      aria-pressed={modelProviderFilter === tab.id}
                      onClick={() => setModelProviderFilter(tab.id)}
                      className={`shrink-0 rounded-lg border px-2.5 py-1.5 text-[10px] font-medium transition-colors ${
                        modelProviderFilter === tab.id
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
                    placeholder={copy.controls.searchModels}
                    aria-label={copy.controls.searchModels}
                    value={modelSearch}
                    onChange={(e) => setModelSearch(e.target.value)}
                    onClick={(e) => e.stopPropagation()}
                    className="video-model-search-input min-w-0 w-full border-none bg-transparent p-0 text-xs text-white outline-none focus:ring-0 placeholder:text-white/35 light:!text-zinc-900 light:placeholder:!text-zinc-400"
                  />
                </label>
              </div>

              <div className="flex shrink-0 items-center justify-between px-2 py-1 text-xs font-medium text-secondary">
                <span>
                  {(
                    modelProviderTabs.find((t) => t.id === modelProviderFilter) ||
                    modelProviderTabs[0]
                  ).label}{" "}
                  {copy.controls.modelsSuffix || "models"}
                </span>
                <span className="rounded-full bg-white/[0.06] px-1.5 py-0.5 text-[10px] text-white/50 light:!bg-zinc-100 light:!text-zinc-500">
                  {filteredModelCount}
                </span>
              </div>

              <div className="custom-scrollbar flex min-h-0 min-w-0 flex-1 flex-col gap-2 overflow-y-auto overflow-x-hidden pr-1 pb-2">
                {modelGroups.length === 0 ? (
                  <div className="py-6 text-center text-xs text-white/40 light:!text-zinc-500">
                    {copy.controls.noModelsFound || "No models match your search."}
                  </div>
                ) : (
                  modelGroups.map(({ meta, items }) => {
                    const isExpanded =
                      Boolean(modelSearch.trim()) || !collapsedProviders[meta.key];
                    const groupDomId = `styles-model-provider-${meta.key}`;
                    return (
                      <section
                        key={meta.key}
                        className="shrink-0 overflow-hidden rounded-lg border border-white/[0.08] bg-[#111112] light:!border-zinc-200 light:!bg-white"
                      >
                        <button
                          type="button"
                          aria-expanded={isExpanded}
                          aria-controls={groupDomId}
                          aria-label={`${meta.name}, ${items.length} ${copy.controls.modelsSuffix || "models"}`}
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
                                className={`h-full w-full object-contain p-1 ${
                                  meta.invertDark ? "invert light:invert-0" : ""
                                }`}
                              />
                            ) : (
                              <span>{meta.shortText || meta.name.slice(0, 2).toUpperCase()}</span>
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
                              const isSelected = model.id === selectedModel.id;
                              return (
                                <button
                                  key={model.id}
                                  type="button"
                                  aria-pressed={isSelected}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setSelectedModelId(model.id);
                                    setModelPickerOpen(false);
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
        )}

        {/* Floating Style Picker Popup (5-col portrait cards) */}
        {stylePickerOpen && (
          <>
            <div
              className="fixed inset-0 z-[85] bg-black/40 backdrop-blur-[1px]"
              onClick={() => setStylePickerOpen(false)}
              aria-hidden="true"
            />
            <div
              role="dialog"
              aria-label={copy.controls.selectStyle}
              style={stylePopupStyle || undefined}
              onClick={(e) => e.stopPropagation()}
              className={`fixed z-[90] flex flex-col overflow-hidden rounded-xl border border-white/[0.08] bg-[#111113] p-3.5 shadow-[0_20px_60px_rgba(0,0,0,0.7)] light:!border-zinc-200 light:!bg-white light:!shadow-2xl ${
                stylePopupStyle
                  ? ""
                  : "inset-x-4 top-[84px] max-h-[calc(100vh-104px)]"
              }`}
            >
              <div className="mb-3 flex shrink-0 items-center justify-between px-0.5">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-white/45 light:!text-zinc-500">
                  {copy.controls.selectStyle}
                </span>
                <button
                  type="button"
                  onClick={() => setStylePickerOpen(false)}
                  aria-label={copy.actions.close}
                  className="flex h-6 w-6 items-center justify-center rounded-md text-white/45 transition hover:bg-white/10 hover:text-white light:!text-zinc-500 light:hover:!bg-zinc-100 light:hover:!text-zinc-900"
                >
                  <FiX size={14} aria-hidden="true" />
                </button>
              </div>
              <div className="custom-scrollbar min-h-0 flex-1 overflow-y-auto pr-0.5">
                <div className="grid grid-cols-2 gap-x-2.5 gap-y-3 sm:grid-cols-3 md:grid-cols-5">
                  {STYLE_PRESETS.map((preset) => {
                    const isSelected = preset.id === selectedStyle.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => updateStyle(preset.id)}
                        className="group flex min-w-0 flex-col text-left focus:outline-none"
                      >
                        <span
                          className={`relative block aspect-[3/4] w-full overflow-hidden rounded-lg bg-[#09090a] transition light:!bg-zinc-100 ${
                            isSelected
                              ? "border-2 border-[#edff52] light:!border-[#718400]"
                              : "border border-white/[0.06] group-hover:border-white/25 light:!border-zinc-200 light:group-hover:!border-zinc-400"
                          }`}
                        >
                          <img
                            src={preset.thumb}
                            alt={preset.name}
                            loading="lazy"
                            className="h-full w-full object-cover object-center transition-transform duration-300 group-hover:scale-[1.03]"
                          />
                        </span>
                        <span
                          className={`mt-1.5 block w-full truncate text-xs ${
                            isSelected
                              ? "font-semibold text-white light:!text-zinc-950"
                              : "font-medium text-white/65 group-hover:text-white light:!text-zinc-600 light:group-hover:!text-zinc-900"
                          }`}
                        >
                          {preset.name}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </>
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
            disabled={generating || uploading}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#edff52] px-4 text-sm font-medium text-black transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {generating ? (
              <>
                <FiLoader className="animate-spin" aria-hidden="true" />
                <span>{selectedStyle.name}...</span>
              </>
            ) : (
              <>
                <FiSliders aria-hidden="true" />
                <span>{copy.controls.generateButton}</span>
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
              <span>{copy.workspace.historyTab}</span>
              {results.length > 0 && (
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] leading-none ${
                    workspaceView === "history"
                      ? "bg-black/15 text-black"
                      : "bg-white/10 text-white/70 light:!bg-zinc-200 light:!text-zinc-700"
                  }`}
                >
                  {results.length}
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
              <span>{copy.workspace.libraryTab}</span>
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
              <span>{copy.workspace.howItWorksTab}</span>
            </button>
          </div>
        </div>

        {/* Scrollable Right Content */}
        <div className="custom-scrollbar min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6">
          {/* HISTORY VIEW */}
          {workspaceView === "history" && (
            <section className="space-y-4">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h2 className="text-lg font-medium tracking-tight">
                    {copy.workspace.historyTitle}
                  </h2>
                  <p className="mt-1 text-xs leading-5 text-white/50 light:!text-zinc-600">
                    {copy.workspace.historySubtitle}
                  </p>
                </div>
                <span className="text-xs text-white/45 light:!text-zinc-500">
                  {copy.workspace.resultCount.replace(
                    "{count}",
                    String(filteredResults.length),
                  )}
                </span>
              </div>

              {(results.length > 0 || generating) && (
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

              {results.length === 0 && !generating ? (
                <div className="flex min-h-[340px] flex-col items-center justify-center rounded-xl border border-dashed border-white/[0.08] bg-[#101011] px-6 py-12 text-center light:!border-zinc-200 light:!bg-white">
                  <FiImage
                    size={28}
                    className="text-[#edff52]/80 light:!text-[#718400]"
                    aria-hidden="true"
                  />
                  <h3 className="mt-3 text-sm font-medium text-white light:!text-zinc-900">
                    {copy.workspace.emptyHistoryTitle}
                  </h3>
                  <p className="mt-1 max-w-md text-xs leading-relaxed text-white/50 light:!text-zinc-600">
                    {copy.workspace.emptyHistoryBody}
                  </p>
                  <button
                    type="button"
                    onClick={() => promptInputRef.current?.focus()}
                    className="mt-4 inline-flex h-9 items-center gap-2 rounded-lg bg-[#edff52] px-4 text-xs font-medium text-black"
                  >
                    {copy.workspace.createFirst}
                  </button>
                </div>
              ) : filteredResults.length === 0 && !generating ? (
                <div className="flex min-h-[240px] flex-col items-center justify-center rounded-xl border border-white/[0.08] bg-[#101011] px-6 py-10 text-center light:!border-zinc-200 light:!bg-white">
                  <h3 className="text-sm font-medium text-white light:!text-zinc-900">
                    {copy.workspace.noMatches}
                  </h3>
                  <p className="mt-1 text-xs text-white/50 light:!text-zinc-600">
                    {copy.workspace.noMatchesDescription}
                  </p>
                </div>
              ) : (
                <div
                  className={`grid w-full grid-cols-1 gap-3 pb-6 ${
                    historyLayout === "grid" ? "md:grid-cols-2 2xl:grid-cols-3" : ""
                  }`}
                >
                  {generating && renderInlineProgressCard(historyLayout === "list")}

                  {filteredResults.map((entry, idx) => {
                    const key = String(entry.id || entry.url);
                    const preset = getStylePresetById(entry.styleId);
                    const model = getStyleModelById(entry.modelId);
                    const isSaved = savedKeySet.has(key);
                    const isArmed = armedDeleteId === key;
                    const isList = historyLayout === "list";

                    return (
                      <div
                        key={`${key}-${idx}`}
                        onClick={() => setFullscreenImage(entry)}
                        className={`group relative flex cursor-pointer flex-col overflow-hidden rounded-xl border border-white/[0.08] bg-[#101011] transition-colors hover:border-white/20 light:!border-zinc-200 light:!bg-white ${
                          isList ? "md:flex-row" : ""
                        }`}
                      >
                        <img
                          src={entry.url}
                          alt={entry.prompt || preset.name}
                          className={`aspect-square w-full bg-black/40 object-cover transition-opacity hover:opacity-85 light:!bg-zinc-100 ${
                            isList ? "md:w-64 md:shrink-0" : ""
                          }`}
                        />

                        {/* Overlay actions matching Image / AI Influencer Studios */}
                        <div className="absolute right-2 top-2 hidden flex-col gap-2 opacity-0 transition-opacity group-hover:opacity-100 md:flex">
                          <GenerationCopyButtons
                            prompt={entry.prompt}
                            imageUrl={entry.url}
                            onCopyError={(msg) =>
                              toast.error(msg, { toasterId: STYLES_TOASTER_ID })
                            }
                          />
                          <button
                            type="button"
                            title={copy.actions.download}
                            aria-label={copy.actions.download}
                            onClick={(e) => {
                              e.stopPropagation();
                              downloadFile(
                                entry.url,
                                `style-${preset.id}-${entry.id || idx}.png`,
                              );
                            }}
                            className="flex h-8 w-8 items-center justify-center rounded-full border border-white/10 bg-black/60 text-white backdrop-blur-md transition-all hover:bg-[#edff52] hover:text-black light:!text-white light:hover:!text-black"
                          >
                            <FiDownload size={13} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            title={
                              isArmed
                                ? copy.actions.confirmDelete
                                : copy.actions.delete
                            }
                            aria-label={
                              isArmed
                                ? copy.actions.confirmDelete
                                : copy.actions.delete
                            }
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteEntry(entry);
                            }}
                            className={`flex h-8 w-8 items-center justify-center rounded-lg border transition ${
                              isArmed
                                ? "border-red-400 bg-red-500 text-white"
                                : "border-white/10 bg-black/60 text-red-300 hover:border-red-400/40 hover:bg-red-500 hover:text-white light:!text-red-300"
                            }`}
                          >
                            {isArmed ? (
                              <FiCheck size={13} aria-hidden="true" />
                            ) : (
                              <FiTrash2 size={13} aria-hidden="true" />
                            )}
                          </button>
                        </div>

                        <MobileGenerationActions
                          prompt={entry.prompt}
                          imageUrl={entry.url}
                          onCopyError={(msg) =>
                            toast.error(msg, { toasterId: STYLES_TOASTER_ID })
                          }
                          actions={[
                            {
                              kind: "remix",
                              label: copy.workspace.reuse,
                              onSelect: () => reuseEntry(entry),
                            },
                            {
                              kind: "download",
                              label: copy.actions.download,
                              onSelect: () =>
                                downloadFile(
                                  entry.url,
                                  `style-${preset.id}-${entry.id || idx}.png`,
                                ),
                            },
                            {
                              kind: "delete",
                              label: copy.actions.delete,
                              danger: true,
                              onSelect: () => handleDeleteEntry(entry),
                            },
                          ]}
                        />

                        {/* Prompt & Details footer */}
                        <div
                          className={`flex flex-1 flex-col justify-between gap-2 border-t border-white/5 bg-black/80 p-3 backdrop-blur-sm light:!border-zinc-100 light:!bg-white ${
                            isList ? "md:min-w-0 md:border-l md:border-t-0" : ""
                          }`}
                        >
                          <p
                            className="line-clamp-3 text-xs leading-relaxed text-white/70 light:!text-zinc-700"
                            title={entry.prompt}
                          >
                            {entry.prompt || preset.name}
                          </p>
                          <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="whitespace-nowrap rounded-lg border border-[#edff52]/20 bg-[#edff52]/10 px-2 py-0.5 text-[10px] font-medium text-[#edff52] light:!border-[#718400]/25 light:!bg-[#718400]/10 light:!text-[#718400]">
                                {preset.name}
                              </span>
                              <span className="text-[10px] text-white/40 light:!text-zinc-500">
                                {model.name}
                                {entry.aspectRatio ? ` · ${entry.aspectRatio}` : ""}
                                {entry.resolution ? ` · ${entry.resolution.toUpperCase()}` : ""}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                title={copy.workspace.reuse}
                                aria-label={copy.workspace.reuse}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  reuseEntry(entry);
                                }}
                                className="inline-flex h-7 items-center gap-1 rounded-lg border border-white/10 px-2 text-[11px] text-white/55 transition hover:border-white/20 hover:text-white light:!border-zinc-200 light:!text-zinc-600 light:hover:!border-zinc-300 light:hover:!text-zinc-900"
                              >
                                <FiRepeat size={11} aria-hidden="true" />
                                <span>{copy.workspace.reuse}</span>
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleSaveEntry(entry);
                                }}
                                aria-label={
                                  isSaved ? copy.actions.saved : copy.actions.save
                                }
                                className={`inline-flex h-7 items-center gap-1.5 rounded-lg border px-2 text-[11px] transition ${
                                  isSaved
                                    ? "border-[#edff52]/30 bg-[#edff52]/[0.08] text-[#edff52] light:!border-[#718400]/30 light:!bg-[#718400]/10 light:!text-[#718400]"
                                    : "border-white/10 text-white/55 hover:border-white/20 hover:text-white light:!border-zinc-200 light:!text-zinc-600 light:hover:!border-zinc-300 light:hover:!text-zinc-900"
                                }`}
                              >
                                {isSaved ? (
                                  <FiCheck size={11} aria-hidden="true" />
                                ) : (
                                  <FiBookmark size={11} aria-hidden="true" />
                                )}
                                <span>
                                  {isSaved
                                    ? copy.actions.saved
                                    : copy.actions.save}
                                </span>
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* LIBRARY VIEW */}
          {workspaceView === "library" && (
            <div className="space-y-6 pb-8">
              {/* Featured Style Hero Card */}
              <section
                className="grid overflow-hidden rounded-xl border border-white/[0.08] bg-[#111112] light:!border-zinc-200 light:!bg-white lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]"
                aria-labelledby="styles-library-featured-title"
              >
                <div className="flex min-w-0 flex-col justify-center p-5 sm:p-7">
                  <span className="mb-3 w-fit rounded border border-white/10 px-2 py-1 text-[10px] font-medium text-white/50 light:!border-zinc-200 light:!text-zinc-500">
                    {copy.workspace.featuredStyle}
                  </span>
                  <h1
                    id="styles-library-featured-title"
                    className="max-w-xl text-3xl font-semibold uppercase leading-[1.02] tracking-tight sm:text-5xl"
                  >
                    {selectedStyle.name}
                  </h1>
                  <p className="mt-3 max-w-xl text-sm leading-6 text-white/55 light:!text-zinc-600">
                    {selectedStyle.stylePrompt}
                  </p>
                  <div className="mt-5 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        promptInputRef.current?.focus();
                        toast.success(copy.messages.loadedStyle, {
                          toasterId: STYLES_TOASTER_ID,
                        });
                      }}
                      className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#edff52] px-3.5 text-xs font-medium text-black transition hover:brightness-95"
                    >
                      {copy.workspace.useStyle}
                    </button>
                    <button
                      type="button"
                      onClick={() => setWorkspaceView("how")}
                      className="inline-flex h-9 items-center gap-2 rounded-lg border border-white/10 px-3.5 text-xs font-medium text-white/75 transition hover:border-white/20 hover:text-white light:!border-zinc-200 light:!text-zinc-700 light:hover:!bg-zinc-50"
                    >
                      {copy.workspace.howItWorksTab}
                      <FiInfo aria-hidden="true" />
                    </button>
                  </div>
                </div>
                <div className="relative min-h-[240px] overflow-hidden bg-black sm:min-h-[320px]">
                  <img
                    src={selectedStyle.thumb}
                    alt={selectedStyle.name}
                    className="absolute inset-0 h-full w-full object-cover"
                  />
                  <span className="video-model-card-overlay absolute left-3 top-3 rounded bg-black/60 px-2 py-1 text-[10px] text-white backdrop-blur-sm light:!text-white">
                    {selectedProvider.name} · {selectedModel.name}
                  </span>
                </div>
              </section>

              {/* More Like This: 9 Styles */}
              <section aria-labelledby="styles-library-grid-title">
                <div className="mb-2.5 flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <h2
                      id="styles-library-grid-title"
                      className="text-2xl font-semibold uppercase tracking-tight"
                    >
                      {copy.workspace.moreLikeThis}
                    </h2>
                    <p className="mt-1 text-xs leading-5 text-white/50 light:!text-zinc-600">
                      {copy.workspace.exploreStylesSubtitle}
                    </p>
                  </div>
                  <span className="text-xs text-white/40 light:!text-zinc-500">
                    {copy.controls.styleCount.replace(
                      "{count}",
                      String(STYLE_PRESETS.length),
                    )}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                  {STYLE_PRESETS.map((preset) => {
                    const isSelected = preset.id === selectedStyle.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => updateStyle(preset.id)}
                        className={`group relative isolate block w-full overflow-hidden rounded-xl border bg-[#111112] text-left transition [contain:paint] light:!bg-white ${
                          isSelected
                            ? "border-[#edff52] ring-1 ring-[#edff52]/40 light:!border-[#718400] light:!ring-[#718400]/30"
                            : "border-white/[0.08] hover:border-white/20 light:!border-zinc-200 light:hover:!border-zinc-300"
                        }`}
                      >
                        <span className="relative isolate block aspect-[3/4] overflow-hidden bg-black [contain:paint]">
                          <img
                            src={preset.thumb}
                            alt={preset.name}
                            loading="lazy"
                            className="absolute inset-0 h-full w-full object-cover object-center transition-transform duration-300 group-hover:scale-[1.03]"
                          />
                          <span className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-black/5 to-transparent opacity-80 transition group-hover:opacity-100" />
                          <span className="video-model-preview-caption absolute inset-x-0 bottom-0 block truncate px-3 pb-3 pt-8 text-xs font-medium text-white light:[&.video-model-preview-caption]:!text-white">
                            {preset.name}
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
            </div>
          )}

          {/* HOW IT WORKS VIEW */}
          {workspaceView === "how" && (
            <div className="max-w-4xl space-y-6 pb-8">
              <div>
                <h2 className="text-lg font-medium tracking-tight">
                  {copy.howItWorks.title}
                </h2>
                <p className="mt-1 text-xs leading-5 text-white/55 light:!text-zinc-600">
                  {copy.howItWorks.subtitle}
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                {copy.howItWorks.steps.map((step) => (
                  <article
                    key={step.title}
                    className="rounded-xl border border-white/[0.08] bg-[#101011] p-4 light:!border-zinc-200 light:!bg-white"
                  >
                    <h3 className="text-xs font-semibold text-[#edff52] light:!text-[#718400]">
                      {step.title}
                    </h3>
                    <p className="mt-2 text-xs leading-relaxed text-white/60 light:!text-zinc-600">
                      {step.description}
                    </p>
                  </article>
                ))}
              </div>

              <div className="space-y-3">
                <h3 className="text-sm font-medium text-white light:!text-zinc-900">
                  {copy.howItWorks.modelsHeading}
                </h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {STYLE_MODELS.map((model) => {
                    const provider = STYLE_PROVIDER_META[model.providerKey];
                    return (
                      <div
                        key={model.id}
                        className="flex items-start gap-3 rounded-xl border border-white/[0.08] bg-[#101011] p-3.5 light:!border-zinc-200 light:!bg-white"
                      >
                        <img
                          src={provider?.logo}
                          alt={provider?.name}
                          className={`h-8 w-8 shrink-0 rounded-lg bg-black/30 object-contain p-1 light:!bg-zinc-100 ${
                            provider?.invertDark ? "invert light:invert-0" : ""
                          }`}
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-semibold text-white light:!text-zinc-900">
                              {model.name}
                            </span>
                            <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-white/70 light:!bg-zinc-100 light:!text-zinc-700">
                              {model.badge}
                            </span>
                          </div>
                          <p className="mt-1 text-[11px] leading-relaxed text-white/55 light:!text-zinc-600">
                            {model.description}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      </main>

      {/* Fullscreen Image Lightbox */}
      {fullscreenImage && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setFullscreenImage(null)}
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-white/15 bg-[#101011] shadow-2xl light:!border-zinc-200 light:!bg-white"
          >
            <img
              src={fullscreenImage.url}
              alt={fullscreenImage.prompt || getStylePresetById(fullscreenImage.styleId).name}
              className="max-h-[75vh] w-full bg-black object-contain"
            />
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 px-4 py-3 light:!border-zinc-200">
              <span className="text-xs font-medium text-white light:!text-zinc-900">
                {getStylePresetById(fullscreenImage.styleId).name} ·{" "}
                {getStyleModelById(fullscreenImage.modelId).name}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    downloadFile(
                      fullscreenImage.url,
                      `style-${fullscreenImage.styleId}.png`,
                    )
                  }
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#edff52] px-3 text-xs font-medium text-black"
                >
                  <FiDownload size={13} aria-hidden="true" />
                  <span>{copy.actions.download}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setFullscreenImage(null)}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-white/15 px-3 text-xs text-white/80 hover:text-white light:!border-zinc-200 light:!text-zinc-700"
                >
                  <FiX size={13} aria-hidden="true" />
                  <span>{copy.actions.close}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
