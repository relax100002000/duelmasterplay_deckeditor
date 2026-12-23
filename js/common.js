/*
	index.html 與 search/index.html 共用：常數、卡片索引、卡圖、構築規則、Deck Code 解析
	(先載入 card_info.js、tw_text.js 再載入本檔)
*/

const MAIN_MAX = 40;	// 剛好 40 張
const SUB_MAX = 8;	// 超次元ゾーン 0～8 張

const CIV_LIST = ["光", "水", "闇", "火", "自然", "無色"];
const CIV_HEX = { "光": "#d9b400", "水": "#2b84d6", "闇": "#555555", "火": "#d9432b", "自然": "#2f9d4a", "無色": "#a0a0a0" };
const GROUP_LIST = ["クリーチャー", "進化クリーチャー", "ツインパクト", "呪文", "クロスギア", "城", "フィールド", "サイキック", "ドラグハート"];
const GROUP_HEX = { "クリーチャー": "#5b7a3a", "進化クリーチャー": "#c77400", "ツインパクト": "#7b3fa0", "呪文": "#3a5f9a", "クロスギア": "#8a6a2f", "城": "#8d8d8d", "フィールド": "#a8324a", "サイキック": "#1f8a8a", "ドラグハート": "#b8860b" };
const FORMAT_NAME = { "new": "New Division", "all": "All Division" };
const LIMIT_DATE = "2026/12/16";	// DP殿堂與 New Division 依此日公告

const DECK_LIST_KEY = "DMPSDeckNameList";
const DECK_KEY_PREFIX = "DMPS_deck_";
const COMMENT_SUFFIX = "_DMPScomment";

var cardById = {};		// ID → cardData 列
var cardByName = {};	// 正規化卡名 (含聯名卡別名) → 列
var artToId = {};		// 版本卡號 → ID
var setByCode = {};
const ART = 14;	// 牌組列才有：所選版本的卡號

(function() {
	SET_LIST.forEach(function(x) { setByCode[x[0]] = x; });
	cardData.forEach(function(c) {
		cardById[c[ID]] = c;
		cardByName[nameKey(c[NAME])] = c;
		ALT_ART[c[ID]].forEach(function(v) {
			artToId[v[0]] = c[ID];
			if(v[4]) cardByName[nameKey(v[4])] = c;
		});
	});
})();

function escapeHtml(s)
{
	return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

// 全形／半形、大小寫、空白統一 (搜尋與卡名比對用)
function nameKey(s) { return String(s).normalize("NFKC").toLowerCase().replace(/[‘’`]/g, "'").replace(/[“”]/g, "\"").replace(/\s+/g, " ").trim(); }
function splitList(s) { return s ? s.split("|") : []; }
function civList(c) { return splitList(c[CIV]); }
function raceList(c) { return splitList(c[RACE]); }
function groupOf(c)
{
	var k = c[KIND];
	if(/サイキック/.test(k)) return "サイキック";
	if(/ドラグハート/.test(k)) return "ドラグハート";
	if(/クロスギア/.test(k)) return "クロスギア";
	if(/フィールド|禁断の鼓動/.test(k)) return "フィールド";
	if(k == "進化クリーチャー" || k == "ツインパクト" || k == "呪文" || k == "城") return k;
	return "クリーチャー";
}
function isSub(c) { var g = groupOf(c); return g == "サイキック" || g == "ドラグハート"; }
function zoneOf(c) { return isSub(c) ? "sub" : "main"; }
function hasTrigger(c) { return splitList(c[KEYWORD]).some(function(k) { return k == "S・トリガー" || k == "スーパー・S・トリガー"; }) || /◇(スーパー・)?S・トリガー/.test(c[TEXT]); }
function twOf(c) { return (typeof twText != "undefined" && twText[c[ID]]) || null; }

function setLabel(code) { var s = setByCode[code]; return !s ? code : code == s[1] ? code : "[" + code + "] " + s[1]; }

/* ========================================================= */
/*  Card image (text placeholder when the image cannot load)  */
/* ========================================================= */

var placeholderCache = {};
var failedSrc = {};
var srcCard = {};	// 圖片網址 → 卡 (讀取失敗時做文字卡用)

function deckCardId(row) { return row[ART] || row[ID]; }

function artRow(card)
{
	var pid = deckCardId(card), v = ALT_ART[card[ID]];
	for(var i = 0; i < v.length; i++) if(v[i][0] == pid) return v[i];
	return v[0];
}

function artLabel(a) { return a[1] + (a[2] ? " " + a[2] : "") + (a[3] ? "・" + a[3] : "") + (a[4] ? "・" + a[4] : ""); }

function artSrc(card, art)
{
	var src = IMG_BASE + art[0] + ".png";
	srcCard[src] = card;
	return failedSrc[src] ? makePlaceholder(card) : src;
}

function cardImgSrc(card) { return card ? artSrc(card, artRow(card)) : "img/empty.jpg"; }

document.addEventListener('error', function(e) {
	var img = e.target;
	if(!img || img.tagName !== 'IMG') return;
	var src = img.getAttribute('src') || "";
	if(src.indexOf(IMG_BASE) != 0) return;
	if(img.classList.contains("rel-thumb")) { img.style.display = "none"; return; }
	failedSrc[src] = true;
	if(srcCard[src]) img.setAttribute('src', makePlaceholder(srcCard[src]));
}, true);

function makePlaceholder(card)
{
	if(placeholderCache[card[ID]]) return placeholderCache[card[ID]];
	var civs = civList(card), w = 332 / (civs.length || 1);
	var t = function(y, fs, fill, s) { return "<text x='180' y='" + y + "' font-size='" + fs + "' font-family='sans-serif' font-weight='bold' text-anchor='middle' fill='" + fill + "'>" + escapeHtml(s) + "</text>"; };
	var svg = "<svg xmlns='http://www.w3.org/2000/svg' width='360' height='504' viewBox='0 0 360 504'><rect width='360' height='504' rx='18' fill='#111'/>" +
		civs.map(function(k, i) { return "<rect x='" + (14 + i * w) + "' y='14' width='" + w + "' height='476' fill='" + CIV_HEX[k] + "'/>"; }).join("") +
		"<rect x='26' y='84' width='308' height='270' rx='10' fill='#fff' opacity='0.92'/>" + t(62, 34, "#fff", card[COST] === "" ? "" : "コスト " + card[COST]);
	var name = card[NAME].split("/").reduce(function(a, p) { return a.concat(p.match(/.{1,9}/g) || []); }, []).slice(0, 7);
	name.forEach(function(l, i) { svg += t(230 + (i - (name.length - 1) / 2) * 38, 31, "#222", l); });
	svg += t(400, 24, "#fff", card[KIND]) + t(460, 36, "#fff", card[POWER]) + "</svg>";
	return placeholderCache[card[ID]] = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
}

/* 背面・合體後等關聯卡：官網卡表只有圖片，沒有文字資料 */
function relThumbs(c)
{
	return splitList(c[REL]).map(function(i) {
		return "<img class='rel-thumb' loading='lazy' data-src='" + IMG_BASE + i + ".png' src='" + IMG_BASE + i + ".png' alt='' title='點一下放大'>";
	}).join("");
}
function spellCards(c) { return splitList(c[SPELL]).map(function(i) { return cardById[i]; }).filter(function(x) { return x; }); }

/* ========================================================= */
/*  構築規則                                                   */
/* ========================================================= */

// 不能用於目前環境的理由；可以用回傳 ""
function illegalReason(c, fmt) { return fmt == "new" && !c[ND] ? "New Division 不能使用" : ""; }

function isRestricted(c) { return c[CAP] == 1; }
function capLabel(c) { return c[CAP] == 1 ? "殿堂（1 張）" : c[CAP] > 4 ? "張數不限" : ""; }
function countById(id, arr) { return arr.filter(function(c) { return c[ID] == id; }).length; }

// 加不進去的理由 (只擋張數)；可以加回傳 ""
function limitReason(c, main, sub)
{
	var z = isSub(c) ? sub : main;
	if(countById(c[ID], z) >= c[CAP]) return isRestricted(c) ? "『" + c[NAME] + "』只能放 1 張" : "同名卡最多 " + c[CAP] + " 張";
	if(z.length >= (isSub(c) ? SUB_MAX : MAIN_MAX)) return isSub(c) ? "超次元ゾーン最多 " + SUB_MAX + " 張" : "主牌組最多 " + MAIN_MAX + " 張";
	return "";
}

function deckWarnings(fmt, main, sub)
{
	var w = [], all = main.concat(sub);
	if(!all.length) return w;
	if(main.length < MAIN_MAX) w.push("主牌組還差 " + (MAIN_MAX - main.length) + " 張（剛好 " + MAIN_MAX + " 張）");
	var bad = all.filter(function(c) { return illegalReason(c, fmt); }).length;
	if(bad) w.push("New Division 不能使用的卡 " + bad + " 張（紫色虛線框）");
	var seen = {};
	all.forEach(function(c) {
		if(seen[c[ID]]) return;
		seen[c[ID]] = 1;
		if(countById(c[ID], all) > c[CAP]) w.push("『" + c[NAME] + "』超過張數上限（" + c[CAP] + " 張）");
	});
	return w;
}

/* ========================================================= */
/*  Sort helpers                                              */
/* ========================================================= */

function groupIdx(c) { return GROUP_LIST.indexOf(groupOf(c)); }
// 單色依文明順序，多色在後
function civIdx(c) { var l = civList(c); return (l.length > 1 ? 10 * l.length : 0) + CIV_LIST.indexOf(l[0]); }
function costNum(c) { return c[COST] === "" ? 999999 : (parseInt(c[COST], 10) || 0); }
function powerNum(c) { return c[POWER] === "" ? -1 : (parseInt(c[POWER], 10) || 0); }
function cmpText(a, b) { return a < b ? -1 : (a > b ? 1 : 0); }
function cmpDeck(a, b)
{
	return costNum(a) - costNum(b) || civIdx(a) - civIdx(b) || groupIdx(a) - groupIdx(b) || cmpText(a[NAME], b[NAME]) || cmpText(a[ID], b[ID]) || cmpText(deckCardId(a), deckCardId(b));
}

/* ========================================================= */
/*  効果文字                                                   */
/* ========================================================= */

const HR = "<hr style='margin:5px 0;border:0;border-top:1px dashed #999;'>";
const MARK = { "【SST】": "スーパー・S・トリガー", "【MT】": "マーシャル・タッチ", "【HF】": "ホーリー・フィールド", "【HR】": "返霊", "【SV】": "サバイバー", "【Km】": "ナイト・マジック", "【P】": "キズナ" };

function formatText(t)
{
	return t.split("【LINE】").map(function(half) {
		return half.trim().split("\n").map(function(line) {
			var icon = line.charAt(0) == "◇";
			var s = escapeHtml(icon ? line.slice(1) : line).replace(/【[A-Za-z0-9]+】/g, function(m) { return "<b style='color:#c2185b'" + (MARK[m] ? " title='" + MARK[m] + "'" : "") + ">" + m + "</b>"; });
			return icon ? "<i class='tk'>" + s.trim() + "</i>" : s;
		}).join("<br>");
	}).join(HR);
}

function twHtml(c)
{
	var t = twOf(c);
	return t ? "<b>中文</b>（台灣實體卡的敘述，和 PLAY'S 版效果可能不同）<br>" + t.map(function(h) { return h.map(escapeHtml).join("<br>"); }).join(HR) : "";
}

/* ========================================================= */
/*  Deck Code                                                 */
/* ========================================================= */

/* 支援的格式:
 *   format,new / main,27600,27600,... / sub,...      (本站 Deck Code)
 *   mdeck,.. / sdeck,..、base64 的「卡號*張數」        (2026/12 以前的舊版)
 *   4 カード名、4x カード名                            (文字牌表)
 * 卡片放哪一區由種類決定 */
function parseCode(text)
{
	var r = { fmt: "", main: [], sub: [], unknown: [] };
	text = String(text || "").replace(/\r/g, "").trim();
	var put = function(c, n) { for(; n > 0; n--) r[zoneOf(c)].push(c); };
	if(/^[A-Za-z0-9+\/]{8,}={0,2}$/.test(text) && !/^\d+$/.test(text))
	{
		try {
			var old = atob(text);
			if(/^\d+\*\d+(,\d+\*\d+)*$/.test(old)) text = old.split(",").map(function(x) { var p = x.split("*"); return p[1] + " " + p[0]; }).join("\n");
		} catch(e) {}
	}
	text.split("\n").forEach(function(line) {
		line = line.trim();
		if(!line || /^\/\//.test(line) || /^\[.*\]$/.test(line)) return;
		var m = line.match(/^format\s*[,:]\s*(new|all)\b/i);
		if(m) { r.fmt = m[1].toLowerCase(); return; }
		m = line.match(/^(?:main|sub|mdeck|sdeck)\s*(?:[,:]|$)/i);
		if(m) { line = line.slice(m[0].length).trim(); if(!line) return; }
		var c = cardByName[nameKey(line)];
		if(c) { put(c, 1); return; }
		m = line.match(/^(\d+)\s*[x×]?\s+(.+)$/i);
		if(m)
		{
			c = cardFromCode(m[2].trim()) || cardByName[nameKey(m[2])];
			if(c) put(c, Math.min(+m[1], MAIN_MAX)); else r.unknown.push(m[2]);
			return;
		}
		line.split(",").forEach(function(p) {
			p = p.trim();
			if(!p) return;
			var c2 = cardFromCode(p);
			if(c2) put(c2, 1); else r.unknown.push(p);
		});
	});
	return r;
}

function withArt(card, key)
{
	if(!card || !key || artToId[key] != card[ID]) return card;
	var c = cardById[card[ID]];
	if(key == c[ID]) return c;
	c = c.slice();
	c[ART] = key;
	return c;
}

// Deck Code の 1 項目 (版本卡號) → 牌組列
function cardFromCode(code) { return artToId[code] ? withArt(cardById[artToId[code]], code) : null; }

function makeCode(fmt, main, sub) { return ["format," + fmt, ["main"].concat(main.map(deckCardId)).join(","), ["sub"].concat(sub.map(deckCardId)).join(",")].join("\n"); }

/* 舊版 (2026/12 以前的兩個頁面) 存的牌組，第一次開啟時轉到共用的牌組清單。舊資料保留不刪 */
(function migrateOldDecks() {
	try {
		if(localStorage.getItem("DMPS_migrated")) return;
		var names = JSON.parse(localStorage.getItem(DECK_LIST_KEY) || "[]");
		var add = function(name, text, fmt) {
			var r = parseCode(text), n = name;
			if(!r.main.length && !r.sub.length) return;
			for(var i = 2; names.indexOf(n) != -1; i++) n = name + " (" + i + ")";
			localStorage.setItem(DECK_KEY_PREFIX + n, makeCode(fmt == "all" ? "all" : "new", r.main.sort(cmpDeck), r.sub.sort(cmpDeck)));
			names.push(n);
		};
		var a = JSON.parse(localStorage.getItem("dmps_decks") || "{}"), b = JSON.parse(localStorage.getItem("dmw_decks") || "{}");
		Object.keys(a).forEach(function(n) { add(n, a[n].map(function(p) { return p[1] + " " + p[0]; }).join("\n"), localStorage.getItem("dmps_division")); });
		Object.keys(b).forEach(function(n) { add(n, b[n], localStorage.getItem("dmw_division")); });
		localStorage.setItem(DECK_LIST_KEY, JSON.stringify(names));
		localStorage.setItem("DMPS_migrated", "1");
	} catch(e) {}
})();
