/**
 * WaveNote DSP Core - Type Definitions
 */

export interface PreprocessingOptions {
  removeDC?: boolean;
  silenceThresholdRms?: number;
}

export interface PreprocessedAudio {
  samples: Float32Array;
  sampleRate: number;
  duration: number;
  rms: number;
  isSilent: boolean;
}

export interface WindowedFrame {
  samples: Float32Array;
  rms: number;
  isSilent: boolean;
  timeOffset: number;
}

export interface FFTResult {
  real: Float32Array;
  imag: Float32Array;
  magnitude: Float32Array;
  logMagnitudeDb: Float32Array;
  fftSize: number;
  sampleRate: number;
  binResolution: number; // sampleRate / fftSize
}

export interface SpectralPeak {
  binIndex: number;
  frequency: number; // in Hz, refined with parabolic interpolation
  magnitude: number; // linear amplitude
  magnitudeDb: number; // dB normalized
  harmonicOf?: number;
  harmonicIndex?: number;
}

export interface DominantNote {
  frequency: number;
  noteName: string;
  swara: SwaraMapping | null;
  frameCount: number;
  sharePercent: number;
  durationSeconds: number;
}

export interface PitchEstimate {
  frequency: number; // Hz (F0)
  confidence: number; // 0.0 to 1.0
  method: 'hps_autocorr' | 'yin' | 'peak_fallback';
  clarity: number;
  isReliable: boolean;
}

export interface MusicalNote {
  name: string; // e.g., "A", "C#", "D"
  octave: number; // e.g., 4
  fullName: string; // e.g., "A4"
  frequency: number; // Hz
  centsOffset: number; // deviation from equal temperament [-50 to +50]
  midiNumber: number;
}

export type SwaraName =
  | 'Sa'
  | 'Komal Re'
  | 'Shuddha Re'
  | 'Komal Ga'
  | 'Shuddha Ga'
  | 'Shuddha Ma'
  | 'Tivra Ma'
  | 'Pa'
  | 'Komal Dha'
  | 'Shuddha Dha'
  | 'Komal Ni'
  | 'Shuddha Ni';

export interface SwaraMapping {
  swara: SwaraName;
  shortCode: string; // 'S', 'r', 'R', 'g', 'G', 'm', 'M', 'P', 'd', 'D', 'n', 'N'
  relativeOctave: number; // -1 (Mandra), 0 (Madhya), +1 (Taar)
  semitoneDistance: number; // 0 to 11
  centsDeviation: number; // deviation from exact 12-TET interval [-50, 50]
  tonicFrequency: number;
  swaraFrequency: number;
}

export type TonicStatus = 'identified' | 'tentative' | 'uncertain';

export interface TonicCandidate {
  noteName: string;
  freq: number;
  score: number;
  chroma: number;
  framePercentage: number;
}

export interface TonicEstimationResult {
  estimatedSaFreq: number | null;
  confidence: number; // 0.0 to 1.0
  isReliable: boolean;
  status: TonicStatus; // 'identified' | 'tentative' | 'uncertain'
  reason: string;
  voicedFramesCount: number;
  candidateNotes?: TonicCandidate[];
}

export interface FrameAnalysis {
  frameIndex: number;
  timeStart: number;
  timeEnd: number;
  rms: number;
  isSilent: boolean;
  peaks: SpectralPeak[];
  pitch: PitchEstimate | null;
  musicalNote: MusicalNote | null;
  swara: SwaraMapping | null;
}

export interface ConsolidatedNoteSegment {
  segmentIndex: number;
  timeStart: number;
  timeEnd: number;
  duration: number;
  meanPitchHz: number;
  musicalNote: MusicalNote | null;
  swara: SwaraMapping | null;
  frameCount: number;
  meanConfidence: number;
  tuningState: 'in_tune' | 'flat' | 'sharp';
}

export interface CompleteAnalysisReport {
  summary: {
    duration: number;
    sampleRate: number;
    totalSamples: number;
    fftSize: number;
    hopSize: number;
    totalFrames: number;
    voicedFrames: number;
    spectrumFramesAveraged: number;
    dominantPeakOverall: SpectralPeak | null;
    estimatedTonic: TonicEstimationResult;
  };
  globalSpectrum: FFTResult;
  topDominantPeaks: SpectralPeak[];
  dominantNotes: DominantNote[];
  frames: FrameAnalysis[];
}
