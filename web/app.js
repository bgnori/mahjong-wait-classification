(function () {
  const input = document.getElementById("hand");
  const result = document.getElementById("result");
  const examples = document.getElementById("examples");
  const canSyncUrl = location.protocol !== "file:";
  const PROFILES = {
    healthy: "healthy (待ち抑制・冗長曖昧性なし)",
    suppressionOnly: "suppressionOnly (待ちの抑制あり)",
    ambiguityOnly: "ambiguityOnly (冗長曖昧性あり)",
    both: "both (抑制・冗長の両方)",
  };

  function el(tag, text, className) {
    const e = document.createElement(tag);
    if (text !== undefined) e.textContent = text;
    if (className) e.className = className;
    return e;
  }

  function row(dl, label, value) {
    dl.append(el("dt", label));
    const dd = el("dd");
    if (value instanceof Node) dd.append(value);
    else dd.textContent = value;
    dl.append(dd);
  }

  function renderTenpai(container, counts, heading, title) {
    const decomposition = WaitDecompositionView.renderCounts(counts);
    try {
      const r = WaitClassifier.classifyCounts(counts);
      const dl = el("dl");
      const classificationLink = el("a", String(r.classificationId));
      classificationLink.href = `../#classification-${r.classificationId}-${r.pathologyProfile}`;
      row(dl, "分類 ID（分類表へ）", classificationLink);
      row(dl, "病的プロファイル", PROFILES[r.pathologyProfile]);
      const waits = el("span");
      r.waits.forEach((w) => waits.append(el("span", WaitClassifier.TILE_NAMES[w], "tile")));
      row(dl, "待ち", waits);
      row(dl, "waitDecompositionCodes", el("code", "[" + r.waitDecompositionCodes.join(", ") + "]"));
      container.append(dl);
    } catch (e) {
      if (!(e instanceof WaitClassifier.WaitClassificationError)) throw e;
      container.append(el("p", e.message, "error"));
    }
    container.append(el(heading, title), decomposition);
  }

  function renderShanten(container, counts, heading) {
    const { mentsuHand, sevenPairs, thirteenOrphans, overall } = WaitShanten.calculate(counts);
    const format = (value) => value === -1 ? "-1（和了形）" : value === 0 ? "0（テンパイ）" : String(value);
    const dl = el("dl");
    if (overall !== undefined) row(dl, "総合", format(overall));
    row(dl, "面子手", format(mentsuHand));
    if (overall !== undefined) {
      row(dl, "七対子", format(sevenPairs));
      row(dl, "国士無双", format(thirteenOrphans));
    }
    container.append(el(heading, "シャンテン数"), dl);
    if (overall === undefined) {
      container.append(el("p", "固定面子の牌種が不明なため、入力部分だけで計算しています。", "hint"));
    }
  }

  function renderSevenPairs(container, wait, heading) {
    const dl = el("dl");
    row(dl, "待ち", el("span", WaitClassifier.TILE_NAMES[wait], "tile"));
    container.append(el(heading, "七対子の待ち"), dl);
  }

  function render() {
    result.replaceChildren();
    const text = input.value.trim();
    if (!text) return;
    try {
      const counts = WaitClassifier.parseInputHand(text);
      if (counts.reduce((sum, count) => sum + count, 0) !== 14) {
        const { standard, sevenPairsWait } = WaitClassifier.tenpaiShapes(counts);
        if (standard) renderTenpai(result, counts, "h2", "入力牌姿の待ち分解");
        if (sevenPairsWait !== null) renderSevenPairs(result, sevenPairsWait, "h2");
        if (!standard && sevenPairsWait === null) {
          result.append(el("p", "面子手・七対子のテンパイではありません。"));
          renderShanten(result, counts, "h2");
        }
        return;
      }
      const candidates = WaitClassifier.analyzeDiscards(counts);
      result.append(el("h2", `打牌ごとの結果 (${candidates.length} 種)`));
      for (const { discard, remaining, standard, sevenPairsWait, furiten } of candidates) {
        const section = el("section");
        const tile = WaitClassifier.TILE_NAMES[discard];
        section.append(el("h3", `${tile} 切り`));
        renderShanten(section, remaining, "h4");
        if (furiten) section.append(el("p", `フリテン（切った ${tile} が待ちに含まれます。ロン不可）`));
        if (standard) renderTenpai(section, remaining, "h4", "打牌後の待ち分解");
        if (sevenPairsWait !== null) renderSevenPairs(section, sevenPairsWait, "h4");
        result.append(section);
      }
    } catch (e) {
      if (!(e instanceof WaitClassifier.WaitClassificationError)) throw e;
      result.append(el("p", e.message, "error"));
    }
  }

  function updateFromInput() {
    if (canSyncUrl) {
      const url = new URL(location.href);
      const text = input.value.trim();
      if (text) url.searchParams.set("hand", text);
      else url.searchParams.delete("hand");
      if (url.href !== location.href) history.replaceState(history.state, "", url);
    }
    render();
  }

  function restoreFromUrl() {
    input.value = new URLSearchParams(location.search).get("hand") ?? "";
    render();
  }

  ["1223m", "1114m", "5555666p", "55666677m11s", "1111234555p", "1111222234444m", "89p11123456777s", "2333345777p", "1234m111222333z5z"].forEach((h) => {
    const b = el("button", h);
    b.type = "button";
    b.addEventListener("click", () => { input.value = h; updateFromInput(); });
    examples.append(b);
  });

  input.addEventListener("input", updateFromInput);
  if (canSyncUrl) window.addEventListener("popstate", restoreFromUrl);
  restoreFromUrl();
})();
