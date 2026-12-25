import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import './styles.css'
import { VEHICLES, vehicle } from './data/vehicles'
import { connect, useStore } from './store'
import { Brand, Ico, Silhouette } from './ui/kit'
import { Explorer } from './ui/Explorer'
import { Catalogue, Garage, Home, Sources, VehiclePage, carTitle } from './ui/Pages'
import { Dyno, Workshop } from './ui/Workshop'
import { Biblio, PageAuto, PageMarque, Voir, Wiki } from './ui/Wiki'
import { Academy, Course, Faults } from './ui/Learn'

const Cinema = lazy(() => import('./ui/Cinema').then(m => ({ default: m.Cinema })))
const NAV: [string, string][] = [['wiki', 'Autowiki'], ['3d', 'Voitures 3D'], ['cinema', 'Cinéma'], ['explorer', 'Démonter'], ['atelier', 'Atelier'], ['banc', 'Banc'], ['pannes', 'Pannes'], ['academie', 'Académie'], ['garage', 'Garage'], ['sources', 'Sources']]
const TAB: [string, string, string][] = [['wiki', 'Wiki', 'M4 5.500c2.700-1 5.300-1 8 .5 2.700-1.500 5.300-1.500 8-.5V19c-2.700-1-5.300-1-8 .5-2.700-1.500-5.300-1.500-8-.5V5.500zM12 6v13.500'], ['3d', 'Voitures', 'M3 15v-3l2.500-1L8 7h7l3.500 4 2.500 1v3h-2M9 15h6M7 13a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM17 13a2 2 0 1 0 0 4 2 2 0 0 0 0-4z'], ['explorer', 'Démonter', 'M12 3l8 4.500v9L12 21l-8-4.500v-9L12 3zM4 7.500l8 4.500 8-4.500M12 12v9'], ['atelier', 'Atelier', 'M14.500 6a4 4 0 0 0-5 5L4 16.500 7.500 20 13 14.500a4 4 0 0 0 5-5L15.500 12 12 8.500 14.500 6z'], ['academie', 'Apprendre', 'M3 9l9-4 9 4-9 4-9-4zM7 11v5c2.500 2 7.500 2 10 0v-5M21 9v5']]
const GRP: Record<string, string> = { banc: 'atelier', cinema: '3d', pannes: 'academie', fiche: '3d', voir: '3d', catalogue: '3d', marque: 'wiki', auto: 'wiki', garage: '3d', cours: 'academie', sources: 'wiki' }
const read = () => location.hash.slice(1) || 'accueil'

function App() {
  const [h, setH] = useState(read), cur = useStore(s => s.cur), set = useStore(s => s.set), dlg = useRef<HTMLDialogElement>(null), main = useRef<HTMLElement>(null), k = h.split('-')[0], v = vehicle(cur)
  useEffect(() => { const f = () => { setH(read()); main.current?.scrollTo(0, 0) }; addEventListener('hashchange', f); connect(); return () => removeEventListener('hashchange', f) }, [])
  useEffect(() => { const n = NAV.find(x => x[0] === k)?.[1]; document.title = n ? `${n}, Point mort haut` : 'Point mort haut' }, [k])
  const id = h.slice(k.length + 1), page = k === 'wiki' ? <Wiki /> : k === 'marque' ? <PageMarque id={id} /> : k === 'auto' ? <PageAuto id={id} /> : k === '3d' ? <Biblio /> : k === 'cinema' ? <Suspense fallback={<div className="cine" />}><Cinema /></Suspense> : k === 'voir' ? <Voir id={id} /> : k === 'catalogue' ? <Catalogue /> : k === 'explorer' ? <Explorer /> : k === 'atelier' ? <Workshop /> : k === 'banc' ? <Dyno /> : k === 'pannes' ? <Faults key={cur} /> : k === 'academie' ? <Academy /> : k === 'cours' ? <Course id={id} /> : k === 'garage' ? <Garage /> : k === 'sources' ? <Sources /> : k === 'fiche' ? <VehiclePage id={id} /> : <Home />
  const fix = ['explorer', 'atelier', 'voir', 'cinema'].includes(k) || page.type === Home, on = GRP[k] ?? k
  return <div className="app"><header className="bar"><a className="brand" href="#accueil" style={{ textDecoration: 'none' }}><Brand />Point mort haut</a><nav aria-label="Principale">{NAV.map(([a, n]) => <a key={a} href={'#' + a} aria-current={a === k || (GRP[k] === a && !['garage', 'sources', 'cinema'].includes(k)) ? 'page' : undefined}>{n}</a>)}</nav><button className="carbtn" onClick={() => dlg.current?.showModal()} aria-label={`Véhicule actif : ${carTitle(v)}. Changer`}><span>{v.make} {v.variant}</span><svg width="12" height="8" viewBox="0 0 12 8" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="M1 1.500l5 5 5-5" /></svg></button></header>
    <main ref={main} className={fix ? 'fix' : ''}>{page}</main>
    <nav className="tabs" aria-label="Sections">{TAB.map(([a, n, d]) => <a key={a} href={'#' + a} aria-current={on === a ? 'page' : undefined}><Ico d={d} />{n}</a>)}</nav>
    <dialog ref={dlg} onClick={e => e.target === dlg.current && dlg.current?.close()} aria-label="Choisir un véhicule"><div className="row sp" style={{ padding: '16px 20px' }}><h2>Choisir une voiture</h2><button className="btn s" onClick={() => dlg.current?.close()}>Fermer</button></div>{VEHICLES.map(x => <button key={x.id} className="pk" aria-current={x.id === cur} onClick={() => { set({ cur: x.id }); dlg.current?.close(); if (k === 'fiche') location.hash = 'fiche-' + x.id }}><Silhouette v={x} /><span><b style={{ fontWeight: 580 }}>{carTitle(x)}</b><br /><span className="dim sm">{x.gen}, {x.years[0]}–{x.years[1]}</span></span></button>)}</dialog></div>
}
createRoot(document.getElementById('root')!).render(<App />)
