import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import type * as THREE from 'three'
/** modèles livrés en JSON (blocs base64) : l'hébergeur refuse les .glb */
export async function fetchBuf(url: string, tot: number, onP?: (k: number) => void) {
  const r = await fetch(url); if (!r.ok || !r.body) throw new Error('Modèle introuvable'); const rd = r.body.getReader(), ch: Uint8Array[] = []; let n = 0
  for (;;) { const { done, value } = await rd.read(); if (done) break; ch.push(value); n += value.length; onP?.(Math.min(1, n / tot)) }
  const u = new Uint8Array(n); let o = 0; ch.forEach(c => { u.set(c, o); o += c.length })
  const l = JSON.parse(new TextDecoder().decode(u)) as string[], q = l.map(b => { const x = atob(b), y = new Uint8Array(x.length); for (let i = 0; i < x.length; i++) y[i] = x.charCodeAt(i); return y }), out = new Uint8Array(q.reduce((a, b) => a + b.length, 0)); let k = 0; q.forEach(y => { out.set(y, k); k += y.length }); return out.buffer
}
/** images en <img> : la page hébergée ne peut pas relire ses blobs par fetch */
export async function parse(buf: ArrayBuffer): Promise<THREE.Group> {
  const w = window as unknown as { createImageBitmap?: unknown }, k = w.createImageBitmap; w.createImageBitmap = undefined
  try { const p = new GLTFLoader().parseAsync(buf, ''); return (await p).scene } finally { w.createImageBitmap = k }
}
