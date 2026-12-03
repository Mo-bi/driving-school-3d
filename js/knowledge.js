/* global DS3D */
(function () {
  'use strict';
  const DS3D = window.DS3D = window.DS3D || {};

  const STORE_KEY = 'ds3d.knowledge.v1';
  const MAX_GENERATED = 200;
  const LEGACY_TITLES = { '一律不超过 30': 1 };
  const $ = function (id) { return document.getElementById(id); };

  function keepPoint(p) {
    return !!p && !LEGACY_TITLES[p.t];
  }

  function hash(text) {
    let h = 2166136261;
    const s = String(text || '');
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul ? Math.imul(h, 16777619) : ((h * 16777619) | 0);
    }
    return (h >>> 0).toString(36);
  }

  function norm(text) {
    return String(text || '').replace(/[\s，。、；：！？·,.!?;:"“”‘’（）()《》【】\[\]\-—]/g, '');
  }

  function normalizePoint(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const subject = Number(raw.s || raw.subject);
    const title = String(raw.t || raw.title || '').trim().slice(0, 24);
    const detail = String(raw.d || raw.detail || '').trim().slice(0, 180);
    if (!title || !detail) return null;
    const s = subject === 4 ? 4 : 1;
    return { id: 'k' + s + '-' + hash(norm(title)), s: s, t: title, d: detail };
  }

  function readStore() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      const data = raw ? JSON.parse(raw) : null;
      if (data && typeof data === 'object') {
        return {
          generated: Array.isArray(data.generated) ? data.generated.map(normalizePoint).filter(keepPoint) : [],
          collected: Array.isArray(data.collected) ? data.collected.map(function (p) {
            const n = normalizePoint(p);
            if (n && p.at) n.at = Number(p.at) || 0;
            return n;
          }).filter(keepPoint) : [],
          genAt: Number(data.genAt) || 0
        };
      }
    } catch (err) {}
    return { generated: [], collected: [], genAt: 0 };
  }

  const store = readStore();

  function save() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify({
        generated: store.generated.slice(-MAX_GENERATED),
        collected: store.collected,
        genAt: store.genAt
      }));
    } catch (err) {}
  }

  const fallback = (DS3D.knowledgeData || []).map(normalizePoint).filter(Boolean);
  const collectedIds = new Set(store.collected.map(function (p) { return p.id; }));

  function shuffle(list) {
    const a = list.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function uniqBy(list) {
    const seen = new Set();
    const out = [];
    list.forEach(function (p) {
      if (!p || seen.has(p.id)) return;
      seen.add(p.id);
      out.push(p);
    });
    return out;
  }

  function pool() {
    return uniqBy(store.generated.concat(fallback)).filter(function (p) {
      return !collectedIds.has(p.id);
    });
  }

  function pickCoins(n) {
    const fresh = welcomeMixed(pool());
    if (fresh.length >= n) return fresh.slice(0, n);
    // Everything has been collected at least once: serve a review lap from the
    // collected cards so the track never goes empty when the AI is offline.
    const review = shuffle(store.collected.concat(uniqBy(store.generated.concat(fallback))));
    return uniqBy(fresh.concat(review)).slice(0, n);
  }

  function welcomeMixed(list) {
    // Balance the track: alternate subjects while keeping the shuffle random.
    const one = shuffle(list.filter(function (p) { return p.s === 1; }));
    const four = shuffle(list.filter(function (p) { return p.s === 4; }));
    const out = [];
    while (one.length || four.length) {
      if (one.length) out.push(one.pop());
      if (four.length) out.push(four.pop());
    }
    return out;
  }

  function addGenerated(points) {
    const known = new Set(store.generated.map(function (p) { return p.id; }).concat(store.collected.map(function (p) { return p.id; })));
    let added = 0;
    points.forEach(function (raw) {
      const p = normalizePoint(raw);
      if (!p || known.has(p.id)) return;
      known.add(p.id);
      store.generated.push(p);
      added++;
    });
    if (added) {
      store.generated = store.generated.slice(-MAX_GENERATED);
      save();
    }
    return added;
  }

  let fetching = false;
  function maybeFetchAI(force) {
    if (fetching) return Promise.resolve(0);
    const now = Date.now();
    if (!force && store.generated.length >= 24 && now - store.genAt < 8 * 3600 * 1000) {
      return Promise.resolve(0);
    }
    if (!window.fetch) return Promise.resolve(0);
    fetching = true;
    return fetch('api/knowledge', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ count: 8 })
    }).then(function (res) {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.json();
    }).then(function (data) {
      fetching = false;
      if (!data || !data.ok || !Array.isArray(data.points)) return 0;
      store.genAt = Date.now();
      const added = addGenerated(data.points);
      save();
      if (added) {
        window.dispatchEvent(new CustomEvent('ds3d-knowledge-new', { detail: added }));
      }
      return added;
    }).catch(function () {
      fetching = false;
      return 0;
    });
  }

  function collect(point) {
    if (!point || !point.id || collectedIds.has(point.id)) return false;
    collectedIds.add(point.id);
    store.collected.unshift({
      id: point.id,
      s: point.s,
      t: point.t,
      d: point.d,
      at: Date.now()
    });
    save();
    render();
    updateBadge();
    return true;
  }

  // ---------------- notebook UI ----------------
  const overlay = $('notebook');
  const listEl = $('notebook-list');
  const emptyEl = $('notebook-empty');
  const countEl = $('notebook-count');
  const tabAll = $('notebook-tab-all');
  const tab1 = $('notebook-tab-1');
  const tab4 = $('notebook-tab-4');
  let filter = 0;
  let notebookOpen = false;

  function fmtDate(ts) {
    if (!ts) return '';
    const d = new Date(ts);
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return d.getFullYear() + '-' + mm + '-' + dd;
  }

  function render() {
    if (!listEl) return;
    const rows = store.collected.filter(function (p) { return filter === 0 || p.s === filter; });
    listEl.textContent = '';
    rows.forEach(function (p) {
      const li = document.createElement('li');
      li.className = 'kb-item';
      const head = document.createElement('div');
      head.className = 'kb-head';
      const tag = document.createElement('span');
      tag.className = 'kb-tag s' + p.s;
      tag.textContent = p.s === 4 ? '科目四' : '科目一';
      const title = document.createElement('h4');
      title.textContent = p.t;
      head.appendChild(tag);
      head.appendChild(title);
      const detail = document.createElement('p');
      detail.textContent = p.d;
      li.appendChild(head);
      li.appendChild(detail);
      if (p.at) {
        const when = document.createElement('small');
        when.className = 'kb-date';
        when.textContent = fmtDate(p.at) + ' 收集';
        li.appendChild(when);
      }
      listEl.appendChild(li);
    });
    if (emptyEl) emptyEl.hidden = rows.length > 0;
    if (countEl) {
      countEl.textContent = store.collected.length
        ? '已收集 ' + store.collected.length + ' 条知识点'
        : '还没有收集知识点';
    }
    [tabAll, tab1, tab4].forEach(function (btn) {
      if (!btn) return;
      btn.classList.toggle('on', Number(btn.getAttribute('data-kb')) === filter);
    });
  }

  function updateBadge() {
    const n = store.collected.length;
    const top = $('btn-notebook');
    if (top) top.textContent = n ? '知识本 · ' + n : '知识本';
    const now = $('btn-notebook-now');
    if (now) now.textContent = n ? '金币知识本 · ' + n : '金币知识本';
  }

  function openNotebook() {
    if (!overlay) return;
    notebookOpen = true;
    DS3D.notebookOpen = true;
    overlay.hidden = false;
    render();
    updateBadge();
    document.body.classList.add('notebook-open');
  }

  function closeNotebook() {
    if (!overlay) return;
    notebookOpen = false;
    DS3D.notebookOpen = false;
    overlay.hidden = true;
    document.body.classList.remove('notebook-open');
  }

  function bind(id, handler) {
    const el = $(id);
    if (el) el.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      handler(e);
    });
  }

  bind('btn-notebook', openNotebook);
  bind('btn-notebook-now', openNotebook);
  bind('notebook-close', closeNotebook);
  bind('notebook-tab-all', function () { filter = 0; render(); });
  bind('notebook-tab-1', function () { filter = 1; render(); });
  bind('notebook-tab-4', function () { filter = 4; render(); });

  window.addEventListener('keydown', function (e) {
    if (!notebookOpen) return;
    if (e.key === 'Escape') {
      closeNotebook();
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  }, true);

  updateBadge();
  render();

  DS3D.knowledge = {
    pickCoins: pickCoins,
    collect: collect,
    maybeFetchAI: maybeFetchAI,
    open: openNotebook,
    close: closeNotebook,
    isOpen: function () { return notebookOpen; },
    collected: function () { return store.collected.slice(); },
    collectedCount: function () { return store.collected.length; },
    totalCount: function () { return uniqBy(store.generated.concat(fallback)).length; }
  };
})();
