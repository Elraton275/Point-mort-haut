import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { grain } from './env'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

export type V3 = [number, number, number]
export const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
export const rad = THREE.MathUtils.degToRad
export const clamp = THREE.MathUtils.clamp
export const lerp = THREE.MathUtils.lerp
export const smooth = (t: number) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t) }

/* ---------- matériaux ---------- */
const std = (color: string, metalness: number, roughness: number, extra: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ color, metalness, roughness, side: THREE.DoubleSide, ...extra })
export const MAT = {
  alu: std('#b4b8b8', .85, .42), aluCast: std('#8f9594', .6, .62), steel: std('#c6cbcc', .95, .25), dark: std('#3a3f41', .7, .5),
  iron: std('#5d5f5e', .75, .6), black: std('#17191a', .1, .6), rubber: std('#141515', 0, .92), plastic: std('#222627', .05, .55),
  copper: std('#b87343', .9, .35), brass: std('#c9a24a', .9, .35), heat: std('#7d5f4a', .8, .45), zinc: std('#c8b860', .8, .4),
  red: std('#9c2f22', .2, .5), blueHose: std('#33526b', .1, .6), gasket: std('#6f8b8f', .7, .4), oilf: std('#d9d9d2', .3, .5),
  belt: std('#1c1d1c', .05, .85), chain: std('#8d8b7c', .9, .35), spring: std('#4b6f8f', .5, .4), body: std('#4a5254', .25, .68), screen: new THREE.MeshStandardMaterial({ color: '#0c1211', roughness: .25, emissive: '#3f6a62', emissiveIntensity: .45, side: THREE.DoubleSide }),
  seat: std('#2a2b2a', 0, .85), fabric: std('#3b3a37', 0, .95), carbon: std('#1d1f20', .3, .35), disc: std('#a9abaa', .9, .38),
  plate: std('#c9cdc6', 0, .6), friction: std('#6a5a48', .1, .95), fuel: std('#3b3f3a', .1, .7),
  glass: new THREE.MeshPhysicalMaterial({ color: '#0d1417', metalness: 0, roughness: .04, transparent: true, opacity: .5, side: THREE.DoubleSide, envMapIntensity: 1.6 }),
  lens: new THREE.MeshPhysicalMaterial({ color: '#dfe8ea', metalness: .3, roughness: .08, emissive: '#cfe3ea', emissiveIntensity: .55, side: THREE.DoubleSide }),
  tail: new THREE.MeshPhysicalMaterial({ color: '#6d0f12', metalness: .1, roughness: .12, emissive: '#c3151b', emissiveIntensity: .55, side: THREE.DoubleSide }),
}
export type Mat = THREE.Material
for (const [k, m] of Object.entries(MAT)) m.name = k
for (const [k, a, e] of [['aluCast', .55, 420], ['iron', .7, 380], ['dark', .3, 600], ['black', .28, 700], ['plastic', .28, 700], ['rubber', .3, 500], ['heat', .4, 380], ['alu', .16, 900], ['body', .1, 800], ['friction', .5, 700], ['steel', .06, 900], ['carbon', .1, 900]] as const) grain(MAT[k], a, e)

/* ---------- pièce sélectionnable ---------- */
export interface PartMeta {
  id: string; n?: string; info?: { does: string; where: string; fails: string; r: string }; explode: THREE.Vector3; step: number
  /** coquille : coupée par le plan de coupe et rendue translucide en vue transparente */ shell: boolean
  /** masquée dans la vue mécanique */ skin: boolean
  /** mécanique ajoutée sous une vraie carrosserie : visible seulement quand on regarde dessous */ under?: boolean
  /** mécanique d'habillage fournie par le modèle : remplacée par la nôtre en vue technique */ own?: boolean
  hinge?: { o: THREE.Vector3; axis: THREE.Vector3; a: number; kind: 'porte' | 'capot' | 'coffre' }
  base: THREE.Vector3; baseQ: THREE.Quaternion
}
export type Part = THREE.Group & { userData: { part: PartMeta } }
interface Opt { n?: string; ex?: V3; step?: number; shell?: boolean; skin?: boolean; at?: V3; rot?: V3; hinge?: PartMeta['hinge'] }

/** Construit une pièce : les géométries sont fusionnées par matériau pour limiter les appels de rendu. */
export class PB {
  private bag = new Map<Mat, THREE.BufferGeometry[]>()
  private kids: THREE.Object3D[] = []
  m(g: THREE.BufferGeometry, mat: Mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
    let q = g.index ? g.toNonIndexed() : g.clone()
    for (const k of Object.keys(q.attributes)) if (k !== 'position' && k !== 'normal') q.deleteAttribute(k)
    if (!q.attributes.normal) q.computeVertexNormals()
    q.applyMatrix4(new THREE.Matrix4().compose(v3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), v3(sx, sy, sz)))
    q.clearGroups()
    if (!this.bag.has(mat)) this.bag.set(mat, [])
    this.bag.get(mat)!.push(q); g.dispose(); return this
  }
  add(o: THREE.Object3D) { this.kids.push(o); return this }
  build(id: string, o: Opt = {}): Part {
    const g = new THREE.Group() as Part
    for (const [mat, list] of this.bag) { const mesh = new THREE.Mesh(mergeGeometries(list, false)!, mat); mesh.castShadow = false; g.add(mesh) }
    this.kids.forEach(k => g.add(k))
    if (o.at) g.position.set(...o.at)
    if (o.rot) g.rotation.set(...o.rot)
    g.userData.part = { id, n: o.n, explode: v3(...(o.ex ?? [0, 0, 0])), step: o.step ?? 99, shell: !!o.shell, skin: !!o.skin, hinge: o.hinge, base: g.position.clone(), baseQ: g.quaternion.clone() }
    return g
  }
}

/* ---------- géométries de base, axe X = axe de rotation moteur ---------- */
export const box = (x: number, y: number, z: number, r = 0) => r ? new RoundedBoxGeometry(x, y, z, 2, Math.min(r, x / 2.01, y / 2.01, z / 2.01)) : new THREE.BoxGeometry(x, y, z)
export const cyl = (r: number, h: number, seg = 28, r2 = r, open = false) => new THREE.CylinderGeometry(r2, r, h, seg, 1, open)
export const cylX = (r: number, h: number, seg = 28, r2 = r, open = false) => cyl(r, h, seg, r2, open).rotateZ(-Math.PI / 2)
export const cylZ = (r: number, h: number, seg = 28, r2 = r) => cyl(r, h, seg, r2).rotateX(Math.PI / 2)
export const sph = (r: number, a = 20, b = 14) => new THREE.SphereGeometry(r, a, b)
export const torus = (R: number, r: number, a = 10, b = 40) => new THREE.TorusGeometry(R, r, a, b)
export const torusX = (R: number, r: number, a = 10, b = 40) => torus(R, r, a, b).rotateY(Math.PI / 2)
/** tube creux d'axe X */
export const pipeX = (R: number, ri: number, h: number, seg = 40) => {
  const s = new THREE.Shape(); s.absarc(0, 0, R, 0, Math.PI * 2, false); const p = new THREE.Path(); p.absarc(0, 0, ri, 0, Math.PI * 2, true); s.holes.push(p)
  return new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: seg }).translate(0, 0, -h / 2).rotateY(Math.PI / 2)
}
export const lathe = (pts: [number, number][], seg = 40) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), seg)
/** profil (r, x) tourné autour de X */
export const latheX = (pts: [number, number][], seg = 40) => lathe(pts, seg).rotateZ(-Math.PI / 2)
export const curve = (pts: V3[], closed = false, t = .5) => new THREE.CatmullRomCurve3(pts.map(p => v3(...p)), closed, 'catmullrom', t)
export const tube = (pts: V3[], r: number, seg = 40, rs = 12, closed = false) => new THREE.TubeGeometry(curve(pts, closed), seg, r, rs, closed)
export const extrude = (s: THREE.Shape, depth: number, bevel = 0, seg = 12) => new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: seg })

/** tube à rayon variable */
export function tubeVar(c: THREE.Curve<THREE.Vector3>, seg: number, rf: (t: number) => number, rs = 14) {
  const fr = c.computeFrenetFrames(seg, false), pos: number[] = [], idx: number[] = []
  for (let i = 0; i <= seg; i++) {
    const p = c.getPointAt(i / seg), r = rf(i / seg)
    for (let j = 0; j <= rs; j++) { const a = j / rs * Math.PI * 2, s = Math.sin(a) * r, k = Math.cos(a) * r; pos.push(p.x + k * fr.normals[i].x + s * fr.binormals[i].x, p.y + k * fr.normals[i].y + s * fr.binormals[i].y, p.z + k * fr.normals[i].z + s * fr.binormals[i].z) }
  }
  for (let i = 0; i < seg; i++) for (let j = 0; j < rs; j++) { const a = i * (rs + 1) + j, b = a + rs + 1; idx.push(a, b, a + 1, b, b + 1, a + 1) }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g
}

/** engrenage d'axe X. taper < 1 : pignon conique */
export function gear(r: number, teeth: number, w: number, hole = 0, taper = 1, depth = Math.min(.12 * r, 2.2 * r / teeth)) {
  const s = new THREE.Shape(), ro = r + depth * .5, ri = r - depth * .6
  for (let i = 0; i < teeth; i++) {
    const a = i / teeth * Math.PI * 2, p = Math.PI * 2 / teeth
    const pt = (rr: number, f: number) => [Math.cos(a + p * f) * rr, Math.sin(a + p * f) * rr] as [number, number]
    if (i === 0) s.moveTo(...pt(ri, 0)); else s.lineTo(...pt(ri, 0))
    s.lineTo(...pt(ri, .22)); s.lineTo(...pt(ro, .38)); s.lineTo(...pt(ro, .62)); s.lineTo(...pt(ri, .78))
  }
  s.closePath()
  if (hole) { const h = new THREE.Path(); h.absarc(0, 0, hole, 0, Math.PI * 2, true); s.holes.push(h) }
  const g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false, curveSegments: 20 })
  if (taper !== 1) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = lerp(1, taper, p.getZ(i) / w); p.setXY(i, p.getX(i) * k, p.getY(i) * k) } g.computeVertexNormals() }
  return g.translate(0, 0, -w / 2).rotateY(Math.PI / 2)
}

/** ressort hélicoïdal d'axe Y, de 0 à h */
export const coil = (R: number, r: number, h: number, turns: number, seg = turns * 18) => {
  const pts: THREE.Vector3[] = []; for (let i = 0; i <= turns * 10; i++) { const t = i / (turns * 10), a = t * turns * Math.PI * 2; pts.push(v3(Math.cos(a) * R, t * h, Math.sin(a) * R)) }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), seg, r, 7)
}

/** enveloppe convexe de poulies : donne le trajet d'une courroie ou d'une chaîne, plan (z, y) */
export function beltPath(circles: { y: number; z: number; r: number }[], x: number) {
  const pts: [number, number][] = []
  circles.forEach(c => { for (let i = 0; i < 40; i++) { const a = i / 40 * Math.PI * 2; pts.push([c.z + Math.cos(a) * c.r, c.y + Math.sin(a) * c.r]) } })
  pts.sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const cr = (o: number[], a: number[], b: number[]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
  const half = (l: [number, number][]) => { const h: [number, number][] = []; for (const p of l) { while (h.length > 1 && cr(h[h.length - 2], h[h.length - 1], p) <= 0) h.pop(); h.push(p) } h.pop(); return h }
  const hull = [...half(pts), ...half([...pts].reverse())]
  const path = new THREE.CurvePath<THREE.Vector3>()
  hull.forEach((p, i) => { const q = hull[(i + 1) % hull.length]; path.add(new THREE.LineCurve3(v3(x, p[1], p[0]), v3(x, q[1], q[0]))) })
  return path
}

/** interpolation cubique monotone */
export function spline(pts: [number, number][]) {
  const n = pts.length, d: number[] = [], m: number[] = []
  for (let i = 0; i < n - 1; i++) d.push((pts[i + 1][1] - pts[i][1]) / (pts[i + 1][0] - pts[i][0]))
  m[0] = d[0]; m[n - 1] = d[n - 2]
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : 2 / (1 / d[i - 1] + 1 / d[i])
  return (x: number) => {
    if (x <= pts[0][0]) return pts[0][1]; if (x >= pts[n - 1][0]) return pts[n - 1][1]
    let i = 0; while (x > pts[i + 1][0]) i++
    const h = pts[i + 1][0] - pts[i][0], t = (x - pts[i][0]) / h, t2 = t * t, t3 = t2 * t
    return (2 * t3 - 3 * t2 + 1) * pts[i][1] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * pts[i + 1][1] + (t3 - t2) * h * m[i + 1]
  }
}

/* ---------- assemblage : ce que la scène sait afficher ---------- */
export interface Flow { kind: 'huile' | 'eau' | 'air' | 'gaz'; c: THREE.Curve<THREE.Vector3>; n?: number }
export interface Step { t: string; d: string }
export interface Sim { theta: number; t: number; dt: number; rpm: number; p: Record<string, number> }
export interface Assembly {
  key: string; root: THREE.Group; parts: Part[]; steps: Step[]; flows: Flow[]
  center: THREE.Vector3; radius: number; floor: number
  flowSize: number
  update?: (s: Sim) => void
  /** le modèle a son propre compartiment moteur */ bay?: boolean
  /** éloignement de caméra en vue éclatée */ exr?: number
  /** le pavillon est une pièce séparée, donc peignable à part */ roofPaint?: boolean
}
export function collect(root: THREE.Object3D) { const l: Part[] = []; root.traverse(o => { if (o.userData.part) l.push(o as Part) }); return l }
