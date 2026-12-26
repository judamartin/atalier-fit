"use client";

import { useState } from "react";
import { formatSeconds } from "@/lib/format";
import type { Look } from "@/lib/types";
import { BlobImage } from "./BlobImage";
import { Icon } from "./icons";

interface Props {
  /** null while the saved looks are still being read. */
  looks: Look[] | null;
  activeId: string | null;
  onSelect: (look: Look) => void;
  onDelete: (id: string) => void;
  onClear: () => void;
}

const when = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export function HistoryStrip({ looks, activeId, onSelect, onDelete, onClear }: Props) {
  const [confirming, setConfirming] = useState(false);
  const count = looks?.length ?? 0;

  return (
    <section id="recent" aria-labelledby="recent-title" className="mt-20 scroll-mt-8 md:mt-28">
      <div className="mb-6 flex min-h-9 flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <h2 id="recent-title" className="text-3xl font-medium">Recent Looks</h2>
        {count > 0 && (
          <div className="flex flex-wrap items-center gap-3">
            {confirming ? (
              <>
                <span>Delete all {count === 1 ? "saved looks" : `${count} looks`}?</span>
                <button type="button" autoFocus className="pill" onClick={() => setConfirming(false)}>Keep</button>
                <button
                  type="button"
                  className="pill text-danger"
                  onClick={() => {
                    setConfirming(false);
                    onClear();
                  }}
                >
                  Delete all
                </button>
              </>
            ) : (
              <>
                <span className="mr-2">{count} {count === 1 ? "look" : "looks"}</span>
                <button type="button" className="pill" onClick={() => setConfirming(true)}>Clear History</button>
              </>
            )}
          </div>
        )}
      </div>

      {looks && count === 0 && (
        <p className="border-t border-rule pt-6 text-lg text-muted">
          Looks you generate are saved here, in this browser only.
        </p>
      )}

      {looks && count > 0 && (
        <ul className="-mx-1 flex snap-x gap-5 overflow-x-auto px-1 pt-1 pb-4 md:gap-8">
          {looks.map((look) => {
            const label = when.format(look.createdAt);
            const active = look.id === activeId;
            return (
              <li key={look.id} className="relative w-40 shrink-0 snap-start md:w-52">
                <button
                  type="button"
                  aria-label={`Open look from ${label}`}
                  aria-current={active || undefined}
                  onClick={() => onSelect(look)}
                  className={`block aspect-3/4 w-full border border-ink bg-backdrop ${active ? "ring-2 ring-ink" : ""}`}
                >
                  <BlobImage blob={look.blob} alt="" className="size-full object-contain" />
                </button>
                <button
                  type="button"
                  aria-label={`Delete look from ${label}`}
                  onClick={() => onDelete(look.id)}
                  className="absolute top-2 right-2 bg-canvas p-2 hover:bg-ink hover:text-canvas"
                >
                  <Icon name="close" className="size-4" />
                </button>
                <p className="mt-2 text-sm text-muted">{label} · {formatSeconds(look.durationMs)}</p>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
