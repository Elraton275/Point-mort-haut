import * as THREE from 'three'
import { PB, MAT, v3, curve, tubeVar, latheX, cylX, torusX, box, cyl, tube, pipeX, sph, type Part, type Assembly, collect } from './util'

/** Roue radiale : moyeu tourné et pales vrillées. dir = +1 : entrée d'air côté +x */
function wheel(rIn: number, rEx: number, h: number, blades: number, dir: number, back: number) {
  const g: THREE.BufferGeometry[] = []
  g.push(latheX([[0, dir * h * 1.12], [rEx * .2, dir * h], [rEx * .26, dir * h * .6], [rEx * .5, dir * h * .18], [rEx, dir * h * .04], [rEx, -dir * h * .06], [0, -dir * h * .1]], 32))
  const nu = 10, nv = 3
  for (let b = 0; b < blades; b++) {
    const split = b % 2 === 1, pos: number[] = [], idx: number[] = []
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
      const u = split ? .35 + .65 * i / nu : i / nu, v = j / nv, q = u * Math.PI / 2
      const hr = rEx * (.22 + .78 * (1 - Math.cos(q))), hx = h * (.95 * (1 - Math.sin(q)) + .05)
      const sr = rIn + (rEx - rIn) * (1 - Math.cos(q)) ** 1.15, sx = h * (1 - Math.sin(q) * .74)
      const r = hr + (sr - hr) * v, x = dir * (hx + (sx - hx) * v), a = b / blades * Math.PI * 2 + (1 - u) ** 2 * .8 * (v * .6 + .5) - back * u * u * .6
      pos.push(x, Math.cos(a) * r, Math.sin(a) * r)
    }
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * (nv + 1) + j, c = a + nv + 1; idx.push(a, c, a + 1, c, c + 1, a + 1) }
    const m = new THREE.BufferGeometry(); m.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); m.setIndex(idx); m.computeVertexNormals(); g.push(m)
  }
  return g
}

function volute(x: number, R0: number, r0: number, r1: number, exit: number, spin: number) {
  const pts: [number, number, number][] = [], N = 22
  for (let i = 0; i <= N; i++) { const t = i / N, a = spin * t * Math.PI * 1.85, r = r0 + (r1 - r0) * t, R = R0 + r * .85; pts.push([x, Math.cos(a) * R, Math.sin(a) * R]) }
  const p = v3(...pts[N]), q = v3(...pts[N - 1]), d = p.clone().sub(q).normalize()
  for (let i = 1; i <= 4; i++) pts.push([x, p.y + d.y * exit * i / 4, p.z + d.z * exit * i / 4])
  const c = curve(pts)
  return { g: tubeVar(c, 70, t => r0 + (r1 - r0) * Math.min(1, t * 1.25), 16), c, end: v3(...pts[pts.length - 1]), dir: d }
}

/** Turbocompresseur complet, axe X, turbine en -x, compresseur en +x. Rayon de roue ≈ 27 mm à s = 1 */
export function turboParts(s = 1, ex = 1) {
  const k = (n: number) => n * s, xt = k(-.052), xc = k(.052)
  const vt = volute(xt, k(.031), k(.007), k(.017), k(.05), -1), vc = volute(xc, k(.034), k(.006), k(.0165), k(.055), 1)
  const hot = new PB().m(vt.g, MAT.heat)
    .m(latheX([[k(.024), xt - k(.075)], [k(.027), xt - k(.075)], [k(.027), xt - k(.03)], [k(.04), xt - k(.012)], [k(.04), xt + k(.012)], [k(.024), xt + k(.02)]]), MAT.heat)
    .m(pipeX(k(.036), k(.024), k(.007)), MAT.iron, xt - k(.075))
    .m(box(k(.012), k(.008), k(.05), .002), MAT.iron, vt.end.x, vt.end.y, vt.end.z, Math.atan2(vt.dir.z, vt.dir.y), 0, 0, 3.4, 1, 1)
    .build('carter-turbine', { n: 'Carter de turbine', ex: [-.13 * ex * s, 0, 0], step: 2, shell: true })
  const cold = new PB().m(vc.g, MAT.alu)
    .m(latheX([[k(.022), xc + k(.07)], [k(.0255), xc + k(.07)], [k(.0245), xc + k(.03)], [k(.043), xc + k(.012)], [k(.043), xc - k(.012)], [k(.026), xc - k(.018)]]), MAT.alu)
    .m(pipeX(k(.029), k(.022), k(.006)), MAT.aluCast, xc + k(.068))
    .build('carter-compresseur', { n: 'Carter de compresseur', ex: [.13 * ex * s, 0, 0], step: 1, shell: true })
  const core = new PB().m(latheX([[k(.007), k(-.034)], [k(.038), k(-.034)], [k(.038), k(-.028)], [k(.02), k(-.024)], [k(.018), 0], [k(.021), k(.024)], [k(.04), k(.028)], [k(.04), k(.034)], [k(.007), k(.034)]]), MAT.iron)
    .m(box(k(.03), k(.02), k(.03), k(.004)), MAT.iron, 0, k(.022), 0).m(box(k(.03), k(.022), k(.034), k(.004)), MAT.iron, 0, k(-.024), 0)
    .m(tube([[0, k(.03), 0], [0, k(.055), 0], [k(.01), k(.075), k(-.02)]], k(.004), 16), MAT.copper).m(tube([[0, k(-.03), 0], [0, k(-.06), 0], [0, k(-.085), k(.01)]], k(.007), 16), MAT.dark)
    .build('palier', { n: 'Corps central (CHRA)', step: 3, shell: true })
  const bear = new PB().m(pipeX(k(.0072), k(.0042), k(.012)), MAT.brass, k(-.014)).m(pipeX(k(.0072), k(.0042), k(.012)), MAT.brass, k(.014)).m(pipeX(k(.012), k(.0042), k(.003)), MAT.brass, k(.025)).build('palier', { n: 'Paliers lisses et butée axiale', ex: [0, .06 * ex * s, 0], step: 4 })
  const wt = new PB(); wheel(k(.0225), k(.0265), k(.026), 11, -1, .5).forEach(g => wt.m(g, MAT.heat, xt + k(.006)))
  wt.m(cylX(k(.0038), k(.105)), MAT.steel, k(.005)).m(cylX(k(.007), k(.014)), MAT.steel, k(-.036))
  const T = wt.build('roue-turbine', { n: 'Roue de turbine et arbre', ex: [-.06 * ex * s, 0, 0], step: 5 })
  const wc = new PB(); wheel(k(.0195), k(.028), k(.026), 14, 1, .8).forEach(g => wc.m(g, MAT.alu, xc - k(.008)))
  wc.m(cylX(k(.0055), k(.008), 6), MAT.zinc, xc + k(.024))
  const C = wc.build('roue-compresseur', { n: 'Roue de compresseur', ex: [.065 * ex * s, 0, 0], step: 3 })
  const act = new PB().m(cyl(k(.018), k(.028)), MAT.zinc, k(.03), k(.062), k(.045)).m(cyl(k(.02), k(.004)), MAT.zinc, k(.03), k(.062), k(.045)).m(tube([[k(.03), k(.05), k(.045)], [k(-.03), k(.04), k(.05)], [xt - k(.03), k(.03), k(.034)]], k(.0026), 12), MAT.steel)
    .m(cylX(k(.012), k(.004)), MAT.iron, xt - k(.034), k(.03), k(.026)).m(box(k(.004), k(.03), k(.05), .001), MAT.dark, k(.03), k(.04), k(.035)).build('wastegate', { ex: [0, .07 * ex * s, .05 * ex * s], step: 0 })
  return { hot, cold, core, bear, T, C, act, vt, vc, xt, xc }
}

export function turboMerged(s: number) {
  const t = turboParts(s, 0), g = new THREE.Group() as Part
  ;[t.hot, t.cold, t.core, t.act].forEach(p => [...p.children].forEach(m => g.add(m)))
  g.userData.part = { id: 'turbo', explode: v3(), step: 3, shell: true, skin: false, base: v3(), baseQ: new THREE.Quaternion() }
  return { g, T: t.T, C: t.C, t }
}

export function turboAssembly(): Assembly {
  const root = new THREE.Group(), t = turboParts(1)
  root.add(t.hot, t.cold, t.core, t.bear, t.T, t.C, t.act)
  const w = (p: THREE.Vector3): [number, number, number] => [p.x, p.y, p.z]
  const spin = (x0: number, x1: number, r: number, dir: number, turns: number) => { const a: [number, number, number][] = []; for (let i = 0; i <= 18; i++) { const q = i / 18; a.push([x0 + (x1 - x0) * q, Math.cos(dir * q * turns * 6.28) * r * (1 - q * .4), Math.sin(dir * q * turns * 6.28) * r * (1 - q * .4)]) } return a }
  const rev = t.vt.c.getPoints(30).reverse().map(w), out = t.vc.c.getPoints(30).map(w)
  const flows = [
    { kind: 'gaz' as const, c: curve([...rev.slice(0, 28), ...spin(t.xt, t.xt - .03, .02, 1, .8), [t.xt - .06, 0, 0], [t.xt - .13, 0, 0]]), n: 60 },
    { kind: 'air' as const, c: curve([[t.xc + .15, 0, 0], [t.xc + .08, 0, 0], [t.xc + .03, .01, 0], ...spin(t.xc + .015, t.xc, .012, 1, .5), ...out.slice(3)]), n: 60 },
    { kind: 'huile' as const, c: curve([[.01, .09, -.02], [0, .05, 0], [0, .006, 0], [0, -.03, 0], [0, -.09, .01]]), n: 16 },
  ]
  return {
    key: 'turbo', root, parts: collect(root), flows, center: v3(0, 0, 0), radius: .13, floor: -.105, flowSize: .0021,
    steps: [{ t: 'Déposer la commande de wastegate', d: 'La capsule pousse une tige qui ouvre un clapet de décharge. Son réglage fixe la pression maximale.' }, { t: 'Séparer le carter de compresseur', d: 'Côté froid, en aluminium. Il est tenu par un collier ou des brides et porte la volute qui transforme la vitesse de l’air en pression.' }, { t: 'Séparer le carter de turbine', d: 'Côté chaud, en fonte ou en acier réfractaire. Les filets grippent : en atelier, on les imprègne et on les chauffe.' }, { t: 'Retirer la roue de compresseur et le corps', d: 'L’écrou de roue est souvent à filetage inversé. Le repère d’équilibrage doit être respecté au remontage.' }, { t: 'Sortir les paliers', d: 'Bagues en bronze percées : elles flottent entre deux films d’huile.' }, { t: 'Extraire l’arbre et la roue de turbine', d: 'Roue et arbre sont soudés en usine. L’ensemble tourne au-delà de 150 000 tr/min : tout choc impose un nouvel équilibrage.' }],
    update: s => { const w = s.theta * 2.4; t.T.children.forEach(c => c.rotation.x = -w); t.C.children.forEach(c => c.rotation.x = -w) },
  }
}
export { torusX, sph }
