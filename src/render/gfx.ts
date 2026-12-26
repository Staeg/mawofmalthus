import * as T from 'three';
import { GN } from '../sim/map';
import { CN } from '../sim/core';

export type Quality = 0 | 1 | 2;
/** Uniforms shared by every world material. */
export const U = {
  uTime: { value: 0 }, uLight: { value: null as T.Texture | null }, uLR: { value: new T.Vector4(0, 0, 60, 0) }, uVis: { value: null as T.Texture | null },
  uMe: { value: new T.Vector3() }, uMaw: { value: 999 }, uMood: { value: 0 }, uClaimC: { value: new T.Color(0xff5fd0) },
};
export const COMMON = /* glsl */`
uniform float uTime,uMaw,uMood; uniform sampler2D uLight,uVis; uniform vec4 uLR; uniform vec3 uMe,uClaimC;
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vnoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
vec2 grd(vec2 i){float a=hash(i)*6.2832;return vec2(cos(a),sin(a));}
float gnoise(vec2 p){vec2 i=floor(p),f=fract(p),u=f*f*f*(f*(f*6.-15.)+10.);return .5+.72*mix(mix(dot(grd(i),f),dot(grd(i+vec2(1,0)),f-vec2(1,0)),u.x),mix(dot(grd(i+vec2(0,1)),f-vec2(0,1)),dot(grd(i+vec2(1,1)),f-vec2(1,1)),u.x),u.y);}
vec4 lightAt(vec2 p){vec2 u=(p-uLR.xy)/uLR.z+.5;if(u.x<0.||u.y<0.||u.x>1.||u.y>1.)return vec4(0);return texture2D(uLight,u);}
vec2 visAt(vec2 p){return texture2D(uVis,p/160.+.5).rg;}
vec3 shadeK(vec3 base,vec3 n,vec3 wp,vec3 emi,float lk){
  vec4 L=lightAt(wp.xz);L.rgb*=lk/(1.+.55*max(L.r,max(L.g,L.b)));float v=visAt(wp.xz).r;
  vec3 md=normalize(vec3(-.45,.75,-.5));float m=max(dot(n,md),0.);
  vec3 amb=mix(vec3(.05,.06,.12),mix(vec3(.17,.23,.38),vec3(.36,.15,.2),uMood),n.y*.5+.5);
  vec3 moon=mix(vec3(.55,.68,1.),vec3(1.,.42,.4),uMood);
  vec3 c=base*(amb+moon*m*.62)*(1.-.62*clamp(L.a,0.,1.))+(base+.05)*L.rgb*(1.15+.5*n.y)+emi;
  vec3 dark=c*vec3(.2,.24,.4)+vec3(.004,.006,.014);
  c=mix(dark,c,v);
  float mist=smoothstep(26.,46.,length(wp.xz-uMe.xz));return mix(c,vec3(.018,.03,.06)*(.4+.6*v),mist*.75);
}
vec3 shade(vec3 b,vec3 n,vec3 wp,vec3 e){return shadeK(b,n,wp,e,1.);}
float aFade(vec3 wp,float base){ // thins whatever stands between the camera and you
  vec2 d=wp.xz-uMe.xz;float h=wp.y-base;if(h<1.3||d.y<-.5||d.y>8.)return 0.;return smoothstep(3.4,1.4,abs(d.x))*smoothstep(8.,5.,d.y)*smoothstep(1.3,2.2,h);}
`;
const FSQ = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
const MAXL = 128;

export class Gfx {
  r: T.WebGLRenderer; scene = new T.Scene(); cam = new T.PerspectiveCamera(38, 1, 1, 120);
  private rt!: T.WebGLRenderTarget; private b: T.WebGLRenderTarget[] = []; private lrt: T.WebGLRenderTarget; private q = new T.Mesh(new T.PlaneGeometry(2, 2)); private qs = new T.Scene(); private qc = new T.Camera();
  private lscene = new T.Scene(); private lcam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); private lgeo: T.InstancedBufferGeometry; private lp = new Float32Array(MAXL * 4); private lc = new Float32Array(MAXL * 4); private ln = 0;
  vis = new Uint8Array(GN * GN * 2); private visF = new Float32Array(GN * GN); visTarget = new Uint8Array(GN * GN); visTex: T.DataTexture;
  quality: Quality = 2; auto = true; scale = 1; private times: number[] = []; private good = 0; w = 1; h = 1; flash = 0; hurt = 0; ms = 16; private hdr: T.TextureDataType;
  private bright: T.ShaderMaterial; private blur: T.ShaderMaterial; private comp: T.ShaderMaterial;
  constructor(public canvas: HTMLCanvasElement) {
    this.r = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, alpha: false });
    this.r.outputColorSpace = T.LinearSRGBColorSpace; this.r.autoClear = false; this.r.info.autoReset = false; T.ColorManagement.enabled = false;
    this.hdr = this.r.extensions.has('EXT_color_buffer_float') || this.r.extensions.has('EXT_color_buffer_half_float') ? T.HalfFloatType : T.UnsignedByteType;
    const mobile = matchMedia('(pointer: coarse)').matches; this.quality = mobile ? 1 : 2;
    this.lrt = new T.WebGLRenderTarget(256, 256, { type: this.hdr, depthBuffer: false }); U.uLight.value = this.lrt.texture;
    this.visTex = new T.DataTexture(this.vis, GN, GN, T.RGFormat); this.visTex.magFilter = this.visTex.minFilter = T.LinearFilter; this.visTex.unpackAlignment = 1; this.visTex.needsUpdate = true; U.uVis.value = this.visTex;
    const g = this.lgeo = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('aP', new T.InstancedBufferAttribute(this.lp, 4).setUsage(T.DynamicDrawUsage)); g.setAttribute('aC', new T.InstancedBufferAttribute(this.lc, 4).setUsage(T.DynamicDrawUsage));
    const lm = new T.Mesh(g, new T.ShaderMaterial({ uniforms: { uLR: U.uLR }, transparent: true, depthTest: false, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, side: T.DoubleSide,
      vertexShader: 'attribute vec4 aP,aC;uniform vec4 uLR;varying vec2 v;varying vec4 c;void main(){v=position.xy;c=aC;gl_Position=vec4((aP.xy+position.xy*aP.z-uLR.xy)/uLR.z*2.,0.,1.);}',
      fragmentShader: 'varying vec2 v;varying vec4 c;void main(){float d=clamp(1.-length(v),0.,1.);gl_FragColor=c*vec4(vec3(d*d*(.6+d)),smoothstep(0.,.6,d));}' }));
    lm.frustumCulled = false; this.lscene.add(lm); this.qs.add(this.q); this.q.frustumCulled = false;
    const M = (f: string, u: any) => new T.ShaderMaterial({ vertexShader: FSQ, fragmentShader: 'varying vec2 vUv;' + f, uniforms: u, depthTest: false, depthWrite: false });
    this.bright = M('uniform sampler2D t;uniform vec2 px;void main(){vec3 c=vec3(0);for(int i=0;i<4;i++){vec2 o=vec2(i<2?-1.:1.,(i==0||i==2)?-1.:1.);c+=min(texture2D(t,vUv+o*px).rgb,vec3(6.));}c*=.25;float l=max(c.r,max(c.g,c.b));gl_FragColor=vec4(c*smoothstep(.5,1.25,l),1.);}', { t: { value: null }, px: { value: new T.Vector2() } });
    this.blur = M('uniform sampler2D t;uniform vec2 d;void main(){vec3 c=texture2D(t,vUv).rgb*.227;c+=(texture2D(t,vUv+d*1.385).rgb+texture2D(t,vUv-d*1.385).rgb)*.316;c+=(texture2D(t,vUv+d*3.23).rgb+texture2D(t,vUv-d*3.23).rgb)*.0703;gl_FragColor=vec4(c,1.);}', { t: { value: null }, d: { value: new T.Vector2() } });
    this.comp = M(`uniform sampler2D t,b1,b2;uniform float bl,fl,hu,tm,mood;uniform vec2 res;
      vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
      void main(){vec2 q=vUv-.5;float r2=dot(q,q);vec3 c=texture2D(t,vUv).rgb;
      if(fl+hu>.01){float o=(fl*.006+hu*.004)*r2*4.;c.r=texture2D(t,vUv+q*o).r;c.b=texture2D(t,vUv-q*o).b;}
      if(bl>0.)c+=texture2D(b1,vUv).rgb*.42+texture2D(b2,vUv).rgb*.5;
      c*=1.-r2*mix(.85,1.15,mood);c=aces(c*1.3);c=pow(c,vec3(1./2.2));
      c=mix(c,vec3(.75,.05,.09),hu*smoothstep(.1,.55,r2)*.8);c+=fl*.25;
      c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233))+tm)*43758.5)-.5)/170.;gl_FragColor=vec4(c,1.);}`, { t: { value: null }, b1: { value: null }, b2: { value: null }, bl: { value: 1 }, fl: { value: 0 }, hu: { value: 0 }, tm: { value: 0 }, mood: U.uMood, res: { value: new T.Vector2() } });
    this.resize();
  }
  setQuality(q: Quality, auto = false) { this.quality = q; this.auto = auto; this.scale = 1; this.resize(); }
  resize() {
    const cap = [1, 1.35, 2][this.quality], dpr = Math.min(devicePixelRatio || 1, cap) * this.scale * (this.quality === 0 ? .8 : 1), W = innerWidth, H = innerHeight; this.w = W; this.h = H;
    const w = Math.max(2, Math.round(W * dpr)), h = Math.max(2, Math.round(H * dpr)); this.r.setPixelRatio(1); this.r.setSize(w, h, false); this.canvas.style.width = '100%'; this.canvas.style.height = '100%';
    this.rt?.dispose(); this.b.forEach(b => b.dispose()); this.rt = new T.WebGLRenderTarget(w, h, { type: this.hdr, samples: [0, 2, 4][this.quality] });
    const o = { type: this.hdr, depthBuffer: false }, d = this.quality === 0 ? 2 : 1; this.b = [2, 4, 4, 8, 8].map(k => new T.WebGLRenderTarget(Math.max(2, Math.floor(w / k / d)), Math.max(2, Math.floor(h / k / d)), o));
    this.cam.aspect = W / H; this.cam.fov = W < H ? 52 : 38; this.cam.updateProjectionMatrix();
  }
  light(x: number, z: number, r: number, c: number, k: number, shadow = 0) {
    if (this.ln >= MAXL) return; const i = this.ln++ * 4, L = this.lp, C = this.lc; L[i] = x; L[i + 1] = z; L[i + 2] = r; C[i] = (c >> 16 & 255) / 255 * k; C[i + 1] = (c >> 8 & 255) / 255 * k; C[i + 2] = (c & 255) / 255 * k; C[i + 3] = shadow;
  }
  /** Eases the drawn fog toward what is visible now. */
  fog(dt: number, claims: Uint8Array | null) {
    const k = 1 - Math.exp(-dt * 9), F = this.visF, V = this.vis, G = this.visTarget;
    for (let i = 0; i < F.length; i++) { F[i] += (G[i] - F[i]) * k; V[i * 2] = F[i]; if (claims) { const c = claims[((i / GN | 0) >> 2) * CN + ((i % GN) >> 2)] ? 255 : 0, o = V[i * 2 + 1]; V[i * 2 + 1] = o + (c > o ? Math.min(6, c - o) : -Math.min(6, o - c)); } else if (V[i * 2 + 1]) V[i * 2 + 1] = Math.max(0, V[i * 2 + 1] - 6); }
    this.visTex.needsUpdate = true;
  }
  private pass(m: T.ShaderMaterial, to: T.WebGLRenderTarget | null) { this.q.material = m; this.r.setRenderTarget(to); this.r.render(this.qs, this.qc); }
  /** Draws every object once into a single hidden pixel. Drivers finish preparing a shader on its first draw, which would otherwise freeze a fight. */
  drawAll() {
    const hid: T.Object3D[] = [], cnt: [T.InstancedMesh, number][] = []; this.scene.traverse(o => { if (!o.visible) { hid.push(o); o.visible = true; } const m = o as T.InstancedMesh; if (m.isInstancedMesh && !m.count) { cnt.push([m, 0]); m.count = 1; } });
    this.rt.scissorTest = true; this.rt.scissor.set(0, 0, 1, 1); this.r.setRenderTarget(this.rt); this.r.render(this.scene, this.cam); this.rt.scissorTest = false; for (const o of hid) o.visible = false; for (const [m, n] of cnt) m.count = n;
  }
  render(dt: number) {
    const L = U.uLR.value, me = U.uMe.value, tx = L.z / this.lrt.width; L.x = Math.round(me.x / tx) * tx; L.y = Math.round(me.z / tx) * tx; // the light map travels with you, in whole texels so it never shimmers
    const r = this.r; r.info.reset(); const g = this.lgeo; g.instanceCount = this.ln; (g.attributes.aP as T.BufferAttribute).needsUpdate = true; (g.attributes.aC as T.BufferAttribute).needsUpdate = true; this.ln = 0;
    r.setClearColor(0, 0); r.setRenderTarget(this.lrt); r.clear(); r.render(this.lscene, this.lcam);
    r.setClearColor(0x000103, 1); r.setRenderTarget(this.rt); r.clear(); r.render(this.scene, this.cam);
    const B = this.b, u = this.bright.uniforms, v = this.blur.uniforms, c = this.comp.uniforms; u.t.value = this.rt.texture; u.px.value.set(.8 / this.rt.width, .8 / this.rt.height); this.pass(this.bright, B[0]);
    const bl = (s: number, d: number, x: number, y: number) => { v.t.value = B[s].texture; v.d.value.set(x / B[s].width, y / B[s].height); this.pass(this.blur, B[d]); }; bl(0, 1, 1, 0); bl(1, 2, 0, 1); bl(2, 3, 1.4, 0); bl(3, 4, 0, 1.4);
    c.t.value = this.rt.texture; c.b1.value = B[2].texture; c.b2.value = B[4].texture; c.fl.value = this.flash; c.hu.value = this.hurt; c.tm.value = U.uTime.value % 10; this.pass(this.comp, null);
    // three.js deletes a shader when its last user goes, then stalls for up to half a second compiling it again. Holding a reference keeps every one.
    const P = r.info.programs!; for (; this.kept < P.length; this.kept++) P[this.kept].usedTimes += 1e6;
    this.adapt(dt);
  }
  private kept = 0; private drops = 0;
  /** Lowers resolution first, then effects, whenever frames run long. */
  private adapt(dt: number) {
    const ms = dt * 1000; if (ms > 200) return; this.times.push(ms); if (this.times.length < 45) return; this.times.sort((a, b) => a - b); const m = this.ms = this.times[Math.floor(this.times.length * .6)]; this.times.length = 0; if (!this.auto || document.hidden) return;
    if (m > 21) { this.good = 0; if (this.scale > .65) this.scale *= .85; else if (this.quality > 0) { this.quality--; this.scale = 1; this.drops++; } else return; this.resize(); }
    else if (m < 17.5 && this.scale < 1 && ++this.good > 12) { this.good = 0; this.scale = Math.min(1, this.scale / .9); this.resize(); }
    else if (m < 17.5 && this.scale === 1 && this.quality < 2 && ++this.good > 30 * 2 ** this.drops) { this.good = 0; this.quality++; this.resize(); } // each drop makes the next try wait longer
  }
}
