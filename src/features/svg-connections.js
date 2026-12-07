/* RTL-aware Beck Interchange SVG relationship graph and mobile rail. */

import { escapeHtml, safeLayerColor } from "../core/mvp-export.js";

export function renderConnectionsSvg(analysis, conns, { t, loc }) {
  const recIndex = Object.create(null);
  (analysis.layers || []).forEach((l) =>
    (l.records || []).forEach((r) => {
      recIndex[r.id] = { layer: l, rec: r };
    }),
  );

  const nodeIds = [...new Set(conns.flatMap((c) => [c.from, c.to]))].filter((nid) => recIndex[nid]);
  if (!nodeIds.length) return `<p class="j-help">${escapeHtml(t("noMatch"))}</p>`;

  const isRtl = t("dir") === "rtl";
  const svgW = Math.max(620, nodeIds.length * 145);
  const pos = {};
  nodeIds.forEach((nid, i) => {
    const xRaw = 80 + i * Math.floor((svgW - 160) / Math.max(1, nodeIds.length - 1));
    pos[nid] = { x: isRtl ? svgW - xRaw : xRaw, y: i % 2 === 0 ? 58 : 122 };
  });
  const rNode = 16;

  const isGap = (c) => {
    const refs = [...(recIndex[c.from]?.rec.refs || []), ...(recIndex[c.to]?.rec.refs || [])];
    return refs.some((eid) => {
      const ev = (analysis.evidence || []).find((x) => x.id === eid);
      return !ev || (ev.status !== "verified" && ev.status !== "waived");
    });
  };

  const pathsHtml = conns
    .map((c) => {
      const p1 = pos[c.from];
      const p2 = pos[c.to];
      if (!p1 || !p2) return "";
      const dx = p2.x - p1.x;
      const dy = p2.y - p1.y;
      const len = Math.hypot(dx, dy) || 1;
      const sx = p1.x + (dx / len) * (rNode + 4);
      const sy = p1.y + (dy / len) * (rNode + 4);
      const ex = p2.x - (dx / len) * (rNode + 10);
      const ey = p2.y - (dy / len) * (rNode + 10);
      const mx = (sx + ex) / 2;
      const my = (sy + ey) / 2 - 20;
      const gap = isGap(c);
      const col = gap ? "var(--j-warn)" : safeLayerColor(c.layerColor);
      return `<path d="M ${sx.toFixed(1)} ${sy.toFixed(1)} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}" fill="none" stroke="${col}" stroke-width="2.5" ${gap ? 'stroke-dasharray="6 4"' : ""} marker-end="url(#jArrow)" />`;
    })
    .join("");

  const nodesHtml = nodeIds
    .map((nid) => {
      const p = pos[nid];
      const info = recIndex[nid];
      const col = safeLayerColor(info?.layer?.color);
      const lid = info?.layer?.id || "";
      const titleShort = loc(info?.rec?.title).slice(0, 18);
      return `<g class="j-graph-node" data-open-rec="${escapeHtml(lid)}:${escapeHtml(nid)}" tabindex="0" role="button" aria-label="${escapeHtml(`${nid}: ${loc(info?.rec?.title)}`)}">
        <circle cx="${p.x}" cy="${p.y}" r="${rNode}" fill="var(--j-panel)" stroke="${col}" stroke-width="4" />
        <text x="${p.x}" y="${p.y + 4}" text-anchor="middle" font-size="11" font-weight="700">${escapeHtml(nid)}</text>
        <text x="${p.x}" y="${p.y + (p.y < 90 ? -24 : 30)}" text-anchor="middle" font-size="11">${escapeHtml(titleShort)}</text>
      </g>`;
    })
    .join("");

  const mobileRailHtml = conns
    .filter((c) => recIndex[c.from] && recIndex[c.to])
    .map((c) => `
      <button class="j-starter-item" type="button" data-open-rec="${escapeHtml(recIndex[c.from].layer.id)}:${escapeHtml(c.from)}" style="--j-line-color:${isGap(c) ? "var(--j-warn)" : safeLayerColor(c.layerColor)}">
        <strong>${escapeHtml(c.from)} -> ${escapeHtml(c.to)}</strong>
        <span class="j-help">${escapeHtml(loc(c.note))}</span>
      </button>`)
    .join("");

  return `
    <svg class="j-graph-svg" viewBox="0 0 ${svgW} 185" role="img" aria-label="${escapeHtml(t("tabConn"))}">
      <defs>
        <marker id="jArrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 0 1 L 10 5 L 0 9 z" fill="context-stroke" />
        </marker>
      </defs>
      ${pathsHtml}
      ${nodesHtml}
    </svg>
    <div class="j-conn-mobile-rail">${mobileRailHtml}</div>`;
}
