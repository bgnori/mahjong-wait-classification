(function () {
  "use strict";

  const byId = id => document.getElementById(id);
  const error = byId("error");
  if (!globalThis.WaitQuiz || !globalThis.WaitQuizTiles || !globalThis.WaitFrequencyExpandedData || !globalThis.WaitQuizReserve ||
      typeof globalThis.WaitClassifier?.classifyIrreducible !== "function") {
    error.textContent = "出題データを読み込めませんでした。ページを再読み込みしてください。";
    error.hidden = false;
    return;
  }
  const api = globalThis.WaitQuiz;
  const groups = [["萬子", 9], ["筒子", 9], ["索子", 9], ["字牌", 7]];
  const names = globalThis.WaitQuizTiles.names;
  const selected = new Set();
  const tileButtons = [];
  let session;

  function element(tag, text) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function tile(value) {
    const span = element("span");
    span.className = "tile";
    span.setAttribute("role", "img");
    span.setAttribute("aria-label", names[value]);
    span.title = names[value];
    span.append(globalThis.WaitQuizTiles.tile(value));
    return span;
  }

  for (const [label, size] of groups) {
    const group = element("fieldset");
    const choices = element("div");
    choices.className = "choices";
    group.append(element("legend", label), choices);
    for (let i = 0; i < size; i++) {
      const tile = tileButtons.length;
      const control = element("button");
      control.append(globalThis.WaitQuizTiles.tile(tile));
      control.type = "button";
      control.setAttribute("aria-label", names[tile]);
      control.setAttribute("aria-pressed", "false");
      control.addEventListener("click", () => {
        if (selected.has(tile)) selected.delete(tile);
        else selected.add(tile);
        control.setAttribute("aria-pressed", String(selected.has(tile)));
        byId("submit").disabled = !selected.size;
      });
      choices.append(control);
      tileButtons.push(control);
    }
    byId("choices").append(group);
  }

  function render() {
    if (session.result) {
      showResults(session.result);
      return;
    }
    selected.clear();
    tileButtons.forEach(control => control.setAttribute("aria-pressed", "false"));
    byId("submit").disabled = true;
    const title = byId("question-title");
    title.textContent = `第${session.number}問`;
    const tiles = api.tileTypes(session.hand).map(tile);
    byId("hand").replaceChildren(...tiles);
    byId("results").hidden = true;
    byId("intro").hidden = true;
    byId("quiz").hidden = false;
    title.focus();
  }

  function showResults({estimate, blocked, endReason, answers, bands}) {
    let message;
    if (estimate === null) {
      const reason = endReason === "shortage" ? "問題不足で終了しました。"
        : blocked < 0 ? "頻出側の下限に達し、必要な反転数を観測できませんでした。"
        : blocked > 0 ? "希少側の上限に達し、必要な反転数を観測できませんでした。"
        : "最大問題数に達し、必要な反転数を観測できませんでした。";
      message = `判定保留。${reason}`;
    } else {
      const descriptions = [...new Set([Math.floor(estimate), Math.ceil(estimate)])].map(i =>
        `Tier ${i + 1}（順位位置 ${bands[i].from}–${bands[i].to}）`);
      message = `対応できた頻度帯の目安：${descriptions.join("と")}。`;
    }
    byId("estimate").textContent = message;
    byId("summary").textContent = `${answers.length}問中 ${answers.filter(row => row.correct).length}問正答`;
    const review = answers.map((row, i) => {
      const item = element("li");
      const hand = element("p");
      const user = element("p");
      const correct = element("p");
      hand.className = user.className = correct.className = "review-tiles";
      hand.setAttribute("aria-label", "牌姿");
      hand.append(...api.tileTypes(row.hand).map(tile));
      user.append(element("span", "自分の回答："), ...(row.selected.length ?
        [...row.selected].sort((a, b) => a - b).map(tile) : [element("span", "わからない")]));
      correct.append(element("span", "正答："), ...row.waits.map(tile));
      const link = element("a", "分類器で待ち分解を見る");
      link.href = `../classifier/?hand=${encodeURIComponent(row.hand)}`;
      item.append(element("h3", `第${i + 1}問：${row.correct ? "正答" : "誤答"} ／ Tier ${row.tier}`),
        hand, user, correct, link);
      return item;
    });
    byId("review").replaceChildren(...review);
    byId("intro").hidden = true;
    byId("quiz").hidden = true;
    byId("results").hidden = false;
    byId("result-title").focus();
  }

  function update(action) {
    try {
      action();
      render();
    } catch (failure) {
      console.error("Quiz failed", failure);
      byId("quiz").hidden = true;
      error.textContent = "クイズを続けられませんでした。ページを再読み込みしてください。";
      error.hidden = false;
    }
  }

  function start() {
    update(() => { session = api.createSession(globalThis.WaitFrequencyExpandedData, globalThis.WaitQuizReserve); });
  }

  byId("start").addEventListener("click", start);
  byId("restart").addEventListener("click", start);
  byId("answer").addEventListener("submit", event => {
    event.preventDefault();
    if (selected.size) update(() => session.answer([...selected]));
  });
  byId("unknown").addEventListener("click", () => update(() => session.answer([])));
  byId("start").disabled = false;

  if (location.origin === "https://bgnori.github.io" && location.pathname.startsWith("/mahjong-wait-classification/quiz/")) {
    const counter = element("script");
    counter.dataset.goatcounter = "https://bgnori.goatcounter.com/count";
    counter.async = true;
    counter.src = "https://gc.zgo.at/count.js";
    document.head.append(counter);
  }
})();
