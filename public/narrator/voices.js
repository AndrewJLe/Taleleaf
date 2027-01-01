// From pocket-tts-js 0.1.0 (src/binary.js), MIT, see LICENSE.txt.
// TaleLeaf: reads one voice and steps over the others, as each one takes several megabytes of memory.

const KINDS = ["float32", "int64", "bool"];

/** One voice from a voices.bin ("PTVB1" format), or null if it isn't there. */
export function readVoice(buffer, wanted) {
  const view = new DataView(buffer);
  const text = new TextDecoder();
  let at = 0;
  const number = (size) => {
    const value = size === 4 ? view.getUint32(at, true) : size === 2 ? view.getUint16(at, true) : view.getUint8(at);
    at += size;
    return value;
  };
  const words = (length) => {
    const value = text.decode(new Uint8Array(buffer, at, length));
    at += length;
    return value;
  };
  if (words(5) !== "PTVB1") throw new Error("Invalid voices.bin header");
  for (let left = number(4); left > 0; left--) {
    const mine = words(number(2)) === wanted;
    const tensors = {};
    for (let more = number(2); more > 0; more--) {
      const key = words(number(2));
      const dtype = KINDS[number(1)];
      if (!dtype) throw new Error("Unsupported voices.bin kind");
      const shape = Array.from({ length: number(1) }, () => number(4));
      const size = number(4);
      if (mine) {
        const bytes = buffer.slice(at, at + size);
        const data =
          dtype === "float32" ? new Float32Array(bytes) : dtype === "int64" ? new BigInt64Array(bytes) : new Uint8Array(bytes);
        tensors[key] = { data, shape, dtype };
      }
      at += size;
    }
    if (mine) return tensors;
  }
  return null;
}
