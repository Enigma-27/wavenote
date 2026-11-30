/**
 * useAudioAnalysis — custom hook that owns all audio-analysis state.
 *
 * Exposes:
 *   samples, sampleRate, duration, analysisReport, isProcessing, errorMessage
 *
 * Actions:
 *   analyzeFile(file)       — decode an uploaded File and run analysis
 *   analyzeUrl(url)         — fetch a URL, decode buffer, run analysis
 *   analyzeRecording(result)— accept a stopMicrophoneRecording() result and run analysis
 *   reset()                 — clear all state
 *
 * Analysis runs synchronously on the main thread (Web Worker comes in Stage 3).
 */

import { useState } from 'react';
import { audioService } from '../dsp/audioService';
import { analyzeAudioSignal } from '../dsp/analyzer';
import type { CompleteAnalysisReport } from '../dsp/types';

export interface RecordingResult {
  samples: Float32Array;
  sampleRate: number;
}

export interface AudioAnalysisState {
  samples: Float32Array | null;
  sampleRate: number;
  duration: number;
  analysisReport: CompleteAnalysisReport | null;
  isProcessing: boolean;
  errorMessage: string | null;
}

export interface AudioAnalysisActions {
  analyzeFile: (file: File) => Promise<void>;
  analyzeUrl: (url: string) => Promise<void>;
  analyzeRecording: (result: RecordingResult) => Promise<void>;
  reset: () => void;
}

export function useAudioAnalysis(): AudioAnalysisState & AudioAnalysisActions {
  const [samples, setSamples] = useState<Float32Array | null>(null);
  const [sampleRate, setSampleRate] = useState<number>(44100);
  const [duration, setDuration] = useState<number>(0);
  const [analysisReport, setAnalysisReport] = useState<CompleteAnalysisReport | null>(null);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  /** Shared: apply decoded audio + run DSP pipeline */
  async function _runAnalysis(decoded: {
    samples: Float32Array;
    sampleRate: number;
    duration: number;
  }): Promise<void> {
    setSamples(decoded.samples);
    setSampleRate(decoded.sampleRate);
    setDuration(decoded.duration);
    const report = analyzeAudioSignal(decoded.samples, decoded.sampleRate);
    setAnalysisReport(report);
  }

  async function analyzeFile(file: File): Promise<void> {
    setIsProcessing(true);
    setErrorMessage(null);
    try {
      const decoded = await audioService.decodeAudioFile(file);
      await _runAnalysis(decoded);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? `Failed to load file: ${err.message}` : 'Invalid audio file.'
      );
    } finally {
      setIsProcessing(false);
    }
  }

  async function analyzeUrl(url: string): Promise<void> {
    setIsProcessing(true);
    setErrorMessage(null);
    try {
      const resp = await fetch(url);
      const arrayBuffer = await resp.arrayBuffer();
      const decoded = await audioService.decodeAudioArrayBuffer(arrayBuffer);
      await _runAnalysis(decoded);
    } catch (e) {
      setErrorMessage(e instanceof Error ? e.message : 'Error loading sample audio.');
    } finally {
      setIsProcessing(false);
    }
  }

  async function analyzeRecording(result: RecordingResult): Promise<void> {
    setIsProcessing(true);
    setErrorMessage(null);
    try {
      const dur = result.samples.length / result.sampleRate;
      await _runAnalysis({ samples: result.samples, sampleRate: result.sampleRate, duration: dur });
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Error decoding recorded audio.'
      );
    } finally {
      setIsProcessing(false);
    }
  }

  function reset(): void {
    setSamples(null);
    setSampleRate(44100);
    setDuration(0);
    setAnalysisReport(null);
    setErrorMessage(null);
  }

  return {
    samples,
    sampleRate,
    duration,
    analysisReport,
    isProcessing,
    errorMessage,
    analyzeFile,
    analyzeUrl,
    analyzeRecording,
    reset,
  };
}
