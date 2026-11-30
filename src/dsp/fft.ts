/**
 * WaveNote DSP Core - Fast Fourier Transform (FFT)
 * 
 * Implements:
 * - Cooley-Tukey Radix-2 Decimation-In-Time FFT algorithm.
 * - Bit-reversal permutation.
 * - Magnitude calculation: |X[k]| = sqrt(Re^2 + Im^2) / N.
 * - Normalized logarithmic magnitude in decibels: 20 * log10(|X[k]| + epsilon).
 * - Exact physical frequency mapping: f_k = k * (sampleRate / fftSize).
 */

import { FFTResult } from './types';

/**
 * Ensures a number is a power of 2 >= 2.
 */
export function nextPowerOfTwo(n: number): number {
  if (n <= 2) return 2;
  return 1 << Math.ceil(Math.log2(n));
}

/**
 * Performs in-place Cooley-Tukey Radix-2 FFT.
 * real and imag arrays must have a length of N = 2^m.
 * If invert is true, calculates inverse FFT.
 */
export function radix2FFT(real: Float32Array, imag: Float32Array, invert = false): void {
  const n = real.length;
  if ((n & (n - 1)) !== 0) {
    throw new Error(`FFT size must be a power of 2, received ${n}`);
  }

  // 1. Bit-reversal permutation
  let j = 0;
  for (let i = 0; i < n - 1; i++) {
    if (i < j) {
      const tempR = real[i];
      real[i] = real[j];
      real[j] = tempR;

      const tempI = imag[i];
      imag[i] = imag[j];
      imag[j] = tempI;
    }
    let k = n >> 1;
    while (k <= j) {
      j -= k;
      k >>= 1;
    }
    j += k;
  }

  // 2. Danielson-Lanczos section (butterfly operations)
  const dir = invert ? 1 : -1;
  for (let len = 2; len <= n; len <<= 1) {
    const halfLen = len >> 1;
    const angleStep = (dir * 2 * Math.PI) / len;
    const wStepR = Math.cos(angleStep);
    const wStepI = Math.sin(angleStep);

    for (let i = 0; i < n; i += len) {
      let wR = 1.0;
      let wI = 0.0;

      for (let k = 0; k < halfLen; k++) {
        const uR = real[i + k];
        const uI = imag[i + k];

        const vIdx = i + k + halfLen;
        const vR = real[vIdx] * wR - imag[vIdx] * wI;
        const vI = real[vIdx] * wI + imag[vIdx] * wR;

        real[i + k] = uR + vR;
        imag[i + k] = uI + vI;

        real[vIdx] = uR - vR;
        imag[vIdx] = uI - vI;

        const nextWR = wR * wStepR - wI * wStepI;
        const nextWI = wR * wStepI + wI * wStepR;
        wR = nextWR;
        wI = nextWI;
      }
    }
  }

  // Normalize if inverse FFT
  if (invert) {
    const invN = 1.0 / n;
    for (let i = 0; i < n; i++) {
      real[i] *= invN;
      imag[i] *= invN;
    }
  }
}

/**
 * Computes the forward FFT of audio samples and returns magnitude spectrum.
 * Handles zero-padding up to fftSize if samples.length < fftSize.
 * Returns single-sided spectrum (DC up to Nyquist: N/2 bins).
 */
export function computeFFT(
  samples: Float32Array,
  sampleRate: number,
  targetFftSize?: number
): FFTResult {
  const fftSize = targetFftSize ?? nextPowerOfTwo(samples.length);
  const real = new Float32Array(fftSize);
  const imag = new Float32Array(fftSize);

  // Copy samples with optional zero-padding
  const copyLen = Math.min(samples.length, fftSize);
  real.set(samples.subarray(0, copyLen));

  // Execute radix-2 Cooley-Tukey FFT
  radix2FFT(real, imag, false);

  const numBins = (fftSize >> 1) + 1; // 0 to N/2 inclusive
  const magnitude = new Float32Array(numBins);
  const logMagnitudeDb = new Float32Array(numBins);

  // Window compensation factor for Hann window is ~2.0, and 2.0/N for single-sided spectrum
  const normFactor = 2.0 / fftSize;
  let maxMag = 1e-12;

  for (let k = 0; k < numBins; k++) {
    const re = real[k];
    const im = imag[k];
    const rawMag = Math.sqrt(re * re + im * im);
    // DC (k=0) and Nyquist (k=N/2) don't have conjugate pair doubling
    const scale = k === 0 || k === numBins - 1 ? 1.0 / fftSize : normFactor;
    const mag = rawMag * scale;
    magnitude[k] = mag;
    if (mag > maxMag) maxMag = mag;
  }

  // Convert to dB scale normalized to peak (0 dB reference)
  for (let k = 0; k < numBins; k++) {
    const normalized = magnitude[k] / maxMag;
    // Floor at -100 dB to prevent -Infinity
    const db = 20 * Math.log10(Math.max(normalized, 1e-5));
    logMagnitudeDb[k] = db;
  }

  const binResolution = sampleRate / fftSize;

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
