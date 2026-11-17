// Quiet verdict sounds, synthesised with the Web Audio API (no audio files). The on/off choice lives in this
// browser only: the bot cannot play sounds, so there is nothing to keep in step on the server.
import { useSyncExternalStore } from 'react';
import { safeGet, safeSet, storageKey } from '../auth/storage';

/** 'reveal' is «Не знаю»: not a mistake, the answer is simply shown */
export type SoundKind = 'success' | 'warning' | 'error' | 'reveal';

const SOUND_KEY = storageKey('words.sound');
/** peak loudness of one note: soft enough to sit under speech or music */
const PEAK = 0.07;

let enabled = safeGet('local', SOUND_KEY) !== 'off';
const listeners = new Set<() => void>();
let context: AudioContext | null = null;

function audio(): AudioContext | null {
  if (context !== null) return context;
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (Ctor === undefined) return null;
  try {
    context = new Ctor();
  } catch {
    return null;
  }
  return context;
}

/**
 * iOS and Chrome start an AudioContext suspended until a user gesture. A verdict arrives after a network round
 * trip, outside the gesture, so the context is unlocked on the first tap or key press instead.
 */
function unlock(): void {
  if (!enabled) return;
  const ctx = audio();
  if (ctx !== null && ctx.state !== 'running') void ctx.resume().catch(() => undefined);
}
if (typeof window !== 'undefined') {
  window.addEventListener('pointerdown', unlock, { capture: true, passive: true });
  window.addEventListener('keydown', unlock, { capture: true });
}

/** One soft note: a fast attack and an exponential fade, a sine with a little of its octave for warmth. */
function note(ctx: AudioContext, frequency: number, start: number, length: number, peak = PEAK): void {
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(peak, start + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
  gain.connect(ctx.destination);
  for (const [multiple, level] of [
    [1, 1],
    [2, 0.18],
  ] as const) {
    const osc = ctx.createOscillator();
    const partial = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(frequency * multiple, start);
    partial.gain.value = level;
    osc.connect(partial).connect(gain);
    osc.start(start);
    osc.stop(start + length + 0.05);
  }
}

export function playSound(kind: SoundKind): void {
  if (!enabled) return;
  const ctx = audio();
  if (ctx === null || ctx.state !== 'running') return;
  const t = ctx.currentTime + 0.01;
  try {
    if (kind === 'success') {
      // a rising major third: E5 → G♯5 → B5, a small chime
      note(ctx, 659.25, t, 0.22);
      note(ctx, 830.61, t + 0.08, 0.24);
      note(ctx, 987.77, t + 0.16, 0.4);
    } else if (kind === 'warning') {
      // one level step: A4 → A4, a neutral "hm"
      note(ctx, 440, t, 0.16);
      note(ctx, 440, t + 0.13, 0.26);
    } else if (kind === 'reveal') {
      // one soft bell with a long tail, a quiet "here it is": C5 with a faint fifth above
      note(ctx, 523.25, t, 0.7);
      note(ctx, 783.99, t + 0.02, 0.5, PEAK * 0.35);
    } else {
      // a soft falling minor third, high enough for a phone speaker: B4 → G♯4 → E4
      note(ctx, 493.88, t, 0.2);
      note(ctx, 415.3, t + 0.11, 0.22);
      note(ctx, 329.63, t + 0.22, 0.42);
    }
  } catch {
    // a sound is a nicety: never let it break the screen
  }
}

export function soundEnabled(): boolean {
  return enabled;
}

export function setSoundEnabled(on: boolean): void {
  enabled = on;
  safeSet('local', SOUND_KEY, on ? 'on' : 'off');
  listeners.forEach((listener) => listener());
  if (on) {
    // the toggle tap is a gesture: unlock now and let the user hear what they switched on
    unlock();
    window.setTimeout(() => playSound('success'), 60);
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useSoundEnabled(): boolean {
  return useSyncExternalStore(subscribe, soundEnabled, soundEnabled);
}
