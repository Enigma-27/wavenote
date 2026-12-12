/**
 * WaveNote DSP Core - Harmonic-Aware Dominant Notes & Spectral Peak Annotation
 */

import { DominantNote, FrameAnalysis, SpectralPeak } from './types';
import { frequencyToMusicalNote, frequencyToSwara } from './notes';

/**
 * Computes the median of a non-empty numeric array.
 */
function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) {
    return sorted[mid];
  }
  return (sorted[mid - 1] + sorted[mid]) / 2;
}

/**
 * Summarizes dominant musical notes from reliable voiced frames,
 * grouped by nearest MIDI semitone.
 *
 * Groups accounting for less than 3% of reliable voiced frames are excluded.
 * Results are sorted by sharePercent descending.
 */
export function summarizeDominantNotes(
  frames: FrameAnalysis[],
  tonicSaFreq: number | null,
  hopSeconds: number
): DominantNote[] {
  const voicedFrames = frames.filter(
    (f) => !f.isSilent && f.pitch !== null && f.pitch.isReliable && f.pitch.frequency > 0
  );

  const totalVoiced = voicedFrames.length;
  if (totalVoiced === 0) {
    return [];
  }

  const groups = new Map<number, number[]>();

  for (const frame of voicedFrames) {
    const freq = frame.pitch!.frequency;
    const note = frequencyToMusicalNote(freq);
    if (!note) continue;

    const existing = groups.get(note.midiNumber);
    if (existing) {
      existing.push(freq);
    } else {
      groups.set(note.midiNumber, [freq]);
    }
  }

  const hasReliableTonic = tonicSaFreq !== null && tonicSaFreq > 10;
  const results: DominantNote[] = [];

  for (const freqs of groups.values()) {
    const frameCount = freqs.length;
    const sharePercent = (frameCount / totalVoiced) * 100;
    if (sharePercent < 3) continue;

    const medianFreq = median(freqs);
    const note = frequencyToMusicalNote(medianFreq);
    const noteName = note ? note.fullName : '';
    const swara = hasReliableTonic ? frequencyToSwara(medianFreq, tonicSaFreq) : null;

    results.push({
      frequency: medianFreq,
      noteName,
      swara,
      frameCount,
      sharePercent,
      durationSeconds: frameCount * hopSeconds,
    });
  }

  results.sort((a, b) => b.sharePercent - a.sharePercent);
  return results;
}

/**
 * Annotates raw spectral peaks with harmonic relationships to dominant notes.
 * For each peak, searches for a dominant-note fundamental f0 and integer k in 1..8
 * such that |peak - k * f0| / peak <= tolerance.
 * Prefers the dominant note with higher sharePercent, then smaller k.
 */
export function annotateHarmonics(
  peaks: SpectralPeak[],
  dominantNotes: DominantNote[],
  tolerance = 0.02
): SpectralPeak[] {
  if (dominantNotes.length === 0) {
    return peaks.map((p) => ({ ...p }));
  }

  // Dominant notes are expected sorted by sharePercent desc, but sort defensively
  const sortedNotes = [...dominantNotes].sort((a, b) => b.sharePercent - a.sharePercent);

  return peaks.map((peak) => {
    if (peak.frequency <= 0) {
      return { ...peak };
    }

    for (const note of sortedNotes) {
      const f0 = note.frequency;
      if (f0 <= 0) continue;

      for (let k = 1; k <= 8; k++) {
        const relError = Math.abs(peak.frequency - k * f0) / peak.frequency;
        if (relError <= tolerance) {
          return {
            ...peak,
            harmonicOf: f0,
            harmonicIndex: k,
          };
        }
      }
    }

    return { ...peak };
  });
}

/**
 * Formats a SpectralPeak's harmonic annotation for display and CSV export.
 */
export function formatHarmonicLabel(peak: SpectralPeak): string {
  if (!peak.harmonicIndex) return '-';
  if (peak.harmonicIndex === 1) return 'Fundamental';
  const k = peak.harmonicIndex;
  const suffix = k === 2 ? 'nd' : k === 3 ? 'rd' : 'th';
  const f0 = peak.harmonicOf ? Math.round(peak.harmonicOf) : 0;
  return `${k}${suffix} harmonic of ${f0} Hz`;
}
