# WaveNote — Technical Methodology & DSP Design Document

**Subject:** Digital Signal Processing [2625PC13]  
**Activity:** CIE Activity 2 — Case-Based Learning  
**Project:** WaveNote — FFT-Based Indian Classical Musical Note Identification  

---

## 1. Problem Formulation & DSP Architecture

### 1.1 Original Problem Statement
> *"Compute the FFT of the recorded audio signal and identify the dominant frequencies corresponding to musical notes."*

In vocal acoustics and Indian Classical music, musical notes are characterized by an acoustic harmonic series:
$$x(t) = \sum_{h=1}^H A_h \sin(2\pi h F_0 t + \phi_h)$$
where $F_0$ is the fundamental frequency and $A_h$ is the amplitude of the $h$-th harmonic. A simple highest-peak search in the frequency domain frequently fails because vocal formants and glottal excitations often make $A_2$ (the second harmonic at $2F_0$) significantly greater in magnitude than $A_1$. 

WaveNote solves this through a robust multi-stage DSP pipeline:
```
[Analog Vocal Sound]
        │
        ▼ (ADC Sampling @ fs)
[Discrete Audio Samples x[n]]
        │
        ▼ (Downmix to Mono & Remove DC baseline)
[Conditioned Signal y[n]]
        │
        ▼ (RMS Energy Gating: Reject Silence / Noise)
[Framing & Hann Windowing w[n]]
        │
        ▼
[Cooley-Tukey Radix-2 FFT] ──► [Magnitude Spectrum |X[k]|]
        │                                  │
        ▼                                  ▼
[Autocorrelation R[tau]]       [Parabolic Peak Interpolation]
        │                                  │
        └──────────────┬───────────────────┘
                       │
                       ▼
         [Harmonic Salience Scoring]
                       │
                       ▼
          [Fundamental Pitch F0 (Hz)]
                       │
                       ▼ (5-Frame Median Smoothing)
         [Smoothed F0 Trajectory]
                       │
                       ▼
    [Evidence-Based Multi-Factor Statistical Tonic (Sa) Inference]
                       │
          ┌────────────┼────────────┐
          ▼            ▼            ▼
     [Identified]  [Tentative]  [Uncertain]
          │            │            │
          ▼            ▼            ▼
   [12 Swaras &] [12 Swaras &] [Western Notes Only &]
   [High Conf]   [Alt Ranking] [Explicit Rationale]
```

---

## 2. Mathematical Formulations

### 2.1 Preprocessing & Windowing
1. **Mono Downmixing:**
   $$x_{\text{mono}}[n] = \frac{1}{C} \sum_{c=1}^C x_c[n]$$
2. **DC Baseline Removal:**
   $$\mu = \frac{1}{N}\sum_{n=0}^{N-1} x[n], \quad y[n] = x[n] - \mu$$
3. **Hann Window:**
   $$w[n] = 0.5 \left(1 - \cos\left(\frac{2\pi n}{N-1}\right)\right), \quad z[n] = y[n] \cdot w[n]$$
4. **RMS Silence Gate:**
   $$\text{RMS} = \sqrt{\frac{1}{N}\sum_{n=0}^{N-1} y[n]^2} \ge 0.006$$

### 2.2 FFT Computation & Peak Interpolation
1. **Discrete Fourier Transform (DFT):**
   $$X[k] = \sum_{n=0}^{N_{\text{FFT}}-1} z[n] e^{-j \frac{2\pi k n}{N_{\text{FFT}}}}, \quad k = 0, 1, \dots, \frac{N_{\text{FFT}}}{2}$$
2. **Physical Frequency Bin Mapping:**
   $$f_k = k \cdot \frac{f_s}{N_{\text{FFT}}}$$
3. **Parabolic Interpolation (Sub-Bin Refinement):**
   Given local peak at bin $k$ with adjacent magnitudes $\alpha = |X[k-1]|$, $\beta = |X[k]|$, $\gamma = |X[k+1]|$:
   $$\Delta = \frac{1}{2} \cdot \frac{\alpha - \gamma}{\alpha - 2\beta + \gamma}$$
   $$f_{\text{refined}} = (k + \Delta) \cdot \frac{f_s}{N_{\text{FFT}}}$$

### 2.3 Pitch Estimation & Harmonic Salience
1. **Harmonic Salience:**
   $$S(f) = \sum_{h=1}^H w_h \cdot |X(h \cdot f)|, \quad w_h = \frac{1}{h^{0.4}}$$
2. **Normalized Autocorrelation:**
   $$R[\tau] = \frac{\sum_{n=0}^{N-\tau-1} y[n] y[n+\tau]}{\sqrt{\left(\sum y[n]^2\right)\left(\sum y[n+\tau]^2\right)}}$$

### 2.4 Indian Classical Swara & Cents Mapping
1. **Western MIDI Note Number:**
   $$m = 69 + 12 \log_2\left(\frac{F_0}{440}\right)$$
2. **Indian Classical Swara Interval:**
   $$\text{Exact Semitones} = 12 \log_2\left(\frac{F_0}{S_a}\right)$$
   $$\text{Octave (Saptak)} = \lfloor \text{Exact Semitones} / 12 \rfloor$$
   $$\text{Relative Semitone Index} = \text{round}(\text{Exact Semitones} - \text{Octave} \times 12) \pmod{12}$$
3. **Cents Error Deviation:**
   $$\Delta c = 1200 \log_2\left(\frac{F_0}{F_{\text{target}}}\right)$$
   - $|\Delta c| \le 25\text{ cents}$: **In Tune**
   - $\Delta c < -25\text{ cents}$: **Flat**
   - $\Delta c > +25\text{ cents}$: **Sharp**

### 2.5 Averaged Whole-Recording Spectrum & Harmonic-Aware Dominant Notes
- **Averaged whole-recording spectrum:** Rather than transforming only an initial slice of the signal, WaveNote accumulates the single-sided magnitude spectra of all non-silent frames across the entire recording, averages them bin-by-bin, and normalizes the logarithmic dB scale to the averaged peak with a $-100\text{ dB}$ floor.
- **Harmonic-aware dominant notes:** Reliable voiced frames are grouped by nearest MIDI semitone (reporting median frequency, note name, swara when tonic is reliable, frame share, and duration, excluding groups under $3\%$ share) and sorted by share descending; raw spectral peaks from the averaged spectrum are then annotated against these dominant notes for integer harmonics $k \in \{1,\dots,8\}$ within a $2\%$ relative frequency tolerance.

---

## 3. Evidence-Based Multi-Factor Automatic Tonic ($S_a$) Estimation

Indian Classical music requires a reference tonic ($S_a$). WaveNote avoids requiring manual selection by analyzing the statistical distribution of pitches:
1. All reliable, voiced frame pitches are folded into 12 chroma classes (accounting for octave equivalence).
2. Each chroma class is scored as a candidate $S_a$:
   $$\text{Score}(S_a) = C(S_a) + 0.80 \cdot C(P_a) + 0.55 \cdot C(M_a) + 0.35 \cdot \max(C(G_a), C(g_a)) + \text{BoundaryBonus}$$
   where $P_a = S_a + 7\text{ st}$, $M_a = S_a + 5\text{ st}$, $G_a = S_a + 4\text{ st}$, and $g_a = S_a + 3\text{ st}$.
3. **Confidence Level Classification:**
   - **Identified ($\text{margin} \ge 1.15\times, \text{recurrence} \ge 15\%$):** Dominant candidate with strong consonance.
   - **Tentative ($\text{margin} \ge 1.04\times$):** Leading candidate supported by consonances, accompanied by documentation of alternative candidates.
   - **Uncertain:** Voiced frames $< 6$, monotone pitch distribution ($< 2$ pitch classes), or virtually tied candidates.
4. **Separation of Pitch and Tonic Uncertainty:**
   When tonic cannot be established, measured frequencies and Western notes remain fully visible, while swara columns report `Tonic Uncertain` with clear explanations.

---

## 4. Verification Summary

The complete DSP test suite (`src/dsp/dsp.test.ts`) verifies all 15 conditions with a 100% pass rate:
- Synthetic 440 Hz & 261.63 Hz tones.
- Voice-like harmonic simulation with loud 2nd harmonics.
- Silence gating, varying sampling rates (16 kHz, 44.1 kHz, 48 kHz).
- All 12 relative semitone positions and octave equivalents.
- Consecutive recordings with independent tonics (no stale state).
- Tentative and uncertain state classifications.
