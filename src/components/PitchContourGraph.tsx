import React, { useRef, useEffect, useState, useMemo } from 'react';
import { FrameAnalysis, TonicEstimationResult } from '../dsp/types';

interface PitchContourGraphProps {
  frames: FrameAnalysis[];
  tonic: TonicEstimationResult;
}

export const PitchContourGraph: React.FC<PitchContourGraphProps> = ({ frames, tonic }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [hoveredPoint, setHoveredPoint] = useState<{
    time: number;
    freq: number;
    note: string;
    swara: string;
    x: number;
    y: number;
  } | null>(null);
  // Track canvas width so the drawing effect re-runs on resize
  const [containerWidth, setContainerWidth] = useState<number>(0);

  // Filter voiced frames — stable memo so it can be a useEffect dep
  const voicedFrames = useMemo(
    () => frames.filter((f) => !f.isSilent && f.pitch && f.pitch.isReliable),
    [frames]
  );

  // ResizeObserver: update containerWidth when the panel resizes
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setContainerWidth(entry.contentRect.width);
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Handle HiDPI displays
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.scale(dpr, dpr);

    const width = rect.width;
    const height = rect.height;

    // Background
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, width, height);

    if (voicedFrames.length === 0) {
      ctx.fillStyle = '#64748b';
      ctx.font = '13px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('No voiced pitch trajectory detected to render contour.', width / 2, height / 2);
      return;
    }

    const maxTime = Math.max(1.0, frames[frames.length - 1].timeEnd);

    // Find min and max pitch in Hz with margin
    const pitches = voicedFrames.map((f) => f.pitch!.frequency);
    const minPitch = Math.max(50, Math.min(...pitches) * 0.85);
    const maxPitch = Math.min(1000, Math.max(...pitches) * 1.15);

    const padLeft = 60;
    const padRight = 20;
    const padTop = 30;
    const padBottom = 35;
    const plotW = width - padLeft - padRight;
    const plotH = height - padTop - padBottom;

    const timeToX = (t: number) => padLeft + (t / maxTime) * plotW;
    const pitchToY = (p: number) => padTop + (1 - (p - minPitch) / (maxPitch - minPitch)) * plotH;

    // Grid lines for frequency
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
    ctx.lineWidth = 1;
    ctx.fillStyle = '#64748b';
    ctx.font = '10px monospace';
    ctx.textAlign = 'right';

    const freqSteps = 6;
    for (let i = 0; i <= freqSteps; i++) {
      const freq = minPitch + (i / freqSteps) * (maxPitch - minPitch);
      const y = pitchToY(freq);
      ctx.beginPath();
      ctx.moveTo(padLeft, y);
      ctx.lineTo(width - padRight, y);
      ctx.stroke();
      ctx.fillText(`${freq.toFixed(0)} Hz`, padLeft - 8, y + 3);
    }

    // Time grid lines
    ctx.textAlign = 'center';
    const timeSteps = Math.min(8, Math.max(4, Math.floor(maxTime)));
    for (let i = 0; i <= timeSteps; i++) {
      const t = (i / timeSteps) * maxTime;
      const x = timeToX(t);
      ctx.beginPath();
      ctx.moveTo(x, padTop);
      ctx.lineTo(x, height - padBottom);
      ctx.stroke();
      ctx.fillText(`${t.toFixed(1)}s`, x, height - padBottom + 16);
    }

    // Draw Tonic Sa Reference Line if available
    const saFreq = tonic.estimatedSaFreq;
    if (saFreq && saFreq >= minPitch && saFreq <= maxPitch) {
      const saY = pitchToY(saFreq);
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.45)';
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(padLeft, saY);
      ctx.lineTo(width - padRight, saY);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = '#f59e0b';
      ctx.font = 'bold 11px Inter, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`Sa (${saFreq.toFixed(1)} Hz)`, padLeft + 6, saY - 6);
    }

    // Draw continuous pitch contour line with gradient
    const gradient = ctx.createLinearGradient(padLeft, 0, width - padRight, 0);
    gradient.addColorStop(0, '#06b6d4');
    gradient.addColorStop(0.5, '#38bdf8');
    gradient.addColorStop(1, '#818cf8');

    ctx.strokeStyle = gradient;
    ctx.lineWidth = 3;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    ctx.beginPath();
    let isDrawing = false;

    for (let i = 0; i < frames.length; i++) {
      const f = frames[i];
      if (f.isSilent || !f.pitch || !f.pitch.isReliable) {
        isDrawing = false;
        continue;
      }

      const midTime = (f.timeStart + f.timeEnd) / 2;
      const x = timeToX(midTime);
      const y = pitchToY(f.pitch.frequency);

      if (!isDrawing) {
        ctx.moveTo(x, y);
        isDrawing = true;
      } else {
        ctx.lineTo(x, y);
      }
    }
    ctx.stroke();

    // Draw points for each frame
    for (const f of voicedFrames) {
      const midTime = (f.timeStart + f.timeEnd) / 2;
      const x = timeToX(midTime);
      const y = pitchToY(f.pitch!.frequency);

      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(x, y, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }, [frames, tonic, voicedFrames, containerWidth]);

  // Handle Canvas Mouse Hover for Inspection
  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas || voicedFrames.length === 0) return;

    const rect = canvas.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;

    const maxTime = Math.max(1.0, frames[frames.length - 1].timeEnd);
    const pitches = voicedFrames.map((f) => f.pitch!.frequency);
    const minPitch = Math.max(50, Math.min(...pitches) * 0.85);
    const maxPitch = Math.min(1000, Math.max(...pitches) * 1.15);

    const padLeft = 60;
    const padRight = 20;
    const padTop = 30;
    const padBottom = 35;
    const plotW = rect.width - padLeft - padRight;
    const plotH = rect.height - padTop - padBottom;

    let closest: typeof hoveredPoint = null;
    let minDistance = 20; // 20px threshold

    for (const f of voicedFrames) {
      const midTime = (f.timeStart + f.timeEnd) / 2;
      const x = padLeft + (midTime / maxTime) * plotW;
      const y = padTop + (1 - (f.pitch!.frequency - minPitch) / (maxPitch - minPitch)) * plotH;

      const dist = Math.hypot(mouseX - x, mouseY - y);
      if (dist < minDistance) {
        minDistance = dist;
        closest = {
          time: midTime,
          freq: f.pitch!.frequency,
          note: f.musicalNote?.fullName || '—',
          swara: f.swara ? `${f.swara.swara} (${f.swara.shortCode})` : '—',
          x,
          y,
        };
      }
    }

    setHoveredPoint(closest);
  };

  const handleMouseLeave = () => {
    setHoveredPoint(null);
  };

  return (
    <div className="glass-panel" style={{ padding: '20px' }} ref={containerRef}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
        <div>
          <h3 style={{ fontSize: '1.05rem', fontWeight: 600, color: '#f3f4f6' }}>
            Continuous Pitch Contour ($F_0$ vs Time)
          </h3>
          <p style={{ fontSize: '0.8rem', color: '#9ca3af' }}>
            Pitch trajectory contour across continuous frames with tonic Sa guide
          </p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', fontSize: '0.75rem', color: '#94a3b8' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
            <span style={{ width: '10px', height: '10px', background: '#38bdf8', borderRadius: '50%' }}></span>
            Pitch F0 Curve
          </span>
          {tonic.estimatedSaFreq && (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
              <span style={{ width: '12px', height: '2px', background: '#f59e0b', borderTop: '1px dashed #f59e0b' }}></span>
              Tonic Sa ({tonic.estimatedSaFreq.toFixed(1)} Hz)
            </span>
          )}
        </div>
      </div>

      <div style={{ position: 'relative', height: '220px', width: '100%' }}>
        <canvas
          ref={canvasRef}
          style={{ width: '100%', height: '100%', display: 'block', borderRadius: '8px', cursor: 'crosshair' }}
          onMouseMove={handleMouseMove}
          onMouseLeave={handleMouseLeave}
        />

        {hoveredPoint && (
          <div
            style={{
              position: 'absolute',
              left: `${Math.min(hoveredPoint.x + 12, (containerWidth || 400) - 160)}px`,
              top: `${Math.max(hoveredPoint.y - 65, 10)}px`,
              background: 'rgba(15, 23, 42, 0.92)',
              border: '1px solid rgba(56, 189, 248, 0.4)',
              borderRadius: '6px',
              padding: '6px 10px',
              color: '#f8fafc',
              fontSize: '0.75rem',
              pointerEvents: 'none',
              boxShadow: '0 4px 12px rgba(0,0,0,0.5)',
              zIndex: 10,
            }}
          >
            <div><strong>Time:</strong> {hoveredPoint.time.toFixed(2)}s</div>
            <div><strong>Pitch:</strong> {hoveredPoint.freq.toFixed(1)} Hz</div>
            <div><strong>Note:</strong> {hoveredPoint.note}</div>
            {hoveredPoint.swara !== '—' && <div><strong>Swara:</strong> {hoveredPoint.swara}</div>}
          </div>
        )}
      </div>
    </div>
  );
};
