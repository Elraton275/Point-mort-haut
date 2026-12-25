/* Wikipédia et Wikimedia Commons, interrogés depuis le navigateur du lecteur (API publique MediaWiki). Rien n'est recopié dans le site. */
export type Langue = 'fr' | 'en'
export interface Page { t: string; img?: string; d?: string }
export interface Article { t: string; langue: Langue; resume: string; fiche: [string, string][]; photo?: string; html: string; plan: { id: string; t: string }[]; photos: Photo[]; autres: { langue: Langue; t: string } | null; texte: string; url: string }
export interface Photo { f: string; src: string; grand: string; legende: string; auteur?: string; licence?: string; page?: string }
const mem = new Map<string, Promise<unknown>>()
export class Absent extends Error {}
export function api<T = any>(l: Langue, p: Record<string, string | number>): Promise<T> {
  const q = new URLSearchParams({ format: 'json', formatversion: '2', origin: '*', maxage: '86400', smaxage: '86400' }); Object.entries(p).forEach(([k, v]) => q.set(k, String(v))); q.sort(); const u = `https://${l}.wikipedia.org/w/api.php?${q}`
  let r = mem.get(u); if (!r) { r = (async () => { let err: unknown; for (let i = 0; i < 3; i++) { try { const x = await fetch(u); if (x.status === 429 || x.status >= 500) throw new Error('HTTP ' + x.status); if (!x.ok) throw new Absent('HTTP ' + x.status); const j = await x.json(); if (j.error) { if (j.error.code === 'missingtitle' || j.error.code === 'invalidcategory') throw new Absent(j.error.code); throw new Error(j.error.info ?? j.error.code) } return j } catch (e) { err = e; if (e instanceof Absent) break; await new Promise(z => setTimeout(z, 700 * (i + 1) ** 2)) } } throw err })(); mem.set(u, r); r.catch(() => mem.delete(u)) }
  return r as Promise<T>
}
const https = (s: string) => s.startsWith('//') ? 'https:' + s : s
const CAT = 'Catégorie:Automobile par constructeur'
/** Affichées en premier ; la liste complète vient de Wikipédia. Servent aussi de secours. */
export const CONNUES = 'Abarth|Acura|Alfa Romeo|Alpine|Aston Martin|Audi|Bentley|BMW|Bugatti|Buick|BYD|Cadillac|Chevrolet|Chrysler|Citroën|Cupra|Dacia|Dodge|DS|Ferrari|Fiat|Ford|Honda|Hyundai|Infiniti|Jaguar|Jeep|Kia|Koenigsegg|Lada|Lamborghini|Lancia|Land Rover|Lexus|Lotus|Maserati|Mazda|McLaren|Mercedes-Benz|Mini|Mitsubishi|Nissan|Opel|Pagani|Peugeot|Pontiac|Porsche|Renault|Rolls-Royce|Saab|Seat|Škoda|Smart|Subaru|Suzuki|Tesla|Toyota|Volkswagen|Volvo'.split('|')
export interface Marque { n: string; cat: string; pages: number }
export async function marques(): Promise<Marque[]> {
  const o: Marque[] = []; let c: Record<string, string> = {}
  for (let i = 0; i < 6; i++) { const r = await api('fr', { action: 'query', generator: 'categorymembers', gcmtitle: CAT, gcmtype: 'subcat', gcmlimit: 500, prop: 'categoryinfo', cilimit: 500, ...c } as never); for (const p of r.query?.pages ?? []) { const n = p.title.replace(/^Catégorie:/, '').replace(/^(?:Automobiles?|Modèles?(?: d'automobile)?)\s+(?:de |d['’]|du )?/, '').trim(); if (n && !/^(dessin|voitures? )/i.test(n)) o.push({ n, cat: p.title, pages: (p.categoryinfo?.pages ?? 0) }) } if (!r.continue) break; c = r.continue }
  if (!o.length) throw new Error('liste vide'); return o.sort((a, b) => a.n.localeCompare(b.n, 'fr', { sensitivity: 'base' }))
}
const HORS = /^(Liste|Portail|Modèle|Aide|Projet|Discussion)[ :]/i
/** Tous les modèles d'une marque, sous-catégories comprises, livrés par lots. */
export async function modeles(cat: string, lot: (p: Page[]) => void, stop: () => boolean) {
  const vus = new Set<string>(), faits = new Set<string>(), file: [string, number][] = [[cat, 0]]
  while (file.length && !stop() && faits.size < 25) { const [k, niv] = file.shift()!; if (faits.has(k)) continue; faits.add(k); let c: Record<string, string> = {}
    for (let i = 0; i < 40 && !stop(); i++) { const r = await api('fr', { action: 'query', generator: 'categorymembers', gcmtitle: k, gcmtype: niv < 2 ? 'page|subcat' : 'page', gcmlimit: 50, prop: 'pageimages|description', piprop: 'thumbnail', pithumbsize: 500, pilimit: 50, ...c } as never), P: Page[] = []
      for (const p of r.query?.pages ?? []) { if (p.ns === 14) { if (!/compétition|Sport|Usine|Personnalit|Concession|Dirigeant|image/i.test(p.title)) file.push([p.title, niv + 1]) } else if (p.ns === 0 && !HORS.test(p.title) && !vus.has(p.title)) { vus.add(p.title); P.push({ t: p.title, img: p.thumbnail?.source, d: p.description }) } }
      if (P.length) lot(P); if (!r.continue) break; c = r.continue } }
}
export async function cherche(q: string, n = 24): Promise<Page[]> { const r = await api('fr', { action: 'query', generator: 'search', gsrsearch: q, gsrlimit: n, gsrnamespace: 0, prop: 'pageimages|description', piprop: 'thumbnail', pithumbsize: 500, pilimit: 50 }); return (r.query?.pages ?? []).sort((a: { index: number }, b: { index: number }) => a.index - b.index).map((p: any) => ({ t: p.title, img: p.thumbnail?.source, d: p.description })) }
export async function introMarque(n: string): Promise<{ t: string; x: string; img?: string } | null> {
  const T = [`${n} (entreprise)`, `${n} (marque)`, `${n} (constructeur)`, `${n} (automobile)`, `${n} (constructeur automobile)`, n, `${n} Cars`, `Automobiles ${n}`]
  const r = await api('fr', { action: 'query', titles: T.join('|'), redirects: 1, prop: 'extracts|pageimages|pageprops', exintro: 1, explaintext: 1, exlimit: 20, piprop: 'thumbnail', pithumbsize: 500, ppprop: 'disambiguation' }), P = (r.query?.pages ?? []).filter((p: any) => !p.missing && p.extract && p.pageprops?.disambiguation === undefined)
  const s = (p: any) => (/automobile/i.test(p.extract.slice(0, 400)) ? 4 : 0) + (/constructeur|marque|entreprise|fabri/i.test(p.extract.slice(0, 300)) ? 3 : 0) + (/\((entreprise|marque|constructeur|automobile)/.test(p.title) ? 1 : 0); P.sort((a: any, b: any) => s(b) - s(a)); const p = P[0]; return p && s(p) >= 3 ? { t: p.title, x: p.extract, img: p.thumbnail?.source } : null
}
/** Photo libre illustrant un sujet, avec le titre de l'article d'où elle vient. */
export async function photoDe(q: string, cle: RegExp): Promise<Page | null> { const r = await cherche(q, 6); return r.find(p => p.img && cle.test(p.t)) ?? null }

/* ---------- article ---------- */
const OUI: Record<string, string> = { P: 'p', H2: 'h2', H3: 'h3', H4: 'h4', H5: 'h4', UL: 'ul', OL: 'ol', LI: 'li', B: 'b', STRONG: 'b', I: 'i', EM: 'i', TABLE: 'table', THEAD: 'thead', TBODY: 'tbody', TR: 'tr', TD: 'td', TH: 'th', CAPTION: 'caption', A: 'a', BR: 'br', SUP: 'sup', SUB: 'sub', DL: 'dl', DT: 'dt', DD: 'dd', BLOCKQUOTE: 'blockquote', SMALL: 'small' }
const JETER = 'style,script,link,meta,noscript,iframe,object,embed,form,input,button,svg,math,audio,video,.infobox,.infobox_v2,.infobox_v3,.navbox,.navbar,.navbox-container,.vertical-navbox,.sidebar,.mw-editsection,.reference,.references,.reflist,.references-small,.bandeau-container,.bandeau,.bandeau-article,.bandeau-section,.ambox,.hatnote,.homonymie,.metadata,.noprint,.toc,#toc,.sommaire,.mw-empty-elt,.portail,.bandeau-portail,.catlinks,.printfooter,.shortdescription,.stub,.sistersitebox,.gallery .gallerytext:empty,.need_ref_tag,.noexcerpt,.locmap,.geo-inline,.mw-kartographer-container'
const FIN = /^(Notes et références|Notes|Références|Voir aussi|Articles connexes|Liens externes|Bibliographie|Annexes|Sources|See also|References|External links|Further reading|Bibliography|Footnotes)$/i
const txt = (e: Element | null | undefined) => (e?.textContent ?? '').replace(/\[[^\]]{1,12}\]/g, '').replace(/\s+/g, ' ').trim()
const slug = (t: string) => 's-' + t.normalize('NFD').replace(/[^\w]+/g, '-').toLowerCase()
export async function article(titre: string, l: Langue): Promise<Article> {
  const r = await api(l, { action: 'parse', page: titre, prop: 'text|langlinks|displaytitle', redirects: 1, disableeditsection: 1, disablelimitreport: 1 }), t = r.parse.title as string, d = new DOMParser().parseFromString(r.parse.text, 'text/html'), root = d.querySelector('.mw-parser-output') ?? d.body
  /* fiche technique : l'encadré de l'article */
  const box = root.querySelector('.infobox, .infobox_v2, .infobox_v3'), fiche: [string, string][] = []; let photo: string | undefined
  if (box) { box.querySelectorAll('style,script,.reference,.noprint').forEach(e => e.remove()); box.querySelectorAll('sup').forEach(e => { const v = e.textContent?.trim(); if (v === '3' || v === '2') e.textContent = v === '3' ? '³' : '²' }); box.querySelectorAll('br').forEach(b => b.replaceWith(' · ')); box.querySelectorAll('li').forEach(e => e.append(' · ')); box.querySelectorAll('tr').forEach(tr => { const th = tr.querySelector('th'), td = tr.querySelector('td'); if (th && td) { const a = txt(th), b = txt(td).replace(/(\s*·\s*)+/g, ' · ').replace(/^ · | · $/g, '').replace(/: · /g, ': '); if (a && b && a.length < 60 && b.length < 400) fiche.push([a, b]) } }); photo = grand(box.querySelector('img')) }
  const photos: Photo[] = [], vus = new Set<string>(), ajoute = (im: HTMLImageElement | null, leg: string) => { if (!im) return; const f = fichier(im); if (!f || !grand(im) || vus.has(f) || HORSPHOTO.test(f) || (+(im.getAttribute('width') ?? 200) < 90)) return; vus.add(f); photos.push({ f, src: srcDe(im), grand: grand(im)!, legende: leg }) }
  if (box) box.querySelectorAll('img').forEach(i => { const e = i.closest('td,div')?.nextElementSibling; ajoute(i, e && !e.matches('table') && !e.querySelector('table,th') ? txt(e).slice(0, 160) : '') })
  root.querySelectorAll('figure, .thumb, li.gallerybox').forEach(e => ajoute(e.querySelector('img'), txt(e.querySelector('figcaption, .thumbcaption, .gallerytext')).slice(0, 220)))
  root.querySelectorAll(JETER).forEach(e => e.remove()); root.querySelectorAll('figure, .thumb, ul.gallery, .gallery').forEach(e => e.remove())
  /* reconstruction : seules les balises de texte sont gardées, aucun attribut d'origine hors liens et cellules */
  const out = document.implementation.createHTMLDocument(''), plan: { id: string; t: string }[] = []
  const rec = (n: Node, to: Node) => { n.childNodes.forEach(c => { if (c.nodeType === 3) { to.appendChild(out.createTextNode(c.nodeValue ?? '')); return } if (c.nodeType !== 1) return; const e = c as HTMLElement, g = OUI[e.tagName]; if (!g) { rec(e, to); return }
    if (g === 'a') { const h = e.getAttribute('href') ?? '', m = h.match(/^(?:https?:)?(?:\/\/(?:fr|en)\.wikipedia\.org)?\/wiki\/([^#?]+)/); let tt = ''; try { tt = m ? decodeURIComponent(m[1]).replace(/_/g, ' ') : '' } catch { /* lien mal formé */ } if (!tt || /^[^ ]+:/.test(tt) || e.classList.contains('new')) { rec(e, to); return } const a = out.createElement('a'); a.setAttribute('href', lien(tt, l)); rec(e, a); to.appendChild(a); return }
    const x = out.createElement(g); if (g === 'td' || g === 'th') for (const k of ['colspan', 'rowspan']) { const v = parseInt(e.getAttribute(k) ?? ''); if (v > 1 && v < 60) x.setAttribute(k, String(v)) } rec(e, x); if (g === 'br' || (x.textContent ?? '').trim()) to.appendChild(x) }) }
  const brut = out.createElement('div'); rec(root, brut)
  const net = out.createElement('div'); let passe = false, sup = 9; for (const c of [...brut.childNodes]) { const e = c as HTMLElement; if (/^H[2-4]$/.test(e.tagName ?? '')) { const n = +e.tagName[1], h = txt(e); if (FIN.test(h)) { passe = true; sup = n; continue } if (passe && n <= sup) passe = false; if (!passe && n === 2) { e.id = slug(h); plan.push({ id: e.id, t: h }) } } if (!passe) net.appendChild(c) }
  net.querySelectorAll('table').forEach(tb => { const w = out.createElement('div'); w.className = 'scroll'; tb.replaceWith(w); w.appendChild(tb) })
  const nl = r.parse.langlinks?.find((x: any) => x.lang === (l === 'fr' ? 'en' : 'fr')), p1 = [...net.children].find(e => e.tagName === 'P' && txt(e).length > 60)
  return { t, langue: l, resume: txt(p1), fiche, photo, html: net.innerHTML, plan, photos: photos.slice(0, 40), autres: nl ? { langue: l === 'fr' ? 'en' : 'fr', t: nl.title } : null, texte: txt(net), url: `https://${l}.wikipedia.org/wiki/${encodeURIComponent(t.replace(/ /g, '_'))}` }
}
export const lien = (t: string, l: Langue = 'fr') => `#auto-${l === 'en' ? 'en:' : ''}${encodeURIComponent(t)}`
const srcDe = (i: Element | null) => { if (!i) return ''; for (const k of ['src', 'data-src', 'data-mw-src']) { const v = i.getAttribute(k); if (v && !v.startsWith('data:')) return https(v) } return https((i.getAttribute('srcset') ?? '').split(/\s/)[0]) }
const propre = (t: string) => { try { return decodeURIComponent(t).replace(/_/g, ' ').trim() } catch { return '' } }
/** nom du fichier : lien vers sa page, attribut de la description, sinon adresse de l'image */
const fichier = (i: Element | null) => { if (!i) return ''; const h = i.closest('a')?.getAttribute('href') ?? '', r = i.getAttribute('resource') ?? '', m = (h + ' ' + r).match(/(?:Fichier|File|Image)(?::|%3A)([^?#\s]+)/i) ?? srcDe(i).match(/wikimedia\.org\/wikipedia\/[^/]+\/(?:thumb\/)?[0-9a-f]\/[0-9a-f]{2}\/([^/?#]+)/); return m ? propre(m[1]) : '' }
/** vignette de 960 px : une des largeurs standard servies par Wikimedia */
const grand = (i: Element | null) => { const s = srcDe(i); if (!/^https:\/\/[\w.-]+\.wikimedia\.org\//.test(s)) return undefined; const m = s.match(/\/(\d+)px-/); return m && +m[1] < 960 ? s.replace(/\/\d+px-/, '/960px-') : s }
/** secours : les images citées par la page, quand son texte n'en montre aucune d'exploitable */
export async function images(l: Langue, t: string): Promise<Photo[]> {
  const r = await api(l, { action: 'query', generator: 'images', titles: t, redirects: 1, gimlimit: 50, prop: 'imageinfo', iiprop: 'url|mime|size|extmetadata', iiurlwidth: 960, iiextmetadatafilter: 'Artist|LicenseShortName|ImageDescription' })
  return (r.query?.pages ?? []).map((p: any) => ({ f: p.title.replace(/^[^:]+:/, ''), x: p.imageinfo?.[0] })).filter(({ f, x }: any) => x?.thumburl && /jpe?g|webp|png/.test(x.mime) && x.width >= 500 && !HORSPHOTO.test(f)).map(({ f, x }: any) => ({ f, src: x.thumburl.replace(/\/960px-/, '/330px-'), grand: x.thumburl, legende: pur(x.extmetadata?.ImageDescription?.value, 160) ?? f.replace(/\.\w+$/, ''), auteur: pur(x.extmetadata?.Artist?.value), licence: pur(x.extmetadata?.LicenseShortName?.value), page: x.descriptionurl }))
}
const HORSPHOTO = /\.(svg|gif)$|logo|flag|drapeau|icon|\bmap\b|carte|question|disambig/i
const pur = (h?: string, n = 80) => h ? txt(new DOMParser().parseFromString(h, 'text/html').body).slice(0, n) || undefined : undefined
export async function credits(l: Langue, ph: Photo[]): Promise<Photo[]> {
  const m = new Map<string, any>(); for (let i = 0; i < ph.length; i += 40) { const r = await api(l, { action: 'query', titles: ph.slice(i, i + 40).map(p => 'File:' + p.f).join('|'), prop: 'imageinfo', iiprop: 'url|extmetadata', iiurlwidth: 960, iiextmetadatafilter: 'Artist|LicenseShortName' }); (r.query?.normalized ?? []).forEach((n: any) => m.set('n:' + n.to, n.from)); for (const p of r.query?.pages ?? []) m.set(p.title.replace(/^[^:]+:/, '').replace(/_/g, ' '), p.imageinfo?.[0]) }
  return ph.map(p => { const x = m.get(p.f); return x ? { ...p, grand: x.thumburl ?? p.grand, auteur: pur(x.extmetadata?.Artist?.value), licence: pur(x.extmetadata?.LicenseShortName?.value), page: x.descriptionurl } : p })
}
/** Pièces expliquées dans le site, repérées dans le texte d'un article. */
export const MECA: [RegExp, string, string][] = [[/turbo(compress|\b)/i, 'turbo', 'Turbo'], [/arbres? à cames|double arbre/i, 'arbre-cames', 'Arbre à cames'], [/soupape/i, 'soupape', 'Soupapes'], [/injection|injecteur/i, 'injecteur', 'Injection'], [/compresseur mécanique|compresseur volum/i, 'roue-compresseur', 'Compresseur'], [/différentiel/i, 'differentiel', 'Différentiel'], [/boîte (manuelle|automatique|de vitesses|séquent|robot)|double embrayage/i, 'boite', 'Boîte de vitesses'], [/transmission intégrale|quatre roues motrices/i, 'boite-transfert', 'Transmission intégrale'], [/McPherson|double triangulation|multibras|suspension/i, 'amortisseur', 'Suspension'], [/frein|disques? ventil/i, 'disque', 'Freinage'], [/catalyseur|catalytique/i, 'catalyseur', 'Catalyseur'], [/monocoque|châssis|autoporteuse/i, 'coque', 'Châssis']]
