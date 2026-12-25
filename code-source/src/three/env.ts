import * as THREE from 'three'
import { UltraHDRLoader } from 'three/examples/jsm/loaders/UltraHDRLoader.js'
import { GroundedSkybox } from 'three/examples/jsm/objects/GroundedSkybox.js'

/* Décors photographiés à 360°, Poly Haven, CC0. `h` : hauteur de l'appareil photo, en mètres ; sert à projeter le sol sous la voiture. */
export type Decor = 'atelier' | 'ville' | 'montagne' | 'carriere' | 'studio'
interface D { n: string; f?: string; h: number; r: number; exp: number; ombre: number; soleil: [number, number, number]; i: number; c: string; boites: number }
export const DECORS: Record<Decor, D> = {
  atelier: { n: 'Atelier', f: 'autoshop-01', h: 1.6, r: 22, exp: 1.0, ombre: .55, soleil: [-.3, .94, .19], i: .9, c: '#fff6e8', boites: 1 },
  ville: { n: 'Ville', f: 'palermo-square', h: 1.7, r: 45, exp: .95, ombre: .5, soleil: [.12, 1, .1], i: .7, c: '#ffffff', boites: 0 },
  montagne: { n: 'Montagne', f: 'kiara-5-noon', h: 1.7, r: 70, exp: 1.0, ombre: .72, soleil: [.466, .779, .419], i: 3.6, c: '#fff7ea', boites: 0 },
  carriere: { n: 'Carrière', f: 'quarry-02', h: 1.7, r: 70, exp: 1.0, ombre: .7, soleil: [.55, .734, .4], i: 2.8, c: '#ffe9c8', boites: 0 },
  studio: { n: 'Studio', h: 0, r: 0, exp: 1.05, ombre: .5, soleil: [.45, .85, .5], i: 1.4, c: '#fff4e2', boites: 1 },
}
export interface Env { id: Decor; env: THREE.Texture; fond: THREE.Texture | null; sol: GroundedSkybox | null }
const box = (s: THREE.Scene, k: number) => { const add = (w: number, h: number, i: number, p: [number, number, number]) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color('#fffaf2').multiplyScalar(i * k), side: THREE.DoubleSide, toneMapped: false })); m.position.set(...p); m.lookAt(0, 0, 0); s.add(m) }
  add(9, .8, 7, [0, 7, 2.6]); add(9, .6, 6, [0, 7, -2.6]); add(8, .28, 3.2, [0, 2.1, 9]); add(8, .28, 3.2, [0, 2.1, -9]); add(.7, 4, 2.5, [9, 3, 0]); add(.7, 4, 2.5, [-9, 3, 2]) }
/** Lumière et reflets tirés de la photo ; en intérieur on ajoute des boîtes à lumière, comme un photographe. */
export async function loadDecor(r: THREE.WebGLRenderer, id: Decor, fin: boolean): Promise<Env> {
  const d = DECORS[id]; if (!d.f) throw new Error('studio')
  const t = await new UltraHDRLoader().loadAsync(`env/${d.f}-${fin ? '4k' : '2k'}.jpg`) as THREE.Texture
  t.mapping = THREE.EquirectangularReflectionMapping; t.minFilter = THREE.LinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true
  const s = new THREE.Scene(), sph = new THREE.Mesh(new THREE.SphereGeometry(30, 48, 32), new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide, toneMapped: false })); sph.scale.x = -1; s.add(sph); if (d.boites) box(s, .8)
  const g = new THREE.PMREMGenerator(r), env = g.fromScene(s, 0, .1, 100).texture; g.dispose(); sph.geometry.dispose()
  const sol = new GroundedSkybox(t, d.h, d.r, 96); sol.position.y = d.h - .012; sol.renderOrder = -10; sol.raycast = () => {}; sol.name = 'decor'
  return { id, env, fond: t, sol }
}
/** Grain de fonderie et variations de brillance, calculés dans l'espace de la pièce : aucun dépliage de texture requis. */
export function grain(m: THREE.Material, amp: number, ech: number) { m.userData.grain = [amp, ech]; return applyGrain(m) }
export function applyGrain<T extends THREE.Material>(m: T): T {
  const g = m.userData.grain as [number, number] | undefined; if (!g) return m; const prev = m.onBeforeCompile.bind(m), pk = m.customProgramCacheKey.bind(m)
  m.onBeforeCompile = (s, r) => {
    prev(s, r); s.uniforms.uG = { value: new THREE.Vector2(g[0], g[1]) }
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vObj;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj=position;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vObj; uniform vec2 uG; uniform mat3 normalMatrix;
float gh(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float gn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(gh(i),gh(i+vec3(1,0,0)),f.x),mix(gh(i+vec3(0,1,0)),gh(i+vec3(1,1,0)),f.x),f.y),mix(mix(gh(i+vec3(0,0,1)),gh(i+vec3(1,0,1)),f.x),mix(gh(i+vec3(0,1,1)),gh(i+vec3(1,1,1)),f.x),f.y),f.z);}
float gf(vec3 p){return gn(p)*.6+gn(p*2.3)*.4;}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{vec3 q=vObj*uG.y;float fade=1.-smoothstep(.35,1.4,length(fwidth(q)));if(fade>0.){float e=.35,c=gf(q);vec3 d=vec3(gf(q+vec3(e,0,0))-c,gf(q+vec3(0,e,0))-c,gf(q+vec3(0,0,e))-c);vec3 v=normalMatrix*d;v-=normal*dot(v,normal);normal=normalize(normal-v*uG.x*fade);}}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=clamp(roughnessFactor+(gf(vObj*uG.y*.07)-.5)*.28,.05,1.);')
  }
  m.customProgramCacheKey = () => pk() + 'grain'; return m
}
