import { delay } from "../lib/reveal";
import { SITE_VERSION } from "../lib/site";

const dotIdx = SITE_VERSION.indexOf(".");
const verMajor = dotIdx >= 0 ? SITE_VERSION.slice(0, dotIdx) : SITE_VERSION;
const verRest = dotIdx >= 0 ? SITE_VERSION.slice(dotIdx + 1) : "";

const STATS = [
  {
    value: (
      <>
        v{verMajor}
        <em>.{verRest}</em>
      </>
    ),
    label: "当前稳定版本",
  },
  {
    value: (
      <>
        <em>MIT</em> 开源
      </>
    ),
    label: "代码完全公开透明",
  },
  {
    value: (
      <>
        300<em>+</em>
      </>
    ),
    label: "前沿模型随意切换",
  },
  { value: "6 种", label: "终端后端（另有插件后端）" },
];

const DELAYS = [undefined, ".08s", ".16s", ".24s"] as const;

export default function Stats() {
  return (
    <section className="stats">
      <div className="wrap">
        <div className="stats-grid">
          {STATS.map((stat, i) => (
            <div
              key={stat.label}
              className="stat reveal"
              style={DELAYS[i] ? delay(DELAYS[i]) : undefined}
            >
              <b>{stat.value}</b>
              <span>{stat.label}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
