// Loads seed/catalog.json into Convex with the catalog:seed internal mutation.
// Safe to run again. Extra arguments go to `convex run`, e.g. `--prod`.
//
//   npm run seed:catalog            (dev deployment)
//   npm run seed:catalog -- --prod  (production: ask first)
//
// Runs the Convex CLI through node rather than npx, because the seed is larger
// than the Windows command-line limit of npx.cmd.
import { execFileSync } from "node:child_process"
import fs from "node:fs"
import { createRequire } from "node:module"
import path from "node:path"

const require = createRequire(import.meta.url)
const cli = path.join(path.dirname(require.resolve("convex/package.json")), "bin", "main.js")
const args = fs.readFileSync("seed/catalog.json", "utf8")
execFileSync(process.execPath, [cli, "run", "catalog:seed", args, ...process.argv.slice(2)], { stdio: "inherit" })
