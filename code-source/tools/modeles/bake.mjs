// Étape B : découpe en pièces nommées, simplifie, écrit out/<id>.glb
import { io } from './norm.mjs'; import { comps } from './comps.mjs'
import { prune, dedup, weld, simplify, quantize, textureCompress, joinPrimitives, normals } from '@gltf-transform/functions'
import { KHRMaterialsClearcoat, EXTTextureWebP } from '@gltf-transform/extensions'
import { MeshoptSimplifier } from 'meshoptimizer'; import sharp from 'sharp'
await MeshoptSimplifier.ready
const c = b => [0, 1, 2].map(i => (b.lo[i] + b.hi[i]) / 2), S = z => z > 0 ? 'D' : 'G', IN = (b, x0, x1, y0 = -1, y1 = 9) => b.lo[0] >= x0 && b.hi[0] <= x1 && b.lo[1] >= y0 && b.hi[1] <= y1
const oneSide = (b, m = .5) => Math.min(Math.abs(b.lo[2]), Math.abs(b.hi[2])) > m && b.lo[2] * b.hi[2] > 0
const axle = b => c(b)[0] > 0 ? 'av' : 'ar'
const wheel = (b, A, R) => oneSide(b, .55) && A.some(x => b.lo[0] > x - R && b.hi[0] < x + R) && b.lo[1] > -.02 && b.hi[1] < 2 * R - .02
const W = (k, b) => `${k}:${S(c(b)[2])}${axle(b)}`
const cabin = b => c(b)[0] > .28 ? 'tableau-de-bord' : b.hi[1] - b.lo[1] > .2 && b.hi[0] - b.lo[0] < 1 && b.hi[2] - b.lo[2] < 1.45 ? 'siege' : 'tableau-de-bord:garni'
function crease(P, ix, deg) { // normales lissées sous l'angle donné, pondérées par l'aire
  const cs = Math.cos(deg * Math.PI / 180), F = new Float32Array(ix.length), V = new Map(), out = new Float32Array(ix.length * 3), k = v => `${Math.round(P[v * 3] * 2e3)},${Math.round(P[v * 3 + 1] * 2e3)},${Math.round(P[v * 3 + 2] * 2e3)}`
  for (let t = 0; t < ix.length; t += 3) { const [a, b, c2] = [ix[t] * 3, ix[t + 1] * 3, ix[t + 2] * 3], u = [0, 1, 2].map(i => P[b + i] - P[a + i]), w = [0, 1, 2].map(i => P[c2 + i] - P[a + i]); F[t] = u[1] * w[2] - u[2] * w[1]; F[t + 1] = u[2] * w[0] - u[0] * w[2]; F[t + 2] = u[0] * w[1] - u[1] * w[0]; for (let j = 0; j < 3; j++) { const q = k(ix[t + j]); V.has(q) ? V.get(q).push(t) : V.set(q, [t]) } }
  for (let t = 0; t < ix.length; t += 3) { const l = Math.hypot(F[t], F[t + 1], F[t + 2]) || 1e-12; for (let j = 0; j < 3; j++) { let n = [0, 0, 0]; for (const g of V.get(k(ix[t + j]))) { const m = Math.hypot(F[g], F[g + 1], F[g + 2]) || 1e-12; if ((F[t] * F[g] + F[t + 1] * F[g + 1] + F[t + 2] * F[g + 2]) / l / m >= cs) for (let i = 0; i < 3; i++) n[i] += F[g + i] } const h = Math.hypot(...n) || 1; for (let i = 0; i < 3; i++) out[(t + j) * 3 + i] = +(n[i] / h).toFixed(3) } }
  return out }
async function splitPaint(d, G, [name]) { // sépare les triangles peints d'un atlas vers un vrai matériau « peinture »
  const M = d.getRoot().listMaterials().find(m => m.getName() === name), { data, info } = await sharp(M.getBaseColorTexture().getImage()).removeAlpha().raw().toBuffer({ resolveWithObject: true }), pm = d.createMaterial('paint').setBaseColorFactor([.004, .006, .06, 1]).setMetallicFactor(.35).setRoughnessFactor(.38).setDoubleSided(true); pm.setExtension('KHR_materials_clearcoat', d.createExtension(KHRMaterialsClearcoat).createClearcoat().setClearcoatFactor(1).setClearcoatRoughnessFactor(.04)); let n = 0
  for (const l of G.values()) for (const e of [...l]) { if (e.it.m !== name) continue; const uv = e.it.p.getAttribute('TEXCOORD_0'), A = [], B = []; for (const t of e.tris) { let u = 0, v = 0; for (let j = 0; j < 3; j++) { const q = uv.getElement(e.it.ix[t + j], []); u += q[0] / 3; v += q[1] / 3 } u -= Math.floor(u); v -= Math.floor(v); const o = (Math.min(info.height - 1, v * info.height | 0) * info.width + Math.min(info.width - 1, u * info.width | 0)) * 3, [r, g, b] = [data[o], data[o + 1], data[o + 2]]; (b > 40 && b > 2.2 * Math.max(r, g) ? A : B).push(t) } e.tris = B; if (A.length) { l.push({ it: e.it, tris: A, M: pm }); n += A.length } if (!B.length) l.splice(l.indexOf(e), 1) }
  console.log('  peinture séparée', n, 'tris') }
function lighten(d, ratio, err) { // simplification qui traverse les coutures de normales
  for (const mesh of d.getRoot().listMeshes()) for (const p of mesh.listPrimitives()) { const ix = Uint32Array.from(p.getIndices().getArray()), P = Float32Array.from(p.getAttribute('POSITION').getArray()), N = p.getAttribute('NORMAL'); if (ix.length < 900 || !N) continue
    const NA = Float32Array.from(N.getArray()), uv = p.getAttribute('TEXCOORD_0'), n = P.length / 3, st = uv ? 5 : 3, A = new Float32Array(n * st), T = uv && Float32Array.from(uv.getArray()); for (let i = 0; i < n; i++) { A.set(NA.subarray(i * 3, i * 3 + 3), i * st); if (uv) A.set(T.subarray(i * 2, i * 2 + 2), i * st + 3) }
    const [r] = MeshoptSimplifier.simplifyWithAttributes(ix, P, 3, A, st, uv ? [.4, .4, .4, .6, .6] : [.4, .4, .4], null, Math.max(300, Math.floor(ix.length * ratio / 3) * 3), err / MeshoptSimplifier.getScale(P, 3), ['Permissive'])
    const map = new Map(), out = new Uint32Array(r.length); for (let i = 0; i < r.length; i++) { let w = map.get(r[i]); if (w === undefined) map.set(r[i], w = map.size); out[i] = w }
    for (const s of p.listSemantics()) { const a = p.getAttribute(s), e = a.getElementSize(), src = a.getArray(), q = new Float32Array(map.size * e); for (const [o, w] of map) for (let k = 0; k < e; k++) q[w * e + k] = src[o * e + k]; p.setAttribute(s, a.clone().setArray(q)) }
    p.setIndices(p.getIndices().clone().setArray(out)) } }
export const CAR = {
  g20: { L: 4.709, max: 170000, err: .006, paint: ['carpaint', 'Door inner finish', 'Hood inner finish'], isl: [1, 5, 6, 7, 8, 9, 10, 11, 13, 16, 17, 18], f(i, n, m, b) {
    const q = n.split(' < ')[0]
    if (i >= 69 && i <= 100) return m === 'tire' ? W('pneu', b) : m === 'brakedisk' ? W('disque', b) : W('jante', b)
    if (/\bdoor[FR][LR]/.test(q) && i > 100 || i === 185 || i === 186) return `porte:${S(c(b)[2])}${c(b)[0] > -.2 ? 'av' : 'ar'}`
    if (i >= 213 && i <= 220) return 'capot'; if (i >= 221) return 'coffre'
    if ([0, 1, 2, 3, 4, 39, 64, 68].includes(i)) return 'cache-moteur:baie'
    if ([6, 7, 8, 9, 10, 13, 16, 17].includes(i)) return c(b)[0] > 0 ? 'optique:av' : 'optique:ar'
    if (i === 14) return 'parebrise'; if (i === 12) return 'toit'
    if (i >= 59 && i <= 63 || i >= 24 && i <= 28) return 'siege'; if (i === 66 || i === 67) return 'volant'; if (i >= 29 && i <= 57 || i === 15 || i === 65) return 'tableau-de-bord'; if (i >= 19 && i <= 23 || i === 58) return 'tableau-de-bord:garni'
    const x = c(b)[0]; if (i === 11 && b.hi[1] < .97) return x > 2.15 ? (oneSide(b, .3) && b.lo[1] < .4 ? 'optique:av' : 'parechoc-av') : x < -1.9 ? (b.hi[1] < .4 ? 'parechoc-ar' : 'optique:ar') : 'coque'
    if (i === 18) { if (IN(b, .7, 2.1, .2, 1) && oneSide(b, .5)) return 'aile:' + S(c(b)[2]); if (IN(b, -1.25, .4, 1.3)) return 'toit' }
    if (b.lo[0] > 1.65 && b.hi[1] < .82) return 'parechoc-av'; if (b.hi[0] < -1.45 && b.hi[1] < .97) return 'parechoc-ar'
    return 'coque' } },
  p911: { L: 4.535, max: 170000, err: .002, paint: ['paint'], isl: 'body', f(i, n, m, b) {
    if (i >= 31 && i <= 62) return 'porte:' + S(c(b)[2]); if (i >= 63 && i <= 82) return m === 'tyre' ? W('pneu', b) : m === 'disc' ? W('disque', b) : W('jante', b); if (i >= 83 && i < 92) return 'volant'; if (i === 92 || i === 3) return 'tableau-de-bord'
    const x = c(b)[0], y = c(b)[1]
    if (m === 'caliper') return W('etrier', b); if (m === 'disc') return W('disque', b); if (m === 'steel_dark') return oneSide(b, .55) && b.hi[1] < .7 && (Math.abs(x) > .8) ? W('etrier', b) : 'coque'
    if (m === 'exhaust') return 'silencieux'; if (m === 'light_head') return 'optique:av'; if (m === 'light_tail' || m === 'reflector') return 'optique:ar'
    if (m === 'glass' || m === 'frit') return 'parebrise'
    if (['headliner', 'carpet'].includes(m)) return 'tableau-de-bord:garni'; if (['belt', 'leather_holes'].includes(m)) return 'siege'
    if (['leather', 'leather_seam', 'print', 'carbon', 'speaker', 'screen_left', 'screen_right', 'screen_mini', 'screen_middle'].includes(m)) return cabin(b)
    if (m === 'plastic_inside') return IN(b, -1.2, 1, .2, 1.3) ? cabin(b) : 'coque'
    if (m === 'lens') return x > 1.2 ? 'optique:av' : x < -1.5 ? (y > 1 ? 'parebrise' : 'optique:ar') : 'coque'
    if (b.lo[0] > 1.5 && b.hi[1] < .66) return 'parechoc-av'
    if (IN(b, 1.5, 1.95, .55, .86) && oneSide(b, .5) && m !== 'paint') return 'optique:av'
    if (IN(b, .7, 2.2, .55, .95) && Math.abs(b.lo[2]) < .72 && Math.abs(b.hi[2]) < .72 && !oneSide(b, .5)) return m === 'paint' ? 'capot' : b.lo[0] > .8 && b.lo[1] > .8 && x < 1.1 ? 'coque' : 'capot'
    if (m === 'paint' && IN(b, .5, 2.2, .2, .95) && oneSide(b, .3)) return 'aile:' + S(c(b)[2])
    if (b.hi[0] < -1.55 && b.lo[1] > .78 && Math.max(Math.abs(b.lo[2]), Math.abs(b.hi[2])) < .74) return 'coffre'
    if (b.hi[0] < -1.25 && b.hi[1] < .83) return 'parechoc-ar'; if (m === 'paint' && b.lo[1] > 1.15) return 'toit'
    if (IN(b, -1.2, 1, .25, 1.25) && Math.max(Math.abs(b.lo[2]), Math.abs(b.hi[2])) < .68) return cabin(b)
    return 'coque' } },
  e46: { L: 4.492, max: 1e6, paint: ['M305'], isl: 'all', renorm: 38, mirror: true, f(i, n, m, b) {
    const x = c(b)[0], A = [1.5, -1.24]
    if (m === 'llanta') return wheel(b, A, .37) ? W('pneu', b) : 'coque'; if (m === 'M305_rin') return W('jante', b); if (m === 'disk') return (b.hi[0] - b.lo[0]) > .27 ? W('disque', b) : W('etrier', b); if (m === 'bajo') return 'berceau:dessous'
    if (m === 'material' && wheel(b, A, .34)) return W('jante', b)
    if (/M305_(int|plast)/.test(m) && IN(b, .8, 2.05, .3, 1) && !oneSide(b, .55)) return 'jeter'
    if (IN(b, .8, 2.2, .5, 1.02) && !oneSide(b, .55) && (m === 'M305' || m === 'material') && b.hi[2] - b.lo[2] > 1) return 'capot'
    if (['M305', 'material'].includes(m) && IN(b, -2.3, -1.5, .6, 1.15) && b.hi[2] - b.lo[2] > 1) return 'coffre'
    if (['M305_luz', 'M305_luz2'].includes(m) || m === 'vidrios' && b.lo[0] > 1.7 && b.lo[1] > .5) return x > 0 ? 'optique:av' : 'optique:ar'
    if (m === 'material' && (b.lo[0] > 1.7 && b.lo[1] > .55 || b.hi[0] < -1.8 && b.lo[1] > .65)) return x > 0 ? 'optique:av' : 'optique:ar'
    if (IN(b, -.62, .9, .25, 1.36) && oneSide(b, .5)) return 'porte:' + S(c(b)[2])
    if (m === 'vidrios') return b.lo[0] > 1.7 ? 'optique:av' : b.hi[0] < -1.8 ? 'optique:ar' : 'parebrise'
    if (b.lo[0] > 1.7 && b.hi[1] < .62) return 'parechoc-av'; if (b.lo[0] > 1.7 && b.hi[1] < .8 && b.lo[1] > .45) return 'capot'
    if (m === 'M305_int' || m === 'M305_plast' || m === 'material') { if (IN(b, -1.3, 1.05, .2, 1.36) && Math.max(-b.lo[2], b.hi[2]) < .74) { if (IN(b, .2, .75, .6, 1.1) && b.hi[2] < 0 && b.lo[2] > -.62 && b.lo[2] < -.4) return 'volant'; return cabin(b) } }
    if (m === 'cromo' && b.hi[0] < -1.8 && b.hi[1] < .45) return 'silencieux'
    return 'coque' } },
  golf: { L: 4.284, max: 1e6, paint: ['Meshesuntitleduniqueid1500011Mtl'], isl: 'all', f(i, n, m, b) {
    const x = c(b)[0], A = [1.26, -1.37], k = m.slice(-10, -3).replace(/\D/g, '')
    if (i === 1) return wheel(b, A, .36) ? W('pneu', b) : 'coque'; if (i === 0) return W('disque', b); if (i === 3 || i === 16) return wheel(b, A, .3) ? W('jante', b) : 'coque'
    if (i === 2) return b.hi[0] - b.lo[0] < .2 && b.hi[1] - b.lo[1] > .15 ? W('etrier', b) : W('jante', b)
    if (i === 11 && wheel(b, A, .3)) return W('jante', b)
    if (i === 17 || i === 18) return x < -1.3 && b.lo[1] > .8 && b.hi[1] > 1 ? 'coffre' : 'optique:ar'
    if ([5, 13, 14].includes(i) || i === 10 && b.lo[0] > 1.5 && b.lo[1] > .54) { if (x > 1.4) return b.lo[1] > .52 && !(b.hi[1] < .5) ? 'optique:av' : 'parechoc-av'; if (x < -1.7) return 'optique:ar' }
    if (i === 4) { if (IN(b, .9, 2.1, .65, 1.02)) return 'capot'; if (oneSide(b, .5) && IN(b, .7, 1.9, .2, 1.03)) return 'aile:' + S(c(b)[2]); if (IN(b, -1.6, .3, 1.3)) return 'toit' }
    if (IN(b, -2.2, -1.5, .6, 1.42) || IN(b, -1.9, -1.4, 1.24, 1.4)) return 'coffre'
    if (oneSide(b, .5) && IN(b, -.46, 1.05, .25, 1.42)) return 'porte:' + S(c(b)[2]) + 'av'; if (oneSide(b, .5) && IN(b, -1.39, -.25, .25, 1.42)) return 'porte:' + S(c(b)[2]) + 'ar'
    if (i === 8) return 'parebrise'
    if (b.lo[0] > 1.3 && b.hi[1] < .77) return 'parechoc-av'; if (b.hi[0] < -1.55 && b.hi[1] < .82) return 'parechoc-ar'
    if ((i === 7 || i === 12 || i === 10) && IN(b, -1.9, 1.1, .25, 1.4)) { if (i === 12 && IN(b, .2, .7, .7, 1.12) && b.hi[2] < -.15) return 'volant'; return cabin(b) }
    return 'coque' } },
  mx5: { L: 3.915, max: 1e6, paint: ['M_CarPaintNormal_Max'], isl: [15, 16, 0, 9, 10], f(i, n, m, b) {
    const x = c(b)[0]
    if (/Tire_/.test(n)) return W('pneu', b); if (/WheelF/.test(n)) return (i === 120 || i === 123 || i === 128 || i === 131) ? W('etrier', b) : W('jante', b)
    if (/Mirror[LR] |MirrorBase|Door[LR]/.test(n) || [37, 38, 39, 40, 41, 42, 47, 48].includes(i)) return 'porte:' + S(c(b)[2]); if (/Hood/.test(n)) return 'capot'; if (/^.*Boot 6/.test(n)) return 'coffre'
    if (/HeadLight/.test(n)) return 'optique:av'; if (/TailLight/.test(n)) return 'optique:ar'; if (/BumperF 6/.test(n)) return 'parechoc-av'; if (/BumperR 6/.test(n)) return 'parechoc-ar'; if (/FenderF[LR]/.test(n)) return 'aile:' + S(c(b)[2]); if (/Roof 6/.test(n)) return 'toit'; if (/Exhausts/.test(n)) return 'silencieux'
    if (/Glass 6/.test(n) || i === 11) return 'parebrise'; if (i === 8) return b.hi[0] < 9 ? 'coque' : ''
    if (i === 15) return x > .9 ? 'cache-moteur:baie' : 'coque'; if (i === 16) return IN(b, -.85, .06, .2, 1.2) && b.hi[1] - b.lo[1] > .35 ? 'siege' : x > .1 ? 'tableau-de-bord' : 'tableau-de-bord:garni'; if (i === 17) return 'parebrise'; if (i === 18) return 'volant'; if (i === 19 || i === 20) return 'tableau-de-bord'
    return 'coque' } },
  yaris: { L: 3.995, max: 1e6, paint: [], isl: [0, 1, 2, 3, 21, 22, 5, 7], f(i, n, m, b) {
    const x = c(b)[0]
    if (i < 4) { const r = b.hi[1] - b.lo[1]; return r > .5 ? W('pneu', b) : W('jante', b) } if (i === 8) return 'cache-moteur:baie'; if (i === 11 || i === 12) return 'capot'; if (i >= 13 && i <= 16 || i === 6) return 'coffre'; if (i === 17 || i === 18) return 'parechoc-av'; if (i === 19 || i === 20) return 'parechoc-ar'
    if (i >= 24 && i <= 31) return 'porte:' + S(c(b)[2]); if (i === 32) return 'volant'; if (i === 10 || i === 33) return 'parebrise'; if (i === 23) return 'tableau-de-bord'
    if (i === 7) return x > 1.2 ? 'optique:av' : x < -1.2 ? 'optique:ar' : 'coque'; if (i === 21 || i === 22) return cabin(b); return 'coque' } },
  gt500: { L: 4.79, max: 130000, err: .002, paint: ['carpaint'], isl: [], drop: i => i === 33 || i === 68 || i === 87, f(i, n, m, b) {
    const q = n.split(' < ')[0]; if (/WheelBrake/.test(q)) return W('etrier', b); if (/Wheel\./.test(q)) return m === 'tire' ? W('pneu', b) : m === 'plate' ? W('disque', b) : W('jante', b)
    if (/Door|Mirror\.[LR]/.test(q)) return 'porte:' + S(c(b)[2]); if (/Hood/.test(q)) return 'capot'; if (/Trunk|Wing|Badge\.Rr/.test(q)) return 'coffre'; if (/Fender|Badge/.test(q)) return 'aile:' + S(c(b)[2]); if (/Bumper\.Ft/.test(q)) return 'parechoc-av'; if (/Bumper\.Rr/.test(q)) return 'parechoc-ar'; if (/Headlight/.test(q)) return 'optique:av'; if (/Taillight/.test(q)) return 'optique:ar'
    if (/Windshield|Backlight|SideGlass|Wipers/.test(q)) return 'parebrise'; if (/Seat/.test(q)) return 'siege'; if (/Steer_/.test(q)) return 'volant'; if (/Dash|Gauges|Screen|Shifter|Pedal|Stalk|Mirror\.Int/.test(q)) return 'tableau-de-bord'; if (/Sunvisor|Body_leather/.test(q)) return 'tableau-de-bord:garni'
    if (/Exhaust/.test(q)) return 'echappement:serie'; if (/Radiator/.test(q)) return 'radiateur:serie'; if (/Fueltank/.test(q)) return 'reservoir:serie'; if (/Body_/.test(q)) return 'coque'; return 'berceau:serie' } },
  a110: { L: 4.18, max: 1e6, paint: ['Bonnetrefblendtexblendbonnetpartsbonnetrefblendtexblendb1Mtl'], isl: [0, 2, 3, 4], f(i, n, m, b) {
    const x = c(b)[0]; if (i >= 5) return W('jante', b); if (i === 1) return x > 0 ? 'parechoc-av' : 'parechoc-ar'; if (i === 0) return b.lo[0] > 1.4 && b.hi[1] < .78 ? 'optique:av' : 'parebrise'
    if (i === 4) return x > 1.2 ? 'optique:av' : x < -1.2 ? 'optique:ar' : 'tableau-de-bord'
    if (i === 2 && oneSide(b, 0) && b.hi[1] > 1 && IN(b, -.6, 0)) return 'siege'; if (i === 2 && IN(b, 0, 1, .55, 1) && Math.max(-b.lo[2], b.hi[2]) < .62) return b.lo[2] > .1 && b.hi[2] < .55 && b.hi[1] - b.lo[1] > .25 ? 'volant' : 'tableau-de-bord'
    if (i === 2 && b.lo[0] > 1.4 && b.lo[1] > .44 && b.hi[1] < .8) return 'optique:av'; if (i === 2 && b.hi[0] < -1.6 && b.lo[1] > .6 && oneSide(b, .25)) return 'optique:ar'; return 'coque' } },
  p205: { L: 3.705, max: 170000, err: .003, split: ['uv_1', [8, 12, 70]], paint: [], isl: [], f(i, n, m, b) {
    const q = n.split(' < ')[1].replace('gti_02:', ''), x = c(b)[0], z = c(b)[2]
    if ((i === 47 || i === 48)) return 'coque:secours'; if (/^pneu/.test(q)) return W('pneu', b); if (/^(jante|cache_jante|lion[1-4])/.test(q)) return W('jante', b); if (/^disque/.test(q)) return W('disque', b); if (/^etrier/.test(q)) return W('etrier', b); if (/^amortisseur/.test(q)) return 'amortisseur:serie'; if (/^essieu/.test(q)) return 'moyeu:serie'
    if (/^capot/.test(q)) return 'capot'; if (/^(portiere|interieur_portiere|poignee|serure|vitre_av|retr|miroire|enretoise)/.test(q)) return 'porte:' + S(z)
    if (/^(polySurface|pare_brise_ar|calandre_ar|barre_calandre_ar|peugeot|fond|contour_serrure|serrure|texxte)/.test(q) || q === 'gti' && Math.abs(z) < .6) return 'coffre'
    if (/^(pare_choc_av|bouclier_avant|brouillard_av|calandre|lion$)/.test(q)) return 'parechoc-av'; if (/^(pare_choc_ar|bouclier_arriere|brouillard_ar)/.test(q)) return 'parechoc-ar'; if (/^phare_av/.test(q)) return 'optique:av'; if (/^phare_ar/.test(q)) return 'optique:ar'
    if (/^(siege|rail|fixation)/.test(q)) return 'siege'; if (/^(volant|support_volant)/.test(q)) return 'volant'; if (/^(tableau|console|pommeau|levier)/.test(q)) return 'tableau-de-bord'; if (/^(sol|interieur_arr)/.test(q)) return 'tableau-de-bord:garni'; if (/^(pare_brise_av|vitre_arr)/.test(q)) return 'parebrise'; if (/echap/.test(q)) return 'silencieux'; return 'coque' } },
}
const only = process.argv.slice(2); for (const k of only.length ? only : Object.keys(CAR)) {
  const C = CAR[k], d = await io.read(`work/${k}.glb`), sc = d.getRoot().listScenes()[0], N = sc.listChildren(), buf = d.getRoot().listBuffers()[0]
  let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const n of N) { const a = n.getMesh().listPrimitives()[0].getAttribute('POSITION'), l = a.getMin([]), h = a.getMax([]); for (let q = 0; q < 3; q++) { lo[q] = Math.min(lo[q], l[q]); hi[q] = Math.max(hi[q], h[q]) } }
  const s = C.L / (hi[0] - lo[0]), o = [(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2], G = new Map(); let doorSet = null
  const items = N.map((n, i) => { const p = n.getMesh().listPrimitives()[0], a = p.getAttribute('POSITION'), P = Float32Array.from(a.getArray(), (v, j) => (v - o[j % 3]) * s); return { i, n: n.getName(), p, P, ix: p.getIndices().getArray(), m: p.getMaterial()?.getName() ?? '' } })
  // miroir : dans la M3, une des deux portes est soudée à la caisse ; on la retrouve par symétrie
  const hash = (x, y, z) => `${Math.round(x * 250)},${Math.round(y * 250)},${Math.round(z * 250)}`
  const near = (set, x, y, z) => { const X = Math.round(x * 250), Y = Math.round(y * 250), Z = Math.round(z * 250); for (let a = -1; a < 2; a++) for (let b2 = -1; b2 < 2; b2++) for (let e = -1; e < 2; e++) if (set.has(`${X + a},${Y + b2},${Z + e}`)) return true; return false }
  const put = (key, it, tris) => { if (k === 'e46' && /M305_(int|plast)/.test(it.m) && /coque|tableau/.test(key)) { tris = tris.filter(t => { let x = 0, y = 0, z = 0; for (let j = 0; j < 3; j++) { const v = it.ix[t + j] * 3; x += it.P[v] / 3; y += it.P[v + 1] / 3; z += it.P[v + 2] / 3 } return !(x > 1 && x < 2.02 && Math.abs(z) < .72 && y > .55) }); if (!tris.length) return } let g = G.get(key); if (!g) G.set(key, g = []); g.push({ it, tris }) }
  const later = []
  for (const it of items) { if (C.drop?.(it.i)) continue
    const isl = C.isl === 'all' || C.isl === 'body' ? it.i < 31 || C.isl === 'all' : C.isl.includes(it.i)
    if (!isl) { const b = { lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9], t: [] }; for (let j = 0; j < it.ix.length; j++) for (let q = 0; q < 3; q++) { const v = it.P[it.ix[j] * 3 + q]; b.lo[q] = Math.min(b.lo[q], v); b.hi[q] = Math.max(b.hi[q], v) } for (let t = 0; t < it.ix.length; t += 3) b.t.push(t); put(C.f(it.i, it.n, it.m, b), it, b.t); continue }
    for (const b of comps(it.P, it.ix)) { const key = C.f(it.i, it.n, it.m, b); if (C.mirror && key === 'coque' && b.t.length > 2000 && (it.m === 'M305' || it.m === 'material')) later.push([it, b.t]); else put(key, it, b.t) } }
  if (C.mirror) { const set = {}; for (const key of ['porte:G']) for (const { it, tris } of G.get(key)) for (const t of tris) { const q = [0, 1, 2].map(j => it.ix[t + j] * 3), x = (it.P[q[0]] + it.P[q[1]] + it.P[q[2]]) / 3, y = (it.P[q[0] + 1] + it.P[q[1] + 1] + it.P[q[2] + 1]) / 3, z = (it.P[q[0] + 2] + it.P[q[1] + 2] + it.P[q[2] + 2]) / 3; (set[it.m] ??= new Set()).add(hash(x, y, -z)) }
    for (const [it, T] of later) { const A = [], B = []; for (const t of T) { const q = [0, 1, 2].map(j => it.ix[t + j] * 3), m3 = e => (it.P[q[0] + e] + it.P[q[1] + e] + it.P[q[2] + e]) / 3; if (it.m === 'material' && m3(0) > .82 && m3(0) < 2 && m3(1) > .55 && Math.abs(m3(2)) < .7) continue; (near(set[it.m] ?? new Set(), m3(0), m3(1), m3(2)) ? A : B).push(t) } console.log('  miroir', it.m, 'porte', A.length, 'caisse', B.length); if (A.length) put('porte:D', it, A); put('coque', it, B) } }
  if (C.renorm) for (const it of items) if (['M305', 'material'].includes(it.m)) { it.N = crease(it.P, it.ix, C.renorm); if (it.m === 'material') { const Q = it.P.slice(), done = new Uint8Array(Q.length / 3); for (let t = 0; t < it.ix.length; t++) { const v = it.ix[t]; if (!done[v]) { done[v] = 1; for (let r = 0; r < 3; r++) Q[v * 3 + r] += it.N[t * 3 + r] * .006 } } it.P = Q } }
  if (C.split) await splitPaint(d, G, C.split)
  // axe des roues
  const wx = { av: [], ar: [] }; for (const [key, l] of G) if (/^(pneu|jante):/.test(key)) { let a = 1e9, z = -1e9; for (const { it, tris } of l) for (const t of tris) for (let j = 0; j < 3; j++) { const v = it.P[it.ix[t + j] * 3]; a = Math.min(a, v); z = Math.max(z, v) } wx[key.slice(-2)].push((a + z) / 2) }
  const avg = l => l.reduce((a, b) => a + b, 0) / l.length, xf = avg(wx.av), xr = avg(wx.ar), off = (xf + xr) / 2
  N.forEach(n => sc.removeChild(n)); let tot = 0; const rep = []
  G.delete('jeter')
  for (const [key, l] of G) { const [id, suf = ''] = key.split(':'), node = d.createNode(key), mesh = d.createMesh(key), by = new Map(); let bl = [1e9, 1e9, 1e9], bh = [-1e9, -1e9, -1e9]
    for (const e of l) { const M = e.M ?? e.it.p.getMaterial(), kk = M?.getName() + '|' + e.it.p.listSemantics().filter(x => x !== 'TEXCOORD_2').sort().join(); by.has(kk) || by.set(kk, { M, l: [] }); by.get(kk).l.push(e) }
    for (const { M, l: es } of by.values()) { const texd = M && [M.getBaseColorTexture(), M.getNormalTexture(), M.getMetallicRoughnessTexture(), M.getEmissiveTexture(), M.getOcclusionTexture()].some(Boolean), sem = es[0].it.p.listSemantics().filter(x => (texd || !x.startsWith('TEX')) && ['POSITION', 'NORMAL', 'TEXCOORD_0', 'TEXCOORD_1'].includes(x)), A = Object.fromEntries(sem.map(x => [x, []])), I = []; let n0 = 0
      for (const { it, tris } of es) { const map = new Map(), src = sem.map(x => it.p.getAttribute(x)); for (const t of tris) for (let j = 0; j < 3; j++) { const v = it.ix[t + j], vk = it.N ? v + ':' + it.N.slice((t + j) * 3, (t + j) * 3 + 3).join() : v; let w = map.get(vk); if (w === undefined) { map.set(vk, w = n0++); sem.forEach((x, q) => { if (x === 'POSITION') for (let r = 0; r < 3; r++) { const u = Math.round((it.P[v * 3 + r] - (r ? 0 : off)) * 2e4) / 2e4; A[x].push(u); bl[r] = Math.min(bl[r], u); bh[r] = Math.max(bh[r], u) } else if (x === 'NORMAL' && it.N) A[x].push(it.N[(t + j) * 3], it.N[(t + j) * 3 + 1], it.N[(t + j) * 3 + 2]); else if (x === 'NORMAL') A[x].push(...src[q].getElement(v, []).map(u => Math.round(u * 40) / 40)); else A[x].push(...src[q].getElement(v, [])) }) } I.push(w) } }
      const p = d.createPrimitive().setMaterial(M).setIndices(d.createAccessor().setType('SCALAR').setArray(Uint32Array.from(I)).setBuffer(buf)); sem.forEach(x => p.setAttribute(x, d.createAccessor().setType(x.startsWith('TEX') ? 'VEC2' : 'VEC3').setArray(Float32Array.from(A[x])).setBuffer(buf))); mesh.addPrimitive(p); tot += I.length / 3 }
    node.setMesh(mesh).setExtras({ id, s: suf, b: [...bl, ...bh].map(x => +x.toFixed(3)) }); sc.addChild(node); rep.push(`${key}[${bl.map(x => Math.round(x * 100))}→${bh.map(x => Math.round(x * 100))}]`) }
  // matériaux : noms utiles à la scène
  if (k === 'golf') d.getRoot().listMaterials().filter(m => /1500051/.test(m.getName())).forEach(m => m.setBaseColorFactor([.012, .013, .014, 1]).setRoughnessFactor(.5))
  for (const m of d.getRoot().listMaterials()) { const n = m.getName(); if (C.paint.includes(n)) { m.setName('paint'); m.setMetallicFactor(.35).setRoughnessFactor(.38); let cc = m.getExtension('KHR_materials_clearcoat'); if (!cc) m.setExtension('KHR_materials_clearcoat', cc = d.createExtension(KHRMaterialsClearcoat).createClearcoat()); cc.setClearcoatFactor(1).setClearcoatRoughnessFactor(.04) }
    if (/transmission/.test(m.listExtensions().map(e => e.extensionName).join())) { m.setExtension('KHR_materials_transmission', null); m.setAlphaMode('BLEND') } if (m.getAlphaMode() === 'BLEND' && m.getAlpha() < .95 && !C.paint.includes(n)) m.setName('glass-' + n) }
  console.log(`\n## ${k} tris ${tot} échelle ${s.toFixed(4)} empattement ${(xf - xr).toFixed(3)} L×l×h ${[0, 1, 2].map(q => ((hi[q] - lo[q]) * s).toFixed(2))}\n   ${rep.join('  ')}`)
  await d.transform(prune(), dedup(), weld()); if (tot > C.max) lighten(d, C.max / tot, C.err ?? .0006)
  await d.transform(textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [1024, 1024], quality: 84 }), quantize({ quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 12 }), prune())
  d.getRoot().listExtensionsUsed().filter(e => /meshopt|draco/.test(e.extensionName)).forEach(e => e.dispose()); delete d.getRoot().getAsset().extras; await io.write(`out/${k}.glb`, d); let t2 = 0; d.getRoot().listMeshes().forEach(m => m.listPrimitives().forEach(p => t2 += p.getIndices().getCount() / 3)); const { statSync } = await import('fs'); console.log('   →', t2, 'tris', (statSync(`out/${k}.glb`).size / 1e6).toFixed(2), 'Mo')
}
