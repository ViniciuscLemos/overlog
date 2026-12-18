// the countdown on screen is easy to miss with the phone on the bench, so when it reaches
// zero there are three short beeps and a buzz (where the phone can buzz; iPhones can't)

export interface RestTick {
  setId: number | undefined;
  left: number;
}

// true only on the tick the countdown crosses zero for the same set. Ticking another set
// starts a new countdown, and opening a workout whose rest ended long ago stays quiet
export function restJustEnded(before: RestTick | null, now: RestTick) {
  return !!before && before.setId !== undefined && before.setId === now.setId && before.left > 0 && now.left <= 0;
}

let audio: AudioContext | undefined;

// browsers only let a page play sound after a tap, so the context is created (or woken up)
// on a tap during the workout and kept for the beep later
export function unlockSound() {
  try {
    audio ??= new AudioContext();
    if (audio.state === 'suspended') audio.resume().catch(() => {});
  } catch {
    // no Web Audio: the buzz and the "rest is over" text are still there
  }
}

export function restOverAlert() {
  navigator.vibrate?.([200, 100, 200]);
  if (!audio || audio.state !== 'running') return;
  const start = audio.currentTime;
  for (let i = 0; i < 3; i++) {
    const at = start + i * 0.25;
    const tone = audio.createOscillator();
    const volume = audio.createGain();
    tone.frequency.value = i === 2 ? 1320 : 880;
    // a quick fade in and out, so it doesn't click
    volume.gain.setValueAtTime(0, at);
    volume.gain.linearRampToValueAtTime(0.3, at + 0.02);
    volume.gain.linearRampToValueAtTime(0, at + 0.15);
    tone.connect(volume).connect(audio.destination);
    tone.start(at);
    tone.stop(at + 0.16);
  }
}
