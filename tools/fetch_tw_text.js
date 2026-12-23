/*
 * fetch_tw_text.js
 * 從「簡易決鬥王卡牌效果搜尋器」(台灣決鬥王社群工具) 取得繁體中文效果文字,
 * 依卡名比對 tools/raw/cards.json 內的卡片,輸出 tools/raw/tw_text.json。
 *   https://duelmasterscardsearchtaiwan.onrender.com/  (API: /api/v2/carddata)
 *
 * 用法 (Node 18+;請先執行過 node tools/fetch_cards.js):
 *   node tools/fetch_tw_text.js
 *
 * 說明:
 *  - 這是實體卡 Duel Masters 的台灣中文效果;DM PLAY'S 的卡若與實體卡同名就能對上。
 *  - 比對方式: 卡名 NFKC 正規化 + 去空白。對不上的(多半是 PLAY'S 專用卡)維持日文。
 *  - 關鍵字(ブロッカー、W・ブレイカー 等)台灣版本來就保留日文,不需另外翻譯。
 *  - 該站在 Render 免費方案,第一次請求可能要等一下 (冷啟動)。
 */
const fs = require('fs');
const path = require('path');

const SRC = 'https://duelmasterscardsearchtaiwan.onrender.com/api/v2/carddata';
const CARD_INFO = path.join(__dirname, 'raw', 'cards.json');
const OUT = path.join(__dirname, 'raw', 'tw_text.json');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const norm = (s) => String(s || '').normalize('NFKC').replace(/\s+/g, '');

async function getJson(url) {
	let last;
	for (let i = 0; i < 4; i++) {
		try {
			const ctl = new AbortController();
			const t = setTimeout(() => ctl.abort(), 90000);
			const r = await fetch(url, { signal: ctl.signal, headers: { 'User-Agent': 'Mozilla/5.0 (deckeditor)' } });
			clearTimeout(t);
			if (!r.ok) throw new Error('HTTP ' + r.status);
			return await r.json();
		} catch (e) { last = e; console.log('重試…', e.message || e); await sleep(3000 * (i + 1)); }
	}
	throw last;
}

(async () => {
	if (!fs.existsSync(CARD_INFO)) { console.error('找不到 tools/raw/cards.json,請先執行 node tools/fetch_cards.js'); process.exit(1); }
	const cards = JSON.parse(fs.readFileSync(CARD_INFO, 'utf8'));
	const names = [...new Set(cards.map((c) => c.card_name))];

	console.log('下載中文資料…(第一次可能要等 30~60 秒)');
	const data = await getJson(SRC);
	console.log('取得', data.length, '筆');

	// 正規化名稱 -> 最短(最接近原名)的資料
	const map = new Map();
	data.forEach((d) => {
		const k = norm(d.name);
		const cur = map.get(k);
		if (!cur || d.name.length < cur.name.length) map.set(k, d);
	});

	const out = {};
	const miss = [];
	names.forEach((n) => {
		const k = norm(n);
		const d = map.get(k);
		if (!d || !d.wdata) { miss.push(n); return; }
		const halves = d.wdata.map((w) => (w.sp || []).filter(Boolean)).filter((a) => a.length);
		if (!halves.length) { miss.push(n); return; }
		out[k] = halves;
	});

	fs.writeFileSync(OUT, JSON.stringify(out));
	console.log(`已寫入 ${OUT}: 對上 ${Object.keys(out).length} / ${names.length} 張卡名`);
	if (miss.length) console.log('未對上(維持日文)前 25 筆:', miss.slice(0, 25).join(' | '));
})().catch((e) => { console.error(e); process.exit(1); });
