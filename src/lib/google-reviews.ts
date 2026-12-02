import "server-only";

// Google Places API (New) — Place Details with reviews.
// Requires GOOGLE_PLACES_API_KEY (server-side only) and a Place ID saved in Settings.
// Results are cached in memory for 6 hours to keep API usage (and cost) low.
// Reviews are shown exactly as Google returns them, with attribution — never edited or invented.

export type GoogleReview = {
  author: string;
  authorUrl: string | null;
  photo: string | null;
  rating: number;
  text: string;
  when: string;
};
export type GoogleReviewsResult =
  | { status: "ok"; rating: number | null; total: number | null; mapsUrl: string | null; reviews: GoogleReview[] }
  | { status: "not-configured" | "error" };

const TTL = 6 * 60 * 60 * 1000;
const cache = new Map<string, { at: number; data: GoogleReviewsResult }>();

export async function getGoogleReviews(placeId: string | null | undefined): Promise<GoogleReviewsResult> {
  const key = process.env.GOOGLE_PLACES_API_KEY;
  if (!key || !placeId) return { status: "not-configured" };
  const hit = cache.get(placeId);
  if (hit && Date.now() - hit.at < TTL) return hit.data;

  try {
    const r = await fetch(`https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}`, {
      headers: {
        "X-Goog-Api-Key": key,
        "X-Goog-FieldMask": "rating,userRatingCount,reviews,googleMapsUri",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(6000),
    });
    if (!r.ok) throw new Error(`Places API ${r.status}`);
    const j = (await r.json()) as {
      rating?: number;
      userRatingCount?: number;
      googleMapsUri?: string;
      reviews?: {
        rating?: number;
        text?: { text?: string };
        originalText?: { text?: string };
        relativePublishTimeDescription?: string;
        authorAttribution?: { displayName?: string; uri?: string; photoUri?: string };
      }[];
    };
    const data: GoogleReviewsResult = {
      status: "ok",
      rating: j.rating ?? null,
      total: j.userRatingCount ?? null,
      mapsUrl: j.googleMapsUri ?? null,
      reviews: (j.reviews ?? [])
        .filter((x) => (x.text?.text || x.originalText?.text)?.trim())
        .map((x) => ({
          author: x.authorAttribution?.displayName ?? "Google user",
          authorUrl: x.authorAttribution?.uri ?? null,
          photo: x.authorAttribution?.photoUri ?? null,
          rating: x.rating ?? 0,
          text: (x.text?.text || x.originalText?.text || "").trim(),
          when: x.relativePublishTimeDescription ?? "",
        })),
    };
    cache.set(placeId, { at: Date.now(), data });
    return data;
  } catch (e) {
    console.error("[google-reviews]", e instanceof Error ? e.message : e);
    const data: GoogleReviewsResult = { status: "error" };
    cache.set(placeId, { at: Date.now() - TTL + 10 * 60 * 1000, data }); // retry in 10 min
    return data;
  }
}
