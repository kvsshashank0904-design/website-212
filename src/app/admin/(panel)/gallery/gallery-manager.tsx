"use client";

import { useState } from "react";
import { Upload, Pencil, EyeOff, Sparkles, Trash2 } from "lucide-react";
import { ActionButton, ActionForm, Dialog, FormField, SubmitButton } from "@/components/forms";
import { Badge, Button, Checkbox, Input, Select, cx } from "@/components/ui";
import { ImageInput } from "@/components/admin/image-input";
import { GALLERY_CATEGORY } from "@/lib/labels";
import { deleteGalleryAction, updateGalleryAction, uploadGalleryAction } from "./actions";

type Img = { id: string; caption: string | null; category: string; sortOrder: number; isPublished: boolean; isHero: boolean; url: string; size: string };

export function GalleryManager({ images }: { images: Img[] }) {
  const [filter, setFilter] = useState("");
  const [count, setCount] = useState(0);
  const shown = filter ? images.filter((i) => i.category === filter) : images;

  return (
    <>
      <ActionForm action={uploadGalleryAction} onSuccess={() => setCount(0)} className="mb-6 flex flex-wrap items-end gap-3 rounded-2xl border border-dashed border-sand bg-paper p-5">
        <label className="min-w-0 flex-1">
          <span className="mb-1.5 block text-[13px] font-semibold text-ink-soft">Add photos</span>
          <input
            type="file"
            name="files"
            multiple
            accept="image/jpeg,image/png,image/webp,image/avif"
            onChange={(e) => setCount(e.target.files?.length ?? 0)}
            className="block w-full text-[13px] file:mr-3 file:rounded-xl file:border-0 file:bg-ink file:px-4 file:py-2.5 file:text-[13px] file:font-semibold file:text-ivory"
          />
        </label>
        <FormField name="category" label="Category">
          <Select name="category" defaultValue="FOOD" className="w-44">
            {Object.entries(GALLERY_CATEGORY).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </Select>
        </FormField>
        <SubmitButton pendingText="Uploading…" disabled={count === 0}>
          <Upload className="size-4" /> Upload {count ? count : ""}
        </SubmitButton>
      </ActionForm>

      <div className="mb-4 flex flex-wrap gap-1.5">
        <button type="button" onClick={() => setFilter("")} className={cx("rounded-full px-3 py-1 text-[12.5px] font-semibold", !filter ? "bg-ink text-ivory" : "bg-paper ring-1 ring-line")}>
          All {images.length}
        </button>
        {Object.entries(GALLERY_CATEGORY).map(([k, v]) => {
          const n = images.filter((i) => i.category === k).length;
          return n ? (
            <button key={k} type="button" onClick={() => setFilter(k)} className={cx("rounded-full px-3 py-1 text-[12.5px] font-semibold", filter === k ? "bg-ink text-ivory" : "bg-paper ring-1 ring-line")}>
              {v} {n}
            </button>
          ) : null;
        })}
      </div>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4">
        {shown.map((g) => (
          <figure key={g.id} className={cx("overflow-hidden rounded-2xl border bg-paper", g.isPublished ? "border-line" : "border-dashed border-sand")}>
            <div className="relative aspect-[4/3] bg-cream">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={g.url} alt={g.caption ?? ""} className={cx("size-full object-cover", !g.isPublished && "opacity-50")} loading="lazy" />
              <div className="absolute left-2 top-2 flex gap-1">
                <Badge className="bg-paper/90">{GALLERY_CATEGORY[g.category]}</Badge>
                {g.isHero ? (
                  <Badge tone="amber">
                    <Sparkles className="size-3" /> Hero
                  </Badge>
                ) : null}
                {!g.isPublished ? (
                  <Badge tone="neutral">
                    <EyeOff className="size-3" /> Hidden
                  </Badge>
                ) : null}
              </div>
            </div>
            <figcaption className="flex items-center gap-2 px-3 py-2.5">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-medium">{g.caption || "No caption"}</span>
                <span className="text-[11.5px] text-muted">#{g.sortOrder} {g.size}</span>
              </span>
              <Dialog title="Edit photo" trigger={(open) => <Button size="sm" variant="ghost" onClick={open} aria-label="Edit"><Pencil className="size-3.5" /></Button>}>
                {(close) => (
                  <>
                    <ActionForm action={updateGalleryAction} onSuccess={close} className="grid gap-4">
                      <input type="hidden" name="id" value={g.id} />
                      <ImageInput current={g.url} label="Photo (choose a file to replace it)" allowRemove={false} />
                      <FormField name="caption" label="Caption / description">
                        <Input name="caption" defaultValue={g.caption ?? ""} />
                      </FormField>
                      <div className="grid grid-cols-2 gap-4">
                        <FormField name="category" label="Category">
                          <Select name="category" defaultValue={g.category}>
                            {Object.entries(GALLERY_CATEGORY).map(([k, v]) => (
                              <option key={k} value={k}>
                                {v}
                              </option>
                            ))}
                          </Select>
                        </FormField>
                        <FormField name="sortOrder" label="Order">
                          <Input name="sortOrder" type="number" min={0} defaultValue={g.sortOrder} />
                        </FormField>
                      </div>
                      <Checkbox name="isPublished" defaultChecked={g.isPublished} label="Show on website" />
                      <Checkbox name="isHero" defaultChecked={g.isHero} label="Use in home page hero" />
                      <SubmitButton>Save</SubmitButton>
                    </ActionForm>
                    <div className="mt-3 flex justify-end">
                      <ActionButton action={deleteGalleryAction} fields={{ id: g.id }} confirm="Delete this photo permanently?" variant="danger">
                        <Trash2 className="size-3.5" /> Delete photo
                      </ActionButton>
                    </div>
                  </>
                )}
              </Dialog>
            </figcaption>
          </figure>
        ))}
      </div>
    </>
  );
}
