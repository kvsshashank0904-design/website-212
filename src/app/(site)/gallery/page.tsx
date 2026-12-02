import type { Metadata } from "next";
import { getGallery } from "@/lib/public-data";
import { GalleryGrid } from "./gallery-grid";

export const metadata: Metadata = { title: "Gallery", description: "Food, rooms and the people of BK's Kitchen and BK's Hotel, Dharwad." };

export default async function GalleryPage() {
  const items = await getGallery();
  return (
    <section className="mx-auto max-w-7xl px-4 pb-16 pt-28 sm:px-6 sm:pt-36 lg:px-8">
      <p className="eyebrow">Gallery</p>
      <h1 className="display mt-3 text-6xl sm:text-8xl">
        Plates, places <em className="text-terracotta">&amp; people</em>
      </h1>
      <GalleryGrid
        items={items.map((i) => ({ id: i.id, caption: i.caption, category: i.category, url: i.media.url, thumb: i.media.thumbUrl ?? i.media.url, w: i.media.width ?? 4, h: i.media.height ?? 3 }))}
      />
    </section>
  );
}
