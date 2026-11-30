import React, { useState, useRef, useEffect } from 'react';
import {
  Mic,
  Square,
  Upload,
  Download,
  Music2,
  Activity,
  AlertCircle,
  FileAudio,
  Radio,
} from 'lucide-react';
import { audioService } from './dsp/audioService';
import { analyzeAudioSignal } from './dsp/analyzer';
import { CompleteAnalysisReport } from './dsp/types';
import { generateAnalysisCsv, downloadCsvFile } from './dsp/export';
import { WaveformViewer } from './components/WaveformViewer';
import { SpectrumViewer } from './components/SpectrumViewer';
import { DominantPeaksTable } from './components/DominantPeaksTable';
import { PitchTimeline } from './components/PitchTimeline';
import { TonicCard } from './components/TonicCard';
import { AnalysisSummary } from './components/AnalysisSummary';
import { PitchContourGraph } from './components/PitchContourGraph';

export const App: React.FC = () => {
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Audio State
  const [samples, setSamples] = useState<Float32Array | null>(null);
  const [sampleRate, setSampleRate] = useState<number>(44100);
  const [duration, setDuration] = useState<number>(0);
  const [analysisReport, setAnalysisReport] = useState<CompleteAnalysisReport | null>(null);
  const [manualTonicSaFreq, setManualTonicSaFreq] = useState<number | null>(null);
  const [micAudioLevel, setMicAudioLevel] = useState<number>(0);

  const timerRef = useRef<number | null>(null);
  const vuMeterRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Clean timer and VU meter on unmount
  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (vuMeterRef.current) clearInterval(vuMeterRef.current);
      audioService.releaseMicrophone();
    };
  }, []);

  // Handle Live Recording Start
  const handleStartRecording = async () => {
    try {
      setErrorMessage(null);
      await audioService.startMicrophoneRecording();
      setIsRecording(true);
      setRecordingSeconds(0);
      setMicAudioLevel(0);

      timerRef.current = window.setInterval(() => {
        setRecordingSeconds((prev) => prev + 1);
      }, 1000);

      vuMeterRef.current = window.setInterval(() => {
        setMicAudioLevel(audioService.getLiveAudioLevel());
      }, 80);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? `Microphone error: ${err.message}`
          : 'Unable to access microphone. Please check permissions.'
      );
    }
  };

  // Handle Live Recording Stop
  const handleStopRecording = async () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (vuMeterRef.current) {
      clearInterval(vuMeterRef.current);
      vuMeterRef.current = null;
    }
    setMicAudioLevel(0);
    setIsRecording(false);
    setIsProcessing(true);
    setErrorMessage(null);

    try {
      const result = await audioService.stopMicrophoneRecording();
      setSamples(result.samples);
      setSampleRate(result.sampleRate);
      const dur = result.samples.length / result.sampleRate;
      setDuration(dur);

      // Perform genuine DSP analysis
      const report = analyzeAudioSignal(result.samples, result.sampleRate);
      setAnalysisReport(report);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Error decoding recorded audio.'
      );
    } finally {
      setIsProcessing(false);
    }
  };

  // Handle File Upload
  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setIsProcessing(true);
    setErrorMessage(null);

    try {
      const decoded = await audioService.decodeAudioFile(file);
      setSamples(decoded.samples);
      setSampleRate(decoded.sampleRate);
      setDuration(decoded.duration);

      const report = analyzeAudioSignal(decoded.samples, decoded.sampleRate);
      setAnalysisReport(report);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? `Failed to load file: ${err.message}` : 'Invalid audio file.'
      );
    } finally {
      setIsProcessing(false);
      // Reset input value so same file can be selected again
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  // Export CSV Handler
  const handleExportCsv = () => {
    if (!analysisReport) return;
    const csvData = generateAnalysisCsv(analysisReport);
    downloadCsvFile(csvData, `wavenote_analysis_${Date.now()}.csv`);
  };

  return (
    <div style={{ maxWidth: '1280px', margin: '0 auto', padding: '24px 20px 60px' }}>
      {/* 1. Header */}
      <header style={{ marginBottom: '28px', borderBottom: '1px solid rgba(255,255,255,0.08)', paddingBottom: '20px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <div
                style={{
                  background: 'linear-gradient(135deg, #f59e0b, #d97706)',
                  padding: '10px',
                  borderRadius: '10px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  boxShadow: '0 4px 16px rgba(245, 158, 11, 0.35)',
                }}
              >
                <Music2 size={24} color="#090a10" />
              </div>
              <h1 style={{ fontSize: '1.65rem', fontWeight: 800, letterSpacing: '-0.02em', color: '#fcfcfd' }}>
                WaveNote
              </h1>
              <span className="badge badge-amber" style={{ fontSize: '0.72rem' }}>
                DSP CIE-2
              </span>
            </div>
            <p style={{ marginTop: '6px', fontSize: '0.875rem', color: '#94a3b8' }}>
              FFT-Based Indian Classical Musical Note Identification
            </p>
          </div>

          <div style={{ textAlign: 'right', display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <span style={{ fontSize: '0.78rem', color: '#64748b' }}>
              Original Problem Statement:
            </span>
            <span
              style={{
                fontSize: '0.78rem',
                color: '#38bdf8',
                background: 'rgba(56, 189, 248, 0.08)',
                padding: '4px 10px',
                borderRadius: '6px',
                maxWidth: '480px',
                lineHeight: 1.3,
                fontFamily: 'monospace',
              }}
            >
              "Compute the FFT of the recorded audio signal and identify the dominant frequencies corresponding to musical notes."
            </span>
          </div>
        </div>
      </header>

      {/* 2. Audio Input Controls Section */}
      <section className="glass-panel" style={{ padding: '24px', marginBottom: '24px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
            {!isRecording ? (
              <button
                onClick={handleStartRecording}
                disabled={isProcessing}
                className="btn-danger"
                style={{ minWidth: '170px' }}
              >
                <Mic size={18} /> Record Microphone
              </button>
            ) : (
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '10px' }}>
                <button
                  onClick={handleStopRecording}
                  className="btn-primary"
                  style={{ minWidth: '170px', background: '#e11d48' }}
                >
                  <Square size={18} /> Stop Recording ({recordingSeconds}s)
                </button>
                {/* Live Mic VU Level Meter */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    background: 'rgba(0,0,0,0.3)',
                    padding: '6px 12px',
                    borderRadius: '8px',
                    border: '1px solid rgba(225, 29, 72, 0.3)',
                  }}
                >
                  <div style={{ fontSize: '0.72rem', color: '#fda4af', fontWeight: 600 }}>MIC LEVEL:</div>
                  <div
                    style={{
                      width: '70px',
                      height: '8px',
                      background: '#1e293b',
                      borderRadius: '4px',
                      overflow: 'hidden',
                    }}
                  >
                    <div
                      style={{
                        width: `${Math.round(micAudioLevel * 100)}%`,
                        height: '100%',
                        background: micAudioLevel > 0.8 ? '#f43f5e' : micAudioLevel > 0.4 ? '#38bdf8' : '#10b981',
                        transition: 'width 0.08s ease-out',
                      }}
                    ></div>
                  </div>
                  <span style={{ fontSize: '0.72rem', fontFamily: 'monospace', color: '#f8fafc', minWidth: '28px' }}>
                    {Math.round(micAudioLevel * 100)}%
                  </span>
                </div>
              </div>
            )}

            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={isRecording || isProcessing}
              className="btn-secondary"
            >
              <Upload size={18} /> Upload Audio File
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="audio/*,.wav,.mp3,.ogg,.webm,.flac,.m4a"
              onChange={handleFileUpload}
              style={{ display: 'none' }}
            />

            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                id="btn-sample-multinote"
                onClick={async () => {
                  setIsProcessing(true);
                  setErrorMessage(null);
                  try {
                    const resp = await fetch('/sample_multinote_raga.wav');
                    const arrayBuffer = await resp.arrayBuffer();
                    const decoded = await audioService.decodeAudioArrayBuffer(arrayBuffer);
                    setSamples(decoded.samples);
                    setSampleRate(decoded.sampleRate);
                    setDuration(decoded.duration);
                    const report = analyzeAudioSignal(decoded.samples, decoded.sampleRate);
                    setAnalysisReport(report);
                  } catch (e) {
                    setErrorMessage(e instanceof Error ? e.message : 'Error loading sample audio.');
                  } finally {
                    setIsProcessing(false);
                  }
                }}
                disabled={isRecording || isProcessing}
                className="btn-secondary"
                style={{ fontSize: '0.8rem', borderColor: '#06b6d4', color: '#38bdf8' }}
                title="Loads 4-note Indian classical sequence (Sa-Ga-Pa-Sa) with realistic vocal harmonics"
              >
                Load Sample: Sa-Ga-Pa-Sa
              </button>

              <button
                id="btn-sample-isolated"
                onClick={async () => {
                  setIsProcessing(true);
                  setErrorMessage(null);
                  try {
                    const resp = await fetch('/sample_isolated_tone.wav');
                    const arrayBuffer = await resp.arrayBuffer();
                    const decoded = await audioService.decodeAudioArrayBuffer(arrayBuffer);
                    setSamples(decoded.samples);
                    setSampleRate(decoded.sampleRate);
                    setDuration(decoded.duration);
                    const report = analyzeAudioSignal(decoded.samples, decoded.sampleRate);
                    setAnalysisReport(report);
                  } catch (e) {
                    setErrorMessage(e instanceof Error ? e.message : 'Error loading sample audio.');
                  } finally {
                    setIsProcessing(false);
                  }
                }}
                disabled={isRecording || isProcessing}
                className="btn-secondary"
                style={{ fontSize: '0.8rem', borderColor: '#f59e0b', color: '#fbbf24' }}
                title="Loads isolated monotone signal to test ambiguity handling"
              >
                Load Sample: Isolated Tone
              </button>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            {analysisReport && (
              <button
                onClick={handleExportCsv}
                className="btn-secondary"
                style={{ borderColor: '#38bdf8', color: '#38bdf8' }}
              >
                <Download size={16} /> Export Analysis CSV
              </button>
            )}
            {isRecording && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span className="recording-pulse"></span>
                <span style={{ fontSize: '0.85rem', color: '#fb7185', fontWeight: 600 }}>
                  Recording Live Stream ({recordingSeconds}s)
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Processing State */}
        {isProcessing && (
          <div style={{ marginTop: '16px', display: 'flex', alignItems: 'center', gap: '10px', color: '#38bdf8' }}>
            <Activity size={18} className="spin" />
            <span style={{ fontSize: '0.875rem' }}>
              Computing Cooley-Tukey FFT, Harmonic Salience & Evidence-Based Tonic Estimation...
            </span>
          </div>
        )}

        {/* Error Alert */}
        {errorMessage && (
          <div
            style={{
              marginTop: '16px',
              padding: '12px 16px',
              borderRadius: '8px',
              background: 'rgba(244, 63, 94, 0.1)',
              border: '1px solid rgba(244, 63, 94, 0.3)',
              color: '#fb7185',
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              fontSize: '0.85rem',
            }}
          >
            <AlertCircle size={18} />
            <span>{errorMessage}</span>
          </div>
        )}
      </section>

      {/* Main Content Dashboard */}
      {analysisReport && samples ? (
        <main style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          {/* Top Row: Tonic Card & Summary */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '20px' }}>
            <TonicCard
              tonic={analysisReport.summary.estimatedTonic}
              manualTonicSaFreq={manualTonicSaFreq}
              onManualTonicChange={setManualTonicSaFreq}
            />
            <AnalysisSummary report={analysisReport} />
          </div>

          {/* Waveform Viewer */}
          <WaveformViewer samples={samples} sampleRate={sampleRate} duration={duration} />

          {/* FFT Spectrum Viewer */}
          <SpectrumViewer
            fftResult={analysisReport.globalSpectrum}
            peaks={analysisReport.topDominantPeaks}
          />

          {/* Continuous Pitch Contour Graph */}
          <PitchContourGraph
            frames={analysisReport.frames}
            tonic={analysisReport.summary.estimatedTonic}
          />

          {/* Dominant Frequency Peaks Table */}
          <DominantPeaksTable
            peaks={analysisReport.topDominantPeaks}
            tonic={analysisReport.summary.estimatedTonic}
          />

          {/* Chronological Pitch & Swara Trajectory Timeline Table */}
          <PitchTimeline
            frames={analysisReport.frames}
            tonic={analysisReport.summary.estimatedTonic}
            manualTonicSaFreq={manualTonicSaFreq}
          />
        </main>
      ) : (
        /* Empty State */
        <div
          className="glass-panel"
          style={{
            padding: '60px 20px',
            textAlign: 'center',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '16px',
          }}
        >
          <div
            style={{
              background: 'rgba(56, 189, 248, 0.08)',
              padding: '20px',
              borderRadius: '50%',
              color: '#38bdf8',
            }}
          >
            <Radio size={44} />
          </div>
          <h2 style={{ fontSize: '1.25rem', fontWeight: 600, color: '#f3f4f6' }}>
            Ready for Audio Signal Input
          </h2>
          <p style={{ maxWidth: '520px', color: '#94a3b8', fontSize: '0.875rem', lineHeight: '1.6' }}>
            Click <strong>Record Microphone</strong> to capture vocal or instrumental audio, or <strong>Upload Audio File</strong> (.wav, .mp3, .ogg) to execute genuine client-side FFT frequency analysis and Indian Classical Swara identification.
          </p>
          <div style={{ display: 'flex', gap: '14px', marginTop: '10px' }}>
            <button onClick={handleStartRecording} className="btn-primary">
              <Mic size={16} /> Start Microphone
            </button>
            <button onClick={() => fileInputRef.current?.click()} className="btn-secondary">
              <FileAudio size={16} /> Upload Audio File
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
