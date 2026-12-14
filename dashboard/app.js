/* Static, local-only Token Radar. data.js is generated beside this page; no request leaves the browser. */
(function () {
  'use strict';
  var DATA = window.RADAR;
  var root = document.getElementById('board');
  if (!DATA || !root) return;

  var state = { query: '', category: 'all', chain: 'all', watchlist: false, mode: 'pre', sort: 'implied_value_usd', direction: -1, selected: null, sandbox: false, comparing: false, compare: [], capture: 12, growthWeight: DATA.model.growth_weight, effortWeight: 1 };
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
    state.chain = p.get('ch') || 'all';
    state.watchlist = p.get('watch') === '1';
    state.mode = p.get('view') === 'live' ? 'live' : 'pre';
    state.selected = p.get('p');
  }
  function writeHash() {
    var p = new URLSearchParams();
    if (state.query) p.set('q', state.query);
    if (state.category !== 'all') p.set('c', state.category);
    if (state.chain !== 'all') p.set('ch', state.chain);
    if (state.watchlist) p.set('watch', '1');
    if (state.mode === 'live') p.set('view', 'live');
    if (state.selected) p.set('p', state.selected);
    history.replaceState(null, '', p.toString() ? '#' + p.toString() : window.location.pathname + window.location.search);
  }

  /* Search, category, chain and watchlist filters. The board's own rows stay ranked by implied value. */
  function applyFilters(rows) {
    var q = state.query.trim().toLowerCase();
    return (rows || DATA.rows).filter(function (row) {
      if (state.watchlist && !row.watchlist) return false;
      if (state.category !== 'all' && (row.category || 'Other') !== state.category) return false;
      if (state.chain !== 'all' && row.chains.join(' ').indexOf(state.chain) === -1) return false;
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
    var picked = state.compare.indexOf(row.slug) !== -1;
    var action = state.comparing ? ' data-pick="' + esc(row.slug) + '"' : ' data-open="' + esc(row.slug) + '"';
    return '<tr tabindex="0"' + action + (picked ? ' class="is-picked"' : '') + '>' +
      '<td class="rank">' + (picked ? '<span class="pick-dot" aria-hidden="true"></span>' : '') + row.rank + '</td>' +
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
      ['Chain footprint', m.chain_multiplier + '×', '']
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
  function liveFiltered() {
    var q = state.query.trim().toLowerCase();
    return DATA.live.filter(function (row) {
      if (state.category !== 'all' && (row.category || 'Other') !== state.category) return false;
      if (state.chain !== 'all' && row.chains.join(' ').indexOf(state.chain) === -1) return false;
      if (!q) return true;
      return [row.name, row.slug, row.category, row.chains.join(' ')].join(' ').toLowerCase().indexOf(q) !== -1;
    });
  }
  function liveRowHtml(row) {
    var growthClass = row.change_7d === null ? 'na' : row.change_7d >= 0 ? 'up' : 'down';
    return '<tr><td><div class="proto-name">' + esc(row.name) + '<span class="pill live">Live token</span></div>' +
      '<div class="proto-meta">' + esc(row.category || 'Other') + ' · ' + esc((row.chains || []).slice(0, 2).join(', ') || 'No chain listed') + '</div></td>' +
      '<td class="num">' + fmtUsd(row.tvl_usd) + '</td>' +
      '<td class="num delta ' + growthClass + '">' + fmtPct(row.change_7d) + '</td>' +
      '<td class="num">' + fmtUsd(row.mcap_usd) + '</td></tr>';
  }
  /* A visible split: the token-bearing protocols are browsable, not only counted. */
  function liveTable() {
    var rows = liveFiltered();
    var body = rows.length ? rows.map(liveRowHtml).join('') :
      '<tr><td colspan="4"><div class="empty"><strong>No live-token protocol matches this view.</strong><p>Clear the filters to see the set aside.</p><button type="button" data-clear="true">Clear filters</button></div></td></tr>';
    return '<div class="table-wrap"><table><thead><tr><th>Protocol</th><th class="ta-r">TVL</th><th class="ta-r">7d TVL</th><th class="ta-r">Market cap</th></tr></thead><tbody>' + body + '</tbody></table></div>';
  }
  function exportCsv() {
    var live = state.mode === 'live';
    var rows = live ? liveFiltered() : sortRows(applyFilters());
    var head = live ? ['name', 'category', 'chains', 'tvl_usd', 'change_7d', 'mcap_usd'] :
      ['rank', 'name', 'category', 'chains', 'tvl_usd', 'change_7d', 'implied_value_usd', 'opportunity_score'];
    var lines = [head.join(',')].concat(rows.map(function (r) {
      return head.map(function (k) {
        var v = Array.isArray(r[k]) ? r[k].join('|') : r[k];
        return '"' + String(v === null || v === undefined ? '' : v).replace(/"/g, '""') + '"';
      }).join(',');
    }));
    var blob = new Blob([lines.join('\n')], { type: 'text/csv' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = 'token-radar-' + state.mode + '.csv';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }
  function sandboxRows() {
    var base = DATA.model;
    return DATA.rows.map(function (r) {
      var m = r.model;
      var growth = 1 + (m.growth_multiplier - 1) * (state.growthWeight / base.growth_weight);
      var implied = Math.max(1, Math.round(r.tvl_usd * (state.capture / 100) * growth * m.age_multiplier * m.category_multiplier * m.chain_multiplier));
      var score = Math.max(1, Math.round(implied / Math.pow(m.farm_effort, state.effortWeight) / 100000));
      return { row: r, implied: implied, score: score };
    }).sort(function (a, b) { return b.implied - a.implied; }).slice(0, 10);
  }
  function sandboxBody() {
    return sandboxRows().map(function (x, i) {
      return '<tr><td class="rank">' + (i + 1) + '</td><td><div class="proto-name">' + esc(x.row.name) + '</div><div class="proto-meta">' + esc(x.row.category || 'Other') + ' · effort ' + x.row.model.farm_effort + '</div></td>' +
        '<td class="num implied">' + fmtUsd(x.implied) + '</td><td class="num">' + x.score + '</td></tr>';
    }).join('');
  }
  /* Sensitivity view only: the submitted board keeps the fixed model. */
  function sandboxPanel() {
    return '<section class="panel sandbox" id="sandbox"><div class="panel-head"><div><h2>Model sandbox</h2><p>Move the inputs and recompute the top 10. The submitted board keeps the fixed model; this is a sensitivity check.</p></div>' +
      '<button class="ghost" type="button" data-sandbox-close="true">Close</button></div>' +
      '<div class="sandbox-controls"><label>Capture rate <b data-out="capture">' + state.capture + '%</b><input type="range" min="6" max="20" step="1" value="' + state.capture + '" data-ctl="capture"></label>' +
      '<label>Growth weight <b data-out="growthWeight">' + state.growthWeight.toFixed(2) + '</b><input type="range" min="0" max="0.7" step="0.05" value="' + state.growthWeight + '" data-ctl="growthWeight"></label>' +
      '<label>Effort exponent <b data-out="effortWeight">' + state.effortWeight.toFixed(2) + '</b><input type="range" min="0.5" max="1.5" step="0.1" value="' + state.effortWeight + '" data-ctl="effortWeight"></label></div>' +
      '<div class="table-wrap"><table><thead><tr><th>#</th><th>Protocol</th><th class="ta-r">Implied value</th><th class="ta-r">Farm score</th></tr></thead><tbody id="sandbox-rows">' + sandboxBody() + '</tbody></table></div></section>';
  }
  function compareView(a, b) {
    function side(row) {
      var m = row.model;
      var metrics = [
        ['Implied value', fmtUsd(row.implied_value_usd)],
        ['TVL', fmtUsd(row.tvl_usd)],
        ['7d TVL', fmtPct(row.change_7d)],
        ['Listed age', fmtAge(row.age_days)],
        ['Farm effort', m.farm_effort + ' / 5'],
        ['Farm score', row.opportunity_score]
      ];
      return '<div class="cmp-col"><p class="overline">Rank #' + row.rank + ' · ' + (row.watchlist ? 'watchlist qualified' : 'early discovery') + '</p>' +
        '<h3>' + esc(row.name) + '</h3><p class="proto-meta">' + esc(row.category || 'Other') + ' · ' + esc((row.chains || []).join(', ') || 'No chain listed') + '</p>' +
        '<div class="cmp-metrics">' + metrics.map(function (x) {
          return '<div class="cmp-metric"><span>' + x[0] + '</span><b>' + esc(x[1]) + '</b></div>';
        }).join('') + '</div>' +
        '<p class="cmp-thesis">' + esc(row.thesis) + '</p>' +
        '<h4>First farm steps</h4><ol class="cmp-steps">' + row.farm_steps.slice(0, 3).map(function (step) { return '<li>' + esc(step) + '</li>'; }).join('') + '</ol></div>';
    }
    return '<section class="panel compare"><div class="panel-head"><div><h2>Compare</h2><p>Two protocols, one model, side by side.</p></div>' +
      '<button class="ghost" type="button" data-compare-close="true">Close</button></div><div class="cmp-cols">' + side(a) + side(b) + '</div></section>';
  }

  function renderBoard() {
    var live = state.mode === 'live';
    var rows = sortRows(applyFilters());
    var liveRows = liveFiltered();
    var maxScore = Math.max.apply(null, DATA.rows.map(function (r) { return r.opportunity_score; })) || 1;
    var categories = Array.from(new Set(DATA.rows.map(function (r) { return r.category || 'Other'; }))).sort();
    var chains = Array.from(new Set(DATA.rows.reduce(function (all, r) { return all.concat(r.chains); }, []))).sort();
    var selected = DATA.rows.find(function (r) { return r.slug === state.selected; });
    var cmpA = DATA.rows.find(function (r) { return r.slug === state.compare[0]; });
    var cmpB = DATA.rows.find(function (r) { return r.slug === state.compare[1]; });
    var comparing = state.comparing && !live;
    var showCompare = comparing && cmpA && cmpB;
    var content = rows.length ? rows.map(function (r) { return rowHtml(r, maxScore); }).join('') :
      '<tr><td colspan="6"><div class="empty"><strong>No protocol matches this view.</strong><p>Clear the filters to return to the full board.</p><button type="button" data-clear="true">Clear filters</button></div></td></tr>';
    var preTable = '<div class="table-wrap"><table><thead><tr>' +
      '<th><span class="sort-btn">Rank</span></th><th>' + sortLabel('name', 'Protocol') + '</th><th class="ta-r">' + sortLabel('implied_value_usd', 'Implied value') + '</th><th class="ta-r">' + sortLabel('tvl_usd', 'TVL') + '</th><th class="ta-r">' + sortLabel('change_7d', '7d TVL') + '</th><th class="ta-r">' + sortLabel('opportunity_score', 'Farm score') + '</th></tr></thead><tbody>' + content + '</tbody></table></div>';
    return '<header class="topbar"><div class="topbar-inner"><div class="brand"><span class="mark" aria-hidden="true"></span><span><span class="brand-name">Token Radar</span><span class="brand-sub">pre-token research desk</span></span></div>' +
      '<div class="snapshot"><span class="chip-live"><i class="pulse" aria-hidden="true"></i>Local snapshot</span><span class="sep" aria-hidden="true"></span><span><b>' + esc(DATA.as_of) + '</b></span><span>·</span><span>' + esc(DATA.model_version) + '</span></div></div></header>' +
      '<div class="app"><section class="hero"><div><p class="eyebrow">Pre-token protocol research</p><h1>Which protocol is <span class="accent">worth farming next</span>.</h1>' +
      '<p class="lede">Every protocol in the sealed DefiLlama snapshot, ranked by one effort-adjusted implied value. No funding claims, no launch dates, no name list.</p></div>' +
      '<aside class="method"><div class="method-head"><h2>How the ranking works</h2><span class="tag">Effort-adjusted</span></div>' +
      '<div class="equation"><b>Implied value</b><span>÷</span><b class="eq-amber">Farm effort</b><span>=</span><b>Farm score</b></div>' +
      '<p>TVL, 7d growth, age stage, category and chain footprint set the implied value; farm effort divides it into the score. One model for every row, no name list.</p></aside></section>' +
      '<section class="stats" aria-label="Radar summary"><div class="stat cyan"><div class="stat-label">Protocols ranked</div><div class="stat-value">' + DATA.board_size + '</div><div class="stat-note">' + DATA.watchlist_size + ' watchlist + ' + DATA.early_size + ' early</div></div>' +
      '<div class="stat"><div class="stat-label">Watchlist covered</div><div class="stat-value">' + DATA.watchlist_size + '/' + DATA.watchlist_size + '</div><div class="stat-note">every house watchlist slug</div></div>' +
      '<div class="stat amber"><div class="stat-label">Live-token set aside</div><div class="stat-value">' + DATA.live_size + '</div><div class="stat-note">browsable in the live view</div></div>' +
      '<div class="stat"><div class="stat-label">House watchlist floor</div><div class="stat-value">' + fmtUsd(DATA.floor_usd) + '</div><div class="stat-note">TVL, no token recorded</div></div></section>' +
      '<section class="console" aria-label="Opportunity filters"><label class="search"><svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><circle cx="7" cy="7" r="4.5" stroke="currentColor" stroke-width="1.4"></circle><path d="M10.5 10.5 14 14" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"></path></svg><input id="search" type="search" value="' + esc(state.query) + '" placeholder="Search name, category or chain" aria-label="Search protocols"></label>' +
      '<label class="select"><select id="category" aria-label="Filter by category"><option value="all">All categories</option>' + categories.map(function (c) { return '<option value="' + esc(c) + '"' + (c === state.category ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('') + '</select></label>' +
      '<label class="select"><select id="chain" aria-label="Filter by chain"><option value="all">All chains</option>' + chains.map(function (c) { return '<option value="' + esc(c) + '"' + (c === state.chain ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('') + '</select></label>' +
      '<button class="toggle" type="button" aria-pressed="' + !live + '" data-mode="pre"><i class="dot" aria-hidden="true"></i>Pre-token<span class="count">' + DATA.board_size + '</span></button>' +
      '<button class="toggle" type="button" aria-pressed="' + live + '" data-mode="live"><i class="dot" aria-hidden="true"></i>Live tokens<span class="count">' + DATA.live_size + '</span></button>' +
      (!live ? '<button class="toggle" type="button" aria-pressed="' + state.watchlist + '" data-watch="true"><i class="dot" aria-hidden="true"></i>Watchlist only<span class="count">' + DATA.watchlist_size + '</span></button>' : '') +
      (!live ? '<button class="ghost" type="button" data-comparing="true" aria-pressed="' + state.comparing + '">Compare</button>' : '') +
      '<button class="ghost" type="button" data-sandbox="true" aria-pressed="' + state.sandbox + '">Sandbox</button>' +
      '<button class="ghost" type="button" data-csv="true">CSV</button>' +
      '<span class="result">' + (live ? '<b>' + liveRows.length + '</b> of ' + DATA.live_size + ' live tokens' : '<b>' + rows.length + '</b> of ' + DATA.board_size + ' ranked') + '</span></section>' +
      (state.sandbox ? sandboxPanel() : '') +
      (showCompare ? compareView(cmpA, cmpB) :
      '<section class="board"><div class="panel"><div class="panel-head"><div><h2>' + (live ? 'Live tokens (set aside)' : (comparing ? 'Pick two protocols' : 'Ranked opportunities')) + '</h2><p>' + (live ? 'Token-bearing protocols from the same snapshot, outside the pre-token ranking.' : (comparing ? (state.compare.length ? state.compare.length + ' of 2 selected — click a row to remove or add.' : 'Click two rows to line their values and farm plans up side by side.') : 'Default order is implied value, highest first. Click a row for the full ledger, farm plan and risks.')) + '</p></div>' +
      '<div class="panel-legend">' + (live ? '<span><i class="dot amber"></i>Token markers recorded</span>' : '<span><i class="dot"></i>Watchlist</span><span><i class="dot amber"></i>Early</span>') + '</div></div>' + (live ? liveTable() : preTable) + '</div></section>') +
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
    document.getElementById('chain').addEventListener('change', function (event) { state.chain = event.target.value; writeHash(); render(); });
    root.querySelectorAll('[data-mode]').forEach(function (button) {
      button.addEventListener('click', function () { state.mode = button.getAttribute('data-mode'); state.selected = null; writeHash(); render(); });
    });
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
    root.querySelectorAll('[data-pick]').forEach(function (row) {
      function pick() {
        var slug = row.getAttribute('data-pick');
        var at = state.compare.indexOf(slug);
        if (at !== -1) state.compare.splice(at, 1);
        else if (state.compare.length < 2) state.compare.push(slug);
        else { state.compare.shift(); state.compare.push(slug); }
        render();
      }
      row.addEventListener('click', pick);
      row.addEventListener('keydown', function (event) { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); pick(); } });
    });
    var comparing = root.querySelector('[data-comparing]');
    if (comparing) comparing.addEventListener('click', function () { state.comparing = !state.comparing; state.compare = []; state.selected = null; render(); });
    var compareClose = root.querySelector('[data-compare-close]');
    if (compareClose) compareClose.addEventListener('click', function () { state.comparing = false; state.compare = []; render(); });
    var watch = root.querySelector('[data-watch]');
    if (watch) watch.addEventListener('click', function () { state.watchlist = !state.watchlist; writeHash(); render(); });
    var sandbox = root.querySelector('[data-sandbox]');
    if (sandbox) sandbox.addEventListener('click', function () { state.sandbox = !state.sandbox; render(); });
    var closeSandbox = root.querySelector('[data-sandbox-close]');
    if (closeSandbox) closeSandbox.addEventListener('click', function () { state.sandbox = false; render(); });
    root.querySelectorAll('[data-ctl]').forEach(function (input) {
      input.addEventListener('input', function () {
        var key = input.getAttribute('data-ctl');
        state[key] = Number(input.value);
        var out = root.querySelector('[data-out="' + key + '"]');
        if (out) out.textContent = key === 'capture' ? input.value + '%' : Number(input.value).toFixed(2);
        var body = document.getElementById('sandbox-rows');
        if (body) body.innerHTML = sandboxBody();
      });
    });
    var csv = root.querySelector('[data-csv]');
    if (csv) csv.addEventListener('click', exportCsv);
    root.querySelectorAll('[data-close]').forEach(function (button) { button.addEventListener('click', function () { state.selected = null; writeHash(); render(); }); });
    var clear = root.querySelector('[data-clear]');
    if (clear) clear.addEventListener('click', function () { state.query = ''; state.category = 'all'; state.chain = 'all'; state.watchlist = false; writeHash(); render(); });
  }
  readHash();
  render();
  window.addEventListener('keydown', function (event) {
    if (event.key !== 'Escape') return;
    if (state.selected) { state.selected = null; writeHash(); render(); }
    else if (state.comparing) { state.comparing = false; state.compare = []; render(); }
    else if (state.sandbox) { state.sandbox = false; render(); }
  });
}());
