"use client";

import "./globals.css";

/** Last resort when the root layout itself fails. Renders its own document, so it carries the dark theme itself. */
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="en" className="dark h-full antialiased">
      <body className="flex min-h-full items-center justify-center bg-background p-4 font-sans text-foreground">
        <title>Beckora is unavailable</title>
        <div className="max-w-md text-center">
          <h1 className="text-2xl font-semibold tracking-tight">Beckora is unavailable</h1>
          <p className="mt-3 text-muted-foreground">Something failed before the page could load. Try again in a moment.</p>
          <button
            type="button"
            onClick={() => retry()}
            className="mt-6 h-9 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            Try again
          </button>
        </div>
      </body>
    </html>
  );
}
