// Pure-JS sine tone WAV generator — no ffmpeg, no network, no dependencies.
// Used to synthesize technical placeholder audio (dev test tones, response
// library placeholders, and mock TTS provider) so the audio pipeline is
// verifiable without real recordings.

import { createRequire } from "node:module";
import { writeFile, mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const SAMPLE_RATE = 44100;

/** Distinct frequency per response category so each placeholder is aurally unique. */
const CATEGORY_FREQUENCY = {
  introduction: 440,
  conference: 523,
  create: 587,
  speaker: 659,
  transitions: 698,
  announcement: 784,
  closing: 880,
  "audience-engagement": 415,
  entertainment: 349,
  general: 494,
};

/**
 * @param {{ frequencyHz?: number, durationSeconds?: number, fadeSeconds?: number, amplitude?: number }} opts
 * @returns {Buffer} a complete 16-bit PCM mono WAV file
 */
export function createToneWavBuffer({
  frequencyHz = 440,
  durationSeconds = 2,
  fadeSeconds = 0.05,
  amplitude = 0.4,
} = {}) {
  const numSamples = Math.floor(SAMPLE_RATE * durationSeconds);
  const fadeSamples = Math.floor(SAMPLE_RATE * fadeSeconds);
  const dataSize = numSamples * 2; // 16-bit mono
  const buffer = Buffer.alloc(44 + dataSize);

  buffer.write("RIFF", 0, "ascii");
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write("WAVE", 8, "ascii");
  buffer.write("fmt ", 12, "ascii");
  buffer.writeUInt32LE(16, 16); // fmt chunk size
  buffer.writeUInt16LE(1, 20); // PCM
  buffer.writeUInt16LE(1, 22); // mono
  buffer.writeUInt32LE(SAMPLE_RATE, 24);
  buffer.writeUInt32LE(SAMPLE_RATE * 2, 28); // byte rate
  buffer.writeUInt16LE(2, 32); // block align
  buffer.writeUInt16LE(16, 34); // bits per sample
  buffer.write("data", 36, "ascii");
  buffer.writeUInt32LE(dataSize, 40);

  for (let i = 0; i < numSamples; i++) {
    const t = i / SAMPLE_RATE;
    let envelope = 1;
    if (i < fadeSamples) envelope = i / fadeSamples;
    else if (i > numSamples - fadeSamples) envelope = (numSamples - i) / fadeSamples;

    const sample = Math.sin(2 * Math.PI * frequencyHz * t) * amplitude * envelope;
    buffer.writeInt16LE(Math.round(sample * 32767), 44 + i * 2);
  }

  return buffer;
}

async function main() {
  const root = dirname(dirname(fileURLToPath(import.meta.url)));
  const responses = require("../src/data/responses.json");
  const outDir = join(root, "public", "audio", "responses");
  await mkdir(outDir, { recursive: true });

  for (const response of responses) {
    const freq = CATEGORY_FREQUENCY[response.category] ?? 440;
    // Scale duration by text length: ~3s base + ~0.03s per character, capped at 8s
    const duration = Math.min(8, 3 + response.text.length * 0.03);
    const buffer = createToneWavBuffer({ frequencyHz: freq, durationSeconds: duration });
    const filename = `${response.id}.wav`;
    await writeFile(join(outDir, filename), buffer);
    console.log(`  ${filename}  (${freq}Hz, ${duration.toFixed(1)}s)`);
  }

  console.log(`\nGenerated ${responses.length} placeholder WAV files in ${outDir}`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main();
}
