"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import type { Footnote } from "@/lib/types";
import type { ChapterExtras } from "./ChapterText";
import type { MenuSpot } from "./MarkMenu";

/** A picture from the book, as large as the screen allows. */
export function PictureDialog({
  picture,
  onClose,
}: {
  picture: ChapterExtras["pictures"][number];
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = dialog.current;
    el?.showModal();
    return () => el?.close();
  }, []);
  return (
    <dialog
      ref={dialog}
      aria-label={picture.alt || "Picture"}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={onClose}
      className="m-0 h-dvh max-h-none w-screen max-w-none bg-transparent p-0 backdrop:bg-black/80"
    >
      <div className="flex h-full flex-col items-center justify-center gap-3 p-3 sm:p-8">
        {/* eslint-disable-next-line @next/next/no-img-element -- it's a file on this device */}
        <img
          src={picture.src}
          alt={picture.alt}
          className="min-h-0 max-w-full flex-1 rounded-md bg-white object-contain"
          style={{ width: "100%" }}
        />
        <button autoFocus className="btn-main shrink-0" onClick={onClose}>
          Back to the page
        </button>
      </div>
    </dialog>
  );
}

/** A footnote beside its mark, or at the bottom of a phone's screen, until something else is pressed. */
export function FootnoteBox({ foot, at, onClose }: { foot: Footnote; at: MenuSpot; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  useEffect(() => {
    const onDown = (e: Event) => {
      if (!(e.target instanceof Node && box.current?.contains(e.target))) close.current();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close.current();
    };
    box.current?.focus();
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, []);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el || !at) return;
    const { offsetWidth: width, offsetHeight: height } = el;
    const below = at.bottom + 8;
    const top = below + height + 8 <= window.innerHeight ? below : Math.max(8, at.top - height - 8);
    el.style.top = `${top}px`;
    el.style.left = `${Math.max(8, Math.min(at.middle - width / 2, window.innerWidth - width - 8))}px`;
  }, [at]);
  return (
    <div
      ref={box}
      role="dialog"
      aria-label={`Footnote ${foot.mark}`}
      tabIndex={-1}
      className={`mark-menu z-30 overflow-y-auto border-edge bg-panel text-ink outline-none ${
        at
          ? "fixed top-0 left-0 max-h-[50dvh] w-[min(420px,calc(100vw-16px))] rounded-[14px] border p-4 shadow-xl"
          : "fixed inset-x-0 bottom-0 max-h-[60dvh] rounded-t-[18px] border-t px-4.5 pt-4.5 pb-6 shadow-[0_-10px_34px_rgb(0_0_0/0.2)]"
      }`}
    >
      <div className="flex items-start gap-3">
        <span className="shrink-0 font-semibold text-leaf">{foot.mark}</span>
        <p className="min-w-0 flex-1 font-serif text-[17px] leading-relaxed">{foot.text}</p>
        <button
          aria-label="Close footnote"
          className="-mt-2 -mr-2 grid size-10 shrink-0 place-items-center rounded-md text-muted hover:bg-shell hover:text-ink"
          onClick={onClose}
        >
          <svg width="13" height="13" viewBox="0 0 14 14" aria-hidden>
            <path d="M2 2l10 10M12 2L2 12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </button>
      </div>
    </div>
  );
}
