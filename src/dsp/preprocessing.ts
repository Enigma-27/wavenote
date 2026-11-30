/**
 * WaveNote DSP Core - Preprocessing
 * 
 * Handles:
 * - Stereo/Multichannel to Mono downmixing
 * - DC component removal
 * - RMS calculation & silence detection
 * - Frame slicing with Hann windowing
 */

import { PreprocessedAudio, PreprocessingOptions, WindowedFrame } from './types';

/**
 * Converts multichannel Float32Array channel buffers into a single mono Float32Array.
 * If audioBuffer has multiple channels, averages them: Mono = (L + R) / 2
 */
export function convertToMono(channelData: Float32Array[]): Float32Array {
  if (channelData.length === 0) {
    return new Float32Array(0);
  }
  if (channelData.length === 1) {
    return new Float32Array(channelData[0]);
  }

  const numSamples = channelData[0].length;
  const mono = new Float32Array(numSamples);
  const numChannels = channelData.length;
  const factor = 1.0 / numChannels;

  for (let i = 0; i < numSamples; i++) {
    let sum = 0;
    for (let c = 0; c < numChannels; c++) {
      sum += channelData[c][i];
    }
    mono[i] = sum * factor;
  }

  return mono;
}

/**
 * Computes the Root-Mean-Square (RMS) amplitude of audio samples.
 */
export function computeRms(samples: Float32Array, start = 0, length = samples.length): number {
  if (length <= 0) return 0;
  let sumSquares = 0;
  const end = Math.min(start + length, samples.length);
  const count = end - start;
  if (count <= 0) return 0;

  for (let i = start; i < end; i++) {
    sumSquares += samples[i] * samples[i];
  }
  return Math.sqrt(sumSquares / count);
}

/**
 * Removes the DC component (mean offset) from the signal: x'[n] = x[n] - mean(x)
 */
export function removeDcOffset(samples: Float32Array): Float32Array {
  const n = samples.length;
  if (n === 0) return samples;

  let sum = 0;
  for (let i = 0; i < n; i++) {
    sum += samples[i];
  }
  const mean = sum / n;

  const result = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    result[i] = samples[i] - mean;
  }
  return result;
}

/**
 * Preprocesses raw audio samples: converts/verifies mono, computes duration,
 * removes DC bias, and determines overall silence.
 */
export function preprocessSignal(
  rawSamples: Float32Array,
  sampleRate: number,
  options: PreprocessingOptions = {}
): PreprocessedAudio {
  const { removeDC = true, silenceThresholdRms = 0.005 } = options;

  let samples = rawSamples;
  if (removeDC) {
    samples = removeDcOffset(samples);
  }

  const rms = computeRms(samples);
  const isSilent = rms < silenceThresholdRms || samples.length === 0;
  const duration = sampleRate > 0 ? samples.length / sampleRate : 0;

  return {
    samples,
    sampleRate,
    duration,
    rms,
    isSilent,
  };
}

/**
 * Generates a precomputed Hann window of size N:
 * w[n] = 0.5 * (1 - cos(2 * pi * n / (N - 1)))
 */
export function createHannWindow(size: number): Float32Array {
  const window = new Float32Array(size);
  if (size <= 1) {
    window.fill(1);
    return window;
  }
  const factor = (2 * Math.PI) / (size - 1);
  for (let i = 0; i < size; i++) {
    window[i] = 0.5 * (1 - Math.cos(factor * i));
  }
  return window;
}

/**
 * Slices the audio into overlapping windowed frames.
 * Applies Hann window and calculates per-frame RMS and silence status.
 */
export function sliceIntoFrames(
  samples: Float32Array,
  frameSize: number,
  hopSize: number,
  sampleRate: number,
  silenceThresholdRms = 0.008
): WindowedFrame[] {
  const frames: WindowedFrame[] = [];
  const totalSamples = samples.length;
  if (totalSamples === 0) {
    return frames;
  }
  const window = createHannWindow(frameSize);

  if (totalSamples < frameSize) {
    // Pad with zeros if recording is shorter than one frame
    const padded = new Float32Array(frameSize);
    padded.set(samples);
    const rms = computeRms(padded);
    const windowed = new Float32Array(frameSize);
    for (let j = 0; j < frameSize; j++) {
      windowed[j] = padded[j] * window[j];
    }
    frames.push({
      samples: windowed,
      rms,
      isSilent: rms < silenceThresholdRms,
      timeOffset: 0,
    });
    return frames;
  }

  for (let offset = 0; offset + frameSize <= totalSamples; offset += hopSize) {
    const rawSlice = samples.subarray(offset, offset + frameSize);
    const rms = computeRms(rawSlice);
    const isSilent = rms < silenceThresholdRms;

    const windowedSamples = new Float32Array(frameSize);
    for (let j = 0; j < frameSize; j++) {
      windowedSamples[j] = rawSlice[j] * window[j];
    }

    frames.push({
      samples: windowedSamples,
      rms,
      isSilent,
      timeOffset: offset / sampleRate,
    });
  }

  return frames;
}
