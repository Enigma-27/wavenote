/**
 * WaveNote Audio Regression Test
 *
 * Parses public/samples/02_multinote_Sa_Ga_Pa_Sa.wav directly in Node
 * (no Web Audio API), runs analyzeAudioSignal, and asserts:
 *   - Distinct rounded pitches include ~240, ~302, ~360 Hz (within 3 Hz)
 *   - Tonic status is not 'uncertain'
 *
 * Supports WAV format 1 (16-bit PCM) and format 3 (32-bit IEEE float).
 */

import { describe, it, expect } from 'vitest';
import { analyzeAudioSignal } from './analyzer';
import { loadSampleWav } from './test-helpers';

// ---------------------------------------------------------------------------
// Helper: given an array of pitches, return the set of "rounded to nearest 5"
// pitch clusters (simple approach: round each pitch and deduplicate within 5 Hz)
// ---------------------------------------------------------------------------
function distinctPitchClusters(pitches: number[], toleranceHz = 10): number[] {
  const sorted = [...pitches].sort((a, b) => a - b);
  const clusters: number[] = [];
  for (const p of sorted) {
    if (clusters.length === 0 || p - clusters[clusters.length - 1] > toleranceHz) {
      clusters.push(p);
    }
  }
  return clusters;
}

// ---------------------------------------------------------------------------
// Test
// ---------------------------------------------------------------------------
describe('Audio regression: 02_multinote_Sa_Ga_Pa_Sa.wav', () => {
  it('detects pitches ~240, ~302, ~360 Hz and a non-uncertain tonic', () => {
    const { samples, sampleRate } = loadSampleWav('02_multinote_Sa_Ga_Pa_Sa.wav');

    expect(samples.length).toBeGreaterThan(0);

    const report = analyzeAudioSignal(samples, sampleRate);

    // Collect all reliable pitched frames
    const reliablePitches = report.frames
      .filter((f) => !f.isSilent && f.pitch?.isReliable)
      .map((f) => Math.round(f.pitch!.frequency));

    expect(reliablePitches.length).toBeGreaterThan(0);

    // Cluster into distinct notes
    const clusters = distinctPitchClusters(reliablePitches);

    const TOLERANCE = 3; // Hz
    const EXPECTED = [240, 302, 360];

    for (const target of EXPECTED) {
      const found = clusters.some((c) => Math.abs(c - target) <= TOLERANCE);
      expect(
        found,
        `Expected a pitch cluster near ${target} Hz. Got clusters: [${clusters.join(', ')}]`
      ).toBe(true);
    }

    // Tonic must not be uncertain
    const tonicStatus = report.summary.estimatedTonic.status;
    expect(
      tonicStatus,
      `Expected tonic status to be 'identified' or 'tentative', got '${tonicStatus}'`
    ).not.toBe('uncertain');
  });
});
