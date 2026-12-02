"use client";

import { useEffect, useRef, useState } from "react";
import { ImagePlus, X } from "lucide-react";
import { useFieldError } from "@/components/forms";
import { cx } from "@/components/ui";

/** File picker with live preview. Server re-validates & optimises every upload. */
export function ImageInput({ name = "image", current, label = "Photo", allowRemove = true, aspect = "aspect-[4/3]" }: { name?: string; current?: string | null; label?: string; allowRemove?: boolean; aspect?: string }) {
  const [preview, setPreview] = useState<string | null>(current ?? null);
  const [removed, setRemoved] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const ref = useRef<HTMLInputElement>(null);
  const serverErr = useFieldError(name);

  useEffect(() => () => {
    if (preview?.startsWith("blob:")) URL.revokeObjectURL(preview);
  }, [preview]);

  return (
    <div>
      <span className="mb-1.5 block text-[13px] font-semibold text-ink-soft">{label}</span>
      <div className={cx("relative overflow-hidden rounded-2xl border border-dashed border-sand bg-cream/50", aspect)}>
        {preview && !removed ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={preview} alt="" className="size-full object-cover" />
        ) : (
          <button type="button" onClick={() => ref.current?.click()} className="grid size-full place-items-center text-muted hover:text-ink">
            <span className="flex flex-col items-center gap-1.5 text-[13px] font-semibold">
              <ImagePlus className="size-6" /> Choose a photo
            </span>
          </button>
        )}
        {preview && !removed ? (
          <div className="absolute right-2 top-2 flex gap-1.5">
            <button type="button" onClick={() => ref.current?.click()} className="rounded-full bg-paper/90 px-3 py-1 text-[12px] font-semibold shadow-soft hover:bg-paper">
              Replace
            </button>
            {allowRemove ? (
              <button
                type="button"
                onClick={() => {
                  setRemoved(true);
                  if (ref.current) ref.current.value = "";
                }}
                className="grid size-7 place-items-center rounded-full bg-paper/90 shadow-soft hover:bg-paper"
                aria-label="Remove photo"
              >
                <X className="size-3.5" />
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
      <input
        ref={ref}
        type="file"
        name={name}
        accept="image/jpeg,image/png,image/webp,image/avif"
        className="sr-only"
        onChange={(e) => {
          const file = e.target.files?.[0];
          setErr(null);
          if (!file) return;
          if (file.size > 8 * 1024 * 1024) {
            setErr("Image is larger than 8 MB.");
            e.target.value = "";
            return;
          }
          setRemoved(false);
          setPreview(URL.createObjectURL(file));
        }}
      />
      {removed && current ? <input type="hidden" name="removeImage" value="on" /> : null}
      {err || serverErr ? <p className="mt-1 text-[12.5px] font-medium text-danger">{err ?? serverErr}</p> : <p className="mt-1 text-[12px] text-muted">JPG, PNG or WebP up to 8 MB. Optimised automatically.</p>}
    </div>
  );
}
