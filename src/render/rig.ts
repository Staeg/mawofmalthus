import * as T from 'three';
import { COMMON, U } from './gfx';
import { merge } from './geo';
import { DEFS } from '../sim/defs';
import { getAct, Ent } from '../sim/actor';
import { MapData, heightAt } from '../sim/map';
import { clamp, wrap } from '../sim/core';
import type { View } from '../client/client';
import { F_BOOST, F_BRACE, F_CLOAK, F_GRIT, F_INV, F_MINI, F_NAP, F_POISON, F_PUPPET, F_SEAL, F_STUN } from '../host/codec';

const boneGeo = (() => { const p = [[0, -.06], [.7, -.04], [1, .04], [.93, .5], [.8, .96], [.55, 1.04], [0, 1.06]].map(a => new T.Vector2(a[0], a[1])); const g = new T.LatheGeometry(p, 7); g.deleteAttribute('uv'); return g; })();
export function creatureMat(col: number, glow: number) {
  return new T.ShaderMaterial({ uniforms: { ...U, uC: { value: new T.Color(col) }, uG: { value: new T.Color(glow) }, uF: { value: 0 }, uP: { value: 1 }, uA: { value: 1 }, uWob: { value: 0 }, uTint: { value: new T.Vector4(0, 0, 0, 0) }, uDis: { value: 0 } },
    vertexShader: `attribute float aE;uniform float uTime,uWob;varying vec3 vN,vW,vO;varying float vE;
      void main(){vec3 p=position;if(uWob>0.){float a=sin(p.x*4.+uTime*5.)+sin(p.y*5.-uTime*4.)+sin(p.z*4.5+uTime*3.3);p+=normal*a*.05*uWob;}
      #ifdef USE_INSTANCING
      vec4 w=modelMatrix*instanceMatrix*vec4(p,1.);vec3 q=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));vN=mat3(modelMatrix)*mat3(instanceMatrix)*(normal/(q*q));vE=aE;vO=p*q*2.;
      #else
      vec4 w=modelMatrix*vec4(p,1.);vN=mat3(modelMatrix)*normal;vE=aE;vO=p;
      #endif
      vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader: COMMON + `uniform vec3 uC,uG;uniform float uF,uP,uA,uDis;uniform vec4 uTint;varying vec3 vN,vW,vO;varying float vE;void main(){
      if(uA<.99&&hash(floor(gl_FragCoord.xy)+floor(uTime*9.))>uA)discard;if(uDis>0.&&vnoise(vO.xy*5.+vO.z*4.)<uDis)discard;
      vec3 n=normalize(vN),V=normalize(cameraPosition-vW);float f=1.-max(dot(n,V),0.),rim=pow(f,2.6);
      float s=sin(vO.x*5.+sin(vO.y*4.)*1.6)+sin(vO.y*6.+sin(vO.z*5.)*1.4),rune=smoothstep(.13,.02,abs(s))*smoothstep(-.2,.6,sin(vO.z*3.+vO.x*2.-uTime*2.2));
      vec3 e=uG*(vE*1.4+rim*.42+rune*.42*(1.-vE))*uP;vec3 c=shadeK(uC*(.6+.5*vnoise(vO.xz*6.+vO.y*4.))*(.72+.4*n.y),n,vW,e*.85,.3);
      c=mix(c,uTint.rgb*(.5+f),uTint.a);c=mix(c,vec3(1.6,1.5,1.4),uF);gl_FragColor=vec4(c,1.);}` });
}
const V0 = new T.Vector3(), V1 = new T.Vector3(), V2 = new T.Vector3(), Q = new T.Quaternion(), M = new T.Matrix4(), UP = new T.Vector3(0, 1, 0);
export interface Leg { h: T.Vector3; f: T.Vector3; r: number; k: number; w: T.Vector3; a: T.Vector3; b: T.Vector3; t: number; e: number; g: number; lift: number }
export interface Chain { at: T.Vector3; p: T.Vector3[]; o: T.Vector3[]; l: number; r0: number; r1: number; dir: T.Vector3; st: number; grav: number; e: number; goal: T.Vector3 | null; follow: boolean; e1: number }
/** The state of a creature this frame, ready for posing. */
export interface St { v: View; dt: number; t: number; sp: number; run: number; ph: number; sw: number; w: number; hit: number; slot: number; live: boolean; prog: number; turn: number }

export class Rig {
  obj = new T.Group(); body = new T.Group(); mat: T.ShaderMaterial; legs: Leg[] = []; chains: Chain[] = []; private bones: T.InstancedMesh | null = null; private be!: Float32Array; private nb = 0; maxB = 0;
  x = 0; y = 0; h = 0; face = 0; ph = 0; flash = 0; squash = 0; sqV = 0; kx = 0; ky = 0; kick = 0; lean = 0; roll = 0; pvx = 0; pvy = 0; fresh = true; size = 1; pose: (s: St) => void = () => { }; scaleBy = 1; private meshes: T.Mesh[] = []; hover = 0; freeze = 0; private fz: View | null = null; private seed = Math.random() * 9; born = 0; bodyY = 0; private ox = 0; private oy = 0;
  constructor(public kind: number, public map: MapData) { const d = DEFS[kind]; this.mat = creatureMat(d.color, d.glow); this.obj.add(this.body); this.body.rotation.order = 'YZX'; }
  mesh(g: T.BufferGeometry[], parent: T.Object3D = this.body) { const m = new T.Mesh(merge(g), this.mat); m.frustumCulled = false; parent.add(m); this.meshes.push(m); return m; }
  node(x = 0, y = 0, z = 0, parent: T.Object3D = this.body) { const g = new T.Group(); g.position.set(x, y, z); parent.add(g); return g; }
  leg(hx: number, hy: number, hz: number, fx: number, fz: number, r = .09, k = .5, g = 0, e = .0, lift = .28) { this.legs.push({ h: new T.Vector3(hx, hy, hz), f: new T.Vector3(fx, 0, fz), r, k, w: new T.Vector3(), a: new T.Vector3(), b: new T.Vector3(), t: 1, e, g, lift }); this.maxB += 2; }
  legPairs(n: number, x0: number, x1: number, hy: number, hz: number, fz: number, r = .07, k = .7, spread = .5, e = 0) { for (let i = 0; i < n; i++) { const x = n > 1 ? x0 + (x1 - x0) * i / (n - 1) : x0; for (const s of [-1, 1]) this.leg(x, hy, hz * s, x + (x - (x0 + x1) / 2) * spread, fz * s, r, k, (i + (s > 0 ? 1 : 0)) % 2, e); } }
  chain(x: number, y: number, z: number, n: number, l: number, r0: number, r1: number, dx: number, dy: number, dz: number, st = .2, grav = 0, e = 0, e1 = e, follow = false): Chain { const c: Chain = { at: new T.Vector3(x, y, z), p: Array.from({ length: n + 1 }, () => new T.Vector3()), o: Array.from({ length: n + 1 }, () => new T.Vector3()), l, r0, r1, dir: new T.Vector3(dx, dy, dz).normalize(), st, grav, e, e1, goal: null, follow }; this.chains.push(c); this.maxB += n; return c; }
  bone(a: T.Vector3, b: T.Vector3, r: number, e = 0, r2 = r) {
    if (!this.bones) { const N = this.maxB + 40; const g = boneGeo.clone(); this.be = new Float32Array(N); g.setAttribute('aE', new T.InstancedBufferAttribute(this.be, 1).setUsage(T.DynamicDrawUsage)); this.bones = new T.InstancedMesh(g, this.mat, N); this.bones.frustumCulled = false; this.obj.add(this.bones); }
    if (this.nb >= this.be.length) return; V0.subVectors(b, a); const l = V0.length() || .001; Q.setFromUnitVectors(UP, V0.multiplyScalar(1 / l)); V1.set((r + r2) / 2, l, (r + r2) / 2); M.compose(a, Q, V1); this.bones.setMatrixAt(this.nb, M); this.be[this.nb++] = e;
  }
  /** Local body point to world. */
  L(x: number, y: number, z: number, o = new T.Vector3()) { return o.set(x, y, z).applyMatrix4(this.body.matrixWorld); }
  /** Two-segment limb bent toward `bend`, in body space. */
  limb(a: T.Vector3, b: T.Vector3, bend: T.Vector3, r: number, e = 0, r2 = r * .7) { const m = V2.addVectors(a, b).multiplyScalar(.5).add(bend).clone(); this.bone(a, m, r, e, r * .9); this.bone(m, b, r * .85, e, r2); return m; }
  arm(sx: number, sy: number, sz: number, hx: number, hy: number, hz: number, bx: number, by: number, bz: number, r: number, e = 0) { const a = this.L(sx, sy, sz), b = this.L(hx, hy, hz), c = new T.Vector3(bx, by, bz).applyQuaternion(this.body.quaternion).multiplyScalar(this.size); this.limb(a, b, c, r * this.size, e); return b; }

  update(v: View, dt: number, t: number) {
    const d = DEFS[v.kind], rx = v.x, ry = v.y; if (this.freeze > 0) { this.freeze -= dt; if (this.fz && v.me) v = { ...v, act: this.fz.act, actT: this.fz.actT }; else if (this.fz) v = { ...v, x: this.fz.x + (Math.random() - .5) * .09, y: this.fz.y + (Math.random() - .5) * .09, actT: this.fz.actT }; dt *= .12; if (this.fz && !v.me) { this.ox = this.fz.x - rx; this.oy = this.fz.y - ry; } }
    else { const k = Math.exp(-dt * 18); this.ox *= k; this.oy *= k; if (Math.hypot(this.ox, this.oy) > 2 || this.fresh) this.ox = this.oy = 0; if (this.ox || this.oy) v = { ...v, x: rx + this.ox, y: ry + this.oy }; this.fz = v; } // glide out of hit stop instead of jumping to catch up
    const x = v.x, y = v.y; let sp = Math.hypot(v.vx, v.vy); if (this.fresh || Math.hypot(x - this.x, y - this.y) > 4) { this.x = x; this.y = y; this.face = v.face; this.h = heightAt(this.map, x, y); this.resetLimbs = true; }
    const turn = wrap(v.face - this.face); this.face += turn * (1 - Math.exp(-dt * 26)); this.x = x; this.y = y; const gh = heightAt(this.map, x, y); this.h += (gh - this.h) * (1 - Math.exp(-dt * 22));
    const run = clamp(sp / Math.max(.5, d.speed), 0, 1.6); this.ph += dt * (2 + sp * 1.55); const s = this.anim(v, dt, t, sp, run, turn);
    // Springs for squash, recoil and lean
    this.sqV += (-this.squash * 210 - this.sqV * 15) * dt; this.squash = clamp(this.squash + this.sqV * dt, -.4, .5); this.kick *= Math.exp(-dt * 11);
    const c = Math.cos(this.face), q = Math.sin(this.face), ax = (v.vx - this.pvx), ay = (v.vy - this.pvy); this.pvx = v.vx; this.pvy = v.vy; const top = Math.max(.5, d.speed), fwd = (v.vx * c + v.vy * q) / top, side = (-v.vx * q + v.vy * c) / top; // rooted things have no speed, and 0/0 would make them vanish
    this.lean += (clamp(-fwd * .16 - (ax * c + ay * q) * .02, -.4, .4) - this.lean) * (1 - Math.exp(-dt * 11)); this.roll += (clamp(side * .16 + turn * .8, -.45, .45) - this.roll) * (1 - Math.exp(-dt * 10));
    const mini = v.fl & F_MINI ? .58 : 1, brace = v.fl & F_BRACE && v.kind !== 14 ? 1 : 0; this.size = this.scaleBy * mini * (v.act === 5 ? 1 + Math.sin(t * 30) * .05 + v.actT * .1 : 1) * Math.min(1, .4 + this.born * 3); this.born += dt;
    const b = this.body, sq = this.squash; b.position.set(x + Math.cos(this.kx) * this.kick, this.h + (this.hover ? this.hover + Math.sin(t * 2.1 + this.seed) * .14 : 0) * this.size, y + Math.sin(this.kx) * this.kick); b.rotation.set(this.roll, -this.face, this.lean); b.scale.set(this.size * (1 - sq * .45), this.size * (1 + sq), this.size * (1 - sq * .45)); void brace;
    this.nb = 0; b.updateMatrixWorld(true); this.pose(s); b.updateMatrixWorld(true); if (this.bodyY) { b.position.y += this.bodyY * this.size; b.updateMatrixWorld(true); }
    this.doLegs(v, dt, sp); this.doChains(dt); this.resetLimbs = false; this.fresh = false;
    if (this.bones) { this.bones.count = this.nb; this.bones.instanceMatrix.needsUpdate = true; this.bones.geometry.attributes.aE.needsUpdate = true; }
    const m = this.mat.uniforms; this.flash = Math.max(0, this.flash - dt * 9); m.uF.value = this.flash * .8; m.uA.value = v.fl & F_CLOAK ? .16 : v.fl & F_INV && v.act !== 0 ? .5 : v.act === 2 && v.kind === 14 && v.actT > .1 ? .35 : 1;
    m.uP.value = (1 + (v.fl & F_BOOST ? 1.6 + Math.sin(t * 22) * .5 : 0) + (v.act === 5 ? v.actT * 2 : 0) + s.w * .9) * (v.hp < .3 ? .75 + .35 * Math.sin(t * 9) : 1) * (v.fl & F_NAP ? .3 + .22 * Math.sin(t * 1.7) : 1);
    const ti = m.uTint.value as T.Vector4; if (v.fl & F_SEAL) ti.set(.25, .5, .42, .75); else if (v.fl & F_BRACE) ti.set(.5, .5, .55, .35); else if (v.fl & F_POISON) ti.set(.15, .75, .5, .22 + .1 * Math.sin(t * 6)); else if (v.fl & F_PUPPET) ti.set(1, .92, .7, .2); else if (v.fl & F_STUN) ti.set(1, 1, .6, .2); else if (v.fl & F_GRIT) ti.set(1, .42, .12, .14); else ti.w *= .8;
  }
  resetLimbs = true;
  private anim(v: View, dt: number, t: number, sp: number, run: number, turn: number): St {
    const s: St = { v, dt, t, sp, run, ph: this.ph, sw: 0, w: 0, hit: 0, slot: v.act, live: false, prog: 0, turn }; if (v.act < 1 || v.act > 3) return s;
    const fake = { kind: v.kind, stA: v.ex, stB: v.ex, poss: 0 } as unknown as Ent, A = getAct(fake, v.act); if (!A) return s; const hits = (A.hits ?? [0]), T0 = v.actT, end = A.wind + A.act + A.rec; s.prog = T0 / end;
    if (T0 < A.wind) { const k = T0 / A.wind; s.w = k; s.sw = -(1 - (1 - k) * (1 - k)); } else { let i = 0; while (i < hits.length - 1 && T0 >= A.wind + hits[i + 1] - .05) i++; s.hit = i; const q = T0 - A.wind - hits[i]; s.sw = q < 0 ? -.6 : q < .05 ? .55 + q * 9 : Math.max(0, 1 - (q - .05) / Math.max(.14, end - A.wind - hits[i] - .05)); s.sw *= s.sw > 0 ? s.sw : 1; s.live = T0 < A.wind + A.act; }
    return s;
  }
  private doLegs(v: View, dt: number, sp: number) {
    const n = this.legs.length; if (!n) return; const z = this.size, stride = .34 + sp * .062, st = .05 + .9 / (6 + sp * 1.4); let moving = [0, 0]; for (const l of this.legs) if (l.t < 1) moving[l.g & 1]++;
    for (const l of this.legs) {
      const r = this.L(l.f.x + 0, 0, l.f.z, V0), rx = r.x + v.vx * .1, rz = r.z + v.vy * .1; if (this.resetLimbs) { l.w.set(rx, heightAt(this.map, rx, rz), rz); l.t = 1; }
      const dd = Math.hypot(rx - l.w.x, rz - l.w.z); if (l.t >= 1 && dd > stride * z && (!moving[(l.g + 1) & 1] || dd > stride * 2.2 * z || n <= 2)) { l.t = 0; l.a.copy(l.w); moving[l.g & 1]++; }
      if (l.t < 1) { l.t = Math.min(1, l.t + dt / st); const px = rx + v.vx * .07, pz = rz + v.vy * .07, k = l.t * l.t * (3 - 2 * l.t); l.w.set(l.a.x + (px - l.a.x) * k, 0, l.a.z + (pz - l.a.z) * k); l.w.y = heightAt(this.map, l.w.x, l.w.z) + Math.sin(l.t * Math.PI) * l.lift * z; }
      const h = this.L(l.h.x, l.h.y, l.h.z, l.b), ox = l.w.x - h.x, oz = l.w.z - h.z, q = Math.hypot(ox, oz) || 1; const m = V2.set((h.x + l.w.x) / 2 + ox / q * l.k * .35 * z, Math.max(h.y, l.w.y) * .5 + Math.min(h.y, l.w.y) * .5 + l.k * z, (h.z + l.w.z) / 2 + oz / q * l.k * .35 * z).clone(); this.bone(h, m, l.r * z, l.e, l.r * .85 * z); this.bone(m, l.w, l.r * .8 * z, l.e, l.r * .35 * z);
    }
  }
  private doChains(dt: number) {
    const f = Math.min(1, dt * 60);
    for (const c of this.chains) {
      const n = c.p.length - 1, z = this.size, l = c.l * z; this.L(c.at.x, c.at.y, c.at.z, c.p[0]); const dir = V1.copy(c.dir).applyQuaternion(this.body.quaternion);
      if (this.resetLimbs) for (let i = 1; i <= n; i++) { c.p[i].copy(c.p[0]).addScaledVector(dir, i * l); c.o[i].copy(c.p[i]); }
      for (let i = 1; i <= n; i++) { const p = c.p[i], o = c.o[i]; if (!c.follow) { const vx = (p.x - o.x) * .86, vy = (p.y - o.y) * .86, vz = (p.z - o.z) * .86; o.copy(p); p.x += vx * f; p.y += (vy - c.grav * .01) * f; p.z += vz * f; V0.copy(c.p[i - 1]).addScaledVector(dir, l); p.lerp(V0, c.st * f * (1 - i / n * .6)); } if (c.goal) p.lerp(c.goal, Math.pow(i / n, 2) * .5 * f); }
      for (let i = 1; i <= n; i++) { const p = c.p[i]; V0.subVectors(p, c.p[i - 1]); const q = V0.length() || .001; p.copy(c.p[i - 1]).addScaledVector(V0, l / q); const g = heightAt(this.map, p.x, p.z) + (c.r0 + (c.r1 - c.r0) * i / n) * z * .8; if (p.y < g || c.follow) p.y = c.follow && !c.goal ? g : Math.max(g, p.y); }
      for (let i = 0; i < n; i++) this.bone(c.p[i], c.p[i + 1], (c.r0 + (c.r1 - c.r0) * i / n) * z, c.e + (c.e1 - c.e) * i / n, (c.r0 + (c.r1 - c.r0) * (i + 1) / n) * z);
    }
  }
  /** Reaction to being struck. */
  struck(a: number, k: number) { this.flash = 1; this.sqV -= 3 + k * 10; this.kx = a; this.kick = Math.min(.7, .15 + k * 1.6); }
  dispose() { this.obj.removeFromParent(); this.meshes.forEach(m => m.geometry.dispose()); this.bones?.geometry.dispose(); this.bones?.dispose(); this.mat.dispose(); }
}
