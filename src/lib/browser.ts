/**
 * Stand-ins for two things browsers only offer on secure pages. The live site is one, but opening the
 * app on a phone through a computer's address on the home network isn't.
 */

/** A random id. */
export function newId(): string {
  if ("randomUUID" in crypto) return crypto.randomUUID();
  const bytes = (crypto as Crypto).getRandomValues(new Uint8Array(16));
  // The fixed bits that mark it as a random UUID.
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");
}

/** Does some work while no other tab is doing the same. Without locks, it just does the work. */
export async function alone<T>(name: string, work: () => Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!("locks" in navigator)) {
    signal?.throwIfAborted();
    return work();
  }
  return (await navigator.locks.request(name, { signal }, work)) as T;
}
