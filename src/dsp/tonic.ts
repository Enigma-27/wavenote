/**
 * WaveNote DSP Core - Automatic Tonic (Sa) Estimation
 * 
 * In Indian Classical Music, Sa (Tonic) is the foundational anchor pitch.
 * Rather than demanding manual user configuration, WaveNote inspects the distribution
 * of reliable pitch estimates across the recording.
 * 
 * Multi-factor Scoring Algorithm:
 * 1. Collect reliable, voiced pitch observations.
 * 2. Fold into 12 semitone chroma bins (accounting for octave equivalence).
 * 3. Evaluate each chroma candidate as potential Sa:
 *    - Recurrence & Duration Weight: Sa is typically a prominent, recurrent anchor note.
 *    - Pa Consonance (Perfect Fifth, +7 semitones): Samvadi/fundamental support.
 *    - Shuddha Ma Consonance (Perfect Fourth, +5 semitones): Strong structural consonant pole.
 *    - Shuddha Ga Consonance (Major Third, +4 semitones) / Komal Ga (+3 semitones).
 *    - Boundary Bonus: Sa frequently occurs at phrase boundaries (initial/final voiced notes).
 * 4. Separate Confidence Levels:
 *    - 'identified': Strong margin (>= 1.15) and high consonant reinforcement (confidence >= 0.65).
 *    - 'tentative': Leading candidate has highest score with plausible consonance (confidence >= 0.45).
 *    - 'uncertain': Insufficient voiced frames (< 6), monotone pitch spread (< 2 pitch classes),
 *      or virtually tied candidates.
 * 5. Honest Uncertainty Handling:
 *    - Explicitly explains the ambiguity, states active pitch classes, and returns candidate scores.
 */

import { TonicEstimationResult, TonicCandidate, TonicStatus } from './types';
import { frequencyToMusicalNote } from './notes';

export interface TonicEstimationOptions {
  minVoicedFrames?: number; // Minimum number of reliable frames required (default 6)
  minPitchSpreadSemitones?: number; // Minimum distinct pitch semitones (default 2)
  minIdentifiedMargin?: number; // Margin for 'identified' status (default 1.15)
  minTentativeMargin?: number; // Margin for 'tentative' status (default 1.04)
}

export function estimateAutomaticTonic(
  pitchFrequencies: number[],
  options: TonicEstimationOptions = {}
): TonicEstimationResult {
  const {
    minVoicedFrames = 6,
    minPitchSpreadSemitones = 2,
    minIdentifiedMargin = 1.15,
    minTentativeMargin = 1.04,
  } = options;

  // Filter out non-positive/spurious values
  const validPitches = pitchFrequencies.filter((f) => f >= 55 && f <= 950);
  const voicedFramesCount = validPitches.length;

  // 1. Check data sufficiency
  if (voicedFramesCount < minVoicedFrames) {
    return {
      estimatedSaFreq: null,
      confidence: 0,
      isReliable: false,
      status: 'uncertain',
      reason: `Insufficient voiced audio data (${voicedFramesCount} reliable frames observed, minimum ${minVoicedFrames} required for evidence-based tonic estimation).`,
      voicedFramesCount,
      candidateNotes: [],
    };
  }

  // 2. Map pitches to fractional MIDI semitones: 69 + 12 * log2(f / 440)
  const midiPitches = validPitches.map((f) => 69 + 12 * Math.log2(f / 440.0));
  const chromaBins = new Float32Array(12); // 12 pitch classes (0=C, 1=C#, ..., 9=A, etc.)
  const chromaPitches: number[][] = Array.from({ length: 12 }, () => []);

  for (let i = 0; i < midiPitches.length; i++) {
    const midi = midiPitches[i];
    const roundedMidi = Math.round(midi);
    const chroma = ((roundedMidi % 12) + 12) % 12;
    chromaBins[chroma] += 1;
    chromaPitches[chroma].push(validPitches[i]);
  }

  // Count active distinct pitch classes (with at least 4% of total frames)
  const activePitchClasses = chromaBins.filter((count) => count >= validPitches.length * 0.04).length;

  if (activePitchClasses < minPitchSpreadSemitones) {
    // Only 1 pitch class active (e.g. pure isolated monotone)
    const activeChroma = chromaBins.findIndex((count) => count > 0);
    const pitches = activeChroma >= 0 ? chromaPitches[activeChroma] : [];
    const repFreq = pitches.length > 0 ? pitches[Math.floor(pitches.length / 2)] : 440;
    const note = frequencyToMusicalNote(repFreq);

    return {
      estimatedSaFreq: null,
      confidence: 0.15,
      isReliable: false,
      status: 'uncertain',
      reason: `Recording contains only an isolated single tone (${note?.fullName || 'Pitch'}) without melodic progression. A multi-note musical context is required to determine Sa reliably.`,
      voicedFramesCount,
      candidateNotes: [
        {
          noteName: note?.fullName || 'Isolated Tone',
          freq: repFreq,
          score: Math.round(chromaBins[activeChroma] || 0),
          chroma: activeChroma,
          framePercentage: 100,
        },
      ],
    };
  }

  // Phrase boundary evaluation: initial and final notes of melody often emphasize Sa
  const initialChroma = ((Math.round(midiPitches[0]) % 12) + 12) % 12;
  const finalChroma = ((Math.round(midiPitches[midiPitches.length - 1]) % 12) + 12) % 12;

  // 3. Score each chroma candidate as potential Sa
  const candidateScores: TonicCandidate[] = [];

  for (let saChroma = 0; saChroma < 12; saChroma++) {
    const saCount = chromaBins[saChroma];
    if (saCount === 0) continue;

    const paChroma = (saChroma + 7) % 12;
    const maChroma = (saChroma + 5) % 12;
    const shuddhaGaChroma = (saChroma + 4) % 12;
    const komalGaChroma = (saChroma + 3) % 12;

    const paCount = chromaBins[paChroma];
    const maCount = chromaBins[maChroma];
    const shuddhaGaCount = chromaBins[shuddhaGaChroma];
    const komalGaCount = chromaBins[komalGaChroma];

    // Consonance weight calculation
    let score = saCount * 1.0 + paCount * 0.8 + maCount * 0.55 + Math.max(shuddhaGaCount, komalGaCount) * 0.35;

    // Small boundary reinforcement if phrase starts or ends on this chroma
    if (saChroma === initialChroma) score += validPitches.length * 0.08;
    if (saChroma === finalChroma) score += validPitches.length * 0.12;

    // Representative frequency: median frequency within this chroma bin
    const pitches = chromaPitches[saChroma].slice().sort((a, b) => a - b);
    const medianFreq = pitches[Math.floor(pitches.length / 2)];
    const noteInfo = frequencyToMusicalNote(medianFreq);

    candidateScores.push({
      noteName: noteInfo?.fullName || `Chroma ${saChroma}`,
      freq: medianFreq,
      score: Math.round(score * 10) / 10,
      chroma: saChroma,
      framePercentage: Math.round((saCount / validPitches.length) * 100),
    });
  }

  candidateScores.sort((a, b) => b.score - a.score);

  if (candidateScores.length === 0) {
    return {
      estimatedSaFreq: null,
      confidence: 0,
      isReliable: false,
      status: 'uncertain',
      reason: 'No stable musical pitch clusters detected in the recording.',
      voicedFramesCount,
      candidateNotes: [],
    };
  }

  const topCandidate = candidateScores[0];
  const secondScore = candidateScores.length > 1 ? candidateScores[1].score : 0;
  const margin = secondScore > 0 ? topCandidate.score / secondScore : 2.0;

  // Determine status and confidence
  let status: TonicStatus = 'uncertain';
  let isReliable = false;
  let confidence = 0.2;
  let reason = '';

  if (margin >= minIdentifiedMargin && topCandidate.framePercentage >= 15) {
    status = 'identified';
    isReliable = true;
    confidence = Math.min(0.96, Math.round((0.65 + Math.min(margin - 1.0, 0.8) * 0.35) * 100) / 100);
    reason = `Identified tonic Sa at ${topCandidate.freq.toFixed(1)} Hz (${topCandidate.noteName}) supported by ${topCandidate.framePercentage}% frame recurrence and consonant interval relationships.`;
  } else if (margin >= minTentativeMargin) {
    status = 'tentative';
    isReliable = true; // usable for swara mapping, with clear tentative indication
    confidence = Math.min(0.64, Math.round((0.45 + (margin - 1.0) * 1.5) * 100) / 100);
    const alt = candidateScores[1];
    reason = `Tentative Sa estimated at ${topCandidate.freq.toFixed(1)} Hz (${topCandidate.noteName}). Alternative candidate ${alt.noteName} (${alt.freq.toFixed(1)} Hz) is also prominent (margin: ${margin.toFixed(2)}x).`;
  } else {
    status = 'uncertain';
    isReliable = false;
    confidence = Math.round((margin - 1.0) * 100) / 100;
    const alt = candidateScores[1];
    reason = `Tonic estimation is ambiguous: Top candidate (${topCandidate.noteName}) is virtually tied with ${alt ? alt.noteName : 'alternatives'} (margin: ${margin.toFixed(2)}x vs required ${minTentativeMargin}x).`;
  }

  return {
    estimatedSaFreq: isReliable ? topCandidate.freq : null,
    confidence,
    isReliable,
    status,
    reason,
    voicedFramesCount,
    candidateNotes: candidateScores.slice(0, 4),
  };
}
