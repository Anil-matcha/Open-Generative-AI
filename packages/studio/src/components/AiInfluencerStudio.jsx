"use client";

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import toast, { Toaster } from "react-hot-toast";
import {
  FiBookmark,
  FiCheck,
  FiChevronDown,
  FiClock,
  FiDownload,
  FiGrid,
  FiInfo,
  FiList,
  FiLoader,
  FiRotateCcw,
  FiSearch,
  FiShuffle,
  FiTrash2,
  FiUser,
  FiX,
  FiZap,
} from "react-icons/fi";
import { generateImage } from "../muapi.js";
import { formatErrorMessage } from "../utils/formatError.js";
import en from "../messages/en/aiInfluencerStudio.json";
import zh from "../messages/zh/aiInfluencerStudio.json";
import cs from "../messages/cs/aiInfluencerStudio.json";
import { resolveCopy } from "../i18nUtils";
import { GenerationCost } from "../costEstimate.js";
import { scopedPersistKey, migrateLegacyPersistKey } from "../persistKey.js";
import MobileGenerationActions, {
  GenerationCopyButtons,
} from "./MobileGenerationActions.jsx";
import {
  ASPECT_RATIOS,
  CDN,
  INFLUENCER_MODEL,
  TABS_CONFIG,
  buildInfluencerPrompt,
  createDefaultSelections,
  shuffleSelections,
} from "../utils/aiInfluencerConfig.js";

const TAGS_VISIBLE = 7;
const FALLBACK_IMG = `${CDN}/character_type_human.webp`;
const MAX_HISTORY_ITEMS = 60;
const TABS_LIST = Object.entries(TABS_CONFIG).map(([id, tab]) => ({
  id,
  ...tab,
}));

// ---------------------------------------------------------------------------
// Download Utility
// ---------------------------------------------------------------------------

async function downloadCharacterUrl(url, filename) {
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
        aria-label={label || "More info"}
        aria-describedby={open ? tooltipId : undefined}
        onMouseEnter={show}
        onMouseLeave={hide}
        onFocus={show}
        onBlur={hide}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (open) {
            hide();
          } else {
            show();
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
// Selected Trait Pill with Thumbnail Preview Tooltip
// ---------------------------------------------------------------------------
function HoverPill({
  optData,
  subLabel,
  subId,
  tabId,
  isActive,
  onClick,
}) {
  const [hoverPos, setHoverPos] = useState(null);
  const pillRef = useRef(null);

  const handleMouseEnter = () => {
    if (!optData || !pillRef.current || typeof window === "undefined") return;
    const rect = pillRef.current.getBoundingClientRect();
    const width = 148;
    const left = Math.min(
      Math.max(12, rect.left + rect.width / 2 - width / 2),
      window.innerWidth - width - 12,
    );
    const below = rect.top < 170;
    const top = below ? rect.bottom + 8 : rect.top - 8;
    setHoverPos({ top, left, below, width });
  };

  const handleMouseLeave = () => {
    setHoverPos(null);
  };

  return (
    <>
      <button
        ref={pillRef}
        type="button"
        onClick={() => onClick(subId, tabId)}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] transition-all ${
          isActive
            ? "border-[#edff52]/50 bg-[#edff52]/10 text-[#edff52] light:!border-[#718400]/50 light:!bg-[#718400]/10 light:!text-[#718400]"
            : "border-white/10 bg-[#111112] text-white/80 hover:border-white/25 hover:bg-white/[0.06] light:!border-zinc-200 light:!bg-zinc-50 light:!text-zinc-700 light:hover:!border-zinc-300"
        }`}
      >
        {optData?.img && (
          <img
            src={optData.img}
            alt=""
            onError={(e) => {
              e.currentTarget.onerror = null;
              e.currentTarget.src = FALLBACK_IMG;
            }}
            className="h-3.5 w-3.5 shrink-0 rounded object-cover"
          />
        )}
        <span className="max-w-[130px] truncate">{optData?.label}</span>
      </button>

      {hoverPos && optData && (
        <div
          style={{
            top: `${hoverPos.top}px`,
            left: `${hoverPos.left}px`,
            width: `${hoverPos.width}px`,
            transform: hoverPos.below ? "translateY(0)" : "translateY(-100%)",
          }}
          className="pointer-events-none fixed z-[150] overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-2xl light:!border-zinc-700 light:!bg-zinc-900"
        >
          <div className="aspect-square w-full overflow-hidden bg-zinc-100 light:!bg-zinc-800">
            <img
              src={optData.img}
              alt={optData.label}
              onError={(e) => {
                e.currentTarget.onerror = null;
                e.currentTarget.src = FALLBACK_IMG;
              }}
              className="h-full w-full object-cover"
            />
          </div>
          <div className="px-2.5 py-2">
            <div className="truncate text-[10px] text-zinc-500 light:!text-zinc-400">
              {subLabel}
            </div>
            <div className="truncate text-[11px] font-semibold text-zinc-900 light:!text-white">
              {optData.label}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// Aspect Ratio Proportion Glyph + Dropdown Selector
// ---------------------------------------------------------------------------
function AspectRatioGlyph({ ratio, className = "" }) {
  const dimensions = {
    "3:4": { w: 9, h: 12 },
    "1:1": { w: 11, h: 11 },
    "9:16": { w: 7, h: 12 },
    "16:9": { w: 13, h: 8 },
  }[ratio] || { w: 10, h: 10 };

  return (
    <span
      aria-hidden="true"
      style={{ width: `${dimensions.w}px`, height: `${dimensions.h}px` }}
      className={`inline-block shrink-0 rounded-[2px] border border-current opacity-70 ${className}`}
    />
  );
}

function useDismissOnOutside(isOpen, onClose, refs) {
  useEffect(() => {
    if (!isOpen) return undefined;
    const handleOutside = (e) => {
      const clickedInside = refs.some(
        (ref) => ref.current && ref.current.contains(e.target),
      );
      if (!clickedInside) onClose();
    };
    const handleEscape = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("pointerdown", handleOutside);
    window.addEventListener("keydown", handleEscape);
    return () => {
      window.removeEventListener("pointerdown", handleOutside);
      window.removeEventListener("keydown", handleEscape);
    };
  }, [isOpen, onClose, refs]);
}

function TraitDropdown({
  label,
  options,
  value,
  onChange,
  onOpen,
  searchPlaceholder,
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [menuPos, setMenuPos] = useState({
    top: 0,
    left: 0,
    width: 220,
    below: true,
  });
  const containerRef = useRef(null);
  const triggerRef = useRef(null);
  const panelRef = useRef(null);

  useDismissOnOutside(isOpen, () => setIsOpen(false), [containerRef, panelRef]);

  const activeOption = useMemo(
    () => options.find((opt) => opt.id === value) || options[0],
    [options, value],
  );

  const filteredOptions = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(q) ||
        String(opt.promptVal || "").toLowerCase().includes(q),
    );
  }, [options, search]);

  const openMenu = () => {
    if (isOpen) {
      setIsOpen(false);
      return;
    }
    if (triggerRef.current && typeof window !== "undefined") {
      const rect = triggerRef.current.getBoundingClientRect();
      const width = Math.min(Math.max(rect.width, 220), window.innerWidth - 24);
      const spaceBelow = window.innerHeight - rect.bottom;
      const below = spaceBelow >= 230 || spaceBelow >= rect.top;
      const top = below ? rect.bottom + 6 : rect.top - 6;
      const left = Math.min(
        Math.max(12, rect.left),
        window.innerWidth - width - 12,
      );
      setMenuPos({ top, left, width, below });
    }
    setSearch("");
    setIsOpen(true);
    onOpen?.();
  };

  return (
    <div ref={containerRef} className="min-w-0 space-y-1">
      <span className="block truncate text-[11px] font-medium text-white/60 light:!text-zinc-600">
        {label}
      </span>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        onClick={openMenu}
        className={`flex w-full min-w-0 items-center justify-between gap-1.5 rounded-lg border px-2.5 py-2 text-left text-xs font-medium outline-none transition ${
          isOpen
            ? "border-[#edff52]/55 bg-[#edff52]/[0.06] text-white light:!border-[#718400]/45 light:!bg-[#718400]/[0.06] light:!text-zinc-900"
            : "border-white/10 bg-[#111112] text-white hover:border-white/20 light:!border-zinc-200 light:!bg-white light:!text-zinc-900 light:hover:!border-zinc-300"
        }`}
      >
        <span className="flex min-w-0 items-center gap-1.5">
          {activeOption?.img && (
            <img
              src={activeOption.img}
              alt=""
              aria-hidden="true"
              onError={(e) => {
                e.currentTarget.onerror = null;
                e.currentTarget.src = FALLBACK_IMG;
              }}
              className="h-4 w-4 shrink-0 rounded object-cover"
            />
          )}
          <span className="truncate">{activeOption?.label || value}</span>
        </span>
        <FiChevronDown
          size={12}
          aria-hidden="true"
          className={`shrink-0 text-current/50 transition-transform ${
            isOpen ? "rotate-180" : ""
          }`}
        />
      </button>

      {isOpen && (
        <div
          ref={panelRef}
          role="listbox"
          aria-label={label}
          style={{
            top: `${menuPos.top}px`,
            left: `${menuPos.left}px`,
            width: `${menuPos.width}px`,
            transform: menuPos.below ? "translateY(0)" : "translateY(-100%)",
          }}
          className="audio-dropdown-panel fixed z-[160] rounded-lg border border-white/10 bg-[#141417] p-1.5 shadow-2xl light:!border-zinc-200 light:!bg-white"
        >
          {options.length > 7 && (
            <div className="relative mb-1.5">
              <FiSearch
                size={12}
                aria-hidden="true"
                className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-white/35 light:!text-zinc-400"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={searchPlaceholder || label}
                aria-label={searchPlaceholder || label}
                className="w-full rounded-lg border border-white/10 bg-[#0d0d0e] py-1.5 pl-8 pr-2.5 text-xs text-white outline-none placeholder:text-white/35 focus:border-[#edff52]/60 light:!border-zinc-200 light:!bg-zinc-50 light:!text-zinc-900"
              />
            </div>
          )}
          <div className="custom-scrollbar flex max-h-56 flex-col gap-0.5 overflow-y-auto">
            {filteredOptions.map((opt) => {
              const isSelected = opt.id === value;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => {
                    onChange(opt.id);
                    setIsOpen(false);
                  }}
                  className={`flex min-h-8 w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs font-medium transition ${
                    isSelected
                      ? "bg-[#edff52]/10 text-[#edff52] light:!bg-[#718400]/[0.08] light:!text-[#718400]"
                      : "text-white/75 hover:bg-white/[0.06] hover:text-white light:!text-zinc-700 light:hover:!bg-zinc-100 light:hover:!text-zinc-900"
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <img
                      src={opt.img}
                      alt=""
                      aria-hidden="true"
                      onError={(e) => {
                        e.currentTarget.onerror = null;
                        e.currentTarget.src = FALLBACK_IMG;
                      }}
                      className="h-5 w-5 shrink-0 rounded-md object-cover"
                    />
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
  );
}

function AspectRatioDropdown({ value, onChange, tooltip }) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef(null);

  useDismissOnOutside(isOpen, () => setIsOpen(false), [containerRef]);

  return (
    <div ref={containerRef} className="space-y-1.5">
      <div className="flex items-center gap-1.5">
        <span className="text-xs font-medium text-white/80 light:!text-zinc-700">
          Aspect Ratio
        </span>
        <InfoTooltip text={tooltip} label="Aspect Ratio" />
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
            <span className="truncate">{value}</span>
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
            aria-label="Aspect Ratio"
            className="audio-dropdown-panel absolute bottom-full left-0 right-0 z-50 mb-1.5 rounded-lg border border-white/10 bg-[#141417] p-1.5 shadow-2xl light:!border-zinc-200 light:!bg-white"
          >
            <div className="flex flex-col gap-0.5">
              {ASPECT_RATIOS.map((ratio) => {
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
                      <span className="truncate">{ratio}</span>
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

// ---------------------------------------------------------------------------
// Main AI Influencer Studio Component
// ---------------------------------------------------------------------------
export default function AiInfluencerStudio({
  apiKey,
  onGenerate,
  onGenerationStart,
  onGenerationEnd,
  onGenerationComplete,
  onGenerationError,
  isGenerating: externalIsGenerating,
  onNavigateTab,
  locale = "en",
}) {
  const copy = useMemo(() => resolveCopy(en, { zh, cs }[locale], locale), [locale]);
  const subcopy = useMemo(() => copy.subcategories || {}, [copy]);

  // Character builder state
  const [activeCategory, setActiveCategory] = useState("face");
  const [activeSubcategory, setActiveSubcategory] = useState("");
  const [highlightedSubId, setHighlightedSubId] = useState("");
  const [selectedOptions, setSelectedOptions] = useState(() =>
    createDefaultSelections(),
  );
  const [aspectRatio, setAspectRatio] = useState("3:4");
  const [customPrompt, setCustomPrompt] = useState("");
  const [tagsExpanded, setTagsExpanded] = useState(false);
  const [openCategories, setOpenCategories] = useState({
    face: false,
    body: false,
    style: false,
  });
  const [traitQuery, setTraitQuery] = useState("");

  // Workspace view, history, saved library & generation state
  const [workspaceView, setWorkspaceView] = useState("builder");
  const [history, setHistory] = useState([]);
  const [savedKeys, setSavedKeys] = useState([]);
  const [historyFilter, setHistoryFilter] = useState("all");
  const [historyLayout, setHistoryLayout] = useState("grid");
  const [historyQuery, setHistoryQuery] = useState("");
  const [armedDeleteId, setArmedDeleteId] = useState(null);
  const [fullscreenEntry, setFullscreenEntry] = useState(null);

  const [internalGenerating, setInternalGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);

  const subSectionRefs = useRef({});
  const highlightTimerRef = useRef(null);

  const isGenerating = externalIsGenerating || internalGenerating;

  const historyStorageKey = scopedPersistKey("muapi_influencer_history", apiKey);
  const savedStorageKey = scopedPersistKey("muapi_influencer_saved", apiKey);

  // Load persisted history
  useEffect(() => {
    try {
      migrateLegacyPersistKey("muapi_influencer_history", historyStorageKey);
      const raw = localStorage.getItem(historyStorageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        setHistory(Array.isArray(parsed) ? parsed : []);
      } else {
        setHistory([]);
      }
    } catch {
      setHistory([]);
    }
  }, [historyStorageKey]);

  // Load persisted saved bookmark keys
  useEffect(() => {
    try {
      const raw = localStorage.getItem(savedStorageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        setSavedKeys(Array.isArray(parsed) ? parsed : []);
      } else {
        setSavedKeys([]);
      }
    } catch {
      setSavedKeys([]);
    }
  }, [savedStorageKey]);

  useEffect(() => {
    return () => {
      if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current);
    };
  }, []);

  // Build prompt for cost estimator & generation
  const fullPrompt = useMemo(
    () => buildInfluencerPrompt(selectedOptions, customPrompt),
    [selectedOptions, customPrompt],
  );

  const costParams = useMemo(
    () =>
      onGenerate
        ? null
        : {
            model: INFLUENCER_MODEL,
            prompt: fullPrompt,
            aspect_ratio: aspectRatio,
          },
    [onGenerate, fullPrompt, aspectRatio],
  );

  // Lookup map: subId -> { tabId, sub, optMap }
  const subLookup = useMemo(() => {
    const map = {};
    TABS_LIST.forEach((tab) => {
      tab.subcategories.forEach((sub) => {
        const optMap = {};
        sub.options.forEach((opt) => {
          optMap[opt.id] = opt;
        });
        map[sub.id] = { tabId: tab.id, sub, optMap };
      });
    });
    return map;
  }, []);

  // Flattened active tags list (preserve category order)
  const activeTags = useMemo(() => {
    const list = [];
    TABS_LIST.forEach((tab) => {
      tab.subcategories.forEach((sub) => {
        const val = selectedOptions[sub.id];
        if (!val) return;
        const optData = subLookup[sub.id]?.optMap[val] || {
          id: val,
          label: val,
          img: FALLBACK_IMG,
        };
        list.push({
          subId: sub.id,
          tabId: tab.id,
          subLabel: subcopy[sub.id] || sub.label,
          optData,
        });
      });
    });
    return list;
  }, [selectedOptions, subLookup, subcopy]);

  const visibleTags = tagsExpanded
    ? activeTags
    : activeTags.slice(0, TAGS_VISIBLE);
  const hiddenTagsCount = Math.max(0, activeTags.length - TAGS_VISIBLE);

  // Feature thumbnails for Character Rig preview card
  const rigThumbnails = useMemo(() => {
    const keyIds = ["character_type", "eyes_type", "hair", "rendering_style"];
    return keyIds
      .map((id) => {
        const val = selectedOptions[id];
        const info = subLookup[id];
        const opt = info?.optMap[val];
        return opt
          ? {
              id,
              label: subcopy[id] || info.sub.label,
              value: opt.label,
              image: opt.img,
            }
          : null;
      })
      .filter(Boolean);
  }, [selectedOptions, subLookup, subcopy]);

  // Visible builder sections (current category or filtered across all categories when searching)
  const visibleSubcategoryGroups = useMemo(() => {
    const q = traitQuery.trim().toLowerCase();
    if (!q) {
      const currentTab =
        TABS_LIST.find((t) => t.id === activeCategory) || TABS_LIST[0];
      return currentTab.subcategories.map((sub) => ({
        tabId: currentTab.id,
        sub,
        options: sub.options,
      }));
    }

    const groups = [];
    TABS_LIST.forEach((tab) => {
      tab.subcategories.forEach((sub) => {
        const title = (subcopy[sub.id] || sub.label).toLowerCase();
        const tabLabel = (copy.categoryTabs?.[tab.id] || tab.label).toLowerCase();
        const matchingOptions = sub.options.filter(
          (opt) =>
            opt.label.toLowerCase().includes(q) ||
            String(opt.promptVal || "").toLowerCase().includes(q),
        );
        if (title.includes(q) || tabLabel.includes(q)) {
          groups.push({ tabId: tab.id, sub, options: sub.options });
        } else if (matchingOptions.length > 0) {
          groups.push({ tabId: tab.id, sub, options: matchingOptions });
        }
      });
    });
    return groups;
  }, [activeCategory, traitQuery, subcopy, copy.categoryTabs]);

  // Saved set & filtered history
  const savedKeySet = useMemo(() => new Set(savedKeys), [savedKeys]);

  const visibleHistory = useMemo(() => {
    const q = historyQuery.trim().toLowerCase();
    return history.filter((entry) => {
      const entryKey = String(entry.id || entry.url);
      if (historyFilter === "saved" && !savedKeySet.has(entryKey)) {
        return false;
      }
      if (!q) return true;
      const promptText = String(entry.prompt || "").toLowerCase();
      const ratioText = String(entry.aspectRatio || "").toLowerCase();
      const traitsText = Object.values(entry.selections || {})
        .join(" ")
        .toLowerCase();
      return (
        promptText.includes(q) ||
        ratioText.includes(q) ||
        traitsText.includes(q)
      );
    });
  }, [history, historyFilter, savedKeySet, historyQuery]);

  // -------------------------------------------------------------------------
  // Actions
  // -------------------------------------------------------------------------
  const handleSelectOption = (subId, optionValue) => {
    setSelectedOptions((prev) => ({
      ...prev,
      [subId]: optionValue,
    }));
  };

  const scrollToSubcategory = (subId) => {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        const el = subSectionRefs.current[subId];
        if (el) {
          el.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      });
    });
    setHighlightedSubId(subId);
    if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current);
    highlightTimerRef.current = setTimeout(() => {
      setHighlightedSubId("");
    }, 1600);
  };

  const focusSubcategoryOnRight = (subId, tabId) => {
    setWorkspaceView("builder");
    if (traitQuery) setTraitQuery("");
    if (tabId) {
      setActiveCategory(tabId);
      setOpenCategories((prev) => ({ ...prev, [tabId]: true }));
    }
    setActiveSubcategory(subId);
    scrollToSubcategory(subId);
  };

  const handleTagClick = (subId, tabId) => {
    focusSubcategoryOnRight(subId, tabId);
  };

  const handleShuffle = () => {
    setSelectedOptions(shuffleSelections());
  };

  const handleReset = () => {
    setSelectedOptions(createDefaultSelections());
    setCustomPrompt("");
    setAspectRatio("3:4");
    setErrorMsg(null);
  };

  const persistHistory = (nextHistory) => {
    setHistory(nextHistory);
    try {
      localStorage.setItem(historyStorageKey, JSON.stringify(nextHistory));
    } catch {
      /* ignore quota errors */
    }
  };

  const persistSavedKeys = (nextKeys) => {
    setSavedKeys(nextKeys);
    try {
      localStorage.setItem(savedStorageKey, JSON.stringify(nextKeys));
    } catch {
      /* ignore quota errors */
    }
  };

  const handleToggleSave = (entry) => {
    const key = String(entry.id || entry.url);
    const exists = savedKeySet.has(key);
    const next = exists
      ? savedKeys.filter((k) => k !== key)
      : [key, ...savedKeys];
    persistSavedKeys(next);
  };

  const handleDeleteHistory = (entryKey) => {
    if (armedDeleteId !== entryKey) {
      setArmedDeleteId(entryKey);
      return;
    }
    const target = history.find(
      (item, i) => String(item.id || item.url || i) === entryKey,
    );
    const next = history.filter(
      (item, i) => String(item.id || item.url || i) !== entryKey,
    );
    persistHistory(next);
    if (target) {
      const saveKey = String(target.id || target.url);
      if (savedKeySet.has(saveKey)) {
        persistSavedKeys(savedKeys.filter((k) => k !== saveKey));
      }
      if (
        fullscreenEntry &&
        String(fullscreenEntry.id || fullscreenEntry.url) === saveKey
      ) {
        setFullscreenEntry(null);
      }
    }
    setArmedDeleteId(null);
  };

  const handleGenerate = async () => {
    const prompt = buildInfluencerPrompt(selectedOptions, customPrompt);
    if (!prompt || isGenerating) return;

    setErrorMsg(null);
    setWorkspaceView("history");
    setHistoryFilter("all");

    if (onGenerate) {
      onGenerate({ prompt, aspectRatio, selections: selectedOptions });
      return;
    }

    setInternalGenerating(true);
    onGenerationStart?.({
      type: "image",
      model: INFLUENCER_MODEL,
      prompt,
      aspectRatio,
    });

    try {
      const res = await generateImage(apiKey, {
        model: INFLUENCER_MODEL,
        prompt,
        aspect_ratio: aspectRatio,
      });

      const imageUrl = res?.outputs?.[0];
      if (!imageUrl) throw new Error(copy.errors.generationFailed);

      const newEntry = {
        id: res?.id || `${Date.now()}`,
        url: imageUrl,
        prompt,
        aspectRatio,
        selections: { ...selectedOptions },
        createdAt: new Date().toISOString(),
      };

      const updatedHistory = [newEntry, ...history].slice(0, MAX_HISTORY_ITEMS);
      persistHistory(updatedHistory);
      onGenerationComplete?.(res);
    } catch (err) {
      const formatted = formatErrorMessage(err);
      setErrorMsg(formatted);
      if (onGenerationError) onGenerationError(err);
      else toast.error(formatted, { toasterId: "ai-influencer-studio" });
    } finally {
      setInternalGenerating(false);
      onGenerationEnd?.();
    }
  };

  const studioNavTabs = [
    { id: "image", label: copy.tabs?.aiModels || "AI Models" },
    { id: "styles", label: copy.tabs?.styles || (locale === "zh" ? "风格" : "Styles") },
    { id: "image-effects", label: copy.tabs?.effects || "Effects" },
    { id: "layers", label: copy.tabs?.layers || "Layers Studio" },
    { id: "cinema", label: copy.tabs?.cinema || "Cinema Studio" },
    {
      id: "ai-influencer",
      label: copy.tabs?.aiInfluencer || "AI Influencer",
      active: true,
    },
  ];

  return (
    <div className="video-studio-workspace relative flex h-full min-h-0 w-full flex-col overflow-x-hidden overflow-y-auto custom-scrollbar bg-[#09090a] text-white xl:flex-row xl:overflow-hidden light:!bg-slate-50 light:!text-zinc-900">
      {/* ================================================================= */}
      {/* LEFT SIDEBAR: Controls & Character Summary                        */}
      {/* ================================================================= */}
      <aside className="flex w-full shrink-0 flex-col border-b border-white/[0.08] bg-[#101011] xl:h-full xl:min-h-0 xl:w-[clamp(350px,22vw,425px)] xl:border-b-0 xl:border-r light:!border-zinc-200 light:!bg-white">
        {/* Top Studio Mode Switcher */}
        <nav
          aria-label={copy.tabs?.studioNavigation || "Image studio sections"}
          className="scrollbar-none flex h-12 min-w-0 shrink-0 items-stretch gap-3 overflow-x-auto border-b border-white/[0.08] px-3 sm:gap-4 sm:px-4 light:!border-zinc-200"
        >
          {studioNavTabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              aria-current={tab.active ? "page" : undefined}
              onClick={() => {
                if (!tab.active) onNavigateTab?.(tab.id);
              }}
              className={`relative shrink-0 whitespace-nowrap text-xs font-medium tracking-tight transition ${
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

        {/* Scrollable Builder Controls */}
        <div className="custom-scrollbar flex-1 space-y-4 overflow-y-auto p-4">
          {/* Character Rig Summary Card */}
          <div className="rounded-lg border border-white/[0.08] bg-[#0d0d0e] p-3 light:!border-zinc-200 light:!bg-zinc-50">
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-medium text-white/85 light:!text-zinc-800">
                  {copy.workspace?.previewBadge || "Character rig"}
                </span>
                <InfoTooltip
                  text={copy.tooltips?.characterRig}
                  label={copy.workspace?.previewBadge}
                />
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleShuffle}
                  className="inline-flex h-7 items-center gap-1 rounded-lg border border-white/10 bg-[#141416] px-2 text-[11px] font-medium text-white/75 transition hover:border-white/25 hover:text-white light:!border-zinc-200 light:!bg-white light:!text-zinc-700 light:hover:!border-zinc-300"
                >
                  <FiShuffle size={11} aria-hidden="true" />
                  <span>{copy.toolbar.shuffle}</span>
                </button>
                <button
                  type="button"
                  onClick={handleReset}
                  title={copy.builder.reset}
                  className="inline-flex h-7 items-center gap-1 rounded-lg border border-white/10 bg-[#141416] px-2 text-[11px] font-medium text-white/60 transition hover:border-red-400/40 hover:text-red-300 light:!border-zinc-200 light:!bg-white light:!text-zinc-500 light:hover:!text-red-600"
                >
                  <FiRotateCcw size={11} aria-hidden="true" />
                  <span>{copy.builder.reset}</span>
                </button>
              </div>
            </div>

            {/* 4-Tile Key Trait Visual Strip */}
            <div className="grid grid-cols-4 gap-1.5">
              {rigThumbnails.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() =>
                    handleTagClick(item.id, subLookup[item.id]?.tabId || "face")
                  }
                  title={`${item.label}: ${item.value}`}
                  className="group relative aspect-square overflow-hidden rounded-lg border border-white/[0.08] bg-[#0b0b0c] text-left transition hover:border-[#edff52]/60 light:!border-zinc-200 light:!bg-white light:hover:!border-[#718400]"
                >
                  <img
                    src={item.image}
                    alt={item.value}
                    onError={(e) => {
                      e.currentTarget.onerror = null;
                      e.currentTarget.src = FALLBACK_IMG;
                    }}
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                  <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent px-1.5 pb-1 pt-3 text-[9px] font-medium leading-tight text-white light:!text-white">
                    <span className="block truncate">{item.value}</span>
                  </span>
                </button>
              ))}
            </div>

            <p className="mt-2.5 line-clamp-2 text-[11px] leading-4 text-white/50 light:!text-zinc-600">
              {fullPrompt}
            </p>
          </div>

          {/* Selected Trait Pills (Click to jump, Hover for thumbnail) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-medium text-white/80 light:!text-zinc-700">
                  {copy.builder.title}
                </span>
                <InfoTooltip
                  text={copy.tooltips?.selectedTraits}
                  label={copy.builder.title}
                />
              </div>
              <span className="text-[11px] text-white/40 light:!text-zinc-500">
                {activeTags.length}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {visibleTags.map((tag) => (
                <HoverPill
                  key={tag.subId}
                  optData={tag.optData}
                  subLabel={tag.subLabel}
                  subId={tag.subId}
                  tabId={tag.tabId}
                  isActive={
                    highlightedSubId === tag.subId ||
                    activeSubcategory === tag.subId
                  }
                  onClick={handleTagClick}
                />
              ))}
              {hiddenTagsCount > 0 && (
                <button
                  type="button"
                  onClick={() => setTagsExpanded((prev) => !prev)}
                  className="inline-flex items-center rounded-lg border border-white/10 bg-[#111112] px-2 py-1 text-[11px] font-medium text-[#edff52] transition hover:border-[#edff52]/40 light:!border-zinc-200 light:!bg-zinc-50 light:!text-[#718400] light:hover:!border-[#718400]/40"
                >
                  {tagsExpanded
                    ? copy.tags.hide
                    : `+${hiddenTagsCount} ${copy.tags.showMore}`}
                </button>
              )}
            </div>
          </div>

          {/* Face, Body & Style Category Dropdowns */}
          <div className="space-y-2">
            {TABS_LIST.map((tab) => {
              const isOpen = !!openCategories[tab.id];
              const summaryText = tab.subcategories
                .slice(0, 3)
                .map(
                  (sub) =>
                    subLookup[sub.id]?.optMap[selectedOptions[sub.id]]?.label ||
                    selectedOptions[sub.id],
                )
                .filter(Boolean)
                .join(" · ");
              const firstOpt =
                subLookup[tab.subcategories[0]?.id]?.optMap[
                  selectedOptions[tab.subcategories[0]?.id]
                ];
              return (
                <div
                  key={tab.id}
                  className="overflow-hidden rounded-lg border border-white/10 bg-[#111112] light:!border-zinc-200 light:!bg-white"
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => {
                      const willOpen = !openCategories[tab.id];
                      setOpenCategories((prev) => ({
                        ...prev,
                        [tab.id]: willOpen,
                      }));
                      if (willOpen) {
                        setWorkspaceView("builder");
                        if (traitQuery) setTraitQuery("");
                        setActiveCategory(tab.id);
                      }
                    }}
                    className="flex w-full items-stretch justify-between gap-2.5 pr-3 text-left transition hover:bg-white/[0.04] light:hover:!bg-zinc-50"
                  >
                    <div className="flex min-w-0 flex-1 items-stretch gap-2.5">
                      {firstOpt?.img && (
                        <img
                          src={firstOpt.img}
                          alt=""
                          aria-hidden="true"
                          onError={(e) => {
                            e.currentTarget.onerror = null;
                            e.currentTarget.src = FALLBACK_IMG;
                          }}
                          className="w-12 shrink-0 self-stretch object-cover"
                        />
                      )}
                      <div className={`min-w-0 flex-1 py-2 ${firstOpt?.img ? "" : "pl-3"}`}>
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-medium text-white light:!text-zinc-900">
                            {copy.categoryTabs[tab.id] || tab.label}
                          </span>
                          <span className="rounded-md bg-white/[0.06] px-1.5 py-0.5 text-[10px] font-medium text-white/60 light:!bg-zinc-100 light:!text-zinc-600">
                            {tab.subcategories.length}
                          </span>
                        </div>
                        <p className="truncate text-[10px] text-white/45 light:!text-zinc-500">
                          {summaryText}
                        </p>
                      </div>
                    </div>
                    <FiChevronDown
                      size={14}
                      aria-hidden="true"
                      className={`shrink-0 self-center text-white/45 transition-transform light:!text-zinc-500 ${
                        isOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>

                  {isOpen && (
                    <div className="grid grid-cols-2 gap-2.5 border-t border-white/[0.08] bg-[#0d0d0e] p-3 light:!border-zinc-200 light:!bg-zinc-50">
                      {tab.subcategories.map((sub) => (
                        <TraitDropdown
                          key={sub.id}
                          label={subcopy[sub.id] || sub.label}
                          options={sub.options}
                          value={selectedOptions[sub.id]}
                          searchPlaceholder={subcopy[sub.id] || sub.label}
                          onOpen={() => focusSubcategoryOnRight(sub.id, tab.id)}
                          onChange={(optId) => {
                            handleSelectOption(sub.id, optId);
                            focusSubcategoryOnRight(sub.id, tab.id);
                          }}
                        />
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Aspect Ratio Dropdown */}
          <AspectRatioDropdown
            value={aspectRatio}
            onChange={setAspectRatio}
            tooltip={copy.tooltips?.aspectRatio}
          />

          {/* Custom Extra Prompt */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <label
                  htmlFor="influencer-custom-prompt"
                  className="text-xs font-medium text-white/80 light:!text-zinc-700"
                >
                  {copy.customPrompt?.label || "Extra details"}
                </label>
                <InfoTooltip
                  text={copy.tooltips?.customPrompt}
                  label={copy.customPrompt?.label}
                />
              </div>
              {customPrompt && (
                <button
                  type="button"
                  onClick={() => setCustomPrompt("")}
                  className="text-[11px] text-white/45 transition hover:text-white light:!text-zinc-500 light:hover:!text-zinc-900"
                >
                  Clear
                </button>
              )}
            </div>
            <textarea
              id="influencer-custom-prompt"
              value={customPrompt}
              onChange={(e) => setCustomPrompt(e.target.value)}
              rows={3}
              placeholder={copy.customPrompt.placeholder}
              className="min-h-[84px] max-h-44 w-full resize-y rounded-lg border border-white/10 bg-[#111112] px-3 py-2 text-xs leading-5 text-white outline-none placeholder:text-white/35 focus:border-[#edff52]/60 light:!border-zinc-200 light:!bg-white light:!text-zinc-900 light:placeholder:!text-zinc-400 light:focus:!border-[#718400]/50"
            />
          </div>
        </div>

        {/* Sticky Generate Footer */}
        <div className="shrink-0 border-t border-white/[0.08] bg-[#101011] p-4 light:!border-zinc-200 light:!bg-white">
          {errorMsg && (
            <div
              role="alert"
              className="mb-3 flex items-start justify-between gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300 light:!text-red-700"
            >
              <span className="min-w-0 flex-1 break-words">{errorMsg}</span>
              <button
                type="button"
                onClick={() => setErrorMsg(null)}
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
            disabled={isGenerating}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#edff52] px-4 text-sm font-medium text-black transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isGenerating ? (
              <>
                <FiLoader className="animate-spin" aria-hidden="true" />
                <span>{copy.toolbar.generating}</span>
              </>
            ) : (
              <>
                <FiZap aria-hidden="true" />
                <span>{copy.toolbar.generate}</span>
                {costParams && <GenerationCost generate={generateImage} params={costParams} />}
              </>
            )}
          </button>
        </div>
      </aside>

      {/* ================================================================= */}
      {/* RIGHT WORKSPACE: Builder / History / How It Works                 */}
      {/* ================================================================= */}
      <main className="flex min-w-0 flex-1 flex-col bg-[#09090a] xl:h-full xl:min-h-0 light:!bg-slate-50">
        {/* Top Workspace View Switcher */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2.5 border-b border-white/[0.08] px-4 py-3 sm:px-6 light:!border-zinc-200 light:!bg-white/70">
          <div
            role="tablist"
            aria-label={copy.workspace?.tabs || "Influencer workspace"}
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

            <button
              type="button"
              role="tab"
              aria-selected={workspaceView === "builder"}
              onClick={() => setWorkspaceView("builder")}
              className={`inline-flex h-7 items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition ${
                workspaceView === "builder"
                  ? "bg-[#edff52] text-black"
                  : "text-white/60 hover:text-white light:!text-zinc-600 light:hover:!text-zinc-900"
              }`}
            >
              <FiUser size={12} aria-hidden="true" />
              <span>{copy.workspace.builder}</span>
            </button>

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

          {workspaceView === "builder" && (
            <div className="flex items-center gap-1.5">
              {TABS_LIST.map((tab) => {
                const isSelected = activeCategory === tab.id && !traitQuery.trim();
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setTraitQuery("");
                      setActiveCategory(tab.id);
                      setActiveSubcategory("");
                    }}
                    className={`h-8 rounded-lg border px-3 text-xs font-medium transition ${
                      isSelected
                        ? "border-[#edff52] bg-[#edff52] text-black"
                        : "border-white/10 bg-[#101011] text-white/65 hover:border-white/25 hover:text-white light:!border-zinc-200 light:!bg-white light:!text-zinc-700"
                    }`}
                  >
                    {copy.categoryTabs[tab.id] || tab.label}
                  </button>
                );
              })}
            </div>
          )}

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
                    history.filter((e) =>
                      savedKeySet.has(String(e.id || e.url)),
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
        </div>

        {/* Workspace Content */}
        <div className="custom-scrollbar min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6">
          {/* --------------------------------------------------------------- */}
          {/* BUILDER VIEW                                                    */}
          {/* --------------------------------------------------------------- */}
          {workspaceView === "builder" && (
            <div className="space-y-6 pb-8">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h1 className="text-xl font-medium tracking-tight">
                    {copy.workspace.builderHeading}
                  </h1>
                  <p className="mt-1 text-xs leading-5 text-white/50 light:!text-zinc-600">
                    {copy.workspace.builderSubheading}
                  </p>
                </div>

                <label className="relative block w-full sm:w-72">
                  <FiSearch
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-white/35 light:!text-zinc-400"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={traitQuery}
                    onChange={(e) => setTraitQuery(e.target.value)}
                    placeholder={copy.workspace.searchTraits}
                    aria-label={copy.workspace.searchTraits}
                    className="h-9 w-full rounded-lg border border-white/10 bg-[#111112] pl-9 pr-3 text-xs text-white outline-none placeholder:text-white/35 focus:border-[#edff52]/60 light:!border-zinc-200 light:!bg-white light:!text-zinc-900 light:placeholder:!text-zinc-400"
                  />
                </label>
              </div>

              {/* Quick Subcategory Jump Chips (when not searching) */}
              {!traitQuery.trim() && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {(TABS_CONFIG[activeCategory]?.subcategories || []).map(
                    (sub) => {
                      const isFocused = activeSubcategory === sub.id;
                      const selectedLabel =
                        subLookup[sub.id]?.optMap[selectedOptions[sub.id]]
                          ?.label || selectedOptions[sub.id];
                      return (
                        <button
                          key={sub.id}
                          type="button"
                          onClick={() => {
                            setActiveSubcategory(sub.id);
                            scrollToSubcategory(sub.id);
                          }}
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                            isFocused
                              ? "border-[#edff52]/50 bg-[#edff52]/15 text-[#edff52] light:!border-[#718400]/50 light:!bg-[#718400]/10 light:!text-[#718400]"
                              : "border-white/[0.08] bg-[#111112] text-white/65 hover:border-white/20 hover:text-white light:!border-zinc-200 light:!bg-white light:!text-zinc-600 light:hover:!border-zinc-300"
                          }`}
                        >
                          <span>{subcopy[sub.id] || sub.label}</span>
                          <span className="text-[10px] opacity-60">
                            {selectedLabel}
                          </span>
                        </button>
                      );
                    },
                  )}
                </div>
              )}

              {/* Subcategory Option Grids */}
              {visibleSubcategoryGroups.length > 0 ? (
                <div className="space-y-7">
                  {visibleSubcategoryGroups.map(({ sub, options }) => {
                    const currentVal = selectedOptions[sub.id];
                    const currentLabel =
                      subLookup[sub.id]?.optMap[currentVal]?.label ||
                      currentVal;
                    const isHighlighted = highlightedSubId === sub.id;
                    return (
                      <section
                        key={sub.id}
                        ref={(el) => {
                          subSectionRefs.current[sub.id] = el;
                        }}
                        className={`scroll-mt-4 rounded-xl border p-4 transition-colors ${
                          isHighlighted
                            ? "border-[#edff52]/60 bg-[#141416] light:!border-[#718400] light:!bg-white"
                            : "border-white/[0.07] bg-[#101011]/80 light:!border-zinc-200 light:!bg-white"
                        }`}
                      >
                        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <h2 className="text-sm font-medium tracking-tight">
                              {subcopy[sub.id] || sub.label}
                            </h2>
                            <span className="rounded-lg border border-[#edff52]/25 bg-[#edff52]/10 px-2 py-0.5 text-[10px] font-medium text-[#edff52] light:!border-[#718400]/25 light:!bg-[#718400]/10 light:!text-[#718400]">
                              {currentLabel}
                            </span>
                          </div>
                          <span className="text-[11px] text-white/40 light:!text-zinc-500">
                            {options.length}
                          </span>
                        </div>

                        <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 2xl:grid-cols-7">
                          {options.map((opt) => {
                            const isSelected = currentVal === opt.id;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                aria-pressed={isSelected}
                                onClick={() => {
                                  setActiveSubcategory(sub.id);
                                  handleSelectOption(sub.id, opt.id);
                                }}
                                className={`group relative flex flex-col overflow-hidden rounded-xl border bg-[#141416] text-left transition light:!bg-zinc-50 ${
                                  isSelected
                                    ? "border-[#edff52] ring-1 ring-[#edff52]/40 light:!border-[#718400] light:!ring-[#718400]/30"
                                    : "border-white/[0.08] hover:border-white/25 light:!border-zinc-200 light:hover:!border-zinc-300"
                                }`}
                              >
                                <div className="relative aspect-square w-full overflow-hidden bg-black/30 light:!bg-zinc-100">
                                  <img
                                    src={opt.img}
                                    alt={opt.label}
                                    loading="lazy"
                                    onError={(e) => {
                                      e.currentTarget.onerror = null;
                                      e.currentTarget.src = FALLBACK_IMG;
                                    }}
                                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                                  />
                                  {isSelected && (
                                    <span className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#edff52] text-black shadow">
                                      <FiCheck size={11} aria-hidden="true" />
                                    </span>
                                  )}
                                  <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent px-2 pb-1.5 pt-5">
                                    <span
                                      className={`block truncate text-[11px] font-medium ${
                                        isSelected
                                          ? "text-[#edff52] light:!text-[#edff52]"
                                          : "text-white light:!text-white"
                                      }`}
                                    >
                                      {opt.label}
                                    </span>
                                  </span>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </section>
                    );
                  })}
                </div>
              ) : (
                <div className="flex min-h-[200px] flex-col items-center justify-center rounded-xl border border-dashed border-white/10 bg-[#101011] px-5 py-8 text-center light:!border-zinc-200 light:!bg-white">
                  <FiSearch
                    size={18}
                    className="mb-2.5 text-white/40 light:!text-zinc-400"
                    aria-hidden="true"
                  />
                  <p className="text-sm font-medium">
                    {copy.workspace.noHistoryMatches}
                  </p>
                  <button
                    type="button"
                    onClick={() => setTraitQuery("")}
                    className="mt-3 rounded-lg border border-white/10 px-3 py-1.5 text-xs font-medium text-white/70 transition hover:border-white/25 hover:text-white light:!border-zinc-200 light:!text-zinc-700"
                  >
                    {copy.workspace.clearFilters}
                  </button>
                </div>
              )}
            </div>
          )}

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
                    placeholder={copy.workspace.searchCharacters}
                    aria-label={copy.workspace.searchCharacters}
                    className="h-9 w-full rounded-lg border border-white/10 bg-[#111112] pl-9 pr-3 text-xs text-white outline-none placeholder:text-white/35 focus:border-[#edff52]/60 light:!border-zinc-200 light:!bg-white light:!text-zinc-900 light:placeholder:!text-zinc-400"
                  />
                </label>
              )}

              {visibleHistory.length > 0 || isGenerating ? (
                <div
                  className={`grid w-full grid-cols-1 gap-3 animate-fade-in-up ${
                    historyLayout === "grid" ? "md:grid-cols-2 2xl:grid-cols-3" : ""
                  }`}
                >
                  {/* Inline Generating Card beside generated results */}
                  {isGenerating && !errorMsg && (
                    <div
                      role="status"
                      aria-live="polite"
                      className={`flex flex-col overflow-hidden rounded-xl border border-[#edff52]/35 bg-[#101011] light:!border-[#718400]/35 light:!bg-white ${
                        historyLayout === "list" ? "md:flex-row" : ""
                      }`}
                    >
                      <div
                        className={`flex aspect-square w-full flex-col items-center justify-center gap-3 bg-[#0c0c0e] px-4 text-center light:!bg-zinc-50 ${
                          historyLayout === "list" ? "md:w-64 md:shrink-0" : ""
                        }`}
                      >
                        <div className="relative flex h-12 w-12 items-center justify-center">
                          <div className="absolute inset-0 animate-spin rounded-full border-2 border-white/10 border-t-[#edff52] light:!border-zinc-300 light:!border-t-[#718400]" />
                          <FiUser
                            size={18}
                            className="animate-pulse text-[#edff52] light:!text-[#718400]"
                            aria-hidden="true"
                          />
                        </div>
                        <div className="space-y-1">
                          <div className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#edff52] light:!text-[#718400]">
                            {copy.toolbar.generating}
                          </div>
                          <div className="text-[11px] text-white/50 light:!text-zinc-500">
                            {copy.preview.generating}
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
                        <p className="line-clamp-3 text-xs leading-relaxed text-white/70 light:!text-zinc-700">
                          {fullPrompt}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
                          <span className="rounded-lg border border-[#edff52]/25 bg-[#edff52]/10 px-2 py-0.5 text-[10px] font-medium text-[#edff52] light:!border-[#718400]/25 light:!bg-[#718400]/10 light:!text-[#718400]">
                            {aspectRatio}
                          </span>
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#edff52] light:!text-[#718400]">
                            <FiLoader
                              size={11}
                              className="animate-spin"
                              aria-hidden="true"
                            />
                            <span>{copy.toolbar.generating}</span>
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

                    return (
                      <div
                        key={entryKey}
                        onClick={() => setFullscreenEntry(entry)}
                        className={`group relative flex cursor-pointer flex-col overflow-hidden rounded-xl border border-white/[0.08] bg-[#101011] transition-colors hover:border-white/20 light:!border-zinc-200 light:!bg-white ${
                          listView ? "md:flex-row" : ""
                        }`}
                      >
                        <img
                          src={entry.url}
                          alt={`${copy.gallery.altPrefix} ${idx + 1}`}
                          className={`aspect-square w-full bg-black/40 object-cover transition-opacity hover:opacity-85 light:!bg-zinc-100 ${
                            listView ? "md:w-64 md:shrink-0" : ""
                          }`}
                        />

                        {/* Overlay actions matching Image Studio */}
                        <div className="absolute right-2 top-2 hidden flex-col gap-2 opacity-0 transition-opacity group-hover:opacity-100 md:flex">
                          <GenerationCopyButtons
                            prompt={entry.prompt}
                            imageUrl={entry.url}
                            onCopyError={onGenerationError}
                          />
                          <button
                            type="button"
                            title={copy.gallery.download}
                            aria-label={copy.gallery.download}
                            onClick={(e) => {
                              e.stopPropagation();
                              downloadCharacterUrl(
                                entry.url,
                                `ai-influencer-${entry.id || idx}.png`,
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
                          imageUrl={entry.url}
                          onCopyError={onGenerationError}
                          actions={[
                            {
                              kind: "download",
                              label: copy.gallery.download,
                              onSelect: () =>
                                downloadCharacterUrl(
                                  entry.url,
                                  `ai-influencer-${entry.id || idx}.png`,
                                ),
                            },
                            {
                              kind: "delete",
                              label: copy.actions.delete,
                              danger: true,
                              onSelect: () => handleDeleteHistory(entryKey),
                            },
                          ]}
                        />

                        {/* Prompt & Details footer */}
                        <div
                          className={`flex flex-1 flex-col justify-between gap-2 border-t border-white/5 bg-black/80 p-3 backdrop-blur-sm light:!border-zinc-100 light:!bg-white ${
                            listView
                              ? "md:min-w-0 md:border-l md:border-t-0"
                              : ""
                          }`}
                        >
                          <p
                            className="line-clamp-3 text-xs leading-relaxed text-white/70 light:!text-zinc-700"
                            title={entry.prompt}
                          >
                            {entry.prompt}
                          </p>
                          <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              {entry.selections?.rendering_style && (
                                <span className="whitespace-nowrap rounded-lg border border-[#edff52]/20 bg-[#edff52]/10 px-2 py-0.5 text-[10px] font-medium text-[#edff52] light:!border-[#718400]/25 light:!bg-[#718400]/10 light:!text-[#718400]">
                                  {subLookup.rendering_style?.optMap[
                                    entry.selections.rendering_style
                                  ]?.label || entry.selections.rendering_style}
                                </span>
                              )}
                              <span className="text-[10px] text-white/40 light:!text-zinc-500">
                                {entry.aspectRatio || aspectRatio}
                              </span>
                            </div>

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleToggleSave(entry);
                              }}
                              title={
                                isSaved
                                  ? copy.workspace.removeFromLibrary
                                  : copy.workspace.saveToLibrary
                              }
                              aria-label={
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
                <div className="flex min-h-[240px] flex-col items-center justify-center rounded-xl border border-dashed border-white/10 bg-[#101011] px-5 py-8 text-center light:!border-zinc-200 light:!bg-white">
                  <span className="mb-3 flex h-10 w-10 items-center justify-center rounded-lg bg-white/[0.05] text-[#edff52] light:!bg-zinc-100 light:!text-[#718400]">
                    {history.length > 0 ? (
                      <FiSearch size={18} aria-hidden="true" />
                    ) : (
                      <FiUser size={18} aria-hidden="true" />
                    )}
                  </span>
                  <h2 className="text-sm font-medium">
                    {history.length > 0
                      ? copy.workspace.noHistoryMatches
                      : copy.preview.emptyTitle}
                  </h2>
                  <p className="mt-1.5 max-w-md text-xs leading-5 text-white/45 light:!text-zinc-500">
                    {history.length > 0
                      ? copy.workspace.noHistoryMatchesDescription
                      : `${copy.preview.emptySubtitleLine1} ${copy.preview.emptySubtitleLine2}`}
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
                      onClick={() => setWorkspaceView("builder")}
                      className="mt-3 rounded-lg bg-[#edff52] px-3.5 py-2 text-xs font-medium text-black transition hover:brightness-95"
                    >
                      {copy.workspace.startCreating}
                    </button>
                  )}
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
              aria-labelledby="influencer-studio-how-title"
            >
              <p className="mb-2 text-xs font-medium uppercase tracking-wide text-[#edff52] light:!text-[#718400]">
                {copy.workspace.howItWorks}
              </p>
              <h2
                id="influencer-studio-how-title"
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
      {/* FULLSCREEN PREVIEW MODAL                                          */}
      {/* ================================================================= */}
      {fullscreenEntry && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/95 p-4 backdrop-blur-sm animate-fade-in light:!bg-black/90"
          onClick={() => setFullscreenEntry(null)}
        >
          <button
            type="button"
            onClick={() => setFullscreenEntry(null)}
            aria-label={copy.actions.close}
            className="absolute right-4 top-4 z-10 flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white transition-all hover:bg-white/20 light:!text-white"
          >
            <FiX size={20} aria-hidden="true" />
          </button>

          <div
            className="relative flex max-h-[90vh] max-w-5xl flex-col items-center gap-4 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={fullscreenEntry.url}
              alt={copy.preview.altGenerated}
              className="max-h-[72vh] w-auto max-w-full rounded-xl border border-white/10 object-contain shadow-2xl"
            />

            <div className="flex w-full max-w-3xl flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#141416] px-4 py-3 text-white light:!text-white">
              <p className="min-w-0 flex-1 line-clamp-2 text-xs leading-relaxed text-white/80 light:!text-white/80">
                {fullscreenEntry.prompt}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <GenerationCopyButtons
                  prompt={fullscreenEntry.prompt}
                  imageUrl={fullscreenEntry.url}
                  onCopyError={onGenerationError}
                />
                <button
                  type="button"
                  onClick={() =>
                    downloadCharacterUrl(
                      fullscreenEntry.url,
                      `ai-influencer-${fullscreenEntry.id || "character"}.png`,
                    )
                  }
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/15 bg-white/10 px-3 text-xs font-medium text-white transition hover:bg-[#edff52] hover:text-black light:!text-white light:hover:!text-black"
                >
                  <FiDownload size={13} aria-hidden="true" />
                  <span>{copy.gallery.download}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      <Toaster
        toasterId="ai-influencer-studio"
        position="top-right"
        toastOptions={{
          style: {
            background: "#101011",
            color: "#fff",
            border: "1px solid rgba(255,255,255,0.1)",
            fontSize: "12px",
          },
        }}
      />
    </div>
  );
}
