import * as THREE from 'three'
import I4 from '../data/i4.json'
import { grain } from './env'
import { fetchRaw, parse } from './gltf'
import { collect, v3, type Assembly, type Part, type PartMeta, type Step } from './util'

/* Vrais modèles d'organes. Le quatre-cylindres est découpé en 211 pièces et tourne avec la cinématique fournie par son auteur. */
export interface Vrai { k: string; n: string; f: string; o: number; credit: string; url: string; note: string; anim?: boolean }
export const VRAIS: Vrai[] = [
  { k: 'i4', n: 'Quatre-cylindres, 211 pièces', f: 'i4', o: 1759536, credit: 'Engine Atlas, SampleSize_1, CC BY 4.0', url: 'https://github.com/SampleSize1/Engine-Atlas', anim: true, note: 'Moteur essence générique : 86 × 86 mm, double arbre à cames, 16 soupapes, chaîne, ordre d’allumage 1-3-4-2. Chaque pièce est modélisée et bouge comme dans un vrai moteur.' },
  { k: '2jz', n: 'Toyota 2JZ-GTE', f: '2jz', o: 2374200, credit: '« Toyota 2JZ GTE Engine » par autoNgraphic, CC BY 4.0', url: 'https://sketchfab.com/3d-models/none-7ebc9741434540c4831453066d7ae057', note: 'Le six-cylindres turbo de la Supra, ici en version préparée avec un gros turbo unique. Modèle d’un seul tenant : on l’observe, on ne le démonte pas.' },
  { k: 'hemi', n: 'V8 Hemi', f: 'hemi', o: 5192652, credit: 'Pièces V8 Hemi et boîtier papillon par Lame3D models, CC BY 4.0', url: 'https://sketchfab.com/Lame3dModels', note: 'V8 américain à chambres hémisphériques, en 12 pièces : bloc, culasses, couvre-culasses, collecteurs, pompe à eau.' },
  { k: 'turbo-r', n: 'Turbocompresseur', f: 'turbocharger', o: 0, credit: 'Mint, CC0', url: 'https://mint.gg/free-3d-models', note: 'Côté clair : compresseur, il aspire et comprime l’air. Côté rouillé : turbine, en fonte, traversée par les gaz d’échappement à plus de 800 °C. Aspect réaliste, détails non contractuels.' },
  { k: 'piston-r', n: 'Piston et bielle', f: 'engine-piston-and-connecting-rod', o: 0, credit: 'Mint, CC0', url: 'https://mint.gg/free-3d-models', note: 'Le piston, ses gorges de segments, son axe et la bielle forgée. Aspect réaliste, détails non contractuels.' },
  { k: 'susp-r', n: 'Train avant', f: 'front-suspension-with-brake-and-coilover', o: 0, credit: 'Mint, CC0', url: 'https://mint.gg/free-3d-models', note: 'Combiné ressort-amortisseur, triangle inférieur, moyeu, disque ventilé et étrier. Aspect réaliste, détails non contractuels.' },
  { k: 'boite-r', n: 'Boîte ouverte', f: 'gearbox-transmission', o: 0, credit: 'Mint, CC0', url: 'https://mint.gg/free-3d-models', note: 'Carter coupé : arbres, pignons et fourchettes. Pour le fonctionnement exact des rapports, utilisez l’onglet Boîte.' },
  { k: 'rad-r', n: 'Radiateur', f: 'radiator', o: 0, credit: 'Mint, CC0', url: 'https://mint.gg/free-3d-models', note: 'Faisceau d’aluminium, boîtes à eau en plastique, bouchon de remplissage.' },
]
type G = { n: string; id: string; st: number; r: string; does: string; where: string; fails: string }
type Kin = { t: string; cyl?: number; kind?: 'in' | 'ex'; axis?: number[]; ratio?: number; seat?: number[]; free?: number } | null
type B = { g: string; m: string; ex: number[]; k: Kin; run: boolean }
const D = I4 as unknown as { groups: Record<string, G>; bones: Record<string, B>; pal: Record<string, { c: number; r: number; m: number }>; kin: { cr: number; rod: number; phase: number[]; fireAt: number[]; camY: number; camZ: number; axis: { in: number[]; ex: number[] }; inOpen: number[]; exOpen: number[]; lift: number } }
const S4: Step[] = [['Moteur complet', 'Avancez pour le démonter dans l’ordre logique d’un atelier.'], ['Déposer la courroie et les accessoires', 'Alternateur, compresseur de climatisation, démarreur et poulies. On détend d’abord le galet tendeur.'], ['Déposer admission, échappement et eau', 'Collecteurs, rampe d’injection, thermostat, pompe à eau. Le circuit de carburant est sous pression : on le purge avant.'], ['Déposer bobines, bougies et couvre-culasse', 'Les arbres à cames apparaissent.'], ['Déposer la distribution', 'On cale le moteur au point mort haut avant de toucher à la chaîne.'], ['Déposer la culasse', 'Vis desserrées en spirale depuis l’extérieur. Soupapes, ressorts et poussoirs partent avec elle.'], ['Déposer le carter d’huile et la pompe', 'La crépine et la pompe à huile sont accessibles.'], ['Sortir pistons et bielles', 'Chaque ensemble ressort par le haut du cylindre. On repère son numéro.'], ['Déposer le vilebrequin et le volant', 'Il repose sur cinq paliers, séparés du métal par un film d’huile.'], ['Le bloc nu', 'Quatre cylindres, des conduits d’eau et d’huile, rien d’autre.']].map(([t, d]) => ({ t, d }))
const GR: Record<string, [number, number]> = { block_iron: [.8, 420], cast_iron: [.8, 420], exhaust: [.7, 380], cast_alu: [.55, 520], head_alu: [.45, 560], cover_alu: [.5, 520], pump_alu: [.5, 520], intake_alu: [.45, 520], pan: [.3, 600], cover_red: [.5, 900], black_plastic: [.3, 900], coil: [.3, 900], rubber: [.35, 800], forged: [.25, 700], starter_black: [.3, 800], piston: [.1, 900], guide: [.2, 800] }
const mat = (k: string) => { const p = D.pal[k] ?? { c: 0x999999, r: .5, m: .5 }, m = new THREE.MeshPhysicalMaterial({ color: p.c, roughness: p.r * .92, metalness: p.m > .4 ? Math.min(1, p.m + .25) : p.m, side: THREE.DoubleSide }); m.name = k; if (k === 'cover_red' || k === 'filter_blue') { m.clearcoat = .6; m.clearcoatRoughness = .25 } const g = GR[k]; if (g) grain(m, g[0], g[1]); return m }
const rad = THREE.MathUtils.degToRad

export async function moteurI4(onP?: (k: number) => void): Promise<Assembly> {
  const sc = await parse(await fetchRaw('organes/i4.glb', 1759536, onP)); sc.updateMatrixWorld(true)
  const root = new THREE.Group(), mats = new Map<string, THREE.Material>(), K = D.kin, mv: { m: THREE.Mesh; k: NonNullable<Kin>; M: THREE.Matrix4 }[] = [], alu = (k: string) => { let m = mats.get(k); if (!m) mats.set(k, m = mat(k)); return m }
  const meshes: THREE.Mesh[] = []; sc.traverse(o => (o as THREE.Mesh).isMesh && meshes.push(o as THREE.Mesh))
  for (const m of meshes) {
    let o: THREE.Object3D | null = m, b: B | undefined; while (o && !(b = D.bones[o.name])) o = o.parent; if (!b) continue
    const g = D.groups[b.g], p = new THREE.Group() as Part, cyl = b.k?.cyl; m.material = alu(b.m); const M = m.matrixWorld.clone()
    const x = new THREE.Mesh(m.geometry, m.material); x.name = o!.name; x.matrixAutoUpdate = false; x.matrix.copy(M); p.add(x)
    p.userData.part = { id: g.id, n: cyl !== undefined && ['piston', 'rod'].includes(b.k!.t) ? `${g.n.replace(/s\b/g, '')}, cylindre ${cyl + 1}` : g.n, info: { does: g.does, where: g.where, fails: g.fails, r: g.r }, explode: v3(...(b.ex as [number, number, number])), step: g.st, shell: !b.run, skin: false, base: v3(), baseQ: new THREE.Quaternion() } satisfies PartMeta
    if (b.k && !['belt', 'chain'].includes(b.k.t)) mv.push({ m: x, k: b.k, M }); root.add(p)
  }
  const pinY = (c: number, t: number) => { const a = rad(t + K.phase[c]); return K.cr * Math.cos(a) + Math.sqrt(K.rod ** 2 - (K.cr * Math.sin(a)) ** 2) }
  const lift = (kd: 'in' | 'ex', c: number, t: number) => { const [a, b] = kd === 'in' ? K.inOpen : K.exOpen, p = (((t - K.fireAt[c]) % 720) + 720) % 720; for (const q of [p, p + 720, p - 720]) if (q >= a && q <= b) return K.lift * Math.sin(Math.PI * (q - a) / (b - a)) ** 2; return 0 }
  const R = new THREE.Matrix4(), T = new THREE.Matrix4(), O = new THREE.Matrix4(), about = (y: number, z: number, a: number) => O.makeTranslation(0, y, z).multiply(R.makeRotationX(a)).multiply(T.makeTranslation(0, -y, -z))
  const set = (th: number) => { const t = ((th * 180 / Math.PI) % 720 + 720) % 720
    for (const { m, k, M } of mv) { let X: THREE.Matrix4 = O.identity(); const c = k.cyl ?? 0
      if (k.t === 'crank') X = O.makeRotationX(rad(t)); else if (k.t === 'cam') X = about(K.camY, k.kind === 'in' ? K.camZ : -K.camZ, rad(t / 2)); else if (k.t === 'spin') { const u = Math.abs(k.axis![0]) + Math.abs(k.axis![1]) > 2 ? .001 : 1; X = about(k.axis![0] * u, k.axis![1] * u, th * k.ratio!) }
      else if (k.t === 'piston') X = O.makeTranslation(0, pinY(c, t) - pinY(c, 0), 0)
      else if (k.t === 'rod') { const a = rad(t + K.phase[c]), y = pinY(c, t), f = Math.atan2(K.cr * Math.sin(a), K.cr * Math.cos(a) - y) - Math.PI; X = O.makeTranslation(0, y, 0).multiply(R.makeRotationX(f)).multiply(T.makeTranslation(0, -pinY(c, 0), 0)); if (K.phase[c]) { const a0 = rad(K.phase[c]), y0 = pinY(c, 0), f0 = Math.atan2(K.cr * Math.sin(a0), K.cr * Math.cos(a0) - y0) - Math.PI; if (Math.abs(Math.sin(f0)) > .001) X.multiply(R.makeRotationX(-f0)) } }
      else if (k.t === 'valve') { const l = lift(k.kind!, c, t) - lift(k.kind!, c, 0), d = K.axis[k.kind!]; X = O.makeTranslation(0, -d[1] * l, -d[2] * l) }
      else if (k.t === 'spring') { const d = K.axis[k.kind!], s = (k.free! - lift(k.kind!, c, t)) / (k.free! - lift(k.kind!, c, 0)) - 1, q = d[0] * k.seat![0] + d[1] * k.seat![1] + d[2] * k.seat![2]; X = O.set(1 + s * d[0] * d[0], s * d[0] * d[1], s * d[0] * d[2], -s * d[0] * q, s * d[1] * d[0], 1 + s * d[1] * d[1], s * d[1] * d[2], -s * d[1] * q, s * d[2] * d[0], s * d[2] * d[1], 1 + s * d[2] * d[2], -s * d[2] * q, 0, 0, 0, 1) }
      m.matrix.multiplyMatrices(X, M); m.matrixWorldNeedsUpdate = true } }
  set(0); root.updateMatrixWorld(true); const bb = new THREE.Box3().setFromObject(root), c = bb.getCenter(v3()), s = bb.getSize(v3())
  return { key: 'vrai-i4', root, parts: collect(root), steps: S4, flows: [], center: c, radius: s.length() * .5, floor: bb.min.y - .02, flowSize: .01, exr: 2.1, update: q => set(q.theta) }
}
const HEMI: Record<string, [string, string, [number, number, number], number]> = { 'engine-block': ['bloc', 'Bloc-moteur', [0, 0, 0], 6], 'cyl-head-l': ['culasse', 'Culasse gauche', [0, .16, -.2], 4], 'cyl-head-r': ['culasse', 'Culasse droite', [0, .16, .2], 4], 'valve-cover-l': ['couvre-culasse', 'Couvre-culasse gauche', [0, .32, -.38], 3], 'valve-cover-r': ['couvre-culasse', 'Couvre-culasse droit', [0, .32, .38], 3], 'headers-l': ['collecteur-echap', 'Collecteur d’échappement gauche', [0, -.12, -.42], 2], 'headers-r': ['collecteur-echap', 'Collecteur d’échappement droit', [0, -.12, .42], 2], 'intake-manifold': ['collecteur-admission', 'Collecteur d’admission', [0, .42, 0], 1], 'throttle-body': ['collecteur-admission', 'Boîtier papillon', [0, .62, 0], 1], 'oil-pan': ['carter-huile', 'Carter d’huile', [0, -.34, 0], 5], 'timing-cover': ['distribution', 'Carter de distribution', [.3, 0, 0], 5], 'water-pump': ['pompe-eau', 'Pompe à eau', [.52, 0, 0], 5] }
export async function vrai(k: string, onP?: (n: number) => void): Promise<Assembly> {
  if (k === 'i4') return moteurI4(onP)
  const V = VRAIS.find(x => x.k === k)!, sc = await parse(await fetchRaw(`organes/${V.f}.glb`, V.o || 380000, onP)), root = new THREE.Group(); sc.updateMatrixWorld(true)
  const L: THREE.Mesh[] = []; sc.traverse(o => (o as THREE.Mesh).isMesh && L.push(o as THREE.Mesh)); const one = new THREE.Group() as Part, hold = new THREE.Group(); hold.add(sc)
  if (k === 'hemi') { const bad: THREE.Object3D[] = []; sc.traverse(o => /coilover|gearbox/.test(o.name) && bad.push(o)); bad.forEach(o => o.removeFromParent()) }
  hold.updateMatrixWorld(true); const b0 = new THREE.Box3().setFromObject(hold), z0 = b0.getSize(v3()), sz = k === 'hemi' ? 1 : (k === '2jz' ? 1.15 : .6) / Math.max(z0.x, z0.y, z0.z); hold.scale.setScalar(sz); hold.updateMatrixWorld(true)
  const mats = new Set<THREE.Material>(); L.forEach(m => { const a = m.material as THREE.MeshStandardMaterial; if (!mats.has(a)) { mats.add(a); a.side = THREE.DoubleSide; if (a.map) a.map.anisotropy = 8; if (k === 'hemi') { const cast = /block|alum/i.test(a.name); grain(a, cast ? .5 : .25, cast ? 480 : 700) } } })
  const id = { '2jz': 'bloc', 'turbo-r': 'turbo', 'piston-r': 'piston', 'susp-r': 'amortisseur', 'boite-r': 'boite', 'rad-r': 'radiateur' }[k] ?? 'bloc'
  for (const m of L) { if (!m.parent) continue; let o: THREE.Object3D | null = m; while (o && !HEMI[o.name] && o !== hold) o = o.parent; const h = k === 'hemi' && o ? HEMI[o.name] : null; if (k === 'hemi' && !h) continue; const W = m.matrixWorld.clone(), x = new THREE.Mesh(m.geometry, m.material); x.name = m.name; x.applyMatrix4(W); const p = h ? new THREE.Group() as Part : one; p.add(x)
    p.userData.part ??= { id: h?.[0] ?? id, n: h?.[1] ?? V.n, explode: v3(...(h?.[2] ?? [0, 0, 0])), step: h?.[3] ?? 99, shell: true, skin: false, base: v3(), baseQ: new THREE.Quaternion() } satisfies PartMeta; p.parent || root.add(p) }
  root.updateMatrixWorld(true); const bb = new THREE.Box3().setFromObject(root), s = bb.getSize(v3())
  const st: Step[] = k === 'hemi' ? [['V8 complet', ''], ['Déposer l’admission', 'Boîtier papillon puis collecteur, posé au creux du V.'], ['Déposer les collecteurs d’échappement', 'Tubes séparés, un par cylindre.'], ['Déposer les couvre-culasses', 'Les culbuteurs se trouvent dessous.'], ['Déposer les culasses', 'Une par rangée de quatre cylindres.'], ['Déposer carter, distribution et pompe à eau', ''], ['Le bloc nu', 'Deux rangées de quatre cylindres, à 90°.']].map(([t, d]) => ({ t, d })) : []
  return { key: 'vrai-' + k, root, parts: collect(root), steps: st, flows: [], center: bb.getCenter(v3()), radius: s.length() * .5, floor: bb.min.y - .015, flowSize: .01, exr: 1.7 }
}
