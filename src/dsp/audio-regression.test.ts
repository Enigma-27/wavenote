/**
 * WaveNote Audio Regression Test
 *
 * Parses public/samples/02_multinote_Sa_Ga_Pa_Sa.wav directly in Node
 * (no Web Audio API), runs analyzeAudioSignal, and asserts:
 *   - Distinct rounded pitches include ~240, ~302, ~360 Hz (within 3 Hz)
 *   - Tonic status is not 'uncertain'
 *
 * Supports WAV format 1 (16-bit PCM) and format 3 (32-bit IEEE float).
 */

import { describe, it, expect } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';
import { fileURLToPath } from 'url';
import { analyzeAudioSignal } from './analyzer';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// ---------------------------------------------------------------------------
// Minimal WAV parser (little-endian, mono or multi-channel → first channel)
// ---------------------------------------------------------------------------
function parseWav(buffer: Buffer): { samples: Float32Array; sampleRate: number } {
  // Validate RIFF/WAVE header
  if (buffer.toString('ascii', 0, 4) !== 'RIFF') throw new Error('Not a RIFF file');
  if (buffer.toString('ascii', 8, 12) !== 'WAVE') throw new Error('Not a WAVE file');

  let offset = 12;
  let audioFormat = 0;
  let numChannels = 1;
  let sampleRate = 44100;
  let bitsPerSample = 16;
  let dataStart = -1;
  let dataSize = 0;

  // Walk chunks
  while (offset + 8 <= buffer.length) {
    const chunkId = buffer.toString('ascii', offset, offset + 4);
    const chunkSize = buffer.readUInt32LE(offset + 4);
    offset += 8;

    if (chunkId === 'fmt ') {
      audioFormat = buffer.readUInt16LE(offset);      // 1 = PCM, 3 = IEEE float
      numChannels = buffer.readUInt16LE(offset + 2);
      sampleRate = buffer.readUInt32LE(offset + 4);
      // blockAlign = buffer.readUInt16LE(offset + 12);
      bitsPerSample = buffer.readUInt16LE(offset + 14);
    } else if (chunkId === 'data') {
      dataStart = offset;
      dataSize = chunkSize;
      break; // data chunk follows immediately
    }

    offset += chunkSize;
    // Keep 2-byte alignment
    if (chunkSize % 2 !== 0) offset += 1;
  }

  if (dataStart === -1) throw new Error('No data chunk found in WAV');
  if (audioFormat !== 1 && audioFormat !== 3) {
    throw new Error(`Unsupported WAV format: ${audioFormat}. Expected 1 (PCM) or 3 (float).`);
  }

  const bytesPerSample = bitsPerSample / 8;
  const totalSamples = Math.floor(dataSize / (bytesPerSample * numChannels));
  const monoSamples = new Float32Array(totalSamples);

  for (let i = 0; i < totalSamples; i++) {
    // Read first channel only (stride by numChannels)
    const bytePos = dataStart + i * bytesPerSample * numChannels;

    if (audioFormat === 3 && bitsPerSample === 32) {
      monoSamples[i] = buffer.readFloatLE(bytePos);
    } else if (audioFormat === 1 && bitsPerSample === 16) {
      monoSamples[i] = buffer.readInt16LE(bytePos) / 32768;
    } else if (audioFormat === 1 && bitsPerSample === 24) {
      // 24-bit PCM: read 3 bytes, sign-extend
      const lo = buffer.readUInt8(bytePos);
      const mi = buffer.readUInt8(bytePos + 1);
      const hi = buffer.readInt8(bytePos + 2);
      monoSamples[i] = ((hi << 16) | (mi << 8) | lo) / 8388608;
    } else {
      throw new Error(`Unsupported bit depth ${bitsPerSample} for format ${audioFormat}`);
    }
  }

  return { samples: monoSamples, sampleRate };
}

// ---------------------------------------------------------------------------
// Helper: given an array of pitches, return the set of "rounded to nearest 5"
// pitch clusters (simple approach: round each pitch and deduplicate within 5 Hz)
// ---------------------------------------------------------------------------
function distinctPitchClusters(pitches: number[], toleranceHz = 10): number[] {
  const sorted = [...pitches].sort((a, b) => a - b);
  const clusters: number[] = [];
  for (const p of sorted) {
    if (clusters.length === 0 || p - clusters[clusters.length - 1] > toleranceHz) {
      clusters.push(p);
    }
  }
  return clusters;
}

// ---------------------------------------------------------------------------
// Test
// ---------------------------------------------------------------------------
describe('Audio regression: 02_multinote_Sa_Ga_Pa_Sa.wav', () => {
  it('detects pitches ~240, ~302, ~360 Hz and a non-uncertain tonic', () => {
    const wavPath = path.resolve(
      __dirname,
      '../../public/samples/02_multinote_Sa_Ga_Pa_Sa.wav'
    );

    if (!fs.existsSync(wavPath)) {
      throw new Error(`WAV file not found at ${wavPath}. Run the project setup first.`);
    }

    const buffer = fs.readFileSync(wavPath);
    const { samples, sampleRate } = parseWav(buffer);

    expect(samples.length).toBeGreaterThan(0);

    const report = analyzeAudioSignal(samples, sampleRate);

    // Collect all reliable pitched frames
    const reliablePitches = report.frames
      .filter((f) => !f.isSilent && f.pitch?.isReliable)
      .map((f) => Math.round(f.pitch!.frequency));

    expect(reliablePitches.length).toBeGreaterThan(0);

    // Cluster into distinct notes
    const clusters = distinctPitchClusters(reliablePitches);

    const TOLERANCE = 3; // Hz
    const EXPECTED = [240, 302, 360];

    for (const target of EXPECTED) {
      const found = clusters.some((c) => Math.abs(c - target) <= TOLERANCE);
      expect(
        found,
        `Expected a pitch cluster near ${target} Hz. Got clusters: [${clusters.join(', ')}]`
      ).toBe(true);
    }

    // Tonic must not be uncertain
    const tonicStatus = report.summary.estimatedTonic.status;
    expect(
      tonicStatus,
      `Expected tonic status to be 'identified' or 'tentative', got '${tonicStatus}'`
    ).not.toBe('uncertain');
  });
});
