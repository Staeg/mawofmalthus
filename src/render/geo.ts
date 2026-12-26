import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
/** Tiny modelling kit. Every shape carries `aE`, how strongly it glows. */
export function bake(g: T.BufferGeometry, e: number, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) {
  g = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'aE') g.deleteAttribute(k);
  g.applyMatrix4(new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), new T.Vector3(sx, sy, sz)));
  if (!g.attributes.aE) g.setAttribute('aE', new T.BufferAttribute(new Float32Array(g.attributes.position.count).fill(e), 1)); return g;
}
export const merge = (a: T.BufferGeometry[]) => a.length === 1 ? a[0] : mergeGeometries(a)!;
export const ball = (x: number, y: number, z: number, rx: number, ry = rx, rz = rx, e = 0, a = 10, b = 7) => bake(new T.SphereGeometry(1, a, b), e, x, y, z, rx, ry, rz);
export function rod(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, r0: number, r1: number, e = 0, n = 7) {
  const a = new T.Vector3(x0, y0, z0), d = new T.Vector3(x1 - x0, y1 - y0, z1 - z0), l = d.length(), g = new T.CylinderGeometry(r1, r0, l, n, 1); g.translate(0, l / 2, 0); g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize())); g.translate(a.x, a.y, a.z); return bake(g, e);
}
export function cone(x: number, y: number, z: number, r: number, h: number, dx = 0, dz = 0, e = 0) { return rod(x, y, z, x + dx * h, y + h, z + dz * h, r, .004, e, 4); }
export function gem(x: number, y: number, z: number, r: number, h: number, e: number, tilt = 0) { const g = merge([bake(new T.CylinderGeometry(r * .85, r, h * .7, 6), e, 0, -h * .15, 0), bake(new T.ConeGeometry(r * .85, h * .3, 6), e * 1.5, 0, h * .35, 0)]); return bake(g, e, x, y, z, 1, 1, 1, tilt * .5, 0, -tilt); }
/** A flat curved blade in the XY plane pointing along +X. */
export function blade(l: number, w: number, curve: number, th = .05, e = 0) {
  const s = new T.Shape(); s.moveTo(0, -w * .3); s.quadraticCurveTo(l * .55, -w * .4 + curve * .4, l, curve); s.quadraticCurveTo(l * .5, w * .9 + curve * .2, 0, w * .5); s.closePath();
  return bake(new T.ExtrudeGeometry(s, { depth: th, bevelEnabled: true, bevelSize: .02, bevelThickness: .02, bevelSegments: 1, curveSegments: 5 }), e, 0, 0, -th / 2);
}
