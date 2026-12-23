/*
	DUEL MASTERS PLAY'S Deck Builder
	based on WIXOSS_deckeditor / SVE_deckeditor

	加卡時只擋張數；New Division 不能用的卡只提示、不阻擋。
*/

const PAGE_SIZE = 10;

const DARK_KEY = "dmps_dark_mode";
const FORMAT_KEY = "DMPS_format";

var rdeckArr = [];
var page = 0;

var mainArr = [];
var subArr = [];
var format = "new";	// new / all

var deckNamelist = [];

var costobj = null, civobj = null, typeobj = null;

/* ========================================================= */
/*  Init                                                      */
/* ========================================================= */

// function.js is loaded before jQuery, so wait for DOMContentLoaded instead of $(document).ready
window.addEventListener('DOMContentLoaded', function() {
	buildFilterControls();
	buildDeckSlots();
	buildResultSlots();
	buildCharts();
	showInfotable(null);

	document.getElementById('fileinput').addEventListener('change', readSingleFile, false);
	document.getElementById('commentFileinput').addEventListener('change', readSingleCommentFile, false);

	$("#textsearch").keydown(function(event) {
		if(event.keyCode == 13) search();
	});
	$(".filter-select, #onlyUsable, #onlyTrigger").change(search);
	var f = "";
	try { f = localStorage.getItem(FORMAT_KEY) || ""; } catch(e) {}
	setFormat(FORMAT_NAME[f] ? f : "new", true);

	onloaddeck();
	showAlldeck();
	search();
	updateDarkModeButton();
	applyDarkModeImages();
});

function hideInfo()
{
	$('#cardinformation').css('visibility', 'hidden');
}

const RARITY_LIST = ["C", "UC", "R", "VR", "SR", "LEG", "MAS", "VIC", "PS", "KDL", "MHZ", "PEX"];

function fillSelect(sel, all, list, labelFn)
{
	var str = "<option value=\"0\">" + all + "</option>";
	for(var i = 0; i < list.length; i++) str += "<option value=\"" + escapeHtml(list[i]) + "\">" + escapeHtml(labelFn ? labelFn(list[i]) : list[i]) + "</option>";
	$(sel).html(str);
}

function buildFilterControls()
{
	var chk = function(id, cls, label, on, color) {
		return "<input type='checkbox' id='" + id + "' class='" + cls + "'" + (on ? " checked" : "") + "><span onclick='clickSpan(this)'>" +
			(color ? "<i class='color-chip' style='background:" + color + "'></i>" : "") + label + " </span>&ensp;";
	};
	$("#groupBox").html(GROUP_LIST.map(function(g, i) { return chk("g_" + i, "group-check", g, true); }).join(""));
	$("#civBox").html(CIV_LIST.map(function(k, i) { return chk("k_" + i, "civ-check", k, true, CIV_HEX[k]); }).join(""));
	$("#costBox").html([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(function(n) { return chk("cost_" + n, "cost-check", n == 10 ? "10+" : n, true); }).join(""));

	var races = {}, keys = {};
	cardData.forEach(function(c) {
		raceList(c).forEach(function(t) { races[t] = (races[t] || 0) + 1; });
		splitList(c[KEYWORD]).forEach(function(t) { keys[t] = (keys[t] || 0) + 1; });
	});
	var byCount = function(o) { return Object.keys(o).sort(function(a, b) { return o[b] - o[a]; }); };
	fillSelect("#selectRace", "--全部種族--", byCount(races));
	fillSelect("#selectKeyword", "--全部キーワード--", byCount(keys));
	fillSelect("#selectRarity", "--全部レアリティ--", RARITY_LIST);
	fillSelect("#selectProduct", "--全部收錄彈--", SET_LIST.map(function(x) { return x[0]; }), setLabel);
}

/* ========================================================= */
/*  Slots                                                     */
/* ========================================================= */

function slotImg(zone, idx, w, h)
{
	return "<img id=\"" + zone + "_" + idx + "\" class=\"deck-slot\" width=\"" + w + "px\" height=\"" + h + "px\" src=\"img/empty.jpg\" alt=\"\"" +
		" onmouseover=\"onmouseShow(this, 'deck');\"" +
		" onclick=\"delDeck('" + zone + "', " + idx + ");\"" +
		" oncontextmenu=\"addCopy('" + zone + "', this); return false;\">";
}

function buildDeckSlots()
{
	buildSlots("main", MAIN_MAX);
	buildSlots("sub", SUB_MAX);
}

function buildSlots(zone, n)
{
	var str = "";
	for(var i = 0; i < n; i++)
	{
		str += slotImg(zone, i, 86, 120);
		if(i % 10 == 9 && i != n - 1) str += "<br>";
	}
	$("#" + zone + "Zone").html(str);
}

function buildResultSlots()
{
	var i, s0 = "", s1 = "";
	for(i = 0; i < PAGE_SIZE; i++)
	{
		var tag = "<img id=\"rdeck_" + i + "\" class=\"deck-slot\" onmouseover=\"onmouseShow(this, 'search');\" onclick=\"addDeck(this)\" oncontextmenu=\"addDeck(this); return false;\" alt=\"\" height=\"172px\" width=\"123px\" src=\"img/empty.jpg\"> ";
		if(i < PAGE_SIZE / 2) s0 += tag; else s1 += tag;
	}
	$("#resultRow0").html(s0);
	$("#resultRow1").html(s1);
}

/* ========================================================= */
/*  Search                                                    */
/* ========================================================= */

var hayCache = {};
function haystack(c)
{
	if(hayCache[c[ID]]) return hayCache[c[ID]];
	return hayCache[c[ID]] = nameKey([c[NAME], c[YOMI], c[KIND], civList(c).join(""), c[RACE], c[KEYWORD], c[TEXT].replace(/\n/g, " "),
		(twOf(c) || []).map(function(h) { return h.join(" "); }).join(" "),
		ALT_ART[c[ID]].map(function(a) { return a[0] + " " + (a[4] || ""); }).join(" ")].join(" "));
}

function checkedOf(cls, list)
{
	return $(cls).toArray().filter(function(x) { return x.checked; }).map(function(x) { return list ? list[+x.id.split("_")[1]] : x.id.split("_")[1]; });
}

function search(keepPage)
{
	// "..." 內的空白視為同一個關鍵字；開頭 - 為排除
	var keywords = (nameKey($("#textsearch").val()).match(/-?"[^"]+"|[^\s"]+/g) || []).map(function(k) {
		var not = k.length > 1 && k.charAt(0) == "-";
		return { not: not, k: (not ? k.slice(1) : k).replace(/"/g, "") };
	});
	var val = {};
	$(".filter-select").each(function() { val[this.id] = $(this).val(); });
	var groups = checkedOf(".group-check", GROUP_LIST), civs = checkedOf(".civ-check", CIV_LIST), costs = checkedOf(".cost-check");
	var onlyUsable = $("#onlyUsable").prop("checked"), onlyTrigger = $("#onlyTrigger").prop("checked");

	rdeckArr = cardData.filter(function(c) {
		if(groups.indexOf(groupOf(c)) == -1) return false;
		var cl = civList(c), has = function(k) { return civs.indexOf(k) != -1; };
		if(!cl.some(has)) return false;
		if(val.selectCivMode == "only" && !cl.every(has)) return false;
		if(val.selectCivMode == "mono" && cl.length != 1) return false;
		if(val.selectCivMode == "multi" && cl.length < 2) return false;
		if(c[COST] !== "" && costs.indexOf(String(Math.min(costNum(c), 10))) == -1) return false;
		if(val.selectRace != "0" && raceList(c).indexOf(val.selectRace) == -1) return false;
		if(val.selectKeyword != "0" && splitList(c[KEYWORD]).indexOf(val.selectKeyword) == -1) return false;
		if((val.selectProduct != "0" || val.selectRarity != "0") && !ALT_ART[c[ID]].some(function(a) {
			return (val.selectProduct == "0" || a[1] == val.selectProduct) && (val.selectRarity == "0" || a[2] == val.selectRarity);
		})) return false;
		if(onlyTrigger && !hasTrigger(c)) return false;
		if(onlyUsable && illegalReason(c, format)) return false;
		if(!keywords.length) return true;
		var hay = haystack(c);
		return keywords.every(function(k) { return (hay.indexOf(k.k) != -1) != k.not; });
	});

	// cardData 為新→舊；Array.sort 為穩定排序，同值時維持原順序
	var sorters = {
		"cost": function(a, b) { return costNum(a) - costNum(b) || groupIdx(a) - groupIdx(b); },
		"name": function(a, b) { return cmpText(a[YOMI] || a[NAME], b[YOMI] || b[NAME]); },
		"civ": function(a, b) { return civIdx(a) - civIdx(b) || costNum(a) - costNum(b); },
		"power": function(a, b) { return powerNum(b) - powerNum(a); }
	};
	var sort = $("#selectSort").val();
	if(sort == "old") rdeckArr.reverse();
	else if(sorters[sort]) rdeckArr.sort(sorters[sort]);

	if(keepPage !== true) page = 0;
	page = Math.min(page, Math.max(0, Math.ceil(rdeckArr.length / PAGE_SIZE) - 1));
	showrdeck();
}

function checkall()
{
	$("#filterBox input[type=checkbox]").not("#onlyUsable, #onlyTrigger").prop("checked", true);
}

function uncheckall()
{
	$("#filterBox input[type=checkbox]").prop("checked", false);
	$("#textsearch").val("");
	$(".filter-select").each(function() { this.selectedIndex = 0; });
}

function clickSpan(x)
{
	var cb = $(x).prev("input");
	cb.prop("checked", cb.attr("type") == "radio" ? true : !cb.prop("checked")).change();
}

function showrdeck()
{
	for(var i = 0; i < PAGE_SIZE; i++)
	{
		var c = rdeckArr[page * PAGE_SIZE + i];
		$("#rdeck_" + i).attr("src", c ? cardImgSrc(c) : "img/empty.jpg").attr("alt", c ? c[ID] : "").toggleClass("restricted", !!c && isRestricted(c)).toggleClass("illegal", !!c && !!illegalReason(c, format));
	}
	applyDarkModeImages();
	$("#totalCard").html(rdeckArr.length);
	$("#pageInput").val(rdeckArr.length ? page + 1 : 0);
	$("#pageMax").text(Math.ceil(rdeckArr.length / PAGE_SIZE));
}

function changePage(x)
{
	var maxPage = Math.max(0, Math.ceil(rdeckArr.length / PAGE_SIZE) - 1);
	if(x == "back") page = (page > 0) ? page - 1 : maxPage;
	else page = (page < maxPage) ? page + 1 : 0;
	showrdeck();
}

function gotoPage(v)
{
	var maxPage = Math.max(0, Math.ceil(rdeckArr.length / PAGE_SIZE) - 1);
	page = Math.max(0, Math.min(maxPage, (parseInt(v, 10) || 1) - 1));
	showrdeck();
}

/* ========================================================= */
/*  Add / Delete                                              */
/* ========================================================= */

var toastTimer = null;
function toast(msg)
{
	var el = document.getElementById("dmpsToast");
	if(!el)
	{
		el = document.createElement("div");
		el.id = "dmpsToast";
		el.style.cssText = "position:fixed;left:50%;top:18px;transform:translateX(-50%);background:rgba(40,40,40,0.92);color:#fff;padding:8px 16px;border-radius:8px;z-index:10001;font-size:14px;pointer-events:none;transition:opacity .2s;max-width:80vw;";
		document.body.appendChild(el);
	}
	el.textContent = msg;
	el.style.opacity = "1";
	clearTimeout(toastTimer);
	toastTimer = setTimeout(function(){ el.style.opacity = "0"; }, 2600);
}

function addDeck(x)
{
	var c = cardById[x.alt];
	if(c) addRow(withArt(c, pendingArtKey));
}

function addCopy(zone, x)
{
	var row = zoneArr(zone)[+x.id.split("_")[1]];
	if(row) addRow(row);
}

function addRow(row)
{
	var why = limitReason(row, mainArr, subArr);
	if(why) { toast(why); return false; }
	var bad = illegalReason(row, format);
	var arr = zoneArr(zoneOf(row));
	arr.push(row);
	arr.sort(cmpDeck);
	deckChanged();
	if(bad) toast("⚠ " + row[NAME] + "：" + bad);
	return true;
}

// 預覽裡關聯呪文的按鈕
function addById(id) { if(addRow(cardById[id])) toast("已加入：" + cardById[id][NAME] ); }

function setFormat(f, init)
{
	format = f;
	$("#selectFormat").val(f);
	if(init) return;
	try { localStorage.setItem(FORMAT_KEY, f); } catch(e) {}
	showAlldeck();
	search();
}

function delDeck(zone, idx)
{
	var arr = zoneArr(zone);
	if(idx >= arr.length) return;
	// ALT＋點牌組的卡：替換這一張的卡圖（不刪除）
	if(window.event && window.event.altKey)
	{
		openArtPicker(cardById[arr[idx][ID]], {zone: zone, index: idx});
		return;
	}
	arr.splice(idx, 1);
	deckChanged();

	// keep preview in sync with what is now under the cursor
	var img = document.getElementById(zone + "_" + idx);
	if(img) onmouseShow(img, 'deck');
}

function deckChanged()
{
	showAlldeck();
}

function cleardeck()
{
	if(!confirm("It will clear current deck. Are you sure?")) return;
	dataInit();
}

function dataInit()
{
	mainArr = [];
	subArr = [];
	deckChanged();
}

/* ========================================================= */
/*  Render deck                                               */
/* ========================================================= */

function renderZone(zone)
{
	var arr = zoneArr(zone), slots = document.querySelectorAll("#" + zone + "Zone img");
	for(var i = 0; i < slots.length; i++)
	{
		var c = arr[i];
		$(slots[i]).attr("src", cardImgSrc(c)).attr("alt", c ? c[ID] : "")
			.toggleClass("restricted", !!c && isRestricted(c)).toggleClass("illegal", !!c && !!illegalReason(c, format));
	}
}

function showAlldeck()
{
	renderZone("main");
	renderZone("sub");

	$("#mainCount").text(mainArr.length + " / " + MAIN_MAX).toggleClass("ok", mainArr.length == MAIN_MAX);
	$("#subCount").text(subArr.length + " / " + SUB_MAX).toggleClass("ok", subArr.length == SUB_MAX);

	var count = function(fn) { return mainArr.filter(fn).length; };
	var costs = mainArr.filter(function(c) { return c[COST] !== ""; }).map(costNum);
	$("#deckInfo").html(["S・トリガー " + count(hasTrigger) + " 張", "多色 " + count(function(c) { return civList(c).length > 1; }) + " 張",
		"平均コスト " + (costs.length ? (costs.reduce(function(a, b) { return a + b; }, 0) / costs.length).toFixed(1) : "-")].join("<br>") + "<br>" +
		CIV_LIST.map(function(k) { var n = count(function(c) { return civList(c).indexOf(k) != -1; }); return n ? chip(CIV_HEX[k], k) + " " + n : ""; }).filter(function(x) { return x; }).join("&ensp;"));

	$("#deckWarn").html(deckWarnings(format, mainArr, subArr).map(function(s) { return "⚠ " + escapeHtml(s); }).join("<br>"));

	applyDarkModeImages();
	updatechart();
}

/* ========================================================= */
/*  Charts                                                    */
/* ========================================================= */

function getLegendColor()
{
	return document.body.classList.contains('dark-mode') ? '#e6e6e6' : 'rgb(0, 0, 0)';
}

function makeDoughnut(id, labels, colors)
{
	if(typeof Chart === 'undefined') return null;	// 離線時圖表省略
	return new Chart(document.getElementById(id), {
		type: 'doughnut',
		data: {
			labels: labels,
			datasets: [{ data: labels.map(function(){ return 0; }), backgroundColor: colors, hoverOffset: 4 }]
		},
		options: {
			plugins: {
				legend: { display: true, labels: { color: getLegendColor(), font: { size: 11 }, boxWidth: 12 } }
			}
		}
	});
}

var chartBase = {};

function buildCharts()
{
	costobj = makeDoughnut('costChart', ['1', '2', '3', '4', '5', '6', '7', '8+'],
		['#d6eaf8', '#aed6f1', '#85c1e9', '#5dade2', '#2e86c1', '#2874a6', '#21618c', '#154360']);
	civobj = makeDoughnut('civChart', CIV_LIST, CIV_LIST.map(function(t) { return CIV_HEX[t]; }));
	typeobj = makeDoughnut('typeChart', GROUP_LIST, GROUP_LIST.map(function(t) { return GROUP_HEX[t]; }));
}

// 圖例標示張數；0 張的項目不列
function setChart(obj, labels, colors, data)
{
	var idx = data.map(function(n, i) { return i; }).filter(function(i) { return data[i]; });
	obj.data.labels = idx.map(function(i) { return labels[i] + " (" + data[i] + ")"; });
	obj.data.datasets[0].data = idx.map(function(i) { return data[i]; });
	obj.data.datasets[0].backgroundColor = idx.map(function(i) { return colors[i]; });
	obj.update();
}

function updatechart()
{
	if(!costobj) return;
	if(!chartBase.cost) [["cost", costobj], ["civ", civobj], ["type", typeobj]].forEach(function(x) { chartBase[x[0]] = [x[1].data.labels.slice(), x[1].data.datasets[0].backgroundColor.slice()]; });
	var zero = function() { return 0; };
	var cost = chartBase.cost[0].map(zero), civ = CIV_LIST.map(zero), type = GROUP_LIST.map(zero);
	mainArr.forEach(function(c) {
		if(c[COST] !== "") cost[Math.max(0, Math.min(costNum(c), 8) - 1)]++;
		civList(c).forEach(function(k) { civ[CIV_LIST.indexOf(k)]++; });	// 多色卡每個文明各算一次
		type[groupIdx(c)]++;
	});
	setChart(costobj, chartBase.cost[0], chartBase.cost[1], cost);
	setChart(civobj, chartBase.civ[0], chartBase.civ[1], civ);
	setChart(typeobj, chartBase.type[0], chartBase.type[1], type);
}

function updateChartsTheme()
{
	var color = getLegendColor();
	[costobj, civobj, typeobj].forEach(function(obj) {
		if(obj) { obj.options.plugins.legend.labels.color = color; obj.update(); }
	});
}

/* ========================================================= */
/*  Card preview                                              */
/* ========================================================= */

var bigPicLocked = false;
(function setupBigPicAltLock(){
	function setLocked(v) {
		if(v === bigPicLocked) return;
		bigPicLocked = v;
		window.bigPicLocked = v;
		document.body.classList.toggle('bigpic-locked', v);
	}
	function sync(e) { setLocked(!!e.altKey); }
	window.addEventListener('keydown', function(e) {
		if((e.key === 'Alt' || e.keyCode === 18) && !e.ctrlKey && !e.shiftKey && !e.metaKey) e.preventDefault();
		sync(e);
	}, true);
	window.addEventListener('keyup', sync, true);
	window.addEventListener('mousemove', sync, true);
	window.addEventListener('mouseover', sync, true);
	window.addEventListener('mousedown', sync, true);
	window.addEventListener('blur', function() { setLocked(false); });
})();

function onmouseShow(x, source)
{
	if(bigPicLocked) return;
	// 空白欄位：不影響目前預覽
	if(!x.alt) return;

	if(source == 'search') $('#cardinformation').css('margin', '150px 0px 0px 40px');
	else $('#cardinformation').css('margin', '150px 0px 0px 960px');

	var c = cardById[x.alt];
	// 記住預覽來源；牌組的卡顯示該張的卡圖與資料
	bigPicSource = source; bigPicZone = ""; bigPicIdx = -1;
	var m = source == 'deck' ? x.id.match(/^(main|sub)_(\d+)$/) : null;
	if(m && zoneArr(m[1])[+m[2]])
	{
		bigPicZone = m[1]; bigPicIdx = +m[2];
		c = zoneArr(m[1])[+m[2]];
	}

	$("#cardinformation").css("visibility", "visible");
	$("#big_pic").attr("src", cardImgSrc(c)).attr("alt", c[ID]);
	showInfotable(c);
}

function infoRow(label, value)
{
	return "<tr><td class='label'>" + label + "</td><td>" + value + "</td></tr>";
}

function chip(color, text)
{
	return "<i class='color-chip' style='background:" + color + "'></i>" + escapeHtml(text);
}

function showInfotable(c)
{
	if(!c)
	{
		$("#infoTable").html(infoRow("卡號", "") + infoRow("卡名", "") + infoRow("種類", ""));
		return;
	}
	var arts = ALT_ART[c[ID]], art = artRow(c), str = "";
	str += infoRow("卡號", escapeHtml(art[0] + "　" + artLabel(art)) + (arts.length > 1 ? "<br><span class='sub-note'>（點卡圖：共 " + arts.length + " 個版本）</span>" : ""));
	str += infoRow("卡名", "<b>" + escapeHtml(c[NAME]) + "</b>" + (c[YOMI] && c[YOMI] != c[NAME] ? "<br><span class='sub-note'>" + escapeHtml(c[YOMI]) + "</span>" : ""));
	str += infoRow("文明", civList(c).map(function(k) { return chip(CIV_HEX[k], k); }).join("&ensp;"));
	str += infoRow("種類", escapeHtml(c[KIND]));
	if(c[RACE]) str += infoRow("種族", escapeHtml(raceList(c).join(" / ")));
	if(c[COST] !== "") str += infoRow("コスト", escapeHtml(c[COST]));
	if(c[POWER] !== "") str += infoRow("パワー", escapeHtml(c[POWER]));

	var note = [capLabel(c), illegalReason(c, format)].filter(function(x) { return x; });
	if(note.length) str += infoRow("<b style='color:#c62828;'>限制</b>", escapeHtml(note.join(" / ")));
	if(c[TEXT]) str += "<tr><td colspan='2'>" + formatText(c[TEXT]) + "</td></tr>";
	if(twOf(c)) str += "<tr><td colspan='2' style='font-size:14px;'>" + twHtml(c) + "</td></tr>";
	if(c[REL]) str += infoRow("背面・關聯", relThumbs(c));
	var sp = spellCards(c);
	if(sp.length) str += infoRow("關聯卡", sp.map(function(x) { return escapeHtml(x[NAME]) + " <button class='small-btn' onclick=\"addById('" + x[ID] + "')\">加入</button>"; }).join("<br>"));

	var comment = "";
	try { comment = localStorage.getItem(c[ID] + COMMENT_SUFFIX) || ""; } catch(e) {}
	str += "<tr><td colspan='2'><textarea id='comment' placeholder='Comment' style='width: 270px; height: 40px; resize: vertical; vertical-align: middle;'>" + escapeHtml(comment) + "</textarea>" +
		"<button style='vertical-align: middle; margin-left: 6px;' onclick=\"setComment('" + c[ID] + "')\">更新</button>" +
		"<span id='commentMsg' style='font-size: 12px; color: #2e7d32; margin: 0 0 0 6px;'></span></td></tr>";
	$("#infoTable").html(str);
}

// 背面・合體後的小圖：點一下換到大圖，再點一次換回來
setupRelThumbs();
function setupRelThumbs()
{
	document.addEventListener('click', function(e) {
		if(!e.target.classList || !e.target.classList.contains('rel-thumb')) return;
		var big = document.getElementById('big_pic'), c = cardById[big.getAttribute('alt')], src = e.target.getAttribute('data-src');
		big.setAttribute('src', big.getAttribute('src') == src ? cardImgSrc(c) : src);
	});
}

function setComment(id)
{
	try {
		var v = $("#comment").val();
		if(v != "") localStorage.setItem(id + COMMENT_SUFFIX, v);
		else localStorage.removeItem(id + COMMENT_SUFFIX);
		$("#commentMsg").text(v != "" ? "已儲存" : "已刪除");
	} catch(e) {
		$("#commentMsg").text("Failed");
	}
}

/* ========================================================= */
/*  Popup windows                                             */
/* ========================================================= */

function showPopup(containerId)
{
	var el = document.getElementById(containerId);
	el.style.display = "block";
	window.onmousedown = function(e) {
		if(e.target == el) el.style.display = "none";
	};
}

function openWindow(x)
{
	if(x == "view")
	{
		showDeckView();
		showPopup("window-container");
	}
	else
	{
		showList();
		showPopup("window-container-list");
	}
}

function viewRow(title, arr, w, h)
{
	var s = "<div class='view-row'><span class='view-title'>" + title + " (" + arr.length + ")</span>";
	for(var i = 0; i < arr.length; i++)
	{
		s += "<img width='" + w + "px' height='" + h + "px' src='" + cardImgSrc(arr[i]) + "' alt='' title='" + escapeHtml(arr[i][NAME]) + "'>";
	}
	return s + "</div>";
}

function showDeckView()
{
	var str = "";
	var title = $("#selectDeck").val() || "";
	if(title) str += "<div style='font-size:20px;font-weight:bold;margin-bottom:8px;'>" + escapeHtml(title) + "</div>";
	str += viewRow("主牌組", mainArr, 115, 160);
	if(subArr.length) str += viewRow("超次元ゾーン", subArr, 115, 160);
	$("#deckView").html(str);
}

function groupList(arr)
{
	var list = [], idx = {};
	for(var i = 0; i < arr.length; i++)
	{
		var id = arr[i][ID];
		if(idx[id] === undefined) { idx[id] = list.length; list.push([arr[i], 0]); }
		list[idx[id]][1]++;
	}
	return list;
}

function listTable(title, arr)
{
	var s = "<br><b>" + title + " (" + arr.length + ")</b><br><br><table>";
	groupList(arr).forEach(function(g) {
		var c = g[0];
		s += "<tr><td style='width: 30px;'>" + g[1] + "</td><td style='width: 40px;'>" + escapeHtml(c[COST]) + "</td><td>" + escapeHtml(c[NAME]) + "</td></tr>";
	});
	return s + "</table>";
}

function showList()
{
	var str = "<button class='small-btn' onclick='copyTextList(this);'>複製文字牌表</button><table><tr><td style='vertical-align: top;'>";
	["クリーチャー", "進化クリーチャー", "ツインパクト"].forEach(function(t) { str += typeTable(t); });
	str += "</td><td style='vertical-align: top; padding-left: 60px;'>";
	["呪文", "クロスギア", "城", "フィールド"].forEach(function(t) { str += typeTable(t); });
	if(subArr.length) str += listTable("超次元ゾーン", subArr);
	str += "</td></tr></table>";
	$("#decklist").html(str);
}

function typeTable(t)
{
	var arr = mainArr.filter(function(c) { return groupOf(c) == t; });
	return arr.length ? listTable(t, arr) : "";
}

// 「張數 卡名」的純文字牌表 (Load code 也讀得回來)
function buildTextList()
{
	var part = function(t, arr) { return arr.length ? [t + ":"].concat(groupList(arr).map(function(g) { return g[1] + " " + g[0][NAME]; })).join("\n") : ""; };
	return ["Format: " + format, part("Main", mainArr), part("Sub", subArr)].filter(function(s) { return s; }).join("\n\n");
}

function copyTextList(btn)
{
	var ta = document.createElement("textarea");
	ta.value = buildTextList();
	btn.parentNode.appendChild(ta);
	ta.select();
	document.execCommand("copy");
	ta.parentNode.removeChild(ta);
	btn.textContent = "已複製";
}

/* ========================================================= */
/*  Deck code / save / load                                   */
/* ========================================================= */

function buildCode() { return makeCode(format, mainArr, subArr); }

function applyCode(text)
{
	var r = parseCode(text);
	if(r.fmt && r.fmt != format) setFormat(r.fmt);
	mainArr = r.main.sort(cmpDeck).slice(0, MAIN_MAX);
	subArr = r.sub.sort(cmpDeck).slice(0, SUB_MAX);
	deckChanged();
	var cut = r.main.length - mainArr.length + r.sub.length - subArr.length;
	if(cut) toast("超過張數上限，捨去 " + cut + " 張");
	if(r.unknown.length) toast("找不到的卡: " + r.unknown.slice(0, 8).join(", ") + (r.unknown.length > 8 ? " …等 " + r.unknown.length + " 筆" : ""));
	return r;
}

function openCodeWindow()
{
	$("#textCode").val(buildCode());
	$("#deckTitle").val($("#selectDeck").val() || $("#deckTitle").val() || "Simple Deck");
	$("#deckStr").html("&emsp;");
	showPopup("window-container-code");
}

function loadFromCode()
{
	var r = applyCode($("#textCode").val());
	$("#deckStr").html(r.unknown.length ? "Deck code loaded（" + r.unknown.length + " not found）" : "Deck code loaded.");
}

function downloadDeck()
{
	var content = buildCode();
	$("#textCode").val(content);
	var blob = new Blob([content], { type: "text/csv;charset=utf-8;" });
	var a = document.createElement('a');
	a.href = URL.createObjectURL(blob);
	a.setAttribute('download', ($("#deckTitle").val() || "deck") + ".csv");
	a.click();
}

function readSingleFile(evt)
{
	var f = evt.target.files[0];
	if(!f) { alert("Failed to load file"); return; }
	$("#deckTitle").val(f.name.replace(/\.(csv|txt)$/i, ""));
	var r = new FileReader();
	r.onload = function(e) {
		$("#textCode").val(e.target.result);
		applyCode(e.target.result);
		$("#deckStr").html("Deck file loaded.");
	};
	r.readAsText(f);
	$("#fileinput").val("");
}

function copyClipboard()
{
	var t = document.querySelector('#textCode');
	t.select();
	try {
		if(navigator.clipboard) navigator.clipboard.writeText(t.value);
		else document.execCommand('copy');
	} catch(e) { document.execCommand('copy'); }
	$("#deckStr").html("Deck code copied!");
}

function saveDeckNameList()
{
	try { localStorage.setItem(DECK_LIST_KEY, JSON.stringify(deckNamelist)); } catch(e) {}
}

function onloaddeck()
{
	try {
		deckNamelist = JSON.parse(localStorage.getItem(DECK_LIST_KEY)) || [];
	} catch(e) {
		deckNamelist = [];
	}
	updateDecklist("");
}

function updateDecklist(select)
{
	var str = "<option value=''>--Select Deck--</option>";
	for(var i = 0; i < deckNamelist.length; i++)
	{
		var n = escapeHtml(deckNamelist[i]);
		str += "<option value='" + n + "'" + (select == deckNamelist[i] ? " selected" : "") + ">" + n + "</option>";
	}
	$("#selectDeck").html(str);
}

function selectDeck()
{
	var deck = $("#selectDeck").val();
	if(!deck) { dataInit(); return; }
	var code = "";
	try { code = localStorage.getItem(DECK_KEY_PREFIX + deck) || ""; } catch(e) {}
	applyCode(code);
}

function addDecklist()
{
	var title = $.trim($("#deckTitle").val());
	if(title == "") { alert("Do not set empty string as title."); return; }

	var exists = deckNamelist.indexOf(title) != -1;
	if(exists && !confirm("Deck exist. Do you want to overwrite it?")) return;

	applyCode($("#textCode").val());
	try { localStorage.setItem(DECK_KEY_PREFIX + title, buildCode()); } catch(e) { alert("Failed to save deck."); return; }
	if(!exists) deckNamelist.push(title);
	saveDeckNameList();
	updateDecklist(title);
	$("#deckStr").html("Deck has been added.");
}

function deletedecklist()
{
	var deck = $("#selectDeck").val();
	if(!deck) return;
	if(!confirm("It will delete this deck. Are you sure?")) return;
	try { localStorage.removeItem(DECK_KEY_PREFIX + deck); } catch(e) {}
	var idx = deckNamelist.indexOf(deck);
	if(idx != -1) deckNamelist.splice(idx, 1);
	saveDeckNameList();
	updateDecklist("");
	dataInit();
}

function resetAllDecks()
{
	if(!confirm("Delete ALL saved decks? This cannot be undone.")) return;
	for(var i = 0; i < deckNamelist.length; i++)
	{
		try { localStorage.removeItem(DECK_KEY_PREFIX + deckNamelist[i]); } catch(e) {}
	}
	deckNamelist = [];
	saveDeckNameList();
	updateDecklist("");
	$("#deckStr").html("All saved decks were deleted.");
}

/* ========================================================= */
/*  Comment manager                                           */
/* ========================================================= */

function collectCurrentComments()
{
	var obj = {};
	try {
		for(var i = 0; i < localStorage.length; i++)
		{
			var k = localStorage.key(i);
			if(k && k.length > COMMENT_SUFFIX.length && k.slice(-COMMENT_SUFFIX.length) == COMMENT_SUFFIX)
			{
				obj[k.slice(0, -COMMENT_SUFFIX.length)] = localStorage.getItem(k);
			}
		}
	} catch(e) {}
	return obj;
}

function openCommentManager()
{
	$("#textCommentCode").val(JSON.stringify(collectCurrentComments(), null, 2));
	$("#commentStr").html("&emsp;");
	showPopup("window-container-comment");
}

function applyCommentText()
{
	var obj;
	try { obj = JSON.parse($("#textCommentCode").val()); } catch(e) { $("#commentStr").html("Invalid JSON."); return; }
	var n = 0;
	for(var k in obj)
	{
		if(!cardById[k]) continue;
		try {
			if(obj[k]) localStorage.setItem(k + COMMENT_SUFFIX, String(obj[k]));
			else localStorage.removeItem(k + COMMENT_SUFFIX);
			n++;
		} catch(e) {}
	}
	$("#commentStr").html(n + " comment(s) applied.");
}

function downloadCommentBlob()
{
	var content = JSON.stringify(collectCurrentComments(), null, 2);
	var blob = new Blob([content], { type: "text/plain;charset=utf-8;" });
	var a = document.createElement('a');
	a.href = URL.createObjectURL(blob);
	a.setAttribute('download', "dmps_comment.json");
	a.click();
}

function copyCommentClipboard()
{
	var t = document.querySelector('#textCommentCode');
	t.select();
	try {
		if(navigator.clipboard) navigator.clipboard.writeText(t.value);
		else document.execCommand('copy');
	} catch(e) { document.execCommand('copy'); }
	$("#commentStr").html("Comment copied!");
}

function readSingleCommentFile(evt)
{
	var f = evt.target.files[0];
	if(!f) return;
	var r = new FileReader();
	r.onload = function(e) {
		$("#textCommentCode").val(e.target.result);
		applyCommentText();
	};
	r.readAsText(f);
	$("#commentFileinput").val("");
}

function resetAllComments()
{
	if(!confirm("Delete ALL comments? This cannot be undone.")) return;
	var obj = collectCurrentComments();
	for(var k in obj)
	{
		try { localStorage.removeItem(k + COMMENT_SUFFIX); } catch(e) {}
	}
	$("#textCommentCode").val("{}");
	$("#commentStr").html("All comments were deleted.");
}

/* ========================================================= */
/*  Dark mode                                                 */
/* ========================================================= */

function updateDarkModeButton()
{
	var btn = document.getElementById('darkModeToggle');
	if(btn) btn.textContent = document.body.classList.contains('dark-mode') ? '☀ Light' : '🌙 Dark';
}

function swapImageForDarkMode(img, isDark)
{
	var src = img.getAttribute('src');
	if(!src || src.indexOf("img/") != 0) return;
	var pairs = [["empty.jpg", "empty_black.jpg"], ["cancel_icon.png", "cancel_icon_black.png"], ["larrow.png", "larrow_black.png"], ["rarrow.png", "rarrow_black.png"]];
	for(var i = 0; i < pairs.length; i++)
	{
		if(isDark && src == "img/" + pairs[i][0]) { img.setAttribute('src', "img/" + pairs[i][1]); return; }
		if(!isDark && src == "img/" + pairs[i][1]) { img.setAttribute('src', "img/" + pairs[i][0]); return; }
	}
}

function applyDarkModeImages()
{
	var isDark = document.body.classList.contains('dark-mode');
	var imgs = document.getElementsByTagName('img');
	for(var i = 0; i < imgs.length; i++) swapImageForDarkMode(imgs[i], isDark);
}

function toggleDarkMode()
{
	document.body.classList.toggle('dark-mode');
	var isDark = document.body.classList.contains('dark-mode');
	try { localStorage.setItem(DARK_KEY, isDark ? '1' : '0'); } catch(e) {}
	updateDarkModeButton();
	updateChartsTheme();
	applyDarkModeImages();
}

/* ========================================================= */
/*  About                                                     */
/* ========================================================= */

function showVersion()
{
	alert("DUEL MASTERS PLAY'S Deck Builder（非官方）\n" +
		"(based on WIXOSS_deckeditor by ZZZ)\n\n" +
		"20261223 v2.00\n" +
		"1.版面與操作改成和其他組牌器一致\n" +
		"2.新增 search/index.html：手機版卡片搜尋＋組牌（可安裝成 App），牌組與本頁共用\n" +
		"3.收錄 " + cardData.length + " 種卡片、" + PRINTINGS + " 個版本（" + DATA_DATE + " 官網卡表）\n\n" +
		"20261126 v1.00\n" +
		"1.初版\n\n" +
		"卡片資料・卡圖: https://dmps.takaratomy.co.jp/card/\n");
}

/* ========================================================= */
/*  版本切換（同一張卡的不同系列／再錄／異圖）: ALT_ART          */
/* ========================================================= */
/* 牌組列是 cardData 的複本：ART 欄記版本卡號 (例: 2912120)。
 * 張數限制以卡名計算；存檔／Deck Code 寫版本卡號，註解以原卡號存取。 */
function cardArts(card)
{
	return ALT_ART[card[ID]].map(function(a) { return {key: a[0], label: artLabel(a), src: artSrc(card, a)}; });
}

// 預覽大圖：記住預覽來自哪裡（牌組的話點大圖＝替換那一張）
var bigPicSource = "", bigPicZone = "", bigPicIdx = -1;

function onBigPicClick(x)
{
	if(!x || !x.alt) return;
	var c = cardById[x.alt];
	if(!c) return;
	if(bigPicSource == "deck" && bigPicZone)
	{
		var arr = zoneArr(bigPicZone);
		if(arr[bigPicIdx] && arr[bigPicIdx][ID] == c[ID]) { openArtPicker(c, {zone: bigPicZone, index: bigPicIdx}); return; }
	}
	if(cardArts(c).length <= 1) { addDeck(x); return; }
	openArtPicker(c, null);
}

function deckCopies(card)
{
	var out = [];
	["main", "sub"].forEach(function(z) {
		zoneArr(z).forEach(function(r, i) { if(r[ID] == card[ID]) out.push({zone: z, index: i}); });
	});
	return out;
}

function zoneArr(z) { return z == "sub" ? subArr : mainArr; }

function artPickerTouch() { return !!(window.matchMedia && window.matchMedia('(hover: none)').matches); }

function openArtPicker(card, replace)
{
	closeArtPicker();
	var arts = cardArts(card);
	var copies = replace ? [] : deckCopies(card);
	var pmode = "add", target = 0;
	var current = replace ? deckCardId(zoneArr(replace.zone)[replace.index]) : card[ID];
	var touch = artPickerTouch();
	var ov = document.createElement("div");
	ov.id = "artPicker";
	ov.setAttribute("style", "position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.9);display:flex;flex-direction:column;align-items:center;padding:16px;box-sizing:border-box;");
	var html = '<div style="width:100%;max-width:1100px;display:flex;align-items:center;gap:12px;color:#fff;margin-bottom:10px;">' +
		'<b style="font-size:18px;flex:1;">' + escapeHtml(card[NAME]) + '　共 ' + arts.length + ' 個版本' + (replace ? '　<span style="color:#f0c040;">［替換卡圖］</span>' : '') + '</b>' +
		'<span id="artPickerMsg" style="color:#9f9;font-size:14px;"></span>' +
		'<button type="button" id="artPickerClose" style="font-size:16px;padding:4px 14px;cursor:pointer;">✕</button></div>' +
		'<div style="color:#ddd;font-size:13px;width:100%;max-width:1100px;margin-bottom:8px;">' +
		(replace ? '點選卡圖即替換牌組裡的這一張（只換這一張）。' : '點選卡圖即以該卡圖加入牌組（存檔記錄該版本的卡號）。' + (copies.length ? '牌組已有這張卡，可切換成「替換」。' : '')) +
		'點背景或按 Esc 關閉。</div>' +
		(copies.length ? '<div id="artPickerMode" style="width:100%;max-width:1100px;color:#fff;font-size:14px;margin-bottom:8px;display:flex;flex-wrap:wrap;align-items:center;gap:8px;"></div>' : '') +
		'<div id="artPickerGrid" style="width:100%;max-width:1100px;flex:1;overflow:auto;display:grid;grid-template-columns:repeat(auto-fill,minmax(' + (touch ? 110 : 160) + 'px,1fr));gap:10px;align-content:start;">';
	arts.forEach(function(a) {
		html += '<div class="artPickerItem" data-art="' + escapeHtml(a.key) + '" style="cursor:pointer;background:#222;border-radius:8px;padding:6px;text-align:center;' + (a.key == current ? 'outline:3px solid #f0c040;' : '') + '">' +
			'<img loading="lazy" src="' + escapeHtml(a.src) + '" alt="" style="width:100%;border-radius:6px;display:block;">' +
			'<div style="color:#fff;font-size:13px;margin-top:4px;">' + escapeHtml(a.label) + (a.key == current ? '（目前）' : '') + '</div></div>';
	});
	html += '</div><img id="artPickerZoom" alt="" style="position:fixed;display:none;pointer-events:none;z-index:10000;width:400px;max-width:45vw;max-height:90vh;object-fit:contain;border-radius:14px;box-shadow:0 6px 30px rgba(0,0,0,.8);background:#111;">';
	ov.innerHTML = html;
	document.body.appendChild(ov);

	var modeBar = document.getElementById("artPickerMode");
	function renderMode()
	{
		if(!modeBar) return;
		var btn = function(m, label) { return '<button type="button" data-pmode="' + m + '" style="padding:5px 12px;border-radius:999px;cursor:pointer;border:1px solid #f0c040;' + (pmode == m ? 'background:#f0c040;color:#000;font-weight:bold;' : 'background:transparent;color:#f0c040;') + '">' + label + '</button>'; };
		var h = btn("add", "加入一張") + btn("rep", "替換牌組裡的一張（" + copies.length + " 張）");
		if(pmode == "rep")
		{
			h += '<span style="margin-left:6px;color:#ddd;">要換哪一張：</span>';
			copies.forEach(function(cp, n) {
				var row = zoneArr(cp.zone)[cp.index];
				h += '<span data-copy="' + n + '" style="cursor:pointer;display:inline-flex;flex-direction:column;align-items:center;font-size:11px;color:#fff;padding:2px;border-radius:6px;' + (n == target ? 'outline:3px solid #f0c040;' : 'outline:1px solid #555;') + '">' +
					'<img src="' + escapeHtml(cardImgSrc(row)) + '" alt="" style="height:64px;border-radius:4px;">' + escapeHtml(artLabel(artRow(row))) + '</span>';
			});
		}
		modeBar.innerHTML = h;
	}
	renderMode();

	var zoom = document.getElementById("artPickerZoom");
	function placeZoom(e)
	{
		var w = zoom.offsetWidth || 400, h = zoom.offsetHeight || 560, gap = 24;
		var x = e.clientX + gap, y = e.clientY - h / 2;
		if(x + w > window.innerWidth - 8) x = e.clientX - gap - w;
		if(x < 8) x = 8;
		y = Math.max(8, Math.min(y, window.innerHeight - h - 8));
		zoom.style.left = x + "px"; zoom.style.top = y + "px";
	}
	ov.addEventListener("mouseover", function(e) {
		if(touch) return;
		var item = e.target.closest ? e.target.closest(".artPickerItem") : null;
		if(!item) { zoom.style.display = "none"; return; }
		var src = item.querySelector("img").getAttribute("src");
		if(zoom.getAttribute("src") != src) zoom.setAttribute("src", src);
		zoom.style.display = "block";
		placeZoom(e);
	});
	ov.addEventListener("mousemove", function(e) { if(zoom.style.display == "block") placeZoom(e); });
	ov.addEventListener("mouseleave", function() { zoom.style.display = "none"; });

	ov.addEventListener("click", function(e) {
		if(e.target === ov || e.target.id == "artPickerClose") { closeArtPicker(); return; }
		var pm = e.target.closest ? e.target.closest("[data-pmode]") : null;
		if(pm) { pmode = pm.getAttribute("data-pmode"); renderMode(); return; }
		var cpEl = e.target.closest ? e.target.closest("[data-copy]") : null;
		if(cpEl) { target = +cpEl.getAttribute("data-copy"); renderMode(); return; }
		var item = e.target.closest ? e.target.closest(".artPickerItem") : null;
		if(!item) return;
		var key = item.getAttribute("data-art");
		var msg = document.getElementById("artPickerMsg");
		if(replace)
		{
			zoneArr(replace.zone)[replace.index] = withArt(card, key);
			showAlldeck();
			closeArtPicker();
			return;
		}
		if(pmode == "rep" && copies[target])
		{
			zoneArr(copies[target].zone)[copies[target].index] = withArt(card, key);
			showAlldeck();
			copies = deckCopies(card);
			if(target >= copies.length) target = 0;
			renderMode();
			if(msg) msg.textContent = "已替換成：" + artLabel(artRow(withArt(card, key)));
			return;
		}
		var before = mainArr.length + subArr.length;
		pendingArtKey = key;
		try { addDeck({alt: card[ID]}); } finally { pendingArtKey = null; }
		if(mainArr.length + subArr.length > before)
		{
			if(msg) msg.textContent = "已加入：" + artLabel(artRow(withArt(card, key)));
			if(!modeBar) { closeArtPicker(); openArtPicker(card, null); var m2 = document.getElementById("artPickerMsg"); if(m2) m2.textContent = "已加入：" + artLabel(artRow(withArt(card, key))); }
			else { copies = deckCopies(card); renderMode(); }
		}
		else if(copies.length)
		{
			pmode = "rep"; renderMode();
			if(msg) msg.textContent = "無法再加入，已切換成「替換」：選要換的那張，再點卡圖";
		}
	});
	document.addEventListener("keydown", artPickerKey);
}

var pendingArtKey = null;

function artPickerKey(e) { if(e.key == "Escape") closeArtPicker(); }

function closeArtPicker()
{
	var ov = document.getElementById("artPicker");
	if(ov) ov.parentNode.removeChild(ov);
	document.removeEventListener("keydown", artPickerKey);
}
