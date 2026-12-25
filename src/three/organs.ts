import * as THREE from 'three'
import { PB, MAT, v3, box, cyl, cylX, cylZ, pipeX, gear, latheX, tube, torusX, coil, collect, curve, lerp, clamp, extrude, type Assembly, type Part, type V3 } from './util'

const TAU = Math.PI * 2
const spin = (p: Part, a: number) => p.children.forEach(c => c.rotation.x = a)

/** Boîte à deux arbres. p.gear : 0 = point mort, 1..n */
export function gearboxManual(gears: number, real?: number[]): Assembly & { ratios: number[] } {
  const root = new THREE.Group(), ratios = real ?? [3.6, 2.1, 1.45, 1.12, .92, .76].slice(0, gears), c = .082, X = (i: number) => .15 - i * .052 - Math.floor(i / 2) * .012
  const A = new PB().m(cylX(.013, .44), MAT.steel, .02), loose: Part[] = [], N = 34
  ratios.forEach((q, i) => {
    const ri = c / (1 + q), ro = c - ri, x = X(i), ti = Math.max(9, Math.round(N * ri / c * 2)), to = Math.round(ti * q)
    A.m(gear(ri, ti, .021, 0, 1, .006), MAT.steel, x)
    const g = new PB().m(gear(ro, to, .021, .02, 1, .006), MAT.aluCast, x).m(pipeX(.027, .02, .012), MAT.brass, x + (i % 2 ? .016 : -.016)).build('arbre-secondaire', { n: `Pignon fou de ${i + 1}${i ? 'e' : 're'} (rapport ${q.toFixed(2).replace('.', ',')})`, ex: [0, -.02 - i * .0, .2 + (i % 2) * .06], step: 3, at: [0, -c, 0] })
    g.children.forEach(m => (m as THREE.Mesh).material = ((m as THREE.Mesh).material as THREE.Material).clone()); loose.push(g); root.add(g)
  })
  const inp = A.build('arbre-primaire', { ex: [0, .16, 0], step: 4 }); root.add(inp)
  const O = new PB().m(cylX(.0185, .46), MAT.steel, -.02), out = O.build('arbre-secondaire', { n: 'Arbre secondaire (sortie)', ex: [0, -.14, 0], step: 4, at: [0, -c, 0] }); root.add(out)
  const sl: Part[] = [], fk: Part[] = []
  for (let k = 0; k < Math.ceil(ratios.length / 2); k++) {
    const x = (X(k * 2) + X(k * 2 + 1)) / 2, s = new PB().m(gear(.035, 40, .012, .022, 1, .003), MAT.zinc).m(torusX(.037, .0025, 6, 40), MAT.steel, .004).m(torusX(.037, .0025, 6, 40), MAT.steel, -.004).build('synchro', { n: `Synchroniseur ${k * 2 + 1}-${k * 2 + 2}`, ex: [0, -.02, -.2], step: 3, at: [x, -c, 0] })
    const f = new PB().m(new THREE.TorusGeometry(.042, .005, 8, 24, Math.PI).rotateY(Math.PI / 2), MAT.brass).m(box(.012, .02, .012, .002), MAT.brass, 0, .05, 0).build('synchro', { n: `Fourchette ${k * 2 + 1}-${k * 2 + 2}`, ex: [0, .1, -.12], step: 2, at: [x, -c, 0], rot: [-Math.PI / 2, 0, 0] })
    root.add(s, f); sl.push(s); fk.push(f)
  }
  root.add(new PB().m(cylX(.006, .4), MAT.steel, 0, -c, -.05).build('synchro', { n: 'Axe de fourchettes', ex: [0, .1, -.16], step: 2 }))
  const h = new PB(), wall = (g: THREE.BufferGeometry, x: number, y: number, z: number) => h.m(g, MAT.aluCast, x, y, z)
  wall(box(.4, .008, .19), .0, .055, 0); wall(box(.4, .008, .19), 0, -.185, 0); wall(box(.4, .24, .008), 0, -.065, .095); wall(box(.4, .24, .008), 0, -.065, -.095)
  h.m(pipeX(.12, .03, .01), MAT.aluCast, .2, -.05); h.m(pipeX(.1, .03, .01), MAT.aluCast, -.2, -.07); h.m(latheX([[.12, .2], [.16, .3], [.165, .3], [.125, .2]]), MAT.aluCast, 0, -.02)
  for (let i = 0; i < 6; i++) h.m(box(.006, .235, .2), MAT.aluCast, -.15 + i * .06, -.065); root.add(h.build('boite', { n: 'Carter de boîte', ex: [0, .32, 0], step: 1, shell: true }))
  const hl = new THREE.Color('#e3cf57'), blk = new THREE.Color(0)
  let sx = sl.map(() => 0)
  return {
    key: 'boite-manuelle', root, parts: collect(root), ratios, center: v3(.03, -.05, 0), radius: .27, floor: -.2, flowSize: .003,
    steps: [{ t: 'Boîte complète', d: 'Deux arbres parallèles, tous les pignons en prise en permanence.' }, { t: 'Ouvrir le carter', d: 'Carter en aluminium en deux parties. L’étanchéité est assurée par une pâte à joint.' }, { t: 'Retirer les fourchettes', d: 'Elles transmettent le geste du levier aux baladeurs.' }, { t: 'Retirer pignons fous et synchros', d: 'Chaque bague en laiton freine le pignon avant l’engagement des crabots.' }, { t: 'Séparer les arbres', d: 'Restent l’arbre primaire, lié à l’embrayage, et l’arbre secondaire, lié au différentiel.' }],
    flows: [],
    update: s => {
      const g = Math.round(s.p.gear ?? 0), a = s.theta
      spin(inp, -a); const os = g ? a / ratios[g - 1] : 0; spin(out, os)
      loose.forEach((p, i) => { spin(p, a / ratios[i] + Math.PI / Math.round(Math.max(9, Math.round(34 * (c / (1 + ratios[i])) / c * 2)) * ratios[i])); p.children.forEach(m => { const mt = (m as THREE.Mesh).material as THREE.MeshStandardMaterial; if (mt.emissive && !p.userData.hot) { mt.emissive.copy(g === i + 1 ? hl : blk); mt.emissiveIntensity = g === i + 1 ? .35 : 0 } }) })
      sx = sx.map((v, k) => { const t = g && Math.floor((g - 1) / 2) === k ? ((g - 1) % 2 ? -.013 : .013) : 0; return lerp(v, t, .16) })
      sl.forEach((p, k) => { p.children.forEach(m => { m.position.x = sx[k]; m.rotation.x = os }); fk[k].children.forEach(m => m.position.x = sx[k]) })
    },
  }
}

/** Train épicycloïdal. p.mode : 0 réduction (couronne bloquée), 1 prise directe, 2 surmultiplication (planétaire bloqué), 3 inversion (porte-satellites bloqué) */
export function planetary(): Assembly {
  const root = new THREE.Group(), Zs = 30, Zp = 18, Zr = 66, m = .0022, rs = Zs * m / 2, rp = Zp * m / 2, rr = Zr * m / 2, rc = rs + rp
  const sun = new PB().m(gear(rs, Zs, .026, .012, 1, .004), MAT.zinc).m(cylX(.012, .2), MAT.steel, .1).build('train-epi', { n: 'Planétaire (pignon central)', ex: [.17, 0, 0], step: 3 })
  const ringS = new THREE.Shape(); ringS.absarc(0, 0, rr + .013, 0, TAU, false); const hole = new THREE.Path()
  for (let i = 0; i < Zr; i++) for (const [f, d] of [[0, .0024], [.22, .0024], [.38, -.0018], [.62, -.0018], [.78, .0024]]) { const a = (i + f) / Zr * TAU, R = rr + d; if (!i && !f) hole.moveTo(Math.cos(a) * R, Math.sin(a) * R); else hole.lineTo(Math.cos(a) * R, Math.sin(a) * R) }
  hole.closePath(); ringS.holes.push(hole)
  const ring = new PB().m(new THREE.ExtrudeGeometry(ringS, { depth: .026, bevelEnabled: false, curveSegments: 60 }).translate(0, 0, -.013).rotateY(Math.PI / 2), MAT.aluCast).m(box(.03, .012, .012, .002), MAT.zinc, 0, rr + .018, 0).build('train-epi', { n: 'Couronne (denture intérieure)', ex: [-.02, .2, 0], step: 1, shell: true })
  const cb = new PB().m(pipeX(rc + .012, .014, .006), MAT.steel, -.024).m(cylX(.014, .18), MAT.steel, -.115), pl: Part[] = [], car = new THREE.Group()
  for (let i = 0; i < 3; i++) { const a = i / 3 * TAU; cb.m(cylX(.006, .05), MAT.steel, -.004, Math.cos(a) * rc, Math.sin(a) * rc); const p = new PB().m(gear(rp, Zp, .025, .0065, 1, .004), MAT.brass).build('train-epi', { n: `Satellite ${i + 1}`, ex: [.09, Math.cos(a) * .05, Math.sin(a) * .05], step: 2, at: [0, Math.cos(a) * rc, Math.sin(a) * rc] }); pl.push(p); car.add(p) }
  const carP = cb.build('train-epi', { n: 'Porte-satellites (sortie)', ex: [-.15, 0, 0], step: 4 }); car.add(carP); root.add(sun, ring, car)
  let as = 0, ar = 0, ac = 0, ap = 0
  return {
    key: 'boite-auto', root, parts: collect(root), flows: [], center: v3(0, 0, 0), radius: .17, floor: -.11, flowSize: .003,
    steps: [{ t: 'Train complet', d: 'Trois éléments coaxiaux. En bloquer un change le rapport, sans jamais désengager un pignon.' }, { t: 'Retirer la couronne', d: 'Denture intérieure, 66 dents dans ce modèle pédagogique.' }, { t: 'Retirer les satellites', d: 'Ils tournent sur eux-mêmes tout en roulant autour du planétaire.' }, { t: 'Retirer le planétaire', d: 'L’entrée du mouvement, au centre.' }, { t: 'Porte-satellites seul', d: 'C’est lui qui récolte le mouvement lent et le couple multiplié.' }],
    update: s => {
      const w = s.dt * s.rpm / 60 * TAU, md = s.p.mode ?? 0; let ws = w, wr = 0, wc = 0
      if (md === 0) wc = ws * Zs / (Zs + Zr); else if (md === 1) wr = wc = ws; else if (md === 2) { ws = 0; wc = w * .6; wr = wc * (Zs + Zr) / Zr } else { wc = 0; wr = -ws * Zs / Zr }
      const wp = wc - (Zs / Zp) * (ws - wc); as += ws; ar += wr; ac += wc; ap += wp - wc
      spin(sun, as); spin(ring, ar); car.rotation.x = ac; pl.forEach(p => spin(p, ap + TAU / Zp / 2))
    },
  }
}

/** Différentiel. p.turn : -1..1 (écart entre roues), p.lock : 0/1 */
export function differential(): Assembly {
  const root = new THREE.Group(), cage = new THREE.Group(); root.add(cage)
  const crown = new PB().m(gear(.105, 41, .02, .06, .93, .009), MAT.aluCast, 0, 0, 0, 0, Math.PI / 2, 0).m(new THREE.CylinderGeometry(.075, .075, .014, 40, 1, true).rotateX(Math.PI / 2), MAT.iron, 0, 0, -.012).build('couronne', { ex: [0, .02, .2], step: 2, at: [0, 0, .062] })
  const cs = new PB(); for (const a of [0, Math.PI]) { cs.m(box(.036, .02, .13, .004), MAT.iron, 0, Math.cos(a) * .062, 0); } for (const z of [-.066, .066]) cs.m(pipeX(.072, .018, .009), MAT.iron, 0, 0, z, 0, Math.PI / 2); for (const z of [-.085, .085]) cs.m(pipeX(.03, .018, .035), MAT.iron, 0, 0, z, 0, Math.PI / 2)
  const caseP = cs.build('differentiel', { n: 'Boîtier de satellites', ex: [0, .22, 0], step: 3 }), axle = new PB().m(cyl(.008, .125), MAT.steel).build('satellites', { n: 'Axe de satellites', ex: [0, .16, 0], step: 4 })
  const bev = (r: number, n: number, w: number) => gear(r, n, w, .009, .52, .006)
  const sat: Part[] = [1, -1].map(s => new PB().m(bev(.031, 10, .024).rotateZ(s > 0 ? -Math.PI / 2 : Math.PI / 2), MAT.brass).build('satellites', { n: 'Satellite', ex: [0, s * .09, 0], step: 4, at: [0, s * .041, 0] }))
  cage.add(crown, caseP, axle, ...sat)
  const side = [1, -1].map(s => new PB().m(bev(.034, 14, .024).rotateY(s > 0 ? Math.PI / 2 : -Math.PI / 2), MAT.zinc, 0, 0, s * .038).m(cylZ(.0125, .2), MAT.steel, 0, 0, s * .15).m(cylZ(.032, .02, 28), MAT.dark, 0, 0, s * .255).m(box(.008, .062, .008), MAT.red, 0, 0, s * .268).build('planetaires', { n: s > 0 ? 'Planétaire et arbre droit' : 'Planétaire et arbre gauche', ex: [0, 0, s * .14], step: 5 }))
  root.add(...side)
  const pinion = new PB().m(gear(.03, 11, .034, 0, .7, .009).rotateY(Math.PI), MAT.steel, .118).m(cylX(.016, .16), MAT.steel, .21).m(pipeX(.05, .014, .012), MAT.dark, .29).build('pignon-attaque', { ex: [.16, 0, 0], step: 1, at: [0, 0, .056] }); root.add(pinion)
  let wC = 0, d = 0
  return {
    key: 'differentiel', root, parts: collect(root), flows: [], center: v3(.04, 0, 0), radius: .28, floor: -.13, flowSize: .003,
    steps: [{ t: 'Différentiel complet', d: 'Le carter fixe est retiré pour laisser voir le mouvement.' }, { t: 'Retirer le pignon d’attaque', d: 'Il amène le couple de l’arbre de transmission et le renvoie à 90°.' }, { t: 'Retirer la couronne', d: 'Boulonnée sur le boîtier. Le rapport entre les deux donne le rapport de pont.' }, { t: 'Retirer le boîtier', d: 'Il entraîne l’axe des satellites.' }, { t: 'Retirer les satellites', d: 'Immobiles en ligne droite, ils tournent dès que les roues n’ont plus la même vitesse.' }, { t: 'Planétaires seuls', d: 'Chacun est solidaire d’une roue.' }],
    update: s => {
      const w = s.dt * s.rpm / 60 * TAU * .4, k = s.p.lock ? 0 : (s.p.turn ?? 0); wC += w; d += w * k * .8
      cage.rotation.z = -wC; pinion.children.forEach(c => c.rotation.x = wC * 41 / 11)
      side[0].children.forEach(c => c.rotation.z = -(wC + d)); side[1].children.forEach(c => c.rotation.z = -(wC - d))
      sat.forEach((p, i) => p.children.forEach(c => c.rotation.y = (i ? -1 : 1) * d * 1.4))
    },
  }
}

export function discGeo(pb: PB, R: number, x = 0, vent = true) {
  if (vent) { pb.m(pipeX(R, R * .58, .009, 56), MAT.disc, x + .0085).m(pipeX(R, R * .58, .009, 56), MAT.disc, x - .0085); for (let i = 0; i < 36; i++) { const a = i / 36 * TAU; pb.m(box(.009, R * .38, .004), MAT.iron, x, Math.cos(a) * R * .79, Math.sin(a) * R * .79, a) } }
  else pb.m(pipeX(R, R * .5, .01, 56), MAT.disc, x)
  return pb.m(latheX([[R * .58, .006], [R * .52, .006], [R * .5, .04], [.03, .04], [.03, .034], [R * .46, .034]]), MAT.dark, x)
}

/** Frein à disque, étrier flottant. p.pedal : 0..1 */
export function brake(R = .16): Assembly {
  const root = new THREE.Group(), rot = new THREE.Group(); root.add(rot)
  const dg = new PB(); discGeo(dg, R); const disc = dg.build('disque', { ex: [.0, 0, 0], step: 4 }); rot.add(disc); disc.children.forEach(m => (m as THREE.Mesh).material = ((m as THREE.Mesh).material as THREE.Material).clone())
  const hb = new PB().m(cylX(.034, .07), MAT.steel, .045).m(cylX(.07, .012), MAT.dark, .046); for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; hb.m(cylX(.0065, .035, 12), MAT.zinc, .065, Math.cos(a) * .056, Math.sin(a) * .056) } const hub = hb.build('moyeu', { ex: [.14, 0, 0], step: 1 }); rot.add(hub)
  const pad = (s: number) => new PB().m(box(.011, .05, .11, .004), MAT.friction, 0, R * .8).m(box(.005, .054, .118, .002), MAT.black, s * .008, R * .8).build('plaquettes', { n: s < 0 ? 'Plaquette intérieure' : 'Plaquette extérieure', ex: [s * .1, .07, 0], step: 3 })
  const pi = pad(-1), po = pad(1); root.add(pi, po)
  const cl = new PB().m(box(.055, .085, .15, .012), MAT.red, -.05, R * .84).m(box(.1, .022, .14, .008), MAT.red, -.012, R * 1.13).m(box(.02, .075, .14, .008), MAT.red, .043, R * .92).m(cyl(.005, .02, 8), MAT.brass, -.06, R * 1.13 + .02, .04).build('etrier', { ex: [0, .2, 0], step: 2, shell: true })
  const brk = new PB().m(box(.014, .1, .22, .004), MAT.iron, -.062, R * .62).m(cylX(.007, .05), MAT.zinc, -.05, R * .78, .088).m(cylX(.007, .05), MAT.zinc, -.05, R * .78, -.088).build('etrier', { n: 'Chape d’étrier (fixe)', ex: [-.14, 0, 0], step: 4 })
  const pis = new PB().m(cylX(.026, .034), MAT.steel, -.04, R * .82).m(torusX(.0262, .002, 6, 30), MAT.rubber, -.03, R * .82).build('etrier', { n: 'Piston d’étrier', ex: [-.05, .24, 0], step: 2 })
  const hose = new PB().m(tube([[-.08, R * .9, 0], [-.13, R * 1.0, .02], [-.16, R * 1.3, .06], [-.14, R * 1.7, .1]], .006, 26), MAT.rubber).build('liquide-frein', { n: 'Flexible de frein', ex: [-.12, .12, 0], step: 1 })
  root.add(cl, brk, pis, hose)
  let a = 0, w = 1, T = 20; const cold = new THREE.Color(0), hot = new THREE.Color('#ff4a12')
  const A: Assembly & { temp: () => number; speed: () => number } = {
    key: 'frein', root, parts: collect(root), center: v3(0, .03, 0), radius: .24, floor: -.18, flowSize: .003,
    flows: [{ kind: 'huile', n: 14, c: curve([[-.14, R * 1.7, .1], [-.16, R * 1.3, .06], [-.13, R, .02], [-.075, R * .86, 0], [-.05, R * .82, 0]]) }],
    steps: [{ t: 'Frein complet', d: 'Étrier flottant à un piston, disque ventilé.' }, { t: 'Débrancher flexible et moyeu', d: 'Le circuit ouvert devra être purgé : l’air se comprime, le liquide non.' }, { t: 'Déposer l’étrier', d: 'Deux vis sur les colonnettes. On le suspend, on ne le laisse jamais pendre à son flexible.' }, { t: 'Retirer les plaquettes', d: 'On mesure l’épaisseur de garniture restante.' }, { t: 'Déposer le disque', d: 'On compare son épaisseur à la cote minimale gravée sur sa tranche.' }],
    update: s => {
      const p = clamp(s.p.pedal ?? 0, 0, 1), dt = Math.min(.05, s.dt), tgt = 1 - p * .97; w += (tgt - w) * dt * (p > .02 ? 1.1 * p + .2 : .8); a += w * dt * 11 * Math.min(1, s.rpm / 60)
      T += (p * w * 900 - (T - 20) * .28) * dt; T = Math.min(720, T); rot.rotation.x = -a
      const g = (1 - Math.min(1, p * 4)) * .0045; pi.children.forEach(m => m.position.x = -.0195 - g); po.children.forEach(m => m.position.x = .0195 + g); pis.children.forEach(m => m.position.x = .0045 - g); cl.children.forEach(m => m.position.x = g)
      disc.children.forEach(m => { const mt = (m as THREE.Mesh).material as THREE.MeshStandardMaterial; if (!disc.userData.hot) { mt.emissive.copy(cold).lerp(hot, clamp((T - 180) / 450, 0, 1)); mt.emissiveIntensity = .9 } })
    }, temp: () => T, speed: () => w,
  }
  return A
}

export function wheelParts(R: number, w: number, rimIn: number, design: string, rimMat: THREE.Material): [Part, Part] {
  const rr = rimIn * .0254 / 2 + .008, h = w / 2, t = new PB().m(latheX([[rr, -h * .86], [rr + .01, -h * .98], [R - .025, -h], [R - .007, -h * .9], [R, -h * .72], [R, h * .72], [R - .007, h * .9], [R - .025, h], [rr + .01, h * .98], [rr, h * .86]], 64), MAT.rubber)
  for (const x of [-.45, -.15, .15, .45]) t.m(pipeX(R + .0004, R - .004, .005, 64), MAT.black, x * w * .8)
  const b = new PB().m(latheX([[rr + .006, -h * .9], [rr - .004, -h * .8], [rr - .022, -h * .5], [rr - .022, h * .5], [rr - .006, h * .8], [rr + .006, h * .9], [rr + .002, h * .93], [rr - .012, h * .82]], 56), rimMat), xo = h * .62
  const spoke = (a: number, w0: number, w1: number, d: number, dx = 0, da = 0) => { const s = new THREE.Shape(), r1 = rr - .012; s.moveTo(-w0, .04); s.lineTo(w0, .04); const e = Math.sin(da) * r1; s.lineTo(w1 + e, r1 * Math.cos(da)); s.lineTo(-w1 + e, r1 * Math.cos(da)); s.closePath(); const g = extrude(s, d, .003), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const q = Math.hypot(p.getX(i), p.getY(i)) / r1; p.setZ(i, p.getZ(i) - (1 - q) * .022) } g.computeVertexNormals(); b.m(g.rotateY(Math.PI / 2), rimMat, xo + dx - d, 0, 0, a) }
  const n = design === '5b' ? 5 : design === '10b' ? 10 : design === 'multi' ? 16 : design === 'turbine' ? 9 : 5
  if (design === 'double') for (let i = 0; i < 5; i++) for (const s of [-1, 1]) spoke(i / 5 * TAU + s * .13, .009, .008, .018, 0, s * .06)
  else if (design === 'croisillon') for (let i = 0; i < 10; i++) for (const s of [-1, 1]) spoke(i / 10 * TAU, .006, .005, .012, s * .004, s * .24)
  else if (design === 'plein') b.m(latheX([[.03, 0], [rr * .5, .008], [rr - .014, 0], [rr - .014, -.006], [.03, -.012]]), rimMat, xo)
  else for (let i = 0; i < n; i++) spoke(i / n * TAU, n > 8 ? .008 : .022, n > 8 ? .007 : .03, .018, 0, design === 'turbine' ? .35 : 0)
  b.m(cylX(.034, .03), rimMat, xo - .02).m(cylX(.026, .006), MAT.black, xo - .001); for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + .3; b.m(cylX(.0085, .012, 6), MAT.zinc, xo - .008, Math.cos(a) * .046, Math.sin(a) * .046) }
  return [t.build('pneu', { step: 20 }), b.build('jante', { step: 20 })]
}

/** McPherson. p.damp : taux d'amortissement, p.amp : bosses, p.spring : raideur */
export function suspension(): Assembly {
  const root = new THREE.Group(), whl = new THREE.Group(), body = new THREE.Group(); root.add(whl, body)
  const W = new THREE.Group(); W.rotation.y = 0
  const [ty, rm] = wheelParts(.32, .21, 17, 'double', MAT.alu); for (const p of [ty, rm]) { p.rotation.y = -Math.PI / 2; p.userData.part.baseQ.copy(p.quaternion); p.userData.part.explode = v3(0, 0, .34); p.userData.part.step = 1; W.add(p) } W.position.z = .13; whl.add(W)
  ty.userData.part.shell = rm.userData.part.shell = true
  whl.add(new PB().m(box(.05, .2, .05, .012), MAT.iron, 0, 0, .02).m(cylZ(.045, .05), MAT.iron, 0, 0, .04).m(box(.12, .025, .03, .006), MAT.iron, -.06, -.02, .015).build('moyeu', { n: 'Porte-moyeu (pivot)', ex: [0, 0, .12], step: 3 }))
  const db = new PB(); discGeo(db, .15); whl.add(db.build('disque', { ex: [0, 0, .24], step: 2, at: [0, 0, .06], rot: [0, -Math.PI / 2, 0] }))
  const low = new PB().m(cyl(.026, .27), MAT.dark, 0, .2, -.03).m(cyl(.062, .006, 30, .07), MAT.steel, 0, .3, -.03).m(box(.03, .07, .05, .006), MAT.dark, 0, .08, -.01).build('amortisseur', { n: 'Corps d’amortisseur', ex: [0, .02, -.14], step: 4 }); whl.add(low)
  const rod = new PB().m(cyl(.0105, .3), MAT.steel, 0, .45, -.03).build('amortisseur', { n: 'Tige d’amortisseur', ex: [0, .2, -.14], step: 4 }); body.add(rod)
  body.add(new PB().m(cyl(.075, .02, 30, .05), MAT.rubber, 0, .575, -.03).m(cyl(.05, .012), MAT.steel, 0, .59, -.03).build('amortisseur', { n: 'Coupelle et butée supérieure', ex: [0, .26, 0], step: 4 }), new PB().m(box(.36, .012, .26, .004), MAT.body, 0, .605, -.08).m(box(.4, .16, .012, .003), MAT.body, 0, .52, -.21).build('coque', { n: 'Tourelle de caisse', ex: [0, .16, -.2], step: 3, shell: true }), new PB().m(box(.38, .05, .07, .01), MAT.dark, 0, -.1, -.4).m(box(.05, .05, .2, .01), MAT.dark, -.1, -.1, -.5).build('coque', { n: 'Berceau', ex: [0, -.05, -.2], step: 6 }))
  const sp = new PB().m(coil(.066, .0065, .26, 6), MAT.spring).build('ressort', { ex: [0, .1, .12], step: 4, at: [0, 0, -.03] }), spG = new THREE.Group(); spG.position.y = .305; spG.add(sp); root.add(spG)
  const s = new THREE.Shape(); s.moveTo(-.13, -.4); s.lineTo(-.09, -.4); s.lineTo(-.01, -.14); s.lineTo(.07, -.4); s.lineTo(.11, -.4); s.lineTo(.025, -.03); s.lineTo(-.025, -.03); s.closePath()
  const armG = new THREE.Group(); armG.position.set(0, -.1, -.4); root.add(armG)
  armG.add(new PB().m(extrude(s, .016, .004).rotateX(Math.PI / 2), MAT.aluCast, 0, .008, .4).m(cylX(.02, .045), MAT.rubber, -.11).m(cylX(.02, .045), MAT.rubber, .09).m(cyl(.016, .035), MAT.steel, 0, .01, .385).build('triangle', { ex: [0, -.14, 0], step: 5 }))
  const tie = new THREE.Group(); tie.position.set(-.12, -.02, -.4); root.add(tie); tie.add(new PB().m(cylZ(.0075, .4), MAT.steel, 0, 0, .2).m(cylZ(.02, .08, 20, .014), MAT.rubber, 0, 0, .04).build('cremaillere', { n: 'Biellette de direction', ex: [-.16, 0, 0], step: 5 }))
  root.add(new PB().m(tube([[.2, .0, -.02], [.2, -.06, -.2], [.16, -.07, -.4], [.16, -.07, -.6]], .011, 24), MAT.steel).m(cyl(.006, .16), MAT.steel, .2, .07, -.02).build('barre-stab', { ex: [.16, 0, 0], step: 5 }))
  const road = new THREE.Mesh(new THREE.PlaneGeometry(1.6, .5, 80, 1).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#2b2e2f', roughness: .95, side: THREE.DoubleSide })); road.position.set(0, -.32, .13); root.add(road)
  let zb = 0, vb = 0, dist = 0, zw = 0
  const h = (x: number, amp: number) => { const u = ((x % 2.4) + 2.4) % 2.4; return u < .5 ? Math.sin(u / .5 * Math.PI) ** 2 * .055 * amp : 0 }
  const trace: number[] = []
  const A: Assembly & { trace: number[] } = {
    key: 'suspension', root, parts: collect(root), flows: [], center: v3(0, .14, -.12), radius: .62, floor: -.4, flowSize: .003, trace,
    steps: [{ t: 'Train complet', d: 'Jambe McPherson : le ressort entoure l’amortisseur, qui guide aussi la roue.' }, { t: 'Déposer la roue', d: 'Véhicule sur chandelles, jamais sur le seul cric.' }, { t: 'Déposer le disque', d: 'Étrier suspendu au préalable.' }, { t: 'Libérer le pivot', d: 'La rotule se sépare avec un arrache adapté.' }, { t: 'Déposer la jambe de force', d: 'Le ressort est sous plusieurs centaines de kilos de charge : compresseur de ressort obligatoire, travail de professionnel.' }, { t: 'Déposer triangle, biellette et barre', d: 'Silentblocs serrés seulement voiture au sol, sinon ils se déchirent.' }, { t: 'Berceau seul', d: 'La base boulonnée sous la caisse.' }],
    update: q => {
      const dt = Math.min(.033, q.dt), amp = q.p.amp ?? 1, k = 160 * (q.p.spring ?? 1), z = q.p.damp ?? .3, c = 2 * z * Math.sqrt(k); dist += dt * 1.5 * Math.min(1, q.rpm / 60)
      zw += (h(dist, amp) - zw) * Math.min(1, dt * 40)
      for (let i = 0; i < 4; i++) { const a = -k * (zb - zw) - c * (vb - 0) * .8; vb += a * dt / 4; zb += vb * dt / 4 }
      if (dt > 0) { trace.push(zb); trace.length > 160 && trace.shift() }
      whl.position.y = zw; body.position.y = zb; W.children.forEach(p => p.children.forEach(m => m.rotation.x = -dist / .32))
      spG.position.y = .305 + zw; sp.children.forEach(m => m.scale.y = (.26 + zb - zw) / .26); armG.position.y = -.1 + zb; armG.rotation.x = -Math.atan2(zw - zb, .4); tie.position.y = -.02 + zb; tie.rotation.x = -Math.atan2(zw - zb, .4)
      const p = road.geometry.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, h(dist + p.getX(i), amp)); p.needsUpdate = true; road.geometry.computeVertexNormals()
    },
  }
  return A
}
export type { V3 }
