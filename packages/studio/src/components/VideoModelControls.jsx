"use client";

import { useId } from "react";
import { FiChevronDown } from "react-icons/fi";

import usePromptMenu from "./prompt/usePromptMenu.js";
import InfoTooltip from "./InfoTooltip.jsx";
import ModelParameterControls from "./ModelParameterControls.jsx";
import { PromptPopover } from "./prompt/PromptComposer.jsx";

const ADVANCED_KEYS = ["seed"];

export function VideoOptionControl({ label, field, open, onToggle, onSelect, copy, hint = "" }) {
  const controlId = useId();
  const menuId = `${controlId}-menu`;
  const { triggerRef, menuRef, onTriggerKeyDown, onMenuKeyDown, restoreFocus } = usePromptMenu({
    open, onOpen: onToggle, onClose: onToggle, selectionKey: field?.value,
  });
  if (!field) return null;
  const selected = field.options.find((option) => option.value === field.value);
  const optionLabel = (option) => {
    if (field.key === "speed") return copy.speeds?.[option.value] || option.label;
    if (field.key === "profile") return copy.profiles?.[option.value]?.label || option.label;
    return option.label;
  };
  const selectedLabel = selected ? optionLabel(selected) : field.label || label;
  if (field.options.length === 0 || (field.options.length === 1 && selected)) {
    if (field.key === "speed" || (field.options.length === 0 && !field.label)) return null;
    return (
      <div className="flex w-full min-w-0 flex-col gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="truncate text-xs font-medium text-white/65 light:!text-zinc-600">{label}</span>
          {hint && <InfoTooltip text={hint} label={label} />}
        </div>
        <span role="group" aria-label={`${label}: ${selectedLabel}`} className="flex py-2 w-full min-w-0 items-center rounded-lg border border-white/10 bg-[#111] px-3 text-sm text-white/80 light:!border-zinc-200 light:!bg-white light:!text-zinc-800">
          <span className="truncate">{selectedLabel}</span>
        </span>
      </div>
    );
  }
  return (
    <div className="relative flex w-full min-w-0 flex-col gap-2">
      <div className="flex items-center gap-1.5 min-w-0">
        <span className="truncate text-xs font-medium text-white/65 light:!text-zinc-600">{label}</span>
        {hint && <InfoTooltip text={hint} label={label} />}
      </div>
      <button
        type="button"
        ref={triggerRef}
        id={controlId}
        aria-controls={menuId}
        aria-label={`${label}: ${selectedLabel}`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={onToggle}
        onKeyDown={onTriggerKeyDown}
        className={`flex py-2 w-full min-w-0 items-center justify-between gap-3 rounded-lg border px-3 text-left text-sm outline-none transition ${open ? "border-[#edff52]/55 bg-[#edff52]/[0.06] text-white light:!border-[#718400]/45 light:!bg-[#718400]/[0.06] light:!text-zinc-900" : "border-white/10 bg-[#111] text-white hover:border-white/20 light:!border-zinc-200 light:!bg-white light:!text-zinc-900 light:hover:!border-zinc-300"}`}
      >
        <span className="min-w-0 truncate">{selectedLabel}</span>
        <FiChevronDown aria-hidden="true" className={`shrink-0 text-current/50 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <PromptPopover
          fitViewport
          solid
          positionClassName="absolute bottom-full right-0 z-50 mb-2"
          className="w-full !rounded-lg !p-1.5"
          style={{ maxHeight: "min(60vh, 360px)" }}
          onClick={(event) => event.stopPropagation()}
        >
          <div ref={menuRef} id={menuId} role="menu" aria-labelledby={controlId} onKeyDown={onMenuKeyDown} className="flex max-h-[min(58vh,340px)] flex-col gap-1 overflow-y-auto custom-scrollbar">
            {field.options.map((option) => {
              const isSelected = field.value === option.value;
              const description = field.key === "profile"
                ? copy.profiles?.[option.value]?.description || option.description
                : option.description;
              return (
                <button
                  key={option.value}
                  type="button"
                  role="menuitemradio"
                  aria-checked={isSelected}
                  disabled={option.disabled}
                  className={`flex min-h-9 w-full items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left text-xs transition disabled:cursor-not-allowed disabled:opacity-40 ${isSelected ? "bg-[#edff52]/10 text-[#edff52] light:!bg-[#718400]/[0.08] light:!text-[#718400]" : "text-white/75 hover:bg-white/[0.06] hover:text-white light:!text-zinc-700 light:hover:!bg-zinc-100 light:hover:!text-zinc-900"}`}
                  onClick={() => {
                    onSelect(option);
                    restoreFocus();
                  }}
                >
                  <span className="min-w-0">
                    <span className="block truncate">{optionLabel(option)}</span>
                    {(description || option.adjustmentDescription || option.disabled) && (
                      <span className="mt-0.5 block whitespace-normal text-[10px] leading-relaxed text-white/45 light:!text-zinc-500">
                        {description}
                        {option.adjustmentDescription && <span className="block text-[#edff52]/75 light:!text-[#718400]">{option.adjustmentDescription}</span>}
                        {option.disabled && <span className="block">{copy.incompatibleShort}</span>}
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </PromptPopover>
      )}
    </div>
  );
}

export function VideoSettingsControl({
  profile, qualities, quality, onProfileChange, onQualityChange,
  inputs, values, onChange, openProfile, onToggleProfile, openQuality, onToggleQuality, copy,
}) {
  const qualityField = {
    key: "quality",
    value: quality,
    options: qualities.map((value) => ({ value, label: String(value) })),
  };
  return (
    <>
      {profile?.options.length > 1 && (
        <VideoOptionControl
          label={copy.provider}
          field={profile}
          open={openProfile}
          onToggle={onToggleProfile}
          onSelect={(option) => onProfileChange(option.value)}
          copy={copy}
        />
      )}
      {qualities.length > 0 && (
        <VideoOptionControl
          label={copy.quality}
          field={qualityField}
          open={openQuality}
          onToggle={onToggleQuality}
          onSelect={(option) => onQualityChange(option.value)}
          copy={copy}
        />
      )}
      {inputs.length > 0 && (
        <ModelParameterControls
          inline
          inputs={inputs}
          values={values}
          onChange={onChange}
          advancedKeys={ADVANCED_KEYS}
          advancedLabel={copy.advanced}
        />
      )}
    </>
  );
}
