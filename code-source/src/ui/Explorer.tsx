import { useEffect, useMemo, useReducer, useRef, useState } from 'react'
import { getStage } from '../three/stage'
import { buildEngine } from '../three/engine'
import { turboAssembly } from '../three/turbo'
import { brake, differential, gearboxManual, planetary, suspension } from '../three/organs'
import { realistic } from '../three/realistic'
import { loadCar } from '../three/real'
import { REAL } from '../data/real'
import { VRAIS, vrai } from '../three/vrai'
import { DecorChips, PhotoPiece } from './Wiki'
import type { Assembly, Part } from '../three/util'
import { engineOf, vehicle } from '../data/vehicles'
import type { Vehicle } from '../data/types'
import { PART, partName, type Cat } from '../data/parts'
import type { Subject } from '../data/academy'
import { useStore } from '../store'
import { Canvas, Chips, Slider, fr, label, takePreset } from './kit'

const SUBJ: [Subject, string][] = [['car', 'Véhicule'], ['reel', 'Votre fichier'], ['moteur', 'Moteur'], ['vrai', 'Moteurs réalistes'], ['turbo', 'Turbo'], ['boite', 'Boîte'], ['differentiel', 'Différentiel'], ['frein', 'Freinage'], ['suspension', 'Suspension']]
const DEEP: Record<string, Subject> = { turbo: 'turbo', 'roue-turbine': 'turbo', 'roue-compresseur': 'turbo', palier: 'turbo', wastegate: 'turbo', boite: 'boite', differentiel: 'differentiel', disque: 'frein', etrier: 'frein', plaquettes: 'frein', amortisseur: 'suspension', ressort: 'suspension', triangle: 'suspension', piston: 'moteur', bielle: 'moteur', vilebrequin: 'moteur', culasse: 'moteur', bloc: 'moteur', 'cache-moteur': 'moteur', 'couvre-culasse': 'moteur', 'collecteur-admission': 'moteur', soupape: 'moteur' }
export const make = (s: Subject, v: Vehicle, auto: boolean): Assembly => s === 'moteur' ? buildEngine(engineOf(v), v.gearKind) : s === 'turbo' ? turboAssembly() : s === 'boite' ? (auto ? planetary() : gearboxManual(v.gearKind === 'manual' ? v.gears : 6, v.ratios)) : s === 'differentiel' ? differential() : s === 'frein' ? brake() : suspension()
const INTRO: Record<Subject, string> = {
  car: 'Gabarit simplifié aux cotes réelles : le modèle détaillé n’a pas pu être chargé.',
  vrai: '',
  reel: 'Votre fichier, affiché dans cette page uniquement. Les pièces sont reconnues d’après leur nom, la taille est ramenée à celle du véhicule actif.',
  moteur: 'Architecture, alésage, course, soupapes et ordre d’allumage sont ceux du moteur réel. Les formes extérieures sont simplifiées.',
  turbo: 'Turbocompresseur à paliers lisses, modèle pédagogique commun à tous les véhicules suralimentés.', boite: 'Modèle pédagogique. Les rapports sont réels quand la fiche du véhicule les fournit.', differentiel: 'Différentiel libre à satellites coniques, modèle pédagogique.', frein: 'Étrier flottant et disque ventilé, modèle pédagogique.', suspension: 'Jambe McPherson, modèle pédagogique. La route et la caisse sont simulées.' }

export function Explorer() {
  const st = getStage(), pre = useRef(useMemo(takePreset, [])), cur = useStore(s => s.cur), v = vehicle(cur), e = engineOf(v), [, bump] = useReducer((x: number) => x + 1, 0)
  const [subj, setSubj] = useState<Subject>(pre.current?.s ?? 'car'), [auto, setAuto] = useState(pre.current?.auto ?? v.gearKind === 'auto'), [sel, setSel] = useState<Part | null>(null), [busy, setBusy] = useState(true), [mode, setMode] = useState('ext'), [asm, setAsm] = useState<Assembly | null>(null), [pct, setPct] = useState(0), [err, setErr] = useState(''), [isReal, setReal] = useState(true), [vk, setVk] = useState(pre.current?.vrai ?? 'i4'), file = useRef<{ n: string; b: ArrayBuffer } | null>(null), job = useRef(0)
  const panel = useRef<HTMLDivElement>(null)
  useEffect(() => { const f = () => { const p = takePreset(); if (p) { pre.current = p; p.auto !== undefined && setAuto(p.auto); p.vrai && setVk(p.vrai); setSubj(p.s); if (p.s === subj) build(p.s) } }; addEventListener('hashchange', f); return () => removeEventListener('hashchange', f) })
  const applyMode = (m: string) => {
    setMode(m); st.isolated = null; st.ghost = m === 'xray'; st.skinOff = m === 'meca'; st.explodeT = m === 'eclate' ? 1 : 0; st.stepT = 0; st.setCut(m === 'coupe' ? 0 : null, 'z'); st.applyAll(); st.select(null, false); if (m === 'coupe' && subj === 'car') st.ghost = false
    st.view(m === 'int' ? 'int' : m === 'dessous' ? 'dessous' : 'hero'); bump()
  }
  const build = (s: Subject) => {
    setBusy(true); setSel(null)
    const id = ++job.current; setErr(''); setPct(0)
    setTimeout(async () => {
      if (st.failed) { setBusy(false); return }
      let a: Assembly; try { a = s === 'reel' && file.current ? await realistic(file.current.b.slice(0), 'import', v.L / 1000) : s === 'car' || s === 'reel' ? await loadCar(v, undefined, setPct).then(r => { setReal(r.real); return r.car }) : s === 'vrai' ? await vrai(vk, setPct) : make(s, v, auto) } catch { if (id === job.current) { setBusy(false); setErr('Ce modèle n’a pas pu être ouvert. Il faut un fichier .glb non compressé.'); file.current = null } return }
      if (id !== job.current) return; st.rpm = s === 'frein' || s === 'suspension' ? 60 : s === 'moteur' || s === 'vrai' ? 16 : 26; st.autoRotate = false; st.pick = true; st.load(a); setAsm(a); st.onSelect = p => setSel(p)
      if (s === 'boite' && !auto) { st.ghost = true; st.params.gear = 1 } if (s === 'suspension') st.params = { damp: .3, amp: 1, spring: 1 }
      let m = s === 'boite' && !auto ? 'xray' : 'ext'; const p = pre.current; pre.current = null
      if (p) { if (p.rpm) st.rpm = p.rpm; if (p.ghost) { st.ghost = true; m = 'xray' } if (p.mode === 'meca') { st.skinOff = true; m = 'meca' } p.flow?.forEach(f => st.flowsOn[f] = true); if (p.step) st.step = st.stepT = p.step; if (p.explode) { st.explodeT = p.explode; m = 'eclate' } if (p.sel) { const q = st.find(p.sel); q && st.select(q) } }
      setMode(m); st.applyAll(); st.setCut(null); st.poke(); setBusy(false)
    }, 30)
  }
  useEffect(() => { if (subj === 'turbo' && !e.turbos && !pre.current) { setSubj('moteur'); return } build(subj) }, [subj, subj === 'vrai' ? vk : cur, auto])
  useEffect(() => () => { job.current++ }, [])
  useEffect(() => { panel.current && (panel.current.scrollTop = 0); sel && document.querySelector('main')?.scrollTo(0, 0) }, [sel])
  const real = subj === 'reel', rm = REAL[v.id], car = subj === 'car' || real, modes: [string, string][] = car ? [['ext', 'Extérieur'], ...(subj === 'car' && isReal && REAL[v.id]?.sansHabitacle ? [] : [['int', 'Intérieur'] as [string, string]]), ['meca', 'Mécanique'], ['xray', 'Transparence'], ['coupe', 'Coupe'], ['eclate', 'Éclatée'], ['dessous', 'Dessous']] : [['ext', 'Normale'], ['xray', 'Transparence'], ['coupe', 'Coupe'], ['eclate', 'Éclatée'], ['dessous', 'Dessous']]
  const avail = SUBJ.filter(([k]) => k === 'turbo' ? e.turbos : k === 'reel' ? file.current : true), step = Math.round(st.stepT), kinds = asm ? [...new Set(asm.flows.map(f => f.kind))] : []
  const steps = useMemo(() => asm ? asm.steps.map((s, i) => ({ ...s, i })).filter(s => s.i === 0 || asm.parts.some(p => p.userData.part.step === s.i) || s.i === asm.steps.length - 1) : [], [asm]); const si = Math.max(0, steps.findIndex(s => s.i >= step))
  const toStep = (i: number) => { const s = steps[i]; if (!s) return; st.explodeT = 0; st.setCut(null); if (mode !== 'xray') setMode('ext'); st.skinOff = false; st.isolated = null; st.stepT = s.i; st.select(null, false); st.applyAll(); bump() }
  return <div className="work">
    <Canvas>
      {busy && !st.failed && <div className="load">{pct > 0 && pct < 1 ? `Chargement du modèle, ${Math.round(pct * 100)} %` : 'Assemblage du modèle…'}</div>}{err && <div className="load"><p style={{ maxWidth: 300, textAlign: 'center' }}>{err}</p></div>}
      <div className="ov top"><Chips label="Organe observé" list={avail} v={subj} on={s => setSubj(s)} />
        {sel && <div className="tag"><b>{label(sel)}</b><button onClick={() => { st.isolate(st.isolated ? null : sel); bump() }}>{st.isolated ? 'Remettre en place' : 'Isoler'}</button><button onClick={() => { st.isolated && st.isolate(null); st.hide(sel); bump() }}>Retirer</button><button aria-label="Fermer la sélection" onClick={() => { st.isolated && st.isolate(null); st.select(null, false) }}>Fermer</button></div>}
        {!sel && st.hidden.size > 0 && <div className="tag"><b>{st.hidden.size} pièce{st.hidden.size > 1 ? 's' : ''} retirée{st.hidden.size > 1 ? 's' : ''}</b><button onClick={() => { st.hidden.clear(); st.applyAll(); bump() }}>Tout remettre</button></div>}
      </div>
      <div className="ov bot">
        {mode === 'coupe' && <Slider id="cut" l="Plan de coupe" v={st.cut ?? 0} min={-1} max={1} on={n => { st.setCut(n); bump() }} />}
        {mode === 'eclate' && <Slider id="exp" l="Écartement" v={st.explodeT} max={1.4} on={n => { st.explodeT = n; st.wake(); bump() }} />}
        <Chips label="Mode de vue" list={modes} v={mode} on={applyMode} />
      </div>
    </Canvas>
    <aside className="panel" ref={panel}>
      {sel ? <Fiche p={sel} asm={asm} go={id => { const q = st.asm?.parts.find(x => x.userData.part.id === id && x.visible) ?? st.find(id); if (q) { st.isolated && st.isolate(null); st.hidden.delete(q); st.applyAll(); st.select(q) } }} deep={(() => { const d = DEEP[sel.userData.part.id]; return d && d !== subj && (d !== 'turbo' || e.turbos) ? { n: SUBJ.find(x => x[0] === d)![1], f: () => setSubj(d) } : null })()} /> : <>
        <div className="pad"><h2>{real && file.current ? file.current.n : car ? `${v.make} ${v.variant}` : subj === 'vrai' ? VRAIS.find(x => x.k === vk)!.n : subj === 'moteur' ? `${e.code}` : SUBJ.find(x => x[0] === subj)![1]}</h2><p className="dim sm" style={{ marginTop: 6 }}>{subj === 'car' && isReal ? rm.note : subj === 'vrai' ? VRAIS.find(x => x.k === vk)!.note : INTRO[subj]}</p>{subj === 'vrai' && <><div style={{ marginTop: 14 }}><Chips label="Organe réel" t list={VRAIS.map(x => [x.k, x.n] as [string, string])} v={vk} on={setVk} /></div><p className="dim sm" style={{ marginTop: 10 }}>Modèle 3D : <a href={VRAIS.find(x => x.k === vk)!.url} target="_blank" rel="noreferrer">{VRAIS.find(x => x.k === vk)!.credit}</a></p></>}{subj === 'moteur' && <button className="btn s" style={{ marginTop: 12 }} onClick={() => { setVk('i4'); setSubj('vrai') }}>Voir un moteur réaliste en 211 pièces</button>}{subj === 'car' && isReal && !busy && asm && !asm.parts.some(p => p.userData.part.hinge) && <p className="sm" style={{ marginTop: 8 }}>Utilisez Mécanique, Transparence ou Éclatée pour voir l’intérieur.</p>}</div>
        {car && asm?.parts.some(p => p.userData.part.hinge) && <div className="sec"><h3>Ouvrir</h3><div className="row" style={{ marginTop: 10 }}>{([['porte', 'Portes'], ['capot', real || v.mount.startsWith('front') ? 'Capot' : 'Capot moteur'], ['coffre', v.mount.startsWith('front') ? 'Coffre' : 'Coffre avant']] as const).filter(([k]) => asm.parts.some(p => p.userData.part.hinge?.kind === k)).map(([k, n]) => <button key={k} className="chip t" style={{ border: '1px solid var(--line)' }} aria-pressed={!!st.openT[k]} onClick={() => { st.openT[k] = st.openT[k] ? 0 : 1; st.wake(); bump() }}>{n}</button>)}</div></div>}
        <Motion subj={subj} auto={auto} setAuto={setAuto} kinds={kinds} asm={asm} v={v} key={subj + cur + auto} ghosted={() => { setMode('xray'); st.setCut(null); st.skinOff = false }} />
        {steps.length > 0 && <div className="sec"><h3>Démontage guidé</h3><p style={{ marginTop: 10, fontWeight: 580 }}>{steps[si]?.t}</p><p className="sm" style={{ color: '#c9d1cb', margin: '4px 0 12px', minHeight: 62 }}>{steps[si]?.d}</p><div className="stepper"><button aria-label="Étape précédente" disabled={si === 0} onClick={() => toStep(si - 1)}>‹</button><div><div className="prog"><i style={{ width: `${si / (steps.length - 1) * 100}%` }} /></div><p className="sm dim num" style={{ marginTop: 6 }}>{si} sur {steps.length - 1}</p></div><button aria-label="Étape suivante" disabled={si === steps.length - 1} onClick={() => toStep(si + 1)}>›</button><button style={{ width: 'auto', padding: '0 12px', fontSize: 14 }} onClick={() => { st.restore(); applyMode('ext') }}>Remonter</button></div></div>}
        {asm && <div className="sec"><h3>Toutes les pièces</h3><PartList asm={asm} on={id => { const q = st.asm!.parts.find(p => p.userData.part.id === id)!; st.hidden.delete(q); if (st.stepT) st.stepT = 0; if (car && !q.userData.part.skin && mode !== 'xray' && mode !== 'eclate') { st.ghost = true; setMode('xray'); st.skinOff = false } st.setCut(null); st.applyAll(); st.select(q) }} /></div>}
        <div className="sec"><h3>Décor</h3><div style={{ marginTop: 10 }}><DecorChips /></div></div>
        {car && <div className="sec"><h3>Ce modèle 3D</h3>{subj === 'car' && isReal && <p className="dim sm" style={{ marginTop: 8 }}>« <a href={rm.page} target="_blank" rel="noreferrer">{rm.titre}</a> » par {rm.auteur}, licence <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">{rm.licence}</a>, modifié : pièces séparées et nommées, allégé, remis aux cotes. Mécanique ajoutée par ce site.</p>}<div className="row" style={{ marginTop: 12 }}><label className="btn s" style={{ position: 'relative', overflow: 'hidden' }}>Ouvrir mon modèle GLB<input id="glb" type="file" accept=".glb,model/gltf-binary" style={{ position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer' }} onChange={async x => { const f = x.target.files?.[0]; x.target.value = ''; if (f) { file.current = { n: f.name.replace(/\.glb$/i, ''), b: await f.arrayBuffer() }; real ? build('reel') : setSubj('reel') } }} /></label>{real && <button className="btn s ghost" onClick={() => { file.current = null; setSubj('car') }}>Revenir à la {v.make}</button>}</div></div>}
        <div className="sec dim sm">Glissez pour tourner, pincez ou molette pour zoomer, deux doigts ou clic droit pour déplacer. Touchez une pièce pour ouvrir sa fiche.</div></>}
    </aside>
  </div>
}

function PartList({ asm, on }: { asm: Assembly; on: (id: string) => void }) {
  const g = useMemo(() => { const m = new Map<Cat, string[]>(); asm.parts.forEach(p => { const i = PART[p.userData.part.id]; if (!i) return; const l = m.get(i.cat) ?? []; l.includes(i.id) || l.push(i.id); m.set(i.cat, l) }); return [...m] }, [asm])
  return <div className="plist" style={{ marginTop: 4 }}>{g.map(([c, l]) => <div key={c}><h3>{c}</h3>{l.map(id => <button key={id} onClick={() => on(id)}>{PART[id].nom}</button>)}</div>)}</div>
}

export function Fiche({ p, asm, go, deep }: { p: Part; asm: Assembly | null; go: (id: string) => void; deep: { n: string; f: () => void } | null }) {
  const { niv, setNiv, seen, set } = useStore(), id = p.userData.part.id, i = PART[id]
  useEffect(() => { if (!seen.includes(id)) set({ seen: [...seen, id] }) }, [id])
  const inf = p.userData.part.info
  if (!i) return <div className="pad"><p className="dim sm">{inf?.r}</p><h2 style={{ marginTop: 2 }}>{p.userData.part.n ?? id}</h2>{inf && <><p style={{ marginTop: 10, fontSize: 17 }}>{inf.does}</p><dl className="fiche"><dt>Emplacement</dt><dd>{inf.where}</dd><dt>Quand elle lâche</dt><dd>{inf.fails}</dd></dl></>}</div>
  const has = new Set(asm?.parts.map(x => x.userData.part.id)), li = (l: string[]) => <ul>{l.map(x => <li key={x}>{x}</li>)}</ul>
  return <><div className="pad"><p className="dim sm">{i.cat}</p><h2 style={{ marginTop: 2 }}>{i.nom}</h2>{p.userData.part.n && p.userData.part.n !== i.nom && <p className="sm" style={{ marginTop: 3 }}>{p.userData.part.n}</p>}<p style={{ marginTop: 10, fontSize: 17 }}>{i.role}</p>{deep && <button className="btn s" style={{ marginTop: 14 }} onClick={deep.f}>Voir en action : {deep.n}</button>}</div>
    <PhotoPiece id={id} nom={i.nom} />{inf && <div className="pad" style={{ paddingTop: 0 }}><h3>Dans ce moteur</h3><p style={{ marginTop: 6 }}>{inf.where} {inf.fails}</p></div>}
    <div className="duo"><div><span className="dim sm">Durée de vie</span><b className="sm">{i.duree}</b></div><div><span className="dim sm">Coût indicatif</span><b className="sm">{i.cout}</b></div></div>
    <div className="pad"><Chips label="Niveau d’explication" list={[[0, 'Débutant'], [1, 'Intermédiaire'], [2, 'Expert']]} v={niv} on={n => setNiv(n as 0 | 1 | 2)} /><div style={{ marginTop: 12, minHeight: 72 }}>{i.niv.slice(0, niv + 1).slice(niv ? -2 : 0).map((t, k) => <p key={k} style={{ marginTop: k ? 10 : 0 }}>{t}</p>)}</div>
      <dl className="fiche"><dt>Travaille avec</dt><dd className="links">{i.inter.map(x => <button key={x} disabled={!has.has(x)} title={has.has(x) ? '' : 'Pas visible dans ce modèle'} onClick={() => go(x)}>{partName(x)}</button>)}</dd><dt>Emplacement</dt><dd>{i.place}</dd><dt>Composition</dt><dd>{i.compo}</dd><dt>Signes de défaillance</dt><dd>{li(i.sympt)}</dd><dt>Causes possibles</dt><dd>{li(i.causes)}</dd><dt>Entretien</dt><dd>{i.entretien}</dd></dl>
      <p className="dim sm" style={{ marginTop: 18 }}>Durées et coûts : ordres de grandeur pour la France, pièces et main-d’œuvre. Un devis fait foi.</p></div></>
}

const KN = { huile: 'Huile', eau: 'Liquide de refroidissement', air: 'Air admis', gaz: 'Gaz d’échappement' }
function Motion({ subj, auto, setAuto, kinds, asm, v, ghosted }: { ghosted: () => void; subj: Subject; auto: boolean; setAuto: (b: boolean) => void; kinds: string[]; asm: Assembly | null; v: Vehicle }) {
  const st = getStage(), [, bump] = useReducer((x: number) => x + 1, 0), out = useRef<HTMLDivElement>(null), e = engineOf(v), set = (k: string, n: number) => { st.params[k] = n; if (!st.playing) st.poke(); st.wake(); bump() }
  const g = asm as (Assembly & { ratios?: number[]; temp?: () => number; speed?: () => number; trace?: number[] }) | null
  useEffect(() => {
    st.onFrame = () => {
      const o = out.current; if (!o) return
      if (subj === 'moteur') { const d = ((st.theta * 180 / Math.PI) % 720 + 720) % 720; o.querySelectorAll<HTMLElement>('[data-f]').forEach(r => { const p = ((d - +r.dataset.f!) % 720 + 720) % 720, k = Math.floor(p / 180); (r.lastElementChild!.lastElementChild as HTMLElement).style.left = p / 7.2 + '%'; const t = r.children[1] as HTMLElement, n = ['Détente', 'Échapp.', 'Admission', 'Compress.'][k]; if (t.textContent !== n) t.textContent = n }) }
      if (subj === 'frein' && g?.temp) o.textContent = `Disque : ${fr(g.temp())} °C, vitesse ${fr(g.speed!() * 130)} km/h`
      if (subj === 'suspension' && g?.trace) o.querySelector('path')!.setAttribute('d', 'M' + g.trace.map((y, i) => `${i * 2} ${(46 - y * 520).toFixed(1)}`).join('L'))
    }; st.wake(); return () => { st.onFrame = null }
  }, [asm])
  const gear = Math.round(st.params.gear ?? 0), md = st.params.mode ?? 0, turn = st.params.turn ?? 0, speeds: [number, string][] = subj === 'frein' || subj === 'suspension' ? [[25, 'Ralenti'], [60, 'Normal']] : [[4, 'Très lent'], [16, 'Lent'], [45, 'Normal'], [120, 'Rapide']]
  if (subj === 'reel' || subj === 'vrai' && !asm?.update) return null
  if (subj === 'car') return kinds.length ? null : <div className="sec"><div className="row sp"><h3>Mécanique en mouvement</h3><button className="btn s" onClick={() => { st.playing = !st.playing; st.wake(); bump() }}>{st.playing ? 'Pause' : 'Lecture'}</button></div></div>
  return <div className="sec"><div className="row sp"><h3>Mouvement</h3><button className="btn s" onClick={() => { st.playing = !st.playing; st.wake(); bump() }}>{st.playing ? 'Pause' : 'Lecture'}</button></div>
    <div style={{ margin: '10px 0' }}><Chips label="Vitesse d’animation" list={speeds} v={st.rpm} on={n => { st.rpm = n; bump() }} /></div>
    {(subj === 'moteur' || subj === 'vrai') && <><Slider id="crank" l="Angle vilebrequin" v={Math.round(((st.theta * 180 / Math.PI) % 720 + 720) % 720)} max={720} step={1} on={n => { st.playing = false; st.theta = n * Math.PI / 180; st.poke(); bump() }} out={st.playing ? '' : `${Math.round(((st.theta * 180 / Math.PI) % 720 + 720) % 720)}°`} />
      {subj === 'moteur' && <><div ref={out} style={{ marginTop: 10, display: 'grid', gap: 5 }}>{e.order.map((c, i) => <div key={c} data-f={i * 720 / e.n} style={{ display: 'grid', gridTemplateColumns: '66px 78px 1fr', alignItems: 'center', fontSize: 13.5 }}><span>Cylindre {c}</span><span className="dim">–</span><span style={{ position: 'relative', height: 12, borderRadius: 2, overflow: 'hidden', background: 'linear-gradient(90deg,#c98a45 0 24.6%,#1b2120 0 25%,#7b716a 0 49.6%,#1b2120 0 50%,#4a84aa 0 74.6%,#1b2120 0 75%,#a9bcc4 0)' }}><i style={{ position: 'absolute', top: 0, bottom: 0, width: 3, marginLeft: -1.5, background: '#fff', boxShadow: '0 0 0 1.5px #131817' }} /></span></div>)}</div>
      <p className="dim sm" style={{ marginTop: 8 }}>Lignes dans l’ordre d’allumage {e.order.join('-')}, usuel pour cette architecture. Le mouvement est très ralenti : à 3 000 tr/min, un cycle dure 0,04 seconde.</p></>}</>}
    {kinds.length > 0 && <div className="row" style={{ marginTop: 12 }}>{kinds.map(k => <button key={k} className="chip t" style={{ border: '1px solid var(--line)' }} aria-pressed={!!st.flowsOn[k]} onClick={() => { st.flowsOn[k] = !st.flowsOn[k]; if (st.flowsOn[k] && subj !== 'frein') { ghosted(); st.ghost = true; st.explode = st.explodeT = 0; st.step = 0; st.stepT = 0; st.applyAll() } st.poke(); st.place(); bump() }}>{subj === 'frein' ? 'Liquide de frein' : KN[k as keyof typeof KN]}</button>)}</div>}
    {subj === 'boite' && <><Chips label="Type de boîte" list={[[0, 'Deux arbres'], [1, 'Épicycloïdale']]} v={auto ? 1 : 0} on={n => setAuto(!!n)} />
      {!auto && g?.ratios ? <><div style={{ margin: '8px 0' }}><Chips label="Rapport engagé" list={[[0, 'Point mort'], ...g.ratios.map((_, i) => [i + 1, `${i + 1}`] as [number, string])]} v={gear} on={n => set('gear', n)} /></div><p className="sm">{gear ? <>Rapport {fr(g.ratios[gear - 1], 2)}. Moteur à 3 000 tr/min : sortie à <b>{fr(3000 / g.ratios[gear - 1])} tr/min</b>, couple multiplié par {fr(g.ratios[gear - 1], 2)}.</> : 'Point mort : tous les pignons tournent, aucun n’est verrouillé sur l’arbre de sortie.'}</p><p className="dim sm" style={{ marginTop: 6 }}>{v.ratios ? `Rapports réels de la ${v.make} ${v.model}.` : 'Rapports pédagogiques : ceux de ce véhicule ne sont pas encore renseignés.'}{v.gearKind === 'dct' ? ' Sa boîte à double embrayage reprend ce principe avec deux arbres primaires.' : ''}</p></> : <><div style={{ margin: '8px 0' }}><Chips label="Élément bloqué" list={[[0, 'Réduction'], [1, 'Prise directe'], [2, 'Surmultipliée'], [3, 'Marche arrière']]} v={md} on={n => set('mode', n)} /></div><p className="sm">{['Couronne bloquée, planétaire moteur. Rapport 3,20 : le porte-satellites tourne lentement avec beaucoup de couple.', 'Deux éléments solidaires : tout tourne d’un bloc, rapport 1.', 'Planétaire bloqué : la couronne tourne plus vite que l’entrée, rapport 0,69.', 'Porte-satellites bloqué : la couronne tourne à l’envers, rapport −2,20.'][md]}</p></>}</>}
    {subj === 'differentiel' && <><Slider id="turn" l="Virage" v={turn} min={-1} on={n => set('turn', n)} out={turn ? (turn > 0 ? 'à gauche' : 'à droite') : 'tout droit'} /><div className="row sp" style={{ marginTop: 6 }}><p className="sm num">Gauche {fr(100 * (1 - (st.params.lock ? 0 : turn * .8)))} %, droite {fr(100 * (1 + (st.params.lock ? 0 : turn * .8)))} %</p><button className="chip t" style={{ border: '1px solid var(--line)' }} aria-pressed={!!st.params.lock} onClick={() => set('lock', st.params.lock ? 0 : 1)}>Verrouillé</button></div><p className="dim sm" style={{ marginTop: 6 }}>{st.params.lock ? 'Verrouillé : les deux roues tournent ensemble. Motricité maximale, mais un pneu ripe en virage.' : 'Écart de vitesse exagéré pour bien voir les satellites tourner.'}</p></>}
    {subj === 'frein' && <><Slider id="ped" l="Pédale" v={st.params.pedal ?? 0} on={n => set('pedal', n)} out={`${Math.round((st.params.pedal ?? 0) * 100)} %`} /><div ref={out} className="sm num" style={{ marginTop: 6, fontWeight: 560 }} /><p className="dim sm" style={{ marginTop: 6 }}>Échauffement accéléré et simplifié. Relâchez : le disque refroidit et reprend sa vitesse.</p></>}
    {subj === 'suspension' && <><Slider id="dmp" l="Amortissement" v={st.params.damp ?? .3} max={1.2} on={n => set('damp', n)} out={fr(st.params.damp ?? .3, 2)} /><Slider id="spr" l="Raideur" v={st.params.spring ?? 1} min={.4} max={2.5} on={n => set('spring', n)} out={`× ${fr(st.params.spring ?? 1, 1)}`} /><Slider id="amp" l="Bosses" v={st.params.amp ?? 1} max={1.6} on={n => set('amp', n)} out={`${fr(55 * (st.params.amp ?? 1))} mm`} /><div ref={out} style={{ marginTop: 8 }}><svg viewBox="0 0 320 60" width="100%" role="img" aria-label="Mouvement vertical de la caisse"><path d="M0 46H320" stroke="#46524e" fill="none" /><path fill="none" stroke="#e8d44d" strokeWidth="2" /></svg></div><p className="dim sm">Hauteur de caisse dans le temps. Une courbe qui rebondit : amortissement trop faible.</p></>}
  </div>
}
