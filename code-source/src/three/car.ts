import * as THREE from 'three'
import type { Vehicle } from '../data/types'
import { engineOf } from '../data/vehicles'
import { BodySurface } from './body'
import { buildEngine, type EngineBuild } from './engine'
import { discGeo, wheelParts } from './organs'
import { PB, MAT, v3, box, cyl, cylX, cylZ, sph, tube, coil, pipeX, latheX, extrude, collect, gear, type Assembly, type Part, type PartMeta, type V3, type Step } from './util'

export interface Look {
  paint: string; finish: 'métallisé' | 'verni' | 'satin' | 'mat'
  rim: string; rimColor: string; rimPlus: number
  lower: number; tint: number; caliper: string; bigBrake: boolean
  spoiler: 'aucun' | 'becquet' | 'aileron'; diffuser: boolean; splitter: boolean; skirts: boolean
  exhaust: 'serie' | 'sport'; seats: 'serie' | 'baquet'; trim: string; intercooler: boolean; roofBlack: boolean
}
export const stockLook = (v: Vehicle): Look => ({ paint: v.shape.paint, finish: 'métallisé', rim: '5b', rimColor: '#a9adad', rimPlus: 0, lower: 0, tint: 0, caliper: '#5b5f60', bigBrake: false, spoiler: 'aucun', diffuser: false, splitter: false, skirts: false, exhaust: 'serie', seats: 'serie', trim: '#2a2b2a', intercooler: false, roofBlack: false })
const FIN = { 'métallisé': [.55, .34, 1, .04], verni: [.05, .3, 1, .03], satin: [.35, .42, .25, .35], mat: [.1, .72, 0, .8] } as const
export interface CarBuild extends Assembly { surf: BodySurface; engine: EngineBuild; engineRoot: THREE.Group; setPaint: (l: Look) => void }

export function buildCar(v: Vehicle, look: Look = stockLook(v)): CarBuild {
  const root = new THREE.Group(), shell = new THREE.Group(), s = v.shape, B = new BodySurface(v, look.skirts ? .025 : 0), e = engineOf(v)
  root.add(shell); shell.position.y = -look.lower
  const xf = B.WB / 2, xr = -B.WB / 2, tr = B.half(1.6, 1) - s.tw[0] / 2 - .035, trr = B.W / 2 - s.tw[1] / 2 - .02, roadster = v.body === 'Roadster', back = v.mount === 'rear-long' || v.mount === 'mid-trans', X = (d: number) => B.x(d)
  const paint = new THREE.MeshPhysicalMaterial({ side: THREE.DoubleSide }); paint.name = 'paint'
  const roofP = new THREE.MeshPhysicalMaterial({ side: THREE.DoubleSide }); roofP.name = 'roofPaint'
  const setPaint = (l: Look) => { const [m, r, cc, cr] = FIN[l.finish]; for (const p of [paint, roofP]) { p.color.set(p === roofP && l.roofBlack ? '#101212' : l.paint); p.metalness = m; p.roughness = r; p.clearcoat = cc; p.clearcoatRoughness = cr } }
  setPaint(look)
  const glass = MAT.glass.clone() as THREE.MeshPhysicalMaterial; glass.name = 'glassCar'; glass.opacity = .42 + look.tint * .5; const trim = new THREE.MeshStandardMaterial({ color: look.trim, roughness: .85, side: THREE.DoubleSide })
  const rimM = new THREE.MeshStandardMaterial({ color: look.rimColor, metalness: .85, roughness: .32, side: THREE.DoubleSide }), calM = new THREE.MeshStandardMaterial({ color: look.caliper, metalness: .3, roughness: .4, side: THREE.DoubleSide })
  const put = (p: Part) => { shell.add(p); return p }
  const gap = .0032, sill = (d: number) => B.sillY(d), sh = (d: number) => B.sh(d) - .001, fb = .46, rb = B.L - .5, Hp = Math.PI / 2, hoodF = .3, q0 = .84
  const doorLo = (d: number) => Math.max(B.sill + .085, B.sillY(d) + .006)
  const deck0 = Math.min(s.glassR + .015, B.L - .16), dq = B.dAtW(.985, true), yt = (d: number) => lerpD(B.sill + .34, .62, Math.max(0, Math.min(1, (d - rb) / (dq - rb)))), hatchTop = s.roofR + .02

  /* ---- carrosserie ---- */
  const bf = new PB()
  for (const z of [1, -1]) {
    bf.m(B.sideP(0, fb, sill, sh, z, 0, 22, 16), paint); bf.m(B.topP(0, hoodF - gap, z > 0 ? 0 : -1, z > 0 ? 1 : 0, 12, 12), paint)
    const patch = (w0: number, w1: number, y0: number, y1: number, m: THREE.Material, off = .003) => bf.m(B.sideP(B.dAtW(w0), B.dAtW(w1), () => y0, d => Math.min(y1, sh(d) - .012), z, off, 12, 4), m)
    patch(0, .68, .2, .34, MAT.black); for (let i = 0; i < 3; i++) patch(0, .66, .225 + i * .04, .232 + i * .04, MAT.dark, .008)
    if (s.grille === 'wide') { patch(0, .56, s.noseY - .235, s.noseY - .09, MAT.black); for (let i = 0; i < 4; i++) patch(0, .55, s.noseY - .215 + i * .034, s.noseY - .21 + i * .034, MAT.dark, .008) }
    if (s.grille === 'slot') { patch(0, .52, s.noseY - .17, s.noseY - .1, MAT.black); patch(0, .52, s.noseY - .138, s.noseY - .132, MAT.dark, .009) }
    patch(.76, .93, .27, .37, MAT.black)
  }
  for (const z of [1, -1]) {
    const lp = new PB(); const y = s.noseY
    if (s.lamp === 'round') { const d = .36, p = B.top(B.u(d), z * .8), n = v3(.75, .42, z * .32).normalize(), q = new THREE.Quaternion().setFromUnitVectors(v3(1, 0, 0), n), eu = new THREE.Euler().setFromQuaternion(q); const c = p.clone().addScaledVector(n, -.03); lp.m(sph(.098, 28, 18), MAT.lens, c.x, c.y - .012, c.z, eu.x, eu.y, eu.z, .5, 1.02, 1).m(pipeX(.106, .096, .03), MAT.black, c.x + n.x * .012, c.y - .012 + n.y * .012, c.z + n.z * .012, eu.x, eu.y, eu.z) }
    else { const y0 = s.lamp === 'slim' ? y - .145 : y - .2, y1 = y - .05, a = B.dAtW(.6), b = Math.min(fb - .02, B.dAtW(.985) + .1); lp.m(B.sideP(a, b, d => y0 + .035 * ((d - a) / (b - a)), d => Math.min(y1 + .03 * ((d - a) / (b - a)), sh(d) - .015), z, .0045, 16, 6), MAT.black).m(B.sideP(a + .006, b - .02, d => y0 + .016 + .035 * ((d - a) / (b - a)), d => Math.min(y1 - .014 + .03 * ((d - a) / (b - a)), sh(d) - .03), z, .008, 16, 5), MAT.lens) }
    put(lp.build('optique', { n: 'Projecteur avant', ex: [.45, .05, z * .25], step: 6, skin: true, shell: true }))
  }
  if (look.splitter) for (const z of [1, -1]) bf.m(B.sideP(0, .55, d => sill(d) - .022, d => sill(d) - .004, z, .028, 16, 2), MAT.carbon)
  bf.m(box(.012, .1, .46, .003), MAT.plate, B.pt(0, .42)[0] + .012, .42, 0)
  put(bf.build('parechoc-av', { ex: [.7, -.02, 0], step: 5, skin: true, shell: true }))

  const cowlD = s.cowl, hood = new PB().m(B.topP(hoodF, cowlD - .01, -q0, q0, 24, 26), paint).m(B.topP(hoodF + .04, cowlD - .06, -q0 + .06, q0 - .06, 12, 14, -.022), MAT.dark)
  put(hood.build('capot', { n: back ? 'Capot avant (coffre)' : 'Capot moteur', ex: [.15, .75, 0], step: 1, skin: true, shell: true, hinge: { o: v3(X(cowlD) + .02, B.yc(cowlD), 0), axis: v3(0, 0, 1), a: 1.0, kind: back ? 'coffre' : 'capot' } }))
  for (const z of [1, -1]) {
    const f = new PB().m(B.sideP(fb + gap, s.doorF - gap, sill, sh, z, 0, 14, 16), paint).m(B.topP(hoodF, cowlD - .01, z > 0 ? q0 + .006 : -1, z > 0 ? 1 : -q0 - .006, 22, 4), paint)
    put(f.build('aile', { n: z > 0 ? 'Aile avant droite' : 'Aile avant gauche', ex: [.2, .05, z * .55], step: 7, skin: true, shell: true }))
    const four = v.doors === 4, dm = four ? s.doorF + (s.doorR - s.doorF) * .53 : s.doorR, gEnd = Math.min(s.doorR, s.glassR - .3)
    ;[[s.doorF, dm], ...(four ? [[dm, s.doorR]] : [])].forEach(([a, b], i) => {
      const d = new PB().m(B.sideP(a + gap, b - gap, doorLo, sh, z, 0, 12, 14), paint).m(B.sideP(a + .02, b - .02, d => doorLo(d) + .02, d => sh(d) - .012, z, -.065, 8, 6), trim).m(B.sideP(a + .1, b - .12, () => B.sill + .36, () => B.sill + .42, z, -.05, 6, 3), MAT.black)
      const hy = B.sh((a + b) / 2) - .1; const h = B.pt(b - .15, hy, z, .012); d.m(box(.15, .02, .018, .006), paint, h[0], h[1], h[2])
      const ga = Math.max(a + .02, cowlD + .16), gb = Math.min(b - .012, i || !four ? gEnd : b - .012)
      if (!roadster || i === 0) if (gb > ga) { if (!roadster) d.m(B.greenP(ga, gb, .0, .6, z, 12, 8, -.004), glass).m(B.greenP(gb - .05, gb + .008, 0, .62, z, 2, 6, 0), MAT.black); else d.m(B.sideP(ga + .02, gb - .1, d => sh(d), d => sh(d) + .002, z), MAT.black) }
      if (!i) { const m = B.pt(a + .16, B.sh(a + .16) - .01, z, .03); d.m(sph(.075, 18, 12), paint, m[0], m[1] + .055, m[2] + z * .085, 0, 0, 0, .8, .85, 1.25).m(box(.004, .09, .14, .001), MAT.steel, m[0] - .058, m[1] + .055, m[2] + z * .085).m(box(.05, .022, .09, .006), MAT.black, m[0] + .0, m[1] + .02, m[2] + z * .03) }
      const hg = B.pt(a, B.sill + .2, z)
      put(d.build('porte', { n: `Porte ${four ? (i ? 'arrière ' : 'avant ') : ''}${z > 0 ? 'droite' : 'gauche'}`, ex: [0, .03, z * (.85 + i * .12)], step: 3, skin: true, shell: true, hinge: { o: v3(hg[0], 0, hg[2] - z * .02), axis: v3(0, 1, 0), a: z * 1.05, kind: 'porte' } }))
    })
    const qp = new PB().m(B.sideP(s.doorR + gap, rb, sill, sh, z, 0, 16, 16), paint).m(B.sideP(s.doorF, s.doorR, sill, d => doorLo(d) - .004, z, look.skirts ? .018 : 0, 14, 4), look.skirts ? MAT.carbon : paint)
    qp.m(B.sideP(rb, B.dAtW(.985, true), d => yt(d) + .002, sh, z, 0, 8, 8), paint)
    const qs = Math.max(s.doorR, 0) + .03, qe = Math.max(qs, s.hatch ? s.glassR - .5 : Math.min(s.roofR + .36, s.glassR - .42)), gx1 = Math.min(s.glassR, B.L - .1)
    if (!roadster) { if (qe > qs + .12) qp.m(B.greenP(gEnd + .008, qs, 0, .72, z, 3, 10), paint).m(B.greenP(qs, qe, .6, .72, z, 8, 3), paint).m(B.greenP(qs, qe, .0, .6, z, 8, 8, -.004), glass).m(B.greenP(qe, gx1, 0, .72, z, 12, 10), paint); else qp.m(B.greenP(gEnd + .008, gx1, 0, .72, z, 14, 10), paint) }
    if (!roadster) qp.m(B.greenP(cowlD + .03, s.roofF + .02, .56, .72, z, 14, 4, .0015), paint)
    if (s.glassR < B.L - .2) qp.m(B.topP(deck0, B.dAtW(.8, true) - .001, z > 0 ? q0 : -1, z > 0 ? 1 : -q0, 12, 4), paint)
    if (roadster) qp.m(B.topP(s.doorR + .1, deck0, z > 0 ? .55 : -1, z > 0 ? 1 : -.55, 8, 8), paint)
    put(qp.build('aile', { n: z > 0 ? 'Flanc arrière droit et bas de caisse' : 'Flanc arrière gauche et bas de caisse', ex: [-.1, .05, z * .6], step: 8, skin: true, shell: true }))
  }
  const lidN = v.mount === 'rear-long' ? 'Capot moteur' : v.mount === 'mid-trans' ? 'Capot arrière, sous lequel se trouve le moteur' : s.hatch ? 'Hayon' : 'Malle de coffre', lid = new PB(), yb = .62, ld = B.dAtW(.8, true)
  for (const z of [1, -1]) lid.m(B.sideP(ld, B.L, () => yb + .004, sh, z, .001, 12, 10), paint)
  if (!s.hatch) for (const z of [1, -1]) lid.m(B.topP(ld, B.L, z > 0 ? q0 - .005 : -1, z > 0 ? 1 : -q0 + .005, 8, 4), paint)
  if (!s.hatch) lid.m(B.topP(deck0, B.L, -q0 + .005, q0 - .005, 18, 24), paint).m(B.topP(deck0 + .05, B.L - .06, -q0 + .1, q0 - .1, 6, 8, -.02), MAT.dark)
  if (s.hatch) { for (const z of [1, -1]) lid.m(B.greenP(hatchTop + .12, s.glassR - .05, .74, Hp, z, 14, 12, -.003), glass).m(B.greenP(hatchTop, hatchTop + .12, .72, Hp, z, 4, 12), roofP).m(B.greenP(hatchTop + .12, s.glassR, .72, .78, z, 10, 2, .001), MAT.black).m(B.greenP(s.glassR - .05, s.glassR + .012, 0, Hp, z, 5, 22, .002), paint); lid.m(B.topP(s.glassR - .05, B.L, -1, 1, 10, 28), paint) }
  if (look.spoiler !== 'aucun') {
    const w = B.W * (s.hatch ? .66 : .78), at = s.hatch ? v3(X(s.roofR + .1), B.H - .03, 0) : v3(X(B.L - .12), B.yc(B.L - .1) + .008, 0)
    if (look.spoiler === 'becquet') { const sp = new THREE.Shape(); sp.moveTo(.09, 0); sp.quadraticCurveTo(-.02, .006, -.075, .05); sp.lineTo(-.08, .042); sp.quadraticCurveTo(-.05, .004, -.05, -.012); sp.closePath(); lid.m(extrude(sp, w).translate(0, 0, -w / 2), MAT.carbon, at.x, at.y, 0) }
    else { const af = new THREE.Shape(); af.moveTo(.11, .004); af.quadraticCurveTo(.08, .03, 0, .02); af.quadraticCurveTo(-.08, .02, -.13, .045); af.quadraticCurveTo(-.06, .002, 0, -.004); af.quadraticCurveTo(.08, -.012, .11, .004); const W = B.W * .84; lid.m(extrude(af, W).translate(0, 0, -W / 2), MAT.carbon, at.x - .06, at.y + (s.hatch ? .1 : .24), 0, 0, 0, -.06); for (const z of [-1, 1]) lid.m(box(.24, .12, .006, .002), MAT.carbon, at.x - .06, at.y + (s.hatch ? .1 : .24), z * W / 2).m(box(.07, s.hatch ? .1 : .24, .01, .003), MAT.black, at.x - .05, at.y + (s.hatch ? .05 : .12), z * W * .28) }
  }
  put(lid.build('coffre', { n: lidN, ex: [-.35, .6, 0], step: 2, skin: true, shell: true, hinge: s.hatch ? { o: v3(X(hatchTop), B.roof(hatchTop), 0), axis: v3(0, 0, 1), a: -1.25, kind: 'coffre' } : { o: v3(X(deck0), B.yc(deck0), 0), axis: v3(0, 0, 1), a: -1.0, kind: back ? 'capot' : 'coffre' } }))
  const br = new PB(), be = B.dAtW(.985, true)
  for (const z of [1, -1]) {
    br.m(B.sideP(rb, B.L, sill, d => Math.max(sill(d) + .01, yt(d)), z, 0, 20, 12), paint); br.m(B.sideP(B.dAtW(.7, true), B.L, () => .24, () => .37, z, .004, 10, 4), MAT.black)
    const t0 = s.tail === 'bar' ? .3 : .52, y0 = s.tailY - (s.tail === 'block' ? .24 : .2), y1 = s.tailY - (s.tail === 'block' ? .09 : .13), tl = new PB()
    if (s.tail === 'round') { const p = B.pt(B.dAtW(.8, true), s.tailY - .17, z, .002); tl.m(sph(.075, 24, 16), MAT.tail, p[0] + .012, p[1], p[2] - .01, 0, 0, 0, .45, .85, 1.25) } else tl.m(B.sideP(B.dAtW(.988, true) - .1, B.dAtW(t0, true), () => y0, d => Math.min(y1, sh(d) - .01), z, .005, 16, 5), MAT.tail)
    put(tl.build('optique', { n: 'Feu arrière', ex: [-.5, .05, z * .22], step: 6, skin: true, shell: true }))
    if (z > 0 || s.tail !== 'round') br.m(B.sideP(B.dAtW(.8, true), B.dAtW(.9, true), () => yb + .004, d => sh(d), z, 0, 5, 8), paint).m(B.sideP(be, B.dAtW(.8, true), () => yb, sh, z, -.001, 8, 8), paint)
    else br.m(B.sideP(be, B.dAtW(.8, true), () => yb, sh, z, -.001, 8, 8), paint)
  }
  if (look.diffuser) { br.m(box(.34, .012, B.W * .6, .004), MAT.carbon, X(B.L) + .2, .235, 0, 0, 0, -.18); for (let i = -3; i <= 3; i++) br.m(box(.32, .085, .006), MAT.carbon, X(B.L) + .19, .22, i * B.W * .085, 0, 0, -.12) }
  br.m(box(.012, .1, .46, .003), MAT.plate, B.pt(B.L, .5)[0] - .01, .5, 0)
  put(br.build('parechoc-ar', { ex: [-.75, -.02, 0], step: 5, skin: true, shell: true }))

  const ws = new PB(), rf = new PB()
  put(new PB().m(B.topP(cowlD - .012, cowlD + .1, -.98, .98, 5, 20, -.006), MAT.black).build('coque', { n: 'Grille de baie de pare-brise', ex: [.1, .4, 0], step: 4, skin: true, shell: true }))
  for (const z of [1, -1]) {
    ws.m(B.greenP(cowlD + .02, s.roofF, .7, Hp, z, 16, 14, -.002), glass)
    if (!roadster) { rf.m(B.greenP(s.roofF, hatchTop - gap, .6, Hp, z, 14, 16), roofP); if (!s.hatch) { ws.m(B.greenP(hatchTop + .02, s.glassR - .02, .74, Hp, z, 16, 12, -.002), glass); rf.m(B.greenP(hatchTop - gap, s.glassR - .02, .66, .76, z, 12, 2, .001), roofP).m(B.greenP(hatchTop - gap, hatchTop + .02, .66, Hp, z, 2, 12), roofP) } }
    else { ws.m(tube([B.gp(cowlD + .05, .72, z), B.gp((cowlD + s.roofF) / 2, .72, z), B.gp(s.roofF, .72, z)], .017, 14), MAT.black); rf.m(tube([[X(s.doorR + .05), B.sh(s.doorR), z * .18], [X(s.doorR + .08), B.H - .1, z * .2], [X(s.doorR + .08), B.H - .06, z * .33], [X(s.doorR + .08), B.H - .1, z * .47], [X(s.doorR + .05), B.sh(s.doorR), z * .5]], .02, 30), MAT.black) }
  }
  if (roadster) { ws.m(tube([B.gp(s.roofF, .72, 1), B.gp(s.roofF, 1.1, 1), B.gp(s.roofF, Hp, 1), B.gp(s.roofF, 1.1, -1), B.gp(s.roofF, .72, -1)], .016, 24), MAT.black); rf.m(B.topP(s.doorR + .12, deck0, -.55, .55, 6, 12), paint) }
  put(ws.build('parebrise', { ex: [.12, .5, 0], step: 4, skin: true, shell: true }))
  put(rf.build('toit', { n: roadster ? 'Arceaux et tonneau de capote' : undefined, ex: [0, .85, 0], step: 9, skin: true, shell: true }))

  /* ---- caisse autoporteuse ---- */
  const c = new PB(), M = MAT.body, dF = s.doorF, dR = s.doorR, fl = B.sill + .02, wi = B.W * .8
  const tun = v.mount === 'front-long' ? .27 : .14; c.m(box(dR - dF + .5, .012, wi), M, X((dF + dR) / 2 + .02), fl, 0).m(box(dR - dF + .4, tun, tun > .2 ? .31 : .26, .04), M, X((dF + dR) / 2), fl + tun / 2, 0)
  for (const z of [1, -1]) {
    c.m(box(dR - dF - .04, .11, .09, .012), M, X((dF + dR) / 2), fl + .03, z * (wi / 2 + .005)); c.m(box(dF - .2, .1, .06, .01), M, X(dF / 2 + .1), .42, z * B.W * .27); c.m(box(B.L - dR - .15, .09, .06, .01), M, X((B.L + dR) / 2 - .02), .4, z * B.W * .28)
    if (!roadster) c.m(tube([B.gp(cowlD + .1, .5, z, -.03), B.gp(lerpD(cowlD, s.roofF, .6), .6, z, -.035), B.gp(s.roofF + .05, .66, z, -.035), B.gp((s.roofF + s.roofR) / 2, .66, z, -.035), B.gp(s.roofR, .66, z, -.035), B.gp(Math.min(s.glassR - .15, B.L - .3), .5, z, -.035)], .026, 40), M).m(tube([[X(v.doors === 4 ? lerpD(dF, dR, .53) : dR), fl, z * wi / 2], B.pt(v.doors === 4 ? lerpD(dF, dR, .53) : dR, B.sill + .35, z, -.075), B.gp(v.doors === 4 ? lerpD(dF, dR, .53) : Math.min(dR, s.roofR + .3), .05, z, -.06), B.gp(v.doors === 4 ? lerpD(dF, dR, .53) : Math.min(dR - .05, s.roofR + .1), .62, z, -.035)], .032, 30), M)
    c.m(tube([[X(dF - .02), fl, z * wi / 2], B.pt(dF, B.sill + .35, z, -.07), B.pt(cowlD + .05, B.sh(cowlD) - .03, z, -.07)], .035, 20), M)
    for (const [i, x0] of [xf, xr].entries()) { const R = B.Ra[i] + .012, g = new THREE.CylinderGeometry(R, R, .3, 30, 1, true, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2), zz = z * (B.W / 2 - .19); c.m(g, MAT.black, x0, s.tyreR, zz); c.m(cyl(.075, .16, 24, .06), M, x0 + (i ? .02 : -.03), Math.min(.76, B.sh(i ? s.fo + B.WB : s.fo) - .15), z * (B.W / 2 - .34)) }
  }
  c.m(box(.012, .5, wi), M, X(dF - .03), fl + .27, 0).m(box(.012, .42, wi * .96), M, X(dR + (v.doors === 4 ? .35 : .42)), fl + .22, 0).m(box(.05, .09, B.W * .68, .015), MAT.alu, X(.2), .42, 0).m(box(.05, .09, B.W * .66, .015), MAT.alu, X(B.L - .16), .44, 0).m(box(.05, .05, B.W * .72, .01), M, X(.32), B.sh(.35) - .1, 0)
  put(c.build('coque', { ex: [0, .32, 0], step: 14, shell: true }))

  /* ---- habitacle ---- */
  const two = roadster || v.mount === 'mid-trans', seatD = dF + .92, zs = B.W * .215, sy = fl + .1, cf = new THREE.MeshStandardMaterial({ color: '#17191a', roughness: .5, side: THREE.DoubleSide })
  const ks = Math.min(1, (B.H - .13 - sy) / .93), low = (p: Part) => { p.children.forEach(m => (m as THREE.Mesh).geometry.translate(0, -sy, 0).scale(1, ks, 1).translate(0, sy, 0)); return p }
  for (const z of [-1, 1]) {
    const q = new PB(), x = X(seatD), bq = look.seats === 'baquet'
    q.m(box(.5, bq ? .08 : .14, .48, .05), trim, x + .02, sy + .07, z * zs, 0, 0, .1).m(box(bq ? .07 : .13, .64, .46, .05), trim, x - .27, sy + .42, z * zs, 0, 0, .3)
    for (const w of [-1, 1]) q.m(box(.42, bq ? .16 : .1, .07, .03), trim, x + .02, sy + .13, z * zs + w * .22, 0, 0, .1).m(box(.12, .5, .07, .03), trim, x - .23, sy + .4, z * zs + w * .22, 0, 0, .3)
    bq ? q.m(box(.06, .22, .3, .03), trim, x - .4, sy + .82, z * zs, 0, 0, .3).m(box(.5, .02, .4, .005), cf, x, sy - .01, z * zs) : q.m(box(.09, .17, .26, .04), trim, x - .4, sy + .84, z * zs, 0, 0, .25)
    q.m(box(.5, .03, .03), MAT.dark, x, sy - .05, z * zs - .15).m(box(.5, .03, .03), MAT.dark, x, sy - .05, z * zs + .15)
    put(low(q.build('siege', { n: z < 0 ? 'Siège conducteur' : 'Siège passager', ex: [0, .7, z * .15], step: 10 })))
  }
  if (!two) { const x = X(Math.min(dR + .22, seatD + .95)); put(low(new PB().m(box(.44, .14, B.W * .66, .05), trim, x, sy + .1, 0, 0, 0, .1).m(box(.12, .55, B.W * .66, .05), trim, x - .24, sy + .38, 0, 0, 0, .35).build('siege', { n: 'Banquette arrière', ex: [-.1, .7, 0], step: 10 }))) }
  const dx = X(cowlD + .36), dy = B.sh(cowlD + .3) - .05, D = new PB(), pf = new THREE.Shape(); pf.moveTo(.22, .02); pf.quadraticCurveTo(.02, .06, -.12, .02); pf.quadraticCurveTo(-.17, -.03, -.13, -.1); pf.lineTo(-.02, -.26); pf.lineTo(.2, -.26); pf.closePath()
  D.m(extrude(pf, B.W * .74, .01).translate(0, 0, -B.W * .37), MAT.plastic, dx, dy, 0).m(box(.05, .09, .3, .02), MAT.black, dx - .1, dy + .055, -zs).m(box(.004, .07, .26, .001), MAT.screen, dx - .127, dy + .055, -zs, 0, 0, 0, 1, .8, .9).m(box(.012, .12, .22, .004), MAT.screen, dx - .135, dy + .01, .02).m(box(.62, .12, .2, .03), MAT.plastic, dx - .4, fl + .06 + tun, 0).m(cyl(.006, .1), MAT.steel, dx - .42, fl + .17 + tun, 0).m(sph(.024), MAT.black, dx - .42, fl + .23 + tun, 0)
  for (let i = 0; i < (v.gearKind === 'manual' ? 3 : 2); i++) D.m(box(.012, .07, i && v.gearKind !== 'manual' ? .1 : .05, .004), MAT.steel, dx + .02, fl + .14, -zs + .1 - i * .1, 0, 0, -.4)
  put(D.build('tableau-de-bord', { ex: [.05, .75, 0], step: 11 }))
  put(new PB().m(new THREE.TorusGeometry(.178, .0155, 12, 44).rotateY(Hp), MAT.black).m(box(.03, .1, .12, .02), MAT.plastic).m(box(.012, .026, .33, .006), MAT.dark, .004, 0, 0).m(box(.012, .15, .03, .006), MAT.dark, .004, -.09, 0).m(cylX(.02, .3), MAT.dark, .17).build('volant', { ex: [-.3, .55, 0], step: 10, at: [dx - .3, dy + .0, -zs], rot: [0, 0, -.42] }))

  /* ---- groupe motopropulseur ---- */
  const en = buildEngine(e, v.gearKind), eng = new THREE.Group(); eng.add(en.root); root.add(eng)
  const cyh = Math.max(.2, Math.min(-en.floor + .1, B.yc(back ? B.L - .5 : s.fo + .1) - en.top - .13)), flat = e.layout === 'F', trans = v.mount === 'front-trans' || v.mount === 'mid-trans', awd = v.drive === 'Intégrale'
  let gx = 0, gz = 0
  if (v.mount === 'front-long') { eng.position.set(xf - (e.n === 6 ? .1 : e.layout === 'V' ? .08 : .16), cyh, 0); gx = eng.position.x + en.rear }
  else if (v.mount === 'rear-long') { eng.position.set(xr - .16 - en.len / 2 - .08, .34, 0); eng.rotation.y = Math.PI; gx = eng.position.x - en.rear }
  else { const x0 = v.mount === 'front-trans' ? xf + .13 : xr + .2; eng.position.set(x0, cyh, .15); eng.rotation.y = v.mount === 'front-trans' ? -Hp : Hp; if (v.mount === 'mid-trans') eng.position.z = -.15; gz = eng.position.z - Math.sign(eng.position.z) * (-en.rear) }
  const Wp = (p: V3) => { eng.updateMatrix(); return v3(...p).applyMatrix4(eng.matrix) }, arr = (p: THREE.Vector3): V3 => [p.x, p.y, p.z]
  const gb = new PB()
  if (!trans) {
    const d = v.mount === 'rear-long' ? 1 : -1, y = eng.position.y, len = v.gearKind === 'manual' ? .52 : .6
    gb.m(latheX([[.16, 0], [.165, .012], [.15, .05], [.11, .17], [.095, .2], [.09, len * .8], [.075, len], [.03, len + .02]], 36), MAT.aluCast, gx, y - .01, 0, 0, d > 0 ? 0 : Math.PI, 0); for (let i = 0; i < 6; i++) gb.m(box(.008, .21, .19, .003), MAT.aluCast, gx + d * (.2 + i * .05), y - .01, 0); gb.m(box(len * .5, .06, .19, .015), MAT.dark, gx + d * len * .5, y - .11, 0)
  } else { const dz = -Math.sign(eng.position.z), y = cyh; gb.m(cylZ(.155, .1, 36), MAT.aluCast, eng.position.x, y - .01, gz + dz * .05).m(box(.24, .26, .2, .05), MAT.aluCast, eng.position.x - (v.mount === 'front-trans' ? .05 : .05), y - .02, gz + dz * .18).m(cylZ(.09, .06, 30), MAT.aluCast, eng.position.x - .05, y - .02, gz + dz * .3).m(cylZ(.095, .14, 30), MAT.aluCast, v.mount === 'front-trans' ? xf : xr, s.tyreR, gz + dz * .06); for (let i = 0; i < 4; i++) gb.m(box(.25, .008, .2, .002), MAT.aluCast, eng.position.x - .05, y - .1 + i * .055, gz + dz * .18) }
  root.add(gb.build('boite', { ex: [0, -.34, 0], step: 13 }))
  const fd: V3 = trans && v.mount === 'front-trans' ? [xf, s.tyreR, gz + -Math.sign(eng.position.z) * .06] : [xf, s.tyreR - .02, .0], rd: V3 = v.mount === 'mid-trans' ? [xr, s.tyreR, gz + -Math.sign(eng.position.z) * .06] : [xr, s.tyreR, 0]
  const diffB = (x: number, y: number, z: number, d = 1) => new PB().m(sph(.1, 24, 16), MAT.aluCast, x, y, z, 0, 0, 0, 1, .95, .8).m(cylZ(.05, .26), MAT.aluCast, x, y, z).m(cylX(.045, .13, 24, .035), MAT.aluCast, x + d * .12, y, z + .02).m(box(.04, .16, .2, .015), MAT.aluCast, x - d * .07, y, z)
  if (v.drive !== 'Traction' && v.mount === 'front-long' || awd) {
    root.add(diffB(...rd).build('differentiel', { n: 'Différentiel arrière', ex: [-.1, -.3, 0], step: 13 }))
    const x0 = trans ? xf - .12 : gx - .56, y0 = trans ? s.tyreR : eng.position.y - .01, a = v3(x0, y0, trans ? -.02 : 0), b = v3(xr + .2, s.tyreR, .02), m = a.clone().add(b).multiplyScalar(.5), L = a.distanceTo(b)
    root.add(new PB().m(cylX(.034, L), MAT.steel, m.x, m.y, m.z, 0, Math.atan2(b.z - a.z, a.x - b.x) * 1, Math.asin((a.y - b.y) / L)).m(cylX(.05, .03), MAT.dark, a.x, a.y, a.z).m(cylX(.05, .03), MAT.dark, b.x, b.y, b.z).m(sph(.045), MAT.dark, m.x, m.y, m.z).build('arbre-transmission', { ex: [0, -.32, 0], step: 13 }))
  } else if (v.mount === 'rear-long') root.add(diffB(xr, s.tyreR, 0).build('differentiel', { n: 'Différentiel (intégré à la boîte)', ex: [0, -.3, 0], step: 13 }))
  if (awd) root.add(new PB().m(box(.16, .17, .2, .04), MAT.aluCast, trans ? xf - .06 : gx - .64, trans ? s.tyreR : eng.position.y - .03, trans ? .06 : .04).m(cylX(.06, .1), MAT.dark, trans ? xr + .26 : gx - .7, trans ? s.tyreR : eng.position.y - .03, trans ? .02 : .1).build('boite-transfert', { n: trans ? 'Renvoi d’angle et coupleur arrière' : undefined, ex: [0, -.36, .1], step: 13 }))
  if (awd && !trans) root.add(diffB(xf, s.tyreR - .01, -.12, -1).build('differentiel', { n: 'Différentiel avant', ex: [.1, -.3, 0], step: 13 }))

  /* ---- trains roulants ---- */
  const driven = [v.drive !== 'Propulsion', v.drive !== 'Traction'], bR = Math.min(s.rim * .0254 / 2 - .045, look.bigBrake ? .192 : .168), wheels: THREE.Object3D[] = []
  ;[xf, xr].forEach((x0, ax) => [1, -1].forEach(z => {
    const side = z > 0 ? 'droit' : 'gauche', t = ax ? trr : tr, zc = z * t, R = s.tyreR, w = s.tw[ax], ez = z * .8, nom = `${ax ? 'arrière' : 'avant'} ${side}`, top = Math.min(.8, B.sh(x0 > 0 ? s.fo : s.fo + B.WB) - .16) - look.lower
    const [ty, rm] = wheelParts(R, w, s.rim + look.rimPlus, look.rim, rimM); for (const p of [ty, rm]) { p.position.set(x0, R, zc); p.rotation.y = z > 0 ? -Hp : Hp; const m = p.userData.part as PartMeta; m.base.copy(p.position); m.baseQ.copy(p.quaternion); m.explode = v3(0, 0, ez + (p === ty ? z * .22 : 0)); m.step = 12; m.n = `${p === ty ? 'Pneu' : 'Jante'} ${nom}`; root.add(p); wheels.push(p) }
    const r = ax ? bR * .94 : bR, dg = new PB(); discGeo(dg, r, 0, true); root.add(dg.build('disque', { n: `Disque ${nom}`, ex: [0, 0, z * .42], step: 12, at: [x0, R, zc - z * .02], rot: [0, z > 0 ? -Hp : Hp, 0] }))
    const ca = ax ? 1 : -1, cs = look.bigBrake ? 1.18 : 1, cb = new PB().m(box(.12 * cs, .19 * cs, .085, .02), calM, ca * r * .82, 0, 0).m(box(.05, .12, .1, .012), calM, ca * r * .99, 0, 0); root.add(cb.build('etrier', { n: `Étrier ${nom}`, ex: [ca * .2, .05, z * .5], step: 12, at: [x0, R + .03, zc - z * .02] }))
    root.add(new PB().m(box(.09, .11, .02, .004), MAT.friction, ca * r * .8, 0, .022).m(box(.09, .11, .02, .004), MAT.friction, ca * r * .8, 0, -.022).build('plaquettes', { ex: [ca * .32, .08, z * .56], step: 12, at: [x0, R + .03, zc - z * .02] }))
    root.add(new PB().m(cylZ(.045, .09), MAT.iron, 0, 0, -z * .02).m(box(.05, .2, .05, .012), MAT.iron, 0, .02, -z * .07).build('moyeu', { n: `Moyeu et roulement ${nom}`, ex: [0, 0, z * .26], step: 12, at: [x0, R, zc - z * .04] }))
    const bx = x0 + (ax ? .02 : -.03), a = v3(bx, R + .08, zc - z * .13), b = v3(bx, top, z * (B.W / 2 - .34)), dv = b.clone().sub(a), L = dv.length(), q = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(v3(0, 1, 0), dv.clone().normalize())), at = (k: number) => a.clone().addScaledVector(dv, k), pA = at(.28), pB = at(.72), pc = at(.42), ex: V3 = [0, .1, -z * .2]
    root.add(new PB().m(cyl(.026, L * .56), MAT.dark, pA.x, pA.y, pA.z, q.x, q.y, q.z).m(cyl(.011, L * .5), MAT.steel, pB.x, pB.y, pB.z, q.x, q.y, q.z).m(cyl(.062, .006), MAT.steel, pc.x, pc.y, pc.z, q.x, q.y, q.z).build('amortisseur', { n: `Amortisseur ${nom}`, ex, step: 12 }))
    if (!(v.id === '205-gti' && ax)) root.add(new PB().m(coil(.055, .0065, L * .52, 6), look.lower ? MAT.red : MAT.spring, pc.x, pc.y, pc.z, q.x, q.y, q.z).build('ressort', { n: `Ressort ${nom}`, ex: [0, .24, -z * .1], step: 12 })); else root.add(new PB().m(cylZ(.014, B.W * .36), MAT.steel, xr + .28 + z * .04, R - .06, z * .22).build('ressort', { n: 'Barre de torsion', ex: [.1, -.2, 0], step: 12 }))
    const ar = new PB(), y = R - .1, zi = z * .33
    ;(ax ? [[-.16, -.06, y], [.12, -.08, y], [.05, .12, R + .1]] : [[.1, -.08, y], [-.22, -.08, y]]).forEach(([dx2, , yy]) => ar.m(tube([[x0, yy, zc - z * .09], [x0 + dx2 * .6, yy, (zc + zi) / 2], [x0 + dx2, yy, zi]], ax ? .013 : .018, 12, 10), MAT.aluCast).m(cylX(.022, .045), MAT.rubber, x0 + dx2, yy, zi)); if (!ax && (v.suspF.startsWith('Double'))) ar.m(tube([[x0, R + .16, zc - z * .1], [x0 - .1, R + .17, zi]], .013, 10), MAT.aluCast).m(tube([[x0, R + .16, zc - z * .1], [x0 + .1, R + .17, zi]], .013, 10), MAT.aluCast)
    root.add(ar.build('triangle', { n: ax ? `Bras de suspension ${nom}` : `Triangle ${nom}`, ex: [0, -.16, z * .12], step: 12 }))
    if (driven[ax]) { const o = ax ? rd : fd, z1 = zc - z * .06, z0 = o[2] + z * .13; root.add(new PB().m(cylZ(.013, Math.abs(z1 - z0)), MAT.steel, x0, R, (z0 + z1) / 2).m(cylZ(.04, .07, 24, .026), MAT.rubber, x0, R, z1 - z * .06).m(cylZ(.038, .07, 24), MAT.rubber, x0, R, z0 + z * .03).build('cardan', { n: `Transmission ${nom}`, ex: [0, -.22, z * .14], step: 13 })) }
  }))
  root.add(new PB().m(cylZ(.024, .62), MAT.aluCast, xf - .16, s.tyreR - .03, 0).m(cylZ(.009, tr * 1.7), MAT.steel, xf - .16, s.tyreR - .03, 0).m(cylZ(.032, .1, 20, .02), MAT.rubber, xf - .16, s.tyreR - .03, .34).m(cylZ(.02, .1, 20, .032), MAT.rubber, xf - .16, s.tyreR - .03, -.34).m(tube([[xf - .16, s.tyreR - .03, -.2], [xf - .3, .5, -.28], [dx, dy - .12, -zs]], .012, 16), MAT.steel).build('cremaillere', { ex: [.1, -.26, 0], step: 12 }))
  for (const [i, x0] of [xf, xr].entries()) root.add(new PB().m(tube([[x0 - .16 + i * .3, s.tyreR - .02, tr - .16], [x0 + .12, s.tyreR - .06, .42], [x0 + .16, s.tyreR - .06, 0], [x0 + .12, s.tyreR - .06, -.42], [x0 - .16 + i * .3, s.tyreR - .02, -tr + .16]], .011, 40), MAT.steel).build('barre-stab', { n: `Barre antiroulis ${i ? 'arrière' : 'avant'}`, ex: [.06, -.22, 0], step: 12 }))
  root.add(new PB().m(box(.42, .05, .62, .015), MAT.dark, xf - .06, s.tyreR - .13, 0).m(box(.07, .06, .8, .015), MAT.dark, xr + .2, s.tyreR - .08, 0).m(box(.07, .06, .8, .015), MAT.dark, xr - .2, s.tyreR - .08, 0).m(box(.4, .05, .06, .012), MAT.dark, xr, s.tyreR - .08, .36).m(box(.4, .05, .06, .012), MAT.dark, xr, s.tyreR - .08, -.36).build('berceau', { ex: [0, -.42, 0], step: 14 }))

  /* ---- auxiliaires ---- */
  const nx = X(.27), rad = new PB(), rz = v.mount === 'rear-long' ? [-.52, .52] : [0], rw = rz.length > 1 ? .28 : .6
  rz.forEach(z => { rad.m(box(.03, .36, rw, .004), MAT.black, nx, .45, z).m(box(.05, .38, .035, .008), MAT.plastic, nx, .45, z + rw / 2).m(box(.05, .38, .035, .008), MAT.plastic, nx, .45, z - rw / 2); for (let i = 0; i < 12; i++) rad.m(box(.032, .003, rw), MAT.alu, nx, .285 + i * .03, z); if (rz.length < 2) rad.m(pipeX(.17, .16, .03), MAT.plastic, nx - .05, .46, z) })
  root.add(rad.build('radiateur', { ex: [.5, 0, 0], step: 13 }))
  if (e.turbos) { const big = look.intercooler ? 1.35 : 1, ic = new PB(), P0: V3[] = v.mount === 'rear-long' ? [[xr - .3, .5, .58], [xr - .3, .5, -.58]] : v.mount === 'mid-trans' ? [[xr + .1, .62, .5]] : [[nx + .05, .3, 0]]; P0.forEach(p => { const iw = P0.length > 1 || v.mount === 'mid-trans' ? .2 : .52; ic.m(box(.055 * big, .13 * big, iw, .006), MAT.alu, ...p); for (let i = 0; i < 5; i++) ic.m(box(.057 * big, .003, iw), MAT.dark, p[0], p[1] - .05 * big + i * .025 * big, p[2]); for (const z of [-1, 1]) ic.m(box(.06, .12 * big, .06, .02), MAT.aluCast, p[0], p[1], p[2] + z * (iw / 2 + .03)) }); root.add(ic.build('intercooler', { ex: [.62, -.05, 0], step: 13 })) }
  const inW = Wp(en.inPt), afx = v.mount === 'rear-long' ? xr - .5 : v.mount === 'mid-trans' ? xr + .1 : xf + .2, af = v3(afx, .62, back ? -.42 : trans ? -.42 : .5)
  root.add(new PB().m(box(.24, .17, .2, .03), MAT.plastic, ...arr(af)).m(box(.22, .03, .18, .004), MAT.oilf, af.x, af.y + .02, af.z).m(tube([[af.x, af.y + .03, af.z * .8], [(af.x + inW.x) / 2, Math.max(af.y, inW.y) + .04, (af.z + inW.z) / 2], arr(inW)], .032, 26), MAT.rubber).build('filtre-air', { ex: [.1, .5, 0], step: 13 }))
  root.add(new PB().m(box(.28, .18, .17, .012), MAT.black, back ? X(.75) : v.id.includes('g20') || v.id === 'm3-e46' ? X(B.L - .5) : xf + .12, .56, back ? -.2 : v.id.includes('g20') || v.id === 'm3-e46' ? .45 : -.52).m(cyl(.009, .02), MAT.steel, 0, -9, 0).build('batterie', { ex: [.1, .5, -.1], step: 13 }))
  const fx = v.mount === 'rear-long' ? xf - .1 : v.mount === 'mid-trans' ? xf - .15 : xr + .38; root.add(new PB().m(box(.34, .2, B.W * .5, .05), MAT.fuel, fx, .33, v.mount === 'front-long' && v.drive === 'Propulsion' ? .0 : 0).m(tube([[fx, .4, .3], [fx - .1, .6, .6], [fx - .15, .72, B.W * .44]], .022, 16), MAT.rubber).build('reservoir', { ex: [0, -.4, 0], step: 13 }))
  const out = en.exOut.map(Wp), exh = new PB(), cat = new PB(), sil = new PB(), xe = X(B.L) + .03, pr = look.exhaust === 'sport' ? .034 : .027, tips = look.exhaust === 'sport' || e.n >= 6 ? 2 : 1, tipR = look.exhaust === 'sport' ? .05 : .036
  if (v.mount === 'rear-long' || v.mount === 'mid-trans') { const mx = v.mount === 'rear-long' ? X(B.L) + .27 : xr - .42; sil.m(cylZ(.095, .72, 32), MAT.steel, mx, .33, 0); out.forEach((o, i) => { const z = out.length > 1 ? (i ? -.28 : .28) : .1; exh.m(tube([arr(o), [(o.x + mx) / 2, .27, (o.z + z) / 2], [mx + .08, .31, z]], pr, 22), MAT.heat); cat.m(cylX(.06, .13, 28), MAT.heat, (o.x + mx) / 2, .29, (o.z + z) / 2) }); for (const z of [-1, 1]) sil.m(tube([[mx, .33, z * .12], [xe + .15, .32, z * .13], [xe, .32, z * .14]], tipR * .8, 12), MAT.steel).m(pipeX(tipR, tipR * .82, .1), look.exhaust === 'sport' ? MAT.carbon : MAT.steel, xe, .32, z * .14) }
  else { const zt = v.drive === 'Traction' || (trans && awd) ? .14 : .19, xc = out[0].x - (trans ? .28 : .38), mx = xe + .32; out.forEach(o => { exh.m(tube([arr(o), [o.x - .1, .24, o.z * .8], [xc, .2, zt], [xc - .5, .19, zt]], pr, 26), MAT.heat) }); cat.m(latheX([[pr, -.12], [.062, -.08], [.062, .08], [pr, .12]]), MAT.heat, xc - .12, .2, zt); exh.m(tube([[xc - .4, .19, zt], [(xc + xr) / 2, .19, zt], [xr + .35, .2, zt], [xr + .1, .24, zt + .1], [mx + .15, .3, .2]], pr, 40), MAT.heat); sil.m(box(.26, .15, .52, .06), MAT.steel, mx, .3, .1).m(box(.3, .1, .16, .045), MAT.steel, (xc + xr) / 2, .19, zt); for (let i = 0; i < tips; i++) { const z = tips > 1 ? (i ? -.44 : .44) : .44; sil.m(tube([[mx, .3, z > 0 ? .3 : -.1], [xe + .12, .29, z], [xe, .29, z]], tipR * .8, 14), MAT.steel).m(pipeX(tipR, tipR * .82, .1), look.exhaust === 'sport' ? MAT.carbon : MAT.steel, xe, .29, z) } }
  root.add(exh.build('echappement', { ex: [0, -.5, 0], step: 13 }), cat.build('catalyseur', { ex: [0, -.56, .1], step: 13 }), sil.build('silencieux', { ex: [-.2, -.5, 0], step: 13 }))

  const ep = collect(en.root); ep.forEach(p => { const m = p.userData.part; m.step = 13; m.explode.multiplyScalar(.9) })
  const parts = collect(root)
  const steps: Step[] = [
    { t: 'Véhicule complet', d: 'Avancez pour le démonter. L’ordre suit la logique d’un atelier, simplifiée.' }, { t: back ? 'Déposer le capot avant' : 'Déposer le capot', d: 'Charnières et vérins. À deux : la pièce est légère mais se voile facilement.' },
    { t: `Déposer : ${lidN.toLowerCase()}`, d: 'Faisceau électrique, compas et réglages d’alignement à repérer avant de desserrer.' }, { t: 'Déposer les portes', d: 'On débranche le connecteur du pied avant, puis l’axe de charnière. Les airbags imposent de couper la batterie avant.' },
    { t: 'Déposer les vitrages', d: 'Pare-brise collé : il participe à la rigidité de la caisse. On le découpe au fil et on le recolle au polyuréthane.' }, { t: 'Déposer les boucliers', d: 'Peaux en plastique clipsées et vissées. Derrière : la vraie poutre de choc.' }, { t: 'Déposer les optiques', d: 'Réglage de hauteur obligatoire au remontage.' },
    { t: 'Déposer les ailes avant', d: 'Vissées, donc remplaçables, à la différence des flancs arrière.' }, { t: 'Découper les flancs arrière', d: 'Soudés à la caisse. En réparation, il faut couper et ressouder.' }, { t: roadster ? 'Retirer arceaux et tonneau' : 'Découper le pavillon', d: 'Soudé ou collé selon le modèle. On voit enfin l’armature.' },
    { t: 'Sortir sièges et volant', d: 'Quatre vis par siège, un connecteur d’airbag. Le volant porte lui aussi un airbag : intervention de professionnel.' }, { t: 'Sortir la planche de bord', d: 'Des dizaines de fixations. Derrière : chauffage, faisceau et colonne de direction.' },
    { t: 'Déposer roues, freins et suspensions', d: 'Voiture sur pont. Les ressorts sous charge exigent un compresseur adapté.' }, { t: 'Déposer la mécanique', d: 'Souvent par-dessous, moteur, boîte et berceau ensemble.' }, { t: 'La caisse nue', d: 'Ce qui reste porte tout, absorbe les chocs et définit le comportement.' }]
  return { key: 'car-' + v.id, root, parts, steps, flows: [], center: v3(-.02, B.H * .42, 0), radius: B.L * .52, floor: 0, flowSize: .012, surf: B, engine: en, engineRoot: eng, setPaint, update: q => { en.update!(q); const a = q.p.roll ? q.theta * .25 : 0; if (q.p.roll) wheels.forEach((w, i) => w.children.forEach(m => m.rotation.x = (i % 4 < 2 ? 1 : -1) * a)) } }
}
const lerpD = (a: number, b: number, t: number) => a + (b - a) * t
export { gear }
