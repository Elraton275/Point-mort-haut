import * as THREE from 'three'
import type { Vehicle } from '../data/types'
import { spline, clamp, lerp, smooth, v3, type V3 } from './util'

/** Surface de carrosserie paramétrique : deux fonctions, flanc S(u,y) et pavillon T(u,θ), dont tous les panneaux sont des découpes. */
export class BodySurface {
  L: number; W: number; H: number; WB: number; nose: number
  sh: (d: number) => number; yc: (d: number) => number; roof: (d: number) => number
  Ra: [number, number]; wd: [number, number]; sill = .19
  Ln = .95; Lt = .85
  constructor(public v: Vehicle, public skirt = 0) {
    const s = v.shape, L = this.L = v.L / 1000; this.W = v.W / 1000; this.H = v.H / 1000; this.WB = v.WB / 1000; this.nose = this.WB / 2 + s.fo
    this.wd = [s.fo, s.fo + this.WB]; this.Ra = [s.tyreR + .042, s.tyreR + .042]; this.sill = s.tyreR * .62 - skirt
    const rear = Math.min(L - .05, s.glassR + .02)
    this.sh = spline([[0, s.noseY - .07], [.35, s.noseY + .02], [s.cowl * .75, lerp(s.noseY, s.hoodY, .7) - .01], [s.cowl + .1, s.belt[0] - .015], [(s.doorF + s.doorR) / 2, s.belt[0]], [s.fo + this.WB, s.belt[1]], [Math.max(rear, s.fo + this.WB + .05), s.belt[1]], [L + .01, s.tailY - .07]].sort((a, b) => a[0] - b[0]) as [number, number][])
    this.yc = spline([[0, s.noseY], [.35, s.noseY + .05 + s.crown], [s.cowl * .7, lerp(s.noseY, s.hoodY, .74) + s.crown], [s.cowl, s.hoodY], [s.cowl + .4, s.hoodY], [rear - .1, s.tailY + (s.hatch ? 0 : .01)], [L + .02, s.tailY]].sort((a, b) => a[0] - b[0]) as [number, number][])
    const mid = (s.roofF + s.roofR) / 2
    this.roof = spline([[s.cowl, s.hoodY - .02], [lerp(s.cowl, s.roofF, .55), lerp(s.hoodY, this.H, .66)], [s.roofF, this.H - .022], [mid, this.H], [s.roofR, this.H - (s.hatch ? .035 : .03)], [lerp(s.roofR, s.glassR, .5), lerp(this.H, s.tailY, s.hatch ? .42 : s.glassR - s.roofR > .95 ? .34 : .42)], [s.glassR, s.tailY - .005]])
  }
  x(d: number) { return this.nose - d }
  /** paramètre u : 0..1 nez, 1..2 flanc, 2..3 poupe */
  u(d: number) {
    const { noseN: n, tailN: m } = this.v.shape
    if (d < this.Ln) return Math.asin(clamp((1 - ((this.Ln - Math.max(0, d)) / this.Ln) ** n) ** (1 / n), 0, 1)) / (Math.PI / 2)
    if (d > this.L - this.Lt) return 3 - Math.asin(clamp((1 - ((this.Lt - Math.max(0, this.L - d)) / this.Lt) ** m) ** (1 / m), 0, 1)) / (Math.PI / 2)
    return 1 + (d - this.Ln) / (this.L - this.Ln - this.Lt)
  }
  /** [distance au nez, fraction de largeur] */
  dw(u: number): [number, number] {
    const { noseN: n, tailN: m } = this.v.shape
    if (u < 1) { const w = Math.sin(Math.abs(u) * Math.PI / 2); return [this.Ln * (1 - (1 - w ** n) ** (1 / n)), w * Math.sign(u || 1)] }
    if (u > 2) { const q = 3 - u, w = Math.sin(Math.abs(q) * Math.PI / 2); return [this.L - this.Lt * (1 - (1 - w ** m) ** (1 / m)), w * Math.sign(q || 1)] }
    return [this.Ln + (u - 1) * (this.L - this.Ln - this.Lt), 1]
  }
  half(d: number, w: number) { const h = this.v.shape.haunch; return this.W / 2 * w * (1 - h * (1 - smooth((d - .8) / (this.L - 1.9)))) }
  private rake(p: THREE.Vector3, d: number, w: number) {
    const s = this.v.shape, y = p.y, f = (a: number, y0: number, h: number) => a * (Math.max(0, y - y0) / h) ** 1.7 + .5 * Math.max(0, y0 - y) ** 1.4
    if (d < .8) p.x -= f(s.noseRake * .5, .42, .3) * ((.8 - d) / .8) ** 2
    const e = this.L - d; if (e < .8) p.x += f(s.tailRake, .5, .45) * ((.8 - e) / .8) ** 2
    const b = Math.exp(-(((d - s.cowl) / .45) ** 2)) * .1 + Math.exp(-(((d - s.glassR) / .4) ** 2)) * -.07; p.x += b * (1 - (p.z / (this.W / 2)) ** 2)
    return p
  }
  prof = spline([[-.2, .9], [0, .945], [.18, .985], [.5, 1], [.74, .992], [.8, .982], [1, .935]])
  side(u: number, y: number, off = 0): THREE.Vector3 {
    const [d, w] = this.dw(u), n = (y - this.sill) / (this.sh(d) - this.sill); let z = this.half(d, w) * this.prof(n)
    for (const c of this.wd) { const r = Math.hypot(d - c, y - this.v.shape.tyreR), t = (r - this.Ra[0]) / .1; if (t > -.3 && t < 1) z += this.v.shape.flare * (1 - Math.max(0, t)) ** 2 * smooth((n + .15) * 4) * smooth((1.02 - n) * 5) }
    return this.rake(v3(this.x(d), y, z + off), d, w)
  }
  top(u: number, q: number): THREE.Vector3 {
    const [d, w] = this.dw(u), s = this.sh(d), c = this.yc(d), y = s + (c - s) * Math.max(0, 1 - Math.abs(q) ** 3) ** (1 / 1.6) + (this.v.shape.crown < 0 ? .018 * Math.exp(-(((Math.abs(q) - .8) / .13) ** 2)) : 0)
    return this.rake(v3(this.x(d), y, q * this.half(d, w) * .935), d, w)
  }
  green(u: number, th: number, off = 0): THREE.Vector3 {
    const [d, w] = this.dw(u), s = this.sh(d) - .004, yr = Math.max(s + .004, this.roof(d)) + off, g = this.half(d, w) * .915 + off, c = Math.max(0, Math.cos(th)) ** .52, k = Math.max(0, Math.sin(th)) ** .52, y = s + (yr - s) * k
    return this.rake(v3(this.x(d), y, g * (1 - .27 * (y - s) / Math.max(.3, this.H - s)) * c), d, w)
  }
  sillY(d: number) { let y = this.sill; if (d < .7) y += .02 * ((.7 - d) / .7); const e = this.L - d; if (e < .7) y += .07 * ((.7 - e) / .7); this.wd.forEach((c, i) => { const a = Math.abs(d - c); if (a < this.Ra[i]) y = Math.max(y, this.v.shape.tyreR + Math.sqrt(this.Ra[i] ** 2 - a * a)) }); return y }
  stations(d0: number, d1: number, n = 14) {
    const u0 = this.u(d0), u1 = this.u(d1), l: number[] = []; for (let i = 0; i <= n; i++) l.push(u0 + (u1 - u0) * i / n)
    this.wd.forEach((c, i) => { for (let k = 0; k <= 22; k++) { const d = c + this.Ra[i] * Math.cos(k / 22 * Math.PI); if (d > d0 && d < d1) l.push(this.u(d)) } for (const s of [-1, 1]) { const d = c + s * (this.Ra[i] + .0006); if (d > d0 && d < d1) l.push(this.u(d)) } })
    return l.sort((a, b) => a - b).filter((x, i, a) => !i || x - a[i - 1] > 1e-5)
  }
  private grid(us: number[], ny: number, f: (u: number, t: number) => THREE.Vector3, mirror: boolean, du?: (u: number, t: number, e: number) => THREE.Vector3) {
    const pos: number[] = [], nor: number[] = [], idx: number[] = [], e = .004, a = v3(), b = v3()
    us.forEach(u => { for (let j = 0; j <= ny; j++) { const t = j / ny, p = f(u, t); const F = du ? (w: number) => du(u, t, w - u) : (w: number) => f(w, t); a.copy(F(Math.min(3, u + e))).sub(F(Math.max(0, u - e))); b.copy(f(u, Math.min(1, t + e))).sub(f(u, Math.max(0, t - e))); const n = b.cross(a).normalize(); if (!isFinite(n.x)) n.set(0, 1, 0); const m = mirror ? -1 : 1; pos.push(p.x, p.y, p.z * m); nor.push(n.x, n.y, n.z * m) } })
    for (let i = 0; i < us.length - 1; i++) for (let j = 0; j < ny; j++) { const q = i * (ny + 1) + j, r = q + ny + 1; mirror ? idx.push(q, r, q + 1, r, r + 1, q + 1) : idx.push(q, q + 1, r, r, q + 1, r + 1) }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g
  }
  /** panneau de flanc entre deux distances ; lo/hi en hauteur */
  sideP(d0: number, d1: number, lo: (d: number) => number, hi: (d: number) => number, s: number, off = 0, n = 14, ny = 14) {
    return this.grid(this.stations(d0, d1, n), ny, (u, t) => { const d = this.dw(u)[0], a = lo(d), b = Math.max(a + .001, hi(d)); return this.side(u, a + (b - a) * t, off) }, s < 0, (u, t, w) => { const d = this.dw(u)[0], a = lo(d), b = Math.max(a + .001, hi(d)); return this.side(u + w, a + (b - a) * t, off) })
  }
  topP(d0: number, d1: number, q0: number, q1: number, n = 14, nq = 20, dy = 0) { return this.grid(this.stations(d0, d1, n), nq, (u, t) => { const p = this.top(u, q1 + (q0 - q1) * t); p.y += dy; return p }, false) }
  greenP(d0: number, d1: number, t0: number | ((d: number) => number), t1: number, s: number, n = 16, nt = 10, off = 0) { const f = typeof t0 === 'number' ? () => t0 : t0; return this.grid(this.stations(d0, d1, n), nt, (u, t) => { const a = f(this.dw(u)[0]); return this.green(u, a + (t1 - a) * t, off) }, s < 0) }
  dAtW(w: number, rear = false) { const n = rear ? this.v.shape.tailN : this.v.shape.noseN, l = rear ? this.Lt : this.Ln, d = l * (1 - (1 - w ** n) ** (1 / n)); return rear ? this.L - d : d }
  pt(d: number, y: number, s = 1, off = 0): V3 { const p = this.side(this.u(d), y, off); return [p.x, p.y, p.z * s] }
  gp(d: number, th: number, s = 1, off = 0): V3 { const p = this.green(this.u(d), th, off); return [p.x, p.y, p.z * s] }
}

/** silhouette 2D pour les cartes du catalogue, issue des mêmes courbes que le modèle 3D */
export function silhouette(v: Vehicle) {
  const b = new BodySurface(v), s = v.shape, X = (d: number) => (d * 100).toFixed(1), Y = (y: number) => (150 - y * 100).toFixed(1), out: string[] = [], up = (d: number) => { const w = b.dw(b.u(d))[1], p = b.top(b.u(d), 0); return [b.nose - p.x, p.y, w] }
  const N = 70, top: string[] = []
  for (let i = 0; i <= N; i++) { const d = i / N * b.L, [dx, y] = up(d), r = d > s.cowl && d < s.glassR && v.body !== 'Roadster' ? Math.max(y, b.green(b.u(d), Math.PI / 2).y) : y; top.push(`${X(dx)} ${Y(r)}`) }
  for (let k = 1; k < 9; k++) { const y = lerp(b.sh(b.L) + .05, b.sillY(b.L), k / 9), p = b.side(3, y); top.push(`${X(b.nose - p.x)} ${Y(y)}`) }
  const low: string[] = []; for (let i = N * 2; i >= 0; i--) { const d = i / N / 2 * b.L, p = b.side(b.u(d), b.sillY(d)); low.push(`${X(b.nose - p.x)} ${Y(p.y)}`) }
  for (let k = 1; k < 9; k++) { const y = lerp(b.sillY(0), b.sh(0) + .05, k / 9), p = b.side(0, y); low.push(`${X(b.nose - p.x)} ${Y(y)}`) }
  out.push(`M${top.join('L')}L${low.join('L')}Z`)
  const gl: string[] = []; if (v.body !== 'Roadster') { for (let i = 0; i <= 30; i++) { const d = lerp(s.cowl + .2, s.glassR - (s.hatch ? .12 : .3), i / 30), p = b.green(b.u(d), .62); gl.push(`${X(b.nose - p.x)} ${Y(p.y - .01)}`) } for (let i = 30; i >= 0; i--) { const d = lerp(s.cowl + .2, s.glassR - (s.hatch ? .12 : .3), i / 30); gl.push(`${X(d)} ${Y(Math.min(b.sh(d) + .015, b.green(b.u(d), .62).y))}`) } }
  else gl.push(`${X(s.cowl)} ${Y(b.sh(s.cowl) + .03)}`, `${X(s.roofF)} ${Y(b.H - .03)}`, `${X(s.roofF + .07)} ${Y(b.H - .04)}`, `${X(s.cowl + .3)} ${Y(b.sh(s.cowl + .3) + .01)}`)
  return { body: out[0], glass: `M${gl.join('L')}Z`, wheels: b.wd.map(d => [d * 100, 150 - s.tyreR * 100, s.tyreR * 100]), w: b.L * 100 }
}
