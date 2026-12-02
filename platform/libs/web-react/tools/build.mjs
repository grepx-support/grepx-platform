// Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
// This file is part of the GrepX platform and is proprietary and confidential.
// Unauthorised copying, use, modification or distribution is strictly prohibited.

// The one way every product builds its React screens (R-8): esbuild, ESM, code split, /assets/* left to the browser (the shell
// and the kit it already has), minified, written into apps/web/modules/react/ and COMMITTED - servers never need Node.
// React is resolved from the product's node_modules, also for this package's files, so a page has one React; the product
// hands in its own esbuild (this package has no node_modules of its own).
import { readFileSync, readdirSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SCRIPT_WORKER = fileURLToPath(new URL("../src/script/worker.js", import.meta.url));

/** The script worker (user scripts run there, cut off from the network) built to text, for the page to start from a blob. */
async function workerSource(esbuild, root) {
  const r = await esbuild.build({ entryPoints: [SCRIPT_WORKER], bundle: true, write: false, format: "esm", platform: "browser", target: ["es2022"],
    minify: true, legalComments: "none", absWorkingDir: root, nodePaths: [path.join(root, "node_modules")], preserveSymlinks: true, logLevel: "warning" });
  return r.outputFiles[0].text;
}

/** A stylesheet with the files it @imports put in place (recursively, each once): CSS imported as text is injected into
 * the page as a <style>, where a relative @import would point at the page's address and fail (Glide Data Grid's
 * dist/index.css is nothing but @imports). Pure apart from reading files. */
export function inlineCss(file, seen = new Set()) {
  if (seen.has(file)) return "";
  seen.add(file);
  return readFileSync(file, "utf8").replace(/@import\s+(?:url\()?\s*["']([^"')]+)["']\s*\)?\s*;/g, (all, rel) =>
    (/^(https?:)?\/\//.test(rel) ? all : inlineCss(path.resolve(path.dirname(file), rel), seen)));
}

const cssAsText = { name: "css-as-text", setup(b) { b.onLoad({ filter: /\.css$/ }, (args) => ({ contents: inlineCss(args.path), loader: "text" })); } };

/** buildProduct({ esbuild, root: <apps/web-src>, out: <apps/web/modules/react> }) - entries are src/entries/*.jsx, one per legacy module. */
export async function buildProduct({ esbuild, root, out }) {
  const entries = readdirSync(path.join(root, "src/entries")).filter((f) => /\.jsx?$/.test(f)).sort().map((f) => `src/entries/${f}`);
  rmSync(out, { recursive: true, force: true });
  const worker = await workerSource(esbuild, root);
  await esbuild.build({
    entryPoints: entries, outdir: out, bundle: true, splitting: true, format: "esm", platform: "browser", target: ["es2022"],
    jsx: "automatic", minify: true, external: ["/assets/*"], legalComments: "none", charset: "utf8", logLevel: "warning",
    entryNames: "[name]", chunkNames: "chunks/[name]-[hash]", define: { "process.env.NODE_ENV": '"production"', __GREPX_SCRIPT_WORKER__: JSON.stringify(worker) }, absWorkingDir: root,
    nodePaths: [path.join(root, "node_modules")], preserveSymlinks: true,
    loader: { ".css": "text" },             // engines (the Sheet's) bring their styles as text, put in the page when they open
    plugins: [cssAsText],                   // ... with their @imports inlined (cssAsText)
  });
}
