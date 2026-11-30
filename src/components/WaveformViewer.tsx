import React, { useEffect, useRef, useState } from 'react';
import { Play, Pause } from 'lucide-react';

interface WaveformProps {
  samples: Float32Array;
  sampleRate: number;
  duration: number;
}

export const WaveformViewer: React.FC<WaveformProps> = ({ samples, sampleRate, duration }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackTime, setPlaybackTime] = useState(0);
  const audioBufferSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const startPlaybackTimeRef = useRef<number>(0);
  const animFrameRef = useRef<number | null>(null);

  // Draw Waveform on Canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || samples.length === 0) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // High DPI scaling
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.scale(dpr, dpr);

    const width = rect.width;
    const height = rect.height;
    const midY = height / 2;

    // Clear background
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, width, height);

    // Draw grid lines
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, midY);
    ctx.lineTo(width, midY);
    ctx.stroke();

    // Downsample samples to fit canvas width
    const step = Math.max(1, Math.floor(samples.length / width));
    const gradient = ctx.createLinearGradient(0, 0, 0, height);
    gradient.addColorStop(0, '#38bdf8');
    gradient.addColorStop(0.5, '#0284c7');
    gradient.addColorStop(1, '#0369a1');

    ctx.fillStyle = gradient;

    for (let x = 0; x < width; x++) {
      const sampleStart = x * step;
      let minVal = 1.0;
      let maxVal = -1.0;

      for (let j = 0; j < step && sampleStart + j < samples.length; j++) {
        const val = samples[sampleStart + j];
        if (val < minVal) minVal = val;
        if (val > maxVal) maxVal = val;
      }

      if (minVal > maxVal) {
        minVal = 0;
        maxVal = 0;
      }

      // Height of slice
      const yTop = midY - maxVal * (height * 0.45);
      const yBottom = midY - minVal * (height * 0.45);
      const sliceHeight = Math.max(1.5, yBottom - yTop);

      ctx.fillRect(x, yTop, 1, sliceHeight);
    }

    // Draw playhead cursor
    if (duration > 0 && playbackTime > 0) {
      const playheadX = (playbackTime / duration) * width;
      ctx.strokeStyle = '#f43f5e';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(playheadX, 0);
      ctx.lineTo(playheadX, height);
      ctx.stroke();
    }
  }, [samples, duration, playbackTime]);

  const togglePlayback = () => {
    if (isPlaying) {
      stopPlayback();
    } else {
      startPlayback();
    }
  };

  const startPlayback = () => {
    if (samples.length === 0) return;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx({ sampleRate });
    audioContextRef.current = ctx;

    const audioBuffer = ctx.createBuffer(1, samples.length, sampleRate);
    audioBuffer.copyToChannel(samples as unknown as Float32Array<ArrayBuffer>, 0);

    const source = ctx.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(ctx.destination);

    startPlaybackTimeRef.current = ctx.currentTime;
    source.start(0);
    audioBufferSourceRef.current = source;
    setIsPlaying(true);

    source.onended = () => {
      stopPlayback();
    };

    const updateLoop = () => {
      if (!audioContextRef.current) return;
      const elapsed = audioContextRef.current.currentTime - startPlaybackTimeRef.current;
      if (elapsed <= duration) {
        setPlaybackTime(elapsed);
        animFrameRef.current = requestAnimationFrame(updateLoop);
      } else {
        stopPlayback();
      }
    };
    animFrameRef.current = requestAnimationFrame(updateLoop);
  };

  const stopPlayback = () => {
    if (audioBufferSourceRef.current) {
      try {
        audioBufferSourceRef.current.stop();
        audioBufferSourceRef.current.disconnect();
      } catch {
        // already stopped
      }
      audioBufferSourceRef.current = null;
    }
    if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
      audioContextRef.current.close();
      audioContextRef.current = null;
    }
    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
    setIsPlaying(false);
    setPlaybackTime(0);
  };

  return (
    <div className="glass-panel" style={{ padding: '20px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
        <div>
          <h3 style={{ fontSize: '1.1rem', fontWeight: 600, color: '#f3f4f6' }}>Time-Domain Waveform</h3>
          <p style={{ fontSize: '0.8rem', color: '#9ca3af' }}>
            Decoded Mono Signal • {samples.length.toLocaleString()} samples @ {sampleRate} Hz ({duration.toFixed(2)}s)
          </p>
        </div>
        <button
          onClick={togglePlayback}
          className="btn-secondary"
          style={{ padding: '6px 14px', fontSize: '0.8rem' }}
          disabled={samples.length === 0}
        >
          {isPlaying ? <Pause size={15} /> : <Play size={15} />}
          {isPlaying ? 'Pause' : 'Play Audio'}
        </button>
      </div>

      <div style={{ position: 'relative', width: '100%', height: '140px', borderRadius: '8px', overflow: 'hidden' }}>
        <canvas
          ref={canvasRef}
          style={{ width: '100%', height: '100%', display: 'block', cursor: 'crosshair' }}
        />
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '6px', fontSize: '0.75rem', color: '#6b7280' }}>
        <span>0.00s</span>
        <span>Current: {playbackTime.toFixed(2)}s</span>
        <span>{duration.toFixed(2)}s</span>
      </div>
    </div>
  );
};
