import type { Place } from "./types";

/**
 * The reading marker is the end of the last page you've really read. Reading on
 * from it moves it forward. Skipping ahead doesn't, until you say so. Everything
 * after it counts as a spoiler.
 */

/** Whether a place has been read, or is where the unread part begins. */
export function reached(marker: Place, place: Place, chapterLengths: number[]): boolean {
  if (place.chapter !== marker.chapter) {
    // The end of one chapter and the start of the next are the same spot.
    const nextUp =
      place.chapter === marker.chapter + 1 &&
      place.offset === 0 &&
      marker.offset >= (chapterLengths[marker.chapter] ?? Infinity);
    return place.chapter < marker.chapter || nextUp;
  }
  return place.offset <= marker.offset;
}

export const samePlace = (a: Place, b: Place) => a.chapter === b.chapter && a.offset === b.offset;

export function later(a: Place, b: Place): Place {
  return a.chapter > b.chapter || (a.chapter === b.chapter && a.offset >= b.offset) ? a : b;
}

/** The stretch of the book that's on screen, up to but not including `to`. */
export interface View {
  from: Place;
  to: Place;
}

export function inView(view: View, place: Place): boolean {
  return later(place, view.from) === place && later(place, view.to) !== place;
}
