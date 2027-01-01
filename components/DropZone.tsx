"use client";

import { useRef, useState } from "react";
import { ACCEPT_ATTR } from "@/lib/constants";
import { formatBytes, typeLabel } from "@/lib/format";
import { firstImageFile } from "@/lib/image";
import type { Slot, StagedImage } from "@/lib/types";
import { BlobImage } from "./BlobImage";
import { Icon } from "./icons";

interface Props {
  slot: Slot;
  number: string;
  title: string;
  hint: string;
  image: StagedImage | null;
  error: string | null;
  onFile: (file: File) => void;
  onRemove: () => void;
}

export function DropZone({ slot, number, title, hint, image, error, onFile, onRemove }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const frame = useRef<HTMLButtonElement>(null);
  const [over, setOver] = useState(false);
  const errorId = `${slot}-error`;
  const browse = () => input.current?.click();

  return (
    <section data-slot={slot} aria-label={title} className="min-w-0">
      <h2 className="caps mb-3 text-sm">
        {number}. {title}
      </h2>

      <button
        ref={frame}
        type="button"
        onClick={browse}
        aria-label={image ? `Replace ${title.toLowerCase()} photo` : `Add ${title.toLowerCase()} photo`}
        aria-describedby={error ? errorId : undefined}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          const file = firstImageFile(e.dataTransfer.files);
          if (file) onFile(file);
        }}
        className={`relative block aspect-3/4 w-full overflow-hidden border bg-backdrop ${
          error ? "border-danger" : "border-ink"
        } ${over ? "outline-2 -outline-offset-4 outline-ink outline-dashed" : ""}`}
      >
        {image ? (
          <BlobImage blob={image.file} alt="" className="pointer-events-none absolute inset-0 size-full object-contain" />
        ) : (
          <span className="pointer-events-none flex h-full flex-col items-center justify-center gap-4 px-4 text-center">
            <Icon name="plus" className="size-7" />
            <span className="text-[0.9375rem] leading-snug text-muted">{hint}</span>
          </span>
        )}
      </button>

      <input
        ref={input}
        type="file"
        accept={ACCEPT_ATTR}
        className="hidden"
        aria-label={`${title} photo file`}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = ""; // lets the same file be picked again
          if (file) onFile(file);
        }}
      />

      {error && (
        <p id={errorId} role="alert" className="mt-3 text-sm text-danger">
          {error}
        </p>
      )}

      {image && (
        <>
          <p className="mt-3 text-sm text-muted">
            {typeLabel(image.file.type)} · {formatBytes(image.file.size)} · {image.width}×{image.height}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className="pill" onClick={browse}>
              Replace
            </button>
            <button
              type="button"
              className="pill"
              onClick={() => {
                onRemove();
                frame.current?.focus();
              }}
            >
              Remove
            </button>
          </div>
        </>
      )}
    </section>
  );
}
