import * as T from 'three';
import { COMMON, Gfx, U } from './gfx';
import { DESERT, GH, GN, JUNGLE, MOUNTAIN, MapData, O_BUSH, O_CRYSTAL, O_ROCK, O_SPIRE, O_TREE, cell, heightAt, inWater } from '../sim/map';
import { FRUIT, LEAF, Rng, WR, noise } from '../sim/core';
import { bake, ball, cone, gem, merge, rod } from './geo';

const inst = /* glsl */`
#ifdef USE_INSTANCING
 #define IM instanceMatrix
#else
 #define IM mat4(1.)
#endif
`;
/** Instanced scenery. Attribute aE is glow, aS is sway. */
export function sceneryMat(glow: number, col: number, rough = 0) {
  return new T.ShaderMaterial({ uniforms: { ...U, uG: { value: new T.Color(glow) }, uC: { value: new T.Color(col) }, uR: { value: rough } }, side: T.DoubleSide,
    vertexShader: COMMON + inst + `attribute float aE;uniform float uR;varying vec3 vN,vW;varying float vE,vB,vH;void main(){vec4 o=IM*vec4(0,0,0,1);vec4 w=IM*vec4(position,1.);vH=position.y;
      float s=max(0.,position.y-.3);w.xz+=vec2(sin(uTime*1.3+o.x*.7+w.y),cos(uTime*1.1+o.z*.6))*s*s*(1.-uR)*.012;
      vec2 d=w.xz-uMe.xz;float q=length(d);w.xz+=d/max(q,.1)*smoothstep(1.5,.3,q)*min(s,.7)*(1.-uR)*.7;
      vN=normalize(mat3(IM)*normal);vW=w.xyz;vE=aE;vB=o.y;gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader: COMMON + `uniform vec3 uG,uC;uniform float uR;varying vec3 vN,vW;varying float vE,vB,vH;void main(){float f=aFade(vW,vB);if(f>.02&&hash(floor(gl_FragCoord.xy))<f*.86)discard;
      vec3 n=normalize(gl_FrontFacing?vN:-vN);vec3 V=normalize(cameraPosition-vW);float rim=pow(1.-max(dot(n,V),0.),3.);
      float k=vnoise(vW.xz*2.2+vW.y*2.);vec3 b=uC*(.65+.6*k)*(.55+.45*smoothstep(0.,1.6,vH));float pu=.75+.25*sin(uTime*1.7+vW.x*.8+vW.z*.6);
      gl_FragColor=vec4(shade(b,n,vW,(uG*vE*pu*1.25+uG*rim*.1)*(.12+.88*visAt(vW.xz).r)),1.);}` });
}
const BC = [new T.Color(0x12332f), new T.Color(0x2b2843), new T.Color(0x5b3a26)];

interface Kind { mesh: T.InstancedMesh; at: Float32Array[]; pos: { x: number; y: number }[]; r: number; light?: [number, number, number]; deco?: boolean }
export class Terrain {
  group = new T.Group(); kinds: Kind[] = []; private cx = 1e9; private cy = 1e9; private lights: { x: number; y: number; r: number; c: number; k: number; s: number }[] = []; private nearL: Terrain['lights'] = [];
  constructor(public map: MapData, public g: Gfx) {
    this.ground(); this.scenery();
  }
  private ground() {
    const m = this.map, V = GN + 1, p = new Float32Array(V * V * 3), b = new Float32Array(V * V * 3), w = new Float32Array(V * V), ix: number[] = [];
    for (let j = 0; j < V; j++) for (let i = 0; i < V; i++) {
      const k = j * V + i, x = i - GH, y = j - GH; p[k * 3] = x; p[k * 3 + 1] = m.h[k]; p[k * 3 + 2] = y; let n = 0, q = 0;
      for (let a = -2; a <= 2; a++) for (let c = -2; c <= 2; c++) { b[k * 3 + m.biome[cell(x + a * 1.3, y + c * 1.3)]]++; n++; } for (let t = 0; t < 3; t++) b[k * 3 + t] /= n;
      for (let a = -1; a <= 0; a++) for (let c = -1; c <= 0; c++) q += m.water[cell(x + a + .5, y + c + .5)]; w[k] = q / 4;
      if (i < GN && j < GN) ix.push(k, k + V, k + 1, k + 1, k + V, k + V + 1);
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('aB', new T.BufferAttribute(b, 3)); g.setAttribute('aW', new T.BufferAttribute(w, 1)); g.setIndex(ix); g.computeVertexNormals();
    const mat = new T.ShaderMaterial({ uniforms: { ...U, cJ: { value: BC[0] }, cM: { value: BC[1] }, cD: { value: BC[2] } },
      vertexShader: 'attribute vec3 aB;attribute float aW;varying vec3 vB,vN,vW;varying float vWt;void main(){vB=aB;vN=normal;vW=position;vWt=aW;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}',
      fragmentShader: COMMON + `uniform vec3 cJ,cM,cD;varying vec3 vB,vN,vW;varying float vWt;void main(){
        vec2 p=vW.xz;mat2 R=mat2(.8,.6,-.6,.8);float n1=gnoise(p*.55),n2=gnoise(R*p*1.9+7.),n3=gnoise(R*R*p*5.3);vec3 n=normalize(vN);
        float e=.12;n=normalize(n+vec3(gnoise(p*2.6+vec2(e,0))-gnoise(p*2.6-vec2(e,0)),0.,gnoise(p*2.6+vec2(0,e))-gnoise(p*2.6-vec2(0,e)))*-.8*(1.-vB.z*.5));
        vec3 J=cJ*(.6+.7*n1)+vec3(.0,.05,.035)*n2*n3*1.6;vec3 M=mix(cM*(.65+.8*n2),vec3(.42,.42,.6),smoothstep(5.,13.,vW.y)*smoothstep(.4,.75,n1+.25*n3)*.75);
        float rip=sin(p.x*1.4+p.y*.9+n1*7.);vec3 D=cD*(.75+.35*n1+.09*rip)+.05*n3*vec3(1.,.7,.35);
        vec3 b=J*vB.x+M*vB.y+D*vB.z;
        // Ley lines: faint circuitry in the ground that brightens as light passes over it.
        float ln=abs(vnoise(p*.21+3.)-.5),vein=smoothstep(.013,.002,ln)*step(.35,vnoise(p*.13+30.));vec3 vc=vec3(.1,.95,.7)*vB.x+vec3(.62,.4,1.)*vB.y+vec3(1.,.62,.2)*vB.z;
        float run=pow(.5+.5*sin(p.x*.7+p.y*.5-uTime*1.6),6.);vec3 emi=vc*vein*(.1+.7*run)*visAt(p).r;
        float w=smoothstep(.25,.75,vWt+(n2-.5)*.25);
        if(w>0.){float a=vnoise(p*1.1+vec2(uTime*.35,uTime*.2)),c=vnoise(p*1.7-vec2(uTime*.28,-uTime*.22));float ca=smoothstep(.06,.0,abs(a-c));
          vec3 wn=normalize(vec3((a-.5)*.5,1.,(c-.5)*.5));vec3 wc=vec3(.012,.09,.13)+vec3(.05,.4,.5)*ca*.5;float sh=smoothstep(.0,.35,w)*smoothstep(1.,.5,w);
          b=mix(b,wc,w);n=normalize(mix(n,wn,w));emi=mix(emi,vec3(.03,.28,.36)*(ca*.55+.1)+vec3(.1,.7,.8)*sh*.22,w)*mix(.25,1.,visAt(p).r);}
        float cl=visAt(p).g;if(cl>.02){float t=vnoise(p*.9+uTime*.05),q=abs(vnoise(p*1.3+t*1.4)-.5);float ed=smoothstep(.15,.6,cl+(n2-.5)*.5);
          b=mix(b,vec3(.035,.012,.045)+.05*n3,ed*.9);emi=mix(emi,uClaimC*smoothstep(.07,.0,q)*(.35+.4*sin(uTime*2.+p.x+p.y*.7)),ed);}
        float r=length(p),ed2=smoothstep(75.,83.,r);b*=1.-ed2;emi+=vec3(.05,.3,.5)*smoothstep(1.4,.0,abs(r-78.3))*.3;
        float mw=smoothstep(uMaw-1.5,uMaw+1.,r+(n2-.5)*3.);if(mw>0.){float t=vnoise(p*.6+vec2(uTime*.6,-uTime*.4));b=mix(b,vec3(.03,.0,.008),mw);emi=mix(emi,vec3(1.,.09,.12)*(smoothstep(.55,.9,t)*.8+smoothstep(2.6,.0,abs(r-uMaw))*1.6),mw);}
        gl_FragColor=vec4(mix(shade(b,n,vW,emi),vec3(0.,.004,.012),smoothstep(79.5,84.,r)),1.);}` });
    const mesh = new T.Mesh(g, mat); mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; this.group.add(mesh);
  }
  private add(geo: T.BufferGeometry, mat: T.Material, list: { x: number; y: number; s: number; sy?: number; a: number }[], r: number, light?: [number, number, number], shadow = 0, deco = false) {
    if (!list.length) return; const mesh = new T.InstancedMesh(geo, mat, Math.min(list.length, deco ? 900 : 260)); mesh.frustumCulled = false; mesh.count = 0; this.group.add(mesh);
    const o = new T.Object3D(), at = list.map(l => { o.position.set(l.x, heightAt(this.map, l.x, l.y) - .06, l.y); o.rotation.set(0, l.a, 0); o.scale.set(l.s, l.sy ?? l.s, l.s); o.updateMatrix(); return new Float32Array(o.matrix.elements); });
    this.kinds.push({ mesh, at, pos: list, r, deco }); if (light || shadow) for (const l of list) this.lights.push({ x: l.x, y: l.y, r: (light?.[0] ?? 0) * (.7 + l.s * .3) || l.s * 2.2, c: light?.[1] ?? 0, k: light?.[2] ?? 0, s: shadow });
  }
  private scenery() {
    const m = this.map, rng = new Rng(m.seed + 99), by: any[][] = Array.from({ length: 12 }, () => []);
    for (const o of m.obs) {
      const des = m.biome[cell(o.x, o.y)] === DESERT, e = { x: o.x, y: o.y, a: o.s * 6.28, s: o.r, sy: o.r };
      if (o.t === O_TREE) { const s = o.r / .7; by[des ? 2 : o.s < .5 ? 0 : 1].push({ ...e, s, sy: s * (.85 + (o.s * 7 % 1) * .4) }); }
      else if (o.t === O_ROCK) by[des ? 4 : 3].push({ ...e, sy: o.r * (.8 + (o.s * 9 % 1) * .7) }); else if (o.t === O_CRYSTAL) by[5].push({ ...e, s: o.r / .7, sy: o.r / .7 * (.8 + o.s * .7) }); else if (o.t === O_SPIRE) by[6].push({ ...e, sy: o.r * (1 + o.s) }); else if (o.t === O_BUSH) by[7].push(e);
    }
    const teal = sceneryMat(0x2dffc0, 0x1d3a35), violet = sceneryMat(0xa678ff, 0x2a2440), pink = sceneryMat(0xff6ad5, 0x33233a), rock = sceneryMat(0x7a6cff, 0x35334d, 1), sand = sceneryMat(0xffa23c, 0x5d4230, 1), cry = sceneryMat(0xa27bff, 0x3a2c66, 1), amber = sceneryMat(0xffb04a, 0x6a4520, 1), bush = sceneryMat(0x3dffa0, 0x143d2c);
    const trunk = [rod(0, 0, 0, .12, 1.3, .1, .62, .36), rod(.12, 1.3, .1, -.1, 3.1, 0, .36, .22), rod(0, .3, 0, .9, -.1, .4, .26, .08), rod(0, .3, 0, -.7, -.1, .6, .26, .08), rod(0, .3, 0, -.2, -.1, -.95, .26, .08), rod(-.02, 2.1, 0, .9, 3, .5, .16, .07), rod(0, 1.8, 0, -.8, 2.7, -.4, .15, .06)];
    const cap = (x: number, y: number, z: number, r: number, e: number) => merge([bake(new T.SphereGeometry(r, 12, 5, 0, 6.283, 0, 1.5), 0, x, y, z, 1, .52, 1), bake(new T.CircleGeometry(r * .97, 12).rotateX(Math.PI / 2), e, x, y + .04, z, 1, 1, 1), bake(new T.TorusGeometry(r * .97, .045, 4, 14).rotateX(Math.PI / 2), e * 1.6, x, y + .04, z)]);
    this.add(merge([...trunk, cap(-.1, 3, 0, 1.75, .55), cap(.95, 2.9, .5, .95, .6), cap(-.85, 2.6, -.4, .8, .6)]), teal, by[0], 3, [4.6, 0x1fd6a0, .5], .6);
    const fr: T.BufferGeometry[] = []; for (let i = 0; i < 9; i++) { const a = i / 9 * 6.28, R = 1.25 + (i % 3) * .35; fr.push(rod(-.1, 3.1, 0, Math.cos(a) * R * .6, 3.55 - (i % 2) * .3, Math.sin(a) * R * .6, .09, .16), rod(Math.cos(a) * R * .6, 3.55 - (i % 2) * .3, Math.sin(a) * R * .6, Math.cos(a) * R * 1.35, 2.5 - (i % 2) * .4, Math.sin(a) * R * 1.35, .16, .02), ball(Math.cos(a) * R * 1.35, 2.45 - (i % 2) * .4, Math.sin(a) * R * 1.35, .09, .09, .09, 2.2, 5, 4)); }
    this.add(merge([...trunk, ...fr]), pink, by[1], 3, [4.2, 0xd650b0, .42], .5);
    this.add(merge([rod(0, 0, 0, .3, 1.7, 0, .34, .2), rod(.3, 1.7, 0, .1, 3, .2, .2, .13), ...[0, 1, 2, 3, 4, 5].flatMap(i => { const a = i * 1.047; return [rod(.1, 3, .2, .1 + Math.cos(a), 3.35, .2 + Math.sin(a), .06, .2), rod(.1 + Math.cos(a), 3.35, .2 + Math.sin(a), .1 + Math.cos(a) * 1.8, 2.6, .2 + Math.sin(a) * 1.8, .2, .02)]; }), ball(.1, 2.9, .2, .22, .22, .22, 1.5, 6, 5)]), sceneryMat(0xffc860, 0x4a4a2a), by[2], 3, [3.6, 0xffa840, .4], .5);
    const rk = (s: number) => { const g = new T.IcosahedronGeometry(1.06, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = .78 + .42 * noise(x * 1.7 + s, y * 1.9 + z * 2.3 + s, 7); p.setXYZ(i, x * k, y * k * .95 + .15, z * k); } g.computeVertexNormals(); return bake(g, 0); };
    this.add(merge([rk(1), gem(.62, .55, .4, .16, .5, .7), gem(-.4, .8, .5, .12, .4, .7)]), rock, by[3], 2.5, undefined, .8); this.add(rk(5), sand, by[4], 2.5, undefined, .8);
    this.add(merge([gem(0, .9, 0, .42, 1.7, .5), gem(.42, .5, .15, .24, .95, .75, .5), gem(-.35, .45, .25, .22, .85, .75, -.5), gem(.05, .35, -.42, .2, .7, .8, .2)]), cry, by[5], 2, [4.8, 0x8f63ff, .75], .3);
    this.add(merge([gem(0, 1.3, 0, .8, 2.9, .22), gem(.55, .6, .2, .42, 1.4, .4, .4), gem(-.45, .5, -.3, .4, 1.2, .4, -.45)]), amber, by[6], 2.5, [5, 0xff9a30, .6], .5);
    const bl: T.BufferGeometry[] = []; for (let i = 0; i < 16; i++) { const a = i * 2.4, r = .25 + (i % 5) * .16, h = .75 + (i % 4) * .22; bl.push(rod(Math.cos(a) * r * .5, 0, Math.sin(a) * r * .5, Math.cos(a) * (r + .3), h, Math.sin(a) * (r + .3), .13, .03)); if (i % 3 === 0) bl.push(ball(Math.cos(a) * (r + .3), h, Math.sin(a) * (r + .3), .07, .07, .07, 1.8, 5, 4)); } for (let i = 0; i < 5; i++) { const a = i * 1.256; bl.push(ball(Math.cos(a) * .5, .35, Math.sin(a) * .5, .5, .45, .5, 0, 7, 5)); }
    this.add(merge(bl), bush, by[7], 2, [2.6, 0x20c070, .25], .5);
    const st: T.BufferGeometry[] = []; for (let i = 0; i < 7; i++) { const a = i * .9; st.push(rod(0, 0, 0, Math.cos(a) * .5, .45 + (i % 3) * .2, Math.sin(a) * .5, .05, .02), ball(Math.cos(a) * .5, .45 + (i % 3) * .2, Math.sin(a) * .5, .13, .05, .13, .15, 6, 4)); }
    this.add(merge(st), sceneryMat(0x5dff9b, 0x24503a), m.plants.filter(f => f.f === FRUIT).map((f, i) => ({ x: f.x, y: f.y, a: i, s: 1 })), 1, undefined, .2);
    this.add(merge(Array.from({ length: 6 }, (_, i) => rod(Math.cos(i * 2.4) * .3, 0, Math.sin(i * 2.4) * .5, Math.cos(i * 2.4) * .45, .35 + (i % 3) * .1, Math.sin(i * 2.4) * .7, .04, .015))), sceneryMat(0x2f7a50, 0x1d3f2e), m.plants.filter(f => f.f === LEAF).map((f, i) => ({ x: f.x, y: f.y, a: i, s: 1 })), 1, undefined, .15);
    // Small decoration, thinned out by quality
    const grass: any[] = [], shroom: any[] = [], fern: any[] = [], shard: any[] = [], tuft: any[] = [];
    for (let i = 0; i < 9000; i++) {
      const x = rng.range(-WR, WR), y = rng.range(-WR, WR); if (Math.hypot(x, y) > (m.arena ? 27 : WR - 1) || inWater(m, x, y)) continue; const b = m.biome[cell(x, y)], e = { x, y, a: rng.next() * 6.28, s: rng.range(.7, 1.3) }, q = rng.next(), d = noise(x * .15, y * .15, 5);
      if (b === JUNGLE) { if (q < .6 && d > .35) grass.push(e); else if (q < .72) shroom.push(e); else if (q < .85) fern.push(e); } else if (b === MOUNTAIN) { if (q < .16) shard.push(e); else if (q < .4 && d > .5) grass.push(e); } else if (q < .13) tuft.push(e);
    }
    const bld = (n: number, h: number, w: number, tip: number) => merge(Array.from({ length: n }, (_, i) => { const a = i * 2.4, r = .1 + (i % 3) * .09; return merge([cone(Math.cos(a) * r, 0, Math.sin(a) * r, w, h * (.7 + (i % 3) * .2), Math.cos(a) * .35, Math.sin(a) * .35, 0), ...(tip ? [ball(Math.cos(a) * (r + .35 * h), h * (.7 + (i % 3) * .2) * .97, Math.sin(a) * (r + .35 * h), .035, .035, .035, tip, 4, 3)] : [])]); }));
    this.add(bld(6, .62, .05, 0), sceneryMat(0x40ffb0, 0x1f5a45), grass, 1, undefined, 0, true); this.add(bld(5, .75, .045, 2), sceneryMat(0xffb84a, 0x6a5530), tuft, 1, undefined, 0, true);
    this.add(merge([rod(0, 0, 0, .03, .34, 0, .05, .035), bake(new T.SphereGeometry(.17, 8, 4, 0, 6.283, 0, 1.5), .5, .03, .32, 0, 1, .7, 1), rod(.2, 0, .1, .22, .2, .1, .035, .025), bake(new T.SphereGeometry(.1, 7, 4, 0, 6.283, 0, 1.5), .5, .22, .19, .1, 1, .7, 1)]), sceneryMat(0x4ad8ff, 0x24404a), shroom, 1, [1.5, 0x2aa8e0, .14], 0, true); // dim, so that only food shines
    this.add(bld(8, .8, .09, 0), sceneryMat(0x40ffb0, 0x17463a), fern, 1, undefined, 0, true); this.add(gem(0, .16, 0, .12, .42, .5), cry, shard, 1, undefined, 0, true);
  }
  update(x: number, y: number) {
    if (Math.hypot(x - this.cx, y - this.cy) > 2.5) {
      this.cx = x; this.cy = y; const q = this.g.quality, R = this.g.cam.fov > 45 ? 31 : 34;
      for (const k of this.kinds) { let n = 0; const a = k.mesh.instanceMatrix.array as Float32Array, cap = a.length / 16, st = k.deco ? [3, 2, 1][q] : 1; for (let i = 0; i < k.at.length && n < cap; i += st) { const p = k.pos[i]; if (Math.abs(p.x - x) > R || p.y - y > 17 || p.y - y < -26) continue; a.set(k.at[i], n++ * 16); } k.mesh.count = n; k.mesh.instanceMatrix.needsUpdate = true; }
      this.nearL = this.lights.filter(l => Math.abs(l.x - x) < 28 && l.y - y < 17 && l.y - y > -24).sort((a, b) => (b.k + b.s) * b.r - (a.k + a.s) * a.r).slice(0, 66);
    }
    for (const l of this.nearL) this.g.light(l.x, l.y, l.r, l.c, l.k, l.s);
  }
  dispose() { this.group.traverse(o => { const m = o as T.Mesh; m.geometry?.dispose(); (m.material as T.Material)?.dispose?.(); }); }
}
