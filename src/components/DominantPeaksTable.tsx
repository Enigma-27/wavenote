import React from 'react';
import { SpectralPeak, TonicEstimationResult } from '../dsp/types';
import { frequencyToMusicalNote, frequencyToSwara } from '../dsp/notes';

interface DominantPeaksTableProps {
  peaks: SpectralPeak[];
  tonic: TonicEstimationResult;
}

export const DominantPeaksTable: React.FC<DominantPeaksTableProps> = ({ peaks, tonic }) => {
  return (
    <div className="glass-panel" style={{ padding: '20px' }}>
      <div style={{ marginBottom: '14px' }}>
        <h3 style={{ fontSize: '1.1rem', fontWeight: 600, color: '#f3f4f6' }}>Dominant Frequency Peaks</h3>
        <p style={{ fontSize: '0.8rem', color: '#9ca3af' }}>
          Ranked local spectral maxima with parabolic interpolation and pitch mapping
        </p>
      </div>

      <div style={{ overflowX: 'auto', maxHeight: '340px', overflowY: 'auto' }}>
        <table className="dsp-table" style={{ minWidth: '560px' }}>
          <thead>
            <tr>
              <th style={{ width: '60px', whiteSpace: 'nowrap' }}>Rank</th>
              <th style={{ width: '130px', whiteSpace: 'nowrap' }}>Frequency (Hz)</th>
              <th style={{ width: '100px', whiteSpace: 'nowrap' }}>Magnitude</th>
              <th style={{ width: '90px', whiteSpace: 'nowrap' }}>Rel. Level</th>
              <th style={{ width: '120px', whiteSpace: 'nowrap' }}>Western Pitch</th>
              <th style={{ width: '130px', whiteSpace: 'nowrap' }}>Indian Swara</th>
            </tr>
          </thead>
          <tbody>
            {peaks.length === 0 ? (
              <tr>
                <td colSpan={6} style={{ textAlign: 'center', color: '#64748b', padding: '24px' }}>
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
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
