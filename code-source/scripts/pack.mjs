// Les pages hébergées refusent les .glb : on les livre en JSON (tableau de blocs base64).
import fs from 'fs'
let t = fs.readFileSync('src/data/real.ts', 'utf8'); fs.mkdirSync('public/models', { recursive: true })
for (const f of fs.readdirSync('modeles-glb')) { const k = f.replace('.glb', ''), b = fs.readFileSync('modeles-glb/' + f), l = []; for (let i = 0; i < b.length; i += 786432) l.push(b.subarray(i, i + 786432).toString('base64')); const s = JSON.stringify(l); fs.writeFileSync(`public/models/${k}.json`, s); t = t.replace(new RegExp(`(f: '${k}', o: )\\d+`), '$1' + s.length) }
fs.writeFileSync('src/data/real.ts', t)
