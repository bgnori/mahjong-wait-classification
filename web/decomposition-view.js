(function (root) {
  "use strict";

  const kinds = {
    2: "単騎", 3: "対子", 5: "両面", 7: "嵌張", 11: "辺張", 13: "順子", 17: "刻子",
  };

  function notation(tiles) {
    const names = tiles.map(tile => WaitClassifier.TILE_NAMES[tile]);
    return names.map(name => name[0]).join("") + names[0][1];
  }

  function render(hand) {
    return renderDecompositions(WaitClassifier.decompose(hand));
  }

  function renderCounts(counts) {
    return renderDecompositions(WaitClassifier.decomposeCounts(counts));
  }

  function renderDecompositions(decompositions) {
    const container = document.createElement("div");
    const groups = new Map();
    for (const { wait, parts } of decompositions) {
      if (!groups.has(wait)) groups.set(wait, []);
      groups.get(wait).push(parts);
    }
    const explanation = document.createElement("p");
    explanation.textContent = "各部品を / で区切り、和了牌を加える部品を「待ち」で示します。";
    container.append(explanation);
    for (const [wait, decompositions] of groups) {
      const title = document.createElement("strong");
      title.textContent = WaitClassifier.TILE_NAMES[wait] + "待ち";
      const list = document.createElement("ul");
      for (const parts of decompositions) {
        const item = document.createElement("li");
        item.textContent = parts.map(part =>
          `${notation(part.tiles)}（${kinds[part.kind]}${part.winning ? "・待ち" : ""}）`
        ).join(" / ");
        list.append(item);
      }
      container.append(title, list);
    }
    return container;
  }

  root.WaitDecompositionView = { render, renderCounts };
})(typeof self !== "undefined" ? self : this);
