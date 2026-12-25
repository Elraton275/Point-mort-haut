import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { collect, v3, type Assembly, type Part, type PartMeta, type Step } from './util'

/**
 * Charge un véhicule ou un organe modélisé (GLB) et le rend compatible avec la scène.
 * Convention : chaque pièce est un nœud dont les « extras » glTF contiennent
 *   { "part": "turbo", "label": "Turbocompresseur", "explode": [x, y, z], "step": 3, "shell": false, "skin": false }
 * `part` doit exister dans src/data/parts.ts. À défaut d'extras, le nom du nœud « turbo__Turbo gauche » suffit.
 * Unités : mètres. Axes : +X vers l'avant, +Y vers le haut, +Z vers la droite.
 */
export async function loadGlb(src: string | ArrayBuffer, key: string, steps: Step[] = []): Promise<Assembly> {
  const l = new GLTFLoader(), g = typeof src === 'string' ? await l.loadAsync(src) : await l.parseAsync(src, ''), root = new THREE.Group(); root.add(g.scene)
  g.scene.traverse(o => {
    const x = o.userData as Record<string, any>, nm = o.name.split('__'), id: string | undefined = typeof x.part === 'string' ? x.part : nm.length > 1 ? nm[0] : undefined
    if (!id) return
    const e = Array.isArray(x.explode) ? x.explode : [0, 0, 0]
    o.userData.part = { id, n: x.label ?? nm[1], explode: v3(e[0], e[1], e[2]), step: x.step ?? 99, shell: !!x.shell, skin: !!x.skin, base: o.position.clone(), baseQ: o.quaternion.clone() } satisfies PartMeta
  })
  const parts: Part[] = collect(root); if (!parts.length) throw new Error('Aucune pièce identifiée dans ce GLB : voir la convention de nommage.')
  const b = new THREE.Box3().setFromObject(root), c = b.getCenter(v3()), s = b.getSize(v3())
  return { key, root, parts, steps, flows: [], center: c, radius: s.length() / 2, floor: b.min.y, flowSize: .005 }
}
