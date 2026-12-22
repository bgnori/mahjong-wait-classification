(function (root) {
  "use strict";

  const NS = "http://www.w3.org/2000/svg";
  const numerals = ["一", "二", "三", "四", "五", "六", "七", "八", "九"];
  const honors = ["東", "南", "西", "北", "白", "發", "中"];
  const names = [...["萬", "筒", "索"].flatMap(suit => numerals.map((_, i) => `${i + 1}${suit}`)), ...honors];

  function node(tag, attrs = {}, text) {
    const el = document.createElementNS(NS, tag);
    for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value);
    if (text !== undefined) el.textContent = text;
    return el;
  }

  function text(value, x, y, size, color = "#172321") {
    return node("text", {x, y, "font-size": size, fill: color, "text-anchor": "middle",
      "dominant-baseline": "central", "font-family": "serif", "font-weight": "bold"}, value);
  }

  function circle(x, y, r, color) {
    return node("circle", {cx: x, cy: y, r, fill: color});
  }

  function pin(svg, value) {
    const positions = {
      1: [[24, 32]], 2: [[24, 16], [24, 48]], 3: [[12, 14], [24, 32], [36, 50]],
      4: [[13, 15], [35, 15], [13, 49], [35, 49]],
      5: [[12, 14], [36, 14], [24, 32], [12, 50], [36, 50]],
      6: [[12, 13], [36, 13], [12, 32], [36, 32], [12, 51], [36, 51]],
      7: [[12, 10], [24, 18], [36, 26], [13, 41], [35, 41], [13, 55], [35, 55]],
      8: [[12, 12], [36, 12], [12, 25], [36, 25], [12, 39], [36, 39], [12, 52], [36, 52]],
      9: [[12, 12], [24, 12], [36, 12], [12, 32], [24, 32], [36, 32], [12, 52], [24, 52], [36, 52]],
    }[value];
    positions.forEach(([x, y], i) => {
      const color = value === 1 ? "#b82726" : value === 5 && i === 2 ? "#b82726" :
        value === 9 && i % 3 === 1 ? "#b82726" : value === 7 && i < 3 ? "#247e50" :
        value >= 6 && (i === 0 || i === 1) ? "#247e50" : "#20609c";
      const radius = value === 1 ? 14 : value === 7 || value === 9 ? 5.5 : 6.5;
      svg.append(circle(x, y, radius, color), circle(x, y, radius - 2.5, "#fffdf3"),
        circle(x, y, Math.max(1.5, radius - 4), color));
      if (value === 1) svg.append(circle(24, 32, 3.5, "#fffdf3"), circle(24, 32, 1.8, color));
    });
  }

  function bamboo(svg, x, y, color = "#247e50", angle = 0) {
    const attrs = {d: `M${x} ${y - 7}v14m-3-10 3 3 3-3m-6 5 3 3 3-3`,
      fill: "none", stroke: color, "stroke-width": 2.3, "stroke-linecap": "round", "stroke-linejoin": "round"};
    if (angle) attrs.transform = `rotate(${angle} ${x} ${y})`;
    svg.append(node("path", attrs));
  }

  function sou(svg, value) {
    if (value === 1) {
      svg.append(node("path", {d: "M10 41c8 0 10-3 15-8-6 0-9-2-11-6 5 2 8 1 10-2-2-3-2-6 1-9 1 4 4 6 9 6 4 0 6 3 5 6-1 3-3 6-6 8 4 3 4 7 0 10-7 6-16 6-23 2l6-4z",
        fill: "#247e50"}), node("path", {d: "M25 29l-4 12m6-10 3 8m-2-18 3-2m-15 18-3 8m15-8 3 8",
        fill: "none", stroke: "#b82726", "stroke-width": 2, "stroke-linecap": "round"}),
        circle(30, 19, 1.1, "#fffdf3"));
      return;
    }
    const positions = {
      2: [[24, 18], [24, 46]], 3: [[24, 13], [14, 40], [34, 40]],
      4: [[14, 20], [34, 20], [14, 44], [34, 44]],
      5: [[12, 17], [36, 17], [24, 32], [12, 47], [36, 47]],
      6: [[12, 16], [36, 16], [12, 32], [36, 32], [12, 48], [36, 48]],
      7: [[24, 12], [12, 31], [24, 31], [36, 31], [12, 50], [24, 50], [36, 50]],
      8: [[8, 15, 0], [17, 20, -45], [31, 20, 45], [40, 15, 0],
        [8, 49, 0], [17, 44, 45], [31, 44, -45], [40, 49, 0]],
      9: [[12, 12], [24, 12], [36, 12], [12, 32], [24, 32], [36, 32], [12, 52], [24, 52], [36, 52]],
    }[value];
    positions.forEach(([x, y, angle], i) => bamboo(svg, x, y,
      (value === 5 && i === 2) || (value === 7 && i === 0) || (value === 9 && i % 3 === 1)
        ? "#b82726" : "#247e50", angle));
  }

  function tile(value) {
    const svg = node("svg", {viewBox: "0 0 48 64", class: "tile-face", "aria-hidden": "true", focusable: "false"});
    svg.append(node("rect", {x: 1, y: 1, width: 46, height: 62, rx: 5, fill: "#fffdf3", stroke: "#ccd0bc", "stroke-width": 1.5}));
    if (value < 9) {
      svg.append(text(numerals[value], 24, 18, 24, "#172321"),
        text("萬", 24, 44, 23, "#b82726"));
    } else if (value < 18) pin(svg, value - 8);
    else if (value < 27) sou(svg, value - 17);
    else if (value === 31) {
      svg.append(node("rect", {x: 12, y: 13, width: 24, height: 38, rx: 2, fill: "none", stroke: "#20609c", "stroke-width": 3}),
        node("rect", {x: 16, y: 17, width: 16, height: 30, rx: 1, fill: "none", stroke: "#20609c", "stroke-width": 1.3}));
    } else {
      svg.append(text(honors[value - 27], 24, 32, 35, value === 32 ? "#247e50" : value === 33 ? "#b82726" : "#172321"));
    }
    return svg;
  }

  root.WaitQuizTiles = {tile, names};
})(globalThis);
