/** Modèle de données : miroir typé du schéma relationnel db/schema.sql */
export type Layout = 'I' | 'V' | 'F'
export type Mount = 'front-long' | 'front-trans' | 'mid-trans' | 'rear-long'
export type Drive = 'Traction' | 'Propulsion' | 'Intégrale'
export type GearKind = 'manual' | 'auto' | 'dct'
export type BodyStyle = 'Berline' | 'Coupé' | 'Compacte' | 'Roadster' | 'Fastback'
/** null = donnée non vérifiée : l'interface l'affiche comme telle, jamais une valeur inventée. */
export type Known<T> = T | null

export interface Source { t: string; u: string; covers: string }

export interface EngineSpec {
  id: string; code: string; family: string; layout: Layout; n: number; bore: number; stroke: number
  /** angle entre bancs, degrés */ vAngle: number
  /** ordre usuel de cette architecture */ order: number[]
  valves: 2 | 4; cams: 1 | 2; turbos: 0 | 1 | 2; fuel: 'Essence' | 'Diesel'
  injection: 'directe' | 'indirecte' | 'mixte' | 'common-rail'
  timing: 'chain' | 'belt'
  cc: number; cr: Known<number>; ch: number; chRpm: [number, number]; nm: number; nmRpm: [number, number]; /** borne haute de la simulation, pas une donnée constructeur */ redline: number
  oil: Known<number>
  notes: string[]
}

/** Paramètres du gabarit 3D, en mètres. Longueur, largeur, hauteur, empattement viennent de la fiche. */
export interface BodySpec {
  fo: number; tyreR: number; rim: number; tw: [number, number]
  noseY: number; hoodY: number; belt: [number, number]; tailY: number
  /** distances depuis le nez */
  cowl: number; roofF: number; roofR: number; glassR: number
  doorF: number; doorR: number
  noseN: number; tailN: number; noseRake: number; tailRake: number
  flare: number; haunch: number; crown: number
  lamp: 'slim' | 'round' | 'block'; grille: 'wide' | 'none' | 'slot'
  tail: 'bar' | 'block' | 'round'
  hatch: boolean; paint: string
}

export interface Vehicle {
  id: string; make: string; model: string; gen: string; phase: string; variant: string; years: [number, number | null]
  trim: string; trims: string[]
  body: BodyStyle; doors: number; engine: string; mount: Mount; drive: Drive
  gearbox: string; gearKind: GearKind; gears: number; ratios?: number[]; final?: number
  L: number; W: number; H: number; WB: number
  kg: number; kgNote: string; t100: number; vmax: number; conso: Known<number>; consoNote: string
  tyres: string; suspF: string; suspR: string; lsd: Known<boolean>
  intro: string; history: string; tech: string[]; quirks: string[]; issues: { t: string; d: string }[]; versus: string
  sources: Source[]; shape: BodySpec
}
