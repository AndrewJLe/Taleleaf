import type { GuidePart } from "./types";

/**
 * Each part of a guide builds on the ones before it: who "e4" is depends on what
 * came earlier. If two devices read on by themselves, each makes its own version,
 * and mixing them would mix up characters. So every part names the one before it,
 * and only one unbroken chain is ever used.
 */

function before(part: GuidePart): string | null {
  if (part.prev !== undefined) return part.prev;
  // Parts made before sync were simply numbered.
  return part.index === 0 ? null : `${part.id.slice(0, part.id.lastIndexOf(":"))}:${part.index - 1}`;
}

/** The longest unbroken chain, from the start of the book. */
export function bestChain(parts: GuidePart[]): GuidePart[] {
  const byId = new Map(parts.map((p) => [p.id, p]));
  const whole = new Map<string, boolean>();
  // In order, so the part before has always been looked at already.
  for (const part of [...parts].sort((a, b) => a.index - b.index)) {
    const prev = before(part);
    const last = prev === null ? undefined : byId.get(prev);
    whole.set(
      part.id,
      prev === null ? part.index === 0 : last?.index === part.index - 1 && whole.get(last.id) === true,
    );
  }
  // Every device has to pick the same one, so ties go by id.
  const end = parts.filter((p) => whole.get(p.id)).sort((a, b) => b.index - a.index || (a.id < b.id ? -1 : 1))[0];
  const chain: GuidePart[] = [];
  for (let part = end; part; part = byId.get(before(part) ?? "")) chain.push(part);
  return chain.reverse();
}

/** Parts that lost to the best chain. One whose earlier parts are just missing isn't: they may still arrive. */
export function rivals(parts: GuidePart[]): GuidePart[] {
  const byId = new Map(parts.map((p) => [p.id, p]));
  const chain = new Set(bestChain(parts).map((p) => p.id));
  return parts.filter((part) => {
    for (let p: GuidePart | undefined = part; p; p = byId.get(before(p) ?? "")) {
      if (chain.has(p.id)) return p !== part;
      if (before(p) === null) return true;
    }
    return false;
  });
}
