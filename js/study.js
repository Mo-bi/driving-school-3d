/* global DS3D */
(function () {
  'use strict';
  const DS3D = window.DS3D = window.DS3D || {};

  const PROFILE_KEY = 'ds3d.profiles.v2';
  const NAME_KEY = 'ds3d.name.v2';
  const RECENT_KEY = 'ds3d.asked.v1';
  const PER_CORRECT = 10;
  const RECENT_MAX = 36;

  // Offline fallback bank, used when the DeepSeek proxy is unavailable.
  const LOCAL = {
    1: [
      { q: '机动车驾驶人初次申领驾驶证后的实习期是多长时间？', options: ['6个月', '12个月', '18个月', '24个月'], answer: 1, explain: '机动车驾驶人初次申领驾驶证后的12个月为实习期。' },
      { q: '驾驶机动车在道路上违反道路交通安全法的行为，属于什么行为？', options: ['违章行为', '违法行为', '过失行为', '违规行为'], answer: 1, explain: '违反道路交通安全法属于违法行为，应依法承担相应责任。' },
      { q: '机动车在高速公路上行驶，最低时速不得低于多少公里？', options: ['40公里', '50公里', '60公里', '70公里'], answer: 2, explain: '高速公路最低车速为每小时60公里，但遇恶劣天气等特殊情况应降低车速。' },
      { q: '红色圆形标志中加白色数字，表示什么？', options: ['最低限速', '最高限速', '建议车速', '解除限速'], answer: 1, explain: '红圈白底黑字的数字标志表示该路段最高限速。' },
      { q: '驾驶机动车上路行驶，驾驶人及乘坐人员应当如何做？', options: ['驾驶人系安全带即可', '高速上才需要系', '按规定使用安全带', '后排不用系'], answer: 2, explain: '驾驶人和乘坐人员都应按规定使用安全带。' },
      { q: '驾驶证有效期满前多长时间内可以申请换证？', options: ['30日', '60日', '90日', '180日'], answer: 2, explain: '应当在有效期满前90日内向车辆管理所申请换证。' },
      { q: '路口黄灯持续闪烁时，机动车应如何通行？', options: ['加速通过', '停车等待', '减速慢行，注意观察', '鸣喇叭通过'], answer: 2, explain: '黄灯闪烁表示警示，应减速慢行，确认安全后通过。' },
      { q: '夜间会车时，应在距对向来车多少米以外改用近光灯？', options: ['50米', '100米', '150米', '200米'], answer: 2, explain: '夜间会车应在距对向来车150米以外改用近光灯。' },
      { q: '机动车在公共汽车站多少米以内不得停车？', options: ['10米', '20米', '30米', '50米'], answer: 2, explain: '公共汽车站、急救站、加油站、消防栓30米以内不得停车。' },
      { q: '在高速公路上车辆发生故障，应在车后多少米处设置警告标志？', options: ['50米', '100米', '150米', '200米'], answer: 2, explain: '高速公路上应在故障车来车方向150米以外设置警告标志，人员撤到护栏外。' },
      { q: '行经人行横道，遇行人正在通过时，应当怎样做？', options: ['鸣喇叭催促', '从行人身后绕行', '停车让行', '减速通过'], answer: 2, explain: '机动车行经人行横道遇行人正在通过时，应当停车让行。' },
      { q: '饮酒后驾驶机动车的，一次记多少分？', options: ['3分', '6分', '9分', '12分'], answer: 3, explain: '饮酒后驾驶机动车一次记12分，并依法暂扣驾驶证。' },
      { q: '没有划分机动车道、非机动车道和人行道的道路，机动车应如何通行？', options: ['随意通行', '在道路中间通行，行人、非机动车靠边', '靠左侧通行', '只准在夜间通行'], answer: 1, explain: '没有划分车道的道路，机动车在道路中间通行，行人和非机动车靠边通行。' },
      { q: '机动车驾驶证丢失后，驾驶人应如何处理？', options: ['继续驾驶', '补办后再驾驶', '借他人驾驶证', '只带身份证'], answer: 1, explain: '驾驶证丢失应向车辆管理所申请补发，补办后才能驾驶机动车。' },
      { q: '雾天行车应开启哪些灯光？', options: ['远光灯', '雾灯和危险报警闪光灯', '只开示廓灯', '关闭所有灯光'], answer: 1, explain: '雾天应开启雾灯、示廓灯和危险报警闪光灯，并降低车速。' }
    ],
    4: [
      { q: '雨天在高速公路行驶，最安全的做法是什么？', options: ['保持原速', '降低车速并增大跟车距离', '频繁变道', '紧跟前车'], answer: 1, explain: '雨天路面湿滑、制动距离变长，应降低车速并加大跟车距离。' },
      { q: '高速行驶中突然爆胎，驾驶人应怎样处置？', options: ['立即急刹车', '握稳方向盘，缓抬加速踏板，缓慢减速', '猛打方向靠边', '迅速拉手刹'], answer: 1, explain: '爆胎时应握稳方向盘，缓慢减速，避免急刹和猛打方向。' },
      { q: '长下坡路段行驶，正确的做法是什么？', options: ['空挡滑行', '熄火滑行', '利用发动机制动，配合行车制动', '一直踩住刹车'], answer: 2, explain: '长下坡应利用发动机制动控制车速，避免长时间踩刹车导致制动失效。' },
      { q: '夜间通过没有交通信号灯控制的路口，应如何使用灯光？', options: ['一直用远光灯', '交替使用远近光灯示意', '关闭灯光', '只开危险报警闪光灯'], answer: 1, explain: '夜间通过无信号灯路口应交替使用远近光灯示意，并减速观察。' },
      { q: '遇到骨折伤员，现场急救应首先做什么？', options: ['立即背起送医', '对骨折部位进行固定', '用力揉搓伤处', '让伤员走动'], answer: 1, explain: '骨折伤员应先固定骨折部位再搬运，避免二次损伤。' },
      { q: '车辆起火时，驾驶人应首先怎样做？', options: ['继续行驶到修理厂', '立即停车熄火，组织人员撤离并用灭火器灭火', '打开油箱盖检查', '原地等待'], answer: 1, explain: '车辆起火应立即停车熄火、疏散人员，在确保安全的前提下用灭火器扑救并报警。' },
      { q: '车辆不慎落水，正确的逃生方法是什么？', options: ['等车完全沉底再开门', '迅速解开安全带，尝试开窗或破窗逃生', '在车内打电话等待', '打开后备箱盖'], answer: 1, explain: '落水后应迅速解开安全带，趁车门还能打开时逃生，或破窗逃生。' },
      { q: '遇校车在同方向只有一条机动车道的道路上停靠时，应怎样做？', options: ['从校车左侧超越', '鸣喇叭催促', '停车等待，不得超越', '从右侧快速通过'], answer: 2, explain: '校车停靠上下学生时，同方向只有一条车道的应停车等待，不得超越。' },
      { q: '高速公路能见度小于50米时，应怎样做？', options: ['车速不超过20km/h，尽快驶离高速公路', '保持60km/h行驶', '开远光灯继续行驶', '在行车道停车'], answer: 0, explain: '能见度小于50米时，车速不得超过20km/h，并尽快从最近出口驶离高速公路。' },
      { q: '高速公路能见度小于100米时，车速和车距应如何控制？', options: ['车速不超过40km/h，车距50米以上', '车速不超过60km/h，车距30米', '车速不超过80km/h，车距50米', '正常行驶即可'], answer: 0, explain: '能见度小于100米时，车速不得超过40km/h，与同车道前车保持50米以上距离。' },
      { q: '驾驶机动车涉水行驶，正确的做法是什么？', options: ['高速冲过', '低速匀速通过，中途不停车不换挡', '中途停车观察', '反复踩刹车'], answer: 1, explain: '涉水应低速匀速通过，避免中途停车、换挡或急打方向。' },
      { q: '车辆后轮发生侧滑时，应向哪个方向修正方向？', options: ['向侧滑相反方向', '向侧滑同一方向', '保持方向不动', '立即急刹车'], answer: 1, explain: '后轮侧滑时，方向盘应向后轮侧滑的方向修正，避免急刹车。' },
      { q: '感到疲劳困倦时，驾驶人应当怎样做？', options: ['喝浓茶继续驾驶', '开窗吹风坚持行驶', '选择安全地点停车休息', '加速赶路'], answer: 2, explain: '疲劳时应选择安全地点停车休息，切勿勉强驾驶。' },
      { q: '超车时应当从前车的哪一侧超越？', options: ['右侧', '左侧', '任意一侧', '应急车道'], answer: 1, explain: '超车应从前车左侧超越，并在确认安全后驶回原车道。' },
      { q: '发生交通事故后，现场处置的正确顺序是什么？', options: ['先拍照发朋友圈', '先撤离再报警', '设置警告标志、抢救伤员、报警', '先与对方争执'], answer: 2, explain: '应先设置警告标志防止二次事故，抢救伤员并报警，配合交警处理。' }
    ]
  };

  function readProfiles() {
    try {
      const raw = localStorage.getItem(PROFILE_KEY);
      const obj = raw ? JSON.parse(raw) : {};
      return obj && typeof obj === 'object' ? obj : {};
    } catch (err) {
      return {};
    }
  }

  const profiles = readProfiles();
  let currentName = '';
  try {
    currentName = (localStorage.getItem(NAME_KEY) || '').trim().slice(0, 12);
  } catch (err) {}

  const $ = function (id) { return document.getElementById(id); };
  const nameInput = $('player-name');
  const chip = $('player-chip');
  const overlay = $('study');
  const pointsEl = $('study-points');
  const nameEl = $('study-name');
  const tabs = { 1: $('study-sub1'), 4: $('study-sub4') };
  const sourceEl = $('study-source');
  const loadingEl = $('study-loading');
  const bodyEl = $('study-body');
  const progressEl = $('study-progress');
  const questionEl = $('study-question');
  const optionsEl = $('study-options');
  const feedbackEl = $('study-feedback');
  const nextBtn = $('study-next');
  const doneEl = $('study-done');
  const doneTitle = $('study-done-title');
  const doneText = $('study-done-text');
  const againBtn = $('study-again');
  const boardEl = $('study-board');
  const boardList = $('study-board-list');

  let open = false;
  let subject = 1;
  let questions = null;
  let idx = 0;
  let answered = false;
  let sessionCorrect = 0;
  let loadingToken = 0;

  function saveProfiles() {
    try { localStorage.setItem(PROFILE_KEY, JSON.stringify(profiles)); } catch (err) {}
  }

  function saveName() {
    try {
      if (currentName) localStorage.setItem(NAME_KEY, currentName);
      else localStorage.removeItem(NAME_KEY);
    } catch (err) {}
  }

  function profile(name) {
    const key = name || currentName || '学员';
    if (!profiles[key]) profiles[key] = { points: 0, correct: 0, wrong: 0 };
    return profiles[key];
  }

  function leaderboard(limit) {
    return Object.keys(profiles)
      .map(function (n) { return { name: n, points: profile(n).points }; })
      .filter(function (r) { return r.points > 0; })
      .sort(function (a, b) { return b.points - a.points; })
      .slice(0, limit || 5);
  }

  function refreshChrome() {
    const p = profile(currentName || '学员');
    if (chip) {
      if (currentName) {
        chip.hidden = false;
        chip.textContent = currentName + ' · ' + p.points + ' 积分';
      } else {
        chip.hidden = true;
      }
    }
    if (pointsEl) pointsEl.textContent = String(p.points);
    if (nameEl) nameEl.textContent = (currentName || '学员') + ' · 学习小屋';
    if (nameInput && nameInput.value !== currentName) nameInput.value = currentName;
    // leaderboard
    if (boardList) {
      const rows = leaderboard(3);
      boardList.textContent = '';
      rows.forEach(function (row) {
        const li = document.createElement('li');
        li.textContent = row.name + '  ' + row.points + ' 分';
        boardList.appendChild(li);
      });
      if (boardEl) boardEl.hidden = rows.length === 0;
    }
    if (DS3D.study && typeof DS3D.study.onBoard === 'function') {
      try { DS3D.study.onBoard(leaderboard(5)); } catch (err) {}
    }
  }

  function setName(raw) {
    const name = String(raw || '').trim().replace(/\s+/g, ' ').slice(0, 12);
    if (name === currentName) return;
    currentName = name;
    if (name) profile(name);
    saveName();
    refreshChrome();
  }

  function ensureName() {
    if (!currentName) setName('学员');
    else refreshChrome();
  }

  function addPoint() {
    const p = profile(currentName);
    p.points += PER_CORRECT;
    p.correct += 1;
    saveProfiles();
    refreshChrome();
  }

  function addWrong() {
    const p = profile(currentName);
    p.wrong += 1;
    saveProfiles();
  }

  function shuffle(list) {
    const a = list.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function normQuestion(text) {
    return String(text || '').replace(/[\s，。、；：！？·,.!?;:"“”‘’（）()《》【】\[\]\-—]/g, '');
  }

  function readRecent() {
    try {
      const raw = localStorage.getItem(RECENT_KEY);
      const data = raw ? JSON.parse(raw) : null;
      return data && typeof data === 'object' ? data : {};
    } catch (err) {
      return {};
    }
  }

  const recent = readRecent();

  function recentFor(subjectKey) {
    const list = recent[subjectKey];
    return Array.isArray(list) ? list.slice() : [];
  }

  function saveRecent() {
    try { localStorage.setItem(RECENT_KEY, JSON.stringify(recent)); } catch (err) {}
  }

  function markRecent(subjectKey, list) {
    const prev = recentFor(subjectKey);
    const seen = new Set(prev);
    list.forEach(function (q) {
      const key = normQuestion(q.q);
      if (!key || seen.has(key)) return;
      seen.add(key);
      prev.push(key);
    });
    recent[subjectKey] = prev.slice(-RECENT_MAX);
    saveRecent();
  }

  function notRecent(subjectKey, list) {
    const skip = new Set(recentFor(subjectKey));
    return list.filter(function (q) { return !skip.has(normQuestion(q.q)); });
  }

  function localBatch(subjectKey, count) {
    let pool = notRecent(subjectKey, LOCAL[subjectKey]);
    if (pool.length < count) {
      // Every local question has come up recently: start a fresh cycle.
      recent[subjectKey] = [];
      saveRecent();
      pool = LOCAL[subjectKey].slice();
    }
    return shuffle(pool).slice(0, count).map(function (q) {
      return { q: q.q, options: q.options, answer: q.answer, explain: q.explain };
    });
  }

  function fetchBatch(subjectKey, count) {
    return new Promise(function (resolve, reject) {
      if (!window.fetch) { reject(new Error('no fetch')); return; }
      const ctrl = window.AbortController ? new AbortController() : null;
      const timer = ctrl ? setTimeout(function () { ctrl.abort(); }, 22000) : 0;
      fetch('api/quiz', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ subject: subjectKey, count: count, exclude: recentFor(subjectKey) }),
        signal: ctrl ? ctrl.signal : undefined
      }).then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      }).then(function (data) {
        clearTimeout(timer);
        if (!data || !data.ok || !Array.isArray(data.questions) || data.questions.length < 3) {
          throw new Error((data && data.error) || 'bad payload');
        }
        resolve({ questions: data.questions.slice(0, count), source: data.source || 'deepseek' });
      }).catch(function (err) {
        clearTimeout(timer);
        reject(err);
      });
    });
  }

  function setSource(text, local) {
    if (!sourceEl) return;
    sourceEl.textContent = text;
    sourceEl.className = local ? 'local' : '';
  }

  function showLoading(on) {
    if (loadingEl) loadingEl.hidden = !on;
  }

  function renderQuestion() {
    const q = questions[idx];
    if (!q) return;
    answered = false;
    if (bodyEl) bodyEl.hidden = false;
    if (doneEl) doneEl.hidden = true;
    if (progressEl) {
      progressEl.textContent = '第 ' + (idx + 1) + ' / ' + questions.length + ' 题 · ' +
        (subject === 1 ? '科目一' : '科目四') + ' · 答对 +' + PER_CORRECT + ' 分';
    }
    if (questionEl) questionEl.textContent = q.q;
    if (feedbackEl) {
      feedbackEl.hidden = true;
      feedbackEl.className = 'study-feedback';
      feedbackEl.textContent = '';
    }
    if (nextBtn) {
      nextBtn.hidden = true;
      nextBtn.textContent = idx === questions.length - 1 ? '查看本组结果' : '下一题';
    }
    if (!optionsEl) return;
    optionsEl.textContent = '';
    const letters = ['A', 'B', 'C', 'D'];
    q.options.forEach(function (text, i) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'study-option';
      const k = document.createElement('span');
      k.className = 'opt-key';
      k.textContent = letters[i];
      const t = document.createElement('span');
      t.className = 'opt-text';
      t.textContent = text;
      btn.appendChild(k);
      btn.appendChild(t);
      btn.addEventListener('click', function () { answerWith(i); });
      optionsEl.appendChild(btn);
    });
  }

  function answerWith(pick) {
    if (answered || !questions || !questions[idx]) return;
    answered = true;
    const q = questions[idx];
    const buttons = optionsEl ? optionsEl.querySelectorAll('.study-option') : [];
    for (let i = 0; i < buttons.length; i++) {
      buttons[i].classList.add('locked');
      if (i === q.answer) buttons[i].classList.add('correct');
      if (i === pick && pick !== q.answer) buttons[i].classList.add('wrong');
    }
    const good = pick === q.answer;
    if (good) {
      sessionCorrect += 1;
      addPoint();
    } else {
      addWrong();
    }
    if (feedbackEl) {
      feedbackEl.hidden = false;
      feedbackEl.className = 'study-feedback ' + (good ? 'good' : 'bad');
      const letters = ['A', 'B', 'C', 'D'];
      feedbackEl.textContent = (good ? '答对了！+' + PER_CORRECT + ' 积分' : '答错了，正确答案是 ' + letters[q.answer]) +
        (q.explain ? '。' + q.explain : '');
    }
    if (nextBtn) nextBtn.hidden = false;
  }

  function showDone() {
    if (bodyEl) bodyEl.hidden = true;
    if (doneEl) doneEl.hidden = false;
    if (doneTitle) {
      doneTitle.textContent = '本组完成：答对 ' + sessionCorrect + ' / ' + questions.length;
    }
    if (doneText) {
      doneText.textContent = '本组获得 ' + (sessionCorrect * PER_CORRECT) + ' 积分，累计 ' +
        profile(currentName).points + ' 分。';
    }
    refreshChrome();
  }

  function loadBatch() {
    const token = ++loadingToken;
    questions = null;
    idx = 0;
    sessionCorrect = 0;
    answered = false;
    if (bodyEl) bodyEl.hidden = true;
    if (doneEl) doneEl.hidden = true;
    if (feedbackEl) feedbackEl.hidden = true;
    showLoading(true);
    setSource('正在出题…', false);
    if (loadingEl) loadingEl.textContent = '正在生成题目…（DeepSeek）';
    fetchBatch(subject, 5).then(function (res) {
      if (token !== loadingToken) return;
      let list = notRecent(subject, res.questions);
      const seen = new Set();
      list = list.filter(function (q) {
        const key = normQuestion(q.q);
        if (!key || seen.has(key)) return false;
        seen.add(key);
        return true;
      });
      if (list.length < 3) {
        // Server cache was fully exhausted for this subject: start over.
        recent[subject] = [];
        saveRecent();
        list = res.questions;
      }
      questions = list.slice(0, 5);
      markRecent(subject, questions);
      setSource(res.source === 'deepseek' ? 'DeepSeek 出题' : 'AI 题库', false);
      showLoading(false);
      renderQuestion();
    }).catch(function () {
      if (token !== loadingToken) return;
      questions = localBatch(subject, 5);
      markRecent(subject, questions);
      setSource('本地题库（AI 暂不可用）', true);
      showLoading(false);
      renderQuestion();
    });
  }

  function setSubject(next) {
    if (subject === next && open) return;
    subject = next;
    if (tabs[1]) tabs[1].classList.toggle('on', subject === 1);
    if (tabs[4]) tabs[4].classList.toggle('on', subject === 4);
    if (open) loadBatch();
  }

  function openStudy(subjectArg) {
    if (!overlay) return;
    open = true;
    ensureName();
    overlay.hidden = false;
    if (subjectArg === 4 || subjectArg === 1) subject = subjectArg;
    if (tabs[1]) tabs[1].classList.toggle('on', subject === 1);
    if (tabs[4]) tabs[4].classList.toggle('on', subject === 4);
    refreshChrome();
    loadBatch();
    document.body.classList.add('studying');
  }

  function closeStudy() {
    if (!open) return;
    open = false;
    loadingToken++;
    if (overlay) overlay.hidden = true;
    document.body.classList.remove('studying');
    if (typeof DS3D.study.onClose === 'function') DS3D.study.onClose();
  }

  // ---------------- DOM wiring ----------------
  if (nameInput) {
    if (currentName) nameInput.value = currentName;
    nameInput.addEventListener('input', function () { setName(nameInput.value); });
    nameInput.addEventListener('blur', function () {
      setName(nameInput.value);
      if (!currentName) setName('学员');
    });
    nameInput.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        nameInput.blur();
      }
    });
  }
  if (tabs[1]) tabs[1].addEventListener('click', function () { setSubject(1); });
  if (tabs[4]) tabs[4].addEventListener('click', function () { setSubject(4); });
  if (nextBtn) {
    nextBtn.addEventListener('click', function () {
      if (!questions) return;
      if (idx >= questions.length - 1) {
        showDone();
        return;
      }
      idx++;
      renderQuestion();
    });
  }
  if (againBtn) {
    againBtn.addEventListener('click', function () {
      if (doneEl) doneEl.hidden = true;
      loadBatch();
    });
  }
  const closeBtn = $('study-close');
  if (closeBtn) closeBtn.addEventListener('click', closeStudy);

  window.addEventListener('keydown', function (e) {
    if (!open) return;
    if (e.key === 'Escape') {
      closeStudy();
      e.preventDefault();
      e.stopImmediatePropagation();
      return;
    }
    if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    if (bodyEl && !bodyEl.hidden && !answered && /^[1-4]$/.test(e.key)) {
      answerWith(Number(e.key) - 1);
      e.preventDefault();
      e.stopImmediatePropagation();
    } else if (e.key === 'Enter' && nextBtn && !nextBtn.hidden) {
      nextBtn.click();
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  }, true);

  refreshChrome();

  DS3D.study = {
    open: openStudy,
    close: closeStudy,
    isOpen: function () { return open; },
    ensureName: ensureName,
    getName: function () { return currentName || '学员'; },
    getPoints: function () { return profile(currentName).points; },
    getLeaderboard: leaderboard,
    onBoard: null,
    onClose: null
  };
})();
