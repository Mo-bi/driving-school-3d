/* 刷题擂台 — LAN quiz arena client. Server-authoritative: poll state, POST answers. */
(function () {
  'use strict';

  var NAME_KEY = 'ds3d.name.v2';
  var PID_KEY = 'ds3d.arena.pid';
  var SOUND_KEY = 'ds3d.arena.sound';
  var POLL_MS = 450;
  var HIDDEN_POLL_MS = 1500;
  var REVEAL_SECONDS = 5;

  function $(id) { return document.getElementById(id); }

  var state = null;
  var pid = '';
  var offsetMs = 0;           // server clock - local clock
  var lastStateAt = 0;        // newest server timestamp applied
  var view = '';
  var pollTimer = 0;
  var polling = false;
  var netFails = 0;
  var qKey = '';
  var myPick = null;          // option index this client chose for the current question
  var confirmedWrong = false;
  var submitting = false;
  var actionSeq = 0;

  var soundOn = true;
  var audioCtx = null;
  var soundRoundKey = '';     // question whose correct/wrong cue already played
  var soundMatchNo = -1;      // match whose final cue already played

  try { pid = sessionStorage.getItem(PID_KEY) || ''; } catch (e) { pid = ''; }
  try { soundOn = localStorage.getItem(SOUND_KEY) !== '0'; } catch (e) { soundOn = true; }

  /* ---------------- sound (synthesised, no audio files) ---------------- */

  function ensureAudio() {
    if (!soundOn) return null;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!audioCtx) {
      try { audioCtx = new AC(); } catch (e) { return null; }
    }
    if (audioCtx.state === 'suspended' && audioCtx.resume) {
      try { audioCtx.resume(); } catch (e) {}
    }
    return audioCtx;
  }

  function blip(freq, delay, dur, type, vol) {
    var ctx = ensureAudio();
    if (!ctx) return;
    var t = ctx.currentTime + (delay || 0);
    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(vol || 0.16, t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.03);
  }

  function playCorrect() {
    blip(660, 0, 0.11, 'triangle', 0.15);
    blip(990, 0.09, 0.18, 'triangle', 0.17);
  }

  function playWrong() {
    blip(220, 0, 0.12, 'sawtooth', 0.11);
    blip(165, 0.1, 0.2, 'sawtooth', 0.1);
  }

  function playVictory() {
    [523.25, 659.25, 783.99, 1046.5].forEach(function (f, i) {
      blip(f, i * 0.12, 0.2, 'triangle', 0.16);
    });
    blip(1318.5, 0.5, 0.4, 'sine', 0.1);
  }

  function playDefeat() {
    blip(392, 0, 0.16, 'sine', 0.11);
    blip(311, 0.14, 0.28, 'sine', 0.09);
  }

  function playEnd() {
    blip(440, 0, 0.14, 'sine', 0.09);
    blip(330, 0.12, 0.22, 'sine', 0.08);
  }

  function updateSoundButton() {
    var btn = $('btn-sound');
    if (!btn) return;
    btn.classList.toggle('muted', !soundOn);
    btn.textContent = soundOn ? '音效 开' : '音效 关';
    btn.setAttribute('aria-pressed', soundOn ? 'true' : 'false');
    btn.title = soundOn ? '音效：开（点击关闭）' : '音效：关（点击开启）';
    btn.setAttribute('aria-label', btn.title);
  }

  function toggleSound() {
    soundOn = !soundOn;
    try { localStorage.setItem(SOUND_KEY, soundOn ? '1' : '0'); } catch (e) {}
    updateSoundButton();
    if (soundOn) {
      ensureAudio();
      blip(880, 0, 0.1, 'sine', 0.12);
    }
  }

  /* ---------------- helpers ---------------- */

  function clearNode(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
  }

  function showNotice(id, text) {
    var box = $(id);
    if (!box) return;
    if (text) {
      box.textContent = text;
      box.hidden = false;
    } else {
      box.textContent = '';
      box.hidden = true;
    }
  }

  function showView(name) {
    if (view === name) return;
    view = name;
    $('view-join').hidden = name !== 'join';
    $('view-lobby').hidden = name !== 'lobby';
    $('view-game').hidden = name !== 'game';
    $('view-result').hidden = name !== 'result';
    if (name === 'join') $('join-name').focus();
    window.scrollTo(0, 0);
  }

  function request(url, opts, timeoutMs) {
    return new Promise(function (resolve, reject) {
      var ctrl = null;
      var timer = 0;
      var o = opts || {};
      o.cache = 'no-store';
      if (window.AbortController) {
        ctrl = new AbortController();
        o.signal = ctrl.signal;
        timer = setTimeout(function () { ctrl.abort(); }, timeoutMs || 7000);
      }
      fetch(url, o).then(function (res) {
        return res.json().catch(function () { return null; }).then(function (data) {
          return { status: res.status, data: data };
        });
      }).then(function (r) {
        if (timer) clearTimeout(timer);
        resolve(r);
      }, function (err) {
        if (timer) clearTimeout(timer);
        reject(err);
      });
    });
  }

  function postJSON(url, payload) {
    return request(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    }, 8000);
  }

  function setNetWarn(on) {
    $('netwarn').hidden = !on;
  }

  function selfRow() {
    if (!state) return null;
    var i;
    for (i = 0; i < state.players.length; i++) {
      if (state.players[i].id === state.you) return state.players[i];
    }
    return null;
  }

  function playerById(id) {
    if (!state) return null;
    var i;
    for (i = 0; i < state.players.length; i++) {
      if (state.players[i].id === id) return state.players[i];
    }
    return null;
  }

  /* ---------------- polling ---------------- */

  function schedulePoll(delay) {
    clearTimeout(pollTimer);
    pollTimer = setTimeout(poll, delay);
  }

  function poll() {
    if (!pid) return;
    if (polling) { schedulePoll(POLL_MS); return; }
    polling = true;
    request('api/arena/state?id=' + encodeURIComponent(pid) + '&_=' + Date.now(), {}, 6000)
      .then(function (r) {
        var d = r.data;
        if (!d || !d.ok) {
          if (d && d.error === 'unknown player') {
            onSeatLost();
            return;
          }
          netFails++;
          if (netFails > 1) setNetWarn(true);
          return;
        }
        netFails = 0;
        setNetWarn(false);
        applyState(d);
      })
      .catch(function () {
        netFails++;
        if (netFails > 1) setNetWarn(true);
      })
      .then(function () {
        polling = false;
        if (pid) schedulePoll(document.hidden ? HIDDEN_POLL_MS : POLL_MS);
      });
  }

  function onSeatLost() {
    pid = '';
    try { sessionStorage.removeItem(PID_KEY); } catch (e) {}
    state = null;
    setNetWarn(false);
    resetQuestion();
    showView('join');
    showNotice('join-notice', '座位已失效（可能离线太久），请重新加入。');
  }

  function resetQuestion() {
    qKey = '';
    myPick = null;
    confirmedWrong = false;
    submitting = false;
    clearNode($('options'));
    $('q-text').textContent = '';
    $('explain').hidden = true;
    $('status-line').textContent = '';
  }

  /* ---------------- state routing ---------------- */

  function handleSounds(prev, d) {
    var prevPhase = prev ? prev.phase : '';
    var prevRound = prev ? prev.round : -1;
    var prevMatch = prev ? prev.matchNo : -1;

    if (d.phase === 'reveal' && (prevPhase !== 'reveal' || prevRound !== d.round)) {
      var key = d.matchNo + '|' + d.round;
      if (soundRoundKey !== key) {
        if (d.winner === d.you) {
          soundRoundKey = key;
          playCorrect();
        } else if (myPick !== null && typeof d.answer === 'number' && myPick !== d.answer) {
          soundRoundKey = key;
          playWrong();
        }
      }
    }

    if (d.phase === 'finished' && (prevPhase !== 'finished' || prevMatch !== d.matchNo)) {
      if (soundMatchNo !== d.matchNo) {
        soundMatchNo = d.matchNo;
        if (d.matchWinner === d.you) playVictory();
        else if (d.matchWinner) playDefeat();
        else playEnd();
      }
    }
  }

  function applyState(d, force) {
    if (!d || !d.ok) return;
    if (!force && d.now < lastStateAt - 0.000001) return; // out-of-order poll
    var prev = state;
    lastStateAt = d.now;
    offsetMs = d.now * 1000 - Date.now();
    state = d;
    handleSounds(prev, d);

    if (d.phase === 'lobby') {
      showView('lobby');
      renderLobby();
    } else if (d.phase === 'preparing' || d.phase === 'countdown' ||
               d.phase === 'question' || d.phase === 'reveal') {
      showView('game');
      renderGame();
    } else if (d.phase === 'finished') {
      showView('result');
      renderResult();
    }
  }

  /* ---------------- lobby ---------------- */

  function playerCard(p) {
    var card = document.createElement('div');
    card.className = 'player' + (p.online ? ' online' : '') + (p.ready ? ' ready' : '');
    var dot = document.createElement('span');
    dot.className = 'dot';
    var who = document.createElement('div');
    who.className = 'who';
    var name = document.createElement('b');
    name.textContent = p.name;
    var sub = document.createElement('small');
    if (p.id === state.you) {
      sub.textContent = p.ready ? '你 · 已准备' : '你';
    } else {
      sub.textContent = p.online ? '在线' : '离线';
    }
    if (p.matchWins > 0) sub.textContent += ' · 总 ' + p.matchWins + ' 胜';
    who.appendChild(name);
    who.appendChild(sub);
    var tag = document.createElement('span');
    tag.className = 'tag';
    tag.textContent = p.ready ? '已准备' : '未准备';
    card.appendChild(dot);
    card.appendChild(who);
    card.appendChild(tag);
    return card;
  }

  function renderLobby() {
    var box = $('lobby-players');
    clearNode(box);
    state.players.forEach(function (p) { box.appendChild(playerCard(p)); });

    showNotice('lobby-notice', state.notice || '');

    var me = selfRow();
    var btn = $('btn-ready');
    var total = state.players.length;
    var readyCount = state.players.filter(function (p) { return p.ready; }).length;

    btn.disabled = !me;
    btn.textContent = me && me.ready ? '取消准备' : '准备开始';
    btn.className = me && me.ready ? 'btn' : 'btn primary';

    var hint = $('lobby-hint');
    if (total < 2) {
      hint.textContent = '还差一位学员 —— 另一台电脑打开本页加入即可。';
    } else if (readyCount === total) {
      hint.textContent = '全员已准备，即将开始…';
    } else if (me && me.ready) {
      hint.textContent = '你已准备，等待其他学员（' + readyCount + '/' + total + '）。';
    } else {
      hint.textContent = '已准备 ' + readyCount + '/' + total + '，全员准备后自动开始。';
    }

    var bankEl = $('lobby-bank');
    if (bankEl) bankEl.textContent = String(state.bankSize || 0);
  }

  /* ---------------- game ---------------- */

  function scoreChip(p) {
    var chip = document.createElement('div');
    chip.className = 'score-chip' + (p.id === state.you ? ' me' : '');
    var name = document.createElement('b');
    name.textContent = p.name;
    var score = document.createElement('em');
    score.textContent = p.score;
    var unit = document.createElement('small');
    unit.textContent = '题';
    chip.appendChild(name);
    chip.appendChild(score);
    chip.appendChild(unit);
    if (state.phase === 'question' && p.answered) {
      var ans = document.createElement('small');
      ans.textContent = '已作答';
      chip.appendChild(ans);
    }
    return chip;
  }

  function renderScoreboard() {
    var box = $('scoreboard');
    clearNode(box);
    state.players.forEach(function (p) { box.appendChild(scoreChip(p)); });
  }

  function renderGame() {
    renderScoreboard();

    var preparing = state.phase === 'preparing';
    $('round-normal').hidden = preparing;
    $('round-ai').hidden = !preparing;
    $('prepare-card').hidden = !preparing;
    if (preparing) {
      $('countdown-card').hidden = true;
      $('question-card').hidden = true;
      $('timer-fill').style.width = '100%';
      $('timer-bar').classList.remove('warn');
      $('timer-num').textContent = 'AI';
      return;
    }

    $('game-total').textContent = state.total;

    var me = selfRow();
    var inCountdown = state.phase === 'countdown';
    $('countdown-card').hidden = !inCountdown;
    $('question-card').hidden = inCountdown;

    if (inCountdown) {
      $('game-round').textContent = '0';
      $('timer-num').textContent = '3s';
      $('timer-fill').style.width = '100%';
      $('timer-bar').classList.remove('warn');
      var note = $('countdown-note');
      note.textContent = state.notice || '';
      note.hidden = !state.notice;
      return;
    }

    $('countdown-note').hidden = true;
    $('game-round').textContent = String(state.round);
    $('countdown-card').hidden = true;
    $('question-card').hidden = false;

    var key = state.matchNo + '|' + state.round;
    if (key !== qKey) {
      qKey = key;
      myPick = null;
      confirmedWrong = false;
      submitting = false;
      renderQuestionBody(state.question);
    }
    updateOptions();
  }

  function renderQuestionBody(q) {
    if (!q) return;
    $('q-text').textContent = q.q;
    var box = $('options');
    clearNode(box);
    q.o.forEach(function (text, i) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'option';
      btn.setAttribute('data-idx', String(i));
      var key = document.createElement('span');
      key.className = 'key';
      key.textContent = 'ABCD'.charAt(i);
      var label = document.createElement('span');
      label.className = 'label';
      label.textContent = text;
      btn.appendChild(key);
      btn.appendChild(label);
      btn.addEventListener('click', function () { answer(i); });
      box.appendChild(btn);
    });
    $('explain').hidden = true;
  }

  function optionButtons() {
    var out = [];
    var box = $('options');
    var i;
    for (i = 0; i < box.children.length; i++) out.push(box.children[i]);
    return out;
  }

  function updateOptions() {
    var me = selfRow();
    var phase = state.phase;
    var answered = !!(me && me.answered);
    var revealed = phase === 'reveal';
    var buttons = optionButtons();
    var i;
    for (i = 0; i < buttons.length; i++) {
      var b = buttons[i];
      b.classList.remove('correct', 'wrong', 'picked');
      b.disabled = phase !== 'question' || answered || submitting;
      if (revealed && typeof state.answer === 'number') {
        if (i === state.answer) b.classList.add('correct');
        else if (i === myPick) b.classList.add('wrong');
      } else if (!revealed && answered && myPick === i) {
        b.classList.add(confirmedWrong ? 'wrong' : 'picked');
      } else if (!revealed && myPick === i && submitting) {
        b.classList.add('picked');
      }
    }

    var status = $('status-line');
    var explain = $('explain');

    if (revealed) {
      var correctLabel = 'ABCD'.charAt(state.answer);
      var who = state.winner ? playerById(state.winner) : null;
      if (state.winner === state.you) {
        status.innerHTML = '';
        status.appendChild(document.createTextNode('抢答成功！'));
        var plus = document.createElement('b');
        plus.textContent = ' +1 题';
        status.appendChild(plus);
      } else if (state.winner) {
        status.textContent = '对手「' + (who ? who.name : '对手') + '」抢答更快，本题失分。';
      } else {
        status.textContent = '时间到，没有人答对，本题不计分。';
      }
      explain.textContent = '正确答案：' + correctLabel + ' · ' + (state.question ? state.question.o[state.answer] : '') +
        (state.explain ? '\n解析：' + state.explain : '');
      explain.style.whiteSpace = 'pre-line';
      explain.hidden = false;
      return;
    }

    explain.hidden = true;
    if (answered) {
      status.textContent = confirmedWrong ? '答错了，等待对手作答或时间到…' : '已作答，等待结果…';
    } else {
      status.textContent = '选一个答案（键盘 1–4 或 A–D）';
    }
  }

  function answer(index) {
    if (!pid || !state || state.phase !== 'question') return;
    ensureAudio();
    var me = selfRow();
    if (!me || me.answered || submitting || myPick !== null) return;
    submitting = true;
    myPick = index;
    var seq = ++actionSeq;
    updateOptions();
    postJSON('api/arena/action', { id: pid, type: 'answer', choice: index })
      .then(function (r) {
        if (seq !== actionSeq || !pid) return;
        var d = r.data;
        if (!d || !d.ok) {
          submitting = false;
          myPick = null;
          if (d && d.error) $('status-line').textContent = d.error + '，正在同步…';
          schedulePoll(120);
          return;
        }
        submitting = false;
        if (d.state && d.state.phase === 'question' && d.state.ok) {
          confirmedWrong = myPick !== null;
          if (confirmedWrong) {
            soundRoundKey = d.state.matchNo + '|' + d.state.round;
            playWrong();
          }
        }
        applyState(d.state);
      })
      .catch(function () {
        if (seq !== actionSeq) return;
        submitting = false;
        myPick = null;
        $('status-line').textContent = '提交失败，正在重试…';
        setNetWarn(true);
        schedulePoll(300);
      });
  }

  function setTimer(leftSeconds, totalSeconds) {
    var frac = Math.max(0, Math.min(1, leftSeconds / totalSeconds));
    $('timer-fill').style.width = (frac * 100).toFixed(1) + '%';
    var bar = $('timer-bar');
    if (state && state.phase === 'question' && leftSeconds <= 5) bar.classList.add('warn');
    else bar.classList.remove('warn');
    $('timer-num').textContent = state && state.phase === 'reveal'
      ? '解析'
      : Math.max(0, Math.ceil(leftSeconds)) + 's';
  }

  function tickTimer() {
    if (!state || view !== 'game') return;
    var now = Date.now() + offsetMs;
    if (state.phase === 'preparing') {
      $('timer-fill').style.width = '100%';
      $('timer-bar').classList.remove('warn');
      $('timer-num').textContent = 'AI';
    } else if (state.phase === 'question' && state.deadline) {
      setTimer(Math.max(0, state.deadline * 1000 - now) / 1000, 15);
    } else if (state.phase === 'reveal' && state.revealUntil) {
      setTimer(Math.max(0, state.revealUntil * 1000 - now) / 1000, REVEAL_SECONDS);
    } else if (state.phase === 'countdown' && state.countdownUntil) {
      var left = Math.max(0, state.countdownUntil * 1000 - now) / 1000;
      $('countdown-num').textContent = String(Math.max(1, Math.ceil(left)));
      $('timer-fill').style.width = Math.min(100, (left / 3) * 100).toFixed(1) + '%';
      $('timer-num').textContent = Math.max(0, Math.ceil(left)) + 's';
    }
  }

  /* ---------------- result ---------------- */

  function resultRow(row, i, mode) {
    var li = document.createElement('li');
    var value = mode === 'session' ? (row.matchWins || 0) : row.score;
    li.className = 'rank-item' + (i === 0 && value > 0 ? ' first' : '');
    var no = document.createElement('span');
    no.className = 'rank-no';
    no.textContent = String(i + 1);
    var name = document.createElement('span');
    name.className = 'rank-name';
    name.textContent = row.name;
    if (row.id === state.you) {
      var you = document.createElement('small');
      you.textContent = '（你）';
      you.style.color = '#f7941e';
      name.appendChild(you);
    }
    var badge = document.createElement('span');
    badge.className = 'rank-wins';
    badge.textContent = mode === 'session'
      ? '本局 ' + row.score + ' 题'
      : '总 ' + (row.matchWins || 0) + ' 胜';
    var score = document.createElement('span');
    score.className = 'rank-score';
    score.textContent = String(value);
    var unit = document.createElement('small');
    unit.textContent = mode === 'session' ? '胜' : '题';
    score.appendChild(unit);
    li.appendChild(no);
    li.appendChild(name);
    li.appendChild(badge);
    li.appendChild(score);
    return li;
  }

  function renderResult() {
    var list = $('result-rank');
    clearNode(list);
    state.ranking.forEach(function (row, i) {
      list.appendChild(resultRow(row, i, 'match'));
    });

    var session = $('result-session');
    clearNode(session);
    var srows = state.sessionRanking || [];
    srows.forEach(function (row, i) {
      session.appendChild(resultRow(row, i, 'session'));
    });

    var me = null;
    var place = 0;
    state.ranking.forEach(function (row, i) {
      if (row.id === state.you) { me = row; place = i + 1; }
    });
    var winner = null;
    state.ranking.forEach(function (row) {
      if (row.id === state.matchWinner) winner = row;
    });

    var sub;
    var myScore = me ? me.score : 0;
    var myWins = me ? (me.matchWins || 0) : 0;
    if (winner && state.matchWinner === state.you) {
      sub = '你赢下了本局！本局答对 ' + myScore + ' 题，累计 ' + myWins + ' 胜。';
    } else if (winner) {
      sub = '「' + winner.name + '」赢下了本局。你答对 ' + myScore +
        ' 题，本局第 ' + place + ' 名，累计 ' + myWins + ' 胜。';
    } else {
      sub = '本局没有人答对，暂不胜出。你累计 ' + myWins + ' 胜。';
    }
    $('result-sub').textContent = sub;

    var bankNote = $('bank-note');
    if (bankNote) {
      bankNote.textContent = state.bankSize
        ? '本地题库已有 ' + state.bankSize + ' 道；AI 每局的新题会自动加入，最多存 500 道。'
        : '';
    }

    var btn = $('btn-rematch');
    btn.disabled = false;
    btn.textContent = '再来一局';
  }

  /* ---------------- actions ---------------- */

  function sendAction(type, choice) {
    if (!pid) return Promise.resolve(null);
    var payload = { id: pid, type: type };
    if (typeof choice === 'number') payload.choice = choice;
    return postJSON('api/arena/action', payload).then(function (r) {
      var d = r.data;
      if (!d || !d.ok) {
        return { error: (d && d.error) || ('操作失败（HTTP ' + r.status + '）') };
      }
      if (d.state) applyState(d.state);
      return { ok: true };
    });
  }

  function toggleReady() {
    ensureAudio();
    if (!state || !selfRow()) return;
    var me = selfRow();
    var btn = $('btn-ready');
    btn.disabled = true;
    sendAction(me.ready ? 'unready' : 'ready').then(function (res) {
      btn.disabled = false;
      if (res && res.error) {
        showNotice('lobby-notice', res.error);
        schedulePoll(200);
      }
    }).catch(function () {
      btn.disabled = false;
      showNotice('lobby-notice', '网络异常，请稍后重试。');
      setNetWarn(true);
    });
  }

  function rematch() {
    ensureAudio();
    var btn = $('btn-rematch');
    btn.disabled = true;
    btn.textContent = '正在回到大厅…';
    sendAction('ready').then(function (res) {
      if (res && res.error) {
        btn.disabled = false;
        btn.textContent = '再来一局';
        $('result-sub').textContent = res.error;
      }
    }).catch(function () {
      btn.disabled = false;
      btn.textContent = '再来一局';
      setNetWarn(true);
    });
  }

  function leaveArena() {
    if (!pid) { backToJoin(); return; }
    sendAction('leave').catch(function () {}).then(function () {
      backToJoin();
    });
  }

  function backToJoin() {
    pid = '';
    state = null;
    try { sessionStorage.removeItem(PID_KEY); } catch (e) {}
    clearTimeout(pollTimer);
    resetQuestion();
    showView('join');
    showNotice('join-notice', '已离开擂台。');
  }

  function join() {
    ensureAudio();
    var input = $('join-name');
    var name = (input.value || '').trim();
    var btn = $('btn-join');
    btn.disabled = true;
    btn.textContent = '正在进入…';
    showNotice('join-notice', '');
    postJSON('api/arena/join', { name: name }).then(function (r) {
      var d = r.data;
      btn.disabled = false;
      btn.textContent = '进入擂台';
      if (!d || !d.ok) {
        showNotice('join-notice', (d && d.error) || ('加入失败（HTTP ' + r.status + '）'));
        return;
      }
      pid = d.id;
      try { sessionStorage.setItem(PID_KEY, pid); } catch (e) {}
      if (name) { try { localStorage.setItem(NAME_KEY, name); } catch (e) {} }
      lastStateAt = 0;
      applyState(d.state, true);
      schedulePoll(120);
    }).catch(function () {
      btn.disabled = false;
      btn.textContent = '进入擂台';
      showNotice('join-notice', '连不上服务器，请确认本机和 1 号机在同一个局域网。');
    });
  }

  function resumeSeat() {
    var btn = $('btn-join');
    btn.disabled = true;
    showView('join');
    showNotice('join-notice', '正在恢复上次的座位…');
    request('api/arena/state?id=' + encodeURIComponent(pid) + '&_=' + Date.now(), {}, 5000)
      .then(function (r) {
        var d = r.data;
        btn.disabled = false;
        if (!d || !d.ok) {
          pid = '';
          try { sessionStorage.removeItem(PID_KEY); } catch (e) {}
          showNotice('join-notice', '上次的座位已失效，请重新加入。');
          return;
        }
        showNotice('join-notice', '');
        lastStateAt = 0;
        applyState(d, true);
        schedulePoll(120);
      })
      .catch(function () {
        btn.disabled = false;
        showNotice('join-notice', '连不上服务器，请确认本机和 1 号机在同一个局域网。');
      });
  }

  /* ---------------- keyboard ---------------- */

  function onKeyDown(e) {
    if (!state || view !== 'game' || state.phase !== 'question') return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    var tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    var key = String(e.key || '').toLowerCase();
    var idx = -1;
    if (key >= '1' && key <= '4') idx = parseInt(key, 10) - 1;
    else if (key >= 'a' && key <= 'd') idx = 'abcd'.indexOf(key);
    if (idx < 0) return;
    e.preventDefault();
    answer(idx);
  }

  /* ---------------- boot ---------------- */

  function boot() {
    var urlLabel = $('lobby-url');
    if (urlLabel && location.origin !== 'null') {
      urlLabel.textContent = location.origin + location.pathname;
    }
    try {
      var saved = localStorage.getItem(NAME_KEY);
      if (saved) $('join-name').value = saved;
    } catch (e) {}

    $('btn-join').addEventListener('click', join);
    $('join-name').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); join(); }
    });
    $('btn-ready').addEventListener('click', toggleReady);
    $('btn-leave').addEventListener('click', leaveArena);
    $('btn-rematch').addEventListener('click', rematch);
    $('btn-result-leave').addEventListener('click', leaveArena);
    $('btn-sound').addEventListener('click', toggleSound);
    updateSoundButton();
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', function () { ensureAudio(); }, { once: true });

    document.addEventListener('visibilitychange', function () {
      if (!document.hidden && pid) schedulePoll(0);
    });

    setInterval(tickTimer, 100);

    if (pid) resumeSeat();
    else showView('join');
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
