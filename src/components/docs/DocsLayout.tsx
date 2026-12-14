import { Link, Outlet } from "react-router-dom";
import { useMemo } from "react";
import Nav from "../Nav";
import SiteFooter from "../SiteFooter";
import DocsSearch from "./DocsSearch";
import type { NavNode } from "../../content/docs";
import { docsNav } from "../../content/docs";
import "fumadocs-ui/style.css";
import "../../docs.css";
import { RootProvider } from "fumadocs-ui/provider/react-router";
import { DocsLayout as FumadocsDocsLayout } from "fumadocs-ui/layouts/docs";
import type { Root, Node } from "fumadocs-core/page-tree";

function buildTreeChildren(nodes: NavNode[]): Node[] {
  return nodes.map((node): Node => {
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
      children: buildTreeChildren(node.items),
      collapsible: true,
    };
  });
}

function buildTree(nodes: NavNode[]): Root {
  return {
    name: "文档",
    children: [
      {
        type: "page",
        name: "文档首页",
        url: "/docs",
      },
      ...buildTreeChildren(nodes),
    ],
  };
}

const ZH_TRANSLATIONS = {
  "On this page(table of contents)": "本页目录",
  "No Headings(table of contents)": "暂无目录",
  "Table of Contents(inline table of contents)": "本页目录",
  "Close Sidebar(aria-label)": "关闭侧边栏",
  "Close Sidebar(sidebar)(aria-label)": "关闭侧边栏",
  "Collapse Sidebar(sidebar)(aria-label)": "收起侧边栏",
  "Open Sidebar(sidebar)(aria-label)": "打开侧边栏",
  "Hide Sidebar(sidebar)": "隐藏侧边栏",
  "Show Sidebar(sidebar)": "显示侧边栏",
};

export default function DocsLayout() {
  const tree = useMemo(() => buildTree(docsNav), []);

  return (
    <RootProvider
      search={{ enabled: false }}
      theme={{
        enabled: true,
        defaultTheme: "dark",
        forcedTheme: "dark",
        enableSystem: false,
        hotKey: false,
      }}
      i18n={{
        locale: "zh-CN",
        translations: ZH_TRANSLATIONS,
      }}
    >
      <div className="docs-desktop-nav">
        <Nav />
      </div>
      <div className="docs-shell-root">
        <FumadocsDocsLayout
          tree={tree}
          i18n={false}
          nav={{
            title: "HERMES·AGENT",
            url: "/",
          }}
          themeSwitch={{ enabled: false }}
          sidebar={{
            defaultOpenLevel: 1,
            banner: <DocsSearch />,
            footer: (
              <div className="docs-mobile-site-links">
                <Link to="/#features">核心特性</Link>
                <Link to="/#install">终端安装</Link>
                <Link to="/#download">下载</Link>
                <Link to="/#portal">订阅方案</Link>
                <a
                  href="https://github.com/NousResearch/hermes-agent"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  GitHub ↗
                </a>
              </div>
            ),
          }}
        >
          <Outlet />
        </FumadocsDocsLayout>
      </div>
      <SiteFooter />
    </RootProvider>
  );
}
