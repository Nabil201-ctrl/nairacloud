#!/usr/bin/env node
/**
 * DEV ONLY. Serves SAMPLE responses for the public endpoints the marketing
 * site reads, so pricing/stats/status sections render without the backend.
 * Prices and counts here are placeholders, not the real catalog.
 *
 *   npm run mock:api --workspace=@nairacloud/web      (port 3099)
 *   NEXT_PUBLIC_API_URL=http://localhost:3099 npm run dev:web
 */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const PORT = Number(process.env.PORT ?? 3099);

// Legal docs live in the backend repo; render them here so /privacy, /terms,
// /aup, /cookies and /dpa preview without booting the API.
const HERE = path.dirname(fileURLToPath(import.meta.url));
const LEGAL_DIR = path.resolve(HERE, "../../../../backend/legal-docs");
const LEGAL_TYPES = new Set(["terms", "privacy", "cookies", "acceptable-use", "dpa"]);

const inline = (text) =>
  text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_m, label, href) => {
      const url = /^(https?:|mailto:|tel:|\/|#)/i.test(href) ? href : `https://${href}`;
      const attrs = /^https?:\/\//i.test(url) ? ' target="_blank" rel="noopener noreferrer"' : "";
      return `<a href="${url}"${attrs}>${label}</a>`;
    })
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[^*])\*([^*]+)\*/g, "$1<em>$2</em>")
    .replace(/`([^`]+)`/g, "<code>$1</code>");

function markdownToHtml(markdown) {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const blocks = [];
  const isHr = (l) => /^ {0,3}(-{3,}|\*{3,}|_{3,})\s*$/.test(l);
  const isHeading = (l) => /^(#{1,6})\s+/.test(l);
  const isTable = (l) => /^\s*\|.*\|\s*$/.test(l);
  const isUl = (l) => /^\s*[-*+]\s+/.test(l);
  const isOl = (l) => /^\s*\d+\.\s+/.test(l);
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    if (line.trim() === "") { i += 1; continue; }
    if (isHr(line)) { blocks.push("<hr />"); i += 1; continue; }

    const heading = line.match(/^(#{1,6})\s+(.*)$/);
    if (heading) {
      blocks.push(`<h${heading[1].length}>${inline(heading[2].trim())}</h${heading[1].length}>`);
      i += 1;
      continue;
    }

    if (isTable(line)) {
      const rows = [];
      while (i < lines.length && isTable(lines[i])) {
        rows.push(lines[i].trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim()));
        i += 1;
      }
      const [header, , ...body] = rows;
      const head = (header ?? []).map((c) => `<th>${inline(c)}</th>`).join("");
      const bodyRows = body.map((row) => `<tr>${row.map((c) => `<td>${inline(c)}</td>`).join("")}</tr>`).join("");
      blocks.push(`<table><thead><tr>${head}</tr></thead><tbody>${bodyRows}</tbody></table>`);
      continue;
    }

    if (isUl(line) || isOl(line)) {
      const ordered = isOl(line);
      const re = ordered ? /^\s*\d+\.\s+/ : /^\s*[-*+]\s+/;
      const items = [];
      while (i < lines.length && (ordered ? isOl(lines[i]) : isUl(lines[i]))) {
        items.push(lines[i].replace(re, ""));
        i += 1;
      }
      const tag = ordered ? "ol" : "ul";
      blocks.push(`<${tag}>${items.map((it) => `<li>${inline(it)}</li>`).join("")}</${tag}>`);
      continue;
    }

    const paragraph = [];
    while (
      i < lines.length &&
      lines[i].trim() !== "" &&
      !isHr(lines[i]) && !isHeading(lines[i]) && !isTable(lines[i]) && !isUl(lines[i]) && !isOl(lines[i])
    ) {
      paragraph.push(lines[i].trim());
      i += 1;
    }
    blocks.push(`<p>${paragraph.map((l) => inline(l)).join("<br />")}</p>`);
  }

  return blocks.join("\n");
}

function getLegal(type, version) {
  const v = version || "1.0.0";
  let content;
  try {
    content = fs.readFileSync(path.join(LEGAL_DIR, `${type}-v${v}.md`), "utf-8");
  } catch {
    return null;
  }
  const lastUpdated = (content.match(/\*\*Last Updated:\s*([^*]+?)\*\*/i)?.[1] ?? "").trim();
  return { type, version: v, lastUpdated, content, contentHtml: markdownToHtml(content) };
}

const plan = (sortOrder, name, priceNgn, cpu, ramMb, storageGb, status = "ACTIVE") => ({
  id: `sample-${name.toLowerCase()}`,
  name,
  slug: name.toLowerCase(),
  description: null,
  cpu,
  ramMb,
  storageGb,
  priceNgn,
  status,
  sortOrder,
});

const now = Date.now();
const ROUTES = {
  "/v1/plans": [
    plan(0, "FREE", 0, 1, 512, 10),
    plan(1, "STARTER", 5000, 1, 1024, 25),
    plan(2, "BASIC", 9500, 2, 2048, 50),
    plan(3, "STANDARD", 18000, 2, 4096, 80),
    plan(4, "PRO", 36000, 4, 8192, 160, "LIMITED"),
  ],
  "/v1/public/stats": { activeInstances: 128, customers: 342, onlineNodes: 2 },
  "/v1/public/status": {
    overall: "operational",
    components: { api: "operational", payments: "operational", compute: "operational", networking: "operational", dashboard: "operational" },
    openIncidents: [],
    generatedAt: new Date(now).toISOString(),
  },
  "/v1/public/incidents": [
    {
      id: "sample-1",
      title: "Delayed provisioning on node 2",
      component: "compute",
      status: "RESOLVED",
      message: "New instances took up to 6 minutes to boot. Resolved after an agent restart.",
      startedAt: new Date(now - 9 * 864e5).toISOString(),
      resolvedAt: new Date(now - 9 * 864e5 + 42 * 6e4).toISOString(),
    },
  ],
};

http
  .createServer((req, res) => {
    const url = new URL(req.url ?? "/", `http://localhost:${PORT}`);
    let data = ROUTES[url.pathname];
    if (!data && url.pathname.startsWith("/v1/legal/")) {
      const type = url.pathname.slice("/v1/legal/".length);
      if (LEGAL_TYPES.has(type)) data = getLegal(type, url.searchParams.get("version"));
    }
    res.writeHead(data ? 200 : 404, { "content-type": "application/json" });
    res.end(JSON.stringify(data ? { success: true, data } : { success: false, error: { code: "NOT_FOUND" } }));
  })
  .listen(PORT, () => console.log(`mock public API (sample data) on http://localhost:${PORT}`));
