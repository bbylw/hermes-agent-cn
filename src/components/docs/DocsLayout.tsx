import { Outlet } from "react-router-dom";
import { Link } from "react-router-dom";
import { useMemo } from "react";
import Nav from "../Nav";
import SiteFooter from "../SiteFooter";
import { docsNav } from "../../content/docs";
import "../../docs.css";
import "fumadocs-ui/style.css";
import { RootProvider } from "fumadocs-ui/provider/react-router";
import { DocsLayout as FumadocsDocsLayout } from "fumadocs-ui/layouts/docs";

function buildTree(nodes: any[]): any {
  return {
    type: "root",
    name: "Docs",
    children: nodes.map((node) => {
      if (node.type === "doc") {
        return {
          type: "page",
          name: node.title ?? node.id,
          url: node.zh
            ? `/docs/${node.id}`
            : `https://hermes-agent.nousresearch.com/docs/zh-Hans/${node.id}`,
          external: !node.zh,
        };
      }
      return {
        type: "folder",
        name: node.label,
        children: buildTree(node.items).children,
        defaultOpen: true,
        collapsible: true,
      };
    }),
  };
}

export default function DocsLayout() {
  const tree = useMemo(() => buildTree(docsNav), []);

  return (
    <RootProvider
      search={{ enabled: false }}
      theme={{ enabled: true, defaultTheme: "dark", forcedTheme: "dark", enableSystem: false }}
    >
      <div className="hidden md:block">
        <Nav />
      </div>
      <FumadocsDocsLayout
        tree={tree}
        nav={{
          title: "HERMES·AGENT",
          url: "/",
          children: (
            <>
              <Link to="/#features">核心特性</Link>
              <Link to="/#install">终端安装</Link>
              <Link to="/download">下载</Link>
              <Link to="/#pricing">订阅方案</Link>
              <Link to="/docs">文档</Link>
            </>
          ),
        }}
      >
        <Outlet />
      </FumadocsDocsLayout>
      <SiteFooter />
    </RootProvider>
  );
}
