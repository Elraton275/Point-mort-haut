import { useEffect, useRef, useState, type ReactNode } from 'react'
import { getStage } from '../three/stage'
import type { Vehicle } from '../data/types'
import { silhouette } from '../three/body'
import type { Preset } from '../data/academy'
import type { Part } from '../three/util'
import { partName } from '../data/parts'

export const fr = (n: number, d = 0) => n.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d })
export const NC = 'Donnée non vérifiée'
export const go = (h: string) => { location.hash = h }
let pending: Preset | null = null
export const openPreset = (p: Preset) => { pending = p; location.hash === '#explorer' ? dispatchEvent(new HashChangeEvent('hashchange')) : go('explorer') }
export const takePreset = () => { const p = pending; pending = null; return p }

export const Ico = ({ d }: { d: string }) => <svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>
export function Brand() { const t = Array.from({ length: 25 }, (_, i) => { const a = Math.PI + i / 24 * Math.PI, r = i === 12 ? 5 : i % 6 ? 11 : 9; return `M${16 + Math.cos(a) * 14} ${20 + Math.sin(a) * 14}L${16 + Math.cos(a) * r} ${20 + Math.sin(a) * r}` }); return <svg viewBox="0 0 32 26" aria-hidden="true"><path d={t.filter((_, i) => i !== 12).join('')} stroke="#a3aea8" strokeWidth="1.3" /><path d={t[12]} stroke="#e8d44d" strokeWidth="3" /><path d="M2 23h28" stroke="#edf0ea" strokeWidth="1.6" /></svg> }

export function Silhouette({ v, color }: { v: Vehicle; color?: string }) {
  const s = silhouette(v), W = 480
  return <svg viewBox={`${-(W - s.w) / 2} 0 ${W} 152`} role="img" aria-label={`Profil à l’échelle, ${v.make} ${v.variant}`}>
    <ellipse cx={s.w / 2} cy="149" rx={s.w * .48} ry="4" fill="#0c100f" opacity=".8" /><path d={s.body} fill={color ?? v.shape.paint} /><path d={s.body} fill="url(#sh)" /><path d={s.glass} fill="#0e1413" />
    {s.wheels.map(([x, y, r], i) => <g key={i}><circle cx={x} cy={y} r={r + 3.4} fill="#0c0f0e" /><circle cx={x} cy={y} r={r - .5} fill="#1c2020" /><circle cx={x} cy={y} r={r * .68} fill="#8d9593" /><circle cx={x} cy={y} r={r * .58} fill="#4b5351" />{[0, 1, 2, 3, 4].map(k => <path key={k} d={`M${x} ${y}L${x + Math.cos(k * 1.2566 - 1.57) * r * .62} ${y + Math.sin(k * 1.2566 - 1.57) * r * .62}`} stroke="#a9b0ae" strokeWidth="5" />)}</g>)}
    <defs><linearGradient id="sh" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff" stopOpacity=".28" /><stop offset=".38" stopColor="#fff" stopOpacity="0" /><stop offset="1" stopColor="#000" stopOpacity=".5" /></linearGradient></defs></svg>
}

export function Photo({ v, big }: { v: Vehicle; big?: boolean }) { const [ko, setKo] = useState(false); return ko ? <Silhouette v={v} /> : <img src={`cars/${v.id}.webp`} width={960} height={540} loading={big ? 'eager' : 'lazy'} alt={`${v.make} ${v.variant}`} onError={() => setKo(true)} style={{ display: 'block', width: '100%', height: 'auto' }} /> }

/** Hôte de la scène 3D unique */
export function Canvas({ children, tip = true }: { children?: ReactNode; tip?: boolean }) {
  const ref = useRef<HTMLDivElement>(null), [h, setH] = useState<{ n: string; x: number; y: number } | null>(null), st = getStage()
  useEffect(() => { const el = ref.current!; st.attach(el); st.onHover = (p, x, y) => setH(p && tip ? { n: label(p), x, y } : null); return () => { st.onHover = () => {}; st.onFrame = null; st.detach(el) } }, [])
  return <div className="stagebox"><div className="cv" ref={ref} />{st.failed && <div className="load"><p style={{ maxWidth: 320, textAlign: 'center' }}>La 3D n’est pas disponible sur cet appareil (WebGL désactivé). Les fiches, les cours et les calculs restent utilisables.</p></div>}{children}{h && <div className="tip" style={{ left: Math.min(h.x, innerWidth - 230), top: h.y }}>{h.n}</div>}</div>
}
export const label = (p: Part) => p.userData.part.n ?? partName(p.userData.part.id)

export function Slider({ id, l, v, min = 0, max = 1, step = .01, on, out }: { id: string; l: string; v: number; min?: number; max?: number; step?: number; on: (n: number) => void; out?: string }) { return <label className="sl" htmlFor={id}><span>{l}</span><input id={id} type="range" min={min} max={max} step={step} value={v} onChange={e => on(+e.target.value)} />{out !== undefined && <output>{out}</output>}</label> }
export const Chips = <T extends string | number>({ list, v, on, t, label }: { list: [T, string][]; v: T | null; on: (x: T) => void; t?: boolean; label: string }) => <div className="chips" role="group" aria-label={label}>{list.map(([k, n]) => <button key={k} className={'chip' + (t ? ' t' : '')} aria-pressed={v === k} onClick={() => on(k)}>{n}</button>)}</div>
