import { fetchRaw } from './gltf'
import { realistic } from './realistic'
/** Bibliothèque « carros » d'André Pedroso : fichiers lus sur GitHub, à une version figée. */
export interface Fiche3D { i: string; b: string; m: string; n: string; c: string; o: number; p: string[]; t: number; a: string; u: string; r?: 1; l?: number }
const SRC = 'https://raw.githubusercontent.com/pedrosoandre/carros/e51f72746a6adf84836aef63aebc2a3c4968bf05/assets/'
let liste: Promise<Fiche3D[]> | null = null
export const biblio = () => (liste ??= fetch('biblio.json').then(r => { if (!r.ok) throw new Error('biblio'); return r.json() as Promise<Fiche3D[]> }).catch(e => { liste = null; throw e }))
const LONG: Record<string, number> = { sports: 4.5, sedan: 4.75, coupe: 4.55, suv: 4.7, hatchback: 4.05, wagon: 4.7, minivan: 4.7, van: 5.1, pickup: 5.3, utility: 4.8 }
export async function voiture3D(f: Fiche3D, onP?: (k: number) => void, couleur?: string, base = SRC) { return realistic(await fetchRaw(`${base}${f.i}.glb`, f.o, onP), 'biblio-' + f.i, f.l ?? LONG[f.c] ?? 4.5, { peinture: f.p, couleur, retourne: !!f.r }) }
