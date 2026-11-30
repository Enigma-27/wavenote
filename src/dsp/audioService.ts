/**
 * WaveNote Web Audio Handler
 * 
 * Manages:
 * - Microphone recording via MediaRecorder and Web Audio AudioContext.
 * - Audio file decoding using AudioContext.decodeAudioData().
 * - Mono channel extraction.
 * - Resource disposal (releasing microphone tracks).
 */

import { convertToMono } from './preprocessing';

export class AudioService {
  private audioCtx: AudioContext | null = null;
  private mediaStream: MediaStream | null = null;
  private mediaRecorder: MediaRecorder | null = null;
  private recordedChunks: Blob[] = [];
  private liveAnalyser: AnalyserNode | null = null;
  private liveSource: MediaStreamAudioSourceNode | null = null;

  private getAudioContext(): AudioContext {
    if (!this.audioCtx || this.audioCtx.state === 'closed') {
      const AudioCtxClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.audioCtx = new AudioCtxClass();
    }
    if (this.audioCtx.state === 'suspended') {
      this.audioCtx.resume();
    }
    return this.audioCtx;
  }

  /**
   * Starts microphone recording using MediaStream with live audio level analysis.
   */
  public async startMicrophoneRecording(): Promise<void> {
    this.recordedChunks = [];
    this.mediaStream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      },
    });

    const ctx = this.getAudioContext();
    this.liveSource = ctx.createMediaStreamSource(this.mediaStream);
    this.liveAnalyser = ctx.createAnalyser();
    this.liveAnalyser.fftSize = 512;
    this.liveSource.connect(this.liveAnalyser);

    const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
      ? 'audio/webm;codecs=opus'
      : MediaRecorder.isTypeSupported('audio/ogg;codecs=opus')
      ? 'audio/ogg;codecs=opus'
      : '';

    this.mediaRecorder = mimeType
      ? new MediaRecorder(this.mediaStream, { mimeType })
      : new MediaRecorder(this.mediaStream);

    this.mediaRecorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) {
        this.recordedChunks.push(event.data);
      }
    };

    this.mediaRecorder.start(100); // 100ms chunks
  }

  /**
   * Returns current live audio input level (RMS normalized 0.0 to 1.0).
   */
  public getLiveAudioLevel(): number {
    if (!this.liveAnalyser) return 0;
    const buffer = new Float32Array(this.liveAnalyser.fftSize);
    this.liveAnalyser.getFloatTimeDomainData(buffer);
    let sumSq = 0;
    for (let i = 0; i < buffer.length; i++) {
      sumSq += buffer[i] * buffer[i];
    }
    const rms = Math.sqrt(sumSq / buffer.length);
    // Scale RMS for intuitive VU meter responsiveness (0.0 to 1.0)
    return Math.min(1.0, rms * 4.5);
  }

  /**
   * Stops recording, releases microphone tracks, and decodes audio into Float32Array mono samples.
   */
  public async stopMicrophoneRecording(): Promise<{
    samples: Float32Array;
    sampleRate: number;
    audioBlob: Blob;
  }> {
    return new Promise((resolve, reject) => {
      if (!this.mediaRecorder || this.mediaRecorder.state === 'inactive') {
        this.releaseMicrophone();
        reject(new Error('No active recording session.'));
        return;
      }

      this.mediaRecorder.onstop = async () => {
        try {
          const blob = new Blob(this.recordedChunks, {
            type: this.mediaRecorder?.mimeType || 'audio/webm',
          });
          this.releaseMicrophone();

          const arrayBuffer = await blob.arrayBuffer();
          const decoded = await this.decodeAudioArrayBuffer(arrayBuffer);
          resolve({
            samples: decoded.samples,
            sampleRate: decoded.sampleRate,
            audioBlob: blob,
          });
        } catch (err) {
          this.releaseMicrophone();
          reject(err);
        }
      };

      this.mediaRecorder.stop();
    });
  }

  /**
   * Decodes an uploaded audio File into mono Float32Array samples and actual sampleRate.
   */
  public async decodeAudioFile(file: File): Promise<{
    samples: Float32Array;
    sampleRate: number;
    duration: number;
  }> {
    if (!file || file.size === 0) {
      throw new Error('Selected file is empty or invalid.');
    }
    const arrayBuffer = await file.arrayBuffer();
    return this.decodeAudioArrayBuffer(arrayBuffer);
  }

  /**
   * Internal helper to decode ArrayBuffer via Web Audio API.
   */
  public async decodeAudioArrayBuffer(arrayBuffer: ArrayBuffer): Promise<{
    samples: Float32Array;
    sampleRate: number;
    duration: number;
  }> {
    const ctx = this.getAudioContext();
    // decodeAudioData consumes the buffer, so slice a copy
    const bufferCopy = arrayBuffer.slice(0);
    const audioBuffer = await ctx.decodeAudioData(bufferCopy);

    const numChannels = audioBuffer.numberOfChannels;
    const channelArrays: Float32Array[] = [];
    for (let c = 0; c < numChannels; c++) {
      channelArrays.push(audioBuffer.getChannelData(c));
    }

    const monoSamples = convertToMono(channelArrays);
    return {
      samples: monoSamples,
      sampleRate: audioBuffer.sampleRate,
      duration: audioBuffer.duration,
    };
  }

  /**
   * Stops and releases all microphone tracks and live analyser nodes.
   */
  public releaseMicrophone(): void {
    if (this.liveSource) {
      try {
        this.liveSource.disconnect();
      } catch {
        // ignore
      }
      this.liveSource = null;
    }
    this.liveAnalyser = null;
    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach((track) => track.stop());
      this.mediaStream = null;
    }
    this.mediaRecorder = null;
  }
}

export const audioService = new AudioService();
