import React, { useState } from 'react';
import { TonicEstimationResult } from '../dsp/types';
import { CheckCircle2, AlertTriangle, HelpCircle, Activity, SlidersHorizontal } from 'lucide-react';
import { frequencyToMusicalNote, NOTE_NAMES } from '../dsp/notes';

// Common Indian Classical tonic base frequencies in standard Madhya Saptak (~Octave 3/4)
// Standard Middle C is C4 = 261.63 Hz, C3 = 130.81 Hz
const COMMON_TONICS = [
  { note: 'C3 (Male low)', freq: 130.81 },
  { note: 'C#3 / Db3 (Male common)', freq: 138.59 },
  { note: 'D3 (Male common)', freq: 146.83 },
  { note: 'D#3 (Male)', freq: 155.56 },
  { note: 'A3 (Female low)', freq: 220.00 },
  { note: 'A#3 / Bb3 (Female)', freq: 233.08 },
  { note: 'B3 (Female)', freq: 246.94 },
  { note: 'C4 (Female standard)', freq: 261.63 },
  { note: 'C#4 (Female standard)', freq: 277.18 },
  { note: 'D4 (Female high)', freq: 293.66 },
];

interface TonicCardProps {
  tonic: TonicEstimationResult;
  manualTonicSaFreq: number | null;
  onManualTonicChange: (freq: number | null) => void;
}

export const TonicCard: React.FC<TonicCardProps> = ({
  tonic,
  manualTonicSaFreq,
  onManualTonicChange,
}) => {
  const isManualMode = manualTonicSaFreq !== null;
  const effectiveSaFreq = isManualMode ? manualTonicSaFreq : tonic.estimatedSaFreq;
  const noteInfo = effectiveSaFreq ? frequencyToMusicalNote(effectiveSaFreq) : null;

  // Determine visual styling based on tonic status
  let statusBadge = <span className="badge badge-amber">Tonic Uncertain</span>;
  let statusBorder = '4px solid #f59e0b';
  let statusIcon = <AlertTriangle size={20} color="#f59e0b" />;

  if (isManualMode) {
    statusBadge = <span className="badge badge-cyan">Manual Override Active</span>;
    statusBorder = '4px solid #06b6d4';
    statusIcon = <SlidersHorizontal size={20} color="#06b6d4" />;
  } else if (tonic.status === 'identified') {
    statusBadge = <span className="badge badge-emerald">Tonic Auto-Identified</span>;
    statusBorder = '4px solid #10b981';
    statusIcon = <CheckCircle2 size={20} color="#10b981" />;
  } else if (tonic.status === 'tentative') {
    statusBadge = <span className="badge badge-cyan">Tentative Sa</span>;
    statusBorder = '4px solid #06b6d4';
    statusIcon = <Activity size={20} color="#06b6d4" />;
  }

  return (
    <div
      className="glass-panel"
      style={{
        padding: '20px',
        borderLeft: statusBorder,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px', flexWrap: 'wrap', gap: '8px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          {statusIcon}
          <h3 style={{ fontSize: '1.05rem', fontWeight: 600, color: '#f3f4f6' }}>
            Tonic (Adhara Shadja / Sa) Reference
          </h3>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          {statusBadge}
        </div>
      </div>

      {/* Manual Override Controls */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          background: 'rgba(255, 255, 255, 0.03)',
          padding: '8px 12px',
          borderRadius: '8px',
          border: '1px solid rgba(255, 255, 255, 0.06)',
          marginBottom: '14px',
          flexWrap: 'wrap',
          gap: '8px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.82rem', color: '#cbd5e1' }}>
          <SlidersHorizontal size={14} color="#38bdf8" />
          <span>Tonic Mode:</span>
          <button
            type="button"
            onClick={() => onManualTonicChange(null)}
            style={{
              padding: '3px 10px',
              borderRadius: '5px',
              border: isManualMode ? '1px solid rgba(255,255,255,0.1)' : '1px solid #0284c7',
              background: isManualMode ? 'transparent' : '#0284c7',
              color: isManualMode ? '#94a3b8' : '#ffffff',
              fontSize: '0.75rem',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Auto-Detect
          </button>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.82rem' }}>
          <label htmlFor="tonic-selector" style={{ color: '#94a3b8', fontSize: '0.75rem' }}>
            Manual Sa:
          </label>
          <select
            id="tonic-selector"
            value={manualTonicSaFreq !== null ? manualTonicSaFreq : ''}
            onChange={(e) => {
              const val = e.target.value;
              onManualTonicChange(val ? parseFloat(val) : null);
            }}
            style={{
              background: '#0f172a',
              color: '#f8fafc',
              border: '1px solid rgba(56, 189, 248, 0.3)',
              borderRadius: '6px',
              padding: '4px 8px',
              fontSize: '0.78rem',
              outline: 'none',
              cursor: 'pointer',
            }}
          >
            <option value="">(Use Auto-Detect)</option>
            {COMMON_TONICS.map((t, idx) => (
              <option key={idx} value={t.freq}>
                {t.note} — {t.freq.toFixed(1)} Hz
              </option>
            ))}
          </select>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '14px', marginBottom: '14px' }}>
        <div style={{ background: 'rgba(255,255,255,0.02)', padding: '10px 14px', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.05)' }}>
          <div style={{ fontSize: '0.75rem', color: '#94a3b8' }}>
            {isManualMode ? 'Manual Sa Freq' : 'Estimated Sa Freq'}
          </div>
          <div style={{ fontSize: '1.25rem', fontWeight: 700, color: effectiveSaFreq ? '#38bdf8' : '#64748b', whiteSpace: 'nowrap' }}>
            {effectiveSaFreq ? `${effectiveSaFreq.toFixed(1)} Hz` : '—'}
          </div>
        </div>

        <div style={{ background: 'rgba(255,255,255,0.02)', padding: '10px 14px', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.05)' }}>
          <div style={{ fontSize: '0.75rem', color: '#94a3b8' }}>Pitch Class</div>
          <div style={{ fontSize: '1.25rem', fontWeight: 700, color: effectiveSaFreq ? '#f59e0b' : '#64748b' }}>
            {noteInfo ? noteInfo.fullName : '—'}
          </div>
        </div>

        <div style={{ background: 'rgba(255,255,255,0.02)', padding: '10px 14px', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.05)' }}>
          <div style={{ fontSize: '0.75rem', color: '#94a3b8' }}>Evidence Score</div>
          <div style={{ fontSize: '1.25rem', fontWeight: 700, color: isManualMode ? '#06b6d4' : tonic.status === 'identified' ? '#10b981' : tonic.status === 'tentative' ? '#38bdf8' : '#f59e0b' }}>
            {isManualMode ? 'Manual' : `${(tonic.confidence * 100).toFixed(0)}%`}
          </div>
        </div>

        <div style={{ background: 'rgba(255,255,255,0.02)', padding: '10px 14px', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.05)' }}>
          <div style={{ fontSize: '0.75rem', color: '#94a3b8' }}>Voiced Frames</div>
          <div style={{ fontSize: '1.25rem', fontWeight: 700, color: '#f8fafc' }}>
            {tonic.voicedFramesCount}
          </div>
        </div>
      </div>

      <p style={{ fontSize: '0.85rem', color: '#cbd5e1', lineHeight: '1.4', background: 'rgba(0,0,0,0.2)', padding: '10px 12px', borderRadius: '6px' }}>
        {isManualMode
          ? `User manual override applied: Tonic Sa fixed at ${effectiveSaFreq!.toFixed(1)} Hz (${noteInfo?.fullName}). All 12 Swaras are referenced to this custom tonic base.`
          : tonic.reason}
      </p>

      {tonic.candidateNotes && tonic.candidateNotes.length > 0 && !isManualMode && (
        <div style={{ marginTop: '12px', fontSize: '0.78rem', color: '#94a3b8' }}>
          <span style={{ fontWeight: 600, color: '#e2e8f0' }}>Candidate Sa Ranking:</span>{' '}
          {tonic.candidateNotes.map((c, i) => (
            <span
              key={i}
              style={{
                display: 'inline-block',
                background: i === 0 ? 'rgba(56, 189, 248, 0.1)' : 'rgba(255,255,255,0.03)',
                padding: '2px 8px',
                borderRadius: '4px',
                marginRight: '8px',
                marginTop: '4px',
                border: i === 0 ? '1px solid rgba(56, 189, 248, 0.3)' : '1px solid rgba(255,255,255,0.06)',
                color: i === 0 ? '#38bdf8' : '#cbd5e1',
              }}
            >
              #{i + 1} {c.noteName} ({c.freq.toFixed(1)} Hz, {c.framePercentage}%)
            </span>
          ))}
        </div>
      )}

      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '12px', fontSize: '0.75rem', color: '#64748b' }}>
        <HelpCircle size={14} style={{ flexShrink: 0 }} />
        <span>
          Indian Classical notes are tonic-relative. You can rely on the automated statistical inference or select a manual Sa from the dropdown above.
        </span>
      </div>
    </div>
  );
};
