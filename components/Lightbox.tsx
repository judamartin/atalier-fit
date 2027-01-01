"use client";

import { useEffect, useRef, useState } from "react";
import { downloadLook } from "@/lib/download";
import type { Look } from "@/lib/types";
import { BlobImage } from "./BlobImage";
import { Icon } from "./icons";

export function Lightbox({ look, onClose }: { look: Look; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [compare, setCompare] = useState(false);

  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  const inputs = [
    ["Person", look.person],
    ["Clothing", look.garment],
  ] as const;

  return (
    <dialog
      ref={ref}
      aria-label="Fullscreen look"
      onClose={onClose}
      onClick={(e) => {
        // Everything except the images and controls counts as backdrop.
        if (!(e.target as Element).closest("img, button")) ref.current?.close();
      }}
      className="m-0 h-dvh max-h-none w-screen max-w-none bg-black text-white backdrop:bg-black"
    >
      <div className="flex h-full flex-col">
        <div className="flex items-center justify-between gap-3 p-4 md:px-8">
          <button
            type="button"
            aria-pressed={compare}
            onClick={() => setCompare((c) => !c)}
            className={`pill hover:bg-white hover:text-black ${compare ? "bg-white text-black" : ""}`}
          >
            Compare
          </button>
          <div className="flex items-center gap-5">
            <button type="button" onClick={() => downloadLook(look)} className="caps flex items-center gap-3 text-sm">
              Download <Icon name="download" />
            </button>
            <button type="button" aria-label="Close" onClick={() => ref.current?.close()} className="p-2">
              <Icon name="close" className="size-6" />
            </button>
          </div>
        </div>

        <div className={`min-h-0 flex-1 gap-4 p-4 pt-0 md:px-8 md:pb-8 ${compare ? "grid grid-cols-2 grid-rows-[1fr_2fr] md:grid-cols-[1fr_1fr_2fr] md:grid-rows-1" : "grid"}`}>
          {compare &&
            inputs.map(([label, blob]) => (
              <Figure key={label} label={label} blob={blob} alt={`Original ${label.toLowerCase()} photo`} />
            ))}
          <Figure
            label={compare ? "Result" : null}
            blob={look.blob}
            alt="Generated try-on look"
            className={compare ? "col-span-2 md:col-span-1" : ""}
          />
        </div>
      </div>
    </dialog>
  );
}

function Figure({ label, blob, alt, className = "" }: { label: string | null; blob: Blob; alt: string; className?: string }) {
  return (
    <figure className={`flex min-h-0 min-w-0 flex-col items-center justify-center gap-3 ${className}`}>
      <BlobImage blob={blob} alt={alt} className="min-h-0 max-w-full object-contain" />
      {label && <figcaption className="caps text-xs">{label}</figcaption>}
    </figure>
  );
}
