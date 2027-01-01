// Builds tagged.json for the `dist` branch: the repositories on GitHub tagged
// with the windowin-plugin topic, read as WindowIn's PluginCatalog reads them.
//   GITHUB_TOKEN=... node scripts/tagged.mjs <folder with the dist branch checked out>
// tagged.json holds {version: 1, generated, plugins: [entry...]}, most starred first.
// A repository whose plugin.json or latest release can't be read this time stays
// as the last file had it; repositories the search didn't name are kept too.
import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"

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

const ID = /^[a-z0-9][a-z0-9._-]{1,63}$/
const REPO = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/
const RELEASE = /^https:\/\/github\.com\/([^/]+)\/([^/]+)\/releases\/download\//

async function search() {
  const items = []
  for (let page = 1; page <= 10; page++) {
    const j = await get(`https://api.github.com/search/repositories?q=topic:windowin-plugin&sort=stars&order=desc&per_page=100&page=${page}`)
    if (!j || !Array.isArray(j.items)) break
    items.push(...j.items)
    if (j.items.length < 100) break
  }
  return items
}

const ownSummary = (said) => (typeof said === "string" ? said.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 300) : "")

const repos = await search()
const plugins = []
const seen = new Set()
for (const r of repos) {
  const repo = r && typeof r.full_name === "string" ? r.full_name : ""
  if (!REPO.test(repo)) continue
  const key = repo.toLowerCase()
  seen.add(key)
  const keepOld = () => {
    const old = before.get(key)
    if (old && typeof old.id === "string" && typeof old.url === "string") plugins.push(old)
  }

  const manifest = await get(`https://api.github.com/repos/${repo}/contents/plugin.json`)
  if (manifest === undefined) { keepOld(); continue }
  if (!manifest || typeof manifest.content !== "string") { keepOld(); continue }
  let m
  try {
    m = JSON.parse(Buffer.from(manifest.content, "base64").toString("utf8").replace(/^\uFEFF/, ""))
  } catch { keepOld(); continue }
  if (!m || typeof m.id !== "string" || !ID.test(m.id) || m.kind !== "douyin-backend" || typeof m.version !== "string" || !m.version) { keepOld(); continue }

  const rel = await get(`https://api.github.com/repos/${repo}/releases/latest`)
  if (rel === undefined) { keepOld(); continue }
  const assets = rel && Array.isArray(rel.assets) ? rel.assets : []
  const want = `${m.id}-${m.version}.zip`
  const a = assets.find((x) => x && x.name === want) || assets.find((x) => x && typeof x.name === "string" && x.name.toLowerCase().endsWith(".zip"))
  if (!a || typeof a.browser_download_url !== "string") { keepOld(); continue }
  const mm = RELEASE.exec(a.browser_download_url)
  if (!mm || `${mm[1]}/${mm[2]}`.toLowerCase() !== key) { keepOld(); continue }

  const digest = typeof a.digest === "string" && a.digest.toLowerCase().startsWith("sha256:") ? a.digest.slice(7).toLowerCase() : ""
  let icon = ""
  if (typeof m.icon === "string" && m.icon.trim()) {
    const ic = m.icon.trim()
    if (/^https:\/\//i.test(ic)) icon = ic
    else if (!ic.includes("..") && !ic.includes("\\")) icon = `https://raw.githubusercontent.com/${repo}/${r.default_branch || "main"}/${ic.replace(/^\.?\//, "")}`
  }
  plugins.push({
    id: m.id,
    name: typeof m.name === "string" && m.name ? m.name : m.id,
    author: typeof m.author === "string" ? m.author : (r.owner && r.owner.login) || "",
    kind: m.kind,
    version: m.version,
    repo,
    asset: a.name,
    url: a.browser_download_url,
    apiUrl: typeof a.url === "string" && /^https:\/\/api\.github\.com\/repos\/[^/]+\/[^/]+\/releases\/assets\/\d+$/.test(a.url) ? a.url : "",
    sha256: digest,
    size: typeof a.size === "number" ? a.size : 0,
    contract: Number.isInteger(m.contract) ? m.contract : null,
    capabilities: Array.isArray(m.capabilities) ? m.capabilities.filter((x) => typeof x === "string").slice(0, 16) : [],
    icon,
    summary: { zh: ownSummary(m.description), en: "" },
    stars: typeof r.stargazers_count === "number" ? r.stargazers_count : 0,
    community: true,
  })
}

for (const [key, old] of before) {
  if (!seen.has(key) && typeof old.id === "string" && typeof old.url === "string") plugins.push(old)
}
plugins.sort((a, b) => (b.stars || 0) - (a.stars || 0))
writeFileSync(file, JSON.stringify({ version: 1, generated: new Date().toISOString(), plugins }, null, 2) + "\n")
console.log(`tagged: ${plugins.length} plugins`)
