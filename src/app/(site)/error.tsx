"use client";

import Image from "next/image";
import { useEffect } from "react";
import { RotateCw } from "lucide-react";

// Shown instead of a crash if something fails while loading a page
// (for example the database is temporarily unreachable).
export default function SiteError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <section className="grid min-h-[80vh] place-items-center px-4 pt-24 text-center">
      <div className="max-w-md">
        <Image src="/brand/logo.webp" alt="BK's Kitchen" width={72} height={72} className="mx-auto" />
        <h1 className="display mt-6 text-5xl">The kitchen is a little busy</h1>
        <p className="mt-3 text-[15px] text-muted">We couldn&rsquo;t load this page right now. Please try again in a moment — or call us to order.</p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <button onClick={reset} className="inline-flex h-12 items-center gap-2 rounded-full bg-terracotta px-6 font-semibold text-white hover:bg-terracotta-deep">
            <RotateCw className="size-4" /> Try again
          </button>
          <a href="tel:+919738118234" className="inline-flex h-12 items-center rounded-full border border-line bg-paper px-6 font-semibold">
            Call 97381 18234
          </a>
        </div>
      </div>
    </section>
  );
}
