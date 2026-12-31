"use client";

import { type ComponentProps, type PointerEvent, useEffect, useRef, useState } from "react";
import { offerUndo } from "@/lib/undo";
import { updateSettings, useSettings } from "@/lib/use-settings";
import { CrossIcon } from "./icons";
import { VillageBand } from "./Backdrop";
import { RANK, Stand, useSpring } from "./Spring";

const SIZE = 104;
/** And on a phone. */
const SMALL = 58;
/** Space to leave between him and the text, in pixels. */
const GAP = 18;
/** Further than this and he's being dragged, not pressed. */
const DRAG = 6;

interface Props {
  /** How wide the text is, in pixels. */
  column: number;
  /** Changes with the page, which he turns in his own book too. */
  page: string;
  /** Whether something is over the page. He'd come up in front of it if he still had a place here. */
  covered: boolean;
}

/** Where Spring sits beside the page and reads along, when there's nothing else to do. */
export function ReadingSpring(props: Props) {
  const { spring, springSide } = useSettings();
  const room = useRef<HTMLDivElement>(null);
  const [roomy, setRoomy] = useState(false);
  const { column, covered } = props;
  useEffect(() => {
    const area = room.current!;
    const look = () => setRoomy((area.clientWidth - column) / 2 >= SIZE + GAP);
    look();
    const watcher = new ResizeObserver(look);
    watcher.observe(area);
    return () => watcher.disconnect();
  }, [column]);
  return (
    <div ref={room} className="pointer-events-none absolute inset-x-0 bottom-0 z-11 h-0">
      {/* On the other side he's somewhere new, so he goes there. */}
      {roomy && !covered && spring === "always" && <Perch key={springSide} page={props.page} side={springSide} />}
    </div>
  );
}

/**
 * A phone has no room beside the text, so there he sits on a strip under it, in front of the village if that's the
 * theme. Without either, the text gets the space.
 */
export function ReadingLedge({
  page,
  covered,
  ...press
}: Pick<Props, "page" | "covered"> & Pick<ComponentProps<"div">, "onPointerDown" | "onClick">) {
  const { spring, springSide, theme } = useSettings();
  if (spring !== "always" && theme !== "village") return null;
  return (
    <div className="reading-ledge" {...press}>
      <VillageBand />
      {!covered && spring === "always" && <Perch key={springSide} page={page} side={springSide} size={SMALL} />}
    </div>
  );
}

function Perch({ page, side, size = SIZE }: { page: string; side: "left" | "right"; size?: number }) {
  const { ref, here, act } = useSpring({ mood: "reading", rank: RANK.company, pace: 0.45 });
  const box = useRef<HTMLDivElement>(null);
  const from = useRef<{ x: number; y: number } | null>(null);
  const [moved, setMoved] = useState<{ x: number; y: number } | null>(null);
  /** Whether a touch has brought up his buttons. A mouse only has to be over him. */
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => !box.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);
  const other = side === "left" ? "right" : "left";

  const last = useRef(page);
  useEffect(() => {
    if (last.current === page) return;
    last.current = page;
    act((rig) => rig.turnPage());
  });

  function drag(e: PointerEvent) {
    if (!from.current) return;
    const [x, y] = [e.clientX - from.current.x, e.clientY - from.current.y];
    if (!moved && Math.hypot(x, y) < DRAG) return;
    setMoved({ x, y });
  }
  function drop() {
    if (!from.current) return;
    from.current = null;
    if (!moved) {
      setOpen(!open);
      return act((rig) => rig.poke());
    }
    const him = box.current!.getBoundingClientRect();
    const area = box.current!.parentElement!.getBoundingClientRect();
    const now = (him.left + him.right) / 2 < (area.left + area.right) / 2 ? "left" : "right";
    if (now === side) setMoved(null);
    else updateSettings({ springSide: now });
  }

  return (
    <div
      ref={box}
      data-side-of-page={side}
      data-open={open || undefined}
      className={`spring-perch pointer-events-auto absolute ${here ? "" : "invisible"}`}
      style={{
        [side]: 10,
        bottom: "var(--perch, 8px)",
        transform: moved ? `translate(${moved.x}px, ${moved.y}px)` : undefined,
        transition: moved ? "none" : undefined,
      }}
      // Pressing him isn't pressing the page.
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => {
        e.stopPropagation();
        if (e.button !== 0 || (e.target as Element).closest("button")) return;
        from.current = { x: e.clientX, y: e.clientY };
        // However quickly he's pulled, he comes along. It also means that a press isn't a click on him.
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={drag}
      onPointerUp={drop}
      onPointerCancel={drop}
    >
      <Stand at={ref} size={size} className="visible cursor-grab touch-none active:cursor-grabbing" />
      <div className="spring-perch-menu" role="group" aria-label="Spring, who reads along with you">
        <button
          aria-label={`Move Spring to the ${other}`}
          title={`Move to the ${other}. You can drag him too.`}
          onClick={() => updateSettings({ springSide: other })}
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
            <path
              d={side === "left" ? "M2.5 8h11M9.5 4l4 4-4 4" : "M13.5 8h-11M6.5 4l-4 4 4 4"}
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
        <button
          aria-label="Hide Spring while you read"
          title="Hide while you read"
          onClick={() => {
            updateSettings({ spring: "menus" });
            offerUndo("Spring won’t read along. Colors and theme brings him back.", () =>
              updateSettings({ spring: "always" }),
            );
          }}
        >
          <CrossIcon size={12} />
        </button>
      </div>
    </div>
  );
}
