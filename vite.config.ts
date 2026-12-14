import fs from "node:fs";
import path from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite-plus";
import type { Plugin } from "vite";

/** Strips legacy .woff URLs from @fontsource CSS so only modern .woff2 files are emitted. */
function stripLegacyWoffPlugin(): Plugin {
  return {
    name: "strip-legacy-woff",
    enforce: "pre",
    transform(code, id) {
      const normalized = id.replace(/\\/g, "/");
      if (!normalized.includes("@fontsource/") || !normalized.endsWith(".css")) return null;
      const cleaned = code
        .replace(/,\s*url\([^)]+\.woff\)\s*format\(['"]woff['"]\)/g, "")
        .replace(/url\([^)]+\.woff\)\s*format\(['"]woff['"]\)\s*,\s*/g, "");
      return cleaned === code ? null : { code: cleaned, map: null };
    },
  };
}

interface SearchIndexEntry {
  id: string;
  title: string;
  group: string;
  headings: string[];
  excerpt: string;
}

function buildSearchIndexJson(rootDir: string): string {
  const navPath = path.join(rootDir, "src/content/docs-nav.json");
  const docsRoot = path.join(rootDir, "src/content/docs");
  const nav = JSON.parse(fs.readFileSync(navPath, "utf8")) as Array<{
    type: string;
    id?: string;
    zh?: boolean;
    title?: string | null;
    label?: string;
    items?: unknown[];
  }>;

  const flat: Array<{ id: string; title: string; group: string }> = [
    { id: "index", title: "Hermes Agent 文档", group: "文档首页" },
  ];

  function walk(nodes: typeof nav, group: string) {
    for (const node of nodes) {
      if (node.type === "doc" && node.zh && node.id) {
        flat.push({ id: node.id, title: node.title ?? node.id, group });
      } else if (node.type === "category" && Array.isArray(node.items)) {
        const nextGroup = group ? `${group} / ${node.label ?? ""}` : (node.label ?? "");
        walk(node.items as typeof nav, nextGroup);
      }
    }
  }
  walk(nav, "");

  const seen = new Set<string>();
  const entries: SearchIndexEntry[] = [];

  for (const item of flat) {
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    const mdPath = [
      path.join(docsRoot, `${item.id}.md`),
      path.join(docsRoot, `${item.id}.mdx`),
    ].find((p) => fs.existsSync(p));
    if (!mdPath) continue;

    const raw = fs.readFileSync(mdPath, "utf8").replace(/^\uFEFF/, "");
    const body = raw.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, "");

    const headings: string[] = [];
    let inFence = false;
    for (const line of body.split(/\r?\n/)) {
      if (/^\s*```/.test(line)) {
        inFence = !inFence;
        continue;
      }
      if (inFence) continue;
      const m = line.match(/^#{2,3}\s+(.+?)\s*#*\s*$/);
      if (!m) continue;
      const cleaned = m[1]
        .replace(/\s*(?:\{#[^}]+\}|\[#[^\]]+\])\s*$/, "")
        .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
        .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
        .replace(/<[^>]+>/g, "")
        .replace(/[`*_~>]/g, "")
        .trim();
      if (cleaned) headings.push(cleaned);
    }

    const plain = body
      .replace(/```[\s\S]*?```/g, " ")
      .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
      .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
      .replace(/<[^>]+>/g, " ")
      .replace(/^:::(?:note|tip|info|warning|danger|caution)(?:\[[^\]]*\])?/gm, " ")
      .replace(/^:::\s*$/gm, " ")
      .replace(/\{#[^}]+\}|\[#[^\]]+\]/g, " ")
      .replace(/[#>*_`~|-]/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 900);

    entries.push({
      id: item.id,
      title: item.title,
      group: item.group,
      headings: headings.slice(0, 24),
      excerpt: plain,
    });
  }

  return JSON.stringify(entries);
}

/** Generates /search-index.json in dev and production builds for single-request docs search. */
function docsSearchIndexPlugin(): Plugin {
  let rootDir = process.cwd();
  return {
    name: "docs-search-index",
    configResolved(config) {
      rootDir = config.root;
    },
    configureServer(server) {
      server.middlewares.use("/search-index.json", (_req, res) => {
        res.setHeader("Content-Type", "application/json; charset=utf-8");
        res.end(buildSearchIndexJson(rootDir));
      });
    },
    generateBundle() {
      this.emitFile({
        type: "asset",
        fileName: "search-index.json",
        source: buildSearchIndexJson(rootDir),
      });
    },
  };
}

// Vite+ unified config: dev server, production build (Vite + Rolldown),
// checks (Oxlint/Oxfmt/type check) and task running live in this single file.
export default defineConfig({
  plugins: [react(), stripLegacyWoffPlugin(), docsSearchIndexPlugin()],
});
