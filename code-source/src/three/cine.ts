import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { Reflector } from 'three/examples/jsm/objects/Reflector.js'
import { biblio, voiture3D } from './biblio'
import { moteurV8, type V8 } from './v8'
import { MAT, PB, box, collect, cyl, cylX, cylZ, gear, latheX, pipeX, sph, torusX, tube, v3, lerp, clamp, smooth, type Part, type V3 } from './util'

/* Séquence cinéma. Tout est calculé en direct à partir d'un temps t : on peut donc avancer, reculer, s'arrêter et regarder librement. */
export const DUREE = 56
export const CHAP: { t: number; n: string; h: string; p: string }[] = [
  { t: 0, n: 'Ombre', h: 'Audi RS Q8', p: 'Même V8 que la RS 6 : 4.0 TFSI biturbo.' },
  { t: 6.5, n: 'Lumière', h: '600 ch, 800 Nm', p: 'Transmission intégrale quattro, boîte automatique à 8 rapports.' },
  { t: 13, n: 'Sous la peau', h: 'Sous la peau', p: 'La carrosserie s’efface. Moteur, boîte, arbre central et ponts restent en place.' },
  { t: 21, n: 'Le V8', h: 'Huit cylindres en V, à 90°', p: '3 996 cm³, 86 mm d’alésage, 86 mm de course.' },
  { t: 28.5, n: 'Éclaté', h: 'Pièce par pièce', p: 'Culasses, arbres à cames, soupapes, pistons, bielles, vilebrequin.' },
  { t: 36.5, n: 'Combustion', h: '1-3-7-2-6-5-4-8', p: 'L’ordre d’allumage, au ralenti. Une explosion tous les quarts de tour.' },
  { t: 44.5, n: 'Turbos', h: 'Deux turbos au creux du V', p: 'Les gaz brûlés font un trajet très court : la réponse est plus vive.' },
  { t: 50.5, n: 'Retour', h: 'Tout se referme', p: '' },
]
type K = [number, number]
const piste = (k: K[], t: number, lin = false) => { if (t <= k[0][0]) return k[0][1]; for (let i = 1; i < k.length; i++) if (t < k[i][0]) { const u = (t - k[i - 1][0]) / (k[i][0] - k[i - 1][0]); return lerp(k[i - 1][1], k[i][1], lin ? u : smooth(u)) } return k[k.length - 1][1] }
/** états animés */
const P: Record<string, K[]> = {
  /* recul supplémentaire de la caméra sur un écran vertical */
  recul: [[0, 1.75], [3.39, 1.75], [3.4, 3.1], [6.49, 3.1], [6.5, 2.6], [13, 2.8], [19.4, 2.7], [21.6, 1.95], [28.5, 1.95], [31.6, 1.8], [34, 1.5], [36.5, 1.7], [44.49, 1.75], [44.5, 1.55], [50.49, 1.5], [50.5, 2.7], [56, 2.4]],
  cle: [[0, 0], [1.2, .04], [5.5, .17], [7.5, 1], [13, 1], [15, .62], [21, .8], [36.5, .8], [37.5, .3], [44, .3], [45, .55], [50.5, .6], [52.5, 1], [55, 1], [56, 0]],
  env: [[0, -2.5], [6.5, .4], [13, 1.5], [21, 2.6], [36.5, 4.4], [50.5, 5.9], [56, 7.1]],
  scan: [[13.6, 3.1], [19.6, -3.1], [50.7, -3.1], [53.6, 3.1]],
  spectre: [[13.6, 0], [14.4, 1], [21, .8], [22.6, 0], [50.5, 0], [50.7, 1], [53.6, .6], [54.2, 0]],
  phares: [[.6, 0], [1.0, .5], [1.15, .1], [1.4, 1], [13, 1], [14.5, .2], [52, .2], [53, 1], [55.4, 1], [56, 0]],
  feux: [[2.6, 0], [3, 1], [55.4, 1], [56, 0]],
  reste: [[21.6, 1], [22.8, 0], [50.4, 0], [50.5, 1]],
  cache: [[23.4, 0], [25.4, 1], [35, 1], [36.2, 0], [36.5, 1], [50.4, 1], [50.6, 0]],
  eclate: [[28.4, 0], [31.4, 1], [33.6, 1.02], [36.2, 0]],
  coque: [[36.9, .75], [39.2, -.35], [44.2, -.35], [44.5, .75]],
  coqueF: [[36.9, 0], [37.4, 1], [44.2, 1], [44.5, 0]],
  chaud: [[21, .04], [24, .1], [28, .05], [36.5, .1], [44, .5], [46, 1.25], [50, 1.5], [51, .5], [56, .3]],
  flux: [[45, 0], [46.2, 1], [50, 1], [50.4, 0]],
  noir: [[0, 1], [1, 0], [21.45, 0], [44.3, 0], [44.5, 1], [44.75, 0], [50.3, 0], [50.5, 1], [50.9, 0], [55.2, 0], [56, 1]],
}
export const REGIME: K[] = [[0, 0], [2.2, 0], [2.6, 1500], [3.4, 760], [9, 760], [10, 3600], [11.6, 900], [13, 760], [28.4, 760], [29.4, 160], [36, 160], [37, 58], [44, 58], [44.6, 1800], [46.5, 5600], [48, 6400], [50, 4200], [50.6, 900], [53.4, 900], [54.2, 4200], [55.4, 1300], [56, 0]]
/** plans : [début, position, cible, focale verticale] ; un plan enchaîne ses clés, un nouveau plan coupe net */
type Cle = [number, V3, V3, number]
const E: V3 = [1.44, .5, 0]
const PLANS: Cle[][] = [
  [[0, [4.2, .62, 3.5], [1.7, .72, .3], 24], [3.4, [4.9, .5, 1.6], [1.9, .72, 0], 24]],
  [[3.4, [-.6, 1.05, 5.6], [.2, .8, 0], 27], [6.5, [1.6, .95, 5.5], [.3, .78, 0], 27]],
  [[6.5, [5.6, .75, 4.2], [.2, .72, 0], 27], [10.2, [6.2, 1.35, 1.2], [.2, .7, 0], 27], [13, [5.2, 1.7, -4.4], [.1, .68, 0], 27]],
  [[13, [1.5, 1.15, 7.4], [0, .72, 0], 28], [17, [-2.6, 1.9, 6.4], [0, .66, 0], 28], [19.4, [3.6, 2.3, 4.8], [.3, .6, 0], 28], [21.6, [3.1, 1.35, 1.9], E, 26], [23.4, [2.9, 1.15, .95], [1.44, .62, 0], 26], [26, [2.35, 1.5, -.95], [1.44, .66, 0], 27], [28.5, [3.25, 1.2, -1.75], [1.44, .68, 0], 28]],
  [[28.5, [3.25, 1.2, -1.75], [1.44, .68, 0], 28], [31.6, [4.1, 1.75, 1.6], [1.42, .82, 0], 31], [34.2, [2.2, 1.55, 3.3], [1.42, .8, 0], 31], [36.5, [2.75, 1.12, 1.5], [1.44, .6, 0], 27]],
  [[36.5, [2.75, 1.12, 1.5], [1.44, .6, 0], 27], [39.6, [2.45, .92, .85], [1.44, .55, 0], 27], [42, [1.75, .74, 1.28], [1.42, .54, 0], 25], [44.5, [1.0, .95, 1.15], [1.44, .54, 0], 25]],
  [[44.5, [2.12, 1.22, .5], [1.45, .86, 0], 27], [47.5, [1.55, 1.42, -.62], [1.42, .83, 0], 28], [50.5, [.78, 1.18, -.42], [1.42, .84, 0], 29]],
  [[50.5, [-3.1, 1.3, 5.6], [.1, .75, 0], 28], [53.4, [-5.4, .95, 3.4], [-.2, .72, 0], 27], [56, [-6.0, .72, 1.5], [-.3, .74, 0], 27]],
]
const NOISE = `float h3(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}`
interface Coupe { s: { value: number }; g: { value: number }; axe: number; roues?: { value: THREE.Vector4[] }; c: string; l?: number }
/** efface la matière au-delà d'un plan mobile, avec un liseré incandescent */
function fond(m: THREE.Material, u: Coupe) {
  const a = m.onBeforeCompile.bind(m), k = m.customProgramCacheKey.bind(m)
  m.onBeforeCompile = (s, r) => { a(s, r); s.uniforms.uS = u.s; s.uniforms.uGl = u.g; if (u.roues) s.uniforms.uR = u.roues
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <project_vertex>', '#include <project_vertex>\nvW=(modelMatrix*vec4(transformed,1.)).xyz;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW;uniform float uS,uGl;${u.roues ? 'uniform vec4 uR[4];' : ''}\n${NOISE.replace(/h3/g, 'dh').replace(/n3/g, 'dn')}\nfloat bord=0.;`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n{float q=${['vW.x', 'vW.y', 'vW.z'][u.axe]}-uS+(dn(vW*${u.l ? 26 : 9}.)-.5)*${u.l ? '.05' : '.16'}+(dn(vW*${u.l ? 90 : 38}.)-.5)*${u.l ? '.015' : '.05'};bool gd=false;${u.roues ? 'for(int i=0;i<4;i++)if(length(vW.xy-uR[i].xy)<uR[i].w&&vW.z*uR[i].z>.58)gd=true;' : ''}if(!gd){if(q>0.)discard;bord=smoothstep(-${(u.l ?? .09).toFixed(3)},0.,q)*uGl;}}`)
      .replace('#include <opaque_fragment>', `outgoingLight+=${u.c}*bord*bord*5.;\n#include <opaque_fragment>`) }
  m.customProgramCacheKey = () => k() + 'fond' + u.axe + (u.roues ? 'r' : '') + u.c; return m
}
/** silhouette lumineuse laissée par la matière effacée */
const spectre = (u: Coupe, o: { value: number }, c: string, f = 1) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uS: u.s, uO: o, uC: { value: new THREE.Color(c) }, uF: { value: f }, uR: u.roues ?? { value: [0, 0, 0, 0].map(() => new THREE.Vector4(99, 99, 1, 0)) } },
  vertexShader: 'varying vec3 vW,vN,vV;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;vN=normalize(mat3(modelMatrix)*normal);vV=normalize(cameraPosition-w.xyz);gl_Position=projectionMatrix*viewMatrix*w;}',
  fragmentShader: `varying vec3 vW,vN,vV;uniform float uS,uO,uF;uniform vec3 uC;uniform vec4 uR[4];void main(){float q=${['vW.x', 'vW.y', 'vW.z'][u.axe]}-uS;if(q<0.)discard;for(int i=0;i<4;i++)if(length(vW.xy-uR[i].xy)<uR[i].w&&vW.z*uR[i].z>.58)discard;float f=pow(1.-abs(dot(normalize(vN),normalize(vV))),3.2);float e=exp(-q*2.2);gl_FragColor=vec4(uC*(f*.62*uF+.012*uF+e*.12*f),1.)*uO;}` })

export class Cine {
  r: THREE.WebGLRenderer; scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(27, 1, .05, 90); ctl: OrbitControls; comp!: EffectComposer; bloom!: UnrealBloomPass; fin!: ShaderPass
  t = 0; joue = false; libre = false; theta = 0; rpm = 0; pret = false; onT: (t: number) => void = () => {}
  v8!: V8; private host: HTMLElement; private eng = new THREE.Group(); private car = new THREE.Group(); private reste = new THREE.Group(); private raf = 0; private last = 0; private ro: ResizeObserver; private mobile = innerWidth < 900; private mort = false
  private uCar: Coupe = { s: { value: 9 }, g: { value: 1 }, axe: 0, roues: { value: [] }, c: 'vec3(1.,.42,.08)' }; private uEng: Coupe = { s: { value: 9 }, g: { value: .9 }, axe: 1, l: .02, c: 'vec3(1.,.5,.12)' }; private oS = { value: 0 }; private oE = { value: 0 }
  private key!: THREE.SpotLight; private rim!: THREE.DirectionalLight; private bay!: THREE.PointLight; private face!: THREE.PointLight; private barres!: THREE.Group; private flares: { m: THREE.Sprite; k: string; b: number }[] = []; private flux: { im: THREE.InstancedMesh; tab: THREE.Vector3[]; n: number; sp: number }[] = []; private brume: THREE.Sprite[] = []; private sol!: Reflector; private explo: { p: Part; b: THREE.Vector3; e: THREE.Vector3; st: number }[] = []; private resteM: THREE.Material[] = []; paint: THREE.MeshPhysicalMaterial[] = []; private lev = 1
  constructor(h: HTMLElement, private fixe?: [number, number]) {
    this.host = h; const r = this.r = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: !!fixe }); r.setPixelRatio(fixe ? 1 : Math.min(devicePixelRatio, this.mobile ? 1.6 : 1.75)); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.32; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap
    r.domElement.style.cssText = 'display:block;width:100%;height:100%;touch-action:none;outline:none'; h.appendChild(r.domElement); this.ctl = new OrbitControls(this.cam, r.domElement); Object.assign(this.ctl, { enableDamping: true, dampingFactor: .07, enabled: false, minDistance: .5, maxDistance: 11, maxPolarAngle: Math.PI * .497, enablePan: false })
    this.studio(); this.ro = new ResizeObserver(() => this.taille()); this.ro.observe(h)
  }
  /* ---- plateau ---- */
  private studio() {
    const s = new THREE.Scene(), add = (w: number, h: number, i: number, p: V3, c = '#ffffff') => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: THREE.DoubleSide })); m.position.set(...p); m.lookAt(0, 0, 0); s.add(m) }
    s.background = new THREE.Color('#050607'); add(16, .55, 15, [0, 6.5, 3.4]); add(16, .4, 10, [0, 6.5, -3.4], '#eaf3ff'); add(12, .22, 9, [0, 1.9, 10], '#fff3e2'); add(12, .3, 6, [0, 3, -10], '#dfeaff'); add(.5, 6, 9, [10, 3.2, 3]); add(.4, 6, 7, [-10, 3.2, -3], '#ffd9b0'); add(5, 2.4, 1.1, [7, 4, -7], '#bcd3ff')
    const g = new THREE.PMREMGenerator(this.r); this.scene.environment = g.fromScene(s, .012).texture; g.dispose(); this.scene.background = new THREE.Color('#030404'); this.scene.fog = new THREE.FogExp2('#030404', .022)
    const k = this.key = new THREE.SpotLight('#fff4e6', 0, 22, .62, .85, 1.6); k.position.set(2.5, 7.5, 3.2); k.target.position.set(0, .3, 0); k.castShadow = true; k.shadow.mapSize.setScalar(this.mobile && !this.fixe ? 1024 : 2048); k.shadow.bias = -.0006; k.shadow.normalBias = .02; k.shadow.radius = 5; this.rim = new THREE.DirectionalLight('#9ec4ff', 0); this.rim.position.set(-5, 3.2, -5); this.bay = new THREE.PointLight('#ffb27a', 0, 3.2, 1.7); this.bay.position.set(1.4, 1.5, .5); const fr = this.face = new THREE.PointLight('#e9f1ff', 0, 6, 1.5); fr.position.set(3.6, 1.7, 1.6); this.scene.add(k, k.target, this.rim, this.bay, fr)
    /* sol laqué : reflet flou qui s'éteint avec la distance */
    const q = this.sol = new Reflector(new THREE.CircleGeometry(16, 64), { textureWidth: this.mobile && !this.fixe ? 512 : 1024, textureHeight: this.mobile && !this.fixe ? 512 : 1024, clipBias: .001, multisample: 0, color: 0xffffff, shader: { name: 'sol', uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, uL: { value: 1 } }, vertexShader: 'uniform mat4 textureMatrix;varying vec4 vU;varying vec3 vP;void main(){vU=textureMatrix*vec4(position,1.);vec4 w=modelMatrix*vec4(position,1.);vP=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
      fragmentShader: `uniform sampler2D tDiffuse;uniform float uL;varying vec4 vU;varying vec3 vP;${NOISE}
void main(){vec2 u=vU.xy/vU.w;float g=n3(vec3(vP.xz*2.2,0.))*.6+n3(vec3(vP.xz*7.,3.))*.4;float d=length(vP.xz);float b=.0016+.0065*g;float a=h3(vec3(gl_FragCoord.xy*.71,1.))*6.283;vec2 jt=vec2(cos(a),sin(a))*b*.7;vec3 c=vec3(0.);float w=0.;for(int i=-3;i<=3;i++)for(int j=-2;j<=2;j++){float k=exp(-float(i*i+j*j)*.16);c+=texture2D(tDiffuse,u+jt+vec2(float(j)*b*.55,float(i)*b)).rgb*k;w+=k;}c/=w;
float fr=pow(1.-clamp(normalize(cameraPosition-vP).y,0.,1.),3.);vec3 o=min(c,vec3(3.))*(.16+.5*fr)*(1.-.35*g);o+=vec3(.010,.0115,.0125)*uL*(.6+.8*g)*exp(-d*.22);gl_FragColor=vec4(mix(vec3(.0012,.0016,.0016),o,exp(-d*d*.012)),1.);}` } as never })
    q.rotation.x = -Math.PI / 2; this.scene.add(q); const sh = new THREE.Mesh(new THREE.PlaneGeometry(14, 14).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: .55 })); sh.position.y = .002; sh.receiveShadow = true; this.scene.add(sh)
    /* rampes de néon visibles dans le champ */
    const b = this.barres = new THREE.Group(); for (const z of [-1, 1]) { const m = new THREE.Mesh(new THREE.BoxGeometry(9, .045, .045), new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false })); m.position.set(0, 3.5, z * 2.6); b.add(m) } for (let i = 0; i < 5; i++) { const m = new THREE.Mesh(new THREE.BoxGeometry(.04, 3.2, .04), new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false })); m.position.set(-8.5, 1.6, -4 + i * 2); b.add(m) } this.scene.add(b)
    const hz = (c1: string) => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d')!, g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, c1); g.addColorStop(.25, c1.replace('1)', '.28)')); g.addColorStop(1, c1.replace('1)', '0)')); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c) }
    const T = hz('rgba(255,255,255,1)'); for (let i = 0; i < 9; i++) { const p = new THREE.Sprite(new THREE.SpriteMaterial({ map: T, color: '#7f93a0', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); p.scale.set(5 + i % 3 * 1.6, 1.5 + i % 2 * .6, 1); p.position.set(Math.cos(i * 2.4) * (2 + i * .5), .35 + (i % 3) * .12, Math.sin(i * 2.4) * (2.4 + i * .3)); p.userData.x = p.position.x; this.brume.push(p); this.scene.add(p) }
    const fl = (k: string, c: string, x: number, y: number, z: number, w: number, h: number, b: number) => { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: T, color: c, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); m.position.set(x, y, z); m.scale.set(w, h, 1); this.flares.push({ m, k, b }); this.scene.add(m) }
    for (const z of [-1, 1]) { fl('phares', '#e6f2ff', 2.36, .868, z * .7, .2, .05, .9); fl('phares', '#cfe4ff', 2.3, .875, z * .79, .5, .09, .5); fl('phares', '#9cc4ff', 2.38, .868, z * .74, 1.5, .06, .16); fl('feux', '#ff1a10', -2.5, 1.085, z * .62, .6, .07, 1.1); fl('feux', '#ff1a10', -2.46, 1.08, z * .84, .3, .1, 1.0) } fl('feux', '#ff1a10', -2.52, 1.085, 0, 1.3, .05, .7)
    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }), c = this.comp = new EffectComposer(this.r, rt); c.addPass(new RenderPass(this.scene, this.cam)); c.addPass(new ShaderPass({ uniforms: { tDiffuse: { value: null } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 u;uniform sampler2D tDiffuse;void main(){vec3 c=texture2D(tDiffuse,u).rgb;c.r=c.r>=0.?min(c.r,7.):0.;c.g=c.g>=0.?min(c.g,7.):0.;c.b=c.b>=0.?min(c.b,7.):0.;gl_FragColor=vec4(c,1.);}' })); this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .38, .62, .92); c.addPass(this.bloom); c.addPass(new OutputPass())
    this.fin = new ShaderPass({ uniforms: { tDiffuse: { value: null }, uN: { value: 1 }, uT: { value: 0 } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec2 u;uniform sampler2D tDiffuse;uniform float uN,uT;float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233))+uT)*43758.5453);}
void main(){vec2 d=u-.5;float r=dot(d,d);vec3 c=vec3(texture2D(tDiffuse,u-d*r*.010).r,texture2D(tDiffuse,u).g,texture2D(tDiffuse,u+d*r*.010).b);c=mix(c,c*c*(3.-2.*c),.22);float l=dot(c,vec3(.3,.6,.1));c+=vec3(-.006,.003,.010)*(1.-l)*smoothstep(0.,.1,l)+vec3(.012,.004,-.010)*l;c*=1.-r*.95;c+=(h(gl_FragCoord.xy)-.5)*.018;gl_FragColor=vec4(c*(1.-uN),1.);}` }); c.addPass(this.fin)
  }
  async charge(onP: (k: number) => void) {
    const f = (await biblio()).find(x => x.i === 'audi-q8')!; f.l = 5.012; const pr = [0, 0], step = () => onP(pr[0] * .55 + pr[1] * .45), base = (window as unknown as { LIB?: string }).LIB
    const [a, v] = await Promise.all([voiture3D(f, k => { pr[0] = k; step() }, undefined, base), moteurV8(k => { pr[1] = k; step() })]); if (this.mort) return; this.v8 = v
    /* voiture */
    const L: THREE.Mesh[] = []; a.root.traverse(o => (o as THREE.Mesh).isMesh && L.push(o as THREE.Mesh)); const W = [[1.567, .392, 1], [1.567, .392, -1], [-1.476, .392, 1], [-1.476, .392, -1]].map(w => new THREE.Vector4(w[0], w[1], w[2], .41)); this.uCar.roues!.value = W
    const seen = new Set<THREE.Material>(), sp = spectre(this.uCar, this.oS, '#8fc6ff', .8), sv = spectre(this.uCar, this.oS, '#8fc6ff', .35)
    for (const m of L) { const q = m.material as THREE.MeshPhysicalMaterial; if (!seen.has(q)) { seen.add(q); if (q.name === 'Metallic') { const p = new THREE.MeshPhysicalMaterial({ color: '#5d6266', metalness: .55, roughness: .36, clearcoat: 1, clearcoatRoughness: .03, side: THREE.DoubleSide }); p.name = 'Metallic'; seen.add(p); this.paint.push(p); fond(p, this.uCar); q.userData.p = p } else { if (q.name.startsWith('glass')) { q.color.set('#0a0d0f'); q.opacity = .74; q.metalness = 0; q.roughness = .03; q.envMapIntensity = 1.3 } if (q.name === 'material_5') { q.color.set('#0b0c0d'); q.roughness = .35; q.metalness = .1 } if (q.name === 'material_0') { q.roughness = .32; q.metalness = .25 } q.roughness = Math.max(.1, q.roughness); if (q.map) q.map.anisotropy = 8; fond(q, this.uCar) } }
      if (q.userData.p) m.material = q.userData.p; const g = q.name.startsWith('glass'); m.castShadow = !g; m.receiveShadow = !g; if (q.userData.p || g) { const h = new THREE.Mesh(m.geometry, q.userData.p ? sp : sv); h.renderOrder = 4; h.userData.sp = true; this.car.add(h) } }
    L.forEach(m => this.car.add(m)); this.scene.add(this.car)
    /* moteur : l'avant du V8 est en −x dans son repère, en +x dans la voiture */
    this.eng.rotation.y = Math.PI; this.eng.position.set(1.44, .42, 0); this.eng.add(v.root); this.scene.add(this.eng)
    const vu = new Map<THREE.Material, THREE.Material>(), se = spectre(this.uEng, this.oE, '#7fb4e8', .11)
    for (const p of v.parts) { const d = p.userData.part, ms: THREE.Mesh[] = []; p.traverse(o => (o as THREE.Mesh).isMesh && ms.push(o as THREE.Mesh)); for (const m of ms) { m.castShadow = m.receiveShadow = true; if (d.shell && !(m as THREE.InstancedMesh).isInstancedMesh) { const b = m.material as THREE.Material; let n = vu.get(b); if (!n) { n = b.clone(); n.onBeforeCompile = b.onBeforeCompile; n.customProgramCacheKey = b.customProgramCacheKey; fond(n, this.uEng); vu.set(b, n) } m.material = n; if (/bloc|culasse|couvre|carter/.test(d.id)) { const h = new THREE.Mesh(m.geometry, se); h.matrixAutoUpdate = m.matrixAutoUpdate; h.matrix.copy(m.matrix); h.position.copy(m.position); h.renderOrder = 4; m.parent!.add(h) } } } this.explo.push({ p, b: d.base.clone(), e: d.explode.clone(), st: d.step }) }
    this.transmission(); this.gaz(); this.pret = true; this.taille(); this.pose(this.t, 0); this.r.compile(this.scene, this.cam)
  }
  /** boîte, arbre central, ponts, échappement, liaisons au sol, refroidissement */
  private transmission() {
    const al = MAT.aluCast, g = this.reste, P0 = new PB(), y = .42
    P0.m(latheX([[.12, .27], [.198, .262], [.205, .24], [.196, .16], [.155, .06], [.142, -.12], [.132, -.3], [.105, -.4], [.098, -.47], [.05, -.5]], 48), al, .92, y - .02, 0); for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; P0.m(cylX(.0085, .02, 6), MAT.steel, 1.185, y - .02 + Math.cos(a) * .19, Math.sin(a) * .19) } for (let i = 0; i < 7; i++) P0.m(torusX(.15 - i * .003, .006, 8, 48), al, .98 - i * .075, y - .02, 0); P0.m(box(.42, .07, .24, .015), MAT.dark, .84, y - .165, 0).m(box(.16, .08, .1, .02), al, .62, y + .1, 0).m(cylX(.082, .13, 36), al, .4, y - .02, 0)
    P0.m(latheX([[.03, -.42], [.034, -.4], [.034, .4], [.05, .42]], 24), MAT.dark, 1.02, y - .1, -.215).m(sph(.095, 28, 18), al, 1.52, y - .1, -.215).m(cylZ(.07, .16, 28), al, 1.52, y - .1, -.2)
    P0.m(cylX(.036, 1.62, 28), MAT.steel, -.46, y - .03, 0); for (const x of [.33, -.46, -1.25]) P0.m(cylX(.054, .05, 28), MAT.dark, x, y - .03, 0).m(gear(.056, 24, .014), MAT.steel, x + .035, y - .03, 0); P0.m(box(.05, .05, .22, .01), MAT.dark, -.46, y - .055, 0)
    P0.m(sph(.128, 32, 20), al, -1.476, y - .03, 0).m(cylX(.075, .2, 32, .1), al, -1.33, y - .03, 0).m(cylZ(.1, .26, 36), al, -1.476, y - .03, 0); for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283; P0.m(cyl(.007, .012, 6), MAT.steel, -1.476 + Math.cos(a) * .115, y - .03 + Math.sin(a) * .115, .135, Math.PI / 2) } for (let i = 0; i < 6; i++) P0.m(torusX(.108, .005, 8, 40), al, -1.52 + i * .018, y - .03, 0, 0, Math.PI / 2, 0)
    for (const x of [1.567, -1.476]) for (const z of [-1, 1]) { const yc = .392, zi = x > 0 ? .14 : .16; P0.m(tube([[x, y - (x > 0 ? .1 : .03), z * zi], [x, yc, z * .74]], .0165, 8, 16), MAT.steel); for (const q of [zi + .07, .66]) for (let i = 0; i < 5; i++) P0.m(new THREE.TorusGeometry(.043 - i * .004 * (q > .5 ? -1 : 1) - (q > .5 ? .016 : 0), .008, 8, 28), MAT.rubber, x, lerp(y - .1, yc, q), z * (q + i * .013))
      const bras = (a: V3, b: V3, r = .017) => P0.m(tube([a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - .012, (a[2] + b[2]) / 2], b], r, 12, 14), MAT.alu).m(sph(r * 1.7, 16, 12), MAT.dark, ...a).m(sph(r * 1.7, 16, 12), MAT.dark, ...b)
      bras([x + .2, .27, z * .34], [x, .25, z * .74]); bras([x - .2, .27, z * .34], [x, .25, z * .74]); bras([x + .1, .62, z * .46], [x, .6, z * .72], .013); bras([x - .12, .62, z * .46], [x, .6, z * .72], .013); P0.m(box(.075, .4, .05, .02), MAT.aluCast, x, .42, z * .745)
      P0.m(cyl(.062, .2, 32), MAT.rubber, x - (x > 0 ? .1 : .12), .74, z * .56).m(cyl(.068, .05, 32), MAT.dark, x - (x > 0 ? .1 : .12), .86, z * .56).m(cyl(.034, .4, 24), MAT.steel, x - (x > 0 ? .1 : .12), .48, z * .57).m(new THREE.TorusGeometry(.064, .006, 8, 32).rotateX(Math.PI / 2), MAT.dark, x - (x > 0 ? .1 : .12), .7, z * .56) }
    for (const x of [1.62, -1.5]) P0.m(box(.09, .06, .86, .02), MAT.dark, x + .12, .25, 0).m(box(.09, .06, .86, .02), MAT.dark, x - .2, .25, 0)
    /* ligne d'échappement double */
    const ex = MAT.heat.clone() as THREE.MeshStandardMaterial; ex.color.set('#857c75'); ex.metalness = .9; ex.roughness = .46
    for (const z of [-1, 1]) { P0.m(tube([[1.02, y - .1, z * .21], [.8, .27, z * .24], [.4, .23, z * .2], [-.2, .225, z * .13], [-.9, .235, z * .14], [-1.25, .25, z * .22], [-1.62, .33, z * .28], [-1.95, .36, z * .3]], .034, 90, 22), ex).m(latheX([[.036, -.17], [.066, -.12], [.07, 0], [.066, .12], [.036, .17]], 36), ex, .72, .262, z * .235, 0, .08 * z).m(tube([[-2.02, .37, z * .3], [-2.25, .37, z * .55], [-2.44, .37, z * .62]], .034, 24, 22), ex); P0.m(pipeX(.062, .054, .12, 40).scale(1, .78, 1.35), MAT.black, -2.45, .37, z * .62) }
    P0.m(box(.62, .11, .3, .05), ex, -.42, .235, 0).m(box(.34, .2, .98, .08), ex, -2.02, .36, 0)
    /* refroidissement */
    P0.m(box(.045, .5, .78, .008), MAT.dark, 2.18, .64, 0); for (let i = 0; i < 34; i++) P0.m(box(.05, .0045, .74), MAT.alu, 2.18, .41 + i * .014, 0); for (const z of [-1, 1]) P0.m(box(.06, .5, .05, .012), MAT.plastic, 2.18, .64, z * .4).m(box(.1, .2, .3, .02), MAT.alu, 2.2, .42, z * .66).m(tube([[2.13, z > 0 ? .84 : .46, z * .34], [2.02, z > 0 ? .86 : .46, z * .28], [1.86, z > 0 ? .8 : .5, z * .14], [1.75, z > 0 ? .72 : .56, z * .06]], .021, 40, 16), MAT.rubber).m(box(.26, .16, .3, .04), MAT.plastic, 1.98, .92, z * .32).m(tube([[1.79, .845, z * .19], [1.86, .87, z * .24], [1.9, .9, z * .3]], .035, 18, 20), MAT.plastic)
    P0.m(box(.62, .24, .95, .09), MAT.black, -.98, .5, 0)
    const p = P0.build('_'); p.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) { m.castShadow = m.receiveShadow = true; const b = m.material as THREE.MeshStandardMaterial, n = b.clone(); n.onBeforeCompile = b.onBeforeCompile; n.customProgramCacheKey = b.customProgramCacheKey; m.material = n; this.resteM.push(n) } }); g.add(p); this.scene.add(g); void collect
  }
  private gaz() { const g = new THREE.SphereGeometry(.0034, 8, 6); for (const f of this.v8.flows) { if (f.kind !== 'gaz' && f.kind !== 'air') continue; const n = Math.round((f.n ?? 20) * 3.4), c = f.kind === 'gaz' ? new THREE.Color(3.4, 1.0, .2) : new THREE.Color(.3, .95, 2.3), im = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ color: c, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, toneMapped: false }), n); im.frustumCulled = false; im.visible = false; im.renderOrder = 7; this.v8.root.add(im); this.flux.push({ im, tab: f.c.getSpacedPoints(140), n, sp: f.kind === 'gaz' ? 1.2 : .75 }) } }
  /* ---- temps ---- */
  private format() { const a = this.cam.aspect; return a >= 1.45 ? 1 : lerp(piste(P.recul, this.t) * 1.08, 1, clamp((a - .46) / .99, 0, 1) ** .72) }
  camera(t: number) {
    let S = PLANS[0]; for (const p of PLANS) if (t >= p[0][0]) S = p; const n = S.length; let i = 0; while (i < n - 2 && t > S[i + 1][0]) i++; const a = S[i], b = S[i + 1], u0 = clamp((t - a[0]) / (b[0] - a[0]), 0, 1), u = n === 2 ? u0 * .82 + smooth(u0) * .18 : u0
    const cr = (w: 1 | 2) => { const q = (k: number) => v3(...S[clamp(k, 0, n - 1)][w]); if (n === 2) return q(0).lerp(q(1), u); const c = new THREE.CatmullRomCurve3(S.map(s => v3(...s[w])), false, 'centripetal'); void c; const p0 = q(i - 1), p1 = q(i), p2 = q(i + 1), p3 = q(i + 2), T = (k: number) => S[clamp(k, 0, n - 1)][0], dt = b[0] - a[0], m1 = i === 0 ? v3() : p2.clone().sub(p0).multiplyScalar(dt / (T(i + 1) - T(i - 1))), m2 = i + 2 > n - 1 ? v3() : p3.clone().sub(p1).multiplyScalar(dt / (T(i + 2) - T(i))), u2 = u * u, u3 = u2 * u; return p1.multiplyScalar(2 * u3 - 3 * u2 + 1).add(m1.multiplyScalar(u3 - 2 * u2 + u)).add(p2.multiplyScalar(-2 * u3 + 3 * u2)).add(m2.multiplyScalar(u3 - u2)) }
    const p = cr(1), c = cr(2), k = this.format(); p.sub(c).multiplyScalar(k).add(c); p.y = Math.max(.24, p.y); this.cam.fov = lerp(a[3], b[3], smooth(u0)); const s = .006 * p.distanceTo(c); p.x += Math.sin(t * .9) * s; p.y += Math.sin(t * 1.3 + 1) * s * .6; this.cam.position.copy(p); this.ctl.target.copy(c); this.cam.lookAt(c); this.cam.updateProjectionMatrix()
  }
  /** place toute la scène à l'instant t */
  pose(t: number, dt: number) {
    const q = (k: string) => piste(P[k], t), cle = q('cle'), ec = q('eclate'), cq = q('coqueF'), ch = q('chaud'), ve = this.v8; this.rpm = piste(REGIME, t); this.theta += dt * this.rpm / 60 * Math.PI * 2
    this.key.intensity = 190 * cle; this.rim.intensity = .25 + 1.5 * cle; this.scene.environmentIntensity = .05 + .95 * cle; this.scene.environmentRotation.y = q('env'); const w = this.barres.visible = t < 13 || t > 50.6; if (w) this.barres.children.forEach((m, i) => { m.visible = i < 2 || t < 50; ((m as THREE.Mesh).material as THREE.MeshBasicMaterial).color.setScalar((i < 2 ? 2.4 : .55) * (.03 + .97 * cle)) }); (this.sol.material as THREE.ShaderMaterial).uniforms.uL.value = cle
    this.uCar.s.value = q('scan'); this.oS.value = q('spectre'); const ouvert = this.uCar.s.value < 3, plus = this.uCar.s.value < -3 && this.oS.value < .01; this.car.visible = !(t > 22.8 && t < 50.4); this.car.children.forEach(m => m.visible = m.userData.sp ? this.oS.value > .01 : !plus || t < 22.8)
    const rs = q('reste'); this.reste.visible = rs > .02 && ouvert; this.resteM.forEach(m => { const f = rs < .98; if (m.transparent !== f) { m.transparent = f; m.needsUpdate = true } m.opacity = rs }); this.eng.visible = ouvert
    this.uEng.s.value = cq > 0 ? q('coque') + .42 : 9; this.oE.value = cq; this.bay.intensity = (t > 21 && t < 50.4 ? 1 : 0) * (1.6 - cq * 1.2) + (t > 44.4 && t < 50.4 ? 1.6 : 0)
    this.face.intensity = t > 21 && t < 50.4 ? 7 * (1 - cq * .82) : 0
    const ca = q('cache'); this.explo.forEach(({ p, b, e, st }) => { const dl = clamp((ec * 1.35 - (st > 9 ? .16 : st > 5 ? .1 : 0)), 0, 1); p.position.copy(b).addScaledVector(e, smooth(dl) * (p === ve.cache ? 0 : .92)) }); ve.cache.position.y += ca * .75 + smooth(ec) * .25; ve.cache.position.x -= ca * .35; ve.cache.visible = ca < .97 || ec > .2
    ve.chaud.forEach(m => m.emissiveIntensity = ch * ch * .24); ve.uH.value = ch * ch * .22; ve.feuK.v = cq > 0 ? 3.2 : 0; ve.feu.forEach(f => f.visible = cq > .05); ve.update!({ theta: this.theta, t, dt, rpm: this.rpm, p: {} })
    const fx = q('flux'), M = new THREE.Matrix4(), v = v3(); this.flux.forEach(f => { f.im.visible = fx > .02; if (fx <= .02) return; (f.im.material as THREE.MeshBasicMaterial).opacity = fx; for (let i = 0; i < f.n; i++) { const u = (((i + .37 * Math.sin(i * 7.1)) / f.n + t * .32 * f.sp) % 1 + 1) % 1 * 139, k = Math.floor(u); v.lerpVectors(f.tab[k], f.tab[k + 1], u - k); const s = .7 + .6 * Math.abs(Math.sin(i * 12.9)); M.makeScale(s, s, s).setPosition(v.x + Math.sin(i * 5.3) * .006, v.y + Math.cos(i * 3.7) * .006, v.z + Math.sin(i * 9.1) * .006); f.im.setMatrixAt(i, M) } f.im.instanceMatrix.needsUpdate = true })
    const face = v3(), C = this.cam.position; this.flares.forEach(({ m, k, b }) => { const s = Math.sign(m.position.x); face.copy(C).sub(m.position).normalize(); (m.material as THREE.SpriteMaterial).opacity = q(k) * b * clamp(face.x * s * 1.5 + .12, 0, 1) * (this.car.visible ? 1 : 0); m.visible = (m.material as THREE.SpriteMaterial).opacity > .01 })
    this.brume.forEach((b, i) => { b.position.x = b.userData.x + Math.sin(t * .12 + i) * .9; (b.material as THREE.SpriteMaterial).opacity = (this.car.visible ? .03 : .012) * (.25 + cle) })
    this.bloom.strength = .34 - .06 * cq + .05 * fx; this.fin.uniforms.uT.value = t % 10; this.fin.uniforms.uN.value = this.libre ? 0 : q('noir'); if (!this.libre) this.camera(t)
  }
  image(t: number, dt: number) { this.t = t; this.pose(t, dt); this.comp.render(dt) }
  taille() { const [w, h] = this.fixe ?? [this.host.clientWidth, this.host.clientHeight]; if (!w || !h) return; this.r.setSize(w, h, false); this.comp.setPixelRatio(this.r.getPixelRatio()); this.comp.setSize(w, h); this.cam.aspect = w / h; this.cam.updateProjectionMatrix() }
  /** passe en observation libre : la scène reste figée à l'instant choisi, le moteur continue de tourner */
  setLibre(b: boolean) { this.libre = b; this.ctl.enabled = b; if (b) { this.joue = false; this.ctl.update() } }
  private moy = 16; private bas = 0
  start() { this.last = performance.now(); const L = (n: number) => { if (this.mort) return; this.raf = requestAnimationFrame(L); const e = n - this.last; this.last = n; if (!this.pret || document.hidden) return; const dt = Math.min(.06, e / 1000); this.moy = this.moy * .95 + e * .05
    if (this.moy > 34 && ++this.bas > 50 && this.lev > .55) { this.lev *= .82; this.bas = 0; this.moy = 20; this.r.setPixelRatio(Math.min(devicePixelRatio, this.mobile ? 1.6 : 1.75) * this.lev); this.taille() }
    if (this.joue) { this.t = Math.min(DUREE, this.t + dt); if (this.t >= DUREE) this.t = 0; this.onT(this.t) } if (this.libre) this.ctl.update(dt); this.pose(this.t, dt); this.comp.render(dt) }; this.raf = requestAnimationFrame(L) }
  stop() { this.mort = true; cancelAnimationFrame(this.raf); this.ro.disconnect(); this.ctl.dispose(); this.scene.traverse(o => (o as THREE.Mesh).geometry?.dispose()); this.comp.dispose(); this.r.dispose(); this.r.forceContextLoss(); this.r.domElement.remove() }
}
