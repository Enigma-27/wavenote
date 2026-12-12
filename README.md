# WaveNote — FFT-Based Indian Classical Musical Note Identification

**Digital Signal Processing (DSP) — CIE Activity 2 (Case-Based Learning)**

---

## 1. Project Purpose & Authoritative Problem Statement

> **Original Problem Statement:**  
> *"Compute the FFT of the recorded audio signal and identify the dominant frequencies corresponding to musical notes."*

**WaveNote** is an engineering audio signal processing application built to execute authentic client-side DSP algorithms. It processes real microphone recordings and uploaded audio files, executes a Cooley-Tukey Radix-2 Fast Fourier Transform (FFT), identifies dominant frequency peaks with parabolic sub-bin interpolation, performs harmonic-salience fundamental frequency ($F_0$) estimation, and maps pitches to the 12 Indian Classical Swaras using **evidence-based automatic tonic ($S_a$) identification** without user intervention or fabricated samples.

---

## 2. Key Implemented Features

1. **Dual Audio Input:**
   - Real-time microphone audio streaming and recording via Web Audio API (`MediaRecorder` and `AudioContext`).
   - File upload supporting `.wav`, `.mp3`, `.ogg`, `.flac`, `.webm`, and `.m4a` files with arbitrary sample rates.
   - Built-in multi-note acoustic reference samples (`Sa-Ga-Pa-Sa` and `Isolated Tone`) for instant verification.
   - Clean lifecycle management: microphone tracks are automatically released upon session end.

2. **DSP Preprocessing:**
   - Multi-channel stereo-to-mono downmixing ($M[n] = \frac{1}{C}\sum_{c=1}^C x_c[n]$).
   - DC baseline offset removal ($y[n] = x[n] - \mu_x$).
   - Hann windowing to suppress frame-boundary spectral leakage:
     $$w[n] = 0.5 \left(1 - \cos\left(\frac{2\pi n}{N-1}\right)\right)$$
   - Root-Mean-Square (RMS) silence gate:
     $$\text{RMS} = \sqrt{\frac{1}{N} \sum_{n=0}^{N-1} x[n]^2} \ge 0.006$$
     rejection of non-speech / non-singing pauses and ambient background noise.

3. **FFT Computation & Frequency-Bin Mapping:**
   - Radix-2 Decimation-In-Time Cooley-Tukey FFT.
   - Exact physical frequency mapping:
     $$f_k = k \cdot \frac{f_s}{N_{\text{FFT}}}$$
   - Normalized linear amplitude and logarithmic dB spectrum ($20 \log_{10} (|X[k]| / \max |X|)$).

4. **Spectral Peak Detection & Parabolic Interpolation:**
   - Identifies local spectral maxima with configurable thresholding.
   - Julius O. Smith parabolic sub-bin peak refinement:
     $$\Delta = \frac{1}{2} \frac{\alpha - \gamma}{\alpha - 2\beta + \gamma}, \quad f_{\text{refined}} = (k + \Delta) \cdot \frac{f_s}{N_{\text{FFT}}}$$

5. **Harmonic-Aware Fundamental Frequency ($F_0$) Estimation:**
   - Multi-harmonic salience scoring over integer multiples ($f, 2f, 3f, \dots, 6f$).
   - Normalized Autocorrelation cross-verification in the time domain:
     $$R[\tau] = \frac{\sum x[n] x[n+\tau]}{\sqrt{\sum x[n]^2 \sum x[n+\tau]^2}}$$
   - Accurately resolves $F_0$ even when the 2nd harmonic is louder than the fundamental (a frequent occurrence in vocal singing).
   - 5-frame median filtering on pitch trajectories to suppress visual jitter.

6. **Western Pitch & Indian Classical Swara Mapping:**
   - Standard 12-TET tuning (Reference $A_4 = 440.00\text{ Hz}$):
     $$m = 69 + 12 \log_2\left(\frac{f}{440}\right)$$
   - Cents deviation:
     $$\Delta c = 1200 \log_2\left(\frac{f}{f_{\text{target}}}\right)$$
     classified into `In Tune (±25¢)`, `Flat`, or `Sharp`.
   - 12 Indian Classical Swaras:
     - Sa ($S$), Komal Re ($r$), Shuddha Re ($R$), Komal Ga ($g$), Shuddha Ga ($G$), Shuddha Ma ($m$), Tivra Ma ($M$), Pa ($P$), Komal Dha ($d$), Shuddha Dha ($D$), Komal Ni ($n$), Shuddha Ni ($N$).
   - Automatic Saptak identification: Mandra (lower octave), Madhya (middle octave), and Taar (higher octave).

7. **Multi-Factor Automatic Tonic ($S_a$) Estimation:**
   - Folds reliable pitches across the entire recording into 12 semitone chroma bins (accounting for octave equivalence).
   - Consonance scoring based on Indian classical musical intervals:
     $$\text{Score}(S_a) = C(S_a) + 0.80 \cdot C(P_a) + 0.55 \cdot C(M_a) + 0.35 \cdot C(G_a) + \text{BoundaryBonus}$$
   - **Multi-Level Confidence Classification:**
     - **Identified ($S_a$ confidence $\ge 65\%$):** Dominant candidate with strong margin ($\ge 1.15\times$) over alternatives.
     - **Tentative ($S_a$ confidence $45\% - 64\%$):** Leading candidate supported by consonances, accompanied by documentation of alternative candidates.
     - **Uncertain:** Insufficient data ($< 6$ frames), monotone pitch distribution ($< 2$ pitch classes), or virtually tied candidates. Swaras cleanly report `Tonic Uncertain` with explicit explanation.

8. **Visualizations & Export:**
   - Time-domain waveform canvas with interactive playback.
   - FFT magnitude spectrum canvas with linear & log frequency toggle and interactive peak inspection.
   - Ranked dominant frequencies table with explicit column widths and no text clipping.
   - Chronological frame pitch trajectory timeline with fixed cell dimensions and whitespace handling.
   - Full RFC 4180 CSV export for lab reports.

9. **Averaged Whole-Recording Spectrum & Harmonic-Aware Dominant Notes:**
   - **Averaged whole-recording spectrum:** Computes the global magnitude spectrum by averaging the FFT magnitudes of all non-silent frames across the entire recording (falling back to the initial segment only when no non-silent frames exist), ensuring notes played later in long recordings are represented alongside earlier ones.
   - **Harmonic-aware dominant notes:** Groups reliable voiced frames by nearest MIDI semitone (filtering out groups below 3% share) and ranks dominant notes by frame share, while annotating raw spectral peaks as fundamentals or integer harmonics ($k = 1\dots 8$) of the dominant notes so strong overtones do not masquerade as primary notes.

---

## 3. Technology Stack

- **UI Framework:** React 19, TypeScript
- **Bundler & Dev Server:** Vite 8
- **Audio Processing:** Native Web Audio API (`AudioContext`, `MediaStream`, `AudioBuffer`)
- **DSP Core:** Pure TypeScript implementations of FFT, windowing, ACF, peak interpolation, and pitch mapping
- **Testing:** Vitest
- **Icons:** Lucide React

---

## 4. Installation and Setup

### Prerequisites
- Node.js v18+ (tested on Node v22.21.0)
- npm 9+ (tested on npm 10.9.4)

### Running Locally
```bash
# Install dependencies
npm install

# Run automated tests
npm test

# Launch Vite local dev server
npm run dev
```

### Production Build
```bash
# Compile and create production bundle
npm run build

# Preview production build locally
npm run preview
```

---

## 5. DSP Automated Test Suite Verification

All 15 automated test scenarios were executed with Vitest (`npm test`) with a 100% pass rate:

| # | Test Scenario | Expected Outcome | Result |
|---|---------------|------------------|--------|
| 1 | Clean 440 Hz Sinusoidal Wave | Peak detected within 1.5 Hz; F0 identifies A4 | **PASSED** |
| 2 | Clean 261.63 Hz Sinusoidal Wave | Peak detected within 1.5 Hz; F0 identifies C4 (Middle C) | **PASSED** |
| 3 | Harmonic-Rich Tone (2nd harmonic louder than fundamental) | Spectral peak at 880 Hz; F0 correctly identifies 440 Hz fundamental | **PASSED** |
| 4 | Two-Tone Chord (300 Hz & 600 Hz) | Both spectral peaks detected and isolated | **PASSED** |
| 5 | Silence & Low-Amplitude Noise | RMS gate skips non-voiced frames (< 0.006 RMS) | **PASSED** |
| 6 | Pitch Conversion & Cents Deviation | 235.9 Hz vs 240 Hz target gives ~ -29.85 cents (Flat) | **PASSED** |
| 7 | Swara Mapping relative to known tonic | Exact mapping of Sa, Pa (+7 st), Shuddha Ga (+4 st) | **PASSED** |
| 8 | Multi-note melody tonic estimation | Statistically recovers Sa at 240 Hz with high confidence | **PASSED** |
| 9 | Single tone / short ambiguous input | Honest rejection; reports isolated single tone | **PASSED** |
| 10 | Sample rate variation (16 kHz, 48 kHz) | Accurate peak frequency estimation regardless of fs | **PASSED** |
| 11 | Empty / Invalid Audio Buffer | Graceful non-throwing zero-frame report | **PASSED** |
| 12 | CSV Export Data Integrity | Complete RFC 4180 export matching calculated metrics | **PASSED** |
| 13 | All 12 Semitone Positions & Octaves | Verifies Sa through Shuddha Ni across Mandra, Madhya, and Taar saptak | **PASSED** |
| 14 | Tonic Adaptability Between Recordings | Distinct tonics between consecutive recordings without stale state | **PASSED** |
| 15 | Tentative vs Uncertain Tonic Handling | Real melody candidate scoring with alternative ranking | **PASSED** |

---

## 6. Known Limitations

1. **Equal-Tempered Swara Approximation:** Real Indian Classical vocal performances employ raga-dependent microtonal variations (shrutis), meend (glides), and gamak. WaveNote uses a 12-TET relative semitone model with cents offset.
2. **Polyphony:** WaveNote is optimized for monophonic singing and dominant instrumental lines. Complex polyphonic music (multiple overlapping voices) will be reported with ambiguity.
3. **Acoustic Noise:** Extremely reverberant environments or loud background music will degrade confidence scores.
