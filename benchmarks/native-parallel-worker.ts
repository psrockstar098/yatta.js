import { checksum, vectorScores } from "../src/native/index";

const dim = 384;
const count = 25_000;
const vectors = new Float32Array(dim * count);
for (let i = 0; i < vectors.length; i++) vectors[i] = Math.sin(i) * 0.05;
const query = new Float32Array(dim).fill(0.05);
const big = new Uint8Array(1024 * 1024).fill(98);

self.onmessage = (e: MessageEvent<number>) => {
  const rounds = e.data;
  let acc = 0;
  for (let r = 0; r < rounds; r++) {
    acc += vectorScores(query, vectors, dim)[0]!;
    acc += Number(checksum(big) % 1000n);
  }
  postMessage(acc);
};
