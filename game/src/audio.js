// Procedural WebAudio: twin-engine hum that follows throttle, ring chime,
// cargo thud, warning buzz and a soft sunset pad on the title screen.
export class Sound {
  constructor() { this.ctx = null; this.muted = false; }
  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = this.ctx = new AC();
    this.master = ctx.createGain(); this.master.gain.value = 0.5; this.master.connect(ctx.destination);
    this.engineOsc = ctx.createOscillator(); this.engineOsc.type = 'sawtooth';
    this.engineOsc2 = ctx.createOscillator(); this.engineOsc2.type = 'square';
    const filt = ctx.createBiquadFilter(); filt.type = 'lowpass'; filt.frequency.value = 420;
    this.engineGain = ctx.createGain(); this.engineGain.gain.value = 0;
    this.engineOsc.connect(filt); this.engineOsc2.connect(filt);
    filt.connect(this.engineGain); this.engineGain.connect(this.master);
    this.engineOsc.start(); this.engineOsc2.start();
  }
  engine(throttle, speed, on) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const f = 42 + throttle * 88 + speed * 0.25;
    this.engineOsc.frequency.setTargetAtTime(f, t, 0.08);
    this.engineOsc2.frequency.setTargetAtTime(f * 1.007 + 2, t, 0.08);
    this.engineGain.gain.setTargetAtTime(this.muted || !on ? 0 : 0.028 + throttle * 0.075, t, 0.1);
  }
  tone(freq, dur, type = 'sine', vol = 0.16, slide = 0) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = freq;
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), ctx.currentTime + dur);
    g.gain.setValueAtTime(vol, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    o.connect(g); g.connect(this.master); o.start(); o.stop(ctx.currentTime + dur);
  }
  ring() { this.tone(880, 0.35); setTimeout(() => this.tone(1318, 0.45), 90); }
  drop() { this.tone(320, 0.5, 'sine', 0.12, -220); }
  thud(good) { this.tone(good ? 523 : 140, 0.4, 'triangle', 0.2); if (good) setTimeout(() => this.tone(784, 0.5), 110); }
  warn() { this.tone(196, 0.18, 'square', 0.07); }
  fanfare() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => this.tone(f, 0.6, 'triangle', 0.18), i * 140)); }
}
