/* Static, local-only Token Radar. data.js is generated beside this page; no request leaves the browser. */
(function () {
  'use strict';
  var DATA = window.RADAR;
  var root = document.getElementById('board');
  if (!DATA || !root) return;

  var state = { query: '', category: 'all', watchlist: false, sort: 'opportunity_score', direction: -1, selected: null };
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
  function filtered() {
    var q = state.query.trim().toLowerCase();
    return DATA.rows.filter(function (row) {
      if (state.watchlist && !row.watchlist) return false;
      if (state.category !== 'all' && (row.category || 'Other') !== state.category) return false;
      if (!q) return true;
      return [row.name, row.slug, row.category, row.chains.join(' ')].join(' ').toLowerCase().indexOf(q) !== -1;
    });
  }
  function sorted(rows) {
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
    var arrow = state.sort === key ? (state.direction < 0 ? ' ↓' : ' ↑') : '';
    return '<button type="button" data-sort="' + key + '">' + label + arrow + '</button>';
  }
  function rowHtml(row, maxScore) {
    var growthClass = row.change_7d === null ? 'na' : row.change_7d >= 0 ? 'up' : 'down';
    var bar = Math.max(4, Math.round((row.opportunity_score / maxScore) * 100));
    return '<tr tabindex="0" data-open="' + esc(row.slug) + '">' +
      '<td class="rank">' + row.rank + '</td>' +
      '<td class="protocol"><div class="protocol-name">' + esc(row.name) + '<span class="pill ' + (row.watchlist ? '' : 'early') + '">' + (row.watchlist ? 'Watchlist' : 'Early') + '</span></div>' +
      '<div class="protocol-meta">' + esc(row.category || 'Other') + ' · ' + esc((row.chains || []).slice(0, 2).join(', ') || 'No chain listed') + '</div></td>' +
      '<td class="score-cell"><div class="score"><span>' + row.opportunity_score + '</span><span class="score-bar"><i style="width:' + bar + '%"></i></span></div></td>' +
      '<td class="num">' + fmtUsd(row.tvl_usd) + '</td>' +
      '<td class="num ' + growthClass + '">' + fmtPct(row.change_7d) + '</td>' +
      '<td class="num value">' + fmtUsd(row.implied_value_usd) + '</td></tr>';
  }
  function detailHtml(row) {
    if (!row) return '';
    var m = row.model;
    var metrics = [
      ['Opportunity score', row.opportunity_score],
      ['Implied value', fmtUsd(row.implied_value_usd)],
      ['TVL base', fmtUsd(m.tvl_base_usd)],
      ['7d TVL signal', fmtPct(m.growth_pct)],
      ['Listed age', fmtAge(row.age_days)],
      ['Farm effort', m.farm_effort + ' / 5'],
      ['Chain footprint', m.chain_multiplier + '×'],
      ['Watchlist evidence', m.watchlist_multiplier + '×']
    ];
    return '<div class="detail-backdrop" data-close="true"></div><aside class="detail" role="dialog" aria-modal="true" aria-labelledby="detail-title">' +
      '<header class="detail-head"><div><p class="detail-overline">Rank #' + row.rank + ' · ' + (row.watchlist ? 'watchlist qualified' : 'early discovery') + '</p>' +
      '<h2 id="detail-title">' + esc(row.name) + '</h2><p class="detail-sub">' + esc(row.category || 'Other') + ' · ' + esc((row.chains || []).join(', ') || 'Chain not reported') + ' · no token markers in snapshot</p></div>' +
      '<button class="close" type="button" aria-label="Close protocol detail" data-close="true">×</button></header>' +
      '<div class="detail-body"><p class="thesis">' + esc(row.thesis) + '</p>' +
      '<section class="detail-section"><h3>Implied value breakdown</h3><div class="breakdown">' + metrics.map(function (x) { return '<div class="metric"><span>' + x[0] + '</span><b>' + esc(x[1]) + '</b></div>'; }).join('') + '</div>' +
      '<p class="formula-line">' + esc(m.formula) + '. ' + esc(m.funding_signal) + '</p></section>' +
      '<section class="detail-section"><h3>Concrete farm path</h3><ol class="steps">' + row.farm_steps.map(function (step) { return '<li>' + esc(step) + '</li>'; }).join('') + '</ol></section>' +
      '<section class="detail-section"><h3>Risk checks before acting</h3><ul class="risks">' + row.risks.map(function (risk) { return '<li>' + esc(risk) + '</li>'; }).join('') + '</ul></section></div></aside>';
  }
  function view() {
    var rows = sorted(filtered());
    var maxScore = Math.max.apply(null, DATA.rows.map(function (r) { return r.opportunity_score; })) || 1;
    var categories = Array.from(new Set(DATA.rows.map(function (r) { return r.category || 'Other'; }))).sort();
    var selected = DATA.rows.find(function (r) { return r.slug === state.selected; });
    var content = rows.length ? rows.map(function (r) { return rowHtml(r, maxScore); }).join('') :
      '<tr><td colspan="6"><div class="empty">No protocol matches this view.<br><button type="button" data-clear="true">Clear filters</button></div></td></tr>';
    return '<div class="shell">' +
      '<header class="topbar"><div class="brand"><span class="radar-mark" aria-hidden="true"></span><span>Token Radar<small>pre-token research terminal</small></span></div>' +
      '<div class="topmeta"><span class="live-dot" aria-hidden="true"></span><span>SNAPSHOT ' + esc(DATA.as_of) + '</span><span>·</span><span>' + esc(DATA.model_version) + '</span></div></header>' +
      '<section class="hero"><div><p class="eyebrow">Airdrop effort intelligence</p><h1>Find the <em>next protocol</em>, not the next narrative.</h1>' +
      '<p class="hero-copy">A transparent pre-token ranking that sizes an implied value from real protocol traction, then divides it by the practical effort to farm.</p></div>' +
      '<div class="method-chip"><strong>Read this first</strong>Score is an opportunity index, not a probability or promise. Every protocol gets the same model; token-bearing protocols are excluded.</div></section>' +
      '<section class="stats" aria-label="Radar summary"><div class="stat"><span>Eligible protocols</span><b>' + DATA.board_size + '</b></div>' +
      '<div class="stat accent"><span>Watchlist covered</span><b>' + DATA.watchlist_size + '/' + DATA.watchlist_size + '</b></div>' +
      '<div class="stat"><span>Early discoveries</span><b>' + DATA.early_size + '</b></div>' +
      '<div class="stat"><span>Live-token set aside</span><b>' + DATA.live_size + '</b></div></section>' +
      '<section class="toolbar" aria-label="Opportunity filters"><div class="field"><label for="search">Search protocols</label><input id="search" type="search" value="' + esc(state.query) + '" placeholder="Name, category, chain"></div>' +
      '<div class="field"><label for="category">Category</label><select id="category"><option value="all">All categories</option>' + categories.map(function (c) { return '<option value="' + esc(c) + '"' + (c === state.category ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('') + '</select></div>' +
      '<div class="field"><span>View</span><button class="filter-toggle" type="button" aria-pressed="' + state.watchlist + '" data-watch="true">★ Watchlist only</button></div>' +
      '<div class="toolbar-result">' + rows.length + ' of ' + DATA.board_size + ' opportunities</div></section>' +
      '<section class="board-grid"><div class="panel"><div class="panel-heading"><h2>Ranked opportunities</h2><span>Click a row for plan + risks</span></div><div class="table-wrap"><table><thead><tr>' +
      '<th>Rank</th><th>' + sortLabel('name', 'Protocol') + '</th><th>' + sortLabel('opportunity_score', 'Score') + '</th><th>' + sortLabel('tvl_usd', 'TVL') + '</th><th>' + sortLabel('change_7d', '7d') + '</th><th>' + sortLabel('implied_value_usd', 'Implied value') + '</th></tr></thead><tbody>' + content + '</tbody></table></div></div>' +
      '<aside class="side"><section class="panel"><h3>What drives score</h3><p>Higher sustained TVL, healthy 7d change, early-but-proven age, category fit, and chain reach raise implied value. More demanding flows lower the effort-adjusted score.</p><p class="formula">IMPLIED VALUE ÷ FARM EFFORT<br>= OPPORTUNITY SCORE</p><div class="legend"><div><i></i><span>Watchlist: passed the house size screen</span></div><div><i class="blue"></i><span>Early: below the house floor, found dynamically</span></div></div></section>' +
      '<section class="panel funding-note"><h3>Funding signal</h3><p>' + esc(DATA.funding_note) + '</p></section></aside></section>' +
      '</div>' + detailHtml(selected);
  }
  function render() {
    root.innerHTML = view();
    root.setAttribute('aria-busy', 'false');
    wire();
  }
  function open(slug) { state.selected = slug; writeHash(); render(); }
  function wire() {
    var search = document.getElementById('search');
    search.addEventListener('input', function () { state.query = search.value; writeHash(); render(); });
    document.getElementById('category').addEventListener('change', function (event) { state.category = event.target.value; writeHash(); render(); });
    root.querySelectorAll('[data-sort]').forEach(function (button) {
      button.addEventListener('click', function () { var key = button.getAttribute('data-sort'); state.direction = state.sort === key ? -state.direction : -1; state.sort = key; render(); });
    });
    root.querySelectorAll('[data-open]').forEach(function (row) {
      row.addEventListener('click', function () { open(row.getAttribute('data-open')); });
      row.addEventListener('keydown', function (event) { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); open(row.getAttribute('data-open')); } });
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
