// Puts what runs the narrator's voice where a browser can fetch it. Runs before "dev" and "build".
import { copyFile, mkdir } from "node:fs/promises";

const from = new URL("../node_modules/onnxruntime-web/dist/", import.meta.url);
const to = new URL("../public/narrator/ort/", import.meta.url);
await mkdir(to, { recursive: true });
for (const name of ["ort.wasm.min.mjs", "ort-wasm-simd-threaded.mjs", "ort-wasm-simd-threaded.wasm"]) {
  await copyFile(new URL(name, from), new URL(name, to));
}
