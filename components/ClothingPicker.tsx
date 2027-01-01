"use client";

import { useState } from "react";
import { CLOTHES, resizedUrl, type Clothing } from "@/lib/clothes";

/** Ready-made clothing photos, for visitors who have none of their own. */
export function ClothingPicker({ onPick }: { onPick: (item: Clothing) => Promise<void> }) {
  const [busy, setBusy] = useState<Clothing | null>(null);
  if (CLOTHES.length === 0) return null;

  async function pick(item: Clothing) {
    setBusy(item);
    await onPick(item);
    setBusy((now) => (now === item ? null : now));
  }

  return (
    <section aria-labelledby="picker-title" className="mt-8">
      <h2 id="picker-title" className="text-lg">No clothing photo? Pick one of ours.</h2>
      <ul className="-mx-1 mt-3 flex gap-4 overflow-x-auto px-1 pt-1 pb-2">
        {CLOTHES.map((item) => (
          <li key={item.image.src} className="w-24 shrink-0 md:w-28">
            <button type="button" aria-busy={busy === item} onClick={() => void pick(item)} className="group block w-full text-left">
              <span className="block aspect-square border border-rule bg-backdrop group-hover:border-ink">
                {/* next/image adds an inline style, which the CSP blocks. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={resizedUrl(item.image, 256)}
                  alt=""
                  loading="lazy"
                  className={`size-full object-contain ${busy === item ? "opacity-40" : ""}`}
                />
              </span>
              <span className="mt-2 block text-sm leading-snug">{item.name}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
