import { CheckCircle2, CircleAlert, ExternalLink } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { getGoogleReviews } from "@/lib/google-reviews";
import { PageHeader, Panel, Note } from "@/components/admin/parts";
import { GoogleForm } from "./google-form";

export const metadata = { title: "Google reviews" };

export default async function ReviewsAdmin() {
  await requireAdmin();
  const s = await getSettings();
  const keySet = !!process.env.GOOGLE_PLACES_API_KEY;
  const g = await getGoogleReviews(s.googlePlaceId);

  return (
    <>
      <PageHeader title="Google reviews" description="Reviews are pulled live from Google and shown exactly as written. They can't be edited or added here — that keeps them trustworthy." />
      <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
        <div className="space-y-6">
          <Panel title="Integration status">
            <ul className="space-y-3 text-[14px]">
              <li className="flex gap-2.5">
                {keySet ? <CheckCircle2 className="size-5 shrink-0 text-leaf" /> : <CircleAlert className="size-5 shrink-0 text-[#8a5a12]" />}
                <span>
                  <b>API key</b> — {keySet ? "GOOGLE_PLACES_API_KEY is set on the server." : "not set. Add GOOGLE_PLACES_API_KEY to the server environment (see docs/SETUP.md)."}
                </span>
              </li>
              <li className="flex gap-2.5">
                {s.googlePlaceId ? <CheckCircle2 className="size-5 shrink-0 text-leaf" /> : <CircleAlert className="size-5 shrink-0 text-[#8a5a12]" />}
                <span>
                  <b>Place ID</b> — {s.googlePlaceId ? <code className="rounded bg-cream px-1.5">{s.googlePlaceId}</code> : "not set yet."}
                </span>
              </li>
              <li className="flex gap-2.5">
                {g.status === "ok" ? <CheckCircle2 className="size-5 shrink-0 text-leaf" /> : <CircleAlert className="size-5 shrink-0 text-[#8a5a12]" />}
                <span>
                  <b>Live reviews</b> — {g.status === "ok" ? `connected: ${g.rating ?? "—"}★ from ${g.total ?? 0} reviews, ${g.reviews.length} shown.` : g.status === "error" ? "Google returned an error. Check the key restrictions and the Place ID." : "the website shows a “Rate us on Google” card instead (no reviews are invented)."}
                </span>
              </li>
            </ul>
          </Panel>
          <Panel title="Google settings">
            <GoogleForm placeId={s.googlePlaceId ?? ""} reviewUrl={s.googleReviewUrl ?? ""} />
          </Panel>
          <Note>
            <b>Find your Place ID:</b> open{" "}
            <a className="font-semibold text-terracotta underline" href="https://developers.google.com/maps/documentation/places/web-service/place-id" target="_blank" rel="noopener noreferrer">
              Google&rsquo;s Place ID finder <ExternalLink className="inline size-3" />
            </a>
            , search “BK&rsquo;s Kitchen Dharwad”, and copy the ID (starts with “ChIJ…”). The review link from your thank-you card QR is already saved as the fallback.
          </Note>
        </div>
        <Panel title="Preview">
          {g.status === "ok" && g.reviews.length ? (
            <ul className="space-y-4">
              {g.reviews.map((r, i) => (
                <li key={i} className="rounded-xl bg-cream/40 p-4">
                  <p className="text-[13px] font-semibold">
                    {r.author} · {"★".repeat(Math.round(r.rating))} <span className="font-normal text-muted">{r.when}</span>
                  </p>
                  <p className="mt-1 text-[14px] text-ink-soft">{r.text}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="py-10 text-center text-[13.5px] text-muted">Live reviews will appear here once the key and Place ID are set.</p>
          )}
        </Panel>
      </div>
    </>
  );
}
