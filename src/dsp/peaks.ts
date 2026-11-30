/**
 * WaveNote DSP Core - Spectral Peak Detection
 * 
 * Implements:
 * - Local maxima detection on single-sided magnitude spectrum.
 * - Sub-bin peak refinement via parabolic interpolation (Julius O. Smith method):
 *     delta = 0.5 * (alpha - gamma) / (alpha - 2*beta + gamma)
 *     refinedBin = k + delta
 *     refinedFrequency = refinedBin * (sampleRate / fftSize)
 * - Magnitude thresholding (absolute and relative to peak maximum).
 * - Peak ranking in descending order of magnitude.
 */

import { FFTResult, SpectralPeak } from './types';

export interface PeakDetectionOptions {
  minFrequencyHz?: number;
  maxFrequencyHz?: number;
  thresholdDb?: number; // relative to max peak, e.g. -45 dB
  maxPeaks?: number;
}

/**
 * Parabolic interpolation around peak index k:
 * beta = magnitude[k]
 * alpha = magnitude[k - 1]
 * gamma = magnitude[k + 1]
 * returns refined bin offset delta in range [-0.5, 0.5] and interpolated magnitude
 */
export function parabolicInterpolation(
  alpha: number,
  beta: number,
  gamma: number
): { delta: number; refinedMagnitude: number } {
  const denominator = alpha - 2 * beta + gamma;
  if (Math.abs(denominator) < 1e-12) {
    return { delta: 0, refinedMagnitude: beta };
  }

  const delta = (0.5 * (alpha - gamma)) / denominator;
  // Clamped to valid range [-0.5, 0.5]
  const clampedDelta = Math.max(-0.5, Math.min(0.5, delta));
  const refinedMagnitude = beta - 0.25 * (alpha - gamma) * clampedDelta;

  return { delta: clampedDelta, refinedMagnitude: Math.max(0, refinedMagnitude) };
}

/**
 * Finds dominant spectral peaks in an FFT result.
 */
export function findSpectralPeaks(
  fftResult: FFTResult,
  options: PeakDetectionOptions = {}
): SpectralPeak[] {
  const {
    minFrequencyHz = 50,
    maxFrequencyHz = 4000,
    thresholdDb = -45,
    maxPeaks = 10,
  } = options;

  const { magnitude, logMagnitudeDb, sampleRate, fftSize, binResolution } = fftResult;
  const numBins = magnitude.length;

  const minBin = Math.max(1, Math.floor(minFrequencyHz / binResolution));
  const maxBin = Math.min(numBins - 2, Math.ceil(maxFrequencyHz / binResolution));

  const candidatePeaks: SpectralPeak[] = [];

  for (let k = minBin; k <= maxBin; k++) {
    const currentMag = magnitude[k];
    const currentDb = logMagnitudeDb[k];

    // Local peak condition: greater than immediate neighbors
    if (currentMag > magnitude[k - 1] && currentMag > magnitude[k + 1]) {
      // Threshold check: must be above relative threshold in dB
      if (currentDb >= thresholdDb) {
        // Apply parabolic interpolation
        const { delta, refinedMagnitude } = parabolicInterpolation(
          magnitude[k - 1],
          currentMag,
          magnitude[k + 1]
        );

        const refinedBin = k + delta;
        const refinedFreq = refinedBin * binResolution;

        candidatePeaks.push({
          binIndex: k,
          frequency: refinedFreq,
          magnitude: refinedMagnitude,
          magnitudeDb: currentDb,
        });
      }
    }
  }

  // Rank candidate peaks in descending order of magnitude
  candidatePeaks.sort((a, b) => b.magnitude - a.magnitude);

  return candidatePeaks.slice(0, maxPeaks);
}
