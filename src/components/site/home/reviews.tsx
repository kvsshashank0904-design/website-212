import Image from "next/image";
import { Star, ArrowUpRight } from "lucide-react";
import { getGoogleReviews } from "@/lib/google-reviews";
import { Reveal } from "../reveal";
import { buttonClass } from "@/components/ui";

function Stars({ n, className = "size-4" }: { n: number; className?: string }) {
  return (
    <span className="inline-flex gap-0.5" aria-label={`${n} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} className={`${className} ${i <= Math.round(n) ? "fill-saffron text-saffron" : "fill-sand text-sand"}`} />
      ))}
    </span>
  );
}

export async function Reviews({ placeId, reviewUrl, mapsUrl }: { placeId: string | null; reviewUrl: string | null; mapsUrl: string | null }) {
  const g = await getGoogleReviews(placeId);
  const writeUrl = placeId ? `https://search.google.com/local/writereview?placeid=${encodeURIComponent(placeId)}` : reviewUrl;
  const readUrl = g.status === "ok" ? g.mapsUrl ?? mapsUrl : mapsUrl;

  return (
    <section id="reviews" aria-labelledby="reviews-title" className="mx-auto max-w-7xl px-4 py-24 sm:px-6 lg:px-8">
      <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
        <Reveal>
          <p className="eyebrow">Guest reviews</p>
          <h2 id="reviews-title" className="display mt-3 text-5xl sm:text-6xl">
            What Dharwad <em className="text-terracotta">says</em>
          </h2>
          {g.status === "ok" && g.rating ? (
            <div className="mt-5 flex items-center gap-3">
              <span className="display text-5xl">{g.rating.toFixed(1)}</span>
              <div>
                <Stars n={g.rating} />
                <p className="mt-1 text-[13px] text-muted">{g.total?.toLocaleString("en-IN")} Google reviews</p>
              </div>
            </div>
          ) : null}
        </Reveal>
        <div className="flex flex-wrap gap-2">
          {writeUrl ? (
            <a href={writeUrl} target="_blank" rel="noopener noreferrer" className={buttonClass("primary", "lg")}>
              Rate us on Google <ArrowUpRight className="size-4" />
            </a>
          ) : null}
          {readUrl ? (
            <a href={readUrl} target="_blank" rel="noopener noreferrer" className={buttonClass("secondary", "lg")}>
              Read all reviews
            </a>
          ) : null}
        </div>
      </div>

      {g.status === "ok" && g.reviews.length > 0 ? (
        <>
          <div className="scrollbar-none -mx-4 mt-10 flex snap-x gap-4 overflow-x-auto px-4 pb-4 sm:-mx-6 sm:px-6 lg:mx-0 lg:grid lg:grid-cols-3 lg:overflow-visible lg:px-0">
            {g.reviews.slice(0, 6).map((r, i) => (
              <Reveal key={i} delay={i * 0.06} className="w-[85%] shrink-0 snap-start sm:w-[60%] lg:w-auto">
                <figure className="flex h-full flex-col rounded-[1.6rem] border border-line bg-paper p-6">
                  <Stars n={r.rating} />
                  <blockquote className="mt-4 line-clamp-6 flex-1 text-[15px] leading-relaxed text-ink-soft">&ldquo;{r.text}&rdquo;</blockquote>
                  <figcaption className="mt-5 flex items-center gap-3">
                    {r.photo ? <Image src={r.photo} alt="" width={36} height={36} className="size-9 rounded-full" unoptimized /> : <span className="grid size-9 place-items-center rounded-full bg-cream text-sm font-bold">{r.author.slice(0, 1)}</span>}
                    <span className="text-[13.5px]">
                      {r.authorUrl ? (
                        <a href={r.authorUrl} target="_blank" rel="noopener noreferrer" className="font-semibold hover:underline">
                          {r.author}
                        </a>
                      ) : (
                        <span className="font-semibold">{r.author}</span>
                      )}
                      <span className="block text-muted">{r.when}</span>
                    </span>
                  </figcaption>
                </figure>
              </Reveal>
            ))}
          </div>
          <p className="mt-3 text-[12px] text-muted">Reviews from Google. Shown as posted.</p>
        </>
      ) : (
        <Reveal className="mt-10">
          <div className="grid items-center gap-6 rounded-[2rem] border border-line bg-paper p-8 sm:grid-cols-[auto_1fr] sm:p-10">
            <div className="grid size-16 place-items-center rounded-2xl bg-saffron-soft">
              <Star className="size-8 fill-saffron text-saffron" />
            </div>
            <div>
              <p className="text-xl font-bold tracking-tight">Enjoyed your meal? Tell others on Google.</p>
              <p className="mt-1.5 max-w-2xl text-[15px] text-muted">
                Our reviews live on Google, where they&rsquo;re verified and can&rsquo;t be edited by us. If anything wasn&rsquo;t right, please call us first — we work for 100% satisfaction.
              </p>
            </div>
          </div>
        </Reveal>
      )}
    </section>
  );
}
