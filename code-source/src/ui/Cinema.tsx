import { useEffect, useRef, useState } from 'react'
import { CHAP, Cine, DUREE, REGIME } from '../three/cine'
import { openPreset } from './kit'
import { ORDRE } from '../three/v8'

const COUL: [string, string][] = [['Gris Nardo', '#5d6266'], ['Noir', '#0c0d0f'], ['Rouge', '#7a0d10'], ['Bleu', '#0d2c6e'], ['Vert', '#1c5a2c'], ['Blanc', '#d6d9d8']]
/** Son de V8 à vilebrequin en croix : huit explosions par cycle, un banc sur l'autre selon l'ordre d'allumage réel. */
class Son {
  c = new AudioContext(); src: AudioBufferSourceNode; f: BiquadFilterNode; g: GainNode; t: OscillatorNode; tg: GainNode
  constructor() {
    const c = this.c, sr = c.sampleRate, N = 10, cyc = Math.round(sr * .08), b = c.createBuffer(2, cyc * N, sr), L = cyc * N
    for (let n = 0; n < N; n++) ORDRE.forEach((cy, i) => { const k = cy > 4 ? 1 : 0, s0 = Math.round((n + i / 8) * cyc), A = .8 + Math.random() * .35, fq = 88 + Math.random() * 10; for (let j = 0; j < sr * .05; j++) { const x = j / sr, y = A * (Math.sin(6.283 * fq * x) * Math.exp(-x * 75) + .45 * Math.sin(6.283 * fq * 2.7 * x + 1) * Math.exp(-x * 120) + (Math.random() - .5) * .55 * Math.exp(-x * 210)), p = (s0 + j) % L; b.getChannelData(k)[p] += y; b.getChannelData(1 - k)[p] += y * .42 } })
    this.src = c.createBufferSource(); this.src.buffer = b; this.src.loop = true; this.f = c.createBiquadFilter(); this.f.type = 'lowpass'; this.g = c.createGain(); this.g.gain.value = 0; const w = c.createWaveShaper(), q = new Float32Array(512); for (let i = 0; i < 512; i++) q[i] = Math.tanh((i / 256 - 1) * 2.2); w.curve = q
    const cp = c.createDynamicsCompressor(); this.src.connect(w).connect(this.f).connect(this.g).connect(cp).connect(c.destination); this.t = c.createOscillator(); this.tg = c.createGain(); this.tg.gain.value = 0; this.t.connect(this.tg).connect(cp); this.src.start(); this.t.start()
  }
  regle(rpm: number, on: boolean, turbo: number) { const n = this.c.currentTime, r = Math.max(60, rpm); this.src.playbackRate.setTargetAtTime(r / 1500, n, .04); this.f.frequency.setTargetAtTime(260 + r * .55, n, .06); this.g.gain.setTargetAtTime(on && rpm > 5 ? .26 + .3 * Math.min(1, r / 6000) : 0, n, .05); this.t.frequency.setTargetAtTime(2200 + r * 1.1, n, .15); this.tg.gain.setTargetAtTime(on ? turbo * .012 : 0, n, .12) }
  fin() { this.c.close() }
}
const regime = (t: number) => { const k = REGIME; for (let i = 1; i < k.length; i++) if (t < k[i][0]) { const u = (t - k[i - 1][0]) / (k[i][0] - k[i - 1][0]); return k[i - 1][1] + (k[i][1] - k[i - 1][1]) * u } return 0 }

export function Cinema() {
  const host = useRef<HTMLDivElement>(null), C = useRef<Cine | null>(null), S = useRef<Son | null>(null), [pc, setPc] = useState(0), [err, setErr] = useState(''), [t, setT] = useState(0), [joue, setJoue] = useState(false), [libre, setLibre] = useState(false), [son, setSon] = useState(false), [col, setCol] = useState(0), [fini, setFini] = useState(false)
  useEffect(() => {
    let c: Cine; try { c = new Cine(host.current!) } catch { setErr('Votre navigateur ne peut pas afficher la 3D.'); return } C.current = c; let l = 0; c.onT = x => { if (Math.abs(x - l) > .12 || x < l) { l = x; setT(x) } }
    c.charge(k => setPc(Math.round(k * 100))).then(() => { if (C.current !== c) return; setFini(true); c.start(); const calme = matchMedia('(prefers-reduced-motion: reduce)').matches; if (calme) { c.t = 8.5; setT(8.5) } else { c.joue = true; setJoue(true) } }).catch(e => { console.error(e); setErr('Le chargement a échoué. Vérifiez votre connexion, puis rechargez la page.') })
    const iv = setInterval(() => { const s = S.current; if (s) s.regle(regime(c.t), c.joue || c.libre, c.t > 44.5 && c.t < 50.4 ? 1 : c.t > 9.5 && c.t < 11 ? .5 : .08) }, 60)
    return () => { clearInterval(iv); C.current = null; S.current?.fin(); S.current = null; c.stop() }
  }, [])
  const va = (x: number) => { const c = C.current; if (!c) return; c.t = x; setT(x) }, lire = (b: boolean) => { const c = C.current; if (!c) return; if (b && c.libre) { c.setLibre(false); setLibre(false) } c.joue = b; setJoue(b) }
  const li = () => { const c = C.current; if (!c) return; const b = !c.libre; c.setLibre(b); setLibre(b); setJoue(false) }
  const so = () => { if (!S.current) { try { S.current = new Son() } catch { return } } const n = !son; n ? S.current.c.resume() : S.current.c.suspend(); setSon(n) }
  const i = Math.max(0, CHAP.filter(c => t >= c.t).length - 1), ch = CHAP[i], v = Math.min(1, (t - ch.t) / .7, ((CHAP[i + 1]?.t ?? DUREE + 1) - t) / .5)
  return <div className="cine"><div ref={host} className="cv" />
    {!fini && <div className="att" role="status">{err || <><b>{pc} %</b><span>Préparation du moteur, environ 7 Mo</span></>}</div>}
    {fini && !libre && ch.h && <div className="leg" style={{ opacity: Math.max(0, v), transform: `translateY(${(1 - Math.max(0, v)) * 10}px)` }}><h1>{ch.h}</h1>{ch.p && <p>{ch.p}</p>}</div>}
    {fini && libre && <div className="leg"><p>Faites glisser pour tourner, pincez pour zoomer.</p></div>}
    {fini && <div className="cmd"><div className="chs" role="group" aria-label="Chapitres">{CHAP.map((c, k) => <button key={c.n} aria-pressed={k === i} onClick={() => va(c.t + .05)}>{c.n}</button>)}</div>
      <div className="ln"><button className="pl" onClick={() => lire(!joue)} aria-label={joue ? 'Pause' : 'Lecture'}><svg width="18" height="18" viewBox="0 0 18 18" fill="currentColor">{joue ? <path d="M4 2h3.500v14H4zM10.500 2H14v14h-3.500z" /> : <path d="M4 2l12 7-12 7z" />}</svg></button><input type="range" min="0" max={DUREE} step=".05" value={t} aria-label="Position dans la séquence" onChange={e => va(+e.target.value)} /><button onClick={so} aria-pressed={son}>{son ? 'Couper le son' : 'Son'}</button><button onClick={li} aria-pressed={libre}>{libre ? 'Reprendre' : 'Tourner autour'}</button></div>
      <div className="ln"><span className="cs" role="group" aria-label="Couleur de la voiture">{COUL.map(([n, c], k) => <button key={n} aria-label={n} title={n} aria-pressed={k === col} style={{ backgroundColor: c }} onClick={() => { setCol(k); C.current?.paint.forEach(m => { m.color.set(c); m.metalness = k === 5 || k === 0 ? .4 : .6 }) }} />)}</span><button style={{ marginLeft: 'auto' }} onClick={() => openPreset({ s: 'vrai', vrai: 'v8' })}>Démonter ce moteur</button></div></div>}
  </div>
}
