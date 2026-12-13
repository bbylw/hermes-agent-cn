import { docsNav, flattenNavDocs, zhSet } from "../content/docs";

export interface SearchEntry {
  id: string;
  title: string;
  group: string;
  zh: boolean;
  /** Plain-text body (frontmatter stripped, code fences removed). */
  body: string;
}

const modules = import.meta.glob("/src/content/docs/**/*.{md,mdx}", {
  query: "?raw",
  import: "default",
}) as Record<string, () => Promise<string>>;

let cache: Promise<SearchEntry[]> | null = null;

function toPlainText(raw: string): string {
  return raw
    .replace(/^\uFEFF/, "")
    .replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, "")
    .replace(/^```[\s\S]*?(?=^```)/gm, "")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/[#>*_`~|-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function titleOf(id: string): string {
  for (const d of flattenNavDocs(docsNav)) {
    if (d.id === id) return d.title;
  }
  return id;
}

function groupOf(id: string): string {
  for (const d of flattenNavDocs(docsNav)) {
    if (d.id === id) return d.group;
  }
  return "";
}

/** Build (once) a full-text index of every Chinese doc plus nav-only entries. */
export function loadSearchIndex(): Promise<SearchEntry[]> {
  if (cache) return cache;
  cache = (async () => {
    const flat = flattenNavDocs(docsNav);
    const entries: SearchEntry[] = [];
    const seen = new Set<string>();

    await Promise.all(
      flat.map(async (d) => {
        if (!d.zh || seen.has(d.id)) return;
        seen.add(d.id);
        const loader =
          modules[`/src/content/docs/${d.id}.md`] ?? modules[`/src/content/docs/${d.id}.mdx`];
        if (!loader) return;
        try {
          const raw = await loader();
          entries.push({
            id: d.id,
            title: d.title,
            group: d.group,
            zh: true,
            body: toPlainText(raw),
          });
        } catch {
          /* ignore a single unreadable doc */
        }
      }),
    );

    for (const d of flat) {
      if (!d.zh && !seen.has(d.id)) {
        seen.add(d.id);
        entries.push({ id: d.id, title: d.title, group: d.group, zh: false, body: "" });
      }
    }
    return entries;
  })();
  return cache;
}

export interface SearchHit {
  entry: SearchEntry;
  score: number;
  snippet: string;
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Ranked substring search over title / group / body. Returns at most `limit` hits. */
export function searchDocs(entries: SearchEntry[], query: string, limit = 30): SearchHit[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const hits: SearchHit[] = [];

  for (const e of entries) {
    const title = e.title.toLowerCase();
    const id = e.id.toLowerCase();
    const group = e.group.toLowerCase();
    const body = e.body.toLowerCase();
    let score = 0;
    if (title.includes(q)) score += 100;
    if (title.startsWith(q)) score += 40;
    if (id.includes(q)) score += 30;
    if (group.includes(q)) score += 10;
    const bodyIdx = body.indexOf(q);
    if (bodyIdx >= 0) {
      score += 5;
      // More occurrences = more relevant.
      let count = 0;
      let i = bodyIdx;
      while (i >= 0 && count < 20) {
        count++;
        i = body.indexOf(q, i + q.length);
      }
      score += count;
    }
    if (score === 0) continue;

    let snippet = "";
    if (bodyIdx >= 0) {
      const start = Math.max(0, bodyIdx - 40);
      const end = Math.min(e.body.length, bodyIdx + 80);
      snippet =
        (start > 0 ? "…" : "") + e.body.slice(start, end) + (end < e.body.length ? "…" : "");
    }
    hits.push({ entry: e, score, snippet });
  }

  hits.sort((a, b) => b.score - a.score || a.entry.title.localeCompare(b.entry.title, "zh-Hans"));
  return hits.slice(0, limit);
}

export { escapeRegExp, titleOf, groupOf, zhSet };
