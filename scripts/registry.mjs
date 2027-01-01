// What a registry.json / tagged.json entry must look like, as WindowIn's
// PluginCatalog (WindowIn.Plugin/PluginCatalog.cs) reads it. check.mjs and
// the tests use these; tagged-kind.mjs builds entries that pass them.
import { existsSync, readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"

export const KIND = "douyin-backend"
export const REPO_SELF = "WindowIn-community/WindowIn-plugin"
export const PLUGIN_ID = /^[a-z0-9][a-z0-9._-]{1,63}$/
export const REPO_NAME = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/
export const RELEASE_URL = /^https:\/\/github\.com\/([^/]+)\/([^/]+)\/releases\/download\//
export const ASSET_API_URL = /^https:\/\/api\.github\.com\/repos\/([^/]+)\/([^/]+)\/releases\/assets\/\d+$/
export const SHA256 = /^[0-9a-fA-F]{64}$/
export const ASSEMBLY_NAME = /^[A-Za-z0-9_.-]+\.dll$/

const nonEmpty = (v) => typeof v === "string" && v.trim().length > 0

// one entry of registry.json or tagged.json
export function entryProblems(e, where = "entry") {
  const out = []
  if (!e || typeof e !== "object" || Array.isArray(e)) return [`${where}: not an object`]
  if (typeof e.id !== "string" || !PLUGIN_ID.test(e.id)) out.push(`${where}: id ${JSON.stringify(e.id)} must match ${PLUGIN_ID}`)
  if (e.kind !== KIND) out.push(`${where}: kind must be "${KIND}"`)
  if (!nonEmpty(e.name)) out.push(`${where}: name is empty`)
  if (!nonEmpty(e.version)) out.push(`${where}: version is empty`)
  if (typeof e.repo !== "string" || !REPO_NAME.test(e.repo)) out.push(`${where}: repo ${JSON.stringify(e.repo)} must be owner/name`)
  else if (typeof e.url === "string") {
    const m = RELEASE_URL.exec(e.url)
    if (!m) out.push(`${where}: url must be a GitHub Release download (https://github.com/<owner>/<repo>/releases/download/...)`)
    else if (`${m[1]}/${m[2]}`.toLowerCase() !== e.repo.toLowerCase()) out.push(`${where}: url is not in repo ${e.repo}`)
  } else out.push(`${where}: url is missing`)
  if (e.apiUrl !== undefined && e.apiUrl !== null && e.apiUrl !== "") {
    const m = ASSET_API_URL.exec(e.apiUrl)
    if (!m) out.push(`${where}: apiUrl must be https://api.github.com/repos/<owner>/<repo>/releases/assets/<id>`)
    else if (typeof e.repo === "string" && `${m[1]}/${m[2]}`.toLowerCase() !== e.repo.toLowerCase()) out.push(`${where}: apiUrl is not in repo ${e.repo}`)
  }
  if (e.sha256 !== undefined && e.sha256 !== null && e.sha256 !== "" && !SHA256.test(e.sha256)) out.push(`${where}: sha256 must be 64 hex characters`)
  if (e.contract !== undefined && e.contract !== null && !Number.isInteger(e.contract)) out.push(`${where}: contract must be an integer`)
  if (e.capabilities !== undefined && (!Array.isArray(e.capabilities) || e.capabilities.some((x) => typeof x !== "string"))) out.push(`${where}: capabilities must be an array of strings`)
  if (e.summary !== undefined && (typeof e.summary !== "object" || e.summary === null || Array.isArray(e.summary) || Object.values(e.summary).some((v) => typeof v !== "string"))) out.push(`${where}: summary must be { "zh": "...", "en": "..." }`)
  if (e.icon !== undefined && typeof e.icon !== "string") out.push(`${where}: icon must be a string`)
  if (e.stars !== undefined && !Number.isInteger(e.stars)) out.push(`${where}: stars must be an integer`)
  if (e.community !== undefined && typeof e.community !== "boolean") out.push(`${where}: community must be true or false`)
  return out
}

// the whole registry.json
export function registryProblems(text) {
  let j
  try { j = JSON.parse(text) } catch (e) { return [`registry.json is not JSON: ${e.message}`] }
  const out = []
  if (!j || typeof j !== "object") return ["registry.json: not an object"]
  if (j.version !== 1) out.push(`registry.json: version must be 1`)
  if (!Array.isArray(j.plugins)) return [...out, "registry.json: plugins must be an array"]
  const seen = new Map()
  for (const e of j.plugins) {
    const where = `registry ${e && e.id ? e.id : JSON.stringify(e)}`
    out.push(...entryProblems(e, where))
    if (e && typeof e.id === "string") {
      if (seen.has(e.id.toLowerCase())) out.push(`${where}: duplicate id (also ${seen.get(e.id.toLowerCase())})`)
      else seen.set(e.id.toLowerCase(), where)
    }
  }
  return out
}

// plugin.json of a package under packages/<id>/
export function manifestProblems(m, dir) {
  const out = []
  if (!m || typeof m !== "object") return [`${dir}: plugin.json is not an object`]
  if (typeof m.id !== "string" || !PLUGIN_ID.test(m.id)) out.push(`${dir}: id ${JSON.stringify(m.id)} must match ${PLUGIN_ID}`)
  else if (m.id !== dir) out.push(`${dir}: folder name must be the plugin id (${m.id})`)
  if (m.kind !== KIND) out.push(`${dir}: kind must be "${KIND}"`)
  if (!nonEmpty(m.name)) out.push(`${dir}: name is empty`)
  if (!nonEmpty(m.version)) out.push(`${dir}: version is empty`)
  if (typeof m.assembly !== "string" || !ASSEMBLY_NAME.test(m.assembly)) out.push(`${dir}: assembly must be a .dll file name in the plugin folder`)
  if (!nonEmpty(m.entryType)) out.push(`${dir}: entryType is empty`)
  if (m.contract !== undefined && !Number.isInteger(m.contract)) out.push(`${dir}: contract must be an integer`)
  return out
}

// packages/<id>/ folders with their plugin.json read (unparseable -> error)
export function readPackages(root) {
  const out = []
  if (!existsSync(root)) return out
  for (const name of readdirSync(root, { withFileTypes: true })) {
    if (!name.isDirectory()) continue
    const dir = join(root, name.name)
    const file = join(dir, "plugin.json")
    if (!existsSync(file)) { out.push({ name: name.name, dir, error: "plugin.json is missing" }); continue }
    try {
      out.push({ name: name.name, dir, manifest: JSON.parse(readFileSync(file, "utf8").replace(/^\uFEFF/, "")) })
    } catch (e) {
      out.push({ name: name.name, dir, error: `plugin.json is not JSON: ${e.message}` })
    }
  }
  return out
}
