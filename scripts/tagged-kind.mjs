// What a tagged repository's plugin.json and latest release become in
// tagged.json: an entry of the shape registry.json holds (registry.mjs).
export const TOPIC = "windowin-plugin"
export const ID = /^[a-z0-9][a-z0-9._-]{1,63}$/
export const KIND = "douyin-backend"
export const RELEASE_URL = /^https:\/\/github\.com\/([^/]+)\/([^/]+)\/releases\/download\//
export const ASSET_API_URL = /^https:\/\/api\.github\.com\/repos\/([^/]+)\/([^/]+)\/releases\/assets\/\d+$/

// a description from plugin.json, single line, at most 300 characters
export const ownSummary = (said) => (typeof said === "string" ? said.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 300) : "")

// an icon from plugin.json: an https URL, or a file in the repository
export const ownIcon = (said, repo, branch) => {
  if (typeof said !== "string") return ""
  const ic = said.trim()
  if (!ic) return ""
  if (/^https:\/\//i.test(ic)) return ic
  if (ic.includes("..") || ic.includes("\\")) return ""
  return `https://raw.githubusercontent.com/${repo}/${branch || "main"}/${ic.replace(/^\.?\//, "")}`
}

// repo: a repository from GitHub's search; manifest: its plugin.json;
// release: its latest release (or null). Returns the entry, or null when the
// repository isn't a usable plugin.
export function entryFrom(repo, manifest, release) {
  if (!manifest || typeof manifest !== "object") return null
  const { id, kind, version } = manifest
  if (typeof id !== "string" || !ID.test(id) || kind !== KIND) return null
  if (typeof version !== "string" || !version.trim()) return null
  const name = repo && typeof repo.full_name === "string" ? repo.full_name : ""
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(name)) return null
  const assets = release && Array.isArray(release.assets) ? release.assets : []
  const want = `${id}-${version}.zip`
  const a = assets.find((x) => x && x.name === want) || assets.find((x) => x && typeof x.name === "string" && x.name.toLowerCase().endsWith(".zip"))
  if (!a || typeof a.browser_download_url !== "string") return null
  const m = RELEASE_URL.exec(a.browser_download_url)
  if (!m || `${m[1]}/${m[2]}`.toLowerCase() !== name.toLowerCase()) return null
  const digest = typeof a.digest === "string" && a.digest.toLowerCase().startsWith("sha256:") ? a.digest.slice(7).toLowerCase() : ""
  const api = typeof a.url === "string" && ASSET_API_URL.test(a.url) ? a.url : ""
  const owner = repo && repo.owner && typeof repo.owner.login === "string" ? repo.owner.login : ""
  return {
    id,
    name: typeof manifest.name === "string" && manifest.name.trim() ? manifest.name.trim() : id,
    author: typeof manifest.author === "string" ? manifest.author : owner,
    kind,
    version,
    repo: name,
    asset: a.name,
    url: a.browser_download_url,
    apiUrl: api,
    sha256: digest,
    size: typeof a.size === "number" ? a.size : 0,
    contract: Number.isInteger(manifest.contract) ? manifest.contract : null,
    capabilities: Array.isArray(manifest.capabilities) ? manifest.capabilities.filter((x) => typeof x === "string").slice(0, 16) : [],
    icon: ownIcon(manifest.icon, name, repo && repo.default_branch),
    summary: { zh: ownSummary(manifest.description), en: "" },
    stars: typeof repo.stargazers_count === "number" ? repo.stargazers_count : 0,
    community: true,
  }
}
