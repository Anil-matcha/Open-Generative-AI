"use client";

import { Children, useRef, useState } from "react";
import { FiChevronDown } from "react-icons/fi";
import usePromptMenu from "./prompt/usePromptMenu.js";
import InfoTooltip from "./InfoTooltip.jsx";

import {
  PROMPT_CONTROL_LABEL_CLASS,
  PromptChevronIcon,
  PromptMenuItem,
  PromptPopover,
  PromptPopoverHeader,
  promptControlClassName,
} from "./prompt/PromptComposer.jsx";

const FIELD_CLASS =
  "w-full rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2 text-xs text-white outline-none transition-colors focus:border-[#22d3ee]/50 light:!border-zinc-200 light:!bg-white light:!text-zinc-900";
const INLINE_FIELD_CLASS =
  "py-2 w-full rounded-lg border border-white/10 bg-[#111] px-3 text-sm text-white outline-none transition-colors focus:border-[#edff52]/60 light:!border-zinc-200 light:!bg-white light:!text-zinc-900";

function createEmptyValue(schema = {}) {
  if (schema.default !== undefined) return schema.default;
  if (schema.type === "boolean") return false;
  if (schema.type === "array") return [];
  if (schema.type === "object") {
    return Object.fromEntries(
      Object.entries(schema.properties || {}).map(([key, property]) => [
        key,
        createEmptyValue(property),
      ]),
    );
  }
  if (["number", "integer", "int"].includes(schema.type)) return 0;
  return "";
}

function FieldLabel({ schema, inputKey, inline = false }) {
  const title = schema.title || inputKey.replaceAll("_", " ");
  return (
    <div className="flex min-w-0 items-center gap-1.5">
      <div className={`min-w-0 truncate text-xs ${inline ? "font-medium text-white/65 light:!text-zinc-600" : "font-semibold text-white/75"}`}>
        {title}
      </div>
      {schema.description && <InfoTooltip text={schema.description} label={title} />}
    </div>
  );
}

function ScalarInput({ schema, value, onChange, label, inline = false }) {
  if (schema.enum) {
    return <EnumInput schema={schema} value={value} onChange={onChange} label={label} inline={inline} />;
  }

  if (schema.type === "boolean") {
    return (
      <button
        type="button"
        role="switch"
        aria-label={label}
        aria-checked={!!value}
        onClick={() => onChange(!value)}
        className={`relative h-6 w-11 shrink-0 rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#edff52]/70 ${
          value
            ? "border-[#edff52] bg-[#edff52]"
            : "border-white/30 bg-white/20 hover:bg-white/25 light:!border-zinc-400 light:!bg-zinc-300"
        }`}
      >
        <span
          className={`absolute left-0.5 top-0.5 h-4 w-4 rounded-full border transition-transform ${
            value
              ? "translate-x-5 border-zinc-900 bg-zinc-900 shadow-sm"
              : "translate-x-0 border-white/70 bg-white light:!border-zinc-500"
          }`}
        />
      </button>
    );
  }

  const numeric = ["number", "integer", "int"].includes(schema.type);
  return (
    <input
      className={inline ? INLINE_FIELD_CLASS : FIELD_CLASS}
      aria-label={label}
      type={numeric ? "number" : "text"}
      value={value ?? ""}
      min={schema.minValue ?? schema.minimum}
      max={schema.maxValue ?? schema.maximum}
      step={schema.step || (schema.type === "number" ? "any" : 1)}
      placeholder={schema.examples?.[0] && typeof schema.examples[0] !== "object"
        ? String(schema.examples[0])
        : undefined}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}

function EnumInput({ schema, value, onChange, label, inline = false }) {
  const [open, setOpen] = useState(false);
  const menu = usePromptMenu({
    open,
    onOpen: () => setOpen(true),
    onClose: () => setOpen(false),
    selectionKey: value,
  });
  const selectedLabel = schema.optionLabels?.[value] || (value === "" ? schema.emptyLabel : String(value));
  return (
    <div className="relative">
      <button
        type="button"
        ref={menu.triggerRef}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        onKeyDown={menu.onTriggerKeyDown}
        className={`${inline ? INLINE_FIELD_CLASS : FIELD_CLASS} flex items-center justify-between gap-3 text-left ${open ? "light:!border-[#718400]/50" : ""}`}
      >
        <span className="min-w-0 truncate">{selectedLabel || "Choose an option"}</span>
        <FiChevronDown aria-hidden="true" className={`shrink-0 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <PromptPopover fitViewport solid positionClassName={inline ? "absolute bottom-full right-0 z-50 mb-2" : undefined} className={`${inline ? "w-full !rounded-lg !p-1.5" : "w-[min(300px,calc(100vw-2rem))]"} max-h-56`} onClick={(event) => event.stopPropagation()}>
          <div ref={menu.menuRef} role="menu" aria-label={label} onKeyDown={menu.onMenuKeyDown} className="flex max-h-48 flex-col gap-1 overflow-y-auto custom-scrollbar">
            {schema.emptyLabel && schema.default === undefined && (
              <PromptMenuItem selected={value === ""} className={`${inline ? "!min-h-9 !rounded-lg !px-2.5 !py-2 !font-medium !text-white/75 hover:!bg-white/[0.06] hover:!text-white aria-checked:!bg-[#edff52]/10 aria-checked:!text-[#edff52]" : ""} light:hover:!bg-zinc-100 light:hover:!text-zinc-900 light:aria-checked:!bg-[#718400]/[0.08] light:aria-checked:!text-[#718400]`} onClick={() => { onChange(""); setOpen(false); menu.restoreFocus(); }}>{schema.emptyLabel}</PromptMenuItem>
            )}
            {schema.enum.map((option) => (
              <PromptMenuItem key={String(option)} selected={String(value) === String(option)} className={`${inline ? "!min-h-9 !rounded-lg !px-2.5 !py-2 !font-medium !text-white/75 hover:!bg-white/[0.06] hover:!text-white aria-checked:!bg-[#edff52]/10 aria-checked:!text-[#edff52]" : ""} light:hover:!bg-zinc-100 light:hover:!text-zinc-900 light:aria-checked:!bg-[#718400]/[0.08] light:aria-checked:!text-[#718400]`} onClick={() => { onChange(option); setOpen(false); menu.restoreFocus(); }}>
                {schema.optionLabels?.[option] || String(option)}
              </PromptMenuItem>
            ))}
          </div>
        </PromptPopover>
      )}
    </div>
  );
}

function ArrayInput({ schema, value, onChange, label, inline = false }) {
  const items = Array.isArray(value) ? value : [];
  const itemSchema = schema.items || { type: "string" };
  const maxItems = schema.maxItems ?? schema.max_items ?? Infinity;

  const updateItem = (index, nextValue) => {
    onChange(items.map((item, itemIndex) => (itemIndex === index ? nextValue : item)));
  };

  const removeItem = (index) => {
    onChange(items.filter((_, itemIndex) => itemIndex !== index));
  };

  return (
    <div className="flex flex-col gap-2">
      {items.map((item, index) => (
        <div
          key={index}
          className="rounded-lg border border-white/[0.07] bg-black/20 p-2.5"
        >
          {itemSchema.type === "object" ? (
            <div className="flex flex-col gap-2">
              {Object.entries(itemSchema.properties || {}).map(([key, property]) => {
                const propTitle = property.title || key.replaceAll("_", " ");
                return (
                <label key={key} className="flex flex-col gap-1">
                  <span className="flex items-center gap-1.5 text-[10px] font-semibold text-white/45 light:!text-zinc-500">
                    <span className="truncate">{propTitle}</span>
                    {property.description && <InfoTooltip text={property.description} label={propTitle} />}
                  </span>
                  {property.type === "array" ? (
                    <ArrayInput
                      schema={property}
                      label={propTitle}
                      value={item?.[key] ?? createEmptyValue(property)}
                      inline={inline}
                      onChange={(nextValue) =>
                        updateItem(index, { ...item, [key]: nextValue })
                      }
                    />
                  ) : (
                    <ScalarInput
                      schema={property}
                      label={propTitle}
                      value={item?.[key] ?? createEmptyValue(property)}
                      inline={inline}
                      onChange={(nextValue) =>
                        updateItem(index, { ...item, [key]: nextValue })
                      }
                    />
                  )}
                </label>
                );
              })}
            </div>
          ) : (
            <ScalarInput
              schema={itemSchema}
              label={`${label} ${index + 1}`}
              value={item}
              inline={inline}
              onChange={(nextValue) => updateItem(index, nextValue)}
            />
          )}
          <button
            type="button"
            onClick={() => removeItem(index)}
            aria-label={`Remove ${label} ${index + 1}`}
            className="mt-2 text-[10px] font-semibold text-red-300/70 hover:text-red-300"
          >
            Remove
          </button>
        </div>
      ))}
      {items.length < maxItems && (
        <button
          type="button"
          onClick={() => onChange([...items, createEmptyValue(itemSchema)])}
          aria-label={`Add ${label}`}
          className="rounded-lg border border-dashed border-white/10 px-3 py-2 text-xs font-semibold text-white/45 hover:border-[#22d3ee]/30 hover:text-[#22d3ee]"
        >
          + Add
        </button>
      )}
    </div>
  );
}

export default function ModelParameterControls({
  inputs,
  values,
  onChange,
  open,
  onToggle,
  children,
  label = <span className="text-[10px] font-black text-primary/80">PARAMS</span>,
  title = "Model parameters",
  summary = inputs.length,
  fitViewport = false,
  solid = false,
  inline = false,
  advancedKeys = [],
  advancedLabel = "Advanced",
  advancedChildren,
}) {
  const triggerRef = useRef(null);
  const extraControls = Children.toArray(children);
  const extraAdvancedControls = Children.toArray(advancedChildren);
  if (inputs.length === 0 && extraControls.length === 0 && extraAdvancedControls.length === 0) return null;
  const advancedKeySet = new Set(advancedKeys);
  const primaryInputs = [];
  const advancedInputs = [];
  for (const input of inputs) {
    (advancedKeySet.has(input.key) ? advancedInputs : primaryInputs).push(input);
  }
  const renderInput = ({ key, schema }) => {
    const inputLabel = schema.title || key.replaceAll("_", " ");
    const fieldLabel = <FieldLabel schema={schema} inputKey={key} inline={inline} />;
    const control = schema.type === "array" ? (
      <ArrayInput
        schema={schema}
        label={inputLabel}
        value={values[key]}
        inline={inline}
        onChange={(nextValue) => onChange(key, nextValue)}
      />
    ) : (
      <ScalarInput
        schema={schema}
        label={inputLabel}
        value={values[key]}
        inline={inline}
        onChange={(nextValue) => onChange(key, nextValue)}
      />
    );

    return (
      <div key={key} className="flex flex-col gap-2">
        {inline ? (
          schema.type === "boolean" ? (
            <div className="flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-[#0d0d0e] px-3 py-2.5 light:!border-zinc-200 light:!bg-zinc-50">
              <div className="min-w-0 flex-1">{fieldLabel}</div>
              {control}
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {fieldLabel}
              {control}
            </div>
          )
        ) : (
          <div className={schema.type === "boolean" ? "flex items-center justify-between gap-4" : "flex flex-col gap-2"}>
            {fieldLabel}
            {control}
          </div>
        )}
      </div>
    );
  };

  if (inline) {
    return (
      <>
        {extraControls}
        {primaryInputs.map(renderInput)}
        {(advancedInputs.length > 0 || extraAdvancedControls.length > 0) && (
          <details className="col-span-full rounded-lg border border-white/10 bg-[#111112] px-3 py-2.5 light:!border-zinc-200 light:!bg-white">
            <summary className="cursor-pointer text-xs font-medium text-white/65 focus-visible:outline focus-visible:outline-1 focus-visible:outline-[#edff52]/60 light:!text-zinc-700">
              {advancedLabel}
            </summary>
            <div className="mt-3 flex flex-col gap-3">
              {advancedInputs.map(renderInput)}
              {extraAdvancedControls}
            </div>
          </details>
        )}
      </>
    );
  }

  return (
    <div
      className="relative"
      onKeyDown={(event) => {
        if (!open || event.key !== "Escape") return;
        event.preventDefault();
        event.stopPropagation();
        onToggle(event);
        triggerRef.current?.focus();
      }}
    >
      <button
        type="button"
        ref={triggerRef}
        aria-expanded={open}
        onClick={onToggle}
        className={promptControlClassName({ active: open })}
      >
        <span className={PROMPT_CONTROL_LABEL_CLASS}>{label}</span>
        {summary !== "" && <span className={PROMPT_CONTROL_LABEL_CLASS}>{summary}</span>}
        <PromptChevronIcon />
      </button>
      {open && (
        <PromptPopover
          fitViewport={fitViewport}
          solid={solid}
          onClick={(event) => event.stopPropagation()}
          className="w-[min(420px,calc(100vw-2rem))] max-h-[60vh]"
        >
          <PromptPopoverHeader>{title}</PromptPopoverHeader>
          <div className="flex flex-col gap-4">
            {extraControls}
            {primaryInputs.map(renderInput)}
            {(advancedInputs.length > 0 || extraAdvancedControls.length > 0) && (
              <details className="border-t border-white/[0.07] pt-2">
                <summary className="cursor-pointer py-2 text-xs font-semibold text-white/60 focus-visible:outline focus-visible:outline-1 focus-visible:outline-primary">
                  {advancedLabel}
                </summary>
                <div className="flex flex-col gap-4 pt-2">
                  {advancedInputs.map(renderInput)}
                  {extraAdvancedControls}
                </div>
              </details>
            )}
          </div>
        </PromptPopover>
      )}
    </div>
  );
}
