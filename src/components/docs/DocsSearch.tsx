import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { loadSearchIndex, searchDocs } from "../../lib/search-index";
import type { SearchEntry, SearchHit } from "../../lib/search-index";

function SearchIcon() {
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
      <circle cx="11" cy="11" r="8" />
      <line x1="21" y1="21" x2="16.65" y2="16.65" />
    </svg>
  );
}

function CloseIcon() {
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
      <line x1="18" y1="6" x2="6" y2="18" />
      <line x1="6" y1="6" x2="18" y2="18" />
    </svg>
  );
}

function HighlightText({ text, terms }: { text: string; terms: string[] }) {
  if (!text || terms.length === 0) return <>{text}</>;
  const escaped = terms
    .filter(Boolean)
    .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  if (escaped.length === 0) return <>{text}</>;
  const re = new RegExp(`(${escaped.join("|")})`, "gi");
  const parts = text.split(re);
  return (
    <>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <mark key={i} className="doc-search-mark">
            {part}
          </mark>
        ) : (
          <Fragment key={i}>{part}</Fragment>
        ),
      )}
    </>
  );
}

export default function DocsSearch() {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [entries, setEntries] = useState<SearchEntry[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const ensureLoaded = useCallback(() => {
    if (entries || loading) return;
    setLoading(true);
    setError(false);
    loadSearchIndex()
      .then((data) => {
        setEntries(data);
      })
      .catch(() => {
        setError(true);
      })
      .finally(() => {
        setLoading(false);
      });
  }, [entries, loading]);

  const openModal = useCallback(() => {
    setOpen(true);
    ensureLoaded();
  }, [ensureLoaded]);

  useEffect(() => {
    const onGlobalKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((prev) => {
          const next = !prev;
          if (next) ensureLoaded();
          return next;
        });
        return;
      }
      if (e.key === "/" && !open) {
        const tag = (e.target as HTMLElement | null)?.tagName;
        const isEditable =
          tag === "INPUT" ||
          tag === "TEXTAREA" ||
          tag === "SELECT" ||
          (e.target as HTMLElement | null)?.isContentEditable;
        if (!isEditable) {
          e.preventDefault();
          openModal();
        }
      }
    };
    window.addEventListener("keydown", onGlobalKey);
    return () => window.removeEventListener("keydown", onGlobalKey);
  }, [open, ensureLoaded, openModal]);

  useEffect(() => {
    if (!open) return;
    const t = window.setTimeout(() => inputRef.current?.focus(), 20);
    return () => window.clearTimeout(t);
  }, [open]);

  const terms = useMemo(
    () =>
      query
        .trim()
        .toLowerCase()
        .split(/\s+/)
        .filter(Boolean),
    [query],
  );

  const hits: SearchHit[] = useMemo(() => {
    if (!entries || terms.length === 0) return [];
    return searchDocs(entries, query, 24);
  }, [entries, query, terms]);

  useEffect(() => {
    setActiveIdx(0);
  }, [query]);

  useEffect(() => {
    if (!listRef.current) return;
    const activeEl = listRef.current.querySelector<HTMLElement>('[data-active="true"]');
    activeEl?.scrollIntoView({ block: "nearest" });
  }, [activeIdx]);

  const goToDoc = useCallback(
    (id: string) => {
      setOpen(false);
      setQuery("");
      navigate(id === "index" ? "/docs" : `/docs/${id}`);
    },
    [navigate],
  );

  const onInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape") {
      e.preventDefault();
      setOpen(false);
      return;
    }
    if (hits.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIdx((i) => (i + 1) % hits.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIdx((i) => (i - 1 + hits.length) % hits.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      const target = hits[activeIdx];
      if (target) goToDoc(target.entry.id);
    }
  };

  return (
    <>
      <button
        type="button"
        className="doc-search-trigger"
        onClick={openModal}
        aria-label="搜索文档 (Ctrl+K)"
      >
        <SearchIcon />
        <span className="doc-search-trigger-label">搜索文档…</span>
        <kbd className="doc-search-kbd">Ctrl K</kbd>
      </button>

      {open &&
        createPortal(
          <div
            className="doc-search-backdrop"
            onClick={() => setOpen(false)}
            role="presentation"
          >
            <div
              className="doc-search-modal"
              role="dialog"
              aria-modal="true"
              aria-label="搜索文档"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="doc-search-head">
                <SearchIcon />
                <input
                  ref={inputRef}
                  type="search"
                  className="doc-search-input"
                  placeholder="输入关键词搜索文档…"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={onInputKeyDown}
                  aria-label="搜索文档关键词"
                />
                <button
                  type="button"
                  className="doc-search-close"
                  onClick={() => setOpen(false)}
                  aria-label="关闭搜索"
                >
                  <CloseIcon />
                </button>
              </div>

              <div className="doc-search-body" ref={listRef}>
                {loading && <div className="doc-search-state">正在加载搜索索引…</div>}
                {error && !loading && (
                  <div className="doc-search-state">索引加载失败，请刷新重试。</div>
                )}
                {!loading && !error && terms.length === 0 && (
                  <div className="doc-search-state">
                    支持多词空格组合搜索标题、章节与正文（如 <code>mcp oauth</code>、
                    <code>桌面端</code>）。
                  </div>
                )}
                {!loading && !error && terms.length > 0 && hits.length === 0 && (
                  <div className="doc-search-state">未找到匹配「{query}」的文档</div>
                )}
                {!loading &&
                  !error &&
                  hits.map((hit, idx) => (
                    <button
                      key={hit.entry.id}
                      type="button"
                      data-active={idx === activeIdx}
                      className={
                        idx === activeIdx ? "doc-search-item active" : "doc-search-item"
                      }
                      onMouseEnter={() => setActiveIdx(idx)}
                      onClick={() => goToDoc(hit.entry.id)}
                    >
                      <div className="doc-search-item-top">
                        <span className="doc-search-item-title">
                          <HighlightText text={hit.entry.title} terms={terms} />
                        </span>
                        {hit.entry.group && (
                          <span className="doc-search-item-group">{hit.entry.group}</span>
                        )}
                      </div>
                      {hit.matchedHeading && (
                        <div className="doc-search-item-heading">
                          # <HighlightText text={hit.matchedHeading} terms={terms} />
                        </div>
                      )}
                      {hit.snippet && (
                        <div className="doc-search-item-snippet">
                          <HighlightText text={hit.snippet} terms={terms} />
                        </div>
                      )}
                    </button>
                  ))}
              </div>

              <div className="doc-search-foot">
                <span>
                  <kbd>↑</kbd> <kbd>↓</kbd> 选择
                </span>
                <span>
                  <kbd>Enter</kbd> 打开
                </span>
                <span>
                  <kbd>Esc</kbd> 关闭
                </span>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
