import React from 'react';
import { CompleteAnalysisReport } from '../dsp/types';
import { Settings, Cpu, Activity, Clock, Layers } from 'lucide-react';

interface AnalysisSummaryProps {
  report: CompleteAnalysisReport;
}

export const AnalysisSummary: React.FC<AnalysisSummaryProps> = ({ report }) => {
  const { summary } = report;

  return (
    <div className="glass-panel" style={{ padding: '20px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '14px' }}>
        <Settings size={18} color="#06b6d4" />
        <h3 style={{ fontSize: '1.05rem', fontWeight: 600, color: '#f3f4f6' }}>DSP Analysis Parameters</h3>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '12px' }}>
        <div style={{ background: 'rgba(255,255,255,0.02)', padding: '10px 12px', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.04)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.72rem', color: '#94a3b8', marginBottom: '4px' }}>
            <Clock size={12} /> Duration
          </div>
          <div style={{ fontSize: '1.1rem', fontWeight: 600, color: '#f8fafc' }}>
            {summary.duration.toFixed(2)}s
          </div>
        </div>

        <div style={{ background: 'rgba(255,255,255,0.02)', padding: '10px 12px', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.04)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.72rem', color: '#94a3b8', marginBottom: '4px' }}>
            <Activity size={12} /> Sampling Rate
          </div>
          <div style={{ fontSize: '1.1rem', fontWeight: 600, color: '#f8fafc' }}>
            {summary.sampleRate.toLocaleString()} Hz
          </div>
        </div>

        <div style={{ background: 'rgba(255,255,255,0.02)', padding: '10px 12px', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.04)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.72rem', color: '#94a3b8', marginBottom: '4px' }}>
            <Cpu size={12} /> FFT Size (N)
          </div>
          <div style={{ fontSize: '1.1rem', fontWeight: 600, color: '#f8fafc' }}>
            {summary.fftSize}
          </div>
        </div>

        <div style={{ background: 'rgba(255,255,255,0.02)', padding: '10px 12px', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.04)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.72rem', color: '#94a3b8', marginBottom: '4px' }}>
            <Layers size={12} /> Hop Size
          </div>
          <div style={{ fontSize: '1.1rem', fontWeight: 600, color: '#f8fafc' }}>
            {summary.hopSize} samples
          </div>
        </div>

        <div style={{ background: 'rgba(255,255,255,0.02)', padding: '10px 12px', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.04)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.72rem', color: '#94a3b8', marginBottom: '4px' }}>
            Frequency Res.
          </div>
          <div style={{ fontSize: '1.1rem', fontWeight: 600, color: '#f8fafc' }}>
            {(summary.sampleRate / summary.fftSize).toFixed(2)} Hz
          </div>
        </div>

        <div style={{ background: 'rgba(255,255,255,0.02)', padding: '10px 12px', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.04)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.72rem', color: '#94a3b8', marginBottom: '4px' }}>
            Voiced Frames
          </div>
          <div style={{ fontSize: '1.1rem', fontWeight: 600, color: '#f8fafc' }}>
            {summary.voicedFrames} / {summary.totalFrames}
          </div>
        </div>
      </div>
    </div>
  );
};
