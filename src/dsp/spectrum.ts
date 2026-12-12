/**
 * WaveNote DSP Core - Averaged Magnitude Spectrum
 */

import { FFTResult } from './types';

/**
 * Builds an FFTResult-compatible averaged magnitude spectrum from a list of
 * per-frame single-sided magnitude arrays.
 * Normalizes logMagnitudeDb to the averaged spectrum's peak with a -100 dB floor
 * (matching computeFFT). Fills real/imag with zero arrays.
 */
export function buildAveragedSpectrum(
  frameMagnitudes: Float32Array[],
  fftSize: number,
  sampleRate: number
): FFTResult {
  const numBins = (fftSize >> 1) + 1;
  const magnitude = new Float32Array(numBins);
  const logMagnitudeDb = new Float32Array(numBins);
  const real = new Float32Array(fftSize);
  const imag = new Float32Array(fftSize);
  const binResolution = sampleRate / fftSize;

  if (frameMagnitudes.length === 0) {
    logMagnitudeDb.fill(-100);
    return {
      real,
      imag,
      magnitude,
      logMagnitudeDb,
      fftSize,
      sampleRate,
      binResolution,
    };
  }

  const count = frameMagnitudes.length;
  for (let f = 0; f < count; f++) {
    const frameMag = frameMagnitudes[f];
    const len = Math.min(numBins, frameMag.length);
    for (let k = 0; k < len; k++) {
      magnitude[k] += frameMag[k];
    }
  }

  let maxMag = 1e-12;
  for (let k = 0; k < numBins; k++) {
    magnitude[k] /= count;
    if (magnitude[k] > maxMag) {
      maxMag = magnitude[k];
    }
  }

  for (let k = 0; k < numBins; k++) {
    const normalized = magnitude[k] / maxMag;
    logMagnitudeDb[k] = 20 * Math.log10(Math.max(normalized, 1e-5));
  }

  return {
    real,
    imag,
    magnitude,
    logMagnitudeDb,
    fftSize,
    sampleRate,
    binResolution,
  };
}
