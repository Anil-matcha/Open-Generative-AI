"use client";

import { useState, useEffect, useRef, useCallback, useMemo, useId } from "react";
import toast, { Toaster } from "react-hot-toast";
import {
  FiArrowUpRight,
  FiBookmark,
  FiCheck,
  FiChevronDown,
  FiCircle,
  FiClock,
  FiCopy,
  FiCrop,
  FiDownload,
  FiEdit2,
  FiGrid,
  FiImage,
  FiInfo,
  FiLayers,
  FiList,
  FiLoader,
  FiMinus,
  FiMousePointer,
  FiMove,
  FiPlus,
  FiRotateCcw,
  FiRotateCw,
  FiSearch,
  FiSliders,
  FiSquare,
  FiTrash2,
  FiUploadCloud,
  FiX,
  FiZap,
} from "react-icons/fi";
import { LuEraser, LuLasso } from "react-icons/lu";
import {
  decomposeLayers,
  uploadFile,
  generateI2I,
  upscaleImage,
  removeBackground,
  expandImage,
} from "../muapi.js";
import { formatErrorMessage } from "../utils/formatError.js";
import UploadedMediaDropdown, {
  useUploadedMediaLibrary,
} from "./UploadedMediaDropdown.jsx";
import { scopedPersistKey, migrateLegacyPersistKey } from "../persistKey.js";
import MobileGenerationActions from "./MobileGenerationActions.jsx";
import en from "../messages/en/layersStudio.json";
import zh from "../messages/zh/layersStudio.json";
import cs from "../messages/cs/layersStudio.json";
import { resolveCopy } from "../i18nUtils";

const UPSCALE_MODELS = [
  {
    id: "topaz-image-upscale",
    name: "Topaz",
    subtitle: "The default model for general-purpose...",
  },
  {
    id: "seedvr2-image-upscale",
    name: "SeedVR2",
    subtitle: "Diffusion-transformer super-resolution (up to 8K)",
  },
  {
    id: "ai-image-upscaler",
    name: "AI Upscaler",
    subtitle: "Fast 1-click automatic super-resolution",
  },
];

const DEFAULT_SAMPLE_IMAGE =
  "https://d3adwkbyhxyrtq.cloudfront.net/webassets/videomodels/sdxl-image.avif";

const PRESET_COLORS = [
  "#ffffff",
  "#22c55e",
  "#eab308",
  "#ef4444",
  "#14b8a6",
  "#38bdf8",
  "#ec4899",
  "#000000",
];

const DEFAULT_COLOR_GRADING = {
  colorCorrect: {
    temp: 0,
    hue: 0.0,
    saturation: 0,
    contrast: 0,
    splitTone: 0.0,
  },
  softenDetails: { radius: 0, detail: 0.0 },
  bloom: { radius: 0, bright: 4.0, fade: 0.0, blend: "Screen" },
  halation: { strength: 0.0, threshold: 0.0, radius: 0 },
  lensInstructions: {
    strength: 0.0,
    radius: 0,
    vignette: 0.0,
    distortion: 0.0,
  },
  exposure: { stops: 0.0 },
  filmGrain: { strength: 0.0, bias: 0.0, size: "16mm" },
};

const COLOR_GRADING_SECTIONS = [
  {
    key: "colorCorrect",
    title: "Color Correct",
    sliders: [
      { key: "temp", label: "Temp", min: -100, max: 100, step: 1, decimals: 0 },
      { key: "hue", label: "Hue", min: -180, max: 180, step: 0.5, decimals: 1 },
      { key: "saturation", label: "Saturation", min: -100, max: 100, step: 1, decimals: 0 },
      { key: "contrast", label: "Contrast", min: -100, max: 100, step: 1, decimals: 0 },
      { key: "splitTone", label: "Split Tone", min: 0, max: 1, step: 0.05, decimals: 1 },
    ],
  },
  {
    key: "softenDetails",
    title: "Soften Details",
    sliders: [
      { key: "radius", label: "Radius", min: 0, max: 50, step: 1, decimals: 0 },
      { key: "detail", label: "Detail", min: 0, max: 1, step: 0.05, decimals: 2 },
    ],
  },
  {
    key: "bloom",
    title: "Bloom",
    sliders: [
      { key: "radius", label: "Radius", min: 0, max: 50, step: 1, decimals: 0 },
      { key: "bright", label: "Bright", min: 0, max: 10, step: 0.5, decimals: 1 },
      { key: "fade", label: "Fade", min: 0, max: 1, step: 0.05, decimals: 2 },
    ],
    toggle: { key: "blend", label: "Blend", options: ["Screen", "Soft Light"] },
  },
  {
    key: "halation",
    title: "Halation",
    sliders: [
      { key: "strength", label: "Strength", min: 0, max: 1, step: 0.05, decimals: 2 },
      { key: "threshold", label: "Threshold", min: 0, max: 1, step: 0.05, decimals: 2 },
      { key: "radius", label: "Radius", min: 0, max: 50, step: 1, decimals: 0 },
    ],
  },
  {
    key: "lensInstructions",
    title: "Lens Instructions",
    sliders: [
      { key: "strength", label: "Strength", min: 0, max: 1, step: 0.01, decimals: 3 },
      { key: "radius", label: "Radius", min: 0, max: 50, step: 1, decimals: 0 },
      { key: "vignette", label: "Vignette", min: 0, max: 1, step: 0.05, decimals: 2 },
      { key: "distortion", label: "Distortion", min: -1, max: 1, step: 0.05, decimals: 2 },
    ],
  },
  {
    key: "exposure",
    title: "Exposure",
    sliders: [
      { key: "stops", label: "Stops", min: -5, max: 5, step: 0.1, decimals: 2 },
    ],
  },
  {
    key: "filmGrain",
    title: "Film Grain",
    sliders: [
      { key: "strength", label: "Strength", min: 0, max: 1, step: 0.05, decimals: 2 },
      { key: "bias", label: "Bias", min: 0, max: 1, step: 0.05, decimals: 2 },
    ],
    toggle: { key: "size", label: "Size", options: ["35mm", "16mm", "8mm"] },
  },
];

const CHECKERBOARD_STYLE = {
  backgroundImage:
    "linear-gradient(45deg, rgba(128,128,128,0.16) 25%, transparent 25%), linear-gradient(-45deg, rgba(128,128,128,0.16) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, rgba(128,128,128,0.16) 75%), linear-gradient(-45deg, transparent 75%, rgba(128,128,128,0.16) 75%)",
  backgroundSize: "14px 14px",
  backgroundPosition: "0 0, 0 7px, 7px -7px, -7px 0px",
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
    if (!context) throw new Error("Could not create an image clipboard canvas.");
    context.drawImage(image, 0, 0);
    return await new Promise((resolve, reject) => {
      canvas.toBlob(
        (blob) =>
          blob ? resolve(blob) : reject(new Error("Could not convert image to PNG.")),
        "image/png",
      );
    });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

// ---------------------------------------------------------------------------
// Viewport-safe 'i' Info Tooltip (inverted contrast per theme)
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

function FieldLabel({ label, description, compact = false, htmlFor }) {
  return (
    <div className="flex min-w-0 items-center gap-1.5">
      <label
        htmlFor={htmlFor}
        className={`${compact ? "text-[11px]" : "text-xs"} truncate font-medium text-white/65 light:!text-zinc-600`}
      >
        {label}
      </label>
      <InfoTooltip text={description} label={label} />
    </div>
  );
}

function LassoIcon() {
  return <LuLasso size={14} aria-hidden="true" />;
}

function EraserIcon() {
  return <LuEraser size={14} aria-hidden="true" />;
}

export default function LayersStudio({
  apiKey,
  droppedFiles,
  onFilesHandled,
  onNavigateTab,
  onGenerationStart,
  onGenerationEnd,
  onGenerationComplete,
  onGenerationError,
  historyItems,
  locale = "en",
}) {
  const copy = useMemo(() => resolveCopy(en, { zh, cs }[locale], locale), [locale]);
  const LEGACY_HISTORY_KEY = "hg_layers_studio_history_v1";
  const HISTORY_PERSIST_KEY = scopedPersistKey(LEGACY_HISTORY_KEY, apiKey);
  const LIBRARY_PERSIST_KEY = scopedPersistKey("hg_layers_studio_library_v1", apiKey);

  useEffect(() => {
    migrateLegacyPersistKey(LEGACY_HISTORY_KEY, HISTORY_PERSIST_KEY);
  }, [HISTORY_PERSIST_KEY]);

  // Workspace view: default 'library' keeps the Interactive Canvas visible immediately
  const [workspaceView, setWorkspaceView] = useState("library"); // 'history' | 'library' | 'how'
  const [historyFilter, setHistoryFilter] = useState("all"); // 'all' | 'saved'
  const [historyQuery, setHistoryQuery] = useState("");
  const [historyLayout, setHistoryLayout] = useState("grid");
  const [internalHistory, setInternalHistory] = useState([]);
  const [restoredHistoryKey, setRestoredHistoryKey] = useState(null);
  const [savedLibrary, setSavedLibrary] = useState([]);
  const [restoredLibraryKey, setRestoredLibraryKey] = useState(null);
  const [armedDeleteId, setArmedDeleteId] = useState(null);
  const [copiedPromptIndex, setCopiedPromptIndex] = useState(null);
  const [copiedImageIndex, setCopiedImageIndex] = useState(null);
  const [fullscreenUrl, setFullscreenUrl] = useState(null);

  // Main canvas & image state
  const [currentImageUrl, setCurrentImageUrl] = useState(DEFAULT_SAMPLE_IMAGE);
  const [prompt, setPrompt] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [validationError, setValidationError] = useState(null);
  const [generateError, setGenerateError] = useState(null);

  // Active tool mode inside sidebar
  const [activeSideTab, setActiveSideTab] = useState("layer-decomposition");
  const [isToolMenuOpen, setIsToolMenuOpen] = useState(false);
  const toolMenuRef = useRef(null);

  // Layer Decomposition Settings
  const [resolution, setResolution] = useState("1K");
  const [layerCount, setLayerCount] = useState(8);
  const outputFormat = "png";

  // Upscale Panel State
  const [upscaleModel, setUpscaleModel] = useState("topaz-image-upscale");
  const [isModelDropdownOpen, setIsModelDropdownOpen] = useState(false);
  const [topazFactor, setTopazFactor] = useState(1);
  const [seedvrResolution, setSeedvrResolution] = useState("4k");
  const upscaleDropdownRef = useRef(null);

  // Color Grading State
  const [colorGrading, setColorGrading] = useState(DEFAULT_COLOR_GRADING);
  const [openSections, setOpenSections] = useState({
    colorCorrect: true,
    softenDetails: true,
    bloom: true,
    halation: true,
    lensInstructions: true,
    exposure: true,
    filmGrain: true,
  });

  // Canvas Tools State
  const [activeTool, setActiveTool] = useState("pointer");
  const [zoomLevel, setZoomLevel] = useState(100);
  const [panOffset, setPanOffset] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const [panStart, setPanStart] = useState({ x: 0, y: 0 });

  // Lasso / Regional / Marked Regions
  const [lassoPoints, setLassoPoints] = useState([]);
  const [isDraggingLasso, setIsDraggingLasso] = useState(false);
  const [regionalBox, setRegionalBox] = useState({ x: 25, y: 35, width: 50, height: 30 });
  const [isSelectingRegion, setIsSelectingRegion] = useState(false);
  const [dragStartRegion, setDragStartRegion] = useState(null);
  const [regionalPrompt, setRegionalPrompt] = useState("");
  const [markedRegions, setMarkedRegions] = useState([]);

  // Shapes & Drawing State
  const [activeShape, setActiveShape] = useState("rect");
  const [shapeColor, setShapeColor] = useState("#ffffff");
  const shapeSize = 3;
  const [isDrawingShape, setIsDrawingShape] = useState(false);
  const [shapeStart, setShapeStart] = useState({ x: 0, y: 0 });
  const tempCanvasImageData = useRef(null);
  const [brushColor, setBrushColor] = useState("#ef4444");
  const [brushSize, setBrushSize] = useState(8);
  const [isDrawing, setIsDrawing] = useState(false);
  const [historyStack, setHistoryStack] = useState([]);
  const [historyIndex, setHistoryIndex] = useState(-1);

  // Tool Specific Inputs
  const [textEditPrompt, setTextEditPrompt] = useState("");

  // Upload & Decomposed Layers State
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [decomposedLayers, setDecomposedLayers] = useState([]);
  const [carouselIndex, setCarouselIndex] = useState(0);
  const [visibleLayers, setVisibleLayers] = useState({});
  const [isSoloMode, setIsSoloMode] = useState(false);

  // Refs & Dropzone
  const fileInputRef = useRef(null);
  const drawingCanvasRef = useRef(null);
  const imageRef = useRef(null);
  const imageWrapperRef = useRef(null);
  const canvasContainerRef = useRef(null);
  const [isDropzoneDragging, setIsDropzoneDragging] = useState(false);
  const dropzoneDragCounterRef = useRef(0);

  const history = historyItems != null ? historyItems : internalHistory;

  // ── Persistence: History & Library ───────────────────────────────────────
  useEffect(() => {
    try {
      const stored = JSON.parse(localStorage.getItem(HISTORY_PERSIST_KEY) || "[]");
      setInternalHistory(Array.isArray(stored) ? stored.slice(0, 50) : []);
    } catch {
      setInternalHistory([]);
    }
    setRestoredHistoryKey(HISTORY_PERSIST_KEY);
  }, [HISTORY_PERSIST_KEY]);

  useEffect(() => {
    if (restoredHistoryKey !== HISTORY_PERSIST_KEY) return;
    try {
      localStorage.setItem(HISTORY_PERSIST_KEY, JSON.stringify(internalHistory.slice(0, 50)));
    } catch (err) {
      console.warn("Failed to save LayersStudio history:", err);
    }
  }, [HISTORY_PERSIST_KEY, internalHistory, restoredHistoryKey]);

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
      console.warn("Failed to save LayersStudio library:", err);
    }
  }, [LIBRARY_PERSIST_KEY, savedLibrary, restoredLibraryKey]);

  // Outside-click / Escape handlers
  useEffect(() => {
    if (!isToolMenuOpen && !isModelDropdownOpen) return undefined;
    const handlePointer = (e) => {
      if (isToolMenuOpen && toolMenuRef.current && !toolMenuRef.current.contains(e.target)) {
        setIsToolMenuOpen(false);
      }
      if (
        isModelDropdownOpen &&
        upscaleDropdownRef.current &&
        !upscaleDropdownRef.current.contains(e.target)
      ) {
        setIsModelDropdownOpen(false);
      }
    };
    const handleEsc = (e) => {
      if (e.key === "Escape") {
        setIsToolMenuOpen(false);
        setIsModelDropdownOpen(false);
      }
    };
    window.addEventListener("pointerdown", handlePointer);
    window.addEventListener("keydown", handleEsc);
    return () => {
      window.removeEventListener("pointerdown", handlePointer);
      window.removeEventListener("keydown", handleEsc);
    };
  }, [isToolMenuOpen, isModelDropdownOpen]);

  useEffect(() => {
    if (!fullscreenUrl) return undefined;
    const handleEsc = (e) => {
      if (e.key === "Escape") setFullscreenUrl(null);
    };
    window.addEventListener("keydown", handleEsc);
    return () => window.removeEventListener("keydown", handleEsc);
  }, [fullscreenUrl]);

  // ── Canvas helpers ───────────────────────────────────────────────────────
  const syncCanvasDimensions = useCallback(() => {
    const canvas = drawingCanvasRef.current;
    const img = imageRef.current;
    if (canvas && img && img.complete) {
      canvas.width = img.naturalWidth || img.clientWidth || 1024;
      canvas.height = img.naturalHeight || img.clientHeight || 1024;
    }
  }, []);

  useEffect(() => {
    syncCanvasDimensions();
  }, [currentImageUrl, syncCanvasDimensions, workspaceView]);

  const clearDrawingCanvas = useCallback(() => {
    const canvas = drawingCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setMarkedRegions([]);
    const dataUrl = canvas.toDataURL();
    setHistoryStack((prev) => {
      const next = [...prev.slice(0, historyIndex + 1), dataUrl];
      setHistoryIndex(next.length - 1);
      return next;
    });
  }, [historyIndex]);

  const saveCanvasState = () => {
    const canvas = drawingCanvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL();
    const newStack = historyStack.slice(0, historyIndex + 1);
    newStack.push(dataUrl);
    setHistoryStack(newStack);
    setHistoryIndex(newStack.length - 1);
  };

  const {
    images: uploadedImages,
    recordMedia,
    deleteMedia,
  } = useUploadedMediaLibrary(apiKey);

  const handleUploadFile = useCallback(
    async (file) => {
      if (!apiKey) {
        toast.error(copy.toasts.enterApiKeyUpload, { toasterId: "layers-studio" });
        return;
      }
      setUploading(true);
      setUploadProgress(0);
      try {
        const uploadedUrl = await uploadFile(apiKey, file, (pct) =>
          setUploadProgress(pct),
        );
        setCurrentImageUrl(uploadedUrl);
        recordMedia("images", uploadedUrl, file.name);
        setDecomposedLayers([]);
        setMarkedRegions([]);
        setCarouselIndex(0);
        setLassoPoints([]);
        setWorkspaceView("library");
        toast.success(copy.toasts.imageUploaded, { toasterId: "layers-studio" });
      } catch (err) {
        toast.error(copy.toasts.uploadFailed.replace("{error}", formatErrorMessage(err)), { toasterId: "layers-studio" });
      } finally {
        setUploading(false);
      }
    },
    [apiKey, copy, recordMedia],
  );

  useEffect(() => {
    if (droppedFiles && droppedFiles.length > 0) {
      const file = droppedFiles.find((f) => f.type?.startsWith("image/")) || droppedFiles[0];
      if (file?.type?.startsWith("image/")) {
        handleUploadFile(file);
        onFilesHandled?.();
      }
    }
  }, [droppedFiles, onFilesHandled, handleUploadFile]);

  const handleFiles = (files) => {
    const fileList = Array.from(files || []);
    if (fileList.length === 0) return;
    const MAX_IMAGE_SIZE = 20 * 1024 * 1024;
    const file = fileList.find((f) => f.type.startsWith("image/")) || fileList[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error(copy.toasts.uploadImageFileOnly, { toasterId: "layers-studio" });
      return;
    }
    if (file.size > MAX_IMAGE_SIZE) {
      toast.error(copy.toasts.fileTooLarge.replace("{name}", file.name), { toasterId: "layers-studio" });
      return;
    }
    handleUploadFile(file);
  };

  const handleFileInputChange = (e) => {
    handleFiles(e.target.files);
    e.target.value = "";
  };

  const handleDropzoneDragEnter = (e) => {
    e.preventDefault();
    e.stopPropagation();
    dropzoneDragCounterRef.current += 1;
    if (e.dataTransfer?.items?.length) setIsDropzoneDragging(true);
  };

  const handleDropzoneDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    dropzoneDragCounterRef.current -= 1;
    if (dropzoneDragCounterRef.current <= 0) {
      dropzoneDragCounterRef.current = 0;
      setIsDropzoneDragging(false);
    }
  };

  const handleDropzoneDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleDropzoneDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    dropzoneDragCounterRef.current = 0;
    setIsDropzoneDragging(false);
    if (e.dataTransfer?.files?.length) handleFiles(e.dataTransfer.files);
  };

  // Live CSS Color Grading Filter
  const getColorGradingCSSFilter = () => {
    let filterStr = "";
    const { colorCorrect, exposure, softenDetails, bloom, halation } = colorGrading;
    if (exposure.stops !== 0) {
      const expBrightness = Math.max(0, Math.pow(2, exposure.stops) * 100);
      filterStr += `brightness(${expBrightness}%) `;
    }
    if (colorCorrect.contrast !== 0) filterStr += `contrast(${100 + colorCorrect.contrast}%) `;
    if (colorCorrect.saturation !== 0) filterStr += `saturate(${100 + colorCorrect.saturation}%) `;
    if (colorCorrect.hue !== 0) filterStr += `hue-rotate(${colorCorrect.hue}deg) `;
    if (colorCorrect.temp !== 0) {
      if (colorCorrect.temp > 0) {
        filterStr += `sepia(${colorCorrect.temp * 0.45}%) saturate(${100 + colorCorrect.temp * 0.3}%) `;
      } else {
        filterStr += `hue-rotate(${colorCorrect.temp * 0.5}deg) saturate(${100 + Math.abs(colorCorrect.temp) * 0.2}%) `;
      }
    }
    if (colorCorrect.splitTone > 0) {
      filterStr += `saturate(${100 + colorCorrect.splitTone * 40}%) contrast(${100 + colorCorrect.splitTone * 20}%) `;
    }
    if (softenDetails.radius > 0) filterStr += `blur(${softenDetails.radius * 0.25}px) `;
    if (bloom.radius > 0 || bloom.bright !== 4.0) {
      const bloomOpacity = (bloom.bright / 10) * (1 - bloom.fade) * 0.45;
      if (bloomOpacity > 0) {
        filterStr += `drop-shadow(0 0 ${bloom.radius || 8}px rgba(255,255,255,${bloomOpacity})) `;
      }
    }
    if (halation.strength > 0) {
      filterStr += `drop-shadow(0 0 ${halation.radius || 6}px rgba(255, 45, 30, ${halation.strength * 0.85})) `;
    }
    return filterStr.trim() || "none";
  };

  // Coordinates & drawing
  const getImageNormalizedCoords = (e) => {
    const wrapper = imageWrapperRef.current || imageRef.current;
    if (!wrapper) return { x: 0, y: 0, xPct: 0, yPct: 0 };
    const rect = wrapper.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    const xPx = Math.max(0, Math.min(rect.width, clientX - rect.left));
    const yPx = Math.max(0, Math.min(rect.height, clientY - rect.top));
    return {
      x: (xPx / rect.width) * 1000,
      y: (yPx / rect.height) * 1000,
      xPct: (xPx / rect.width) * 100,
      yPct: (yPx / rect.height) * 100,
    };
  };

  const getCanvasCoords = (e) => {
    const canvas = drawingCanvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    return { x: (clientX - rect.left) * scaleX, y: (clientY - rect.top) * scaleY };
  };

  const drawLiveShapePreview = (start, end) => {
    const canvas = drawingCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (tempCanvasImageData.current) ctx.putImageData(tempCanvasImageData.current, 0, 0);

    ctx.beginPath();
    ctx.strokeStyle = shapeColor;
    ctx.fillStyle = shapeColor;
    ctx.lineWidth = shapeSize;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    if (activeShape === "line") {
      ctx.moveTo(start.x, start.y);
      ctx.lineTo(end.x, end.y);
      ctx.stroke();
    } else if (activeShape === "arrow") {
      ctx.moveTo(start.x, start.y);
      ctx.lineTo(end.x, end.y);
      ctx.stroke();
      const angle = Math.atan2(end.y - start.y, end.x - start.x);
      ctx.beginPath();
      ctx.moveTo(end.x, end.y);
      ctx.lineTo(
        end.x - 14 * Math.cos(angle - Math.PI / 6),
        end.y - 14 * Math.sin(angle - Math.PI / 6),
      );
      ctx.lineTo(
        end.x - 14 * Math.cos(angle + Math.PI / 6),
        end.y - 14 * Math.sin(angle + Math.PI / 6),
      );
      ctx.closePath();
      ctx.fill();
    } else if (activeShape === "rect") {
      ctx.strokeRect(start.x, start.y, end.x - start.x, end.y - start.y);
    } else if (activeShape === "circle") {
      const rx = Math.abs(end.x - start.x) / 2;
      const ry = Math.abs(end.y - start.y) / 2;
      ctx.beginPath();
      ctx.ellipse(
        Math.min(start.x, end.x) + rx,
        Math.min(start.y, end.y) + ry,
        rx,
        ry,
        0,
        0,
        2 * Math.PI,
      );
      ctx.stroke();
    }
  };

  const handleImageMouseDown = (e) => {
    const coords = getImageNormalizedCoords(e);
    if (activeTool === "lasso") {
      e.preventDefault();
      e.stopPropagation();
      setIsDraggingLasso(true);
      setLassoPoints([{ x: coords.x, y: coords.y }]);
    } else if (activeTool === "regional-edit") {
      e.preventDefault();
      e.stopPropagation();
      setDragStartRegion(coords);
      setIsSelectingRegion(true);
      setRegionalBox({ x: coords.xPct, y: coords.yPct, width: 0, height: 0 });
    } else if (activeTool === "shapes") {
      e.preventDefault();
      e.stopPropagation();
      setIsDrawingShape(true);
      setShapeStart(getCanvasCoords(e));
      const canvas = drawingCanvasRef.current;
      if (canvas) {
        tempCanvasImageData.current = canvas
          .getContext("2d")
          .getImageData(0, 0, canvas.width, canvas.height);
      }
    }
  };

  const handleImageMouseMove = (e) => {
    const coords = getImageNormalizedCoords(e);
    if (activeTool === "lasso" && isDraggingLasso) {
      e.stopPropagation();
      setLassoPoints((prev) => [...prev, { x: coords.x, y: coords.y }]);
    } else if (activeTool === "regional-edit" && isSelectingRegion && dragStartRegion) {
      e.stopPropagation();
      setRegionalBox({
        x: Math.min(dragStartRegion.xPct, coords.xPct),
        y: Math.min(dragStartRegion.yPct, coords.yPct),
        width: Math.max(2, Math.abs(coords.xPct - dragStartRegion.xPct)),
        height: Math.max(2, Math.abs(coords.yPct - dragStartRegion.yPct)),
      });
    } else if (activeTool === "shapes" && isDrawingShape) {
      e.stopPropagation();
      drawLiveShapePreview(shapeStart, getCanvasCoords(e));
    }
  };

  const handleImageMouseUp = (e) => {
    if (isDraggingLasso) {
      if (e) e.stopPropagation();
      setIsDraggingLasso(false);
      if (lassoPoints.length > 5) {
        const xs = lassoPoints.map((p) => p.x);
        const ys = lassoPoints.map((p) => p.y);
        setMarkedRegions((prev) => [
          ...prev,
          {
            id: Date.now(),
            type: "lasso",
            label: `Layer ${prev.length + 1}`,
            bbox: {
              xmin: Math.round(Math.min(...xs)),
              ymin: Math.round(Math.min(...ys)),
              xmax: Math.round(Math.max(...xs)),
              ymax: Math.round(Math.max(...ys)),
            },
          },
        ]);
      }
    }
    if (isSelectingRegion) {
      if (e) e.stopPropagation();
      setIsSelectingRegion(false);
      if (regionalBox.width > 2 && regionalBox.height > 2) {
        setMarkedRegions((prev) => [
          ...prev,
          {
            id: Date.now(),
            type: "region",
            label: `Layer ${prev.length + 1}`,
            bbox: {
              xmin: Math.round(regionalBox.x * 10),
              ymin: Math.round(regionalBox.y * 10),
              xmax: Math.round((regionalBox.x + regionalBox.width) * 10),
              ymax: Math.round((regionalBox.y + regionalBox.height) * 10),
            },
          },
        ]);
      }
    }
    if (isDrawingShape && activeTool === "shapes") {
      if (e) e.stopPropagation();
      setIsDrawingShape(false);
      const endCoords = getCanvasCoords(e);
      drawLiveShapePreview(shapeStart, endCoords);
      tempCanvasImageData.current = null;
      saveCanvasState();
      const canvas = drawingCanvasRef.current;
      if (canvas?.width && canvas?.height) {
        setMarkedRegions((prev) => [
          ...prev,
          {
            id: Date.now(),
            type: activeShape,
            label: `Layer ${prev.length + 1}`,
            bbox: {
              xmin: Math.round((Math.min(shapeStart.x, endCoords.x) / canvas.width) * 1000),
              ymin: Math.round((Math.min(shapeStart.y, endCoords.y) / canvas.height) * 1000),
              xmax: Math.round((Math.max(shapeStart.x, endCoords.x) / canvas.width) * 1000),
              ymax: Math.round((Math.max(shapeStart.y, endCoords.y) / canvas.height) * 1000),
            },
          },
        ]);
      }
    }
  };

  const handleUndo = () => {
    const canvas = drawingCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (historyIndex > 0) {
      const prevIndex = historyIndex - 1;
      const img = new Image();
      img.src = historyStack[prevIndex];
      img.onload = () => {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0);
        setHistoryIndex(prevIndex);
      };
    } else if (historyIndex === 0) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      setHistoryIndex(-1);
    }
  };

  const handleRedo = () => {
    const canvas = drawingCanvasRef.current;
    if (!canvas || historyIndex >= historyStack.length - 1) return;
    const nextIndex = historyIndex + 1;
    const ctx = canvas.getContext("2d");
    const img = new Image();
    img.src = historyStack[nextIndex];
    img.onload = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0);
      setHistoryIndex(nextIndex);
    };
  };

  const startDrawing = (e) => {
    if (activeTool !== "draw" && activeTool !== "eraser") return;
    e.preventDefault();
    e.stopPropagation();
    setIsDrawing(true);
    const canvas = drawingCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const { x, y } = getCanvasCoords(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = brushSize;
    if (activeTool === "eraser") {
      ctx.globalCompositeOperation = "destination-out";
      ctx.strokeStyle = "rgba(0,0,0,1)";
    } else {
      ctx.globalCompositeOperation = "source-over";
      ctx.strokeStyle = brushColor;
    }
  };

  const drawStroke = (e) => {
    if (!isDrawing || (activeTool !== "draw" && activeTool !== "eraser")) return;
    e.preventDefault();
    e.stopPropagation();
    const canvas = drawingCanvasRef.current;
    if (!canvas) return;
    const { x, y } = getCanvasCoords(e);
    const ctx = canvas.getContext("2d");
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const stopDrawing = (e) => {
    if (isDrawing) {
      if (e) e.stopPropagation();
      setIsDrawing(false);
      saveCanvasState();
    }
  };

  const startPan = (e) => {
    if (activeTool !== "hand") return;
    e.preventDefault();
    setIsPanning(true);
    setPanStart({ x: e.clientX - panOffset.x, y: e.clientY - panOffset.y });
  };
  const doPan = (e) => {
    if (!isPanning || activeTool !== "hand") return;
    setPanOffset({ x: e.clientX - panStart.x, y: e.clientY - panStart.y });
  };
  const stopPan = () => setIsPanning(false);

  const resetView = () => {
    setZoomLevel(100);
    setPanOffset({ x: 0, y: 0 });
    toast(copy.toasts.viewReset, { toasterId: "layers-studio" });
  };

  // ── History Recording Helper ─────────────────────────────────────────────
  const recordLayerHistory = useCallback(
    ({ url, urls = [], tool, prompt: entryPrompt }) => {
      if (!url && urls.length === 0) return;
      if (historyItems == null) {
        const entry = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          url: url || urls[0],
          urls: urls.length > 0 ? urls : [url],
          tool,
          prompt: entryPrompt || "",
          timestamp: Date.now(),
        };
        setInternalHistory((prev) => [entry, ...prev].slice(0, 50));
      }
    },
    [historyItems],
  );

  // ── AI Operations ────────────────────────────────────────────────────────
  const buildSeedreamLayerPrompt = (rawPrompt) => {
    if (
      rawPrompt &&
      (rawPrompt.includes("<bbox>") ||
        rawPrompt.toLowerCase().includes("split the content"))
    ) {
      return rawPrompt;
    }
    if (markedRegions.length > 0) {
      const numLayers = Math.max(markedRegions.length, layerCount);
      const lines = [`Split the content in the image into ${numLayers} layers:`];
      markedRegions.forEach((item, idx) => {
        const { xmin, ymin, xmax, ymax } = item.bbox;
        const tag = rawPrompt || `Element ${idx + 1}`;
        lines.push(`Layer ${idx + 1}: ${tag} <bbox>${xmin} ${ymin} ${xmax} ${ymax}</bbox>`);
      });
      return lines.join("\n");
    }
    return (
      rawPrompt ||
      `Split the content in the image into ${layerCount} transparent layers by separating foreground subjects, texts, and background elements cleanly.`
    );
  };

  const handleRunRegionalEdit = async () => {
    if (!apiKey) {
      toast.error(copy.toasts.enterApiKey, { toasterId: "layers-studio" });
      return;
    }
    if (!regionalPrompt) {
      toast.error(copy.toasts.enterRegionPrompt, { toasterId: "layers-studio" });
      return;
    }
    setIsProcessing(true);
    setGenerateError(null);
    setProgress(20);
    onGenerationStart?.();

    try {
      let bboxTag = "";
      if (activeTool === "lasso" && lassoPoints.length > 0) {
        const xs = lassoPoints.map((p) => p.x);
        const ys = lassoPoints.map((p) => p.y);
        bboxTag = `<bbox>${Math.round(Math.min(...ys))} ${Math.round(Math.min(...xs))} ${Math.round(Math.max(...ys))} ${Math.round(Math.max(...xs))}</bbox>`;
      } else if (activeTool === "regional-edit") {
        bboxTag = `<bbox>${Math.round(regionalBox.y * 10)} ${Math.round(regionalBox.x * 10)} ${Math.round((regionalBox.y + regionalBox.height) * 10)} ${Math.round((regionalBox.x + regionalBox.width) * 10)}</bbox>`;
      }

      const formattedPrompt = bboxTag ? `Modify ${bboxTag}: ${regionalPrompt}` : regionalPrompt;
      const result = await decomposeLayers(apiKey, {
        image_url: currentImageUrl,
        prompt: formattedPrompt,
        resolution,
        output_format: outputFormat,
      });

      setProgress(100);
      const rawImages =
        result.images ||
        result.output?.images ||
        result.outputs ||
        (result.url ? [result.url] : []);
      const layerUrls = (Array.isArray(rawImages) ? rawImages : [rawImages]).filter(Boolean);

      if (layerUrls.length > 0) {
        setDecomposedLayers(layerUrls);
        setCarouselIndex(0);
        const initialVis = {};
        layerUrls.forEach((_, idx) => {
          initialVis[idx] = true;
        });
        setVisibleLayers(initialVis);
        recordLayerHistory({
          url: layerUrls[0],
          urls: layerUrls,
          tool: activeTool,
          prompt: regionalPrompt,
        });
        toast.success(`Generated ${layerUrls.length} layer(s) with Seedream 5 Pro!`, { toasterId: "layers-studio" });
        onGenerationComplete?.({ url: layerUrls[0], prompt: regionalPrompt, type: "layers" });
      }
    } catch (err) {
      const errorMsg = formatErrorMessage(err);
      setGenerateError(errorMsg);
      toast.error(copy.toasts.editFailed.replace("{error}", errorMsg), { toasterId: "layers-studio" });
      onGenerationError?.(errorMsg);
    } finally {
      setIsProcessing(false);
      onGenerationEnd?.();
    }
  };

  useEffect(() => {
    if (validationError) setValidationError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apiKey, currentImageUrl, regionalPrompt, activeSideTab]);

  const failValidation = (msg) => {
    setValidationError(msg);
    toast.error(msg, { id: "layers-validation", toasterId: "layers-studio" });
  };

  const handleDecompose = async (overridePrompt) => {
    const rawPrompt = overridePrompt !== undefined ? overridePrompt : prompt;
    const finalSeedreamPrompt = buildSeedreamLayerPrompt(rawPrompt);

    if (!apiKey) {
      failValidation(copy.toasts.apiKeyMissingSet);
      return;
    }
    if (!currentImageUrl) {
      failValidation(copy.toasts.uploadOrSelectDecompose);
      return;
    }

    setValidationError(null);

    setIsProcessing(true);
    setGenerateError(null);
    setProgress(15);
    onGenerationStart?.();

    let progressInterval;
    try {
      progressInterval = setInterval(() => {
        setProgress((prev) => (prev < 90 ? prev + 5 : prev));
      }, 800);

      const result = await decomposeLayers(apiKey, {
        image_url: currentImageUrl,
        prompt: finalSeedreamPrompt,
        resolution,
        output_format: outputFormat,
      });

      clearInterval(progressInterval);
      setProgress(100);

      const rawImages =
        result.images ||
        result.output?.images ||
        result.outputs ||
        (result.url ? [result.url] : []);
      const layerUrls = (Array.isArray(rawImages) ? rawImages : [rawImages]).filter(Boolean);

      setDecomposedLayers(layerUrls);
      setCarouselIndex(0);
      const initialVis = {};
      layerUrls.forEach((_, idx) => {
        initialVis[idx] = true;
      });
      setVisibleLayers(initialVis);

      if (layerUrls.length > 0) {
        recordLayerHistory({
          url: layerUrls[0],
          urls: layerUrls,
          tool: "layer-decomposition",
          prompt: rawPrompt || `Layer decomposition (${layerUrls.length} layers)`,
        });
      }

      toast.success(copy.toasts.decomposedInto.replace("{count}", layerUrls.length), { toasterId: "layers-studio" });
      onGenerationComplete?.({ url: layerUrls[0], prompt: finalSeedreamPrompt, type: "layers" });
    } catch (err) {
      if (progressInterval) clearInterval(progressInterval);
      const errorMsg = formatErrorMessage(err);
      setGenerateError(errorMsg);
      toast.error(copy.toasts.decompositionFailed.replace("{error}", errorMsg), { toasterId: "layers-studio" });
      onGenerationError?.(errorMsg);
    } finally {
      setIsProcessing(false);
      onGenerationEnd?.();
    }
  };

  const handleRunUpscale = async () => {
    if (!apiKey) {
      failValidation(copy.toasts.enterApiKey);
      return;
    }
    if (!currentImageUrl) {
      failValidation(copy.toasts.uploadOrSelectUpscale);
      return;
    }

    setValidationError(null);

    setIsProcessing(true);
    setGenerateError(null);
    setProgress(15);
    onGenerationStart?.();

    let progressInterval;
    try {
      progressInterval = setInterval(() => {
        setProgress((prev) => (prev < 90 ? prev + 5 : prev));
      }, 700);

      const result = await upscaleImage(apiKey, {
        model: upscaleModel,
        image_url: currentImageUrl,
        resolution: seedvrResolution,
        upscale_factor: topazFactor,
      });

      clearInterval(progressInterval);
      setProgress(100);

      const outputUrl =
        result.outputs?.[0] ||
        result.url ||
        result.output?.image ||
        result.output?.images?.[0] ||
        result.output?.url;

      if (outputUrl) {
        setCurrentImageUrl(outputUrl);
        const selectedModelObj = UPSCALE_MODELS.find((m) => m.id === upscaleModel);
        recordLayerHistory({
          url: outputUrl,
          tool: "upscale",
          prompt: `${selectedModelObj?.name || upscaleModel} upscale`,
        });
        toast.success(
          copy.toasts.upscaleSuccess.replace("{model}", selectedModelObj?.name || "AI Upscaler"),
          { toasterId: "layers-studio" },
        );
        onGenerationComplete?.({ url: outputUrl, model: upscaleModel, type: "layers" });
      } else {
        toast.error(copy.toasts.upscaleNoOutput, { toasterId: "layers-studio" });
      }
    } catch (err) {
      if (progressInterval) clearInterval(progressInterval);
      const errorMsg = formatErrorMessage(err);
      setGenerateError(errorMsg);
      toast.error(copy.toasts.upscaleFailed.replace("{error}", errorMsg), { toasterId: "layers-studio" });
      onGenerationError?.(errorMsg);
    } finally {
      setIsProcessing(false);
      onGenerationEnd?.();
    }
  };

  const handleRunRemoveBg = async () => {
    if (!apiKey) {
      failValidation(copy.toasts.enterApiKey);
      return;
    }
    if (!currentImageUrl) {
      failValidation(copy.toasts.uploadOrSelectRemoveBg);
      return;
    }

    setValidationError(null);

    setIsProcessing(true);
    setGenerateError(null);
    setProgress(15);
    onGenerationStart?.();

    let progressInterval;
    try {
      progressInterval = setInterval(() => {
        setProgress((prev) => (prev < 90 ? prev + 5 : prev));
      }, 700);

      const result = await removeBackground(apiKey, { image_url: currentImageUrl });
      clearInterval(progressInterval);
      setProgress(100);

      const outputUrl =
        result.outputs?.[0] ||
        result.url ||
        result.output?.image ||
        result.output?.images?.[0] ||
        result.output?.url;

      if (outputUrl) {
        setCurrentImageUrl(outputUrl);
        setDecomposedLayers((prev) => [outputUrl, ...prev.filter((u) => u !== outputUrl)]);
        setCarouselIndex(0);
        recordLayerHistory({
          url: outputUrl,
          tool: "remove-bg",
          prompt: copy.panels["remove-bg"],
        });
        toast.success(copy.toasts.removeBgSuccess, { toasterId: "layers-studio" });
        onGenerationComplete?.({ url: outputUrl, model: "ai-background-remover", type: "layers" });
      } else {
        toast.error(copy.toasts.removeBgNoOutput, { toasterId: "layers-studio" });
      }
    } catch (err) {
      if (progressInterval) clearInterval(progressInterval);
      const errorMsg = formatErrorMessage(err);
      setGenerateError(errorMsg);
      toast.error(copy.toasts.removeBgFailed.replace("{error}", errorMsg), { toasterId: "layers-studio" });
      onGenerationError?.(errorMsg);
    } finally {
      setIsProcessing(false);
      onGenerationEnd?.();
    }
  };

  const handleRunExpand = async () => {
    if (!apiKey) {
      failValidation(copy.toasts.enterApiKey);
      return;
    }
    if (!currentImageUrl) {
      failValidation(copy.toasts.uploadOrSelectExpand);
      return;
    }

    setValidationError(null);

    setIsProcessing(true);
    setGenerateError(null);
    setProgress(15);
    onGenerationStart?.();

    let progressInterval;
    try {
      progressInterval = setInterval(() => {
        setProgress((prev) => (prev < 90 ? prev + 5 : prev));
      }, 700);

      const result = await expandImage(apiKey, { image_url: currentImageUrl });
      clearInterval(progressInterval);
      setProgress(100);

      const outputUrl =
        result.outputs?.[0] ||
        result.url ||
        result.output?.image ||
        result.output?.images?.[0] ||
        result.output?.url;

      if (outputUrl) {
        setCurrentImageUrl(outputUrl);
        recordLayerHistory({
          url: outputUrl,
          tool: "expand-crop",
          prompt: copy.panels["expand-crop"],
        });
        toast.success(copy.toasts.expandSuccess, { toasterId: "layers-studio" });
        onGenerationComplete?.({ url: outputUrl, model: "ai-image-extension", type: "layers" });
      } else {
        toast.error(copy.toasts.expandNoOutput, { toasterId: "layers-studio" });
      }
    } catch (err) {
      if (progressInterval) clearInterval(progressInterval);
      const errorMsg = formatErrorMessage(err);
      setGenerateError(errorMsg);
      toast.error(copy.toasts.expandFailed.replace("{error}", errorMsg), { toasterId: "layers-studio" });
      onGenerationError?.(errorMsg);
    } finally {
      setIsProcessing(false);
      onGenerationEnd?.();
    }
  };

  const handleExecuteSideTool = async (toolId) => {
    if (!apiKey) {
      failValidation(copy.toasts.apiKeyMissing);
      return;
    }
    if (!currentImageUrl) {
      failValidation(copy.toasts.uploadImageFirst);
      return;
    }
    setValidationError(null);
    if (toolId === "remove-bg") return handleRunRemoveBg();
    if (toolId === "expand-crop") return handleRunExpand();

    setIsProcessing(true);
    setGenerateError(null);
    setProgress(20);
    onGenerationStart?.();

    try {
      const toolPrompt =
        toolId === "enhancer"
          ? "Enhance image contrast, color balance, exposure, and sharpness."
          : toolId === "edit-text"
            ? textEditPrompt || prompt || "Edit and sharpen text overlay on the image cleanly."
            : prompt || `Apply ${toolId} image transformation.`;

      const result = await generateI2I(apiKey, {
        model: "nano-banana-pro-edit",
        prompt: toolPrompt,
        image_url: currentImageUrl,
      });

      setProgress(100);
      if (result?.url) {
        setCurrentImageUrl(result.url);
        recordLayerHistory({ url: result.url, tool: toolId, prompt: toolPrompt });
        toast.success(copy.toasts.toolCompleted.replace("{tool}", toolId), { toasterId: "layers-studio" });
        onGenerationComplete?.({ url: result.url, prompt: toolPrompt, type: "layers" });
      }
    } catch (err) {
      const errorMsg = formatErrorMessage(err);
      setGenerateError(errorMsg);
      toast.error(copy.toasts.operationFailed.replace("{error}", errorMsg), { toasterId: "layers-studio" });
      onGenerationError?.(errorMsg);
    } finally {
      setIsProcessing(false);
      onGenerationEnd?.();
    }
  };

  const handleResetUpscale = () => {
    setUpscaleModel("topaz-image-upscale");
    setTopazFactor(1);
    setSeedvrResolution("4k");
    toast(copy.toasts.upscaleSettingsReset, { toasterId: "layers-studio" });
  };

  const resetCategory = (catKey) => {
    setColorGrading((prev) => ({ ...prev, [catKey]: { ...DEFAULT_COLOR_GRADING[catKey] } }));
    toast(copy.toasts.resetCategory.replace("{category}", catKey), { toasterId: "layers-studio" });
  };

  const handleResetAllColorGrading = () => {
    setColorGrading(DEFAULT_COLOR_GRADING);
    toast(copy.toasts.colorGradingReset, { toasterId: "layers-studio" });
  };

  const handleDownloadGradedImage = async () => {
    if (!currentImageUrl) return;
    try {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.src = currentImageUrl;
      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = reject;
      });
      const canvas = document.createElement("canvas");
      canvas.width = img.naturalWidth || 1024;
      canvas.height = img.naturalHeight || 1024;
      const ctx = canvas.getContext("2d");
      ctx.filter = getColorGradingCSSFilter();
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      ctx.filter = "none";

      if (colorGrading.lensInstructions.vignette > 0) {
        const vRadius = Math.max(canvas.width, canvas.height) * 0.7;
        const grad = ctx.createRadialGradient(
          canvas.width / 2,
          canvas.height / 2,
          vRadius * 0.35,
          canvas.width / 2,
          canvas.height / 2,
          vRadius,
        );
        grad.addColorStop(0, "rgba(0,0,0,0)");
        grad.addColorStop(1, `rgba(0,0,0,${colorGrading.lensInstructions.vignette * 0.95})`);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }

      if (colorGrading.filmGrain.strength > 0) {
        const grainCanvas = document.createElement("canvas");
        grainCanvas.width = 128;
        grainCanvas.height = 128;
        const gCtx = grainCanvas.getContext("2d");
        const gImgData = gCtx.createImageData(128, 128);
        const data = gImgData.data;
        const bias = colorGrading.filmGrain.bias * 50;
        for (let i = 0; i < data.length; i += 4) {
          const noise = (Math.random() - 0.5) * 255 + bias;
          data[i] = noise;
          data[i + 1] = noise;
          data[i + 2] = noise;
          data[i + 3] = 40;
        }
        gCtx.putImageData(gImgData, 0, 0);
        ctx.globalAlpha = colorGrading.filmGrain.strength * 0.5;
        ctx.globalCompositeOperation = "overlay";
        ctx.fillStyle = ctx.createPattern(grainCanvas, "repeat");
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.globalAlpha = 1.0;
        ctx.globalCompositeOperation = "source-over";
      }

      const dataUrl = canvas.toDataURL("image/png");
      const a = document.createElement("a");
      a.href = dataUrl;
      a.download = "color_graded_image.png";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      toast.success(copy.toasts.downloadedGraded, { toasterId: "layers-studio" });
    } catch {
      handleDownloadSingle(currentImageUrl, "color_graded_image.png");
    }
  };

  const toggleLayerVisibility = (idx) => {
    setVisibleLayers((prev) => ({ ...prev, [idx]: !prev[idx] }));
  };

  const handleDownloadSingle = async (url, filename) => {
    try {
      const resp = await fetch(url);
      const blob = await resp.blob();
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = blobUrl;
      a.download = filename || `layer.${outputFormat}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(blobUrl);
    } catch {
      window.open(url, "_blank");
    }
  };

  const handleDownloadAll = () => {
    if (decomposedLayers.length === 0) {
      if (currentImageUrl) handleDownloadSingle(currentImageUrl, `image.${outputFormat}`);
      return;
    }
    decomposedLayers.forEach((url, i) => {
      setTimeout(() => handleDownloadSingle(url, `layer_${i + 1}.${outputFormat}`), i * 300);
    });
    toast.success(copy.toasts.downloadingAll, { toasterId: "layers-studio" });
  };

  // History actions
  const savedEntryKeys = useMemo(
    () => new Set(savedLibrary.map((item) => String(item.id || item.url))),
    [savedLibrary],
  );

  const toggleSavedItem = useCallback((entry) => {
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

  const handleCopyPrompt = useCallback(async (text, index) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedPromptIndex(index);
      window.setTimeout(() => setCopiedPromptIndex((c) => (c === index ? null : c)), 1600);
    } catch {
      toast.error("Could not copy the prompt.", { toasterId: "layers-studio" });
    }
  }, []);

  const handleCopyImage = useCallback(async (url, index) => {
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
        new window.ClipboardItem({ "image/png": fetchImageAsPngBlob(url) }),
      ]);
      setCopiedImageIndex(index);
      window.setTimeout(() => setCopiedImageIndex((c) => (c === index ? null : c)), 1600);
    } catch {
      toast.error("Could not copy the image. Requires HTTPS or localhost.", { toasterId: "layers-studio" });
    }
  }, []);

  const handleOpenEntryInCanvas = (entry) => {
    const entryUrls = Array.isArray(entry.urls) && entry.urls.length > 0 ? entry.urls : [entry.url];
    if (entryUrls.length > 1) {
      setDecomposedLayers(entryUrls);
      setCarouselIndex(0);
      const initialVis = {};
      entryUrls.forEach((_, idx) => {
        initialVis[idx] = true;
      });
      setVisibleLayers(initialVis);
    } else if (entry.url) {
      setCurrentImageUrl(entry.url);
      setDecomposedLayers([]);
    }
    setWorkspaceView("library");
  };

  const sideMenuItems = useMemo(
    () => [
      { id: "layer-decomposition", label: copy.menuItems["layer-decomposition"], isNew: true },
      { id: "upscale", label: copy.menuItems.upscale, isNew: true },
      { id: "color-grading", label: copy.menuItems["color-grading"], isNew: true },
      { id: "remove-bg", label: copy.menuItems["remove-bg"], isNew: true },
      { id: "expand-crop", label: copy.menuItems["expand-crop"], isNew: true },
      { id: "edit-text", label: copy.menuItems["edit-text"], isNew: false },
      { id: "enhancer", label: copy.menuItems.enhancer, isNew: false },
      { id: "relight", label: copy.menuItems.relight, isNew: false },
      { id: "angles", label: copy.menuItems.angles, isNew: false },
    ],
    [copy],
  );

  const visibleHistory = useMemo(() => {
    const base = historyFilter === "saved" ? savedLibrary : history;
    const q = historyQuery.trim().toLowerCase();
    if (!q) return base;
    return base.filter((entry) =>
      [entry.prompt, entry.tool, copy.menuItems[entry.tool]]
        .some((v) => String(v || "").toLowerCase().includes(q)),
    );
  }, [history, savedLibrary, historyFilter, historyQuery, copy]);

  const getLassoPathString = () => {
    if (lassoPoints.length < 2) return "";
    return (
      lassoPoints.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ") +
      " Z"
    );
  };

  const activeToolLabel =
    sideMenuItems.find((item) => item.id === activeSideTab)?.label || copy.panels.tools;

  return (
    <div className="video-studio-workspace relative flex h-full min-h-0 w-full flex-col overflow-x-hidden overflow-y-auto custom-scrollbar bg-[#09090a] text-white xl:flex-row xl:overflow-hidden light:!bg-slate-50 light:!text-zinc-900">
      <Toaster
        toasterId="layers-studio"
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
          },
        }}
      />

      {/* Hidden File Input */}
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileInputChange}
        accept="image/*"
        className="hidden"
      />

      {/* ─── LEFT SIDEBAR CONTROLS (matches Image, Effects & Cinema Studios) ─── */}
      <aside
        className={`${history.length > 0 ? "order-2 h-auto" : "order-2 h-auto"} relative flex min-h-0 max-h-none w-full shrink-0 flex-col border-b border-white/[0.08] bg-[#101011] xl:order-1 xl:h-full xl:w-[clamp(350px,22vw,425px)] xl:border-b-0 xl:border-r light:!border-zinc-200 light:!bg-white`}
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
            aria-pressed="true"
            onClick={() => setWorkspaceView("library")}
            className="relative shrink-0 whitespace-nowrap text-xs font-medium text-[#edff52] transition-colors light:!text-[#718400]"
          >
            {copy.tabs.layers}
            <span className="absolute inset-x-0 bottom-0 h-0.5 bg-[#edff52] light:!bg-[#718400]" />
          </button>
          <button
            type="button"
            aria-pressed="false"
            onClick={() => onNavigateTab?.("cinema")}
            className="relative shrink-0 whitespace-nowrap text-xs font-medium text-white/55 transition-colors hover:text-white light:!text-zinc-500 light:hover:!text-zinc-900"
          >
            {copy.tabs.cinema}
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
          {/* Active Tool Visual Preview + Selector Card (matches Image / Video / Cinema Studios) */}
          <section ref={toolMenuRef} className="space-y-2" aria-label={copy.panels.tools}>
            <FieldLabel
              label={copy.panels.tools}
              description={copy.toolDescriptions.activeTool}
            />
            <div className="relative space-y-2 rounded-lg border border-white/[0.08] bg-[#0d0d0e] p-2 light:!border-zinc-200 light:!bg-zinc-50">
              <button
                type="button"
                aria-haspopup="listbox"
                aria-expanded={isToolMenuOpen}
                onClick={() => setIsToolMenuOpen((prev) => !prev)}
                className="group/tool relative flex h-[136px] w-full items-center justify-center overflow-hidden rounded-lg border border-white/10 bg-gradient-to-br from-[#17181d] via-[#101014] to-[#08080a] text-left transition-colors hover:border-[#edff52]/45 light:!border-zinc-200 light:!from-zinc-100 light:!via-zinc-50 light:!to-white light:hover:!border-[#718400]/45"
              >
                {currentImageUrl ? (
                  <img
                    src={currentImageUrl}
                    alt={activeToolLabel}
                    className="h-full w-full object-cover opacity-80 transition-transform duration-300 group-hover/tool:scale-105"
                  />
                ) : (
                  <FiLayers size={28} className="text-[#edff52] light:!text-[#718400]" />
                )}
                <span className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent light:!from-zinc-100/95 light:!via-zinc-50/45 light:!to-transparent" />
                <span className="absolute left-3 top-3 rounded border border-white/15 bg-zinc-950/75 px-2 py-1 text-[10px] font-medium text-white backdrop-blur-sm light:!border-zinc-200 light:!bg-white/90 light:!text-zinc-800 light:shadow-sm">
                  {copy.tabs.layers}
                </span>
                <span className="absolute right-3 top-3 inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-zinc-950/75 px-2.5 py-1.5 text-[11px] font-medium text-white backdrop-blur-sm light:!border-zinc-200 light:!bg-white/90 light:!text-zinc-900 light:shadow-sm">
                  <FiSliders size={11} aria-hidden="true" />
                  <span>{activeToolLabel}</span>
                  <FiChevronDown
                    size={11}
                    className={`transition-transform ${isToolMenuOpen ? "rotate-180" : ""}`}
                    aria-hidden="true"
                  />
                </span>
                <span className="absolute inset-x-3 bottom-2.5 truncate text-left text-xs font-medium text-white light:!text-zinc-900">
                  {activeSideTab === "layer-decomposition"
                    ? `${activeToolLabel} · ${resolution} · ${layerCount} layers`
                    : activeToolLabel}
                </span>
              </button>

              {isToolMenuOpen && (
                <div className="audio-dropdown-panel absolute left-2 right-2 top-[148px] z-50 rounded-lg border border-white/10 bg-[#141417] p-1.5 shadow-2xl light:!border-zinc-200 light:!bg-white">
                  <div className="flex max-h-72 flex-col gap-0.5 overflow-y-auto custom-scrollbar">
                    {sideMenuItems.map((item) => {
                      const selected = item.id === activeSideTab;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            setActiveSideTab(item.id);
                            setIsToolMenuOpen(false);
                          }}
                          className={`flex min-h-8 w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-xs font-medium transition ${
                            selected
                              ? "bg-[#edff52]/10 text-[#edff52] light:!bg-[#718400]/[0.08] light:!text-[#718400]"
                              : "text-white/75 hover:bg-white/[0.06] hover:text-white light:!text-zinc-700 light:hover:!bg-zinc-100 light:hover:!text-zinc-900"
                          }`}
                        >
                          <span className="truncate">{item.label}</span>
                          <span className="flex items-center gap-1.5">
                            {item.isNew && (
                              <span className="rounded bg-[#edff52] px-1.5 py-0.5 text-[9px] font-bold uppercase text-black">
                                {copy.menuItems.new}
                              </span>
                            )}
                            {selected && <FiCheck size={12} aria-hidden="true" />}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* Canvas Input Dropzone (matches ReferenceFrameDropzone) */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <FieldLabel label={copy.tools.uploadOrChangeImage} />
              {markedRegions.length > 0 && (
                <button
                  type="button"
                  onClick={() => setMarkedRegions([])}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-red-400 hover:text-red-300 light:!text-red-600"
                >
                  <FiTrash2 size={11} aria-hidden="true" />
                  <span>Clear ({markedRegions.length})</span>
                </button>
              )}
            </div>
            <div
              role="button"
              tabIndex={0}
              onClick={() => fileInputRef.current?.click()}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              onDragEnter={handleDropzoneDragEnter}
              onDragLeave={handleDropzoneDragLeave}
              onDragOver={handleDropzoneDragOver}
              onDrop={handleDropzoneDrop}
              className={`group flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5 transition-colors ${
                isDropzoneDragging
                  ? "border-[#edff52] bg-[#edff52]/10"
                  : currentImageUrl
                    ? "border-[#edff52]/40 bg-[#edff52]/[0.06] light:!border-[#718400]/40 light:!bg-[#718400]/[0.06]"
                    : "border-dashed border-white/15 bg-white/[0.02] hover:border-[#edff52]/45 light:!border-zinc-300 light:!bg-zinc-50"
              }`}
            >
              {uploading ? (
                <div className="flex w-full items-center gap-3">
                  <FiLoader size={16} className="shrink-0 animate-spin text-[#edff52] light:!text-[#718400]" />
                  <div className="min-w-0 flex-1">
                    <div className="mb-1 flex justify-between text-[11px] font-medium text-white/85 light:!text-zinc-800">
                      <span>{copy.actions.processing}</span>
                      <span>{uploadProgress}%</span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-white/10 light:!bg-zinc-200">
                      <div
                        className="h-full bg-[#edff52] transition-all duration-300 light:!bg-[#718400]"
                        style={{ width: `${uploadProgress}%` }}
                      />
                    </div>
                  </div>
                </div>
              ) : currentImageUrl ? (
                <>
                  <img
                    src={currentImageUrl}
                    alt="Canvas input"
                    className="h-9 w-9 shrink-0 rounded-md border border-white/15 object-cover light:!border-zinc-300"
                  />
                  <div className="min-w-0 flex-1 text-left">
                    <div className="truncate text-xs font-medium text-white light:!text-zinc-900">
                      {copy.tools.uploadOrChangeImage}
                    </div>
                    <div className="text-[10px] font-medium text-[#edff52] light:!text-[#718400]">
                      {copy.workspace.canvas}
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/[0.06] text-white/60 light:!bg-zinc-100 light:!text-zinc-500">
                    <FiUploadCloud size={16} aria-hidden="true" />
                  </span>
                  <div className="min-w-0 text-left">
                    <div className="truncate text-xs font-medium text-white/85 light:!text-zinc-800">
                      {copy.tools.addImage}
                    </div>
                    <div className="mt-0.5 text-[10px] text-white/45 light:!text-zinc-500">
                      PNG, JPG, WEBP up to 20MB
                    </div>
                  </div>
                </>
              )}
            </div>

            <UploadedMediaDropdown
              label={locale === "zh" ? "已上传图片" : "Uploaded images"}
              type="image"
              items={uploadedImages}
              isSelected={(item) => currentImageUrl === item.url}
              onSelect={(item) => {
                setCurrentImageUrl(item.url);
                setDecomposedLayers([]);
                setMarkedRegions([]);
                setCarouselIndex(0);
                setLassoPoints([]);
                setWorkspaceView("library");
              }}
              onDelete={(item) => deleteMedia("images", item.url)}
              deleteTitle="Remove"
              defaultName={copy.tools.uploadOrChangeImage || "Image"}
              closeOnSelect
            />
          </div>

          {/* ── VIEW 1: LAYER DECOMPOSITION ── */}
          {activeSideTab === "layer-decomposition" && (
            <div className="space-y-4">
              {/* Layer Prompt */}
              <div className="space-y-1.5">
                <FieldLabel
                  htmlFor="layers-prompt-input"
                  label={copy.panels["layer-decomposition"]}
                  description={copy.toolDescriptions.prompt}
                />
                <textarea
                  id="layers-prompt-input"
                  rows={4}
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder={
                    markedRegions.length > 0
                      ? `Describe layers for ${markedRegions.length} marked region(s)...`
                      : "Describe how to split layers or edit the composition..."
                  }
                  className="min-h-[104px] max-h-56 w-full resize-y rounded-lg border border-white/10 bg-[#0d0d0e] px-3 py-2.5 text-xs leading-5 text-white outline-none placeholder:text-white/35 focus:border-[#edff52]/60 light:!border-zinc-200 light:!bg-zinc-50 light:!text-zinc-900 light:placeholder:!text-zinc-400"
                />
              </div>

              {/* Resolution & Layer Count */}
              <div className="space-y-3 rounded-lg border border-white/[0.08] bg-[#0d0d0e] p-3 light:!border-zinc-200 light:!bg-zinc-50">
                <div className="space-y-1.5">
                  <FieldLabel
                    label={copy.settings.resolution}
                    description={copy.toolDescriptions.resolution}
                    compact
                  />
                  <div className="grid grid-cols-3 gap-1.5 rounded-lg border border-white/10 bg-[#111] p-1 light:!border-zinc-200 light:!bg-white">
                    {["1K", "1.5K", "2K"].map((res) => (
                      <button
                        key={res}
                        type="button"
                        onClick={() => setResolution(res)}
                        className={`rounded-md py-1.5 text-xs font-medium transition ${
                          resolution === res
                            ? "bg-[#edff52] text-black"
                            : "text-white/55 hover:text-white light:!text-zinc-600 light:hover:!text-zinc-900"
                        }`}
                      >
                        {res}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <FieldLabel
                      label={copy.settings.layers}
                      description={copy.toolDescriptions.layers}
                      compact
                    />
                    <span className="rounded border border-white/10 bg-[#111] px-2 py-0.5 text-xs font-semibold tabular-nums text-white light:!border-zinc-200 light:!bg-white light:!text-zinc-900">
                      {layerCount}
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5 px-1">
                    <span className="text-[10px] text-white/40 light:!text-zinc-500">2</span>
                    <input
                      type="range"
                      min="2"
                      max="16"
                      value={layerCount}
                      onChange={(e) => setLayerCount(Number(e.target.value))}
                      className="h-1.5 w-full appearance-none rounded-lg bg-white/10 accent-[#edff52] cursor-pointer light:!bg-zinc-200 light:!accent-[#718400]"
                    />
                    <span className="text-[10px] text-white/40 light:!text-zinc-500">16</span>
                  </div>
                </div>
              </div>

              {/* Active Decomposed Layer Carousel */}
              {decomposedLayers.length > 0 && (
                <div className="space-y-3 rounded-lg border border-white/[0.08] bg-[#0d0d0e] p-3 light:!border-zinc-200 light:!bg-zinc-50">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-white light:!text-zinc-900">
                        {copy.carousel.heading}
                      </span>
                      <span className="rounded-full bg-[#edff52]/15 px-2 py-0.5 text-[10px] font-semibold text-[#edff52] light:!bg-[#718400]/10 light:!text-[#718400]">
                        {carouselIndex + 1} / {decomposedLayers.length}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setIsSoloMode(!isSoloMode)}
                        title={copy.carousel.viewOnlyActive}
                        className={`rounded-md border px-2 py-0.5 text-[10px] font-medium transition ${
                          isSoloMode
                            ? "border-[#edff52] bg-[#edff52] text-black"
                            : "border-white/10 text-white/60 hover:text-white light:!border-zinc-200 light:!text-zinc-600"
                        }`}
                      >
                        {isSoloMode ? copy.carousel.soloActive : copy.carousel.stackMode}
                      </button>
                      <button
                        type="button"
                        onClick={handleDownloadAll}
                        className="text-[11px] font-medium text-[#edff52] hover:underline light:!text-[#718400]"
                      >
                        {copy.carousel.downloadAll}
                      </button>
                    </div>
                  </div>

                  <div
                    className="relative flex h-40 w-full items-center justify-center overflow-hidden rounded-lg border border-white/10 p-2 light:!border-zinc-200"
                    style={CHECKERBOARD_STYLE}
                  >
                    <img
                      src={decomposedLayers[carouselIndex]}
                      alt={`Layer ${carouselIndex + 1}`}
                      className="max-h-full max-w-full object-contain"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setCarouselIndex((prev) =>
                          prev > 0 ? prev - 1 : decomposedLayers.length - 1,
                        )
                      }
                      aria-label={copy.carousel.previousLayer}
                      className="absolute left-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full bg-zinc-950/75 text-white transition hover:bg-[#edff52] hover:text-black"
                    >
                      ‹
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setCarouselIndex((prev) =>
                          prev < decomposedLayers.length - 1 ? prev + 1 : 0,
                        )
                      }
                      aria-label={copy.carousel.nextLayer}
                      className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full bg-zinc-950/75 text-white transition hover:bg-[#edff52] hover:text-black"
                    >
                      ›
                    </button>
                  </div>

                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-white light:!text-zinc-900">
                      {copy.carousel.layerLabel.replace("{n}", carouselIndex + 1)}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => toggleLayerVisibility(carouselIndex)}
                        title={copy.carousel.toggleVisibility}
                        className={`rounded-md border px-2 py-1 text-[11px] transition ${
                          visibleLayers[carouselIndex]
                            ? "border-[#edff52]/30 bg-[#edff52]/10 text-[#edff52] light:!border-[#718400]/30 light:!bg-[#718400]/10 light:!text-[#718400]"
                            : "border-white/10 text-white/40 light:!border-zinc-200 light:!text-zinc-400"
                        }`}
                      >
                        {visibleLayers[carouselIndex] ? "Visible" : "Hidden"}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleDownloadSingle(
                            decomposedLayers[carouselIndex],
                            `layer_${carouselIndex + 1}.${outputFormat}`,
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-md bg-[#edff52] px-2.5 py-1 text-[11px] font-medium text-black hover:brightness-95"
                      >
                        <FiDownload size={11} aria-hidden="true" />
                        <span>{copy.carousel.save}</span>
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 custom-scrollbar">
                    {decomposedLayers.map((layerUrl, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setCarouselIndex(idx)}
                        className={`relative h-11 w-12 shrink-0 overflow-hidden rounded-lg border p-1 transition ${
                          carouselIndex === idx
                            ? "border-[#edff52] ring-1 ring-[#edff52]/40 light:!border-[#718400]"
                            : "border-white/10 opacity-60 hover:opacity-100 light:!border-zinc-200"
                        }`}
                        style={CHECKERBOARD_STYLE}
                      >
                        <img
                          src={layerUrl}
                          alt={`Layer thumb ${idx + 1}`}
                          className="h-full w-full object-contain"
                        />
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ── VIEW 2: UPSCALE ── */}
          {activeSideTab === "upscale" && (
            <div className="space-y-4">
              <div ref={upscaleDropdownRef} className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-white/65 light:!text-zinc-600">
                    {copy.common.model}
                  </span>
                  <button
                    type="button"
                    onClick={handleResetUpscale}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-white/50 hover:text-white light:!text-zinc-500 light:hover:!text-zinc-900"
                  >
                    <FiRotateCcw size={11} aria-hidden="true" />
                    <span>{copy.common.reset}</span>
                  </button>
                </div>

                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setIsModelDropdownOpen((p) => !p)}
                    className="flex py-2 w-full items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#111] px-3 text-left transition hover:border-white/20 light:!border-zinc-200 light:!bg-white light:hover:!border-zinc-300"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold text-white light:!text-zinc-900">
                        {UPSCALE_MODELS.find((m) => m.id === upscaleModel)?.name || "Topaz"}
                      </div>
                      <div className="truncate text-[11px] text-white/45 light:!text-zinc-500">
                        {UPSCALE_MODELS.find((m) => m.id === upscaleModel)?.subtitle}
                      </div>
                    </div>
                    <FiChevronDown
                      className={`shrink-0 text-white/50 transition-transform light:!text-zinc-400 ${
                        isModelDropdownOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>

                  {isModelDropdownOpen && (
                    <div className="audio-dropdown-panel absolute left-0 right-0 z-50 mt-1.5 rounded-lg border border-white/10 bg-[#141417] p-1.5 shadow-2xl light:!border-zinc-200 light:!bg-white">
                      {UPSCALE_MODELS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            setUpscaleModel(opt.id);
                            setIsModelDropdownOpen(false);
                          }}
                          className={`flex w-full flex-col rounded-md px-2.5 py-2 text-left transition ${
                            upscaleModel === opt.id
                              ? "bg-[#edff52]/10 text-[#edff52] light:!bg-[#718400]/[0.08] light:!text-[#718400]"
                              : "text-white/75 hover:bg-white/[0.06] light:!text-zinc-700 light:hover:!bg-zinc-100"
                          }`}
                        >
                          <span className="text-xs font-semibold">{opt.name}</span>
                          <span className="text-[10px] opacity-70">{opt.subtitle}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {upscaleModel === "topaz-image-upscale" && (
                <div className="space-y-2 rounded-lg border border-white/[0.08] bg-[#0d0d0e] p-3 light:!border-zinc-200 light:!bg-zinc-50">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-white/65 light:!text-zinc-600">
                      Upscale Factor
                    </span>
                    <span className="text-[11px] font-semibold text-white/70 light:!text-zinc-700">
                      x{topazFactor}
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5 rounded-lg border border-white/10 bg-[#111] p-1 light:!border-zinc-200 light:!bg-white">
                    {[1, 2, 4, 8].map((fac) => (
                      <button
                        key={fac}
                        type="button"
                        onClick={() => setTopazFactor(fac)}
                        className={`rounded-md py-1.5 text-xs font-medium transition ${
                          topazFactor === fac
                            ? "bg-[#edff52] text-black"
                            : "text-white/55 hover:text-white light:!text-zinc-600 light:hover:!text-zinc-900"
                        }`}
                      >
                        x{fac}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {upscaleModel === "seedvr2-image-upscale" && (
                <div className="space-y-2 rounded-lg border border-white/[0.08] bg-[#0d0d0e] p-3 light:!border-zinc-200 light:!bg-zinc-50">
                  <span className="block text-xs font-medium text-white/65 light:!text-zinc-600">
                    {copy.settings.resolution}
                  </span>
                  <div className="grid grid-cols-3 gap-1.5 rounded-lg border border-white/10 bg-[#111] p-1 light:!border-zinc-200 light:!bg-white">
                    {["2k", "4k", "8k"].map((res) => (
                      <button
                        key={res}
                        type="button"
                        onClick={() => setSeedvrResolution(res)}
                        className={`rounded-md py-1.5 text-xs font-medium uppercase transition ${
                          seedvrResolution === res
                            ? "bg-[#edff52] text-black"
                            : "text-white/55 hover:text-white light:!text-zinc-600 light:hover:!text-zinc-900"
                        }`}
                      >
                        {res}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {upscaleModel === "ai-image-upscaler" && (
                <div className="rounded-lg border border-white/[0.08] bg-[#0d0d0e] p-3 text-xs light:!border-zinc-200 light:!bg-zinc-50">
                  <div className="font-semibold text-white light:!text-zinc-900">
                    Automatic AI Super-Resolution
                  </div>
                  <p className="mt-1 text-[11px] text-white/50 light:!text-zinc-600">
                    1-click neural clarity and noise reduction.
                  </p>
                </div>
              )}
            </div>
          )}

          {/* ── VIEW 3: COLOR GRADING ── */}
          {activeSideTab === "color-grading" && (
            <div className="space-y-3">
              {COLOR_GRADING_SECTIONS.map((section) => {
                const sectionCopy = copy.colorGrading[section.key];
                const isOpen = openSections[section.key];
                return (
                  <div
                    key={section.key}
                    className="rounded-lg border border-white/[0.08] bg-[#0d0d0e] p-3 light:!border-zinc-200 light:!bg-zinc-50"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setOpenSections((prev) => ({
                              ...prev,
                              [section.key]: !prev[section.key],
                            }))
                          }
                          className="flex items-center gap-1.5 text-left text-xs font-semibold text-white light:!text-zinc-900"
                        >
                          <FiChevronDown
                            size={13}
                            className={`text-white/50 transition-transform light:!text-zinc-500 ${
                              isOpen ? "" : "-rotate-90"
                            }`}
                            aria-hidden="true"
                          />
                          <span>{sectionCopy?.heading || section.title}</span>
                        </button>
                        <InfoTooltip text={sectionCopy?.info} label={sectionCopy?.heading} />
                      </div>
                      <button
                        type="button"
                        onClick={() => resetCategory(section.key)}
                        title={sectionCopy?.reset}
                        className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-white/45 transition hover:text-white light:!text-zinc-500 light:hover:!text-zinc-900"
                      >
                        <FiRotateCcw size={10} aria-hidden="true" />
                        <span>{copy.common.reset}</span>
                      </button>
                    </div>

                    {isOpen && (
                      <div className="mt-2.5 space-y-2">
                        {section.sliders.map((slider) => {
                          const val = colorGrading[section.key][slider.key];
                          return (
                            <div
                              key={slider.key}
                              className="flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-[#111] px-2.5 py-2 light:!border-zinc-200 light:!bg-white"
                            >
                              <span className="text-[11px] font-medium text-white/70 light:!text-zinc-700">
                                {slider.label}
                              </span>
                              <div className="flex items-center gap-2">
                                <input
                                  type="range"
                                  min={slider.min}
                                  max={slider.max}
                                  step={slider.step}
                                  value={val}
                                  onChange={(e) => {
                                    const num = Number(e.target.value);
                                    setColorGrading((prev) => ({
                                      ...prev,
                                      [section.key]: {
                                        ...prev[section.key],
                                        [slider.key]: num,
                                      },
                                    }));
                                  }}
                                  className="h-1.5 w-24 appearance-none rounded-lg bg-white/10 accent-[#edff52] cursor-pointer light:!bg-zinc-200 light:!accent-[#718400]"
                                />
                                <span className="min-w-[34px] text-right text-[11px] font-semibold tabular-nums text-white light:!text-zinc-900">
                                  {slider.decimals > 0 ? val.toFixed(slider.decimals) : val}
                                </span>
                              </div>
                            </div>
                          );
                        })}

                        {section.toggle && (
                          <div className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#111] px-2.5 py-1.5 light:!border-zinc-200 light:!bg-white">
                            <span className="text-[11px] font-medium text-white/70 light:!text-zinc-700">
                              {section.toggle.label}
                            </span>
                            <div className="flex gap-1">
                              {section.toggle.options.map((opt) => {
                                const active = colorGrading[section.key][section.toggle.key] === opt;
                                return (
                                  <button
                                    key={opt}
                                    type="button"
                                    onClick={() =>
                                      setColorGrading((prev) => ({
                                        ...prev,
                                        [section.key]: {
                                          ...prev[section.key],
                                          [section.toggle.key]: opt,
                                        },
                                      }))
                                    }
                                    className={`rounded-md px-2 py-1 text-[11px] font-medium transition ${
                                      active
                                        ? "bg-[#edff52] text-black"
                                        : "text-white/55 hover:text-white light:!text-zinc-600"
                                    }`}
                                  >
                                    {opt}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* ── VIEW 4: REMOVE BACKGROUND ── */}
          {activeSideTab === "remove-bg" && (
            <div className="space-y-3 rounded-lg border border-white/[0.08] bg-[#0d0d0e] p-3 light:!border-zinc-200 light:!bg-zinc-50">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-white light:!text-zinc-900">
                  {copy.removeBg.modelName}
                </span>
                <span className="text-[10px] text-white/45 light:!text-zinc-500">
                  {copy.removeBg.alphaMatte}
                </span>
              </div>
              <div
                className="flex h-36 w-full items-center justify-center overflow-hidden rounded-lg border border-white/10 p-2 light:!border-zinc-200"
                style={CHECKERBOARD_STYLE}
              >
                {currentImageUrl && (
                  <img
                    src={currentImageUrl}
                    alt="Background removal target"
                    className="max-h-full max-w-full object-contain"
                  />
                )}
              </div>
              <div className="space-y-1 text-[11px] text-white/65 light:!text-zinc-600">
                <div>✓ {copy.removeBg.feature1}</div>
                <div>✓ {copy.removeBg.feature2}</div>
              </div>
            </div>
          )}

          {/* ── VIEW 5: EXPAND IMAGE ── */}
          {activeSideTab === "expand-crop" && (
            <div className="space-y-3 rounded-lg border border-white/[0.08] bg-[#0d0d0e] p-3 light:!border-zinc-200 light:!bg-zinc-50">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-white light:!text-zinc-900">
                  {copy.expandCrop.modelName}
                </span>
                <span className="text-[10px] text-white/45 light:!text-zinc-500">
                  {copy.expandCrop.boundaryOutpainting}
                </span>
              </div>
              <div className="relative flex h-36 w-full items-center justify-center overflow-hidden rounded-lg border border-dashed border-[#edff52]/40 bg-[#111] p-4 light:!border-[#718400]/40 light:!bg-white">
                <span className="absolute left-2 top-1.5 text-[10px] text-[#edff52] light:!text-[#718400]">
                  ↖ {copy.expandCrop.expand}
                </span>
                <span className="absolute right-2 bottom-1.5 text-[10px] text-[#edff52] light:!text-[#718400]">
                  {copy.expandCrop.expand} ↘
                </span>
                {currentImageUrl && (
                  <img
                    src={currentImageUrl}
                    alt="Outpaint target"
                    className="max-h-[75%] max-w-[75%] rounded border border-white/20 object-contain light:!border-zinc-300"
                  />
                )}
              </div>
              <div className="space-y-1 text-[11px] text-white/65 light:!text-zinc-600">
                <div>✓ {copy.expandCrop.feature1}</div>
                <div>✓ {copy.expandCrop.feature2}</div>
              </div>
            </div>
          )}

          {/* ── VIEW 6: SUB-TOOLS ── */}
          {activeSideTab === "edit-text" && (
            <div className="space-y-2 rounded-lg border border-white/[0.08] bg-[#0d0d0e] p-3 light:!border-zinc-200 light:!bg-zinc-50">
              <div className="text-xs font-semibold text-[#edff52] light:!text-[#718400]">
                {copy.editText.heading}
              </div>
              <textarea
                rows={4}
                value={textEditPrompt}
                onChange={(e) => setTextEditPrompt(e.target.value)}
                placeholder={copy.editText.placeholder}
                className="w-full resize-y rounded-lg border border-white/10 bg-[#111] px-3 py-2 text-xs text-white outline-none placeholder:text-white/35 focus:border-[#edff52]/60 light:!border-zinc-200 light:!bg-white light:!text-zinc-900"
              />
            </div>
          )}

          {(activeSideTab === "enhancer" ||
            activeSideTab === "relight" ||
            activeSideTab === "angles") && (
            <div className="space-y-2 rounded-lg border border-white/[0.08] bg-[#0d0d0e] p-3 light:!border-zinc-200 light:!bg-zinc-50">
              <div className="text-xs font-semibold text-[#edff52] light:!text-[#718400]">
                {copy[activeSideTab].heading}
              </div>
              <p className="text-xs leading-relaxed text-white/60 light:!text-zinc-600">
                {copy[activeSideTab].description}
              </p>
              {activeSideTab !== "enhancer" && (
                <textarea
                  rows={3}
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder="Optional custom instructions..."
                  className="w-full resize-y rounded-lg border border-white/10 bg-[#111] px-3 py-2 text-xs text-white outline-none placeholder:text-white/35 focus:border-[#edff52]/60 light:!border-zinc-200 light:!bg-white light:!text-zinc-900"
                />
              )}
            </div>
          )}
        </div>

        {/* Sticky Sidebar Action Footer */}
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
          {activeSideTab === "color-grading" ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleResetAllColorGrading}
                title={copy.colorGrading.resetAll}
                aria-label={copy.colorGrading.resetAll}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-white/10 text-white/75 transition hover:border-white/25 hover:text-white light:!border-zinc-200 light:!text-zinc-700 light:hover:!bg-zinc-100"
              >
                <FiRotateCcw size={16} aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={handleDownloadGradedImage}
                className="flex h-11 flex-1 items-center justify-center gap-2 rounded-lg bg-[#edff52] px-4 text-sm font-medium text-black transition hover:brightness-95"
              >
                <FiDownload size={15} aria-hidden="true" />
                <span>{copy.colorGrading.download}</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={isProcessing}
              onClick={() => {
                if (activeSideTab === "layer-decomposition") handleDecompose();
                else if (activeSideTab === "upscale") handleRunUpscale();
                else if (activeSideTab === "remove-bg") handleRunRemoveBg();
                else if (activeSideTab === "expand-crop") handleRunExpand();
                else handleExecuteSideTool(activeSideTab);
              }}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#edff52] px-4 text-sm font-medium text-black transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isProcessing && <FiLoader size={15} className="animate-spin" aria-hidden="true" />}
              <span>
                {activeSideTab === "layer-decomposition"
                  ? isProcessing
                    ? copy.footer.decomposing.replace("{progress}", progress)
                    : copy.footer.separateLayers.replace("{count}", layerCount > 4 ? 12 : 8)
                  : activeSideTab === "upscale"
                    ? isProcessing
                      ? copy.footer.upscaling.replace("{progress}", progress)
                      : copy.footer.upscaleCost.replace(
                          "{cost}",
                          upscaleModel === "seedvr2-image-upscale" ? "0.02" : "1.0",
                        )
                    : activeSideTab === "remove-bg"
                      ? isProcessing
                        ? copy.footer.removingBackground.replace("{progress}", progress)
                        : copy.footer.removeBackgroundCost
                      : activeSideTab === "expand-crop"
                        ? isProcessing
                          ? copy.footer.expandingBorders.replace("{progress}", progress)
                          : copy.footer.expandImageCost
                        : isProcessing
                          ? copy[activeSideTab]?.processing || copy.actions.processing
                          : copy[activeSideTab]?.run}
              </span>
            </button>
          )}
        </div>
      </aside>

      {/* ─── RIGHT WORKSPACE PANEL ─── */}
      <main className="order-1 min-h-0 min-w-0 w-full flex-none overflow-y-auto custom-scrollbar bg-[#09090a] xl:order-2 xl:min-h-0 xl:w-auto xl:flex-1 light:!bg-slate-50">
        <div className="mx-auto flex min-h-full w-full max-w-[1600px] flex-col p-4">
          <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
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
                  label: copy.workspace.canvas,
                  icon: <FiLayers aria-hidden="true" />,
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
                  onClick={() => setWorkspaceView(tab.id)}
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
              <div className="flex w-full max-w-md flex-col items-center gap-2 rounded-xl border border-red-500/25 bg-red-500/10 p-5 text-center">
                <p className="text-sm leading-relaxed text-white light:!text-zinc-900">
                  {generateError}
                </p>
              </div>
            </section>
          )}

          {/* ── LIBRARY TAB: INTERACTIVE LAYERS CANVAS ── */}
          {workspaceView === "library" && (
            <div
              ref={canvasContainerRef}
              onMouseDown={startPan}
              onMouseMove={doPan}
              onMouseUp={(e) => {
                stopPan();
                handleImageMouseUp(e);
              }}
              onMouseLeave={() => {
                stopPan();
                stopDrawing();
              }}
              className={`relative flex min-h-[420px] flex-1 select-none flex-col items-center justify-center overflow-hidden rounded-xl border border-white/[0.08] bg-[#111112] p-4 pb-24 light:!border-zinc-200 light:!bg-white ${
                activeTool === "hand" ? "cursor-grab active:cursor-grabbing" : ""
              }`}
            >
              {/* Top Canvas Controls */}
              <div className="absolute left-3 top-3 z-30 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  title={copy.tools.uploadOrChangeImage}
                  className="inline-flex h-8 items-center gap-2 rounded-lg border border-white/10 bg-[#09090a]/80 px-3 text-xs font-medium text-white backdrop-blur-md transition hover:border-[#edff52]/50 light:!border-zinc-200 light:!bg-zinc-50/95 light:!text-zinc-800"
                >
                  <FiUploadCloud size={13} aria-hidden="true" />
                  <span>{copy.tools.uploadOrChangeImage}</span>
                </button>
                {markedRegions.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setMarkedRegions([])}
                    className="h-8 rounded-lg border border-red-400/40 bg-red-500/15 px-2.5 text-xs font-medium text-red-300 light:!text-red-700"
                  >
                    Clear ({markedRegions.length})
                  </button>
                )}
              </div>

              {/* Central Display Viewport */}
              <div
                className="relative flex max-h-[68vh] max-w-[92%] items-center justify-center transition-transform duration-100 ease-out"
                style={{
                  transform: `translate(${panOffset.x}px, ${panOffset.y}px) scale(${zoomLevel / 100})`,
                  filter: getColorGradingCSSFilter(),
                }}
              >
                {uploading ? (
                  <div className="flex flex-col items-center justify-center rounded-xl border border-white/10 bg-[#0d0d0e] p-10 light:!border-zinc-200 light:!bg-zinc-50">
                    <div className="mb-3 h-10 w-10 animate-spin rounded-full border-4 border-[#edff52]/20 border-t-[#edff52] light:!border-zinc-200 light:!border-t-[#718400]" />
                    <p className="text-xs font-semibold text-white light:!text-zinc-900">
                      Uploading image... {uploadProgress}%
                    </p>
                  </div>
                ) : currentImageUrl ? (
                  <div
                    ref={imageWrapperRef}
                    onMouseDown={handleImageMouseDown}
                    onMouseMove={handleImageMouseMove}
                    onMouseUp={handleImageMouseUp}
                    onTouchStart={handleImageMouseDown}
                    onTouchMove={handleImageMouseMove}
                    onTouchEnd={handleImageMouseUp}
                    className={`group relative overflow-hidden rounded-xl border border-white/10 shadow-2xl light:!border-zinc-200 ${
                      activeTool === "lasso" ||
                      activeTool === "regional-edit" ||
                      activeTool === "shapes"
                        ? "cursor-crosshair"
                        : ""
                    }`}
                    style={{
                      transform:
                        colorGrading.lensInstructions.distortion !== 0
                          ? `scale(${1 + Math.abs(colorGrading.lensInstructions.distortion) * 0.08})`
                          : undefined,
                    }}
                  >
                    <img
                      ref={imageRef}
                      src={currentImageUrl}
                      alt="Main canvas"
                      draggable={false}
                      onLoad={syncCanvasDimensions}
                      className={`pointer-events-none max-h-[58vh] max-w-[68vw] select-none object-contain transition-opacity duration-300 ${
                        decomposedLayers.length > 0 ? "opacity-30 blur-[1px]" : "opacity-100"
                      }`}
                    />

                    {/* Realtime Vignette */}
                    {colorGrading.lensInstructions.vignette > 0 && (
                      <div
                        className="pointer-events-none absolute inset-0 z-20 rounded-xl"
                        style={{
                          background: `radial-gradient(ellipse at center, transparent 40%, rgba(0,0,0,${colorGrading.lensInstructions.vignette * 0.95}) 100%)`,
                        }}
                      />
                    )}

                    {/* Realtime Film Grain */}
                    {colorGrading.filmGrain.strength > 0 && (
                      <div
                        className="pointer-events-none absolute inset-0 z-20 rounded-xl mix-blend-overlay"
                        style={{
                          opacity: colorGrading.filmGrain.strength,
                          backgroundImage: `url("data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noiseFilter'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='${
                            colorGrading.filmGrain.size === "35mm"
                              ? "0.85"
                              : colorGrading.filmGrain.size === "16mm"
                                ? "0.65"
                                : "0.45"
                          }' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noiseFilter)' opacity='${
                            0.35 + colorGrading.filmGrain.bias * 0.45
                          }'/%3E%3C/svg%3E")`,
                        }}
                      />
                    )}

                    {/* Lasso Overlay */}
                    {activeTool === "lasso" && lassoPoints.length > 1 && (
                      <svg
                        viewBox="0 0 1000 1000"
                        preserveAspectRatio="none"
                        className="pointer-events-none absolute inset-0 z-30 h-full w-full"
                      >
                        <path
                          d={getLassoPathString()}
                          fill="rgba(56, 189, 248, 0.18)"
                          stroke="#38bdf8"
                          strokeWidth="4"
                          strokeDasharray="8 8"
                        />
                      </svg>
                    )}

                    {/* Regional Box Overlay */}
                    {activeTool === "regional-edit" &&
                      regionalBox.width > 0 &&
                      regionalBox.height > 0 && (
                        <div
                          className="pointer-events-auto absolute z-30 rounded-lg border-2 border-dashed border-[#38bdf8] bg-[#38bdf8]/10"
                          style={{
                            left: `${regionalBox.x}%`,
                            top: `${regionalBox.y}%`,
                            width: `${regionalBox.width}%`,
                            height: `${regionalBox.height}%`,
                          }}
                        />
                      )}

                    {/* Floating Regional/Lasso Prompt */}
                    {((activeTool === "lasso" && lassoPoints.length > 2 && !isDraggingLasso) ||
                      (activeTool === "regional-edit" &&
                        regionalBox.width > 2 &&
                        !isSelectingRegion)) && (
                      <div
                        onMouseDown={(e) => e.stopPropagation()}
                        className="absolute bottom-4 left-1/2 z-50 flex w-[280px] -translate-x-1/2 items-center gap-2 rounded-full border border-white/20 bg-zinc-950/90 px-3.5 py-2 shadow-2xl backdrop-blur-xl sm:w-[340px]"
                      >
                        <input
                          type="text"
                          value={regionalPrompt}
                          onChange={(e) => setRegionalPrompt(e.target.value)}
                          onKeyDown={(e) => e.key === "Enter" && handleRunRegionalEdit()}
                          placeholder={copy.tools.regionalPromptPlaceholder}
                          className="min-w-0 flex-1 select-text bg-transparent text-xs font-medium text-white placeholder-white/40 focus:outline-none light:!text-white"
                        />
                        <button
                          type="button"
                          onClick={handleRunRegionalEdit}
                          disabled={isProcessing}
                          title={copy.tools.runSelectionEdit}
                          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#edff52] text-black transition hover:brightness-95"
                        >
                          <FiZap size={13} aria-hidden="true" />
                        </button>
                      </div>
                    )}

                    {/* Drawing & Shapes Canvas */}
                    <canvas
                      ref={drawingCanvasRef}
                      onMouseDown={startDrawing}
                      onMouseMove={drawStroke}
                      onMouseUp={stopDrawing}
                      onMouseLeave={stopDrawing}
                      onTouchStart={startDrawing}
                      onTouchMove={drawStroke}
                      onTouchEnd={stopDrawing}
                      className={`absolute inset-0 h-full w-full touch-none ${
                        activeTool === "draw" ||
                        activeTool === "eraser" ||
                        activeTool === "shapes"
                          ? "pointer-events-auto z-30 cursor-crosshair"
                          : "pointer-events-none z-10"
                      }`}
                    />

                    {/* Stacked Decomposed Layers */}
                    {decomposedLayers.length > 0 && (
                      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                        {decomposedLayers.map((layerUrl, idx) => {
                          const isVisible = isSoloMode
                            ? carouselIndex === idx
                            : visibleLayers[idx];
                          if (!isVisible) return null;
                          const isSelected = carouselIndex === idx;
                          return (
                            <img
                              key={idx}
                              src={layerUrl}
                              alt={`Layer ${idx + 1}`}
                              draggable={false}
                              onClick={(e) => {
                                e.stopPropagation();
                                setCarouselIndex(idx);
                              }}
                              className={`pointer-events-auto absolute inset-0 h-full w-full cursor-pointer select-none object-contain transition ${
                                isSelected ? "ring-2 ring-[#edff52]" : "hover:opacity-90"
                              }`}
                            />
                          );
                        })}
                      </div>
                    )}

                    {/* Processing Progress Overlay on Canvas */}
                    {isProcessing && (
                      <div className="absolute inset-0 z-40 flex flex-col items-center justify-center bg-zinc-950/70 p-6 backdrop-blur-sm">
                        <div className="mb-3 h-12 w-12 animate-spin rounded-full border-4 border-[#edff52]/20 border-t-[#edff52]" />
                        <p className="text-xs font-semibold uppercase tracking-widest text-white light:!text-white">
                          {copy.actions.processing} {progress}%
                        </p>
                      </div>
                    )}
                  </div>
                ) : (
                  <div
                    onClick={() => fileInputRef.current?.click()}
                    onDragEnter={handleDropzoneDragEnter}
                    onDragLeave={handleDropzoneDragLeave}
                    onDragOver={handleDropzoneDragOver}
                    onDrop={handleDropzoneDrop}
                    className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed p-14 transition ${
                      isDropzoneDragging
                        ? "border-[#edff52] bg-[#edff52]/10"
                        : "border-white/20 bg-white/[0.02] hover:border-[#edff52]/50 light:!border-zinc-300 light:!bg-zinc-50"
                    }`}
                  >
                    <FiUploadCloud size={28} className="mb-3 text-[#edff52] light:!text-[#718400]" />
                    <p className="text-sm font-semibold text-white light:!text-zinc-900">
                      Click or Drop Image Here
                    </p>
                    <p className="mt-1 text-xs text-white/45 light:!text-zinc-500">
                      Supports PNG, JPEG, WEBP up to 20MB
                    </p>
                  </div>
                )}
              </div>

              {/* Bottom Floating Canvas Micro-Toolbar */}
              <div className="absolute bottom-4 left-1/2 z-40 flex w-full max-w-xl -translate-x-1/2 flex-col items-center gap-2 px-4">
                {activeTool === "shapes" && (
                  <div className="flex items-center gap-3 rounded-lg border border-white/10 bg-[#101011]/95 px-3 py-1.5 shadow-xl backdrop-blur-xl light:!border-zinc-200 light:!bg-white/95">
                    <div className="flex items-center gap-1">
                      {[
                        { id: "line", label: copy.tools.line, icon: <FiMinus size={13} className="-rotate-45" /> },
                        { id: "arrow", label: copy.tools.arrow, icon: <FiArrowUpRight size={13} /> },
                        { id: "rect", label: copy.tools.rectangle, icon: <FiSquare size={13} /> },
                        { id: "circle", label: copy.tools.circle, icon: <FiCircle size={13} /> },
                      ].map((shape) => (
                        <button
                          key={shape.id}
                          type="button"
                          onClick={() => setActiveShape(shape.id)}
                          title={shape.label}
                          aria-label={shape.label}
                          className={`flex h-7 w-7 items-center justify-center rounded-md transition ${
                            activeShape === shape.id
                              ? "bg-[#edff52] text-black"
                              : "text-white/65 hover:text-white light:!text-zinc-600 light:hover:!text-zinc-900"
                          }`}
                        >
                          {shape.icon}
                        </button>
                      ))}
                    </div>
                    <div className="h-4 w-px bg-white/10 light:!bg-zinc-200" />
                    <div className="flex items-center gap-1.5">
                      {PRESET_COLORS.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => setShapeColor(c)}
                          className={`h-4 w-4 rounded-full border border-white/25 transition ${
                            shapeColor === c ? "scale-125 ring-2 ring-[#edff52]" : ""
                          }`}
                          style={{ backgroundColor: c }}
                        />
                      ))}
                    </div>
                  </div>
                )}

                {(activeTool === "draw" || activeTool === "eraser") && (
                  <div className="flex flex-wrap items-center gap-3 rounded-lg border border-white/10 bg-[#101011]/95 px-3 py-1.5 shadow-xl backdrop-blur-xl light:!border-zinc-200 light:!bg-white/95">
                    {activeTool === "draw" && (
                      <div className="flex items-center gap-1.5">
                        {PRESET_COLORS.map((c) => (
                          <button
                            key={c}
                            type="button"
                            onClick={() => setBrushColor(c)}
                            className={`h-4 w-4 rounded-full border border-white/25 transition ${
                              brushColor === c ? "scale-125 ring-2 ring-[#edff52]" : ""
                            }`}
                            style={{ backgroundColor: c }}
                          />
                        ))}
                      </div>
                    )}
                    <div className="flex items-center gap-2 text-xs">
                      <input
                        type="range"
                        min="2"
                        max="40"
                        value={brushSize}
                        onChange={(e) => setBrushSize(Number(e.target.value))}
                        className="h-1.5 w-20 appearance-none rounded-lg bg-white/10 accent-[#edff52] cursor-pointer light:!bg-zinc-200 light:!accent-[#718400]"
                      />
                      <span className="font-semibold tabular-nums text-white/75 light:!text-zinc-700">
                        {brushSize}px
                      </span>
                    </div>
                    <div className="flex items-center gap-1 text-xs">
                      <button
                        type="button"
                        onClick={handleUndo}
                        disabled={historyIndex < 0}
                        title={copy.tools.undoStroke}
                        aria-label={copy.tools.undoStroke}
                        className="flex h-7 w-7 items-center justify-center rounded text-white/70 hover:bg-white/10 disabled:opacity-30 light:!text-zinc-700"
                      >
                        <FiRotateCcw size={13} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={handleRedo}
                        disabled={historyIndex >= historyStack.length - 1}
                        title={copy.tools.redoStroke}
                        aria-label={copy.tools.redoStroke}
                        className="flex h-7 w-7 items-center justify-center rounded text-white/70 hover:bg-white/10 disabled:opacity-30 light:!text-zinc-700"
                      >
                        <FiRotateCw size={13} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={clearDrawingCanvas}
                        className="rounded px-2 py-1 text-[11px] font-medium text-red-400 hover:bg-white/10 light:!text-red-600"
                      >
                        Clear
                      </button>
                    </div>
                  </div>
                )}

                {/* Micro Toolbar */}
                <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-[#101011]/95 px-2.5 py-1.5 shadow-xl backdrop-blur-xl light:!border-zinc-200 light:!bg-white/95">
                  {[
                    { id: "pointer", title: copy.tools.selectPointerTool, icon: <FiMousePointer size={14} /> },
                    { id: "hand", title: copy.tools.panTool, icon: <FiMove size={14} /> },
                    { id: "lasso", title: copy.tools.lassoEdit, icon: <LassoIcon /> },
                    { id: "regional-edit", title: copy.tools.regionalEdit, icon: <FiCrop size={14} /> },
                    { id: "draw", title: copy.tools.highlightMarkerPen, icon: <FiEdit2 size={14} /> },
                    { id: "eraser", title: copy.tools.eraserTool, icon: <EraserIcon /> },
                    { id: "shapes", title: copy.tools.shapes, icon: <FiSquare size={14} /> },
                  ].map((t) => {
                    const active = activeTool === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() =>
                          setActiveTool(
                            t.id === "pointer" || t.id === "hand"
                              ? t.id
                              : activeTool === t.id
                                ? "pointer"
                                : t.id,
                          )
                        }
                        title={t.title}
                        aria-label={t.title}
                        className={`flex h-7 w-7 items-center justify-center rounded-md transition ${
                          active
                            ? "bg-[#edff52] text-black"
                            : "text-white/65 hover:bg-white/[0.06] hover:text-white light:!text-zinc-600 light:hover:!bg-zinc-100 light:hover:!text-zinc-900"
                        }`}
                      >
                        {t.icon}
                      </button>
                    );
                  })}

                  <div className="mx-1 h-4 w-px bg-white/10 light:!bg-zinc-200" />
                  <button
                    type="button"
                    aria-label="Zoom out"
                    onClick={() => setZoomLevel((z) => Math.max(50, z - 10))}
                    className="flex h-7 w-7 items-center justify-center rounded-md text-white/65 hover:text-white light:!text-zinc-600 light:hover:!text-zinc-900"
                  >
                    <FiMinus size={13} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={resetView}
                    title={copy.tools.resetZoomPan}
                    className="min-w-[40px] text-center text-xs font-medium tabular-nums text-white/80 light:!text-zinc-800"
                  >
                    {zoomLevel}%
                  </button>
                  <button
                    type="button"
                    aria-label="Zoom in"
                    onClick={() => setZoomLevel((z) => Math.min(200, z + 10))}
                    className="flex h-7 w-7 items-center justify-center rounded-md text-white/65 hover:text-white light:!text-zinc-600 light:hover:!text-zinc-900"
                  >
                    <FiPlus size={13} aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ── HISTORY TAB ── */}
          {workspaceView === "history" && (
            <>
              {(history.length > 0 || isProcessing) && (
                <section className="mb-4" aria-labelledby="layers-history-title">
                  <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
                    <div>
                      <h1 id="layers-history-title" className="text-xl font-medium tracking-tight">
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

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="relative block w-full sm:max-w-sm">
                      <FiSearch
                        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-white/35 light:!text-zinc-400"
                        aria-hidden="true"
                      />
                      <input
                        type="search"
                        value={historyQuery}
                        onChange={(e) => setHistoryQuery(e.target.value)}
                        placeholder={copy.workspace.searchResults}
                        aria-label={copy.workspace.searchResults}
                        className="h-9 w-full rounded-lg border border-white/10 bg-[#111112] pl-9 pr-3 text-xs text-white outline-none placeholder:text-white/35 focus:border-[#edff52]/60 light:!border-zinc-200 light:!bg-white light:!text-zinc-900 light:placeholder:!text-zinc-400"
                      />
                    </label>
                    <div className="flex gap-1.5">
                      {[
                        ["all", copy.workspace.allFilter],
                        ["saved", copy.workspace.savedFilter],
                      ].map(([key, label]) => (
                        <button
                          key={key}
                          type="button"
                          onClick={() => setHistoryFilter(key)}
                          className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                            historyFilter === key
                              ? "border-[#edff52] bg-[#edff52] text-black"
                              : "border-white/10 text-white/55 hover:text-white light:!border-zinc-200 light:!text-zinc-600"
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                </section>
              )}

              {visibleHistory.length > 0 || isProcessing ? (
                <div
                  className={`grid w-full grid-cols-1 gap-3 pb-6 ${
                    historyLayout === "grid" ? "md:grid-cols-2 2xl:grid-cols-3" : ""
                  }`}
                >
                  {isProcessing && !generateError && (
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
                          <FiLayers
                            size={18}
                            className="animate-pulse text-[#edff52] light:!text-[#718400]"
                            aria-hidden="true"
                          />
                        </div>
                        <div className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#edff52] light:!text-[#718400]">
                          {copy.actions.processing} {progress}%
                        </div>
                      </div>
                      <div
                        className={`flex flex-1 flex-col justify-between gap-2 border-t border-white/[0.06] bg-[#111112] p-3 light:!border-zinc-100 light:!bg-white ${
                          historyLayout === "list" ? "md:min-w-0 md:border-l md:border-t-0" : ""
                        }`}
                      >
                        <p className="line-clamp-2 text-xs leading-relaxed text-white/75 light:!text-zinc-700">
                          {prompt.trim() || activeToolLabel}
                        </p>
                        <div className="flex items-center justify-between gap-2 pt-1">
                          <span className="rounded-md border border-[#edff52]/25 bg-[#edff52]/10 px-2 py-0.5 text-[10px] font-medium text-[#edff52] light:!border-[#718400]/25 light:!bg-[#718400]/10 light:!text-[#718400]">
                            {activeToolLabel}
                          </span>
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#edff52] light:!text-[#718400]">
                            <FiLoader size={11} className="animate-spin" aria-hidden="true" />
                            <span>{copy.actions.processing}</span>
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
                    const layerCountBadge =
                      Array.isArray(entry.urls) && entry.urls.length > 1 ? entry.urls.length : 0;

                    return (
                      <div
                        key={entryKey}
                        onClick={() => setFullscreenUrl(entry.url)}
                        className={`group relative flex cursor-pointer flex-col overflow-hidden rounded-xl border border-white/[0.08] bg-[#101011] transition-colors hover:border-white/20 light:!border-zinc-200 light:!bg-white ${
                          listView ? "md:flex-row" : ""
                        }`}
                      >
                        <div
                          className={`relative aspect-[4/3] w-full overflow-hidden bg-black/40 light:!bg-zinc-100 ${
                            listView ? "md:w-64 md:shrink-0" : ""
                          }`}
                        >
                          <img
                            src={entry.url}
                            alt={entry.prompt || activeToolLabel}
                            className="h-full w-full object-cover transition-opacity hover:opacity-85"
                          />
                          {layerCountBadge > 0 && (
                            <span className="absolute left-2.5 top-2.5 rounded border border-white/15 bg-zinc-950/75 px-2 py-0.5 text-[10px] font-medium text-white backdrop-blur-sm">
                              {layerCountBadge} layers
                            </span>
                          )}
                        </div>

                        <div className="absolute right-2 top-2 hidden flex-col gap-2 opacity-0 transition-opacity group-hover:opacity-100 md:flex">
                          <button
                            type="button"
                            title={copiedPromptIndex === idx ? copy.actions.promptCopied : copy.actions.copyPrompt}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleCopyPrompt(entry.prompt, idx);
                            }}
                            className={`flex h-8 w-8 items-center justify-center rounded-full border border-white/10 bg-zinc-950/75 backdrop-blur-md transition hover:bg-[#edff52] hover:text-black ${
                              copiedPromptIndex === idx ? "text-[#edff52]" : "text-white"
                            }`}
                          >
                            {copiedPromptIndex === idx ? <FiCheck size={13} /> : <FiCopy size={13} />}
                          </button>
                          <button
                            type="button"
                            title={copiedImageIndex === idx ? copy.actions.imageCopied : copy.actions.copyImage}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleCopyImage(entry.url, idx);
                            }}
                            className={`flex h-8 w-8 items-center justify-center rounded-full border border-white/10 bg-zinc-950/75 backdrop-blur-md transition hover:bg-[#edff52] hover:text-black ${
                              copiedImageIndex === idx ? "text-[#edff52]" : "text-white"
                            }`}
                          >
                            {copiedImageIndex === idx ? <FiCheck size={13} /> : <FiImage size={13} />}
                          </button>
                          <button
                            type="button"
                            title={copy.actions.download}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDownloadSingle(entry.url, `layers-${entry.id || idx}.${outputFormat}`);
                            }}
                            className="flex h-8 w-8 items-center justify-center rounded-full border border-white/10 bg-zinc-950/75 text-white backdrop-blur-md transition hover:bg-[#edff52] hover:text-black"
                          >
                            <FiDownload size={13} aria-hidden="true" />
                          </button>
                        </div>

                        <MobileGenerationActions
                          actions={[
                            {
                              kind: "text",
                              label: copy.actions.copyPrompt,
                              onSelect: () => handleCopyPrompt(entry.prompt, idx),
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
                                handleDownloadSingle(
                                  entry.url,
                                  `layers-${entry.id || idx}.${outputFormat}`,
                                ),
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
                          <p className="line-clamp-2 text-xs leading-relaxed text-white/75 light:!text-zinc-700">
                            {entry.prompt || copy.menuItems[entry.tool] || copy.tabs.layers}
                          </p>
                          <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1">
                            <span className="rounded-md border border-[#edff52]/25 bg-[#edff52]/10 px-2 py-0.5 text-[10px] font-medium text-[#edff52] light:!border-[#718400]/25 light:!bg-[#718400]/10 light:!text-[#718400]">
                              {copy.menuItems[entry.tool] || entry.tool || copy.tabs.layers}
                            </span>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleOpenEntryInCanvas(entry);
                                }}
                                className="inline-flex h-7 items-center gap-1 rounded-md border border-white/10 px-2 text-[11px] font-medium text-white/75 transition hover:border-[#edff52]/40 hover:text-white light:!border-zinc-200 light:!text-zinc-700 light:hover:!border-[#718400]/45"
                              >
                                {copy.workspace.loadOnCanvas}
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleSavedItem(entry);
                                }}
                                className={`inline-flex h-7 items-center gap-1 rounded-md border px-2 text-[11px] transition ${
                                  isSaved
                                    ? "border-[#edff52]/30 bg-[#edff52]/10 text-[#edff52] light:!border-[#718400]/30 light:!bg-[#718400]/10 light:!text-[#718400]"
                                    : "border-white/10 text-white/55 hover:text-white light:!border-zinc-200 light:!text-zinc-600"
                                }`}
                              >
                                {isSaved ? <FiCheck size={11} /> : <FiBookmark size={11} />}
                                <span>{isSaved ? copy.workspace.saved : copy.workspace.save}</span>
                              </button>
                              {historyItems == null && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleDeleteHistory(entryKey);
                                  }}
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
              ) : !generateError ? (
                <div className="flex min-h-[240px] flex-col items-center justify-center rounded-xl border border-dashed border-white/10 bg-[#101011] px-5 py-7 text-center light:!border-zinc-200 light:!bg-white">
                  <span className="mb-3 flex h-9 w-9 items-center justify-center rounded-lg bg-white/[0.05] text-[#edff52] light:!bg-zinc-100 light:!text-[#718400]">
                    {history.length > 0 ? <FiSearch size={17} /> : <FiLayers size={17} />}
                  </span>
                  <h2 className="text-sm font-medium">
                    {history.length > 0
                      ? copy.workspace.noHistoryMatches
                      : copy.workspace.historyEmptyTitle}
                  </h2>
                  <p className="mt-1.5 max-w-md text-xs leading-5 text-white/45 light:!text-zinc-500">
                    {history.length > 0
                      ? copy.workspace.noHistoryMatchesDescription
                      : copy.workspace.historyEmptyDescription}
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
                      onClick={() => setWorkspaceView("library")}
                      className="mt-3 rounded-lg bg-[#edff52] px-3.5 py-2 text-xs font-medium text-black transition hover:brightness-95"
                    >
                      {copy.workspace.openCanvas}
                    </button>
                  )}
                </div>
              ) : null}
            </>
          )}

          {/* ── HOW IT WORKS TAB ── */}
          {workspaceView === "how" && (
            <section className="animate-fade-in-up pb-6" aria-labelledby="layers-studio-how-title">
              <p className="mb-2 text-xs font-medium uppercase tracking-wide text-[#edff52] light:!text-[#718400]">
                {copy.workspace.howItWorks}
              </p>
              <h2 id="layers-studio-how-title" className="text-xl font-medium tracking-tight">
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

      {/* Fullscreen Modal */}
      {fullscreenUrl && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/95 backdrop-blur-sm animate-fade-in"
          onClick={() => setFullscreenUrl(null)}
        >
          <button
            type="button"
            aria-label={copy.actions.close}
            className="absolute right-6 top-6 rounded-full border border-white/10 bg-white/10 p-3 text-white transition-colors hover:bg-white/20 light:!border-white/20 light:!bg-white/15 light:!text-white"
            onClick={(e) => {
              e.stopPropagation();
              setFullscreenUrl(null);
            }}
          >
            <FiX size={22} aria-hidden="true" />
          </button>
          <img
            src={fullscreenUrl}
            alt="Fullscreen layer preview"
            className="max-h-[95vh] max-w-[95vw] rounded-2xl object-contain shadow-2xl animate-scale-up"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
}
