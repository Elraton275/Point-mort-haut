import * as THREE from 'three'
import { parse } from './gltf'
import { collect, v3, type Assembly, type Part, type PartMeta, type Step } from './util'

/** Règles nom de nœud → pièce. L'ordre compte. */
const RULES: [RegExp, string][] = [
  [/door|porte(?!r)/i, 'porte'], [/hood|bonnet|capot/i, 'capot'], [/brake.?disc|disque|rotor/i, 'disque'], [/brake.?pad|caliper|etrier|étrier/i, 'etrier'], [/rim|jante|alloy/i, 'jante'], [/tire|tyre|pneu/i, 'pneu'],
  [/steering.?wheel|steeringcyl|steeringemblem|volant/i, 'volant'], [/seat|siege|siège/i, 'siege'], [/windshield|window|windscreen|glass|vitre/i, 'parebrise'], [/headlight|taillight|turnsignal|lamp|phare|light/i, 'optique'],
  [/dash|pedal|steering|interiormid|console/i, 'tableau-de-bord'], [/roof|toit/i, 'toit'], [/trunk|boot|hatch|rearpanel|tailgate|coffre/i, 'coffre'], [/front.?bumper|bumper.?f/i, 'parechoc-av'], [/bumper/i, 'parechoc-ar'],
  [/exhaust|muffler/i, 'echappement'], [/radiator/i, 'radiateur'], [/^wheel|roue/i, 'jante'], [/panel|fender|body|carros/i, 'aile'],
]
const SKIN = new Set(['porte', 'capot', 'coffre', 'aile', 'toit', 'parebrise', 'optique', 'parechoc-av', 'parechoc-ar']), STEP: Record<string, number> = { capot: 1, coffre: 2, porte: 3, parebrise: 4, 'parechoc-av': 5, 'parechoc-ar': 5, optique: 6, aile: 8, toit: 9, siege: 10, volant: 10, 'tableau-de-bord': 11, jante: 12, pneu: 12, disque: 12, etrier: 12, echappement: 13, radiateur: 13, coque: 14 }
const STEPS: Step[] = [['Véhicule complet', 'Avancez pour retirer les éléments un à un.'], ['Déposer le capot', 'D’un seul bloc, articulé à l’avant.'], ['Déposer la partie arrière', 'Grand capot arrière d’une pièce, vitrage compris.'], ['Déposer les portes', 'Garnitures et rétroviseurs suivent la porte.'], ['Déposer les vitrages', 'Collés : ils participent à la rigidité.'], ['Déposer les boucliers', ''], ['Déposer les optiques', ''], ['', ''], ['Déposer les panneaux', 'Il reste la cellule et l’habitacle.'], ['Déposer le pavillon', ''], ['Sortir sièges et volant', ''], ['Sortir la planche de bord', ''], ['Déposer les roues et les freins', 'Jante, pneu, disque et étrier se séparent.'], ['Déposer la mécanique', ''], ['La cellule nue', 'La structure centrale, seule.']].map(([t, d]) => ({ t, d }))
export async function realistic(buf: ArrayBuffer, key: string, len?: number): Promise<Assembly> {
  const sc: THREE.Object3D = await parse(buf)
  const hold = new THREE.Group(); hold.add(sc); const con = key.includes('concept')
  if (con) sc.rotation.y = Math.PI / 2
  else { const s = new THREE.Box3().setFromObject(sc).getSize(v3()); if (s.z > s.x) sc.rotation.y = Math.PI / 2; const k = (len ?? 4.4) / Math.max(s.x, s.z); sc.scale.multiplyScalar(k) }
  hold.updateMatrixWorld(true); const bb = new THREE.Box3().setFromObject(hold), c0 = bb.getCenter(v3()); hold.position.set(-c0.x, -bb.min.y, -c0.z); hold.updateMatrixWorld(true)
  const root = new THREE.Group(), G = new Map<string, Part>(), pivots: Record<string, THREE.Vector3> = {}, size = bb.getSize(v3())
  const part = (k: string, id: string, n?: string) => { let g = G.get(k); if (!g) { g = new THREE.Group() as Part; g.userData.part = { id, n, explode: v3(), step: STEP[id] ?? 14, shell: SKIN.has(id) || id === 'coque', skin: SKIN.has(id), base: v3(), baseQ: new THREE.Quaternion() } satisfies PartMeta; G.set(k, g); root.add(g) } return g }
  const list: THREE.Mesh[] = []; hold.traverse(o => { if ((o as THREE.Mesh).isMesh) list.push(o as THREE.Mesh) })
  const glassed = new Set<THREE.Material>()
  for (const m of list) {
    const chain: string[] = []; let o: THREE.Object3D | null = m; while (o && o !== sc) { chain.push(o.name); o = o.parent }
    const own = chain.join(' '); if (/license|plaque/i.test(own)) continue
    const mt = m.material as THREE.MeshPhysicalMaterial; if (mt.transmission > 0 && !glassed.has(mt)) { mt.transmission = 0; mt.transparent = true; mt.opacity = .32; mt.color.set('#11181a'); mt.roughness = .05; mt.depthWrite = false; mt.name = 'glass-' + mt.name; glassed.add(mt) }
    // le panneau parent l'emporte : une vitre de porte suit la porte
    let id = 'coque'; const hit = chain.find(c => /door/i.test(c)) ? 'porte' : con && own.includes('BodyRearPanelsColor1') ? 'coffre' : con && own.includes('BodyHood') ? 'capot' : con && /^Wheel/.test(chain.at(-1) ?? '') || /Wheel(Front|Rear)/.test(own) ? (RULES.find(r => ['disque', 'etrier', 'jante'].includes(r[1]) && r[0].test(m.name + ' ' + chain.slice(0, 2).join(' ').replace(/Wheel(Front|Rear)[LR]\b/, '')))?.[1] ?? 'pneu') : null
    if (hit) id = hit; else for (const c of chain) { const r = RULES.find(r => r[0].test(c)); if (r) { id = r[1]; break } }
    const g = m.geometry.clone().applyMatrix4(m.matrixWorld); if (m.matrixWorld.determinant() < 0 && g.index) { const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = t } }
    const ctr = new THREE.Box3().setFromBufferAttribute(g.attributes.position as THREE.BufferAttribute).getCenter(v3()), z = Math.sign(ctr.z) || 1, fr = ctr.x > 0
    const side = ['porte', 'jante', 'pneu', 'disque', 'etrier'].includes(id), k = id + (side ? (z > 0 ? 'D' : 'G') + (id === 'porte' ? '' : fr ? 'av' : 'ar') : ''), nm = side ? `${{ porte: 'Porte', jante: 'Jante', pneu: 'Pneu', disque: 'Disque', etrier: 'Étrier' }[id]} ${id === 'porte' ? '' : fr ? 'avant ' : 'arrière '}${z > 0 ? (id === 'porte' || id === 'jante' ? 'droite' : 'droit') : 'gauche'}` : id === 'coque' ? 'Cellule centrale' : undefined
    const mesh = new THREE.Mesh(g, m.material); mesh.name = m.name; part(k, id, nm).add(mesh)
    if (con) for (const q of ['BodyDoorRColor1', 'BodyDoorLColor1', 'BodyHood', 'BodyRearPanelsColor1']) if (chain.includes(q)) { let a: THREE.Object3D | null = m; while (a && a.name !== q) a = a.parent; pivots[k] = a!.getWorldPosition(v3()) }
  }
  G.forEach((g, k) => {
    const d = g.userData.part, c = new THREE.Box3().setFromObject(g).getCenter(v3()), z = Math.sign(c.z), id = d.id, w = ({ jante: .75, pneu: 1, disque: .5, etrier: .34 } as Record<string, number>)[id]
    d.explode = w ? v3(0, 0, z * w) : id === 'porte' ? v3(0, .04, z * .85) : id === 'capot' ? v3(.45, .6, 0) : id === 'coffre' ? v3(-.7, .45, 0) : id === 'toit' ? v3(0, .95, 0) : id === 'parebrise' ? v3(.15, .7, 0) : id === 'siege' ? v3(-.1, .55, 0) : id === 'volant' ? v3(-.25, .55, 0) : id === 'tableau-de-bord' ? v3(.1, .5, 0) : id === 'aile' ? v3(0, .3, 0) : id === 'optique' ? v3(.3, .2, 0) : v3(0, id === 'coque' ? 0 : -.3, 0)
    const p = pivots[k]; if (p) d.hinge = id === 'porte' ? { o: p, axis: v3(0, 1, 0), a: z * 1.0, kind: 'porte' } : id === 'capot' ? { o: p, axis: v3(0, 0, 1), a: -.85, kind: 'capot' } : { o: p, axis: v3(0, 0, 1), a: .8, kind: 'coffre' }
  })
  const vol = G.get('volant'), wx = vol ? new THREE.Box3().setFromObject(vol).getCenter(v3()).x : .2, parts = collect(root)
  return { key: 'car-' + key, root, parts, steps: STEPS, flows: [], center: v3(0, size.y * .42, 0), radius: Math.max(size.x, size.z) * .52, floor: 0, flowSize: .01, surf: { v: { shape: { cowl: 1, doorF: 1 } }, H: size.y, x: () => wx - .2 } } as Assembly
}
