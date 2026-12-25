// 统一的「玩具」材质 + 合批几何工具。所有物体都会被俯视光照图 uGlow 染色：灯串、光球、烟花是真的照亮桌面。
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export const G = { uGlow: { value: null }, uRect: { value: new THREE.Vector4(-7, -13, 14, 24) }, uTime: { value: 0 }, uGlowK: { value: 1 }, uRim: { value: new THREE.Color(0xffb7a0) } };

export function toyMat(o = {}) {
  const { power = 0, instFx = false, ...rest } = o;
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.46, metalness: 0, envMapIntensity: 0.7, ...rest });
  m.userData.uPower = { value: power }; m.userData.uFlash = { value: 0 }; m.userData.uHeat = { value: 0 };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, G, { uPower: m.userData.uPower, uFlash: m.userData.uFlash, uHeat: m.userData.uHeat });
    const fx = instFx ? '#define INSTFX\n' : '';
    s.vertexShader = fx + s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec3 aFx; varying vec3 vW; varying vec2 vFx; uniform float uTime;
      #ifdef INSTFX
      attribute vec4 iFx; varying vec4 vI;
      #endif`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef INSTFX
        float sw=sin(iFx.x); transformed.z+=sw*.13*aFx.z; transformed.y+=max(0.,-cos(iFx.x)*aFx.z)*.1; vI=iFx;
      #endif`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 wp=vec4(transformed,1.);
        #ifdef USE_INSTANCING
        wp=instanceMatrix*wp;
        #endif
        vW=(modelMatrix*wp).xyz; vFx=aFx.xy;`);
    s.fragmentShader = fx + s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vW; varying vec2 vFx; uniform sampler2D uGlow; uniform vec4 uRect; uniform float uPower,uFlash,uHeat,uGlowK; uniform vec3 uRim;
      #ifdef INSTFX
      varying vec4 vI;
      #endif`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor=mix(roughnessFactor,.1,vFx.y);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.,.16,.1),uHeat*.55);
        #ifdef INSTFX
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.55,.85,1.),vI.z*.7); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.03),vI.w);
        #endif`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        vec3 gl=texture2D(uGlow,(vW.xz-uRect.xy)/uRect.zw).rgb*uGlowK;
        totalEmissiveRadiance+=diffuseColor.rgb*gl*(.35+.65*clamp(normal.y*.5+.6,0.,1.))*exp(-max(vW.y,0.)*.28);
        totalEmissiveRadiance+=diffuseColor.rgb*vFx.x*uPower*2.2;
        float rim=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
        totalEmissiveRadiance+=rim*(uRim*.16+gl*.5)*(diffuseColor.rgb+.25);
        totalEmissiveRadiance+=vec3(1.)*uFlash*.6+vec3(1.,.15,.05)*uHeat*uHeat*.5;
        #ifdef INSTFX
        totalEmissiveRadiance+=vI.y*.65; totalEmissiveRadiance+=diffuseColor.rgb*vFx.x*2.2;
        #endif`);
  };
  m.customProgramCacheKey = () => 'toy' + instFx;
  return m;
}

const C = new THREE.Color(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler();
export class Build {
  constructor() { this.parts = []; }
  // o: p位置 r旋转 s缩放 glow发光 gloss高光 limb脚(±1)
  add(g, color, o = {}) {
    g = g.clone(); g.deleteAttribute('uv'); g.deleteAttribute('uv1');
    const n = g.attributes.position.count;
    if (!g.index) g.setIndex([...Array(n).keys()]);
    const s = o.s === undefined ? [1, 1, 1] : typeof o.s === 'number' ? [o.s, o.s, o.s] : o.s, p = o.p || [0, 0, 0], r = o.r || [0, 0, 0];
    g.applyMatrix4(M.compose(new THREE.Vector3(...p), Q.setFromEuler(E.set(...r)), new THREE.Vector3(...s)));
    const c = new Float32Array(n * 3), f = new Float32Array(n * 3), pos = g.attributes.position;
    for (let i = 0; i < n; i++) {
      C.set(typeof color === 'function' ? color(pos.getX(i), pos.getY(i), pos.getZ(i)) : color);
      c.set([C.r, C.g, C.b], i * 3); f.set([o.glow || 0, o.gloss ?? 0.25, o.limb || 0], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setAttribute('aFx', new THREE.BufferAttribute(f, 3));
    this.parts.push(g); return this;
  }
  geo() { const g = mergeGeometries(this.parts); g.computeBoundingSphere(); return g; }
}
const memo = {}; const mk = (k, f) => memo[k] ||= f();
export const sph = (d = 20) => mk('s' + d, () => new THREE.SphereGeometry(1, d, Math.ceil(d * 0.7)));
export const cyl = (a = 1, b = 1, d = 24) => mk('c' + [a, b, d], () => new THREE.CylinderGeometry(a, b, 1, d));
export const cone = (d = 18) => mk('k' + d, () => new THREE.ConeGeometry(1, 1, d));
export const tor = (t = 0.2, arc = Math.PI * 2, d = 28) => mk('t' + [t, arc, d], () => new THREE.TorusGeometry(1, t, 8, d, arc));
export const cap = (r, h) => mk('p' + [r, h], () => new THREE.CapsuleGeometry(r, h, 5, 14));
export const box = (w, h, d, r = 0.08) => mk('b' + [w, h, d, r], () => new RoundedBoxGeometry(w, h, d, 3, r));
export const lathe = (pts, d = 28) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), d);
export function starGeo(R = 1, r = 0.5, depth = 0.3, n = 5) {
  const s = new THREE.Shape(); for (let i = 0; i < n * 2; i++) { const a = i * Math.PI / n + Math.PI / 2, q = i % 2 ? r : R; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); }
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: 0.08 * R, bevelThickness: 0.08 * R, bevelSegments: 2 }); g.translate(0, 0, -depth / 2); return g;
}
