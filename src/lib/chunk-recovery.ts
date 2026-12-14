import { lazy } from "react";
import type { ComponentType, LazyExoticComponent } from "react";

const RELOAD_STORAGE_KEY = "hermes:chunk-reload-ts";
const RELOAD_COOLDOWN_MS = 15_000;

const CHUNK_ERROR_PATTERNS = [
  /Failed to fetch dynamically imported module/i,
  /error loading dynamically imported module/i,
  /Importing a module script failed/i,
  /Loading chunk [\d]+ failed/i,
  /Unable to preload CSS/i,
];

let reloading = false;

export function isChunkReloading(): boolean {
  return reloading;
}

export function isChunkLoadError(error: unknown): boolean {
  if (!error) return false;

  let name = "";
  let message = "";

  if (typeof error === "string") {
    message = error;
  } else if (error instanceof Error) {
    name = error.name;
    message = error.message;
  } else if (typeof error === "object") {
    const record = error as { name?: unknown; message?: unknown };
    if (typeof record.name === "string") name = record.name;
    if (typeof record.message === "string") message = record.message;
  }

  if (name === "ChunkLoadError") return true;
  return CHUNK_ERROR_PATTERNS.some((pattern) => pattern.test(message));
}

export function reloadOnceForChunkError(): boolean {
  if (reloading) return true;
  if (typeof window === "undefined") return false;

  try {
    const raw = window.sessionStorage.getItem(RELOAD_STORAGE_KEY);
    if (raw) {
      const lastReload = Number(raw);
      if (Number.isFinite(lastReload) && Date.now() - lastReload < RELOAD_COOLDOWN_MS) {
        return false;
      }
    }
    window.sessionStorage.setItem(RELOAD_STORAGE_KEY, String(Date.now()));
  } catch {
    return false;
  }

  reloading = true;
  window.location.reload();
  return true;
}

export function forceReloadPage(): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(RELOAD_STORAGE_KEY);
  } catch {
    /* ignore storage failures */
  }
  window.location.reload();
}

export function installChunkErrorRecovery(): void {
  if (typeof window === "undefined") return;
  // Do NOT call event.preventDefault(): Vite's __vitePreload only re-throws when
  // !event.defaultPrevented, allowing lazyWithRetry and DocsPage to catch cleanly.
  window.addEventListener("vite:preloadError", () => {
    reloadOnceForChunkError();
  });
}

export function lazyWithRetry<T extends ComponentType<never>>(
  importer: () => Promise<{ default: T }>,
): LazyExoticComponent<T> {
  return lazy(() =>
    importer().catch((error: unknown) => {
      if (isChunkReloading() || (isChunkLoadError(error) && reloadOnceForChunkError())) {
        return new Promise<{ default: T }>(() => {});
      }
      throw error;
    }),
  );
}
