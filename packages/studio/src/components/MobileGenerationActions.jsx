"use client";

import { useState } from "react";
import toast from "react-hot-toast";
import {
  FiArrowRight,
  FiCheck,
  FiClock,
  FiCopy,
  FiDownload,
  FiImage,
  FiMoreHorizontal,
  FiRefreshCw,
  FiTrash2,
} from "react-icons/fi";

async function getClipboardPngBlob(url) {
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
    if (!context) {
      throw new Error("Could not create an image clipboard canvas.");
    }

    context.drawImage(image, 0, 0);
    return await new Promise((resolve, reject) => {
      canvas.toBlob(
        (blob) =>
          blob
            ? resolve(blob)
            : reject(new Error("Could not convert the image to PNG.")),
        "image/png",
      );
    });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

async function copyPrompt(prompt) {
  if (!prompt) return;
  await navigator.clipboard.writeText(prompt);
}

async function copyImage(url) {
  if (!url) return;
  if (
    !window.isSecureContext ||
    !navigator.clipboard?.write ||
    typeof window.ClipboardItem === "undefined"
  ) {
    throw new Error("Image clipboard access requires HTTPS or localhost.");
  }

  await navigator.clipboard.write([
    new window.ClipboardItem({
      "image/png": getClipboardPngBlob(url),
    }),
  ]);
}

export function CopyContentIcon({ kind, size = 19 }) {
  const isText = kind === "text";

  if (!isText) {
    return <FiImage size={size} aria-hidden="true" />;
  }

  return <FiCopy size={size} aria-hidden="true" />;
}

function CopiedIcon({ size = 15 }) {
  return <FiCheck size={size} aria-hidden="true" />;
}

export function GenerationCopyButtons({
  prompt,
  imageUrl,
  onCopyError,
}) {
  const [copiedKind, setCopiedKind] = useState(null);

  const runCopy = async (event, kind) => {
    event.stopPropagation();

    try {
      if (kind === "text") {
        await copyPrompt(prompt);
      } else {
        await copyImage(imageUrl);
      }

      setCopiedKind(kind);
      window.setTimeout(() => {
        setCopiedKind((current) => (current === kind ? null : current));
      }, 1600);
    } catch (error) {
      const contentLabel = kind === "text" ? "the prompt" : "the image";
      console.error(`Failed to copy ${contentLabel}:`, error);
      const msg =
        kind === "text"
          ? "Could not copy the prompt to the clipboard."
          : "Could not copy the image. Image copy requires HTTPS or localhost.";
      if (onCopyError) onCopyError(msg);
      else toast.error(msg);
    }
  };

  return (
    <>
      {prompt && (
        <button
          type="button"
          title={copiedKind === "text" ? "Prompt copied" : "Copy prompt"}
          aria-label={copiedKind === "text" ? "Prompt copied" : "Copy prompt"}
          onClick={(event) => runCopy(event, "text")}
          className={`flex h-8 w-8 items-center justify-center rounded-full border border-white/10 bg-black/60 backdrop-blur-md transition-all hover:bg-[#22d3ee] hover:text-black ${
            copiedKind === "text" ? "text-[#22d3ee]" : "text-white"
          }`}
        >
          {copiedKind === "text" ? (
            <CopiedIcon />
          ) : (
            <CopyContentIcon kind="text" size={17} />
          )}
        </button>
      )}
      {imageUrl && (
        <button
          type="button"
          title={copiedKind === "image" ? "Image copied" : "Copy image"}
          aria-label={copiedKind === "image" ? "Image copied" : "Copy image"}
          onClick={(event) => runCopy(event, "image")}
          className={`flex h-8 w-8 items-center justify-center rounded-full border border-white/10 bg-black/60 backdrop-blur-md transition-all hover:bg-[#22d3ee] hover:text-black ${
            copiedKind === "image" ? "text-[#22d3ee]" : "text-white"
          }`}
        >
          {copiedKind === "image" ? (
            <CopiedIcon />
          ) : (
            <CopyContentIcon kind="image" size={17} />
          )}
        </button>
      )}
    </>
  );
}

function ActionIcon({ kind }) {
  if (kind === "text") return <CopyContentIcon kind="text" />;
  if (kind === "image") return <CopyContentIcon kind="image" />;
  if (kind === "download") return <FiDownload size={17} aria-hidden="true" />;
  if (kind === "delete") return <FiTrash2 size={17} aria-hidden="true" />;
  if (kind === "extend") return <FiArrowRight size={17} aria-hidden="true" />;
  if (kind === "remix") return <FiRefreshCw size={17} aria-hidden="true" />;
  if (kind === "copy") return <FiCopy size={17} aria-hidden="true" />;
  return <FiClock size={17} aria-hidden="true" />;
}

export default function MobileGenerationActions({
  actions = [],
  prompt,
  imageUrl,
  onCopyError,
}) {
  const [open, setOpen] = useState(false);
  const copyActions = [
    prompt
      ? {
          kind: "text",
          label: "Copy prompt",
          onSelect: async () => {
            try {
              await copyPrompt(prompt);
            } catch (error) {
              console.error("Failed to copy the prompt:", error);
              const msg = "Could not copy the prompt to the clipboard.";
              if (onCopyError) onCopyError(msg);
              else toast.error(msg);
            }
          },
        }
      : null,
    imageUrl
      ? {
          kind: "image",
          label: "Copy image",
          onSelect: async () => {
            try {
              await copyImage(imageUrl);
            } catch (error) {
              console.error("Failed to copy the image:", error);
              const msg = "Could not copy the image. Image copy requires HTTPS or localhost.";
              if (onCopyError) onCopyError(msg);
              else toast.error(msg);
            }
          },
        }
      : null,
  ];
  const availableActions = [...copyActions, ...actions].filter(Boolean);

  if (availableActions.length === 0) return null;

  const stopCardClick = (event) => {
    event.stopPropagation();
  };

  const runAction = (event, action) => {
    event.stopPropagation();
    setOpen(false);
    action.onSelect?.();
  };

  return (
    <div className="absolute right-2 top-2 z-40 md:hidden" onClick={stopCardClick}>
      {open && (
        <button
          type="button"
          aria-label="Close actions"
          className="fixed inset-0 z-40 cursor-default bg-transparent"
          onClick={(event) => {
            event.stopPropagation();
            setOpen(false);
          }}
        />
      )}

      <button
        type="button"
        aria-label="Generation actions"
        aria-expanded={open}
        onClick={(event) => {
          event.stopPropagation();
          setOpen((current) => !current);
        }}
        className="relative z-50 flex h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-black/70 text-white shadow-lg backdrop-blur-md active:scale-95"
      >
        <FiMoreHorizontal size={20} aria-hidden="true" />
      </button>

      {open && (
        <div className="absolute right-0 top-12 z-50 min-w-[178px] overflow-hidden rounded-xl border border-white/15 bg-[#151515]/95 p-1.5 shadow-2xl backdrop-blur-xl">
          {availableActions.map((action) => (
            <button
              key={`${action.kind}-${action.label}`}
              type="button"
              onClick={(event) => runAction(event, action)}
              className={`flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left text-sm font-semibold transition-colors ${
                action.danger
                  ? "text-red-400 hover:bg-red-500/15 active:bg-red-500/20"
                  : "text-white hover:bg-white/10 active:bg-white/15"
              }`}
            >
              <span className="flex h-6 w-6 items-center justify-center">
                <ActionIcon kind={action.kind} />
              </span>
              <span>{action.label}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
