import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { Chapter } from "@/lib/types";
import { useListening } from "@/lib/use-listening";

const chapter = (text: string) => ({ title: "", blocks: [{ type: "p", text }] }) as unknown as Chapter;
const chapters = [chapter("One is here. Two is here. Three is here. Four is here.")];

let said: { onend?: () => void }[];
let locks: { released: boolean; release: () => Promise<void> }[];
let listening: ReturnType<typeof useListening>;
let root: Root;
const held = () => locks.filter((l) => !l.released).length;
const finish = () => act(async () => said.at(-1)!.onend!());
const wait = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
let visible = "visible";
const look = (at: string) =>
  act(async () => {
    visible = at;
    // Browsers let go of the screen when the page is hidden.
    if (at === "hidden") for (const l of locks) l.released = true;
    document.dispatchEvent(new Event("visibilitychange"));
  });

beforeEach(async () => {
  vi.useFakeTimers();
  said = [];
  locks = [];
  visible = "visible";
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("SpeechSynthesisUtterance", class {});
  vi.stubGlobal("speechSynthesis", {
    getVoices: () => [],
    addEventListener() {},
    removeEventListener() {},
    cancel() {},
    speak: (u: object) => said.push(u),
  });
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => visible });
  Object.defineProperty(navigator, "wakeLock", {
    configurable: true,
    value: {
      request: async () => {
        const lock = { released: false, release: async () => void (lock.released = true) };
        locks.push(lock);
        return lock;
      },
    },
  });
  const Page = () => ((listening = useListening(chapters, () => {})), null);
  root = createRoot(document.createElement("div"));
  await act(async () => root.render(createElement(Page)));
  await act(async () => listening.start({ chapter: 0, offset: 0 }));
});

afterEach(async () => {
  await act(async () => root.unmount());
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test("the screen stays on only while the book is being read", async () => {
  expect(held()).toBe(1);
  await finish();
  expect(locks).toHaveLength(1);
  await act(async () => listening.pause());
  expect(held()).toBe(0);
  await act(async () => void listening.resume());
  expect(held()).toBe(1);
  // Coming back to the page asks again, but not once it's paused.
  await look("hidden");
  expect(held()).toBe(0);
  await look("visible");
  expect(held()).toBe(1);
  await act(async () => listening.pause());
  await look("hidden");
  await look("visible");
  expect(held()).toBe(0);
});

test("the sleep timer lets the sentence finish, then stops and lets the screen sleep", async () => {
  await act(async () => listening.setSleep(5));
  await wait(4 * 60_000);
  expect(listening.sleepIn).toBe(1);
  await finish();
  expect(listening.playing).toBe(true);
  await wait(61_000);
  expect(listening.playing).toBe(true);
  const count = said.length;
  await finish();
  expect(said).toHaveLength(count);
  expect(listening).toMatchObject({ playing: false, sleepIn: null });
  expect(listening.at).not.toBeNull();
  expect(held()).toBe(0);
  // Playing again carries on without it.
  await act(async () => void listening.resume());
  await finish();
  expect(listening.playing).toBe(true);
});

test("the sleep timer waits while listening is paused", async () => {
  await act(async () => listening.setSleep(5));
  await wait(2 * 60_000);
  await act(async () => listening.pause());
  await wait(60 * 60_000);
  await act(async () => void listening.resume());
  await wait(60_000);
  expect(listening.sleepIn).toBe(2);
  await finish();
  expect(listening.playing).toBe(true);
});

test("a voice that never finishes is stopped soon after the sleep timer runs out", async () => {
  await act(async () => listening.setSleep(5));
  await wait(5 * 60_000 + 31_000);
  expect(listening).toMatchObject({ playing: false, sleepIn: null });
  expect(held()).toBe(0);
});

test("closing listening turns the sleep timer off", async () => {
  await act(async () => listening.setSleep(5));
  await act(async () => listening.stop());
  expect(listening).toMatchObject({ at: null, sleepIn: null });
});
