import { FrameAnalysis, ConsolidatedNoteSegment } from './types';
import { frequencyToMusicalNote, frequencyToSwara } from './notes';

/**
 * Consolidates consecutive voiced frames that represent the same musical note/swara
 * into unified, clean musical note segments.
 * 
 * If tonicSaFreq is provided, segmentation is based on the Indian Swara.
 * Otherwise, segmentation falls back to the Western musical note (e.g. C4, D4).
 */
export function consolidateNoteSegments(
  frames: FrameAnalysis[],
  tonicSaFreq: number | null = null
): ConsolidatedNoteSegment[] {
  const voicedFrames = frames.filter((f) => !f.isSilent && f.pitch && f.pitch.isReliable);
  if (voicedFrames.length === 0) return [];

  const segments: ConsolidatedNoteSegment[] = [];
  let currentGroup: FrameAnalysis[] = [];
  let currentKey = '';

  const getFrameKey = (f: FrameAnalysis): string => {
    if (tonicSaFreq && f.pitch) {
      const sw = frequencyToSwara(f.pitch.frequency, tonicSaFreq);
      if (sw) {
        return `${sw.swara}_${sw.relativeOctave}`;
      }
    }
    return f.musicalNote ? f.musicalNote.fullName : 'unknown';
  };

  for (let i = 0; i < voicedFrames.length; i++) {
    const frame = voicedFrames[i];
    const key = getFrameKey(frame);

    // If frame is consecutive and has the same note key, continue group
    if (currentGroup.length === 0) {
      currentGroup.push(frame);
      currentKey = key;
    } else {
      const prevFrame = currentGroup[currentGroup.length - 1];
      const isConsecutive = frame.frameIndex === prevFrame.frameIndex + 1 ||
        (frame.timeStart - prevFrame.timeEnd) <= 0.08; // gap <= 80ms

      if (key === currentKey && isConsecutive) {
        currentGroup.push(frame);
      } else {
        // Emit previous group
        segments.push(createSegment(segments.length, currentGroup, tonicSaFreq));
        currentGroup = [frame];
        currentKey = key;
      }
    }
  }

  if (currentGroup.length > 0) {
    segments.push(createSegment(segments.length, currentGroup, tonicSaFreq));
  }

  return segments;
}

function createSegment(
  index: number,
  group: FrameAnalysis[],
  tonicSaFreq: number | null
): ConsolidatedNoteSegment {
  const timeStart = group[0].timeStart;
  const timeEnd = group[group.length - 1].timeEnd;
  const duration = Math.max(0.01, timeEnd - timeStart);

  const pitches = group.map((f) => f.pitch!.frequency);
  const confidences = group.map((f) => f.pitch!.confidence);

  const meanPitchHz = pitches.reduce((a, b) => a + b, 0) / pitches.length;
  const meanConfidence = confidences.reduce((a, b) => a + b, 0) / confidences.length;

  const musicalNote = frequencyToMusicalNote(meanPitchHz);
  const swara = tonicSaFreq ? frequencyToSwara(meanPitchHz, tonicSaFreq) : null;

  const cents = swara ? swara.centsDeviation : musicalNote ? musicalNote.centsOffset : 0;
  let tuningState: 'in_tune' | 'flat' | 'sharp' = 'in_tune';
  if (cents < -25) tuningState = 'flat';
  else if (cents > 25) tuningState = 'sharp';

  return {
    segmentIndex: index,
    timeStart,
    timeEnd,
    duration,
    meanPitchHz,
    musicalNote,
    swara,
    frameCount: group.length,
    meanConfidence,
    tuningState,
  };
}
