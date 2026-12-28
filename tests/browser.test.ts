import { afterEach, expect, it, vi } from "vitest";
import { alone, newId } from "@/lib/browser";

afterEach(() => vi.unstubAllGlobals());

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

it("makes ids where pages aren't secure", () => {
  expect(newId()).toMatch(UUID);
  vi.stubGlobal("crypto", { getRandomValues: crypto.getRandomValues.bind(crypto) });
  expect(newId()).toMatch(UUID);
  expect(newId()).not.toBe(newId());
});

it("still does the work where there are no locks", async () => {
  vi.stubGlobal("navigator", {});
  expect(await alone("test", async () => "done")).toBe("done");
  await expect(alone("test", async () => "done", AbortSignal.abort())).rejects.toThrow();
});
