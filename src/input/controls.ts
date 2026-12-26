import * as T from 'three';
import { ABIL, ATK, EAT, Input, SPC, idle } from '../sim/core';
import { MapData, heightAt } from '../sim/map';

export const TOUCH = () => matchMedia('(pointer: coarse)').matches || new URLSearchParams(location.search).has('touch');
/** Turns mouse, keyboard or thumbs into one stream of inputs. Presses are latched so none is ever lost between ticks. */
export class Controls {
  keys = new Set<string>(); mx = innerWidth / 2; my = innerHeight / 2; held = 0; latch = 0; edge = false; enabled = false; touch = TOUCH(); stick = { id: -1, x: 0, y: 0, dx: 0, dy: 0 }; aimStick = { id: -1, x: 0, y: 0, dx: 0, dy: 0, on: false }; private ray = new T.Raycaster(); private v = new T.Vector2(); aim = { x: 0, y: 0 }; mapPick: { x: number; y: number; bit: number; n: number } | null = null; onKey: (k: string) => boolean = () => false; onPress: (bit: number) => boolean = () => false; onFirst: () => void = () => { }; assist: () => { x: number; y: number } | null = () => null; private bits = new Map<number, number>();
  constructor(public el: HTMLElement) {
    addEventListener('keydown', e => { this.onFirst(); if ((e.target as HTMLElement).matches?.('input,select,textarea')) return; if (e.repeat) { if (['Space', 'Tab'].includes(e.code) && this.enabled) e.preventDefault(); return; } if (this.onKey(e.code)) { e.preventDefault(); return; } if (!this.enabled) return; if (['Space', 'Tab', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault(); this.keys.add(e.code); const b = { Space: SPC, KeyE: EAT, KeyQ: ABIL, ShiftLeft: SPC, KeyF: EAT, KeyJ: ATK, KeyK: ABIL }[e.code]; if (b) this.press(b); });
    addEventListener('keyup', e => { this.keys.delete(e.code); const b = { Space: SPC, KeyE: EAT, KeyQ: ABIL, ShiftLeft: SPC, KeyF: EAT, KeyJ: ATK, KeyK: ABIL }[e.code]; if (b) this.release(b); });
    addEventListener('blur', () => this.clear()); document.addEventListener('visibilitychange', () => { if (document.hidden) this.clear(); });
    el.addEventListener('pointerdown', e => { this.onFirst(); if (!this.enabled) return; if (e.pointerType === 'touch' || this.touch) { this.touchDown(e); return; } this.mx = e.clientX; this.my = e.clientY; if (e.button === 0) this.press(ATK); if (e.button === 2) this.press(ABIL); });
    addEventListener('pointermove', e => { if (e.pointerId === this.stick.id) { this.move(this.stick, e, 52); return; } if (e.pointerId === this.aimStick.id) { this.move(this.aimStick, e, 46); if (Math.hypot(this.aimStick.dx, this.aimStick.dy) > .3) this.aimStick.on = true; return; } if (e.pointerType !== 'touch') { this.mx = e.clientX; this.my = e.clientY; } });
    const up = (e: PointerEvent) => { if (e.pointerId === this.stick.id) { this.stick.id = -1; this.stick.dx = this.stick.dy = 0; } if (e.pointerId === this.aimStick.id) { this.aimStick.id = -1; this.aimStick.on = false; } const b = this.bits.get(e.pointerId); if (b) { this.bits.delete(e.pointerId); this.release(b); return; } if (e.pointerType !== 'touch') { if (e.button === 0) this.release(ATK); if (e.button === 2) this.release(ABIL); } };
    addEventListener('pointerup', up); addEventListener('pointercancel', up); addEventListener('contextmenu', e => { if (this.enabled) e.preventDefault(); });
  }
  /** On-screen buttons call this. */
  button(bit: number, e: PointerEvent) { this.onFirst(); if (!this.enabled) return; this.bits.set(e.pointerId, bit); if (bit === ATK && this.aimStick.id < 0) Object.assign(this.aimStick, { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0, on: false }); this.press(bit); }
  private move(s: { x: number; y: number; dx: number; dy: number }, e: PointerEvent, r: number) { let x = (e.clientX - s.x) / r, y = (e.clientY - s.y) / r; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; if (s === this.stick) { s.x = e.clientX - x * r; s.y = e.clientY - y * r; } } s.dx = x; s.dy = y; }
  private touchDown(e: PointerEvent) { this.touch = true; if (this.stick.id < 0 && e.clientX < innerWidth * .6) Object.assign(this.stick, { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 }); }
  /** Eating happens by itself while this is on. The eat button switches it. */
  auto = true; onAuto: (on: boolean) => void = () => { };
  press(b: number) { if (b === EAT) { this.auto = !this.auto; this.edge = true; this.onAuto(this.auto); return; } if (this.onPress(b)) return; this.held |= b; this.latch |= b; this.edge = true; }
  release(b: number) { if (this.held & b) { this.held &= ~b; this.edge = true; } }
  clear() { this.held = this.latch = 0; this.keys.clear(); this.stick.id = this.aimStick.id = -1; this.stick.dx = this.stick.dy = 0; this.aimStick.on = false; this.bits.clear(); }
  /** Where the pointer meets the ground. */
  updateAim(cam: T.Camera, map: MapData, x: number, y: number, face: number, d = 6) {
    if (this.touch) { const s = this.aimStick; if (s.on) { this.aim = { x: x + s.dx * d, y: y + s.dy * d }; return; } const a = this.assist(); if (a) { this.aim = { x: a.x, y: a.y }; return; } if (Math.hypot(this.stick.dx, this.stick.dy) > .2) { const l = Math.hypot(this.stick.dx, this.stick.dy); this.aim = { x: x + this.stick.dx / l * d, y: y + this.stick.dy / l * d }; } else this.aim = { x: x + Math.cos(face) * d, y: y + Math.sin(face) * d }; return; }
    this.v.set(this.mx / innerWidth * 2 - 1, 1 - this.my / innerHeight * 2); this.ray.setFromCamera(this.v, cam); const o = this.ray.ray.origin, r = this.ray.ray.direction; let h = heightAt(map, x, y) + .5; for (let i = 0; i < 4; i++) { const t = (h - o.y) / Math.min(-.05, r.y); this.aim.x = o.x + r.x * t; this.aim.y = o.z + r.z * t; h = heightAt(map, this.aim.x, this.aim.y) + .5; }
  }
  sample(): Input {
    const i = idle(), k = this.keys; if (this.enabled) { i.mx = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0) + this.stick.dx; i.my = (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) - (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) + this.stick.dy; i.b = this.held | this.latch | (this.auto ? EAT : 0); } const l = Math.hypot(i.mx, i.my); if (l > 1) { i.mx /= l; i.my /= l; }
    i.x = this.aim.x; i.y = this.aim.y; this.latch = 0; const p = this.mapPick; if (p) { i.x = p.x; i.y = p.y; if (p.n-- > 0) i.b |= p.bit; else this.mapPick = null; } return i;
  }
}
export { ABIL, ATK, EAT, SPC };
