import test from "node:test"
import assert from "node:assert/strict"
import { entryProblems, manifestProblems, registryProblems } from "./registry.mjs"
import { entryFrom } from "./tagged-kind.mjs"
import { searchTagged } from "./tagged-search.mjs"

const good = {
  id: "win.example.backend",
  name: "Example",
  author: "someone",
  kind: "douyin-backend",
  version: "1.2.3",
  repo: "someone/example-plugin",
  asset: "win.example.backend-1.2.3.zip",
  url: "https://github.com/someone/example-plugin/releases/download/v1.2.3/win.example.backend-1.2.3.zip",
  apiUrl: "https://api.github.com/repos/someone/example-plugin/releases/assets/42",
  sha256: "a".repeat(64),
  size: 100,
  contract: 1,
  capabilities: ["login"],
  summary: { zh: "例子", en: "example" },
  stars: 3,
  community: true,
}

test("a good entry has no problems", () => {
  assert.deepEqual(entryProblems(good), [])
})

test("an entry from another repository's release is refused", () => {
  assert.ok(entryProblems({ ...good, url: "https://github.com/other/repo/releases/download/v1/x.zip" }).length > 0)
  assert.ok(entryProblems({ ...good, apiUrl: "https://api.github.com/repos/other/repo/releases/assets/42" }).length > 0)
  assert.ok(entryProblems({ ...good, url: "https://example.com/x.zip" }).length > 0)
})

test("bad ids, kinds, sha256 and contracts are refused", () => {
  assert.ok(entryProblems({ ...good, id: "Bad Id" }).length > 0)
  assert.ok(entryProblems({ ...good, kind: "other" }).length > 0)
  assert.ok(entryProblems({ ...good, sha256: "xyz" }).length > 0)
  assert.ok(entryProblems({ ...good, contract: "1" }).length > 0)
})

test("registryProblems wants version 1 and unique ids", () => {
  assert.deepEqual(registryProblems(JSON.stringify({ version: 1, plugins: [good] })), [])
  assert.ok(registryProblems(JSON.stringify({ version: 2, plugins: [good] })).length > 0)
  assert.ok(registryProblems(JSON.stringify({ version: 1, plugins: [good, good] })).length > 0)
  assert.ok(registryProblems("not json").length > 0)
})

test("manifestProblems checks plugin.json and the folder name", () => {
  const m = { id: "win.example.backend", kind: "douyin-backend", name: "Example", version: "1.2.3", assembly: "Example.dll", entryType: "Example.Plugin" }
  assert.deepEqual(manifestProblems(m, "win.example.backend"), [])
  assert.ok(manifestProblems(m, "other-folder").length > 0)
  assert.ok(manifestProblems({ ...m, assembly: "../Example.dll" }, "win.example.backend").length > 0)
  assert.ok(manifestProblems({ ...m, kind: "x" }, "win.example.backend").length > 0)
})

test("entryFrom builds an entry from a repository, its plugin.json and its latest release", () => {
  const repo = { full_name: "someone/example-plugin", stargazers_count: 7, default_branch: "main", owner: { login: "someone" } }
  const manifest = { id: "win.example.backend", kind: "douyin-backend", name: "Example", version: "1.2.3", description: "example", capabilities: ["login"], contract: 1, icon: "icon.png" }
  const release = {
    assets: [
      { name: "win.example.backend-1.2.3.zip", browser_download_url: "https://github.com/someone/example-plugin/releases/download/v1.2.3/win.example.backend-1.2.3.zip", size: 100, digest: "sha256:" + "b".repeat(64), url: "https://api.github.com/repos/someone/example-plugin/releases/assets/42" },
    ],
  }
  const e = entryFrom(repo, manifest, release)
  assert.ok(e)
  assert.equal(e.id, "win.example.backend")
  assert.equal(e.stars, 7)
  assert.equal(e.community, true)
  assert.equal(e.sha256, "b".repeat(64))
  assert.equal(e.apiUrl, "https://api.github.com/repos/someone/example-plugin/releases/assets/42")
  assert.equal(e.icon, "https://raw.githubusercontent.com/someone/example-plugin/main/icon.png")
  assert.deepEqual(entryProblems(e), [])
  // no release zip -> no entry
  assert.equal(entryFrom(repo, manifest, { assets: [] }), null)
  // zip from another repository -> no entry
  assert.equal(entryFrom(repo, manifest, { assets: [{ name: "win.example.backend-1.2.3.zip", browser_download_url: "https://github.com/other/repo/releases/download/v1/x.zip" }] }), null)
})

test("searchTagged pages a small result and splits a big one by stars", async () => {
  const asked = []
  const repo = (i, stars) => ({ full_name: `o/r${i}`, stargazers_count: stars, default_branch: "main", owner: { login: "o" } })
  const fakeFetch = async (url) => {
    const u = new URL(url)
    const q = u.searchParams.get("q")
    asked.push(q)
    const pageNo = Number(u.searchParams.get("page") || "1")
    let body
    if (q === "topic:windowin-plugin archived:false fork:false") body = { total_count: 2, items: pageNo === 1 ? [repo(1, 5), repo(2, 1)] : [] }
    else if (q.endsWith(" stars:0")) body = { total_count: 0, items: [] }
    else if (q.endsWith(" stars:>0")) body = { total_count: 1, items: [repo(3, 9)] }
    else body = { total_count: 0, items: [] }
    return { ok: true, status: 200, headers: new Headers(), json: async () => body }
  }
  const items = await searchTagged({ fetch: fakeFetch, headers: {}, now: () => Date.now() })
  assert.deepEqual(items.map((x) => x.full_name), ["o/r1", "o/r2"])
  assert.ok(asked.every((q) => q.startsWith("topic:windowin-plugin")))

  // over the cap: the query is split by stars
  asked.length = 0
  const big = async (url) => {
    const q = new URL(url).searchParams.get("q")
    asked.push(q)
    if (q === "topic:windowin-plugin archived:false fork:false") return { ok: true, status: 200, headers: new Headers(), json: async () => ({ total_count: 1001, items: [] }) }
    if (q.endsWith(" stars:0")) return { ok: true, status: 200, headers: new Headers(), json: async () => ({ total_count: 1, items: [repo(1, 0)] }) }
    if (q.endsWith(" stars:>0")) return { ok: true, status: 200, headers: new Headers(), json: async () => ({ total_count: 1, items: [repo(2, 3)] }) }
    return { ok: true, status: 200, headers: new Headers(), json: async () => ({ total_count: 0, items: [] }) }
  }
  const split = await searchTagged({ fetch: big, headers: {}, now: () => Date.now() })
  assert.deepEqual(split.map((x) => x.full_name), ["o/r2", "o/r1"])
  assert.ok(asked.some((q) => q.endsWith("stars:0")))
  assert.ok(asked.some((q) => q.endsWith("stars:>0")))
})
