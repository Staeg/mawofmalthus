import * as T from 'three';
import { Gfx, U } from './gfx';
import { Terrain, sceneryMat } from './terrain';
import { Fx } from './fx';
import { Rig, creatureMat } from './rig';
import { buildRig } from './models';
import { ball, bake, blade, gem, merge, rod } from './geo';
import { GN, MapData, cell, heightAt, inWater } from '../sim/map';
import { DEFS, K } from '../sim/defs';
import { Act, Ent, getAct } from '../sim/actor';
import { ATK, DT, ESS_COLOR, Ev, FUNGUS, I_CORPSE, I_FRUIT, I_MUTAGEN, I_NEST, I_SNARE, LEAF, LICHEN, REED, clamp } from '../sim/core';
import { FRESH, dietMul, foodOf } from '../sim/food';
import { FEEL, Snd } from '../feel/profiles';
import { Audio, SFX } from '../audio/audio';
import type { Client, View } from '../client/client';
import { F_NAP, F_SEAL, F_STUN, F_BRACE } from '../host/codec';
import { Controls } from '../input/controls';

export interface Num { x: number; y: number; h: number; t: number; s: string; c: string; z: number; vx: number }
export interface Ping { a: number; x: number; y: number; t: number; d: number; c: string; kind: string }
const col = (c: number) => '#' + c.toString(16).padStart(6, '0');
interface RigS { r: Rig; act: number; actT: number; seen: number; v: View }

export class Scene {
  gfx: Gfx; terrain: Terrain | null = null; fx: Fx | null = null; rigs = new Map<number, RigS>(); items = new Map<number, { o: T.Group; k: string; m: T.ShaderMaterial | null }>(); map!: MapData; client: Client | null = null; nums: Num[] = []; pings: Ping[] = []; shake = 0; shx = 0; shy = 0; cx = 0; cy = 0; ch = 0; zoom = 1; reduce = { shake: 1, flash: 1, buzz: true }; t = 0; private fogT = 0; onEvent: (e: Ev) => void = () => { }; meView: View | null = null; private lastPos = { x: 0, y: 0 }; private stepD = 0; spectate: { x: number; y: number } | null = null; private bump = 0; showLanding = true; frameLog: number[] = []; private combo = 0; beamOn = 0; private itemG = new T.Group();
  constructor(canvas: HTMLCanvasElement, public audio: Audio, public ctl: Controls) { this.gfx = new Gfx(canvas); this.gfx.scene.add(this.itemG); addEventListener('resize', () => this.gfx.resize()); }
  setWorld(map: MapData) {
    this.clear(); this.map = map; this.terrain = new Terrain(map, this.gfx); this.fx = new Fx(map, this.gfx); this.gfx.scene.add(this.terrain.group, this.fx.group); this.gfx.visTarget.fill(0); this.gfx.vis.fill(0); (this.gfx as any).visF.fill(0);
    this.warm();
  }
  /** Compiles every shader the game can need, including effects not on screen yet, so nothing stalls mid-fight. */
  private warm() {
    if (!this.warmG) { const g = this.warmG = new T.Group(), m = creatureMat(0, 0), q = new T.BoxGeometry(.1, .1, .1); q.setAttribute('aE', new T.BufferAttribute(new Float32Array(24), 1)); g.add(new T.Mesh(q, m), new T.InstancedMesh(q, m, 1), new T.InstancedMesh(q, sceneryMat(0, 0), 1)); g.visible = false; this.gfx.scene.add(g); }
    this.ready = false; const done = () => { if (!this.ready) { this.ready = true; this.gfx.drawAll(); } }; void this.gfx.r.compileAsync(this.gfx.scene, this.gfx.cam).then(done, done);
  }
  private warmG: T.Group | null = null; /** True once every shader has been compiled and drawn. */ ready = false;
  clear() { for (const r of this.rigs.values()) r.r.dispose(); this.rigs.clear(); for (const i of this.items.values()) this.dropItem(i.o); this.items.clear(); if (this.terrain) { this.terrain.group.removeFromParent(); this.terrain.dispose(); } if (this.fx) { this.fx.group.removeFromParent(); this.fx.dispose(); } this.terrain = this.fx = null; this.nums.length = this.pings.length = 0; this.client = null; this.meView = null; this.spectate = null; U.uMaw.value = 999; U.uMood.value = 0; this.shake = 0; this.gfx.hurt = this.gfx.flash = 0; this.beamOn = 0; }
  private dropItem(o: T.Group) { o.removeFromParent(); o.traverse(m => { (m as T.Mesh).geometry?.dispose(); }); }

  // ---------- frame ----------
  frame(dt: number) {
    const c = this.client; dt = Math.min(dt, .1); this.t += dt; U.uTime.value = this.t % 1000; if (!this.terrain || !this.fx) return; const fx = this.fx; fx.density = [.45, .75, 1][this.gfx.quality];
    let me: View | null = null;
    if (c) {
      const p = c.mine(); if (p) this.ctl.updateAim(this.gfx.cam, this.map, p.x, p.y, p.face);
      const e = this.ctl.edge; this.ctl.edge = false; c.update(dt, () => this.ctl.sample(), e); me = c.mine(); this.meView = me; this.beamOn = 0;
      U.uMaw.value = c.snap?.maw ?? 999; U.uMood.value += ((c.snap?.finale ? 1 : 0) - U.uMood.value) * dt * .7; this.audio.mood = c.snap?.finale ? 1 : 0;
      if (me) { this.lastPos.x = me.x; this.lastPos.y = me.y; } for (const ev of c.events.splice(0)) this.event(ev);
      this.creatures(c, me, dt); this.drawItems(c, dt);
    }
    const f = me ?? this.spectate ?? this.lastPos; this.camera(f.x, f.y, me, dt); this.audio.lx = f.x; this.audio.ly = f.y; U.uMe.value.set(f.x, heightAt(this.map, f.x, f.y), f.y);
    if (c) { this.fogT -= dt; if (this.fogT <= 0) { this.fogT = .06; this.vision(c); } } this.gfx.fog(dt, c?.w.claims ?? null);
    this.terrain.update(f.x, f.y); fx.update(dt, f.x, f.y); if (me) this.gfx.light(me.x, me.y, 9, 0x6f86c0, .34); this.audio.tick(this.map.biome[cell(f.x, f.y)], this.beamOn);
    this.gfx.flash = Math.max(0, this.gfx.flash - dt * 3); this.gfx.hurt = Math.max(0, this.gfx.hurt - dt * 2.2); this.gfx.render(dt);
    for (let i = this.nums.length - 1; i >= 0; i--) { const n = this.nums[i]; n.t += dt; if (n.t > .9) this.nums.splice(i, 1); } for (let i = this.pings.length - 1; i >= 0; i--) { this.pings[i].t += dt; if (this.pings[i].t > this.pings[i].d) this.pings.splice(i, 1); }
  }
  private camera(x: number, y: number, me: View | null, dt: number) {
    const tier = me ? DEFS[me.kind].tier : 2, port = innerWidth < innerHeight, z = (port ? 19 : 15.6) + tier * 1.9 + (me && (me.kind === K.ultimate || me.kind === K.omega) ? 4 : 0), zz = this.near || z; this.zoom += (zz - this.zoom) * Math.min(1, dt * 2.5); let lx = 0, ly = 0; if (me && !this.ctl.touch) { lx = clamp((this.ctl.mx / innerWidth - .5) * 6, -3, 3); ly = clamp((this.ctl.my / innerHeight - .5) * 5, -2.5, 2.5); }
    const far = Math.hypot(x - this.cx, y - this.cy) > 26, k = far ? 1 : 1 - Math.exp(-dt * 13); this.cx += (x - this.cx) * k; this.cy += (y - this.cy) * k; this.bump += (Math.hypot(lx, ly) - this.bump) * dt; const h = heightAt(this.map, this.cx, this.cy); this.ch += (h - this.ch) * (far ? 1 : 1 - Math.exp(-dt * 6)); this.lx += (lx - this.lx) * Math.min(1, dt * 7); this.ly += (ly - this.ly) * Math.min(1, dt * 7);
    this.shake = Math.max(0, this.shake - dt * 2.4 * (this.shake + .25)); this.shx *= Math.exp(-dt * 13); this.shy *= Math.exp(-dt * 13); const s = this.shake * this.shake * this.reduce.shake * 1.1, ox = this.shx * this.reduce.shake + Math.sin(this.t * 71) * s, oy = this.shy * this.reduce.shake + Math.sin(this.t * 83 + 1) * s; const cam = this.gfx.cam, tx = this.cx + this.lx + ox, ty = this.cy + this.ly + oy; cam.position.set(tx, this.ch + this.zoom * .84, ty + this.zoom * .58); cam.lookAt(tx, this.ch + .6, ty); cam.updateMatrixWorld();
  }
  private lx = 0; private ly = 0; /** Fixed camera distance for the menu, or 0. */ near = 0;

  // ---------- creatures ----------
  private creatures(c: Client, me: View | null, dt: number) {
    const now = this.t, all = [...c.views.values()]; if (me) all.push(me); const drawFx = this.fx!;
    for (const v of all) {
      let s = this.rigs.get(v.id); if (!s || s.r.kind !== v.kind) { s?.r.dispose(); const r = buildRig(v.kind, this.map); this.gfx.scene.add(r.obj); s = { r, act: v.act, actT: v.actT, seen: now, v }; this.rigs.set(v.id, s); } s.seen = now;
      if (!v.me) { const A = v.act >= 1 && v.act <= 3 ? this.actOf(v, v.act) : null; if (v.act && (v.act !== s.act || v.actT < s.actT - .08)) this.started(v, v.act, false); if (A) { const h = A.hits ?? [0], p = v.act === s.act && v.actT >= s.actT ? s.actT : -1; for (let i = 0; i < h.length; i++) if (p < A.wind + h[i] && v.actT >= A.wind + h[i] && (p >= 0 || v.actT < A.wind + h[i] + .15)) this.fired(v, v.act, i, false); } s.act = v.act; s.actT = v.actT; }
      s.v = v; const d = DEFS[v.kind], near = Math.abs(v.x - this.cx) < 30 && Math.abs(v.y - this.cy) < 28; s.r.obj.visible = near; if (!near) { s.r.fresh = true; continue; } s.r.update(v, dt, now);
      const g = d.glow, big = d.r * 2; this.gfx.light(v.x, v.y, 2.6 + big * 1.5, g, .3 + d.tier * .09 + (v.fl & 4 ? .8 : 0) + (v.act === 5 ? v.actT * .8 : 0) - (v.fl & F_NAP ? .22 : 0), 0); this.gfx.light(v.x, v.y, d.r * 1.9 + .3, 0, 0, d.fly ? .4 : .75);
      if (v.fl & F_STUN && Math.random() < dt * 14) drawFx.spark(v.x + (Math.random() - .5), drawFx.h(v.x, v.y) + 1.6 + d.r, v.y + (Math.random() - .5), 0, .6, 0, 0xffee88, .5, .12, 0); if (v.fl & 256 && Math.random() < dt * 9) drawFx.spark(v.x + (Math.random() - .5) * d.r * 2, drawFx.h(v.x, v.y) + .6, v.y + (Math.random() - .5) * d.r * 2, 0, 1.4, 0, 0x3dffb0, .7, .13, -1);
      if (v.fl & 4 && Math.random() < dt * 40) drawFx.spark(v.x + (Math.random() - .5) * d.r * 2, drawFx.h(v.x, v.y) + .3 + Math.random() * 1.6, v.y + (Math.random() - .5) * d.r * 2, 0, 3, 0, 0xff4422, .5, .18, -2);
      if (v.act === 5) for (let i = 0; i < 2; i++) { const a = Math.random() * 6.28, R = 2.6 - v.actT * .7; drawFx.spark(v.x + Math.cos(a) * R, drawFx.h(v.x, v.y) + Math.random() * 2.4, v.y + Math.sin(a) * R, -Math.cos(a) * 5, 1, -Math.sin(a) * 5, g, .4, .16, 0, 2); }
      const A = v.act ? this.actOf(v, v.act) : null; if (A?.name === 'Beam' && v.actT >= A.wind && v.actT < A.wind + A.act + .02) this.drawBeam(c, v, g);
      if (v.kind === K.sloth && v.ex > 100 && Math.random() < dt * 12) drawFx.spark(v.x + (Math.random() - .5) * 2, drawFx.h(v.x, v.y) + 1.4, v.y + (Math.random() - .5) * 2, 0, 2, 0, 0xffa040, .6, .14, -1);
      if (v.me) { const sp = Math.hypot(v.vx, v.vy); this.stepD += sp * dt; if (this.stepD > (d.tier > 2 ? 2 : 1.5) && !d.fly) { this.stepD = 0; const w = inWater(this.map, v.x, v.y); this.audio.play(w ? [['n', 'bandpass', 1400, 500, 2, .08, .16]] : SFX.step, v.x, v.y, .5 + d.mass * .22, 1.3 - Math.min(.7, d.mass * .13)); if (w) drawFx.burst(v.x, v.y, 4, 0x4fc8e0, 1.6, { h: .1, up: 2, size: .08, life: .3, k: .8 }); else if (d.mass > 2) drawFx.burst(v.x, v.y, 3, 0x8a86a0, 1.2, { h: .1, up: .8, size: .16, life: .4, k: .25, g: 1 }); } }
      if (v.me && v.kind === K.greed && c.me?.carry) { const it = c.items.find(i => i.id === c.me!.carry); if (it) { const h = drawFx.h(v.x, v.y); drawFx.beam(v.x, h + .8, v.y, it.x, h + .3, it.y, 0xa8842c, .22); } }
    }
    for (const [id, s] of this.rigs) if (s.seen !== now) { s.r.dispose(); this.rigs.delete(id); }
    if (me?.mark) { const m = this.rigs.get(me.mark); if (m && Math.floor(now * 6) !== Math.floor((now - dt) * 6)) drawFx.decal(7, m.v.x, m.v.y, DEFS[m.v.kind].r + .9, 0xff5470, .2, 0, [0, 0, 1, 0], .9); }
    if (me && c.me && this.showLanding && getAct(c.me, 2)?.name === 'Blink' && c.me.cd2 <= 0 && Math.floor(now * 20) !== Math.floor((now - dt) * 20)) { const a = Math.atan2(this.ctl.aim.y - c.me.y, this.ctl.aim.x - c.me.x), p = c.w.blinkSpot(c.me, a, Math.min(7.5, Math.hypot(this.ctl.aim.x - c.me.x, this.ctl.aim.y - c.me.y))); drawFx.decal(7, p.x, p.y, .7, 0x5cf0ff, .07, 0, [0, 0, 1, 0], .5); }
    if (me && c.me && me.act > 0 && me.act < 4) { const A = this.actOf(me, me.act); if (A?.name === 'Execute' && me.actT < A.wind && Math.floor(now * 30) !== Math.floor((now - dt) * 30)) drawFx.decal(5, me.x + Math.cos(me.actA) * 5, me.y + Math.sin(me.actA) * 5, 1, 0xb48cff, .12, me.actA, [0, .8, 1, 0], .5, .2, 5); }
  }
  actOf(v: { kind: number; ex: number; me?: boolean }, slot: number): Act | undefined { if (v.me && this.client?.me) return getAct(this.client.me, slot); return getAct({ kind: v.kind, stA: v.ex, stB: v.ex, poss: 0 } as unknown as Ent, slot); }
  private drawBeam(c: Client, v: View, g: number) {
    const e = { x: v.x, y: v.y, actA: v.actA } as Ent; let L = c.w.beamLen(e, 14); const q = Math.cos(v.actA), s = Math.sin(v.actA); for (const t of this.rigs.values()) { if (t.v.id === v.id || t.v.team === v.team && v.team >= 0) continue; const dx = t.v.x - v.x, dy = t.v.y - v.y, u = dx * q + dy * s, w = Math.abs(-dx * s + dy * q); if (u > 0 && u < L && w < .55 + DEFS[t.v.kind].r) L = u; }
    const x = v.x + q * L, y = v.y + s * L, h = heightAt(this.map, v.x, v.y) + 1.75, h1 = heightAt(this.map, x, y) + .9; this.fx!.beam(v.x + q * 1.3, h, v.y + s * 1.3, x, h1, y, g, 1); this.fx!.spark(x, h1, y, (Math.random() - .5) * 9, Math.random() * 5, (Math.random() - .5) * 9, g, .3, .16, 9, 2.4); for (let i = 1; i < 4; i++) this.gfx.light(v.x + q * L * i / 3, v.y + s * L * i / 3, 5, g, .9 + Math.random() * .4); this.beamOn = Math.max(this.beamOn, 1 / (1 + Math.hypot(v.x - this.audio.lx, v.y - this.audio.ly) / 12)); if (v.me) this.shake = Math.max(this.shake, .22);
  }

  // ---------- feel ----------
  private kickCam(a: number, k: number) { this.shx += Math.cos(a) * k; this.shy += Math.sin(a) * k; }
  buzz(ms: number) { if (this.reduce.buzz && this.ctl.touch && ms > 0) try { navigator.vibrate?.(ms); } catch { /* unsupported */ } }
  private snd(v: { kind: number; ex: number; me?: boolean }, slot: number, fire: boolean): Snd { let k = v.kind; if (k === K.envy && slot > 1) { const s = this.client?.me && v.me ? (slot === 2 ? this.client.me.stA : this.client.me.stB) : v.ex; const o = FEEL[s]; return [...(fire ? o.abilFire : o.abil), ...(fire ? FEEL[k].abilFire : FEEL[k].abil)]; } const f = FEEL[k]; return slot === 1 ? (fire ? [] : f.swing) : slot === 2 ? (fire ? f.abilFire : f.abil) : fire ? [] : f.space; }
  /** Runs on the very frame of the press for you, and when seen for others. */
  started(v: View, slot: number, me: boolean) {
    const f = FEEL[v.kind], r = this.rigs.get(v.id)?.r, x = v.x, y = v.y; if (slot === 5) { this.audio.play(SFX.evolve0, x, y, .9); return; } if (slot === 4) return; this.audio.play(this.snd(v, slot, false), x, y, me ? .85 : .7);
    if (r) { r.sqV += slot === 1 ? 1.6 : 3; } if (!me) return; const A = this.actOf(v, slot); if (slot > 1) this.buzz(6); if (A?.dash && this.client?.me) { this.kickCam(this.client.me.dashA + Math.PI, .16); if (A.wind === 0) this.fx!.burst(x, y, 9, DEFS[v.kind].glow, 5, { a: this.client.me.dashA + Math.PI, w: 1.2, h: .4, up: 1.5, life: .35 }); } void f;
  }
  fired(v: View, slot: number, i: number, me: boolean) {
    const d = DEFS[v.kind], f = FEEL[v.kind], fx = this.fx!, A = this.actOf(v, slot); if (!A) return; const a = v.actA, x = v.x, y = v.y; this.audio.play(this.snd(v, slot, true), x, y, me ? .9 : .7); const reach = ((A.range ?? 2.4) + d.r) * 1.04;
    if (slot === 1 && !A.map) {
      if (A.arc && f.arc > 0 && A.name !== 'Slam') { const big = v.kind === K.sloth ? clamp(v.ex / 90, .35, 1.5) : 1, kind = f.style === 1 ? 5 : f.style === 3 ? 3 : f.style === 2 ? 4 : 2; if (kind === 5) fx.decal(5, x + Math.cos(a) * reach * .5, y + Math.sin(a) * reach * .5, .8 + f.arc, d.glow, .16, a, [0, .7, .6, 0], 1.3 * big, .75, reach * .55); else fx.decal(kind, x, y, reach, d.glow, .2 + f.stop / 800, a, [A.arc + .3, f.arc * .55, .6, i % 2 ? -1 : 1], (.75 + d.tier * .12) * big, .8); fx.flash(x + Math.cos(a) * reach * .6, y + Math.sin(a) * reach * .6, 3.4 + big, d.glow, .7 * big, .16); }
      if (me) { this.kickCam(a, f.kick * .5); if (i === 3) this.shake = Math.max(this.shake, .3); }
    } else { fx.flash(x, y, 6, d.glow, 1.1, .3); fx.burst(x, y, 8, d.glow, 4, { life: .4 }); if (me && A.dash && A.wind > 0) { this.shake = Math.max(this.shake, .34); fx.burst(x, y, 16, d.glow, 9, { a: a + Math.PI, w: .9, h: .8, life: .35 }); } }
  }
  private event(e: Ev) {
    const c = this.client!, fx = this.fx!, A = this.audio, mine = e.s !== undefined && e.s === c.me?.id, isMe = e.t !== undefined && e.t === c.me?.id, d2 = Math.hypot(e.x - this.audio.lx, e.y - this.audio.ly);
    if (e.d === 'far') { this.far(e); return; }
    switch (e.k) {
      case 'start': if (mine && this.meView) this.started({ ...this.meView, act: e.n!, actA: c.me!.actA }, e.n!, true); break;
      case 'fire': if (mine && this.meView) this.fired({ ...this.meView, x: e.x, y: e.y, actA: c.me!.actA }, e.n!, e.c ?? 0, true); break;
      case 'deny': if (mine) { A.play(SFX.deny, e.x, e.y, .9); const r = this.rigs.get(e.s!)?.r; if (r) { r.kx = Math.random() * 6; r.kick = .1; } this.buzz(4); } break;
      case 'hit': {
        const pred = e.to === -1, r = this.rigs.get(e.t!)?.r, src = e.s !== undefined ? this.rigs.get(e.s) : undefined, k = src?.v.kind ?? (mine ? c.me!.kind : -1), F = k >= 0 ? FEEL[k] : null, heavy = clamp((e.r ?? .1) * 1.6, .1, 1), g = k >= 0 ? DEFS[k].glow : 0xffffff, td = DEFS[r?.kind ?? 0];
        if (!mine || pred || e.c) { // impact: at once for your own hits, on arrival for everyone else's
          if (!e.c || Math.random() < .35) { fx.burst(e.x, e.y, (F?.sparks ?? 6) * (e.c ? .4 : 1), g, 6 + heavy * 6, { a: e.a, w: 1.5, h: .9, life: .34, size: .15 }); fx.burst(e.x, e.y, e.c ? 1 : 5, td.glow, 4, { h: .9, up: 4, life: .5, size: .12 }); }
          if (!e.c) { fx.decal(6, e.x, e.y, .9 + heavy * 1.6, g, .16, e.a ?? 0, [0, 0, .5, 0], 1.4, .95); fx.flash(e.x, e.y, 4 + heavy * 4, g, 1.1 + heavy, .15); r?.struck(e.a ?? 0, heavy); if (F) A.play(F.hit, e.x, e.y, mine ? 1 : .75, 1.12 - heavy * .24, false, 'h' + (e.s ?? 0)); if (F && r) r.freeze = F.stop / 1000 * (.7 + heavy * .6); if (mine) { const m = this.rigs.get(e.s!)?.r; if (m && F) m.freeze = F.stop / 1300; this.kickCam(e.a ?? 0, (F?.kick ?? .1) + heavy * .12); this.shake = Math.max(this.shake, (F?.shake ?? .1) + heavy * .25); this.buzz(F?.buzz ?? 10); } } else if (r) r.flash = Math.max(r.flash, .35);
        }
        if (isMe && !pred) { this.gfx.hurt = Math.min(1, this.gfx.hurt + .35 + heavy) * this.reduce.flash; this.shake = Math.max(this.shake, .22 + heavy * .4); A.play(SFX.hurt, e.x, e.y, .5 + heavy * .5); this.buzz(20 + heavy * 40); }
        if (!pred && (mine || isMe || e.s === undefined) && e.n) this.num(e.x, e.y, (e.b === 2 ? '◐ ' : e.b === 1 ? '◭ ' : '') + e.n, isMe ? '#ff7a7a' : e.b ? '#ffc861' : heavy > .3 ? '#ffe28a' : '#ffffff', (e.c ? .7 : .95) + heavy * .8, e.t! + (e.c ? 9e5 : 0)); break;
      }
      case 'dot': if (isMe) this.gfx.hurt = Math.max(this.gfx.hurt, .16 * this.reduce.flash); break;
      case 'dodge': A.play(SFX.dodge, e.x, e.y, .8); if (e.to !== -1 && (mine || isMe)) this.num(e.x, e.y, isMe ? 'dodged' : 'miss', '#9fd8ff', .75); break;
      case 'blink': case 'blink2': { const g = this.meView && mine ? DEFS[c.me!.kind].glow : 0x5cf0ff; fx.decal(0, e.x, e.y, e.k === 'blink' ? 1.3 : 2, g, .28); fx.burst(e.x, e.y, 16, g, e.k === 'blink' ? 3 : 7, { life: .4, up: 4 }); fx.flash(e.x, e.y, 6, g, 1.6, .25); const r = this.rigs.get(e.s ?? -1)?.r; if (r && e.k === 'blink2') { r.fresh = true; r.sqV += 7; r.flash = .7; } if (mine) this.shake = Math.max(this.shake, .16); break; }
      case 'ring': fx.decal(0, e.x, e.y, e.r ?? 3, e.c ?? 0xffffff, .5); fx.flash(e.x, e.y, (e.r ?? 3) * 1.4, e.c ?? 0xffffff, .9, .35); break;
      case 'tele': fx.decal(1, e.x, e.y, e.r ?? 3, e.c ?? 0xff4444, e.n ?? 1, 0, [0, 0, .9, 0], 1); break;
      case 'quake': fx.decal(0, e.x, e.y, (e.r ?? 2) * 1.5, 0xffb070, .45); fx.burst(e.x, e.y, 22, 0x9a8f86, 6, { h: .2, up: 7, life: .7, size: .22, k: .5 }); this.shake = Math.max(this.shake, clamp(.8 - d2 / 32, 0, .6)); A.play(SFX.quake, e.x, e.y, .8); this.buzz(d2 < 8 ? 30 : 0); break;
      case 'nuke': fx.decal(0, e.x, e.y, (e.r ?? 5) * 1.5, 0xd8ff7a, .9, 0, [1, .4, 1, 1], 2); fx.decal(6, e.x, e.y, (e.r ?? 5) * 1.2, 0xb6ff3d, .6, 0, [0, 0, 1, 0], 2.4); fx.burst(e.x, e.y, 70, 0xc8ff5a, 14, { up: 10, life: .9, size: .24 }); fx.flash(e.x, e.y, 16, 0xb6ff3d, 4, .9); this.shake = Math.max(this.shake, clamp(1.1 - d2 / 45, 0, .95)); if (d2 < 24) this.gfx.flash = .9 * this.reduce.flash; if (!mine) A.play(SFX.nuke, e.x, e.y, 1.2); break;
      case 'die': { const d = DEFS[e.n ?? 0]; fx.burst(e.x, e.y, 14 + d.tier * 9, d.glow, 5 + d.tier * 1.6, { up: 6, life: .8, size: .18 }); fx.decal(0, e.x, e.y, 1.6 + d.tier, d.glow, .5); fx.flash(e.x, e.y, 6 + d.tier * 2, d.glow, 1.6, .5); A.play(d.tier > 1 ? SFX.die : SFX.dieS, e.x, e.y, .8, 1.3 - d.tier * .14); if (isMe) { this.gfx.hurt = 1; this.shake = .8; this.buzz(140); } else if (mine || d2 < 6) this.shake = Math.max(this.shake, .14 + d.tier * .1); break; }
      case 'fade': fx.burst(e.x, e.y, 9, 0x8dffcf, 2, { up: 1 }); break;
      case 'chomp': { const f = e.n === I_FRUIT; fx.burst(e.x, e.y, 8, f ? plantGlow(e.c ?? 0) : 0xff6a5a, 3, { h: .4, up: 4, life: .4, size: .12 }); A.play(f ? SFX.fruit : SFX.chomp, e.x, e.y, mine ? .9 : .5); const r = this.rigs.get(e.s ?? -1)?.r; if (r) { r.sqV -= 4; } if (mine) this.buzz(9); break; }
      case 'food': A.play(SFX.food, e.x, e.y, .8, (e.r === 3 ? 1.25 : e.r === 2 ? 1.1 : .9) + this.combo++ % 5 * .06); this.num(e.x, e.y, '+' + e.n + (e.r! > 1 ? ' ×' + e.r : ''), ESS_COLOR[e.c ?? 0], .6 + .17 * (e.r ?? 1)); for (let i = 0; i < 6; i++) { const a = Math.random() * 6.3; fx.spark(e.x + Math.cos(a) * 1.2, fx.h(e.x, e.y) + .3, e.y + Math.sin(a) * 1.2, -Math.cos(a) * 3, 3, -Math.sin(a) * 3, parseInt(ESS_COLOR[e.c ?? 0].slice(1), 16), .4, .14, 0); } break;
      case 'evolve': { const g = DEFS[e.n ?? 0].glow; fx.decal(0, e.x, e.y, 7, g, .9, 0, [1, .4, .6, 1], 2); fx.burst(e.x, e.y, 60, g, 9, { up: 9, life: 1, size: .2 }); fx.flash(e.x, e.y, 14, g, 3, .9); A.play(SFX.evolve, e.x, e.y, 1); if (mine) { this.gfx.flash = .7 * this.reduce.flash; this.shake = .55; this.buzz(80); } break; }
      case 'frenzy': fx.burst(e.x, e.y, 34, 0xff3b20, 7, { up: 6, life: .7, size: .2 }); fx.decal(0, e.x, e.y, 4, 0xff3b20, .5, 0, [1, .4, .4, 1], 1.8); fx.flash(e.x, e.y, 9, 0xff3020, 2.2, .5); if (mine) { this.shake = .5; this.buzz(50); } else A.play(FEEL[K.crimson].abilFire, e.x, e.y, .8); break;
      case 'scalp': fx.burst(e.x, e.y, 20, 0xffb347, 4, { up: 5, life: .7 }); break;
      case 'scalped': A.play(SFX.scalped, e.x, e.y, .9); this.num(e.x, e.y, ['+damage', '+health', '+speed', '+haste'][e.n ?? 0], ESS_COLOR[e.n ?? 0], 1); break;
      case 'plant': fx.burst(e.x, e.y, 14, 0xffc845, 3, { up: 4, life: .6 }); fx.decal(0, e.x, e.y, 2.4, 0xffc845, .5); break;
      case 'hook': case 'drop': fx.burst(e.x, e.y, 8, 0xffd257, 3, { h: .3 }); break;
      case 'snap': fx.burst(e.x, e.y, 24, 0xffd257, 6, { h: .3, up: 5 }); fx.decal(6, e.x, e.y, 2, 0xffd257, .3); A.play(SFX.snap, e.x, e.y, 1); break;
      case 'mark': fx.decal(7, e.x, e.y, 2.2, 0xff5470, .4, 0, [0, 0, 1, 0], 1.6); break;
      case 'steal': A.play(SFX.steal, e.x, e.y, .8); this.num(e.x, e.y, 'stole ' + (getAct({ kind: K.envy, stA: e.n } as Ent, 2)?.name ?? ''), '#7dff6a', .9); break;
      case 'seal': A.play(SFX.seal, e.x, e.y, .9); fx.burst(e.x, e.y, 14, 0x5dffb0, 3); break;
      case 'lock': A.play(SFX.lock, e.x, e.y, .8); if (isMe) { this.num(e.x, e.y, 'LOCKED ON', '#ff3b3b', 1.1); this.shake = Math.max(this.shake, .2); } break;
      case 'alarm': A.play(SFX.alarm, e.x, e.y, .8); fx.decal(0, e.x, e.y, 5, 0xffe066, .5); break;
      case 'bolt': A.play(SFX.bolt, e.x, e.y, .6); fx.burst(e.x, e.y, 6, 0xb8ffd8, 3, { h: .2 }); break;
      case 'danger': this.pings.push({ a: 0, x: e.x, y: e.y, t: 0, d: 1.4, c: '#ff5a6e', kind: 'danger' }); A.play(SFX.danger, this.audio.lx, this.audio.ly, .5); break;
      case 'sense': this.pings.push({ a: 0, x: e.x, y: e.y, t: 0, d: 1.1, c: '#c9a0ff', kind: 'blood' }); A.play(SFX.sense, this.audio.lx, this.audio.ly, .35); break;
      case 'possess': fx.burst(e.x, e.y, 26, 0xfff0c2, 6, { up: 6 }); fx.flash(e.x, e.y, 9, 0xfff0c2, 2, .4); this.gfx.flash = .4 * this.reduce.flash; break;
      case 'track': fx.track(e.x, e.y, e.a ?? 0, e.r ?? 0, e.t ?? 1, DEFS[e.n ?? 0].glow); break;
      case 'rare': A.play(SFX.rare, this.audio.lx, this.audio.ly, .7); break;
      case 'finale': A.play(SFX.finale, this.audio.lx, this.audio.ly, 1); this.shake = .8; this.gfx.flash = .5 * this.reduce.flash; break;
    }
    this.onEvent(e);
  }
  /** Something loud, somewhere out of sight. */
  private far(e: Ev) {
    const A = this.audio, n = e.k === 'die' ? SFX.die : e.k === 'evolve' ? SFX.evolve : e.k === 'nuke' ? SFX.nuke : e.k === 'quake' ? SFX.quake : e.k === 'snap' ? SFX.snap : e.k === 'alarm' ? SFX.alarm : e.k === 'start' && e.a !== undefined ? (e.n === 5 ? SFX.evolve0 : e.n === 1 ? FEEL[e.a].swing : FEEL[e.a].abil) : e.k === 'frenzy' ? FEEL[K.crimson].abilFire : null; if (e.k === 'tele') { this.fx!.decal(1, e.x, e.y, e.r ?? 3, e.c ?? 0xff4444, e.n ?? 1, 0, [0, 0, .9, 0], 1); return; }
    if (!n) return; A.play(n, e.x, e.y, 1, 1, true, 'far' + e.k); if (e.n === 1 && this.pings.some(p => p.kind === e.k && p.t < 1.2 && Math.hypot(p.x - e.x, p.y - e.y) < 9)) return; this.pings.push({ a: 0, x: e.x, y: e.y, t: 0, d: 1.8, c: e.a !== undefined ? col(DEFS[e.a].glow) : '#ffb09a', kind: e.k });
  }
  num(x: number, y: number, s: string, c: string, z = 1, key = 0) { void key; if (this.nums.length > 40) this.nums.shift(); this.nums.push({ x: x + (Math.random() - .5) * .6, y, h: 1.9, t: 0, s, c, z, vx: (Math.random() - .5) * 1.4 }); }
  /** World to screen, in CSS pixels. */
  project(x: number, y: number, h: number) { P.set(x, heightAt(this.map, x, y) + h, y).project(this.gfx.cam); return { x: (P.x * .5 + .5) * innerWidth, y: (.5 - P.y * .5) * innerHeight, ok: P.z < 1 }; }

  // ---------- items ----------
  private drawItems(c: Client, dt: number) {
    const live = new Set<number>(), eater = c.me && !DEFS[c.me.kind].neutral ? c.me : null; for (const i of c.items) {
      if (Math.abs(i.x - this.cx) > 30 || Math.abs(i.y - this.cy) > 28 || (i.t === I_FRUIT && i.n < 1)) continue; live.add(i.id); const st = i.t === I_CORPSE ? (i.age < FRESH ? 0 : i.age < 58 ? 1 : 2) : 0, plant = i.t === I_FRUIT, k = i.t + '.' + st + '.' + (plant ? i.kind : 0); let o = this.items.get(i.id); if (o && o.k !== k) { this.dropItem(o.o); o = undefined; }
      if (!o) { const g = new T.Group(), D = DEFS[i.kind], m = i.t === I_CORPSE ? creatureMat(st === 2 ? 0xb8b0a0 : st === 1 ? 0x3a3034 : D.color, st === 0 ? D.glow : st === 1 ? 0xb070d8 : 0x000000) : creatureMat([0, 0, PLANT[i.kind]?.[0] ?? 0, 0x3f2c56, 0x3a3040, 0x402050][i.t], [0, 0, plantGlow(i.kind), 0xffd257, 0xffd257, 0xff7af0][i.t]); g.add(new T.Mesh(plant ? plantGeo(i.kind) : itemGeo(i.t, st), m)); const z = i.t === I_CORPSE ? clamp(D.r * 1.35, .5, 2) : 1; g.scale.setScalar(z); g.rotation.y = i.id * 2.4; this.itemG.add(g); o = { o: g, k, m }; this.items.set(i.id, o); }
      const h = heightAt(this.map, i.x, i.y), p = o.o.position; p.x += (i.x - p.x) * (p.x === 0 && p.z === 0 ? 1 : Math.min(1, dt * 16)); p.z += (i.y - p.z) * (Math.abs(i.y - p.z) > 6 ? 1 : Math.min(1, dt * 16)); if (Math.abs(i.x - p.x) > 6) p.x = i.x; p.y = h + (i.t === I_MUTAGEN ? .9 + Math.sin(this.t * 2) * .15 : 0); if (i.t === I_MUTAGEN) o.o.rotation.set(this.t, this.t * 1.3, 0);
      // What you like shines and swells; what you don't is left dim.
      const mul = eater ? dietMul(eater, foodOf(i, i.age)) : 2, food = plant || i.t === I_CORPSE, beat = mul === 3 ? .5 + .5 * Math.sin(this.t * 4 + i.x) : 0; if (food && o.m) o.m.uniforms.uP.value = [0, .12, .55, .85 + beat * .4][mul];
      const s = o.o.children[0]; if (i.t === I_CORPSE) s.scale.setScalar(.7 + .3 * clamp(i.n / Math.max(10, DEFS[i.kind].nut), 0, 1)); if (plant) { s.scale.setScalar((i.kind === LEAF ? .55 + .15 * Math.min(4, i.n) : 1) * (1 + beat * .07)); if (mul > 1) this.gfx.light(i.x, i.y, mul === 3 ? 3.4 : 2.5, plantGlow(i.kind), mul === 3 ? .6 + beat * .25 : .35); } else if (i.t === I_MUTAGEN) { this.gfx.light(i.x, i.y, 6, 0xff60e0, 1.2); if (Math.random() < dt * 20) this.fx!.spark(i.x, h + 1, i.y, (Math.random() - .5) * 3, 1, (Math.random() - .5) * 3, 0xff7af0, .8, .14, -1); } else if (i.t === I_CORPSE) { if (mul > 1) this.gfx.light(i.x, i.y, mul === 3 ? 3.8 : 2.8, st ? 0xb070d8 : DEFS[i.kind].glow, mul === 3 ? .6 + beat * .25 : .35); } else if (i.t === I_NEST) this.gfx.light(i.x, i.y, 5, 0xffc040, .5);
    }
    for (const [id, o] of this.items) if (!live.has(id)) { this.dropItem(o.o); o.m?.dispose(); this.items.delete(id); }
  }

  // ---------- fog ----------
  private vision(c: Client) {
    const V = this.gfx.visTarget, B = this.map.block; V.fill(0); const lit = (x: number, y: number, v: number) => { const k = cell(x, y); if (V[k] < v) V[k] = v; };
    if (!c.me) { const p = this.spectate ?? this.lastPos, R = c.snap?.out ? 34 : 13; for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const d = Math.hypot(i, j); if (d < R) lit(p.x + i, p.y + j, 255 * clamp((R - d) / 4, 0, 1) * (c.snap?.out ? 1 : .55)); } return; }
    for (const e of c.w.eyes(c.pid)) {
      const R = e.r; if (!e.l) { for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const d = Math.hypot(i, j); if (d < R) lit(e.x + i, e.y + j, 255 * clamp((R - d) / 3, 0, 1)); } continue; }
      const n = Math.ceil(R * 9), bush = B[cell(e.x, e.y)] === 2; for (let a = 0; a < n; a++) { const q = a / n * 6.2832, dx = Math.cos(q), dy = Math.sin(q); for (let d = 0; d < R; d += .65) { const x = e.x + dx * d, y = e.y + dy * d, b = B[cell(x, y)]; lit(x, y, 255 * clamp((R - d) / 3.5, 0, 1)); if ((b === 1 && d > .9) || (b === 2 && d > (bush ? 3.4 : 2.6))) { lit(x + dx, y + dy, 190); break; } } }
    }
    if (c.w.claims && c.w.claimPid === c.pid) for (let k = 0; k < V.length; k++) if (c.w.claims[((k / GN | 0) >> 2) * 40 + ((k % GN) >> 2)]) V[k] = 255;
  }
}
const P = new T.Vector3();
/** Body and glow colour of each plant. */
const PLANT = [[0x2a5a3a, 0x6dffa0], [0x1f6a3c, 0x7dff6a], [0x4a5a2a, 0xc8ff7a], [0x2a4a78, 0x5cc8ff], [0x4a2f5c, 0xd28bff]];
const plantGlow = (f: number) => PLANT[f]?.[1] ?? 0x5dff9b;
/** Each plant has its own outline, so it can be told apart without its colour. */
function plantGeo(f: number) {
  const S = Math.sin, C = Math.cos;
  if (f === LEAF) return merge(Array.from({ length: 9 }, (_, i) => { const a = i * 2.4, r = .2 + (i % 3) * .17; return bake(blade(.62, .34, .1, .03, 1), .12, C(a) * r, .2 + (i % 3) * .16, S(a) * r, 1, 1, 1, 0, -a, .75); }));
  if (f === REED) return merge(Array.from({ length: 6 }, (_, i) => { const a = i * 2.1, r = .1 + i * .06, x = C(a) * r, z = S(a) * r, h = 1 + (i % 3) * .28; return merge([rod(x, 0, z, x * 1.4, h, z * 1.4, .03, .02, .1, 5), ball(x * 1.45, h + .1, z * 1.45, .07, .2, .07, 1.5, 6, 5)]); }));
  if (f === LICHEN) return merge(Array.from({ length: 8 }, (_, i) => { const a = i * 2.4, r = i * .1; return merge([bake(new T.CylinderGeometry(.24 - i * .012, .15, .06, 7), .25, C(a) * r, .06 + (i % 3) * .07, S(a) * r), bake(new T.TorusGeometry(.22 - i * .012, .03, 4, 9).rotateX(1.57), 1.8, C(a) * r, .1 + (i % 3) * .07, S(a) * r)]); }));
  if (f === FUNGUS) return merge([[0, 0, .62, .34], [.42, .2, .36, .2], [-.34, .3, .42, .22], [.05, -.42, .28, .17]].map(([x, z, h, r]) => merge([rod(x, 0, z, x, h, z, r * .4, r * .28, .1, 6), bake(new T.SphereGeometry(r, 10, 5, 0, 6.283, 0, 1.6), .3, x, h - .03, z, 1, .75, 1), bake(new T.TorusGeometry(r * .96, .03, 4, 12).rotateX(1.57), 2, x, h - .02, z)])));
  return itemGeo(I_FRUIT, 0);
}
function itemGeo(t: number, st: number) {
  if (t === I_FRUIT) return merge([ball(.32, .62, .1, .19, .2, .19, 1.5, 8, 6), ball(-.26, .78, .22, .16, .17, .16, 1.5, 8, 6), ball(-.02, .55, -.34, .18, .19, .18, 1.5, 8, 6), ball(.1, .95, 0, .13, .14, .13, 1.7, 7, 5)]);
  if (t === I_SNARE) return merge([bake(new T.TorusGeometry(.75, .035, 4, 18).rotateX(1.57), 1, 0, .06, 0), ...[0, 1, 2, 3, 4, 5, 6].map(i => bake(blade(.42, .1, .1, .02, .5), 0, Math.cos(i * .9) * .7, .06, Math.sin(i * .9) * .7, 1, 1, 1, 0, -i * .9 + 3.14, .7))]);
  if (t === I_NEST) return merge([bake(new T.TorusGeometry(1.7, .26, 5, 16).rotateX(1.57), 0, 0, .08, 0), ...Array.from({ length: 11 }, (_, i) => rod(Math.cos(i * .57) * 1.3, .1, Math.sin(i * .57) * 1.3, Math.cos(i * .57 + .5) * 2.2, .4 + (i % 3) * .15, Math.sin(i * .57 + .5) * 2.2, .07, .02)), gem(.5, .15, .3, .12, .4, 1.4, 1), gem(-.4, .15, -.5, .1, .35, 1.4, -1)]);
  if (t === I_MUTAGEN) return merge([gem(0, 0, 0, .22, .9, 2), bake(new T.TorusGeometry(.5, .04, 5, 18), 1.8), bake(new T.TorusGeometry(.5, .04, 5, 18).rotateY(1.57), 1.8)]);
  if (st === 2) return merge([rod(-.7, .12, 0, .5, .16, 0, .06, .05), ...[-.4, -.15, .1, .32].flatMap(x => [rod(x, .14, 0, x + .05, .44, .3, .035, .02), rod(x, .14, 0, x + .05, .44, -.3, .035, .02)]), ball(.72, .18, .05, .2, .16, .16, 0, 7, 5)]);
  return merge([ball(0, .2, 0, .72, .26, .46, .04, 9, 6), ball(.6, .16, .16, .26, .2, .22, .05, 7, 5), rod(-.3, .15, .3, -.7, .05, .75, .09, .03), rod(.2, .15, .35, .4, .05, .85, .09, .03), rod(.1, .15, -.35, .35, .05, -.8, .09, .03), rod(-.4, .2, -.1, -1, .08, -.3, .1, .02), ball(-.1, .34, .05, .2, .08, .16, st ? .8 : 1.4, 6, 4)]);
}
export { ATK, DT, F_SEAL, F_BRACE };
