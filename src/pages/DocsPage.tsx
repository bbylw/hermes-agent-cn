import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import type { DocMeta } from "../content/docs";
import {
  getAdjacentDocs,
  getDocBreadcrumbs,
  loadDoc,
  preprocessMarkdown,
  slugify,
} from "../content/docs";
import { useRenderedDoc } from "../lib/markdown";

const DEFAULT_TITLE = "Hermes Agent — 与你共同成长的 AI 智能体";
const DEFAULT_DESCRIPTION =
  "Hermes Agent 是一个开源自进化 AI 智能体：连接所有聊天平台、持久记忆、自然语言自动化、子智能体委派与隔离沙箱。";

interface TocItem {
  level: number;
  text: string;
  slug: string;
}

/** Extract h2–h4 headings from preprocessed markdown (outside code fences). */
function extractHeadings(md: string): TocItem[] {
  const items: TocItem[] = [];
  let inFence = false;
  for (const line of md.split("\n")) {
    if (/^\s*```/.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    const m = line.match(/^(#{2,4})\s+(.+?)\s*#*\s*$/);
    if (!m) continue;
    const text = m[2]
      .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
      .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
      .replace(/<[^>]+>/g, "")
      .replace(/[`*_~>]/g, "")
      .trim();
    if (!text) continue;
    items.push({ level: m[1].length, text, slug: slugify(text) });
  }
  return items.slice(0, 40);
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
      <p>
        文档「{id}」未收录在本站。它可能只有英文版本：
        <a
          href={`https://hermes-agent.nousresearch.com/docs/zh-Hans/${id}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          在完整文档站查看 →
        </a>
      </p>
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
  const [activeSlug, setActiveSlug] = useState("");
  const [progress, setProgress] = useState(0);
  const id = useMemo(() => {
    const full = [params.id, params["*"]].filter(Boolean).join("/");
    return full || "index";
  }, [params.id, params["*"]]);

  const [raw, setRaw] = useState<string | null>(null);
  const [meta, setMeta] = useState<DocMeta | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "missing">("loading");

  const breadcrumbs = useMemo(() => getDocBreadcrumbs(id), [id]);
  const adjacent = useMemo(() => getAdjacentDocs(id), [id]);

  useEffect(() => {
    let cancelled = false;
    setState("loading");
    setRaw(null);
    loadDoc(id).then((doc) => {
      if (cancelled) return;
      if (!doc) {
        setState("missing");
      } else {
        setRaw(doc.raw);
        setMeta(doc.meta);
        setState("ready");
      }
    });
    return () => {
      cancelled = true;
    };
  }, [id]);

  const body = useMemo(() => (raw == null ? null : preprocessMarkdown(raw, id)), [raw, id]);
  const rendered = useRenderedDoc(body ?? "");

  // Per-page title / description for SEO and browser tabs.
  useEffect(() => {
    const title = meta?.title;
    const desc = meta?.description;
    document.title = title ? `${title} · Hermes Agent 中文文档` : DEFAULT_TITLE;
    let el = document.querySelector<HTMLMetaElement>('meta[name="description"]');
    if (!el) {
      el = document.createElement("meta");
      el.name = "description";
      document.head.appendChild(el);
    }
    el.content = desc || DEFAULT_DESCRIPTION;
    return () => {
      document.title = DEFAULT_TITLE;
      el.content = DEFAULT_DESCRIPTION;
    };
  }, [id, meta]);

  // Table of contents + reading progress + active heading.
  useEffect(() => {
    setToc(body ? extractHeadings(body) : []);
    setActiveSlug("");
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
      let current = "";
      for (const item of toc) {
        const el = document.getElementById(item.slug);
        if (el && el.getBoundingClientRect().top <= 140) current = item.slug;
      }
      setActiveSlug(current);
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

  if (state === "missing") return <NotFound id={id} />;
  if (state === "loading" || body == null) return <Loading />;

  // If the markdown starts with a top-level heading, don't duplicate it.
  const hasH1 = /^#\s+\S/.test(body.trim());
  const external = `https://hermes-agent.nousresearch.com/docs/zh-Hans/${id}`;

  // Some pages (e.g. user-stories) consist only of a JSX component we can't
  // replicate — show a friendly placeholder pointing at the live docs site.
  if (!body.trim()) {
    return (
      <article className="doc-article">
        <Breadcrumbs trail={breadcrumbs} />
        <h1 className="doc-title">{meta?.title ?? id}</h1>
        {meta?.description && <p className="doc-description">{meta.description}</p>}
        <div className="doc-empty">
          <p>此页面的主体内容是交互动效，未能完整复刻到本站。</p>
          <a className="btn btn-primary" href={external} target="_blank" rel="noopener noreferrer">
            在完整文档站查看
          </a>
        </div>
      </article>
    );
  }

  return (
    <article className="doc-article" ref={articleRef}>
      <div className="doc-progress" aria-hidden="true">
        <div className="doc-progress-bar" style={{ width: `${Math.round(progress * 100)}%` }} />
      </div>
      <div className="doc-main-grid">
        <div className="doc-main-col">
          <Breadcrumbs trail={breadcrumbs} />

          {!hasH1 && meta?.title && <h1 className="doc-title">{meta.title}</h1>}
          {!hasH1 && meta?.description && <p className="doc-description">{meta.description}</p>}

          <div className="doc-content">{rendered}</div>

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
        </div>
        {toc.length >= 2 && (
          <aside className="doc-toc" aria-label="本页目录">
            <div className="doc-toc-head">本页目录</div>
            <nav className="doc-toc-list">
              {toc.map((item) => (
                <a
                  key={item.slug}
                  href={`#${item.slug}`}
                  className={`doc-toc-item lv${item.level}${item.slug === activeSlug ? " active" : ""}`}
                >
                  {item.text}
                </a>
              ))}
            </nav>
          </aside>
        )}
      </div>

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
    </article>
  );
}
