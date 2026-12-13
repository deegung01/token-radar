/* Static, local-only Token Radar. data.js is generated beside this page; no request leaves the browser. */
(function () {
  'use strict';
  var DATA = window.RADAR;
  var root = document.getElementById('board');
  if (!DATA || !root) return;

  var state = { query: '', category: 'all', watchlist: false, sort: 'implied_value_usd', direction: -1, selected: null };
  var money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });

  function fmtUsd(value) {
    if (value === null || value === undefined || !isFinite(value)) return '—';
    if (Math.abs(value) >= 1e9) return '$' + (value / 1e9).toFixed(2) + 'B';
    if (Math.abs(value) >= 1e6) return '$' + (value / 1e6).toFixed(1) + 'M';
    if (Math.abs(value) >= 1e3) return '$' + Math.round(value / 1e3) + 'K';
    return money.format(value);
  }
  function fmtPct(value) {
    if (value === null || value === undefined || !isFinite(value)) return '—';
    return (value > 0 ? '+' : '') + value.toFixed(1) + '%';
  }
  function fmtAge(days) {
    if (days === null || days === undefined) return 'Unknown';
    return days >= 365 ? (days / 365).toFixed(1) + 'y' : days + 'd';
  }
  function esc(value) {
    return String(value === null || value === undefined ? '' : value).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function readHash() {
    var p = new URLSearchParams(window.location.hash.slice(1));
    state.query = p.get('q') || '';
    state.category = p.get('c') || 'all';
    state.watchlist = p.get('watch') === '1';
    state.selected = p.get('p');
  }
  function writeHash() {
    var p = new URLSearchParams();
    if (state.query) p.set('q', state.query);
    if (state.category !== 'all') p.set('c', state.category);
    if (state.watchlist) p.set('watch', '1');
    if (state.selected) p.set('p', state.selected);
    history.replaceState(null, '', p.toString() ? '#' + p.toString() : window.location.pathname + window.location.search);
  }

  /* Search, category and watchlist filters. The board's own rows stay ranked by implied value. */
  function applyFilters() {
    var q = state.query.trim().toLowerCase();
    return DATA.rows.filter(function (row) {
      if (state.watchlist && !row.watchlist) return false;
      if (state.category !== 'all' && (row.category || 'Other') !== state.category) return false;
      if (!q) return true;
      return [row.name, row.slug, row.category, row.chains.join(' ')].join(' ').toLowerCase().indexOf(q) !== -1;
    });
  }
  /* Header sort; the default keeps the board order (implied value, highest first). */
  function sortRows(rows) {
    return rows.slice().sort(function (a, b) {
      var av = state.sort === 'name' ? a.name.toLowerCase() : a[state.sort];
      var bv = state.sort === 'name' ? b.name.toLowerCase() : b[state.sort];
      if (state.sort === 'change_7d') { av = av === null ? -Infinity : av; bv = bv === null ? -Infinity : bv; }
      if (av < bv) return -state.direction;
      if (av > bv) return state.direction;
      return a.slug.localeCompare(b.slug);
    });
  }
  function sortLabel(key, label) {
    var active = state.sort === key;
    var arrow = active ? (state.direction < 0 ? '↓' : '↑') : '↕';
    return '<button type="button" class="sort-btn' + (active ? ' is-active' : '') + '" data-sort="' + key + '">' + label + '<i>' + arrow + '</i></button>';
  }
  function rowHtml(row, maxScore) {
    var growthClass = row.change_7d === null ? 'na' : row.change_7d >= 0 ? 'up' : 'down';
    var bar = Math.max(4, Math.round((row.opportunity_score / maxScore) * 100));
    return '<tr tabindex="0" data-open="' + esc(row.slug) + '">' +
      '<td class="rank">' + row.rank + '</td>' +
      '<td><div class="proto-name">' + esc(row.name) + '<span class="pill ' + (row.watchlist ? 'watch' : 'early') + '">' + (row.watchlist ? 'Watchlist' : 'Early') + '</span></div>' +
      '<div class="proto-meta">' + esc(row.category || 'Other') + ' · ' + esc((row.chains || []).slice(0, 2).join(', ') || 'No chain listed') + '</div></td>' +
      '<td class="num implied">' + fmtUsd(row.implied_value_usd) + '</td>' +
      '<td class="num">' + fmtUsd(row.tvl_usd) + '</td>' +
      '<td class="num delta ' + growthClass + '">' + fmtPct(row.change_7d) + '</td>' +
      '<td class="score-cell"><div class="score"><span class="score-num">' + row.opportunity_score + '</span><span class="bar"><i style="width:' + bar + '%"></i></span></div></td></tr>';
  }
  /* Split the "Cost: … Time: …" tail of a farm step into the two chips the detail view shows. */
  function farmSteps(step) {
    var m = step.match(/\s+Cost:\s*(.+?)\.\s*Time:\s*(.+?)\s*$/i);
    if (!m) return { text: step, cost: '', time: '' };
    return { text: step.slice(0, m.index).replace(/[.\s]+$/, ''), cost: m[1], time: m[2].replace(/\.+$/, '') };
  }
  function stepHtml(step, index) {
    var parts = farmSteps(step);
    var chips = '';
    if (parts.cost) chips += '<span class="chip cost"><em>Cost</em>' + esc(parts.cost) + '</span>';
    if (parts.time) chips += '<span class="chip time"><em>Time</em>' + esc(parts.time) + '</span>';
    return '<li><span class="step-num">' + String(index + 1).padStart(2, '0') + '</span><div class="step-body"><p>' + esc(parts.text) + '.</p>' +
      (chips ? '<div class="chips">' + chips + '</div>' : '') + '</div></li>';
  }
  /* The full model ledger: every displayed number traces back to a snapshot field. */
  function impliedLedger(row) {
    var m = row.model;
    var rows = [
      ['TVL base', fmtUsd(m.tvl_base_usd), ''],
      ['7d growth', fmtPct(m.growth_pct) + ' → ' + m.growth_multiplier + '×', ''],
      ['Age stage', fmtAge(row.age_days) + ' → ' + m.age_multiplier + '×', ''],
      ['Category fit', m.category_multiplier + '×', ''],
      ['Chain footprint', m.chain_multiplier + '×', ''],
      ['Watchlist evidence', m.watchlist_multiplier + '×', '']
    ];
    return rows.map(function (x) {
      return '<div class="ledger-row"><span class="lk">' + x[0] + '</span><span class="lv">' + esc(x[1]) + '</span></div>';
    }).join('') +
      '<div class="ledger-row total"><span class="lk">Implied value</span><span class="lv">' + fmtUsd(row.implied_value_usd) + '</span></div>' +
      '<div class="ledger-row divisor"><span class="lk">÷ Farm effort <small>1–5</small></span><span class="lv">' + m.farm_effort + '</span></div>' +
      '<div class="ledger-row result"><span class="lk">Farm score</span><span class="lv">' + row.opportunity_score + '</span></div>';
  }
  function detailPanel(row) {
    if (!row) return '';
    var m = row.model;
    var growthClass = row.change_7d === null ? 'na' : row.change_7d >= 0 ? 'up' : 'down';
    return '<div class="backdrop" data-close="true"></div><aside class="detail" role="dialog" aria-modal="true" aria-labelledby="detail-title">' +
      '<header class="detail-head"><div class="detail-top"><div><p class="overline">Rank #' + row.rank + ' · ' + (row.watchlist ? 'watchlist qualified' : 'early discovery') + '</p>' +
      '<h2 id="detail-title">' + esc(row.name) + '</h2><p class="detail-sub">' + esc(row.category || 'Other') + ' · ' + esc((row.chains || []).join(', ') || 'Chain not reported') + ' · no token markers in the sealed snapshot</p></div>' +
      '<button class="close" type="button" aria-label="Close protocol detail" data-close="true">×</button></div></header>' +
      '<div class="detail-body"><p class="thesis">' + esc(row.thesis) + '</p>' +
      '<div class="quick"><div class="q cyan"><span>Implied value</span><b>' + fmtUsd(row.implied_value_usd) + '</b></div>' +
      '<div class="q"><span>TVL base</span><b>' + fmtUsd(m.tvl_base_usd) + '</b></div>' +
      '<div class="q ' + growthClass + '"><span>7d TVL</span><b>' + fmtPct(m.growth_pct) + '</b></div>' +
      '<div class="q"><span>Listed age</span><b>' + fmtAge(row.age_days) + '</b></div></div>' +
      '<section class="section"><div class="section-head"><h3>How the implied value is built</h3><span class="section-note">one model, every row</span></div>' +
      '<div class="ledger">' + impliedLedger(row) + '</div>' +
      '<p class="formula-note">' + esc(m.formula) + '. ' + esc(m.funding_signal) + '</p></section>' +
      '<section class="section"><div class="section-head"><h3>Concrete farm path</h3><span class="section-note">cost + time per step</span></div>' +
      '<ol class="steps">' + row.farm_steps.map(stepHtml).join('') + '</ol></section>' +
      '<section class="section"><div class="section-head"><h3>Risk checks before acting</h3><span class="section-note">read before funding</span></div>' +
      '<ul class="risks">' + row.risks.map(function (risk) { return '<li>' + esc(risk) + '</li>'; }).join('') + '</ul></section>' +
      '<p class="signal">' + esc(DATA.funding_note) + '</p></div></aside>';
  }
  function renderBoard() {
    var rows = sortRows(applyFilters());
    var maxScore = Math.max.apply(null, DATA.rows.map(function (r) { return r.opportunity_score; })) || 1;
    var categories = Array.from(new Set(DATA.rows.map(function (r) { return r.category || 'Other'; }))).sort();
    var selected = DATA.rows.find(function (r) { return r.slug === state.selected; });
    var content = rows.length ? rows.map(function (r) { return rowHtml(r, maxScore); }).join('') :
      '<tr><td colspan="6"><div class="empty"><strong>No protocol matches this view.</strong><p>Clear the filters to return to the full board.</p><button type="button" data-clear="true">Clear filters</button></div></td></tr>';
    return '<header class="topbar"><div class="topbar-inner"><div class="brand"><span class="mark" aria-hidden="true"></span><span><span class="brand-name">Token Radar</span><span class="brand-sub">pre-token research terminal</span></span></div>' +
      '<div class="snapshot"><span class="chip-live"><i class="pulse" aria-hidden="true"></i>Local snapshot</span><span class="sep" aria-hidden="true"></span><span><b>' + esc(DATA.as_of) + '</b></span><span>·</span><span>' + esc(DATA.model_version) + '</span></div></div></header>' +
      '<div class="app"><section class="hero"><div><p class="eyebrow">Airdrop effort intelligence</p><h1>Find the <span class="accent">next protocol</span>, not the next narrative.</h1>' +
      '<p class="lede">A transparent pre-token ranking that sizes an implied value from the snapshot\'s own traction figures, then divides it by the practical effort to farm.</p></div>' +
      '<aside class="method"><div class="method-head"><h2>How the ranking works</h2><span class="tag">Effort-adjusted</span></div>' +
      '<div class="equation"><b>Implied value</b><span>÷</span><b class="eq-amber">Farm effort</b><span>=</span><b>Farm score</b></div>' +
      '<p>Higher sustained TVL, healthy 7d growth, early-but-proven age, category fit and chain reach raise the implied value. Every pre-token protocol gets the same model; no name list.</p>' +
      '<div class="legend"><span><i class="dot"></i>Watchlist: passed the house screen</span><span><i class="dot amber"></i>Early: below the floor, found by the model</span></div></aside></section>' +
      '<section class="stats" aria-label="Radar summary"><div class="stat cyan"><div class="stat-label">Protocols ranked</div><div class="stat-value">' + DATA.board_size + '</div><div class="stat-note">' + DATA.watchlist_size + ' watchlist + ' + DATA.early_size + ' early</div></div>' +
      '<div class="stat"><div class="stat-label">Watchlist covered</div><div class="stat-value">' + DATA.watchlist_size + '/' + DATA.watchlist_size + '</div><div class="stat-note">every house watchlist slug</div></div>' +
      '<div class="stat amber"><div class="stat-label">Live-token set aside</div><div class="stat-value">' + DATA.live_size + '</div><div class="stat-note">token markers in snapshot</div></div>' +
      '<div class="stat"><div class="stat-label">House watchlist floor</div><div class="stat-value">' + fmtUsd(DATA.floor_usd) + '</div><div class="stat-note">TVL, no token recorded</div></div></section>' +
      '<section class="console" aria-label="Opportunity filters"><label class="search"><svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><circle cx="7" cy="7" r="4.5" stroke="currentColor" stroke-width="1.4"></circle><path d="M10.5 10.5 14 14" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"></path></svg><input id="search" type="search" value="' + esc(state.query) + '" placeholder="Search name, category or chain" aria-label="Search protocols"></label>' +
      '<label class="select"><select id="category" aria-label="Filter by category"><option value="all">All categories</option>' + categories.map(function (c) { return '<option value="' + esc(c) + '"' + (c === state.category ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('') + '</select></label>' +
      '<button class="toggle" type="button" aria-pressed="' + state.watchlist + '" data-watch="true"><i class="dot" aria-hidden="true"></i>Watchlist only<span class="count">' + DATA.watchlist_size + '</span></button>' +
      '<span class="result"><b>' + rows.length + '</b> of ' + DATA.board_size + ' ranked</span></section>' +
      '<section class="board"><div class="panel"><div class="panel-head"><div><h2>Ranked opportunities</h2><p>Default order is implied value, highest first. Click a row for the full ledger, farm plan and risks.</p></div>' +
      '<div class="panel-legend"><span><i class="dot"></i>Watchlist</span><span><i class="dot amber"></i>Early</span></div></div><div class="table-wrap"><table><thead><tr>' +
      '<th><span class="sort-btn">Rank</span></th><th>' + sortLabel('name', 'Protocol') + '</th><th class="ta-r">' + sortLabel('implied_value_usd', 'Implied value') + '</th><th class="ta-r">' + sortLabel('tvl_usd', 'TVL') + '</th><th class="ta-r">' + sortLabel('change_7d', '7d TVL') + '</th><th class="ta-r">' + sortLabel('opportunity_score', 'Farm score') + '</th></tr></thead><tbody>' + content + '</tbody></table></div></div></section>' +
      '<footer class="foot"><span><b>Token Radar</b> · one transparent model over a sealed DefiLlama snapshot; the page makes no network request.</span><span>' + DATA.board_size + ' pre-token protocols · ' + DATA.watchlist_size + ' watchlist · ' + DATA.live_size + ' live-token set aside</span></footer>' +
      '</div>' + detailPanel(selected);
  }
  function render() {
    root.innerHTML = renderBoard();
    root.setAttribute('aria-busy', 'false');
    wire();
  }
  function openDetail(slug) { state.selected = slug; writeHash(); render(); }
  function wire() {
    var search = document.getElementById('search');
    search.addEventListener('input', function () { state.query = search.value; writeHash(); render(); });
    document.getElementById('category').addEventListener('change', function (event) { state.category = event.target.value; writeHash(); render(); });
    root.querySelectorAll('[data-sort]').forEach(function (button) {
      button.addEventListener('click', function () {
        var key = button.getAttribute('data-sort');
        if (key === 'name') { state.direction = state.sort === key ? -state.direction : 1; }
        else { state.direction = state.sort === key ? -state.direction : -1; }
        state.sort = key;
        render();
      });
    });
    root.querySelectorAll('[data-open]').forEach(function (row) {
      row.addEventListener('click', function () { openDetail(row.getAttribute('data-open')); });
      row.addEventListener('keydown', function (event) { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); openDetail(row.getAttribute('data-open')); } });
    });
    var watch = root.querySelector('[data-watch]');
    watch.addEventListener('click', function () { state.watchlist = !state.watchlist; writeHash(); render(); });
    root.querySelectorAll('[data-close]').forEach(function (button) { button.addEventListener('click', function () { state.selected = null; writeHash(); render(); }); });
    var clear = root.querySelector('[data-clear]');
    if (clear) clear.addEventListener('click', function () { state.query = ''; state.category = 'all'; state.watchlist = false; writeHash(); render(); });
  }
  readHash();
  render();
  window.addEventListener('keydown', function (event) { if (event.key === 'Escape' && state.selected) { state.selected = null; writeHash(); render(); } });
}());
