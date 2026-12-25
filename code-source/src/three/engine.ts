import * as THREE from 'three'
import type { EngineSpec, GearKind } from '../data/types'
import { PB, MAT, v3, rad, cylX, cyl, cylZ, box, tube, curve, extrude, pipeX, torusX, latheX, gear, coil, beltPath, collect, type Part, type Assembly, type Flow, type V3, type Sim, type Step } from './util'
import { turboMerged } from './turbo'

export const PHASES = ['Combustion et détente', 'Échappement', 'Admission', 'Compression'] as const
const EX = [130, 372], IN = [348, 590]
const mod = (a: number, n: number) => ((a % n) + n) % n
const lift = (psi: number, [o, c]: number[]) => { let p = psi; if (o > 360 - 20 && psi < c - 720) p += 720; return p > o && p < c ? Math.sin(Math.PI * (p - o) / (c - o)) ** 2 : 0 }

/** Boucle de courroie ou de chaîne animée par le vilebrequin */
export function loop(circles: { y: number; z: number; r: number }[], x: number, pitch: number, geo: THREE.BufferGeometry, mat: THREE.Material) {
  const path = beltPath(circles, x), L = path.getLength(), N = 480, tab = Array.from({ length: N + 1 }, (_, i) => path.getPointAt(Math.min(.99999, i / N)))
  const n = Math.round(L / pitch), im = new THREE.InstancedMesh(geo, mat, n), M = new THREE.Matrix4(), q = new THREE.Quaternion(), ax = v3(1, 0, 0), one = v3(1, 1, 1), p = v3()
  im.frustumCulled = false
  const set = (s: number) => {
    for (let i = 0; i < n; i++) {
      const u = mod(i / n + s / L, 1) * N, a = Math.floor(u), f = u - a, A = tab[a], B = tab[(a + 1) % N]
      p.lerpVectors(A, B, f); q.setFromAxisAngle(ax, Math.atan2(B.z - A.z, B.y - A.y) + Math.PI / 2); im.setMatrixAt(i, M.compose(p, q, one))
    }
    im.instanceMatrix.needsUpdate = true
  }
  set(0); return { im, set }
}
const tray = (x: number, y: number, z: number, w: number) => [[box(x, w, z, .004), 0, -y, 0], [box(x, y, w), 0, -y / 2, z / 2], [box(x, y, w), 0, -y / 2, -z / 2], [box(w, y, z), x / 2, -y / 2, 0], [box(w, y, z), -x / 2, -y / 2, 0]] as [THREE.BufferGeometry, number, number, number][]

export interface EngineBuild extends Assembly { len: number; deck: number; hw: number; exOut: V3[]; inPt: V3; rear: number; front: number; top: number }

export function buildEngine(e: EngineSpec, kind: GearKind): EngineBuild {
  const root = new THREE.Group(), D = e.bore / 1000, S = e.stroke / 1000, r = S / 2, l = S * 1.62, ch = D * .36
  const deck = r + l + ch, banks = e.layout === 'I' ? 1 : 2, nb = e.n / banks, flat = e.layout === 'F'
  const sp = D * (flat ? 1.3 : e.layout === 'V' ? 1.08 : 1.12), Lb = nb * sp + .028, hw = D / 2 + .032, rc = r + .045, y0 = l - r - .022
  const beta = banks === 1 ? [0] : flat ? [Math.PI / 2, -Math.PI / 2] : [rad(e.vAngle / 2), -rad(e.vAngle / 2)]
  const din = (e.stroke + e.bore) / 2 // utilisé pour l'échelle du turbo
  const inS = beta.map(b => b === 0 ? 1 : -Math.sign(b))
  const G = (k: number, x: number, y: number, z: number): V3 => { const c = Math.cos(beta[k]), s = Math.sin(beta[k]); return [x, y * c - z * s, y * s + z * c] }
  const bankG = beta.map(b => { const g = new THREE.Group(); g.rotation.x = b; root.add(g); return g })

  /* cylindres */
  const cy = Array.from({ length: e.n }, (_, i) => {
    const k = Math.floor(i / nb), j = i % nb, x = ((nb - 1) / 2 - j) * sp + (e.layout === 'V' ? (k ? -.0115 : .0115) : flat ? (k ? -sp / 4 : sp / 4) : 0)
    const fire = e.order.indexOf(i + 1) * 720 / e.n
    return { i, k, x, fire, phase: beta[k] + rad(fire) }
  })

  /* vilebrequin */
  const crank = new PB(), pins = e.layout === 'V' ? cy.slice(0, nb).map(c => ({ x: c.x - .0115, p: c.phase, w: .048 })) : cy.map(c => ({ x: c.x, p: c.phase, w: .026 }))
  pins.forEach(q => {
    const cyp = Math.cos(q.p) * r, czp = Math.sin(q.p) * r
    crank.m(cylX(D * .29, q.w), MAT.steel, q.x, cyp, czp)
    for (const s of [-1, 1]) {
      const sh = new THREE.Shape(), a = 1.05, R = r + .03
      sh.absarc(0, r, D * .34, -.15, Math.PI + .15, false); sh.lineTo(-Math.sin(a) * R, -Math.cos(a) * R * .55); sh.absarc(0, 0, R, Math.PI + (Math.PI / 2 - a), -(Math.PI / 2 - a), false); sh.closePath()
      const t = flat ? .009 : .015
      crank.m(extrude(sh, t, .0015).translate(0, 0, -t / 2).rotateY(Math.PI / 2), MAT.dark, q.x + s * (q.w / 2 + t / 2), 0, 0, q.p)
    }
  })
  const mains = flat ? 7 : pins.length + 1
  for (let i = 0; i < mains; i++) crank.m(cylX(D * .33, flat ? .014 : .024), MAT.steel, (i / (mains - 1) - .5) * (Lb - .02))
  crank.m(cylX(.02, .07), MAT.steel, Lb / 2 + .02).m(gear(.024, 22, .014), MAT.dark, Lb / 2 + .022).m(cylX(.045, .022), MAT.steel, -Lb / 2 - .01)
  const crankP = crank.build('vilebrequin', { ex: [0, flat ? -.32 : -.1, 0], step: 14 }); root.add(crankP)
  const damper = new PB().m(pipeX(.07, .02, .026), MAT.black, Lb / 2 + .058).m(torusX(.071, .003), MAT.dark, Lb / 2 + .053).m(cylX(.022, .012, 6), MAT.zinc, Lb / 2 + .075).build('courroie-acc', { n: 'Poulie amortisseur de vilebrequin', ex: [.24, 0, 0], step: 6 }); root.add(damper)

  /* bielles, pistons, gaz */
  const rods: Part[] = [], pistons: Part[] = [], gas: THREE.Mesh[] = []
  cy.forEach(c => {
    const pb = new PB(), pr = D / 2 - .0006, H = ch + .02
    pb.m(cyl(pr, ch * .92, 36), MAT.alu, 0, ch * .54).m(cyl(pr * .72, .002, 30), MAT.dark, 0, ch - .0006)
    for (let i = 0; i < 3; i++) pb.m(cyl(pr + .0006, .0014, 36, undefined, true), MAT.dark, 0, ch * (.86 - i * .16))
    for (const s of [-1, 1]) pb.m(new THREE.CylinderGeometry(pr * .985, pr * .97, H - ch * .3, 16, 1, true, s > 0 ? -.8 : Math.PI - .8, 1.6), MAT.alu, 0, ch * .35 - H * .32)
    pb.m(cylX(D * .115, D * .7), MAT.steel)
    const p = pb.build('piston', { n: `Piston du cylindre ${c.i + 1}`, ex: [0, .16, 0], step: 13 }); p.position.x = p.userData.part.base.x = c.x; bankG[c.k].add(p); pistons.push(p)
    const sh = new THREE.Shape(); sh.moveTo(-.009, -.004); sh.lineTo(.009, -.004); sh.lineTo(.013, -l + D * .3); sh.lineTo(-.013, -l + D * .3); sh.closePath()
    const rb = new PB().m(extrude(sh, .012, .0012).translate(0, 0, -.006).rotateY(Math.PI / 2), MAT.aluCast).m(pipeX(D * .19, D * .118, .02), MAT.aluCast).m(pipeX(D * .39, D * .292, .021), MAT.aluCast, 0, -l).m(pipeX(D * .3, D * .285, .0212), MAT.copper, 0, -l)
    for (const s of [-1, 1]) rb.m(cyl(.0045, .034, 10), MAT.zinc, 0, -l - .004, s * D * .4)
    const q = rb.build('bielle', { n: `Bielle du cylindre ${c.i + 1}`, ex: [0, .02, 0], step: 13 }); q.position.x = q.userData.part.base.x = c.x; bankG[c.k].add(q); rods.push(q)
    const gm = new THREE.Mesh(cyl(D / 2 - .0012, 1, 30), new THREE.MeshBasicMaterial({ transparent: true, opacity: .4, depthWrite: false })); gm.position.x = c.x; gm.name = 'gaz'; gm.raycast = () => {}; bankG[c.k].add(gm); gas.push(gm)
  })

  /* bloc : fûts par banc + demi-carters, fenêtres laissées pour les bielles */
  const blk = new PB(), w = Math.asin(Math.min(.95, (D / 2 + .004) / rc)), sump = flat ? .3 : .84
  beta.forEach((b, k) => {
    const s = new THREE.Shape(), X = Lb / 2, c = .008; s.moveTo(-X + c, -hw); s.lineTo(X - c, -hw); s.lineTo(X, -hw + c); s.lineTo(X, hw - c); s.lineTo(X - c, hw); s.lineTo(-X + c, hw); s.lineTo(-X, hw - c); s.lineTo(-X, -hw + c); s.closePath()
    cy.filter(q => q.k === k).forEach(q => {
      const h = new THREE.Path(); h.absarc(q.x, 0, D / 2 + .0035, 0, Math.PI * 2, true); s.holes.push(h)
      for (const z of [-1, 1]) for (const a of [-.62, .62]) { const o = new THREE.Path(), R0 = D / 2 + .009, R1 = D / 2 + .017, m = z * Math.PI / 2 + a * .8; o.absarc(q.x, 0, R1, m - .3, m + .3, false); o.absarc(q.x, 0, R0, m + .3, m - .3, true); s.holes.push(o) }
    })
    blk.m(new THREE.ExtrudeGeometry(s, { depth: deck - y0, bevelEnabled: false, curveSegments: 22 }).rotateX(-Math.PI / 2), MAT.aluCast, ...G(k, 0, y0, 0), b)
    for (let i = 0; i < nb; i++) for (const z of [-1, 1]) blk.m(box(.012, deck - y0 - .02, .012, .003), MAT.aluCast, ...G(k, (i - (nb - 1) / 2) * sp + sp * .5 * (i === nb - 1 ? .86 : 1), (deck + y0) / 2, z * (hw + .004)), b)
  })
  const arcs: [number, number][] = []; { // intervalles angulaires pleins
    const cuts = [...beta.map(b => [b - w, b + w]), [Math.PI - sump, Math.PI + sump]].map(([a, b]) => [mod(a, 6.2832), mod(b, 6.2832)]).sort((a, b) => a[0] - b[0])
    cuts.forEach((c, i) => { const s0 = c[1], e0 = cuts[(i + 1) % cuts.length][0]; let a = s0, z = e0; if (z < a) z += Math.PI * 2; if (z - a > .02 && z - a < 6) arcs.push([a, z]) })
  }
  const P = (a: number, R: number): [number, number] => [-Math.sin(a) * R, Math.cos(a) * R]
  arcs.forEach(([a, b]) => { const s = new THREE.Shape(), n = 14; for (let i = 0; i <= n; i++) { const q = P(a + (b - a) * i / n, rc + .012); i ? s.lineTo(...q) : s.moveTo(...q) } for (let i = n; i >= 0; i--) s.lineTo(...P(a + (b - a) * i / n, rc)); s.closePath(); blk.m(extrude(s, Lb).translate(0, 0, -Lb / 2).rotateY(Math.PI / 2), MAT.aluCast) })
  for (let i = 0; i < mains; i++) {
    const s = new THREE.Shape(), A = flat ? Math.PI : 1.75, n = 24; for (let q = 0; q <= n; q++) { const p = P(-A + 2 * A * q / n, rc + .004); q ? s.lineTo(...p) : s.moveTo(...p) } for (let q = n; q >= 0; q--) s.lineTo(...P(-A + 2 * A * q / n, D * .345)); s.closePath()
    blk.m(extrude(s, .011).translate(0, 0, -.0055).rotateY(Math.PI / 2), MAT.aluCast, (i / (mains - 1) - .5) * (Lb - .011))
  }
  const block = blk.build('bloc', { ex: [0, 0, 0], step: 12, shell: true }); root.add(block)
  beta.forEach((_, k) => { const lb = new PB(); cy.filter(c => c.k === k).forEach(c => lb.m(new THREE.CylinderGeometry(D / 2 + .003, D / 2 + .003, deck - y0, 40, 1, true), MAT.steel, c.x, (deck + y0) / 2).m(new THREE.CylinderGeometry(D / 2, D / 2, deck - y0, 40, 1, true), MAT.steel, c.x, (deck + y0) / 2)); bankG[k].add(lb.build('cylindre', { ex: [0, .07, 0], step: 12, shell: true })) })

  /* culasse, soupapes, arbres à cames */
  const tilt = e.cams === 2 ? rad(14) : 0, zs = e.cams === 2 ? D * .235 : 0, camH = .123, sides = [1, -1]
  const camPos = (s: number): [number, number] => e.cams === 2 ? [deck + camH * Math.cos(tilt), s * (zs + camH * Math.sin(tilt))] : [deck + camH, 0]
  const valves: { mv: THREE.Group; sp: THREE.Mesh; c: typeof cy[0]; intake: boolean }[] = [], cams: { g: Part }[] = []
  beta.forEach((_, k) => {
    const B = bankG[k], is = inS[k], list = cy.filter(c => c.k === k), up = .1
    const hb = new PB(), fl = new THREE.Shape(); fl.moveTo(-Lb / 2, -hw); fl.lineTo(Lb / 2, -hw); fl.lineTo(Lb / 2, hw); fl.lineTo(-Lb / 2, hw); fl.closePath()
    const vx = e.valves === 4 ? [-D * .22, D * .22] : [0]
    list.forEach(c => sides.forEach(s => vx.forEach(dx => { const h = new THREE.Path(), x = e.cams === 2 ? c.x + dx : c.x + s * D * .235; h.absarc(x, -s * zs, D * .175, 0, Math.PI * 2, true); if (e.cams === 2 || s) fl.holes.push(h) })))
    hb.m(new THREE.ExtrudeGeometry(fl, { depth: .014, bevelEnabled: false, curveSegments: 14 }).rotateX(-Math.PI / 2), MAT.alu, 0, deck + .0015)
    for (const s of sides) hb.m(box(Lb, up, .012, .003), MAT.alu, 0, deck + up / 2, s * (hw - .006))
    for (const s of sides) hb.m(box(.012, up, hw * 2, .003), MAT.alu, s * (Lb / 2 - .006), deck + up / 2, 0)
    for (let i = 1; i < nb; i++) hb.m(box(.008, up * .7, hw * 2 - .02), MAT.alu, (i - nb / 2) * sp + (list[0].x - ((nb - 1) / 2) * sp), deck + up * .35)
    list.forEach(c => sides.forEach(s => { const x = e.cams === 2 ? c.x : c.x + s * D * .235; hb.m(tube([[x, deck + .012, s * zs], [x, deck + .035, s * (zs + .012)], [x, deck + .048, s * (hw + .006)]], e.valves === 4 ? .016 : .015, 14, 14), MAT.aluCast) }))
    for (let i = 0; i <= nb; i++) for (const s of sides) hb.m(cyl(.007, .012, 6), MAT.zinc, Math.max(-Lb / 2 + .012, Math.min(Lb / 2 - .012, (i - nb / 2) * sp)), deck + up + .001, s * (hw - .012))
    B.add(hb.build('culasse', { n: banks > 1 ? `Culasse, rangée ${k + 1}` : undefined, ex: [0, .27, 0], step: 8, shell: true }))

    const gs = new THREE.Shape(); gs.moveTo(-Lb / 2 - .004, -hw - .003); gs.lineTo(Lb / 2 + .004, -hw - .003); gs.lineTo(Lb / 2 + .004, hw + .003); gs.lineTo(-Lb / 2 - .004, hw + .003); gs.closePath()
    list.forEach(c => { const h = new THREE.Path(); h.absarc(c.x, 0, D / 2 + .001, 0, Math.PI * 2, true); gs.holes.push(h) })
    B.add(new PB().m(new THREE.ExtrudeGeometry(gs, { depth: .0016, bevelEnabled: false, curveSegments: 24 }).rotateX(-Math.PI / 2), MAT.gasket, 0, deck).build('joint-culasse', { ex: [0, .17, 0], step: 9 }))

    list.forEach(c => sides.forEach(s => {
      const intake = s === is, R = D * (intake ? .19 : .16), part = new THREE.Group(), mv = new THREE.Group(), vb = new PB(), sb = new PB()
      ;(e.cams === 2 && e.valves === 4 ? vx : [e.cams === 2 ? 0 : s * D * .235]).forEach(dx => {
        vb.m(cyl(R, .0022, 24), intake ? MAT.steel : MAT.heat, dx, .0012).m(cyl(R, .012, 24, .0032), intake ? MAT.steel : MAT.heat, dx, .0083).m(cyl(.003, .09, 10), MAT.steel, dx, .052).m(cyl(.0125, .004, 18), MAT.dark, dx, .094).m(cyl(.0148, .011, 20), MAT.steel, dx, .1015)
        sb.m(coil(.0105, .0016, .046, 6), MAT.spring, dx, 0)
      })
      const vg = vb.build('_'), sg = sb.build('_'); mv.add(...vg.children); const spg = sg.children[0] as THREE.Mesh; spg.position.y = .047
      part.add(mv, spg); part.position.set(c.x, deck, s * zs); part.rotation.x = s * tilt
      part.userData.part = { id: 'soupape', n: `Soupape${e.valves === 4 ? 's' : ''} ${intake ? 'd’admission' : 'd’échappement'}, cylindre ${c.i + 1}`, explode: v3(0, .4, s * .02), step: 8, shell: false, skin: false, base: part.position.clone(), baseQ: part.quaternion.clone() }
      B.add(part); valves.push({ mv, sp: spg, c, intake })
    }))

    const mk = (which: number[], z: number, y: number, name: string, ex: V3) => {
      const cb = new PB().m(cylX(.0115, Lb + .03), MAT.steel, .008)
      for (let i = 0; i <= nb; i++) cb.m(cylX(.0145, .014), MAT.steel, Math.max(-Lb / 2 + .01, Math.min(Lb / 2 - .01, (i - nb / 2) * sp + (list[0].x - ((nb - 1) / 2) * sp))))
      which.forEach(s => list.forEach(c => {
        const intake = s === is, peak = intake ? (IN[0] + IN[1]) / 2 : (EX[0] + EX[1]) / 2, q = Math.PI + s * tilt + rad(c.fire + peak) / 2, L = .0095, b = .016
        const sh = new THREE.Shape(), N = 40; for (let i = 0; i <= N; i++) { const a = i / N * Math.PI * 2, d = Math.abs(mod(a + Math.PI, 2 * Math.PI) - Math.PI), R = b + (d < 1.06 ? L * Math.cos(d / 1.06 * Math.PI / 2) ** 2 : 0), pt: [number, number] = [-Math.sin(a) * R, Math.cos(a) * R]; i ? sh.lineTo(...pt) : sh.moveTo(...pt) }
        ;(e.cams === 2 && e.valves === 4 ? vx : [e.cams === 2 ? 0 : s * D * .235]).forEach(dx => cb.m(extrude(sh, .013).translate(0, 0, -.0065).rotateY(Math.PI / 2), MAT.dark, c.x + dx, 0, 0, q))
      }))
      cb.m(gear(.046, 44, .012, .012), MAT.dark, Lb / 2 + (banks > 1 && k ? .034 : .022))
      if (e.timing === 'chain') cb.m(cylX(.03, .02), MAT.alu, Lb / 2 + .042)
      const p = cb.build('arbre-cames', { n: name, ex, step: 7 }); p.position.set(0, y, z); p.userData.part.base.copy(p.position); B.add(p); cams.push({ g: p })
    }
    if (e.cams === 2) sides.forEach(s => mk([s], camPos(s)[1], camPos(s)[0], s === is ? 'Arbre à cames d’admission' : 'Arbre à cames d’échappement', [0, .4, s * .05]))
    else mk([1, -1], 0, camPos(1)[0], 'Arbre à cames unique', [0, .4, 0])

    const cv = new PB(), sh = new THREE.Shape(), Hc = .062; sh.moveTo(-hw, 0); sh.lineTo(hw, 0); sh.lineTo(hw - .004, Hc * .6); sh.quadraticCurveTo(hw - .012, Hc, hw - .035, Hc); sh.lineTo(-hw + .035, Hc); sh.quadraticCurveTo(-hw + .012, Hc, -hw + .004, Hc * .6); sh.closePath()
    const ih = new THREE.Path(); ih.moveTo(-hw + .005, .001); ih.lineTo(-hw + .009, Hc * .58); ih.lineTo(-hw + .036, Hc - .005); ih.lineTo(hw - .036, Hc - .005); ih.lineTo(hw - .009, Hc * .58); ih.lineTo(hw - .005, .001); ih.closePath(); sh.holes.push(ih)
    cv.m(extrude(sh, Lb).translate(0, 0, -Lb / 2).rotateY(Math.PI / 2), MAT.dark, 0, deck + .102)
    for (const s of sides) cv.m(box(.004, Hc * .8, hw * 1.9), MAT.dark, s * (Lb / 2 - .002), deck + .102 + Hc * .42)
    for (let i = 0; i < 5; i++) cv.m(box(Lb * .9, .004, .004), MAT.dark, 0, deck + .102 + Hc + .001, (i - 2) * .018)
    cv.m(cyl(.022, .02, 20), MAT.black, Lb * .33, deck + .102 + Hc + .008, is * hw * .5)
    B.add(cv.build('couvre-culasse', { ex: [0, .5, 0], step: 5, shell: true }))

    list.forEach(c => {
      const y = deck + .017
      if (e.fuel === 'Essence') {
        const z = e.cams === 1 ? -is * .03 : 0, tx = e.cams === 1 ? is * .3 : 0
        B.add(new PB().m(cyl(.0055, .02, 12), MAT.steel, 0, .004).m(cyl(.0085, .01, 6), MAT.zinc, 0, .02).m(cyl(.005, .034, 12), MAT.lens, 0, .04).m(torusX(.003, .0009, 6, 12), MAT.steel, 0, -.007).build('bougie', { n: `Bougie du cylindre ${c.i + 1}`, ex: [0, .56, 0], step: 4, at: [c.x, y, z], rot: [tx, 0, 0] }))
        if (e.cams === 2) B.add(new PB().m(cyl(.009, .085, 14), MAT.rubber, 0, .1).m(box(.034, .026, .03, .005), MAT.plastic, 0, .155).build('bobine', { n: `Bobine du cylindre ${c.i + 1}`, ex: [0, .6, 0], step: 4, at: [c.x, y, z] }))
      } else B.add(new PB().m(cyl(.0045, .1, 10), MAT.steel, 0, .045).m(box(.012, .012, .012, .002), MAT.plastic, 0, .1).build('bougie-prechauffage', { ex: [0, .5, -.1], step: 4, at: [c.x + .014, y, -is * .012], rot: [-is * .35, 0, 0] }))
      const di = e.injection !== 'indirecte', cr = e.injection === 'common-rail'
      const ib = new PB().m(cyl(.0035, .03, 12), MAT.steel, 0, .015).m(cyl(.009, .045, 14), MAT.dark, 0, .05).m(cyl(.0065, .025, 12), MAT.steel, 0, .083).m(box(.018, .014, .014, .003), MAT.plastic, .012, .058)
      B.add(ib.build('injecteur', { n: `Injecteur du cylindre ${c.i + 1}`, ex: [0, .16, is * .16], step: 4, at: cr ? [c.x, deck + .04, 0] : di ? [c.x, deck + .006, is * (D / 2 - .012)] : [c.x, deck + .06, is * (hw + .012)], rot: cr ? [0, 0, 0] : di ? [is * 1.13, 0, 0] : [is * .8, 0, 0] }))
    })
    const [ry, rz] = e.injection === 'common-rail' ? [deck + .19, is * .03] : e.injection === 'indirecte' ? [deck + .13, is * (hw + .075)] : [deck + .052, is * (hw + .052)]
    const rail = new PB().m(cylX(.009, Lb * .94), MAT.steel, 0, ry, rz); list.forEach(c => rail.m(cyl(.005, .014, 10), MAT.steel, c.x, ry - .01, rz)); B.add(rail.build('injecteur', { n: 'Rampe d’injection', ex: [0, .2, is * .2], step: 4 }))
  })

  /* distribution et accessoires */
  const loops: { set: (s: number) => void; r: number }[] = [], xf = Lb / 2 + .022
  beta.forEach((_, k) => {
    const cs = e.cams === 2 ? sides.map(s => { const p = G(k, 0, camPos(s)[0], camPos(s)[1]); return { y: p[1], z: p[2], r: .047 } }) : [{ y: camPos(1)[0], z: 0, r: .047 }]
    if (e.timing === 'belt') cs.push({ y: .1, z: .035, r: .028 })
    const L = loop([{ y: 0, z: 0, r: .0245 }, ...cs], xf + (k ? .012 : 0), e.timing === 'chain' ? .0085 : .0075, e.timing === 'chain' ? box(.009, .0072, .0052, .0016) : box(.02, .008, .0045), e.timing === 'chain' ? MAT.chain : MAT.belt)
    const g = new PB().add(L.im); if (e.timing === 'belt') g.m(cylX(.026, .024), MAT.steel, xf, .1, .035)
    root.add(g.build('distribution', { n: e.timing === 'chain' ? 'Chaîne de distribution' : 'Courroie de distribution', ex: [.16, 0, 0], step: 6 })); loops.push({ set: L.set, r: .0245 })
  })
  const tc = new PB(); beta.forEach((b, k) => tc.m(box(.006, deck + .11, hw * 1.7, .003), MAT.aluCast, ...G(k, Lb / 2 + .046, (deck + .1) / 2, 0), b)); root.add(tc.build('distribution', { n: 'Carter de distribution', ex: [.3, 0, 0], step: 6, shell: true }))
  const xa = Lb / 2 + .058, acc = flat ? { alt: [.17, -.1], wp: [-.1, .11], ac: [.17, .11] } : e.layout === 'V' ? { alt: [.02, -.2], wp: [.14, 0], ac: [-.03, .19] } : { alt: [.13, inS[0] * -(hw + .07)], wp: [.09, inS[0] * .055], ac: [-.02, inS[0] * (hw + .07)] }
  const [ay, az] = acc.alt, [wy, wz] = acc.wp, [cY, cz] = acc.ac
  const bl = loop([{ y: 0, z: 0, r: .071 }, { y: ay, z: az, r: .03 }, { y: cY, z: cz, r: .055 }, ...(Math.abs(wz) > .1 || e.layout === 'V' ? [{ y: wy, z: wz, r: .055 }] : [])], xa, .0095, box(.022, .0098, .004), MAT.belt)
  root.add(new PB().add(bl.im).build('courroie-acc', { ex: [.3, 0, 0], step: 6 })); loops.push({ set: bl.set, r: .071 })
  root.add(new PB().m(cylX(.055, .075), MAT.aluCast, xa - .07, ay, az).m(cylX(.05, .02, 28, .03), MAT.alu, xa - .025, ay, az).m(cylX(.03, .022), MAT.dark, xa, ay, az).m(cylX(.058, .012), MAT.dark, xa - .08, ay, az).build('alternateur', { ex: [.12, 0, Math.sign(az) * .22], step: 6 }))
  root.add(new PB().m(cylX(.05, .13), MAT.aluCast, xa - .1, cY, cz).m(cylX(.056, .024), MAT.dark, xa, cY, cz).m(cyl(.012, .03), MAT.steel, xa - .11, cY + .055, cz).build('compresseur-clim', { ex: [.12, -.05, Math.sign(cz) * .22], step: 6 }))
  root.add(new PB().m(cylX(.05, .02), MAT.aluCast, Lb / 2 + .052, wy, wz).m(cylX(.055, .012), MAT.steel, xa, wy, wz).m(cylX(.034, .012, 24, .03), MAT.brass, Lb / 2 + .036, wy, wz).m(tube([[xa - .02, wy, wz], [xa - .01, wy + .03, wz + Math.sign(wz || 1) * .06], [xa + .06, wy + .02, wz + Math.sign(wz || 1) * .1]], .018, 20), MAT.rubber).build('pompe-eau', { ex: [.36, 0, 0], step: 6 }))

  /* bas moteur */
  const panY = -rc * Math.cos(sump) * (flat ? .98 : 1), pd = flat ? .055 : .115, pz = 2 * (rc + .01) * Math.sin(sump) + (flat ? .1 : .015), pan = new PB()
  tray(Lb * .98, pd, pz, .005).forEach(([g, x, y, z]) => pan.m(g, MAT.dark, x, y + panY, z)); pan.m(cylZ(.009, .012, 6), MAT.zinc, -Lb * .3, panY - pd + .02, pz / 2 + .003); for (let i = 0; i < 6; i++) pan.m(box(.004, .004, pz * .9), MAT.dark, (i - 2.5) * Lb * .15, panY - pd - .003)
  root.add(pan.build('carter-huile', { ex: [0, -.24, 0], step: 11, shell: true }))
  root.add(new PB().m(box(.03, .055, .075, .008), MAT.alu, Lb / 2 - .035, panY - .02, 0).m(gear(.018, 10, .02), MAT.steel, Lb / 2 - .012, panY - .02, .014).m(tube([[Lb / 2 - .04, panY - .04, 0], [Lb * .25, panY - pd * .75, 0], [0, panY - pd * .8, 0]], .009, 20), MAT.steel).m(cyl(.026, .008), MAT.steel, 0, panY - pd * .85).build('pompe-huile', { ex: [.05, -.12, 0], step: 11 }))
  const fz = flat ? .16 : e.layout === 'V' ? .16 : -inS[0] * (hw + .045), fy = flat ? -.11 : .02
  root.add(new PB().m(cyl(.034, .08), MAT.oilf, -Lb * .18, fy, fz).m(cyl(.036, .012), MAT.black, -Lb * .18, fy + .045, fz).m(box(.05, .03, .05, .006), MAT.aluCast, -Lb * .18, fy + .065, fz * .84).build('filtre-huile', { ex: [0, -.06, Math.sign(fz) * .2], step: 11 }))

  /* volant moteur et liaison boîte */
  const xr = -Lb / 2 - .032, spinR = new THREE.Group(); root.add(spinR)
  spinR.add(new PB().m(pipeX(.135, .02, .018, 48), MAT.iron, xr).m(gear(.139, 110, .01, .13), MAT.steel, xr + .004).build('volant-moteur', { ex: [-.12, 0, 0], step: 10 }))
  if (kind === 'auto') spinR.add(new PB().m(latheX([[.03, .04], [.09, .038], [.125, .018], [.128, -.01], [.11, -.04], [.05, -.052], [.03, -.07]]), MAT.steel, xr - .055).build('convertisseur', { ex: [-.27, 0, 0], step: 10 }))
  else {
    const n = kind === 'dct' ? 2 : 1
    for (let i = 0; i < n; i++) {
      const x = xr - .016 - i * .024, cd = new PB().m(pipeX(.112 - i * .018, .074 - i * .01, .008, 44), MAT.friction, x).m(pipeX(.075, .014, .003), MAT.steel, x); for (let j = 0; j < 6; j++) { const a = j / 6 * 6.283; cd.m(cylX(.009, .012, 10), MAT.spring, x, Math.cos(a) * .045, Math.sin(a) * .045) }
      spinR.add(cd.build('embrayage', { n: kind === 'dct' ? `Double embrayage, disque ${i ? 'pair' : 'impair'}` : 'Disque d’embrayage', ex: [-.2 - i * .06, 0, 0], step: 10 }))
    }
    const pp = new PB().m(pipeX(.115, .07, .012, 44), MAT.iron, xr - .03 - (n - 1) * .024).m(latheX([[.128, .012], [.128, -.004], [.1, -.014], [.05, -.018]]), MAT.dark, xr - .038 - (n - 1) * .024); for (let j = 0; j < 18; j++) { const a = j / 18 * 6.283; pp.m(box(.002, .055, .009), MAT.steel, xr - .056 - (n - 1) * .024, Math.cos(a) * .05, Math.sin(a) * .05, a) }
    spinR.add(pp.build('embrayage', { n: 'Mécanisme d’embrayage (plateau de pression)', ex: [-.3 - n * .05, 0, 0], step: 10 }))
  }
  root.add(new PB().m(cylX(.036, .12), MAT.dark, xr + .1, -.04, -.165).m(cylX(.022, .09), MAT.aluCast, xr + .09, .012, -.175).m(gear(.014, 9, .02), MAT.steel, xr + .02, -.04, -.153).build('demarreur', { ex: [.05, -.05, -.2], step: 10 }))

  /* collecteurs et suralimentation */
  const tr: [Part, Part][] = [], exOut: V3[] = [], flows: Flow[] = [], top = flat ? deck * .55 : e.layout === 'V' ? (deck + .16) * Math.cos(beta[0]) : deck + .165
  const plen: V3 = e.layout === 'I' ? [0, deck + .07, inS[0] * (hw + .19)] : [0, flat ? .27 : (deck + .05) * .707 + .15, 0], im = new PB()
  im.m(cylX(flat ? .035 : .042, Lb * .95, 24), MAT.plastic, ...plen); for (const s of [-1, 1]) im.m(new THREE.SphereGeometry(flat ? .035 : .042, 20, 12), MAT.plastic, plen[0] + s * Lb * .475, plen[1], plen[2])
  const inPt: V3 = [Lb * .475 + .07, plen[1], plen[2]]; im.m(cylX(.033, .07), MAT.aluCast, Lb * .475 + .045, plen[1], plen[2]).m(pipeX(.044, .031, .012), MAT.aluCast, Lb * .475 + .07, plen[1], plen[2]).m(box(.03, .05, .03, .005), MAT.plastic, Lb * .475 + .045, plen[1] + .04, plen[2] + .03)
  cy.forEach(c => {
    const p0 = G(c.k, c.x, deck + .05, inS[c.k] * (hw + .004)), p1 = G(c.k, c.x, deck + (flat ? .06 : .075), inS[c.k] * (hw + (e.layout === 'I' ? .09 : .05))), pe: V3 = [c.x, plen[1] + (e.layout === 'I' ? .03 : -.02), plen[2] + (e.layout === 'I' ? -.01 : (c.k ? -.02 : .02))]
    im.m(tube([p0, p1, pe], .018, 20, 12), e.fuel === 'Diesel' || e.turbos ? MAT.plastic : MAT.aluCast)
    flows.push({ kind: 'air', n: 10, c: curve([inPt, [Lb * .3, plen[1], plen[2]], [c.x + .01, plen[1], plen[2]], pe, p1, p0, G(c.k, c.x, deck + .015, inS[c.k] * zs), G(c.k, c.x, deck - .02, 0)]) })
  })
  root.add(im.build('collecteur-admission', { ex: e.layout === 'I' ? [0, .1, inS[0] * .3] : [0, .36, 0], step: 2, shell: true }))
  if (e.layout !== 'F' && e.id !== 'xu9') root.add(new PB().m(box(Lb * .92, .022, e.layout === 'V' ? .3 : hw * 2.3, .01), MAT.black, 0, top + (e.layout === 'V' ? .1 : .042), 0).m(box(Lb * .7, .006, .03, .002), MAT.dark, 0, top + (e.layout === 'V' ? .112 : .054), 0).build('cache-moteur', { ex: [0, .75, 0], step: 1, shell: true }))

  beta.forEach((_, k) => {
    const list = cy.filter(c => c.k === k), xs = -inS[k], em = new PB(), hasT = e.turbos > 0 && (flat || k === 0), sc = .85 + e.ch / Math.max(1, e.turbos) / 900 + (din - 88) * 0
    const col: V3 = hasT ? (flat ? G(k, -.03, deck * .72, xs * (hw + .1)) : [-.03, deck - .045, xs * (hw + .1)]) : G(k, -Lb * .34, deck - .12, xs * (hw + .085))
    list.forEach(c => { const p0 = G(k, c.x, deck + .05, xs * (hw + .002)), p1 = G(k, c.x, deck + .04, xs * (hw + .05)), pts: V3[] = [p0, p1, [(c.x + col[0] * 2) / 3, p1[1] * .45 + col[1] * .55, p1[2] * .45 + col[2] * .55], col]; em.m(tube(pts, .017, 26, 12), MAT.heat); flows.push({ kind: 'gaz', n: 10, c: curve([G(k, c.x, deck - .02, 0), G(k, c.x, deck + .015, xs * zs), ...pts, ...(hasT ? [] : [[col[0] - .1, col[1] - .05, col[2]] as V3])]) }) })
    em.m(box(Lb * .92, .012, .036, .003), MAT.iron, ...G(k, 0, deck + .05, xs * (hw + .006)), beta[k] + Math.PI / 2 * 1)
    if (hasT) {
      const T = turboMerged(sc), g = new THREE.Group(), pos: V3 = [col[0] + .06 * sc, col[1] + (flat ? -.03 : -.005), col[2] + Math.sign(col[2]) * .045]
      g.position.set(...pos); T.g.userData.part.explode = v3(0, flat ? -.12 : .05, Math.sign(col[2]) * .22); T.T.userData.part.explode.copy(T.g.userData.part.explode); T.C.userData.part.explode.copy(T.g.userData.part.explode); T.T.userData.part.step = T.C.userData.part.step = 3
      g.add(T.g, T.T, T.C); root.add(g); tr.push([T.T, T.C]); exOut.push([pos[0] - .13 * sc, pos[1], pos[2]])
      flows.push({ kind: 'gaz', n: 14, c: curve([col, [pos[0] - .052, pos[1], pos[2]], [pos[0] - .13, pos[1], pos[2]], [pos[0] - .26, pos[1] - .06, pos[2]]]) })
      flows.push({ kind: 'air', n: 14, c: curve([[pos[0] + .28, pos[1] + .03, pos[2]], [pos[0] + .13, pos[1], pos[2]], [pos[0] + .06, pos[1], pos[2]], [pos[0] + .06, pos[1] + .03, pos[2] + Math.sign(col[2]) * .06], [pos[0] + .3, pos[1] - .02, pos[2] + Math.sign(col[2]) * .06]]) })
    } else { em.m(tube([col, [col[0] - .05, col[1] - .03, col[2]], [col[0] - .12, col[1] - .06, col[2]]], .027, 14), MAT.heat); exOut.push([col[0] - .12, col[1] - .06, col[2]]) }
    root.add(em.build('collecteur-echap', { ex: flat ? [0, -.16, 0] : [0, 0, xs * .16], step: 3 }))
  })

  /* circuits */
  const oz = flat ? .05 : rc * .8, pm: V3 = [Lb / 2 - .03, panY - .02, 0]
  flows.push({ kind: 'huile', n: 26, c: curve([[0, panY - pd * .8, 0], [Lb * .25, panY - pd * .7, 0], pm, [Lb * .2, fy, fz * .8], [-Lb * .18, fy, fz], [-Lb * .1, fy + .06, fz * .6], [Lb * .4, .06, -oz * .4], [0, .058, 0], [-Lb * .42, .05, 0]]) })
  for (let i = 0; i < mains; i++) flows.push({ kind: 'huile', n: 4, c: curve([[(i / (mains - 1) - .5) * Lb * .95, .055, 0], [(i / (mains - 1) - .5) * Lb * .95, 0, .01], [(i / (mains - 1) - .5) * Lb * .95, panY - .03, .02]]) })
  beta.forEach((_, k) => sides.forEach(s => {
    const h = s * (hw - .02); flows.push({ kind: 'huile', n: 22, c: curve([[Lb * .42, .05, 0], G(k, Lb * .46, y0, h), G(k, Lb * .46, deck + .1, h), G(k, Lb * .3, deck + camH + .01, s * .05), G(k, -Lb * .4, deck + camH + .01, s * .05), G(k, -Lb * .47, deck + .05, h), G(k, -Lb * .47, y0, h), [-Lb * .3, panY - .03, s * .02], [0, panY - pd * .8, 0]]) })
    const j = s * (D / 2 + .013), wv: V3[] = []; for (let i = 0; i <= nb * 2; i++) wv.push(G(k, Lb * .44 - i / (nb * 2) * Lb * .88, deck - .055 + (i % 2 ? .02 : -.02), j))
    flows.push({ kind: 'eau', n: 40, c: curve([[xa + .28, wy - .1, wz + .1], [xa + .05, wy, wz + .02], [Lb / 2 + .03, wy, wz], ...wv, G(k, -Lb * .46, deck + .03, s * .05), G(k, 0, deck + .035, s * .05), G(k, Lb * .46, deck + .035, s * .04), [xa + .04, deck * Math.max(.5, Math.cos(beta[k])) + .06, 0], [xa + .3, deck * Math.max(.5, Math.cos(beta[k])) + .06, .05]]) })
  }))

  const cIn = new THREE.Color('#5fa7d6'), cHot = new THREE.Color('#ffb255'), cEx = new THREE.Color('#8d8078'), cCo = new THREE.Color('#dfe9ec'), col = new THREE.Color()
  const update = (s: Sim) => {
    const th = s.theta, deg = mod(th * 180 / Math.PI, 720)
    crankP.rotation.x = -th; damper.rotation.x = -th; spinR.rotation.x = -th
    cy.forEach((c, i) => {
      const a = c.phase - th - beta[c.k], y = r * Math.cos(a) + Math.sqrt(l * l - (r * Math.sin(a)) ** 2), P = pistons[i], R = rods[i], psi = mod(deg - c.fire, 720)
      P.children.forEach(m => m.position.y = y); R.children.forEach(m => { m.position.y = y; m.rotation.x = Math.asin(-r * Math.sin(a) / l) })
      const m = gas[i], h = Math.max(.0008, deck - (y + ch)); m.scale.y = h; m.position.y = deck - h / 2
      const mt = m.material as THREE.MeshBasicMaterial
      if (psi < 180) { col.copy(cHot).lerp(cEx, psi / 180); mt.opacity = .85 - psi / 180 * .5 } else if (psi < 360) { col.copy(cEx); mt.opacity = .35 } else if (psi < 540) { col.copy(cIn); mt.opacity = .32 } else { col.copy(cIn).lerp(cCo, (psi - 540) / 180); mt.opacity = .32 + (psi - 540) / 180 * .4 }
      mt.color.copy(col)
    })
    valves.forEach(v => { const L = lift(mod(deg - v.c.fire, 720), v.intake ? IN : EX) * .0095; v.mv.position.y = -L; v.sp.scale.y = (.046 - L) / .046 })
    cams.forEach(c => c.g.children.forEach(m => m.rotation.x = -th / 2))
    loops.forEach(L => L.set(th * L.r)); tr.forEach(([a, b]) => { a.children.forEach(m => m.rotation.x = -th * 2.4); b.children.forEach(m => m.rotation.x = -th * 2.4) })
  }
  update({ theta: .6, t: 0, dt: 0, rpm: 0, p: {} })
  const S0: Step[] = [
    { t: 'Moteur complet', d: 'Tout est en place. Avancez pour démonter dans l’ordre d’un atelier.' },
    { t: 'Déposer le cache moteur', d: 'Clipsé sur des plots en caoutchouc. Il protège, isole du bruit et cache l’essentiel.' },
    { t: 'Déposer l’admission', d: 'Collecteur, papillon et conduits. On obture aussitôt les conduits de la culasse : un écrou tombé dedans coûte un moteur.' },
    { t: `Déposer l’échappement${e.turbos ? ' et le turbo' : ''}`, d: 'Goujons chauffés et refroidis des milliers de fois : dégrippant, patience et joints neufs au remontage.' },
    { t: 'Déposer l’allumage et l’injection', d: 'Le circuit de carburant est d’abord dépressurisé. Les joints d’injecteurs ne se réutilisent pas.' },
    { t: 'Déposer le couvre-culasse', d: 'Les arbres à cames apparaissent. On desserre du centre vers l’extérieur pour ne pas voiler la pièce.' },
    { t: 'Déposer la distribution', d: 'Le moteur est d’abord calé au point mort haut et piégé avec un outillage dédié. Une erreur d’une dent et les soupapes touchent les pistons.' },
    { t: 'Déposer les arbres à cames', d: 'Les chapeaux de paliers sont numérotés : chacun retrouve sa place et son sens.' },
    { t: 'Déposer la culasse', d: 'Vis desserrées en plusieurs passes, en croisé, moteur froid. Les soupapes viennent avec elle.' },
    { t: 'Retirer le joint de culasse', d: 'Toujours neuf au remontage. Il sépare la combustion, l’huile et l’eau sur moins de deux millimètres.' },
    { t: 'Déposer le volant et l’embrayage', d: 'La boîte est séparée du moteur. Les vis de volant sont à usage unique.' },
    { t: 'Déposer le carter d’huile et la pompe', d: 'Après vidange. On inspecte le fond : des paillettes trahissent des coussinets usés.' },
    { t: 'Retirer le bloc', d: 'En réalité le bloc reste sur le banc et on en sort les pièces. Ici, il s’efface pour montrer l’équipage mobile seul.' },
    { t: 'Séparer pistons et bielles', d: 'Chaque chapeau de bielle est apparié à sa bielle. Vis à remplacer, coussinets à mesurer.' },
    { t: 'Le vilebrequin seul', d: 'L’axe autour duquel tout s’organise. On contrôle ses portées au centième de millimètre.' },
  ]
  return { key: 'moteur-' + e.id, root, parts: collect(root), steps: S0, flows, center: v3(0, flat ? .03 : deck * .42, 0), radius: Math.max(Lb * .8, flat ? .5 : .46), floor: panY - pd - .03, flowSize: .0045, update, len: Lb, deck, hw, exOut, inPt, rear: xr, front: xa, top }
}
