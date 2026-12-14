import { useEffect } from "react";
import { isRouteErrorResponse, useRouteError } from "react-router-dom";
import {
  forceReloadPage,
  isChunkLoadError,
  isChunkReloading,
  reloadOnceForChunkError,
} from "../lib/chunk-recovery";

function extractErrorDetail(error: unknown): string | null {
  if (!error) return null;
  if (typeof error === "string") return error.trim() || null;
  if (error instanceof Error) return error.message.trim() || error.name || null;
  if (isRouteErrorResponse(error)) {
    return typeof error.data === "string" && error.data.trim() ? error.data.trim() : null;
  }
  if (typeof error === "object" && "message" in error) {
    const msg = (error as { message?: unknown }).message;
    if (typeof msg === "string" && msg.trim()) return msg.trim();
  }
  return null;
}

export default function RouteErrorBoundary() {
  const error = useRouteError();
  const chunkError = isChunkLoadError(error);

  useEffect(() => {
    if (chunkError) {
      reloadOnceForChunkError();
    }
  }, [chunkError]);

  if (isChunkReloading()) {
    return <div className="route-loading" />;
  }

  const badge = chunkError ? "ASSET UPDATE" : "ROUTE ERROR";
  const title = chunkError ? "页面资源已更新" : "页面加载出错";

  let description = "页面渲染时遇到意外问题，请刷新页面重试，或返回首页继续浏览。";
  if (chunkError) {
    description =
      "站点刚刚发布了新版本，当前页面引用的旧版文档资源已失效，或网络连接暂时中断。请刷新页面以加载最新版本。";
  } else if (isRouteErrorResponse(error)) {
    const statusText = error.statusText ? ` (${error.statusText})` : "";
    description = `请求返回 ${error.status}${statusText}，请刷新页面重试或返回首页。`;
  }

  const detail = extractErrorDetail(error);

  return (
    <main className="route-error">
      <div className="route-error-card">
        <div className="route-error-badge">{badge}</div>
        <h1>{title}</h1>
        <p className="route-error-desc">{description}</p>
        {detail && <p className="route-error-detail">{detail}</p>}
        <div className="route-error-actions">
          <button type="button" className="btn btn-primary" onClick={forceReloadPage}>
            刷新页面
          </button>
          <a className="btn btn-ghost" href="/">
            返回首页
          </a>
        </div>
      </div>
    </main>
  );
}
