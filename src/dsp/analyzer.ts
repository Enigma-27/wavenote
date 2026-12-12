/**
 * WaveNote DSP Core - Unified Pipeline Analyzer
 * 
 * Integrates:
 * 1. Audio Preprocessing (mono conversion, DC removal, framing, Hann windowing, RMS gating).
 * 2. Cooley-Tukey Radix-2 FFT computation on overall signal & frame slices.
 * 3. Parabolic-interpolated spectral peak detection.
 * 4. Harmonic-salience F0 pitch estimation.
 * 5. Automatic evidence-based Tonic (Sa) identification.
 * 6. Swara mapping & 5-frame median smoothing.
 */

import { CompleteAnalysisReport, FrameAnalysis } from './types';
import { preprocessSignal, sliceIntoFrames } from './preprocessing';
import { computeFFT, nextPowerOfTwo } from './fft';
import { findSpectralPeaks } from './peaks';
import { estimateFundamentalFrequency } from './pitch';
import { frequencyToMusicalNote, frequencyToSwara } from './notes';
import { estimateAutomaticTonic } from './tonic';
import { buildAveragedSpectrum } from './spectrum';
import { summarizeDominantNotes, annotateHarmonics } from './harmonics';

export interface AnalyzerOptions {
  frameSize?: number; // e.g. 2048 samples (~46 ms at 44.1kHz, 256ms at 4kHz)
  hopSize?: number; // e.g. 512 samples
  fftSize?: number; // zero-padded FFT size, e.g. 4096
  silenceThresholdRms?: number; // silence RMS gate
}

/**
 * 5-frame median smoothing on pitch trajectory to eliminate isolated spurious jumps.
 */
function applyMedianFilter(values: (number | null)[]): (number | null)[] {
  const result: (number | null)[] = new Array(values.length).fill(null);
  const halfWindow = 2; // window of 5: i-2, i-1, i, i+1, i+2

  for (let i = 0; i < values.length; i++) {
    const windowVals: number[] = [];
    for (let w = -halfWindow; w <= halfWindow; w++) {
      const idx = i + w;
      if (idx >= 0 && idx < values.length && values[idx] !== null) {
        windowVals.push(values[idx] as number);
      }
    }

    if (windowVals.length >= 3) {
      windowVals.sort((a, b) => a - b);
      const median = windowVals[Math.floor(windowVals.length / 2)];
      result[i] = median;
    } else if (values[i] !== null) {
      result[i] = values[i];
    }
  }

  return result;
}

/**
 * Runs the complete DSP audio analysis pipeline on audio samples.
 */
export function analyzeAudioSignal(
  rawSamples: Float32Array,
  sampleRate: number,
  options: AnalyzerOptions = {}
): CompleteAnalysisReport {
  // Preprocess signal
  const preprocessed = preprocessSignal(rawSamples, sampleRate, {
    removeDC: true,
    silenceThresholdRms: options.silenceThresholdRms ?? 0.006,
  });

  const duration = preprocessed.duration;
  // Adaptive frame and FFT sizes based on sample rate
  // Optimized for musical note analysis: frame = 4096 (~93ms at 44.1kHz), hop = 2048 (~46ms)
  // This reduces the total number of frames by ~4x compared to 512-sample hops,
  // providing clean, concise timeline data without clutter.
  const defaultFrameSize = sampleRate <= 8000 ? 1024 : 4096;
  const defaultHopSize = sampleRate <= 8000 ? 512 : 2048;
  const frameSize = options.frameSize ?? defaultFrameSize;
  const hopSize = options.hopSize ?? defaultHopSize;
  const targetFftSize = options.fftSize ?? Math.max(frameSize, 4096);

  // 1. Frame-by-frame analysis (also accumulates non-silent frame spectra)
  const windowedFrames = sliceIntoFrames(
    preprocessed.samples,
    frameSize,
    hopSize,
    sampleRate,
    options.silenceThresholdRms ?? 0.006
  );

  const frameAnalyses: FrameAnalysis[] = [];
  const rawPitchTrack: (number | null)[] = [];
  const nonSilentMagnitudes: Float32Array[] = [];

  for (let i = 0; i < windowedFrames.length; i++) {
    const frame = windowedFrames[i];
    const timeStart = frame.timeOffset;
    const timeEnd = timeStart + frameSize / sampleRate;

    if (frame.isSilent) {
      frameAnalyses.push({
        frameIndex: i,
        timeStart,
        timeEnd,
        rms: frame.rms,
        isSilent: true,
        peaks: [],
        pitch: null,
        musicalNote: null,
        swara: null,
      });
      rawPitchTrack.push(null);
      continue;
    }

    // Compute frame FFT
    const frameFft = computeFFT(frame.samples, sampleRate, targetFftSize);
    nonSilentMagnitudes.push(frameFft.magnitude);
    const framePeaks = findSpectralPeaks(frameFft, {
      minFrequencyHz: 65,
      maxFrequencyHz: 3000,
      thresholdDb: -40,
      maxPeaks: 8,
    });

    const pitch = estimateFundamentalFrequency(frame.samples, frameFft, framePeaks, {
      minF0: 65,
      maxF0: 850,
      minConfidence: 0.45,
    });

    if (pitch && pitch.isReliable) {
      rawPitchTrack.push(pitch.frequency);
    } else {
      rawPitchTrack.push(null);
    }

    frameAnalyses.push({
      frameIndex: i,
      timeStart,
      timeEnd,
      rms: frame.rms,
      isSilent: false,
      peaks: framePeaks,
      pitch,
      musicalNote: pitch && pitch.isReliable ? frequencyToMusicalNote(pitch.frequency) : null,
      swara: null, // will be mapped once tonic is estimated
    });
  }

  // 3. Apply 5-frame median smoothing to reduce jitter
  const smoothedPitchTrack = applyMedianFilter(rawPitchTrack);

  // Update frame pitch estimates with smoothed values
  for (let i = 0; i < frameAnalyses.length; i++) {
    const smoothedFreq = smoothedPitchTrack[i];
    if (smoothedFreq !== null && frameAnalyses[i].pitch) {
      frameAnalyses[i].pitch!.frequency = smoothedFreq;
      frameAnalyses[i].musicalNote = frequencyToMusicalNote(smoothedFreq);
    }
  }

  // 4. Evidence-based Automatic Tonic Estimation
  const reliablePitches = smoothedPitchTrack.filter(
    (p): p is number => p !== null && p > 0
  );
  const estimatedTonic = estimateAutomaticTonic(reliablePitches);

  // 5. If tonic is reliable, map swaras to frames
  if (estimatedTonic.isReliable && estimatedTonic.estimatedSaFreq) {
    const saFreq = estimatedTonic.estimatedSaFreq;
    for (const frame of frameAnalyses) {
      if (frame.pitch && frame.pitch.isReliable) {
        frame.swara = frequencyToSwara(frame.pitch.frequency, saFreq);
      }
    }
  }

  // 2. Global Spectrum (averaged over all non-silent frames, or fallback if silent/empty)
  const spectrumFramesAveraged = nonSilentMagnitudes.length;
  let globalSpectrum;
  if (spectrumFramesAveraged > 0) {
    globalSpectrum = buildAveragedSpectrum(nonSilentMagnitudes, targetFftSize, sampleRate);
  } else {
    const globalSampleCount = Math.min(preprocessed.samples.length, 32768);
    const globalFftSize = nextPowerOfTwo(Math.max(globalSampleCount, 4096));
    globalSpectrum = computeFFT(
      preprocessed.samples.subarray(0, globalSampleCount),
      sampleRate,
      globalFftSize
    );
  }

  const rawTopPeaks = findSpectralPeaks(globalSpectrum, {
    minFrequencyHz: 50,
    maxFrequencyHz: 4000,
    thresholdDb: -45,
    maxPeaks: 12,
  });

  // 3. Harmonic-aware dominant notes & spectral peak annotation (computed after tonic estimation)
  const tonicSaFreq =
    estimatedTonic.isReliable && estimatedTonic.estimatedSaFreq
      ? estimatedTonic.estimatedSaFreq
      : null;
  const dominantNotes = summarizeDominantNotes(
    frameAnalyses,
    tonicSaFreq,
    hopSize / sampleRate
  );
  const topDominantPeaks = annotateHarmonics(rawTopPeaks, dominantNotes);

  const dominantPeakOverall = topDominantPeaks.length > 0 ? topDominantPeaks[0] : null;

  return {
    summary: {
      duration,
      sampleRate,
      totalSamples: rawSamples.length,
      fftSize: targetFftSize,
      hopSize,
      totalFrames: frameAnalyses.length,
      voicedFrames: reliablePitches.length,
      spectrumFramesAveraged,
      dominantPeakOverall,
      estimatedTonic,
    },
    globalSpectrum,
    topDominantPeaks,
    dominantNotes,
    frames: frameAnalyses,
  };
}
