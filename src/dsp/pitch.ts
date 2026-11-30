/**
 * WaveNote DSP Core - Fundamental Frequency (F0) Estimation
 * 
 * Implements:
 * - Harmonic Salience / Harmonic Product Spectrum (HPS) across integer harmonics (f, 2f, 3f... up to 6f).
 * - Time-domain Normalized Autocorrelation / YIN-style difference function for confirmation.
 * - Robust fundamental detection when the 2nd harmonic has greater magnitude than the fundamental (common in singing/voice).
 * - Confidence estimation and rejection of unvoiced/noisy frames.
 */

import { FFTResult, PitchEstimate, SpectralPeak } from './types';

export interface PitchOptions {
  minF0?: number; // Minimum plausible human vocal pitch, e.g. 70 Hz
  maxF0?: number; // Maximum plausible pitch, e.g. 900 Hz
  minConfidence?: number; // Minimum confidence to mark as reliable (e.g. 0.45)
  harmonicsCount?: number; // Number of harmonics to score (e.g. 5)
}

/**
 * Computes Normalized Autocorrelation function (ACF) in the time domain for pitch verification:
 * R[tau] = sum(x[n] * x[n+tau]) / sqrt(sum(x[n]^2) * sum(x[n+tau]^2))
 */
export function timeDomainAutocorrelation(
  samples: Float32Array,
  sampleRate: number,
  minF0: number,
  maxF0: number
): { bestFreq: number; maxAcf: number } {
  const n = samples.length;
  const minLag = Math.max(1, Math.floor(sampleRate / maxF0));
  const maxLag = Math.min(Math.floor(n / 2), Math.ceil(sampleRate / minF0));

  if (maxLag <= minLag || n < maxLag * 2) {
    return { bestFreq: 0, maxAcf: 0 };
  }

  // Energy of base window
  let baseEnergy = 0;
  for (let i = 0; i < n - maxLag; i++) {
    baseEnergy += samples[i] * samples[i];
  }

  if (baseEnergy < 1e-9) {
    return { bestFreq: 0, maxAcf: 0 };
  }

  // Find first prominent peak (to avoid picking integer multiples / octave halving)
  const threshold = 0.82;
  let firstPeakLag = -1;
  let bestLag = -1;
  let maxAcf = -1;

  for (let lag = minLag; lag <= maxLag; lag++) {
    let crossCorr = 0;
    let lagEnergy = 0;

    for (let i = 0; i < n - maxLag; i++) {
      const s0 = samples[i];
      const sLag = samples[i + lag];
      crossCorr += s0 * sLag;
      lagEnergy += sLag * sLag;
    }

    const denom = Math.sqrt(baseEnergy * lagEnergy);
    const normCorr = denom > 1e-9 ? crossCorr / denom : 0;

    if (normCorr > maxAcf) {
      maxAcf = normCorr;
      bestLag = lag;
    }

    // Check if this lag is a local peak that exceeds threshold
    if (
      firstPeakLag === -1 &&
      normCorr >= threshold &&
      lag > minLag &&
      lag < maxLag
    ) {
      // We will check if it's a local maximum
      firstPeakLag = lag;
    }
  }

  // Refine first peak if found
  let chosenLag = bestLag;
  if (firstPeakLag > 0) {
    // Search around firstPeakLag for exact local maximum
    let localMax = -1;
    let localLag = firstPeakLag;
    const searchStart = Math.max(minLag, firstPeakLag - 5);
    const searchEnd = Math.min(maxLag, firstPeakLag + 20);

    for (let lag = searchStart; lag <= searchEnd; lag++) {
      let crossCorr = 0;
      let lagEnergy = 0;
      for (let i = 0; i < n - maxLag; i++) {
        crossCorr += samples[i] * samples[i + lag];
        lagEnergy += samples[i + lag] * samples[i + lag];
      }
      const denom = Math.sqrt(baseEnergy * lagEnergy);
      const normCorr = denom > 1e-9 ? crossCorr / denom : 0;
      if (normCorr > localMax) {
        localMax = normCorr;
        localLag = lag;
      }
    }

    if (localMax >= 0.8) {
      chosenLag = localLag;
      maxAcf = localMax;
    }
  }

  const bestFreq = chosenLag > 0 ? sampleRate / chosenLag : 0;
  return { bestFreq, maxAcf: Math.max(0, maxAcf) };
}

/**
 * Calculates harmonic salience for candidate fundamental frequency f:
 * S(f) = sum_{h=1}^H w_h * Magnitude(h * f)
 * where weights decrease with harmonic order: w_h = 0.85^(h - 1)
 */
function evaluateHarmonicSalience(
  fCand: number,
  fftResult: FFTResult,
  peaks: SpectralPeak[],
  numHarmonics = 5
): { score: number; matchedHarmonics: number } {
  const { binResolution, magnitude } = fftResult;
  let totalScore = 0;
  let matchedHarmonics = 0;

  for (let h = 1; h <= numHarmonics; h++) {
    const targetFreq = h * fCand;
    const targetBin = targetFreq / binResolution;
    const centerBin = Math.round(targetBin);

    if (centerBin >= magnitude.length - 1) break;

    // Search within +/- 2 bins for peak energy
    let localMax = 0;
    const searchRadius = Math.max(1, Math.round(1.5 * h));
    const startBin = Math.max(0, centerBin - searchRadius);
    const endBin = Math.min(magnitude.length - 1, centerBin + searchRadius);

    for (let b = startBin; b <= endBin; b++) {
      if (magnitude[b] > localMax) {
        localMax = magnitude[b];
      }
    }

    // Also check if any refined detected peak matches this harmonic closely (< 4%)
    const matchingPeak = peaks.find(
      (p) => Math.abs(p.frequency - targetFreq) / targetFreq < 0.04
    );

    const harmonicWeight = 1.0 / Math.pow(h, 0.4); // graceful decay
    if (matchingPeak) {
      totalScore += matchingPeak.magnitude * harmonicWeight * 1.5;
      matchedHarmonics++;
    } else if (localMax > 0) {
      totalScore += localMax * harmonicWeight;
    }
  }

  return { score: totalScore, matchedHarmonics };
}

/**
 * Estimates the fundamental frequency (F0) using Harmonic Salience combined with
 * Autocorrelation cross-verification.
 */
export function estimateFundamentalFrequency(
  samples: Float32Array,
  fftResult: FFTResult,
  peaks: SpectralPeak[],
  options: PitchOptions = {}
): PitchEstimate | null {
  const {
    minF0 = 70,
    maxF0 = 850,
    minConfidence = 0.4,
    harmonicsCount = 6,
  } = options;

  if (peaks.length === 0) {
    return null;
  }

  // 1. Gather candidate F0s from detected peaks that lie within range or whose subharmonics lie in range
  const candidateFreqs: number[] = [];

  for (const peak of peaks) {
    // If the peak itself is in plausible F0 range
    if (peak.frequency >= minF0 && peak.frequency <= maxF0) {
      candidateFreqs.push(peak.frequency);
    }
    // Only check divide-by-2 for 2nd harmonic
    const subFreq = peak.frequency / 2;
    if (subFreq >= minF0 && subFreq <= maxF0) {
      candidateFreqs.push(subFreq);
    }
  }

  // Deduplicate candidates that are within 2.5% of each other
  const uniqueCandidates: number[] = [];
  for (const cand of candidateFreqs) {
    const exists = uniqueCandidates.some((c) => Math.abs(c - cand) / cand < 0.025);
    if (!exists) {
      uniqueCandidates.push(cand);
    }
  }

  if (uniqueCandidates.length === 0) {
    return null;
  }

  // 2. Score candidates using Harmonic Salience
  let bestFreq = 0;
  let bestScore = -1;
  let bestHarmonics = 0;

  for (const cand of uniqueCandidates) {
    const { score, matchedHarmonics } = evaluateHarmonicSalience(
      cand,
      fftResult,
      peaks,
      harmonicsCount
    );

    // Boost fundamental if there is explicit energy at fCand itself
    const fundamentalPeak = peaks.find(
      (p) => Math.abs(p.frequency - cand) / cand < 0.035
    );
    let finalScore = score;
    if (fundamentalPeak) {
      // Significant boost if the candidate itself is an actual observed spectral peak!
      finalScore *= 2.0;
    }

    if (finalScore > bestScore) {
      bestScore = finalScore;
      bestFreq = cand;
      bestHarmonics = matchedHarmonics;
    }
  }

  // 3. Time-domain autocorrelation cross-verification
  const { bestFreq: acfFreq, maxAcf } = timeDomainAutocorrelation(
    samples,
    fftResult.sampleRate,
    minF0,
    maxF0
  );

  let finalF0 = bestFreq;
  let confidence = 0.5;

  if (acfFreq > 0 && maxAcf > 0.3) {
    // Check if ACF agrees with spectral best candidate or an octave relation
    const ratio = bestFreq / acfFreq;
    const isDirectMatch = Math.abs(ratio - 1.0) < 0.06;
    const isOctaveDouble = Math.abs(ratio - 2.0) < 0.08;
    const isOctaveHalf = Math.abs(ratio - 0.5) < 0.08;

    if (isDirectMatch) {
      // Both spectral salience and time-domain autocorrelation agree
      confidence = Math.min(0.98, 0.4 + maxAcf * 0.4 + (bestHarmonics / harmonicsCount) * 0.2);
    } else if (isOctaveDouble && maxAcf > 0.6) {
      // Spectral picked 2nd harmonic, but autocorrelation found fundamental at half frequency
      finalF0 = acfFreq;
      confidence = Math.min(0.9, maxAcf * 0.85);
    } else if (isOctaveHalf && maxAcf > 0.6) {
      // ACF picked sub-harmonic; spectral candidate is more likely true F0
      confidence = Math.min(0.85, maxAcf * 0.7);
    } else {
      confidence = Math.max(0.35, maxAcf * 0.6);
    }
  } else {
    // ACF is weak, rely on spectral salience
    confidence = Math.min(0.75, (bestHarmonics / harmonicsCount) * 0.7);
  }

  const isReliable = confidence >= minConfidence && finalF0 >= minF0 && finalF0 <= maxF0;

  return {
    frequency: finalF0,
    confidence,
    method: 'hps_autocorr',
    clarity: maxAcf,
    isReliable,
  };
}
