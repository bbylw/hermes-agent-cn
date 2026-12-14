import { Suspense, useEffect } from "react";
import {
  createBrowserRouter,
  Navigate,
  Outlet,
  RouterProvider,
  useLocation,
} from "react-router-dom";
import Landing from "./Landing";
import RouteErrorBoundary from "./components/RouteErrorBoundary";
import { lazyWithRetry } from "./lib/chunk-recovery";

// Docs are code-split so the landing page stays lightweight.
const DocsLayout = lazyWithRetry(() => import("./components/docs/DocsLayout"));
const DocsPage = lazyWithRetry(() => import("./pages/DocsPage"));

/** On route change: scroll to the hash target, or back to the top. */
function ScrollManager() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (hash) {
      const id = decodeURIComponent(hash.slice(1));
      const el = document.getElementById(id);
      if (el) {
        el.scrollIntoView();
        return;
      }
    }
    window.scrollTo(0, 0);
  }, [pathname, hash]);
  return null;
}

function RootLayout() {
  return (
    <>
      <ScrollManager />
      <Suspense fallback={<div className="route-loading" />}>
        <Outlet />
      </Suspense>
    </>
  );
}

const router = createBrowserRouter([
  {
    element: <RootLayout />,
    errorElement: <RouteErrorBoundary />,
    children: [
      { path: "/", element: <Landing /> },
      {
        path: "/docs",
        element: <DocsLayout />,
        children: [
          { index: true, element: <DocsPage /> },
          { path: ":id/*", element: <DocsPage /> },
        ],
      },
      { path: "*", element: <Navigate to="/" replace /> },
    ],
  },
]);

export default function App() {
  return <RouterProvider router={router} />;
}
