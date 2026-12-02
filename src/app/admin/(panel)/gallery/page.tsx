import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { PageHeader, Note } from "@/components/admin/parts";
import { GalleryManager } from "./gallery-manager";

export const metadata = { title: "Gallery & photos" };

export default async function GalleryAdmin() {
  await requireAdmin();
  const [images, mediaCount] = await Promise.all([
    db.galleryImage.findMany({ orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }], include: { media: { select: { url: true, thumbUrl: true, width: true, height: true, bytes: true } } } }),
    db.mediaAsset.count(),
  ]);
  return (
    <>
      <PageHeader title="Gallery & photos" description={`Upload, replace, caption and hide website photos. ${mediaCount} images stored in total (dish, staff and category photos are managed in their own sections).`} />
      <div className="mb-5">
        <Note>
          The first three published <b>Food</b> photos (by order) — or the ones marked <b>Hero</b> — appear in the home page hero. Interior and outside photos are used in the story, mess &amp; PG sections. Every upload is checked, resized and converted to WebP automatically.
        </Note>
      </div>
      <GalleryManager
        images={images.map((g) => ({
          id: g.id,
          caption: g.caption,
          category: g.category,
          sortOrder: g.sortOrder,
          isPublished: g.isPublished,
          isHero: g.isHero,
          url: g.media.thumbUrl ?? g.media.url,
          size: g.media.width && g.media.height ? `${g.media.width}×${g.media.height}` : "",
        }))}
      />
    </>
  );
}
