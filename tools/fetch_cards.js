/*
 * fetch_cards.js — 從官方卡表 https://dmps.takaratomy.co.jp/card/ 抓取全部卡片 → tools/raw/cards.json
 *
 *   node tools/fetch_cards.js          (Node 18.14+)
 *   node tools/fetch_tw_text.js        (有新卡時，更新中文)
 *   node tools/build_card_info.js      (產生 js/card_info.js、js/tw_text.js)
 */
const fs = require('fs');
const path = require('path');

const BASE = 'https://dmps.takaratomy.co.jp';
const OUT = path.join(__dirname, 'raw', 'cards.json');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function retry(fn, n = 4) {
	let last;
	for (let i = 0; i < n; i++) {
		try { return await fn(); } catch (e) { last = e; await sleep(1000 * (i + 1)); }
	}
	throw last;
}

let cookie = '';
function keepCookie(res) {
	const list = typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : [];
	if (list.length) {
		const jar = {};
		cookie.split(/;\s*/).filter(Boolean).forEach((p) => { const i = p.indexOf('='); jar[p.slice(0, i)] = p.slice(i + 1); });
		list.forEach((c) => { const kv = c.split(';')[0]; const i = kv.indexOf('='); jar[kv.slice(0, i)] = kv.slice(i + 1); });
		cookie = Object.keys(jar).map((k) => k + '=' + jar[k]).join('; ');
	}
}
const headers = () => ({
	'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
	'X-Requested-With': 'XMLHttpRequest',
	'Referer': BASE + '/card/',
	'Origin': BASE,
	'User-Agent': 'Mozilla/5.0 (deckeditor card fetcher)',
	...(cookie ? { Cookie: cookie } : {}),
});

async function getToken() {
	const r = await fetch(BASE + '/api1.0/plays/token.json', { method: 'POST', headers: headers() });
	keepCookie(r);
	const j = await r.json();
	return j.csrf;
}

// 與官網搜尋表單相同的欄位 (缺欄位會回 404)
function formBody(csrf, limit, page) {
	const p = new URLSearchParams();
	p.append('freeword', '');
	for (let i = 1; i <= 7; i++) p.append('freeword_field[]', String(i));
	['culture[]', 'cost[]', 'rare[]', 'card_type[]'].forEach((k) => p.append(k, 'ALL'));
	p.append('twinpact', 'ALL');
	['keyword[]', 'sp_rare[]', 'cardset[]'].forEach((k) => p.append(k, 'ALL'));
	p.append('poerw_lower', ''); p.append('poerw_upper', '');
	['race[]', 'illustrator[]', 'voice_actor[]'].forEach((k) => p.append(k, 'ALL'));
	p.append('order', '');
	p.append('csrf', csrf); p.append('limit', String(limit)); p.append('page', String(page));
	return p.toString();
}

const KEEP = ['card_id', 'base_id', 'series', 'series_title', 'release_date', 'card_name', 'card_yomi',
	'card_type', 'rare', 'sp_rare', 'culture', 'race1', 'race2', 'race3', 'race4', 'cost', 'power_disp',
	'power_attacker', 'mana', 'keyword', 'evolution_source', 'body_text', 'flavor_text', 'illustrator',
	'voice_actor', 'limit_card', 'limit_card_ad', 'ban_card', 'related_cards', 'psychic_creature_related_cards',
	'super_dimensional_spell_related_cards', 'twinpact_related_cards', 'super_dimensional_zone_flag',
	'final_forbidden_field_flag', 'new_division'];

async function fetchAll() {
	let csrf = await getToken();
	const all = [];
	let total = null;
	for (let page = 1; page < 100; page++) {
		let r;
		for (let t = 0; t < 5; t++) {
			const res = await retry(() => fetch(BASE + '/api1.0/plays/search.json', { method: 'POST', headers: headers(), body: formBody(csrf, 200, page) }));
			keepCookie(res);
			const txt = await res.text();
			try { r = JSON.parse(txt); } catch (e) { throw new Error('search.json 回應異常 (HTTP ' + res.status + '): ' + txt.slice(0, 120)); }
			if (r.result === 0) { csrf = await getToken(); continue; }
			break;
		}
		if (!r || !r.cards) throw new Error('取得卡片失敗 page=' + page);
		if (total === null) total = r.number;
		if (!r.cards.length) break;
		all.push(...r.cards);
		console.log(`page ${page}: ${all.length}/${total}`);
		if (all.length >= total) break;
		await sleep(300);
	}
	return all;
}

(async () => {
	const raw = await fetchAll();
	const cards = raw.map((c) => { const o = {}; KEEP.forEach((k) => { if (c[k] !== null && c[k] !== undefined && c[k] !== '') o[k] = c[k]; }); return o; });
	fs.mkdirSync(path.dirname(OUT), { recursive: true });
	fs.writeFileSync(OUT, '[\n' + cards.map((c) => JSON.stringify(c)).join(',\n') + '\n]\n');
	console.log('已寫入', OUT, cards.length, '張（含各版本）');
	const ban = cards.filter((c) => c.ban_card);
	if (ban.length) console.log('注意：官網出現禁止卡，本站尚未處理：', ban.map((c) => c.card_name).join('、'));
})().catch((e) => { console.error(e); process.exit(1); });
