import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { askAi, type Task } from "@/lib/ai/ask-ai";
import { parseConnection } from "@/lib/ai/connection";
import { AiError, PROVIDERS, type ProviderId } from "@/lib/ai/providers";
import { DetailAnswer, GuideAnswer } from "@/lib/guide-schema";
import { TidyAnswer } from "@/lib/tidy-schema";

const Answer = z.object({ hi: z.string() });
const task: Task<string, typeof Answer> = {
  answers: Answer,
  instructions: "Be brief.",
  think: true,
  message: (name) => `Greet ${name}`,
};
const good = '{"hi":"Hello"}';
const replies: Record<ProviderId, object> = {
  claude: {
    content: [{ type: "thinking" }, { type: "text", text: good }],
    usage: { input_tokens: 1e6, output_tokens: 1e6 },
  },
  openai: {
    output: [{ type: "reasoning" }, { type: "message", content: [{ type: "output_text", text: good }] }],
    usage: { input_tokens: 1e6, output_tokens: 1e6 },
  },
  gemini: {
    candidates: [{ content: { parts: [{ thought: true, text: "hmm" }, { text: good }] } }],
    usageMetadata: { promptTokenCount: 1e6, candidatesTokenCount: 6e5, thoughtsTokenCount: 4e5 },
  },
};
const ids = Object.keys(PROVIDERS) as ProviderId[];

const serve = (body: unknown, status = 200) => {
  const fetch = vi.fn(async (_url: string, _init: RequestInit) => new Response(JSON.stringify(body), { status }));
  vi.stubGlobal("fetch", fetch);
  return fetch;
};
const ask = (provider: ProviderId) => askAi(task, "Ada", undefined, { provider, key: "secret-key" });
const failure = (provider: ProviderId) => ask(provider).catch((e: unknown) => (e instanceof AiError ? e.code : e));
afterEach(() => vi.unstubAllGlobals());

describe.each(ids)("%s", (id) => {
  it("sends the question and reads the answer, what it used and what it cost", async () => {
    const fetch = serve(replies[id]);
    const { answer, tokens } = await ask(id);
    expect(answer).toEqual({ hi: "Hello" });
    const [input, output] = PROVIDERS[id].price;
    expect(tokens).toMatchObject({ input: 1e6, output: 1e6 });
    expect(tokens.cost).toBeCloseTo(input + output);

    const [url, init] = fetch.mock.calls[0]!;
    const sent = JSON.stringify(JSON.parse(init.body as string));
    expect(sent).toContain("Greet Ada");
    expect(sent).toContain("Be brief.");
    expect(sent).toContain('"additionalProperties":false');
    expect(sent).not.toContain("$schema");
    // The key goes in a header, never in the address or the body, where it could end up in a log.
    expect(url + sent).not.toContain("secret-key");
    expect(JSON.stringify(init.headers)).toContain("secret-key");
  });

  it("gives no answer when the AI declines or is cut short", async () => {
    serve(id === "gemini" ? { candidates: [{ finishReason: "RECITATION" }] } : {});
    expect((await ask(id)).answer).toBeNull();
    serve(JSON.parse(JSON.stringify(replies[id]).replaceAll('Hello\\"}', "Hel")));
    expect((await ask(id)).answer).toBeNull();
  });

  it("knows a brief problem from a lasting one", async () => {
    serve({}, 503);
    expect(await failure(id)).toBe("busy");
    serve({}, 429);
    expect(await failure(id)).toBe("busy");
    serve({}, 400);
    expect(await failure(id)).toBe("failed");
    vi.stubGlobal("fetch", () => Promise.reject(new TypeError("Failed to fetch")));
    expect(await failure(id)).toBe("busy");
  });
});

it.each([
  ["claude", 401, { error: { message: "invalid x-api-key" } }, "bad-key"],
  ["claude", 400, { error: { message: "Your credit balance is too low" } }, "no-credit"],
  ["openai", 401, { error: { message: "Incorrect API key provided" } }, "bad-key"],
  ["openai", 429, { error: { code: "credit_balance_exhausted" } }, "no-credit"],
  ["openai", 403, { error: { message: "Country, region, or territory not supported" } }, "region"],
  ["gemini", 400, { error: { message: "API key not valid. Please pass a valid API key." } }, "bad-key"],
  ["gemini", 400, { error: { message: "User location is not supported for the API use." } }, "region"],
  ["gemini", 429, { error: { details: [{ quotaId: "GenerateRequestsPerDayPerProject-FreeTier" }] } }, "limit"],
  ["gemini", 429, { error: { details: [{ quotaId: "GenerateRequestsPerMinutePerProject-FreeTier" }] } }, "busy"],
] as const)("%s %i means the right thing", async (id, status, body, code) => {
  serve(body, status);
  expect(await failure(id)).toBe(code);
});

it("asks nobody when nothing is connected", async () => {
  const fetch = serve({});
  await expect(askAi(task, "Ada", undefined, null)).rejects.toMatchObject({ code: "no-key" });
  expect(fetch).not.toHaveBeenCalled();
});

it("only makes schemas that all three accept", () => {
  for (const schema of [GuideAnswer, DetailAnswer, TidyAnswer]) {
    const check = (node: unknown) => {
      if (Array.isArray(node)) return node.forEach(check);
      if (typeof node !== "object" || node === null) return;
      expect(node).not.toHaveProperty("minimum");
      const { type, properties, required, additionalProperties } = node as Record<string, unknown>;
      if (type === "object") {
        expect(additionalProperties).toBe(false);
        expect(required).toEqual(Object.keys(properties as object));
      }
      Object.values(node).forEach(check);
    };
    check(z.toJSONSchema(schema));
  }
});

it("tells the services' keys apart", () => {
  const match = (key: string) => ids.filter((id) => PROVIDERS[id].looksLike.test(key));
  expect(match("sk-ant-api03-x")).toEqual(["claude"]);
  expect(match("sk-proj-x")).toEqual(["openai"]);
  expect(match("AIzaSyX")).toEqual(["gemini"]);
});

it("ignores a stored connection that makes no sense", () => {
  expect(parseConnection('{"provider":"claude","key":"k"}')).toEqual({ provider: "claude", key: "k" });
  for (const bad of [null, "", "{", "null", '{"provider":"toString","key":"k"}', '{"provider":"claude","key":""}']) {
    expect(parseConnection(bad)).toBeNull();
  }
});
