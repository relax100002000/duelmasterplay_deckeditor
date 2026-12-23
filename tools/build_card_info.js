/*
 * build_card_info.js — tools/raw/ の官網原始資料 → js/card_info.js、js/tw_text.js
 *
 *   node tools/fetch_cards.js      (→ tools/raw/cards.json)
 *   node tools/fetch_tw_text.js    (→ tools/raw/tw_text.json，可省略)
 *   node tools/build_card_info.js
 *
 * 同名卡合併為一種；「（このカードは《X》として扱う）」的聯名卡併入 X，當成 X 的其他版本。
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const RAW = path.join(__dirname, 'raw');

const cards = JSON.parse(fs.readFileSync(path.join(RAW, 'cards.json'), 'utf8'));
const twFile = path.join(RAW, 'tw_text.json');
const tw = fs.existsSync(twFile) ? JSON.parse(fs.readFileSync(twFile, 'utf8')) : {};
const date = fs.statSync(path.join(RAW, 'cards.json')).mtime.toLocaleDateString('sv-SE');

// 官網用【禁断文字】X【／禁断文字】標記特殊字型，去掉標記只留文字
const clean = (s) => String(s || '').replace(/【[／]?(?:デ・スザーク|禁断文字|最終禁断文字画像)】/g, '').replace(/【=V=】/g, '=V=').replace(/\t/g, '');
const nameOf = (c) => clean(c.card_name).replace(/_+$/, '').replace(/\s+/g, ' ').trim();
const key = (n) => n.normalize('NFKC').replace(/\s+/g, '');
const twKey = (c) => c.card_name.normalize('NFKC').replace(/\s+/g, '');
const val = (x) => (x === undefined || x === null || x === '-' ? '' : String(x).trim());
const CIVS = ['光', '水', '闇', '火', '自然', '無色'];

// 官網漏填生物側費用／力量的ツインパクト，依卡圖補上 (2026/12/23 確認)
const COST_FIX = {
	2993000: 7, 1998000: 6, 1901000: 6, 2001000: 5, 1949000: 7, 2005000: 5, 1930000: 3, 1982000: 6, 1911000: 3,
	1935000: 6, 1954000: 4, 1960000: 6, 1979000: 7, 1988000: 5, 2020000: 4, 1916000: 3, 1942000: 5, 1966000: 3
};
const POWER_FIX = { 2993000: '9000' };

const groups = new Map();
const aliasOf = (c) => { const m = (c.body_text || '').match(/（このカードは《(.+?)》として扱う）/); return m ? key(clean(m[1])) : ''; };
cards.forEach((c) => {
	const k = aliasOf(c) || key(nameOf(c));
	if (!groups.has(k)) groups.set(k, []);
	groups.get(k).push(c);
});

const cardIds = new Map();	// 版本 card_id → 代表 card_id
const out = [], alt = {}, twOut = {}, series = {};
cards.forEach((c) => { if (!series[c.series]) series[c.series] = [c.series_title, c.release_date]; });

groups.forEach((list) => {
	const own = list.filter((c) => !aliasOf(c));
	if (!own.length) throw new Error('找不到本體：' + list[0].card_name);
	const normal = own.filter((c) => c.sp_rare === 'ノーマル');
	const asc = (normal.length ? normal : own).slice().sort((a, b) => a.release_date - b.release_date || a.card_id - b.card_id);
	const first = asc[0], last = asc[asc.length - 1];
	const pick = (f) => { for (const c of [last].concat(asc.slice().reverse(), own)) { const v = f(c); if (v !== '') return v; } return ''; };
	const races = pick((c) => [c.race1, c.race2, c.race3, c.race4].map(val).filter(Boolean).join('|'));
	const power = pick((c) => (val(c.power_disp) ? val(c.power_disp) + (val(c.power_attacker) ? '+' : '') : ''));
	const limit = Math.max(0, ...list.map((c) => c.limit_card_ad || 0));
	const rel = [];
	own.concat().sort((a, b) => (a === first ? -1 : b === first ? 1 : 0)).slice(0, 1).forEach((c) => {
		[c.related_cards, c.psychic_creature_related_cards].forEach((s) => String(s || '').split(',').forEach((i) => { if (/^\d+$/.test(i) && +i !== c.card_id && !rel.includes(i)) rel.push(i); }));
	});
	const spells = [...new Set(own.flatMap((c) => String(c.super_dimensional_spell_related_cards || '').split(',')).filter(Boolean))];
	list.forEach((c) => cardIds.set(String(c.card_id), String(first.card_id)));
	const row = [String(first.card_id), nameOf(last), clean(val(last.card_yomi) || pick((c) => val(c.card_yomi))), CIVS.filter((k) => last.culture.includes(k)).join('|'),
		last.card_type.trim(), races, pick((c) => val(c.cost)) || String(COST_FIX[first.card_id] || ''), power || POWER_FIX[first.card_id] || '', clean(pick((c) => (c.body_text || '').trim())).replace(/[ 　]*\n/g, '\n'),
		[...new Set(own.flatMap((c) => String(c.keyword || '').split(',').map((s) => s.trim())))].filter((s) => s && s !== '-').join('|'),
		limit || 4, list.some((c) => +c.new_division === 1) ? 1 : 0, rel, spells];
	row.order = Math.max(...list.map((c) => c.release_date)) * 1e8;
	out.push(row);
	// 版本：代表版在最前，其餘新 → 舊
	alt[row[0]] = [first].concat(list.filter((c) => c !== first).sort((a, b) => b.release_date - a.release_date || b.card_id - a.card_id))
		.map((c) => { const a = [String(c.card_id), c.series, val(c.rare), c.sp_rare === 'ノーマル' ? '' : c.sp_rare]; if (nameOf(c) !== row[1] && aliasOf(c)) a.push(nameOf(c)); return a; });
	const t = own.map((c) => tw[twKey(c)]).filter(Boolean)[0];
	if (t) twOut[row[0]] = t;
});

// 關聯卡：有收錄的指到代表卡，沒收錄的（背面、合體後）保留圖片編號
out.forEach((r) => {
	r[12] = r[12].filter((i) => cardIds.get(i) !== r[0]).join('|');
	r[13] = [...new Set(r[13].map((i) => cardIds.get(i)).filter((i) => i && i !== r[0]))].join('|');
});
const pos = new Map(); cards.forEach((c, i) => { const k = cardIds.get(String(c.card_id)); if (!pos.has(k)) pos.set(k, i); });
out.sort((a, b) => pos.get(a[0]) - pos.get(b[0]));	// 官網順序 (新 → 舊)

const head = `/*
	DUEL MASTERS PLAY'S card data
	source: https://dmps.takaratomy.co.jp/card/
	built: ${date} (${out.length} cards / ${cards.length} printings)
	regenerate: node tools/fetch_cards.js → node tools/build_card_info.js（勿手改）
	© TOMY/Wizards of the Coast/Shogakukan
*/

const ID = 0;	// 最早的一般版卡號 (官網 card_id)
const NAME = 1;
const YOMI = 2;
const CIV = 3;	// 文明 (| 區隔)
const KIND = 4;	// カードタイプ
const RACE = 5;	// 種族 (| 區隔)
const COST = 6;
const POWER = 7;	// 結尾 + = 會變動
const TEXT = 8;	// 【LINE】= ツインパクト分隔
const KEYWORD = 9;	// (| 區隔)
const CAP = 10;	// 同名上限：4、1 (DP殿堂等)、40 (不限)
const ND = 11;	// 1 = New Division 可用
const REL = 12;	// 背面／合體後等關聯卡的圖片編號 (| 區隔)
const SPELL = 13;	// 關聯的超次元呪文等 (| 區隔的 ID)

const DATA_DATE = "${date.replace(/-/g, '/')}";
const PRINTINGS = ${cards.length};
const IMG_BASE = "https://dmps.takaratomy.co.jp/card/img/card/";

`;
const order = Object.keys(series).sort((a, b) => (a === 'プライズ') - (b === 'プライズ') || series[b][1] - series[a][1] || 0);
const js = head +
	'// [代碼, 商品名] 新 → 舊\nconst SET_LIST = [\n' + order.map((s) => '\t' + JSON.stringify([s, series[s][0]])).join(',\n') + '\n];\n\n' +
	'const cardData = [\n' + out.map((r) => JSON.stringify(r)).join(',\n') + '\n];\n\n' +
	'// ID → [[版本卡號, 商品代碼, レアリティ, 特殊版, 別名], ...]\nconst ALT_ART = {\n' + out.map((r) => JSON.stringify(r[0]) + ':' + JSON.stringify(alt[r[0]])).join(',\n') + '\n};\n';
fs.writeFileSync(path.join(ROOT, 'js', 'card_info.js'), js);
fs.writeFileSync(path.join(ROOT, 'js', 'tw_text.js'), '// 台灣實體卡中文效果（依卡名比對，由 tools/build_card_info.js 產生）。來源: duelmasterscardsearchtaiwan.onrender.com\nconst twText = {\n' +
	out.filter((r) => twOut[r[0]]).map((r) => JSON.stringify(r[0]) + ':' + JSON.stringify(twOut[r[0]])).join(',\n') + '\n};\n');
console.log(out.length + ' 種 / ' + cards.length + ' 版本，New Division ' + out.filter((r) => r[11]).length + ' 種，中文 ' + Object.keys(twOut).length + ' 種');
