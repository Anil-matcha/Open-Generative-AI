"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  FiCheck,
  FiChevronDown,
  FiFolder,
  FiMusic,
  FiTrash2,
} from "react-icons/fi";
import {
  UPLOADED_MEDIA_UPDATED_EVENT,
  deleteUploadedMedia,
  getUploadedMediaStorageKey,
  loadUploadedMediaLibrary,
  recordUploadedMedia,
} from "../utils/uploadedMediaLibrary.js";

const EMPTY_LIBRARY = { images: [], videos: [], audio: [] };

export function useUploadedMediaLibrary(apiKey) {
  const [library, setLibrary] = useState(EMPTY_LIBRARY);
  const storageKey = getUploadedMediaStorageKey(apiKey);

  const refresh = useCallback(() => {
    setLibrary(loadUploadedMediaLibrary(apiKey));
  }, [apiKey]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    const handleCustomUpdate = (event) => {
      if (!event?.detail?.storageKey || event.detail.storageKey === storageKey) {
        refresh();
      }
    };
    const handleStorage = (event) => {
      if (!event?.key || event.key === storageKey) {
        refresh();
      }
    };
    window.addEventListener(UPLOADED_MEDIA_UPDATED_EVENT, handleCustomUpdate);
    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener(
        UPLOADED_MEDIA_UPDATED_EVENT,
        handleCustomUpdate,
      );
      window.removeEventListener("storage", handleStorage);
    };
  }, [storageKey, refresh]);

  const recordMedia = useCallback(
    (kind, url, name = "") => {
      const next = recordUploadedMedia(apiKey, kind, url, name);
      setLibrary(next);
      return next;
    },
    [apiKey],
  );

  const deleteMedia = useCallback(
    (kind, url) => {
      const next = deleteUploadedMedia(apiKey, kind, url);
      setLibrary(next);
      return next;
    },
    [apiKey],
  );

  return {
    images: library.images,
    videos: library.videos,
    audio: library.audio,
    recordMedia,
    deleteMedia,
  };
}

export default function UploadedMediaDropdown({
  label,
  type = "image",
  items = [],
  isSelected,
  onSelect,
  onDelete,
  deleteTitle = "Remove",
  defaultName = "Uploaded media",
  closeOnSelect = true,
  className = "",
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

  if (!items || items.length === 0) return null;

  return (
    <div ref={containerRef} className={`relative w-full ${className}`}>
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        onClick={() => setIsOpen((prev) => !prev)}
        className={`flex h-9 w-full items-center justify-between gap-2 rounded-lg border px-3 text-xs font-medium transition ${
          isOpen
            ? "border-[#edff52]/55 bg-[#161619] text-white light:!border-[#718400]/50 light:!bg-white light:!text-zinc-900"
            : "border-white/[0.08] bg-[#141416] text-white/75 hover:border-white/20 hover:text-white light:!border-zinc-200 light:!bg-zinc-50 light:!text-zinc-700 light:hover:!border-zinc-300 light:hover:!text-zinc-900"
        }`}
      >
        <span className="flex min-w-0 items-center gap-2">
          <FiFolder
            size={13}
            aria-hidden="true"
            className="shrink-0 text-[#edff52] light:!text-[#718400]"
          />
          <span className="truncate">{label}</span>
          <span className="shrink-0 rounded bg-white/[0.06] px-1.5 py-0.5 text-[10px] font-normal tabular-nums text-white/55 light:!bg-zinc-200/80 light:!text-zinc-600">
            {items.length}
          </span>
        </span>
        <FiChevronDown
          size={13}
          aria-hidden="true"
          className={`shrink-0 text-white/45 transition-transform light:!text-zinc-500 ${
            isOpen ? "rotate-180" : ""
          }`}
        />
      </button>

      {isOpen && (
        <div
          role="listbox"
          aria-label={label}
          className="audio-dropdown-panel absolute left-0 right-0 top-full z-50 mt-1.5 rounded-xl border border-white/10 bg-[#141417] p-1 shadow-2xl light:!border-zinc-200 light:!bg-white"
        >
          <div className="custom-scrollbar flex max-h-52 flex-col gap-0.5 overflow-y-auto">
            {items.map((item, idx) => {
              const selected = isSelected ? Boolean(isSelected(item)) : false;
              const name = item.name || defaultName;
              return (
                <div
                  key={`${item.url}-${idx}`}
                  className={`group flex items-center gap-1 rounded-lg pr-1 transition ${
                    selected
                      ? "bg-[#edff52]/10 light:!bg-[#718400]/[0.08]"
                      : "hover:bg-white/[0.06] light:hover:!bg-zinc-100"
                  }`}
                >
                  <button
                    type="button"
                    role="option"
                    aria-selected={selected}
                    onClick={() => {
                      onSelect?.(item);
                      if (closeOnSelect) setIsOpen(false);
                    }}
                    className="flex min-w-0 flex-1 items-center gap-2.5 px-2 py-1.5 text-left"
                  >
                    {type === "video" ? (
                      <video
                        src={item.url}
                        muted
                        playsInline
                        preload="metadata"
                        className="h-7 w-10 shrink-0 rounded bg-black object-cover"
                      />
                    ) : type === "audio" ? (
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded bg-[#edff52]/15 text-[#edff52] light:!bg-[#718400]/15 light:!text-[#718400]">
                        <FiMusic size={13} aria-hidden="true" />
                      </span>
                    ) : (
                      <img
                        src={item.url}
                        alt={name}
                        className="h-7 w-7 shrink-0 rounded bg-black/20 object-cover"
                      />
                    )}
                    <span
                      className={`min-w-0 flex-1 truncate text-xs font-medium ${
                        selected
                          ? "text-[#edff52] light:!text-[#718400]"
                          : "text-white/80 light:!text-zinc-800"
                      }`}
                      title={name}
                    >
                      {name}
                    </span>
                    {selected && (
                      <FiCheck
                        size={12}
                        className="shrink-0 text-[#edff52] light:!text-[#718400]"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                  {onDelete && (
                    <button
                      type="button"
                      title={deleteTitle}
                      aria-label={deleteTitle}
                      onClick={(e) => {
                        e.stopPropagation();
                        onDelete(item);
                      }}
                      className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-white/35 opacity-0 transition hover:bg-red-500/15 hover:text-red-400 group-hover:opacity-100 light:!text-zinc-400 light:hover:!text-red-600"
                    >
                      <FiTrash2 size={11} aria-hidden="true" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
