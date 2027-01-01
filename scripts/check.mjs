// Checks registry.json and the packages under packages/ before a pull
// request is merged: the shape WindowIn's PluginCatalog reads, every package's
// plugin.json, and that registry.json and packages/ agree on the entries that
// point at this repository. Signs in to nothing and sends no request.
//   node scripts/check.mjs [<package>]
import { existsSync, readFileSync } from "node:fs"
import { join, resolve } from "node:path"
import { manifestProblems, readPackages, registryProblems, REPO_SELF } from "./registry.mjs"

const root = resolve(import.meta.dirname, "..")
const only = process.argv[2]
let failed = 0
const report = (name, problems = []) => {
  if (problems.length) failed++
  console.log(problems.length ? `✗ ${name}\n  ${problems.join("\n  ")}` : `✓ ${name}`)
}

// 1. registry.json itself
const registryFile = join(root, "registry.json")
if (!existsSync(registryFile)) {
  console.error("✗ registry\n  registry.json is missing")
  process.exit(1)
}
const registryText = readFileSync(registryFile, "utf8")
const regProblems = registryProblems(registryText)
report("registry", regProblems)
const registry = regProblems.length ? { plugins: [] } : JSON.parse(registryText)

// 2. packages/<id>/plugin.json
const pkgs = readPackages(join(root, "packages"))
const pkgProblems = []
for (const p of pkgs) {
  if (only && p.name !== only) continue
  if (p.error) { pkgProblems.push(`${p.name}: ${p.error}`); continue }
  pkgProblems.push(...manifestProblems(p.manifest, p.name))
  const assembly = p.manifest && p.manifest.assembly
  if (typeof assembly === "string" && !existsSync(join(p.dir, assembly))) {
    pkgProblems.push(`${p.name}: assembly ${assembly} is not in packages/${p.name}/`)
  }
}
report("packages", pkgProblems)

// 3. registry.json and packages/ agree on the entries that live in this repository
const cross = []
const byId = new Map(registry.plugins.filter((e) => e && typeof e.id === "string").map((e) => [e.id.toLowerCase(), e]))
for (const p of pkgs) {
  if (only && p.name !== only) continue
  const entry = byId.get(p.name.toLowerCase())
  if (!entry) { cross.push(`${p.name}: packages/${p.name}/ is not listed in registry.json`); continue }
  if (String(entry.repo).toLowerCase() !== REPO_SELF.toLowerCase()) { cross.push(`${p.name}: registry entry repo is ${entry.repo}, expected ${REPO_SELF}`); continue }
  if (p.manifest && entry.version !== p.manifest.version) cross.push(`${p.name}: registry version ${entry.version} != plugin.json version ${p.manifest.version}`)
}
for (const e of registry.plugins) {
  if (!e || typeof e.repo !== "string") continue
  if (e.repo.toLowerCase() !== REPO_SELF.toLowerCase()) continue
  if (!pkgs.some((p) => p.name.toLowerCase() === String(e.id).toLowerCase())) cross.push(`${e.id}: registry entry points at ${REPO_SELF} but packages/${e.id}/ is missing`)
}
report("registry ↔ packages", cross)

if (failed) {
  console.error(`\n${failed} check(s) failed`)
  process.exit(1)
}
console.log("\nall checks passed")
