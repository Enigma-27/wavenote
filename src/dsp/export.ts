/**
 * WaveNote DSP Core - CSV Exporter
 * 
 * Exports the complete frame-by-frame and dominant frequency peak analysis
 * as standard RFC 4180 compliant CSV files for lab reports and verification.
 */

import { CompleteAnalysisReport } from './types';
import { formatHarmonicLabel } from './harmonics';

export function generateAnalysisCsv(report: CompleteAnalysisReport): string {
  const lines: string[] = [];

  // Metadata headers
  lines.push('# WaveNote DSP Analysis Export');
  lines.push(`# Duration: ${report.summary.duration.toFixed(3)} s`);
  lines.push(`# Sample Rate: ${report.summary.sampleRate} Hz`);
  lines.push(`# FFT Size: ${report.summary.fftSize}`);
  lines.push(`# Total Frames: ${report.summary.totalFrames}`);
  lines.push(`# Voiced Frames: ${report.summary.voicedFrames}`);
  lines.push(
    `# Estimated Tonic Sa: ${
      report.summary.estimatedTonic.isReliable
        ? `${report.summary.estimatedTonic.estimatedSaFreq?.toFixed(2)} Hz`
        : 'Uncertain / Not Identified'
    }`
  );
  lines.push(`# Tonic Note Reason: ${report.summary.estimatedTonic.reason}`);
  lines.push('');

  // Dominant Notes Section
  lines.push('--- Dominant Notes ---');
  lines.push('Note,Swara,Frequency (Hz),Share (%),Duration (s)');
  report.dominantNotes.forEach((dn) => {
    const swaraStr = dn.swara ? `${dn.swara.swara} (${dn.swara.shortCode})` : 'N/A';
    lines.push(
      `"${dn.noteName}","${swaraStr}",${dn.frequency.toFixed(2)},${dn.sharePercent.toFixed(
        1
      )},${dn.durationSeconds.toFixed(2)}`
    );
  });
  lines.push('');

  // Top Dominant Spectral Peaks Section
  lines.push('--- Top Dominant Global Spectral Peaks ---');
  lines.push('Rank,Bin Index,Frequency (Hz),Magnitude,Magnitude (dB),Harmonic');
  report.topDominantPeaks.forEach((peak, index) => {
    const harmonic = formatHarmonicLabel(peak);
    lines.push(
      `${index + 1},${peak.binIndex},${peak.frequency.toFixed(2)},${peak.magnitude.toFixed(
        5
      )},${peak.magnitudeDb.toFixed(2)},"${harmonic}"`
    );
  });
  lines.push('');

  // Frame-by-Frame Pitch & Swara Trajectory Section
  lines.push('--- Frame-by-Frame Pitch & Swara Trajectory ---');
  lines.push(
    'Frame,Time Start (s),Time End (s),RMS Energy,Is Voiced,F0 Pitch (Hz),Pitch Confidence,Musical Note,Cents Offset,Swara,Swara Octave,Swara Cents Deviation,Dominant Peak 1 (Hz)'
  );

  for (const f of report.frames) {
    const timeStart = f.timeStart.toFixed(3);
    const timeEnd = f.timeEnd.toFixed(3);
    const rms = f.rms.toFixed(5);
    const isVoiced = !f.isSilent && f.pitch?.isReliable ? 'YES' : 'NO';
    const pitchHz = f.pitch && f.pitch.isReliable ? f.pitch.frequency.toFixed(2) : 'N/A';
    const confidence = f.pitch ? f.pitch.confidence.toFixed(2) : '0.00';
    const noteName = f.musicalNote ? f.musicalNote.fullName : 'N/A';
    const centsOffset = f.musicalNote ? f.musicalNote.centsOffset.toString() : 'N/A';
    const swara = f.swara ? f.swara.swara : 'N/A';
    const swaraOctave = f.swara
      ? f.swara.relativeOctave === 0
        ? 'Madhya'
        : f.swara.relativeOctave < 0
        ? 'Mandra'
        : 'Taar'
      : 'N/A';
    const swaraCents = f.swara ? f.swara.centsDeviation.toString() : 'N/A';
    const domPeak1 = f.peaks.length > 0 ? f.peaks[0].frequency.toFixed(2) : 'N/A';

    lines.push(
      `${f.frameIndex},${timeStart},${timeEnd},${rms},${isVoiced},${pitchHz},${confidence},"${noteName}",${centsOffset},"${swara}",${swaraOctave},${swaraCents},${domPeak1}`
    );
  }

  return lines.join('\n');
}

/**
 * Triggers a client-side file download of the CSV content.
 */
export function downloadCsvFile(csvContent: string, filename = 'wavenote_dsp_analysis.csv'): void {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
