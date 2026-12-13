(function () {
  "use strict";

  // Only fictional inputs and predetermined prompts. Never read the app's storage.
  const CASES = Object.freeze({
    career: {
      fixture: "虛構案例 A｜1990-02-14 08:25，台灣",
      profile: Object.freeze({birth_date:"1990-02-14",birth_hour:8,birth_minute:25,country:"台灣"}),
      prompts: Object.freeze([
        "請排我的八字命盤。只看職涯，我現在該換工作，還是先等半年？",
        "補充一個不能讓步的條件：我不接受降底薪。現在每月固定稅前 NT$60,000，新公司的書面報價是 NT$58,000 固定底薪，另有不保證的獎金。那我這週該做什麼？",
        "哪些是從八字解讀的，哪些是我提供的現實條件？如果要請老師親自再判斷，應該問哪一點？",
      ]),
    },
    unknown: {
      fixture: "虛構案例 B｜1988-02-04，台灣，出生時辰未知",
      profile: Object.freeze({birth_date:"1988-02-04",birth_time_unknown:true,country:"台灣"}),
      prompts: Object.freeze([
        "請排我的八字命盤，但出生時辰不知道。能先看哪些部分？",
        "就用已確定的部分談工作。哪些不能解讀？不要替我補出生時辰。",
      ]),
    },
  });

  const LABELS = {year:"年柱",month:"月柱",day:"日柱",hour:"時柱",day_master:"日主"};
  const PILLAR = /^[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]$/u;
  const DAY_MASTER = /^[甲乙丙丁戊己庚辛壬癸][木火土金水]$/u;

  function payloadFor(caseId, step, history) {
    const selected = CASES[caseId];
    if (!selected || !Number.isInteger(step) || step < 0 || step >= selected.prompts.length) {
      throw new Error("unknown_step");
    }
    return {
      question: selected.prompts[step],
      profile: {...selected.profile},
      chat_history: history.map(({role, content}) => ({role, content})),
      language:"zh-Hant",
      use_thinking:false,
      follow_up_birth_chart: step > 0,
    };
  }

  function chartValues(chart) {
    if (chart?.system !== "bazi" || !chart.pillars || !PILLAR.test(chart.pillars.day || "") ||
        !DAY_MASTER.test(chart.day_master || "")) throw new Error("chart_unverified");
    return Object.fromEntries(Object.keys(LABELS).map(key => {
      const value = key === "day_master" ? chart.day_master : chart.pillars[key];
      if (value !== null && !(key === "day_master" ? DAY_MASTER : PILLAR).test(value || "")) {
        throw new Error("chart_unverified");
      }
      return [key, value];
    }));
  }

  function evaluateResult(data, priorChart, caseId) {
    if (data?.status !== "ok") throw new Error("interpretation_unavailable");
    const chart = chartValues(data.result?.birth_chart);
    if (caseId === "unknown" && chart.hour !== null) throw new Error("chart_unverified");
    if (priorChart && Object.keys(LABELS).some(k => priorChart[k] !== chart[k])) {
      throw new Error("chart_changed");
    }
    if (data._meta?.kind === "birth_chart_only") return {chart, answer:null};
    const answer = typeof data.result?.core_conclusion === "string" ?
      data.result.core_conclusion.trim() : "";
    if (!answer || data._meta?.kind !== "birth_chart") throw new Error("interpretation_unavailable");
    return {chart, answer};
  }

  async function getJSON(path, options, timeout) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    try {
      const response = await fetch(path, {...options, credentials:"same-origin", signal:controller.signal});
      if (response.status === 401) throw new Error("authentication_needed");
      if (response.status === 429) throw new Error("rate_limited");
      if (!response.ok || !response.headers.get("content-type")?.includes("application/json")) {
        throw new Error("interpretation_unavailable");
      }
      return await response.json();
    } finally {clearTimeout(timer);}
  }

  function mount(doc) {
    const query = id => doc.getElementById(id);
    const next = query("next");
    const reset = query("reset");
    const status = query("demo-status");
    const turnList = query("turns");
    const choices = Array.from(doc.querySelectorAll("[data-case]"));
    let caseId = "career", step = 0, history = [], chart = null, busy = false, pendingQuestion = false, readyAt = 0, halted = false;
    const uiStatus = (value, error = false) => {
      status.textContent = value;
      status.classList.toggle("error", error);
    };
    function refreshControls() {
      choices.forEach(b => {
        b.disabled = busy;
        b.setAttribute("aria-pressed", String(b.dataset.case === caseId));
      });
      reset.disabled = busy;
      next.disabled = busy || halted || step === CASES[caseId].prompts.length;
      next.firstElementChild.textContent = busy ? "引路人正在回答…" : step === CASES[caseId].prompts.length ?
        "本案例示範完成" : halted ? "請重來後再試" : pendingQuestion ? "重試這一題（不會自動重送）" : CASES[caseId].prompts[step];
    }
    function select(id) {
      if (busy || !CASES[id]) return;
      caseId = id; step = 0; history = []; chart = null; pendingQuestion = false; halted = false;
      query("fixture").textContent = CASES[id].fixture;
      query("chart").hidden = true;
      query("pillars").replaceChildren();
      turnList.replaceChildren();
      uiStatus("點下面的問題開始。");
      refreshControls();
    }
    function drawChart(values) {
      const fields = [];
      for (const [key,label] of Object.entries(LABELS)) {
        const dt = doc.createElement("dt"), dd = doc.createElement("dd");
        dt.textContent = label; dd.textContent = values[key] || "未確定";
        fields.push(dt, dd);
      }
      query("pillars").replaceChildren(...fields);
      query("chart").hidden = false;
    }
    function drawTurn(role, content) {
      const block = doc.createElement("section"), who = doc.createElement("span"), words = doc.createElement("p");
      block.className = role === "user" ? "turn question" : "turn answer";
      who.className = "who";
      who.textContent = role === "user" ? "示範提問" : "引路人";
      words.textContent = content;
      block.append(who, words);
      turnList.append(block);
    }
    async function send() {
      if (busy || halted || step >= CASES[caseId].prompts.length) return;
      const data = payloadFor(caseId, step, history);
      busy = true;
      if (!pendingQuestion) {drawTurn("user", data.question); pendingQuestion = true;}
      uiStatus("正在排盤與解讀。若主機剛喚醒，第一題可能稍久。");
      refreshControls();
      try {
        if (!readyAt || Date.now() - readyAt > 120000) {
          const health = await getJSON("./healthz", {cache:"no-store"}, 35000);
          if (health.status !== "ok") throw new Error("interpretation_unavailable");
          readyAt = Date.now();
        }
        const response = await getJSON("./api/v1/divine", {
          method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(data),
        }, 70000);
        const result = evaluateResult(response, chart, caseId);
        chart = result.chart; drawChart(chart);
        if (!result.answer) {
          uiStatus("命盤已排出；這次解讀沒有完成，沒有用預寫答案代替。你可以稍後手動重試。",true);
          return;
        }
        drawTurn("assistant", result.answer);
        history.push({role:"user",content:data.question},{role:"assistant",content:result.answer});
        step++; pendingQuestion = false;
        uiStatus(step === CASES[caseId].prompts.length ? "本案例完成。可換另一個案例。" : "下一題會沿用這張命盤。");
      } catch (e) {
        const copy = {
          authentication_needed:"站台登入未完成或已過期。請重新整理並使用既有登入方式。",
          rate_limited:"請求太頻繁。等一會再試，沒有自動重送。",
          chart_changed:"這次排盤與上題不同，已停止示範。請先檢查版本。",
          chart_unverified:"沒有收到可核對的排盤。請先確認站台已部署支援排盤的版本。",
          AbortError:"等候逾時。沒有自動重送，可稍後手動重試。",
        };
        if (e.message === "chart_changed") halted = true;
        if (e.message === "interpretation_unavailable" || e.name === "AbortError") readyAt = 0;
        uiStatus(copy[e.message] || copy[e.name] || "暫時無法完成示範。沒有自動重送，可稍後手動重試。",true);
      } finally {
        busy = false;
        refreshControls();
      }
    }
    choices.forEach(b => b.addEventListener("click", () => select(b.dataset.case)));
    reset.addEventListener("click", () => select(caseId));
    next.addEventListener("click", send);
    select(caseId);
  }

  if (typeof module === "object" && module.exports) {
    module.exports = {payloadFor, evaluateResult, mount, CASES};
  } else {
    mount(document);
  }
})();
