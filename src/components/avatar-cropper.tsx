"use client";

import { useEffect, useRef, useState } from "react";

const VIEW = 240; // on-screen circle, px
const OUT = 512; // saved image, px

// Scale at which the whole image fits inside the circle (its diagonal equals
// the diameter) -- a wide logo's corners would otherwise be cut off.
function insideCircle(image: HTMLImageElement): number {
  return VIEW / Math.hypot(image.naturalWidth, image.naturalHeight);
}

export type AvatarCropperLabels = {
  title: string;
  hint: string;
  zoom: string;
  save: string;
  cancel: string;
};

// Fits a picked logo/photo into the round avatar before upload. Starts at
// "whole image visible" (logos usually need that, a photo can be zoomed in),
// drag to reposition, slider to resize. Output is a square image (the round
// crop is just CSS on the site) on a white background, so transparent logos
// and the empty space around a fitted logo stay white.
export function AvatarCropper({
  src,
  isPng,
  labels,
  onCancel,
  onDone,
}: {
  src: string;
  isPng: boolean;
  labels: AvatarCropperLabels;
  onCancel: () => void;
  onDone: (file: File, previewUrl: string) => void;
}) {
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const drag = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);

  useEffect(() => {
    const image = new Image();
    image.onload = () => {
      setImg(image);
      setScale(insideCircle(image));
      setOffset({ x: 0, y: 0 });
    };
    image.src = src;
  }, [src]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onCancel();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCancel]);

  const fit = img ? Math.min(VIEW / img.naturalWidth, VIEW / img.naturalHeight) : 1;
  const cover = img ? Math.max(VIEW / img.naturalWidth, VIEW / img.naturalHeight) : 1;
  const minScale = Math.min(fit, img ? insideCircle(img) : fit) * 0.6;
  const maxScale = cover * 3;

  function save() {
    if (!img) return;
    const canvas = document.createElement("canvas");
    canvas.width = OUT;
    canvas.height = OUT;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, OUT, OUT);
    const r = OUT / VIEW;
    const w = img.naturalWidth * scale * r;
    const h = img.naturalHeight * scale * r;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, OUT / 2 + offset.x * r - w / 2, OUT / 2 + offset.y * r - h / 2, w, h);
    const type = isPng ? "image/png" : "image/jpeg";
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const file = new File([blob], isPng ? "avatar.png" : "avatar.jpg", { type });
        onDone(file, URL.createObjectURL(blob));
      },
      type,
      0.92,
    );
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="avatar-cropper-title"
      className="fixed inset-0 z-[3000] flex items-center justify-center bg-black/50 p-4"
    >
      <div className="flex w-full max-w-[340px] flex-col items-center gap-4 rounded-2xl bg-white p-5 shadow-floating-card">
        <h2 id="avatar-cropper-title" className="m-0 text-lg font-semibold text-ink">
          {labels.title}
        </h2>
        <div
          className="relative cursor-grab touch-none overflow-hidden rounded-full bg-white ring-1 ring-line active:cursor-grabbing"
          style={{ width: VIEW, height: VIEW }}
          onPointerDown={(e) => {
            (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
            drag.current = { x: e.clientX, y: e.clientY, ox: offset.x, oy: offset.y };
          }}
          onPointerMove={(e) => {
            if (!drag.current) return;
            setOffset({ x: drag.current.ox + e.clientX - drag.current.x, y: drag.current.oy + e.clientY - drag.current.y });
          }}
          onPointerUp={() => (drag.current = null)}
          onPointerCancel={() => (drag.current = null)}
        >
          {img && (
            // eslint-disable-next-line @next/next/no-img-element -- local blob preview
            <img
              src={src}
              alt=""
              draggable={false}
              className="pointer-events-none absolute left-1/2 top-1/2 max-w-none select-none"
              style={{
                width: img.naturalWidth * scale,
                height: img.naturalHeight * scale,
                transform: `translate(calc(-50% + ${offset.x}px), calc(-50% + ${offset.y}px))`,
              }}
            />
          )}
        </div>
        <p className="m-0 text-center text-[13px] text-muted">{labels.hint}</p>
        <label className="flex w-full items-center gap-3 text-sm text-muted">
          {labels.zoom}
          <input
            id="avatar-cropper-zoom"
            type="range"
            min={minScale}
            max={maxScale}
            step={(maxScale - minScale) / 200}
            value={scale}
            onChange={(e) => setScale(Number(e.target.value))}
            className="flex-1 accent-action"
          />
        </label>
        <div className="flex w-full gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="flex-1 rounded-[10px] border border-line-strong px-4 py-2.5 text-sm font-semibold text-ink"
          >
            {labels.cancel}
          </button>
          <button
            type="button"
            onClick={save}
            disabled={!img}
            className="flex-1 rounded-[10px] bg-action px-4 py-2.5 text-sm font-semibold text-white hover:bg-action-hover disabled:opacity-60"
          >
            {labels.save}
          </button>
        </div>
      </div>
    </div>
  );
}
