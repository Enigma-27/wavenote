/**
 * WaveNote DSP Core - Pitch Conversion & Indian Classical Swara Mapping
 * 
 * References:
 * - Tuning Standard: A4 = 440.00 Hz
 * - MIDI pitch formula: m = 69 + 12 * log2(f / 440)
 * - Cents deviation: cents = 1200 * log2(f / f_nominal)
 * - 12 Indian Classical Swaras:
 *     0: Sa          (S)
 *     1: Komal Re    (r)
 *     2: Shuddha Re  (R)
 *     3: Komal Ga    (g)
 *     4: Shuddha Ga  (G)
 *     5: Shuddha Ma  (m)
 *     6: Tivra Ma    (M)
 *     7: Pa          (P)
 *     8: Komal Dha   (d)
 *     9: Shuddha Dha (D)
 *    10: Komal Ni    (n)
 *    11: Shuddha Ni  (N)
 */

import { MusicalNote, SwaraMapping, SwaraName } from './types';

export const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

export const SWARA_TABLE: { name: SwaraName; shortCode: string; semitone: number }[] = [
  { name: 'Sa', shortCode: 'S', semitone: 0 },
  { name: 'Komal Re', shortCode: 'r', semitone: 1 },
  { name: 'Shuddha Re', shortCode: 'R', semitone: 2 },
  { name: 'Komal Ga', shortCode: 'g', semitone: 3 },
  { name: 'Shuddha Ga', shortCode: 'G', semitone: 4 },
  { name: 'Shuddha Ma', shortCode: 'm', semitone: 5 },
  { name: 'Tivra Ma', shortCode: 'M', semitone: 6 },
  { name: 'Pa', shortCode: 'P', semitone: 7 },
  { name: 'Komal Dha', shortCode: 'd', semitone: 8 },
  { name: 'Shuddha Dha', shortCode: 'D', semitone: 9 },
  { name: 'Komal Ni', shortCode: 'n', semitone: 10 },
  { name: 'Shuddha Ni', shortCode: 'N', semitone: 11 },
];

/**
 * Converts a frequency in Hz to a Western Musical Note (equal temperament, A4 = 440 Hz).
 */
export function frequencyToMusicalNote(frequency: number, a4Ref = 440.0): MusicalNote | null {
  if (frequency <= 10) return null;

  // Exact fractional MIDI number
  const midiExact = 69 + 12 * Math.log2(frequency / a4Ref);
  const midiRounded = Math.round(midiExact);
  const centsOffset = Math.round((midiExact - midiRounded) * 100);

  // Note index from C0 (MIDI 12)
  const noteIndex = ((midiRounded % 12) + 12) % 12;
  const name = NOTE_NAMES[noteIndex];
  const octave = Math.floor(midiRounded / 12) - 1;
  const fullName = `${name}${octave}`;

  return {
    name,
    octave,
    fullName,
    frequency,
    centsOffset,
    midiNumber: midiRounded,
  };
}

/**
 * Maps a frequency to an Indian classical Swara relative to an estimated/reference tonic (Sa).
 * Calculates relative semitone interval (0-11), octave saptak (-1 Mandra, 0 Madhya, +1 Taar),
 * and cents deviation from equal-tempered swara position.
 * Handles negative intervals (frequencies below Sa) and multi-octave shifts mathematically cleanly.
 */
export function frequencyToSwara(
  frequency: number,
  tonicSaFreq: number
): SwaraMapping | null {
  if (frequency <= 10 || tonicSaFreq <= 10) return null;

  // Exact fractional semitones relative to tonic: 12 * log2(f / Sa)
  const exactSemitones = 12 * Math.log2(frequency / tonicSaFreq);

  // Mathematical floor to get octave displacement
  const relativeOctave = Math.floor(exactSemitones / 12);
  let semitoneInOctave = exactSemitones - relativeOctave * 12;

  // Round to nearest integer semitone [0..11]
  let roundedSemitone = Math.round(semitoneInOctave);
  let finalOctave = relativeOctave;
  if (roundedSemitone >= 12) {
    roundedSemitone = 0;
    finalOctave += 1;
  }

  const centsDeviation = Math.round((semitoneInOctave - roundedSemitone) * 100);
  const swaraDef = SWARA_TABLE[roundedSemitone];

  // Theoretical exact 12-TET frequency of this swara
  const theoreticalFreq = tonicSaFreq * Math.pow(2, (finalOctave * 12 + roundedSemitone) / 12);

  return {
    swara: swaraDef.name,
    shortCode: swaraDef.shortCode,
    relativeOctave: finalOctave,
    semitoneDistance: roundedSemitone,
    centsDeviation,
    tonicFrequency: tonicSaFreq,
    swaraFrequency: theoreticalFreq,
  };
}

/**
 * Calculates cents difference between measured frequency and target frequency:
 * cents = 1200 * log2(f / target)
 */
export function calculateCentsError(frequency: number, targetFrequency: number): number {
  if (frequency <= 0 || targetFrequency <= 0) return 0;
  return 1200 * Math.log2(frequency / targetFrequency);
}
