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
} from "react-icons/fi";
import { processMixedMedia, uploadFile } from "../muapi.js";
import { formatErrorMessage } from "../utils/formatError.js";
import { migrateLegacyPersistKey, scopedPersistKey } from "../persistKey.js";
import MobileGenerationActions, {
  GenerationCopyButtons,
} from "./MobileGenerationActions.jsx";
import UploadedMediaDropdown, {
  useUploadedMediaLibrary,
} from "./UploadedMediaDropdown.jsx";
import {
  DEFAULT_MIXED_MEDIA_ANCHOR_MODEL,
  DEFAULT_MIXED_MEDIA_MODEL,
  MAX_VIDEO_SIZE_BYTES,
  MIXED_MEDIA_ANCHOR_MODELS,
  MIXED_MEDIA_LOOKS,
  MIXED_MEDIA_PROVIDER_META,
  MIXED_MEDIA_VIDEO_MODELS,
  extractFirstFrameBlob,
  getMixedMediaLookById,
  getMixedMediaVideoModel,
  validateMixedMediaInputs,
} from "../utils/mixedMediaConfig.js";
import en from "../messages/en/mixedMediaStudio.json";
import zh from "../messages/zh/mixedMediaStudio.json";
import cs from "../messages/cs/mixedMediaStudio.json";
import { resolveCopy } from "../i18nUtils";

const MIXED_MEDIA_TOASTER_ID = "mixed-media-studio";
const RESULTS_PERSIST_KEY = "hg_mixed_media_results_v1";
const LIBRARY_PERSIST_KEY = "hg_mixed_media_library_v1";
const MAX_STORED_VIDEOS = 200;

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

function StudioSwitch({ checked, onChange, label, help, lockedBadge }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="flex items-center gap-1.5">
        <span className="text-xs font-medium text-white/80 light:!text-zinc-700">
          {label}
        </span>
        {help && <InfoTooltip text={help} label={label} />}
      </div>
      {lockedBadge ? (
        <span className="rounded bg-[#edff52]/15 px-2 py-0.5 text-[10px] font-medium text-[#edff52] light:!bg-[#718400]/15 light:!text-[#718400]">
          {lockedBadge}
        </span>
      ) : (
        <button
          type="button"
          role="switch"
          aria-checked={checked}
          aria-label={label}
          onClick={() => onChange(!checked)}
          className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border transition-colors ${
            checked
              ? "border-[#edff52] bg-[#edff52]"
              : "border-white/20 bg-white/10"
          }`}
        >
          <span
            className={`inline-block h-3.5 w-3.5 transform rounded-full transition-transform ${
              checked
                ? "translate-x-4 bg-black"
                : "translate-x-0.5 bg-white/80"
            }`}
          />
        </button>
      )}
    </div>
  );
}

export default function MixedMediaStudio({
  apiKey,
  locale = "en",
  onNavigateTab,
  onGenerationStart,
  onGenerationEnd,
  onGenerationComplete,
  onGenerationError,
}) {
  const copy = useMemo(() => resolveCopy(en, { zh, cs }[locale], locale), [locale]);
  const videoInputRef = useRef(null);
  const lookTriggerRef = useRef(null);
  const videoDragCounterRef = useRef(0);
  const timerRef = useRef(null);

  const [selectedModelId, setSelectedModelId] = useState(
    DEFAULT_MIXED_MEDIA_MODEL,
  );
  const [anchorModelId, setAnchorModelId] = useState(
    DEFAULT_MIXED_MEDIA_ANCHOR_MODEL,
  );
  const [selectedLookId, setSelectedLookId] = useState(MIXED_MEDIA_LOOKS[0].id);
  const [restyleFirstFrame, setRestyleFirstFrame] = useState(true);
  const [details, setDetails] = useState("");
  const [negativePrompt, setNegativePrompt] = useState(
    "photorealistic, blurry, distorted",
  );
  const [resolution, setResolution] = useState("720p");
  const [aspectRatio, setAspectRatio] = useState("16:9");
  const [generateAudio, setGenerateAudio] = useState(true);
  const [keepOriginalSound, setKeepOriginalSound] = useState(true);
  const [highBitrate, setHighBitrate] = useState(false);

  const [uploadedVideo, setUploadedVideo] = useState(null);
  const [firstFrameBlob, setFirstFrameBlob] = useState(null);
  const [firstFramePreviewUrl, setFirstFramePreviewUrl] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [isVideoDragging, setIsVideoDragging] = useState(false);

  const [modelPickerOpen, setModelPickerOpen] = useState(false);
  const [modelSearch, setModelSearch] = useState("");
  const [modelProviderFilter, setModelProviderFilter] = useState("all");
  const [collapsedProviders, setCollapsedProviders] = useState({});
  const [modelImgErrorId, setModelImgErrorId] = useState(null);
  const [lookPickerOpen, setLookPickerOpen] = useState(false);
  const [lookPopupStyle, setLookPopupStyle] = useState(null);

  const [workspaceView, setWorkspaceView] = useState("history");
  const [historyQuery, setHistoryQuery] = useState("");
  const [historyFilter, setHistoryFilter] = useState("all");
  const [historyLayout, setHistoryLayout] = useState("grid");
  const [armedDeleteId, setArmedDeleteId] = useState(null);
  const [fullscreenVideo, setFullscreenVideo] = useState(null);

  const [generating, setGenerating] = useState(false);
  const [elapsedTime, setElapsedTime] = useState(0);
  const [generationStage, setGenerationStage] = useState("");
  const [pendingStyledFrameUrl, setPendingStyledFrameUrl] = useState(null);
  const [validationError, setValidationError] = useState(null);

  const [results, setResults] = useState([]);
  const [library, setLibrary] = useState([]);

  const {
    videos: uploadedVideos,
    recordMedia,
    deleteMedia,
  } = useUploadedMediaLibrary(apiKey);

  const selectedModel = useMemo(
    () => getMixedMediaVideoModel(selectedModelId),
    [selectedModelId],
  );
  const selectedLook = useMemo(
    () => getMixedMediaLookById(selectedLookId),
    [selectedLookId],
  );
  const selectedProvider =
    MIXED_MEDIA_PROVIDER_META[selectedModel.providerKey] ||
    MIXED_MEDIA_PROVIDER_META.bytedance;

  // Read optional ?look=<id> deep link on mount
  useEffect(() => {
    if (typeof window === "undefined") return;
    const lookParam = new URLSearchParams(window.location.search).get("look");
    if (
      lookParam &&
      MIXED_MEDIA_LOOKS.some((item) => item.id === lookParam)
    ) {
      setSelectedLookId(lookParam);
    }
  }, []);

  // Load persisted history and saved library scoped per API key
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const scopedResKey = scopedPersistKey(RESULTS_PERSIST_KEY, apiKey);
      const scopedLibKey = scopedPersistKey(LIBRARY_PERSIST_KEY, apiKey);
      migrateLegacyPersistKey(RESULTS_PERSIST_KEY, apiKey);
      migrateLegacyPersistKey(LIBRARY_PERSIST_KEY, apiKey);
      const rawRes = localStorage.getItem(scopedResKey);
      const rawLib = localStorage.getItem(scopedLibKey);
      setResults(rawRes ? JSON.parse(rawRes) : []);
      setLibrary(rawLib ? JSON.parse(rawLib) : []);
    } catch {
      setResults([]);
      setLibrary([]);
    }
  }, [apiKey]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      localStorage.setItem(
        scopedPersistKey(RESULTS_PERSIST_KEY, apiKey),
        JSON.stringify(results.slice(0, MAX_STORED_VIDEOS)),
      );
    } catch {
      // ignore quota errors
    }
  }, [results, apiKey]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      localStorage.setItem(
        scopedPersistKey(LIBRARY_PERSIST_KEY, apiKey),
        JSON.stringify(library.slice(0, MAX_STORED_VIDEOS)),
      );
    } catch {
      // ignore quota errors
    }
  }, [library, apiKey]);

  // Sync resolution & aspect ratio defaults when switching models
  useEffect(() => {
    if (
      Array.isArray(selectedModel.resolutions) &&
      !selectedModel.resolutions.includes(resolution)
    ) {
      setResolution(
        selectedModel.defaultResolution || selectedModel.resolutions[0],
      );
    }
    if (
      selectedModel.supportsAspectRatio &&
      Array.isArray(selectedModel.aspectRatios) &&
      !selectedModel.aspectRatios.includes(aspectRatio)
    ) {
      setAspectRatio(
        selectedModel.defaultAspectRatio || selectedModel.aspectRatios[0],
      );
    }
    if (selectedModel.requiresImagesList) {
      setRestyleFirstFrame(true);
    }
  }, [selectedModel, resolution, aspectRatio]);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  useEffect(() => {
    if (validationError && uploadedVideo?.url) {
      setValidationError(null);
    }
  }, [validationError, uploadedVideo, selectedModelId, restyleFirstFrame]);

  useEffect(() => {
    if (!lookPickerOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === "Escape") setLookPickerOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [lookPickerOpen]);

  const toggleLookPopup = useCallback(() => {
    setModelPickerOpen(false);
    setLookPickerOpen((prev) => {
      if (prev) return false;
      if (typeof window !== "undefined") {
        const rect = lookTriggerRef.current?.getBoundingClientRect();
        const isDesktop = window.innerWidth >= 768;
        if (isDesktop && rect) {
          const width = Math.min(680, window.innerWidth - 32);
          const estHeight = Math.min(620, window.innerHeight - 96);
          const left = Math.max(16, Math.min(rect.left + 12, window.innerWidth - width - 16));
          const top = Math.max(72, Math.min(rect.top - 110, window.innerHeight - estHeight - 16));
          setLookPopupStyle({ top: `${top}px`, left: `${left}px`, width: `${width}px`, maxHeight: `${estHeight}px` });
        } else {
          setLookPopupStyle(null);
        }
      }
      return true;
    });
  }, []);

  const updateLook = useCallback((lookId) => {
    setSelectedLookId(lookId);
    setLookPickerOpen(false);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.set("look", lookId);
      window.history.replaceState(
        window.history.state,
        "",
        `${url.pathname}${url.search}${url.hash}`,
      );
    }
  }, []);

  const replaceFirstFramePreview = useCallback((blob) => {
    setFirstFramePreviewUrl((prev) => {
      if (prev?.startsWith("blob:")) URL.revokeObjectURL(prev);
      return blob ? URL.createObjectURL(blob) : null;
    });
    setFirstFrameBlob(blob || null);
  }, []);

  const handleVideoFile = async (file) => {
    if (!file) return;
    if (!file.type?.startsWith("video/")) {
      toast.error(copy.errors.videoType, { toasterId: MIXED_MEDIA_TOASTER_ID });
      return;
    }
    if (file.size > MAX_VIDEO_SIZE_BYTES) {
      toast.error(copy.errors.videoSize, { toasterId: MIXED_MEDIA_TOASTER_ID });
      return;
    }
    if (!apiKey) {
      toast.error(copy.errors.apiKey, { toasterId: MIXED_MEDIA_TOASTER_ID });
      return;
    }

    const previewUrl = URL.createObjectURL(file);
    setUploadedVideo({ name: file.name, previewUrl, url: null });
    setUploading(true);
    setUploadProgress(0);

    try {
      const [frameBlob, uploadedUrl] = await Promise.all([
        extractFirstFrameBlob(file),
        uploadFile(apiKey, file, setUploadProgress),
      ]);
      replaceFirstFramePreview(frameBlob);
      setUploadedVideo({ name: file.name, previewUrl, url: uploadedUrl });
      recordMedia("videos", uploadedUrl, file.name);
      toast.success(
        frameBlob
          ? copy.messages.videoUploaded
          : copy.messages.videoUploadedNoFrame,
        { toasterId: MIXED_MEDIA_TOASTER_ID },
      );
    } catch (error) {
      URL.revokeObjectURL(previewUrl);
      setUploadedVideo(null);
      replaceFirstFramePreview(null);
      const msg = formatErrorMessage(error, copy.errors.uploadFailed);
      toast.error(msg, { toasterId: MIXED_MEDIA_TOASTER_ID });
      onGenerationError?.(msg);
    } finally {
      setUploading(false);
      setUploadProgress(0);
    }
  };

  const handleSelectFromLibrary = async (item) => {
    if (!item?.url) return;
    setUploadedVideo({
      name: item.name || copy.controls.uploadedVideoDefault,
      previewUrl: item.url,
      url: item.url,
    });
    const frameBlob = await extractFirstFrameBlob(item.url);
    replaceFirstFramePreview(frameBlob);
  };

  const clearVideo = () => {
    if (uploadedVideo?.previewUrl?.startsWith("blob:")) {
      URL.revokeObjectURL(uploadedVideo.previewUrl);
    }
    setUploadedVideo(null);
    replaceFirstFramePreview(null);
  };

  const handleGenerate = async () => {
    if (generating || uploading) return;

    if (!apiKey) {
      toast.error(copy.errors.apiKey, { toasterId: MIXED_MEDIA_TOASTER_ID });
      return;
    }

    const validation = validateMixedMediaInputs({
      videoUrl: uploadedVideo?.url,
      modelId: selectedModel.id,
      restyleFirstFrame,
      hasFirstFrameSource: Boolean(firstFrameBlob),
    });

    if (!validation.valid) {
      const msg = copy.errors[validation.errorKey] || copy.errors.missingVideo;
      setValidationError(msg);
      toast.error(msg, { toasterId: MIXED_MEDIA_TOASTER_ID });
      return;
    }

    setValidationError(null);
    setGenerating(true);
    setElapsedTime(0);
    setGenerationStage("rendering_video");
    setPendingStyledFrameUrl(null);
    setWorkspaceView("history");
    timerRef.current = setInterval(() => {
      setElapsedTime((prev) => prev + 1);
    }, 1000);
    onGenerationStart?.({ label: `${selectedLook.name} · ${selectedModel.name}` });

    try {
      const result = await processMixedMedia(apiKey, {
        model: selectedModel.id,
        anchorModelId,
        videoUrl: uploadedVideo.url,
        firstFrameFile: firstFrameBlob,
        restyleFirstFrame,
        lookId: selectedLook.id,
        details,
        negativePrompt,
        resolution,
        aspectRatio,
        generateAudio,
        keepOriginalSound,
        highBitrate,
        onStageChange: (stage) => setGenerationStage(stage),
        onFrameStyled: (url) => setPendingStyledFrameUrl(url),
      });

      const videoUrl = result?.url || result?.outputs?.[0];
      if (!videoUrl) {
        throw new Error(copy.errors.generationFailed);
      }

      const entry = {
        id: result.request_id || `${Date.now()}`,
        url: videoUrl,
        styledFrameUrl: result.styledFrameUrl || null,
        lookId: selectedLook.id,
        modelId: selectedModel.id,
        details: details.trim(),
        negativePrompt: negativePrompt.trim(),
        resolution: selectedModel.resolutions ? resolution : null,
        aspectRatio: selectedModel.supportsAspectRatio ? aspectRatio : null,
        createdAt: Date.now(),
      };

      setResults((prev) => [entry, ...prev].slice(0, MAX_STORED_VIDEOS));
      toast.success(copy.messages.generationComplete, {
        toasterId: MIXED_MEDIA_TOASTER_ID,
      });
      onGenerationComplete?.({ url: videoUrl, label: selectedLook.name });
    } catch (error) {
      const msg = formatErrorMessage(error, copy.errors.generationFailed);
      toast.error(msg, { toasterId: MIXED_MEDIA_TOASTER_ID });
      onGenerationError?.(msg);
    } finally {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      setGenerating(false);
      setGenerationStage("");
      setPendingStyledFrameUrl(null);
      onGenerationEnd?.();
    }
  };

  const toggleSaveEntry = (entry) => {
    const key = String(entry.id || entry.url);
    setLibrary((prev) => {
      if (prev.some((item) => String(item.id || item.url) === key)) {
        return prev.filter((item) => String(item.id || item.url) !== key);
      }
      return [entry, ...prev].slice(0, MAX_STORED_VIDEOS);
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
    toast.success(copy.messages.deleted, { toasterId: MIXED_MEDIA_TOASTER_ID });
  };

  const reuseEntry = (entry) => {
    if (entry.lookId) setSelectedLookId(entry.lookId);
    if (entry.modelId) setSelectedModelId(entry.modelId);
    if (entry.details !== undefined) setDetails(entry.details);
    if (entry.negativePrompt !== undefined) setNegativePrompt(entry.negativePrompt);
    if (entry.resolution) setResolution(entry.resolution);
    if (entry.aspectRatio) setAspectRatio(entry.aspectRatio);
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
      const look = getMixedMediaLookById(item.lookId);
      const model = getMixedMediaVideoModel(item.modelId);
      return `${look.name} ${model.name} ${item.details || ""}`
        .toLowerCase()
        .includes(q);
    });
  }, [results, historyFilter, savedKeySet, historyQuery]);

  const { modelProviderTabs, filteredModelCount, modelGroups } = useMemo(() => {
    const providerTabs = [
      { id: "all", label: copy.controls.allModels || "All" },
      ...Object.values(MIXED_MEDIA_PROVIDER_META)
        .filter((meta) => MIXED_MEDIA_VIDEO_MODELS.some((m) => m.providerKey === meta.key))
        .map((meta) => ({ id: meta.key, label: meta.name })),
    ];

    const q = modelSearch.trim().toLowerCase();
    const map = new Map();
    let total = 0;

    for (const model of MIXED_MEDIA_VIDEO_MODELS) {
      if (modelProviderFilter !== "all" && model.providerKey !== modelProviderFilter) continue;
      const meta = MIXED_MEDIA_PROVIDER_META[model.providerKey] || {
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
    { id: "video", label: copy.tabs?.aiModels || "AI Models" },
    { id: "effects", label: copy.tabs?.effects || "Effects" },
    {
      id: "mixed-media",
      label: copy.tabs?.mixedMedia || "Mixed Media",
      active: true,
    },
    { id: "lipsync", label: copy.tabs?.lipSync || "Lip Sync" },
    { id: "clipping", label: copy.tabs?.clipping || "AI Clipping" },
    { id: "motion-control", label: copy.tabs?.motionControl || "Motion Control" },
    { id: "vibe-motion", label: copy.tabs?.vibeMotion || "Vibe Motion" },
    { id: "marketing", label: copy.tabs?.marketing || "Marketing" },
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
          isList ? "aspect-video w-full shrink-0 sm:w-56" : "aspect-video w-full"
        }`}
      >
        {pendingStyledFrameUrl && (
          <img
            src={pendingStyledFrameUrl}
            alt={copy.workspace.frameAnchorPreview}
            className="absolute inset-0 h-full w-full object-cover opacity-40 blur-[2px]"
          />
        )}
        <div className="relative z-10 flex flex-col items-center gap-2 px-3 text-center">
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
            {copy.workspace.generatingCardTitle}
          </p>
          <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-white/50 light:!text-zinc-600">
            {copy.workspace.generatingHint
              .replace(
                "{stage}",
                copy.stages[generationStage] || copy.stages.rendering_video,
              )
              .replace("{elapsed}", String(elapsedTime))}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
          <span className="rounded bg-[#edff52]/15 px-1.5 py-0.5 font-medium text-[#edff52] light:!bg-[#718400]/15 light:!text-[#718400]">
            {selectedLook.name}
          </span>
          <span className="text-white/45 light:!text-zinc-500">
            {selectedModel.name}
          </span>
        </div>
      </div>
    </article>
  );

  return (
    <div className="video-studio-workspace relative flex h-full min-h-0 w-full flex-col overflow-x-hidden overflow-y-auto custom-scrollbar bg-[#09090a] text-white xl:flex-row xl:overflow-hidden light:!bg-slate-50 light:!text-zinc-900">
      <Toaster
        id={MIXED_MEDIA_TOASTER_ID}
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
      {/* LEFT SIDEBAR: Mixed Media Controls                                */}
      {/* ================================================================= */}
      <aside className="relative flex w-full shrink-0 flex-col border-b border-white/[0.08] bg-[#101011] xl:h-full xl:min-h-0 xl:w-[clamp(350px,22vw,425px)] xl:border-b-0 xl:border-r light:!border-zinc-200 light:!bg-white">
        {/* Top Video Section Nav */}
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
          {/* V2V Model Picker Card */}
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
                  setLookPickerOpen(false);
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
                      className="h-10 w-10 object-contain opacity-85"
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

          {/* Visual Look Picker Card */}
          <section className="space-y-2" aria-label={copy.controls.lookLabel}>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <h3 className="text-xs font-medium text-white/55 light:!text-zinc-600">
                  {copy.controls.lookLabel}
                </h3>
                <InfoTooltip
                  text={selectedLook.stylePrompt}
                  label={selectedLook.name}
                />
              </div>
              <span className="text-[11px] text-white/45 light:!text-zinc-500">
                {copy.controls.lookCount.replace(
                  "{count}",
                  String(MIXED_MEDIA_LOOKS.length),
                )}
              </span>
            </div>

            <div className="rounded-lg border border-white/[0.08] bg-[#0d0d0e] p-2 light:!border-zinc-200 light:!bg-zinc-50">
              <button
                ref={lookTriggerRef}
                type="button"
                aria-haspopup="dialog"
                aria-expanded={lookPickerOpen}
                onClick={toggleLookPopup}
                className={`group/model relative block h-[136px] w-full overflow-hidden rounded-lg border text-left transition-colors ${
                  lookPickerOpen
                    ? "border-[#edff52]/50 light:!border-[#718400]/45"
                    : "border-white/10 hover:border-white/25 light:!border-zinc-200 light:hover:!border-zinc-300"
                }`}
              >
                <img
                  src={selectedLook.thumb}
                  alt={selectedLook.name}
                  className="absolute inset-0 h-full w-full object-cover object-[38%_center] transition-transform duration-300 group-hover/model:scale-[1.03]"
                />
                <span className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-black/10" />
                <span className="video-model-card-overlay absolute left-3 top-3 rounded border border-white/15 bg-black/45 px-2 py-1 text-[10px] text-white/85 backdrop-blur-sm">
                  {copy.controls.lookBadge}
                </span>
                <span className="video-model-card-overlay absolute right-3 top-3 inline-flex items-center gap-1.5 rounded-lg bg-black/60 px-2.5 py-1.5 text-[11px] font-medium text-white backdrop-blur-sm">
                  {copy.controls.change}
                  <FiArrowDown className="-rotate-90" aria-hidden="true" />
                </span>
                <span className="video-model-card-overlay absolute inset-x-3 bottom-3 truncate text-left text-sm font-medium text-white">
                  {selectedLook.name}
                </span>
              </button>
            </div>
          </section>

          {/* Source Video Upload + Uploaded Videos Dropdown */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-medium text-white/80 light:!text-zinc-700">
                  {copy.controls.sourceClipLabel}
                  <span className="ml-0.5 text-[#edff52] light:!text-[#718400]">
                    *
                  </span>
                </span>
                <InfoTooltip
                  text={copy.controls.sourceClipHint}
                  label={copy.controls.sourceClipLabel}
                />
              </div>
              {uploadedVideo?.url && (
                <button
                  type="button"
                  onClick={clearVideo}
                  disabled={uploading || generating}
                  className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-red-400 transition hover:text-red-300 light:!text-red-600 disabled:opacity-50"
                >
                  <FiTrash2 size={11} aria-hidden="true" />
                  <span>{copy.controls.removeVideo}</span>
                </button>
              )}
            </div>

            <input
              ref={videoInputRef}
              type="file"
              accept="video/mp4,video/webm,video/quicktime"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) handleVideoFile(file);
              }}
            />

            {uploadedVideo ? (
              <div className="overflow-hidden rounded-lg border border-white/10 bg-[#0d0d0e] light:!border-zinc-200 light:!bg-zinc-50">
                <div className="relative bg-black">
                  <video
                    src={uploadedVideo.previewUrl || uploadedVideo.url}
                    controls
                    muted
                    playsInline
                    preload="metadata"
                    className="aspect-video w-full bg-black object-contain"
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
                  <div className="flex min-w-0 items-center gap-2">
                    {firstFramePreviewUrl && (
                      <img
                        src={firstFramePreviewUrl}
                        alt="Frame 0"
                        className="h-5 w-5 shrink-0 rounded object-cover"
                      />
                    )}
                    <span className="truncate font-medium text-white/75 light:!text-zinc-700">
                      {uploadedVideo.name}
                    </span>
                  </div>
                  <span className="shrink-0 rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium text-emerald-400 light:!text-emerald-700">
                    {copy.controls.ready}
                  </span>
                </div>
              </div>
            ) : (
              <div
                role="button"
                tabIndex={0}
                onClick={() => !uploading && videoInputRef.current?.click()}
                onKeyDown={(e) => {
                  if ((e.key === "Enter" || e.key === " ") && !uploading) {
                    e.preventDefault();
                    videoInputRef.current?.click();
                  }
                }}
                onDragEnter={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  videoDragCounterRef.current += 1;
                  if (e.dataTransfer?.items?.length) setIsVideoDragging(true);
                }}
                onDragLeave={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  videoDragCounterRef.current -= 1;
                  if (videoDragCounterRef.current <= 0) {
                    videoDragCounterRef.current = 0;
                    setIsVideoDragging(false);
                  }
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  videoDragCounterRef.current = 0;
                  setIsVideoDragging(false);
                  const file = e.dataTransfer?.files?.[0];
                  if (file) handleVideoFile(file);
                }}
                className={`flex min-h-[104px] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed px-4 py-4 text-center transition ${
                  isVideoDragging
                    ? "border-[#edff52] bg-[#edff52]/10 light:!border-[#718400] light:!bg-[#718400]/10"
                    : validationError && !uploadedVideo?.url
                      ? "border-red-400/70 bg-red-500/[0.06] light:!border-red-500 light:!bg-red-50"
                      : "border-white/15 bg-[#111112] hover:border-white/30 light:!border-zinc-300 light:!bg-zinc-50 light:hover:!border-zinc-400"
                }`}
              >
                <FiUploadCloud
                  size={20}
                  className="text-[#edff52] light:!text-[#718400]"
                  aria-hidden="true"
                />
                <span className="text-xs font-medium text-white/80 light:!text-zinc-700">
                  {copy.controls.dropVideoTitle}
                </span>
                <span className="text-[11px] text-white/45 light:!text-zinc-500">
                  {copy.controls.dropVideoSub}
                </span>
              </div>
            )}

            <UploadedMediaDropdown
              label={copy.controls.uploadedVideos}
              type="video"
              items={uploadedVideos}
              isSelected={(item) => item.url === uploadedVideo?.url}
              onSelect={handleSelectFromLibrary}
              onDelete={(item) => {
                const url = typeof item === "string" ? item : item?.url;
                if (uploadedVideo?.url === url) clearVideo();
                if (url) deleteMedia("videos", url);
              }}
              deleteTitle={copy.controls.removeVideo}
              defaultName={copy.controls.uploadedVideoDefault}
            />
          </div>

          {/* Frame-0 Look Lock */}
          {selectedModel.supportsImagesList && (
            <div className="space-y-3 rounded-lg border border-white/[0.08] bg-[#0d0d0e] p-3 light:!border-zinc-200 light:!bg-zinc-50">
              <StudioSwitch
                checked={restyleFirstFrame}
                onChange={setRestyleFirstFrame}
                label={copy.controls.firstFrameLockLabel}
                help={copy.controls.firstFrameLockHelp}
                lockedBadge={
                  selectedModel.requiresImagesList
                    ? copy.controls.requiredByModel
                    : null
                }
              />

              {(restyleFirstFrame || selectedModel.requiresImagesList) && (
                <div className="space-y-1.5">
                  <span className="text-[11px] font-medium text-white/55 light:!text-zinc-600">
                    {copy.controls.anchorModelLabel}
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {MIXED_MEDIA_ANCHOR_MODELS.map((anchor) => {
                      const isSelected = anchor.id === anchorModelId;
                      return (
                        <button
                          key={anchor.id}
                          type="button"
                          onClick={() => setAnchorModelId(anchor.id)}
                          className={`rounded-md border px-2 py-1.5 text-left text-[11px] font-medium transition ${
                            isSelected
                              ? "border-[#edff52] bg-[#edff52]/10 text-[#edff52] light:!border-[#718400] light:!bg-[#718400]/10 light:!text-[#718400]"
                              : "border-white/10 bg-[#141416] text-white/65 hover:text-white light:!border-zinc-200 light:!bg-white light:!text-zinc-600"
                          }`}
                        >
                          <div className="truncate">{anchor.name}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Optional Shot Details & Negative Cues */}
          <div className="space-y-2">
            <label
              htmlFor="mixed-media-details"
              className="block text-xs font-medium text-white/80 light:!text-zinc-700"
            >
              {copy.controls.detailsLabel}
            </label>
            <textarea
              id="mixed-media-details"
              rows={2}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder={copy.controls.detailsPlaceholder}
              className="w-full resize-y rounded-lg border border-white/10 bg-[#111112] px-3 py-2 text-xs leading-relaxed text-white outline-none placeholder:text-white/30 transition focus:border-[#edff52]/60 light:!border-zinc-200 light:!bg-white light:!text-zinc-900 light:placeholder:!text-zinc-400 light:focus:!border-[#718400]"
            />
          </div>

          <div className="space-y-2">
            <label
              htmlFor="mixed-media-negative"
              className="block text-xs font-medium text-white/80 light:!text-zinc-700"
            >
              {copy.controls.negativeLabel}
            </label>
            <input
              id="mixed-media-negative"
              type="text"
              value={negativePrompt}
              onChange={(e) => setNegativePrompt(e.target.value)}
              placeholder={copy.controls.negativePlaceholder}
              className="h-9 w-full rounded-lg border border-white/10 bg-[#111112] px-3 text-xs text-white outline-none placeholder:text-white/30 transition focus:border-[#edff52]/60 light:!border-zinc-200 light:!bg-white light:!text-zinc-900 light:placeholder:!text-zinc-400 light:focus:!border-[#718400]"
            />
          </div>

          {/* Dynamic Model Controls */}
          {Array.isArray(selectedModel.resolutions) && (
            <div className="space-y-1.5">
              <span className="text-xs font-medium text-white/80 light:!text-zinc-700">
                {copy.controls.resolutionLabel}
              </span>
              <div className="flex flex-wrap gap-1.5">
                {selectedModel.resolutions.map((resOpt) => (
                  <button
                    key={resOpt}
                    type="button"
                    onClick={() => setResolution(resOpt)}
                    className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                      resolution === resOpt
                        ? "border-[#edff52] bg-[#edff52] text-black"
                        : "border-white/10 bg-[#111112] text-white/65 hover:text-white light:!border-zinc-200 light:!bg-white light:!text-zinc-700"
                    }`}
                  >
                    {resOpt.toUpperCase()}
                  </button>
                ))}
              </div>
            </div>
          )}

          {selectedModel.supportsAspectRatio &&
            Array.isArray(selectedModel.aspectRatios) && (
              <div className="space-y-1.5">
                <span className="text-xs font-medium text-white/80 light:!text-zinc-700">
                  {copy.controls.aspectRatioLabel}
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {selectedModel.aspectRatios.map((ratioOpt) => (
                    <button
                      key={ratioOpt}
                      type="button"
                      onClick={() => setAspectRatio(ratioOpt)}
                      className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                        aspectRatio === ratioOpt
                          ? "border-[#edff52] bg-[#edff52] text-black"
                          : "border-white/10 bg-[#111112] text-white/65 hover:text-white light:!border-zinc-200 light:!bg-white light:!text-zinc-700"
                      }`}
                    >
                      {ratioOpt}
                    </button>
                  ))}
                </div>
              </div>
            )}

          {(selectedModel.supportsGenerateAudio ||
            selectedModel.supportsKeepOriginalSound ||
            selectedModel.supportsHighBitrate) && (
            <div className="space-y-2.5 rounded-lg border border-white/[0.08] bg-[#0d0d0e] p-3 light:!border-zinc-200 light:!bg-zinc-50">
              {selectedModel.supportsGenerateAudio && (
                <StudioSwitch
                  checked={generateAudio}
                  onChange={setGenerateAudio}
                  label={copy.controls.generateAudioLabel}
                />
              )}
              {selectedModel.supportsKeepOriginalSound && (
                <StudioSwitch
                  checked={keepOriginalSound}
                  onChange={setKeepOriginalSound}
                  label={copy.controls.keepOriginalSoundLabel}
                />
              )}
              {selectedModel.supportsHighBitrate && (
                <StudioSwitch
                  checked={highBitrate}
                  onChange={setHighBitrate}
                  label={copy.controls.highBitrateLabel}
                />
              )}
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
                  {(modelProviderTabs.find((t) => t.id === modelProviderFilter) || modelProviderTabs[0]).label}{" "}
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
                    const groupDomId = `mixed-media-model-provider-${meta.key}`;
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
                                className="h-full w-full object-contain p-1"
                              />
                            ) : (
                              <span>{meta.name.slice(0, 2).toUpperCase()}</span>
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

        {/* Look Picker Floating Popup (5-col portrait cards) */}
        {lookPickerOpen && (
          <>
            <div
              className="fixed inset-0 z-[85] bg-black/40 backdrop-blur-[1px]"
              onClick={() => setLookPickerOpen(false)}
              aria-hidden="true"
            />
            <div
              role="dialog"
              aria-label={copy.controls.selectLook}
              style={lookPopupStyle || undefined}
              onClick={(e) => e.stopPropagation()}
              className={`fixed z-[90] flex flex-col overflow-hidden rounded-xl border border-white/[0.08] bg-[#111113] p-3.5 shadow-[0_20px_60px_rgba(0,0,0,0.7)] light:!border-zinc-200 light:!bg-white light:!shadow-2xl ${
                lookPopupStyle
                  ? ""
                  : "inset-x-4 top-[84px] max-h-[calc(100vh-104px)]"
              }`}
            >
              <div className="mb-2.5 flex shrink-0 items-center justify-between gap-2">
                <span className="text-[11px] font-medium uppercase tracking-[0.08em] text-white/50 light:!text-zinc-500">
                  {copy.controls.lookLabel}
                </span>
                <button
                  type="button"
                  aria-label={copy.actions.close}
                  onClick={() => setLookPickerOpen(false)}
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-white/45 transition hover:bg-white/[0.06] hover:text-white light:!text-zinc-500 light:hover:!bg-zinc-100 light:hover:!text-zinc-900"
                >
                  <FiX size={14} aria-hidden="true" />
                </button>
              </div>

              <div className="custom-scrollbar min-h-0 flex-1 overflow-y-auto pr-1">
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-5">
                  {MIXED_MEDIA_LOOKS.map((look) => {
                    const isSelected = look.id === selectedLook.id;
                    return (
                      <button
                        key={look.id}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => updateLook(look.id)}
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
                            src={look.thumb}
                            alt={look.name}
                            loading="lazy"
                            className="h-full w-full object-cover object-[38%_center] transition-transform duration-300 group-hover:scale-[1.03]"
                          />
                        </span>
                        <span
                          className={`mt-1.5 block w-full truncate text-xs ${
                            isSelected
                              ? "font-semibold text-white light:!text-zinc-950"
                              : "font-medium text-white/65 group-hover:text-white light:!text-zinc-600 light:group-hover:!text-zinc-900"
                          }`}
                        >
                          {look.name}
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
                <span>
                  {copy.stages[generationStage] || copy.stages.rendering_video}
                </span>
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
                <div className="flex min-h-[380px] flex-col items-center justify-center rounded-xl border border-dashed border-white/10 bg-[#101011] px-6 py-12 text-center light:!border-zinc-200 light:!bg-white">
                  <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl border border-white/10 bg-white/[0.03] text-[#edff52] light:!border-zinc-200 light:!bg-zinc-50 light:!text-[#718400]">
                    <FiVideo size={22} aria-hidden="true" />
                  </div>
                  <h3 className="text-sm font-medium text-white light:!text-zinc-900">
                    {copy.workspace.emptyHistoryTitle}
                  </h3>
                  <p className="mt-1.5 max-w-md text-xs leading-relaxed text-white/50 light:!text-zinc-600">
                    {copy.workspace.emptyHistoryBody}
                  </p>
                  <button
                    type="button"
                    onClick={() => videoInputRef.current?.click()}
                    className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[#edff52] px-3.5 py-2 text-xs font-medium text-black transition hover:brightness-95"
                  >
                    <FiSliders size={13} aria-hidden="true" />
                    <span>{copy.workspace.createFirst}</span>
                  </button>
                </div>
              ) : filteredResults.length === 0 && !generating ? (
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
                  {generating &&
                    renderInlineProgressCard(historyLayout === "list")}

                  {filteredResults.map((entry, idx) => {
                    const key = String(entry.id || entry.url);
                    const look = getMixedMediaLookById(entry.lookId);
                    const model = getMixedMediaVideoModel(entry.modelId);
                    const isSaved = savedKeySet.has(key);
                    const isArmed = armedDeleteId === key;

                    return (
                      <article
                        key={key}
                        onClick={() => setFullscreenVideo(entry)}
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

                          {entry.styledFrameUrl && (
                            <a
                              href={entry.styledFrameUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              title={copy.workspace.frameAnchorPreview}
                              className="absolute bottom-2 left-2 flex items-center gap-1.5 rounded-lg border border-white/20 bg-black/75 p-1 pr-2 text-[10px] font-medium text-white backdrop-blur-sm transition hover:border-[#edff52]"
                            >
                              <img
                                src={entry.styledFrameUrl}
                                alt={copy.workspace.frameAnchorPreview}
                                className="h-7 w-7 rounded object-cover"
                              />
                              <span>{copy.workspace.frameAnchorPreview}</span>
                            </a>
                          )}

                          <div className="absolute right-2 top-2 hidden items-center gap-1 opacity-0 transition group-hover:opacity-100 md:flex">
                            <GenerationCopyButtons
                              prompt={entry.details || look.stylePrompt}
                              onCopyError={onGenerationError}
                            />
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setFullscreenVideo(entry);
                              }}
                              aria-label={copy.controls.enlargePreview}
                              className="flex h-7 w-7 items-center justify-center rounded-full border border-white/15 bg-black/70 text-white transition hover:bg-[#edff52] hover:text-black light:!text-white"
                            >
                              <FiMaximize2 size={12} aria-hidden="true" />
                            </button>
                          </div>

                          <MobileGenerationActions
                            prompt={entry.details || look.stylePrompt}
                            onCopyError={onGenerationError}
                            actions={[
                              {
                                kind: "download",
                                label: copy.actions.download,
                                onSelect: () =>
                                  downloadFile(
                                    entry.url,
                                    `mixed-media-${look.id}-${entry.id || idx}.mp4`,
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
                        </div>

                        <div className="flex min-w-0 flex-1 flex-col justify-between gap-2.5 p-3">
                          <div className="space-y-1.5">
                            <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                              <span className="rounded bg-[#edff52]/15 px-1.5 py-0.5 font-medium text-[#edff52] light:!bg-[#718400]/15 light:!text-[#718400]">
                                {look.name}
                              </span>
                              <span className="rounded border border-white/10 px-1.5 py-0.5 text-white/60 light:!border-zinc-200 light:!text-zinc-600">
                                {model.name}
                              </span>
                              {entry.resolution && (
                                <span className="text-white/45 light:!text-zinc-500">
                                  {String(entry.resolution).toUpperCase()}
                                </span>
                              )}
                            </div>
                            <p className="line-clamp-2 text-xs leading-relaxed text-white/75 light:!text-zinc-700">
                              {entry.details || look.stylePrompt}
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
                                <span>{copy.workspace.reuse}</span>
                              </button>

                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleSaveEntry(entry);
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
                                    ? copy.actions.saved
                                    : copy.actions.save}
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
                                    `mixed-media-${look.id}-${entry.id || idx}.mp4`,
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
                                  handleDeleteEntry(entry);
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

          {/* LIBRARY VIEW */}
          {workspaceView === "library" && (
            <div className="space-y-6 pb-8">
              {/* Featured Look Hero Card */}
              <section
                className="grid overflow-hidden rounded-xl border border-white/[0.08] bg-[#111112] light:!border-zinc-200 light:!bg-white lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]"
                aria-labelledby="mixed-media-library-featured-title"
              >
                <div className="flex min-w-0 flex-col justify-center p-5 sm:p-7">
                  <span className="mb-3 w-fit rounded border border-white/10 px-2 py-1 text-[10px] font-medium text-white/50 light:!border-zinc-200 light:!text-zinc-500">
                    {copy.workspace.featuredLook}
                  </span>
                  <h1
                    id="mixed-media-library-featured-title"
                    className="max-w-xl text-3xl font-semibold uppercase leading-[1.02] tracking-tight sm:text-5xl"
                  >
                    {selectedLook.name}
                  </h1>
                  <p className="mt-3 max-w-xl text-sm leading-6 text-white/55 light:!text-zinc-600">
                    {selectedLook.stylePrompt}
                  </p>
                  <div className="mt-5 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (!uploadedVideo?.url) {
                          videoInputRef.current?.click();
                        } else {
                          toast.success(copy.messages.loadedLook, {
                            toasterId: MIXED_MEDIA_TOASTER_ID,
                          });
                        }
                      }}
                      className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#edff52] px-3.5 text-xs font-medium text-black transition hover:brightness-95"
                    >
                      {copy.workspace.useLook}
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
                <div className="relative min-h-[220px] overflow-hidden bg-black sm:min-h-[300px]">
                  <img
                    src={selectedLook.thumb}
                    alt={selectedLook.name}
                    className="absolute inset-0 h-full w-full object-cover"
                  />
                  <span className="video-model-card-overlay absolute left-3 top-3 rounded bg-black/60 px-2 py-1 text-[10px] text-white backdrop-blur-sm light:!text-white">
                    {selectedProvider.name} · {selectedModel.name}
                  </span>
                </div>
              </section>

              {/* More Like This: 16 Looks */}
              <section aria-labelledby="mixed-media-library-looks-title">
                <div className="mb-2.5 flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <h2
                      id="mixed-media-library-looks-title"
                      className="text-2xl font-semibold uppercase tracking-tight"
                    >
                      {copy.workspace.moreLikeThis}
                    </h2>
                    <p className="mt-1 text-xs leading-5 text-white/50 light:!text-zinc-600">
                      {copy.workspace.exploreLooksSubtitle}
                    </p>
                  </div>
                  <span className="text-xs text-white/40 light:!text-zinc-500">
                    {copy.controls.lookCount.replace(
                      "{count}",
                      String(MIXED_MEDIA_LOOKS.length),
                    )}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
                  {MIXED_MEDIA_LOOKS.map((look) => {
                    const isSelected = look.id === selectedLook.id;
                    return (
                      <button
                        key={look.id}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => updateLook(look.id)}
                        className={`group relative isolate block w-full overflow-hidden rounded-xl border bg-[#111112] text-left transition [contain:paint] light:!bg-white ${
                          isSelected
                            ? "border-[#edff52] ring-1 ring-[#edff52]/40 light:!border-[#718400] light:!ring-[#718400]/30"
                            : "border-white/[0.08] hover:border-white/20 light:!border-zinc-200 light:hover:!border-zinc-300"
                        }`}
                      >
                        <span className="relative isolate block aspect-[3/4] overflow-hidden bg-black [contain:paint]">
                          <img
                            src={look.thumb}
                            alt={look.name}
                            loading="lazy"
                            className="absolute inset-0 h-full w-full object-cover object-[38%_center] transition-transform duration-300 group-hover:scale-[1.03]"
                          />
                          <span className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-black/5 to-transparent opacity-80 transition group-hover:opacity-100" />
                          <span className="video-model-preview-caption absolute inset-x-0 bottom-0 block truncate px-3 pb-3 pt-8 text-xs font-medium text-white light:[&.video-model-preview-caption]:!text-white">
                            {look.name}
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
                  {MIXED_MEDIA_VIDEO_MODELS.map((model) => {
                    const provider =
                      MIXED_MEDIA_PROVIDER_META[model.providerKey];
                    return (
                      <div
                        key={model.id}
                        className="flex items-start gap-3 rounded-xl border border-white/[0.08] bg-[#101011] p-3.5 light:!border-zinc-200 light:!bg-white"
                      >
                        <img
                          src={provider?.logo}
                          alt={provider?.name}
                          className="h-8 w-8 shrink-0 rounded-lg bg-black/30 object-contain p-1 light:!bg-zinc-100"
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

      {/* Fullscreen Video Lightbox */}
      {fullscreenVideo && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setFullscreenVideo(null)}
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-white/15 bg-[#101011] shadow-2xl light:!border-zinc-200 light:!bg-white"
          >
            <video
              src={fullscreenVideo.url}
              controls
              autoPlay
              playsInline
              className="max-h-[75vh] w-full bg-black object-contain"
            />
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 px-4 py-3 light:!border-zinc-200">
              <span className="text-xs font-medium text-white light:!text-zinc-900">
                {getMixedMediaLookById(fullscreenVideo.lookId).name} ·{" "}
                {getMixedMediaVideoModel(fullscreenVideo.modelId).name}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    downloadFile(
                      fullscreenVideo.url,
                      `mixed-media-${fullscreenVideo.lookId}.mp4`,
                    )
                  }
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#edff52] px-3 text-xs font-medium text-black"
                >
                  <FiDownload size={13} aria-hidden="true" />
                  <span>{copy.actions.download}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setFullscreenVideo(null)}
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
