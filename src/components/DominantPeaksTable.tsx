import React from 'react';
import { DominantNote, SpectralPeak, TonicEstimationResult } from '../dsp/types';
import { frequencyToMusicalNote, frequencyToSwara } from '../dsp/notes';
import { formatHarmonicLabel } from '../dsp/harmonics';

interface DominantPeaksTableProps {
  peaks: SpectralPeak[];
  tonic: TonicEstimationResult;
  dominantNotes?: DominantNote[];
}

export const DominantPeaksTable: React.FC<DominantPeaksTableProps> = ({
  peaks,
  tonic,
  dominantNotes = [],
}) => {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <div className="glass-panel" style={{ padding: '20px' }}>
        <div style={{ marginBottom: '14px' }}>
          <h3 style={{ fontSize: '1.1rem', fontWeight: 600, color: '#f3f4f6' }}>Dominant Notes</h3>
          <p style={{ fontSize: '0.8rem', color: '#9ca3af' }}>
            Voiced fundamental pitch classes grouped by semitone and ranked by frame share
          </p>
        </div>

        <div style={{ overflowX: 'auto', maxHeight: '280px', overflowY: 'auto' }}>
          <table className="dsp-table" style={{ minWidth: '520px' }}>
            <thead>
              <tr>
                <th style={{ width: '90px', whiteSpace: 'nowrap' }}>Note</th>
                <th style={{ width: '140px', whiteSpace: 'nowrap' }}>Swara</th>
                <th style={{ width: '110px', whiteSpace: 'nowrap' }}>Frequency (Hz)</th>
                <th style={{ width: '90px', whiteSpace: 'nowrap' }}>Share</th>
                <th style={{ width: '100px', whiteSpace: 'nowrap' }}>Duration</th>
              </tr>
            </thead>
            <tbody>
              {dominantNotes.length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ textAlign: 'center', color: '#64748b', padding: '20px' }}>
                    No dominant voiced notes detected.
                  </td>
                </tr>
              ) : (
                dominantNotes.map((dn, idx) => (
                  <tr key={`${dn.noteName}-${idx}`}>
                    <td style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{dn.noteName || '—'}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      {dn.swara ? (
                        <span className="badge badge-amber">
                          {dn.swara.swara} ({dn.swara.shortCode})
                        </span>
                      ) : (
                        <span style={{ color: '#94a3b8' }}>—</span>
                      )}
                    </td>
                    <td style={{ fontFamily: 'monospace', whiteSpace: 'nowrap' }}>
                      {dn.frequency.toFixed(1)} Hz
                    </td>
                    <td style={{ fontFamily: 'monospace', whiteSpace: 'nowrap' }}>
                      {dn.sharePercent.toFixed(1)}%
                    </td>
                    <td style={{ fontFamily: 'monospace', whiteSpace: 'nowrap' }}>
                      {dn.durationSeconds.toFixed(2)} s
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="glass-panel" style={{ padding: '20px' }}>
        <div style={{ marginBottom: '14px' }}>
          <h3 style={{ fontSize: '1.1rem', fontWeight: 600, color: '#f3f4f6' }}>Dominant Frequency Peaks</h3>
          <p style={{ fontSize: '0.8rem', color: '#9ca3af' }}>
            Ranked local spectral maxima with parabolic interpolation and pitch mapping
          </p>
        </div>

        <div style={{ overflowX: 'auto', maxHeight: '340px', overflowY: 'auto' }}>
          <table className="dsp-table" style={{ minWidth: '680px' }}>
            <thead>
              <tr>
                <th style={{ width: '60px', whiteSpace: 'nowrap' }}>Rank</th>
                <th style={{ width: '130px', whiteSpace: 'nowrap' }}>Frequency (Hz)</th>
                <th style={{ width: '100px', whiteSpace: 'nowrap' }}>Magnitude</th>
                <th style={{ width: '90px', whiteSpace: 'nowrap' }}>Rel. Level</th>
                <th style={{ width: '120px', whiteSpace: 'nowrap' }}>Western Pitch</th>
                <th style={{ width: '130px', whiteSpace: 'nowrap' }}>Indian Swara</th>
                <th style={{ width: '170px', whiteSpace: 'nowrap' }}>Harmonic</th>
              </tr>
            </thead>
            <tbody>
              {peaks.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', color: '#64748b', padding: '24px' }}>
                    No dominant peaks detected above the noise floor.
                  </td>
                </tr>
              ) : (
                peaks.map((peak, idx) => {
                  const note = frequencyToMusicalNote(peak.frequency);
                  const swara =
                    tonic.isReliable && tonic.estimatedSaFreq
                      ? frequencyToSwara(peak.frequency, tonic.estimatedSaFreq)
                      : null;
                  const harmonicLabel = formatHarmonicLabel(peak);

                  return (
                    <tr key={idx}>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        <span className={idx === 0 ? 'badge badge-rose' : 'badge badge-cyan'}>
                          #{idx + 1}
                        </span>
                      </td>
                      <td style={{ fontWeight: 600, fontFamily: 'monospace', whiteSpace: 'nowrap' }}>
                        {peak.frequency.toFixed(2)} Hz
                      </td>
                      <td style={{ fontFamily: 'monospace', whiteSpace: 'nowrap' }}>
                        {peak.magnitude.toFixed(4)}
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        <span style={{ color: idx === 0 ? '#fb7185' : '#94a3b8' }}>
                          {peak.magnitudeDb.toFixed(1)} dB
                        </span>
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        {note ? (
                          <span>
                            <strong>{note.fullName}</strong>{' '}
                            <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>
                              ({note.centsOffset > 0 ? `+${note.centsOffset}` : note.centsOffset}¢)
                            </span>
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        {swara ? (
                          <span className="badge badge-amber">
                            {swara.swara} ({swara.shortCode})
                          </span>
                        ) : (
                          <span
                            style={{
                              color: '#94a3b8',
                              fontSize: '0.75rem',
                              background: 'rgba(255,255,255,0.04)',
                              padding: '2px 6px',
                              borderRadius: '4px',
                              border: '1px dashed rgba(255,255,255,0.1)',
                            }}
                          >
                            Tonic Uncertain
                          </span>
                        )}
                      </td>
                      <td style={{ whiteSpace: 'nowrap', fontSize: '0.82rem', color: '#cbd5e1' }}>
                        {harmonicLabel}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
