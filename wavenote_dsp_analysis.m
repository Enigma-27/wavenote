%% =========================================================================
%% DSP CIE-2 Case Study: FFT-Based Musical Note & Swara Identification
%% Project Name: WaveNote DSP
%% Faculty Presentation & Assessment Script (Complete & Self-Contained)
%% =========================================================================
clear; clc; close all;

%% 1. AUDIO SIGNAL ACQUISITION & PARAMETERS
audioFilename = '02_multinote_Sa_Ga_Pa_Sa.wav';

if exist(audioFilename, 'file')
    [rawSignal, fs] = audioread(audioFilename);
    fprintf('Loaded audio file: %s | Fs = %d Hz\n', audioFilename, fs);
else
    % Synthetic multi-note Indian Classical vocal simulation (Sa - Ga - Pa - Sa')
    fs = 44100;
    durationPerNote = 0.5;
    tNote = 0:1/fs:durationPerNote;
    saFreq = 240.0; % Tonic Sa (Madhya Saptak)
    % Sa (1.0), Shuddha Ga (5/4), Pancham Pa (3/2), Taar Sa (2.0)
    noteFrequencies = [saFreq, saFreq * 5/4, saFreq * 3/2, saFreq * 2];
    rawSignal = [];
    for f = noteFrequencies
        % Add fundamental and prominent 2nd & 3rd harmonics (vocal acoustics)
        harm = 0.65*sin(2*pi*f*tNote) + 0.40*sin(2*pi*2*f*tNote) + 0.20*sin(2*pi*3*f*tNote);
        rawSignal = [rawSignal, harm];
    end
    rawSignal = rawSignal';
    fprintf('Generated synthetic Indian Classical test signal | Fs = %d Hz\n', fs);
end

%% 2. SIGNAL PREPROCESSING
% Step A: Downmix multi-channel to mono
if size(rawSignal, 2) > 1
    monoSignal = mean(rawSignal, 2);
else
    monoSignal = rawSignal;
end

% Step B: Remove DC bias (0 Hz baseline drift)
monoSignal = monoSignal - mean(monoSignal);

% Step C: Peak normalization to [-1.0, +1.0]
if max(abs(monoSignal)) > 0
    monoSignal = monoSignal / max(abs(monoSignal));
end

totalSamples = length(monoSignal);
duration = totalSamples / fs;

%% 3. FRAMING & HANN WINDOWING PARAMETERS
frameSize = 4096;        % ~92.9 ms window at 44.1 kHz
hopSize   = 2048;        % ~46.4 ms hop (50% overlap)
fftSize   = 4096;        % N-point FFT
hannWin   = 0.5 * (1 - cos(2*pi*(0:frameSize-1)' / (frameSize - 1)));
silenceThresholdRms = 0.006;

%% 4. GLOBAL SPECTRUM & PARABOLIC PEAK DETECTION
% Zero-pad or truncate to next power of 2 for FFT
globalSampleCount = min(32768, totalSamples);
globalN = 2^nextpow2(max(globalSampleCount, 4096));
globalInput = zeros(globalN, 1);
globalInput(1:globalSampleCount) = monoSignal(1:globalSampleCount);

% Execute Radix-2 Cooley-Tukey FFT
globalFft = myRadix2FFT(globalInput);

numBins = floor(globalN / 2) + 1;
freqBins = (0:numBins-1)' * (fs / globalN);
magnitude = abs(globalFft(1:numBins)) / globalN * 2; % Single-sided scaling
magnitudeDb = 20 * log10(magnitude / max(magnitude) + 1e-6);

% Parabolic interpolation to find dominant peaks with sub-bin precision
minPeakDist = round(30 / (fs / globalN)); % ~30 Hz separation
[peaks, locs] = findpeaks(magnitudeDb, 'MinPeakHeight', -40, 'MinPeakDistance', minPeakDist);

% Sort peaks by magnitude
[~, sortIdx] = sort(peaks, 'descend');
numPeaksToShow = min(8, length(sortIdx));
topLocs = locs(sortIdx(1:numPeaksToShow));

refinedFreqs = zeros(numPeaksToShow, 1);
for i = 1:numPeaksToShow
    k = topLocs(i);
    if k > 1 && k < numBins
        alpha = magnitudeDb(k-1);
        beta  = magnitudeDb(k);
        gamma = magnitudeDb(k+1);
        delta = 0.5 * (alpha - gamma) / (alpha - 2*beta + gamma);
        refinedFreqs(i) = (k - 1 + delta) * (fs / globalN);
    else
        refinedFreqs(i) = freqBins(k);
    end
end

%% 5. FRAME-BY-FRAME PITCH TRACKING & MEDIAN FILTER
numFrames = floor((totalSamples - frameSize) / hopSize) + 1;
pitchTrack = NaN(numFrames, 1);
timeTrack  = zeros(numFrames, 1);

for i = 1:numFrames
    offset = (i - 1) * hopSize + 1;
    frameRaw = monoSignal(offset : offset + frameSize - 1);
    
    % RMS Energy check (Silence Gating)
    rmsEnergy = sqrt(mean(frameRaw.^2));
    timeTrack(i) = (offset - 1) / fs;
    
    if rmsEnergy >= silenceThresholdRms
        % Apply Hann window
        windowed = frameRaw .* hannWin;
        frameFft = abs(myRadix2FFT(windowed));
        halfN = fftSize / 2 + 1;
        magHalf = frameFft(1:halfN);
        fAxis = (0:halfN-1) * (fs / fftSize);
        
        % Subharmonic Summation / Harmonic Product Spectrum (HPS)
        down2 = decimate(magHalf, 2);
        down3 = decimate(magHalf, 3);
        lenHps = length(down3);
        hps = magHalf(1:lenHps) .* down2(1:lenHps) .* down3(1:lenHps);
        
        % Search F0 in vocal musical range (65 Hz to 850 Hz)
        validIdx = find(fAxis(1:lenHps) >= 65 & fAxis(1:lenHps) <= 850);
        if ~isempty(validIdx)
            [~, maxHpsIdx] = max(hps(validIdx));
            pitchTrack(i) = fAxis(validIdx(maxHpsIdx));
        end
    end
end

% 5-frame median smoothing to remove isolated spurious pitch jumps
smoothedPitchTrack = medfilt1(pitchTrack, 5, 'omitnan');

%% 6. INDIAN CLASSICAL SWARA MAPPING
swaraNames = {'Sa', 'Komal Re', 'Shuddha Re', 'Komal Ga', 'Shuddha Ga', ...
              'Shuddha Ma', 'Teevra Ma', 'Pa', 'Komal Dha', 'Shuddha Dha', ...
              'Komal Ni', 'Shuddha Ni'};
swaraCodes = {'S', 'r', 'R', 'g', 'G', 'm', 'M', 'P', 'd', 'D', 'n', 'N'};

validPitches = smoothedPitchTrack(~isnan(smoothedPitchTrack));
if ~isempty(validPitches)
    estimatedSa = mode(round(validPitches));
else
    estimatedSa = 240.0;
end

fprintf('\n================== DSP ANALYSIS REPORT ==================\n');
fprintf('Estimated / Reference Tonic Sa: %.2f Hz\n', estimatedSa);
fprintf('Total Frames: %d | Voiced Frames: %d\n', numFrames, length(validPitches));
fprintf('---------------------------------------------------------\n');
fprintf('Top Spectral Peaks Detected via Sub-Bin Parabolic Interpolation:\n');
for i = 1:numPeaksToShow
    f = refinedFreqs(i);
    semitones = 12 * log2(f / estimatedSa);
    nearestSemitone = mod(round(semitones), 12) + 1;
    cents = round((semitones - round(semitones)) * 100);
    fprintf(' Peak #%d: %7.2f Hz  -->  Swara: %-12s (%s)  [Dev: %+d cents]\n', ...
        i, f, swaraNames{nearestSemitone}, swaraCodes{nearestSemitone}, cents);
end
fprintf('=========================================================\n\n');

%% 7. COMPREHENSIVE DSP VISUALIZATIONS
figure('Name', 'WaveNote DSP - CIE-2 Presentation', 'Color', [0.05 0.06 0.08], ...
       'Position', [100, 80, 1100, 750]);

% Subplot 1: Time-Domain Waveform
subplot(3, 1, 1);
tAxis = (0:totalSamples-1) / fs;
plot(tAxis, monoSignal, 'Color', [0.96 0.62 0.07], 'LineWidth', 1);
grid on; set(gca, 'Color', [0.07 0.08 0.12], 'XColor', [0.7 0.7 0.7], 'YColor', [0.7 0.7 0.7]);
title('1. Conditioned Audio Waveform (DC Removed, Normalized)', 'Color', [1 1 1], 'FontWeight', 'bold');
xlabel('Time (seconds)', 'Color', [0.8 0.8 0.8]); ylabel('Amplitude', 'Color', [0.8 0.8 0.8]);
xlim([0 max(tAxis)]);

% Subplot 2: FFT Magnitude Spectrum
subplot(3, 1, 2);
plot(freqBins, magnitudeDb, 'Color', [0.22 0.74 0.97], 'LineWidth', 1.2); hold on;
plot(refinedFreqs, peaks(sortIdx(1:numPeaksToShow)), 'rv', 'MarkerSize', 8, 'MarkerFaceColor', [0.95 0.25 0.37]);
grid on; set(gca, 'Color', [0.07 0.08 0.12], 'XColor', [0.7 0.7 0.7], 'YColor', [0.7 0.7 0.7]);
title('2. Fast Fourier Transform (FFT) Magnitude Spectrum with Parabolic Peaks', 'Color', [1 1 1], 'FontWeight', 'bold');
xlabel('Frequency (Hz)', 'Color', [0.8 0.8 0.8]); ylabel('Magnitude (dBFS)', 'Color', [0.8 0.8 0.8]);
xlim([0 2000]); % Zoom to musical frequency range

% Subplot 3: Pitch Trajectory & Indian Swara Mapping
subplot(3, 1, 3);
plot(timeTrack, smoothedPitchTrack, 'o-', 'Color', [0.22 0.74 0.97], 'MarkerFaceColor', [0.96 0.62 0.07], 'LineWidth', 1.5, 'MarkerSize', 4); hold on;
yline(estimatedSa, '--', sprintf('Sa (%.1f Hz)', estimatedSa), 'Color', [0.96 0.62 0.07], 'LineWidth', 1.5);
yline(estimatedSa * 5/4, ':', 'Ga', 'Color', [0.4 0.8 0.4], 'LineWidth', 1);
yline(estimatedSa * 3/2, ':', 'Pa', 'Color', [0.7 0.5 0.9], 'LineWidth', 1);
yline(estimatedSa * 2, '--', "Sa'", 'Color', [0.96 0.62 0.07], 'LineWidth', 1.5);
grid on; set(gca, 'Color', [0.07 0.08 0.12], 'XColor', [0.7 0.7 0.7], 'YColor', [0.7 0.7 0.7]);
title('3. Chronological Fundamental Pitch (F0) & Indian Swara Trajectory', 'Color', [1 1 1], 'FontWeight', 'bold');
xlabel('Time (seconds)', 'Color', [0.8 0.8 0.8]); ylabel('Fundamental Frequency F0 (Hz)', 'Color', [0.8 0.8 0.8]);
xlim([0 max(timeTrack)]);

%% =========================================================================
%% LOCAL DSP CORE FUNCTIONS (Radix-2 Cooley-Tukey FFT)
%% =========================================================================

function X = myRadix2FFT(x)
    % myRadix2FFT Computes Radix-2 Decimation-in-Time Fast Fourier Transform
    % Input:  x - 1D array of samples (length N must be a power of 2)
    % Output: X - Complex DFT spectrum vector of length N
    
    N = length(x);
    if N <= 1
        X = x;
        return;
    end
    
    % Verify N is a power of 2
    if bitand(N, N - 1) ~= 0
        error('Input length N (%d) must be a power of 2.', N);
    end
    
    % Step 1: Decimation-in-Time: Separate Even and Odd indexed elements
    even = myRadix2FFT(x(1:2:N));
    odd  = myRadix2FFT(x(2:2:N));
    
    % Step 2: Compute Twiddle Factors W_N^k = exp(-j * 2*pi*k / N)
    k = (0:(N/2 - 1))';
    twiddle = exp(-1j * 2 * pi * k / N) .* odd;
    
    % Step 3: Butterfly Recombination Stage
    X = [even + twiddle; even - twiddle];
end
