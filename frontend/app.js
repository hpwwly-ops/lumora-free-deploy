// ======================================================================
// 引路人 Lumora · 前端 SPA · v3.0
// 模組：場景動畫 / 5步onboarding / 聊天 / 抽屜 / +號菜單 / API 呼叫
// 雙層記憶：localStorage（持久）+ 記憶體（會話）
// ======================================================================

(function () {
  "use strict";

  // 後端 API 位址：
  //   LUMORA_API_BASE  → 由部署平台注入（Vercel 環境變數 → window.__LUMORA_API__）
  //   本地開發 :5173   → 打同機 :8000
  //   同源（Render/VPS 單服務模式）→ 同源 /api/v1
  const API_BASE = (
    (window.__LUMORA_API__ || "").trim()         // Vercel/CDN 注入
    || (location.port === "5173" ? `${location.protocol}//${location.hostname}:8000/api/v1` : "")
    || `${location.origin}/api/v1`
  );

  // i18n 捷徑：t("key") / t("key", {name:"…"})；i18n.js 未載入時回 key 本身
  const t = (k, vars) => (window.LUMORA_I18N ? window.LUMORA_I18N.t(k, vars) : k);

  // 登入閘攔截：API 回 401（未登入 / cookie 過期）→ 顯示 App 內登入頁，不顯示錯誤
  function _authGuard(res) {
    if (res && res.status === 401) {
      showLoginGate();
      throw new Error("auth_expired");
    }
    return res;
  }

  // Render Free returns an HTML loading/error page while the app wakes.
  // Never retry an AI POST: a timed-out request may already have reached the model.
  const apiErrorCopy = {
    "zh-Hant": ["服務正在啟動或暫時無法使用，請稍候再送出。", "無法連上服務，請確認網路後再試。", "等待回覆逾時，沒有自動重送。", "網站登入已失效，請重新整理並登入。", "請求過於頻繁，請稍候再試。", "後端或模型沒有完成回覆，請稍後再試。", "送出的內容格式不符，請檢查訊息後再試。"],
    "zh-Hans": ["服务正在启动或暂时不可用，请稍候再发送。", "无法连接服务，请检查网络后再试。", "等待回复超时，没有自动重发。", "网页登录已失效，请刷新并登录。", "请求过于频繁，请稍候再试。", "后端或模型没有完成回复，请稍后再试。", "发送的内容格式不符，请检查消息后再试。"],
    "yue": ["服務啟動緊或者暫時用唔到，請等一陣再發。", "連唔到服務，請檢查網絡再試。", "等回覆逾時，冇自動重發。", "網站登入已失效，請重新整理再登入。", "請求太頻密，請等一陣再試。", "後端或者模型未能回覆，請稍後再試。", "訊息格式唔啱，請檢查後再試。"],
    "en": ["The service is starting or temporarily unavailable. Please try again shortly.", "Can't reach the service. Check your connection and try again.", "The reply timed out. The request was not sent again.", "Your website sign-in expired. Refresh and sign in again.", "Too many requests. Please try again shortly.", "The server or AI couldn’t finish the reply. Please try again later.", "That message wasn't accepted. Check it and try again."],
  };
  const apiErrorKinds = ["not_ready", "network", "reply_timeout", "site_auth", "rate_limited", "server", "invalid"];
  const incompleteCopy = {
    "zh-Hant": "推演還沒完成，沒有自動重送。你可以稍後再試，或先問一個較具體的問題。",
    "zh-Hans": "推演还没完成，没有自动重发。你可以稍后再试，或先问一个更具体的问题。",
    "yue": "推演未完成，冇自動重發。你可以陣間再試，或者先問一個具體問題。",
    "en": "The reading didn’t finish and wasn’t sent again. Try later or ask a more specific question.",
  };

  function apiErrorText(error) {
    let lang = state.lang;
    if (["zh-Hant-HK", "zh-Yue", "zh-HK"].includes(lang)) lang = "yue";
    if (error.message === "model_incomplete") return incompleteCopy[lang] || incompleteCopy["zh-Hant"];
    const copy = apiErrorCopy[lang] || apiErrorCopy["zh-Hant"];
    const index = apiErrorKinds.indexOf(error.message);
    return copy[index < 0 ? apiErrorKinds.indexOf("server") : index];
  }

  async function apiFetchJSON(url, options, timeout, readiness = false) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    try {
      let response;
      try {
        response = await fetch(url, { ...options, signal: controller.signal });
      } catch (err) {
        if (controller.signal.aborted) throw new Error(readiness ? "not_ready" : "reply_timeout");
        throw new Error("network");
      }
      if (response.status === 401 && /^basic\b/i.test(response.headers.get("www-authenticate") || "")) {
        throw new Error("site_auth");
      }
      _authGuard(response);
      const type = response.headers.get("content-type") || "";
      const isJSON = /\bapplication\/(?:json|[a-z0-9.+-]+\+json)\b/i.test(type);
      if ([502, 503, 504].includes(response.status)) {
        if (readiness || !isJSON) throw new Error("not_ready");
        if (response.status === 502) throw new Error("model_incomplete");
        throw new Error(response.status === 504 ? "reply_timeout" : "server");
      }
      if (response.status === 429) throw new Error("rate_limited");
      if (response.status >= 500) throw new Error("server");
      if (!response.ok) throw new Error("invalid");
      if (!isJSON) {
        throw new Error(/\btext\/html\b/i.test(type) ? "not_ready" : "server");
      }
      try {
        return await response.json();
      } catch (err) {
        throw new Error(controller.signal.aborted ? (readiness ? "not_ready" : "reply_timeout") : "server");
      }
    } finally {
      clearTimeout(timer);
    }
  }

  let apiReadyAt = 0;
  let readinessCheck = null;
  async function ensureAPIReady() {
    // Short-lived check so an idle tab never sends a question into a cold start.
    if (apiReadyAt && Date.now() - apiReadyAt < 120000) return;
    if (!readinessCheck) {
      readinessCheck = (async () => {
        const healthURL = API_BASE.replace(/\/api\/v1\/?$/, "") + "/healthz";
        for (let attempt = 0; attempt < 2; attempt++) {
          try {
            const data = await apiFetchJSON(healthURL, { cache: "no-store" }, 35000, true);
            if (!data || data.status !== "ok") throw new Error("not_ready");
            apiReadyAt = Date.now();
            return;
          } catch (err) {
            // Only the health GET may be retried; the user's POST is sent once.
            if (attempt || !["not_ready", "network"].includes(err.message)) throw err;
            await new Promise(resolve => setTimeout(resolve, 1500));
          }
        }
      })().finally(() => { readinessCheck = null; });
    }
    return readinessCheck;
  }

  function askJSON(path, payload) {
    return apiFetchJSON(`${API_BASE}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify(payload),
    }, 75000);
  }

  async function askChatStream(payload, onDelta) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 75000);
    let reader;
    try {
      const res = await fetch(`${API_BASE}/chat/stream`, {
        method: "POST",
        headers: {"Content-Type": "application/json", "Accept": "text/event-stream"},
        credentials: "include",
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      if (res.status === 401 && /^basic\b/i.test(res.headers.get("www-authenticate") || "")) {
        throw new Error("site_auth");
      }
      _authGuard(res);
      if (res.status === 429) throw new Error("rate_limited");
      if ([502, 503, 504].includes(res.status)) throw new Error("not_ready");
      if (!res.ok) throw new Error("invalid");
      if (!res.body || !(res.headers.get("content-type") || "").includes("text/event-stream")) {
        throw new Error("not_ready");
      }
      reader = res.body.getReader();
      const decoder = new TextDecoder();
      let pending = "", answer = "", finished = false;
      for (;;) {
        const {value, done} = await reader.read();
        if (done) break;
        pending += decoder.decode(value, {stream: true});
        let boundary;
        while ((boundary = pending.indexOf("\n\n")) >= 0) {
          const line = pending.slice(0, boundary);
          pending = pending.slice(boundary + 2);
          if (!line.startsWith("data: ")) continue;
          let frame;
          try { frame = JSON.parse(line.slice(6)); }
          catch { throw new Error("model_incomplete"); }
          if (frame.kind === "delta" && typeof frame.text === "string") {
            answer += frame.text;
            onDelta(frame.text);
          } else if (frame.kind === "error") {
            const kind = {429:"rate_limited", 502:"model_incomplete", 504:"reply_timeout"}[frame.status];
            throw new Error(kind || "server");
          } else if (frame.kind === "done") {
            finished = true;
          }
        }
        if (finished) break;
      }
      if (!finished || !answer.trim()) throw new Error("model_incomplete");
      return answer.trim();
    } catch (err) {
      if (controller.signal.aborted) throw new Error("reply_timeout");
      if (err instanceof TypeError) throw new Error("network");
      throw err;
    } finally {
      clearTimeout(timer);
      if (reader) {
        try { await reader.cancel(); } catch { /* stream already closed */ }
      }
    }
  }

  // ==================================================================
  // State
  // ==================================================================
  const STORAGE_KEY = "lumora_v3_state";

  const state = {
    lang: "zh-Hant",
    profile: null,        // { name, sex, birth_date, birth_hour, birth_minute, country, province, occupation_category, ... }
    profileComplete: false,
    chats: [],            // [{ id, title, messages: [...] }]
    activeChatId: null,
    onboardingStep: 1,
    enginesMeta: null,    // 從 /api/v1/engines 取
    targetProfile: null,  // 合盤他者 { relation, name, sex, birth_date, birth_hour, birth_minute, birth_shichen, birth_time_unknown, birthplace }
  };

  // ==================================================================
  // 持久化（雙層記憶之長期層）
  // ==================================================================
  function saveState() {
    try {
      const snapshot = {
        lang: state.lang,
        profile: state.profile,
        profileComplete: state.profileComplete,
        chats: state.chats.map(c => ({
          ...c,
          messages: c.messages.map(({ image, ...rest }) => rest),
        })),
        activeChatId: state.activeChatId,
        targetProfile: state.targetProfile,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
    } catch (e) { console.warn("save failed", e); }
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const s = JSON.parse(raw);
      Object.assign(state, s);
    } catch (e) { console.warn("load failed", e); }
  }

  // ==================================================================
  // DOM helpers
  // ==================================================================
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => document.querySelectorAll(sel);

  function show(screenId) {
    $$(".screen").forEach(s => s.classList.remove("active"));
    $("#" + screenId).classList.add("active");
    window.scrollTo(0, 0);
  }

  function toast(text, ms = 2200) {
    const t = $("#toast");
    t.textContent = text;
    t.classList.add("show");
    clearTimeout(t._timer);
    t._timer = setTimeout(() => t.classList.remove("show"), ms);
  }

  function showLoading(text) {
    $(".loading-text").textContent = text || t("loading");
    $("#loading").classList.add("show");
  }

  function hideLoading() {
    $("#loading").classList.remove("show");
  }

  // ==================================================================
  // 打字泡泡（取代全螢幕 loading，僅在聊天流中顯示三點跳動）
  // ==================================================================
  function showTypingBubble() {
    const list = $("#chat-list");
    if ($("#typing-bubble")) return;
    const el = document.createElement("div");
    el.className = "msg assistant typing";
    el.id = "typing-bubble";
    el.innerHTML = '<span class="dot"></span><span class="dot"></span><span class="dot"></span>';
    list.appendChild(el);
    list.scrollTop = list.scrollHeight;
  }

  function removeTypingBubble() {
    const el = $("#typing-bubble");
    if (el) el.remove();
  }

  // ==================================================================
  // 路由邏輯：預設走推演，只有明確是閒聊才走 /chat
  // （引路人的用戶幾乎所有訊息都是命理相關）
  // ==================================================================

  // 明確閒聊關鍵詞 → 走 /chat
  const CHAT_ONLY_PATTERNS = [
    /^(你好|嗨|hi|hello|哈囉|早安|午安|晚安)[！!。,，\s]*$/i,
    /^(謝謝|感謝|多謝|thx|thanks)[！!。,，\s]*$/i,
    /^(好的|好|ok|okay|嗯|哦|哈|呵|哇)[！!。,，\s]*$/i,
    /^(再見|掰掰|bye|晚點見)[！!。,，\s]*$/i,
  ];

  // 髒話／宣洩／情緒反應／一字一句的閒聊 → 一律走 /chat，絕不起卦
  // （「操你媽」是在罵人，不是在算你跟你媽）
  // 髒話只抓明確罵人用法，避免誤傷「操作」「幹部」「可靠」「干支」「他媽媽」
  const VENT_PATTERNS = [
    /(操你|肏|幹你|幹他|幹她|幹咧|幹啦|幹死|^幹[！!]?$|他媽的|她媽的|你媽的|操你媽|幹你媽|^(他|她|你)媽[！!]?$|靠北|靠腰|靠杯|靠夭|^靠[！!啦]?$|去死|^滾|滾開|滾蛋|白癡|白痴|智障|腦殘|垃圾|廢物|賤人|賤貨|婊子|雞掰|機掰|三小|沙小|放屁|狗屁|屁啦|fuck|shit|wtf|bitch|asshole|damn)/i,
    /^(氣死|煩死|累死|笑死|無言|無語|崩潰|受不了|爛透|有夠爛|夠了|算了|隨便|不管了|好煩|好累|好氣|好難過|好想哭|想哭|唉|哎|嘖|呵呵|哈哈+|哭哭|嗚嗚|QQ|lol|lmao|omg)[！!。,，~～\s]*$/i,
    /^(蛤|啊+|哦+|喔+|欸+|嗯+|呃+|額+|哼|嘻+|哇+|嗯哼|呦|喲|哎呀|哎喲|天啊|我的天|天哪)[？?！!。,，~～\s]*$/i,
    /^(真的假的|真假|然後呢|所以呢|所以|然後|不是吧|不會吧|是喔|是嗎|是哦|真的嗎|真的喔|騙人|怎麼會|怎會|什麼|什麼意思|啥|啥意思|沒事|沒什麼|沒有|不用|不要|不是|對|對啊|對阿|沒錯|是的|好吧|好啦|行|行吧|可以|OK啦|知道了|了解|明白|收到)[？?！!。,，~～\s]*$/i,
    /^(你誰|你是誰|你幹嘛|你在幹嘛|你想幹嘛|你什麼意思|你說什麼|你在說什麼|你懂什麼|你閉嘴|閉嘴|不要說了|別說了|夠了啦)[？?！!。,，~～\s]*$/i,
    /^[\p{P}\p{S}\s]+$/u,              // 純標點／符號／emoji
    /^[A-Za-z\s'!?.,]{1,12}$/,         // 極短英文反應：no / what / why / ok bro
  ];

  // 「真的在問」才走推演：要嘛命中推演關鍵詞，要嘛是夠長且帶疑問意圖的句子
  const QUESTION_MARKERS = /[?？]|嗎|呢$|怎麼|怎樣|如何|該不該|能不能|會不會|是不是|有沒有|為什麼|為何|要不要|可不可以|適不適合|好不好|行不行/;

  const CHART_COMMAND = /算命|(?:排|看|讀|读|解|給|给|列|打開|打开).{0,8}(?:命[盤盘]|八字|四柱)|(?:命[盤盘]|八字|四柱).{0,8}(?:怎[麼么]|如何|分析|解[讀读])|\b(?:my birth chart|my bazi|bazi reading|four pillars reading)\b|^[請请]?(?:排[盤盘]|八字|四柱)[。！!]?$/i;
  const CHART_DECLINED = /(?:先[別别]|不要|不用|不想|不需要|別|别).{0,4}(?:算命|排[盤盘]|看命[盤盘]|算八字)|^(?:[請请]問)?(?:算命|命[盤盘]|八字|四柱)(?:是|有)什[麼么]|(?:what is (?:bazi|a birth chart)|don.t (?:read|calculate) my birth chart)/i;
  const TECH_QUESTION = /卡機|卡机|當機|当机|閃退|闪退|收不到回[覆复]|連線錯誤|连接错误|(?:網站|网站|網頁|网页|app).{0,8}(?:打不開|打不开|載入|载入|崩潰|崩溃|登入|报错|報錯)|(?:為什麼|为什么).{0,12}(?:[沒没]回|[沒没]幫我算)|rate limit|crash/i;

  function shouldContinueChart(question, previous) {
    if (!previous?.result?.birth_chart) return false;
    const text = question.trim();
    if (!text || CHART_DECLINED.test(text) || TECH_QUESTION.test(text)
        || /^(?:換個話題|换个话题|先聊別的|先聊别的|不談這個|不谈这个)|(?:換|换)(?:一個人|一个人|另一位)|(?:他|她|伴侶|伴侣|我媽|我妈|我爸)(?:的命[盤盘]|的八字)/u.test(text)) return false;
    const relatedConstraint = /^(?:但(?:是|我)?|不過|不过|(?:再)?補充|(?:再)?补充|如果|假如|假設|假设)/u.test(text)
      && /工作|事[業业]|[轉转]職|[換换]工作|離[職职]|离职|[職职]涯|底薪|降薪|薪[資资水]|[條条]件|感情|婚姻|關係|关系|命[盤盘]|八字|時辰|时辰|時柱|时柱/u.test(text);
    return relatedConstraint
      || /^(?:那|所以)[，,\s]*(?:我)?(?:這週|这周|接下來|接下来|現在|现在)?(?:該|该|可以|要)(?:做|怎|先).{0,18}[？?。！!]?$/u.test(text)
      || /^(?:(?:那|所以)[，,\s]*)?(?:(?:我的?|那個|那个|這個|这个)?(?:事[業业]|工作|感情|婚姻|[財财][運运]|[財财][務务]|人[際际]|未[來来]|明年|今年|流年|日主|日柱|[時时]柱)|[庚辛壬癸甲乙丙丁戊己][木火土金水])(?:.{0,10})[？?。！!]?$/u.test(question.trim())
      || /^(?:這|这|那).{0,2}(?:代表什[麼么]|怎[麼么]理解|什[麼么]意思|有什[麼么]意思)[？?。！!]?$/u.test(question.trim())
      || /^(?:and (?:work|career|relationships?|money|next year)|what does (?:this|that) mean)\??$/i.test(question.trim());
  }

  const TRADITIONAL_METHOD = /占卜|起卦|卜卦|卦象|抽[簽籤牌卦]|求[簽籤]|塔[羅罗]|靈棋|灵棋|八字|紫微|六爻|奇門|奇门|梅花易[數数]|六壬|太乙|風水|风水|擇日|择日|擇吉|择吉|堪輿|堪舆|解[夢梦]|面相|掌相|看相|命[盤盘格]|[運运]勢|运势|流年|大[運运]|[財财]運|财运|事[業业][運运]|感情[運运]|合[盤盘]/u;
  const READING_ASK = /(?:幫|帮|請|请|想|可不可以|能不能)?.{0,3}(?:算|[測测]|占|看).{0,4}(?:事[業业]|感情|前途|姻緣|姻缘|桃花|未來|未来)/u;
  const ABOUT_METHOD = /^(?:[請请]問|[請请]问)?(?:什[麼么]是|解[釋释]一下|定義一下)(?:占卜|八字|紫微|命[盤盘]|算命|塔[羅罗]|六爻)|(?:八字|紫微|塔[羅罗]|六爻|算命).{0,9}(?:差[別别]|有科[學学]依據|怎[麼么]運作|[發发]展史)/u;

  function isDivinationIntent(text) {
    const t = (text || "").trim();
    if (!t || CHART_DECLINED.test(t) || ABOUT_METHOD.test(t)) return false;
    if (TECH_QUESTION.test(t) && !/(?:請|请|直接|還是|还是|幫|帮).{0,5}(?:排|算|看).{0,5}(?:命[盤盘]|八字|四柱|命)/u.test(t)) return false;
    if (CHART_COMMAND.test(t)) return true;
    if (t.length <= 15 && CHAT_ONLY_PATTERNS.some(r => r.test(t))) return false;
    if (!TRADITIONAL_METHOD.test(t) && VENT_PATTERNS.some(r => r.test(t))) return false;
    // An ordinary decision is not a divination request. Active chart follow-ups
    // are identified separately, from the preceding reply in this thread.
    return TRADITIONAL_METHOD.test(t) || READING_ASK.test(t);
  }

  // 偵測「這句話」寫的是什麼語言／文字，讓回覆跟著訊息走、而不是跟著介面語言設定走
  // （介面選繁體但打簡體 → 回簡體；打英文 → 回英文；寫書面粵語 → 回粵語）
  // 系統只支援四語：zh-Hant（台灣）／zh-Hans（大陸）／yue（香港）／en；其他語種一律回介面語言
  function detectMessageLang(text) {
    const t = (text || "").trim();
    if (!t) return state.lang;
    const han = (t.match(/[一-鿿]/g) || []).length;
    const latin = (t.match(/[A-Za-z]/g) || []).length;
    if (han === 0 && latin >= 2) return "en";           // 純拉丁字母 → English
    if (han === 0) return state.lang;                   // 純符號／數字 → 跟介面
    if (/[係唔嘅咗啲嘢咁冇佢哋喺]|點解|乜嘢/.test(t)) return "yue";  // 書面粵語標記
    // 簡／繁：各取一組「只在該文字出現」的常用字計數
    const simp = (t.match(/[这个们么说对时会国为来发问题还没过现实开关动点让样产业经济应该务请谢爱变记觉识认给种长间]/g) || []).length;
    const trad = (t.match(/[這個們麼說對時會國為來發問題還沒過現實開關動點讓樣產業經濟應該務請謝愛變記覺識認給種長間]/g) || []).length;
    if (simp > trad) return "zh-Hans";
    if (trad > simp) return "zh-Hant";
    return state.lang;                                  // 全是簡繁共用字，無法分辨 → 跟介面
  }

  // ==================================================================
  // 場景 SVG（夜色山路 + 雙人剪影 + 古燈）
  // ==================================================================
  function renderScene() {
    const svg = `<svg viewBox="0 0 400 700" preserveAspectRatio="xMidYMax slice" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <radialGradient id="lampGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#E8923F" stop-opacity="0.9"/>
          <stop offset="40%" stop-color="#C06A2B" stop-opacity="0.5"/>
          <stop offset="100%" stop-color="#C06A2B" stop-opacity="0"/>
        </radialGradient>
        <linearGradient id="mistGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#1a2440" stop-opacity="0"/>
          <stop offset="100%" stop-color="#1a2440" stop-opacity="0.45"/>
        </linearGradient>
        <filter id="softBlur">
          <feGaussianBlur stdDeviation="1.2"/>
        </filter>
      </defs>

      <!-- 遠山 -->
      <path d="M0 480 L0 380 L60 340 L120 360 L180 310 L240 345 L300 320 L360 350 L400 330 L400 480 Z"
            fill="#1a2440" opacity="0.7"/>
      <!-- 中山 -->
      <path d="M0 510 L0 410 L40 390 L90 420 L150 380 L210 410 L280 385 L340 410 L400 395 L400 510 Z"
            fill="#142543" opacity="0.85"/>
      <!-- 近山＋山路 -->
      <path d="M0 700 L0 480 L70 440 L140 470 L220 430 L290 460 L360 440 L400 460 L400 700 Z"
            fill="#0b1530"/>
      <!-- 山路（從遠處向近處延伸）-->
      <path d="M200 470 Q205 540 195 610 Q188 660 200 700"
            stroke="#2a3556" stroke-width="22" fill="none" opacity="0.55"/>
      <path d="M200 470 Q205 540 195 610 Q188 660 200 700"
            stroke="#3a4670" stroke-width="3" fill="none" opacity="0.4" stroke-dasharray="4 8"/>

      <!-- 霧氣 -->
      <rect x="0" y="380" width="400" height="320" fill="url(#mistGrad)" opacity="0.6"/>

      <!-- 燈光暈 -->
      <circle cx="180" cy="555" r="60" fill="url(#lampGlow)">
        <animate attributeName="r" values="58;64;58" dur="3.5s" repeatCount="indefinite"/>
        <animate attributeName="opacity" values="0.85;1;0.85" dur="3.5s" repeatCount="indefinite"/>
      </circle>

      <!-- 雙人剪影（左：引路人持燈；右：旅人）-->
      <g filter="url(#softBlur)">
        <!-- 引路人 -->
        <path d="M170 510
                 Q172 502 175 498
                 Q178 494 175 488
                 Q172 482 175 478
                 Q180 474 182 480
                 Q184 488 182 494
                 L184 504
                 L188 540
                 L184 580
                 L186 620
                 L180 622
                 L177 580
                 L172 540
                 L168 525 Z" fill="#050b18"/>
        <!-- 引路人持燈的手＋燈 -->
        <line x1="184" y1="525" x2="178" y2="555" stroke="#050b18" stroke-width="3"/>
        <rect x="174" y="552" width="8" height="10" fill="#050b18"/>
        <circle cx="178" cy="558" r="5" fill="#E8923F" opacity="0.95"/>

        <!-- 旅人 -->
        <path d="M212 514
                 Q214 506 217 502
                 Q220 498 217 492
                 Q214 486 217 482
                 Q222 478 224 484
                 Q226 492 224 498
                 L226 508
                 L230 544
                 L226 584
                 L228 622
                 L222 624
                 L219 584
                 L214 544
                 L210 528 Z" fill="#0a1428"/>
      </g>

      <!-- 星星閃爍 -->
      <g fill="#F5EFE6" opacity="0.65">
        <circle cx="50" cy="60" r="1.2"><animate attributeName="opacity" values="0.3;0.9;0.3" dur="2.8s" repeatCount="indefinite"/></circle>
        <circle cx="120" cy="40" r="0.8"><animate attributeName="opacity" values="0.4;1;0.4" dur="3.4s" repeatCount="indefinite"/></circle>
        <circle cx="260" cy="80" r="1"><animate attributeName="opacity" values="0.5;0.9;0.5" dur="2.2s" repeatCount="indefinite"/></circle>
        <circle cx="340" cy="50" r="1.3"><animate attributeName="opacity" values="0.3;1;0.3" dur="3.8s" repeatCount="indefinite"/></circle>
        <circle cx="180" cy="100" r="0.9"><animate attributeName="opacity" values="0.4;0.8;0.4" dur="2.6s" repeatCount="indefinite"/></circle>
        <circle cx="80" cy="140" r="0.7"><animate attributeName="opacity" values="0.3;0.7;0.3" dur="3s" repeatCount="indefinite"/></circle>
        <circle cx="300" cy="160" r="1.1"><animate attributeName="opacity" values="0.4;0.9;0.4" dur="2.5s" repeatCount="indefinite"/></circle>
        <circle cx="370" cy="120" r="0.8"><animate attributeName="opacity" values="0.3;0.8;0.3" dur="3.2s" repeatCount="indefinite"/></circle>
      </g>
    </svg>`;
    $("#scene-container").innerHTML = svg;
  }

  // ==================================================================
  // Onboarding
  // ==================================================================
  function setupOnboarding() {
    // 動態填入小時、分鐘
    const hourSel = $("#ob-birth-hour");
    LUMORA_DATA.hours.forEach(h => {
      const opt = document.createElement("option");
      opt.value = h;
      opt.textContent = h.toString().padStart(2, "0") + " 時";
      hourSel.appendChild(opt);
    });
    const minSel = $("#ob-birth-minute");
    LUMORA_DATA.minutes.forEach(m => {
      const opt = document.createElement("option");
      opt.value = m;
      opt.textContent = m.toString().padStart(2, "0") + " 分";
      minSel.appendChild(opt);
    });

    // 國家 + 搜尋
    const countrySel = $("#ob-country");
    const countrySearch = $("#ob-country-search");
    const provSel = $("#ob-province");
    const provSearch = $("#ob-province-search");

    function _populateCountry() {
      countrySel.innerHTML = '<option value="">' + t("please_select") + '</option>';
      const q = countrySearch.value.toLowerCase();
      LUMORA_DATA.countries.forEach(c => {
        if (!q || c.name.includes(q) || c.code.toLowerCase().includes(q)) {
          const opt = document.createElement("option");
          opt.value = c.code;
          opt.textContent = c.name;
          countrySel.appendChild(opt);
        }
      });
    }
    _populateCountry();
    countrySearch.addEventListener("input", _populateCountry);

    function _populateProvince() {
      const q = provSearch.value.toLowerCase();
      const c = LUMORA_DATA.countries.find(x => x.code === countrySel.value);
      if (!c) return;
      const prev = provSel.value;
      provSel.innerHTML = '<option value="">' + t("please_select") + '</option>';
      c.provinces.forEach(p => {
        if (!q || p.name.toLowerCase().includes(q)) {
          const opt = document.createElement("option");
          opt.value = JSON.stringify(p);
          opt.textContent = p.name;
          provSel.appendChild(opt);
        }
      });
      if (prev) {
        const match = Array.from(provSel.options).find(o => o.value === prev);
        if (match) provSel.value = prev;
      }
    }

    countrySel.addEventListener("change", () => {
      provSearch.value = "";
      provSearch.disabled = !countrySel.value;
      provSel.innerHTML = '<option value="">' + t("please_select") + '</option>';
      const c = LUMORA_DATA.countries.find(x => x.code === countrySel.value);
      if (c) {
        c.provinces.forEach(p => {
          const opt = document.createElement("option");
          opt.value = JSON.stringify(p);
          opt.textContent = p.name;
          provSel.appendChild(opt);
        });
      }
    });
    provSearch.addEventListener("input", _populateProvince);

    // 職業
    const occSel = $("#ob-occupation");
    LUMORA_DATA.occupations.forEach(o => {
      const opt = document.createElement("option");
      opt.value = o;
      opt.textContent = o;
      occSel.appendChild(opt);
    });

    // seg-radio（支援多組：性別、時辰模式）
    $$(".seg-radio .seg").forEach(btn => {
      btn.addEventListener("click", () => {
        btn.closest(".seg-radio").querySelectorAll(".seg").forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
        // 時辰模式切換
        if (btn.dataset.timeMode) _onTimeModeChange(btn.dataset.timeMode);
      });
    });

    // 時辰模式顯示控制
    function _onTimeModeChange(mode) {
      const exactWrap = $("#ob-exact-time-wrap");
      const shichenWrap = $("#ob-shichen-wrap");
      const unknownHint = $("#ob-unknown-time-hint");
      exactWrap.style.display = mode === "exact" ? "" : "none";
      shichenWrap.style.display = mode === "shichen" ? "" : "none";
      unknownHint.style.display = mode === "unknown" ? "" : "none";
    }
    // 預設精確模式：隱藏其他
    _onTimeModeChange("exact");

    // 下一步
    $$(".next-btn").forEach(btn => {
      btn.addEventListener("click", () => goStep(parseInt(btn.dataset.next, 10)));
    });
    $$(".back-btn").forEach(btn => {
      btn.addEventListener("click", () => goStep(parseInt(btn.dataset.back, 10)));
    });

    $("#btn-finish-onboarding").addEventListener("click", finishOnboarding);
  }

  function goStep(n) {
    // 校驗當前步
    const cur = state.onboardingStep;
    if (n > cur) {
      if (!validateStep(cur)) return;
    }
    state.onboardingStep = n;
    $$(".ob-step").forEach(s => s.classList.remove("active"));
    $$(`.ob-step[data-step="${n}"]`).forEach(s => s.classList.add("active"));
    // 進度點
    $$(".ob-progress .dot").forEach((d, i) => {
      d.classList.remove("active", "done");
      if (i + 1 < n) d.classList.add("done");
      else if (i + 1 === n) d.classList.add("active");
    });
  }

  function validateStep(n) {
    if (n === 1) {
      const name = $("#ob-name").value.trim();
      if (!name) { toast(t("toast_name_required")); return false; }
      const sex = $$(".seg-radio .seg.active")[0];
      if (!sex) { toast(t("toast_gender_required")); return false; }
    }
    return true;
  }

  function finishOnboarding() {
    if (!validateStep(1)) { goStep(1); return; }
    const sexBtn = $(".seg-radio .seg.active[data-sex]");
    const provRaw = $("#ob-province").value;
    let prov = null, lng = null;
    if (provRaw) {
      try { prov = JSON.parse(provRaw); lng = prov.lng; } catch (e) {}
    }
    const country = LUMORA_DATA.countries.find(c => c.code === $("#ob-country").value);

    // 出生時辰解析
    const timeMode = ($("#ob-time-mode-group .seg.active") || {}).dataset?.timeMode || "exact";
    let birth_hour = null, birth_minute = null, birth_shichen = null, birth_time_unknown = false;
    if (timeMode === "exact") {
      birth_hour = $("#ob-birth-hour").value !== "" ? parseInt($("#ob-birth-hour").value, 10) : null;
      birth_minute = $("#ob-birth-minute").value !== "" ? parseInt($("#ob-birth-minute").value, 10) : null;
    } else if (timeMode === "shichen") {
      const shichenEl = $("#ob-birth-shichen");
      birth_shichen = shichenEl.value || null;
      const sel = shichenEl.selectedOptions[0];
      if (sel && sel.dataset.hour !== undefined) {
        birth_hour = parseInt(sel.dataset.hour, 10);
        birth_minute = 0;
      }
    } else {
      birth_time_unknown = true;
    }

    state.profile = {
      name: $("#ob-name").value.trim(),
      nickname: $("#ob-nickname").value.trim() || null,
      sex: sexBtn ? sexBtn.dataset.sex : "M",
      birth_date: $("#ob-birth-date").value || null,
      birth_hour,
      birth_minute,
      birth_shichen: birth_shichen || null,
      birth_time_unknown,
      birth_time_mode: timeMode,
      country: country ? country.name : null,
      province: prov ? prov.name : null,
      birth_longitude: lng,
      birth_location: prov && country ? `${country.name} · ${prov.name}` : null,
      occupation_category: $("#ob-occupation").value || null,
      occupation_keyword: $("#ob-occupation-detail").value.trim() || null,
      timezone: "Asia/Taipei",
    };
    state.profileComplete = true;
    saveState();
    show("screen-home");
  }

  // ==================================================================
  // 聊天
  // ==================================================================
  function newChat(firstMessage) {
    const id = "c_" + Date.now();
    const chat = {
      id,
      title: firstMessage ? firstMessage.slice(0, 24) : t("new_chat"),
      messages: [],
      created_at: new Date().toISOString(),
    };
    state.chats.unshift(chat);
    state.activeChatId = id;
    saveState();
    return chat;
  }

  function getActiveChat() {
    return state.chats.find(c => c.id === state.activeChatId);
  }

  function renderChatList() {
    const chat = getActiveChat();
    const list = $("#chat-list");
    list.innerHTML = "";
    if (!chat) return;

    $("#chat-title").textContent = chat.title || t("guide");

    chat.messages.forEach((msg, idx) => {
      const el = document.createElement("div");
      el.className = "msg " + msg.role;
      if (msg.role === "user") {
        if (msg.image) {
          const img = document.createElement("img");
          img.src = msg.image;
          img.className = "msg-image";
          img.alt = "圖片";
          el.appendChild(img);
        }
        if (msg.content) {
          const textEl = document.createElement("div");
          textEl.textContent = msg.content;
          el.appendChild(textEl);
        }
        attachLongPress(el, idx);
      } else if (msg.role === "assistant") {
        el.innerHTML = renderAssistantContent(msg);
        attachLongPress(el, idx);
      }
      list.appendChild(el);
    });
    list.scrollTop = list.scrollHeight;
  }

  function renderAssistantContent(msg) {
    // 若有結構化結果就用結構化顯示
    if (msg.result) {
      const r = msg.result;
      let html = "";
      if (r.birth_chart?.pillars) {
        const chart = r.birth_chart;
        const labels = state.lang === "en"
          ? ["BaZi chart", "Year", "Month", "Day", "Hour", "Day master", "Not determined", "Local civil time; solar terms mark year and month boundaries."]
          : state.lang === "zh-Hans"
          ? ["八字命盘", "年柱", "月柱", "日柱", "时柱", "日主", "未确定", "按出生地钟表时间排盘，年月以节气为界。"]
          : ["八字命盤", "年柱", "月柱", "日柱", "時柱", "日主", "未確定", "按出生地鐘錶時間排盤，年月以節氣為界。"];
        const columns = ["year", "month", "day", "hour"].map((key, i) => `${labels[i + 1]}：${escapeHtml(chart.pillars[key] || labels[6])}`);
        html += `<div class="reading-block"><div class="reading-block-title">${labels[0]}</div><div>${columns.join("　")}</div><div>${labels[5]}：${escapeHtml(chart.day_master || labels[6])}</div><small>${labels[7]}</small></div>`;
      }
        if (r.core_conclusion) {
        html += `<div>${escapeHtml(r.core_conclusion)}</div>`;
      }
      if (r.state) {
        html += `<div class="reading-block"><div class="reading-block-title">${t("rb_state")}</div><div>${escapeHtml(r.state)}</div></div>`;
      }
      if (r.multi_perspectives && r.multi_perspectives.length) {
        html += `<div class="reading-block"><div class="reading-block-title">${t("rb_perspectives")}</div><ul>${r.multi_perspectives.map(p => `<li>${escapeHtml(p.view || p)}</li>`).join("")}</ul></div>`;
      }
      if (r.resonance_points && r.resonance_points.length) {
        html += `<div class="reading-block"><div class="reading-block-title">${t("rb_resonance")}</div><ul>${r.resonance_points.map(p => `<li>${escapeHtml(p)}</li>`).join("")}</ul></div>`;
      }
      if (r.divergence_points && r.divergence_points.length) {
        html += `<div class="reading-block"><div class="reading-block-title">${t("rb_divergence")}</div><ul>${r.divergence_points.map(p => `<li>${escapeHtml(p)}</li>`).join("")}</ul></div>`;
      }
      if (r.risk_focus && r.risk_focus.length) {
        html += `<div class="reading-block"><div class="reading-block-title">${t("rb_risk")}</div><ul>${r.risk_focus.map(p => `<li>${escapeHtml(p)}</li>`).join("")}</ul></div>`;
      }
      if (r.timing_window) {
        html += `<div class="reading-block"><div class="reading-block-title">${t("rb_timing")}</div><div>${escapeHtml(r.timing_window)}</div></div>`;
      }
      if (r.yinluren_guidance) {
        html += `<div class="reading-block"><div class="reading-block-title">${t("rb_guidance")}</div><div>${escapeHtml(r.yinluren_guidance)}</div></div>`;
      }
      return html;
    }
    return '<div class="assistant-plain">' + escapeHtml(msg.content || "") + '</div>';
  }

  function escapeHtml(s) {
    if (typeof s !== "string") s = JSON.stringify(s);
    return s.replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c]));
  }

  let questionPending = false;
  function setQuestionPending(value) {
    questionPending = value;
    for (const id of ["#btn-send-home", "#btn-send-chat"]) {
      const btn = $(id);
      if (btn) btn.disabled = value;
    }
  }

  async function sendQuestion(question) {
    if (questionPending) return;
    setQuestionPending(true);
    let liveText = "";
    let liveBubble;
    let chat = getActiveChat();
    if (!chat) chat = newChat(question);

    // 加入用戶訊息（含圖片）
    const userMsg = { role: "user", content: question };
    let _imageB64 = null;
    if (_pendingImage) {
      userMsg.image = _pendingImage.dataUrl;
      // 擷取純 base64（去掉 data:image/...;base64, 前綴）
      _imageB64 = _pendingImage.dataUrl.split(",")[1] || null;
      _pendingImage = null;
      const preview = $("#pending-image-preview");
      if (preview) preview.remove();
    }
    chat.messages.push(userMsg);
    if (!chat.title || chat.title === "新對話") {
      chat.title = question.slice(0, 24);
    }
    saveState();
    show("screen-chat");
    renderChatList();
    showTypingBubble();

    // 近 6 輪歷史（只傳文字，不傳圖片 dataUrl）
    const history = chat.messages.slice(0, -1).filter(m => !m.incomplete).slice(-12).map(m => ({ role: m.role, content: m.content || "" }));

    // 合盤對象只在「真的在問」時注入推演；不再強制每句話都起卦（「操你媽」不是在算你媽）
    const previous = chat.messages.slice(0, -1).reverse().find(m => m.role === "assistant");
    const followUpChart = shouldContinueChart(question, previous) && !CHART_DECLINED.test(question);
    const useDivination = isDivinationIntent(question) || followUpChart;
    // 這句話用什麼語言寫的 → 回覆就用什麼語言（介面語言只是後備）
    const msgLang = detectMessageLang(question);

    try {
      await ensureAPIReady();
      let data;
      if (useDivination) {
        // 有圖片時先跑 vision 分析並顯示描述
        let visionDesc = "";
        if (_imageB64) {
          const vData = await askJSON("/vision/analyze", { image_b64: _imageB64, question, language: state.lang });
          if (vData.status !== "ok" || !vData.description) throw new Error("server");
          visionDesc = vData.description;
        }
        // vision 描述 + 合盤對象命盤，一併注入 question；/divine 不帶 image_b64（避免 nginx 413）
        const ownChart = CHART_COMMAND.test(question) && !/(?:合[盤盘]|(?:他|她|對方|对方|我媽|我妈|我爸|我老婆|我先生)(?:的命[盤盘]|的八字)|(?:幫|帮)(?:他|她|我媽|我妈|我爸|對方|对方))/u.test(question);
        const targetBlock = ownChart || followUpChart ? "" : _targetToBlock(state.targetProfile);
        let divineQuestion = question;
        if (targetBlock) divineQuestion += `\n\n${targetBlock}`;
        if (visionDesc) divineQuestion += `\n\n【用戶上傳圖片（Vision 解析）】\n${visionDesc}`;
        // 把注入後的內容寫回 userMsg，確保後續 history 帶著「對方是誰」與「他是誰」
        if (targetBlock || visionDesc) { userMsg.content = divineQuestion; saveState(); }
        data = await askJSON("/divine", {
          question: divineQuestion,
          profile: state.profile,
          chat_history: history,
          language: state.lang,
          message_lang: msgLang,
          use_thinking: false,
          follow_up_birth_chart: followUpChart,
        });
        if (data.status === "ok" && data.result) {
          const r = data.result;
          // 存 core_conclusion + state，讓下一輪 LLM 知道前一輪討論的對象與結論
          const assistantContent = [r.core_conclusion, r.state].filter(Boolean).join("\n");
          chat.messages.push({
            role: "assistant",
            content: assistantContent || "",
            result: r,
            meta: data._meta,
          });
        } else if (data.detail) {
          chat.messages.push({ role: "assistant", content: t("err_incomplete_prefix") + data.detail });
        } else {
          chat.messages.push({ role: "assistant", content: data.error || t("err_incomplete") });
        }
      } else {
        // 閒聊也帶上合盤對象的背景，讓「她今天沒回我」這類話知道「她」是誰（只作提示，不主動提起）
        const _tp = state.targetProfile;
        const chatMessage = _tp
          ? `${question}\n\n（背景提示：用戶目前設定的合盤對象是「${(_tp.name ? _tp.name + "・" : "") + _tp.relation}」；只有在用戶這句話明顯指向此人時才參考，否則忽略、不要主動提起。）`
          : question;
        const answer = await askChatStream({
          message: chatMessage,
          profile: state.profile,
          chat_history: history,
          language: state.lang,
          message_lang: msgLang,
        }, delta => {
          liveText += delta;
          if (getActiveChat()?.id !== chat.id || !$("#screen-chat")?.classList.contains("active")) return;
          const list = $("#chat-list");
          if (!liveBubble?.isConnected) {
            removeTypingBubble();
            liveBubble = document.createElement("div");
            liveBubble.className = "msg assistant stream-message";
            list.appendChild(liveBubble);
          }
          const nearBottom = list.scrollHeight - list.scrollTop - list.clientHeight < 100;
          liveBubble.textContent = liveText;
          if (nearBottom) list.scrollTop = list.scrollHeight;
        });
        chat.messages.push({role:"assistant",content:answer});
      }
    } catch (err) {
      if (err.message !== "auth_expired") {
        if (["not_ready", "network", "reply_timeout"].includes(err.message)) apiReadyAt = 0;
        chat.messages.push({ role: "assistant", content: liveText.trim() ? liveText.trim() + "\n\n" + apiErrorText(err) : apiErrorText(err), incomplete: true });
      }
    } finally {
      setQuestionPending(false);
      removeTypingBubble();
      saveState();
      if (getActiveChat()?.id === chat.id && $("#screen-chat")?.classList.contains("active")) renderChatList();
    }
  }

  function renderChatHistory() {
    const wrap = $("#chat-history");
    wrap.innerHTML = "";
    if (!state.chats.length) {
      wrap.innerHTML = '<div class="drawer-list-empty">' + t("no_history") + '</div>';
      return;
    }
    state.chats.forEach(c => {
      const item = document.createElement("div");
      item.className = "drawer-list-item" + (c.id === state.activeChatId ? " active" : "");
      item.textContent = c.title || t("new_chat");
      item.addEventListener("click", () => {
        state.activeChatId = c.id;
        saveState();
        closeDrawer();
        show("screen-chat");
        renderChatList();
      });
      wrap.appendChild(item);
    });
  }

  // ==================================================================
  // Drawer / Modal / Attach Menu
  // ==================================================================
  function openDrawer() {
    renderChatHistory();
    $("#drawer").classList.add("open");
  }
  function closeDrawer() { $("#drawer").classList.remove("open"); }

  function openModal(id) { $("#" + id).classList.add("open"); }
  function closeModal(id) { $("#" + id).classList.remove("open"); }

  function openAttach() { $("#attach-menu").classList.add("open"); }
  function closeAttach() { $("#attach-menu").classList.remove("open"); }

  // ==================================================================
  // 設定 Modal
  // ==================================================================
  function renderSettings() {
    const p = state.profile || {};
    const html = `
      <div class="field">
        <label>${t("name")}</label>
        <input type="text" id="set-name" value="${escapeHtml(p.name || "")}">
      </div>
      <div class="field">
        <label>${t("nickname_short")}</label>
        <input type="text" id="set-nickname" value="${escapeHtml(p.nickname || "")}">
      </div>
      <div class="field">
        <label>${t("gender")}</label>
        <div class="seg-radio">
          <button class="seg ${p.sex === 'M' ? 'active' : ''}" data-set-sex="M">${t("male")}</button>
          <button class="seg ${p.sex === 'F' ? 'active' : ''}" data-set-sex="F">${t("female")}</button>
        </div>
      </div>
      <div class="field">
        <label>${t("birthplace")}</label>
        <div style="color:var(--c-paper-dim); font-size:14px">${escapeHtml(p.birth_location || t("not_filled"))}</div>
      </div>
      <div class="field">
        <label>${t("occupation")}</label>
        <div style="color:var(--c-paper-dim); font-size:14px">${escapeHtml(p.occupation_category || t("not_filled"))}${p.occupation_keyword ? " · " + escapeHtml(p.occupation_keyword) : ""}</div>
      </div>
      <button class="primary-btn" style="width:100%; margin-top:8px" id="set-save">${t("save")}</button>
      <button class="ghost-btn" style="width:100%; margin-top:10px" id="set-redo">${t("redo_all")}</button>
    `;
    $("#settings-body").innerHTML = html;
    $$('[data-set-sex]').forEach(b => b.addEventListener("click", () => {
      $$('[data-set-sex]').forEach(x => x.classList.remove("active"));
      b.classList.add("active");
    }));
    $("#set-save").addEventListener("click", () => {
      const name = $("#set-name").value.trim();
      if (!name) { toast(t("toast_name_required2")); return; }
      state.profile.name = name;
      state.profile.nickname = $("#set-nickname").value.trim() || null;
      const sex = $$('[data-set-sex].active')[0];
      if (sex) state.profile.sex = sex.dataset.setSex;
      saveState();
      toast(t("toast_saved"));
      closeModal("modal-settings");
    });
    $("#set-redo").addEventListener("click", () => {
      if (!confirm(t("confirm_redo"))) return;
      state.onboardingStep = 1;
      $$(".ob-step").forEach(s => s.classList.remove("active"));
      $$('.ob-step[data-step="1"]').forEach(s => s.classList.add("active"));
      $$(".ob-progress .dot").forEach((d, i) => {
        d.classList.remove("active", "done");
        if (i === 0) d.classList.add("active");
      });
      closeModal("modal-settings");
      show("screen-onboarding");
    });
  }

  // ==================================================================
  // 載入引擎資訊
  // ==================================================================
  async function loadEnginesInfo() {
    try {
      const res = _authGuard(await fetch(`${API_BASE}/engines`, { credentials: "include" }));
      const data = await res.json();
      state.enginesMeta = data;
      // 寫進關於頁
      const s = data.summary;
      $("#about-engines").textContent = t("engines_summary", { total: s.total, primary: s.primary, secondary: s.secondary, meta: s.meta });
    } catch (e) {
      console.warn("engines info load failed", e);
    }
  }

  // ==================================================================
  // 附加（拍照 / 圖庫 / 檔案）
  // ==================================================================
  function setupAttach() {
    $("#btn-plus-home").addEventListener("click", openAttach);
    $("#btn-plus-chat").addEventListener("click", openAttach);
    $("#attach-cancel").addEventListener("click", closeAttach);
    $(".attach-mask").addEventListener("click", closeAttach);

    $$(".attach-opt").forEach(btn => {
      btn.addEventListener("click", () => {
        const type = btn.dataset.attach;
        closeAttach();
        if (type === "camera") {
          // Web 環境用 capture="environment"
          const inp = $("#file-input-image");
          inp.setAttribute("capture", "environment");
          inp.click();
        } else if (type === "gallery") {
          const inp = $("#file-input-image");
          inp.removeAttribute("capture");
          inp.click();
        } else if (type === "file") {
          $("#file-input-doc").click();
        } else if (type === "target") {
          openTargetModal();
        }
      });
    });

    $("#file-input-image").addEventListener("change", (e) => {
      const f = e.target.files[0]; if (!f) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        _pendingImage = { dataUrl: ev.target.result, name: f.name };
        _showPendingImage();
      };
      reader.readAsDataURL(f);
      e.target.value = "";
    });
    $("#file-input-doc").addEventListener("change", async (e) => {
      const f = e.target.files[0]; if (!f) return;
      toast(t("toast_file_selected", { name: f.name }));
      e.target.value = "";
    });
  }

  // ==================================================================
  // 他者命盤（合盤）
  // ==================================================================
  function setupTarget() {
    // 填時 / 分
    const hourSel = $("#tg-birth-hour");
    LUMORA_DATA.hours.forEach(h => {
      const opt = document.createElement("option");
      opt.value = h; opt.textContent = h.toString().padStart(2, "0") + " 時";
      hourSel.appendChild(opt);
    });
    const minSel = $("#tg-birth-minute");
    LUMORA_DATA.minutes.forEach(m => {
      const opt = document.createElement("option");
      opt.value = m; opt.textContent = m.toString().padStart(2, "0") + " 分";
      minSel.appendChild(opt);
    });

    // 性別切換
    $$("#tg-sex-group .seg").forEach(b => b.addEventListener("click", () => {
      $$("#tg-sex-group .seg").forEach(x => x.classList.remove("active"));
      b.classList.add("active");
    }));

    // 時辰模式切換
    $$("#tg-time-mode-group .seg").forEach(b => b.addEventListener("click", () => {
      $$("#tg-time-mode-group .seg").forEach(x => x.classList.remove("active"));
      b.classList.add("active");
      _tgTimeMode(b.dataset.tgTimeMode);
    }));

    $("#tg-save").addEventListener("click", saveTarget);
    $("#tg-clear").addEventListener("click", () => {
      state.targetProfile = null;
      saveState();
      renderTargetChip();
      closeModal("modal-target");
      toast(t("target_cleared"));
    });

    // 清除合盤 chip 的 ✕（事件委派）
    $$(".target-chip").forEach(chip => chip.addEventListener("click", (e) => {
      if (e.target.closest(".target-chip-x")) {
        state.targetProfile = null;
        saveState();
        renderTargetChip();
      } else {
        openTargetModal();
      }
    }));

    renderTargetChip();
  }

  function _tgTimeMode(mode) {
    $("#tg-exact-time-wrap").style.display = mode === "exact" ? "" : "none";
    $("#tg-shichen-wrap").style.display = mode === "shichen" ? "" : "none";
    $("#tg-unknown-time-hint").style.display = mode === "unknown" ? "" : "none";
  }

  function openTargetModal() {
    const tp = state.targetProfile;
    // 預填（若已有）或重置
    $("#tg-relation").value = tp?.relation || "";
    $("#tg-name").value = tp?.name || "";
    $("#tg-birth-date").value = tp?.birth_date || "";
    $("#tg-birthplace").value = tp?.birthplace || "";
    $$("#tg-sex-group .seg").forEach(x => x.classList.toggle("active", x.dataset.tgSex === (tp?.sex || "")));
    const mode = tp?.birth_time_unknown ? "unknown" : (tp?.birth_shichen ? "shichen" : "exact");
    $$("#tg-time-mode-group .seg").forEach(x => x.classList.toggle("active", x.dataset.tgTimeMode === mode));
    _tgTimeMode(mode);
    $("#tg-birth-hour").value = (tp && tp.birth_hour != null) ? String(tp.birth_hour) : "";
    $("#tg-birth-minute").value = (tp && tp.birth_minute != null) ? String(tp.birth_minute) : "";
    $("#tg-birth-shichen").value = tp?.birth_shichen || "";
    openModal("modal-target");
  }

  function saveTarget() {
    const relation = $("#tg-relation").value;
    if (!relation) { toast(t("target_need_relation")); return; }
    const mode = ($("#tg-time-mode-group .seg.active") || {}).dataset?.tgTimeMode || "exact";
    let birth_hour = null, birth_minute = null, birth_shichen = null, birth_time_unknown = false;
    if (mode === "exact") {
      birth_hour = $("#tg-birth-hour").value !== "" ? parseInt($("#tg-birth-hour").value, 10) : null;
      birth_minute = $("#tg-birth-minute").value !== "" ? parseInt($("#tg-birth-minute").value, 10) : null;
    } else if (mode === "shichen") {
      const sel = $("#tg-birth-shichen");
      birth_shichen = sel.value || null;
      const opt = sel.options[sel.selectedIndex];
      birth_hour = opt && opt.dataset.hour ? parseInt(opt.dataset.hour, 10) : null;
    } else {
      birth_time_unknown = true;
    }
    const sexBtn = $("#tg-sex-group .seg.active");
    state.targetProfile = {
      relation,
      name: $("#tg-name").value.trim(),
      sex: sexBtn ? sexBtn.dataset.tgSex : "",
      birth_date: $("#tg-birth-date").value || "",
      birth_hour, birth_minute, birth_shichen, birth_time_unknown,
      birthplace: $("#tg-birthplace").value.trim(),
    };
    saveState();
    renderTargetChip();
    closeModal("modal-target");
    toast(t("target_saved"));
  }

  function renderTargetChip() {
    const tp = state.targetProfile;
    ["#target-chip-home", "#target-chip-chat"].forEach(sel => {
      const chip = $(sel);
      if (!chip) return;
      if (!tp) { chip.hidden = true; chip.innerHTML = ""; return; }
      const who = (tp.name ? tp.name + "・" : "") + tp.relation;
      chip.hidden = false;
      chip.innerHTML = `<span class="target-chip-label">◎ ${t("target_chip_prefix")}${who}</span><button class="target-chip-x" aria-label="clear">×</button>`;
    });
  }

  // 把他者命盤格式化成注入 question 的區塊
  function _targetToBlock(tp) {
    if (!tp) return "";
    let timeStr;
    if (tp.birth_time_unknown) {
      timeStr = "不確定（請啟動出生時辰反推專業流程：依雙方互動、性格與已知事件推候選時辰＋置信度）";
    } else if (tp.birth_shichen) {
      timeStr = `${tp.birth_shichen}（取時辰中點）`;
    } else if (tp.birth_hour != null) {
      timeStr = `${String(tp.birth_hour).padStart(2, "0")}:${String(tp.birth_minute || 0).padStart(2, "0")}`;
    } else {
      timeStr = "未提供";
    }
    const sex = tp.sex === "M" ? "男" : (tp.sex === "F" ? "女" : "未填");
    return [
      "【對方命盤（合盤對象）】",
      `與命主的關係：${tp.relation}`,
      tp.name ? `稱呼：${tp.name}` : null,
      `性別：${sex}`,
      `生日：${tp.birth_date || "未提供"}`,
      `出生時辰：${timeStr}`,
      tp.birthplace ? `出生地：${tp.birthplace}` : null,
      "請推演命主與此對象的關係（合盤）。",
    ].filter(Boolean).join("\n");
  }

  // ==================================================================
  // 待傳圖片預覽
  // ==================================================================
  let _pendingImage = null;

  function _showPendingImage() {
    // Always remove any stale preview first
    const existing = $("#pending-image-preview");
    if (existing) existing.remove();

    const preview = document.createElement("div");
    preview.id = "pending-image-preview";
    preview.className = "pending-image-preview";
    const img = document.createElement("img");
    img.alt = "預覽";
    const rmBtn = document.createElement("button");
    rmBtn.className = "pending-image-remove";
    rmBtn.textContent = "×";
    rmBtn.addEventListener("click", () => {
      _pendingImage = null;
      preview.remove();
    });
    preview.appendChild(img);
    preview.appendChild(rmBtn);
    // Append to body — CSS position:fixed pins it above the composer on any screen
    document.body.appendChild(preview);
    preview.querySelector("img").src = _pendingImage.dataUrl;
  }

  // ==================================================================
  // 長按 / 右鍵選單
  // ==================================================================
  let _lpTimer = null;

  function attachLongPress(el, msgIdx) {
    // Touch 長按
    el.addEventListener("touchstart", (e) => {
      _lpTimer = setTimeout(() => { _lpTimer = null; showContextMenu(el, e.touches[0], msgIdx); }, 520);
    }, { passive: true });
    el.addEventListener("touchend", () => { clearTimeout(_lpTimer); _lpTimer = null; });
    el.addEventListener("touchmove", () => { clearTimeout(_lpTimer); _lpTimer = null; });
    // 桌面右鍵
    el.addEventListener("contextmenu", (e) => {
      e.preventDefault();
      showContextMenu(el, e, msgIdx);
    });
    // 雙擊 emoji 反應（桌面）
    el.addEventListener("dblclick", () => showReactionPicker(el));
  }

  function showContextMenu(msgEl, pos, msgIdx) {
    hideContextMenu();
    const isUser = msgEl.classList.contains("user");

    const items = isUser ? [
      { icon: "↩", label: "回覆", fn: () => _replyTo(msgEl) },
      { icon: "📋", label: "複製", fn: () => _copyMsg(msgEl) },
      { icon: "✏️", label: "編輯", fn: () => _editMsg(msgIdx) },
      { icon: "↩️", label: "收回", fn: () => _retractMsg(msgIdx) },
      { icon: "⚠️", label: "回報問題", fn: () => toast("感謝回報！") },
      { icon: "↗️", label: "分享", fn: () => _shareMsg(msgEl) },
    ] : [
      { icon: "↩", label: "回覆", fn: () => _replyTo(msgEl) },
      { icon: "📋", label: "複製", fn: () => _copyMsg(msgEl) },
      { icon: "⚠️", label: "回報問題", fn: () => toast("感謝回報！") },
    ];

    const menu = document.createElement("div");
    menu.id = "context-menu";
    menu.className = "context-menu";
    items.forEach(item => {
      const btn = document.createElement("button");
      btn.className = "context-menu-item";
      btn.innerHTML = `<span class="context-menu-icon">${item.icon}</span><span>${item.label}</span>`;
      btn.addEventListener("click", () => { hideContextMenu(); item.fn(); });
      menu.appendChild(btn);
    });
    document.body.appendChild(menu);

    const rect = msgEl.getBoundingClientRect();
    const mH = items.length * 46 + 8;
    const top = rect.top > mH + 16 ? rect.top - mH - 8 : rect.bottom + 8;
    const left = Math.max(8, Math.min(window.innerWidth - 196, isUser ? rect.right - 188 : rect.left));
    menu.style.cssText = `top:${Math.min(top, window.innerHeight - mH - 8)}px;left:${left}px`;

    setTimeout(() => {
      document.addEventListener("click", hideContextMenu, { once: true });
      document.addEventListener("touchstart", hideContextMenu, { once: true });
    }, 30);
  }

  function hideContextMenu() {
    const m = $("#context-menu");
    if (m) m.remove();
  }

  function _copyMsg(el) {
    navigator.clipboard.writeText(el.innerText || el.textContent || "").catch(() => {});
    toast("已複製");
  }

  function _replyTo(el) {
    const snippet = (el.innerText || el.textContent || "").slice(0, 40).replace(/\n/g, " ");
    const ta = $(".screen.active #chat-input") || $("#chat-input");
    if (ta) { ta.value = `回覆「${snippet}…」\n`; ta.focus(); autosizeTextarea(ta); }
  }

  function _editMsg(idx) {
    const chat = getActiveChat(); if (!chat) return;
    const msg = chat.messages[idx]; if (!msg || msg.role !== "user") return;
    const ta = $("#chat-input");
    if (ta) { ta.value = msg.content; ta.focus(); autosizeTextarea(ta); }
    chat.messages.splice(idx);
    saveState(); renderChatList();
  }

  function _retractMsg(idx) {
    const chat = getActiveChat(); if (!chat) return;
    chat.messages.splice(idx, 1);
    saveState(); renderChatList();
    toast("已收回");
  }

  function _shareMsg(el) {
    const text = el.innerText || el.textContent || "";
    if (navigator.share) {
      navigator.share({ text }).catch(() => {});
    } else {
      navigator.clipboard.writeText(text).catch(() => {});
      toast("已複製分享內容");
    }
  }

  // ==================================================================
  // Emoji 反應（雙擊 / 觸控點兩下）
  // ==================================================================
  const _EMOJIS = ["❤️", "👍", "😂", "😮", "😢", "🙏", "✨", "🔥"];
  let _tapEl = null, _tapTimer = null;

  function setupTapReactions() {
    $("#chat-list").addEventListener("touchend", (e) => {
      const msgEl = e.target.closest(".msg:not(.typing)");
      if (!msgEl) return;
      if (_tapEl === msgEl) {
        clearTimeout(_tapTimer); _tapTimer = null; _tapEl = null;
        showReactionPicker(msgEl);
      } else {
        _tapEl = msgEl;
        _tapTimer = setTimeout(() => { _tapEl = null; _tapTimer = null; }, 320);
      }
    });
  }

  function showReactionPicker(msgEl) {
    hideReactionPicker();
    const picker = document.createElement("div");
    picker.id = "reaction-picker";
    picker.className = "reaction-picker";
    _EMOJIS.forEach(em => {
      const btn = document.createElement("button");
      btn.className = "reaction-emoji-btn";
      btn.textContent = em;
      btn.addEventListener("click", () => { addReaction(msgEl, em); hideReactionPicker(); });
      picker.appendChild(btn);
    });
    document.body.appendChild(picker);

    const rect = msgEl.getBoundingClientRect();
    const isUser = msgEl.classList.contains("user");
    const left = Math.max(8, Math.min(window.innerWidth - 290, isUser ? rect.right - 290 : rect.left));
    picker.style.cssText = `top:${Math.max(8, rect.top - 58)}px;left:${left}px`;

    setTimeout(() => {
      document.addEventListener("click", hideReactionPicker, { once: true });
      document.addEventListener("touchstart", hideReactionPicker, { once: true });
    }, 30);
  }

  function hideReactionPicker() {
    const p = $("#reaction-picker");
    if (p) p.remove();
  }

  function addReaction(msgEl, emoji) {
    let bar = msgEl.querySelector(".reaction-bar");
    if (!bar) {
      bar = document.createElement("div");
      bar.className = "reaction-bar";
      msgEl.appendChild(bar);
    }
    const existing = [...bar.querySelectorAll(".reaction-chip")].find(c => c.dataset.emoji === emoji);
    if (existing) {
      const n = parseInt(existing.querySelector(".reaction-count").textContent) + 1;
      existing.querySelector(".reaction-count").textContent = n;
    } else {
      const chip = document.createElement("button");
      chip.className = "reaction-chip reacted";
      chip.dataset.emoji = emoji;
      chip.innerHTML = `${emoji}<span class="reaction-count">1</span>`;
      chip.addEventListener("click", () => {
        const n = parseInt(chip.querySelector(".reaction-count").textContent) + 1;
        chip.querySelector(".reaction-count").textContent = n;
      });
      bar.appendChild(chip);
    }
  }

  // ==================================================================
  // 輸入框自動調高
  // ==================================================================
  function autosizeTextarea(ta) {
    ta.style.height = "auto";
    ta.style.height = Math.min(ta.scrollHeight, 140) + "px";
  }

  function setupComposer(textareaId, sendBtnId) {
    const ta = $("#" + textareaId);
    const btn = $("#" + sendBtnId);
    ta.addEventListener("input", () => autosizeTextarea(ta));
    // Shift+Enter 送出；單獨 Enter 換行（移動端友善）
    ta.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && e.shiftKey && !e.isComposing) {
        e.preventDefault();
        doSend();
      }
    });
    btn.addEventListener("click", doSend);

    function doSend() {
      if (questionPending) return;
      const text = ta.value.trim();
      if (!text && !_pendingImage) return;
      ta.value = ""; autosizeTextarea(ta);
      sendQuestion(text);
    }
  }

  // ==================================================================
  // 登入閘（取代 nginx Basic Auth）
  // ==================================================================
  function showLoginGate() {
    const gate = $("#login-gate");
    if (gate) {
      gate.hidden = false;
      const pw = $("#login-password");
      if (pw) setTimeout(() => pw.focus(), 50);
    }
  }
  function hideLoginGate() {
    const gate = $("#login-gate");
    if (gate) gate.hidden = true;
  }

  async function submitLogin() {
    const pwEl = $("#login-password");
    const errEl = $("#login-error");
    const btn = $("#login-submit");
    const password = (pwEl && pwEl.value || "").trim();
    if (!password) { if (pwEl) pwEl.focus(); return; }
    if (errEl) errEl.hidden = true;
    if (btn) btn.disabled = true;
    try {
      const res = await fetch(`${API_BASE}/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ password }),
      });
      if (res.ok) {
        if (pwEl) pwEl.value = "";
        hideLoginGate();
        bootApp();
        return;
      }
      if (errEl) { errEl.textContent = t("login_err"); errEl.hidden = false; }
    } catch (e) {
      if (errEl) { errEl.textContent = t("login_err_net"); errEl.hidden = false; }
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  function setupLoginGate() {
    const btn = $("#login-submit");
    const pw = $("#login-password");
    if (btn) btn.addEventListener("click", submitLogin);
    if (pw) pw.addEventListener("keydown", (e) => {
      if (e.key === "Enter") { e.preventDefault(); submitLogin(); }
    });
  }

  // 啟動時先驗證登入狀態：未登入顯示登入頁，已登入正常進 App
  async function gateThenBoot() {
    try {
      const res = await fetch(`${API_BASE}/auth/check`, { credentials: "include" });
      const data = await res.json();
      if (data && data.authed) { bootApp(); }
      else { showLoginGate(); }
    } catch (e) {
      // auth/check 失敗（後端不可達）→ 仍嘗試進 App，個別 API 401 會再跳登入頁
      bootApp();
    }
  }

  // ==================================================================
  // 啟動
  // ==================================================================
  function init() {
    loadState();
    if (window.LUMORA_I18N) { window.LUMORA_I18N.setLanguage(state.lang); }
    renderScene();
    setupOnboarding();
    setupAttach();
    setupTarget();
    setupComposer("home-input", "btn-send-home");
    setupComposer("chat-input", "btn-send-chat");
    setupTapReactions();

    // 語言
    $$(".lang-btn").forEach(b => {
      b.addEventListener("click", async () => {
        if (b.disabled) return;
        state.lang = b.dataset.lang;
        saveState();
        showLoading(t("translating"));
        try { if (window.LUMORA_I18N) await window.LUMORA_I18N.setLanguage(state.lang); } catch (e) {}
        hideLoading();
        show("screen-intro");
      });
    });

    // 開始旅程
    $("#btn-start-journey").addEventListener("click", () => {
      if (state.profileComplete) {
        show("screen-home");
      } else {
        state.onboardingStep = 1;
        show("screen-onboarding");
      }
    });

    // Header buttons
    $("#btn-menu").addEventListener("click", openDrawer);
    $("#btn-menu-chat").addEventListener("click", openDrawer);
    $("#btn-close-drawer").addEventListener("click", closeDrawer);
    $(".drawer-mask").addEventListener("click", closeDrawer);
    $("#btn-back-chat").addEventListener("click", () => show("screen-home"));

    // 新對話
    $("#btn-new-chat").addEventListener("click", () => {
      state.activeChatId = null;
      saveState();
      show("screen-home");
    });

    // 設定 / 關於
    $("#btn-open-settings").addEventListener("click", () => {
      closeDrawer();
      renderSettings();
      openModal("modal-settings");
    });
    $("#btn-open-about").addEventListener("click", () => {
      closeDrawer();
      openModal("modal-about");
    });
    $$(".close-modal").forEach(b => b.addEventListener("click", () => closeModal(b.dataset.modal)));
    $$(".modal-mask").forEach(m => m.addEventListener("click", () => {
      m.parentElement.classList.remove("open");
    }));

    // 登入閘事件綁定（一次性）
    setupLoginGate();

    // 驗證登入狀態 → 決定顯示登入頁或進 App
    gateThenBoot();
  }

  // 通過登入閘後才進 App：決定進入點 + 載入引擎資訊
  function bootApp() {
    if (state.profileComplete) {
      // 已 onboard 過 - 直接進首頁
      show("screen-home");
    } else {
      // 首訪 - 從語言頁開始
      show("screen-lang");
    }
    loadEnginesInfo();
  }

  document.addEventListener("DOMContentLoaded", init);
})();
