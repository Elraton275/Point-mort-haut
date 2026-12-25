import { io } from './norm.mjs'
export function comps(P, ix, tol = 1e4) { // composantes connexes, sommets soudés par position
  const n = P.length / 3, h = new Map(), rep = new Uint32Array(n); for (let i = 0; i < n; i++) { const k = Math.round(P[i * 3] * tol) + ',' + Math.round(P[i * 3 + 1] * tol) + ',' + Math.round(P[i * 3 + 2] * tol); let r = h.get(k); if (r === undefined) h.set(k, r = i); rep[i] = r }
  const f = new Uint32Array(n).map((_, i) => i), F = i => { while (f[i] !== i) i = f[i] = f[f[i]]; return i }
  for (let t = 0; t < ix.length; t += 3) { const a = F(rep[ix[t]]), b = F(rep[ix[t + 1]]); f[a] = b; f[F(rep[ix[t + 2]])] = F(b) }
  const G = new Map(); for (let t = 0; t < ix.length; t += 3) { const r = F(rep[ix[t]]); let g = G.get(r); if (!g) G.set(r, g = { t: [], lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9] }); g.t.push(t); for (let c = 0; c < 3; c++) for (let q = 0; q < 3; q++) { const v = P[ix[t + q] * 3 + c]; if (v < g.lo[c]) g.lo[c] = v; if (v > g.hi[c]) g.hi[c] = v } }
  return [...G.values()].sort((a, b) => b.t.length - a.t.length)
}
if (process.argv[1].endsWith('comps.mjs')) { const [, , k, s, ox, ...is] = process.argv, d = await io.read(`work/${k}.glb`), N = d.getRoot().listScenes()[0].listChildren()
  let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const n of N) { const a = n.getMesh().listPrimitives()[0].getAttribute('POSITION'), l = a.getMin([]), h = a.getMax([]); for (let c = 0; c < 3; c++) { lo[c] = Math.min(lo[c], l[c]); hi[c] = Math.max(hi[c], h[c]) } } const S = +s, o = [(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2]
  for (const i of is) { const p = N[i].getMesh().listPrimitives()[0], P = p.getAttribute('POSITION').getArray().map((v, j) => (v - o[j % 3]) * S), C = comps(P, p.getIndices().getArray()); console.log(`-- ${i} ${p.getMaterial().getName()} : ${C.length} îlots`); C.slice(0, 22).forEach((c, j) => console.log('  ', j, c.t.length, c.lo.map(x => Math.round(x * 100)).join(','), '→', c.hi.map(x => Math.round(x * 100)).join(','))) } }
