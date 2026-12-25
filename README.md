# Point mort haut

Site interactif d'apprentissage de la mécanique automobile. React 18, TypeScript, Three.js, Vite.

    npm install
    npm run dev      # développement
    npm run build    # production, dans dist/
    npm run seed     # génère db/seed.sql et le vérifie dans PostgreSQL embarqué (PGlite)

## Structure

| Dossier | Rôle |
|---|---|
| `src/data` | Véhicules, moteurs, fiches, tuning, pannes, cours. Aucune dépendance à l'interface. |
| `src/three/engine.ts` | Moteur paramétrique : alésage, course, cylindres, angle, ordre d'allumage → géométrie et cinématique. |
| `src/three/body.ts`, `car.ts` | Carrosserie paramétrique aux cotes réelles et assemblage du véhicule. |
| `src/three/organs.ts`, `turbo.ts` | Boîtes, différentiel, frein, suspension, turbo. |
| `src/three/stage.ts` | Scène unique : vues, sélection, coupe, éclaté, démontage, circuits. |
| `src/three/glb.ts` | Chargeur pour de vrais modèles GLB, avec la convention de nommage des pièces. |
| `src/ui` | Pages React. |
| `db/schema.sql` | Schéma PostgreSQL complet. |

## Ajouter un véhicule

1. Ajouter le moteur dans `ENGINES` s'il n'existe pas, puis le véhicule dans `VEHICLES` (`src/data/vehicles.ts`).
2. Mettre `null` pour toute donnée non vérifiée, et au moins une source.
3. `shape` règle le gabarit 3D : porte-à-faux, base de pare-brise, début et fin de toit, etc. (mètres depuis le nez).

Moteur 3D, démontage, banc, compatibilités et pannes sont alors dérivés automatiquement.

## Brancher un modèle GLB sous licence

`loadGlb(url, clé)` attend un nœud par pièce, avec les extras glTF `{ part, label, explode, step, shell, skin }`.
`part` est un identifiant de `src/data/parts.ts`. Unités en mètres, +X vers l'avant, +Y vers le haut. Renseigner `glb_url` et `glb_license` en base : le schéma refuse un modèle sans licence.

## Passer à Next.js

`src/data` et `src/three` se reprennent tels quels. Les pages de `src/ui` deviennent des composants clients, `src/data` est remplacé par des requêtes sur le schéma SQL, et `store.ts` par une API avec authentification.

## Limites connues

Carrosseries et implantations simplifiées, organes détaillés génériques, estimations de puissance non mesurées, dix véhicules démontables. Le détail est affiché dans la page Sources du site.

## Les dix voitures

- `src/data/real.ts` : modèle, auteur, licence et écarts connus pour chaque véhicule.
- `src/three/real.ts` : carrosserie et habitacle du modèle tiers, mécanique paramétrique dessous (`under`), options de l'atelier. Si le GLB ne se charge pas, la page revient au gabarit paramétrique.
- `modeles-glb/*.glb`, convertis en `public/models/*.json` par `node scripts/pack.mjs` (l'hébergeur refuse les .glb) : un nœud par pièce, extras `{ id, s, b }` (pièce, position, boîte englobante). Mètres, +X vers l'avant.
- `tools/modeles/` : préparation des fichiers. `norm.mjs` remet à plat et oriente, `bake.mjs` découpe en pièces, allège et exporte. Dépendances : @gltf-transform/core, functions, extensions, meshoptimizer, draco3dgltf, sharp. Les chemins d'entrée sont à adapter.
- `src/three/realistic.ts` : fichiers GLB ouverts par l'utilisateur.

Les modèles sont sous CC BY 4.0 selon leur page d'origine. Garder les crédits visibles. L'origine réelle de certains modèles n'est pas vérifiable : usage privé recommandé.

## Autowiki et bibliothèque 3D

- `src/data/wiki.ts` : marques, modèles, articles, photos et crédits lus en direct sur Wikipédia (API MediaWiki publique), nettoyés avant affichage. Rien n'est stocké.
- `src/three/biblio.ts`, `public/biblio.json` : 375 voitures chargées à la demande depuis le dépôt GitHub pedrosoandre/carros, figé sur une révision. `r` = modèle à retourner, `l` = longueur en mètres. Vignettes dans `public/biblio/`.
- `src/three/vrai.ts`, `public/organes/` : moteurs et organes modélisés par des tiers. `src/data/i4.json` : cinématique et noms des 211 pièces (Engine Atlas).
- `src/three/env.ts`, `public/env/` : décors photographiés Poly Haven (CC0).

## Cinéma

- `src/three/v8.ts` : V8 biturbo à turbos dans le V, vilebrequin en croix, ordre 1-3-7-2-6-5-4-8. Aussi dans « Démonter, Moteurs réalistes ».
- `src/three/cine.ts` : séquence de 56 s. `CHAP` = textes, `P` = états animés, `REGIME` = régime moteur, `PLANS` = caméras. Tout dépend du temps `t`.
- `src/ui/Cinema.tsx` : commandes, couleurs et son synthétisé.

## Site en ligne

GitHub Pages sert la racine de la branche `main` : `index.html`, `assets/`, `cars/`, `models/`, `env/`, `organes/`, `biblio/`, `cinema.webp` et `biblio.json` sont générés, ne pas les modifier à la main. Le code est dans `code-source/` (les chemins cités plus haut partent de ce dossier). Pour régénérer :

```
cd code-source
npm install
node scripts/pack.mjs
npx vite build
cp -r dist/* ..
```
