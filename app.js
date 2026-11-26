/* Sân tập tiếng Anh – app.js (MVP, Bước 2)
 * Lưu trữ: localStorage (tiến độ, streak, thẻ, điểm, sổ lỗi, cài đặt);
 * IndexedDB (file ghi âm). lessons.json là nội dung bài học.
 */
(function () {
  'use strict';

  // ---------- Hằng số ----------
  const INTERVALS = [1, 3, 7, 21];          // ngày: Lần 1 → 3 → 7 → 21
  const NEW_LIMIT = 15;                     // tối đa thẻ mới mỗi ngày
  const DOW = ['', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
  const DOW_LABEL = { listening: 'Nghe', grammar: 'Ngữ pháp & họ từ', chunks: 'Chunk & phát âm', listening2: 'Nghe lần 2', interview: 'Phỏng vấn & viết', roleplay: 'Đóng vai', kid_review: 'Với con & tổng kết' };
  const TYPE_LABEL = { dictation: 'Nghe · dictation', shadow: 'Shadowing', translationSet: 'Việt → Anh', grammar: 'Ngữ pháp', wordFamily: 'Họ từ', quiz: 'Hiểu bài nghe', pron: 'Phát âm', recording: 'Ghi âm', freeTalk: 'Free talk 2 phút', write: 'Viết', roleplay: 'Đóng vai', kid: 'Với con', wordcheck: 'Kiểm tra từ' };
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
  const mem = { trState: {}, rpState: {}, mcq: {}, dict: {}, review: { queue: [], i: 0, revealed: false }, rec: null };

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
  function speak(text, slow) {
    if (!window.speechSynthesis) { toast('Trình duyệt này không đọc được văn bản'); return; }
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(String(text).replace(/\*/g, ''));
    u.lang = settings.voiceLang || 'en-US';
    const v = voices.find(x => x.name === settings.voiceName) || voices.find(x => x.lang === u.lang) || voices.find(x => x.lang && x.lang.startsWith('en'));
    if (v) u.voice = v;
    u.rate = slow ? settings.slowRate : settings.rate;
    speechSynthesis.speak(u);
  }
  function normWords(s) {
    return String(s).toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(Boolean);
  }
  // Căn chỉnh từng từ bằng LCS: trả về % đúng và HTML tô đỏ từ sai/thiếu
  function diffDictation(expectedRaw, typedRaw) {
    const exp = expectedRaw.split(/\s+/).filter(Boolean);
    const ex = normWords(expectedRaw), ty = normWords(typedRaw);
    const n = ex.length, m = ty.length;
    const dp = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--)
      dp[i][j] = ex[i] === ty[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    const ok = new Array(n).fill(false);
    let i = 0, j = 0;
    while (i < n && j < m) {
      if (ex[i] === ty[j]) { ok[i] = true; i++; j++; }
      else if (dp[i + 1][j] >= dp[i][j + 1]) i++;
      else j++;
    }
    // Ánh xạ từ chuẩn hoá về từ gốc (theo thứ tự)
    let k = 0;
    const html = exp.map((w) => {
      const cls = ok[k] ? 'ok' : 'bad';
      k++;
      return '<span class="' + cls + '">' + esc(w) + '</span>';
    }).join(' ');
    const matched = ok.filter(Boolean).length;
    return { pct: n ? Math.round((matched / n) * 100) : 0, html };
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
    try {
      await idb.put(key, blob);
      const week = (findItem(cur.id) || {}).week;
      progress.recs.push({ key, itemId: cur.id, kind: cur.kind, date: todayKey(), seconds: elapsed, week: week ? week.week : null });
      markSpeakToday(); saveProgress();
      toast('Đã lưu bản ghi âm');
    } catch (e) { toast('Không lưu được file ghi âm trên máy này'); }
    render();
  }

  // ---------- Đánh dấu xong ----------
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
    if (f && f.item.type === 'quiz' || (f && f.item.type === 'grammar') || (f && f.item.type === 'wordFamily')) {
      const ex = (f.item.exercises || []);
      extra.score = ex.filter((e, qi) => mem.mcq[id + ':' + qi] === e.answer).length + '/' + ex.length;
    }
    if (f && f.item.type === 'wordcheck') {
      extra.known = (progress.w0[id] || []).length;
      extra.total = f.item.words.length;
    }
    if (f && f.item.type === 'kid') extra.spoke = true;
    markDone(id, extra);
    toast('Xong! Qua bài tiếp');
    const back = f ? '#/learn?week=' + f.week.week + '&day=' + f.day.dow : '#/learn';
    location.hash = back;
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
    const tabs = { today: 'today', learn: 'learn', review: 'review', kid: 'kid', progress: 'progress', settings: '' };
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
    view.innerHTML = html;
    afterRender();
    window.scrollTo(0, 0);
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
  function viewToday() {
    const t = todayKey();
    const plan = planFor(t);
    const ds = dayState(t);
    const due = dueCards(t).length;
    const st = streakInfo(t);
    const greet = (() => { const h = new Date().getHours(); return h < 11 ? 'Chào buổi sáng' : h < 18 ? 'Chào buổi chiều' : 'Chào buổi tối'; })();
    const dateLabel = parseYmd(t).toLocaleDateString('vi-VN', { weekday: 'long', day: 'numeric', month: 'numeric' });
    if (plan.beforeStart) {
      return '<section class="card hero"><div class="item-title">' + esc(greet) + '</div><h1>Chưa đến ngày bắt đầu</h1>' +
        '<p>Lịch bắt đầu ngày ' + esc(settings.startDate) + '. Trong lúc chờ, làm Tuần 0 (2–3 ngày) để mình biết bạn đang ở đâu.</p>' +
        '<a class="btn ghost block" href="#/learn?week=0">Mở Tuần 0</a></section>';
    }
    if (plan.noContent) {
      return '<section class="card"><div class="item-title">' + esc(dateLabel) + '</div><h1>Tuần ' + plan.calWeek + ' đang chờ nội dung</h1>' +
        '<p>Claude soạn bài tuần ' + plan.calWeek + ' hằng tuần. Bạn vẫn có thể ôn thẻ đến hạn.</p>' +
        '<a class="btn block" href="#/review">Đi ôn thẻ</a></section>';
    }
    const showCarry = plan.carried ? '<p class="small muted">Có bài còn dở từ ngày trước: mình học bài đó trước nhé.</p>' : '';
    const comeback = plan.comeback ? '<div class="card green"><h3>Quay lại là đã thắng một nửa</h3><p>Hôm nay chỉ cần 30 phút ôn tập. Có ' + plan.pending + ' ngày bài chưa học: không sao, mình học dần, không cần học bù gấp.</p></div>' : '';
    const busy = !!ds.busy;
    const reviewDone = !!ds.review, speakDone = !!ds.speak;
    const planned = plan.planned;
    const dayOk = planned ? dayDone(planned.day) : false;
    const itemsDone = planned ? planned.day.items.filter(it => progress.items[it.id] && progress.items[it.id].done).length : 0;
    const itemsTotal = planned ? planned.day.items.length : 0;
    const showDay = !!planned && !busy && !plan.comeback;

    let hero;
    if (!reviewDone) hero = { label: due ? 'Bắt đầu ôn ' + due + ' thẻ' : 'Không có thẻ đến hạn · đánh dấu ôn xong', href: due ? '#/review?session=1' : null, act: due ? null : 'review-none' };
    else if (showDay && !dayOk) { const first = planned.day.items.find(it => !(progress.items[it.id] && progress.items[it.id].done)); hero = { label: 'Học tiếp: ' + (first ? (TYPE_LABEL[first.type] || first.type) : ''), href: '#/learn?week=' + planned.week + '&day=' + planned.dow + (first ? '&item=' + first.id : '') }; }
    else if (!speakDone) hero = { label: 'Nói một câu hôm nay', href: '#/kid' };
    else hero = { label: 'Hôm nay xong rồi 🎉', href: null };

    const pct = Math.round(([reviewDone, speakDone, showDay ? dayOk : true].filter(Boolean).length / 3) * 100);
    const dash = 2 * Math.PI * 58;
    const ring = '<svg class="progress-ring" viewBox="0 0 150 150" aria-hidden="true"><circle class="ring-bg" cx="75" cy="75" r="58" fill="none" stroke-width="14"/><circle class="ring-fg" cx="75" cy="75" r="58" fill="none" stroke-width="14" stroke-linecap="round" transform="rotate(-90 75 75)" stroke-dasharray="' + (dash * pct / 100).toFixed(1) + ' ' + dash.toFixed(1) + '"/><text x="75" y="84" text-anchor="middle" font-size="28" font-family="Fraunces, Georgia, serif" fill="currentColor">' + pct + '%</text></svg>';

    const steps = '<div class="steps">' +
      stepHtml('Ôn', reviewDone, due ? due + ' thẻ đến hạn' : 'không có thẻ') +
      (showDay ? stepHtml('Chuyên đề', dayOk, itemsDone + '/' + itemsTotal + ' bài', !dayOk) : stepHtml('30 phút', true, busy ? 'ngày bận' : 'chỉ ôn')) +
      stepHtml('Nói', speakDone, speakDone ? 'đã nói' : 'một câu') +
      '</div>';

    const topWord = (planned && planned.day.items.find(it => it.type === 'translationSet')) || null;
    const carry = topWord ? (topWord.pairs[(Number(t.replace(/-/g, '')) % topWord.pairs.length)]) : null;
    const carryCard = carry ? '<div class="card"><div class="item-title">1 câu mang theo hôm nay</div><div class="kid-sentence">' + esc(carry.en) + '</div><div class="kid-vi small">' + esc(carry.vi) + '</div><div class="row tight"><button class="btn ghost small" data-act="speak" data-text="' + esc(carry.en) + '">🔊 Nghe</button></div></div>' : '';

    const star = progress.stars[t];
    const winCard = (reviewDone && speakDone && (!showDay || dayOk)) ? winCardHtml(t, star) : '';

    return '<section class="card hero"><div class="item-title">' + esc(greet) + ' · ' + esc(dateLabel) + '</div>' +
      '<h1 style="color:inherit">Tuần ' + (planned ? planned.week : plan.calWeek) + ' · ' + esc(planned ? DOW[planned.dow] + ' · ' + (DOW_LABEL[planned.day.dayFocus] || '') : DOW[plan.calDow]) + '</h1>' +
      showCarry + comeback +
      '<div class="row" style="justify-content:center">' + ring + '</div>' + steps +
      (hero.href ? '<a class="btn big block" href="' + hero.href + '" style="background:var(--surface);color:var(--ink)">' + esc(hero.label) + '</a>' : '<button class="btn big block" data-act="' + (hero.act || 'noop') + '" style="background:var(--surface);color:var(--ink)">' + esc(hero.label) + '</button>') +
      '</section>' +
      '<section class="card"><div class="row"><div><div class="item-title">Streak</div><div style="font-family:var(--font-display);font-size:2rem;font-weight:700">' + st.streak + ' ngày</div><div class="small muted">' + (st.freezeLeft ? 'Còn 1 lần đóng băng tuần này' : 'Đã dùng đóng băng tuần này') + '</div></div>' +
      '<div style="text-align:right"><button class="btn ghost small" data-act="busy">' + (busy ? 'Bỏ chế độ ngày bận' : '⏱ Hôm nay bận (10 phút)') + '</button></div></div>' +
      '<p class="small muted" style="margin-top:10px">Streak tính khi hoàn thành phần ôn thẻ đến hạn và ít nhất 1 lần nói hoặc ghi âm.</p></section>' +
      carryCard + winCard;
  }
  function stepHtml(label, done, detail, now) {
    return '<div class="step ' + (done ? 'done' : now ? 'now' : '') + '"><span class="tick">' + (done ? '✓' : '○') + '</span>' + esc(label) + '<div class="small">' + esc(detail) + '</div></div>';
  }
  function winCardHtml(t, star) {
    const dict = progress.dict.filter(x => x.date === t);
    const avg = dict.length ? Math.round(dict.reduce((a, b) => a + b.pct, 0) / dict.length) : null;
    const recs = progress.recs.filter(r => r.date === t).length;
    const kid = progress.kidSpoken[t] || 0;
    const praise = avg != null ? 'Hôm nay dictation đúng trung bình ' + avg + '%.' : 'Hôm nay bạn đã nói và ôn đều đặn.';
    return '<section class="card green"><div class="item-title">Thẻ chiến thắng hôm nay</div>' +
      '<div style="font-family:var(--font-display);font-size:1.8rem;font-weight:700">' + (recs + kid) + ' lần nói</div>' +
      '<p>' + esc(praise) + '</p>' +
      (star ? '<p><strong>Câu hay nhất:</strong> ' + esc(star) + ' <button class="btn ghost small" data-act="speak" data-text="' + esc(star) + '">🔊</button></p>' : '<p class="small muted">Bấm ⭐ trong bài Việt → Anh để chọn câu hay nhất hôm nay.</p>') +
      '</section>';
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
    const back = '<a href="#/learn?week=' + f.week.week + '&day=' + f.day.dow + '" class="small">← ' + (f.week.week === 0 ? 'Tuần 0' : 'Tuần ' + f.week.week) + ' · ' + DOW[f.day.dow] + '</a>';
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
      default: body = '<p>Loại bài chưa hỗ trợ: ' + esc(it.type) + '</p>';
    }
    const footer = '<button class="btn block" style="margin-top:16px" data-act="item-done" data-id="' + esc(it.id) + '">Xong, qua bài tiếp</button>';
    return back + '<div class="item-title" style="margin-top:6px">' + esc(TYPE_LABEL[it.type] || it.type) + (it.level ? ' · ' + esc(it.level) : '') + '</div>' +
      '<div class="card">' + body + '</div>' + footer;
  }
  function bodyDictation(it) {
    const d = mem.dict[it.id] || {};
    return '<h3>Nghe và gõ lại đúng từng từ</h3>' +
      '<div class="row"><button class="btn" data-act="dict-play" data-id="' + esc(it.id) + '">▶︎ Nghe</button><button class="btn ghost" data-act="dict-slow" data-id="' + esc(it.id) + '">🐢 Chậm</button></div>' +
      '<p class="small muted">Nghe tối đa 3 lần rồi mới gõ. Gõ theo tai, không xem chữ.</p>' +
      '<textarea id="dict-input" placeholder="Gõ lại câu bạn nghe được…">' + esc(d.typed || '') + '</textarea>' +
      '<div class="row" style="margin-top:8px"><button class="btn green" data-act="dict-check" data-id="' + esc(it.id) + '">Kiểm tra</button></div>' +
      (d.html ? '<div class="card" style="margin-top:12px"><div class="item-title">Kết quả: ' + d.pct + '% đúng</div><div class="diff" style="font-size:1.15rem;line-height:1.9">' + d.html + '</div>' +
        (it.stressMarked ? '<p class="small" style="margin-top:8px"><strong>Trọng âm:</strong> <span class="stress">' + esc(it.stressMarked) + '</span></p>' : '') +
        '<p class="small muted">Đáp án: ' + esc(it.audioText) + '</p></div>' : '');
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
    if (!p) return '<p>Hết các câu. Bấm "Xong" để lưu.</p>';
    return '<div class="small muted">Chunk: <strong>' + esc(it.chunk) + '</strong> · ' + (st.i + 1) + '/' + pairs.length + '</div>' +
      '<div class="item-title" style="margin-top:8px">Tiếng Việt</div><div class="vi-prompt">' + esc(p.vi) + '</div>' +
      '<p class="small muted">Tip: ' + esc(it.tip || '') + '</p>' +
      '<p class="small">Nói to câu tiếng Anh trước, rồi mới lật đáp án.</p>' +
      (!st.revealed ? '<button class="btn block" data-act="tr-reveal">Lật đáp án</button>' :
        '<div class="card green" style="margin-top:10px"><div class="answer">' + esc(p.en) + '</div>' +
        '<div class="row tight" style="margin-top:8px"><button class="btn ghost small" data-act="speak" data-text="' + esc(p.en) + '">🔊 Nghe</button>' +
        '<button class="btn ghost small" data-act="star" data-text="' + esc(p.en) + '">⭐ Câu hay nhất</button>' +
        '<button class="btn ghost small" data-act="prompt-chamcau" data-vi="' + esc(p.vi) + '" data-chunk="' + esc(it.chunk) + '" data-id="' + esc(it.id) + '">Tạo prompt chấm</button></div>' +
        '<p class="small" style="margin-top:8px"><strong>Gợi ý:</strong> chú ý cách dùng ' + esc(it.chunk) + ' trong ngữ cảnh này.</p></div>' +
        '<div class="row" style="margin-top:10px"><button class="btn ghost" data-act="tr-prev">‹ Câu trước</button><button class="btn" data-act="tr-next">Câu tiếp ›</button></div>') +
      '<div class="row tight" style="margin-top:10px"><button class="btn ghost small" data-act="tr-prev">‹</button><button class="btn ghost small" data-act="tr-next">›</button></div>';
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
    return '<h3>' + (it.week0 ? 'Giọng nói Tuần 0' : 'Ghi âm') + '</h3><p>' + esc(it.prompt) + '</p>' +
      '<div class="timer" id="rec-timer">' + fmtTime(it.seconds) + '</div>' +
      (isRec ? '<button class="btn block big" data-act="rec-stop" style="background:var(--bad);color:#fff">■ Dừng</button>' :
        '<button class="btn block big" data-act="rec-start" data-id="' + esc(it.id) + '" data-seconds="' + it.seconds + '" data-kind="' + (it.week0 ? 'week0' : 'ex') + '">● Ghi âm</button>') +
      (last ? '<div style="margin-top:12px"><div class="item-title">Bản ghi gần nhất</div><audio controls data-rec-key="' + esc(last.key) + '"></audio></div>' : '') +
      selfScoreHtml(it);
  }
  function selfScoreHtml(it) {
    const s = progress.selfScores[it.id] || {};
    const crit = it.criteria || ['Trôi chảy', 'Nhịp điệu & âm cuối', 'Tự nhiên'];
    return '<div style="margin-top:14px"><div class="item-title">Tự chấm (1–5)</div>' + crit.map(c => {
      const v = s[c] || 0;
      return '<div class="list-item" style="border:0;padding:6px 0"><span>' + esc(c) + '</span><span class="row tight">' + [1, 2, 3, 4, 5].map(n => '<button class="pill ' + (v === n ? 'on' : '') + '" style="min-width:40px;min-height:40px;border:0;font-size:1rem" data-act="self" data-id="' + esc(it.id) + '" data-crit="' + esc(c) + '" data-val="' + n + '">' + n + '</button>').join('') + '</span></div>';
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
    const t = todayKey();
    const due = dueCards(t);
    const nt = newCardsToday();
    const counts = [0, 0, 0, 0];
    Object.values(progress.cards).forEach(c => { counts[c.stage] = (counts[c.stage] || 0) + 1; });
    const sunday = dowOf(t) === 7;
    let html = '<h2>Ôn</h2>';
    html += '<div class="card hero"><div class="item-title">Thẻ đến hạn hôm nay</div><div style="font-family:var(--font-display);font-size:2.4rem;font-weight:700">' + due.length + '</div>' +
      '<p class="small" style="opacity:.9">Thẻ mới hôm nay: ' + nt.count + '/' + NEW_LIMIT + (due.length > 40 ? ' · Nhiều thẻ đến hạn: mình sẽ ưu tiên thẻ Khó trước.' : '') + '</p>' +
      (due.length ? '<a class="btn block big" href="#/review?session=1" style="background:var(--surface);color:var(--ink)">Bắt đầu ôn</a>' : '<button class="btn block" data-act="review-none" style="background:var(--surface);color:var(--ink)">Không có thẻ đến hạn · đánh dấu xong</button>') + '</div>';
    html += '<div class="card"><div class="item-title">Tổng quan thẻ</div><p class="small">Khó: ' + counts[0] + ' · Tạm ổn (3 ngày): ' + counts[1] + ' · Lần 3 (7 ngày): ' + counts[2] + ' · Đã thuộc (21 ngày): ' + counts[3] + '</p></div>';

    // Sổ câu tôi muốn nói
    html += '<div class="card"><h3>Sổ "Câu tôi muốn nói"</h3><p class="small muted">Ghi câu tiếng Việt bạn bị bí ngoài đời. Mình sẽ biến nó thành bài học tuần sau.</p>' +
      '<input type="text" id="want-vi" placeholder="Ví dụ: Chị ơi, bộ phận mình chốt báo cáo lúc mấy giờ?"><div class="row" style="margin-top:8px"><select id="want-tag"><option>Công việc</option><option>Con</option></select><button class="btn small" data-act="want-add">Thêm</button></div>' +
      (progress.wantSay.length ? progress.wantSay.map(x => '<div class="list-item"><div><span class="pill">' + esc(x.tag) + '</span> ' + esc(x.vi) + (x.done ? ' ✓' : '') + '</div><div class="row tight"><button class="btn ghost small" data-act="want-prompt" data-id="' + esc(x.id) + '">Tạo thẻ</button><button class="btn ghost small" data-act="want-done" data-id="' + esc(x.id) + '">' + (x.done ? 'Bỏ' : 'Xong') + '</button></div></div>').join('') : '<p class="small muted">Chưa có câu nào.</p>') + '</div>';

    // Sổ lỗi
    const errs = progress.errors.slice().sort((a, b) => b.count - a.count);
    html += '<div class="card"><h3>Sổ lỗi dịch cứng</h3>' + (sunday ? '<p class="hint">Hôm nay là Chủ nhật: ôn sổ lỗi 5 phút.</p>' : '<p class="small muted">Ôn vào Chủ nhật.</p>') +
      '<input type="text" id="err-text" placeholder="Mình hay sai kiểu này: ví dụ “I am agree” → “I agree”"><div class="row" style="margin-top:8px"><button class="btn small" data-act="err-add">Thêm lỗi</button></div>' +
      (errs.length ? errs.map(e => '<div class="list-item"><div>' + esc(e.text) + ' <span class="pill">×' + e.count + '</span></div><button class="btn ghost small" data-act="err-done" data-id="' + esc(e.id) + '">' + (e.reviewed ? 'Bỏ đánh dấu' : 'Đã nhớ') + '</button></div>') : '<p class="small muted">Chưa có lỗi nào.</p>') + '</div>';

    // Nhập điểm AI
    html += '<div class="card"><h3>Nhập điểm AI</h3><p class="small muted">Dán dòng SCORE mà AI trả về cuối bài chấm.</p>' +
      '<textarea id="ai-text" placeholder="SCORE|w1d2_trans|grammar:4|natural:3|vocab:4|pron:NA|errors:thiếu s;dịch từng chữ"></textarea>' +
      '<div class="row" style="margin-top:8px"><button class="btn small" data-act="ai-import">Nhập điểm</button></div></div>';
    return html;
  }
  function viewCardSession() {
    const rv = mem.review;
    if (!rv.queue.length) {
      const q = interleave(dueCards(todayKey()));
      rv.queue = q.map(c => c.id); rv.i = 0; rv.revealed = false;
    }
    if (rv.i >= rv.queue.length) {
      const t = todayKey();
      setDay(t, { review: true }); saveProgress();
      rv.queue = []; rv.i = 0;
      return '<div class="card green"><h2>Xong phần ôn 🎉</h2><p>Tốt lắm. Phần ôn hôm nay đã xong, streak được tính khi bạn có thêm một lần nói.</p><a class="btn block" href="#/today">Về Hôm nay</a></div>';
    }
    const c = progress.cards[rv.queue[rv.i]];
    if (!c) { rv.i++; return viewCardSession(); }
    const left = rv.queue.length - rv.i;
    let html = '<a href="#/review" class="small">← Ôn</a><div class="item-title" style="margin-top:6px">Còn ' + left + ' thẻ</div><div class="card">';
    html += '<div class="item-title">' + (c.kind === 'dict' ? 'Nghe rồi nói' : 'Tiếng Việt → nói tiếng Anh') + '</div><div class="vi-prompt">' + esc(c.prompt) + '</div>';
    if (c.hint) html += '<p class="small muted">Chunk: ' + esc(c.hint) + '</p>';
    html += '<p class="small">Nói to trước, rồi lật.</p>';
    if (!rv.revealed) html += '<button class="btn block" data-act="card-show">Lật đáp án</button>';
    else {
      html += '<div class="card green"><div class="answer">' + esc(c.answer) + '</div><button class="btn ghost small" data-act="speak" data-text="' + esc(c.answer) + '" style="margin-top:6px">🔊 Nghe</button></div>';
      html += '<p class="small muted">Tự chọn mức nhớ:</p><div class="row"><button class="btn ghost" data-act="card-rate" data-r="hard">Khó</button><button class="btn ghost" data-act="card-rate" data-r="ok">Tạm ổn</button><button class="btn green" data-act="card-rate" data-r="known">Đã thuộc</button></div>';
    }
    return html + '</div>';
  }

  // ---------- Với con ----------
  function viewKid() {
    const k = (LESSONS && LESSONS.kidKit) || {};
    const t = todayKey();
    const cnt = progress.kidSpoken[t] || 0;
    let html = '<h2>Nói với con</h2><div class="card green"><p>Hôm nay đã nói với con: <strong>' + cnt + '</strong> lần</p><button class="btn block green" data-act="kid-spoken" data-id="kid-counter">+1 Đã nói với con</button></div>';
    html += '<div class="card"><h3>15 khung câu</h3><div>' + (k.frames || []).map(f => '<button class="pill" style="border:0;min-height:40px;font-size:1rem;margin:4px" data-act="speak" data-text="' + esc(f.en.replace(/___/g, 'something')) + '">' + esc(f.en) + '</button>').join('') + '</div></div>';
    const slots = [['morning', 'Thức dậy · đánh răng · ăn sáng'], ['day', 'Ra khỏi nhà · chơi'], ['evening', 'Dọn dẹp · tắm · ăn tối'], ['bedtime', 'Đi ngủ · dỗ khi bé khóc']];
    for (const [key, label] of slots) {
      const arr = (k.phrasesBySlot || {})[key] || [];
      html += '<div class="card"><h3>' + esc(label) + '</h3>' + arr.map(s => '<div class="list-item"><div><div class="kid-sentence">' + esc(s.en) + '</div><div class="kid-vi small">' + esc(s.vi) + ' · bé đáp: ' + esc(s.reply) + '</div></div><button class="btn ghost small" data-act="speak" data-text="' + esc(s.en) + '">🔊</button></div>').join('') + '</div>';
    }
    html += '<div class="card"><h3>Từ cốt lõi</h3>' + groupWords(k.coreWords || []) + '</div>';
    html += '<div class="card"><h3>Trò chơi không màn hình</h3>' + (k.games || []).map(g => '<div class="list-item" style="display:block"><strong>' + esc(g.name) + '</strong><p class="small muted">' + esc(g.rules) + '</p>' + (g.sentences || []).map(s => '<button class="pill" style="border:0;min-height:40px;font-size:1rem;margin:4px" data-act="speak" data-text="' + esc(s) + '">' + esc(s) + '</button>').join('') + '</div>').join('') + '</div>';
    html += '<div class="card"><h3>Kiểm tra câu với con</h3><p class="small muted">Câu bạn định nói, để AI xem có tự nhiên không.</p><input type="text" id="kid-sent" placeholder="Ví dụ: Time to sleep now, son."><div class="row" style="margin-top:8px"><button class="btn ghost small" data-act="prompt-kid">Tạo prompt kiểm tra</button></div></div>';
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
    const weeks = weeksAll();
    const seq = contentSeq();
    let html = '<h2>Tiến bộ</h2>';
    html += '<div class="card"><div class="row"><div><div class="item-title">Streak</div><div style="font-family:var(--font-display);font-size:2.2rem;font-weight:700">' + st.streak + '</div></div><div class="small muted">' + (st.freezeLeft ? '1 lần đóng băng còn dùng được tuần này' : 'Đã dùng đóng băng tuần này') + '</div></div></div>';

    // Hành trình 24 tuần
    const cur = currentWeekLabel();
    html += '<div class="card"><h3>Hành trình 24 tuần</h3><div class="journey">' + Array.from({ length: 24 }, (_, i) => {
      const n = i + 1; const w = getWeek(n);
      const passed = w && weekDone(w);
      const now = n === cur;
      return '<a class="stop ' + (passed ? 'passed' : '') + ' ' + (now ? 'now' : '') + '" href="#/learn?week=' + n + '" style="text-decoration:none;color:inherit"><b>' + n + '</b>' + (w ? '' : '·') + '</a>';
    }).join('') + '</div><p class="small muted">Chặng đã qua được tô cam. Chặng hiện tại có viền xanh.</p></div>';

    // Dictation theo tuần
    const byWeek = {};
    progress.dict.forEach(x => { (byWeek[x.week] = byWeek[x.week] || []).push(x.pct); });
    const weekKeys = Object.keys(byWeek).map(Number).sort((a, b) => a - b);
    html += '<div class="card"><h3>Dictation đúng (% trung bình)</h3>';
    if (!weekKeys.length) html += '<p class="small muted">Chưa có dữ liệu. Làm bài nghe để thấy biểu đồ này.</p>';
    else html += '<div class="bars" style="padding-bottom:26px">' + weekKeys.map(w => { const avg = Math.round(byWeek[w].reduce((a, b) => a + b, 0) / byWeek[w].length); return '<div class="bar" style="height:' + Math.max(4, avg) + '%"><em>' + avg + '%</em><span>' + (w === 0 ? 'T0' : 'T' + w) + '</span></div>'; }).join('') + '</div>';
    html += '</div>';

    // Điểm AI
    const sc = progress.scores;
    const avg = k => { const vals = sc.map(s => s[k]).filter(v => v != null); return vals.length ? (vals.reduce((a, b) => a + b, 0) / vals.length) : null; };
    const dims = [['grammar', 'Ngữ pháp'], ['natural', 'Tự nhiên'], ['vocab', 'Từ vựng'], ['pron', 'Phát âm']];
    html += '<div class="card"><h3>Điểm AI chấm (1–5)</h3>';
    if (!sc.length) html += '<p class="small muted">Chưa có điểm. Dán dòng SCORE ở mục Ôn để thấy điểm.</p>';
    else html += '<div class="bars-3">' + dims.map(([k, l]) => { const a = avg(k); return '<div class="bar3"><span>' + l + '</span><div class="track"><div class="fill" style="width:' + (a ? a / 5 * 100 : 0) + '%"></div></div><span>' + (a ? a.toFixed(1) : '–') + '</span></div>'; }).join('') + '</div>';
    html += '</div>';

    // Bản ghi âm
    html += '<div class="card"><h3>Nhật ký giọng nói</h3>';
    const recs = progress.recs.slice().reverse();
    if (!recs.length) html += '<p class="small muted">Chưa có bản ghi nào. Giọng Tuần 0 sẽ là mốc để so sánh.</p>';
    else {
      html += '<button class="btn ghost small block" data-act="compare" style="margin-bottom:8px">So với Tuần 0: phát 2 bản</button>';
      html += recs.slice(0, 20).map(r => '<div class="list-item" style="display:block"><div class="small muted">' + esc(r.date) + ' · ' + esc(r.kind === 'week0' ? 'Tuần 0' : 'Bài ' + (findItem(r.itemId) ? TYPE_LABEL[findItem(r.itemId).item.type] : '')) + ' · ' + r.seconds + 's</div><audio controls data-rec-key="' + esc(r.key) + '"></audio></div>').join('');
    }
    html += '</div>';

    // Lỗi hay gặp
    const errs = progress.errors.filter(e => !e.reviewed).sort((a, b) => b.count - a.count).slice(0, 5);
    html += '<div class="card"><h3>Lỗi đang còn</h3>' + (errs.length ? errs.map(e => '<div class="list-item"><span>' + esc(e.text) + '</span><span class="pill">×' + e.count + '</span></div>').join('') : '<p class="small muted">Chưa có lỗi nào được ghi nhận.</p>') + '</div>';

    // Thư tuần
    const wk = getWeek(cur);
    html += '<div class="card green"><div class="item-title">Thư tuần từ Claude</div><p>' + esc((wk && wk.weeklyLetter) || 'Chưa có thư tuần. Sau khi bạn xuất báo cáo tuần và Claude trả lời, nội dung sẽ hiện ở đây.') + '</p></div>';

    // Báo cáo tuần
    html += '<div class="card"><h3>Báo cáo tuần</h3><p class="small muted">Xuất tóm tắt để dán sang app Claude: tiến bộ, lỗi, câu muốn nói và điểm.</p>' +
      '<button class="btn block" data-act="report-make">Tạo báo cáo tuần</button>' +
      '<div id="report-out"></div></div>';
    if (seq.length === 0 && !weeks.length) html += '';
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
    return '<a href="#/today" class="small">← Hôm nay</a><h2>Cài đặt</h2>' +
      '<div class="card"><h3>Lịch</h3><label class="small">Ngày bắt đầu (thứ Hai)</label><input type="date" id="s-start" value="' + esc(settings.startDate) + '"></div>' +
      '<div class="card"><h3>Giọng đọc</h3><label class="small">Ngôn ngữ</label><select id="s-lang"><option value="en-US"' + (settings.voiceLang === 'en-US' ? ' selected' : '') + '>English (US)</option><option value="en-GB"' + (settings.voiceLang === 'en-GB' ? ' selected' : '') + '>English (UK)</option></select>' +
      '<label class="small" style="display:block;margin-top:8px">Giọng</label><select id="s-voice"><option value="">Tự động</option>' + vs.map(v => '<option value="' + esc(v.name) + '"' + (settings.voiceName === v.name ? ' selected' : '') + '>' + esc(v.name + ' (' + v.lang + ')') + '</option>').join('') + '</select>' +
      '<p class="small muted">Muốn giọng tự nhiên hơn: vào Cài đặt iPhone → Trợ năng → Nội dung nói → Giọng nói → tải giọng Enhanced/Premium (tiếng Anh).</p>' +
      '<label class="small">Tốc độ bình thường: <span id="s-rate-v">' + settings.rate + '</span></label><input type="range" id="s-rate" min="0.5" max="1.1" step="0.05" value="' + settings.rate + '" oninput="document.getElementById(\'s-rate-v\').textContent=this.value">' +
      '<label class="small">Tốc độ chậm: <span id="s-slow-v">' + settings.slowRate + '</span></label><input type="range" id="s-slow" min="0.4" max="0.9" step="0.05" value="' + settings.slowRate + '" oninput="document.getElementById(\'s-slow-v\').textContent=this.value">' +
      '<div class="row" style="margin-top:10px"><button class="btn" data-act="speak" data-text="Good morning. Nice to meet you.">Thử giọng</button></div></div>' +
      '<div class="card"><h3>Giao diện</h3><div class="row"><button class="btn ghost small" data-act="theme" data-v="auto">Tự động</button><button class="btn ghost small" data-act="theme" data-v="light">Sáng</button><button class="btn ghost small" data-act="theme" data-v="dark">Tối</button></div>' +
      '<label class="small" style="display:block;margin-top:8px"><input type="checkbox" id="s-sound" ' + (settings.sound ? 'checked' : '') + '> Âm thanh phản hồi nhẹ</label></div>' +
      '<div class="card"><button class="btn block" data-act="settings-save">Lưu cài đặt</button></div>' +
      '<div class="card"><h3>Nội dung bài học</h3><p class="small muted">Nhập lessons.json mới do Claude soạn. App kiểm tra schema trước khi ghi đè và giữ bản cũ để khôi phục.</p>' +
      '<input type="file" accept=".json,application/json" id="import-lessons" data-change="import-lessons">' +
      (store.get('lessonsPrev', null) ? '<button class="btn ghost small block" style="margin-top:8px" data-act="lessons-restore">Khôi phục bản trước</button>' : '') + '</div>' +
      '<div class="card"><h3>Sao lưu</h3><p class="small muted">File sao lưu gồm tiến độ, thẻ, sổ lỗi, điểm. Không gồm file ghi âm.</p>' +
      '<div class="row"><button class="btn ghost small" data-act="backup-export">Xuất sao lưu</button></div>' +
      '<input type="file" accept=".json,application/json" data-change="import-backup" style="margin-top:10px"></div>' +
      '<div class="card"><h3>Đặt lại</h3><button class="btn ghost small" data-act="reset" style="color:var(--bad)">Xoá toàn bộ tiến độ trên máy này</button></div>';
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
        progress.errors.push({ id: uid('e'), text, count: 1, reviewed: false, source: 'tay', date: todayKey() }); saveProgress(); return render();
      }
      case 'err-done': { const e = progress.errors.find(v => v.id === id); if (e) e.reviewed = !e.reviewed; saveProgress(); return render(); }
      case 'ai-import': {
        const txt = (document.getElementById('ai-text') || {}).value || '';
        const r = parseScoreLine(txt);
        if (!r.ok) return toast(r.msg);
        progress.scores.push(r.row);
        r.row.errors.forEach(er => {
          const ex = progress.errors.find(v => v.text.toLowerCase() === er.toLowerCase());
          if (ex) { ex.count++; ex.reviewed = false; } else progress.errors.push({ id: uid('e'), text: er, count: 1, reviewed: false, source: 'AI', date: todayKey() });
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
  window.addEventListener('hashchange', () => { mem.review.queue = []; mem.review.i = 0; render(); });
  document.getElementById('btn-settings').addEventListener('click', () => { location.hash = '#/settings'; });

  // ---------- Khởi động ----------
  function boot() {
    loadProgress();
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
