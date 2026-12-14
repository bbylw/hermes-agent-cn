import fs from "node:fs";
import path from "node:path";

const ORIGIN = "https://hermes-agent.ndjp.net";
const zhSet = JSON.parse(fs.readFileSync("src/content/zh-doc-set.json", "utf8"));

const urls = [`${ORIGIN}/`, `${ORIGIN}/docs/`];
for (const id of zhSet) {
  if (id === "index") continue;
  urls.push(`${ORIGIN}/docs/${id}`);
}

const xml = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ...urls.map((u) => `  <url><loc>${u}</loc></url>`),
  "</urlset>",
  "",
].join("\n");

fs.writeFileSync(path.join("public", "sitemap.xml"), xml, "utf8");
console.log(`Generated public/sitemap.xml with ${urls.length} URLs.`);
