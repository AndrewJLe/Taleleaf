// Turns words into speech on the reader's own device, away from the page so that it never holds the page up.
//
// Based on pocket-tts-js 0.1.0 (src/worker.js), MIT, see LICENSE.txt. What TaleLeaf changed: everything is fetched
// from one fixed version of the model, each file is held in memory once while it's saved, one voice is kept at a time,
// the decoder starts from the state the model asks for, long sentences are cut at a pause, copying voices is left out, and a new request can take over from the last one.
//
// The model and voices are Kyutai's Pocket TTS, CC BY 4.0: https://huggingface.co/kyutai/pocket-tts

import { SentencePieceTokenizer } from "./tokenizer.js";

const MODEL =
  "https://huggingface.co/vlapky/pocket-tts-onnx/resolve/c469236dbc5f68287fa2fbf175b66de3b80123af/onnx/english_2026-04/";
/** Kyutai's own voices, one file each. */
const VOICES =
  "https://huggingface.co/kyutai/pocket-tts-without-voice-cloning/resolve/0fc18535ef60b43603130f82832a2b6dbbe6b04b/languages/english_2026-04/embeddings/";
const RUNTIME = new URL("./ort/", import.meta.url).href;
/** Has to match KEPT in src/lib/use-narrator.ts. */
const KEPT = "taleleaf-narrator-v1";
const MODELS = ["text_conditioner", "flow_lm_main", "flow_lm_flow", "mimi_decoder"];

const MAX_FRAMES = 500;
const TEMPERATURE = 0.7;
const EOS_THRESHOLD = -4.0;
/** Frames in the first piece of sound, which is small so that it starts soon, and in the rest. */
const FIRST = 3;
const USUAL = 12;

let ort;
let bundleMetadata;
let tokenizer;
let sessions;
let voice = { name: null, state: null };
/** Goes up when what's being said should stop. */
let turn = 0;

const post = (message, transfer = []) => self.postMessage(message, transfer);

// ----- files -----

const arrived = new Map();
function tell(name, bytes) {
  arrived.set(name, bytes);
  post({ type: "progress", loaded: [...arrived.values()].reduce((a, b) => a + b, 0) });
}

/** A file from this device if it's been fetched before, or else from the internet, which then keeps it. */
async function file(name, url = MODEL + name) {
  const cache = await caches.open(KEPT).catch(() => null);
  const kept = await cache?.match(url);
  if (kept) {
    const bytes = new Uint8Array(await kept.arrayBuffer());
    tell(name, bytes.length);
    return bytes;
  }
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${name}: ${response.status}`);
  const size = Number(response.headers.get("content-length")) || 0;
  let bytes = new Uint8Array(size);
  let at = 0;
  const reader = response.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    // The size is only a hint, as it's the packed one if the file was sent packed.
    if (at + value.length > bytes.length) {
      const bigger = new Uint8Array(Math.max(bytes.length * 2, at + value.length));
      bigger.set(bytes.subarray(0, at));
      bytes = bigger;
    }
    bytes.set(value, at);
    at += value.length;
    tell(name, at);
  }
  if (at < bytes.length) {
    const short = response.headers.get("content-encoding") === null && at < size;
    if (short) throw new Error(`${name}: stopped early`);
    bytes = bytes.slice(0, at);
  }
  // With no room left it still works, and is fetched again next time.
  await cache?.put(url, new Response(bytes)).catch(() => {});
  return bytes;
}

// ----- tensors, as in pocket-tts-js -----

function makeFilledArray(shape, dtype, fill) {
    const size = shape.reduce((a, b) => a * b, 1);
    if (dtype === "int64") return new BigInt64Array(size);
    if (dtype === "bool") return new Uint8Array(size).fill(fill === "ones" ? 1 : 0);
    const data = new Float32Array(size);
    if (fill === "nan") data.fill(NaN);
    else if (fill === "ones") data.fill(1);
    return data;
}

function createTensor(dtype, data, dims) {
    return new ort.Tensor(dtype, data, dims);
}

function initStateFromManifest(manifest) {
    const state = {};
    for (const entry of manifest) {
        state[entry.input_name] = createTensor(
            entry.dtype,
            makeFilledArray(entry.shape, entry.dtype, entry.fill),
            entry.shape
        );
    }
    return state;
}

function updateStateFromManifestOutputs(state, result, manifest) {
    for (const entry of manifest) {
        state[entry.input_name] = result[entry.output_name];
    }
}

function groupVoiceRecordByModule(record) {
    const grouped = {};
    for (const [key, value] of Object.entries(record)) {
        const slash = key.indexOf("/");
        if (slash === -1) continue;
        const moduleName = key.slice(0, slash);
        const tensorKey = key.slice(slash + 1);
        if (!grouped[moduleName]) grouped[moduleName] = {};
        grouped[moduleName][tensorKey] = value;
    }
    return grouped;
}

function adaptTypedArray(source, entry) {
    const targetShape = entry.shape;
    const targetSize = targetShape.reduce((a, b) => a * b, 1);
    const target = makeFilledArray(targetShape, entry.dtype, entry.fill);

    const cast = (src) => {
        if (entry.dtype === "int64") return new BigInt64Array(src);
        if (entry.dtype === "bool") return new Uint8Array(src);
        return new Float32Array(src);
    };

    if (source.shape.length === targetShape.length) {
        if (source.shape.every((dim, idx) => dim === targetShape[idx])) return cast(source.data);
    }
    if (source.data.length === targetSize) return cast(source.data);
    if (source.shape.length !== targetShape.length) return target;

    const strides = [];
    let stride = 1;
    for (let i = source.shape.length - 1; i >= 0; i--) {
        strides[i] = stride;
        stride *= source.shape[i];
    }
    const indices = new Array(source.shape.length).fill(0);
    const maxIndices = source.shape.map((dim, idx) => Math.min(dim, targetShape[idx]));

    function targetIndex(coords) {
        let idx = 0;
        let tStride = 1;
        for (let i = targetShape.length - 1; i >= 0; i--) {
            idx += coords[i] * tStride;
            tStride *= targetShape[i];
        }
        return idx;
    }

    let done = false;
    while (!done) {
        let sourceIdx = 0;
        for (let i = 0; i < indices.length; i++) sourceIdx += indices[i] * strides[i];
        target[targetIndex(indices)] = source.data[sourceIdx];
        for (let dim = indices.length - 1; dim >= 0; dim--) {
            indices[dim] += 1;
            if (indices[dim] < maxIndices[dim]) break;
            indices[dim] = 0;
            if (dim === 0) done = true;
        }
    }
    return target;
}

function deriveStep(moduleState) {
    if (moduleState.step) {
        return { data: BigInt64Array.from([BigInt(moduleState.step.data[0])]), shape: [1], dtype: "int64" };
    }
    if (moduleState.offset && !moduleState.end_offset) {
        return { data: BigInt64Array.from([BigInt(moduleState.offset.data[0])]), shape: [1], dtype: "int64" };
    }
    if (moduleState.current_end) {
        return { data: BigInt64Array.from([BigInt(moduleState.current_end.shape[0])]), shape: [1], dtype: "int64" };
    }
    return { data: BigInt64Array.from([0n]), shape: [1], dtype: "int64" };
}

function stateFromVoiceRecord(record) {
    const grouped = groupVoiceRecordByModule(record);
    const state = initStateFromManifest(bundleMetadata.flow_lm_state_manifest);
    for (const entry of bundleMetadata.flow_lm_state_manifest) {
        const moduleState = grouped[entry.module] || {};
        let source = moduleState[entry.key];
        if (!source && entry.key === "step") source = deriveStep(moduleState);
        if (!source) continue;
        const data = adaptTypedArray(source, entry);
        state[entry.input_name] = createTensor(entry.dtype, data, entry.shape);
    }
    return state;
}

// ----- getting ready -----

async function load() {
  const runtime = await import(`${RUNTIME}ort.wasm.min.mjs`);
  ort = runtime.default ?? runtime;
  ort.env.wasm.wasmPaths = RUNTIME;
  // Several threads need a page that's shut off from other sites, and have been seen to hang in Safari.
  ort.env.wasm.numThreads = 1;
  bundleMetadata = JSON.parse(new TextDecoder().decode(await file("bundle.json")));
  tokenizer = SentencePieceTokenizer.fromBytes(await file(bundleMetadata.tokenizer_file));
  const ready = {};
  // One after another, so that only one is held in memory twice.
  for (const name of MODELS) {
    ready[name] = await ort.InferenceSession.create(await file(`${name}_int8.onnx`), {
      executionProviders: ["wasm"],
      graphOptimizationLevel: "all",
    });
  }
  sessions = ready;
}

let loading = null;
const ready = () =>
  (loading ??= load().catch((error) => {
    loading = null;
    throw error;
  }));

/** What's in a safetensors file: a list of what it holds, then the numbers themselves. */
function readTensors({ buffer }) {
  const size = Number(new DataView(buffer).getBigUint64(0, true));
  const { __metadata__: _, ...list } = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 8, size)));
  return Object.fromEntries(
    Object.entries(list).map(([key, { dtype, shape, data_offsets: [from, to] }]) => {
      const bytes = buffer.slice(8 + size + from, 8 + size + to);
      if (dtype === "F32") return [key, { data: new Float32Array(bytes), shape, dtype: "float32" }];
      if (dtype === "I64") return [key, { data: new BigInt64Array(bytes), shape, dtype: "int64" }];
      throw new Error(`Unsupported kind: ${dtype}`);
    }),
  );
}

async function useVoice(name) {
  if (voice.name === name) return;
  voice = { name: null, state: null };
  // Only the voice in use counts towards what's been fetched.
  const record = readTensors(await file("voice", `${VOICES}${name}.safetensors`));
  voice = { name, state: stateFromVoiceRecord(record) };
}

// ----- speaking -----

/** What to say at a time. The model can only hold so much, so anything longer is cut at a pause or between words. */
function pieces(text) {
  const most = Number(bundleMetadata.max_token_per_chunk || 50);
  const fits = (words) => tokenizer.encodeIds(words).length <= most;
  const all = [];
  let now = "";
  for (const part of text.split(/(?<=[,;:.!?]["']?)\s+/)) {
    if (now && fits(`${now} ${part}`)) {
      now += ` ${part}`;
      continue;
    }
    if (now) all.push(now);
    now = "";
    for (const word of part.split(/\s+/)) {
      if (now && !fits(`${now} ${word}`)) {
        all.push(now);
        now = "";
      }
      now = now ? `${now} ${word}` : word;
    }
  }
  if (now) all.push(now);
  return all.map((p) => {
    const words = p[0].toUpperCase() + p.slice(1);
    return /[\p{L}\p{N}]$/u.test(words) ? `${words}.` : words;
  });
}

function noise(size) {
  const spread = Math.sqrt(TEMPERATURE);
  return Float32Array.from({ length: size }, () => {
    const u = 1 - Math.random();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * Math.random()) * spread;
  });
}

async function say(id, text, mine) {
  const { latent_dim: latentDim, conditioning_dim: conditioningDim } = bundleMetadata;
  const float = (data, dims) => createTensor("float32", data, dims);
  const noSound = float(new Float32Array(0), [1, 0, latentDim]);
  const noWords = float(new Float32Array(0), [1, 0, conditioningDim]);
  let first = true;

  for (const piece of pieces(text)) {
    const state = { ...voice.state };
    const sound = initStateFromManifest(bundleMetadata.mimi_state_manifest);
    const ids = tokenizer.encodeIds(piece);
    const tokens = createTensor("int64", BigInt64Array.from(ids, BigInt), [1, ids.length]);
    const conditioner = sessions.text_conditioner;
    const words = (await conditioner.run({ token_ids: tokens }))[conditioner.outputNames[0]];
    updateStateFromManifestOutputs(
      state,
      await sessions.flow_lm_main.run({
        sequence: noSound,
        text_embeddings: float(words.data, [1, ids.length, conditioningDim]),
        ...state,
      }),
      bundleMetadata.flow_lm_state_manifest,
    );

    // Very short pieces need a little longer to finish.
    const after = bundleMetadata.model_recommended_frames_after_eos ?? (piece.split(/\s+/).length <= 4 ? 3 : 1);
    let latest = float(new Float32Array(latentDim).fill(NaN), [1, 1, latentDim]);
    let waiting = [];
    let ended = null;
    for (let step = 0; step < MAX_FRAMES; step++) {
      // Lets a message in, such as one to stop.
      if (step % 4 === 0) await new Promise((resolve) => setTimeout(resolve, 0));
      if (mine !== turn) return;
      const result = await sessions.flow_lm_main.run({ sequence: latest, text_embeddings: noWords, ...state });
      updateStateFromManifestOutputs(state, result, bundleMetadata.flow_lm_state_manifest);
      if (ended === null && result.eos_logit.data[0] > EOS_THRESHOLD) ended = step;
      const over = (ended !== null && step >= ended + after) || step === MAX_FRAMES - 1;

      const x = noise(latentDim);
      const { flow_dir } = await sessions.flow_lm_flow.run({
        c: result.conditioning,
        s: float(new Float32Array([0]), [1, 1]),
        t: float(new Float32Array([1]), [1, 1]),
        x: float(x, [1, latentDim]),
      });
      const frame = x.map((value, i) => value + flow_dir.data[i]);
      waiting.push(frame);
      latest = float(frame, [1, 1, latentDim]);

      if (over || waiting.length >= (first ? FIRST : USUAL)) {
        const latent = new Float32Array(waiting.length * latentDim);
        waiting.forEach((one, i) => latent.set(one, i * latentDim));
        const decoder = sessions.mimi_decoder;
        const made = await decoder.run({ latent: float(latent, [1, waiting.length, latentDim]), ...sound });
        updateStateFromManifestOutputs(sound, made, bundleMetadata.mimi_state_manifest);
        waiting = [];
        first = false;
        if (mine !== turn) return;
        const audio = new Float32Array(made[decoder.outputNames[0]].data);
        post({ type: "sound", id, audio }, [audio.buffer]);
      }
      if (over) break;
    }
  }
}

// ----- messages -----

/** One thing at a time, in the order asked. */
let line = Promise.resolve();

self.onmessage = ({ data }) => {
  if (data.type === "stop") {
    turn++;
    return;
  }
  const mine = turn;
  line = line.then(async () => {
    if (mine !== turn && data.type === "say") return;
    try {
      // Nothing more is fetched for a voice that's been changed since.
      if (data.type === "voice" && mine !== turn) return;
      await ready();
      if (data.type === "voice") {
        await useVoice(data.name);
        post({ type: "voice", name: data.name, rate: Number(bundleMetadata.sample_rate) });
      } else {
        const began = performance.now();
        await say(data.id, data.text, mine);
        if (mine === turn) post({ type: "said", id: data.id, took: (performance.now() - began) / 1000 });
      }
    } catch (error) {
      post({ type: "error", message: String(error?.message ?? error) });
    }
  });
};
