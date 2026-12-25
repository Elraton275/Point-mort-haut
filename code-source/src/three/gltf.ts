import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import type * as THREE from 'three'
/** modèles livrés en JSON (blocs base64) : l'hébergeur refuse les .glb */
export async function fetchRaw(url: string, tot: number, onP?: (k: number) => void) {
  const r = await fetch(url); if (!r.ok || !r.body) throw new Error('Modèle introuvable'); const rd = r.body.getReader(), ch: Uint8Array[] = []; let n = 0
  for (;;) { const { done, value } = await rd.read(); if (done) break; ch.push(value); n += value.length; onP?.(Math.min(1, n / tot)) }
  const u = new Uint8Array(n); let o = 0; ch.forEach(c => { u.set(c, o); o += c.length })
  return u.buffer
}
export async function fetchBuf(url: string, tot: number, onP?: (k: number) => void) {
  const u = await fetchRaw(url, tot, onP)
  const l = JSON.parse(new TextDecoder().decode(u)) as string[], q = l.map(b => { const x = atob(b), y = new Uint8Array(x.length); for (let i = 0; i < x.length; i++) y[i] = x.charCodeAt(i); return y }), out = new Uint8Array(q.reduce((a, b) => a + b.length, 0)); let k = 0; q.forEach(y => { out.set(y, k); k += y.length }); return out.buffer
}
/** ancien format « brillant/spéculaire », que Three.js ne lit plus : converti en métal/rugosité */
function convertit(b: ArrayBuffer): ArrayBuffer {
  const v = new DataView(b); if (v.getUint32(0, true) !== 0x46546c67) return b; const n = v.getUint32(12, true), j = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 20, n))), K = 'KHR_materials_pbrSpecularGlossiness'; if (!JSON.stringify(j.extensionsUsed ?? []).includes(K)) return b
  for (const m of j.materials ?? []) { const x = m.extensions?.[K]; if (!x) continue; const d = x.diffuseFactor ?? [1, 1, 1, 1], s = x.specularFactor ?? [1, 1, 1], lum = (c: number[]) => Math.max(c[0], c[1], c[2]), met = !x.specularGlossinessTexture && lum(s) > .45 && lum(d) < .35; m.pbrMetallicRoughness = { baseColorFactor: met ? [...s.slice(0, 3), d[3]] : d, metallicFactor: met ? 1 : .05, roughnessFactor: Math.min(.85, Math.max(.12, 1 - (x.glossinessFactor ?? 1) * (x.specularGlossinessTexture ? .55 : .9))), ...(x.diffuseTexture ? { baseColorTexture: x.diffuseTexture } : {}) }; delete m.extensions[K] }
  for (const k of ['extensionsUsed', 'extensionsRequired']) if (j[k]) j[k] = j[k].filter((e: string) => e !== K)
  let t = JSON.stringify(j); const e = new TextEncoder(); let u = e.encode(t); if (u.length % 4) { t += ' '.repeat(4 - u.length % 4); u = e.encode(t) } const rest = new Uint8Array(b, 20 + n), o = new Uint8Array(20 + u.length + rest.length), w = new DataView(o.buffer); w.setUint32(0, 0x46546c67, true); w.setUint32(4, 2, true); w.setUint32(8, o.length, true); w.setUint32(12, u.length, true); w.setUint32(16, 0x4e4f534a, true); o.set(u, 20); o.set(rest, 20 + u.length); return o.buffer
}
/** images en <img> : la page hébergée ne peut pas relire ses blobs par fetch */
export async function parse(buf: ArrayBuffer): Promise<THREE.Group> {
  const w = window as unknown as { createImageBitmap?: unknown }, k = w.createImageBitmap; w.createImageBitmap = undefined
  try { const l = new GLTFLoader(); l.setMeshoptDecoder(MeshoptDecoder); const p = l.parseAsync(convertit(buf), ''); return (await p).scene } finally { w.createImageBitmap = k }
}
