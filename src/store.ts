import { create } from 'zustand'
import { VEHICLES } from './data/vehicles'

export interface Config { id: string; nom: string; v: string; mods: string[]; paint: string; finish: string; rim: string; rimColor: string; caliper: string; tint: number; trim: string; roofBlack: boolean; rimPlus: number; at: number }
export interface Saved { v: 1; fav: string[]; configs: Config[]; xp: number; lessons: string[]; quiz: Record<string, number>; found: string[]; cases: Record<string, number>; cur: string; seen: string[] }
const EMPTY: Saved = { v: 1, fav: [], configs: [], xp: 0, lessons: [], quiz: {}, found: [], cases: {}, cur: VEHICLES[0].id, seen: [] }
const KEY = 'pmh.v1'
const local = (): Saved => { try { const r = JSON.parse(localStorage.getItem(KEY) ?? 'null'); return r?.v === 1 ? { ...EMPTY, ...r } : EMPTY } catch { return EMPTY } }
type Sync = 'local' | 'compte' | 'erreur'
interface St extends Saved { sync: Sync; niv: 0 | 1 | 2; draft: Config | null; set: (p: Partial<Saved>) => void; gain: (n: number) => void; setNiv: (n: 0 | 1 | 2) => void; setDraft: (c: Config | null) => void }
const pick = (s: Saved): Saved => ({ v: 1, fav: s.fav, configs: s.configs, xp: s.xp, lessons: s.lessons, quiz: s.quiz, found: s.found, cases: s.cases, cur: s.cur, seen: s.seen })
export const useStore = create<St>((set, get) => ({
  ...local(), sync: 'local', niv: 0, draft: null,
  set: p => { set(p as Partial<St>); save(pick(get())) }, gain: n => get().set({ xp: get().xp + n }), setNiv: niv => set({ niv }), setDraft: draft => set({ draft }),
}))

/* Stockage : navigateur d'abord, puis document privé de l'utilisateur quand la page est ouverte dans Claude. */
interface Doc { get(): Promise<{ exists: boolean; data(): unknown; metadata?: { fromCache?: boolean } }>; set(d: unknown): Promise<void> }
let doc: Doc | null = null, timer = 0, busy = false, again = false
const save = (s: Saved) => { try { localStorage.setItem(KEY, JSON.stringify(s)) } catch { /* stockage indisponible */ } if (doc) { clearTimeout(timer); timer = window.setTimeout(push, 700) } }
async function push() { if (!doc) return; if (busy) { again = true; return } busy = true; try { await doc.set(JSON.parse(JSON.stringify(pick(useStore.getState())))); useStore.setState({ sync: 'compte' }) } catch { useStore.setState({ sync: 'erreur' }) } busy = false; if (again) { again = false; push() } }
const uni = <T,>(a: T[], b: T[]) => [...new Set([...a, ...b])]
const maxR = (a: Record<string, number>, b: Record<string, number>) => { const r = { ...a }; for (const k in b) r[k] = Math.max(r[k] ?? 0, b[k]); return r }
export async function connect() {
  const c = (window as unknown as { claude?: { use(n: string): Promise<any> } }).claude; if (!c?.use) return
  try {
    const [db, user] = await Promise.all([c.use('db'), c.use('user')]); if (!db || !user) return; const id = await user.id(); if (!id) return
    const d: Doc = db.collection(`data/users/${id}`).doc('garage'), s = await d.get(); if (!s.exists && s.metadata?.fromCache) return
    if (s.exists) { const r = { ...EMPTY, ...(s.data() as Saved) }, m = pick(useStore.getState()), ids = new Set(m.configs.map(x => x.id)), fresh = m.xp === 0 && !m.configs.length && !m.fav.length
      useStore.setState(fresh ? { ...r } : { fav: uni(m.fav, r.fav), configs: [...m.configs, ...r.configs.filter(x => !ids.has(x.id))], xp: Math.max(m.xp, r.xp), lessons: uni(m.lessons, r.lessons), quiz: maxR(m.quiz, r.quiz), found: uni(m.found, r.found), cases: maxR(m.cases, r.cases), seen: uni(m.seen, r.seen) }) }
    doc = d; useStore.setState({ sync: 'compte' }); if (useStore.getState().xp || useStore.getState().configs.length || useStore.getState().fav.length) push()
  } catch { /* reste en local */ }
}
