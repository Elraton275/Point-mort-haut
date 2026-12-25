import { useEffect, useMemo, useRef, useState } from 'react'
import { CONNUES, MECA, article, cherche, credits, images, introMarque, lien, marques, modeles, photoDe, Absent, type Article, type Langue, type Marque, type Page, type Photo } from '../data/wiki'
import { biblio, voiture3D, type Fiche3D } from '../three/biblio'
import { getStage } from '../three/stage'
import { DECORS, type Decor } from '../three/env'
import { PAINTS } from '../data/tuning'
import { Canvas, Chips, Photo as Rendu, fr, openPreset } from './kit'
import { VEHICLES } from '../data/vehicles'

const norm = (t: string) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim()
const Img = ({ p, h }: { p: Page; h?: number }) => { const [ko, setKo] = useState(false); return <div className="pic ph" style={h ? { height: h } : undefined}>{p.img && !ko ? <img src={p.img} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setKo(true)} /> : <span className="dim sm">Pas de photo libre</span>}</div> }
const Carte = ({ p }: { p: Page }) => <a className="car wk" href={lien(p.t)}><Img p={p} /><h3>{p.t}</h3>{p.d && <p className="dim sm">{p.d[0].toUpperCase() + p.d.slice(1)}</p>}</a>
const Rate = ({ e, re }: { e: unknown; re: () => void }) => <div className="warn" style={{ marginTop: 20 }}><p>{e instanceof Absent ? 'Wikipédia n’a pas de page à ce nom.' : 'Wikipédia ne répond pas. Vérifiez votre connexion, puis réessayez.'}</p><button className="btn s" style={{ marginTop: 10 }} onClick={re}>Réessayer</button></div>
export const DecorChips = () => { const st = getStage(), [d, setD] = useState(st.decor), [b, setB] = useState(false); useEffect(() => { st.onDecor = setB; return () => { st.onDecor = () => {} } }, []); return <><Chips label="Décor" t list={Object.entries(DECORS).map(([k, x]) => [k as Decor, x.n])} v={d} on={k => { setD(k); st.setDecor(k) }} />{b && <p className="dim sm" style={{ marginTop: 6 }}>Chargement du décor…</p>}</> }

export function Wiki() {
  const [l, setL] = useState<Marque[] | null>(null), [er, setEr] = useState<unknown>(null), [q, setQ] = useState(''), [res, setRes] = useState<Page[] | null>(null), [n, setN] = useState(0)
  useEffect(() => { let off = false; setEr(null); marques().then(x => off || setL(x)).catch(e => off || setEr(e)); return () => { off = true } }, [n])
  useEffect(() => { if (q.trim().length < 3) { setRes(null); return } let off = false; const t = setTimeout(() => cherche(`${q.trim()} automobile`, 24).then(r => off || setRes(r.filter(p => p.img || /auto|voiture|modèle|berline|coup/i.test(p.d ?? '')))).catch(() => off || setRes([])), 450); return () => { off = true; clearTimeout(t) } }, [q])
  const top = new Set(CONNUES.map(norm)), all: Marque[] = l ?? CONNUES.map(x => ({ n: x, cat: `Catégorie:Automobile ${x}`, pages: 0 })), f = all.filter(m => !q || norm(m.n).includes(norm(q))), A = f.filter(m => top.has(norm(m.n))), B = f.filter(m => !top.has(norm(m.n))), Li = ({ x }: { x: Marque }) => <a className="mq" href={'#marque-' + encodeURIComponent(x.n)}><b>{x.n}</b>{x.pages > 0 && <span className="dim sm">{fr(x.pages)} article{x.pages > 1 ? 's' : ''}</span>}</a>
  return <div className="wrap"><h1>Autowiki</h1><p className="lead">{l ? `${l.length} constructeurs` : 'Tous les constructeurs'}, leurs modèles, leur histoire et de vraies photos. Textes et images viennent de Wikipédia, en direct.</p>
    <div className="find"><input id="wq" className="in" type="search" placeholder="Une marque ou un modèle : Renault 5, F40, Supra…" aria-label="Rechercher une voiture" value={q} onChange={e => setQ(e.target.value)} /></div>
    {res && <section style={{ marginTop: 26 }}><h2>Modèles trouvés</h2>{res.length ? <div className="cars dense">{res.map(p => <Carte key={p.t} p={p} />)}</div> : <p style={{ marginTop: 8 }}>Rien trouvé pour « {q} ».</p>}</section>}
    {er ? <Rate e={er} re={() => setN(n + 1)} /> : null}
    {A.length > 0 && <section style={{ marginTop: 34 }}><h2>Marques les plus cherchées</h2><div className="mqs">{A.map(x => <Li key={x.cat} x={x} />)}</div></section>}
    {l ? B.length > 0 && <section style={{ marginTop: 40 }}><h2>Toutes les autres, de A à Z</h2><div className="mqs">{B.map(x => <Li key={x.cat} x={x} />)}</div></section> : !er && <p className="dim" style={{ marginTop: 20 }}>Chargement de la liste complète…</p>}
    <p className="dim sm" style={{ marginTop: 40 }}>Classement par constructeur de Wikipédia en français. Textes sous licence CC BY-SA 4.0. Le site n’est pas affilié à Wikipédia.</p></div>
}
/** quelques phrases entières */
const court = (x: string, n = 460) => { const p = x.split('\n').filter(Boolean).join(' '); if (p.length <= n) return p; const c = p.slice(0, n), i = c.lastIndexOf('. '); return i > 160 ? c.slice(0, i + 1) : c.replace(/\s\S*$/, '…') }
export function PageMarque({ id }: { id: string }) {
  const n = decodeURIComponent(id), [cat, setCat] = useState(''), [intro, setIntro] = useState<Awaited<ReturnType<typeof introMarque>>>(null), [L, setL] = useState<Page[]>([]), [fini, setFini] = useState(false), [er, setEr] = useState<unknown>(null), [q, setQ] = useState(''), [k, setK] = useState(0), [max, setMax] = useState(60), [d3, setD3] = useState<Fiche3D[]>([])
  useEffect(() => { let off = false; setL([]); setFini(false); setEr(null); setIntro(null); setMax(60)
    introMarque(n).then(x => off || setIntro(x)).catch(() => {}); biblio().then(b => off || setD3(b.filter(x => norm(x.b) === norm(n)))).catch(() => {})
    ;(async () => { try { let c = `Catégorie:Automobile ${n}`; try { c = (await marques()).find(m => m.n === n)?.cat ?? c } catch { /* nom usuel */ } if (off) return; setCat(c); let nb = 0; await modeles(c, p => { nb += p.length; off || setL(o => [...o, ...p]) }, () => off); if (!nb && !off) { const p = await cherche(`${n} automobile modèle`, 50); off || setL(p) } if (!off) setFini(true) } catch (e) { if (!off) setEr(e) } })(); return () => { off = true } }, [n, k])
  const F = useMemo(() => L.filter(p => !q || norm(p.t).includes(norm(q))).sort((a, b) => +!!b.img - +!!a.img || a.t.localeCompare(b.t, 'fr', { numeric: true })), [L, q])
  return <div className="wrap"><a className="dim sm" href="#wiki">Autowiki</a><h1>{n}</h1>
    {intro && <div className="intro">{intro.img && <img src={intro.img} alt="" referrerPolicy="no-referrer" />}<div><p style={{ fontSize: 17 }}>{court(intro.x)}</p><p style={{ marginTop: 10 }}><a href={lien(intro.t)}>Lire toute l’histoire de la marque</a></p></div></div>}
    {d3.length > 0 && <section style={{ marginTop: 34 }}><h2>À voir en 3D</h2><div className="cars dense">{d3.slice(0, 12).map(f => <Carte3D key={f.i} f={f} />)}</div>{d3.length > 12 && <p style={{ marginTop: 12 }}><a href="#3d">Voir les {d3.length} modèles 3D</a></p>}</section>}
    <section style={{ marginTop: 40 }}><div className="row sp"><h2>Modèles{L.length ? ` (${fr(L.length)}${fini ? '' : '…'})` : ''}</h2></div>{L.length > 12 && <div className="find"><input id="mq" className="in" type="search" placeholder={`Chercher parmi les ${n}`} value={q} onChange={e => setQ(e.target.value)} /></div>}
      {er && !L.length ? <Rate e={er} re={() => setK(k + 1)} /> : null}{!L.length && !er && !fini && <p className="dim" style={{ marginTop: 14 }}>Chargement des modèles…</p>}{fini && !L.length && <p style={{ marginTop: 14 }}>Aucun modèle classé sous cette marque.</p>}
      <div className="cars dense">{F.slice(0, max).map(p => <Carte key={p.t} p={p} />)}</div>{F.length > max && <button className="btn" style={{ marginTop: 24 }} onClick={() => setMax(max + 90)}>Afficher plus ({F.length - max})</button>}
      <p className="dim sm" style={{ marginTop: 26 }}>Source : <a href={`https://fr.wikipedia.org/wiki/${encodeURIComponent((cat || 'Catégorie:Automobile par constructeur').replace(/ /g, '_'))}`} target="_blank" rel="noreferrer">Wikipédia</a>, CC BY-SA 4.0.</p></section></div>
}
export function PageAuto({ id }: { id: string }) {
  const en = id.startsWith('en:'), l: Langue = en ? 'en' : 'fr'; let t = en ? id.slice(3) : id; try { t = decodeURIComponent(t) } catch { /* déjà lisible */ }
  const [a, setA] = useState<Article | null>(null), [ph, setPh] = useState<Photo[]>([]), [er, setEr] = useState<unknown>(null), [k, setK] = useState(0), [d3, setD3] = useState<Fiche3D[]>([]), [tout, setTout] = useState(false)
  useEffect(() => { let off = false; setA(null); setPh([]); setEr(null); setTout(false); article(t, l).then(x => { if (off) return; setA(x); setPh(x.photos); (x.photos.length ? credits(l, x.photos) : images(l, x.t)).then(p => off || setPh(p)).catch(() => {}); biblio().then(b => off || setD3(proches(b, x.t))).catch(() => {}) }).catch(e => off || setEr(e)); return () => { off = true } }, [t, l, k])
  const meca = useMemo(() => a ? MECA.filter(m => m[0].test(a.texte)) : [], [a])
  if (er) return <div className="wrap"><a className="dim sm" href="#wiki">Autowiki</a><h1>{t}</h1><Rate e={er} re={() => setK(k + 1)} /></div>
  if (!a) return <div className="wrap"><a className="dim sm" href="#wiki">Autowiki</a><h1>{t}</h1><p className="dim" style={{ marginTop: 16 }}>Chargement de l’article…</p></div>
  return <div className="wrap art"><a className="dim sm" href="#wiki">Autowiki</a><h1>{a.t}</h1>
    <Galerie p={ph} />
    <div className="row" style={{ marginTop: 16 }}>{d3.map(f => <a key={f.i} className="btn p" href={'#voir-' + f.i}>Voir en 3D{d3.length > 1 ? ` : ${f.n}` : ''}</a>)}{a.autres && <a className="btn" href={lien(a.autres.t, a.autres.langue)}>{a.autres.langue === 'en' ? 'Version anglaise' : 'Version française'}</a>}</div>
    <div className="lect"><div className="corps" lang={l} dangerouslySetInnerHTML={{ __html: a.html }} />
      <aside>{a.fiche.length > 0 && <section><h2>Fiche technique</h2><table className="kv"><tbody>{(tout ? a.fiche : a.fiche.slice(0, 16)).map(([x, y], i) => <tr key={i}><td>{x}</td><td>{y}</td></tr>)}</tbody></table>{a.fiche.length > 16 && !tout && <button className="more" onClick={() => setTout(true)}>Tout afficher</button>}</section>}
        {meca.length > 0 && <section><h2>Comprendre sa mécanique</h2><p className="dim sm" style={{ margin: '6px 0 10px' }}>Des organes cités dans l’article, à démonter en 3D.</p><div className="row">{meca.map(m => <button key={m[1]} className="chip t" style={{ border: '1px solid var(--line)' }} onClick={() => openPreset({ s: 'car', ghost: true, sel: m[1] })}>{m[2]}</button>)}</div></section>}
        {a.plan.length > 2 && <section><h2>Sommaire</h2><ul className="plan">{a.plan.map(s => <li key={s.id}><button onClick={() => document.getElementById(s.id)?.scrollIntoView({ block: 'start' })}>{s.t}</button></li>)}</ul></section>}</aside></div>
    <p className="dim sm" style={{ marginTop: 40 }}>Texte : « <a href={a.url} target="_blank" rel="noreferrer">{a.t}</a> », contributeurs de Wikipédia, <a href="https://creativecommons.org/licenses/by-sa/4.0/deed.fr" target="_blank" rel="noreferrer">CC BY-SA 4.0</a>. Mise en page modifiée, notes retirées. Comme tout article de Wikipédia, il peut contenir des erreurs.</p></div>
}
function Galerie({ p }: { p: Photo[] }) {
  const [i, setI] = useState(0), c = p[i], [ko, setKo] = useState<Record<string, number>>({}); useEffect(() => { setI(0) }, [p.length]); if (!c) return null
  const n = ko[c.f] ?? 0
  return <figure className="gal">{n < 2 ? <img key={c.f + n} className="big" src={n ? c.src : c.grand} alt={c.legende || c.f} referrerPolicy="no-referrer" onError={() => setKo({ ...ko, [c.f]: n + 1 })} /> : <div className="big dim">Photo indisponible</div>}<figcaption className="sm"><span>{c.legende}</span> <span className="dim">{c.auteur ? <>Photo : {c.auteur}{c.licence ? `, ${c.licence}` : ''}. </> : null}{c.page && <a href={c.page} target="_blank" rel="noreferrer">Source</a>}</span></figcaption>
    {p.length > 1 && <div className="mini" role="group" aria-label="Photos">{p.map((x, k) => <button key={x.f} aria-pressed={k === i} aria-label={x.legende || `Photo ${k + 1}`} onClick={() => setI(k)}><img src={x.src} alt="" loading="lazy" referrerPolicy="no-referrer" /></button>)}</div>}</figure>
}
/** Vraies photos pour une voiture du catalogue détaillé. */
export function PhotosReelles({ q, t }: { q: string; t: RegExp }) {
  const [a, setA] = useState<Article | null>(null), [ph, setPh] = useState<Photo[]>([])
  useEffect(() => { let off = false; setA(null); setPh([]); cherche(q, 8).then(r => { const p = r.find(x => t.test(x.t)) ?? r[0]; return p ? article(p.t, 'fr') : null }).then(async x => { if (off || !x) return; setA(x); setPh(x.photos); const c = await (x.photos.length ? credits('fr', x.photos) : images('fr', x.t)); off || setPh(c) }).catch(() => {}); return () => { off = true } }, [q])
  return a && ph.length ? <section style={{ marginTop: 40 }}><h2>Photos réelles</h2><Galerie p={ph} /><p style={{ marginTop: 10 }}><a href={lien(a.t)}>Lire l’article complet : {a.t}</a></p></section> : null
}
const RECH: Record<string, [string, RegExp]> = { piston: ['Piston moteur à combustion', /^Piston/i], bielle: ['Bielle moteur', /^Bielle/i], bloc: ['Bloc-moteur', /bloc/i], culasse: ['Culasse moteur', /^Culasse/i], cylindre: ['Cylindre moteur', /^Cylindre/i], boite: ['Boîte de vitesses', /^Bo[iî]te de/i], disque: ['Frein à disque', /^Frein à disque/i], etrier: ['Frein à disque étrier', /^Frein/i], 'volant-moteur': ['Volant moteur', /^Volant (moteur|d'inertie)/i], pneu: ['Pneumatique véhicule', /^Pneu/i], jante: ['Jante automobile', /^Jante/i], coque: ['Monocoque automobile', /^Monocoque/i], volant: ['Volant automobile', /^Volant/i], distribution: ['Distribution moteur à explosion chaîne courroie', /distribution/i] }
export function PhotoPiece({ id, nom }: { id: string; nom: string }) {
  const [p, setP] = useState<Page | null>(null)
  useEffect(() => { let off = false; setP(null); const m = nom.split(/[ (,]/)[0].replace(/s$/, ''), [q, r] = RECH[id] ?? [`${nom} automobile`, new RegExp('^' + m.replace(/[^\wÀ-ÿ-]/g, ''), 'i')]; photoDe(q, r).then(x => off || setP(x)).catch(() => {}); return () => { off = true } }, [id])
  return p?.img ? <figure className="pp"><img src={p.img} alt={nom} referrerPolicy="no-referrer" onError={() => setP(null)} /><figcaption className="dim sm">Photo de l’article Wikipédia « <a href={lien(p.t)}>{p.t}</a> »</figcaption></figure> : null
}

/* ---------- bibliothèque 3D ---------- */
const VAGUE = /^(classe|model|vision|grand|land|serie|santa|type|mk|one|pt|gt)$/
export function proches(b: Fiche3D[], titre: string) {
  const S = ' ' + norm(titre) + ' '
  return b.map(f => { const mq = norm(f.b), md = norm(f.m), t1 = md.split(' ')[0]; if (!md || !S.includes(' ' + mq + ' ')) return { f, s: 0 }; return { f, s: S.includes(' ' + md + ' ') ? 100 + md.length : (/\d/.test(t1) || t1.length > 3) && !VAGUE.test(t1) && S.includes(' ' + t1 + ' ') ? t1.length : 0 } }).filter(x => x.s).sort((a, c) => c.s - a.s).slice(0, 3).map(x => x.f)
}
const Carte3D = ({ f }: { f: Fiche3D }) => <a className="car wk" href={'#voir-' + f.i}><div className="pic"><img src={`biblio/${f.i}.webp`} width={480} height={270} alt="" loading="lazy" /></div><h3>{f.b === 'Autres' || norm(f.n).includes(norm(f.b)) ? f.n : `${f.b} ${f.n}`}</h3></a>
const CATS: [string, string][] = [['', 'Toutes'], ['sports', 'Sportives'], ['coupe', 'Coupés'], ['sedan', 'Berlines'], ['hatchback', 'Compactes'], ['suv', 'SUV'], ['wagon', 'Breaks'], ['pickup', 'Pick-up'], ['van', 'Utilitaires']]
let garde = { q: '', b: '', c: '' }
export function Biblio() {
  const [L, setL] = useState<Fiche3D[] | null>(null), [er, setEr] = useState(false), [s, setS] = useState(garde), [max, setMax] = useState(48), up = (p: Partial<typeof garde>) => { setS(garde = { ...s, ...p }); setMax(48) }
  useEffect(() => { biblio().then(setL).catch(() => setEr(true)) }, [])
  const mq = useMemo(() => [...new Set((L ?? []).map(x => x.b))].sort((a, b) => a === 'Autres' ? 1 : b === 'Autres' ? -1 : a.localeCompare(b, 'fr')), [L]), F = (L ?? []).filter(x => (!s.b || x.b === s.b) && (!s.c || x.c === s.c || s.c === 'van' && ['minivan', 'utility'].includes(x.c)) && norm(s.q).split(' ').every(w => norm(`${x.b} ${x.m} ${x.n}`).includes(w)))
  return <div className="wrap"><h1>Voitures en 3D</h1><p className="lead">{L ? `${L.length + VEHICLES.length} voitures` : 'Des centaines de voitures'} à regarder sous tous les angles, dans de vrais décors photographiés.</p>
    <a className="entree" href="#cinema" style={{ marginTop: 26, aspectRatio: '21 / 9' }}><img src="cinema.webp" alt="Audi RS Q8 dont la carrosserie s’efface pour montrer le moteur" /><span>Voir l’Audi RS Q8 et son V8 biturbo s’ouvrir</span></a>
    <section style={{ marginTop: 34 }}><h2>À démonter entièrement</h2><p className="dim sm" style={{ marginTop: 4 }}>Portes, moteur, boîte, trains roulants : ces dix voitures ont une fiche et une mécanique complètes.</p><div className="cars dense">{VEHICLES.map(v => <a key={v.id} className="car wk" href={'#fiche-' + v.id}><div className="pic"><Rendu v={v} /></div><h3>{v.make} {v.variant}</h3></a>)}</div></section>
    <section style={{ marginTop: 48 }}><h2>À regarder</h2><div className="find"><input id="b3" className="in" type="search" placeholder="Ferrari, Golf, Skyline…" aria-label="Rechercher un modèle 3D" value={s.q} onChange={e => up({ q: e.target.value })} /><select id="b3m" className="in" aria-label="Marque" style={{ flex: '0 1 190px' }} value={s.b} onChange={e => up({ b: e.target.value })}><option value="">Toutes les marques</option>{mq.map(x => <option key={x}>{x}</option>)}</select></div><div style={{ marginTop: 10 }}><Chips label="Type" list={CATS} v={s.c} on={c => up({ c })} /></div>
      {er && <p style={{ marginTop: 16 }}>La liste n’a pas pu être chargée. Rechargez la page.</p>}{L && <p className="dim sm" style={{ marginTop: 14 }}>{F.length} résultat{F.length > 1 ? 's' : ''}</p>}<div className="cars dense">{F.slice(0, max).map(f => <Carte3D key={f.i} f={f} />)}</div>{F.length > max && <button className="btn" style={{ marginTop: 24 }} onClick={() => setMax(max + 72)}>Afficher plus ({F.length - max})</button>}</section>
    <p className="dim sm" style={{ marginTop: 40 }}>Modèles réunis par André Pedroso dans <a href="https://github.com/pedrosoandre/carros" target="_blank" rel="noreferrer">carros</a>, chacun sous licence CC BY déclarée par son auteur, crédité sur sa page. La fidélité varie d’un modèle à l’autre, et certaines voitures sont préparées ou en version course.</p></div>
}
export function Voir({ id }: { id: string }) {
  const st = getStage(), [f, setF] = useState<Fiche3D | null>(null), [pct, setPct] = useState(0), [er, setEr] = useState(false), [col, setCol] = useState(''), [mode, setMode] = useState('ext'), [n, setN] = useState(0), [k, setK] = useState(0), [w, setW] = useState<Page | null>(null), paints = useRef<{ color: { set(c: string): void; getHexString(): string } }[]>([])
  useEffect(() => { let off = false; setPct(0); setEr(false); setCol(''); setMode('ext'); setW(null); setF(null); if (st.failed) return
    ;(async () => { try { const x = (await biblio()).find(y => y.i === id); if (off) return; if (!x) throw new Error('inconnue'); setF(x); const nom = `${x.b === 'Autres' ? '' : x.b} ${x.m}`; cherche(nom, 5).then(r => off || setW(r.find(p => norm(p.t).includes(norm(x.m)) || norm(p.t).includes(norm(x.b))) ?? null)).catch(() => {}); const a = await voiture3D(x, p => off || setPct(p)); if (off) return; paints.current = a.paints; st.pick = false; st.onSelect = () => {}; st.load(a); st.autoRotate = true; setN(a.parts.length); setPct(-1) } catch (e) { console.warn(e); if (!off) setEr(true) } })(); return () => { off = true; st.autoRotate = false } }, [id, k])
  const vue = (m: string) => { setMode(m); st.autoRotate = false; st.ghost = m === 'xray'; st.explodeT = m === 'eclate' ? 1 : 0; st.applyAll(); st.view({ ar: 'arriere', pr: 'profil', av: 'face', int: 'int' }[m] ?? 'hero') }, T: [string, string][] = [['ext', 'Extérieur'], ['pr', 'Profil'], ['ar', 'Arrière'], ['xray', 'Transparence'], ...(n > 3 ? [['eclate', 'Éclatée'] as [string, string]] : [])]
  return <div className="work"><Canvas tip={false}>{er ? <div className="load"><p style={{ maxWidth: 300, textAlign: 'center' }}>Ce modèle n’a pas pu être chargé.</p><button className="btn s" onClick={() => setK(k + 1)}>Réessayer</button></div> : pct >= 0 && !st.failed && <div className="load">Chargement{pct > 0 ? `, ${Math.round(pct * 100)} %` : '…'}</div>}<div className="ov bot"><Chips label="Vue" list={T} v={mode} on={vue} /></div></Canvas>
    <aside className="panel"><div className="pad"><a className="dim sm" href="#3d">Voitures en 3D</a><h2 style={{ marginTop: 4 }}>{f ? (f.b === 'Autres' || norm(f.n).includes(norm(f.b)) ? f.n : `${f.b} ${f.n}`) : '…'}</h2>{w && <a className="wlien" href={lien(w.t)}>{w.img && <img src={w.img} alt="" referrerPolicy="no-referrer" />}<span><b>{w.t}</b><br /><span className="dim sm">Histoire, fiche technique et vraies photos</span></span></a>}</div>
      <div className="sec"><h3>Décor</h3><div style={{ marginTop: 10 }}><DecorChips /></div></div>
      {f && f.p.length > 0 && !f.t && <div className="sec"><h3>Peinture</h3><div className="sw" style={{ marginTop: 12 }}>{PAINTS.map(([h, nm]) => <button key={h} style={{ background: h }} aria-label={nm} title={nm} aria-pressed={col === h} onClick={() => { setCol(h); paints.current.forEach(p => p.color.set(h)); st.refreshMaterials() }} />)}</div></div>}
      {f && <div className="sec dim sm">« <a href={f.u} target="_blank" rel="noreferrer">{f.n}</a> » par {f.a}, licence CC BY, via la bibliothèque carros. Mise à l’échelle et regroupement des pièces par ce site. Fidélité non vérifiée.</div>}</aside></div>
}
