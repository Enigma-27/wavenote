/**
 * Shared test helpers for Node-based DSP tests (WAV parsing, sample loading).
 */

import * as fs from 'fs';
import * as path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/**
 * Minimal WAV parser (little-endian, mono or multi-channel -> first channel).
 * Supports WAV format 1 (16-bit / 24-bit PCM) and format 3 (32-bit IEEE float).
 */
export function parseWav(buffer: Buffer): { samples: Float32Array; sampleRate: number } {
  if (buffer.toString('ascii', 0, 4) !== 'RIFF') throw new Error('Not a RIFF file');
  if (buffer.toString('ascii', 8, 12) !== 'WAVE') throw new Error('Not a WAVE file');

  let offset = 12;
  let audioFormat = 0;
  let numChannels = 1;
  let sampleRate = 44100;
  let bitsPerSample = 16;
  let dataStart = -1;
  let dataSize = 0;

  while (offset + 8 <= buffer.length) {
    const chunkId = buffer.toString('ascii', offset, offset + 4);
    const chunkSize = buffer.readUInt32LE(offset + 4);
    offset += 8;

    if (chunkId === 'fmt ') {
      audioFormat = buffer.readUInt16LE(offset); // 1 = PCM, 3 = IEEE float
      numChannels = buffer.readUInt16LE(offset + 2);
      sampleRate = buffer.readUInt32LE(offset + 4);
      bitsPerSample = buffer.readUInt16LE(offset + 14);
    } else if (chunkId === 'data') {
      dataStart = offset;
      dataSize = chunkSize;
      break;
    }

    offset += chunkSize;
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
    const bytePos = dataStart + i * bytesPerSample * numChannels;

    if (audioFormat === 3 && bitsPerSample === 32) {
      monoSamples[i] = buffer.readFloatLE(bytePos);
    } else if (audioFormat === 1 && bitsPerSample === 16) {
      monoSamples[i] = buffer.readInt16LE(bytePos) / 32768;
    } else if (audioFormat === 1 && bitsPerSample === 24) {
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

/**
 * Loads and parses a WAV file from public/samples/.
 */
export function loadSampleWav(filename: string): { samples: Float32Array; sampleRate: number } {
  const wavPath = path.resolve(__dirname, '../../public/samples', filename);
  if (!fs.existsSync(wavPath)) {
    throw new Error(`WAV file not found at ${wavPath}. Run the project setup first.`);
  }
  const buffer = fs.readFileSync(wavPath);
  return parseWav(buffer);
}
