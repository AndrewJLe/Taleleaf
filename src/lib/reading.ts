import { inView, later, reached, samePlace, type View } from "./marker";
import type { Place } from "./types";

/**
 * Where someone is in a book, what they've read, and the way back from wherever they've looked.
 * What counts as read decides what may be shown, so all of it is worked out here.
 *
 * A page counts once the reader has stayed on it for a moment. Turning past one page too quickly is
 * forgiven, as people do that. Turning past more is skipping ahead, the same as jumping there.
 */

/** Somewhere to go back to. */
export interface Stop {
  place: Place;
}

export interface Reading<S extends Stop = Stop> {
  place: Place;
  /** The end of the last page that's been read. */
  marker: Place;
  /** Where the reader was before going elsewhere. Their saved place stays there until they return. */
  returnTo: Place | null;
  /** Whether that's because they read on somewhere else. */
  elsewhere: boolean;
  /** Where they were before each time they went somewhere, oldest first. */
  trail: S[];
  /** Whether the bar with the ways back has been closed. */
  shut: boolean;
  /** Where the last of those steps led. Reading on from there leaves them behind. */
  landed: Place | null;
  /** A place that isn't read yet but still counts as reading on, as only one page was turned past. */
  near: Place | null;
  /** What to keep for next time. */
  saved: { place: Place; marker: Place };
}

type Lengths = number[];

export const startReading = <S extends Stop>(place: Place, marker: Place): Reading<S> => ({
  place,
  marker,
  returnTo: null,
  elsewhere: false,
  trail: [],
  shut: false,
  landed: null,
  near: null,
  saved: { place, marker },
});

/** The longest anyone has to stay on a page for it to count, in milliseconds. */
const LINGER = 2000;
/** How long each character adds, up to that. A title or a picture on its own counts almost at once. */
const EACH = 2;

/** How many characters there are from one place to a later one. */
function between(from: Place, to: Place, lengths: Lengths): number {
  let sum = to.offset - from.offset;
  for (let i = from.chapter; i < to.chapter; i++) sum += lengths[i] ?? 0;
  return sum;
}

/** How long to stay on a page before it counts as read, in milliseconds. */
export const lingerOn = (view: View, lengths: Lengths): number =>
  Math.min(LINGER, Math.max(0, between(view.from, view.to, lengths)) * EACH);

/** Whether the reader is past what they've read, so that what's on screen doesn't count. */
export function isAhead(r: Reading, lengths: Lengths): boolean {
  return !reached(r.marker, r.place, lengths) && !(r.near && samePlace(r.near, r.place));
}

/** The place to come back to: this one, unless it was only being turned past. */
const origin = (r: Reading) => (r.near && samePlace(r.near, r.place) ? r.saved.place : r.place);

/** Turns to another page. `left` is the page being turned. */
export function turnTo<S extends Stop>(r: Reading<S>, next: Place, left: View | null, lengths: Lengths): Reading<S> {
  const read = reached(r.marker, next, lengths);
  const close = read || left === null || reached(r.marker, left.from, lengths);
  const moved = { ...r, place: next, near: close && !read ? next : null };
  if (r.returnTo && !r.elsewhere) return moved;
  if (!close) return { ...moved, returnTo: r.saved.place, elsewhere: false, trail: [], shut: false };
  // Reading on here, rather than going to where another device got to, makes this their place again.
  const onward = { ...moved, returnTo: null, trail: [] };
  return read ? { ...onward, saved: { ...r.saved, place: next } } : onward;
}

/** Counts a page as read, if it's still on screen after a while. `seen` is what was there then, and `now` what is. */
export function settle<S extends Stop>(r: Reading<S>, seen: View, now: View | null, lengths: Lengths): Reading<S> {
  if (!now || isAhead(r, lengths)) return r;
  const stayed = later(now.from, seen.to) !== now.from && later(seen.from, now.to) !== seen.from;
  if (!stayed) return r;
  const end = later(seen.to, now.to) === seen.to ? now.to : seen.to;
  const marker = later(r.marker, end);
  const place = r.returnTo ? r.saved.place : r.place;
  if (marker === r.marker && samePlace(place, r.saved.place)) return r;
  return { ...r, marker, saved: { place, marker } };
}

/** The same as turning pages, for one long scroll. `moved` is false when only the text changed shape. */
export function scrollTo<S extends Stop>(
  r: Reading<S>,
  now: View,
  { still, moved }: { still: boolean; moved: boolean },
  here: S,
  lengths: Lengths,
): Reading<S> {
  if (!moved) return r;
  const read = reached(r.marker, now.from, lengths);
  // As with pages, a screen can be passed over.
  const close =
    read || (!isAhead(r, lengths) && between(r.marker, now.from, lengths) <= between(now.from, now.to, lengths));
  const next = { ...r, place: now.from, near: close && !read ? now.from : null };
  const returned = r.returnTo !== null && close && (inView(now, r.returnTo) || (r.elsewhere && still));
  if (returned) Object.assign(next, { returnTo: null, trail: [] });
  else if (!close && !r.returnTo) return { ...next, elsewhere: false, returnTo: origin(r), trail: [here] };
  else if (!r.returnTo && r.trail.length > 0 && !(r.landed && inView(now, r.landed))) next.trail = [];
  return still && read && !next.returnTo ? { ...next, saved: { ...r.saved, place: now.from } } : next;
}

/** Goes elsewhere in the book, remembering where the reader was. */
export const jumpTo = <S extends Stop>(r: Reading<S>, next: Place, here: S): Reading<S> => ({
  ...r,
  place: next,
  near: null,
  shut: false,
  elsewhere: r.returnTo ? r.elsewhere : false,
  returnTo: r.returnTo ?? origin(r),
  trail: [...r.trail, here],
  landed: next,
});

/** Reads on from somewhere else that's been read up to, which can still be taken back. */
export const stepTo = <S extends Stop>(r: Reading<S>, next: Place, here: S, lengths: Lengths): Reading<S> => ({
  ...turnTo(r, next, null, lengths),
  shut: false,
  trail: [here],
  landed: next,
});

/** Leaves something that covered the page, with a way back to it. */
export const uncovered = <S extends Stop>(r: Reading<S>, here: S): Reading<S> => ({
  ...r,
  trail: [...r.trail, here],
  landed: r.place,
});

/** Goes back to where the reader was before the last time they went somewhere. */
export function stepBack<S extends Stop>(r: Reading<S>): Reading<S> {
  const stop = r.trail.at(-1);
  if (!stop) return r;
  const { place } = stop;
  const home = r.returnTo !== null && !r.elsewhere && samePlace(place, r.returnTo);
  return {
    ...r,
    place,
    near: null,
    landed: place,
    trail: r.trail.slice(0, -1),
    returnTo: home ? null : r.returnTo,
    saved: r.returnTo ? r.saved : { ...r.saved, place },
  };
}

/** Makes a place the one being read, wherever they came from. `marker` is for when they say they've read that far. */
export const readFrom = <S extends Stop>(r: Reading<S>, place: Place, marker = r.marker): Reading<S> => ({
  ...r,
  place,
  marker,
  near: null,
  returnTo: null,
  trail: [],
  saved: { place, marker },
});

/** Ends a detour once they've turned back to where they were. */
export const arrive = <S extends Stop>(r: Reading<S>, view: View, lengths: Lengths): Reading<S> =>
  !r.returnTo || isAhead(r, lengths) || !inView(view, r.returnTo)
    ? r
    : { ...r, place: r.returnTo, near: null, returnTo: null, trail: [] };

/** Takes in how far they've got on another device. `here` is whether that's the page on screen. */
export const readElsewhere = <S extends Stop>(
  r: Reading<S>,
  saved: { place: Place; marker: Place },
  here: boolean,
): Reading<S> => ({
  ...r,
  marker: saved.marker,
  near: null,
  returnTo: here ? null : saved.place,
  elsewhere: !here,
  shut: false,
  saved: { place: saved.place, marker: saved.marker },
});
