/* =========================================================
   不規則動詞 4択クイズ - app.js（eigo-nihongo がベース）
   日本語の意味を見て、英語を4択から選ぶ。
   1問ごとに現在形か過去形かをランダムに決める。
   words.json は {meaning, pastMeaning, present, past} の形式。
   誤答の選択肢は words.json のほかの動詞と、下の EXTRA_VERBS（表にない
   中学英語の動詞）を混ぜて作る。
   ========================================================= */

(() => {
  "use strict";

  /* ---------- 表にない中学英語の動詞（誤答用） [意味, 現在形, 過去形] ---------- */
  const EXTRA_VERBS = [
    ["遊ぶ、(スポーツを)する", "play", "played"], ["勉強する", "study", "studied"], ["使う", "use", "used"],
    ["助ける、手伝う", "help", "helped"], ["好きである", "like", "liked"], ["住む", "live", "lived"],
    ["歩く", "walk", "walked"], ["見る、じっと見る", "watch", "watched"], ["ほしい", "want", "wanted"],
    ["訪れる", "visit", "visited"], ["掃除する", "clean", "cleaned"], ["料理する", "cook", "cooked"],
    ["閉める", "close", "closed"], ["開ける", "open", "opened"], ["呼ぶ、電話する", "call", "called"],
    ["始める", "start", "started"], ["止める", "stop", "stopped"], ["試す", "try", "tried"],
    ["楽しむ", "enjoy", "enjoyed"], ["見る", "look", "looked"], ["聞く", "listen", "listened"],
    ["話す", "talk", "talked"], ["待つ", "wait", "waited"], ["働く", "work", "worked"],
    ["着く", "arrive", "arrived"], ["運ぶ", "carry", "carried"], ["決める", "decide", "decided"],
    ["望む", "hope", "hoped"], ["動く", "move", "moved"], ["必要とする", "need", "needed"],
    ["練習する", "practice", "practiced"], ["覚えている", "remember", "remembered"], ["終える", "finish", "finished"],
    ["旅行する", "travel", "traveled"], ["変える", "change", "changed"], ["たずねる", "ask", "asked"],
    ["答える", "answer", "answered"], ["学ぶ", "learn", "learned"], ["愛する", "love", "loved"],
    ["計画する", "plan", "planned"], ["戻る", "return", "returned"], ["滞在する", "stay", "stayed"],
    ["洗う", "wash", "washed"], ["心配する", "worry", "worried"], ["笑う", "laugh", "laughed"],
    ["泣く", "cry", "cried"], ["見せる", "show", "showed"], ["死ぬ", "die", "died"],
    ["加える", "add", "added"], ["招待する", "invite", "invited"], ["飛ぶ", "fly", "flew"],
    ["投げる", "throw", "threw"], ["着ている", "wear", "wore"], ["眠る", "sleep", "slept"],
    ["貸す", "lend", "lent"], ["打つ", "hit", "hit"], ["運転する", "drive", "drove"],
    ["鳴る", "ring", "rang"], ["吹く", "blow", "blew"], ["隠す", "hide", "hid"],
    ["振る", "shake", "shook"], ["盗む", "steal", "stole"], ["許す", "forgive", "forgave"],
    ["掛ける", "hang", "hung"], ["掘る", "dig", "dug"],
  ];

  /* ---------- 意味が近く、同じ問題の選択肢に並ぶと答えが2つになりうる組み合わせ ---------- */
  const SIMILAR_GROUPS = [
    ["bring", "have", "hold", "take", "carry"], ["teach", "tell"], ["tell", "speak", "talk", "say"],
    ["become", "grow", "get"], ["draw", "write"], ["make", "build"], ["see", "look", "watch"],
    ["hear", "listen"], ["begin", "start"], ["know", "understand", "learn", "remember"],
    ["leave", "start"],
  ];

  /* ---------- DOM参照 ---------- */
  const el = {
    screenStart: document.getElementById("screen-start"),
    screenQuiz: document.getElementById("screen-quiz"),
    screenResult: document.getElementById("screen-result"),

    dataStatus: document.getElementById("data-status"),
    countOptions: document.getElementById("count-options"),
    startBtn: document.getElementById("start-btn"),
    startHint: document.getElementById("start-hint"),
    mistakeBtn: document.getElementById("mistake-btn"),

    progressText: document.getElementById("progress-text"),
    scoreText: document.getElementById("score-text"),
    progressFill: document.getElementById("progress-fill"),

    tenseBadge: document.getElementById("tense-badge"),
    wordDisplay: document.getElementById("word-display"),
    speakBtn: document.getElementById("speak-btn"),
    speechNote: document.getElementById("speech-note"),
    choicesLabel: document.getElementById("choices-label"),
    choices: document.getElementById("choices"),
    feedback: document.getElementById("feedback"),
    nextBtn: document.getElementById("next-btn"),

    scoreFraction: document.getElementById("score-fraction"),
    scoreRate: document.getElementById("score-rate"),
    wrongSection: document.getElementById("wrong-section"),
    wrongList: document.getElementById("wrong-list"),
    reviewBtn: document.getElementById("review-btn"),
    retryBtn: document.getElementById("retry-btn"),
    homeBtn: document.getElementById("home-btn"),
  };

  /* ---------- 状態 ---------- */
  const state = {
    allWords: [],           // words.json の動詞（表示用の形を付け足したもの）
    candidatePool: [],      // 誤答候補（words.json ＋ EXTRA_VERBS）
    selectedCount: 20,
    sessionItems: [],       // 今回の出題 {word, tense}
    currentIndex: 0,
    correctCount: 0,
    wrongItems: [],         // 今回間違えた問題 {word, tense, userAnswer}
    answered: false,
    lastResultWrongItems: [],
  };

  const SPEECH_SUPPORTED = "speechSynthesis" in window;

  /* ---------- 表示用の形 ---------- */
  // 選択肢に出す現在形: bring(s) → bring、have, has → have、am, is, are はそのまま
  function presentChoiceForm(raw) {
    if (raw.startsWith("am")) return raw;
    if (raw.includes(",")) return raw.split(",")[0].trim();
    return raw.replace(/\((e?s)\)/, "").trim();
  }
  // 選択肢に出す過去形: read [red] → read
  function pastChoiceForm(raw) {
    return raw.replace(/\s*\[.*?\]/, "").trim();
  }

  /* ---------- まちがえた問題の記録（mistakes.js） ---------- */
  const MEMO = "fukisoku-4taku";
  // 単語（文）ごとに記録する。words.json を差しかえても、同じ単語なら記録が続く
  function idOf(w) {
    return w.present + "|" + w.past;
  }

  /* ---------- データ読み込み ---------- */
  async function loadWords() {
    try {
      const res = await fetch("words.json");
      if (!res.ok) throw new Error("HTTP " + res.status);
      const data = await res.json();

      if (!Array.isArray(data)) throw new Error("words.json の形式が不正です");

      const valid = data.filter(
        (w) => w && ["meaning", "pastMeaning", "present", "past"].every(
          (k) => typeof w[k] === "string" && w[k].trim() !== "")
      );

      state.allWords = valid.map((w) => {
        const present = presentChoiceForm(w.present);
        return { ...w, key: present.split(",")[0].trim(), forms: { present, past: pastChoiceForm(w.past) } };
      });
      state.candidatePool = state.allWords.concat(
        EXTRA_VERBS.map(([meaning, present, past]) => ({ meaning, key: present, forms: { present, past } }))
      );

      if (valid.length < 1) {
        showDataError("問題データがありません。words.json を確認してください。");
        return;
      }

      if (valid.length !== data.length) {
        el.dataStatus.textContent = `注意: words.json 内に読み込めない項目が ${data.length - valid.length} 件ありました。`;
      }

      el.startHint.textContent = `全 ${valid.length} 語を読み込みました。`;
      Mistakes.showButton(MEMO, valid, idOf);
      el.startBtn.disabled = false;
    } catch (err) {
      console.error(err);
      showDataError(
        "words.json を読み込めませんでした。ブラウザで直接 index.html を開いている場合、" +
        "ローカルサーバー経由（例: python -m http.server）で開き直してください。"
      );
    }
  }

  function showDataError(message) {
    el.dataStatus.textContent = message;
    el.startHint.textContent = "";
    el.startBtn.disabled = true;
  }

  /* ---------- ユーティリティ ---------- */
  function shuffle(array) {
    const a = array.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  // 意味を比較用に区切る（「持つ、つかむ、抱く」→ [持つ, つかむ, 抱く]）
  function meaningTokens(meaning) {
    return meaning.replace(/\(.*?\)/g, "").replace(/…/g, "").split("、").map((t) => t.trim()).filter(Boolean);
  }

  // 意味が重なる動詞は、同じ問題の誤答にしない（「話す」に speak と tell が並ばないように）
  function isConfusing(word, candidate) {
    const a = meaningTokens(word.meaning);
    if (meaningTokens(candidate.meaning).some((t) => a.includes(t))) return true;
    return SIMILAR_GROUPS.some((g) => g.includes(word.key) && g.includes(candidate.key));
  }

  // 正解1つ＋誤答3つの選択肢を作る（誤答は正解と同じ時制の形）
  function buildChoices(word, tense) {
    const correct = word.forms[tense];
    const used = new Set([correct]);
    const wrong = [];
    for (const c of shuffle(state.candidatePool)) {
      if (wrong.length >= 3) break;
      if (c.key === word.key || isConfusing(word, c)) continue;
      const form = c.forms[tense];
      if (used.has(form)) continue;
      used.add(form);
      wrong.push(form);
    }
    return shuffle([correct, ...wrong]).map((text) => ({ text, isCorrect: text === correct }));
  }

  function speak(text) {
    if (!SPEECH_SUPPORTED) return;
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = "en-US";
      window.speechSynthesis.speak(utterance);
    } catch (err) {
      console.warn("音声再生に失敗しました:", err);
    }
  }

  function randomTense() {
    return Math.random() < 0.5 ? "present" : "past";
  }

  function pickSessionItems(count) {
    // ふつうは全部の動詞から、「まちがえた問題だけ」のときは記録にある動詞だけから出す
    const words = Mistakes.pick(MEMO, shuffle(state.allWords), count, idOf);
    return words.map((word) => ({ word, tense: randomTense() }));
  }

  function promptText(item) {
    return item.tense === "present" ? item.word.meaning : item.word.pastMeaning;
  }

  /* ---------- 画面遷移・レンダリング ---------- */
  function showScreen(name) {
    el.screenStart.classList.toggle("hidden", name !== "start");
    el.screenQuiz.classList.toggle("hidden", name !== "quiz");
    el.screenResult.classList.toggle("hidden", name !== "result");
  }

  function renderCountOptions() {
    const buttons = el.countOptions.querySelectorAll(".count-btn");
    buttons.forEach((btn) => {
      btn.classList.toggle("is-selected", btn.dataset.count === String(state.selectedCount));
    });
  }

  function renderQuestion() {
    state.answered = false;
    const item = state.sessionItems[state.currentIndex];
    const isPast = item.tense === "past";

    const total = state.sessionItems.length;
    const current = state.currentIndex + 1;
    el.progressText.textContent = `第 ${current} 問 / ${total} 問`;
    el.scoreText.textContent = `正解 ${state.correctCount}`;
    el.progressFill.style.width = `${((current - 1) / total) * 100}%`;

    el.tenseBadge.textContent = isPast ? "過去形" : "現在形";
    el.tenseBadge.classList.toggle("is-past", isPast);
    el.choicesLabel.textContent = isPast ? "過去形はどれ？" : "現在形はどれ？";
    el.wordDisplay.textContent = promptText(item);

    // 答える前に読み上げると答えがわかってしまうので、ボタンは回答後に出す
    el.speakBtn.classList.add("hidden");
    el.speechNote.classList.add("hidden");

    const choices = buildChoices(item.word, item.tense);
    el.choices.innerHTML = "";
    const letters = ["A", "B", "C", "D"];
    choices.forEach((choice, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "choice-btn";
      btn.dataset.text = choice.text;
      btn.innerHTML = `
        <span class="choice-badge">${letters[idx]}</span>
        <span class="choice-text"></span>
      `;
      btn.querySelector(".choice-text").textContent = choice.text;
      btn.addEventListener("click", () => handleChoiceClick(choice, btn));
      el.choices.appendChild(btn);
    });

    el.feedback.className = "feedback hidden";
    el.feedback.innerHTML = "";
    el.nextBtn.classList.add("hidden");
  }

  function handleChoiceClick(choice, buttonEl) {
    if (state.answered) return;
    state.answered = true;

    const item = state.sessionItems[state.currentIndex];
    const correctText = item.word.forms[item.tense];
    const allButtons = el.choices.querySelectorAll(".choice-btn");

    allButtons.forEach((btn) => {
      btn.disabled = true;
      if (btn.dataset.text === correctText) {
        btn.classList.add("is-correct");
      } else if (btn !== buttonEl) {
        btn.classList.add("is-dimmed");
      }
    });

    const detail = `${item.word.meaning}：${item.word.present} ー ${item.word.past.replace(/\s*\[(.+?)\]/g, "（発音は $1）")}`;
    Mistakes.record(MEMO, idOf(item.word), choice.isCorrect);
    if (choice.isCorrect) {
      state.correctCount++;
      el.feedback.className = "feedback is-correct";
      el.feedback.innerHTML = `正解！<span class="feedback-sub"></span>`;
      el.feedback.querySelector(".feedback-sub").textContent = detail;
    } else {
      buttonEl.classList.remove("is-dimmed");
      buttonEl.classList.add("is-wrong");
      el.feedback.className = "feedback is-wrong";
      el.feedback.innerHTML = `不正解<span class="feedback-sub"></span><span class="feedback-sub"></span>`;
      const subs = el.feedback.querySelectorAll(".feedback-sub");
      subs[0].textContent = `正解：${correctText}`;
      subs[1].textContent = detail;
      state.wrongItems.push({ ...item, userAnswer: choice.text });
    }

    el.scoreText.textContent = `正解 ${state.correctCount}`;
    const total = state.sessionItems.length;
    el.progressFill.style.width = `${((state.currentIndex + 1) / total) * 100}%`;

    if (SPEECH_SUPPORTED) el.speakBtn.classList.remove("hidden");
    else el.speechNote.classList.remove("hidden");
    speak(correctText);

    const isLast = state.currentIndex === state.sessionItems.length - 1;
    el.nextBtn.textContent = isLast ? "結果を見る" : "次の問題";
    el.nextBtn.classList.remove("hidden");
  }

  function goToNextQuestion() {
    state.currentIndex++;
    if (state.currentIndex >= state.sessionItems.length) {
      showResult();
    } else {
      renderQuestion();
    }
  }

  function showResult() {
    if (SPEECH_SUPPORTED) window.speechSynthesis.cancel();

    const total = state.sessionItems.length;
    const percent = total > 0 ? Math.round((state.correctCount / total) * 100) : 0;

    el.scoreFraction.textContent = `${state.correctCount} / ${total} 正解`;
    el.scoreRate.textContent = `${percent}%`;

    state.lastResultWrongItems = state.wrongItems.slice();

    if (state.lastResultWrongItems.length > 0) {
      el.wrongSection.classList.remove("hidden");
      el.reviewBtn.classList.remove("hidden");
      el.wrongList.innerHTML = "";
      state.lastResultWrongItems.forEach((w) => {
        const li = document.createElement("li");
        li.innerHTML = `<span class="w-en"></span><span class="w-ja"></span>`;
        li.querySelector(".w-en").textContent = promptText(w);
        li.querySelector(".w-ja").textContent = `→ ${w.word.forms[w.tense]}`;
        el.wrongList.appendChild(li);
      });
    } else {
      el.wrongSection.classList.add("hidden");
      el.reviewBtn.classList.add("hidden");
      el.wrongList.innerHTML = "";
    }

    Mistakes.showRetry(MEMO, state.allWords, idOf);
    showScreen("result");
  }

  /* ---------- イベントハンドラ ---------- */
  function startSession(items) {
    state.sessionItems = items;
    state.currentIndex = 0;
    state.correctCount = 0;
    state.wrongItems = [];

    if (state.sessionItems.length === 0) {
      showDataError("出題できる単語がありません。");
      showScreen("start");
      return;
    }

    showScreen("quiz");
    renderQuestion();
  }

  function startQuiz(count) {
    startSession(pickSessionItems(count));
  }

  // 復習では、間違えたときと同じ時制で出題する（選択肢は作り直す）
  function startReview() {
    const reviewSource = state.lastResultWrongItems;
    if (reviewSource.length === 0) return;
    startSession(shuffle(reviewSource.map(({ word, tense }) => ({ word, tense }))));
  }

  el.countOptions.addEventListener("click", (e) => {
    const btn = e.target.closest(".count-btn");
    if (!btn) return;
    const raw = btn.dataset.count;
    state.selectedCount = raw === "all" ? "all" : Number(raw);
    renderCountOptions();
  });

  el.startBtn.addEventListener("click", () => {
    Mistakes.setOnly(false);
    startQuiz(state.selectedCount);
  });

  el.mistakeBtn.addEventListener("click", () => {
    Mistakes.setOnly(true);
    startQuiz(state.selectedCount);
  });

  el.speakBtn.addEventListener("click", () => {
    const item = state.sessionItems[state.currentIndex];
    if (item) speak(item.word.forms[item.tense]);
  });

  el.nextBtn.addEventListener("click", goToNextQuestion);

  el.homeBtn.addEventListener("click", () => {
    Mistakes.showButton(MEMO, state.allWords, idOf);
    showScreen("start");
  });

  el.retryBtn.addEventListener("click", () => {
    startQuiz(state.selectedCount);
  });

  el.reviewBtn.addEventListener("click", startReview);

  // キーボード操作（PC向け）: 1〜4キーで選択、回答後は Enter で次へ
  document.addEventListener("keydown", (e) => {
    if (el.screenQuiz.classList.contains("hidden")) return;
    if (state.answered) {
      if (e.key === "Enter" && !el.nextBtn.classList.contains("hidden")) {
        e.preventDefault();
        el.nextBtn.click();
      }
      return;
    }
    const idx = ["1", "2", "3", "4"].indexOf(e.key);
    if (idx === -1) return;
    const buttons = el.choices.querySelectorAll(".choice-btn");
    const btn = buttons[idx];
    if (btn) btn.click();
  });

  /* ---------- 初期化 ---------- */
  renderCountOptions();
  loadWords();
})();
