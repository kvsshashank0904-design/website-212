"use client";

// Last-resort error screen (when even the layout fails, e.g. database down).
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en-IN">
      <body style={{ margin: 0, minHeight: "100vh", display: "grid", placeItems: "center", background: "#fbf7f0", color: "#2b2118", fontFamily: "system-ui, sans-serif", textAlign: "center", padding: 24 }}>
        <div style={{ maxWidth: 420 }}>
          <p style={{ fontSize: 42, margin: 0, fontFamily: "Georgia, serif" }}>BK&rsquo;s Kitchen</p>
          <p style={{ color: "#75685b", marginTop: 12 }}>We couldn&rsquo;t load the page right now. Please try again in a moment, or call 97381 18234.</p>
          <button onClick={reset} style={{ marginTop: 20, background: "#c0542a", color: "#fff", border: 0, borderRadius: 999, padding: "12px 24px", fontWeight: 600, cursor: "pointer" }}>
            Try again
          </button>
        </div>
      </body>
    </html>
  );
}
