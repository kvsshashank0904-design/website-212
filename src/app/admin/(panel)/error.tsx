"use client";

import { useEffect } from "react";
import { AlertTriangle, RotateCw } from "lucide-react";

export default function AdminError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  const db = /reach database|database server|P1001/i.test(error.message);
  return (
    <div className="mx-auto mt-16 max-w-lg rounded-2xl border border-line bg-paper p-8 text-center">
      <AlertTriangle className="mx-auto size-8 text-terracotta" />
      <h1 className="mt-4 text-xl font-bold">{db ? "Can't reach the database" : "Something went wrong"}</h1>
      <p className="mt-2 text-[14px] text-muted">
        {db ? "The database server isn't running. On this computer, start Docker Desktop, then run “npm run db:up” and try again." : "This page couldn't load. Try again; if it keeps happening, check the server logs."}
      </p>
      <button onClick={reset} className="mt-6 inline-flex h-10 items-center gap-2 rounded-xl bg-ink px-4 text-[14px] font-semibold text-ivory">
        <RotateCw className="size-4" /> Try again
      </button>
    </div>
  );
}
