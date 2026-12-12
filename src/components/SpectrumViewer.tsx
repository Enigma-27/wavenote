import React, { useEffect, useRef, useState } from 'react';
import { FFTResult, SpectralPeak } from '../dsp/types';

interface SpectrumViewerProps {
  fftResult: FFTResult;
  peaks: SpectralPeak[];
  spectrumFramesAveraged?: number;
}

export const SpectrumViewer: React.FC<SpectrumViewerProps> = ({
  fftResult,
  peaks,
  spectrumFramesAveraged,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [scaleMode, setScaleMode] = useState<'linear' | 'log'>('linear');
  const [maxDisplayFreq, setMaxDisplayFreq] = useState<number>(2500);
  const [hoveredPeak, setHoveredPeak] = useState<SpectralPeak | null>(null);
  const [mousePos, setMousePos] = useState<{ x: number; y: number } | null>(null);

  const { magnitude, sampleRate, binResolution, fftSize } = fftResult;
  const numBins = magnitude.length;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || numBins === 0) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.scale(dpr, dpr);

    const width = rect.width;
    const height = rect.height;
    const padding = { top: 20, right: 30, bottom: 40, left: 55 };
    const plotWidth = width - padding.left - padding.right;
    const plotHeight = height - padding.top - padding.bottom;

    // Background
    ctx.fillStyle = '#0b0f19';
    ctx.fillRect(0, 0, width, height);

    // Grid and axes
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 1;

    // Find max magnitude in visible range
    const maxVisibleBin = Math.min(numBins - 1, Math.ceil(maxDisplayFreq / binResolution));
    let maxMag = 1e-6;
    for (let k = 1; k <= maxVisibleBin; k++) {
      if (magnitude[k] > maxMag) maxMag = magnitude[k];
    }

    // Y Grid (Amplitude)
    const yTicks = 4;
    ctx.fillStyle = '#64748b';
    ctx.font = '10px Inter, sans-serif';
    ctx.textAlign = 'right';

    for (let i = 0; i <= yTicks; i++) {
      const yVal = (maxMag * (yTicks - i)) / yTicks;
      const y = padding.top + (plotHeight * i) / yTicks;

      ctx.beginPath();
      ctx.moveTo(padding.left, y);
      ctx.lineTo(width - padding.right, y);
      ctx.stroke();

      ctx.fillText(yVal.toFixed(3), padding.left - 8, y + 3);
    }

    // X Grid (Frequency in Hz)
    const xTicks = 6;
    ctx.textAlign = 'center';

    for (let i = 0; i <= xTicks; i++) {
      const freq = (maxDisplayFreq * i) / xTicks;
      const x = padding.left + (plotWidth * i) / xTicks;

      ctx.beginPath();
      ctx.moveTo(x, padding.top);
      ctx.lineTo(x, height - padding.bottom);
      ctx.stroke();

      ctx.fillText(`${Math.round(freq)} Hz`, x, height - padding.bottom + 18);
    }

    // Draw Spectrum Path
    ctx.beginPath();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.75;

    for (let k = 1; k <= maxVisibleBin; k++) {
      const freq = k * binResolution;
      let x = 0;
      if (scaleMode === 'linear') {
        x = padding.left + (freq / maxDisplayFreq) * plotWidth;
      } else {
        // Logarithmic frequency scale (starting from 40 Hz)
        const minLog = Math.log10(40);
        const maxLog = Math.log10(maxDisplayFreq);
        const currLog = Math.log10(Math.max(40, freq));
        const logFrac = Math.max(0, (currLog - minLog) / (maxLog - minLog));
        x = padding.left + logFrac * plotWidth;
      }

      const mag = magnitude[k];
      const y = padding.top + plotHeight - (mag / maxMag) * plotHeight;

      if (k === 1) {
        ctx.moveTo(x, y);
      } else {
        ctx.lineTo(x, y);
      }
    }
    ctx.stroke();

    // Fill under curve
    ctx.lineTo(padding.left + plotWidth, padding.top + plotHeight);
    ctx.lineTo(padding.left, padding.top + plotHeight);
    ctx.closePath();
    const fillGradient = ctx.createLinearGradient(0, padding.top, 0, padding.top + plotHeight);
    fillGradient.addColorStop(0, 'rgba(56, 189, 248, 0.25)');
    fillGradient.addColorStop(1, 'rgba(56, 189, 248, 0.0)');
    ctx.fillStyle = fillGradient;
    ctx.fill();

    // Mark Detected Dominant Peaks
    peaks.forEach((peak, index) => {
      if (peak.frequency > maxDisplayFreq) return;

      let x = 0;
      if (scaleMode === 'linear') {
        x = padding.left + (peak.frequency / maxDisplayFreq) * plotWidth;
      } else {
        const minLog = Math.log10(40);
        const maxLog = Math.log10(maxDisplayFreq);
        const currLog = Math.log10(Math.max(40, peak.frequency));
        const logFrac = Math.max(0, (currLog - minLog) / (maxLog - minLog));
        x = padding.left + logFrac * plotWidth;
      }

      const y = padding.top + plotHeight - (peak.magnitude / maxMag) * plotHeight;

      // Draw peak marker (circle + stem)
      ctx.strokeStyle = index === 0 ? '#f43f5e' : '#f59e0b';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, padding.top + plotHeight);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = index === 0 ? '#f43f5e' : '#f59e0b';
      ctx.beginPath();
      ctx.arc(x, y, 4.5, 0, 2 * Math.PI);
      ctx.fill();

      // Peak label
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 9px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`${peak.frequency.toFixed(1)}Hz`, x, y - 8);
    });
  }, [fftResult, peaks, scaleMode, maxDisplayFreq, numBins, binResolution, magnitude]);

  // Handle Mouse Hover over peaks
  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;

    const padding = { top: 20, right: 30, bottom: 40, left: 55 };
    const plotWidth = rect.width - padding.left - padding.right;

    let closest: SpectralPeak | null = null;
    let minDist = 18; // pixel threshold

    peaks.forEach((p) => {
      let x = 0;
      if (scaleMode === 'linear') {
        x = padding.left + (p.frequency / maxDisplayFreq) * plotWidth;
      } else {
        const minLog = Math.log10(40);
        const maxLog = Math.log10(maxDisplayFreq);
        const currLog = Math.log10(Math.max(40, p.frequency));
        const logFrac = Math.max(0, (currLog - minLog) / (maxLog - minLog));
        x = padding.left + logFrac * plotWidth;
      }

      const dist = Math.abs(x - mouseX);
      if (dist < minDist) {
        minDist = dist;
        closest = p;
      }
    });

    setHoveredPeak(closest);
    setMousePos({ x: mouseX, y: mouseY });
  };

  const handleMouseLeave = () => {
    setHoveredPeak(null);
    setMousePos(null);
  };

  return (
    <div className="glass-panel" style={{ padding: '20px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', flexWrap: 'wrap', gap: '10px' }}>
        <div>
          <h3 style={{ fontSize: '1.1rem', fontWeight: 600, color: '#f3f4f6' }}>Frequency Spectrum (FFT)</h3>
          <p style={{ fontSize: '0.8rem', color: '#9ca3af' }}>
            N = {fftSize} • fs = {sampleRate} Hz • Resolution = {binResolution.toFixed(2)} Hz/bin
            {spectrumFramesAveraged !== undefined && (
              <> • Averaged over {spectrumFramesAveraged} voiced frames</>
            )}
          </p>
        </div>

        <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
          <div style={{ display: 'flex', background: 'rgba(255,255,255,0.06)', borderRadius: '6px', padding: '2px' }}>
            <button
              onClick={() => setScaleMode('linear')}
              style={{
                padding: '4px 10px',
                background: scaleMode === 'linear' ? '#0ea5e9' : 'transparent',
                color: '#fff',
                border: 'none',
                borderRadius: '4px',
                fontSize: '0.75rem',
                cursor: 'pointer',
              }}
            >
              Linear
            </button>
            <button
              onClick={() => setScaleMode('log')}
              style={{
                padding: '4px 10px',
                background: scaleMode === 'log' ? '#0ea5e9' : 'transparent',
                color: '#fff',
                border: 'none',
                borderRadius: '4px',
                fontSize: '0.75rem',
                cursor: 'pointer',
              }}
            >
              Log Scale
            </button>
          </div>

          <select
            value={maxDisplayFreq}
            onChange={(e) => setMaxDisplayFreq(Number(e.target.value))}
            style={{
              background: '#1e293b',
              color: '#f8fafc',
              border: '1px solid rgba(255,255,255,0.1)',
              padding: '4px 8px',
              borderRadius: '6px',
              fontSize: '0.75rem',
            }}
          >
            <option value={1000}>Span: 0 - 1000 Hz</option>
            <option value={2500}>Span: 0 - 2500 Hz</option>
            <option value={5000}>Span: 0 - 5000 Hz</option>
          </select>
        </div>
      </div>

      <div style={{ position: 'relative', width: '100%', height: '240px', borderRadius: '8px', overflow: 'hidden' }}>
        <canvas
          ref={canvasRef}
          onMouseMove={handleMouseMove}
          onMouseLeave={handleMouseLeave}
          style={{ width: '100%', height: '100%', display: 'block', cursor: 'crosshair' }}
        />

        {hoveredPeak && mousePos && (
          <div
            style={{
              position: 'absolute',
              left: `${mousePos.x + 10}px`,
              top: `${Math.max(10, mousePos.y - 45)}px`,
              background: 'rgba(15, 23, 42, 0.92)',
              border: '1px solid #38bdf8',
              borderRadius: '6px',
              padding: '6px 10px',
              fontSize: '0.75rem',
              color: '#f8fafc',
              pointerEvents: 'none',
              boxShadow: '0 4px 12px rgba(0,0,0,0.5)',
              zIndex: 10,
            }}
          >
            <div><strong>Frequency:</strong> {hoveredPeak.frequency.toFixed(2)} Hz</div>
            <div><strong>Magnitude:</strong> {hoveredPeak.magnitude.toFixed(4)} ({hoveredPeak.magnitudeDb.toFixed(1)} dB)</div>
            <div><strong>FFT Bin:</strong> #{hoveredPeak.binIndex}</div>
          </div>
        )}
      </div>

      <div style={{ display: 'flex', gap: '20px', marginTop: '10px', fontSize: '0.75rem', color: '#94a3b8' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#f43f5e' }}></span>
          <span>Primary Dominant Peak</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#f59e0b' }}></span>
          <span>Secondary Harmonic Peaks</span>
        </div>
      </div>
    </div>
  );
};
