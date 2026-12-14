// Token Radar turns the sealed DefiLlama snapshot into a transparent, pre-token opportunity board.
// It deliberately does not claim private funding, points, allocations, or launch dates: none of those
// exist in the input. Every score below is reproducible from the ten supplied protocol fields.

export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

export interface ModelConstants {
  tvl_capture_rate: number;
  growth_floor: number;
  growth_cap: number;
  growth_weight: number;
  chain_bonus_per_chain: number;
  max_chain_bonus: number;
  watchlist_bonus: number;
  unknown_age_days: number;
}

export const MODEL: ModelConstants = {
  tvl_capture_rate: 0.12,
  growth_floor: -50,
  growth_cap: 100,
  growth_weight: 0.35,
  chain_bonus_per_chain: 0.035,
  max_chain_bonus: 0.14,
  watchlist_bonus: 0.08,
  unknown_age_days: 365,
};

export const MODEL_VERSION = 'radar-2.1-effort-adjusted';
export const MIN_BOARD_ROWS = 100;
export const MAX_BOARD_ROWS = 4000;
const DAY_MS = 86_400_000;

export interface ValueBreakdown {
  tvl_base_usd: number;
  growth_pct: number;
  growth_multiplier: number;
  age_days: number | null;
  age_multiplier: number;
  category_multiplier: number;
  chain_multiplier: number;
  watchlist_multiplier: number;
  farm_effort: number;
  funding_signal: string;
  formula: string;
}

export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  watchlist: boolean;
  age_days: number | null;
  implied_value_usd: number;
  opportunity_score: number;
  model: ValueBreakdown;
  thesis: string;
  risks: string[];
  farm_steps: string[];
}

export type RadarRow = BoardRow;

export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  protocols_total: number;
  set_aside_size: number;
  funding_note: string;
  rows: RadarRow[];
  live: LiveRow[];
}

export class SnapshotError extends Error {
  constructor(message: string) { super(message); this.name = 'SnapshotError'; }
}

function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

const round = (n: number, digits = 4): number => Math.round(n * 10 ** digits) / 10 ** digits;
const clamp = (n: number, min: number, max: number): number => Math.min(max, Math.max(min, n));

export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const asOfMs = Date.parse(`${asOf}T00:00:00Z`);
  const listedMs = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(asOfMs) || !Number.isFinite(listedMs)) return null;
  return Math.max(0, Math.floor((asOfMs - listedMs) / DAY_MS));
}

/** A token is present if any of DefiLlama's three token markers is present. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

const VERSIONED = /\s(?:v\d+(?:\.\d+)?|\d+\.\d+)$/i;
const DERIVATIVE_NAME = /\b(?:wrapped|staked|staking)\b/i;
const DERIVATIVE_CATEGORIES = new Set([
  'bridge', 'canonical bridge', 'cross chain bridge', 'liquid staking', 'liquid restaking',
  'restaked btc', 'stablecoin wrapper', 'cex',
]);

/**
 * Dynamic candidate rule, based solely on a record's token markers, category and name shape. This
 * removes known token wrappers/exchanges without a curated protocol-name list.
 */
export function isRankable(p: SnapshotProtocol): boolean {
  const category = (p.category ?? '').trim().toLowerCase();
  return isPreToken(p) && !DERIVATIVE_CATEGORIES.has(category) && !VERSIONED.test(p.name) && !DERIVATIVE_NAME.test(p.name);
}

function categoryMultiplier(category: string | null): number {
  const c = (category ?? '').toLowerCase();
  if (/(chain|decentralized ai|ai agents)/.test(c)) return 1.16;
  if (/(derivative|perpetual|option|prediction)/.test(c)) return 1.12;
  if (/(dex|lending|cdp|yield|liquidity)/.test(c)) return 1.08;
  if (/(rwa|stablecoin issuer|payments)/.test(c)) return 1.04;
  if (/(risk curator|allocator|collateral)/.test(c)) return 0.96;
  return 1;
}

function ageMultiplier(age: number | null, unknownAge: number): number {
  const d = age ?? unknownAge;
  if (d < 30) return 0.76;
  if (d < 120) return 1.2;
  if (d < 540) return 1.14;
  if (d < 1_095) return 1.02;
  return 0.88;
}

function effortFor(p: SnapshotProtocol, age: number | null): number {
  const c = (p.category ?? '').toLowerCase();
  let effort = 1.7;
  if (/(dex|leveraged|derivative|option|prediction)/.test(c)) effort += 1.15;
  else if (/(lending|cdp|yield|rwa|stablecoin)/.test(c)) effort += 0.7;
  else if (/(chain|ai agents)/.test(c)) effort += 0.35;
  else effort += 0.55;
  effort += Math.min(Math.max(p.chains.length - 1, 0), 4) * 0.14;
  if ((age ?? 365) < 120) effort += 0.25;
  if (p.tvl_usd < 20_000_000) effort += 0.2;
  return round(effort, 2);
}

export function impliedValue(protocol: SnapshotProtocol, asOf: string, model: ModelConstants, watched = false): { implied: number; score: number; breakdown: ValueBreakdown; age: number | null } {
  const age = ageDays(asOf, protocol.listed_at);
  const growthPct = clamp(finite(protocol.change_7d, 0), model.growth_floor, model.growth_cap);
  const growthMultiplier = 1 + (growthPct / 100) * model.growth_weight;
  const ageMultiplierValue = ageMultiplier(age, model.unknown_age_days);
  const categoryMultiplierValue = categoryMultiplier(protocol.category);
  const chainMultiplier = 1 + Math.min(Math.max(protocol.chains.length - 1, 0) * model.chain_bonus_per_chain, model.max_chain_bonus);
  // The watchlist is the house's coverage floor, not a value signal: it never multiplies the value.
  const watchlistMultiplier = 1;
  const tvlBase = Math.max(1, protocol.tvl_usd * model.tvl_capture_rate);
  const implied = Math.max(1, Math.round(tvlBase * growthMultiplier * ageMultiplierValue * categoryMultiplierValue * chainMultiplier * watchlistMultiplier));
  const effort = effortFor(protocol, age);
  const score = Math.max(1, Math.round((implied / effort) / 100_000));
  const breakdown: ValueBreakdown = {
    tvl_base_usd: Math.round(tvlBase), growth_pct: growthPct, growth_multiplier: round(growthMultiplier), age_days: age,
    age_multiplier: round(ageMultiplierValue), category_multiplier: round(categoryMultiplierValue), chain_multiplier: round(chainMultiplier),
    watchlist_multiplier: round(watchlistMultiplier), farm_effort: effort,
    funding_signal: 'No funding field in sealed snapshot — no funding credit applied.',
    formula: 'TVL × capture × growth × age stage × category × chain footprint ÷ farm effort',
  };
  return { implied, score, breakdown, age };
}

function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> { return new Map(protocols.map((p) => [p.slug, p])); }
function primaryChain(p: SnapshotProtocol): string { return p.chains[0] ?? 'the protocol’s primary chain'; }
function capitalFor(p: SnapshotProtocol): number { return p.tvl_usd >= 1_000_000_000 ? 150 : p.tvl_usd >= 200_000_000 ? 100 : p.tvl_usd >= 50_000_000 ? 75 : 40; }
function holdDaysFor(age: number | null): number { return age !== null && age < 120 ? 45 : age !== null && age < 540 ? 35 : 28; }

function protocolAction(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  if (/(lending|cdp|collateral)/.test(c)) return `Supply $${capital} of USDC (or the protocol’s supported stablecoin) to ${p.name} on ${chain}; save the deposit transaction hash.`;
  if (/(dex|liquidity|yield|farm)/.test(c)) return `Swap a small amount on ${p.name}, then add about $${capital} to its most liquid non-incentivized pool on ${chain}; record both transaction hashes.`;
  if (/(derivative|perpetual|option)/.test(c)) return `Deposit no more than $${capital} as collateral on ${p.name} and place one low-leverage or hedged trade on ${chain}; do not chase volume.`;
  if (/prediction/.test(c)) return `Fund ${p.name} with about $${capital} on ${chain} and place one small, informed market position; keep the settlement record.`;
  if (/(chain|ai agents)/.test(c)) return `Connect a fresh wallet to ${p.name} on ${chain}, complete one core onchain action, and retain the transaction hash and timestamp.`;
  if (/(risk curator|allocator)/.test(c)) return `Deposit about $${capital} into one ${p.name} vault on ${chain}, confirm the share receipt, and avoid unverified third-party vault links.`;
  if (/(rwa|stablecoin issuer|payments)/.test(c)) return `Mint, deposit, or make one supported payment of about $${capital} through ${p.name} on ${chain}; retain the receipt and asset contract.`;
  return `Use ${p.name}'s documented core flow on ${chain} with at most $${capital}, then save the transaction hash and position receipt.`;
}

function stepText(text: string, cost: string, time: string): string {
  const step = `${text} Cost: ${cost}. Time: ${time}.`;
  if (step.length < 20) return `${step} Record the action in your farm log.`;
  return step.length <= 600 ? step : `${step.slice(0, 596)}...`;
}

/** Six concrete, category-aware actions derived only from the row's own fields. */
export function farmSteps(p: SnapshotProtocol, age: number | null): string[] {
  const chain = primaryChain(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  return [
    stepText(`Open ${p.name} only from its official domain, verify that ${chain} is selected, and use a fresh wallet with a separate spending limit.`, 'a few dollars of gas', '5–10 minutes'),
    stepText('Before depositing, read the displayed asset, withdrawal rule, and approval amount; reject any request for your seed phrase or an unlimited approval you do not understand.', 'no capital required', '5 minutes'),
    stepText(protocolAction(p, capital, chain), `$${capital} maximum capital plus gas`, '10–20 minutes'),
    stepText(`Return once per week for ${Math.ceil(hold / 7)} weeks and make one normal ${p.category ?? 'protocol'} action rather than artificial churn; log every hash and date.`, 'network gas only', '5–10 minutes per week'),
    stepText(`Keep the qualifying position open for at least ${hold} days unless contract, liquidity, or depeg risk changes; reassess before adding more capital.`, `the $${capital} position remains exposed`, `${hold} days`),
    stepText(`Check ${p.name}'s own app and verified social/account pages for points, eligibility, or claims; never pay a third party to “activate” an airdrop.`, 'free to check', '5 minutes'),
    stepText('When finished, withdraw through the same official interface, revoke unused token approvals, and preserve your farm log for any future eligibility review.', 'withdrawal gas', '10 minutes'),
  ];
}

function risksFor(p: SnapshotProtocol, age: number | null): string[] {
  const c = (p.category ?? '').toLowerCase();
  const risks = ['No token, points program, allocation, or launch is confirmed by this snapshot.', 'Smart-contract, oracle, and liquidity risk remain even for a small position.'];
  if (/(dex|liquidity|yield|farm)/.test(c)) risks.push('Liquidity provision can incur impermanent loss and may have volatile pool incentives.');
  if (/(derivative|perpetual|option)/.test(c)) risks.push('Margin positions can liquidate; use low leverage or a hedge if you use the product at all.');
  if (/(lending|cdp|collateral)/.test(c)) risks.push('Collateral and stablecoin positions can face liquidation, depeg, or withdrawal-queue risk.');
  if ((age ?? 0) < 120) risks.push('The short listed history increases operational and contract-change uncertainty.');
  if (p.chains.length > 3) risks.push('Multi-chain access adds bridge, network-selection, and approval-management risk.');
  return risks;
}

function thesisFor(p: SnapshotProtocol, watched: boolean, age: number | null): string {
  const growth = p.change_7d === null ? 'unreported 7-day TVL' : `${p.change_7d >= 0 ? '+' : ''}${p.change_7d.toFixed(1)}% 7-day TVL`;
  const stage = age === null ? 'an unknown listed age' : `${age} days of listed history`;
  return `${watched ? 'Watchlist-qualified' : 'Early discovery'} pre-token ${p.category ?? 'protocol'} with ${growth}, ${stage}, and ${p.chains.length || 1} tracked chain${p.chains.length === 1 ? '' : 's'}.`;
}

/** Every eligible pre-token protocol is considered; board size stays inside the kit's 100–4000 range. */
export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): BoardRow[] {
  const index = bySlug(snapshot.protocols);
  const watch = new Set(snapshot.watchlist);
  const chosen = new Map<string, SnapshotProtocol>();
  for (const slug of snapshot.watchlist) {
    const protocol = index.get(slug);
    if (protocol) chosen.set(slug, protocol);
  }
  for (const p of snapshot.protocols) if (isRankable(p)) chosen.set(p.slug, p);
  const scored = [...chosen.values()].map((p) => {
    const watched = watch.has(p.slug);
    const modelled = impliedValue(p, snapshot.as_of, model, watched);
    return { p, watched, ...modelled };
  });
  // The gate ranks by implied value: ranks ascend only while implied_value_usd does not rise.
  scored.sort((a, b) => b.implied - a.implied || b.score - a.score || a.p.slug.localeCompare(b.p.slug));
  return scored.slice(0, MAX_BOARD_ROWS).map((s, i) => ({
    rank: i + 1, slug: s.p.slug, name: s.p.name, category: s.p.category, chains: s.p.chains,
    tvl_usd: s.p.tvl_usd, change_7d: s.p.change_7d, mcap_usd: s.p.mcap_usd, listed_at: s.p.listed_at,
    gecko_id: s.p.gecko_id, symbol: s.p.symbol, token_status: 'pre-token', watchlist: s.watched,
    age_days: s.age, implied_value_usd: s.implied, opportunity_score: s.score, model: s.breakdown,
    thesis: thesisFor(s.p, s.watched, s.age), risks: risksFor(s.p, s.age), farm_steps: farmSteps(s.p, s.age),
  }));
}

export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols.filter((p) => !isPreToken(p) && (p.category ?? '').toLowerCase() !== 'cex')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd).slice(0, 30)
    .map((p) => ({ slug: p.slug, name: p.name, category: p.category, chains: p.chains, tvl_usd: p.tvl_usd, mcap_usd: p.mcap_usd, change_7d: p.change_7d }));
}

export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const board = buildBoard(snapshot, model);
  const live = liveRows(snapshot);
  return { board, radar: { as_of: snapshot.as_of, source: snapshot.source, floor_usd: snapshot.floor_usd, model, model_version: MODEL_VERSION, watchlist_size: snapshot.watchlist.length, board_size: board.length, early_size: board.filter((r) => !r.watchlist).length, live_size: live.length, protocols_total: snapshot.protocols.length, set_aside_size: snapshot.protocols.length - board.length - live.length, funding_note: 'The sealed snapshot has no funding field. Token Radar assigns no invented funding score or funding claim.', rows: board, live } };
}

export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { throw new SnapshotError('snapshot.json is not JSON'); }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols) || !Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has malformed protocols or watchlist');
  const protocols = o.protocols.map((value, i) => {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new SnapshotError(`snapshot protocol ${i} is not an object`);
    const p = value as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) throw new SnapshotError(`snapshot protocol ${i} lacks a slug, name or TVL`);
    return { slug: p.slug, name: p.name, category: typeof p.category === 'string' ? p.category : null, chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [], tvl_usd: p.tvl_usd, change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null, mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null, listed_at: typeof p.listed_at === 'string' ? p.listed_at : null, gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null, symbol: typeof p.symbol === 'string' ? p.symbol : null };
  });
  return { as_of: o.as_of, source: o.source, floor_usd: o.floor_usd, protocols, watchlist: o.watchlist as string[] };
}

/** Gate invariants: watchlist coverage, contiguous ranks, score ordering, usable steps, and real USD values. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  if (board.length < MIN_BOARD_ROWS || board.length > MAX_BOARD_ROWS) return `board has ${board.length} rows, outside ${MIN_BOARD_ROWS}..${MAX_BOARD_ROWS}`;
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((slug) => !slugs.has(slug));
  if (missing.length) return `board misses ${missing.length} watchlist slugs: ${missing.slice(0, 5).join(', ')}`;
  for (let i = 0; i < board.length; i++) {
    const row = board[i]!;
    if (row.rank !== i + 1) return `row ${i} has rank ${row.rank}`;
    if (i > 0 && row.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
    if (!Number.isSafeInteger(row.implied_value_usd) || row.implied_value_usd <= 0) return `${row.slug} has invalid implied value`;
    if (!Number.isSafeInteger(row.opportunity_score) || row.opportunity_score <= 0) return `${row.slug} has invalid opportunity score`;
    if (row.farm_steps.length < 3 || row.farm_steps.length > 12) return `${row.slug} has ${row.farm_steps.length} farm steps`;
    if (row.farm_steps.some((step) => step.length < 20 || step.length > 600)) return `${row.slug} has an invalid farm-step length`;
  }
  return null;
}

export function dataScript(radar: RadarData): string { return `window.RADAR=${JSON.stringify(radar)};\n`; }
