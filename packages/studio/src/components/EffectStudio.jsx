"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import toast, { Toaster } from "react-hot-toast";
import {
  FiAlertCircle,
  FiArrowDown,
  FiBookmark,
  FiCheck,
  FiChevronDown,
  FiColumns,
  FiCopy,
  FiClock,
  FiDownload,
  FiEye,
  FiFolder,
  FiGrid,
  FiInfo,
  FiImage,
  FiLoader,
  FiList,
  FiRefreshCw,
  FiSearch,
  FiSettings,
  FiTrash2,
  FiUploadCloud,
  FiX,
  FiZap,
} from "react-icons/fi";
import { generateI2V, uploadFile } from "../muapi.js";
import { getI2VModelById } from "../models.js";
import { scopedPersistKey } from "../persistKey.js";
import { videoEffectGroups } from "../videoEffectCatalog.js";
import UploadedMediaDropdown, {
  useUploadedMediaLibrary,
} from "./UploadedMediaDropdown.jsx";
import en from "../messages/en/effectStudio.json";
import zh from "../messages/zh/effectStudio.json";
import cs from "../messages/cs/effectStudio.json";
import { resolveCopy } from "../i18nUtils";

const FILTER_ALL = "all";
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const RESULTS_PERSIST_KEY = "hg_effect_studio_results_v1";
const LIBRARY_PERSIST_KEY = "hg_effect_studio_library_v1";
const MAX_STORED_VIDEOS = 300;

async function downloadGeneratedVideo(url, filename) {
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error("Could not download video");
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

function GeneratedVideoCard({ result, locale, copy, isSaved, onToggleSave }) {
  const filename = `opengen-${result.effect.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.mp4`;
  return (
    <article className="overflow-hidden rounded-xl border border-white/10 bg-[#111112]">
      <video src={result.url} controls playsInline className="aspect-video w-full bg-black" />
      <div className="flex items-start justify-between gap-3 p-3">
        <div className="min-w-0">
          <h3 className="truncate text-sm font-bold">{result.effect}</h3>
          <p className="mt-1 text-xs text-white/40">{new Date(result.createdAt).toLocaleString(locale)}</p>
          {result.prompt && <p className="mt-2 line-clamp-2 text-[13px] leading-5 text-white/50">{result.prompt}</p>}
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => onToggleSave(result)}
            className={`flex h-9 w-9 items-center justify-center rounded-lg border transition ${isSaved ? "border-[#edff52]/40 bg-[#edff52]/10 text-[#edff52]" : "border-white/10 text-white/65 hover:border-white/25 hover:text-white"}`}
            aria-label={isSaved ? copy.removeFromLibrary : copy.saveToLibrary}
            title={isSaved ? copy.removeFromLibrary : copy.saveToLibrary}
          >
            {isSaved ? <FiCheck aria-hidden="true" /> : <FiBookmark aria-hidden="true" />}
          </button>
          <button
            type="button"
            onClick={() => downloadGeneratedVideo(result.url, filename)}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 text-white/65 transition hover:border-[#edff52]/50 hover:text-[#edff52]"
            aria-label={copy.downloadVideo}
            title={copy.downloadVideo}
          ><FiDownload aria-hidden="true" /></button>
        </div>
      </div>
    </article>
  );
}

function ConfirmDeleteButton({ copy, onDelete, compact = false }) {
  const [armed, setArmed] = useState(false);
  const timerRef = useRef(null);
  useEffect(() => () => window.clearTimeout(timerRef.current), []);
  const confirm = () => {
    if (armed) {
      window.clearTimeout(timerRef.current);
      onDelete();
      return;
    }
    setArmed(true);
    timerRef.current = window.setTimeout(() => setArmed(false), 2600);
  };
  return (
    <button
      type="button"
      onClick={confirm}
      className={`inline-flex h-9 items-center justify-center gap-2 rounded-lg border px-3 text-xs transition ${armed ? "border-red-400/30 text-red-200" : "border-white/10 text-white/60 hover:border-red-400/30 hover:text-red-200"}`}
      aria-label={armed ? copy.confirmDelete : copy.deleteResult}
      title={armed ? copy.confirmDelete : copy.deleteResult}
    >
      <FiTrash2 aria-hidden="true" />{(!compact || armed) && (armed ? copy.confirmDelete : copy.deleteResult)}
    </button>
  );
}

function EffectHistoryCard({ result, locale, copy, isSaved, hasOtherResult, onOpen, onCompare, onToggleSave, onDelete, onLoad }) {
  const status = result.status || (result.url ? "completed" : "failed");
  const isProcessing = ["submitting", "processing", "queued"].includes(status);
  const isFailed = status === "failed" || status === "interrupted";
  const canCompare = result.url && !isFailed;
  const date = result.createdAt ? new Date(result.createdAt).toLocaleString(locale) : "";
  const play = (event) => event.currentTarget.play?.().catch(() => {});
  const pause = (event) => { event.currentTarget.pause?.(); event.currentTarget.currentTime = 0; };

  return (
    <article className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#111112]">
      <button type="button" onClick={() => onOpen(result)} className="group relative block w-full overflow-hidden bg-black text-left" aria-label={`${copy.openResult}: ${result.effect}`}>
        {isProcessing ? (
          <div className="flex aspect-video flex-col items-center justify-center gap-3 bg-[#151516] text-white/60">
            <FiLoader size={22} className="animate-spin text-[#edff52]" aria-hidden="true" />
            <span className="text-sm">{copy.generationInProgress}</span>
          </div>
        ) : isFailed ? (
          <div className="flex aspect-video flex-col items-center justify-center gap-2 bg-[#151516] px-6 text-center text-white/60">
            <FiAlertCircle size={22} className="text-red-300" aria-hidden="true" />
            <span className="text-sm">{copy.generationFailed}</span>
            {result.error && <span className="line-clamp-2 text-xs text-white/40">{result.error}</span>}
          </div>
        ) : (
          <video
            src={result.url}
            poster={result.sourceImageUrl || undefined}
            muted
            playsInline
            preload="metadata"
            onMouseEnter={play}
            onMouseLeave={pause}
            className="aspect-video w-full object-cover"
          />
        )}
        <span className="absolute bottom-2 left-2 rounded-md bg-black/65 px-2 py-1 text-[11px] text-white/80">{result.effect}</span>
      </button>
      <div className="space-y-2.5 p-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="truncate text-sm font-medium text-white">{result.effect}</h3>
            <p className="mt-1 text-xs text-white/40">{date}{result.duration ? ` · ${result.duration}s` : ""}</p>
          </div>
          {isProcessing && <span className="shrink-0 rounded-md bg-white/[0.06] px-2 py-1 text-[11px] text-white/50">{copy.processingLabel}</span>}
          {isFailed && <span className="shrink-0 rounded-md bg-red-400/[0.08] px-2 py-1 text-[11px] text-red-200/75">{copy.failedLabel}</span>}
        </div>
        {result.prompt && <p className="line-clamp-2 text-xs leading-5 text-white/50">{result.prompt}</p>}
        <div className="flex flex-wrap items-center gap-1.5 border-t border-white/[0.07] pt-2.5">
          {!isProcessing && !isFailed && <>
            <button type="button" onClick={() => onOpen(result)} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/10 px-2.5 text-xs text-white/65 transition hover:border-white/20 hover:text-white"><FiEye aria-hidden="true" />{copy.viewDetails}</button>
            {canCompare && hasOtherResult && <button type="button" onClick={() => onCompare(result)} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/10 px-2.5 text-xs text-white/65 transition hover:border-white/20 hover:text-white"><FiColumns aria-hidden="true" />{copy.compareResults}</button>}
            <button type="button" onClick={() => onToggleSave(result)} className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs transition ${isSaved ? "border-[#edff52]/30 text-[#edff52]" : "border-white/10 text-white/65 hover:border-white/20 hover:text-white"}`}>
              {isSaved ? <FiCheck aria-hidden="true" /> : <FiBookmark aria-hidden="true" />}{isSaved ? copy.removeFromLibrary : copy.saveToLibrary}
            </button>
            <button type="button" onClick={() => downloadGeneratedVideo(result.url, `opengen-${result.effect.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.mp4`)} className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 text-white/65 transition hover:border-white/20 hover:text-white" aria-label={copy.downloadVideo} title={copy.downloadVideo}><FiDownload aria-hidden="true" /></button>
          </>}
          {isFailed && <button type="button" onClick={() => onLoad(result)} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/10 px-2.5 text-xs text-white/65 transition hover:border-white/20 hover:text-white"><FiRefreshCw aria-hidden="true" />{copy.recreateEffect}</button>}
          <ConfirmDeleteButton compact copy={copy} onDelete={() => onDelete(result)} />
        </div>
      </div>
    </article>
  );
}

function EffectHistoryDialog({ result, results, locale, copy, isSaved, onClose, onToggleSave, onDelete, onLoad, compare = false, onCopyPrompt }) {
  const comparableResults = results.filter((item) => item.id !== result.id && item.url && (item.status || "completed") === "completed");
  const [compareId, setCompareId] = useState(comparableResults[0]?.id || "");
  const [showCompare, setShowCompare] = useState(compare);
  const comparedResult = comparableResults.find((item) => String(item.id) === String(compareId));
  const date = result.createdAt ? new Date(result.createdAt).toLocaleString(locale) : "";
  useEffect(() => {
    const closeOnEscape = (event) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [onClose]);
  useEffect(() => {
    if (compare && comparableResults[0]) setCompareId(comparableResults[0].id);
  }, [compare, result.id]);
  const metadata = [
    [copy.effectLabel, result.effect],
    [copy.modelLabel, result.modelName || result.model || copy.muapiLabel],
    result.aspectRatio && [copy.aspectRatio, result.aspectRatio],
    result.resolution && [copy.resolution, result.resolution],
    result.quality && [copy.quality, result.quality],
    result.duration && [copy.duration, `${result.duration}s`],
    [copy.createdLabel, date],
    result.requestId && [copy.requestIdLabel, result.requestId],
  ].filter(Boolean);

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 p-3 sm:p-5" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section role="dialog" aria-modal="true" aria-label={`${copy.resultDetails}: ${result.effect}`} className="max-h-[calc(100vh-24px)] w-full max-w-[1200px] overflow-y-auto rounded-xl border border-white/10 bg-[#101011] shadow-2xl sm:max-h-[calc(100vh-40px)]">
        <header className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-white/[0.08] bg-[#101011]/95 px-4 py-3 backdrop-blur sm:px-5">
          <div className="min-w-0"><p className="text-xs text-white/45">{copy.resultDetails}</p><h2 className="truncate text-base font-medium text-white">{result.effect}</h2></div>
          <button type="button" onClick={onClose} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/10 text-white/60 transition hover:text-white" aria-label={copy.close}><FiX aria-hidden="true" /></button>
        </header>
        <div className="grid xl:grid-cols-[minmax(0,1.7fr)_minmax(300px,0.8fr)]">
          <div className="flex min-h-[260px] items-center justify-center bg-black p-3 sm:min-h-[400px] sm:p-4">
            {result.url ? <video src={result.url} controls playsInline autoPlay className="max-h-[58vh] w-full rounded-lg bg-black object-contain" /> : <div className="px-6 text-center text-sm text-white/50">{result.error || copy.generationFailed}</div>}
          </div>
          <aside className="flex flex-col border-t border-white/[0.08] p-4 sm:p-5 xl:border-l xl:border-t-0">
            {result.prompt && <div className="mb-4 rounded-lg bg-white/[0.04] p-3 text-sm leading-5 text-white/70">{result.prompt}</div>}
            <dl className="space-y-2.5 border-y border-white/[0.08] py-3 text-xs">
              {metadata.map(([label, value]) => <div key={label} className="flex items-start justify-between gap-4"><dt className="text-white/45">{label}</dt><dd className="max-w-[65%] break-words text-right text-white/80">{value}</dd></div>)}
            </dl>
            {result.sourceImageUrl && <div className="mt-4">
              <p className="mb-2 text-xs text-white/45">{copy.sourcePhoto}</p>
              <img src={result.sourceImageUrl} alt={result.sourceImageName || copy.sourcePhoto} className="h-24 w-36 rounded-lg border border-white/10 object-cover" />
            </div>}
            <div className="mt-4 flex flex-wrap gap-2 xl:mt-auto xl:pt-5">
              <button type="button" onClick={() => onLoad(result)} className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#edff52] px-3 text-xs font-medium text-black transition hover:brightness-95"><FiArrowDown aria-hidden="true" />{copy.recreateEffect}</button>
              {result.url && <button type="button" onClick={() => onToggleSave(result)} className="inline-flex h-9 items-center gap-2 rounded-lg border border-white/10 px-3 text-xs text-white/70 transition hover:border-white/25 hover:text-white">{isSaved ? <FiCheck aria-hidden="true" /> : <FiBookmark aria-hidden="true" />}{isSaved ? copy.removeFromLibrary : copy.saveToLibrary}</button>}
              {result.url && <button type="button" onClick={() => downloadGeneratedVideo(result.url, `opengen-${result.effect.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.mp4`)} className="inline-flex h-9 items-center gap-2 rounded-lg border border-white/10 px-3 text-xs text-white/70 transition hover:border-white/25 hover:text-white"><FiDownload aria-hidden="true" />{copy.downloadVideo}</button>}
              {result.prompt && <button type="button" onClick={() => onCopyPrompt(result.prompt)} className="inline-flex h-9 items-center gap-2 rounded-lg border border-white/10 px-3 text-xs text-white/70 transition hover:border-white/25 hover:text-white"><FiCopy aria-hidden="true" />{copy.copyPrompt}</button>}
              {comparableResults.length > 0 && <button type="button" onClick={() => setShowCompare((current) => !current)} className={`inline-flex h-9 items-center gap-2 rounded-lg border px-3 text-xs transition ${showCompare ? "border-[#edff52]/35 text-[#edff52]" : "border-white/10 text-white/70 hover:border-white/25 hover:text-white"}`}><FiColumns aria-hidden="true" />{copy.compareResults}</button>}
              <ConfirmDeleteButton copy={copy} onDelete={() => onDelete(result)} />
            </div>
          </aside>
        </div>
        {showCompare && comparableResults.length > 0 && <section className="border-t border-white/[0.08] p-4 sm:p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-medium text-white">{copy.compareResults}</h3>
            <span className="text-xs text-white/40">{copy.compareDescription}</span>
          </div>
          <div className="mb-3 flex gap-2 overflow-x-auto pb-1">
            {comparableResults.map((item) => <button key={item.id} type="button" onClick={() => setCompareId(item.id)} className={`shrink-0 rounded-lg border px-3 py-2 text-xs transition ${String(item.id) === String(compareId) ? "border-[#edff52]/45 bg-[#edff52]/[0.07] text-[#edff52]" : "border-white/10 text-white/60 hover:text-white"}`}>{item.effect} · {item.createdAt ? new Date(item.createdAt).toLocaleDateString(locale) : ""}</button>)}
          </div>
          {comparedResult && <div className="grid gap-3 md:grid-cols-2">
            {[result, comparedResult].map((item) => <div key={item.id} className="min-w-0 overflow-hidden rounded-lg border border-white/[0.08] bg-black">
              <video src={item.url} controls playsInline className="aspect-video w-full object-contain" />
              <p className="truncate px-3 py-2 text-xs text-white/65">{item.effect} · {item.createdAt ? new Date(item.createdAt).toLocaleString(locale) : ""}</p>
            </div>)}
          </div>}
        </section>}
      </section>
    </div>
  );
}

function EffectPreview({ effect, aspectClass = "aspect-[4/5]", controls = false, roundedClass = "rounded-[16px]" }) {
  const previewRef = useRef(null);
  const [isVisible, setIsVisible] = useState(false);
  const [isLoaded, setIsLoaded] = useState(false);

  // Only bring video previews into the page once their cards reach the viewport.
  // The source stills are loaded with the browser's native lazy loading.
  useEffect(() => {
    if (effect.previewType !== "video") return undefined;
    const node = previewRef.current;
    if (!node || typeof IntersectionObserver === "undefined") {
      setIsVisible(true);
      return undefined;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      setIsVisible(true);
      observer.disconnect();
    }, { rootMargin: "120px" });
    observer.observe(node);
    return () => observer.disconnect();
  }, [effect.previewType]);

  const playPreview = (event) => {
    event.currentTarget.play?.().catch(() => {});
  };
  const pausePreview = (event) => {
    event.currentTarget.pause?.();
    if (event.currentTarget.currentTime) event.currentTarget.currentTime = 0;
  };

  return (
    <div ref={previewRef} className={`relative ${aspectClass} overflow-hidden ${roundedClass} bg-[#171717]`}>
      {!isLoaded && <div className="absolute inset-0 animate-pulse bg-gradient-to-br from-white/[0.08] to-white/[0.02]" />}
      {effect.previewType === "video" ? (
        isVisible && (
          <video
            src={effect.previewUrl}
            muted
            loop
            playsInline
            controls={controls}
            preload="metadata"
            aria-hidden="true"
            onLoadedData={() => setIsLoaded(true)}
            onMouseEnter={playPreview}
            onMouseLeave={pausePreview}
            className={`h-full w-full object-cover transition-opacity duration-300 ${isLoaded ? "opacity-100" : "opacity-0"}`}
          />
        )
      ) : (
        <img
          src={effect.previewUrl}
          alt=""
          loading="lazy"
          onLoad={() => setIsLoaded(true)}
          className={`h-full w-full object-cover transition-all duration-500 group-hover:scale-[1.03] ${isLoaded ? "opacity-100" : "opacity-0"}`}
        />
      )}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/55 to-transparent" />
    </div>
  );
}

function EffectCard({ effect, isSelected, onSelect }) {
  return (
    <button
      type="button"
      aria-pressed={isSelected}
      onClick={onSelect}
      className={`group min-w-0 text-left ${isSelected ? "text-[#edff52] light:!text-[#718400]" : "text-white light:!text-zinc-900"}`}
    >
      <div className={`rounded-[16px] p-[2px] transition-colors ${isSelected ? "bg-[#edff52] light:!bg-[#718400]" : "bg-transparent group-hover:bg-white/20 light:group-hover:!bg-zinc-200"}`}>
        <EffectPreview effect={effect} />
      </div>
      <span className="mt-2 block truncate text-[13px] font-semibold leading-5 sm:text-sm">{effect.name}</span>
    </button>
  );
}

function EffectDropdown({ effect, copy, onSelect }) {
  const dropdownId = useId();
  const dropdownRef = useRef(null);
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState("");

  useEffect(() => {
    if (!isOpen) return undefined;
    const closeIfOutside = (event) => {
      if (!dropdownRef.current?.contains(event.target)) setIsOpen(false);
    };
    const closeOnEscape = (event) => {
      if (event.key === "Escape") setIsOpen(false);
    };
    document.addEventListener("pointerdown", closeIfOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeIfOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [isOpen]);

  const normalizedSearch = search.trim().toLowerCase();
  const filteredGroups = videoEffectGroups.map((group) => ({
    ...group,
    effects: group.effects.filter((item) => !normalizedSearch || item.name.toLowerCase().includes(normalizedSearch)),
  })).filter((group) => group.effects.length > 0);

  return (
    <div ref={dropdownRef} className="relative flex flex-col gap-2">
      <span className="text-sm font-medium text-white/65">{copy.effectLabel}</span>
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={dropdownId}
        onClick={() => { setSearch(""); setIsOpen((open) => !open); }}
        className="flex h-11 w-full items-center justify-between gap-3 rounded-lg border border-white/10 bg-[#111] px-3 text-left text-sm font-semibold text-white outline-none transition hover:border-white/20 focus:border-[#edff52]/70"
      >
        <span className="truncate">{effect.name}</span><FiChevronDown className={`shrink-0 transition-transform ${isOpen ? "rotate-180" : ""}`} aria-hidden="true" />
      </button>
      {isOpen && (
        <div id={dropdownId} role="listbox" aria-label={copy.effectLabel} className="absolute inset-x-0 top-full z-50 mt-2 max-h-[min(68vh,440px)] overflow-hidden rounded-lg border border-white/10 bg-[#111113] p-1.5 shadow-[0_12px_32px_rgba(0,0,0,.55)]">
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={copy.searchEffects}
            aria-label={copy.searchEffects}
            className="mb-2 h-10 w-full rounded-lg border border-white/10 bg-black/35 px-3 text-sm text-white outline-none placeholder:text-white/35 focus:border-[#edff52]/60"
          />
          <div className="max-h-[min(58vh,360px)] overflow-y-auto pr-1">
            {filteredGroups.map((group) => (
              <div key={group.id} className="mb-2 last:mb-0">
                <p className="sticky top-0 z-[1] bg-[#111113] px-2.5 py-2 text-[11px] font-bold uppercase tracking-[0.13em] text-white/40">{copy.groups[group.id]}</p>
                {group.effects.map((item) => {
                  const isSelected = effect.groupId === group.id && effect.apiName === item.apiName;
                  return (
                    <button
                      key={`${group.id}:${item.apiName}`}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onClick={() => { onSelect({ ...item, groupId: group.id, groupTitle: group.title }); setIsOpen(false); }}
                      className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs transition ${isSelected ? "bg-[#edff52]/10 text-[#edff52] light:!bg-[#718400]/10 light:!text-[#596a00]" : "text-white/75 hover:bg-white/[0.06] hover:text-white light:!text-zinc-700 light:hover:!bg-zinc-100 light:hover:!text-zinc-900"}`}
                    >
                      <span className="truncate">{item.name}</span>{isSelected && <FiCheck className="shrink-0" aria-hidden="true" />}
                    </button>
                  );
                })}
              </div>
            ))}
            {filteredGroups.length === 0 && <p className="px-3 py-7 text-center text-xs text-white/45">{copy.noEffectsFound}</p>}
          </div>
        </div>
      )}
    </div>
  );
}

function OptionSelect({ label, value, options, onChange, unit = "" }) {
  if (!options?.length) return null;
  const listboxId = useId();
  const triggerRef = useRef(null);
  const optionRefs = useRef([]);
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const selectedIndex = Math.max(0, options.findIndex((option) => String(option) === String(value)));

  useEffect(() => {
    if (isOpen) optionRefs.current[activeIndex]?.focus();
  }, [isOpen, activeIndex]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const closeIfOutside = (event) => {
      if (!triggerRef.current?.parentElement?.contains(event.target)) setIsOpen(false);
    };
    const closeOnEscape = (event) => {
      if (event.key === "Escape") {
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", closeIfOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeIfOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [isOpen]);

  const chooseOption = (option) => {
    onChange(String(option));
    setIsOpen(false);
    triggerRef.current?.focus();
  };

  return (
    <div className="relative flex min-w-0 flex-1 flex-col gap-2">
      <span className="text-sm font-semibold text-white/65">{label}</span>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={listboxId}
        onKeyDown={(event) => {
          if (["ArrowDown", "ArrowUp", "Enter", " "].includes(event.key)) {
            event.preventDefault();
            setActiveIndex(selectedIndex);
            setIsOpen(true);
          }
        }}
        onClick={() => { setActiveIndex(selectedIndex); setIsOpen((open) => !open); }}
        className="flex h-11 w-full items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#111] px-3 text-left text-sm text-white outline-none transition hover:border-white/20 focus:border-[#edff52]/70"
      >
        <span className="truncate">{value}{unit}</span><FiChevronDown className={`shrink-0 transition-transform ${isOpen ? "rotate-180" : ""}`} aria-hidden="true" />
      </button>
      {isOpen && (
        <div
          id={listboxId}
          role="listbox"
          aria-label={label}
          className="absolute inset-x-0 top-full z-40 mt-2 max-h-64 overflow-y-auto rounded-lg border border-white/10 bg-[#111113] p-1.5 shadow-[0_16px_40px_rgba(0,0,0,.65)]"
          onKeyDown={(event) => {
            if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
            event.preventDefault();
            const next = event.key === "Home" ? 0 : event.key === "End" ? options.length - 1 : (activeIndex + (event.key === "ArrowDown" ? 1 : -1) + options.length) % options.length;
            setActiveIndex(next);
          }}
        >
          {options.map((option, index) => {
            const optionValue = String(option);
            const isSelected = optionValue === String(value);
            return (
              <button
                ref={(node) => { optionRefs.current[index] = node; }}
                key={optionValue}
                type="button"
                role="option"
                aria-selected={isSelected}
                tabIndex={-1}
                onFocus={() => setActiveIndex(index)}
                onClick={() => chooseOption(option)}
                className={`flex min-h-9 w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs transition ${isSelected ? "bg-[#edff52]/10 text-[#edff52] light:!bg-[#718400]/10 light:!text-[#596a00]" : "text-white/75 hover:bg-white/[0.06] hover:text-white light:!text-zinc-700 light:hover:!bg-zinc-100 light:hover:!text-zinc-900"}`}
              >
                <span>{optionValue}{unit}</span>{isSelected && <FiCheck aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function EffectStudio({
  apiKey,
  onGenerationStart,
  onGenerationEnd,
  onGenerationComplete,
  onGenerationError,
  locale = "en",
  onNavigateTab,
}) {
  const {
    images: uploadedImages,
    recordMedia,
    deleteMedia,
  } = useUploadedMediaLibrary(apiKey);
  const copy = useMemo(() => resolveCopy(en, { zh, cs }[locale], locale), [locale]);
  const allEffects = useMemo(
    () => videoEffectGroups.flatMap((group) => group.effects.map((effect) => ({ ...effect, groupId: group.id, groupTitle: group.title }))),
    [],
  );
  const defaultEffect = allEffects.find((effect) => effect.groupId === "ai-video-effects" && effect.apiName === "Cakeify") || allEffects[0];
  const defaultLibraryEffect = allEffects.find((effect) => effect.groupId === "video-effects" && effect.apiName === "Balloon Flyaway") || defaultEffect;
  const [selectedEffectId, setSelectedEffectId] = useState(`${defaultEffect.groupId}:${defaultEffect.apiName}`);
  const [libraryEffectId, setLibraryEffectId] = useState(`${defaultLibraryEffect.groupId}:${defaultLibraryEffect.apiName}`);
  const [activeFilter, setActiveFilter] = useState(defaultLibraryEffect.groupId);

  useEffect(() => {
    const applyQueryEffect = () => {
      const searchParams = new URLSearchParams(window.location.search);
      const effectId = searchParams.get("effectId");
      const groupId = searchParams.get("effectGroup") || searchParams.get("group");
      const effectName = searchParams.get("effect") || searchParams.get("effectName");
      const requestedEffect = allEffects.find((effect) => (
        (effectId && `${effect.groupId}:${effect.apiName}` === effectId) ||
        (groupId && effectName && effect.groupId === groupId && effect.apiName === effectName) ||
        (!groupId && effectName && (effect.apiName === effectName || effect.name === effectName))
      )) || null;
      if (!requestedEffect) return;
      const requestedEffectId = `${requestedEffect.groupId}:${requestedEffect.apiName}`;
      setSelectedEffectId(requestedEffectId);
      setLibraryEffectId(requestedEffectId);
      setActiveFilter(requestedEffect.groupId);
    };
    applyQueryEffect();
    window.addEventListener("popstate", applyQueryEffect);
    window.addEventListener("opengen:locationchange", applyQueryEffect);
    return () => {
      window.removeEventListener("popstate", applyQueryEffect);
      window.removeEventListener("opengen:locationchange", applyQueryEffect);
    };
  }, [allEffects]);
  const [librarySection, setLibrarySection] = useState("effects");
  const [uploadedImage, setUploadedImage] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [prompt, setPrompt] = useState("");
  const [aspectRatio, setAspectRatio] = useState("16:9");
  const [resolution, setResolution] = useState("480p");
  const [quality, setQuality] = useState("medium");
  const [duration, setDuration] = useState("5");
  const [generating, setGenerating] = useState(false);
  const [results, setResults] = useState([]);
  const [library, setLibrary] = useState([]);
  const [mainView, setMainView] = useState("library");
  const [historyQuery, setHistoryQuery] = useState("");
  const [historyGroupFilter, setHistoryGroupFilter] = useState(FILTER_ALL);
  const [historyStatusFilter, setHistoryStatusFilter] = useState(FILTER_ALL);
  const [historyLayout, setHistoryLayout] = useState("grid");
  const [selectedHistoryId, setSelectedHistoryId] = useState(null);
  const [startHistoryCompare, setStartHistoryCompare] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const persistenceKey = useMemo(() => scopedPersistKey(RESULTS_PERSIST_KEY, apiKey), [apiKey]);
  const libraryPersistenceKey = useMemo(() => scopedPersistKey(LIBRARY_PERSIST_KEY, apiKey), [apiKey]);
  const [restoredPersistenceKey, setRestoredPersistenceKey] = useState(null);
  const [restoredLibraryPersistenceKey, setRestoredLibraryPersistenceKey] = useState(null);
  const imageInputRef = useRef(null);
  const generatorRef = useRef(null);

  useEffect(() => () => {
    if (uploadedImage?.previewUrl?.startsWith("blob:")) URL.revokeObjectURL(uploadedImage.previewUrl);
  }, [uploadedImage?.previewUrl]);

  useEffect(() => {
    try {
      const saved = JSON.parse(window.localStorage.getItem(persistenceKey) || "[]");
      setResults(Array.isArray(saved) ? saved.slice(0, MAX_STORED_VIDEOS).map((item) => ({
        ...item,
        status: ["submitting", "processing", "queued"].includes(item.status) ? "interrupted" : item.status || (item.url ? "completed" : "failed"),
      })) : []);
    } catch {
      setResults([]);
    }
    setRestoredPersistenceKey(persistenceKey);
  }, [persistenceKey]);

  useEffect(() => {
    if (restoredPersistenceKey !== persistenceKey) return;
    try {
      window.localStorage.setItem(persistenceKey, JSON.stringify(results.slice(0, MAX_STORED_VIDEOS)));
    } catch {
      // History is best-effort; generation still succeeds if storage is unavailable.
    }
  }, [persistenceKey, results, restoredPersistenceKey]);

  useEffect(() => {
    try {
      const saved = JSON.parse(window.localStorage.getItem(libraryPersistenceKey) || "[]");
      setLibrary(Array.isArray(saved) ? saved.slice(0, MAX_STORED_VIDEOS) : []);
    } catch {
      setLibrary([]);
    }
    setRestoredLibraryPersistenceKey(libraryPersistenceKey);
  }, [libraryPersistenceKey]);

  useEffect(() => {
    if (restoredLibraryPersistenceKey !== libraryPersistenceKey) return;
    try {
      window.localStorage.setItem(libraryPersistenceKey, JSON.stringify(library.slice(0, MAX_STORED_VIDEOS)));
    } catch {
      // Library persistence is best-effort; saved results remain available in the current session.
    }
  }, [libraryPersistenceKey, library, restoredLibraryPersistenceKey]);

  const selectedEffect = allEffects.find((effect) => `${effect.groupId}:${effect.apiName}` === selectedEffectId) || defaultEffect;
  const libraryEffect = allEffects.find((effect) => `${effect.groupId}:${effect.apiName}` === libraryEffectId) || defaultLibraryEffect;
  const libraryModel = getI2VModelById(libraryEffect.groupId);
  const libraryOptions = [
    ["aspect_ratio", copy.aspectRatio],
    ["resolution", copy.resolution],
    ["quality", copy.quality],
    ["duration", copy.duration],
  ].filter(([field]) => libraryModel?.inputs?.[field]);
  const selectedModel = getI2VModelById(selectedEffect.groupId);
  const promptEnabled = Boolean(selectedModel?.hasPrompt);
  const promptRequired = Boolean(selectedModel?.promptRequired);
  const parameterInputs = selectedModel?.inputs || {};
  const libraryIds = useMemo(() => new Set(library.map((item) => String(item.id))), [library]);
  const filteredHistory = useMemo(() => {
    const query = historyQuery.trim().toLowerCase();
    return results.filter((result) => {
      const status = result.status || (result.url ? "completed" : "failed");
      const groupId = result.effectKey?.split(":")[0] || allEffects.find((effect) => effect.name === result.effect || effect.apiName === result.apiName)?.groupId;
      const matchesGroup = historyGroupFilter === FILTER_ALL || groupId === historyGroupFilter;
      const matchesStatus = historyStatusFilter === FILTER_ALL
        || (historyStatusFilter === "processing" && ["submitting", "processing", "queued"].includes(status))
        || (historyStatusFilter === "completed" && status === "completed")
        || (historyStatusFilter === "failed" && ["failed", "interrupted"].includes(status));
      const matchesQuery = !query || [result.effect, result.modelName, result.prompt, result.requestId].some((value) => String(value || "").toLowerCase().includes(query));
      return matchesGroup && matchesStatus && matchesQuery;
    });
  }, [results, historyQuery, historyGroupFilter, historyStatusFilter]);
  const selectedHistoryResult = results.find((result) => String(result.id) === String(selectedHistoryId));
  const visibleGroups = activeFilter === FILTER_ALL
    ? videoEffectGroups
    : videoEffectGroups.filter((group) => group.id === activeFilter);

  const selectEffect = (effect) => {
    const isChangingGroup = selectedEffect.groupId !== effect.groupId;
    setSelectedEffectId(`${effect.groupId}:${effect.apiName}`);
    setErrorMessage("");
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.set("effectGroup", effect.groupId);
      url.searchParams.set("effect", effect.apiName);
      window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
    }
    if (!isChangingGroup) return;
    const model = getI2VModelById(effect.groupId);
    for (const [field, setter] of [
      ["aspect_ratio", setAspectRatio],
      ["resolution", setResolution],
      ["quality", setQuality],
      ["duration", setDuration],
    ]) {
      const input = model?.inputs?.[field];
      if (input?.default !== undefined) setter(String(input.default));
      else if (input?.enum?.length) setter(String(input.enum[0]));
    }
  };

  const selectLibraryEffect = (effect) => {
    setLibraryEffectId(`${effect.groupId}:${effect.apiName}`);
    setActiveFilter(effect.groupId);
    selectEffect(effect);
  };

  const loadLibraryEffect = () => {
    selectEffect(libraryEffect);
    const examplePrompt = libraryModel?.inputs?.prompt?.examples?.[0];
    if (examplePrompt) setPrompt((currentPrompt) => currentPrompt.trim() ? currentPrompt : examplePrompt);
    generatorRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const handleImage = async (file) => {
    if (!file) return;
    setErrorMessage("");
    if (!file.type.startsWith("image/")) {
      toast.error(copy.errors.imageType, { toasterId: "effect-studio" });
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      toast.error(copy.errors.imageSize, { toasterId: "effect-studio" });
      return;
    }
    if (!apiKey) {
      toast.error(copy.errors.apiKey, { toasterId: "effect-studio" });
      return;
    }

    const previewUrl = URL.createObjectURL(file);
    setUploadedImage({ name: file.name, previewUrl, url: null });
    setUploading(true);
    setUploadProgress(0);
    try {
      const url = await uploadFile(apiKey, file, setUploadProgress);
      setUploadedImage({ name: file.name, previewUrl, url });
      recordMedia("images", url, file.name);
      toast.success(copy.messages.imageUploaded, { toasterId: "effect-studio" });
    } catch (error) {
      URL.revokeObjectURL(previewUrl);
      setUploadedImage(null);
      const msg = error.message || copy.errors.imageUpload;
      setErrorMessage(msg);
      toast.error(msg, { toasterId: "effect-studio" });
      onGenerationError?.(msg);
    } finally {
      setUploading(false);
      setUploadProgress(0);
      if (imageInputRef.current) imageInputRef.current.value = "";
    }
  };

  const clearImage = () => {
    if (uploadedImage?.previewUrl?.startsWith("blob:")) URL.revokeObjectURL(uploadedImage.previewUrl);
    setUploadedImage(null);
    setErrorMessage("");
  };

  const toggleLibraryResult = (result) => {
    setLibrary((previous) => {
      if (previous.some((item) => String(item.id) === String(result.id))) {
        return previous.filter((item) => String(item.id) !== String(result.id));
      }
      return [result, ...previous].slice(0, MAX_STORED_VIDEOS);
    });
  };

  const deleteHistoryResult = (result) => {
    setResults((previous) => previous.filter((item) => String(item.id) !== String(result.id)));
    if (String(selectedHistoryId) === String(result.id)) setSelectedHistoryId(null);
  };

  const copyHistoryPrompt = async (value) => {
    try {
      await navigator.clipboard.writeText(value);
      toast.success(copy.promptCopied, { toasterId: "effect-studio" });
    } catch {
      toast.error(copy.promptCopyFailed, { toasterId: "effect-studio" });
    }
  };

  const loadHistoryResult = (result) => {
    const effect = allEffects.find((item) => item.apiName === result.apiName && item.groupId === result.effectKey?.split(":")[0])
      || allEffects.find((item) => `${item.groupId}:${item.apiName}` === result.effectKey);
    if (effect) selectEffect(effect);
    if (result.prompt) setPrompt(result.prompt);
    if (result.aspectRatio) setAspectRatio(String(result.aspectRatio));
    if (result.resolution) setResolution(String(result.resolution));
    if (result.quality) setQuality(String(result.quality));
    if (result.duration) setDuration(String(result.duration));
    if (result.sourceImageUrl) {
      if (uploadedImage?.previewUrl?.startsWith("blob:")) URL.revokeObjectURL(uploadedImage.previewUrl);
      setUploadedImage({ name: result.sourceImageName || copy.uploadTitle, previewUrl: result.sourceImageUrl, url: result.sourceImageUrl, remote: true });
    }
    setMainView("history");
    setSelectedHistoryId(null);
    setStartHistoryCompare(false);
    generatorRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const openHistoryResult = (result, compare = false) => {
    setSelectedHistoryId(result.id);
    setStartHistoryCompare(compare);
  };

  const handleGenerate = async (event) => {
    event.preventDefault();
    const failValidation = (msg) => {
      setErrorMessage(msg);
      toast.error(msg, { id: "effect-validation", toasterId: "effect-studio" });
    };
    if (!apiKey) {
      failValidation(copy.errors.apiKey);
      return;
    }
    if (!uploadedImage?.url) {
      failValidation(copy.errors.uploadFirst);
      return;
    }
    if (promptRequired && !prompt.trim()) {
      failValidation(copy.errors.promptRequired);
      return;
    }
    if (uploading || generating) return;

    setGenerating(true);
    setErrorMessage("");
    onGenerationStart?.();
    const historyId = `effect-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const historyItem = {
      id: historyId,
      requestId: null,
      url: null,
      status: "submitting",
      effect: selectedEffect.name,
      apiName: selectedEffect.apiName,
      effectKey: `${selectedEffect.groupId}:${selectedEffect.apiName}`,
      model: selectedEffect.groupId,
      modelName: selectedModel?.name || selectedEffect.groupTitle,
      prompt: promptEnabled ? prompt.trim() : "",
      sourceImageUrl: uploadedImage.url,
      sourceImageName: uploadedImage.name,
      aspectRatio: parameterInputs.aspect_ratio ? aspectRatio : "",
      resolution: parameterInputs.resolution ? resolution : "",
      quality: parameterInputs.quality ? quality : "",
      duration: parameterInputs.duration ? duration : "",
      createdAt: new Date().toISOString(),
    };
    setResults((previous) => [historyItem, ...previous].slice(0, MAX_STORED_VIDEOS));
    try {
      const params = {
        model: selectedEffect.groupId,
        image_url: uploadedImage.url,
        name: selectedEffect.apiName,
      };
      if (promptEnabled && prompt.trim()) params.prompt = prompt.trim();
      if (parameterInputs.aspect_ratio) params.aspect_ratio = aspectRatio;
      if (parameterInputs.resolution) params.resolution = resolution;
      if (parameterInputs.quality) params.quality = quality;
      if (parameterInputs.duration) params.duration = Number(duration);
      params.onRequestId = (requestId) => setResults((previous) => previous.map((item) => String(item.id) === historyId ? { ...item, requestId, status: "processing" } : item));

      const result = await generateI2V(apiKey, params);
      if (!result?.url) throw new Error(copy.errors.noVideo);
      const output = {
        ...historyItem,
        url: result.url,
        requestId: result.request_id || result.id || historyItem.requestId,
        status: "completed",
      };
      setResults((previous) => previous.map((item) => String(item.id) === historyId ? output : item));
      setMainView("history");
      toast.success(copy.messages.generationComplete, { toasterId: "effect-studio" });
      onGenerationComplete?.({
        url: result.url,
        model: selectedEffect.groupId,
        prompt: output.prompt,
        type: "video",
        effect: selectedEffect.apiName,
      });
    } catch (error) {
      const message = error.message || copy.errors.generationFailed;
      setResults((previous) => previous.map((item) => String(item.id) === historyId ? { ...item, status: "failed", error: message, requestId: error.requestId || item.requestId } : item));
      setErrorMessage(message);
      toast.error(message, { toasterId: "effect-studio" });
      onGenerationError?.(message);
    } finally {
      onGenerationEnd?.();
      setGenerating(false);
    }
  };

  return (
    <main className="effects-page-scroll h-full w-full overflow-hidden bg-[#09090a] text-white">
      <div className="flex h-full min-h-0 flex-col xl:flex-row">
        <aside className="flex max-h-[54vh] w-full shrink-0 flex-col border-b border-white/[0.08] bg-[#101011] xl:h-full xl:max-h-none xl:w-[350px] xl:border-b-0 xl:border-r">
          <nav className="scrollbar-none flex h-12 min-w-0 shrink-0 items-stretch gap-3 overflow-x-auto border-b border-white/[0.08] px-3 sm:gap-4 sm:px-4 light:!border-zinc-200" aria-label={copy.studioNavigation}>
            <button type="button" aria-pressed="false" onClick={() => onNavigateTab?.("video")} className="relative shrink-0 whitespace-nowrap text-xs font-medium text-white/55 transition-colors hover:text-white light:!text-zinc-500 light:hover:!text-zinc-900">
              {copy.aiModelsTab}
            </button>
            <button type="button" aria-pressed="true" className="relative shrink-0 whitespace-nowrap text-xs font-medium text-[#edff52] transition-colors light:!text-[#718400]">
              {copy.effectsTab}
              <span className="absolute inset-x-0 bottom-0 h-0.5 bg-[#edff52] light:!bg-[#718400]" />
            </button>
            <button type="button" aria-pressed="false" onClick={() => onNavigateTab?.("mixed-media")} className="relative shrink-0 whitespace-nowrap text-xs font-medium text-white/55 transition-colors hover:text-white light:!text-zinc-500 light:hover:!text-zinc-900">
              {copy.mixedMediaTab || "Mixed Media"}
            </button>
            <button type="button" aria-pressed="false" onClick={() => onNavigateTab?.("lipsync")} className="relative shrink-0 whitespace-nowrap text-xs font-medium text-white/55 transition-colors hover:text-white light:!text-zinc-500 light:hover:!text-zinc-900">
              {copy.lipSyncTab || "Lip Sync"}
            </button>
            <button type="button" aria-pressed="false" onClick={() => onNavigateTab?.("clipping")} className="relative shrink-0 whitespace-nowrap text-xs font-medium text-white/55 transition-colors hover:text-white light:!text-zinc-500 light:hover:!text-zinc-900">
              {copy.clippingTab || "AI Clipping"}
            </button>
            <button type="button" aria-pressed="false" onClick={() => onNavigateTab?.("motion-control")} className="relative shrink-0 whitespace-nowrap text-xs font-medium text-white/55 transition-colors hover:text-white light:!text-zinc-500 light:hover:!text-zinc-900">
              {copy.motionControlTab || "Motion Control"}
            </button>
            <button type="button" aria-pressed="false" onClick={() => onNavigateTab?.("vibe-motion")} className="relative shrink-0 whitespace-nowrap text-xs font-medium text-white/55 transition-colors hover:text-white light:!text-zinc-500 light:hover:!text-zinc-900">
              {copy.vibeMotionTab || "Vibe Motion"}
            </button>
            <button type="button" aria-pressed="false" onClick={() => onNavigateTab?.("marketing")} className="relative shrink-0 whitespace-nowrap text-xs font-medium text-white/55 transition-colors hover:text-white light:!text-zinc-500 light:hover:!text-zinc-900">
              {copy.marketingTab || "Marketing"}
            </button>
            <button type="button" aria-pressed="false" onClick={() => onNavigateTab?.("body-swap")} className="relative shrink-0 whitespace-nowrap text-xs font-medium text-white/55 transition-colors hover:text-white light:!text-zinc-500 light:hover:!text-zinc-900">
              {copy.bodySwapTab || "Body Swap"}
            </button>
          </nav>

          <form id="muapi-effect-form" noValidate onSubmit={handleGenerate} className="flex min-h-0 flex-1 flex-col">
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
              <div ref={generatorRef} className="space-y-4 scroll-mt-4">
                <input
                  ref={imageInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/avif"
                  className="hidden"
                  onChange={(event) => handleImage(event.target.files?.[0])}
                />
                {uploadedImage ? (
                    <div className="relative overflow-hidden rounded-xl border border-white/10 bg-black">
                    <img src={uploadedImage.previewUrl || uploadedImage.url} alt={copy.uploadedImageAlt} className="max-h-[190px] w-full object-contain" />
                    {uploading && (
                      <div className="absolute inset-x-0 bottom-0 bg-black/75 p-3 text-xs font-semibold text-white light:!text-white">
                        <div className="mb-2 flex items-center justify-between"><span>{copy.uploading}</span><span>{uploadProgress}%</span></div>
                        <div className="h-1.5 overflow-hidden rounded-full bg-white/15"><div className="h-full bg-[#edff52] transition-all" style={{ width: `${uploadProgress}%` }} /></div>
                      </div>
                    )}
                    <button type="button" onClick={clearImage} aria-label={copy.removeImage} disabled={uploading || generating} className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-black/75 text-white transition hover:bg-[#edff52] hover:text-black light:!text-white light:hover:!text-black disabled:opacity-50"><FiX aria-hidden="true" /></button>
                    <span className="absolute bottom-3 left-3 max-w-[70%] truncate rounded-full bg-black/70 px-3 py-1.5 text-xs text-white/75 light:!text-white/90">{uploadedImage.name}</span>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => imageInputRef.current?.click()}
                    onDragEnter={(event) => { event.preventDefault(); setIsDragging(true); }}
                    onDragOver={(event) => event.preventDefault()}
                    onDragLeave={(event) => { event.preventDefault(); setIsDragging(false); }}
                    onDrop={(event) => { event.preventDefault(); setIsDragging(false); handleImage(event.dataTransfer.files?.[0]); }}
                    className={`flex min-h-[148px] w-full flex-col items-center justify-center rounded-xl border border-dashed px-4 py-3.5 text-center transition ${
                      isDragging
                        ? "border-[#edff52] bg-[#edff52]/[0.06] light:!border-[#718400] light:!bg-[#718400]/[0.06]"
                        : errorMessage && !uploadedImage?.url
                          ? "border-red-400/70 bg-red-500/[0.06] light:!border-red-500 light:!bg-red-50"
                          : "border-white/15 bg-black/25 hover:border-white/30 hover:bg-black/40 light:!border-zinc-300 light:!bg-zinc-50 light:hover:!border-zinc-400 light:hover:!bg-white"
                    }`}
                  >
                    <span className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-white/[0.06] text-[#edff52] light:!bg-zinc-100 light:!text-[#718400]"><FiUploadCloud aria-hidden="true" size={21} /></span>
                    <span className="text-sm font-bold">{copy.uploadTitle}</span>
                    <span className="mt-1.5 max-w-xs text-[13px] leading-5 text-white/45">{copy.uploadDescription}</span>
                    <span className="mt-3 rounded-full bg-[#edff52] px-3.5 py-1.5 text-xs font-extrabold text-black">{copy.chooseImage}</span>
                    <span className="mt-2 text-[11px] text-white/35">{copy.uploadLimit}</span>
                  </button>
                )}

                <UploadedMediaDropdown
                  label={locale === "zh" ? "已上传图片" : "Uploaded images"}
                  type="image"
                  items={uploadedImages}
                  isSelected={(item) => uploadedImage?.url === item.url}
                  onSelect={(item) => {
                    setUploadedImage({
                      name: item.name || "Image",
                      previewUrl: item.url,
                      url: item.url,
                    });
                    setErrorMessage("");
                  }}
                  onDelete={(item) => deleteMedia("images", item.url)}
                  deleteTitle={copy.removeImage || "Remove"}
                  defaultName="Image"
                  closeOnSelect
                />

                <EffectDropdown effect={selectedEffect} copy={copy} onSelect={selectEffect} />
                <div className="overflow-hidden rounded-[16px] border border-white/[0.08] bg-black/30 p-1.5">
                  <EffectPreview effect={selectedEffect} aspectClass="aspect-video w-full" roundedClass="rounded-[12px]" />
                </div>
              </div>

              {promptEnabled && (
                <label className="flex flex-col gap-2">
                  <span className="text-sm font-semibold text-white/65">{copy.promptLabel}{promptRequired ? <span className="ml-1 text-[#edff52]">*</span> : null}</span>
                  <textarea
                    value={prompt}
                    onChange={(event) => {
                      const next = event.target.value;
                      setPrompt(next);
                      if (next.trim() && errorMessage === copy.errors.promptRequired) setErrorMessage("");
                    }}
                    rows={3}
                    maxLength={2000}
                    required={promptRequired}
                    aria-required={promptRequired}
                    placeholder={copy.promptPlaceholder}
                    className={`min-h-24 w-full resize-y rounded-lg border px-3.5 py-3 text-sm leading-6 text-white outline-none transition placeholder:text-white/30 focus:border-[#edff52]/70 ${errorMessage && promptRequired && !prompt.trim() ? "border-red-400/70 bg-red-500/[0.06] light:!border-red-500 light:!bg-red-50" : "border-white/10 bg-black/35 light:!border-zinc-200 light:!bg-zinc-50 light:!text-zinc-900"}`}
                  />
                  <span className="text-xs text-white/40">{promptRequired ? copy.promptRequiredHint : copy.promptHint}</span>
                </label>
              )}

              {(parameterInputs.aspect_ratio || parameterInputs.resolution || parameterInputs.quality || parameterInputs.duration) && (
                <div className="grid grid-cols-2 gap-3">
                  <OptionSelect label={copy.aspectRatio} value={aspectRatio} options={parameterInputs.aspect_ratio?.enum} onChange={setAspectRatio} />
                  <OptionSelect label={copy.resolution} value={resolution} options={parameterInputs.resolution?.enum} onChange={setResolution} />
                  <OptionSelect label={copy.quality} value={quality} options={parameterInputs.quality?.enum} onChange={setQuality} />
                  <OptionSelect label={copy.duration} value={duration} options={parameterInputs.duration?.enum} onChange={setDuration} unit="s" />
                </div>
              )}

            </div>

            <div className="shrink-0 border-t border-white/[0.08] bg-[#101011] p-4 light:!border-zinc-200 light:!bg-white">
              {errorMessage && (
                <div
                  role="alert"
                  className="mb-3 flex items-start justify-between gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300 light:!text-red-700"
                >
                  <span className="min-w-0 flex-1 break-words">{errorMessage}</span>
                  <button
                    type="button"
                    onClick={() => setErrorMessage("")}
                    aria-label="Close"
                    className="shrink-0 opacity-70 hover:opacity-100"
                  >
                    <FiX size={14} aria-hidden="true" />
                  </button>
                </div>
              )}
              <button
                type="submit"
                disabled={generating || uploading}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-[#edff52] px-5 text-sm font-medium text-black transition hover:brightness-95 disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-white/35 light:disabled:!bg-zinc-100 light:disabled:!text-zinc-400"
              >
                {generating ? <><FiLoader aria-hidden="true" className="animate-spin" />{copy.generating}</> : <><FiZap aria-hidden="true" />{copy.generate}</>}
              </button>
            </div>
          </form>
        </aside>

        <section className="min-h-0 min-w-0 flex-1 overflow-y-auto">
          <div className="mx-auto w-full max-w-[1600px] p-4">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <nav className="flex w-fit max-w-full items-center gap-1 overflow-x-auto rounded-lg border border-white/[0.08] bg-[#101011] p-1 light:!border-zinc-200 light:!bg-zinc-100" role="tablist" aria-label={copy.workspaceTabs}>
              {[
                { id: "history", label: copy.historyTab, icon: <FiClock aria-hidden="true" />, count: results.length },
                { id: "library", label: copy.libraryTab, icon: <FiFolder aria-hidden="true" /> },
                { id: "how", label: copy.howItWorksTab, icon: <FiInfo aria-hidden="true" /> },
              ].map((tab) => {
                const isActive = mainView === tab.id;
                return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setMainView(tab.id)}
                  className={`inline-flex h-7 shrink-0 items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition ${
                    isActive
                      ? "bg-[#edff52] text-black"
                      : "text-white/60 hover:text-white light:!text-zinc-600 light:hover:!text-zinc-900"
                  }`}
                >
                  {tab.icon}<span>{tab.label}</span>
                  {typeof tab.count === "number" && (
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
            {mainView === "library" && (
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1 rounded-lg border border-white/[0.08] bg-[#101011] p-1 light:!border-zinc-200 light:!bg-zinc-100" role="tablist" aria-label={copy.librarySections}>
                  <button type="button" role="tab" aria-selected={librarySection === "effects"} onClick={() => setLibrarySection("effects")} className={`inline-flex h-7 items-center rounded-lg px-3 text-xs font-medium transition ${librarySection === "effects" ? "bg-[#edff52] text-black" : "text-white/60 hover:text-white light:!text-zinc-600 light:hover:!text-zinc-900"}`}>{copy.effectExamples}</button>
                  <button type="button" role="tab" aria-selected={librarySection === "saved"} onClick={() => setLibrarySection("saved")} className={`inline-flex h-7 items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition ${librarySection === "saved" ? "bg-[#edff52] text-black" : "text-white/60 hover:text-white light:!text-zinc-600 light:hover:!text-zinc-900"}`}>{copy.savedVideosTab}<span className={`rounded-md px-1.5 py-0.5 text-[10px] ${librarySection === "saved" ? "bg-black/15 text-black" : "bg-white/10 text-white/70 light:!bg-zinc-200 light:!text-zinc-700"}`}>{library.length}</span></button>
                </div>
              </div>
            )}
            </div>

            {mainView === "library" && (
              <section aria-label={copy.libraryTab}>
                {librarySection === "effects" && (
                  <>
                    <section className="mb-8 grid overflow-hidden rounded-[20px] border border-white/[0.07] bg-[#111112] xl:min-h-[360px] xl:grid-cols-[minmax(0,1.9fr)_minmax(300px,1fr)]">
                      <div className="flex min-h-[280px] items-center justify-center bg-black/25 p-3 sm:p-4 xl:min-h-[360px]">
                        <div className="flex h-[240px] w-full shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[#09090a] p-3 md:h-[300px] xl:h-[320px]">
                          <EffectPreview effect={libraryEffect} aspectClass="h-full w-full" controls />
                        </div>
                      </div>
                      <aside className="flex flex-col border-t border-white/[0.07] p-4 sm:p-5 xl:border-l xl:border-t-0 xl:p-5">
                        <span className="w-fit rounded-md border border-white/10 px-2 py-1 text-xs font-medium text-white/60">{copy.libraryExampleBadge}</span>
                        <h2 className="mt-4 text-2xl font-extrabold uppercase leading-tight tracking-tight sm:text-[28px]">{libraryEffect.name}</h2>
                        <p className="mt-2 text-sm leading-5 text-white/55">{copy.libraryEffectDescription}</p>

                        <dl className="mt-4 space-y-2.5 border-t border-white/[0.08] pt-4 text-sm">
                          <div className="flex items-start justify-between gap-4"><dt className="text-white/45">{copy.effectLabel}</dt><dd className="text-right font-semibold text-white/85">{copy.groups[libraryEffect.groupId]}</dd></div>
                          {libraryModel?.name && libraryModel.name !== copy.groups[libraryEffect.groupId] && <div className="flex items-start justify-between gap-4"><dt className="text-white/45">{copy.modelLabel}</dt><dd className="text-right font-semibold text-white/85">{libraryModel.name}</dd></div>}
                          {libraryModel?.hasPrompt && <div className="flex items-start justify-between gap-4"><dt className="text-white/45">{copy.promptLabel}</dt><dd className="text-right font-semibold text-white/85">{libraryModel.promptRequired ? copy.requiredLabel : copy.optionalLabel}</dd></div>}
                          <div className="flex items-start justify-between gap-4"><dt className="text-white/45">{copy.inputLabel}</dt><dd className="text-right font-semibold text-white/85">{copy.uploadTitle}</dd></div>
                        </dl>

                        {libraryOptions.length > 0 && <div className="mt-4">
                          <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-white/45">{copy.supportedOptionsLabel}</p>
                          <div className="flex flex-wrap gap-1.5">
                            {libraryOptions.map(([, label]) => (
                              <span key={label} className="rounded-md border border-white/[0.09] bg-white/[0.03] px-2 py-1 text-xs text-white/60">{label}</span>
                            ))}
                          </div>
                        </div>}

                        <button type="button" onClick={loadLibraryEffect} className="mt-5 inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[#edff52] px-4 text-sm font-bold text-black transition hover:brightness-95 xl:mt-auto">
                          <FiArrowDown aria-hidden="true" size={15} />{copy.loadThisEffect}
                        </button>
                      </aside>
                    </section>

                    <section className="space-y-6" aria-labelledby="effect-more-title">
                      <div className="flex items-center justify-between gap-3">
                        <h2 id="effect-more-title" className="text-2xl font-extrabold uppercase tracking-tight sm:text-[28px]">{copy.moreLikeThis}</h2>
                      </div>
                      <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="tablist" aria-label={copy.allEffects}>
                        <button type="button" role="tab" aria-selected={activeFilter === FILTER_ALL} onClick={() => setActiveFilter(FILTER_ALL)} className={`shrink-0 rounded-full border px-3.5 py-2 text-[13px] font-medium transition ${activeFilter === FILTER_ALL ? "border-[#edff52] bg-[#edff52] text-black" : "border-white/10 bg-white/[0.03] text-white/65 hover:bg-white/[0.08] light:!border-zinc-200 light:!bg-white light:!text-zinc-600 light:hover:!bg-zinc-50"}`}>{copy.allEffects}</button>
                        {videoEffectGroups.map((group) => (
                          <button key={group.id} type="button" role="tab" aria-selected={activeFilter === group.id} onClick={() => setActiveFilter(group.id)} className={`shrink-0 rounded-full border px-3.5 py-2 text-[13px] font-medium transition ${activeFilter === group.id ? "border-[#edff52] bg-[#edff52] text-black" : "border-white/10 bg-white/[0.03] text-white/65 hover:bg-white/[0.08] light:!border-zinc-200 light:!bg-white light:!text-zinc-600 light:hover:!bg-zinc-50"}`}>{copy.groups[group.id]}</button>
                        ))}
                      </div>
                      {visibleGroups.map((group) => (
                        <section key={group.id} aria-labelledby={`effect-group-${group.id}`}>
                          <div className="mb-3 flex items-end justify-between gap-4">
                            <div>
                              <h3 id={`effect-group-${group.id}`} className="text-base font-bold tracking-tight">{copy.groups[group.id]}</h3>
                              <p className="mt-1 text-[13px] text-white/45">{copy.groupCounts[group.id].replace("{count}", String(group.effects.length))}</p>
                            </div>
                          </div>
                          <div className="grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-3 lg:grid-cols-4">
                            {group.effects.map((effect) => {
                              const cardEffect = { ...effect, groupId: group.id, groupTitle: group.title };
                              return <EffectCard key={`${group.id}:${effect.apiName}`} effect={cardEffect} isSelected={libraryEffectId === `${group.id}:${effect.apiName}`} onSelect={() => selectLibraryEffect(cardEffect)} />;
                            })}
                          </div>
                        </section>
                      ))}
                    </section>
                    <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.07] pt-4 text-xs text-white/35">
                      <span className="flex items-center gap-2"><FiImage aria-hidden="true" />{copy.catalogFootnote}</span>
                      <span className="flex items-center gap-1.5"><FiCheck aria-hidden="true" className="text-[#edff52]" />{copy.onlyMuapi}</span>
                    </div>
                  </>
                )}

                {librarySection === "saved" && (
                  <section aria-labelledby="effect-library-title">
                    <header className="mb-4 flex flex-wrap items-end justify-between gap-3">
                      <div>
                        <h2 id="effect-library-title" className="text-2xl font-extrabold uppercase tracking-tight sm:text-[28px]">{copy.savedVideosTab}</h2>
                        <p className="mt-1.5 max-w-2xl text-sm leading-5 text-white/50">{copy.libraryDescription}</p>
                      </div>
                      <span className="rounded-full border border-white/10 px-2.5 py-1 text-xs font-medium text-white/55">{library.length} {copy.savedItems}</span>
                    </header>
                    {library.length > 0 ? (
                      <div className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-3">
                        {library.map((result) => <GeneratedVideoCard key={result.id} result={result} locale={locale} copy={copy} isSaved onToggleSave={toggleLibraryResult} />)}
                      </div>
                    ) : (
                      <div className="flex min-h-[240px] flex-col items-center justify-center rounded-2xl border border-dashed border-white/10 bg-[#101011] px-5 py-8 text-center light:!border-zinc-300 light:!bg-white">
                        <span className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-white/[0.05] text-[#edff52] light:!bg-zinc-100 light:!text-[#718400]"><FiFolder size={18} aria-hidden="true" /></span>
                        <h3 className="text-base font-bold">{copy.libraryEmptyTitle}</h3>
                        <p className="mt-1.5 max-w-md text-sm leading-5 text-white/45">{copy.libraryEmptyDescription}</p>
                        <button type="button" onClick={() => setMainView("history")} className="mt-4 rounded-lg border border-white/10 px-3.5 py-2 text-sm font-medium text-white/75 transition hover:border-white/25 hover:text-white">{copy.historyTab}</button>
                      </div>
                    )}
                  </section>
                )}
              </section>
            )}

            {mainView === "history" && (
              <section aria-labelledby="effect-history-title">
                <header className="mb-4 flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <h2 id="effect-history-title" className="text-xl font-semibold tracking-tight sm:text-2xl">{copy.historyTitle}</h2>
                    <p className="mt-1 text-xs leading-5 text-white/50">{copy.historyDescription}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs text-white/45">{copy.historyResults.replace("{count}", String(filteredHistory.length))}</span>
                    <button type="button" onClick={() => setHistoryLayout((layout) => layout === "grid" ? "compact" : "grid")} className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 text-white/55 transition hover:border-white/25 hover:text-white" aria-label={historyLayout === "grid" ? copy.showList : copy.showGrid} title={historyLayout === "grid" ? copy.showList : copy.showGrid}>
                      {historyLayout === "grid" ? <FiList aria-hidden="true" /> : <FiGrid aria-hidden="true" />}
                    </button>
                    <button type="button" onClick={() => { setMainView("library"); setLibrarySection("effects"); }} className="inline-flex h-9 items-center gap-2 rounded-lg border border-white/10 px-3 text-xs text-white/70 transition hover:border-white/25 hover:text-white"><FiZap aria-hidden="true" />{copy.browseEffects}</button>
                  </div>
                </header>
                <div className="mb-3 flex flex-col gap-2">
                  <label className="relative block w-full sm:max-w-sm">
                    <FiSearch className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-white/35" aria-hidden="true" />
                    <input type="search" value={historyQuery} onChange={(event) => setHistoryQuery(event.target.value)} placeholder={copy.historySearchPlaceholder} aria-label={copy.historySearchPlaceholder} className="h-9 w-full rounded-lg border border-white/10 bg-[#111112] pl-9 pr-3 text-xs text-white outline-none placeholder:text-white/35 focus:border-[#edff52]/60" />
                  </label>
                  <div className="flex gap-1.5 overflow-x-auto pb-1" aria-label={copy.historyStatus}>
                    {[
                      [FILTER_ALL, copy.allStatuses],
                      ["completed", copy.completedStatus],
                      ["processing", copy.processingStatus],
                      ["failed", copy.failedStatus],
                    ].map(([value, label]) => <button key={value} type="button" aria-pressed={historyStatusFilter === value} onClick={() => setHistoryStatusFilter(value)} className={`shrink-0 rounded-lg border px-2.5 py-1.5 text-xs transition ${historyStatusFilter === value ? "border-[#edff52]/45 bg-[#edff52]/[0.07] text-[#edff52] light:!border-[#718400]/45 light:!bg-[#718400]/[0.07] light:!text-[#596a00]" : "border-white/10 text-white/55 hover:text-white light:!border-zinc-200 light:!text-zinc-600 light:hover:!text-zinc-900"}`}>{label}</button>)}
                  </div>
                  <div className="flex gap-1.5 overflow-x-auto pb-1" aria-label={copy.historyGroup}>
                    <button type="button" aria-pressed={historyGroupFilter === FILTER_ALL} onClick={() => setHistoryGroupFilter(FILTER_ALL)} className={`shrink-0 rounded-lg border px-2.5 py-1.5 text-xs transition ${historyGroupFilter === FILTER_ALL ? "border-[#edff52]/45 bg-[#edff52]/[0.07] text-[#edff52] light:!border-[#718400]/45 light:!bg-[#718400]/[0.07] light:!text-[#596a00]" : "border-white/10 text-white/55 hover:text-white light:!border-zinc-200 light:!text-zinc-600 light:hover:!text-zinc-900"}`}>{copy.allEffects}</button>
                    {videoEffectGroups.map((group) => <button key={group.id} type="button" aria-pressed={historyGroupFilter === group.id} onClick={() => setHistoryGroupFilter(group.id)} className={`shrink-0 rounded-lg border px-2.5 py-1.5 text-xs transition ${historyGroupFilter === group.id ? "border-[#edff52]/45 bg-[#edff52]/[0.07] text-[#edff52] light:!border-[#718400]/45 light:!bg-[#718400]/[0.07] light:!text-[#596a00]" : "border-white/10 text-white/55 hover:text-white light:!border-zinc-200 light:!text-zinc-600 light:hover:!text-zinc-900"}`}>{copy.groups[group.id]}</button>)}
                  </div>
                </div>
                {filteredHistory.length > 0 ? (
                  <div className={`grid gap-3 ${historyLayout === "grid" ? "sm:grid-cols-2 2xl:grid-cols-3" : "sm:grid-cols-2 xl:grid-cols-4"}`}>
                    {filteredHistory.map((result) => (
                      <EffectHistoryCard key={result.id} result={result} locale={locale} copy={copy} isSaved={libraryIds.has(String(result.id))} hasOtherResult={results.some((item) => String(item.id) !== String(result.id) && item.url && (item.status || "completed") === "completed")} onOpen={(item) => openHistoryResult(item)} onCompare={(item) => openHistoryResult(item, true)} onToggleSave={toggleLibraryResult} onDelete={deleteHistoryResult} onLoad={loadHistoryResult} />
                    ))}
                  </div>
                ) : results.length > 0 ? (
                  <div className="flex min-h-40 flex-col items-center justify-center rounded-xl border border-dashed border-white/10 bg-[#101011] px-5 py-8 text-center light:!border-zinc-300 light:!bg-white">
                    <p className="text-sm text-white/55">{copy.noHistoryMatches}</p>
                    <button type="button" onClick={() => { setHistoryQuery(""); setHistoryGroupFilter(FILTER_ALL); setHistoryStatusFilter(FILTER_ALL); }} className="mt-3 rounded-lg border border-white/10 px-3 py-2 text-xs text-white/65 hover:text-white">{copy.clearFilters}</button>
                  </div>
                ) : (
                  <div className="flex min-h-[240px] flex-col items-center justify-center rounded-2xl border border-dashed border-white/10 bg-[#101011] px-5 py-8 text-center light:!border-zinc-300 light:!bg-white">
                    <span className="mb-3 flex h-9 w-9 items-center justify-center rounded-lg bg-white/[0.05] text-[#edff52] light:!bg-zinc-100 light:!text-[#718400]"><FiClock size={17} aria-hidden="true" /></span>
                    <h3 className="text-sm font-medium">{copy.historyEmptyTitle}</h3>
                    <p className="mt-1.5 max-w-md text-xs leading-5 text-white/45">{copy.historyEmptyDescription}</p>
                    <button type="button" onClick={() => { setMainView("library"); setLibrarySection("effects"); }} className="mt-4 rounded-lg border border-white/10 px-3.5 py-2 text-sm font-medium text-white/75 transition hover:border-white/25 hover:text-white">{copy.browseEffects}</button>
                  </div>
                )}
              </section>
            )}

            {mainView === "how" && (
              <section aria-labelledby="effect-how-title">
                <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.18em] text-[#edff52]">{copy.howItWorksTab}</p>
                <h2 id="effect-how-title" className="text-2xl font-extrabold uppercase tracking-tight sm:text-[28px]">{copy.howTitle}</h2>
                <p className="mt-1.5 max-w-2xl text-sm leading-5 text-white/50">{copy.howDescription}</p>
                <div className="mt-5 grid gap-3 md:grid-cols-3">
                  {[copy.howStepOne, copy.howStepTwo, copy.howStepThree].map((step, index) => (
                    <article key={step.title} className="rounded-xl border border-white/[0.08] bg-[#111112] p-4">
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#edff52] text-sm font-bold text-black">{index + 1}</span>
                      <h3 className="mt-4 text-base font-bold">{step.title}</h3>
                      <p className="mt-1.5 text-sm leading-5 text-white/50">{step.description}</p>
                    </article>
                  ))}
                </div>
                <button type="button" onClick={() => { setMainView("library"); setLibrarySection("effects"); }} className="mt-5 inline-flex h-9 items-center gap-2 rounded-lg bg-[#edff52] px-3.5 text-sm font-semibold text-black transition hover:brightness-95"><FiZap aria-hidden="true" />{copy.browseEffects}</button>
              </section>
            )}
          </div>
        </section>
      </div>
      {selectedHistoryResult && <EffectHistoryDialog key={selectedHistoryResult.id} result={selectedHistoryResult} results={results} locale={locale} copy={copy} isSaved={libraryIds.has(String(selectedHistoryResult.id))} compare={startHistoryCompare} onClose={() => { setSelectedHistoryId(null); setStartHistoryCompare(false); }} onToggleSave={toggleLibraryResult} onDelete={deleteHistoryResult} onLoad={loadHistoryResult} onCopyPrompt={copyHistoryPrompt} />}
      <Toaster toasterId="effect-studio" position="top-right" toastOptions={{ style: { background: "#18181b", color: "#fff", border: "1px solid rgba(255,255,255,.14)" } }} />
    </main>
  );
}
