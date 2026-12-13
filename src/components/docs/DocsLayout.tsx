import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { useEffect, useMemo, useRef, useState } from "react";
import Nav from "../Nav";
import SiteFooter from "../SiteFooter";
import DocsSidebar, { DocsMobileSelect } from "./DocsSidebar";
import { loadSearchIndex, searchDocs } from "../../lib/search-index";
import "../../docs.css";
import "fumadocs-ui/style.css";
import { RootProvider } from "fumadocs-ui/provider/react-router";

export default function DocsLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<ReturnType<typeof searchDocs> | null>(null);
  const drawerInputRef = useRef<HTMLInputElement>(null);
  const activeId = useMemo(() => {
    const p = location.pathname.replace(/^\/docs\/?/, "").replace(/\/$/, "");
    return p || "index";
  }, [location.pathname]);

  useEffect(() => {
    setDrawerOpen(false);
    setQuery("");
    setHits(null);
  }, [location.pathname]);

  useEffect(() => {
    if (!drawerOpen) return;
    const t = window.setTimeout(() => drawerInputRef.current?.focus(), 60);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDrawerOpen(false);
    };
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(t);
      document.body.style.overflow = "";
      window.removeEventListener("keydown", onKey);
    };
  }, [drawerOpen]);

  useEffect(() => {
    const q = query.trim();
    if (!q) {
      setHits(null);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      const index = await loadSearchIndex();
      if (!cancelled) setHits(searchDocs(index, q));
    }, 180);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query]);

  return (
    <RootProvider>
      <Nav />
      <div className="docs-shell">
        <div className="docs-wrap">
          <aside className="docs-aside">
            <DocsSidebar />
          </aside>
          <main className="docs-main" id="docs-main">
            <div className="docs-mobile-bar">
              <button
                type="button"
                className="docs-mobile-open"
                onClick={() => setDrawerOpen(true)}
                aria-haspopup="dialog"
                aria-expanded={drawerOpen}
                aria-controls="docs-drawer"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                  <line x1="4" y1="6" x2="20" y2="6" />
                  <line x1="4" y1="12" x2="20" y2="12" />
                  <line x1="4" y1="18" x2="20" y2="18" />
                </svg>
                目录与搜索
              </button>
            </div>
            <DocsMobileSelect activeId={activeId} />
            <Outlet />
          </main>
        </div>
      </div>
      {drawerOpen && (
        <div className="docs-drawer-backdrop" onClick={() => setDrawerOpen(false)}>
          <div
            className="docs-drawer"
            id="docs-drawer"
            role="dialog"
            aria-modal="true"
            aria-label="文档目录"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="docs-drawer-head">
              <span>文档目录</span>
              <button type="button" className="docs-drawer-close" onClick={() => setDrawerOpen(false)} aria-label="关闭目录">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>
            <input
              ref={drawerInputRef}
              type="search"
              className="docs-drawer-search"
              placeholder="搜索文档标题或正文…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="搜索文档"
            />
            {hits !== null && (
              <div className="docs-drawer-results">
                {hits.length === 0 ? (
                  <div className="docs-search-empty">未找到匹配「{query}」的文档</div>
                ) : (
                  hits.map((hit) =>
                    hit.entry.zh ? (
                      <button
                        key={hit.entry.id}
                        type="button"
                        className="docs-drawer-result"
                        onClick={() => navigate(`/docs/${hit.entry.id}`)}
                      >
                        <span className="docs-drawer-result-title">{hit.entry.title}</span>
                        {hit.snippet && <span className="docs-search-snippet">{hit.snippet}</span>}
                      </button>
                    ) : (
                      <a
                        key={hit.entry.id}
                        className="docs-drawer-result"
                        href={`https://hermes-agent.nousresearch.com/docs/zh-Hans/${hit.entry.id}`}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <span className="docs-drawer-result-title">{hit.entry.title}（英文）</span>
                      </a>
                    ),
                  )
                )}
              </div>
            )}
            <div className="docs-drawer-tree" onClick={() => setDrawerOpen(false)}>
              <DocsSidebar />
            </div>
          </div>
        </div>
      )}
      <SiteFooter />
    </RootProvider>
  );
}
