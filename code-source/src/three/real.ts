import * as THREE from 'three'
import type { Vehicle } from '../data/types'
import { REAL } from '../data/real'
import { buildCar, stockLook, type CarBuild, type Look } from './car'
import { fetchBuf, parse } from './gltf'
import { MAT, PB, box, collect, extrude, v3, type Part, type PartMeta } from './util'

/* Voiture réelle : carrosserie et habitacle d'un modèle tiers, mécanique paramétrique à l'intérieur. */
const FROM_REAL = new Set(['parechoc-av', 'parechoc-ar', 'optique', 'capot', 'coffre', 'aile', 'porte', 'toit', 'parebrise', 'coque', 'siege', 'volant', 'tableau-de-bord'])
const WHEEL = new Set(['jante', 'pneu', 'disque', 'etrier', 'plaquettes'])
const SKIN = new Set(['parechoc-av', 'parechoc-ar', 'optique', 'capot', 'coffre', 'aile', 'porte', 'toit', 'parebrise'])
const STEP: Record<string, number> = { capot: 1, coffre: 2, porte: 3, parebrise: 4, 'parechoc-av': 5, 'parechoc-ar': 5, optique: 6, aile: 7, toit: 9, siege: 10, volant: 10, 'tableau-de-bord': 11, coque: 14 }
const cache = new Map<string, Promise<THREE.Group>>()
export const hasReal = (v: Vehicle) => !!REAL[v.id]
function scene(v: Vehicle, onP?: (k: number) => void) {
  const m = REAL[v.id]; let p = cache.get(m.f)
  if (!p) { p = fetchBuf(`models/${m.f}.json`, m.o, onP).then(parse); cache.set(m.f, p); p.catch(() => cache.delete(m.f)); if (cache.size > 3) cache.delete(cache.keys().next().value!) }
  return p
}
const DEF = { rimColor: '#a9adad', caliper: '#5b5f60', trim: '#2a2b2a' }, FIN = { 'métallisé': [.5, .34, 1, .04], verni: [.05, .3, 1, .03], satin: [.35, .42, .25, .35], mat: [.1, .72, 0, .8] } as const

export async function buildReal(v: Vehicle, look: Look = { ...stockLook(v), rim: 'oem' }, onP?: (k: number) => void): Promise<CarBuild> {
  const M = REAL[v.id], src = (await scene(v, onP)).clone(true), swap = look.rim !== 'oem' || look.rimPlus > 0, big = look.bigBrake
  const C = buildCar(v, { ...look, rim: look.rim === 'oem' ? '5b' : look.rim }), root = C.root, back = v.mount === 'rear-long' || v.mount === 'mid-trans'
  /* matériaux propres à cette voiture : la peinture et les options les modifient */
  const mats = new Map<THREE.Material, THREE.MeshPhysicalMaterial>(), paints: THREE.MeshPhysicalMaterial[] = [], roofs: THREE.MeshPhysicalMaterial[] = []
  const own = (m: THREE.Material, k = '') => { const key = m; let q = mats.get(key); if (!q || k) { q = m.clone() as THREE.MeshPhysicalMaterial; if (!q.name.startsWith('glass')) { q.side = THREE.DoubleSide; if (q.transparent && q.map) { q.transparent = false; q.alphaTest = .4; q.depthWrite = true } } else { q.depthWrite = false; if (q.metalness > .5) { q.metalness = .1; q.color.multiplyScalar(.35); q.roughness = .04 } } if (!k) mats.set(key, q) } return q }
  const list = src.children.filter(o => o.userData.id), P: Part[] = [], B = new Map<Part, number[]>()
  const nodes: THREE.Object3D[] = list.length ? list : (() => { const l: THREE.Object3D[] = []; src.traverse(o => o.userData.id && l.push(o)); return l })()
  for (const o of nodes) {
    const suf = (o.userData.s ?? '') as string, b = o.userData.b as number[], id0 = o.userData.id as string, id = M.ids?.[id0] ?? id0, W = WHEEL.has(id0), serie = ['serie', 'dessous', 'baie'].includes(suf)
    if (W && swap && (id0 === 'jante' || id0 === 'pneu') || W && big && (id === 'disque' || id === 'etrier') || id === 'siege' && look.seats === 'baquet') { if (id !== 'siege') continue }
    const g = new THREE.Group() as Part, z = Math.sign(b[2] + b[5]) || 1, fr = b[0] + b[3] > 0, side = suf.startsWith('D') ? 'droit' : suf.startsWith('G') ? 'gauche' : ''
    const fem = ['porte', 'aile', 'jante'].includes(id) || M.noms?.[id0] === 'Roue', sd = side === 'droit' && fem ? 'droite' : side
    const base = M.noms?.[id0] ?? ({ porte: 'Porte', aile: 'Aile avant', jante: 'Jante', pneu: 'Pneu', disque: 'Disque', etrier: 'Étrier', capot: back ? 'Capot avant (coffre)' : 'Capot moteur', coffre: v.mount === 'rear-long' ? 'Aileron et capot moteur' : v.body.includes('erline') && v.id.includes('g20') || v.shape.hatch !== true ? 'Malle de coffre' : 'Hayon', optique: suf === 'av' ? 'Projecteurs avant' : 'Feux arrière', coque: suf === 'secours' ? 'Roue de secours' : 'Caisse et flancs' } as Record<string, string>)[id]
    const ax = W || /(av|ar)$/.test(suf) && id === 'porte' ? (W ? (suf.endsWith('av') ? ' avant' : ' arrière') : suf.endsWith('av') ? ' avant' : ' arrière') : ''
    const n = serie ? ({ baie: 'Habillage du compartiment moteur', dessous: 'Soubassement', serie: 'Organe d’origine du modèle' } as Record<string, string>)[suf] : suf === 'garni' ? 'Garnitures et moquette' : base && (id === 'optique' || id === 'capot' || id === 'coffre' || !side ? base : `${base}${ax} ${sd}`)
    const m: PartMeta = { id, n, explode: v3(), step: STEP[id] ?? (W ? 12 : 13), shell: SKIN.has(id) || id === 'coque', skin: SKIN.has(id), base: v3(), baseQ: new THREE.Quaternion(), own: serie }
    const zs = z * (id === 'porte' ? .85 : .55), E: Record<string, [number, number, number]> = { porte: [0, .03, zs], capot: [.15, .75, 0], coffre: [-.45, .6, 0], aile: [.15, .05, zs], toit: [0, .95, 0], parebrise: [.12, .55, 0], 'parechoc-av': [.75, -.02, 0], 'parechoc-ar': [-.8, -.02, 0], optique: [fr ? .5 : -.55, .08, 0], siege: [0, .75, 0], volant: [-.3, .6, 0], 'tableau-de-bord': suf === 'garni' ? [0, .45, 0] : [.1, .8, 0], coque: [0, .28, 0], jante: [0, 0, z * .8], pneu: [0, 0, z * 1.02], disque: [0, 0, z * .42], etrier: [(fr ? -1 : 1) * .2, .05, z * .5] }
    m.explode.set(...(E[id] ?? [0, -.4, 0]))
    if (id === 'porte') m.hinge = { o: v3(b[3] - .03, 0, z * (v.W / 2000 - .07)), axis: v3(0, 1, 0), a: z * 1.02, kind: 'porte' }
    if (id === 'capot') m.hinge = { o: v3(b[0] + .02, b[4] - .03, 0), axis: v3(0, 0, 1), a: .95, kind: back ? 'coffre' : 'capot' }
    if (id === 'coffre') m.hinge = { o: v3(b[3], Math.min(b[4], v.shape.hatch ? 9 : 1.06) - .01, 0), axis: v3(0, 0, 1), a: v.shape.hatch ? -1.15 : -.95, kind: v.mount === 'rear-long' ? 'capot' : 'coffre' }
    g.userData.part = m; g.add(o)
    o.traverse(x => { const q = x as THREE.Mesh; if (!q.isMesh) return; const a = q.material as THREE.Material, w = own(a, id === 'toit' && a.name === 'paint' ? 'toit' : ''); q.material = w; q.userData = {}; if (a.name === 'paint') { const l = id === 'toit' ? roofs : paints; l.includes(w) || l.push(w) } })
    if (['jante', 'etrier', 'siege'].includes(id)) o.traverse(x => { const q = x as THREE.Mesh; if (!q.isMesh) return; const c = id === 'jante' ? look.rimColor : id === 'etrier' ? look.caliper : look.trim, d = id === 'jante' ? DEF.rimColor : id === 'etrier' ? DEF.caliper : DEF.trim; if (c !== d) { const w = (q.material as THREE.MeshPhysicalMaterial).clone(); if (/tyre|tire|rubber|belt|chrome|badge/i.test(w.name)) return; w.color.set(c); if (id === 'jante') { w.metalness = .7; w.roughness = .32 } if (id === 'siege') w.map = null; q.material = w } })
    P.push(g); B.set(g, b)
  }
  const bb = (id: string, suf = '') => { const l = P.filter(p => p.userData.part.id === id && (!suf || p.children[0].userData.s === suf)).map(p => B.get(p)!); return l.length ? l.reduce((a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.min(a[2], b[2]), Math.max(a[3], b[3]), Math.max(a[4], b[4]), Math.max(a[5], b[5])]) : null }
  /* tri de la mécanique paramétrique */
  const seats = bb('siege'), noDisc = !bb('disque'), body = bb('coque')!
  collect(root).forEach(p => {
    const m = p.userData.part, id = m.id, W = WHEEL.has(id)
    let keep = !FROM_REAL.has(id) && !W
    if (id === 'jante' || id === 'pneu') keep = swap; if (['disque', 'etrier', 'plaquettes'].includes(id)) keep = big || noDisc && id !== 'plaquettes'
    if (id === 'siege' && look.seats === 'baquet' && m.n !== 'Banquette arrière') { keep = true; if (seats) { const q = new THREE.Box3().setFromObject(p); m.base.y += Math.min(Math.max(0, seats[1] - q.min.y), v.H / 1000 - .16 - q.max.y) } }
    if (!keep) { p.removeFromParent(); return }
    if (W) { const w = nodes.filter(o => ['pneu', 'jante'].includes(o.userData.id)).map(o => o.userData.b as number[]).find(b => Math.sign(b[2] + b[5]) === Math.sign(m.base.z) && Math.sign(b[0] + b[3]) === Math.sign(m.base.x)); if (w) { const out = Math.sign(m.base.z) > 0 ? w[5] : -w[2], tw = v.shape.tw[m.base.x > 0 ? 0 : 1]; m.base.z = Math.sign(m.base.z) * (out - tw / 2 - (id === 'jante' || id === 'pneu' ? 0 : .02)) } }
    else if (id !== 'siege') m.under = true
  })
  if (look.seats === 'baquet') P.filter(p => p.userData.part.id === 'siege').forEach(p => P.splice(P.indexOf(p), 1))
  const shell = new THREE.Group(); shell.position.y = -look.lower; P.forEach(p => (WHEEL.has(p.userData.part.id) ? root : shell).add(p)); root.add(shell); shell.updateMatrixWorld(true)
  aero(v, look, P, B, body)
  /* peinture et vitrages */
  const setPaint = (l: Look) => { const [mt, r, cc, cr] = FIN[l.finish]; for (const p of [...paints, ...roofs]) { p.color.set(roofs.includes(p) && l.roofBlack ? '#101212' : l.paint); p.metalness = mt; p.roughness = r; p.clearcoat = cc; p.clearcoatRoughness = cr } }
  setPaint(look); if (look.tint) mats.forEach(m => { if (m.name.startsWith('glass') && !/light|lens|red|clear|orange/i.test(m.name)) { m.color.lerp(new THREE.Color('#050707'), look.tint); m.opacity = Math.max(m.opacity, .35 + look.tint * .6) } })
  mats.forEach(m => { for (const t of [m.map, m.normalMap]) if (t) t.anisotropy = 4 })
  const vo = bb('volant'), wx = vo ? vo[0] + .08 : .36, parts = collect(root), steps = C.steps.map(s => ({ ...s }))
  steps[7] = { t: 'Déposer les ailes avant', d: 'Vissées, donc remplaçables, à la différence des flancs arrière.' }; steps[14] = { t: 'La caisse nue', d: 'Caisse, flancs et bas de caisse soudés : elle porte tout, absorbe les chocs et définit le comportement.' }
  if (bb('toit') && v.body === 'Roadster') steps[9] = { t: 'Déposer la capote', d: 'Toile, arceaux et lunette arrière forment un ensemble vissé à la caisse.' }
  return { ...C, parts, steps, setPaint, bay: P.some(p => p.children[0].userData.s === 'baie'), roofPaint: roofs.length > 0, surf: Object.assign(Object.create(C.surf), { H: v.H / 1000, x: () => wx - .13 }) }
}

/** Accessoires posés sur la vraie carrosserie : on lance des rayons pour en épouser la forme. */
function aero(v: Vehicle, l: Look, P: Part[], B: Map<Part, number[]>, body: number[]) {
  if (l.spoiler === 'aucun' && !l.splitter && !l.skirts && !l.diffuser) return
  const R = new THREE.Raycaster(), ms = P.filter(p => p.userData.part.shell), hit = (o: THREE.Vector3, d: THREE.Vector3) => { R.set(o, d); return R.intersectObjects(ms, true)[0]?.point }
  const at = (id: string) => P.find(p => p.userData.part.id === id) ?? P.find(p => p.userData.part.id === 'coque')!, dy = l.lower, add = (id: string, pb: PB) => { const p = at(id), g = pb.build(id); [...g.children].forEach(c => { c.position.y += dy; p.add(c) }) }
  const x0 = Math.min(...[...B.values()].map(b => b[0])), x1 = Math.max(...[...B.values()].map(b => b[3])), hw = v.W / 2000, down = v3(0, -1, 0)
  const ribbon = (pts: THREE.Vector3[], h: number, dx: number) => { const pos: number[] = [], ix: number[] = []; pts.forEach((p, i) => { pos.push(p.x + .05, p.y - .004, p.z, p.x - .035, p.y + h, p.z, p.x - .045, p.y + h - .006, p.z, p.x - .02 + dx, p.y - .012, p.z); if (i) { const a = (i - 1) * 4, b = i * 4; for (let k = 0; k < 4; k++) { const n = (k + 1) % 4; ix.push(a + k, b + k, a + n, a + n, b + k, b + n) } } }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix); g.computeVertexNormals(); return g }
  if (l.spoiler !== 'aucun') {
    const c = B.get(at('coffre'))!, hatch = !!v.shape.hatch, xe = hatch ? (P.some(p => p.userData.part.id === 'coffre') ? c[3] - .1 : -1) : P.some(p => p.userData.part.id === 'coffre') ? c[0] + .12 : x0 + .13, W = hw * (hatch ? .62 : .72), pts: THREE.Vector3[] = []
    for (let i = 0; i <= 16; i++) { const z = (i / 16 * 2 - 1) * W, p = hit(v3(xe, 2.2, z), down); if (p) pts.push(p) }
    const top = Math.max(...pts.map(p => p.y)); for (let i = pts.length - 1; i >= 0; i--) if (pts[i].y < top - .09) pts.splice(i, 1)
    if (pts.length > 8) { if (l.spoiler === 'becquet') add('coffre', new PB().m(ribbon(pts, .045, 0), MAT.carbon)); else { const y = Math.max(...pts.map(p => p.y)) + (hatch ? .09 : .22), a = new THREE.Shape(); a.moveTo(.12, .004); a.quadraticCurveTo(.08, .03, 0, .02); a.quadraticCurveTo(-.08, .02, -.14, .05); a.quadraticCurveTo(-.06, .002, 0, -.004); a.quadraticCurveTo(.08, -.012, .12, .004); const L = hw * 1.68, pb = new PB().m(extrude(a, L).translate(0, 0, -L / 2), MAT.carbon, xe - .05, y, 0, 0, 0, -.06); for (const s of [-1, 1]) { const q = pts[Math.floor(pts.length * (s < 0 ? .25 : .75))]; pb.m(box(.26, .13, .007, .002), MAT.carbon, xe - .05, y, s * L / 2).m(box(.07, y - q.y + .02, .012, .003), MAT.black, xe - .03, (y + q.y) / 2 - .005, q.z) } add('coffre', pb) } }
  }
  const front = P.find(p => p.userData.part.id === 'parechoc-av'), yb = Math.max(.12, (front && v.id !== 'a110' ? B.get(front)![1] : body[1])) - dy
  if (l.splitter) { const s = new THREE.Shape(), o: [number, number][] = []; for (let i = 0; i <= 20; i++) { const z = (i / 20 * 2 - 1) * hw * .86, p = hit(v3(x1 + 1, yb + .07, z), v3(-1, 0, 0)); if (p && p.x > x1 - .6) o.push([p.x + .035, z]) } if (o.length > 8) { s.moveTo(o[0][0] - .3, o[0][1]); o.forEach(q => s.lineTo(...q)); s.lineTo(o.at(-1)![0] - .3, o.at(-1)![1]); s.closePath(); add('parechoc-av', new PB().m(extrude(s, .012, .002).rotateX(Math.PI / 2), MAT.carbon, 0, yb + .02, 0)) } }
  if (l.skirts) for (const z of [-1, 1]) { const w = v.WB / 1000 - v.shape.tyreR * 2 - .14, p = hit(v3(0, .24, z * 2), v3(0, 0, -z)); add('coque', new PB().m(box(w, .05, .07, .015), MAT.carbon, 0, Math.max(.13, body[1]) - dy + .05, z * ((p ? Math.abs(p.z) : hw) - .005))) }
  if (l.diffuser) { const p = hit(v3(x0 - 1, .3, 0), v3(1, 0, 0)), xr = p ? p.x : x0, pb = new PB().m(box(.32, .012, hw * 1.15, .004), MAT.carbon, xr + .15, .2, 0, 0, 0, -.2); for (let i = -3; i <= 3; i++) pb.m(box(.3, .08, .007), MAT.carbon, xr + .14, .185, i * hw * .165, 0, 0, -.15); add('parechoc-ar', pb) }
}

/** Vraie voiture si possible, gabarit paramétrique sinon. */
export async function loadCar(v: Vehicle, look?: Look, onP?: (k: number) => void): Promise<{ car: CarBuild; real: boolean }> {
  if (hasReal(v)) try { return { car: await buildReal(v, look, onP), real: true } } catch (e) { console.warn('Modèle réel indisponible', e) }
  return { car: buildCar(v, look && { ...look, rim: look.rim === 'oem' ? '5b' : look.rim }), real: false }
}
