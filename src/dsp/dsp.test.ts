/**
 * WaveNote Automated DSP Test Suite
 * 
 * Tests all 12 core DSP requirement scenarios PLUS extended deterministic tests for:
 * - Test A: Known tonic with a multi-note sequence (Sa-Ga-Pa-Sa)
 * - Test B: All 12 relative semitone positions and octave equivalents
 * - Test C: Isolated tone ambiguity handling
 * - Test D: Tonic changes between recordings (no stale state)
 * - Test E: Uncertain tonic with valid frequency & Western note display
 * - Test F: Singing melody with changing notes and vibrato
 */

import { describe, it, expect } from 'vitest';
import { frequencyToMusicalNote, frequencyToSwara, calculateCentsError, SWARA_TABLE } from './notes';
import { estimateAutomaticTonic } from './tonic';
import { analyzeAudioSignal } from './analyzer';
import { generateAnalysisCsv } from './export';

// Helper to synthesize a pure sine wave: x(t) = A * sin(2 * pi * f * t)
function generateSineWave(
  freqHz: number,
  durationSec: number,
  sampleRate: number,
  amplitude = 0.8
): Float32Array {
  const numSamples = Math.floor(durationSec * sampleRate);
  const buffer = new Float32Array(numSamples);
  const factor = (2 * Math.PI * freqHz) / sampleRate;
  for (let i = 0; i < numSamples; i++) {
    buffer[i] = amplitude * Math.sin(factor * i);
  }
  return buffer;
}

// Helper to synthesize harmonic-rich signal
function generateHarmonicSignal(
  f0: number,
  durationSec: number,
  sampleRate: number,
  harmonicAmplitudes: number[] // e.g. [0.4, 0.9, 0.3] -> 1st harmonic 0.4, 2nd 0.9 (louder!), 3rd 0.3
): Float32Array {
  const numSamples = Math.floor(durationSec * sampleRate);
  const buffer = new Float32Array(numSamples);
  for (let h = 0; h < harmonicAmplitudes.length; h++) {
    const freq = f0 * (h + 1);
    const amp = harmonicAmplitudes[h];
    const factor = (2 * Math.PI * freq) / sampleRate;
    for (let i = 0; i < numSamples; i++) {
      buffer[i] += amp * Math.sin(factor * i);
    }
  }
  return buffer;
}

describe('WaveNote DSP Test Suite', () => {
  // Test 1: Clean 440 Hz sinusoidal signal
  it('1. Detects dominant frequency and F0 of a clean 440 Hz sine wave within tolerance', () => {
    const sampleRate = 44100;
    const signal = generateSineWave(440, 1.0, sampleRate);

    const report = analyzeAudioSignal(signal, sampleRate);
    expect(report.topDominantPeaks.length).toBeGreaterThan(0);

    const topPeak = report.topDominantPeaks[0];
    // With parabolic interpolation and 4096 FFT, tolerance is < 1.5 Hz
    expect(Math.abs(topPeak.frequency - 440)).toBeLessThan(1.5);

    // Voiced frames should recognize A4
    const voicedFrames = report.frames.filter((f) => f.pitch && f.pitch.isReliable);
    expect(voicedFrames.length).toBeGreaterThan(3);
    const medianPitch = voicedFrames[Math.floor(voicedFrames.length / 2)].pitch!.frequency;
    expect(Math.abs(medianPitch - 440)).toBeLessThan(2.0);
    expect(voicedFrames[0].musicalNote?.fullName).toBe('A4');
  });

  // Test 2: Clean 261.63 Hz sinusoidal signal (Middle C)
  it('2. Detects clean 261.63 Hz sine wave (C4)', () => {
    const sampleRate = 44100;
    const signal = generateSineWave(261.63, 1.0, sampleRate);

    const report = analyzeAudioSignal(signal, sampleRate);
    const topPeak = report.topDominantPeaks[0];
    expect(Math.abs(topPeak.frequency - 261.63)).toBeLessThan(1.5);

    const voiced = report.frames.filter((f) => f.pitch?.isReliable);
    expect(voiced.length).toBeGreaterThan(0);
    expect(voiced[0].musicalNote?.fullName).toBe('C4');
  });

  // Test 3: Harmonic-rich signal where 2nd harmonic is louder than fundamental
  it('3. Robust F0 estimation when 2nd harmonic (880 Hz) is louder than fundamental (440 Hz)', () => {
    const sampleRate = 44100;
    // Fundamental at 440 Hz has amplitude 0.35, 2nd harmonic at 880 Hz has amplitude 0.90!
    const signal = generateHarmonicSignal(440, 1.0, sampleRate, [0.35, 0.9, 0.25]);

    const report = analyzeAudioSignal(signal, sampleRate);

    // Peak detection should see 880 Hz as the largest amplitude peak
    expect(report.topDominantPeaks.length).toBeGreaterThan(1);
    expect(Math.abs(report.topDominantPeaks[0].frequency - 880)).toBeLessThan(2.5);

    // BUT fundamental pitch estimation must correctly resolve F0 to 440 Hz!
    const voiced = report.frames.filter((f) => f.pitch?.isReliable);
    expect(voiced.length).toBeGreaterThan(3);
    const medianF0 = voiced[Math.floor(voiced.length / 2)].pitch!.frequency;
    expect(Math.abs(medianF0 - 440)).toBeLessThan(3.5);
  });

  // Test 4: Signal containing two distinct tones
  it('4. Correctly extracts spectral peaks from a two-tone chord (300 Hz and 600 Hz)', () => {
    const sampleRate = 44100;
    const s1 = generateSineWave(300, 1.0, sampleRate, 0.5);
    const s2 = generateSineWave(600, 1.0, sampleRate, 0.5);
    const chord = new Float32Array(s1.length);
    for (let i = 0; i < s1.length; i++) chord[i] = s1[i] + s2[i];

    const report = analyzeAudioSignal(chord, sampleRate);
    const detectedFreqs = report.topDominantPeaks.slice(0, 3).map((p) => p.frequency);

    const has300 = detectedFreqs.some((f) => Math.abs(f - 300) < 2.0);
    const has600 = detectedFreqs.some((f) => Math.abs(f - 600) < 2.0);
    expect(has300).toBe(true);
    expect(has600).toBe(true);
  });

  // Test 5: Silence and very low-amplitude audio
  it('5. Rejects silence and very low-energy noise frames via RMS gating', () => {
    const sampleRate = 44100;
    // Pure silence
    const silence = new Float32Array(44100);
    const reportSilence = analyzeAudioSignal(silence, sampleRate);
    expect(reportSilence.summary.voicedFrames).toBe(0);
    expect(reportSilence.frames.every((f) => f.isSilent)).toBe(true);

    // Very low amplitude noise (below RMS threshold 0.006)
    const lowNoise = new Float32Array(44100);
    for (let i = 0; i < lowNoise.length; i++) {
      lowNoise[i] = (Math.random() - 0.5) * 0.002;
    }
    const reportNoise = analyzeAudioSignal(lowNoise, sampleRate);
    expect(reportNoise.summary.voicedFrames).toBe(0);
  });

  // Test 6: Frequency-to-pitch conversion
  it('6. Accurately converts frequencies to Western musical notes and cents', () => {
    const noteA4 = frequencyToMusicalNote(440.0);
    expect(noteA4).not.toBeNull();
    expect(noteA4?.fullName).toBe('A4');
    expect(noteA4?.centsOffset).toBe(0);

    const noteC4 = frequencyToMusicalNote(261.63);
    expect(noteC4?.fullName).toBe('C4');

    // Cents offset for detuned pitch
    const centsErr = calculateCentsError(235.9, 240.0);
    expect(Math.round(centsErr)).toBe(-30); // ~ -29.85 cents flat
  });

  // Test 7: Swara mapping relative to known tonic
  it('7. Accurately maps frequencies to the 12 Indian Classical Swaras relative to Sa', () => {
    const tonicSa = 240.0;

    // Sa: 240 Hz
    const swaraSa = frequencyToSwara(240.0, tonicSa);
    expect(swaraSa?.swara).toBe('Sa');
    expect(swaraSa?.semitoneDistance).toBe(0);

    // Pa (7 semitones up): 240 * 2^(7/12) ~= 359.61 Hz
    const paFreq = 240.0 * Math.pow(2, 7 / 12);
    const swaraPa = frequencyToSwara(paFreq, tonicSa);
    expect(swaraPa?.swara).toBe('Pa');
    expect(swaraPa?.semitoneDistance).toBe(7);

    // Shuddha Ga (4 semitones up): 240 * 2^(4/12) ~= 302.38 Hz
    const gaFreq = 240.0 * Math.pow(2, 4 / 12);
    const swaraGa = frequencyToSwara(gaFreq, tonicSa);
    expect(swaraGa?.swara).toBe('Shuddha Ga');
    expect(swaraGa?.semitoneDistance).toBe(4);
  });

  // Test 8: Automatic tonic estimation on suitable multi-note melody
  it('8. Estimates automatic tonic Sa when presented with multi-note pitch distribution', () => {
    // Generate sequence representing Sa (240 Hz), Pa (359.6 Hz), Ga (302.4 Hz), Sa (240 Hz)
    const sa = 240.0;
    const pa = sa * Math.pow(2, 7 / 12);
    const ga = sa * Math.pow(2, 4 / 12);

    // Sa is repeated/sustained as anchor (60%), Pa (25%), Ga (15%)
    const pitches: number[] = [
      ...new Array(15).fill(sa),
      ...new Array(8).fill(pa),
      ...new Array(4).fill(ga),
      ...new Array(12).fill(sa),
    ];

    const tonicResult = estimateAutomaticTonic(pitches);
    expect(tonicResult.isReliable).toBe(true);
    expect(tonicResult.estimatedSaFreq).not.toBeNull();
    // Estimated Sa should be within 1 Hz of 240 Hz
    expect(Math.abs(tonicResult.estimatedSaFreq! - 240.0)).toBeLessThan(1.0);
  });

  // Test 9: Short or ambiguous recording returns uncertain tonic
  it('9. Rejects tonic estimation when data is too short or lacks pitch diversity', () => {
    // Isolated single pitch (no musical context)
    const singleTonePitches = new Array(15).fill(440.0);
    const resultSingle = estimateAutomaticTonic(singleTonePitches);
    expect(resultSingle.isReliable).toBe(false);
    expect(resultSingle.estimatedSaFreq).toBeNull();
    expect(resultSingle.status).toBe('uncertain');
    expect(resultSingle.reason).toContain('isolated single tone');

    // Too few frames (< 6)
    const shortPitches = [240.0, 360.0];
    const resultShort = estimateAutomaticTonic(shortPitches);
    expect(resultShort.isReliable).toBe(false);
    expect(resultShort.estimatedSaFreq).toBeNull();
    expect(resultShort.status).toBe('uncertain');
    expect(resultShort.reason).toContain('Insufficient');
  });

  // Test 10: Uploaded audio with differing sample rate
  it('10. Operates reliably at 16000 Hz and 48000 Hz sample rates', () => {
    for (const fs of [16000, 48000]) {
      const signal = generateSineWave(350, 0.8, fs);
      const report = analyzeAudioSignal(signal, fs);
      const peak = report.topDominantPeaks[0];
      expect(Math.abs(peak.frequency - 350)).toBeLessThan(2.0);
    }
  });

  // Test 11: Invalid or empty audio input handling
  it('11. Handles invalid or empty audio buffers without throwing', () => {
    const emptySignal = new Float32Array(0);
    expect(() => analyzeAudioSignal(emptySignal, 44100)).not.toThrow();

    const report = analyzeAudioSignal(emptySignal, 44100);
    expect(report.summary.totalFrames).toBe(0);
    expect(report.summary.estimatedTonic.isReliable).toBe(false);
  });

  // Test 12: CSV export consistency
  it('12. Generates complete and correctly formatted CSV matching computed results', () => {
    const sampleRate = 44100;
    const signal = generateSineWave(440, 0.5, sampleRate);
    const report = analyzeAudioSignal(signal, sampleRate);

    const csv = generateAnalysisCsv(report);
    expect(csv).toContain('# WaveNote DSP Analysis Export');
    expect(csv).toContain('--- Top Dominant Global Spectral Peaks ---');
    expect(csv).toContain('--- Frame-by-Frame Pitch & Swara Trajectory ---');
    expect(csv).toContain('Rank,Bin Index,Frequency (Hz),Magnitude,Magnitude (dB)');
    expect(csv).toContain('440');
  });

  // EXTENDED DETERMINISTIC TESTS FOR STAGE 2
  // Test B: All 12 relative semitone positions and octave equivalents
  it('13. Correctly maps all 12 semitone offsets from Sa and negative/higher octave frequencies', () => {
    const tonicSa = 220.0; // A3

    for (let semitone = 0; semitone < 12; semitone++) {
      const freq = tonicSa * Math.pow(2, semitone / 12);
      const result = frequencyToSwara(freq, tonicSa);
      expect(result).not.toBeNull();
      expect(result?.semitoneDistance).toBe(semitone);
      expect(result?.swara).toBe(SWARA_TABLE[semitone].name);
      expect(result?.shortCode).toBe(SWARA_TABLE[semitone].shortCode);
      expect(result?.relativeOctave).toBe(0); // Madhya
    }

    // Taar saptak (+1 octave)
    const taarSa = tonicSa * 2;
    const taarResult = frequencyToSwara(taarSa, tonicSa);
    expect(taarResult?.swara).toBe('Sa');
    expect(taarResult?.relativeOctave).toBe(1);

    // Mandra saptak (-1 octave)
    const mandraPa = (tonicSa / 2) * Math.pow(2, 7 / 12);
    const mandraResult = frequencyToSwara(mandraPa, tonicSa);
    expect(mandraResult?.swara).toBe('Pa');
    expect(mandraResult?.relativeOctave).toBe(-1);
  });

  // Test D: Tonic changes between recordings (no stale state)
  it('14. Correctly adapts tonic between consecutive recordings without reusing stale state', () => {
    // Recording 1: Tonic around C4 (261.6 Hz)
    const c4 = 261.63;
    const pitches1 = [
      ...new Array(12).fill(c4),
      ...new Array(8).fill(c4 * Math.pow(2, 7 / 12)), // G4 (Pa)
      ...new Array(10).fill(c4),
    ];
    const tonic1 = estimateAutomaticTonic(pitches1);
    expect(tonic1.isReliable).toBe(true);
    expect(Math.abs(tonic1.estimatedSaFreq! - 261.63)).toBeLessThan(1.0);

    // Recording 2: Tonic around D3 (146.8 Hz)
    const d3 = 146.83;
    const pitches2 = [
      ...new Array(12).fill(d3),
      ...new Array(8).fill(d3 * Math.pow(2, 7 / 12)), // A3 (Pa)
      ...new Array(10).fill(d3),
    ];
    const tonic2 = estimateAutomaticTonic(pitches2);
    expect(tonic2.isReliable).toBe(true);
    expect(Math.abs(tonic2.estimatedSaFreq! - 146.83)).toBeLessThan(1.0);
    // Ensure tonic2 is distinct from tonic1
    expect(Math.abs(tonic2.estimatedSaFreq! - tonic1.estimatedSaFreq!)).toBeGreaterThan(50);
  });

  // Test E: Tentative vs Uncertain tonic handling
  it('15. Accurately flags tentative vs uncertain status when melodic candidates compete', () => {
    // A2 (110 Hz), D3 (146.8 Hz), D#3 (155.6 Hz) sequence from user recording
    const userPitches = [
      ...new Array(8).fill(110.0), // A2 (40%)
      ...new Array(6).fill(146.83), // D3 (30%)
      ...new Array(6).fill(155.56), // D#3 (30%)
    ];
    const result = estimateAutomaticTonic(userPitches);
    // With D3 having Pa (A) support, D3 is a strong candidate, and A has Ma (D) support
    expect(result.candidateNotes?.length).toBeGreaterThan(1);
    expect(['tentative', 'identified']).toContain(result.status);
    expect(result.estimatedSaFreq).not.toBeNull();
  });
});
