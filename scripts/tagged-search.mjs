// GitHub's search for the repositories tagged windowin-plugin, asked in
// slices under its cap (one query gives 1000 results at most, whatever its
// total_count says): a query with CAP or more is split into stars:0 and
// stars:>0, and a slice still that big is cut by when its repositories were
// created (created:A..B, both ends included) until each slice is under the
// cap. Each repository once, the most starred first.
export const TOPIC = "windowin-plugin"
export const QUERY = `topic:${TOPIC} archived:false fork:false`
export const CAP = 1000
export const PER_PAGE = 100
export const LIMIT_WAIT = 65_000
const SEC = 1000
const EPOCH = Date.UTC(2008, 0, 1) // GitHub opened in 2008

const sleep = (ms) => new Promise((f) => setTimeout(f, ms))
const iso = (ms) => new Date(ms).toISOString().replace(/\.\d{3}Z$/, "Z")

// when a refused answer says GitHub's rate limit lifts, or null when the
// refusal isn't the rate limit's
export function limitedUntil(r, now) {
  if (r.status !== 403 && r.status !== 429) return null
  const after = Number(r.headers.get("retry-after"))
  if (r.headers.get("retry-after") && Number.isFinite(after)) return now + after * SEC
  const reset = Number(r.headers.get("x-ratelimit-reset"))
  if (r.headers.get("x-ratelimit-remaining") === "0" && Number.isFinite(reset) && reset > 0) return reset * SEC
  return null
}

// Every repository GitHub's search finds tagged, each once, the most starred
// first. A first page that doesn't answer throws.
//   fetch:   the fetch to ask with (fetch(url, {headers, signal}))
//   headers: sent with every search
//   wait:    waits ms (a rate limit lifting, a 5xx asked again)
//   now:     the clock, in ms
export async function searchTagged({ fetch: ask = fetch, headers = {}, api = "https://api.github.com", wait = sleep, now = Date.now, limitWait = LIMIT_WAIT } = {}) {
  async function page(q, n) {
    const u = `${api}/search/repositories?${new URLSearchParams({ q, sort: "stars", order: "desc", per_page: String(PER_PAGE), page: String(n) })}`
    let waited = false
    for (let tries = 0; ; tries++) {
      let r
      try {
        r = await ask(u, { headers, signal: AbortSignal.timeout(30000) })
      } catch (e) {
        if (tries < 2) { await wait(SEC * (tries + 1)); continue }
        throw e
      }
      if (r.ok) return await r.json()
      const until = limitedUntil(r, now())
      if (until !== null && !waited && until - now() <= limitWait) { waited = true; await wait(Math.max(0, until - now()) + 1000); continue }
      if (r.status >= 500 && tries < 2) { await wait(SEC * (tries + 1)); continue }
      throw new Error(`${u}: ${r.status}`)
    }
  }

  // every page of q when its total is under the cap, else null
  async function all(q) {
    const first = await page(q, 1)
    const total = Number(first.total_count) || 0
    if (total === 0) return []
    if (total > CAP) return null
    const items = [...(first.items || [])]
    const pages = Math.ceil(total / PER_PAGE)
    for (let n = 2; n <= pages; n++) items.push(...((await page(q, n)).items || []))
    return items
  }

  async function sliced(q, lo, hi, depth) {
    const items = await all(q)
    if (items) return items
    if (depth > 24) throw new Error(`too many repositories for ${q}`)
    if (!/\bstars:/.test(q)) {
      return [...(await sliced(`${q} stars:0`, lo, hi, depth + 1)), ...(await sliced(`${q} stars:>0`, lo, hi, depth + 1))]
    }
    if (hi - lo <= SEC) throw new Error(`too many repositories created at ${iso(lo)} for ${q}`)
    const mid = lo + Math.floor((hi - lo) / 2 / SEC) * SEC
    return [
      ...(await sliced(`${q} created:${iso(lo)}..${iso(mid)}`, lo, mid, depth + 1)),
      ...(await sliced(`${q} created:${iso(mid + SEC)}..${iso(hi)}`, mid + SEC, hi, depth + 1)),
    ]
  }

  const items = await sliced(QUERY, EPOCH, now(), 0)
  const seen = new Map()
  for (const it of items) {
    if (it && typeof it.full_name === "string") seen.set(it.full_name.toLowerCase(), it)
  }
  return [...seen.values()].sort((a, b) => (b.stargazers_count || 0) - (a.stargazers_count || 0))
}
