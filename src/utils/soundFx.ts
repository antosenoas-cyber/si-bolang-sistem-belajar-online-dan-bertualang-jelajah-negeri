// Web Audio API Interactive Sound Effects & Cheerful Kids Backsound Engine

const SFX_STORAGE_KEY = 'sibolang_sfx_enabled';
const BGM_STORAGE_KEY = 'sibolang_bgm_enabled';

let audioCtx: AudioContext | null = null;
let sfxGainNode: GainNode | null = null;
let bgmGainNode: GainNode | null = null;
let bgmFilterNode: BiquadFilterNode | null = null;

let sfxEnabled =
  typeof window !== 'undefined' ? window.localStorage.getItem(SFX_STORAGE_KEY) !== 'false' : true;
let bgmEnabled =
  typeof window !== 'undefined' ? window.localStorage.getItem(BGM_STORAGE_KEY) !== 'false' : true;

const THEME_SONG_URL = '/assets/aistudio/si_bolang_jelajah_negeri_99c70f83.mp3';

let bgmTimer: ReturnType<typeof setInterval> | null = null;
let bgmStep = 0;
let nextStepTime = 0;
let bgmPlaying = false;
let autoUnlockBound = false;
let themeAudio: HTMLAudioElement | null = null;
let themeAudioBroken = false;

const listeners = new Set<() => void>();
function emitAudioChange() {
  listeners.forEach((fn) => fn());
}

export function subscribeAudioSettings(cb: () => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

export function isSfxEnabled(): boolean {
  return sfxEnabled;
}

export function isBgmEnabled(): boolean {
  return bgmEnabled;
}

function ensureThemeAudio(): HTMLAudioElement | null {
  if (typeof window === 'undefined' || themeAudioBroken) return null;
  if (!themeAudio) {
    const audio = new Audio(THEME_SONG_URL);
    audio.loop = true;
    audio.preload = 'auto';
    audio.volume = 0.34;
    audio.addEventListener('error', () => {
      themeAudioBroken = true;
      if (bgmEnabled && bgmPlaying) {
        startSynthBgm();
      }
    });
    themeAudio = audio;
  }
  return themeAudio;
}

function ensureAudioGraph(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const AudioContextCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextCtor) return null;
    audioCtx = new AudioContextCtor();

    sfxGainNode = audioCtx.createGain();
    sfxGainNode.gain.value = 0.85;
    sfxGainNode.connect(audioCtx.destination);

    bgmFilterNode = audioCtx.createBiquadFilter();
    bgmFilterNode.type = 'lowpass';
    bgmFilterNode.frequency.value = 2200;

    bgmGainNode = audioCtx.createGain();
    bgmGainNode.gain.value = 0.24;

    bgmFilterNode.connect(bgmGainNode);
    bgmGainNode.connect(audioCtx.destination);
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function scheduleBgmNote(
  ctx: AudioContext,
  freq: number,
  startTime: number,
  duration: number,
  volume: number,
  wave: OscillatorType
) {
  if (!bgmFilterNode || freq <= 0) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = wave;
  osc.frequency.setValueAtTime(freq, startTime);

  gain.gain.setValueAtTime(0.0001, startTime);
  gain.gain.linearRampToValueAtTime(volume, startTime + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

  osc.connect(gain);
  gain.connect(bgmFilterNode);

  osc.start(startTime);
  osc.stop(startTime + duration + 0.02);
}

// 32-step (eighth-note) cheerful Indonesian Pentatonic/Major Kids Adventure Loop (~112 BPM) — Fallback if MP4 fails
const STEP_SEC = 0.26;
const MELODY_HZ = [
  523.25, 0, 659.25, 783.99, 880.0, 0, 783.99, 659.25,
  587.33, 659.25, 783.99, 0, 659.25, 0, 523.25, 0,
  698.46, 0, 880.0, 1046.5, 880.0, 783.99, 698.46, 659.25,
  587.33, 0, 659.25, 783.99, 523.25, 0, 523.25, 0,
];
const BASS_HZ = [
  130.81, 0, 196.0, 0, 130.81, 0, 196.0, 0,
  146.83, 0, 196.0, 0, 130.81, 0, 196.0, 0,
  174.61, 0, 220.0, 0, 174.61, 0, 130.81, 0,
  196.0, 0, 146.83, 0, 130.81, 0, 130.81, 0,
];

function pumpBgmScheduler() {
  if (!bgmPlaying || !bgmEnabled) return;
  const ctx = ensureAudioGraph();
  if (!ctx || ctx.state !== 'running') return;

  const lookahead = 0.28;
  while (nextStepTime < ctx.currentTime + lookahead) {
    const idx = bgmStep % MELODY_HZ.length;
    const mel = MELODY_HZ[idx];
    const bass = BASS_HZ[idx];

    if (mel > 0) {
      // Marimba lead + soft bell harmonic
      scheduleBgmNote(ctx, mel, nextStepTime, 0.22, 0.14, 'triangle');
      scheduleBgmNote(ctx, mel * 2, nextStepTime, 0.12, 0.03, 'sine');
    }
    if (bass > 0) {
      scheduleBgmNote(ctx, bass, nextStepTime, 0.28, 0.15, 'sine');
    }
    // Soft woodblock groove on every beat (even steps)
    if (idx % 2 === 0) {
      scheduleBgmNote(ctx, idx % 4 === 0 ? 920 : 1240, nextStepTime, 0.035, 0.025, 'triangle');
    }

    nextStepTime += STEP_SEC;
    bgmStep += 1;
  }
}

function stopSynthBgm() {
  if (bgmTimer) {
    clearInterval(bgmTimer);
    bgmTimer = null;
  }
}

function startSynthBgm() {
  if (!bgmEnabled) return;
  const ctx = ensureAudioGraph();
  if (!ctx) return;
  if (ctx.state === 'suspended') {
    ctx.resume().then(() => {
      if (bgmEnabled && themeAudioBroken && !bgmTimer) startSynthBgm();
    }).catch(() => {});
  }
  if (bgmTimer) return;
  bgmPlaying = true;
  nextStepTime = ctx.currentTime + 0.06;
  bgmTimer = setInterval(pumpBgmScheduler, 100);
  emitAudioChange();
}

export function startBgm() {
  if (!bgmEnabled) return;

  const audio = ensureThemeAudio();
  if (audio && !themeAudioBroken) {
    stopSynthBgm();
    if (!audio.paused && bgmPlaying) return;
    bgmPlaying = true;
    emitAudioChange();
    const playPromise = audio.play();
    if (playPromise && typeof playPromise.then === 'function') {
      playPromise
        .then(() => {
          if (!bgmEnabled) {
            audio.pause();
            bgmPlaying = false;
            emitAudioChange();
          }
        })
        .catch((err: unknown) => {
          const name = (err as { name?: string })?.name;
          if (name === 'NotAllowedError') {
            // Wait quietly for first user pointer/keyboard gesture
            bgmPlaying = false;
            emitAudioChange();
            return;
          }
          themeAudioBroken = true;
          if (bgmEnabled) {
            startSynthBgm();
          }
        });
    }
    return;
  }

  startSynthBgm();
}

export function stopBgm() {
  bgmPlaying = false;
  if (themeAudio && !themeAudio.paused) {
    themeAudio.pause();
  }
  stopSynthBgm();
  emitAudioChange();
}

export function setBgmEnabled(enabled: boolean) {
  bgmEnabled = enabled;
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(BGM_STORAGE_KEY, enabled ? 'true' : 'false');
  }
  if (enabled) {
    startBgm();
  } else {
    stopBgm();
  }
  emitAudioChange();
}

export function toggleBgm(): boolean {
  setBgmEnabled(!bgmEnabled);
  return bgmEnabled;
}

export function setSfxEnabled(enabled: boolean) {
  sfxEnabled = enabled;
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(SFX_STORAGE_KEY, enabled ? 'true' : 'false');
  }
  if (enabled) {
    playTapSound();
  }
  emitAudioChange();
}

export function toggleSfx(): boolean {
  setSfxEnabled(!sfxEnabled);
  return sfxEnabled;
}

export function initAutoBgmUnlock() {
  if (typeof window === 'undefined' || autoUnlockBound) return;
  autoUnlockBound = true;

  const unlockHandler = () => {
    ensureAudioGraph();
    if (bgmEnabled && !bgmPlaying) {
      startBgm();
    }
    if (!bgmEnabled || (themeAudio && !themeAudio.paused) || bgmTimer) {
      window.removeEventListener('pointerdown', unlockHandler);
      window.removeEventListener('keydown', unlockHandler);
    }
  };

  window.addEventListener('pointerdown', unlockHandler, { passive: true });
  window.addEventListener('keydown', unlockHandler, { passive: true });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (bgmPlaying) stopBgm();
    } else if (bgmEnabled) {
      startBgm();
    }
  });
}

// ================= INTERACTIVE SOUND EFFECTS =================

export function playTone(
  freq: number,
  duration = 0.12,
  type: OscillatorType = 'sine',
  gain = 0.08,
  delaySec = 0,
  slideToFreq?: number
) {
  if (!sfxEnabled) return;
  try {
    const ctx = ensureAudioGraph();
    if (!ctx || !sfxGainNode) return;
    if (bgmEnabled && !bgmPlaying) {
      startBgm();
    }

    const start = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (slideToFreq) {
      osc.frequency.exponentialRampToValueAtTime(slideToFreq, start + duration);
    }

    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(gain, start + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    osc.connect(g);
    g.connect(sfxGainNode);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  } catch {
    // Ignore audio context errors when blocked
  }
}

export function playTapSound() {
  // Crisp bubbly Duolingo-style marimba pop
  playTone(540, 0.06, 'triangle', 0.09, 0, 760);
}

export function playSelectOptionSound() {
  // Bouncy playful answer selection pop
  playTone(523.25, 0.07, 'triangle', 0.09, 0, 659.25);
  playTone(783.99, 0.08, 'sine', 0.06, 0.05);
}

export function playMapPinSound() {
  // Compass ping when tapping a province icon
  playTone(587.33, 0.09, 'triangle', 0.09, 0);
  playTone(880.0, 0.14, 'sine', 0.08, 0.07);
}

export function playLockedSound() {
  // Gentle wooden double knock for locked province
  playTone(230, 0.08, 'triangle', 0.08, 0, 170);
  playTone(185, 0.1, 'triangle', 0.08, 0.09, 140);
}

export function playQuizStartSound() {
  // Upbeat adventure kickoff arpeggio
  playTone(523.25, 0.1, 'triangle', 0.1, 0);
  playTone(659.25, 0.1, 'triangle', 0.1, 0.08);
  playTone(783.99, 0.1, 'triangle', 0.1, 0.16);
  playTone(1046.5, 0.22, 'triangle', 0.12, 0.24);
}

export function playTravelStepSound() {
  // Playful avatar travel hop chime
  playTone(440, 0.09, 'sine', 0.08, 0, 660);
  playTone(659.25, 0.1, 'triangle', 0.09, 0.09);
  playTone(880.0, 0.16, 'triangle', 0.1, 0.18);
}

export function playChatPopSound() {
  // Cute chat bubble pop
  playTone(740, 0.06, 'sine', 0.06, 0, 1020);
}

export function playSuccessChime() {
  // Sparkling province clear chime + harmonic chord
  playTone(523.25, 0.14, 'triangle', 0.11, 0);
  playTone(659.25, 0.14, 'triangle', 0.11, 0.09);
  playTone(783.99, 0.16, 'triangle', 0.12, 0.18);
  playTone(1046.5, 0.34, 'triangle', 0.14, 0.27);
  playTone(1318.51, 0.28, 'sine', 0.06, 0.29);
}

export function playErrorSound() {
  // Kid-friendly cartoon descending boing (warm, not harsh)
  playTone(440, 0.14, 'triangle', 0.1, 0, 349.23);
  playTone(349.23, 0.16, 'triangle', 0.1, 0.13, 261.63);
  playTone(261.63, 0.26, 'sine', 0.1, 0.27, 196.0);
}

export function playVictoryFanfare() {
  // Full Nusantara victory fanfare when finishing Sabang -> Merauke
  const notes = [
    { f: 523.25, d: 0.13, t: 0 },
    { f: 659.25, d: 0.13, t: 0.11 },
    { f: 783.99, d: 0.13, t: 0.22 },
    { f: 1046.5, d: 0.22, t: 0.34 },
    { f: 783.99, d: 0.12, t: 0.56 },
    { f: 1046.5, d: 0.45, t: 0.69 },
  ];
  notes.forEach((n) => {
    playTone(n.f, n.d, 'triangle', 0.13, n.t);
    playTone(n.f * 1.5, n.d * 0.8, 'sine', 0.04, n.t + 0.02);
  });
}
