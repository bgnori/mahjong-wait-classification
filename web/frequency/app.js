(function (root, factory) {
  const commonJS = typeof module === "object" && module.exports;
  const api = factory(commonJS ? require("./data.js") : root.WaitFrequencyData,
    commonJS ? require("./data-expanded.js") : root.WaitFrequencyExpandedData);
  if (typeof module === "object" && module.exports) module.exports = api;
  else {
    root.WaitFrequency = api;
    if (typeof document !== "undefined") api.init(document);
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function (baseline, expanded) {
  "use strict";

  const profiles = {
    healthy: "健全", suppressionOnly: "待ち抑制のみ",
    ambiguityOnly: "冗長曖昧性のみ", both: "両方",
  };
  const suits = {m: 0x1f007, p: 0x1f019, s: 0x1f010};
  const honors = [0x1f000, 0x1f001, 0x1f002, 0x1f003, 0x1f006, 0x1f005, 0x1f004];
  const number = new Intl.NumberFormat("ja-JP");
  const percent = new Intl.NumberFormat("ja-JP", {style: "percent", maximumFractionDigits: 2});

  function groups(rows) {
    const grouped = new Map();
    for (const row of rows) {
      const key = `${row.rank}:${row.count}`;
      if (!grouped.has(key)) grouped.set(key, {rank: row.rank, low: row.rankLow, high: row.rankHigh, count: row.count, rows: []});
      grouped.get(key).rows.push(row);
    }
    return [...grouped.values()];
  }

  function rankLabel(row) {
    return row.low === row.high ? `${row.low}位` : `${row.low}–${row.high}位（同順位）`;
  }

  function cumulativeThresholds(rankedGroups) {
    let cumulative = 0;
    const totals = rankedGroups.map(group => {
      cumulative += group.count * group.rows.length;
      return {low: group.low, high: group.high, count: cumulative};
    });
    const total = cumulative;
    const thresholds = [250, 500, 750, 800, 900, 950, 990, 999];
    return thresholds.flatMap(threshold => {
      const crossing = totals.find(row => row.count * 1000 > total * threshold);
      return crossing ? [{...crossing, threshold: threshold / 1000, share: crossing.count / total}] : [];
    });
  }

  function classificationHref(row) {
    return `../#classification-${row.id}-${row.profile}`;
  }

  function sampleHref(row) {
    return `../classifier/?hand=${encodeURIComponent(row.hand)}`;
  }

  function fit(rows, minimum = 1) {
    const points = rows.filter(row => row.rank >= minimum);
    const x = points.map(row => Math.log(row.rank));
    const y = points.map(row => Math.log(row.count));
    if (new Set(x).size < 2 || new Set(y).size < 2) return null;
    const mx = x.reduce((a, b) => a + b, 0) / x.length;
    const my = y.reduce((a, b) => a + b, 0) / y.length;
    const slope = x.reduce((sum, value, i) => sum + (value - mx) * (y[i] - my), 0) /
      x.reduce((sum, value) => sum + (value - mx) ** 2, 0);
    const intercept = my - slope * mx;
    const r2 = 1 - x.reduce((sum, value, i) => sum + (y[i] - intercept - slope * value) ** 2, 0) /
      y.reduce((sum, value) => sum + (value - my) ** 2, 0);
    return {alpha: -slope, intercept, r2};
  }

  function niceMax(value) {
    const scale = 10 ** Math.floor(Math.log10(value));
    return [1, 2, 5, 10].map(n => n * scale).find(n => n >= value);
  }

  function init(document) {
    const expandedSelected = new URLSearchParams(document.location.search).get("sample") === "expanded";
    const data = expandedSelected ? expanded : baseline;
    if (expandedSelected) {
      document.getElementById("sample-baseline").removeAttribute("aria-current");
      document.getElementById("sample-expanded").setAttribute("aria-current", "page");
    }
    const chart = document.getElementById("chart");
    const svg = document.getElementById("plot");
    const tooltip = document.getElementById("tooltip");
    const selected = document.getElementById("selected");
    const search = document.getElementById("search");
    const table = document.getElementById("rows");
    const ns = "http://www.w3.org/2000/svg";
    const left = 90, right = 920, top = 60, bottom = 575;
    const maxRank = niceMax(Math.max(...data.map(row => row.rank)));
    const maxCount = niceMax(Math.max(...data.map(row => row.count)));
    const x = rank => left + Math.log(rank) / Math.log(maxRank) * (right - left);
    const y = count => bottom - Math.log(count) / Math.log(maxCount) * (bottom - top);
    let hideTimer = null;
    let shown = null;
    let active = null;

    function element(tag, text, className) {
      const node = document.createElement(tag);
      if (text !== undefined) node.textContent = text;
      if (className) node.className = className;
      return node;
    }

    function svgElement(tag, attrs = {}, text) {
      const node = document.createElementNS(ns, tag);
      for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
      if (text !== undefined) node.textContent = text;
      return node;
    }

    function tileText(value) {
      const wrapper = element("span", undefined, "tiles");
      for (const [, digits, suit] of value.matchAll(/([0-9]+)([mpsz])/g)) {
        for (const digit of digits) {
          const rank = digit === "0" ? 5 : Number(digit);
          const code = suit === "z" ? honors[rank - 1] : suits[suit] + rank - 1;
          const tile = element("span", String.fromCodePoint(code), digit === "0" ? "tile red" : "tile");
          tile.title = digit + suit;
          wrapper.append(tile);
        }
      }
      return wrapper;
    }

    function entry(row, showClassificationLink) {
      const item = element("div", undefined, "entry");
      const title = element("strong", `ID ${row.id} · ${profiles[row.profile] || row.profile}`);
      const codes = element("span", `コード [${row.codes.join(", ")}]`, "hint");
      const sample = element("span");
      sample.append(element("span", "代表: "), tileText(row.hand), element("code", ` ${row.hand} `),
        element("span", " / 待ち: "), tileText(row.waits), element("code", ` ${row.waits}`));
      const links = element("div", undefined, "entry-links");
      if (showClassificationLink) {
        const classification = element("a", "分類ページへ");
        classification.href = classificationHref(row);
        links.append(classification);
      }
      const example = element("a", "代表牌姿を分類器で開く");
      example.href = sampleHref(row);
      links.append(example);
      item.append(title, codes, sample, links);
      return item;
    }

    function entries(rows, showClassificationLink) {
      const list = element("ul");
      for (const row of rows) {
        const item = element("li");
        item.append(entry(row, showClassificationLink));
        list.append(item);
      }
      return list;
    }

    function showTooltip(group, event) {
      if (hideTimer) clearTimeout(hideTimer);
      if (shown !== group) {
        shown = group;
        tooltip.replaceChildren();
        tooltip.append(element("h2", `${rankLabel(group)} · ${number.format(group.count)}件 · ${group.rows.length}分類`));
        tooltip.append(entries(group.rows, false));
      }
      tooltip.hidden = false;
      const chartBounds = chart.getBoundingClientRect();
      const bounds = tooltip.getBoundingClientRect();
      const markerBounds = event?.currentTarget?.getBoundingClientRect?.();
      const px = event?.clientX ?? (markerBounds ? markerBounds.left + markerBounds.width / 2 : chartBounds.left + chartBounds.width / 2);
      const py = event?.clientY ?? (markerBounds ? markerBounds.top + markerBounds.height / 2 : chartBounds.top + chartBounds.height / 2);
      const x = Math.max(8, Math.min(px - chartBounds.left + 12, chartBounds.width - bounds.width - 8));
      const relativeY = py - chartBounds.top;
      const y = relativeY + 12 + bounds.height <= chartBounds.height - 8
        ? relativeY + 12
        : Math.max(8, relativeY - bounds.height - 12);
      tooltip.style.left = `${x}px`;
      tooltip.style.top = `${y}px`;
    }

    function hideTooltip() {
      if (hideTimer) clearTimeout(hideTimer);
      hideTimer = setTimeout(() => { tooltip.hidden = true; shown = null; }, 150);
    }

    function select(group) {
      if (active) active.classList.remove("selected");
      active = group.marker;
      active.classList.add("selected");
      selected.replaceChildren(element("h3", `${rankLabel(group)} · ${number.format(group.count)}件 · ${group.rows.length}分類`),
        entries(group.rows, true));
    }

    function gridLine(x1, y1, x2, y2, className) {
      svg.append(svgElement("line", {x1, y1, x2, y2, class: className}));
    }

    function axisText(value, xx, yy, anchor) {
      svg.append(svgElement("text", {x: xx, y: yy, "text-anchor": anchor, class: "axis-label"}, value));
    }

    const defs = svgElement("defs");
    const clip = svgElement("clipPath", {id: "plot-clip"});
    clip.append(svgElement("rect", {x: left, y: top, width: right - left, height: bottom - top}));
    defs.append(clip);
    svg.append(defs);

    for (const tick of [1, 2, 5, 10, 20, 50, 100, 200, 500]) {
      if (tick > maxRank) continue;
      gridLine(x(tick), top, x(tick), bottom, "grid");
      axisText(String(tick), x(tick), bottom + 22, "middle");
    }
    for (const tick of [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000, 100000, 200000, 500000]) {
      if (tick > maxCount) continue;
      gridLine(left, y(tick), right, y(tick), "grid");
      axisText(number.format(tick), left - 10, y(tick) + 4, "end");
    }
    gridLine(left, bottom, right, bottom, "axis");
    gridLine(left, top, left, bottom, "axis");
    axisText("順位（対数）", (left + right) / 2, 630, "middle");
    const vertical = svgElement("text", {transform: "translate(25 315) rotate(-90)", "text-anchor": "middle", class: "axis-label"}, "出現件数（対数）");
    svg.append(vertical);

    function fitLine(model, from, to, color, dash = "") {
      if (!model) return;
      const end = Math.min(to, maxRank);
      const line = svgElement("polyline", {
        points: `${x(from)},${y(Math.exp(model.intercept - model.alpha * Math.log(from)))} ${x(end)},${y(Math.exp(model.intercept - model.alpha * Math.log(end)))}`,
        fill: "none", stroke: color, "stroke-width": 2, "clip-path": "url(#plot-clip)",
      });
      if (dash) line.setAttribute("stroke-dasharray", dash);
      svg.append(line);
    }

    const globalFit = fit(data);
    const tailFit = fit(data, 11);
    fitLine(globalFit, 1, maxRank, "#187b83");
    fitLine(tailFit, 11, maxRank, "#8a3d80", "3 4");
    const total = data.reduce((sum, row) => sum + row.count, 0);
    const ideal = total /
      Array.from({length: data.length}, (_, index) => index + 1).reduce((sum, rank) => sum + 1 / rank, 0);
    fitLine({alpha: 1, intercept: Math.log(ideal)}, 1, maxRank, "#e17922", "7 5");

    const rankedGroups = groups(data);
    document.getElementById("cumulative-total").textContent = number.format(total);
    const cumulativeRows = document.getElementById("cumulative-rows");
    for (const row of cumulativeThresholds(rankedGroups)) {
      const tr = element("tr");
      const threshold = element("th", `${percent.format(row.threshold)}超`);
      threshold.scope = "row";
      tr.append(threshold, element("td", rankLabel(row)), element("td", percent.format(row.share)),
        element("td", number.format(row.count)));
      cumulativeRows.append(tr);
    }

    for (const group of rankedGroups) {
      const marker = svgElement("g", {class: "marker", tabindex: 0, role: "button",
        "aria-label": `${rankLabel(group)}、${number.format(group.count)}件、${group.rows.length}分類`});
      group.marker = marker;
      marker.append(svgElement("circle", {cx: x(group.rank), cy: y(group.count), r: 10, class: "hit"}),
        svgElement("circle", {cx: x(group.rank), cy: y(group.count), r: 4.5, class: "dot"}));
      marker.addEventListener("pointerenter", event => showTooltip(group, event));
      marker.addEventListener("pointerleave", hideTooltip);
      marker.addEventListener("focus", event => showTooltip(group, event));
      marker.addEventListener("blur", hideTooltip);
      function activate(event) {
        select(group);
        showTooltip(group, event);
      }
      marker.addEventListener("click", activate);
      marker.addEventListener("keydown", event => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          activate(event);
        }
      });
      svg.append(marker);
    }
    tooltip.addEventListener("pointerenter", () => { if (hideTimer) clearTimeout(hideTimer); });
    tooltip.addEventListener("pointerleave", hideTooltip);
    tooltip.addEventListener("focusin", () => { if (hideTimer) clearTimeout(hideTimer); });
    tooltip.addEventListener("focusout", hideTooltip);
    document.addEventListener("keydown", event => {
      if (event.key === "Escape") { tooltip.hidden = true; shown = null; }
    });

    function legend(index, color, text, dash = "") {
      const yy = 85 + index * 22;
      const line = svgElement("line", {x1: 615, y1: yy, x2: 635, y2: yy, stroke: color, "stroke-width": 2});
      if (dash) line.setAttribute("stroke-dasharray", dash);
      svg.append(line, svgElement("text", {x: 643, y: yy + 4, class: "legend"}, text));
    }
    legend(0, "#304e80", `観測分類 (${data.length})`);
    if (globalFit) legend(1, "#187b83", `全体の参考傾き α=${globalFit.alpha.toFixed(2)}`);
    if (tailFit) legend(2, "#8a3d80", `11位以降 α=${tailFit.alpha.toFixed(2)}`, "3 4");
    legend(3, "#e17922", "Zipf: α=1（参考線）", "7 5");

    function renderTable() {
      const query = search.value.trim().toLowerCase();
      table.replaceChildren();
      for (const row of data) {
        const text = `${row.id} ${row.profile} ${profiles[row.profile] || ""} ${row.codes.join(",")} ${row.hand} ${row.waits}`.toLowerCase();
        if (query && !text.includes(query)) continue;
        const tr = element("tr");
        const rank = element("td", rankLabel({low: row.rankLow, high: row.rankHigh}));
        const count = element("td", number.format(row.count));
        const name = element("td");
        const link = element("a", `ID ${row.id} · ${profiles[row.profile] || row.profile}`);
        link.href = classificationHref(row);
        name.append(link);
        const code = element("td"); code.append(element("code", `[${row.codes.join(", ")}]`));
        const hand = element("td"); hand.append(tileText(row.hand), element("code", ` ${row.hand}`));
        const waits = element("td"); waits.append(tileText(row.waits), element("code", ` ${row.waits}`));
        tr.append(rank, count, name, code, hand, waits);
        table.append(tr);
      }
    }
    search.addEventListener("input", renderTable);
    renderTable();
  }

  return {groups, rankLabel, cumulativeThresholds, classificationHref, sampleHref, fit, niceMax, init};
});
