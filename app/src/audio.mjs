// Four slow bars in D minor. The score stays on the same beat when a menu changes.
const score = [
  [38, 45, 53, 57, 64], [34, 41, 53, 60, 62],
  [36, 43, 55, 62, 64], [33, 40, 52, 55, 61],
];
const pulse = 0.82;
let context;
let music;
let enabled = true;
let inBattle = false;
let timer;
let beat = 0;
let nextBeat = 0;

function tone(bus, note, start, duration, volume, type = 'sine', attack = 0.015, endNote = note) {
  const hz = value => 440 * 2 ** ((value - 69) / 12);
  const voice = context.createOscillator();
  const envelope = context.createGain();
  voice.type = type;
  voice.frequency.setValueAtTime(hz(note), start);
  voice.frequency.exponentialRampToValueAtTime(hz(endNote), start + duration);
  envelope.gain.setValueAtTime(0.0001, start);
  envelope.gain.exponentialRampToValueAtTime(volume, start + attack);
  envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  voice.connect(envelope).connect(bus);
  voice.start(start);
  voice.stop(start + duration);
  voice.onended = () => { voice.disconnect(); envelope.disconnect(); };
}

function scheduleMusic() {
  if (context.state !== 'running') return;
  nextBeat = Math.max(nextBeat, context.currentTime + 0.02);
  while (nextBeat < context.currentTime + 0.3) {
    const chord = score[Math.floor(beat / 8) % score.length];
    const step = beat % 8;
    if (step === 0) {
      tone(music, chord[0], nextBeat, pulse * 8.5, 0.22, 'sine', 0.9);
      tone(music, chord[1], nextBeat, pulse * 7.9, 0.072, 'triangle', 1.1);
    }
    if ([1, 4, 6].includes(step)) {
      const note = chord[step === 1 ? 2 : step === 4 ? 4 : 3];
      tone(music, note, nextBeat, 2.3, 0.105, 'triangle', 0.035);
      tone(music, note + 12, nextBeat + 0.28, 1.7, 0.028);
    }
    beat++;
    nextBeat += pulse;
  }
}

export function setBattleMix(active) {
  inBattle = active;
  if (music) music.gain.setTargetAtTime(active ? 0.13 : 0.24, context.currentTime, 0.25);
}

export function playBattleSound(cue) {
  if (!enabled || context?.state !== 'running' || document.hidden) return;
  const now = context.currentTime;
  const out = context.destination;
  if (cue === 'victory' || cue === 'loss') {
    const notes = cue === 'victory' ? [57, 60, 65] : [50, 45, 38];
    notes.forEach((note, i) => tone(out, note, now + i * 0.13, 0.75, 0.045, 'triangle'));
  } else if (cue === 'block' || cue === 'stun') {
    tone(out, 77, now, 0.23, 0.065, 'triangle', 0.008, 71);
    tone(out, 86, now, 0.35, 0.032);
  } else if (cue === 'magic' || cue === 'renewal') {
    tone(out, 68, now, 0.36, 0.06, 'sine', 0.02, 79);
    tone(out, 83, now + 0.07, 0.3, 0.03);
  } else {
    tone(out, 59, now, 0.16, 0.11, 'triangle', 0.005, 30);
    tone(out, 87, now, 0.08, 0.034, 'triangle', 0.003, 48);
  }
}

export function initAudio(button) {
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) { button.hidden = true; return; }
  try { enabled = localStorage.getItem('depth-limit-sound') !== 'off'; } catch {}
  function label() {
    button.setAttribute('aria-pressed', String(enabled));
    button.textContent = enabled ? '♪ Звук вкл.' : '♪ Звук выкл.';
  }
  function sync() {
    clearInterval(timer);
    if (!enabled || document.hidden) {
      if (context) context.suspend().catch(() => {});
      return;
    }
    if (!context) {
      context = new Audio();
      music = context.createGain();
      music.gain.value = inBattle ? 0.13 : 0.24;
      music.connect(context.destination);
    }
    context.resume().then(() => {
      clearInterval(timer);
      if (!enabled || document.hidden) return;
      scheduleMusic();
      timer = setInterval(scheduleMusic, 120);
    }).catch(() => {});
  }
  label();
  button.addEventListener('click', () => {
    enabled = !enabled;
    try { localStorage.setItem('depth-limit-sound', enabled ? 'on' : 'off'); } catch {}
    label();
    sync();
  });
  function unlock(event) {
    if (!enabled || button.contains(event.target) || context?.state === 'running') return;
    sync();
  }
  document.addEventListener('click', unlock);
  document.addEventListener('keydown', event => {
    if ((event.key === 'Enter' || event.key === ' ') && !event.repeat) unlock(event);
  });
  document.addEventListener('visibilitychange', () => { if (context) sync(); });
}
