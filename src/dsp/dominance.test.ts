/**
 * Stage 2 Dominance & Whole-Recording Spectrum Tests
 *
 * Verifies:
 * a) Harmonic-aware dominant notes rank fundamental (440 Hz) above louder 2nd harmonic (880 Hz).
 * b) Real recording 02_multinote_Sa_Ga_Pa_Sa.wav yields top 3 dominant notes ~240, ~302, ~360 Hz
 *    with ~240 ranked first, and ~480 Hz spectral peak annotated as 2nd harmonic of ~240 Hz.
 * c) Whole-recording averaged spectrum captures both 200 Hz (0-4s) and 300 Hz (4-8s).
 * d) All-zero and empty buffers do not throw, return dominantNotes = [], and preserve silence behaviour.
 */

import { describe, it, expect } from 'vitest';
import { analyzeAudioSignal } from './analyzer';
import { loadSampleWav } from './test-helpers';

describe('DSP Dominance & Whole-Recording Spectrum', () => {
  it('a. ranks fundamental 440 Hz first even when 2nd harmonic (880 Hz) is 2x amplitude', () => {
    const sampleRate = 44100;
    const durationSec = 2;
    const totalSamples = sampleRate * durationSec;
    const samples = new Float32Array(totalSamples);

    for (let i = 0; i < totalSamples; i++) {
      const t = i / sampleRate;
      const f1 = 0.25 * Math.sin(2 * Math.PI * 440 * t);
      const f2 = 0.50 * Math.sin(2 * Math.PI * 880 * t); // 2x fundamental
      const f3 = 0.15 * Math.sin(2 * Math.PI * 1320 * t); // weaker 3rd harmonic
      samples[i] = f1 + f2 + f3;
    }

    const report = analyzeAudioSignal(samples, sampleRate);

    expect(report.dominantNotes.length).toBeGreaterThan(0);
    expect(Math.abs(report.dominantNotes[0].frequency - 440)).toBeLessThanOrEqual(3);
    expect(Math.abs(report.dominantNotes[0].frequency - 880)).toBeGreaterThan(10);
  });

  it('b. 02_multinote_Sa_Ga_Pa_Sa.wav top 3 dominantNotes are ~240, ~302, ~360 Hz with 240 first, and ~480 Hz peak is 2nd harmonic of ~240', () => {
    const { samples, sampleRate } = loadSampleWav('02_multinote_Sa_Ga_Pa_Sa.wav');
    const report = analyzeAudioSignal(samples, sampleRate);

    expect(report.dominantNotes.length).toBeGreaterThanOrEqual(3);

    const top3Freqs = report.dominantNotes.slice(0, 3).map((n) => n.frequency);
    expect(Math.abs(top3Freqs[0] - 240)).toBeLessThanOrEqual(3);

    for (const expectedHz of [240, 302, 360]) {
      const found = top3Freqs.some((f) => Math.abs(f - expectedHz) <= 3);
      expect(
        found,
        `Expected top 3 dominantNotes to include ~${expectedHz} Hz. Got: [${top3Freqs.map((f) => f.toFixed(1)).join(', ')}]`
      ).toBe(true);
    }

    const peak480 = report.topDominantPeaks.find((p) => Math.abs(p.frequency - 480) <= 5);
    expect(peak480, 'Expected a spectral peak near 480 Hz').toBeDefined();
    expect(peak480?.harmonicIndex).toBe(2);
    expect(peak480?.harmonicOf).toBeDefined();
    expect(Math.abs((peak480?.harmonicOf ?? 0) - 240)).toBeLessThanOrEqual(3);
  });

  it('c. whole-signal spectrum captures both 200 Hz (first 4s) and 300 Hz (next 4s)', () => {
    const sampleRate = 44100;
    const halfSamples = sampleRate * 4;
    const samples = new Float32Array(halfSamples * 2);

    for (let i = 0; i < halfSamples; i++) {
      const t = i / sampleRate;
      samples[i] = 0.6 * Math.sin(2 * Math.PI * 200 * t);
    }
    for (let i = 0; i < halfSamples; i++) {
      const t = (halfSamples + i) / sampleRate;
      samples[halfSamples + i] = 0.6 * Math.sin(2 * Math.PI * 300 * t);
    }

    const report = analyzeAudioSignal(samples, sampleRate);
    const peakFreqs = report.topDominantPeaks.map((p) => p.frequency);

    const has200 = peakFreqs.some((f) => Math.abs(f - 200) <= 3);
    const has300 = peakFreqs.some((f) => Math.abs(f - 300) <= 3);

    expect(has200, `Expected ~200 Hz peak in [${peakFreqs.map((f) => f.toFixed(1)).join(', ')}]`).toBe(true);
    expect(has300, `Expected ~300 Hz peak in [${peakFreqs.map((f) => f.toFixed(1)).join(', ')}]`).toBe(true);
  });

  it('d. handles all-zero and empty buffers without throwing and returns dominantNotes = []', () => {
    const sampleRate = 44100;

    const zeroReport = analyzeAudioSignal(new Float32Array(sampleRate), sampleRate);
    expect(zeroReport.dominantNotes).toEqual([]);
    expect(zeroReport.summary.voicedFrames).toBe(0);
    expect(zeroReport.summary.spectrumFramesAveraged).toBe(0);

    const emptyReport = analyzeAudioSignal(new Float32Array(0), sampleRate);
    expect(emptyReport.dominantNotes).toEqual([]);
    expect(emptyReport.summary.voicedFrames).toBe(0);
    expect(emptyReport.summary.spectrumFramesAveraged).toBe(0);
  });
});
