/* Sân tập tiếng Anh – app.js (MVP, Bước 2)
 * Lưu trữ: localStorage (tiến độ, streak, thẻ, điểm, sổ lỗi, cài đặt);
 * IndexedDB (file ghi âm). lessons.json là nội dung bài học.
 */
(function () {
  'use strict';

  // ---------- Hằng số ----------
  const INTERVALS = [1, 3, 7, 21];          // ngày: Lần 1 → 3 → 7 → 21
  const NEW_LIMIT = 15;
  const REVIEW_LIMIT = 12;             // tối đa thẻ mỗi phiên ôn                     // tối đa thẻ mới mỗi ngày
  const DOW = ['', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
  const DOW_LABEL = { listening: 'Nghe', grammar: 'Ngữ pháp & họ từ', chunks: 'Chunk & phát âm', listening2: 'Nghe lần 2', interview: 'Phỏng vấn & viết', roleplay: 'Đóng vai', kid_review: 'Với con & tổng kết' };
  const TYPE_LABEL = { dictation: 'Nghe · dictation', shadow: 'Shadowing', translationSet: 'Việt → Anh', grammar: 'Ngữ pháp', wordFamily: 'Họ từ', quiz: 'Hiểu bài nghe', pron: 'Phát âm', recording: 'Ghi âm', freeTalk: 'Free talk 2 phút', write: 'Viết', roleplay: 'Đóng vai', kid: 'Với con', wordcheck: 'Kiểm tra từ' };
  const ITEM_ICON = { dictation: '🎧', shadow: '🗣', translationSet: '🔁', grammar: '📘', wordFamily: '🧩', quiz: '❓', pron: '🔊', recording: '🎙', freeTalk: '⏱', write: '✍️', roleplay: '🎭', kid: '👨‍👦', wordcheck: '✅' };
  const DOW_ICON = { listening: '🎧', grammar: '📘', chunks: '🔁', listening2: '🎧', interview: '🎙', roleplay: '🎭', kid_review: '👨‍👦' };
  const DEFAULT_SETTINGS = { startDate: '2026-11-30', voiceName: '', voiceLang: 'en-US', rate: 0.9, slowRate: 0.7, theme: 'auto', sound: true };
  const DEFAULT_PROGRESS = { items: {}, days: {}, cards: {}, errors: [], wantSay: [], scores: [], selfScores: {}, dict: [], recs: [], freeze: {}, kidSpoken: {}, newToday: { date: '', count: 0 }, stars: {}, drafts: {}, w0: {} };
  const WORK_WORDS_WEEK0 = ['transaction', 'dispute', 'refund', 'chargeback', 'settlement', 'reconciliation', 'merchant', 'wallet', 'bank transfer', 'fraud', 'KYC', 'SLA', 'incident', 'success rate', 'account', 'balance', 'fee', 'invoice', 'budget', 'target', 'dashboard', 'report', 'deadline', 'priority', 'workflow', 'process', 'system', 'data', 'analysis', 'risk', 'compliance', 'feedback', 'solution', 'customer', 'complaint', 'issue', 'approve', 'review', 'confirm', 'follow up', 'deliver', 'improve', 'manager', 'colleague', 'department', 'project', 'meeting', 'agenda', 'update'];
  const WEEK0_DICT = [
    'I usually start work at eight o\'clock.',
    'She is a new colleague in our team.',
    'We check the payment reports every Monday.',
    'My manager asked me to finish the report by Friday.',
    'The customer wants a refund for the wrong amount.',
    'Can you send me the file again, please?',
    'He doesn\'t work on weekends.',
    'Our system stopped for ten minutes yesterday.',
    'I have two children and one cat.',
    'Let\'s meet in the meeting room at three.'
  ];

  // ---------- Tiện ích ----------
  const $ = (s, el = document) => el.querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const store = {
    get(k, d) { try { const v = localStorage.getItem('st_' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('st_' + k, JSON.stringify(v)); return true; } catch (e) { toast('Bộ nhớ trình duyệt đầy hoặc đang bị chặn'); return false; } }
  };
  function ymd(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function todayKey() { return ymd(new Date()); }
  function parseYmd(s) { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); }
  function addDays(key, n) { const d = parseYmd(key); d.setDate(d.getDate() + n); return ymd(d); }
  function daysBetween(a, b) { return Math.round((parseYmd(b) - parseYmd(a)) / 86400000); }
  function dowOf(key) { return ((parseYmd(key).getDay() + 6) % 7) + 1; } // T2=1 … CN=7
  function weekKeyOf(key) { const d = parseYmd(key); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return ymd(d); }
  function fmtTime(sec) { sec = Math.max(0, Math.round(sec)); return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0'); }
  function uid(p) { return p + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

  let toastTimer = null;
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg; t.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 2200);
  }
  let audioCtx = null;
  function beep(ok) {
    if (!settings.sound) return;
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      const o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.frequency.value = ok ? 880 : 220; g.gain.value = 0.05;
      o.connect(g); g.connect(audioCtx.destination); o.start(); o.stop(audioCtx.currentTime + 0.12);
    } catch (e) { /* im lặng nếu không hỗ trợ */ }
  }

  // ---------- Trạng thái ----------
  let settings = { ...DEFAULT_SETTINGS };
  let progress = JSON.parse(JSON.stringify(DEFAULT_PROGRESS));
  let LESSONS = null;
  let ITEMS = {};
  let WEEK0_CACHE = null;
  let voices = [];
  const mem = { trState: {}, rpState: {}, mcq: {}, dict: {}, said: {}, reviewSaid: {}, listenId: null, recText: '', review: { queue: [], i: 0, revealed: false }, rec: null };

  function loadProgress() {
    progress = Object.assign(JSON.parse(JSON.stringify(DEFAULT_PROGRESS)), store.get('progress', {}));
    settings = Object.assign({ ...DEFAULT_SETTINGS }, store.get('settings', {}));
  }
  function saveProgress() { store.set('progress', progress); }
  function saveSettings() { store.set('settings', settings); }

  // ---------- Nội dung ----------
  function validateLessons(d) {
    if (!d || typeof d !== 'object') return { ok: false, msg: 'File không phải JSON hợp lệ' };
    if (!d.meta || d.meta.schemaVersion !== 1) return { ok: false, msg: 'Sai schemaVersion (cần 1)' };
    if (!Array.isArray(d.weeks)) return { ok: false, msg: 'Thiếu mảng weeks' };
    for (const w of d.weeks) {
      if (typeof w.week !== 'number' || !Array.isArray(w.days)) return { ok: false, msg: 'Tuần ' + (w.week || '?') + ' sai cấu trúc' };
      for (const dd of w.days) {
        if (!Array.isArray(dd.items) || typeof dd.dow !== 'number') return { ok: false, msg: 'Tuần ' + w.week + ' có ngày thiếu items hoặc dow' };
      }
    }
    return { ok: true };
  }
  async function loadLessons() {
    const override = store.get('lessonsOverride', null);
    if (override && validateLessons(override).ok) { LESSONS = override; }
    else {
      try {
        const r = await fetch('lessons.json', { cache: 'no-cache' });
        if (!r.ok) throw new Error('HTTP ' + r.status);
        LESSONS = await r.json();
        store.set('lessonsCache', LESSONS);
      } catch (e) { LESSONS = store.get('lessonsCache', null); }
    }
    WEEK0_CACHE = null;
    indexItems();
  }
  function buildWeek0() {
    if (WEEK0_CACHE) return WEEK0_CACHE;
    const coreWords = (LESSONS && LESSONS.kidKit && LESSONS.kidKit.coreWords) || [];
    const pick = (g, n) => coreWords.filter(x => x.group === g).slice(0, n).map(x => x.word);
    const kidWords = [...pick('đồ dùng', 10), ...pick('đồ ăn', 5), ...pick('động từ', 10), ...pick('màu', 5)];
    WEEK0_CACHE = {
      week: 0, name: 'Tuần 0 · Kiểm tra đầu vào', audioLinks: [], theme: 'Kiểm tra đầu vào',
      days: [
        { dow: 1, dayFocus: 'listening', items: WEEK0_DICT.map((t, i) => ({ id: 'w0_d' + String(i + 1).padStart(2, '0'), type: 'dictation', level: 'A2', audioText: t, week0: true, widget: {} })) },
        { dow: 2, dayFocus: 'grammar', items: [
          { id: 'w0_words_work', type: 'wordcheck', title: '50 từ công sở – đánh dấu từ bạn đã biết', words: WORK_WORDS_WEEK0 },
          { id: 'w0_words_kid', type: 'wordcheck', title: '30 từ với con – đánh dấu từ bạn đã biết', words: kidWords }
        ] },
        { dow: 3, dayFocus: 'interview', items: [
          { id: 'w0_rec', type: 'recording', week0: true, prompt: 'Tự giới thiệu 2 phút (tên, công việc, công ty, kinh nghiệm) và kể 1 dự án. Không đọc giấy. Đây là giọng nói Tuần 0 để so sánh sau này.', seconds: 120, criteria: ['Trôi chảy', 'Nhịp điệu & âm cuối', 'Tự nhiên'] }
        ] }
      ]
    };
    return WEEK0_CACHE;
  }
  function indexItems() {
    ITEMS = {};
    for (const w of weeksAll()) for (const d of w.days) for (const it of d.items) ITEMS[it.id] = { item: it, week: w, day: d };
  }
  function weeksAll() { return [buildWeek0(), ...((LESSONS && LESSONS.weeks) || []).slice().sort((a, b) => a.week - b.week)]; }
  function getWeek(n) { return n === 0 ? buildWeek0() : ((LESSONS && LESSONS.weeks) || []).find(w => w.week === n) || null; }
  function contentSeq() {
    const seq = [];
    for (const w of ((LESSONS && LESSONS.weeks) || []).slice().sort((a, b) => a.week - b.week)) {
      for (const d of w.days.slice().sort((a, b) => a.dow - b.dow)) seq.push({ week: w.week, dow: d.dow, day: d });
    }
    return seq;
  }
  function findItem(id) { return ITEMS[id] || null; }
  function dayDone(day) { return day.items.length > 0 && day.items.every(it => progress.items[it.id] && progress.items[it.id].done); }
  function weekDone(w) { const all = w.days.flatMap(d => d.items); return all.length > 0 && all.every(it => progress.items[it.id] && progress.items[it.id].done); }

  // ---------- Kế hoạch theo ngày ----------
  function planFor(key) {
    const idx = daysBetween(settings.startDate, key);
    if (idx < 0) return { beforeStart: true };
    const calWeek = Math.floor(idx / 7) + 1, calDow = dowOf(key);
    const seq = contentSeq();
    const calPos = seq.findIndex(x => x.week === calWeek && x.dow === calDow);
    if (calPos < 0) return { noContent: true, calWeek, calDow };
    const pendingBefore = seq.slice(0, calPos).filter(x => !dayDone(x.day));
    if (pendingBefore.length >= 3) return { comeback: true, pending: pendingBefore.length, calWeek, calDow };
    const first = seq.find((x, i) => i <= calPos && !dayDone(x.day));
    const pick = first || seq[calPos];
    return { planned: pick, carried: !!first && first !== seq[calPos], pending: pendingBefore.length, calWeek, calDow };
  }

  // ---------- Ngày, streak, thẻ ----------
  function dayState(key) { return progress.days[key] || {}; }
  function setDay(key, patch) { progress.days[key] = { ...(progress.days[key] || {}), ...patch }; }
  function markSpeakToday() { setDay(todayKey(), { speak: true }); }
  function isComplete(key) { const d = progress.days[key]; return !!(d && d.review && d.speak); }
  function streakInfo(today) {
    const s = settings.startDate;
    let streak = 0; const forgiven = {};
    let cur = isComplete(today) ? today : addDays(today, -1);
    let guard = 0;
    while (cur >= s && guard++ < 2000) {
      if (isComplete(cur)) streak++;
      else {
        const wk = weekKeyOf(cur);
        // 1 lần đóng băng mỗi tuần, chỉ áp dụng khi đang có chuỗi
        if (streak > 0 && !forgiven[wk]) forgiven[wk] = true;
        else break;
      }
      cur = addDays(cur, -1);
    }
    return { streak, freezeLeft: !forgiven[weekKeyOf(today)] };
  }
  function dueCards(today) { return Object.values(progress.cards).filter(c => c.due <= today); }
  function interleave(cards) {
    const groups = {};
    cards.forEach(c => { (groups[c.src] = groups[c.src] || []).push(c); });
    const keys = Object.keys(groups), out = []; let i = 0, more = true;
    while (more) { more = false; for (const k of keys) { if (groups[k][i]) { out.push(groups[k][i]); more = true; } } i++; }
    return out;
  }
  function newCardsToday() {
    const t = todayKey();
    if (progress.newToday.date !== t) progress.newToday = { date: t, count: 0 };
    return progress.newToday;
  }
  function addCard(id, data) {
    if (progress.cards[id]) return false;
    const nt = newCardsToday();
    if (nt.count >= NEW_LIMIT) return false;
    nt.count++;
    progress.cards[id] = { id, stage: 0, due: addDays(todayKey(), 1), last: null, ...data };
    return true;
  }
  function makeCards(item) {
    if (item.type === 'translationSet') {
      (item.pairs || []).forEach((p, i) => addCard(item.id + ':' + i, { kind: 'tr', src: item.id, prompt: p.vi, answer: p.en, hint: item.chunk }));
    } else if (item.type === 'dictation') {
      addCard(item.id, { kind: 'dict', src: item.id, prompt: 'Nghe rồi nói lại câu này', answer: item.audioText, hint: '' });
    }
  }
  function rateCard(id, r) {
    const c = progress.cards[id]; if (!c) return;
    const t = todayKey();
    if (r === 'hard') { c.stage = 0; c.due = addDays(t, 1); }
    else if (r === 'ok') { c.stage = Math.min(c.stage + 1, 3); c.due = addDays(t, INTERVALS[c.stage]); }
    else { c.stage = Math.min(c.stage + 2, 3); c.due = addDays(t, INTERVALS[c.stage]); }
    c.last = t;
    saveProgress();
  }

  // ---------- Đọc, nghe, so khớp ----------
  function loadVoices() { try { voices = (window.speechSynthesis && speechSynthesis.getVoices()) || []; } catch (e) { voices = []; } }
  if (window.speechSynthesis) { loadVoices(); speechSynthesis.onvoiceschanged = loadVoices; }
  // iOS chỉ cho phát giọng đọc sau một lần chạm; mở khoá ngay ở lần chạm đầu tiên
  let speechUnlocked = false;
  function unlockSpeech() {
    if (speechUnlocked || !window.speechSynthesis) return;
    speechUnlocked = true;
    try { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); } catch (e) { /* bỏ qua */ }
  }
  document.addEventListener('pointerdown', unlockSpeech, { once: true, capture: true });
  // Giọng đã thu sẵn (audio/*.m4a) phát được cả khi công tắc im lặng bật.
  // Không có file thì dùng giọng đọc của trình duyệt như trước.
  function audioKey(text) {
    let x = 2166136261;
    for (let i = 0; i < text.length; i++) { x ^= text.charCodeAt(i); x = Math.imul(x, 16777619) >>> 0; }
    return (x >>> 0).toString(16).padStart(8, '0');
  }
  let currentAudio = null;
  const AUDIO_ENABLED = false; // đặt true khi đã upload thư mục audio lên repo
  function speak(text, slow) {
    const clean = String(text).replace(/\*/g, '');
    if (!AUDIO_ENABLED) return speakSynth(clean, slow);
    if (currentAudio) { currentAudio.pause(); currentAudio = null; }
    if (window.speechSynthesis) speechSynthesis.cancel();
    const a = new Audio('audio/' + audioKey(clean) + (slow ? '-s' : '') + '.m4a');
    let fellBack = false;
    const fallback = () => { if (fellBack) return; fellBack = true; currentAudio = null; speakSynth(clean, slow); };
    a.onerror = fallback;
    currentAudio = a;
    a.play().catch(fallback);
  }
  function speakSynth(text, slow) {
    if (!window.speechSynthesis) { toast('Trình duyệt này không đọc được văn bản'); return; }
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(String(text).replace(/\*/g, ''));
    u.lang = settings.voiceLang || 'en-US';
    const v = voices.find(x => x.name === settings.voiceName) || voices.find(x => x.lang === u.lang) || voices.find(x => x.lang && x.lang.startsWith('en'));
    if (v) u.voice = v;
    u.rate = slow ? settings.slowRate : settings.rate;
    u.onerror = e => { if (e.error !== 'interrupted' && e.error !== 'canceled') toast('Không phát được giọng đọc: ' + e.error); };
    // iOS yêu cầu lệnh phát nằm trong cùng thao tác chạm: phát ngay, không đặt setTimeout
    try { speechSynthesis.resume(); speechSynthesis.speak(u); }
    catch (e) { toast('Không phát được giọng đọc trên máy này'); }
  }
  const NUM_ONES = ['zero','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve','thirteen','fourteen','fifteen','sixteen','seventeen','eighteen','nineteen'];
  const NUM_TENS = ['','','twenty','thirty','forty','fifty','sixty','seventy','eighty','ninety'];
  // Đổi số 0–100 thành chữ để "8 o'clock" và "eight o'clock" được coi là giống nhau
  function numWord(n) {
    if (n < 20) return NUM_ONES[n];
    if (n < 100) return NUM_TENS[Math.floor(n / 10)] + (n % 10 ? ' ' + NUM_ONES[n % 10] : '');
    return n === 100 ? 'one hundred' : String(n);
  }
  function normWords(s) {
    // Mở rộng dạng viết tắt, rồi đổi số thành chữ, để "she's" = "she is" và "8" = "eight"
    let t = String(s).toLowerCase().replace(/’/g, "'");
    t = t.replace(/can't/g, 'can not').replace(/won't/g, 'will not')
      .replace(/n't\b/g, ' not')
      .replace(/\b(she|he|it|that|there|what|who|here|let)'s\b/g, (m, p) => p === 'let' ? 'let us' : p + ' is')
      .replace(/\b(i|you|we|they)'re\b/g, '$1 are')
      .replace(/\b(i|you|we|they)'ve\b/g, '$1 have')
      .replace(/\bi'm\b/g, 'i am')
      .replace(/\b(\w+)'ll\b/g, '$1 will')
      .replace(/\b(\w+)'d\b/g, '$1 would');
    t = t.replace(/\b\d+\b/g, m => { const n = parseInt(m, 10); return n <= 100 ? numWord(n) : m; });
    return t.replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(Boolean);
  }
  // Căn chỉnh từng từ bằng LCS: trả về % đúng và HTML tô đỏ từ sai/thiếu
  function diffDictation(expectedRaw, typedRaw) {
    // Mỗi từ hiển thị (kể cả viết tắt) được chấm đúng hay sai theo các từ đã mở rộng của nó
    const toks = expectedRaw.split(/\s+/).filter(Boolean);
    const ex = [], owner = [];
    toks.forEach((tok, idx) => normWords(tok).forEach(w => { ex.push(w); owner.push(idx); }));
    const ty = normWords(typedRaw);
    const n = ex.length, m = ty.length;
    const dp = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--)
      dp[i][j] = ex[i] === ty[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    const matched = new Array(n).fill(false);
    let i = 0, j = 0;
    while (i < n && j < m) {
      if (ex[i] === ty[j]) { matched[i] = true; i++; j++; }
      else if (dp[i + 1][j] >= dp[i][j + 1]) i++;
      else j++;
    }
    const tokOk = toks.map(() => true);
    matched.forEach((ok, k) => { if (!ok) tokOk[owner[k]] = false; });
    const html = toks.map((tok, idx) => '<span class="' + (tokOk[idx] ? 'ok' : 'bad') + '">' + esc(tok) + '</span>').join(' ');
    const good = tokOk.filter(Boolean).length;
    return { pct: toks.length ? Math.round((good / toks.length) * 100) : 0, html };
  }
  const idb = {
    db: null,
    open() {
      if (this.db) return Promise.resolve(this.db);
      return new Promise((res, rej) => {
        const r = indexedDB.open('san-tap-audio', 1);
        r.onupgradeneeded = () => r.result.createObjectStore('audio');
        r.onsuccess = () => { this.db = r.result; res(this.db); };
        r.onerror = () => rej(r.error);
      });
    },
    async put(k, v) {
      const db = await this.open();
      return new Promise((res, rej) => { const tx = db.transaction('audio', 'readwrite'); tx.objectStore('audio').put(v, k); tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); });
    },
    async get(k) {
      const db = await this.open();
      return new Promise((res, rej) => { const q = db.transaction('audio').objectStore('audio').get(k); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
    }
  };

  // ---------- Ghi âm ----------
  async function recStart(id, seconds, kind) {
    if (mem.rec) return;
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
    catch (e) { toast('Cần cho phép dùng micro để ghi âm'); return; }
    if (!window.MediaRecorder) { stream.getTracks().forEach(t => t.stop()); toast('Trình duyệt không hỗ trợ ghi âm'); return; }
    let opts = {};
    for (const t of ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm']) {
      if (MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t)) { opts = { mimeType: t }; break; }
    }
    const rec = new MediaRecorder(stream, opts);
    mem.rec = { rec, stream, chunks: [], id, seconds, kind, t0: Date.now(), timer: null };
    rec.ondataavailable = e => { if (e.data && e.data.size) mem.rec.chunks.push(e.data); };
    rec.onstop = () => recFinish();
    mem.recText = '';
    listenStart(t => { mem.recText = t; const el = document.getElementById('rec-said'); if (el) el.textContent = t; },
      t => { if (t) mem.recText = t; }, true);
    rec.start();
    mem.rec.timer = setInterval(() => {
      if (!mem.rec) return;
      const el = Math.round((Date.now() - mem.rec.t0) / 1000);
      const t = $('#rec-timer'); if (t) t.textContent = fmtTime(mem.rec.seconds - el);
      if (el >= mem.rec.seconds) recStop();
    }, 250);
    render();
  }
  function recStop() {
    if (!mem.rec) return;
    clearInterval(mem.rec.timer);
    if (mem.rec.rec.state !== 'inactive') mem.rec.rec.stop();
  }
  async function recFinish() {
    const cur = mem.rec; mem.rec = null;
    if (!cur) return;
    cur.stream.getTracks().forEach(t => t.stop());
    const elapsed = Math.round((Date.now() - cur.t0) / 1000);
    const blob = new Blob(cur.chunks, { type: cur.rec.mimeType || 'audio/webm' });
    const key = uid('rec');
    const text = (mem.recText || '').trim();
    listenStop();
    mem.recText = '';
    try {
      await idb.put(key, blob);
      const week = (findItem(cur.id) || {}).week;
      progress.recs.push({ key, itemId: cur.id, kind: cur.kind, date: todayKey(), seconds: elapsed, week: week ? week.week : null, text });
      markSpeakToday(); saveProgress();
      toast('Đã lưu bản ghi âm');
    } catch (e) { toast('Không lưu được file ghi âm trên máy này'); }
    render();
  }

  // ---------- Đánh dấu xong ----------
  // ---------- Nhận giọng nói thành chữ ----------
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition || null;
  let recog = null;
  function listenStart(onText, onEnd, continuous) {
    if (!SpeechRec) { toast('Máy này chưa nhận được giọng nói. Hãy gõ chữ.'); return false; }
    listenStop();
    const r = new SpeechRec();
    recog = r;
    r.lang = 'en-US'; r.interimResults = true; r.continuous = !!continuous;
    let fin = '';
    r.onresult = e => {
      let interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        if (res.isFinal) fin += res[0].transcript + ' '; else interim += res[0].transcript;
      }
      onText((fin + interim).trim());
    };
    r.onerror = e => { if (e.error !== 'no-speech' && e.error !== 'aborted') toast('Chưa nhận được giọng nói. Hãy gõ chữ.'); };
    r.onend = () => { if (recog === r) recog = null; if (onEnd) onEnd(fin.trim()); };
    try { r.start(); return true; }
    catch (e) { recog = null; toast('Không bật được micro nhận giọng'); return false; }
  }
  function listenStop() { if (recog) { try { recog.stop(); } catch (e) { /* bỏ qua */ } } }
  // % từ khoá của câu mẫu có trong câu bạn nói
  function keywordScore(expected, said) {
    const exp = normWords(expected).filter(w => w.length > 2);
    const got = new Set(normWords(said));
    if (!exp.length) return 0;
    return Math.round(exp.filter(w => got.has(w)).length / exp.length * 100);
  }
  function syncDictTyped(id) {
    const el = document.getElementById('dict-input');
    if (el) mem.dict[id] = { ...(mem.dict[id] || {}), typed: el.value };
  }
  function dictMic(id) {
    if (mem.listenId === id) { listenStop(); mem.listenId = null; syncDictTyped(id); return render(); }
    mem.listenId = id;
    const ok = listenStart(text => { const el = document.getElementById('dict-input'); if (el) el.value = text; },
      () => { mem.listenId = null; syncDictTyped(id); render(); });
    if (!ok) mem.listenId = null;
    render();
  }
  function trMic(id, i) {
    const key = id + ':' + i;
    if (mem.listenId === key) { listenStop(); mem.listenId = null; return render(); }
    mem.listenId = key;
    const ok = listenStart(text => { const el = document.getElementById('tr-typed'); if (el) el.value = text; },
      text => { if (mem.listenId === key) mem.listenId = null; mem.said[key] = text; render(); }, false);
    if (!ok) mem.listenId = null;
    render();
  }
  function trCheck(id, i) {
    const el = document.getElementById('tr-typed');
    mem.said[id + ':' + i] = el ? el.value : '';
    render();
  }

  function markDone(id, extra) {
    progress.items[id] = { ...(progress.items[id] || {}), done: true, at: Date.now(), ...(extra || {}) };
    const f = findItem(id);
    if (f) {
      if (f.item.type === 'translationSet' || f.item.type === 'dictation') makeCards(f.item);
      if (f.item.type === 'dictation' && extra && extra.pct != null) {
        progress.dict.push({ date: todayKey(), week: f.week.week, pct: extra.pct, id });
      }
      if (['recording', 'freeTalk', 'roleplay', 'intro'].includes(f.item.type)) markSpeakToday();
      if (f.item.type === 'kid' && extra && extra.spoke) markSpeakToday();
    }
    saveProgress();
  }
  function finishItem(id) {
    const f = findItem(id);
    const extra = {};
    const d = mem.dict[id];
    if (d && d.pct != null) extra.pct = d.pct;
    if (f && (f.item.type === 'quiz' || f.item.type === 'grammar' || f.item.type === 'wordFamily')) {
      const ex = (f.item.exercises || []);
      extra.score = ex.filter((e, qi) => mem.mcq[id + ':' + qi] === e.answer).length + '/' + ex.length;
    }
    if (f && f.item.type === 'wordcheck') {
      extra.known = (progress.w0[id] || []).length;
      extra.total = f.item.words.length;
    }
    if (f && f.item.type === 'kid') extra.spoke = true;
    markDone(id, extra);
    listenStop();
    if (!f) { location.hash = '#/today'; return; }
    const items = f.day.items;
    const i = items.findIndex(x => x.id === id);
    const next = items[i + 1];
    if (next) {
      if (next.type === 'dictation') speak(next.audioText, false); // đọc ngay trong cú chạm Tiếp tục
      location.hash = '#/learn?week=' + f.week.week + '&day=' + f.day.dow + '&item=' + next.id;
    } else {
      location.hash = '#/today';
      toast('Xong phần bài hôm nay 🎉');
    }
  }

  // ---------- Dictation ----------
  function dictCheck(id) {
    const f = findItem(id); if (!f) return;
    const typed = (document.getElementById('dict-input') || {}).value || '';
    const r = diffDictation(f.item.audioText, typed);
    mem.dict[id] = { pct: r.pct, html: r.html, typed };
    beep(r.pct >= 70);
    render();
  }

  // ---------- Prompt tạo sẵn ----------
  function gradePrompt(vi, chunk, userText, context, lessonId, level) {
    return 'Bạn là huấn luyện viên tiếng Anh cho người Việt, trình độ ' + (level || 'A2') + '. Hãy trả lời ngắn gọn bằng tiếng Việt.\n' +
      'Câu tiếng Việt gốc: "' + vi + '"\nChunk mục tiêu: "' + chunk + '"\nCâu tôi nói/viết: "' + userText + '"\nNgữ cảnh: ' + (context || 'công việc fintech') + '\n\n' +
      'Hãy: (1) chỉ lỗi ngữ pháp; (2) chỉ chỗ dịch cứng hoặc dịch từng chữ, và vì sao; (3) đưa 1 phiên bản tự nhiên hơn; (4) chấm 3 tiêu chí 1–5.\n' +
      'Kết thúc bằng đúng 1 dòng theo định dạng:\nSCORE|' + (lessonId || 'w0') + '|grammar:<1-5>|natural:<1-5>|vocab:<1-5>|pron:<1-5 hoặc NA>|errors:<lỗi1>;<lỗi2>';
  }
  function rolePrompt(rp, lessonId) {
    return 'Hãy đóng vai "' + rp.roleB + '" trong tình huống: ' + rp.scenario + '. Tôi đóng vai "' + rp.roleA + '".\n' +
      'Quy tắc: mỗi lần chỉ nói 1 câu ngắn (không quá 12 từ), tốc độ chậm; thỉnh thoảng ngắt lời lịch sự. Sau 6 lượt, dừng và nhận xét bằng tiếng Việt: 3 lỗi lặp lại và 1 cách nói tự nhiên hơn.\n' +
      'Kết thúc bằng đúng 1 dòng:\nSCORE|' + (lessonId || 'w1') + '|grammar:<1-5>|natural:<1-5>|vocab:<1-5>|pron:NA|errors:<lỗi1>;<lỗi2>';
  }
  function freeTalkPrompt(topic, lessonId, transcript) {
    return 'Tôi vừa nói 2 phút về chủ đề "' + topic + '". Bản chép lời (nếu có): """' + (transcript || '(không có)') + '""".\n' +
      'Hãy chấm bằng tiếng Việt: trôi chảy, nhịp điệu & âm cuối, tự nhiên; chỉ ra 3 lỗi lặp lại và 3 từ mới nên dùng lại.\n' +
      'Kết thúc bằng đúng 1 dòng:\nSCORE|' + (lessonId || 'w1') + '|grammar:<1-5>|natural:<1-5>|vocab:<1-5>|pron:<1-5 hoặc NA>|errors:<lỗi1>;<lỗi2>';
  }
  function cardPrompt(text, tag) {
    return 'Chuyển câu tiếng Việt sau thành 1 thẻ học tiếng Anh cho người trình độ A2–B1, nhãn "' + tag + '": "' + text + '".\n' +
      'Trả về đúng JSON: {"chunk": "...", "tip": "...", "pairs": [{"vi": "...", "en": "..."}]} với 3 cách nói tự nhiên trong các ngữ cảnh khác nhau, và dòng tip chỉ cách dùng chunk.';
  }
  function kidPrompt(sentence) {
    return 'Câu tôi định nói với con trai 4 tuổi: "' + sentence + '". Câu này có tự nhiên như người bản ngữ nói với trẻ 4 tuổi không? Trả lời ngắn bằng tiếng Việt, rồi đưa 2 cách nói đơn giản hơn (không quá 8 từ) và giải thích mỗi cách 1 dòng.';
  }
  function parseScoreLine(text) {
    const re = /SCORE\|([^|\s]+)\|grammar:(\d)\|natural:(\d)\|vocab:(\d)\|pron:(\d|NA)\|errors:(.*)$/m;
    const m = String(text).match(re);
    if (!m) return { ok: false, msg: 'Không tìm thấy dòng SCORE đúng định dạng. Kiểm tra lại: SCORE|lessonId|grammar:1-5|natural:1-5|vocab:1-5|pron:1-5 hoặc NA|errors:…' };
    const vals = [m[2], m[3], m[4]].map(Number);
    if (vals.some(v => v < 1 || v > 5)) return { ok: false, msg: 'Điểm phải từ 1 đến 5' };
    const pron = m[5] === 'NA' ? null : Number(m[5]);
    if (pron != null && (pron < 1 || pron > 5)) return { ok: false, msg: 'Điểm phát âm phải từ 1 đến 5 hoặc NA' };
    const errors = m[6].split(';').map(s => s.trim()).filter(Boolean);
    return { ok: true, row: { lessonId: m[1], date: todayKey(), grammar: vals[0], natural: vals[1], vocab: vals[2], pron, errors } };
  }
  function copyText(text) {
    const done = () => toast('Đã sao chép. Dán vào app Claude nhé.');
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, () => fallbackCopy(text, done));
    } else fallbackCopy(text, done);
  }
  function fallbackCopy(text, done) {
    const ta = document.createElement('textarea'); ta.value = text; ta.setAttribute('readonly', '');
    ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); done(); } catch (e) { toast('Không sao chép được, hãy chọn và copy thủ công'); }
    document.body.removeChild(ta);
  }

  // ---------- Route ----------
  function parseRoute() {
    const h = location.hash.replace(/^#/, '') || '/today';
    const [path, qs] = h.split('?');
    return { path: path.replace(/^\//, '') || 'today', params: Object.fromEntries(new URLSearchParams(qs || '')) };
  }
  function go(h) { if (location.hash === h) render(); else location.hash = h; }

  // ---------- Render chính ----------
  function render() {
    const r = parseRoute();
    const view = $('#view');
    const tabs = { today: 'today', learn: 'today', kid: 'today', review: 'review', progress: 'progress', settings: '' };
    document.querySelectorAll('.tabbar a').forEach(a => a.classList.toggle('active', a.dataset.tab === tabs[r.path]));
    const w = (r.params.week != null) ? getWeek(Number(r.params.week)) : null;
    $('#brand-sub').textContent = w ? w.name || ('Tuần ' + w.week) : ('Tuần ' + currentWeekLabel());
    let html = '';
    try {
      if (!LESSONS) { html = '<div class="card"><h2>Chưa tải được bài học</h2><p>Kiểm tra kết nối rồi mở lại app. Nếu đã học trước đó, app vẫn dùng bản đã lưu.</p></div>'; }
      else if (r.path === 'today') html = viewToday();
      else if (r.path === 'learn') html = viewLearn(r.params);
      else if (r.path === 'review') html = viewReview(r.params);
      else if (r.path === 'kid') html = viewKid();
      else if (r.path === 'progress') html = viewProgress();
      else if (r.path === 'settings') html = viewSettings();
      else html = viewToday();
    } catch (e) {
      console.error(e);
      html = '<div class="card"><h2>Có lỗi khi hiển thị</h2><p class="small muted">' + esc(e.message) + '</p></div>';
    }
    // Giữ vị trí cuộn khi chỉ đổi trạng thái trong cùng một màn (ví dụ chọn từ); đổi màn thì lên đầu trang
    const sameRoute = mem.lastRoute === location.hash;
    mem.lastRoute = location.hash;
    const y = window.scrollY;
    view.innerHTML = html;
    afterRender();
    window.scrollTo(0, sameRoute ? y : 0);
  }
  function currentWeekLabel() {
    const idx = daysBetween(settings.startDate, todayKey());
    return idx < 0 ? 0 : Math.floor(idx / 7) + 1;
  }
  function afterRender() {
    document.querySelectorAll('audio[data-rec-key]').forEach(a => {
      idb.get(a.dataset.recKey).then(b => { if (b) a.src = URL.createObjectURL(b); }).catch(() => {});
    });
    if (mem.rec) { const t = $('#rec-timer'); if (t) t.textContent = fmtTime(mem.rec.seconds); }
  }

  // ---------- Hôm nay ----------
  function dailySummary(t) {
    const dict = progress.dict.filter(x => x.date === t);
    const avg = dict.length ? Math.round(dict.reduce((a, b) => a + b.pct, 0) / dict.length) : null;
    const talks = progress.recs.filter(r => r.date === t).length + (progress.kidSpoken[t] || 0);
    const tomorrow = planFor(addDays(t, 1));
    let nextLine = 'Ngày mai: ôn thẻ và học tiếp.';
    if (tomorrow.planned) {
      const first = tomorrow.planned.day.items[0];
      nextLine = 'Ngày mai: ' + (DOW_LABEL[tomorrow.planned.day.dayFocus] || 'học') + (first ? ' · ' + (TYPE_LABEL[first.type] || '') : '');
    }
    return '<section class="card win"><div class="big-emoji">🎉</div><h2>Xong hôm nay</h2>' +
      '<div class="sum-row"><span>🗣 ' + talks + '</span>' + (avg != null ? '<span>🎧 ' + avg + '%</span>' : '') + '<span>🔥 ' + streakInfo(t).streak + '</span></div>' +
      '<p class="muted">' + esc(nextLine) + '</p></section>';
  }
  function viewToday() {
    const t = todayKey();
    const plan = planFor(t);
    const ds = dayState(t);
    const due = dueCards(t).length;
    const st = streakInfo(t);
    if (plan.beforeStart) {
      return '<section class="hero-card center"><div class="big-emoji">🌱</div><h1>Bắt đầu nào</h1>' +
        '<a class="btn big block" href="#/learn?week=0">Làm Tuần 0</a></section>';
    }
    if (plan.noContent) {
      return '<section class="hero-card center"><div class="big-emoji">⏳</div><h1>Sắp có bài mới</h1>' +
        '<a class="btn big block" href="#/review">Ôn thẻ</a></section>';
    }
    const busy = !!ds.busy;
    const reviewDone = !!ds.review, speakDone = !!ds.speak;
    const planned = plan.planned;
    const showDay = !!planned && !busy && !plan.comeback;
    const itemDone = it => !!(progress.items[it.id] && progress.items[it.id].done);

    // Một đường đi duy nhất: Ôn → các bài trong ngày → Nói với con
    const nodes = [{ key: 'review', ico: '🔁', label: due ? 'Ôn ' + due + ' thẻ' : 'Ôn', done: reviewDone,
      href: due ? '#/review?session=1' : null, act: due ? null : 'review-none' }];
    if (showDay) planned.day.items.forEach(it => nodes.push({ key: it.id, ico: ITEM_ICON[it.type] || '•', label: TYPE_LABEL[it.type] || it.type,
      done: itemDone(it), href: '#/learn?week=' + planned.week + '&day=' + planned.dow + '&item=' + it.id }));
    nodes.push({ key: 'speak', ico: '🗣', label: 'Nói với con', done: speakDone, href: '#/kid' });
    const curIdx = nodes.findIndex(n => !n.done);
    const allDone = curIdx < 0;
    const path = '<ol class="path">' + nodes.map((n, i) => {
      const state = n.done ? 'done' : (i === curIdx ? 'now' : 'later');
      const inner = '<span class="node-ico">' + (n.done ? '✓' : n.ico) + '</span><span class="node-txt">' + esc(n.label) + '</span>';
      const control = n.href ? '<a class="node-btn" href="' + n.href + '">' + inner + '</a>'
        : '<button class="node-btn" data-act="' + (n.act || 'noop') + '">' + inner + '</button>';
      return '<li class="node ' + state + '">' + control + '</li>';
    }).join('') + '</ol>';

    const cur = curIdx >= 0 ? nodes[curIdx] : null;
    const cta = cur && cur.href ? '<a class="btn big block" href="' + cur.href + '">Tiếp: ' + esc(cur.label) + ' →</a>'
      : cur ? '<button class="btn big block" data-act="' + cur.act + '">' + esc(cur.label) + ' →</button>' : '';
    const focus = showDay ? (DOW_ICON[planned.day.dayFocus] || '📘') : '📘';
    const week = planned ? planned.week : plan.calWeek;
    const dow = planned ? planned.dow : plan.calDow;
    const comeback = plan.comeback ? '<p class="muted center">Quay lại nào! 30 phút ôn là đủ.</p>' : '';
    const carry = (() => {
      const set = showDay && planned.day.items.find(it => it.type === 'translationSet');
      if (!set || !set.pairs.length) return '';
      const p = set.pairs[Number(t.replace(/-/g, '')) % set.pairs.length];
      return '<div class="card carry"><div><div class="carry-en">' + esc(p.en) + '</div><div class="muted small">' + esc(p.vi) + '</div></div>' +
        '<button class="icon-btn" data-act="speak" data-text="' + esc(p.en) + '" aria-label="Nghe">🔊</button></div>';
    })();

    return '<section class="hero-card">' +
      '<div class="chip-row"><span class="chip">' + focus + ' Tuần ' + week + ' · ' + DOW[dow] + '</span>' +
      '<span class="chip flame">🔥 ' + st.streak + '</span></div>' +
      comeback + path + cta +
      '<button class="link-btn" data-act="busy">' + (busy ? '⏱ Tắt chế độ bận' : '⏱ Hôm nay bận') + '</button>' +
      '<a class="link-btn" href="#/learn">Tất cả các tuần</a>' +
      '</section>' + (allDone ? dailySummary(t) : '') + carry;
  }

  // ---------- Học ----------
  function viewLearn(p) {
    if (p.item) return viewItem(p.item);
    if (p.day != null && p.week != null) return viewDay(Number(p.week), Number(p.day));
    if (p.week != null) return viewWeek(Number(p.week));
    const list = weeksAll();
    const cur = currentWeekLabel();
    let html = '<h2>Học</h2><p class="muted">Mỗi tuần là một chặng. Tuần 0 để kiểm tra đầu vào.</p>';
    html += list.map(w => {
      const all = w.days.flatMap(d => d.items);
      const done = all.filter(it => progress.items[it.id] && progress.items[it.id].done).length;
      return '<a class="card" style="display:block;text-decoration:none;color:inherit" href="#/learn?week=' + w.week + '"><div class="row"><div><div class="item-title">' + (w.week === 0 ? 'Tuần 0' : 'Tuần ' + w.week) + (w.week === cur ? ' · hiện tại' : '') + '</div><h3>' + esc(w.theme || w.simLesson || '') + '</h3></div><span class="pill">' + done + '/' + all.length + '</span></div></a>';
    }).join('');
    const weeksWithContent = new Set(list.map(w => w.week));
    for (let n = 2; n <= 24; n++) {
      if (!weeksWithContent.has(n)) html += '<div class="card" style="opacity:.6"><div class="item-title">Tuần ' + n + '</div><p class="small muted">Chờ nội dung: Claude soạn hằng tuần.</p></div>';
    }
    return html;
  }
  function viewWeek(n) {
    const w = getWeek(n);
    if (!w) return '<div class="card"><h2>Tuần ' + n + ' chưa có nội dung</h2><a class="btn ghost" href="#/learn">Quay lại</a></div>';
    let html = '<a href="#/learn" class="small">← Các tuần</a><h2>' + (n === 0 ? 'Tuần 0' : 'Tuần ' + n) + ' · ' + esc(w.theme || '') + '</h2>';
    if (w.simLesson) html += '<p class="small muted">Bài SIM: ' + esc(w.simLesson) + '</p>';
    if (w.newChunks && w.newChunks.length) html += '<div class="card"><div class="item-title">Chunk mới</div>' + w.newChunks.map(c => '<span class="pill">' + esc(c) + '</span>').join('') + (w.pronunciationFocus ? '<p class="small" style="margin-top:8px"><strong>Phát âm:</strong> ' + esc(w.pronunciationFocus.join(' · ')) + '</p>' : '') + (w.weeklyLetter ? '<p class="small muted">' + esc(w.weeklyLetter) + '</p>' : '') + '</div>';
    html += w.days.slice().sort((a, b) => a.dow - b.dow).map(d => {
      const done = d.items.filter(it => progress.items[it.id] && progress.items[it.id].done).length;
      return '<a class="card" style="display:block;text-decoration:none;color:inherit" href="#/learn?week=' + n + '&day=' + d.dow + '"><div class="row"><div><div class="item-title">' + DOW[d.dow] + '</div><h3>' + esc(DOW_LABEL[d.dayFocus] || d.dayFocus || 'Bài') + '</h3></div><span class="pill">' + done + '/' + d.items.length + '</span></div></a>';
    }).join('');
    return html;
  }
  function viewDay(n, dow) {
    const w = getWeek(n);
    const d = w && w.days.find(x => x.dow === dow);
    if (!d) return '<div class="card"><h2>Ngày này chưa có nội dung</h2><a class="btn ghost" href="#/learn?week=' + n + '">Quay lại</a></div>';
    let html = '<a href="#/learn?week=' + n + '" class="small">← Tuần ' + n + '</a><h2>' + DOW[dow] + ' · ' + esc(DOW_LABEL[d.dayFocus] || '') + '</h2>';
    html += '<div class="card">' + d.items.map(it => {
      const done = progress.items[it.id] && progress.items[it.id].done;
      return '<a class="list-item" style="text-decoration:none;color:inherit" href="#/learn?week=' + n + '&day=' + dow + '&item=' + esc(it.id) + '"><div><div class="item-title">' + esc(TYPE_LABEL[it.type] || it.type) + '</div><div>' + esc(itemTitle(it)) + '</div></div><span>' + (done ? '✓' : '›') + '</span></a>';
    }).join('') + '</div>';
    return html;
  }
  function itemTitle(it) {
    return it.title || it.chunk || it.topic || it.base || it.pattern || it.prompt || it.scenario || it.game || (it.audioText ? it.audioText.slice(0, 60) + (it.audioText.length > 60 ? '…' : '') : '') || (it.frames ? 'Khung câu với con' : it.id);
  }
  function viewItem(id) {
    const f = findItem(id);
    if (!f) return '<div class="card"><h2>Không tìm thấy bài</h2><a class="btn ghost" href="#/learn">Về danh sách</a></div>';
    const it = f.item;
    const dayItems = f.day.items;
    const idx = dayItems.findIndex(x => x.id === it.id);
    const doneCount = dayItems.filter(x => progress.items[x.id] && progress.items[x.id].done).length;
    const top = '<div class="item-top"><a class="back" href="#/learn?week=' + f.week.week + '&day=' + f.day.dow + '" aria-label="Quay lại">‹</a>' +
      '<div class="bar-track"><div class="bar-fill" style="width:' + Math.round((idx + 1) / dayItems.length * 100) + '%"></div></div>' +
      '<span class="count">' + doneCount + '/' + dayItems.length + '</span></div>';
    let body = '';
    switch (it.type) {
      case 'dictation': body = bodyDictation(it); break;
      case 'shadow': body = bodyShadow(it, f.week); break;
      case 'translationSet': body = bodyTranslation(it); break;
      case 'grammar': body = bodyGrammar(it); break;
      case 'wordFamily': body = bodyFamily(it); break;
      case 'quiz': body = bodyGrammar(it, true); break;
      case 'pron': body = bodyPron(it); break;
      case 'recording': body = bodyRecording(it); break;
      case 'freeTalk': body = bodyFreeTalk(it); break;
      case 'write': body = bodyWrite(it); break;
      case 'roleplay': body = bodyRoleplay(it, f.week); break;
      case 'kid': body = bodyKid(it); break;
      case 'wordcheck': body = bodyWordcheck(it); break;
      default: body = '<p>' + esc(it.type) + '</p>';
    }
    const icon = ITEM_ICON[it.type] || '•';
    const footer = '<button class="btn big block continue" data-act="item-done" data-id="' + esc(it.id) + '">Tiếp tục</button>';
    return top + '<div class="item-head"><span class="item-ico">' + icon + '</span><span class="item-name">' + esc(TYPE_LABEL[it.type] || it.type) + '</span></div>' +
      '<div class="card">' + body + '</div>' + footer;
  }
  function bodyDictation(it) {
    const d = mem.dict[it.id] || {};
    const listening = mem.listenId === it.id;
    return '<h3>Nghe và gõ lại</h3>' +
      '<div class="row"><button class="btn" data-act="dict-play" data-id="' + esc(it.id) + '">▶︎ Nghe</button><button class="btn ghost" data-act="dict-slow" data-id="' + esc(it.id) + '">🐢</button></div>' +
      '<textarea id="dict-input" placeholder="Gõ hoặc nói…">' + esc(d.typed || '') + '</textarea>' +
      '<div class="row" style="margin-top:8px"><button class="btn ghost" data-act="dict-mic" data-id="' + esc(it.id) + '">' + (listening ? '⏹ Dừng' : '🎙 Nói') + '</button>' +
      '<button class="btn green" data-act="dict-check" data-id="' + esc(it.id) + '">Kiểm tra</button></div>' +
      (d.html ? '<div class="card" style="margin-top:12px"><div class="item-title">' + d.pct + '%</div><div class="diff" style="font-size:1.15rem;line-height:1.9">' + d.html + '</div>' +
        (it.stressMarked ? '<p class="small"><span class="stress">' + esc(it.stressMarked) + '</span></p>' : '') + '</div>' : '');
  }
  function bodyShadow(it, week) {
    const link = (week.audioLinks && week.audioLinks[0]) || null;
    return '<h3>' + esc(it.title) + '</h3><p>' + esc(it.instructions) + '</p>' +
      (link ? '<a class="btn ghost block" href="' + esc(link.url) + '" target="_blank" rel="noopener">Mở ' + esc(link.label) + '</a>' : '<p class="small muted">Chưa có link audio cho tuần này.</p>') +
      '<p class="small muted" style="margin-top:10px">Bật transcript, nghe một cụm, lặp ngay theo cùng nhịp. Tuần 1–2 dùng tốc độ chậm.</p>';
  }
  function bodyTranslation(it) {
    const st = mem.trState[it.id] || { i: 0, revealed: false };
    mem.trState[it.id] = st;
    const pairs = it.pairs || [];
    const p = pairs[st.i];
    if (!p) return '<p>✓</p>';
    const key = it.id + ':' + st.i;
    const said = mem.said[key];
    const score = said ? keywordScore(p.en, said) : null;
    let html = '<div class="small muted">' + (st.i + 1) + '/' + pairs.length + ' · ' + esc(it.chunk) + '</div>' +
      '<div class="vi-prompt">' + esc(p.vi) + '</div>';
    if (!st.revealed) {
      html += '<div class="row"><button class="btn ghost" data-act="tr-mic" data-id="' + esc(it.id) + '" data-i="' + st.i + '">' + (mem.listenId === key ? '⏹ Dừng' : '🎙 Nói') + '</button></div>' +
        '<div class="row-add" style="margin-top:8px"><input type="text" id="tr-typed" placeholder="Gõ…" value="' + esc(said || '') + '">' +
        '<button class="btn small" data-act="tr-check" data-id="' + esc(it.id) + '" data-i="' + st.i + '">✓</button></div>';
      if (said) html += '<p class="small">' + esc(said) + ' · <strong>' + score + '%</strong></p>';
      html += '<button class="btn block" data-act="tr-reveal" style="margin-top:10px">Xem đáp án</button>';
    } else {
      html += '<div class="card green"><div class="answer">' + esc(p.en) + '</div>' +
        '<div class="row tight" style="margin-top:8px"><button class="btn ghost small" data-act="speak" data-text="' + esc(p.en) + '">🔊</button>' +
        '<button class="btn ghost small" data-act="star" data-text="' + esc(p.en) + '">⭐</button></div></div>' +
        '<div class="row" style="margin-top:10px"><button class="btn ghost" data-act="tr-prev">‹</button><button class="btn" data-act="tr-next">›</button></div>';
    }
    return html;
  }
  function bodyGrammar(it, quizOnly) {
    let html = '';
    if (!quizOnly) html += '<h3>' + esc(it.pattern) + '</h3><p>' + esc(it.explanationVi) + '</p>';
    else html += '<h3>Hiểu bài nghe</h3><p class="small muted">Nghe lại đoạn giới thiệu của Minh rồi chọn đáp án.</p>';
    html += mcqHtml(it);
    return html;
  }
  function mcqHtml(it) {
    return (it.exercises || []).map((ex, qi) => {
      const key = it.id + ':' + qi; const picked = mem.mcq[key];
      return '<div class="card" style="margin:10px 0"><div><strong>' + esc(ex.question) + '</strong></div>' +
        (ex.options || []).map(o => {
          let cls = 'choice';
          if (picked != null) { if (o === ex.answer) cls += ' right'; else if (o === picked) cls += ' wrong'; }
          return '<button class="' + cls + '" data-act="mcq" data-key="' + esc(key) + '" data-val="' + esc(o) + '" data-ans="' + esc(ex.answer) + '">' + esc(o) + '</button>';
        }).join('') + '</div>';
    }).join('');
  }
  function bodyFamily(it) {
    return '<h3>Họ từ: ' + esc(it.base) + '</h3><p class="small muted">Chọn đúng từ loại trước khi xem đáp án.</p>' +
      '<table style="width:100%;border-collapse:collapse;font-size:1rem">' + (it.forms || []).map(f => '<tr style="border-bottom:1px solid var(--line)"><td style="padding:8px 4px"><strong>' + esc(f.word) + '</strong></td><td class="small muted">' + esc(f.pos) + '</td><td style="padding:8px 4px">' + esc(f.example) + '</td></tr>').join('') + '</table>' +
      '<div style="margin-top:12px">' + mcqHtml(it) + '</div>';
  }
  function bodyPron(it) {
    return '<h3>' + esc(it.title) + '</h3><ul style="padding-left:20px">' + (it.rules || []).map(r => '<li style="margin:6px 0">' + esc(r) + '</li>').join('') + '</ul>' +
      '<div class="item-title" style="margin-top:12px">Luyện</div>' + (it.items || []).map(x =>
        '<div class="list-item"><div><div class="stress" style="font-size:1.2rem;font-weight:700">' + esc(x.stressMarked) + '</div><div class="small muted">' + esc(x.text) + '</div></div>' +
        '<button class="btn ghost small" data-act="speak" data-text="' + esc(x.text) + '">🔊</button></div>').join('');
  }
  function bodyRecording(it) {
    const isRec = mem.rec && mem.rec.id === it.id;
    const recs = progress.recs.filter(r => r.itemId === it.id);
    const last = recs[recs.length - 1];
    const said = isRec ? (mem.recText || '') : ((last && last.text) || '');
    return '<h3>' + (it.week0 ? 'Giọng Tuần 0' : 'Ghi âm') + '</h3><p>' + esc(it.prompt) + '</p>' +
      '<div class="timer" id="rec-timer">' + fmtTime(it.seconds) + '</div>' +
      (isRec ? '<button class="btn big block" data-act="rec-stop" style="background:var(--bad);color:#fff">■</button>' :
        '<button class="btn big block" data-act="rec-start" data-id="' + esc(it.id) + '" data-seconds="' + it.seconds + '" data-kind="' + (it.week0 ? 'week0' : 'ex') + '">●</button>') +
      '<p id="rec-said" class="said">' + esc(said) + '</p>' +
      (last ? '<audio controls data-rec-key="' + esc(last.key) + '"></audio>' : '') +
      selfScoreHtml(it);
  }
  function selfScoreHtml(it) {
    const s = progress.selfScores[it.id] || {};
    const crit = it.criteria || ['Trôi chảy', 'Nhịp điệu & âm cuối', 'Tự nhiên'];
    return '<div class="selfscore"><div class="item-title">Tự chấm sau khi nghe lại (1 thấp · 5 cao)</div>' + crit.map(c => {
      const v = s[c] || 0;
      return '<div class="sc-row"><div class="sc-label">' + esc(c) + '</div><div class="sc-btns">' +
        [1, 2, 3, 4, 5].map(n => '<button class="sc-btn' + (v === n ? ' on' : '') + '" data-act="self" data-id="' + esc(it.id) + '" data-crit="' + esc(c) + '" data-val="' + n + '">' + n + '</button>').join('') +
        '</div></div>';
    }).join('') + '</div>';
  }
  function bodyFreeTalk(it) {
    const recs = progress.recs.filter(r => r.itemId === it.id);
    const last = recs[recs.length - 1];
    const isRec = mem.rec && mem.rec.id === it.id;
    return '<h3>' + esc(it.topic) + '</h3><ul>' + (it.prompts || []).map(p => '<li>' + esc(p) + '</li>').join('') + '</ul><p>' + esc(it.goal) + '</p>' +
      '<div class="timer" id="rec-timer">' + fmtTime(it.seconds) + '</div>' +
      (isRec ? '<button class="btn block big" data-act="rec-stop" style="background:var(--bad);color:#fff">■ Dừng</button>' :
        '<button class="btn block big" data-act="rec-start" data-id="' + esc(it.id) + '" data-seconds="' + it.seconds + '" data-kind="freetalk">● Bắt đầu nói 2 phút</button>') +
      (last ? '<div style="margin-top:12px"><audio controls data-rec-key="' + esc(last.key) + '"></audio></div>' : '') +
      selfScoreHtml(it) +
      '<div class="card" style="margin-top:12px"><div class="item-title">Chấm bằng AI</div><p class="small muted">Dán bản chép lời của bạn (không bắt buộc), rồi tạo prompt.</p>' +
      '<textarea id="ft-transcript" placeholder="Dán lời bạn đã nói…"></textarea>' +
      '<div class="row" style="margin-top:8px"><button class="btn ghost small" data-act="prompt-freetalk" data-id="' + esc(it.id) + '">Tạo prompt chấm</button></div></div>';
  }
  function bodyWrite(it) {
    const draft = progress.drafts[it.id] || '';
    return '<h3>Viết</h3><p>' + esc(it.prompt) + '</p>' +
      '<textarea id="write-input" placeholder="Viết bằng tiếng Anh…">' + esc(draft) + '</textarea>' +
      '<div class="row" style="margin-top:8px"><button class="btn ghost small" data-act="draft-save" data-id="' + esc(it.id) + '">Lưu nháp</button>' +
      '<button class="btn ghost small" data-act="prompt-write" data-id="' + esc(it.id) + '">Tạo prompt chấm</button></div>' +
      '<details style="margin-top:10px"><summary>Xem bài mẫu</summary><p>' + esc(it.sample || '') + '</p></details>';
  }
  function bodyRoleplay(it, week) {
    const st = mem.rpState[it.id] || { i: 0, revealed: false };
    mem.rpState[it.id] = st;
    const turns = it.turns || [];
    let html = '<h3>' + esc(it.scenario) + '</h3><p class="small muted">Bạn: ' + esc(it.roleA) + '<br>Đối tác: ' + esc(it.roleB) + '</p>';
    html += '<div class="small"><strong>Nhiệm vụ:</strong> ' + esc((it.tasks || []).join(' · ')) + '</div>';
    html += '<div class="small" style="margin:6px 0"><strong>Gợi ý:</strong> ' + (it.usefulExpressions || []).map(x => '<span class="pill">' + esc(x) + '</span>').join('') + '</div>';
    html += '<div style="margin-top:10px">' + turns.slice(0, st.i).map(t => t.speaker === 'B' ? '<div class="card" style="margin:6px 0"><span class="small muted">Đối tác</span><div>' + esc(t.line) + '</div></div>' : '<div class="card green" style="margin:6px 0"><span class="small muted">Bạn</span><div>' + esc(t.sample) + '</div></div>').join('') + '</div>';
    const cur = turns[st.i];
    if (!cur) {
      html += '<p>Xong lượt đóng vai.</p><button class="btn ghost block" data-act="prompt-roleplay" data-id="' + esc(it.id) + '">Tạo prompt đóng vai với Claude</button>';
      return html;
    }
    if (cur.speaker === 'B') {
      html += '<div class="card"><span class="small muted">Đối tác nói:</span><div class="kid-sentence">' + esc(cur.line) + '</div><button class="btn ghost small" data-act="speak" data-text="' + esc(cur.line) + '">🔊 Nghe</button></div>';
      html += '<button class="btn block" data-act="rp-next">Tiếp</button>';
    } else {
      html += '<div class="card"><span class="small muted">Lượt của bạn · mục tiêu:</span><div><strong>' + esc(cur.goal) + '</strong></div><p class="hint">' + esc(cur.hint) + '</p>';
      html += st.revealed ? '<div class="answer">' + esc(cur.sample) + '</div><button class="btn ghost small" data-act="speak" data-text="' + esc(cur.sample) + '">🔊 Nghe mẫu</button>' : '<button class="btn ghost small" data-act="rp-reveal">Xem câu mẫu</button>';
      html += '</div><p class="small muted">Nói to câu của bạn trước khi xem mẫu.</p>';
      html += '<button class="btn block" data-act="rp-next">Tiếp</button>';
    }
    return html;
  }
  function bodyKid(it) {
    const words = it.game ? '' : '';
    let html = '';
    if (it.game) html += '<h3>' + esc(it.game) + '</h3><p class="small muted">Chơi không màn hình. Đọc to từng câu cho bé.</p>';
    else html += '<h3>Khung câu với con</h3><div>' + (it.frames || []).map(f => '<span class="pill">' + esc(f) + '</span>').join('') + '</div>';
    html += '<div style="margin-top:10px">' + (it.sentences || []).map(s => '<div class="list-item"><span class="kid-sentence">' + esc(s) + '</span><button class="btn ghost small" data-act="speak" data-text="' + esc(s) + '">🔊</button></div>').join('') + '</div>';
    html += '<div class="row" style="margin-top:12px"><button class="btn green" data-act="kid-spoken" data-id="' + esc(it.id) + '">Đã nói với con</button></div>';
    return html + words;
  }
  function bodyWordcheck(it) {
    const known = progress.w0[it.id] || [];
    return '<h3>' + esc(it.title) + '</h3><p class="small muted">Đã biết: ' + known.length + '/' + it.words.length + '</p>' +
      '<div>' + it.words.map(w => '<button class="pill ' + (known.includes(w) ? 'on' : '') + '" style="min-height:40px;border:0;font-size:1rem;margin:4px" data-act="word-toggle" data-id="' + esc(it.id) + '" data-word="' + esc(w) + '">' + esc(w) + '</button>').join('') + '</div>';
  }

  // ---------- Ôn ----------
  function viewReview(p) {
    if (p.session) return viewCardSession();
    const errs = progress.errors.filter(e => !e.reviewed).sort((a, b) => b.count - a.count);
    const want = progress.wantSay.filter(x => !x.done);
    const sc = progress.scores.slice(-5);
    let html = '<h2>📒 Sổ</h2>';
    html += '<details class="card" open><summary>⚠️ <span class="pill">' + errs.length + '</span></summary>' +
      '<div class="row-add"><input type="text" id="err-text" placeholder="sai → đúng"><button class="btn small" data-act="err-add">+</button></div>' +
      errs.map(e => '<div class="list-item"><span>' + esc(e.text) + ' ×' + e.count + '</span><button class="icon-btn" data-act="err-done" data-id="' + esc(e.id) + '">✓</button></div>').join('') +
      '</details>';
    html += '<details class="card"><summary>✏️ <span class="pill">' + want.length + '</span></summary>' +
      '<div class="row-add"><input type="text" id="want-vi" placeholder="Tiếng Việt"><select id="want-tag"><option>Công việc</option><option>Con</option></select><button class="btn small" data-act="want-add">+</button></div>' +
      want.map(x => '<div class="list-item"><span>' + esc(x.vi) + '</span><div class="row tight"><button class="icon-btn" data-act="want-prompt" data-id="' + esc(x.id) + '">🧩</button><button class="icon-btn" data-act="want-done" data-id="' + esc(x.id) + '">✓</button></div></div>').join('') +
      '</details>';
    html += '<details class="card"><summary>📊 Điểm AI gần đây</summary>' +
      (sc.length ? sc.map(s => '<div class="list-item"><span class="small">' + esc(s.lessonId) + '</span><span class="small">' + s.grammar + ' · ' + s.natural + ' · ' + s.vocab + '</span></div>').join('') : '<p class="muted">—</p>') +
      '<textarea id="ai-text" placeholder="SCORE|…"></textarea><div class="row" style="margin-top:8px"><button class="btn small" data-act="ai-import">✓</button></div></details>';
    return html;
  }
  // Thẻ từ sổ lỗi: mỗi lỗi thành một thẻ "sửa lỗi", đến hạn ngay hôm nay
  function addErrorCard(e) {
    const parts = String(e.text).split('→');
    const prompt = parts.length > 1 ? parts[0].trim() : e.text;
    const answer = parts.length > 1 ? parts[1].trim() : e.text;
    const id = 'err:' + e.id;
    if (!progress.cards[id]) progress.cards[id] = { id, kind: 'err', src: 'err', stage: 0, due: todayKey(), last: null, prompt: 'Sửa lỗi này: ' + prompt, answer, hint: '' };
  }
  function viewCardSession() {
    const rv = mem.review;
    const t = todayKey();
    if (!rv.started) {
      // Khó và quá hạn lâu nhất lên trước; giới hạn số thẻ mỗi phiên
      const pool = dueCards(t).sort((a, b) => a.stage - b.stage || String(a.due).localeCompare(String(b.due)));
      const batch = pool.slice(0, REVIEW_LIMIT);
      rv.queue = interleave(batch).map(c => c.id);
      rv.i = 0; rv.revealed = false; rv.started = true;
      rv.left = pool.length - batch.length;
    }
    if (rv.i >= rv.queue.length) {
      setDay(t, { review: true }); saveProgress();
      rv.queue = []; rv.started = false;
      const more = dueCards(t).length;
      return '<div class="card green center"><div class="big-emoji">✓</div><h2>Xong ôn</h2>' +
        (more ? '<p class="muted">Còn ' + more + ' thẻ, ngày mai tiếp nhé.</p>' : '') +
        '<a class="btn big block" href="#/today">Tiếp</a></div>';
    }
    const c = progress.cards[rv.queue[rv.i]];
    if (!c) { rv.i++; return viewCardSession(); }
    const said = mem.reviewSaid[c.id];
    const score = said != null ? (c.kind === 'dict' ? diffDictation(c.answer, said).pct : keywordScore(c.answer, said)) : null;
    const sugg = score == null ? null : (score >= 85 ? 'known' : score < 60 ? 'hard' : 'ok');
    const listening = mem.listenId === 'rv:' + c.id;
    const left = rv.queue.length - rv.i;
    const title = c.kind === 'dict' ? '🎧 Nghe rồi nói lại' : c.kind === 'err' ? '⚠️ Sửa lỗi' : '🔁 Việt → Anh';
    let body = '<div class="item-title">' + title + '</div>';
    body += c.kind === 'dict' ? '<div class="row"><button class="btn ghost" data-act="speak" data-text="' + esc(c.answer) + '">▶︎ Nghe</button></div>'
      : '<div class="vi-prompt">' + esc(c.prompt) + '</div>';
    if (c.hint) body += '<p class="small muted">' + esc(c.hint) + '</p>';
    if (!rv.revealed) {
      body += '<div class="row-add"><input type="text" id="card-input" placeholder="Nói hoặc gõ…" value="' + esc(said || '') + '">' +
        '<button class="icon-btn" data-act="card-mic" data-id="' + esc(c.id) + '" aria-label="Nói">' + (listening ? '⏹' : '🎙') + '</button></div>';
      if (said != null) body += '<p class="small">' + esc(said) + ' · <strong>' + score + '%</strong></p>';
      body += '<div class="row" style="margin-top:10px"><button class="btn ghost" data-act="card-check" data-id="' + esc(c.id) + '">✓</button>' +
        '<button class="btn" data-act="card-show">Lật</button></div>';
    } else {
      body += '<div class="card green"><div class="answer">' + esc(c.answer) + '</div></div>';
      body += '<div class="row"><button class="btn ghost' + (sugg === 'hard' ? ' sugg' : '') + '" data-act="card-rate" data-r="hard">Khó</button>' +
        '<button class="btn ghost' + (sugg === 'ok' ? ' sugg' : '') + '" data-act="card-rate" data-r="ok">Tạm</button>' +
        '<button class="btn green' + (sugg === 'known' ? ' sugg' : '') + '" data-act="card-rate" data-r="known">Thuộc</button></div>';
      if (sugg) body += '<p class="small muted">Gợi ý: ' + ({ hard: 'Khó', ok: 'Tạm ổn', known: 'Đã thuộc' })[sugg] + ' (' + score + '%)</p>';
    }
    return '<div class="item-top"><span class="count">' + left + ' thẻ' + (rv.left ? ' · còn ' + rv.left + ' ngày sau' : '') + '</span></div><div class="card">' + body + '</div>';
  }

  // ---------- Với con ----------
  function viewKid() {
    const k = (LESSONS && LESSONS.kidKit) || {};
    const t = todayKey();
    const cnt = progress.kidSpoken[t] || 0;
    let html = '<div class="hero-card center"><div class="big-emoji">👨‍👦</div><div class="big-num">' + cnt + '</div>' +
      '<button class="btn big block" data-act="kid-spoken" data-id="kid-counter">+1</button></div>';
    html += '<div class="card"><div class="chips">' + (k.frames || []).map(f => '<button class="chip-btn" data-act="speak" data-text="' + esc(f.en.replace(/___/g, 'something')) + '">' + esc(f.en) + '</button>').join('') + '</div></div>';
    const slots = [['morning', '🌅'], ['day', '🏠'], ['evening', '🍚'], ['bedtime', '🌙']];
    for (const [key, ico] of slots) {
      const arr = (k.phrasesBySlot || {})[key] || [];
      html += '<div class="card"><div class="item-head"><span class="item-ico">' + ico + '</span></div>' +
        arr.map(s => '<div class="list-item"><span class="kid-sentence">' + esc(s.en) + '</span><button class="icon-btn" data-act="speak" data-text="' + esc(s.en) + '">🔊</button></div>').join('') + '</div>';
    }
    html += '<div class="card">' + groupWords(k.coreWords || []) + '</div>';
    html += '<div class="card"><div class="item-head"><span class="item-ico">🎮</span></div>' +
      (k.games || []).map(g => '<div class="chips">' + (g.sentences || []).map(s => '<button class="chip-btn" data-act="speak" data-text="' + esc(s) + '">' + esc(s) + '</button>').join('') + '</div>').join('') + '</div>';
    html += '<div class="card"><div class="row-add"><input type="text" id="kid-sent" placeholder="Câu với con"><button class="btn small" data-act="prompt-kid">✓</button></div></div>';
    return html;
  }
  function groupWords(words) {
    const groups = {};
    words.forEach(w => { (groups[w.group] = groups[w.group] || []).push(w.word); });
    return Object.keys(groups).map(g => '<div style="margin:8px 0"><div class="item-title">' + esc(g) + '</div>' + groups[g].map(x => '<button class="pill" style="border:0;min-height:36px;font-size:1rem;margin:3px" data-act="speak" data-text="' + esc(x) + '">' + esc(x) + '</button>').join('') + '</div>').join('');
  }

  // ---------- Tiến bộ ----------
  function viewProgress() {
    const t = todayKey();
    const st = streakInfo(t);
    const cur = currentWeekLabel();
    const byWeek = {};
    progress.dict.forEach(x => { (byWeek[x.week] = byWeek[x.week] || []).push(x.pct); });
    const weekKeys = Object.keys(byWeek).map(Number).sort((a, b) => a - b);
    const sc = progress.scores;
    const avg = k => { const vals = sc.map(s => s[k]).filter(v => v != null); return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null; };
    const dims = [['grammar', '📘'], ['natural', '💬'], ['vocab', '🔤'], ['pron', '🔊']];
    const recs = progress.recs.slice().reverse();
    const errs = progress.errors.filter(e => !e.reviewed).sort((a, b) => b.count - a.count).slice(0, 5);
    const wk = getWeek(cur);
    let html = '<div class="hero-card center"><div class="big-emoji">🔥</div><div class="big-num">' + st.streak + '</div></div>';
    html += '<div class="card"><div class="journey">' + Array.from({ length: 24 }, (_, i) => {
      const n = i + 1; const w = getWeek(n); const passed = w && weekDone(w); const now = n === cur;
      return '<a class="stop ' + (passed ? 'passed' : '') + ' ' + (now ? 'now' : '') + '" href="#/learn?week=' + n + '"><b>' + n + '</b></a>';
    }).join('') + '</div></div>';
    html += '<div class="card"><div class="item-head"><span class="item-ico">🎧</span></div>';
    if (!weekKeys.length) html += '<p class="muted center">—</p>';
    else html += '<div class="bars">' + weekKeys.map(w => { const a = Math.round(byWeek[w].reduce((x, y) => x + y, 0) / byWeek[w].length); return '<div class="bar" style="height:' + Math.max(4, a) + '%"><em>' + a + '%</em><span>' + (w === 0 ? 'T0' : 'T' + w) + '</span></div>'; }).join('') + '</div>';
    html += '</div>';
    html += '<div class="card"><div class="item-head"><span class="item-ico">🗣</span></div>';
    if (!sc.length) html += '<p class="muted center">—</p>';
    else html += '<div class="bars-3">' + dims.map(([k, ico]) => { const a = avg(k); return '<div class="bar3"><span>' + ico + '</span><div class="track"><div class="fill" style="width:' + (a ? a / 5 * 100 : 0) + '%"></div></div><span>' + (a ? a.toFixed(1) : '–') + '</span></div>'; }).join('') + '</div>';
    html += '</div>';
    html += '<div class="card"><div class="item-head"><span class="item-ico">🎙</span></div>';
    if (!recs.length) html += '<p class="muted center">—</p>';
    else html += '<button class="btn ghost small block" data-act="compare">🆚 T0</button>' + recs.slice(0, 10).map(r => '<div class="list-item"><span class="small muted">' + esc(r.date) + '</span><audio controls data-rec-key="' + esc(r.key) + '"></audio></div>').join('');
    html += '</div>';
    html += '<div class="card"><div class="item-head"><span class="item-ico">⚠️</span></div>' + (errs.length ? errs.map(e => '<div class="list-item"><span>' + esc(e.text) + '</span><span class="pill">×' + e.count + '</span></div>').join('') : '<p class="muted center">—</p>') + '</div>';
    html += '<div class="card green"><div class="item-head"><span class="item-ico">💌</span></div><p>' + esc((wk && wk.weeklyLetter) || '—') + '</p></div>';
    html += '<div class="card"><button class="btn block" data-act="report-make">📤</button><div id="report-out"></div></div>';
    return html;
  }
  function buildReport() {
    const t = todayKey();
    const wkNum = currentWeekLabel();
    const wk = getWeek(wkNum);
    const weekDays = wk ? wk.days.map(d => ({ dow: DOW[d.dow], focus: DOW_LABEL[d.dayFocus] || d.dayFocus, done: d.items.filter(it => progress.items[it.id] && progress.items[it.id].done).length, total: d.items.length })) : [];
    const dict = progress.dict.filter(x => x.week === wkNum);
    const dictAvg = dict.length ? Math.round(dict.reduce((a, b) => a + b.pct, 0) / dict.length) : null;
    const errs = progress.errors.filter(e => !e.reviewed).sort((a, b) => b.count - a.count).slice(0, 5);
    const want = progress.wantSay.filter(x => !x.done);
    const sc = progress.scores.slice(-7);
    const st = streakInfo(t);
    const data = { schema: 'report-v1', date: t, week: wkNum, streak: st.streak, days: weekDays, dictationAvg: dictAvg, recordings: progress.recs.filter(r => r.week === wkNum).length, topErrors: errs.map(e => ({ text: e.text, count: e.count })), wantSay: want.map(x => ({ vi: x.vi, tag: x.tag })), recentScores: sc };
    const lines = ['# Báo cáo tuần ' + wkNum + ' (' + t + ')', '', '- Streak: ' + st.streak + ' ngày', '- Dictation trung bình: ' + (dictAvg == null ? 'chưa có' : dictAvg + '%'), '- Số bản ghi tuần này: ' + data.recordings, '', '## Chuyên đề'];
    weekDays.forEach(d => lines.push('- ' + d.dow + ' · ' + d.focus + ': ' + d.done + '/' + d.total + ' bài'));
    lines.push('', '## Lỗi hay gặp');
    if (!errs.length) lines.push('- (chưa có)'); else errs.forEach(e => lines.push('- ' + e.text + ' (×' + e.count + ')'));
    lines.push('', '## Câu muốn nói (chưa học)');
    if (!want.length) lines.push('- (chưa có)'); else want.forEach(x => lines.push('- [' + x.tag + '] ' + x.vi));
    lines.push('', '## Điểm AI gần nhất');
    if (!sc.length) lines.push('- (chưa có)'); else sc.forEach(s => lines.push('- ' + s.date + ' ' + s.lessonId + ' · ngữ pháp ' + s.grammar + ', tự nhiên ' + s.natural + ', từ vựng ' + s.vocab + (s.pron != null ? ', phát âm ' + s.pron : '')));
    lines.push('', '---', 'Hãy viết "Thư tuần" (nhận xét xu hướng + 3 điểm cần tập trung), kịch bản đóng vai Thứ 7, và lessons.json tuần sau theo schema v1.');
    return { md: lines.join('\n'), json: JSON.stringify(data, null, 2) };
  }

  // ---------- Cài đặt ----------
  function viewSettings() {
    const vs = voices.filter(v => v.lang && v.lang.startsWith('en'));
    const restore = store.get('lessonsPrev', null) ? '<button class="icon-btn" data-act="lessons-restore" aria-label="Khôi phục">↩︎</button>' : '';
    return '<div class="card"><div class="item-head"><span class="item-ico">📅</span></div><input type="date" id="s-start" value="' + esc(settings.startDate) + '"></div>' +
      '<div class="card"><div class="item-head"><span class="item-ico">🔊</span></div>' +
      '<select id="s-lang"><option value="en-US"' + (settings.voiceLang === 'en-US' ? ' selected' : '') + '>🇺🇸 US</option><option value="en-GB"' + (settings.voiceLang === 'en-GB' ? ' selected' : '') + '>🇬🇧 UK</option></select>' +
      '<select id="s-voice" style="margin-top:8px"><option value="">Auto</option>' + vs.map(v => '<option value="' + esc(v.name) + '"' + (settings.voiceName === v.name ? ' selected' : '') + '>' + esc(v.name) + '</option>').join('') + '</select>' +
      '<label class="slider">🐢 <input type="range" id="s-slow" min="0.4" max="0.9" step="0.05" value="' + settings.slowRate + '"></label>' +
      '<label class="slider">🐇 <input type="range" id="s-rate" min="0.5" max="1.1" step="0.05" value="' + settings.rate + '"></label>' +
      '<button class="btn small" data-act="speak" data-text="Good morning. Nice to meet you.">▶︎</button></div>' +
      '<div class="card"><div class="row tight"><button class="icon-btn" data-act="theme" data-v="auto" aria-label="Tự động">🌓</button><button class="icon-btn" data-act="theme" data-v="light" aria-label="Sáng">☀️</button><button class="icon-btn" data-act="theme" data-v="dark" aria-label="Tối">🌙</button>' +
      '<label class="icon-btn" style="display:flex;align-items:center;gap:4px"><input type="checkbox" id="s-sound" ' + (settings.sound ? 'checked' : '') + '> 🔔</label></div></div>' +
      '<div class="card"><div class="row tight"><label class="icon-btn">📂<input type="file" accept=".json,application/json" data-change="import-lessons" style="display:none"></label>' + restore +
      '<button class="icon-btn" data-act="backup-export" aria-label="Sao lưu">💾</button><label class="icon-btn">📥<input type="file" accept=".json,application/json" data-change="import-backup" style="display:none"></label></div></div>' +
      '<button class="btn big block" data-act="settings-save">✓</button>' +
      '<div class="card center"><button class="icon-btn" data-act="reset" aria-label="Xoá" style="color:var(--bad)">🗑</button></div>';
  }

  // ---------- Hành động ----------
  function startToday() {
    const t = todayKey();
    const ds = dayState(t);
    if (!ds.review) { location.hash = dueCards(t).length ? '#/review?session=1' : '#/review'; return; }
    const plan = planFor(t);
    if (plan.planned) {
      const first = plan.planned.day.items.find(it => !(progress.items[it.id] && progress.items[it.id].done));
      location.hash = '#/learn?week=' + plan.planned.week + '&day=' + plan.planned.dow + (first ? '&item=' + first.id : '');
      return;
    }
    location.hash = '#/kid';
  }
  function handleAct(act, el) {
    const id = el.dataset.id;
    switch (act) {
      case 'noop': return;
      case 'start': return startToday();
      case 'busy': {
        const t = todayKey(); setDay(t, { busy: !dayState(t).busy }); saveProgress(); render(); return;
      }
      case 'review-none': { setDay(todayKey(), { review: true }); saveProgress(); toast('Xong phần ôn'); return render(); }
      case 'speak': return speak(el.dataset.text, false);
      case 'dict-play': { const f = findItem(id); if (f) speak(f.item.audioText, false); return; }
      case 'dict-slow': { const f = findItem(id); if (f) speak(f.item.audioText, true); return; }
      case 'dict-check': return dictCheck(id);
      case 'dict-mic': return dictMic(id);
      case 'tr-mic': return trMic(id, Number(el.dataset.i));
      case 'tr-check': return trCheck(id, Number(el.dataset.i));
      case 'tr-reveal': { const st = mem.trState[currentItemId()] || {}; return setRevealed(true); }
      case 'tr-next': return trMove(1);
      case 'tr-prev': return trMove(-1);
      case 'star': {
        const t = todayKey(); progress.stars[t] = el.dataset.text; saveProgress(); toast('Đã chọn câu hay nhất hôm nay ⭐'); return;
      }
      case 'prompt-chamcau': { const cur = currentItemId(); return copyText(gradePrompt(el.dataset.vi, el.dataset.chunk, prompt_ask('Câu bạn đã nói/viết (dán vào đây rồi copy lại):', el.dataset.vi), 'bài tiếng Anh', el.dataset.id, 'A2')); }
      case 'mcq': {
        const key = el.dataset.key;
        if (mem.mcq[key] != null) return;
        mem.mcq[key] = el.dataset.val;
        beep(el.dataset.val === el.dataset.ans);
        return render();
      }
      case 'item-done': return finishItem(id);
      case 'rec-start': return recStart(id, Number(el.dataset.seconds), el.dataset.kind);
      case 'rec-stop': return recStop();
      case 'self': {
        const s = progress.selfScores[id] || {};
        s[el.dataset.crit] = Number(el.dataset.val);
        progress.selfScores[id] = s; saveProgress(); return render();
      }
      case 'rp-reveal': { mem.rpState[currentItemId()] = mem.rpState[currentItemId()] || {}; mem.rpState[currentItemId()].revealed = true; return render(); }
      case 'rp-next': {
        const cid = currentItemId(); const st = mem.rpState[cid] || { i: 0 };
        st.i = (st.i || 0) + 1; st.revealed = false; mem.rpState[cid] = st; return render();
      }
      case 'prompt-roleplay': {
        const f = findItem(id);
        return copyText(rolePrompt(f.item, id));
      }
      case 'prompt-freetalk': {
        const f = findItem(id);
        const tr = (document.getElementById('ft-transcript') || {}).value || '';
        return copyText(freeTalkPrompt(f.item.topic, id, tr));
      }
      case 'prompt-write': {
        const f = findItem(id);
        const txt = (document.getElementById('write-input') || {}).value || '';
        return copyText(gradePrompt(f.item.prompt, 'viết bằng tiếng Anh', txt, 'email/Slack công việc', id, 'A2'));
      }
      case 'draft-save': {
        progress.drafts[id] = (document.getElementById('write-input') || {}).value || ''; saveProgress(); return toast('Đã lưu nháp');
      }
      case 'card-show': mem.review.revealed = true; return render();
      case 'card-check': { const el = document.getElementById('card-input'); mem.reviewSaid[id] = el ? el.value : ''; return render(); }
      case 'card-mic': {
        const key = 'rv:' + id;
        if (mem.listenId === key) { listenStop(); mem.listenId = null; return render(); }
        mem.listenId = key;
        const ok = listenStart(text => { const el = document.getElementById('card-input'); if (el) el.value = text; },
          text => { if (mem.listenId === key) mem.listenId = null; mem.reviewSaid[id] = text; render(); }, false);
        if (!ok) mem.listenId = null;
        return render();
      }
      case 'card-rate': {
        const rv = mem.review;
        const cid = rv.queue[rv.i];
        const r = el.dataset.r;
        rateCard(cid, r === 'known' ? 'known' : r);
        rv.i++; rv.revealed = false; beep(r !== 'hard');
        return render();
      }
      case 'want-add': {
        const vi = ((document.getElementById('want-vi') || {}).value || '').trim();
        const tag = (document.getElementById('want-tag') || {}).value || 'Công việc';
        if (!vi) return toast('Viết câu tiếng Việt trước nhé');
        progress.wantSay.push({ id: uid('w'), vi, tag, done: false, date: todayKey() }); saveProgress(); toast('Đã ghi vào sổ'); return render();
      }
      case 'want-done': { const x = progress.wantSay.find(v => v.id === id); if (x) x.done = !x.done; saveProgress(); return render(); }
      case 'want-prompt': { const x = progress.wantSay.find(v => v.id === id); if (x) copyText(cardPrompt(x.vi, x.tag)); return; }
      case 'err-add': {
        const text = ((document.getElementById('err-text') || {}).value || '').trim();
        if (!text) return toast('Ghi lỗi trước nhé');
        const en = { id: uid('e'), text, count: 1, reviewed: false, source: 'tay', date: todayKey() }; progress.errors.push(en); addErrorCard(en); saveProgress(); return render();
      }
      case 'err-done': { const e = progress.errors.find(v => v.id === id); if (e) e.reviewed = !e.reviewed; if (e && e.reviewed) delete progress.cards['err:' + id]; else if (e) addErrorCard(e); saveProgress(); return render(); }
      case 'ai-import': {
        const txt = (document.getElementById('ai-text') || {}).value || '';
        const r = parseScoreLine(txt);
        if (!r.ok) return toast(r.msg);
        progress.scores.push(r.row);
        r.row.errors.forEach(er => {
          const ex = progress.errors.find(v => v.text.toLowerCase() === er.toLowerCase());
          if (ex) { ex.count++; ex.reviewed = false; } else { const en2 = { id: uid('e'), text: er, count: 1, reviewed: false, source: 'AI', date: todayKey() }; progress.errors.push(en2); addErrorCard(en2); }
        });
        saveProgress(); toast('Đã nhập điểm và cập nhật sổ lỗi'); return render();
      }
      case 'prompt-kid': {
        const s = (document.getElementById('kid-sent') || {}).value || '';
        if (!s.trim()) return toast('Viết câu định nói với con trước');
        return copyText(kidPrompt(s.trim()));
      }
      case 'kid-spoken': {
        const t = todayKey();
        progress.kidSpoken[t] = (progress.kidSpoken[t] || 0) + 1;
        markSpeakToday(); saveProgress();
        if (id && id !== 'kid-counter') { progress.items[id] = { ...(progress.items[id] || {}), spoke: true }; }
        toast('Giỏi lắm! Đã ghi nhận'); return render();
      }
      case 'word-toggle': {
        const list = progress.w0[id] || [];
        const w = el.dataset.word;
        progress.w0[id] = list.includes(w) ? list.filter(x => x !== w) : [...list, w];
        if (progress.w0[id].length) progress.items[id] = { ...(progress.items[id] || {}), done: true, known: progress.w0[id].length };
        saveProgress(); return render();
      }
      case 'report-make': {
        const r = buildReport();
        const out = document.getElementById('report-out');
        if (out) out.innerHTML = '<textarea id="report-text" style="min-height:220px;margin-top:10px">' + esc(r.md) + '</textarea>' +
          '<div class="row" style="margin-top:8px"><button class="btn ghost small" data-act="report-copy">Sao chép</button><button class="btn ghost small" data-act="report-json">Tải JSON</button></div>';
        window.__reportJson = r.json;
        return;
      }
      case 'report-copy': return copyText((document.getElementById('report-text') || {}).value || '');
      case 'report-json': return downloadText('bao-cao-tuan.json', window.__reportJson || '{}', 'application/json');
      case 'compare': return compareRecordings();
      case 'theme': { settings.theme = el.dataset.v; applyTheme(); saveSettings(); return render(); }
      case 'settings-save': {
        settings.startDate = (document.getElementById('s-start') || {}).value || settings.startDate;
        settings.voiceLang = (document.getElementById('s-lang') || {}).value || settings.voiceLang;
        settings.voiceName = (document.getElementById('s-voice') || {}).value || '';
        settings.rate = Number((document.getElementById('s-rate') || {}).value || settings.rate);
        settings.slowRate = Number((document.getElementById('s-slow') || {}).value || settings.slowRate);
        settings.sound = !!(document.getElementById('s-sound') || {}).checked;
        saveSettings(); indexItems(); toast('Đã lưu cài đặt'); return render();
      }
      case 'lessons-restore': {
        const prev = store.get('lessonsPrev', null);
        if (!prev) return;
        store.set('lessonsOverride', prev); store.set('lessonsPrev', null);
        return loadLessons().then(() => { toast('Đã khôi phục bản trước'); render(); });
      }
      case 'backup-export': {
        const data = { schema: 'backup-v1', exportedAt: new Date().toISOString(), progress };
        return downloadText('sao-luu-tien-do.json', JSON.stringify(data, null, 2), 'application/json');
      }
      case 'reset': {
        if (!confirm('Xoá toàn bộ tiến độ trên máy này? Không hoàn tác được.')) return;
        localStorage.removeItem('st_progress'); loadProgress(); toast('Đã xoá tiến độ'); return render();
      }
      default: console.warn('Chưa có hành động: ' + act);
    }
  }
  function prompt_ask(msg, def) { return (window.prompt ? window.prompt(msg, '') : '') || def || ''; }
  function currentItemId() {
    const r = parseRoute(); return r.params.item || '';
  }
  function setRevealed(v) { const id = currentItemId(); const st = mem.trState[id] || { i: 0 }; st.revealed = v; mem.trState[id] = st; render(); }
  function trMove(d) {
    const id = currentItemId(); const f = findItem(id); if (!f) return;
    const st = mem.trState[id] || { i: 0 };
    const max = (f.item.pairs || []).length - 1;
    const ni = Math.max(0, Math.min(max, (st.i || 0) + d));
    if (d > 0 && st.i >= max) { toast('Hết câu. Bấm Xong để lưu.'); return; }
    mem.trState[id] = { i: ni, revealed: false };
    render();
  }
  function compareRecordings() {
    const recs = progress.recs;
    const base = recs.find(r => r.kind === 'week0');
    const latest = recs[recs.length - 1];
    if (!base) return toast('Chưa có giọng nói Tuần 0');
    if (!latest || latest.key === base.key) return toast('Cần thêm ít nhất 1 bản ghi mới để so sánh');
    idb.get(base.key).then(b1 => idb.get(latest.key).then(b2 => {
      const a1 = new Audio(URL.createObjectURL(b1));
      const a2 = new Audio(URL.createObjectURL(b2));
      a1.onended = () => { toast('Giờ là bản mới nhất'); a2.play(); };
      toast('Bản Tuần 0 trước');
      a1.play().catch(() => toast('Không phát được, thử chạm lại'));
    })).catch(() => toast('Không đọc được file ghi âm'));
  }
  function downloadText(name, text, type) {
    const blob = new Blob([text], { type: type || 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = name; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 1000);
  }
  function applyTheme() {
    const root = document.documentElement;
    if (settings.theme === 'light' || settings.theme === 'dark') root.setAttribute('data-theme', settings.theme);
    else root.removeAttribute('data-theme');
  }

  // ---------- Sự kiện ----------
  document.addEventListener('click', ev => {
    const el = ev.target.closest('[data-act]');
    if (!el) return;
    ev.preventDefault();
    try { handleAct(el.dataset.act, el); }
    catch (e) { console.error(e); toast('Có lỗi nhỏ, thử lại nhé'); }
  });
  document.addEventListener('change', ev => {
    const el = ev.target.closest('[data-change]');
    if (!el || !el.files || !el.files[0]) return;
    const file = el.files[0];
    const reader = new FileReader();
    reader.onload = () => {
      let data;
      try { data = JSON.parse(reader.result); } catch (e) { return toast('File không đúng JSON'); }
      if (el.dataset.change === 'import-lessons') {
        const v = validateLessons(data);
        if (!v.ok) return toast('Không nhập được: ' + v.msg);
        const current = store.get('lessonsOverride', null) || store.get('lessonsCache', null);
        if (current) store.set('lessonsPrev', current);
        store.set('lessonsOverride', data);
        loadLessons().then(() => { toast('Đã nhập lessons.json mới. Bản cũ vẫn giữ để khôi phục.'); render(); });
      } else if (el.dataset.change === 'import-backup') {
        if (!data || data.schema !== 'backup-v1' || !data.progress || typeof data.progress !== 'object') return toast('File sao lưu không đúng định dạng');
        if (!confirm('Thay tiến độ hiện tại bằng bản sao lưu này?')) return;
        progress = Object.assign(JSON.parse(JSON.stringify(DEFAULT_PROGRESS)), data.progress);
        saveProgress(); toast('Đã khôi phục tiến độ'); render();
      }
    };
    reader.readAsText(file);
  });
  window.addEventListener('hashchange', () => { mem.review.queue = []; mem.review.i = 0; mem.review.started = false; render(); });
  document.getElementById('btn-settings').addEventListener('click', () => { location.hash = '#/settings'; });

  // ---------- Khởi động ----------
  function boot() {
    loadProgress();
    progress.errors.forEach(e => { if (!e.reviewed) addErrorCard(e); });
    saveProgress();
    applyTheme();
    loadLessons().then(() => {
      if (!location.hash) location.hash = '#/today';
      render();
    });
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('sw.js').catch(() => {});
    }
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  }
  boot();
})();
