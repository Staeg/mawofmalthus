import type { Snd } from '../feel/profiles';
import { clamp } from '../sim/core';

/** Everything you hear is made here. No files. */
export class Audio {
  c: AudioContext | null = null; private out!: GainNode; private fx!: GainNode; private mus!: GainNode; private noise!: AudioBuffer; private rev!: ConvolverNode; lx = 0; ly = 0; vol = .8; music = .5; private last = new Map<string, number>(); private amb: { g: GainNode; f?: BiquadFilterNode; o?: OscillatorNode[] }[] = []; private beam: { g: GainNode; o: OscillatorNode; f: BiquadFilterNode } | null = null; private nextNote = 0; mood = 0; private live = 0;
  /** Browsers only allow sound after a press. */
  unlock() {
    if (this.c) { if (this.c.state === 'suspended') void this.c.resume(); return; }
    try {
      const c = this.c = new AudioContext({ latencyHint: 'interactive' }); const comp = c.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 5; comp.attack.value = .002; comp.release.value = .16; comp.connect(c.destination);
      this.out = c.createGain(); this.out.connect(comp); this.fx = c.createGain(); this.fx.connect(this.out); this.mus = c.createGain(); this.mus.connect(this.out);
      const n = this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const ir = c.createBuffer(2, c.sampleRate * 1.7, c.sampleRate); for (let k = 0; k < 2; k++) { const q = ir.getChannelData(k); for (let i = 0; i < q.length; i++) q[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / q.length, 3.2); } this.rev = c.createConvolver(); this.rev.buffer = ir; const rg = c.createGain(); rg.gain.value = .22; this.rev.connect(rg); rg.connect(this.out);
      this.volume(this.vol, this.music); this.ambience(); void c.resume();
    } catch { this.c = null; }
  }
  volume(v: number, m: number) { this.vol = v; this.music = m; if (this.c) { this.out.gain.value = v; this.mus.gain.value = m; } }
  /** Plays a layered sound at a place. `far` marks something heard but not seen: muffled and distant. */
  play(s: Snd, x = this.lx, y = this.ly, g = 1, rate = 1, far = false, key = '') {
    const c = this.c; if (!c || !s.length || c.state !== 'running') return; const now = c.currentTime; if (key) { if (now - (this.last.get(key) ?? -1) < .035) return; this.last.set(key, now); } if (this.live > 70) return;
    const dx = x - this.lx, dy = y - this.ly, d = Math.hypot(dx, dy), v = g * (far ? .16 + .5 / (1 + d / 14) : 1 / (1 + Math.pow(d / 11, 1.7))); if (v < .02) return; const bus = c.createGain(); bus.gain.value = v; let head: AudioNode = bus;
    if (d > 1.5) { const p = c.createStereoPanner(); p.pan.value = clamp(dx / 16, -.85, .85); bus.connect(p); head = p; } if (far || d > 14) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = far ? 900 : 4200; head.connect(f); head = f; } head.connect(this.fx); if (far || d > 9 || g > .9) head.connect(this.rev);
    const r = rate * (.96 + Math.random() * .08); let end = 0;
    for (const l of s) {
      const n = l[0] === 'n', dur = (n ? l[5] : l[4]) as number, vol = (n ? l[6] : l[5]) as number, dl = ((n ? l[7] : l[6]) as number | undefined) ?? 0, t = now + dl, e = c.createGain(); end = Math.max(end, dl + dur);
      e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(vol, t + Math.min(.006, dur * .2)); e.gain.setValueAtTime(vol, t + dur * .25); e.gain.exponentialRampToValueAtTime(.0008, t + dur); e.connect(bus);
      if (n) { const b = c.createBufferSource(); b.buffer = this.noise; b.loop = true; const f = c.createBiquadFilter(); f.type = l[1] as BiquadFilterType; f.Q.value = l[4] as number; f.frequency.setValueAtTime((l[2] as number) * r, t); f.frequency.exponentialRampToValueAtTime((l[3] as number) * r, t + dur); b.connect(f); f.connect(e); b.start(t, Math.random()); b.stop(t + dur + .02); }
      else { const o = c.createOscillator(); o.type = l[1] as OscillatorType; o.frequency.setValueAtTime((l[2] as number) * r, t); o.frequency.exponentialRampToValueAtTime(Math.max(10, (l[3] as number) * r), t + dur); o.connect(e); o.start(t); o.stop(t + dur + .02); }
    }
    this.live++; setTimeout(() => { bus.disconnect(); head.disconnect(); this.live--; }, (end + .25) * 1000);
  }
  private ambience() {
    const c = this.c!; for (const [f, q] of [[420, .6], [1500, .8], [240, .5]]) { const b = c.createBufferSource(); b.buffer = this.noise; b.loop = true; const fl = c.createBiquadFilter(); fl.type = 'bandpass'; fl.frequency.value = f; fl.Q.value = q; const g = c.createGain(); g.gain.value = 0; b.connect(fl); fl.connect(g); g.connect(this.mus); b.start(); this.amb.push({ g, f: fl }); }
    const g = c.createGain(); g.gain.value = .05; const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 260; f.connect(g); g.connect(this.mus); g.connect(this.rev); const o = [55, 82.5, 110.4].map(h => { const q = c.createOscillator(); q.type = 'sawtooth'; q.frequency.value = h; q.connect(f); q.start(); return q; }); this.amb.push({ g, f, o });
    const bg = c.createGain(); bg.gain.value = 0; const bf = c.createBiquadFilter(); bf.type = 'bandpass'; bf.frequency.value = 900; bf.Q.value = 1.2; const bo = c.createOscillator(); bo.type = 'sawtooth'; bo.frequency.value = 92; const bn = c.createBufferSource(); bn.buffer = this.noise; bn.loop = true; const ng = c.createGain(); ng.gain.value = .5; bn.connect(ng); ng.connect(bf); bo.connect(bf); bf.connect(bg); bg.connect(this.fx); bo.start(); bn.start(); this.beam = { g: bg, o: bo, f: bf };
  }
  /** Biome wind, a drone that tightens in the finale, and sparse notes. */
  tick(biome: number, beam: number) {
    const c = this.c; if (!c || c.state !== 'running') return; const t = c.currentTime; const w = [.012, .012, .02]; for (let i = 0; i < 3; i++) this.amb[i].g.gain.setTargetAtTime(i === biome ? w[i] * (1 + .5 * Math.sin(t * .4)) : 0, t, 1.2); const d = this.amb[3]; d.f!.frequency.setTargetAtTime(220 + this.mood * 420 + Math.sin(t * .2) * 60, t, 1); d.o![1].frequency.setTargetAtTime(this.mood ? 77.8 : 82.5, t, 1);
    this.beam!.g.gain.setTargetAtTime(beam ? .34 * beam : 0, t, .02); this.beam!.f.frequency.setTargetAtTime(700 + Math.random() * 900, t, .02);
    if (t > this.nextNote) { this.nextNote = t + (this.mood ? .55 : 2.2) + Math.random() * (this.mood ? .5 : 3.4); const sc = this.mood ? [110, 116.5, 146.8, 164.8] : [[220, 261.6, 329.6, 392, 440], [207.7, 246.9, 311.1, 370, 466.2], [196, 220, 277.2, 293.7, 392]][biome]; const h = sc[Math.floor(Math.random() * sc.length)] * (Math.random() < .3 ? 2 : 1), o = c.createOscillator(), g = c.createGain(); o.type = this.mood ? 'triangle' : 'sine'; o.frequency.value = h; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(this.mood ? .07 : .05, t + (this.mood ? .02 : .3)); g.gain.exponentialRampToValueAtTime(.0005, t + 2.6); o.connect(g); g.connect(this.mus); g.connect(this.rev); o.start(t); o.stop(t + 2.7); setTimeout(() => g.disconnect(), 3000); }
  }
}
export const SFX: Record<string, Snd> = {
  deny: [['t', 'square', 150, 120, .035, .12], ['n', 'highpass', 3000, 3000, 1, .015, .16]],
  chomp: [['n', 'lowpass', 1500, 400, 3, .07, .6], ['t', 'triangle', 210, 120, .07, .3]], fruit: [['n', 'bandpass', 1900, 900, 3, .06, .5], ['t', 'sine', 660, 990, .12, .2]],
  food: [['t', 'sine', 520, 780, .09, .13]], hurt: [['t', 'sawtooth', 170, 70, .13, .3], ['n', 'lowpass', 900, 200, 1, .13, .6]],
  die: [['t', 'sawtooth', 240, 36, .7, .3], ['n', 'lowpass', 2200, 100, 1, .6, .8]], dieS: [['t', 'triangle', 520, 110, .2, .26], ['n', 'bandpass', 1200, 300, 2, .16, .4]],
  evolve0: [['t', 'sawtooth', 55, 330, 2, .2], ['t', 'sine', 220, 1760, 2, .14], ['n', 'bandpass', 300, 6000, 3, 2, .25]], evolve: [['n', 'lowpass', 8000, 200, 1, .9, 1], ['t', 'sine', 130, 65, .8, .8], ['t', 'triangle', 523, 523, 1.2, .16], ['t', 'triangle', 784, 784, 1.3, .14, .08], ['t', 'triangle', 1046, 1046, 1.5, .12, .16]],
  finale: [['t', 'sawtooth', 55, 52, 3, .4], ['t', 'sawtooth', 58, 55, 3, .3], ['t', 'sine', 41, 30, 3, 1], ['n', 'lowpass', 3000, 80, 1, 2.4, .9]], win: [523, 659, 784, 1046].map((f, i) => ['t', 'triangle', f, f, 1.2, .2, i * .13] as any), lose: [392, 370, 311, 262].map((f, i) => ['t', 'triangle', f, f * .99, 1.2, .18, i * .2] as any),
  snap: [['n', 'bandpass', 2600, 1400, 6, .06, 1], ['t', 'square', 340, 120, .09, .36]], dodge: [['n', 'highpass', 4000, 8000, 1, .09, .22]], steal: [['t', 'sine', 740, 494, .2, .22], ['t', 'sine', 698, 466, .26, .18, .09]], sense: [['t', 'sine', 61, 50, .13, .4]], rare: [['t', 'sine', 1318, 1318, .9, .1], ['t', 'sine', 1976, 1976, 1.1, .07, .12]], lock: [['t', 'square', 520, 520, .07, .2], ['t', 'square', 520, 520, .07, .2, .13]], seal: [['n', 'lowpass', 700, 150, 3, .3, .9]], ui: [['t', 'sine', 720, 900, .04, .12]], ready: [['t', 'sine', 990, 990, .06, .07]], quake: [['t', 'sine', 80, 26, .5, 1], ['n', 'lowpass', 900, 90, 1, .36, .9]], nuke: [['n', 'lowpass', 9000, 60, 1, 1.5, 1.4], ['t', 'sine', 70, 20, 1.4, 1.3]],
  alarm: [['t', 'triangle', 980, 1500, .1, .3], ['t', 'triangle', 980, 1500, .1, .3, .14], ['t', 'triangle', 980, 1700, .16, .3, .28]], bolt: [['n', 'bandpass', 700, 300, 2, .16, .35], ['t', 'triangle', 760, 420, .12, .16]], danger: [['t', 'sine', 98, 82, .22, .5], ['t', 'sine', 98, 82, .22, .5, .26]],
  step: [['n', 'lowpass', 420, 200, 1, .04, .1]], scalped: [['t', 'triangle', 392, 784, .25, .2], ['t', 'triangle', 587, 1174, .3, .16, .07]], mark: [['t', 'sine', 880, 880, .3, .2]],
};
