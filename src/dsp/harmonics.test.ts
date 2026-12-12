/**
 * Unit tests for src/dsp/harmonics.ts
 */

import { describe, it, expect } from 'vitest';
import { summarizeDominantNotes, annotateHarmonics } from './harmonics';
import { FrameAnalysis, SpectralPeak } from './types';

function makeFrame(
  index: number,
  frequency: number | null,
  options: { isSilent?: boolean; isReliable?: boolean } = {}
): FrameAnalysis {
  const isSilent = options.isSilent ?? frequency === null;
  const isReliable = options.isReliable ?? true;
  return {
    frameIndex: index,
    timeStart: index * 0.05,
    timeEnd: (index + 1) * 0.05,
    rms: isSilent ? 0 : 0.1,
    isSilent,
    peaks: [],
    pitch:
      frequency !== null
        ? {
            frequency,
            confidence: isReliable ? 0.9 : 0.2,
            method: 'yin',
            clarity: 0.9,
            isReliable,
          }
        : null,
    musicalNote: null,
    swara: null,
  };
}

function makePeak(frequency: number, magnitude = 1): SpectralPeak {
  return {
    binIndex: Math.round(frequency / 10),
    frequency,
    magnitude,
    magnitudeDb: 0,
  };
}

describe('harmonics.ts', () => {
  it('summarizeDominantNotes groups by semitone, computes median Hz, share, duration, and filters < 3%', () => {
    const frames: FrameAnalysis[] = [];
    // 50 frames near 247 Hz (B3 = 246.94 Hz)
    for (let i = 0; i < 50; i++) {
      frames.push(makeFrame(i, 246 + (i % 3))); // 246, 247, 248 -> median 247
    }
    // 48 frames near 370 Hz (F#4 = 369.99 Hz)
    for (let i = 50; i < 98; i++) {
      frames.push(makeFrame(i, 370));
    }
    // 2 frames at 440 Hz (2% < 3% -> should be ignored)
    frames.push(makeFrame(98, 440));
    frames.push(makeFrame(99, 440));
    // Silent and unreliable frames (ignored in voiced count)
    frames.push(makeFrame(100, null, { isSilent: true }));
    frames.push(makeFrame(101, 500, { isReliable: false }));

    const notes = summarizeDominantNotes(frames, 247, 0.05);

    expect(notes).toHaveLength(2);
    expect(notes[0].noteName).toBe('B3');
    expect(notes[0].frequency).toBeCloseTo(247, 1);
    expect(notes[0].frameCount).toBe(50);
    expect(notes[0].sharePercent).toBeCloseTo(50, 5);
    expect(notes[0].durationSeconds).toBeCloseTo(2.5, 5);
    expect(notes[0].swara?.swara).toBe('Sa');

    expect(notes[1].noteName).toBe('F#4');
    expect(notes[1].frequency).toBeCloseTo(370, 1);
    expect(notes[1].frameCount).toBe(48);
    expect(notes[1].sharePercent).toBeCloseTo(48, 5);
    expect(notes[1].swara?.swara).toBe('Pa');
  });

  it('summarizeDominantNotes returns [] when there are no reliable voiced frames and sets swara=null when tonic is null', () => {
    expect(summarizeDominantNotes([], 240, 0.05)).toEqual([]);
    expect(summarizeDominantNotes([makeFrame(0, null)], 240, 0.05)).toEqual([]);

    const notes = summarizeDominantNotes([makeFrame(0, 440)], null, 0.05);
    expect(notes).toHaveLength(1);
    expect(notes[0].noteName).toBe('A4');
    expect(notes[0].swara).toBeNull();
  });

  it('annotateHarmonics labels fundamentals and harmonics preferring higher share then smaller k', () => {
    const dominantNotes = [
      {
        frequency: 240,
        noteName: 'B3',
        swara: null,
        frameCount: 60,
        sharePercent: 60,
        durationSeconds: 3,
      },
      {
        frequency: 480,
        noteName: 'B4',
        swara: null,
        frameCount: 40,
        sharePercent: 40,
        durationSeconds: 2,
      },
    ];

    const peaks = [makePeak(240), makePeak(480), makePeak(720), makePeak(1111)];
    const annotated = annotateHarmonics(peaks, dominantNotes, 0.02);

    expect(annotated[0].harmonicIndex).toBe(1);
    expect(annotated[0].harmonicOf).toBe(240);

    // 480 Hz matches k=2 of 240 (higher share 60%) over k=1 of 480 (share 40%)
    expect(annotated[1].harmonicIndex).toBe(2);
    expect(annotated[1].harmonicOf).toBe(240);

    expect(annotated[2].harmonicIndex).toBe(3);
    expect(annotated[2].harmonicOf).toBe(240);

    expect(annotated[3].harmonicIndex).toBeUndefined();
    expect(annotated[3].harmonicOf).toBeUndefined();
  });
});
