"use client";

import { useId, useRef, useState } from "react";
import { FiInfo } from "react-icons/fi";

export default function InfoTooltip({ text, label }) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState({ top: 0, left: 0, below: false, width: 264 });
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
