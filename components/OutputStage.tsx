"use client";

import { useEffect, useState } from "react";
import { downloadLook } from "@/lib/download";
import { formatBytes, formatSeconds, typeLabel } from "@/lib/format";
import type { Look } from "@/lib/types";
import { BlobImage } from "./BlobImage";
import { Icon } from "./icons";

export type Phase = { kind: "idle" } | { kind: "loading" } | { kind: "error"; message: string };

interface Props {
  phase: Phase;
  look: Look | null;
  canRetry: boolean;
  notice: string | null;
  onCancel: () => void;
  onRetry: () => void;
  onFullscreen: () => void;
}

export function OutputStage({ phase, look, canRetry, notice, onCancel, onRetry, onFullscreen }: Props) {
  const showLook = phase.kind === "idle" && look;

  return (
    <section id="result" aria-label="Result" className="scroll-mt-4 flex min-w-0 flex-col">
      <h2 className="caps mb-3 text-sm">Result</h2>
      <div className="relative h-[clamp(26rem,68vh,46rem)] overflow-hidden border border-ink bg-backdrop">
        {phase.kind === "loading" && <Loading onCancel={onCancel} />}

        {phase.kind === "error" && (
          <div role="alert" className="flex h-full flex-col items-center justify-center gap-5 px-8 text-center">
            <Icon name="alert" className="size-8 text-danger" />
            <p className="max-w-[36ch] text-lg leading-snug text-balance">{phase.message}</p>
            <button type="button" onClick={onRetry} disabled={!canRetry} className="caps bg-ink px-8 py-4 text-sm text-canvas disabled:opacity-40">
              Try Again
            </button>
          </div>
        )}

        {phase.kind === "idle" && !look && (
          <div className="flex h-full flex-col justify-end p-6 md:p-10">
            <p className="max-w-[14ch] text-4xl leading-[1.08] font-medium text-balance md:text-5xl">
              See the garment on the person.
            </p>
            <p className="mt-5 max-w-[46ch] text-lg leading-relaxed text-muted">
              Add one photo of a person and one photo of a garment, then generate. The finished look fills this frame.
            </p>
          </div>
        )}

        {showLook && (
          <BlobImage blob={look.blob} alt="Generated try-on look" className="absolute inset-0 size-full object-contain" />
        )}
      </div>

      {showLook && (
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
          <div className="grid w-full grid-cols-2 border border-t-0 border-ink sm:w-104">
            <button type="button" onClick={() => downloadLook(look)} className="caps flex items-center justify-between bg-ink px-5 py-4 text-sm text-canvas">
              Download <Icon name="download" />
            </button>
            <button type="button" onClick={onFullscreen} className="caps flex items-center justify-between px-5 py-4 text-sm hover:bg-backdrop">
              Fullscreen <Icon name="expand" />
            </button>
          </div>
          <p className="text-sm text-muted">
            {typeLabel(look.mime)} · {formatBytes(look.blob.size)} · {formatSeconds(look.durationMs)}
            {look.optimised && " · Optimised for upload"}
          </p>
        </div>
      )}
      {notice && <p role="status" className="mt-3 text-sm text-danger">{notice}</p>}
    </section>
  );
}

function Loading({ onCancel }: { onCancel: () => void }) {
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    const start = performance.now();
    const id = setInterval(() => setElapsed(performance.now() - start), 100);
    return () => clearInterval(id);
  }, []);

  return (
    <div className="shimmer flex h-full flex-col items-center justify-center gap-6">
      <p className="text-xl">
        <span role="status">Generating</span> · <FixedDigits text={formatSeconds(elapsed)} />
      </p>
      <button type="button" onClick={onCancel} className="caps border border-ink bg-canvas px-8 py-4 text-sm hover:bg-ink hover:text-canvas">
        Cancel
      </button>
    </div>
  );
}

/** Equal-width digit cells, so the running timer never shifts the layout. */
function FixedDigits({ text }: { text: string }) {
  return (
    <span role="timer" aria-live="off" aria-label={text}>
      {[...text].map((c, i) => (
        <span key={i} aria-hidden className={/\d/.test(c) ? "inline-block w-[0.6em] text-center" : undefined}>
          {c}
        </span>
      ))}
    </span>
  );
}
