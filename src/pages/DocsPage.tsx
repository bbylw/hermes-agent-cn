import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import type { DocMeta } from "../content/docs";
import {
  getAdjacentDocs,
  getDocBreadcrumbs,
  loadDoc,
  parseHeadingId,
  preprocessMarkdown,
} from "../content/docs";
import { useRenderedDoc } from "../lib/markdown";
import {
  forceReloadPage,
  isChunkLoadError,
  isChunkReloading,
  reloadOnceForChunkError,
} from "../lib/chunk-recovery";
import {
  DocsPage as FumadocsPage,
  DocsBody,
  DocsTitle,
  DocsDescription,
} from "fumadocs-ui/layouts/docs/page";
import type { TOCItemType } from "fumadocs-core/toc";

const DEFAULT_TITLE = "Hermes Agent — 与你共同成长的 AI 智能体";
const DEFAULT_DESCRIPTION =
  "Hermes Agent 是一个开源自进化 AI 智能体：连接所有聊天平台、持久记忆、自然语言自动化、子智能体委派与隔离沙箱。";

interface TocItem {
  level: number;
  text: string;
  slug: string;
}

function extractHeadings(md: string): TocItem[] {
  const items: TocItem[] = [];
  let inFence = false;
  let fenceChar = "";
  let fenceLen = 0;
  for (const line of md.split("\n")) {
    const fm = line.match(/^\s*(`{3,}|~{3,})/);
    if (fm) {
      const marker = fm[1];
      if (!inFence) {
        inFence = true;
        fenceChar = marker[0];
        fenceLen = marker.length;
        continue;
      }
      if (marker[0] === fenceChar && marker.length >= fenceLen && line.trim() === marker) {
        inFence = false;
        continue;
      }
    }
    if (inFence) continue;
    const m = line.match(/^(#{2,4})\s+(.+?)\s*#*\s*$/);
    if (!m) continue;
    const rawHeading = m[2]
      .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
      .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
      .replace(/<[^>]+>/g, "")
      .replace(/[`*_~>]/g, "")
      .trim();
    const { text, id } = parseHeadingId(rawHeading);
    if (!text) continue;
    items.push({ level: m[1].length, text, slug: id });
  }
  return items.slice(0, 40);
}

function estimateReadingMinutes(md: string): number {
  const plain = md.replace(/```[\s\S]*?```/g, " ");
  const cjk = (plain.match(/[\u4e00-\u9fff]/g) || []).length;
  const words = (plain.match(/[a-zA-Z0-9_]{2,}/g) || []).length;
  return Math.max(1, Math.round(cjk / 350 + words / 200));
}

function Breadcrumbs({ trail }: { trail: { label: string; to?: string }[] }) {
  return (
    <nav className="doc-breadcrumbs" aria-label="文档路径">
      {trail.map((b, idx) => (
        <span key={idx} className="doc-breadcrumb-item">
          {idx > 0 && <span className="doc-breadcrumb-sep">/</span>}
          {b.to && idx < trail.length - 1 ? (
            <Link to={b.to}>{b.label}</Link>
          ) : (
            <span className="doc-breadcrumb-current">{b.label}</span>
          )}
        </span>
      ))}
    </nav>
  );
}

function NotFound({ id }: { id: string }) {
  return (
    <div className="doc-notfound">
      <div className="doc-notfound-code">404</div>
      <h1>页面不存在</h1>
      <p>文档「{id}」未收录在本站。</p>
      <Link className="btn btn-ghost" to="/docs">
        返回文档首页
      </Link>
    </div>
  );
}

function Loading() {
  return (
    <div className="doc-loading" aria-label="加载中">
      <span />
    </div>
  );
}

function ArrowUpIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <line x1="12" y1="19" x2="12" y2="5" />
      <polyline points="5 12 12 5 19 12" />
    </svg>
  );
}

export default function DocsPage() {
  const params = useParams();
  const location = useLocation();
  const articleRef = useRef<HTMLElement>(null);
  const [toc, setToc] = useState<TocItem[]>([]);
  const [progress, setProgress] = useState(0);
  const id = useMemo(() => {
    const full = [params.id, params["*"]].filter(Boolean).join("/").replace(/\/+$/, "");
    return full || "index";
  }, [params.id, params["*"]]);

  const [raw, setRaw] = useState<string | null>(null);
  const [meta, setMeta] = useState<DocMeta | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "missing" | "error">("loading");
  const [retryNonce, setRetryNonce] = useState(0);

  const breadcrumbs = useMemo(() => getDocBreadcrumbs(id), [id]);
  const adjacent = useMemo(() => getAdjacentDocs(id), [id]);

  useEffect(() => {
    let cancelled = false;
    setState("loading");
    setRaw(null);
    loadDoc(id)
      .then((doc) => {
        if (cancelled) return;
        if (!doc) {
          setState("missing");
        } else {
          setRaw(doc.raw);
          setMeta(doc.meta);
          setState("ready");
        }
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (isChunkReloading() || (isChunkLoadError(err) && reloadOnceForChunkError())) {
          return;
        }
        setState("error");
      });
    return () => {
      cancelled = true;
    };
  }, [id, retryNonce]);

  const body = useMemo(() => (raw == null ? null : preprocessMarkdown(raw, id)), [raw, id]);
  const rendered = useRenderedDoc(body ?? "");
  const readingMinutes = useMemo(() => (body ? estimateReadingMinutes(body) : 1), [body]);

  useEffect(() => {
    const title = meta?.title;
    const desc = meta?.description;
    const fullTitle = title ? `${title} · Hermes Agent 文档` : DEFAULT_TITLE;
    const finalDesc = desc || DEFAULT_DESCRIPTION;
    const canonicalUrl =
      id === "index"
        ? "https://hermes-agent.ndjp.net/docs/"
        : `https://hermes-agent.ndjp.net/docs/${id}`;

    document.title = fullTitle;

    const setMeta = (selector: string, attr: "name" | "property", key: string, value: string) => {
      let el = document.querySelector<HTMLMetaElement>(selector);
      if (!el) {
        el = document.createElement("meta");
        el.setAttribute(attr, key);
        document.head.appendChild(el);
      }
      el.content = value;
      return el;
    };

    const descEl = setMeta('meta[name="description"]', "name", "description", finalDesc);
    const ogTitleEl = setMeta('meta[property="og:title"]', "property", "og:title", fullTitle);
    const ogDescEl = setMeta('meta[property="og:description"]', "property", "og:description", finalDesc);

    let canonicalEl = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!canonicalEl) {
      canonicalEl = document.createElement("link");
      canonicalEl.rel = "canonical";
      document.head.appendChild(canonicalEl);
    }
    canonicalEl.href = canonicalUrl;

    return () => {
      document.title = DEFAULT_TITLE;
      descEl.content = DEFAULT_DESCRIPTION;
      ogTitleEl.content = DEFAULT_TITLE;
      ogDescEl.content = DEFAULT_DESCRIPTION;
      canonicalEl.href = "https://hermes-agent.ndjp.net/";
    };
  }, [id, meta]);

  useEffect(() => {
    setToc(body ? extractHeadings(body) : []);
    setProgress(0);
  }, [body]);

  useEffect(() => {
    if (toc.length === 0) return;
    let raf = 0;
    const update = () => {
      raf = 0;
      const article = articleRef.current;
      if (!article) return;
      const total = article.offsetHeight - window.innerHeight;
      const read = Math.min(Math.max(-article.offsetTop + window.scrollY, 0), Math.max(total, 1));
      setProgress(total > 0 ? read / total : 0);
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [toc, location.pathname]);

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  if (state === "missing") {
    return (
      <FumadocsPage toc={[]} breadcrumb={{ enabled: false }} footer={{ enabled: false }}>
        <NotFound id={id} />
      </FumadocsPage>
    );
  }
  if (state === "error") {
    return (
      <FumadocsPage toc={[]} breadcrumb={{ enabled: false }} footer={{ enabled: false }}>
        <div className="doc-notfound">
          <div className="doc-notfound-code">!</div>
          <h1>文档加载失败</h1>
          <p>站点可能刚刚发布了更新，或网络连接暂时中断。请刷新页面以加载最新内容。</p>
          <div className="doc-error-actions">
            <button type="button" className="btn btn-primary" onClick={forceReloadPage}>
              刷新页面
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => setRetryNonce((n) => n + 1)}
            >
              重试加载
            </button>
          </div>
        </div>
      </FumadocsPage>
    );
  }
  if (state === "loading" || body == null) {
    return (
      <FumadocsPage toc={[]} breadcrumb={{ enabled: false }} footer={{ enabled: false }}>
        <Loading />
      </FumadocsPage>
    );
  }

  const hasH1 = /^#\s+\S/.test(body.trim());
  const external = `https://hermes-agent.nousresearch.com/docs/zh-Hans/${id}`;

  if (!body.trim()) {
    return (
      <FumadocsPage toc={[]} breadcrumb={{ enabled: false }} footer={{ enabled: false }}>
        <Breadcrumbs trail={breadcrumbs} />
        <DocsTitle>{meta?.title ?? id}</DocsTitle>
        {meta?.description && <DocsDescription>{meta.description}</DocsDescription>}
        <div className="doc-empty">
          <p>此页面的主体内容是交互动效，未能完整复刻到本站。</p>
          <a className="btn btn-primary" href={external} target="_blank" rel="noopener noreferrer">
            在完整文档站查看
          </a>
        </div>
      </FumadocsPage>
    );
  }

  const tocItems: TOCItemType[] = toc.map((item) => ({
    title: item.text,
    url: `#${item.slug}`,
    depth: item.level,
  }));

  return (
    <FumadocsPage
      ref={articleRef}
      toc={tocItems}
      breadcrumb={{ enabled: false }}
      footer={{ enabled: false }}
    >
      <div className="doc-progress" aria-hidden="true">
        <div className="doc-progress-bar" style={{ width: `${Math.round(progress * 100)}%` }} />
      </div>
      <div className="doc-meta-row" id="main-content">
        <Breadcrumbs trail={breadcrumbs} />
        <span className="doc-reading-time">约 {readingMinutes} 分钟阅读</span>
      </div>

      {!hasH1 && meta?.title && <DocsTitle>{meta.title}</DocsTitle>}
      {!hasH1 && meta?.description && <DocsDescription>{meta.description}</DocsDescription>}

      <DocsBody className="doc-content">{rendered}</DocsBody>

      {(adjacent.prev || adjacent.next) && (
        <div className="doc-pagination">
          {adjacent.prev ? (
            <Link to={`/docs/${adjacent.prev.id}`} className="doc-page-card prev">
              <span className="doc-page-card-dir">← 上一篇</span>
              <span className="doc-page-card-title">{adjacent.prev.title}</span>
            </Link>
          ) : (
            <div className="doc-page-card-placeholder" />
          )}
          {adjacent.next ? (
            <Link to={`/docs/${adjacent.next.id}`} className="doc-page-card next">
              <span className="doc-page-card-dir">下一篇 →</span>
              <span className="doc-page-card-title">{adjacent.next.title}</span>
            </Link>
          ) : (
            <div className="doc-page-card-placeholder" />
          )}
        </div>
      )}

      <footer className="doc-footer">
        <div className="doc-footer-left">
          <a href={external} target="_blank" rel="noopener noreferrer">
            在完整文档站查看此页 ↗
          </a>
          <span className="doc-footer-sep">·</span>
          <Link to="/docs">返回文档首页</Link>
        </div>
        <button
          type="button"
          className="doc-back-to-top"
          onClick={scrollToTop}
          aria-label="回到顶部"
        >
          <ArrowUpIcon />
          回到顶部
        </button>
      </footer>
    </FumadocsPage>
  );
}
