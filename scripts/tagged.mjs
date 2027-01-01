// Builds tagged.json for the `dist` branch: the repositories on GitHub tagged
// with the windowin-plugin topic, read as WindowIn's PluginCatalog reads them.
//   GITHUB_TOKEN=... node scripts/tagged.mjs <folder with the dist branch checked out>
// tagged.json holds {version: 1, generated, plugins: [entry...]}, most starred
// first. A repository whose plugin.json or latest release can't be read this
// time stays as the last file had it; repositories the search didn't name are
// kept too.
import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { entryFrom } from "./tagged-kind.mjs"
import { entryProblems } from "./registry.mjs"
import { searchTagged } from "./tagged-search.mjs"

const out = process.argv[2]
if (!out) {
  console.error("usage: node scripts/tagged.mjs <folder with the dist branch checked out>")
  process.exit(2)
}
const file = join(out, "tagged.json")
let last = []
try {
  const was = JSON.parse(readFileSync(file, "utf8"))
  if (was && Array.isArray(was.plugins)) last = was.plugins
} catch {}
const before = new Map(last.filter((p) => p && typeof p.repo === "string").map((p) => [p.repo.toLowerCase(), p]))

const token = process.env.GITHUB_TOKEN || ""
const headers = {
  "User-Agent": "windowin-community-tagged",
  Accept: "application/vnd.github+json",
  ...(token ? { Authorization: `Bearer ${token}` } : {}),
}

// undefined = the request failed (caller keeps the last entry); null = 404 (gone)
async function get(url) {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(url, { headers, signal: AbortSignal.timeout(30000) })
      if (r.status === 404) return null
      if (r.ok) return r.json()
      if (r.status === 403 || r.status === 429) await new Promise((f) => setTimeout(f, 4000 * (i + 1)))
    } catch {}
  }
  return undefined
}

const repos = await searchTagged({ headers })
const plugins = []
const seen = new Set()
for (const r of repos) {
  const repo = r && typeof r.full_name === "string" ? r.full_name : ""
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo)) continue
  const key = repo.toLowerCase()
  seen.add(key)
  const keepOld = () => {
    const old = before.get(key)
    if (old && typeof old.id === "string" && typeof old.url === "string" && entryProblems(old).length === 0) plugins.push(old)
  }

  const manifest = await get(`https://api.github.com/repos/${repo}/contents/plugin.json`)
  if (manifest === undefined || manifest === null || typeof manifest.content !== "string") { keepOld(); continue }
  let m
  try {
    m = JSON.parse(Buffer.from(manifest.content, "base64").toString("utf8").replace(/^\uFEFF/, ""))
  } catch { keepOld(); continue }
  const rel = await get(`https://api.github.com/repos/${repo}/releases/latest`)
  if (rel === undefined) { keepOld(); continue }
  const entry = entryFrom(r, m, rel)
  if (entry && entryProblems(entry).length === 0) plugins.push(entry)
  else keepOld()
}
for (const [key, old] of before) {
  if (!seen.has(key) && typeof old.id === "string" && typeof old.url === "string" && entryProblems(old).length === 0) plugins.push(old)
}
plugins.sort((a, b) => (b.stars || 0) - (a.stars || 0))
writeFileSync(file, JSON.stringify({ version: 1, generated: new Date().toISOString(), plugins }, null, 2) + "\n")
console.log(`tagged: ${plugins.length} plugins`)
