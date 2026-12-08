"use client";

import { useRef } from "react";
import { Button } from "@/components/ui/button";
import { useProgress } from "@/components/progress-provider";

export function SaveBox() {
  const { exportProgress, importProgress, resetProgress, sync } = useProgress();
  const input = useRef<HTMLInputElement>(null);
  return (
    <section className="paper-card mt-8 p-5">
      <h2 className="font-display text-2xl">Keeping the checks</h2>
      <p className="mt-2 text-lg leading-relaxed">
        {sync === "shared"
          ? "Checks and shelf counts are saved on this website and on this phone. Anyone who opens the site with the family word sees the same list."
          : "Checks are saved on this phone. The shared save did not answer, so another phone will not see them until you export a file and they import it."}
      </p>
      <div className="mt-4 flex flex-wrap gap-3">
        <Button type="button" className="h-12 px-4 text-base" onClick={exportProgress}>
          Export progress
        </Button>
        <Button
          type="button"
          variant="outline"
          className="h-12 bg-[var(--card)] px-4 text-base"
          onClick={() => input.current?.click()}
        >
          Import a file
        </Button>
        <Button
          type="button"
          variant="ghost"
          className="h-12 px-4 text-base"
          onClick={() => {
            if (window.confirm("Clear every check and shelf count on this list?")) resetProgress();
          }}
        >
          Start over
        </Button>
        <input
          ref={input}
          type="file"
          accept="application/json"
          className="sr-only"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void importProgress(file);
            event.target.value = "";
          }}
        />
      </div>
    </section>
  );
}
