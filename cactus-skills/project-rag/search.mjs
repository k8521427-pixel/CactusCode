// CactusCode mini-model: local TF-IDF search over a project, no downloads, no API.
// Usage: node search.mjs "query" [projectDir]
import { readdirSync, readFileSync, statSync, mkdirSync, writeFileSync, existsSync } from 'node:fs'
import { join, extname, relative } from 'node:path'
import { homedir } from 'node:os'
import { createHash } from 'node:crypto'
const query = process.argv[2] || ''
const root = process.argv[3] || process.cwd()
if (!query) { console.error('usage: node search.mjs "query" [projectDir]'); process.exit(1) }
const EXT = new Set(['.ts','.tsx','.js','.jsx','.mjs','.cjs','.py','.cs','.java','.kt','.go','.rs','.md','.txt','.json','.yml','.yaml','.toml','.html','.css','.sh','.ps1','.bat','.xml','.gradle'])
const SKIP = new Set(['node_modules','.git','dist','build','lib','target','bin','obj','.next','coverage'])
const files = []
;(function walk(dir, depth) {
  if (depth > 8 || files.length > 4000) return
  let names; try { names = readdirSync(dir) } catch { return }
  for (const name of names) {
    if (SKIP.has(name) || name.startsWith('.')) continue
    const p = join(dir, name)
    let st; try { st = statSync(p) } catch { continue }
    if (st.isDirectory()) walk(p, depth + 1)
    else if (EXT.has(extname(name).toLowerCase()) && st.size < 512 * 1024) files.push(p)
  }
})(root, 0)
const tok = s => s.toLowerCase().match(/[a-zа-яё0-9_]{2,}/gi) || []
const chunks = []
for (const f of files) {
  let text; try { text = readFileSync(f, 'utf8') } catch { continue }
  const lines = text.split('\n')
  for (let i = 0; i < lines.length; i += 40) {
    const body = lines.slice(i, i + 40).join('\n')
    if (body.trim().length < 20) continue
    chunks.push({ file: relative(root, f), line: i + 1, body, tf: null })
  }
}
const df = new Map()
for (const c of chunks) {
  c.tf = new Map()
  for (const w of tok(c.body)) c.tf.set(w, (c.tf.get(w) || 0) + 1)
  for (const w of c.tf.keys()) df.set(w, (df.get(w) || 0) + 1)
}
const idf = w => Math.log(1 + chunks.length / (1 + (df.get(w) || 0)))
const q = tok(query)
const scored = chunks.map(c => {
  let s = 0
  for (const w of q) s += (c.tf.get(w) || 0) * idf(w)
  return { c, s: s / Math.sqrt(c.body.length / 100 + 1) }
}).filter(x => x.s > 0).sort((a, b) => b.s - a.s).slice(0, 5)
// cache index summary for reuse/inspection
try {
  const dir = join(homedir(), '.cactuscode', 'project-rag'); mkdirSync(dir, { recursive: true })
  const key = createHash('sha1').update(root).digest('hex').slice(0, 12)
  writeFileSync(join(dir, key + '.json'), JSON.stringify({ root, files: files.length, chunks: chunks.length, at: new Date().toISOString() }))
} catch {}
console.log(`index: ${files.length} files, ${chunks.length} chunks`)
for (const { c, s } of scored) console.log(`\n=== ${c.file}:${c.line} (score ${s.toFixed(2)})\n${c.body.slice(0, 1200)}`)
if (!scored.length) console.log('ничего не нашлось')
