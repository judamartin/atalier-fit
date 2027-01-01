"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { HISTORY_LIMIT } from "@/lib/constants";
import { fetchClothing } from "@/lib/clothes";
import { fitPair } from "@/lib/fit-upload";
import { clearLooks, deleteLegacyLooks, deleteLook, listLooks, saveLook } from "@/lib/history-db";
import { firstImageFile, imageSize, makeThumbnail, openImage, stageFile } from "@/lib/image";
import { requestTryOn } from "@/lib/try-on-client";
import type { Look, Slot, StagedImage, Viewer } from "@/lib/types";
import { ClothingPicker } from "./ClothingPicker";
import { DropZone } from "./DropZone";
import { HistoryStrip } from "./HistoryStrip";
import { Icon } from "./icons";
import { Lightbox } from "./Lightbox";
import { OutputStage, type Phase } from "./OutputStage";
import { TopBar } from "./TopBar";
import { Workflow } from "./Workflow";

const NONE = { person: null, garment: null };
const IDLE: Phase = { kind: "idle" };
const messageOf = (err: unknown) =>
  err instanceof Error ? err.message : "Something went wrong. Try again.";

export function Studio({ viewer }: { viewer: Viewer }) {
  const [inputs, setInputs] = useState<Record<Slot, StagedImage | null>>(NONE);
  const [errors, setErrors] = useState<Record<Slot, string | null>>(NONE);
  const [phase, setPhase] = useState<Phase>(IDLE);
  const [look, setLook] = useState<Look | null>(null);
  const [looks, setLooks] = useState<Look[] | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [fullscreen, setFullscreen] = useState(false);

  // The controller of the current run. Anything finishing under another one is stale.
  const run = useRef<AbortController | null>(null);
  // Newest staging attempt per slot, so a slow decode cannot overwrite a later choice.
  const attempts = useRef<Record<Slot, number>>({ person: 0, garment: 0 });

  const { person, garment } = inputs;
  const ready = person !== null && garment !== null;
  const loading = phase.kind === "loading";

  useEffect(() => {
    deleteLegacyLooks();
    listLooks(viewer.id)
      .then((saved) =>
        // Keep any look generated while the saved ones were loading.
        setLooks((now) => [...(now ?? []), ...saved.filter((s) => !now?.some((n) => n.id === s.id))]),
      )
      .catch(() => {
        setLooks((now) => now ?? []);
        setNotice("Saved looks could not be opened in this browser.");
      });
    return () => run.current?.abort();
  }, [viewer.id]);

  const stage = useCallback(async (slot: Slot, source: File | Promise<File>) => {
    const attempt = ++attempts.current[slot];
    try {
      const staged = await stageFile(await source);
      if (attempt !== attempts.current[slot]) return;
      setInputs((v) => ({ ...v, [slot]: staged }));
      setErrors((v) => ({ ...v, [slot]: null }));
    } catch (err) {
      if (attempt !== attempts.current[slot]) return;
      setErrors((v) => ({ ...v, [slot]: messageOf(err) }));
    }
  }, []);

  const remove = (slot: Slot) => {
    attempts.current[slot]++;
    setInputs((v) => ({ ...v, [slot]: null }));
    setErrors((v) => ({ ...v, [slot]: null }));
  };

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const file = firstImageFile(e.clipboardData?.files ?? []);
      if (!file || document.querySelector("dialog[open]")) return;
      e.preventDefault();
      const focused = document.activeElement?.closest<HTMLElement>("[data-slot]")?.dataset.slot as Slot | undefined;
      // An empty slot comes before replacing a filled one: focus stays on the first
      // slot after picking a file there, and the next paste is meant for the other.
      const slot =
        focused && !inputs[focused] ? focused : !inputs.person ? "person" : !inputs.garment ? "garment" : focused;
      if (slot) void stage(slot, file);
    };
    // A file dropped beside a zone would otherwise replace the whole page.
    const block = (e: DragEvent) => e.preventDefault();
    document.addEventListener("paste", onPaste);
    window.addEventListener("dragover", block);
    window.addEventListener("drop", block);
    return () => {
      document.removeEventListener("paste", onPaste);
      window.removeEventListener("dragover", block);
      window.removeEventListener("drop", block);
    };
  }, [inputs, stage]);

  async function generate() {
    if (!person || !garment || loading) return;
    const ctl = new AbortController();
    run.current = ctl;
    const startedAt = performance.now();
    setPhase({ kind: "loading" });
    setNotice(null);
    // Stacked layout: the result frame is below the button, so bring its progress into view.
    if (window.matchMedia("(max-width: 63.99rem)").matches) {
      document.getElementById("result")?.scrollIntoView();
    }

    let fresh: Look;
    try {
      const sent = await fitPair(person.file, garment.file, openImage);
      ctl.signal.throwIfAborted();
      const blob = await requestTryOn(sent.person, sent.garment, ctl.signal);
      const durationMs = performance.now() - startedAt;
      await imageSize(blob).catch(() => {
        throw new Error("The returned image is damaged and cannot be shown. Try again.");
      });
      fresh = {
        id: crypto.randomUUID(),
        blob,
        mime: blob.type,
        createdAt: Date.now(),
        durationMs,
        optimised: sent.optimised,
        person: person.file,
        garment: garment.file,
      };
    } catch (err) {
      if (run.current === ctl && !ctl.signal.aborted) setPhase({ kind: "error", message: messageOf(err) });
      return;
    }
    if (run.current !== ctl || ctl.signal.aborted) return;

    setLook(fresh);
    setPhase(IDLE);

    try {
      const [personThumb, garmentThumb] = await Promise.all([makeThumbnail(person.file), makeThumbnail(garment.file)]);
      const saved = { ...fresh, person: personThumb, garment: garmentThumb };
      await saveLook(viewer.id, saved);
      setLooks((v) => [saved, ...(v ?? [])].slice(0, HISTORY_LIMIT));
    } catch {
      setNotice("This look could not be saved to Recent Looks. Download it to keep it.");
    }
  }

  function stop() {
    run.current?.abort();
    run.current = null;
    setPhase(IDLE);
  }

  function reset() {
    stop();
    remove("person");
    remove("garment");
    setLook(null);
    setNotice(null);
  }

  function select(next: Look) {
    stop();
    setNotice(null);
    setLook(next);
    document.getElementById("studio")?.scrollIntoView();
  }

  async function removeLook(id: string) {
    try {
      await deleteLook(viewer.id, id);
      setLooks((v) => v?.filter((l) => l.id !== id) ?? null);
      setLook((v) => (v?.id === id ? null : v));
    } catch {
      setNotice("That look could not be deleted. Try again.");
    }
  }

  async function clearAll() {
    try {
      await clearLooks(viewer.id);
      setLooks([]);
      setLook(null);
    } catch {
      setNotice("Recent Looks could not be cleared. Try again.");
    }
  }

  async function signOut() {
    stop();
    const res = await fetch("/api/session", { method: "DELETE" }).catch(() => null);
    if (res?.ok) window.location.reload();
    else setNotice("Could not sign out. Check your connection and try again.");
  }

  const zone = (slot: Slot) => ({
    slot,
    image: inputs[slot],
    error: errors[slot],
    onFile: (file: File) => void stage(slot, file),
    onRemove: () => remove(slot),
  });

  return (
    <>
      <TopBar onReset={reset} />
      <main className="mx-auto max-w-[110rem] px-5 pb-24 md:px-[7.8%]">
        <h1 className="sr-only">Atelier Fit virtual try-on studio</h1>

        <div id="studio" className="grid scroll-mt-8 gap-12 pt-8 md:pt-12 lg:grid-cols-12 lg:gap-14">
          <div className="lg:col-span-5">
            <div className="grid grid-cols-2 gap-4 md:gap-6">
              <DropZone {...zone("person")} number="01" title="Person" hint="Drop, paste or choose a photo" />
              <DropZone {...zone("garment")} number="02" title="Clothing" hint="Drop, paste or choose a photo" />
            </div>
            <ClothingPicker onPick={(item) => stage("garment", fetchClothing(item))} />
            <button
              type="button"
              onClick={generate}
              disabled={!ready || loading}
              className="caps mt-8 flex w-full items-center justify-between border border-ink bg-ink px-6 py-5 text-canvas disabled:border-rule disabled:bg-rule disabled:text-muted"
            >
              Generate Try-On <Icon name="arrow" />
            </button>
            <p className="mt-3 text-sm text-muted">JPEG, PNG or WebP, up to 15 MB each.</p>
          </div>

          <div className="lg:col-span-7">
            <OutputStage
              phase={phase}
              look={look}
              canRetry={ready}
              notice={notice}
              onCancel={stop}
              onRetry={generate}
              onFullscreen={() => setFullscreen(true)}
            />
          </div>
        </div>

        <HistoryStrip looks={looks} activeId={look?.id ?? null} onSelect={select} onDelete={removeLook} onClear={clearAll} />
        <Workflow />
        <footer className="mt-20 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2 border-t border-rule pt-6 text-sm text-muted">
          <p className="min-w-0 break-words">Signed in as {viewer.name}</p>
          <button type="button" onClick={signOut} className="underline-offset-4 hover:underline">
            Sign out
          </button>
        </footer>
      </main>
      {fullscreen && look && <Lightbox look={look} onClose={() => setFullscreen(false)} />}
    </>
  );
}
