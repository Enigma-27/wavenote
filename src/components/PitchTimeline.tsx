import React, { useState, useMemo } from 'react';
import { FrameAnalysis, TonicEstimationResult } from '../dsp/types';
import { consolidateNoteSegments } from '../dsp/segmentation';
import { ListFilter, Layers, Music } from 'lucide-react';

interface PitchTimelineProps {
  frames: FrameAnalysis[];
  tonic: TonicEstimationResult;
  manualTonicSaFreq?: number | null;
}

export const PitchTimeline: React.FC<PitchTimelineProps> = ({ frames, tonic, manualTonicSaFreq }) => {
  const [viewMode, setViewMode] = useState<'consolidated' | 'raw'>('consolidated');

  // Active tonic frequency to use: manual override if given, otherwise auto-detected Sa
  const effectiveTonicFreq = manualTonicSaFreq !== undefined && manualTonicSaFreq !== null
    ? manualTonicSaFreq
    : (tonic.isReliable && tonic.estimatedSaFreq ? tonic.estimatedSaFreq : null);

  const voicedFrames = useMemo(() => {
    return frames.filter((f) => !f.isSilent && f.pitch?.isReliable);
  }, [frames]);

  const consolidatedSegments = useMemo(() => {
    return consolidateNoteSegments(frames, effectiveTonicFreq);
  }, [frames, effectiveTonicFreq]);

  return (
    <div className="glass-panel" style={{ padding: '20px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', flexWrap: 'wrap', gap: '10px' }}>
        <div>
          <h3 style={{ fontSize: '1.1rem', fontWeight: 600, color: '#f3f4f6' }}>
            Pitch & Swara Chronological Trajectory
          </h3>
          <p style={{ fontSize: '0.8rem', color: '#9ca3af' }}>
            {viewMode === 'consolidated'
              ? 'Consolidated musical note-level events grouped across sustained frames'
              : 'Detailed frame-by-frame fundamental frequency tracking (4096-sample window)'}
          </p>
        </div>

        {/* View Mode Toggle */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <div
            style={{
              display: 'inline-flex',
              background: 'rgba(255, 255, 255, 0.05)',
              borderRadius: '8px',
              padding: '3px',
              border: '1px solid rgba(255, 255, 255, 0.08)',
            }}
          >
            <button
              type="button"
              onClick={() => setViewMode('consolidated')}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '6px 12px',
                borderRadius: '6px',
                fontSize: '0.78rem',
                fontWeight: 600,
                border: 'none',
                cursor: 'pointer',
                background: viewMode === 'consolidated' ? '#0284c7' : 'transparent',
                color: viewMode === 'consolidated' ? '#ffffff' : '#94a3b8',
                transition: 'all 0.15s ease',
              }}
            >
              <Music size={13} />
              Consolidated Notes ({consolidatedSegments.length})
            </button>
            <button
              type="button"
              onClick={() => setViewMode('raw')}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '6px 12px',
                borderRadius: '6px',
                fontSize: '0.78rem',
                fontWeight: 600,
                border: 'none',
                cursor: 'pointer',
                background: viewMode === 'raw' ? '#0284c7' : 'transparent',
                color: viewMode === 'raw' ? '#ffffff' : '#94a3b8',
                transition: 'all 0.15s ease',
              }}
            >
              <Layers size={13} />
              Raw Frames ({voicedFrames.length})
            </button>
          </div>
        </div>
      </div>

      {viewMode === 'consolidated' ? (
        /* 1. Consolidated Notes Table */
        <div style={{ overflowX: 'auto', maxHeight: '340px', overflowY: 'auto' }}>
          <table className="dsp-table" style={{ minWidth: '780px' }}>
            <thead>
              <tr>
                <th style={{ width: '60px', whiteSpace: 'nowrap' }}>#</th>
                <th style={{ width: '140px', whiteSpace: 'nowrap' }}>Time Span</th>
                <th style={{ width: '100px', whiteSpace: 'nowrap' }}>Duration</th>
                <th style={{ width: '110px', whiteSpace: 'nowrap' }}>Mean F0</th>
                <th style={{ width: '120px', whiteSpace: 'nowrap' }}>Western Note</th>
                <th style={{ width: '160px', whiteSpace: 'nowrap' }}>Indian Swara</th>
                <th style={{ width: '100px', whiteSpace: 'nowrap' }}>Cents Dev.</th>
                <th style={{ width: '80px', whiteSpace: 'nowrap' }}>Frames</th>
                <th style={{ width: '110px', whiteSpace: 'nowrap' }}>Tuning State</th>
              </tr>
            </thead>
            <tbody>
              {consolidatedSegments.length === 0 ? (
                <tr>
                  <td colSpan={9} style={{ textAlign: 'center', color: '#64748b', padding: '28px' }}>
                    No sustained voiced notes identified in audio.
                  </td>
                </tr>
              ) : (
                consolidatedSegments.map((seg) => {
                  const pitchHz = seg.meanPitchHz.toFixed(1);
                  const note = seg.musicalNote;
                  const swara = seg.swara;
                  const cents = swara ? swara.centsDeviation : note ? note.centsOffset : 0;

                  let tuningBadge = <span className="badge badge-emerald">In Tune (±25¢)</span>;
                  if (seg.tuningState === 'flat') {
                    tuningBadge = <span className="badge badge-amber">Flat ({cents}¢)</span>;
                  } else if (seg.tuningState === 'sharp') {
                    tuningBadge = <span className="badge badge-rose">Sharp (+{cents}¢)</span>;
                  }

                  const saptakLabel = swara
                    ? swara.relativeOctave === 0
                      ? 'Madhya'
                      : swara.relativeOctave < 0
                      ? 'Mandra'
                      : 'Taar'
                    : '';

                  return (
                    <tr key={seg.segmentIndex}>
                      <td style={{ color: '#64748b', fontFamily: 'monospace' }}>#{seg.segmentIndex + 1}</td>
                      <td style={{ fontFamily: 'monospace', color: '#94a3b8', whiteSpace: 'nowrap' }}>
                        {seg.timeStart.toFixed(2)}s – {seg.timeEnd.toFixed(2)}s
                      </td>
                      <td style={{ fontFamily: 'monospace', color: '#cbd5e1', fontWeight: 600 }}>
                        {seg.duration.toFixed(2)}s
                      </td>
                      <td style={{ fontWeight: 600, fontFamily: 'monospace', color: '#38bdf8', whiteSpace: 'nowrap' }}>
                        {pitchHz} Hz
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        <strong>{note ? note.fullName : '—'}</strong>
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        {swara ? (
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                            <span className="badge badge-amber" style={{ fontSize: '0.8rem', padding: '3px 8px' }}>
                              {swara.swara} ({swara.shortCode})
                            </span>
                            <span style={{ fontSize: '0.72rem', color: '#64748b' }}>
                              {saptakLabel}
                            </span>
                          </div>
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
                      <td style={{ fontFamily: 'monospace', whiteSpace: 'nowrap' }}>
                        {cents > 0 ? `+${cents}¢` : `${cents}¢`}
                      </td>
                      <td style={{ color: '#94a3b8', fontFamily: 'monospace' }}>
                        {seg.frameCount}
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}>{tuningBadge}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      ) : (
        /* 2. Raw Frames Table */
        <div style={{ overflowX: 'auto', maxHeight: '340px', overflowY: 'auto' }}>
          <table className="dsp-table" style={{ minWidth: '780px' }}>
            <thead>
              <tr>
                <th style={{ width: '130px', whiteSpace: 'nowrap' }}>Time Interval</th>
                <th style={{ width: '105px', whiteSpace: 'nowrap' }}>Pitch (F0)</th>
                <th style={{ width: '110px', whiteSpace: 'nowrap' }}>Western Note</th>
                <th style={{ width: '150px', whiteSpace: 'nowrap' }}>Indian Swara</th>
                <th style={{ width: '100px', whiteSpace: 'nowrap' }}>Cents Dev.</th>
                <th style={{ width: '100px', whiteSpace: 'nowrap' }}>Clarity</th>
                <th style={{ width: '110px', whiteSpace: 'nowrap' }}>Tuning State</th>
              </tr>
            </thead>
            <tbody>
              {voicedFrames.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', color: '#64748b', padding: '28px' }}>
                    No sustained voiced notes identified in recording.
                  </td>
                </tr>
              ) : (
                voicedFrames.map((f) => {
                  const pitchHz = f.pitch ? f.pitch.frequency.toFixed(1) : '—';
                  const note = f.musicalNote;
                  const swara = effectiveTonicFreq && f.pitch
                    ? f.swara || null
                    : f.swara;
                  const cents = swara ? swara.centsDeviation : note ? note.centsOffset : 0;

                  let tuningBadge = <span className="badge badge-emerald">In Tune (±25¢)</span>;
                  if (cents < -25) {
                    tuningBadge = <span className="badge badge-amber">Flat ({cents}¢)</span>;
                  } else if (cents > 25) {
                    tuningBadge = <span className="badge badge-rose">Sharp (+{cents}¢)</span>;
                  }

                  const saptakLabel = swara
                    ? swara.relativeOctave === 0
                      ? 'Madhya'
                      : swara.relativeOctave < 0
                      ? 'Mandra'
                      : 'Taar'
                    : '';

                  return (
                    <tr key={f.frameIndex}>
                      <td style={{ fontFamily: 'monospace', color: '#94a3b8', whiteSpace: 'nowrap' }}>
                        {f.timeStart.toFixed(2)}s – {f.timeEnd.toFixed(2)}s
                      </td>
                      <td style={{ fontWeight: 600, fontFamily: 'monospace', color: '#38bdf8', whiteSpace: 'nowrap' }}>
                        {pitchHz} Hz
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        <strong>{note ? note.fullName : '—'}</strong>
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        {swara ? (
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                            <span className="badge badge-amber">
                              {swara.swara} ({swara.shortCode})
                            </span>
                            <span style={{ fontSize: '0.72rem', color: '#64748b' }}>
                              {saptakLabel}
                            </span>
                          </div>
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
                      <td style={{ fontFamily: 'monospace', whiteSpace: 'nowrap' }}>
                        {cents > 0 ? `+${cents}¢` : `${cents}¢`}
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <div
                            style={{
                              width: '36px',
                              height: '6px',
                              background: '#1e293b',
                              borderRadius: '3px',
                              overflow: 'hidden',
                            }}
                          >
                            <div
                              style={{
                                width: `${Math.round((f.pitch?.confidence || 0) * 100)}%`,
                                height: '100%',
                                background: '#0ea5e9',
                              }}
                            ></div>
                          </div>
                          <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>
                            {((f.pitch?.confidence || 0) * 100).toFixed(0)}%
                          </span>
                        </div>
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}>{tuningBadge}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
