// ============================================================================
// 🐟 부세 작업 — 시즌(년도)별 건조 작업 일정 · 원료 입고·재고 · 건조장 자리
//   (엑셀 '부세입출고작업현황표' 작업순서표·현황·전개도를 웹으로)
//   /main/Buse/{시즌} = { work:{id:{thaw,dry,item,qty,dur,loc,note, qtyA(실제 작업 수량), walkA(실제 걷은 날), hold(널기 보류·얼려 둠), locs[{loc,doo}](여러 구역에 나눠 널기 — 마지막 구역은 나머지)}}, inb:{id:{dt,item,qty,note}},
//                         ord:{id:{dt,item,qty,note}}(발주), sale:{id:{dt,item,qty,to,note}}(판매 — 작업 안 하고 원료째 다른 곳에 줌), items:{품목:{nm,kg,order(엑셀에서 온 발주),real}}, zones:[{nm,cap}] }
//   품목 = 미수 + 상자 kg (같은 미수라도 kg 다르면 따로: '27미' 8.8kg / '27미·8_2kg' — DB 칸 이름에 점(.) 못 써서 _ · 화면엔 '27미 · 8.2kg') · 품명은 작업마다(건조 일수·kg 따라 달라짐 — 전에 쓴 품명 자동 채움)
//   거래처 입고 양식(buse-in.html, 로그인 없음): /busePub/{시즌}/{id} 보내기만 → 직원이 확인하면 입고로 · 양식용 품목 목록 /busePubCfg
//   발주 단가(상자당)는 맨 위 /busePrice/{시즌}/{ord:{발주id:원}, items:{품목:원 — 엑셀에서 온 발주}} 에 따로 — 규칙으로 super·admin 만 읽고 씀 (/main 은 직원도 읽음)
//   계산: 두름 = 수량×미수÷10 · 걷는 날 = 건조일+건조기간 · 냉장고 재고 = 입고−작업(해동) · 거래처 남은 = 발주−입고
//   작업(해동) = 원료 출고 → 일정만 적으면 재고에서 저절로 빠짐 (엑셀처럼 두 번 안 적음)
// ============================================================================
var BS = { ALL: null, cur: "", loading: false, view: "thaw", zdt: "", zsel: "", item: "" };
var BS_DUR = [13, 30, 45];
var BS_SLIGHT = 0.05;   // 최대 두름의 5% 까지 넘치면 '살짝 넘침'(주황) — 1,800 이면 90두름까지
var BS_ZONES = [["마당1", 1800], ["사무실입구", 1800], ["마당2", 1800], ["마당3", 1800], ["식당입구", 667], ["용탑앞", 800], ["용탑", 1800], ["4냉옆", 1000], ["4냉옆2", 1200], ["테라스앞1", 320], ["테라스앞2", 320], ["테라스앞3", 320], ["저온창고1층", 1500], ["저온창고2층", 2000]];
// 건조장 배치도 (엑셀 전개도 모양) — [이름, 구역, 줄, 칸, 줄수, 칸수]
var BS_MAP = [["작업장", "", 1, 1, 1, 3], ["파 건조장", "파 건조장", 2, 1, 1, 3], ["3냉", "", 3, 1, 1, 3], ["4냉", "", 3, 4, 1, 3], ["4냉옆", "4냉옆", 3, 7, 1, 1], ["4냉옆2", "4냉옆2", 3, 8, 1, 1],
  ["테라스앞1", "테라스앞1", 4, 7, 1, 1], ["테라스앞2", "테라스앞2", 4, 8, 1, 1], ["테라스앞3", "테라스앞3", 4, 9, 1, 1], ["식당마당 좌", "식당마당 좌", 5, 7, 1, 1], ["식당마당 우", "식당마당 우", 5, 9, 1, 1], ["사무실", "", 5, 1, 1, 2],
  ["저온 2층", "저온창고2층", 6, 1, 2, 1], ["저온 1층", "저온창고1층", 6, 2, 2, 1], ["마당1", "마당1", 6, 3, 3, 1], ["사무실입구", "사무실입구", 6, 4, 3, 1], ["마당2", "마당2", 6, 5, 3, 1], ["마당3", "마당3", 6, 6, 3, 1],
  ["식당입구", "식당입구", 6, 7, 3, 2], ["용탑앞", "용탑앞", 6, 9, 2, 1], ["용탑", "용탑", 8, 9, 1, 1], ["법성 ←　도 로　→ 영광", "", 9, 1, 1, 9]];

function _bsToday(){ return typeof todayKST === "function" ? todayKST() : new Date().toISOString().slice(0, 10); }
function _bsN(v){ var n = Number(String(v == null ? "" : v).replace(/,/g, "")); return isFinite(n) ? n : 0; }
function _bsW(n){ return (Math.round(n * 10) / 10).toLocaleString("ko-KR"); }
function _bsMi(item){ var m = /^(\d+)/.exec(String(item || "")); return m ? +m[1] : 0; }
function _bsDoo(item, qty){ return _bsN(qty) * _bsMi(item) / 10; }   // 두름 = 수량 × 미수 ÷ 10
function _bsAdd(dt, n){ if(!dt) return ""; var d = new Date(dt + "T00:00:00"); d.setDate(d.getDate() + (+n || 0)); return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); }
function _bsDiff(a, b){ return Math.round((new Date(a + "T00:00:00") - new Date(b + "T00:00:00")) / 86400000); }
var BS_WD = "일월화수목금토";
function _bsWd(dt){ return BS_WD[new Date(dt + "T00:00:00").getDay()] || ""; }
function _bsMS(dt){ return dt ? (+dt.slice(5, 7)) + "/" + (+dt.slice(8, 10)) + "(" + _bsWd(dt) + ")" : ""; }   // 좁은 곳: 12/12(토)
function _bsMD(dt){ return dt ? dt.replace(/-/g, ".") + "(" + _bsWd(dt) + ")" : ""; }                       // 2026.12.12(토)
function _bsDH(dt){ if(!dt) return ""; var w = _bsWd(dt), c = w === "토" ? "#2563eb" : w === "일" ? "#dc2626" : ""; return '<span style="white-space:nowrap">' + dt.replace(/-/g, ".") + '<span style="' + (c ? "color:" + c + ";font-weight:800" : "") + '">(' + w + ')</span></span>'; }
// 배치도 — 고친 게 있으면 /main/BuseMap (시즌 상관없이 하나)
function _bsMap(){ var m = BS.MAP; return (m && m.length ? m : BS_MAP).filter(function(x){ return x && x[0]; }); }
function _bsZK(s){ s = String(s || "").replace(/\s/g, ""); return ({ "저온2층": "저온창고2층", "저온1층": "저온창고1층", "4냉옆1": "4냉옆" })[s] || s; }
function _bsKg(k){ var it = (_bsS().items || {})[k]; return it ? _bsN(it.kg) : 0; }
function _bsBase(k){ return String(k || "").replace(/·[\d_]+kg$/, ""); }
function _bsLbl(k){ var kg = _bsKg(k); return _bsBase(k) + (kg ? " · " + kg + "kg" : ""); }
// 미수 + kg 로 품목 찾기 — 같은 미수에 kg 이 다르면 '27미 8.2kg' 처럼 새 품목
function _bsItemKey(base, kg){
  base = String(base || "").trim(); kg = _bsN(kg); var it = _bsS().items || {};
  if(it[base] && (!kg || _bsN(it[base].kg) === kg)) return base;
  var b = _bsBase(base), alt = b + "·" + String(kg).replace(".", "_") + "kg";
  if(it[alt]) return alt;
  var same = Object.keys(it).filter(function(k){ return _bsBase(k) === b && _bsN(it[k].kg) === kg; })[0];
  if(same) return same;
  return it[b] || !kg ? (it[b] ? alt : b) : b;
}
// 작업 품명 자동: 같은 품목·같은 건조 일수 → 같은 미수·같은 일수 → 원료 품명
function _bsNmGuess(item, dur, skip){
  var W = _bsS().work || {}, ids = Object.keys(W).filter(function(i){ return i !== skip && W[i].nm; }), mi = _bsMi(item);
  var f = ids.filter(function(i){ return W[i].item === item && _bsN(W[i].dur) === _bsN(dur); }).pop() || ids.filter(function(i){ return _bsMi(W[i].item) === mi && _bsN(W[i].dur) === _bsN(dur); }).pop();
  return f ? W[f].nm : "";
}
function _bsS(){ return (BS.ALL && BS.ALL[BS.cur]) || {}; }
// 원료가 들어올 수 있는 기간 (품목마다 avF 부터 · avT 까지, 비우면 제한 없음)
function _bsAv(k){ var it = (_bsS().items || {})[k] || {}; return { f: it.avF || "", t: it.avT || "" }; }
function _bsAvTxt(k){ var a = _bsAv(k); return !a.f && !a.t ? "" : (a.f ? _bsMS(a.f) + "부터" : "") + (a.f && a.t ? " ~ " : "") + (a.t ? _bsMS(a.t) + "까지" : ""); }
function _bsAvBad(k, dt){ var a = _bsAv(k); if(!dt) return ""; if(a.f && dt < a.f) return "아직 못 들어와요 (" + _bsMS(a.f) + "부터 가능)"; if(a.t && dt > a.t) return "들어올 수 있는 기간이 지났어요 (" + _bsMS(a.t) + "까지)"; return ""; }
// 기간 밖에 잡힌 입고·해동
function _bsAvList(){
  var out = [], S0 = _bsS();
  Object.keys(S0.inb || {}).forEach(function(i){ var x = S0.inb[i], m = _bsAvBad(x.item, x.dt); if(m) out.push({ dt: x.dt, item: x.item, qty: x.qty, m: m, t: "🚚 입고", id: i, tab: "bsStock" }); });
  Object.keys(S0.work || {}).forEach(function(i){ var w = S0.work[i], a = _bsAv(w.item); if(a.f && w.thaw && w.thaw < a.f) out.push({ dt: w.thaw, item: w.item, qty: _bsQE(w), m: "원료가 " + _bsMS(a.f) + "부터 들어와요", t: "🧊 해동", id: i, tab: "bsWork" }); });
  return out.sort(function(a, b){ return a.dt.localeCompare(b.dt); });
}
function _bsRef(p){ return fbDb.ref("/main/Buse/" + BS.cur + (p ? "/" + p : "")); }
function _bsCan(){ return !!ME && ME.r !== "kid" && !(typeof _tpRO === "function" && _tpRO()); }
function _bsSeasons(){ return Object.keys(BS.ALL || {}).sort(); }
// 다른 버전(같은 해를 복사해 숫자만 바꿔 보는 것) — 진짜 시즌과 구분
function _bsIsVer(s){ var v = BS.ALL && BS.ALL[s]; return !!(v && v.ver); }
function _bsRealSeasons(){ return _bsSeasons().filter(function(s){ return !_bsIsVer(s); }); }
function _bsSeaLbl(s){ var v = BS.ALL && BS.ALL[s]; return v && v.ver ? (v.ver.of || "") + " · " + (v.ver.nm || s) + " (다른 버전)" : s + " 시즌"; }

var BS_NOFROM = "(거래처 안 적음)";
function _bsSup(){
  var S = _bsS(), m = {}, g = function(f, k){ f = f || BS_NOFROM; var key = f + "\u0001" + k; return m[key] || (m[key] = { from: f, k: k, order: 0, inq: 0 }); };
  Object.keys(S.items || {}).forEach(function(k){ if(_bsN(S.items[k].order)) g("", k).order += _bsN(S.items[k].order); });
  Object.keys(S.ord || {}).forEach(function(i){ var o = S.ord[i]; g(o.from, o.item).order += _bsN(o.qty); });
  Object.keys(S.inb || {}).forEach(function(i){ var x = S.inb[i]; g(x.from, x.item).inq += _bsN(x.qty); });
  return Object.keys(m).map(function(k){ var r = m[k]; r.left = r.order - r.inq; return r; }).sort(function(a, b){ return a.from.localeCompare(b.from) || _bsMi(a.k) - _bsMi(b.k) || a.k.localeCompare(b.k); });
}
// 💰 발주 단가·금액 (관리자만)
function _bsBoss(){ return !!ME && (ME.r === "super" || ME.r === "admin"); }
function _bsPrLoad(){
  if(!_bsBoss() || BS.PR || BS.prLoading) return; BS.prLoading = true;
  fbDb.ref("/busePrice").once("value").then(function(s){ BS.prLoading = false; BS.PR = s.val() || {}; if(/^bs/.test(CTAB)) draw(); })
    .catch(function(e){ BS.prLoading = false; BS.PR = { __err: e.message || "오류" }; if(/^bs/.test(CTAB)) draw(); });
}
function _bsPrOn(){ return _bsBoss() && !!BS.PR && !BS.PR.__err; }
// kind: ord(발주 id) | items(엑셀에서 온 발주 — 품목). 다른 버전에 따로 적은 게 없으면 복사해 온 시즌 단가
function _bsPr(kind, id, sea){
  if(!_bsPrOn()) return 0; sea = sea || BS.cur;
  for(var i = 0; sea && i < 6; i++){ var v = ((BS.PR[sea] || {})[kind] || {})[id]; if(v != null) return _bsN(v); var S = (BS.ALL || {})[sea]; sea = S && S.ver ? (S.ver.from || S.ver.of) : ""; }
  return 0;
}
// 단가 저장 (0·빈칸 = 지움)
function _bsPrSet(kind, id, v){
  var sea = BS.cur, n = _bsN(v), S = (BS.ALL || {})[sea], val = n > 0 ? n : (S && S.ver ? 0 : null);
  return fbDb.ref("/busePrice/" + sea + "/" + kind + "/" + id).set(val).then(function(){ var P = BS.PR[sea] = BS.PR[sea] || {}; P[kind] = P[kind] || {}; if(val == null) delete P[kind][id]; else P[kind][id] = val; });
}
function bsPrCell(kind, id, el){
  var n = _bsN(el.value); if(n < 0) return toast("단가를 확인해 주세요", true); if(n === _bsPr(kind, id)) return;
  _bsPrSet(kind, id, n).then(function(){ var y = window.scrollY; toast("💰 단가 저장했어요"); setTimeout(function(){ var a = document.activeElement, f = a && a.getAttribute && a.getAttribute("data-pr"); draw(); scrollTo(0, y); if(f){ var e = document.querySelector('[data-pr="' + f + '"]'); if(e){ e.focus({ preventScroll: true }); e.select(); } } }, 0); })
    .catch(function(e){ toast("단가 저장 실패: " + e.message, true); });
}
function _bsWon(n){ return Math.round(_bsN(n)).toLocaleString("ko-KR"); }
// 억·만원으로 짧게
function _bsMan(n){ n = Math.round(_bsN(n) / 10000); var a = Math.floor(n / 10000), b = n % 10000; return (a ? a.toLocaleString("ko-KR") + "억" + (b ? " " : "") : "") + (b || !a ? b.toLocaleString("ko-KR") + "만" : "") + "원"; }
// 거래처+품목별 발주 금액·들어온 금액·들어올 금액 (단가 여러 개면 수량으로 평균)
function _bsPay(){
  var S = _bsS(), A = {}, K = {}, T = { ord: 0, inq: 0, left: 0, noN: 0, noQ: 0 }, add = function(f, k, q, p){ q = _bsN(q); if(!q) return; f = f || BS_NOFROM;
    if(!p){ T.noN++; T.noQ += q; return; } T.ord += q * p;
    [[A, f + "\u0001" + k], [K, k]].forEach(function(x){ var o = x[0][x[1]] || (x[0][x[1]] = { q: 0, amt: 0 }); o.q += q; o.amt += q * p; }); };
  Object.keys(S.items || {}).forEach(function(k){ add("", k, S.items[k].order, _bsPr("items", k)); });
  Object.keys(S.ord || {}).forEach(function(i){ var o = S.ord[i]; add(o.from, o.item, o.qty, _bsPr("ord", i)); });
  var L = _bsSup(), by = {}, rows = {};
  L.forEach(function(r){ var a = A[r.from + "\u0001" + r.k], k = K[r.k], p = a ? a.amt / a.q : k ? k.amt / k.q : 0; rows[r.from + "\u0001" + r.k] = { p: p, ord: a ? a.amt : 0, inq: r.inq * p, left: Math.max(0, r.left) * p }; (by[r.k] = by[r.k] || []).push(r); });
  // 거래처를 다르게 적은 입고가 있으면(발주 없는 거래처로 들어옴) 그 품목은 품목 전체로 남은 양을 셈
  Object.keys(by).forEach(function(k){ var R = by[k], z = function(r){ return rows[r.from + "\u0001" + r.k]; }; R.forEach(function(r){ T.inq += z(r).inq; });
    if(R.some(function(r){ return !r.order && r.inq; }) && K[k]){ var o = 0, q = 0; R.forEach(function(r){ o += r.order; q += r.inq; }); T.left += Math.max(0, o - q) * K[k].amt / K[k].q; }
    else R.forEach(function(r){ T.left += z(r).left; }); });
  return { rows: rows, T: T, item: K };
}
function _bsPayBox(){
  if(!_bsBoss()) return "";
  if(BS.PR && BS.PR.__err) return '<div style="margin-top:8px;padding:8px 12px;background:#fef2f2;border-radius:8px;font-size:13px;color:#b91c1c">💰 발주 단가를 못 읽었어요 (' + esc(BS.PR.__err) + ') — 보안 규칙(busePrice) 게시가 필요해요</div>';
  if(!BS.PR){ _bsPrLoad(); return '<div class="mut" style="margin-top:8px;font-size:12.5px">💰 단가 불러오는 중...</div>'; }
  var T = _bsPay().T, box = function(lb, v, c, bg){ return '<div style="flex:1;min-width:150px;background:' + bg + ';border-radius:8px;padding:8px 12px"><div style="font-size:12.5px;color:#475569;font-weight:700">' + lb + '</div><div style="font-size:19px;font-weight:900;color:' + c + '">' + _bsMan(v) + '</div><div style="font-size:11.5px;color:#64748b">' + _bsWon(v) + '원</div></div>'; };
  return '<div style="margin-top:8px;border:2px solid #b45309;border-radius:10px;padding:9px 10px"><div style="font-weight:900;color:#b45309;margin-bottom:6px">💰 발주 금액 <span style="font-size:11.5px;background:#475569;color:#fff;border-radius:8px;padding:1px 7px">🔒 관리자만 보임</span></div><div style="display:flex;gap:8px;flex-wrap:wrap">' + box("총 발주 금액", T.ord, "#111", "#fff7ed") + box("들어온 만큼", T.inq, "#16a34a", "#f0fdf4") + box("앞으로 들어올 것 (더 필요한 돈)", T.left, "#dc2626", "#fef2f2") + '</div>' +
    (T.noN ? '<div style="margin-top:6px;font-size:13px;color:#b91c1c;font-weight:700">⚠️ 단가 안 적은 발주 ' + T.noN + '줄 (' + _bsW(T.noQ) + '개)은 총 발주 금액에서 빠져 있어요 — 아래 표 단가 칸에 바로 적으세요</div>' : '') + '</div>';
}
function _bsPrInp(kind, id){ var p = _bsPr(kind, id); return '<input type="text" inputmode="numeric" data-won data-pr="' + kind + ':' + esc(id) + '" value="' + (p ? _bsWon(p) : "") + '" placeholder="단가" onfocus="this.select()" onkeydown="if(event.key===\'Enter\')this.blur()" onchange="bsPrCell(\'' + kind + '\',\'' + esc(id) + '\',this)" style="width:88px;padding:4px 6px;text-align:right;border:1px solid ' + (p ? "#cbd5e1" : "#f59e0b") + ';border-radius:5px;background:' + (p ? "#fff" : "#fffbeb") + '">'; }
function _bsFroms(){ var m = {}, S = _bsS(); ["ord", "inb"].forEach(function(n){ var o = S[n] || {}; Object.keys(o).forEach(function(i){ if(o[i].from) m[o[i].from] = 1; }); }); return Object.keys(m).sort(); }
function _bsFromList(id){ return '<datalist id="' + id + '">' + _bsFroms().map(function(x){ return '<option value="' + esc(x) + '">'; }).join("") + '</datalist>'; }
function _bsNms(){ var m = {}, W = _bsS().work || {}; Object.keys(W).forEach(function(i){ if(W[i].nm) m[W[i].nm] = 1; }); Object.keys(_bsS().items || {}).forEach(function(k){ var n = _bsS().items[k].nm; if(n) m[n] = 1; }); return Object.keys(m).sort(); }
function _bsLoad(){
  if(BS.loading) return; BS.loading = true;
  fbDb.ref("/main/BuseMap").once("value").then(function(s){ var v = s.val(); if(v && v.length){ BS.MAP = v; if(/^bs/.test(CTAB)) draw(); } }).catch(function(){});
  fbDb.ref("/main/Buse").once("value").then(function(s){
    BS.loading = false; BS.ALL = s.val() || {};
    var ss = _bsSeasons();
    if(!BS.cur || ss.indexOf(BS.cur) < 0){ try { BS.cur = localStorage.getItem("gm_buse_season") || ""; } catch(e){} if(ss.indexOf(BS.cur) < 0) BS.cur = ss[ss.length - 1] || ""; }
    if(/^bs/.test(CTAB)) draw();
  }).catch(function(e){ BS.loading = false; toast("부세 작업 불러오기 실패: " + e.message, true); });
}

// ── 계산 ──
// 작업이 걸린 구역별 두름 [{loc, doo}] — 여러 곳이면 앞 구역은 적은 대로, 마지막 구역은 나머지 (수량이 바뀌어도 합계 맞음)
function _bsParts(r){
  var L = r.locs && r.locs.length ? r.locs : (r.loc ? [{ loc: r.loc }] : []), out = [], used = 0;
  L.forEach(function(p, i){ var d = i === L.length - 1 ? Math.max(0, r.doo - used) : Math.min(_bsN(p.doo), Math.max(0, r.doo - used)); used += d; out.push({ loc: p.loc, doo: d }); });
  return out;
}
function _bsLocTxt(r, html){ var P = r.parts || _bsParts(r); if(P.length < 2) return html ? esc(r.loc || "") : (r.loc || ""); return P.map(function(p){ return html ? esc(p.loc) + ' <span style="font-size:11px;color:#475569">' + _bsW(p.doo) + '</span>' : p.loc + "(" + Math.round(p.doo * 10) / 10 + ")"; }).join(html ? "<br>" : "·"); }
function _bsQE(w){ return (w.qtyA === "" || w.qtyA == null) ? _bsN(w.qty) : _bsN(w.qtyA); }   // 실제 작업 수량이 있으면 그걸로
function _bsWork(){
  var W = _bsS().work || {}, rows = Object.keys(W).map(function(id){ var w = W[id], q = _bsQE(w), wp = w.dry ? _bsAdd(w.dry, w.dur) : "";
    return Object.assign({ id: id }, w, { qp: _bsN(w.qty), qty: q, doo: _bsDoo(w.item, q), walkP: wp, walk: w.hold ? "" : (w.walkA || wp), days: w.walkA && w.dry ? _bsDiff(w.walkA, w.dry) : _bsN(w.dur) }); });
  rows.sort(function(a, b){ return String(a.thaw).localeCompare(String(b.thaw)) || String(a.dry).localeCompare(String(b.dry)) || String(a.id).localeCompare(String(b.id)); });
  rows.forEach(function(r, i){ r._o = i; r.parts = _bsParts(r); if(r.locs && r.locs.length) r.loc = r.parts.map(function(p){ return p.loc; }).join("·"); });
  rows.slice().sort(function(a, b){ return String(a.walk || "9").localeCompare(String(b.walk || "9")) || a._o - b._o; }).forEach(function(r, i){ r.seq = i + 1; });   // 걷는 순번
  return rows;
}
function _bsState(r, t){
  if(r.hold) return ["널기 보류", "#7c3aed"];
  if(r.walk && t >= r.walk) return ["걷음", "#64748b"];
  if(r.dry && t >= r.dry) return ["건조 중", "#16a34a"];
  if(r.thaw && t >= r.thaw) return ["해동 중", "#2563eb"];
  return ["예정", "#a16207"];
}
// 날짜순 원료 장부 (입고 + 작업) — 품목별 냉장고 재고·거래처 남은 누계
function _bsOrd(){ var S = _bsS(), m = {}; Object.keys(S.items || {}).forEach(function(k){ m[k] = _bsN(S.items[k].order); }); Object.keys(S.ord || {}).forEach(function(id){ var o = S.ord[id]; m[o.item] = (m[o.item] || 0) + _bsN(o.qty); }); return m; }
function _bsLedger(){
  var S = _bsS(), ordM = _bsOrd(), ev = [], supO = {};
  _bsSup().forEach(function(r){ supO[r.from + "\u0001" + r.k] = r.order; });
  Object.keys(S.inb || {}).forEach(function(id){ var x = S.inb[id]; ev.push({ id: id, t: "in", slip: _bsSlip(id, x), dt: x.dt || "", item: x.item, qty: _bsN(x.qty), note: (x.from ? x.from + (x.note ? " · " : "") : "") + (x.note || ""), from: x.from || "" }); });
  Object.keys(S.sale || {}).forEach(function(id){ var x = S.sale[id]; ev.push({ id: id, t: "sale", dt: x.dt || "", item: x.item, qty: _bsN(x.qty), note: (x.to ? x.to + (x.note ? " · " : "") : "") + (x.note || ""), to: x.to || "" }); });
  _bsWork().forEach(function(r){ ev.push({ id: r.id, t: "work", dt: r.thaw || "", item: r.item, qty: _bsN(r.qty), note: (r.seq ? r.seq + "번 · " : "") + _bsW(r.doo) + "두름" + (r.loc ? " · " + r.loc : ""), seq: r.seq, days: r.days, dry: r.dry, walk: r.walk, hold: r.hold }); });
  ev.sort(function(a, b){ return a.dt.localeCompare(b.dt) || (a.t === b.t ? 0 : a.t === "in" ? -1 : 1); });
  var fr = {}, cin = {}, cinS = {};
  ev.forEach(function(e){
    if(e.t === "in"){ cin[e.item] = (cin[e.item] || 0) + e.qty; fr[e.item] = (fr[e.item] || 0) + e.qty; var sk = (e.from || BS_NOFROM) + "\u0001" + e.item; cinS[sk] = (cinS[sk] || 0) + e.qty; e.busanS = (supO[sk] || 0) - cinS[sk]; }
    else fr[e.item] = (fr[e.item] || 0) - e.qty;
    e.fridge = fr[e.item]; e.busan = (ordM[e.item] || 0) - (cin[e.item] || 0);
  });
  return ev;
}
// 🚚 배차 여유 — 입고 날짜(차)마다 이 차가 언제까지 와도 작업이 안 막히나
// 그 날 들어오는 품목마다: 이 차 몫을 빼고 냉장고를 따라가다 처음 모자라는 해동일 하루 전 = 늦어도 이 날
function _bsSlack(){
  var S = _bsS(), led = _bsLedger(), g = {};
  Object.keys(S.inb || {}).forEach(function(id){ var x = S.inb[id]; if(!x.dt) return; var d = g[x.dt] || (g[x.dt] = { dt: x.dt, qty: 0, items: {}, notes: {} }); d.qty += _bsN(x.qty); d.items[x.item] = (d.items[x.item] || 0) + _bsN(x.qty); if(x.note) d.notes[x.note] = 1; });
  return Object.keys(g).sort().map(function(dt){
    var d = g[dt], late = null, why = "";
    Object.keys(d.items).forEach(function(k){
      var fr = 0, hit = null;
      led.forEach(function(e){ if(hit || e.item !== k) return; var q = e.qty; if(e.t === "in" && e.dt === dt) q -= Math.min(q, d.items[k]); fr += e.t === "in" ? q : -q; if(e.t === "work" && e.dt >= dt && fr < 0) hit = e.dt; });
      if(hit){ var l = _bsAdd(hit, -1); if(!late || l < late){ late = l; why = k + " " + _bsMS(hit) + " 해동"; } }
    });
    d.late = late; d.why = why; d.slack = late ? _bsDiff(late, dt) : null; return d;
  });
}
function _bsSlackBox(){
  var L = _bsSlack(); if(!L.length) return "";
  var h = '<div class="card" style="margin-bottom:10px;padding:0;overflow:hidden"><div style="padding:10px 12px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px"><div><b>🚚 배차 여유</b> <span class="mut" style="font-size:12px">— 차(입고 날짜)마다 늦어도 언제까지 와야 작업이 안 막히는지</span></div>' + _bsB("#0e7490", "📄 거래처에 줄 입고 일정", "bsInSch()") + '</div><div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:13px;min-width:640px"><thead><tr style="background:#ecfeff">';
  ["입고 날짜", "수량", "싣는 것", "늦어도", "여유", "왜"].forEach(function(x, i){ h += '<th style="padding:7px 6px;border-bottom:2px solid #a5f3fc;white-space:nowrap;text-align:' + (i === 1 ? "right" : "left") + '">' + x + '</th>'; });
  h += '</tr></thead><tbody>';
  L.forEach(function(d){
    var col = d.slack == null ? "#16a34a" : d.slack < 0 ? "#dc2626" : d.slack === 0 ? "#b45309" : "#16a34a";
    var tag = d.slack == null ? "끝까지 안 막힘" : d.slack < 0 ? "⚠️ " + (-d.slack) + "일 늦음" : d.slack === 0 ? "딱 맞음" : "+" + d.slack + "일 늦춰도 돼요";
    h += '<tr><td style="padding:6px;border-bottom:1px solid #f1f5f9;white-space:nowrap">' + _bsDH(d.dt) + '</td><td style="padding:6px;border-bottom:1px solid #f1f5f9;text-align:right;font-weight:800">' + _bsW(d.qty) + '</td>';
    h += '<td style="padding:6px;border-bottom:1px solid #f1f5f9;font-size:12.5px">' + Object.keys(d.items).map(function(k){ return esc(_bsBase(k)) + ' ' + _bsW(d.items[k]); }).join(" · ") + '</td>';
    h += '<td style="padding:6px;border-bottom:1px solid #f1f5f9;white-space:nowrap;font-weight:800">' + (d.late ? _bsDH(d.late) : '-') + '</td><td style="padding:6px;border-bottom:1px solid #f1f5f9;white-space:nowrap"><span style="background:' + col + ';color:#fff;border-radius:8px;padding:1px 8px;font-weight:800;font-size:12px">' + tag + '</span></td><td style="padding:6px;border-bottom:1px solid #f1f5f9;font-size:12px;color:#475569">' + (d.why ? esc(d.why) + ' 때문' : '') + '</td></tr>';
  });
  return h + '</tbody></table></div><div class="mut" style="font-size:11.5px;padding:6px 12px">같은 날 들어오는 걸 한 차로 봐요 · 한 차를 늦추면 그 뒤 차 여유도 바뀌니 하나씩 바꿔 보세요</div></div>';
}
// 🧊 수량 넣는 동안 바로 보는 냉장고 — chg = {t:"in"|"work"|"sale", id, dt, item, qty}
function _bsSim(chg){
  var k = chg.item; if(!k) return null;
  var ev = _bsLedger().filter(function(e){ return e.item === k && !(e.t === chg.t && e.id === chg.id && chg.id); }).map(function(e){ return { t: e.t, dt: e.dt, qty: e.qty, me: false }; });
  if(chg.dt && chg.qty) ev.push({ t: chg.t, dt: chg.dt, qty: chg.qty, me: true });
  ev.sort(function(a, b){ return a.dt.localeCompare(b.dt) || (a.t === b.t ? (a.me ? 1 : -1) * 0 : a.t === "in" ? -1 : 1); });
  var fr = 0, before = 0, after = null, short = null;
  ev.forEach(function(e){
    if(e.me) before = fr;
    fr += e.t === "in" ? e.qty : -e.qty;
    if(e.me) after = fr;
    if(e.t !== "in" && fr < 0 && !short) short = { dt: e.dt, n: -fr, me: e.me, t: e.t };
  });
  return { before: before, after: after, short: short, end: fr };
}
function _bsSimHtml(chg){
  var r = _bsSim(chg); if(!r || !chg.dt || !chg.qty) return "";
  var lbl = esc(_bsBase(chg.item)), h = '';
  if(chg.t === "in") h += '🧊 ' + _bsMS(chg.dt) + ' 들어온 뒤 냉장고 ' + lbl + ' <b style="font-size:15px">' + _bsW(r.after) + '개</b>';
  else h += '🧊 ' + _bsMS(chg.dt) + ' 냉장고 ' + lbl + ' ' + _bsW(r.before) + '개 → ' + (chg.t === "sale" ? "판매" : "작업") + ' ' + _bsW(chg.qty) + '개 빼면 ' + (r.after < 0 ? '<b style="font-size:16px;color:#fff;background:#dc2626;border-radius:6px;padding:0 7px">' + _bsW(r.after) + ' (' + _bsW(-r.after) + '개 모자람)</b>' : '<b style="font-size:15px;color:#15803d">' + _bsW(r.after) + '개 남음</b>');
  if(r.short && !(r.short.me)) h += '<div style="color:#dc2626;font-weight:800">⚠️ 이 수량이면 뒤에 ' + _bsMS(r.short.dt) + ' ' + (r.short.t === "sale" ? "판매" : "해동") + ' 때 ' + lbl + ' ' + _bsW(r.short.n) + '개 모자라요</div>';
  else if(!r.short) h += '<div style="color:#475569;font-size:12px">끝까지 모자라는 날 없음 · 다 쓰고 남는 것 ' + _bsW(r.end) + '개</div>';
  var bad = (r.after != null && r.after < 0) || r.short;
  return '<div style="margin-top:8px;padding:8px 12px;border-radius:8px;font-size:13.5px;line-height:1.7;background:' + (bad ? "#fef2f2;border:2px solid #dc2626" : "#f0fdf4;border:2px solid #16a34a") + '">' + h + '</div>';
}
// 📄 거래처에 줄 입고 일정 (날짜·품목·수량만 — 비고·판매처 같은 우리 내용은 안 나감)
function _bsSchRows(from){
  var S = _bsS(), g = {};
  Object.keys(S.inb || {}).forEach(function(id){ var x = S.inb[id]; if(!x.dt || (from && (x.from || "") !== from)) return; var d = g[x.dt] || (g[x.dt] = { dt: x.dt, items: {}, qty: 0 }); d.items[x.item] = (d.items[x.item] || 0) + _bsN(x.qty); d.qty += _bsN(x.qty); });
  return Object.keys(g).sort().map(function(dt, i){ var d = g[dt]; d.no = i + 1; d.list = Object.keys(d.items).sort(function(a, b){ return _bsMi(a) - _bsMi(b) || a.localeCompare(b); }).map(function(k){ return { k: k, q: d.items[k] }; }); return d; }).filter(function(d){ return !(BS.schF && d.dt < BS.schF) && !(BS.schT && d.dt > BS.schT); });
}
function bsInSch(){
  var fr = _bsFroms(), cnt = {}; Object.keys(_bsS().inb || {}).forEach(function(i){ var f = _bsS().inb[i].from || ""; cnt[f] = (cnt[f] || 0) + 1; });
  if(BS.schFrom == null || (BS.schFrom && fr.indexOf(BS.schFrom) < 0)) BS.schFrom = fr.slice().sort(function(a, b){ return (cnt[b] || 0) - (cnt[a] || 0); })[0] || "";
  var R = _bsSchRows(BS.schFrom), tot = {}, all = 0;
  R.forEach(function(d){ d.list.forEach(function(x){ tot[x.k] = (tot[x.k] || 0) + x.q; }); all += d.qty; });
  var h = '<h3 style="margin:0 0 8px">📄 거래처에 줄 입고 일정 <button class="btn" style="background:#475569;float:right" onclick="closePopup()">닫기</button></h3>';
  h += '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:8px"><label style="font-size:13px;font-weight:800">거래처 <select onchange="BS.schFrom=this.value;bsInSch()" style="padding:6px;border:2px solid #0e7490;border-radius:6px;font-size:14px">' + fr.map(function(f){ return '<option' + (f === BS.schFrom ? " selected" : "") + '>' + esc(f) + '</option>'; }).join("") + '<option value=""' + (BS.schFrom === "" ? " selected" : "") + '>(전체)</option></select></label><label style="font-size:13px;font-weight:800">날짜 <input type="date" value="' + esc(BS.schF || "") + '" onchange="BS.schF=this.value;bsInSch()" style="padding:5px;border:1px solid #cbd5e1;border-radius:6px"> ~ <input type="date" value="' + esc(BS.schT || "") + '" onchange="BS.schT=this.value;bsInSch()" style="padding:5px;border:1px solid #cbd5e1;border-radius:6px"></label>' + (BS.schF || BS.schT ? _bsB("#64748b", "날짜 전체", "BS.schF=BS.schT='';bsInSch()", "padding:3px 8px") : '') + '<span class="mut" style="font-size:12px">날짜·품목·수량만 나가요 (비고·판매처는 안 나감)</span></div>';
  h += '<div style="max-height:50vh;overflow:auto">' + _bsSchTable(R, tot, all) + '</div>';
  h += '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px;justify-content:flex-end">' + _bsB("#1d4ed8", "🖨 인쇄", "bsInSchPrint()") + _bsB("#047857", "📊 엑셀", "bsInSchXl()") + _bsB("#7c3aed", "📋 문자로 복사", "bsInSchCopy()") + '</div>';
  openPopup(h, 640);
}
function _bsSchTable(R, tot, all){
  var B = 'border:1px solid #94a3b8;padding:6px 8px', h = '<table style="width:100%;border-collapse:collapse;font-size:14px"><thead><tr style="background:#ecfeff"><th style="' + B + '">차</th><th style="' + B + '">입고 날짜</th><th style="' + B + '">품목</th><th style="' + B + ';text-align:right">수량 (상자)</th><th style="' + B + ';text-align:right">차 합계</th></tr></thead><tbody>';
  if(!R.length) h += '<tr><td colspan="5" style="' + B + ';text-align:center;color:#64748b">입고 일정이 없어요</td></tr>';
  R.forEach(function(d){ d.list.forEach(function(x, j){
    h += '<tr>' + (j ? '' : '<td rowspan="' + d.list.length + '" style="' + B + ';text-align:center;font-weight:800">' + d.no + '차</td><td rowspan="' + d.list.length + '" style="' + B + ';white-space:nowrap;font-weight:800">' + _bsMD(d.dt) + '</td>') + '<td style="' + B + '">' + esc(_bsLbl(x.k)) + '</td><td style="' + B + ';text-align:right">' + _bsW(x.q) + '</td>' + (j ? '' : '<td rowspan="' + d.list.length + '" style="' + B + ';text-align:right;font-weight:800">' + _bsW(d.qty) + '</td>') + '</tr>'; }); });
  if(R.length){
    var ks = Object.keys(tot).sort(function(a, b){ return _bsMi(a) - _bsMi(b) || a.localeCompare(b); });
    ks.forEach(function(k, j){ h += '<tr style="background:#f1f5f9">' + (j ? '' : '<td colspan="2" rowspan="' + ks.length + '" style="' + B + ';text-align:center;font-weight:800">품목별 합계</td>') + '<td style="' + B + '">' + esc(_bsLbl(k)) + '</td><td style="' + B + ';text-align:right;font-weight:800">' + _bsW(tot[k]) + '</td>' + (j ? '' : '<td rowspan="' + ks.length + '" style="' + B + ';text-align:right;font-weight:900">' + _bsW(all) + '</td>') + '</tr>'; });
  }
  return h + '</tbody></table>';
}
function _bsSchTitle(){ return "가문굴비 부세 원료 입고 일정" + (BS.schFrom ? " — " + BS.schFrom : ""); }
function bsInSchPrint(){
  var R = _bsSchRows(BS.schFrom), tot = {}, all = 0; R.forEach(function(d){ d.list.forEach(function(x){ tot[x.k] = (tot[x.k] || 0) + x.q; }); all += d.qty; });
  var h = '<div style="padding:4px 2px"><h2 style="text-align:center;margin:0 0 4px">' + esc(_bsSchTitle()) + '</h2><div style="text-align:right;font-size:12px;margin-bottom:8px">가문굴비영어조합법인 · ' + _bsMD(_bsToday()) + '</div>' + _bsSchTable(R, tot, all) + '</div>';
  if(typeof _docPrint === "function") _docPrint({ title: _bsSchTitle(), html: h, key: "gm_bsSch", xl: "bsInSchXl()" });
}
function bsInSchXl(){
  if(typeof XLSX === "undefined") return toast("엑셀 도구를 못 불러왔어요", true);
  var R = _bsSchRows(BS.schFrom), aoa = [[_bsSchTitle()], [], ["차", "입고 날짜", "요일", "품목", "수량 (상자)", "차 합계"]], tot = {}, all = 0;
  R.forEach(function(d){ d.list.forEach(function(x, j){ aoa.push([j ? "" : d.no + "차", j ? "" : d.dt, j ? "" : _bsWd(d.dt), _bsLbl(x.k), x.q, j ? "" : d.qty]); tot[x.k] = (tot[x.k] || 0) + x.q; }); all += d.qty; });
  aoa.push([]); Object.keys(tot).sort(function(a, b){ return _bsMi(a) - _bsMi(b); }).forEach(function(k, j){ aoa.push([j ? "" : "품목별 합계", "", "", _bsLbl(k), tot[k], j ? "" : all]); });
  var ws = XLSX.utils.aoa_to_sheet(aoa); ws["!cols"] = [{ wch: 8 }, { wch: 12 }, { wch: 6 }, { wch: 16 }, { wch: 12 }, { wch: 10 }];
  var wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, "입고 일정");
  XLSX.writeFile(wb, "부세_입고일정" + (BS.schFrom ? "_" + BS.schFrom : "") + "_" + _bsToday().replace(/-/g, "") + ".xlsx");
}
function _bsSchText(){
  var R = _bsSchRows(BS.schFrom), t = "[" + _bsSchTitle() + "]\n";
  R.forEach(function(d){ t += d.no + "차 " + _bsMS(d.dt) + " : " + d.list.map(function(x){ return _bsBase(x.k) + " " + _bsW(x.q); }).join(", ") + " (" + _bsW(d.qty) + "상자)\n"; });
  return t + "\n가문굴비영어조합법인";
}
function bsInSchCopy(){
  var t = _bsSchText();
  var done = function(){ toast("📋 복사했어요 — 문자·카톡에 붙여넣기"); };
  if(navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(done).catch(function(){ prompt("아래 글을 복사하세요", t); });
  else prompt("아래 글을 복사하세요", t);
}
// 해동할 때 냉장고 재고가 모자란 작업 { id: {short, busan, dt, item} }
function _bsShort(){ var m = {}; _bsLedger().forEach(function(e){ if(e.t === "work" && e.fridge < 0) m[e.id] = { short: Math.min(e.qty, -e.fridge), busan: e.busan, dt: e.dt, item: e.item }; }); return m; }
// 발주보다 더 들어온 품목 (입고 > 발주) — 발주 없이 들어온 것 포함
function _bsOver(){
  var S = _bsS(), sup = _bsSup();
  return sup.filter(function(r){ return r.inq > r.order; }).map(function(r){
    // 어디서 들어왔나: 그 거래처·품목 입고 줄 (날짜·수량)
    var ins = Object.keys(S.inb || {}).map(function(i){ return Object.assign({ id: i }, S.inb[i]); }).filter(function(x){ return (x.from || BS_NOFROM) === r.from && x.item === r.k; }).sort(function(a, b){ return String(a.dt).localeCompare(String(b.dt)); });
    // 같은 품목인데 다른 거래처에 발주가 남아 있으면 → 거래처를 잘못(안) 적은 것일 수 있음
    var hint = sup.filter(function(o){ return o.k === r.k && o.from !== r.from && o.order > o.inq; }).map(function(o){ return o.from + " 발주 " + _bsW(o.order - o.inq) + "개 남음"; });
    return { from: r.from, k: r.k, over: r.inq - r.order, order: r.order, inq: r.inq, ins: ins, hint: hint }; });
}
// 입고에 거래처를 안 적었을 때: 그 품목을 발주한 거래처가 한 곳뿐이면 그 거래처로
function _bsOneFrom(item){ var S = _bsS(), m = {}; Object.keys(S.ord || {}).forEach(function(i){ var o = S.ord[i]; if(o.item === item && o.from) m[o.from] = 1; }); var k = Object.keys(m); return k.length === 1 ? k[0] : ""; }
function _bsOverflow(rows){
  rows = rows || _bsWork(); var live = rows.filter(function(r){ return r.dry && r.walk; }), out = { zones: [], ids: {}, slids: {}, days: 0, shared: [], sids: {} };
  if(!live.length) return out;
  var d0 = live.reduce(function(a, r){ return r.dry < a ? r.dry : a; }, live[0].dry), d1 = live.reduce(function(a, r){ return r.walk > a ? r.walk : a; }, live[0].walk);
  _bsZones().forEach(function(z){
    var cap = _bsN(z.cap); if(!cap) return; var rg = [], cur = null, sg = [], sc = null;
    for(var d = d0; d < d1; d = _bsAdd(d, 1)){
      var o = _bsOcc(z.nm, d, null, rows);
      if(o.doo > cap){
        if(!cur){ cur = { st: d, en: d, max: 0, maxd: d, ids: {} }; rg.push(cur); }
        cur.en = d; if(o.doo > cur.max){ cur.max = o.doo; cur.maxd = d; }
        o.list.forEach(function(r){ cur.ids[r.id] = r; });
        out.days++; sc = null;
      } else {
        cur = null;
        if(o.list.length > 1){   // 같이 걸려 있지만 양은 됨
          if(!sc){ sc = { st: d, en: d, max: 0, maxd: d, ids: {} }; sg.push(sc); }
          sc.en = d; if(o.doo > sc.max){ sc.max = o.doo; sc.maxd = d; }
          o.list.forEach(function(r){ sc.ids[r.id] = r; out.sids[r.id] = 1; });
        } else sc = null;
      }
    }
    if(sg.length) out.shared.push({ nm: z.nm, cap: cap, ranges: sg });
    rg.forEach(function(g){ g.slight = g.max - cap <= cap * BS_SLIGHT; Object.keys(g.ids).forEach(function(k){ var m = g.slight ? out.slids : out.ids; m[k] = m[k] || []; if(m[k].indexOf(z.nm) < 0) m[k].push(z.nm); }); });
    if(rg.length) out.zones.push({ nm: z.nm, cap: cap, ranges: rg, hard: rg.some(function(g){ return !g.slight; }), days: rg.reduce(function(a, x){ return a + _bsDiff(x.en, x.st) + 1; }, 0) });
  });
  return out;
}
// 알림에서 누르면 그 줄로 가기 — tab(bsWork 작업 일정 / bsStock 입고·재고)의 그 줄을 화면 가운데로 + 잠깐 노란색
function bsGoRow(tab, id){
  closePopup(); var go = function(){ if(CTAB !== tab){ CTAB = tab; if(typeof mkTabs === "function") mkTabs(); } draw(); }; go();
  setTimeout(function(){
    var el = document.getElementById("bsR_" + id);
    if(!el && tab === "bsStock"){ BS.item = ""; BS.sf = "all"; draw(); el = document.getElementById("bsR_" + id); }   // 걸러 보기 때문에 안 보이면 전체로
    if(!el) return toast("그 줄을 찾지 못했어요", true);
    el.scrollIntoView({ block: "center" });
    if(el.animate) [].forEach.call(el.children, function(td){ td.animate([{ background: "#fde047" }, { background: "#fde047", offset: 0.7 }, { background: "transparent" }], { duration: 3500 }); });
  }, 60);
}
function bsGoZone(d){ closePopup(); if(CTAB !== "bsZone"){ CTAB = "bsZone"; if(typeof mkTabs === "function") mkTabs(); } bsZGo(d); }
function _bsLk(on, html){ return '<a href="javascript:void 0" onclick="' + on + '" title="누르면 그쪽으로 가요" style="color:inherit;text-decoration:underline;text-underline-offset:3px;cursor:pointer">' + html + '</a>'; }
function _bsOverHtml(ovf){
  ovf = ovf || _bsOverflow(); if(!ovf.zones.length) return "";
  var box = function(slight){
    var L = []; ovf.zones.forEach(function(z){ z.ranges.forEach(function(g){ if(!!g.slight === slight) L.push([z, g]); }); }); if(!L.length) return "";
    var c = slight ? ["#d97706", "#fff7ed", "#9a3412", "#f59e0b"] : ["#dc2626", "#fef2f2", "#7f1d1d", "#dc2626"];
    var h = '<div style="border:3px solid ' + c[0] + ';background:' + c[1] + ';border-radius:10px;padding:10px 12px;margin-bottom:8px"><div style="font-weight:900;color:' + c[0] + ';font-size:15.5px;margin-bottom:4px">' + (slight ? '🟠 살짝 넘침 ' + L.length + '건 — 겹치지만 널 수 있겠어요 (최대의 ' + Math.round(BS_SLIGHT * 100) + '% 이내)' : '🔴 건조장 자리 넘침 ' + L.length + '건 — 같은 날 최대 두름보다 많이 걸려 있어요') + '</div><div style="font-size:13.5px;line-height:1.85">';
    L.forEach(function(x){ var z = x[0], g = x[1], who = Object.keys(g.ids).map(function(k){ var r = g.ids[k]; return _bsLk("bsGoRow('bsWork','" + k + "')", esc(_bsBase(r.item)) + ' ' + _bsW(r.doo) + '두름(' + _bsMS(r.dry) + '~' + _bsMS(r.walk) + ')'); });
      h += '<div><span onclick="bsGoZone(\'' + g.maxd + '\')" title="누르면 그날 건조장 배치도로 가요" style="cursor:pointer;background:' + c[3] + ';color:#fff;border-radius:8px;padding:1px 8px;font-weight:800">🗺 ' + esc(z.nm) + '</span> ' + _bsDH(g.st) + (g.en !== g.st ? ' ~ ' + _bsDH(g.en) : '') + ' <b style="color:' + c[0] + '">' + (_bsDiff(g.en, g.st) + 1) + '일 · +' + _bsW(g.max - z.cap) + '두름</b> (가장 많은 날 ' + _bsMS(g.maxd) + ' ' + _bsW(g.max) + ' / ' + _bsW(z.cap) + ')<div style="font-size:12.5px;color:' + c[2] + ';margin-left:6px">└ 겹친 작업: ' + who.join(" + ") + '</div></div>'; });
    return h + (slight ? '' : '<div style="font-size:12px;color:#7f1d1d;margin-top:2px">→ 작업을 다른 구역으로 옮기거나, 여러 구역에 나눠 널거나, 너는 날을 미뤄 주세요</div>') + '</div></div>';
  };
  return box(false) + box(true);
}
function _bsSharedHtml(ovf){
  ovf = ovf || _bsOverflow(); if(!ovf.shared.length) return "";
  var h = '<div style="border:3px solid #16a34a;background:#f0fdf4;border-radius:10px;padding:10px 12px;margin-bottom:8px"><div style="font-weight:900;color:#166534;font-size:15.5px;margin-bottom:4px">↔ 겹치는 곳 ' + ovf.shared.length + '곳 — 같은 구역에 같이 걸리지만 최대 두름 안이라 ✅ 가능</div><div style="font-size:13px;line-height:1.85">';
  ovf.shared.forEach(function(z){ z.ranges.forEach(function(g){
    var who = Object.keys(g.ids).map(function(k){ var r = g.ids[k]; return esc(_bsBase(r.item)) + ' ' + _bsW(r.doo) + '(' + _bsMS(r.dry) + '~' + _bsMS(r.walk) + ')'; });
    h += '<div><span style="background:#16a34a;color:#fff;border-radius:8px;padding:1px 8px;font-weight:800">↔ ' + esc(z.nm) + '</span> <b>' + _bsMS(g.st) + (g.en !== g.st ? '~' + _bsMS(g.en) : '') + ' 겹침</b> · ' + who.join(" + ") + ' → 가장 많은 날 <b>' + _bsW(g.max) + ' / ' + _bsW(z.cap) + '</b>두름 <b style="color:#16a34a">✅ 가능</b></div>'; }); });
  return h + '</div></div>';
}
function _bsAlertHtml(){
  var sh = _bsShort(), ks = Object.keys(sh).sort(function(a, b){ return sh[a].dt.localeCompare(sh[b].dt); }), ov = _bsOver(), h = _bsOverHtml();
  if(ks.length){
    h += '<div style="border:2px solid #dc2626;background:#fef2f2;border-radius:10px;padding:10px 12px;margin-bottom:8px"><div style="font-weight:900;color:#b91c1c;font-size:15px;margin-bottom:4px">🔴 가문 재고 부족 ' + ks.length + '건 — 냉장고에 없는데 해동하게 잡혀 있어요</div><div style="font-size:13.5px;line-height:1.9">';
    ks.forEach(function(k){ var x = sh[k]; h += '<div>' + _bsLk("bsGoRow('bsWork','" + k + "')", _bsDH(x.dt) + ' <b>' + esc(_bsLbl(x.item)) + '</b> 해동') + ' → <span style="background:#dc2626;color:#fff;border-radius:8px;padding:1px 8px;font-weight:800">' + _bsW(x.short) + '개 모자람</span> · ' + (x.busan > 0 ? '거래처에 ' + _bsW(x.busan) + '개 남음 → <b>그 전에 입고 필요</b>' : '<b>거래처에도 없음 → 발주·계획 확인</b>') + '</div>'; });
    h += '</div></div>';
  }
  var avb = _bsAvList();
  if(avb.length){
    h += '<div style="border:2px solid #7c3aed;background:#f5f3ff;border-radius:10px;padding:10px 12px;margin-bottom:8px"><div style="font-weight:900;color:#6d28d9;font-size:15px;margin-bottom:4px">🟣 원료가 들어올 수 없는 날에 잡힌 것 ' + avb.length + '건</div><div style="font-size:13.5px;line-height:1.9">';
    avb.forEach(function(x){ h += '<div>' + _bsLk("bsGoRow('" + x.tab + "','" + x.id + "')", _bsDH(x.dt) + ' ' + x.t + ' <b>' + esc(_bsLbl(x.item)) + '</b> ' + _bsW(x.qty) + '개') + ' → <span style="background:#7c3aed;color:#fff;border-radius:8px;padding:1px 8px;font-weight:800">' + x.m + '</span></div>'; });
    h += '</div></div>';
  }
  if(ov.length){
    h += '<div style="border:2px solid #ea580c;background:#fff7ed;border-radius:10px;padding:10px 12px;margin-bottom:8px"><div style="font-weight:900;color:#c2410c;font-size:15px;margin-bottom:4px">🟠 발주보다 더 들어옴 ' + ov.length + '품목 — 발주 수량이 맞는지 확인해 주세요</div><div style="font-size:13.5px;line-height:1.9">';
    ov.forEach(function(x){ h += '<div><b>' + esc(x.from) + '</b> · <b>' + esc(_bsLbl(x.k)) + '</b> 발주 ' + _bsW(x.order) + ' · 입고 ' + _bsW(x.inq) + ' → <span style="background:#ea580c;color:#fff;border-radius:8px;padding:1px 8px;font-weight:800">' + _bsW(x.over) + '개 더 들어옴</span>' + (x.order ? '' : ' <span style="color:#c2410c">(이 거래처 발주 기록 없음)</span>') + '<div style="font-size:12.5px;color:#9a3412;margin-left:10px;line-height:1.6">입고: ' + x.ins.map(function(i){ return _bsLk("bsGoRow('bsStock','" + i.id + "')", _bsMS(i.dt) + ' ' + _bsW(i.qty) + '개') + (i.note ? ' (' + esc(i.note) + ')' : ''); }).join(" · ") + (x.hint.length ? '<br>👉 ' + esc(x.hint.join(", ")) + ' — 같은 물건이면 그 입고의 <b>거래처</b>를 고쳐 주세요 (입고 목록에서 ✏️)' : '') + '</div></div>'; });
    h += '</div></div>';
  }
  return h;
}
function _bsShortBox(){ var h = _bsAlertHtml(); return h ? '<div class="card" style="margin-bottom:10px;padding:10px">' + h + '</div>' : ""; }
// 화면 열 때 한 번 알림창 (내용이 바뀌면 다시)
function _bsAlertPop(){
  var sh = _bsShort(), ov = _bsOver(), ovf = _bsOverflow(); var avl = _bsAvList(); if(!Object.keys(sh).length && !ov.length && !ovf.zones.length && !avl.length) return;
  var key = BS.cur + "|" + avl.map(function(x){ return x.dt + x.item; }).join(",") + "|" + Object.keys(sh).sort().map(function(k){ return k + ":" + sh[k].short; }).join(",") + "|" + ov.map(function(x){ return x.from + x.k + ":" + x.over; }).join(",") + "|" + ovf.zones.map(function(z){ return z.nm + z.days; }).join(",");
  if(BS.seen === key) return; BS.seen = key;
  setTimeout(function(){
    if(!/^bs(Work|Stock|Zone)$/.test(CTAB)) return;
    openPopup('<h3 style="margin:0 0 10px">⚠️ ' + BS.cur + ' 시즌 확인할 것 <span class="mut" style="font-size:12.5px;font-weight:400">밑줄 친 것을 누르면 그쪽으로 가요</span> <button class="btn" style="background:#475569;float:right" onclick="closePopup()">닫기</button></h3>' + _bsAlertHtml() +
      '<div style="display:flex;justify-content:flex-end;gap:6px;margin-top:6px">' + (ovf.zones.length && CTAB !== "bsZone" ? _bsB("#dc2626", "🗺 건조장 자리 보기", "closePopup();CTAB='bsZone';if(typeof mkTabs==='function')mkTabs();draw()") : "") + ((Object.keys(sh).length || ov.length) && CTAB !== "bsStock" ? _bsB("#0e7490", "📦 입고·재고 보기", "closePopup();CTAB='bsStock';if(typeof mkTabs==='function')mkTabs();draw()") : "") + _bsB("#16a34a", "확인했어요", "closePopup()", "padding:8px 18px") + '</div>', 620);
  }, 60);
}
function _bsSummary(){
  var S = _bsS(), it = S.items || {}, m = {}, ordM = _bsOrd();
  Object.keys(it).forEach(function(k){ m[k] = { k: k, nm: it[k].nm || "", kg: _bsN(it[k].kg), order: ordM[k] || 0, real: it[k].real, inq: 0, work: 0, sale: 0 }; });
  var g = function(k){ return m[k] || (m[k] = { k: k, nm: "", kg: 0, order: 0, real: null, inq: 0, work: 0, sale: 0 }); };
  Object.keys(S.sale || {}).forEach(function(id){ var x = S.sale[id]; g(x.item).sale += _bsN(x.qty); });
  Object.keys(S.inb || {}).forEach(function(id){ var x = S.inb[id]; g(x.item).inq += _bsN(x.qty); });
  Object.keys(S.work || {}).forEach(function(id){ var x = S.work[id]; g(x.item).work += _bsQE(x); });
  Object.keys(S.ord || {}).forEach(function(id){ var x = S.ord[id]; if(!m[x.item]) g(x.item).order = ordM[x.item] || 0; });
  return Object.keys(m).sort(function(a, b){ var c = /가문|대호/.test(a) - /가문|대호/.test(b); return c || _bsMi(a) - _bsMi(b) || a.localeCompare(b); }).map(function(k){
    var r = m[k]; r.busan = r.order - r.inq; r.fridge = r.inq - r.work - r.sale; r.left = r.order - r.work - r.sale; r.doo = _bsDoo(k, r.order); r.kgTot = r.order * r.kg; r.gram = _bsMi(k) ? 8000 / _bsMi(k) : 0;
    r.diff = (r.real === "" || r.real == null) ? null : _bsN(r.real) - r.fridge; return r; });
}
// 그 날 그 구역에 걸린 두름 (건조일 ≤ 날짜 < 걷는 날)
function _bsOcc(zone, dt, skip, rows){
  var z = _bsZK(zone), list = [];   // 여러 구역에 나눠 넌 작업은 이 구역 몫만
  (rows || _bsWork()).forEach(function(r){ if(r.id === skip || !r.dry || !(r.dry <= dt && dt < r.walk)) return;
    (r.parts || _bsParts(r)).forEach(function(p){ if(_bsZK(p.loc) === z) list.push(Object.assign({}, r, { doo: p.doo, fullDoo: r.doo })); }); });
  return { doo: list.reduce(function(s, r){ return s + r.doo; }, 0), list: list };
}
// 이 구역에 이 두름을 dur 일 동안 널 수 있는 가장 빠른 날 (from 부터 150일 안)
function _bsFit(zone, doo, from, dur, skip){
  var cap = _bsCap(zone); if(!cap || !from) return null; if(doo > cap) return "over";
  var rows = _bsWork(), n = Math.max(1, +dur || 1);
  for(var i = 0; i < 150; i++){ var d = _bsAdd(from, i), ok = true;
    for(var j = 0; j < n; j++){ if(_bsOcc(zone, _bsAdd(d, j), skip, rows).doo + doo > cap){ ok = false; i += j; break; } }
    if(ok) return d; }
  return null;
}
function _bsZones(){ var z = _bsS().zones; return (z && z.length ? z : BS_ZONES.map(function(a){ return { nm: a[0], cap: a[1] }; })); }
function _bsCap(zone){ var z = _bsZK(zone), f = _bsZones().filter(function(x){ return _bsZK(x.nm) === z; })[0]; return f ? _bsN(f.cap) : 0; }

// ── 공통 머리 ──
function _bsHead(title, sub){
  var ss = _bsSeasons(), h = '<div class="card" style="margin-bottom:10px"><div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">';
  h += '<div><strong style="font-size:18px">' + title + '</strong> <span class="mut" style="font-size:12px;margin-left:6px">' + sub + '</span></div><div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">';
  h += '<select onchange="bsSeason(this.value)" style="width:auto;padding:7px 10px;border:2px solid #0e7490;border-radius:6px;font-weight:800;font-size:14px">';
  ss.forEach(function(s){ h += '<option value="' + esc(s) + '"' + (s === BS.cur ? " selected" : "") + '>' + esc(_bsSeaLbl(s)) + '</option>'; });
  h += '</select>' + (_bsCan() ? _bsB("#0e7490", "+ 새 시즌", "bsNewSeason()") + _bsB("#7c3aed", "📑 다른 버전 만들기", "bsCopyVer()") + (_bsIsVer(BS.cur) ? _bsB("#dc2626", "🗑 이 버전 지우기", "bsDelVer()") : "") + _bsB("#b45309", "📤 엑셀 가져오기", "bsImportPick()") : "") + _bsB("#15803d", "📥 엑셀로 받기", "bsExcel()") + _bsB("#475569", "📄 빈 양식", "bsTemplate()") + '</div></div>';
  if(!_bsCan()) h += '<div style="margin-top:6px;font-size:12px;color:#854d0e">👁 보기만 할 수 있어요</div>';
  if(_bsIsVer(BS.cur)){ var vv = BS.ALL[BS.cur].ver; h += '<div style="margin-top:8px;padding:6px 10px;background:#f5f3ff;border:2px solid #7c3aed;border-radius:6px;font-size:13px;color:#5b21b6;font-weight:700">📑 계산해 보는 다른 버전이에요 — ' + esc(vv.of || "") + ' 시즌을 복사한 것 (' + esc(vv.nm || "") + ')' + (vv.chg ? ' · ' + esc(vv.chg) : '') + '. 여기서 고쳐도 진짜 ' + esc(vv.of || "") + ' 시즌은 그대로예요. 거래처 입고 양식은 진짜 시즌으로만 가요.</div>'; }
  return h + '</div>';
}
function _bsB(bg, label, on, ex){ return '<button class="btn" style="background:' + bg + ';color:#fff;' + (ex || "") + '" onclick="' + on + '">' + label + '</button>'; }
function bsSeason(s){ BS.cur = s; try { localStorage.setItem("gm_buse_season", s); } catch(e){} draw(); }
function _bsGate(){
  if(!BS.ALL){ _bsLoad(); return '<div class="card"><div class="mut">📡 부세 작업 불러오는 중...</div></div>'; }
  if(!BS.cur) return '<div class="card" style="text-align:center;padding:30px"><div style="font-size:15px;margin-bottom:10px">아직 시즌이 없어요</div>' + (_bsCan() ? _bsB("#0e7490", "+ 첫 시즌 만들기", "bsNewSeason()", "padding:10px 20px") + " " + _bsB("#b45309", "📤 엑셀 가져오기", "bsImportPick()", "padding:10px 20px") + " " + _bsB("#475569", "📄 빈 양식", "bsTemplate()", "padding:10px 20px") : "") + '</div>';
  return "";
}

// ════════ 📅 건조 작업 일정 ════════
// 작업 목록 한 줄에: 누구와 언제 겹쳐 몇 두름 넘치나
function _bsLapTxt(r, ovf){
  var L = []; ovf.zones.forEach(function(z){ z.ranges.forEach(function(g){ if(!g.ids[r.id]) return;
    var oth = Object.keys(g.ids).filter(function(k){ return k !== r.id; }).map(function(k){ var o = g.ids[k]; return esc(_bsBase(o.item)) + ' ' + _bsMS(o.dry) + '~' + _bsMS(o.walk); });
    L.push('<div style="font-size:11px;color:#991b1b;line-height:1.35;white-space:normal;max-width:220px;margin:2px auto 0"><b>' + _bsMS(g.st) + (g.en !== g.st ? '~' + _bsMS(g.en) : '') + ' ' + (_bsDiff(g.en, g.st) + 1) + '일</b> · +' + _bsW(g.max - z.cap) + '두름<br>' + (oth.length ? '겹침: ' + oth.join(", ") : '') + '</div>'); }); });
  return L.join("");
}
function dBsWork(){
  var g = _bsGate(); if(g) return g;
  var t = _bsToday(), rows = _bsWork(), can = _bsCan(), sh = _bsShort(), ovf = _bsOverflow(rows);
  var h = _bsHead("🐟 건조 작업 일정", "해동 → 건조(걸기) → 걷기 · " + rows.length + "건") + _bsShortBox();
  // 오늘 할 일
  var td = function(f){ return rows.filter(f); }, chip = function(r, c){ return '<span style="display:inline-block;background:#fff;border:1px solid ' + c + ';border-radius:12px;padding:2px 9px;margin:2px;font-size:12.5px"><b>' + esc(_bsLbl(r.item)) + '</b> ' + _bsW(r.qty) + '개' + (r.loc ? ' · ' + esc(r.loc) : '') + '</span>'; };
  var box = function(lb, c, list, extra){ return '<div style="flex:1;min-width:200px;border-left:5px solid ' + c + ';background:#f8fafc;border-radius:6px;padding:8px 10px"><div style="font-weight:800;color:' + c + ';margin-bottom:4px">' + lb + ' <span style="font-size:13px">' + list.length + '건</span></div>' + (list.length ? list.map(function(r){ return chip(r, c) + (extra ? extra(r) : ""); }).join("") : '<span class="mut" style="font-size:12px">없음</span>') + '</div>'; };
  h += '<div class="card" style="margin-bottom:10px"><div style="font-weight:800;margin-bottom:8px">📌 오늘 ' + _bsDH(t) + ' 할 일</div><div style="display:flex;gap:8px;flex-wrap:wrap">';
  h += box("🧊 해동", "#2563eb", td(function(r){ return r.thaw === t; }));
  h += box("🪝 건조(걸기)", "#16a34a", td(function(r){ return r.dry === t; }));
  h += box("🧺 걷기", "#dc2626", td(function(r){ return r.walk === t; }));
  h += box("⏰ 3일 안에 걷기", "#d97706", td(function(r){ return r.walk > t && _bsDiff(r.walk, t) <= 3; }), function(r){ return '<span style="font-size:11px;color:#d97706;font-weight:700">' + _bsMS(r.walk) + '</span> '; });
  h += '</div></div>';
  // 표
  h += '<div class="card" style="padding:0;overflow:hidden"><div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;padding:10px 12px">';
  h += '<div style="display:flex;gap:6px">' + _bsB(BS.view === "thaw" ? "#0e7490" : "#94a3b8", "해동 순", "BS.view='thaw';draw()") + _bsB(BS.view === "walk" ? "#0e7490" : "#94a3b8", "걷는 순", "BS.view='walk';draw()") + '</div>';
  if(can) h += _bsB("#2563eb", "+ 작업 추가", "bsWorkEdit('')", "padding:8px 16px");
  h += '</div><div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:13px;min-width:1150px"><thead><tr style="background:#ecfeff">';
  ["걷는<br>순번", "해동일", "건조일", "품목", "수량", "두름", "건조<br>기간", "걷는 날", "D-Day", "작업 위치", "상태", "비고", ""].forEach(function(x){ h += '<th style="padding:7px 6px;text-align:center;border-bottom:2px solid #a5f3fc;white-space:nowrap">' + x + '</th>'; });
  h += '</tr></thead><tbody>';
  var list = BS.view === "walk" ? rows.slice().sort(function(a, b){ return a.seq - b.seq; }) : rows, tq = 0, tdoo = 0;
  if(!list.length) h += '<tr><td colspan="13" style="padding:30px;text-align:center;color:#94a3b8">작업이 없어요' + (can ? ' — <b>+ 작업 추가</b>' : '') + '</td></tr>';
  list.forEach(function(r){
    var st = _bsState(r, t), dd = r.walk ? _bsDiff(r.walk, t) : null, past = st[0] === "걷음";
    tq += _bsN(r.qty); tdoo += r.doo;
    var C = 'style="padding:6px;border-bottom:1px solid #f1f5f9;text-align:center;white-space:nowrap' + (past ? ';color:#94a3b8' : '') + '"';
    h += '<tr id="bsR_' + r.id + '"' + (sh[r.id] || ovf.ids[r.id] ? ' style="background:#fee2e2;box-shadow:inset 4px 0 0 #dc2626"' : r.walk === t ? ' style="background:#fef2f2"' : r.dry === t || r.thaw === t ? ' style="background:#f0fdf4"' : '') + '>';
    h += '<td ' + C + '><b>' + (r.seq || "") + '</b></td><td ' + C + '>' + _bsDH(r.thaw) + '</td><td ' + C + '>' + _bsDH(r.dry) + (r.thaw && r.dry && r.dry < r.thaw ? '<div style="background:#dc2626;color:#fff;border-radius:6px;font-size:11px;font-weight:800;padding:0 5px;margin-top:2px">⚠ 해동일보다 빠름</div>' : '') + '</td><td ' + C + '><b>' + esc(_bsBase(r.item)) + '</b>' + (_bsKg(r.item) ? '<span style="font-size:11px;color:#475569"> · ' + _bsKg(r.item) + 'kg</span>' : '') + (r.nm ? '<div style="font-size:11.5px;color:#0e7490">' + esc(r.nm) + '</div>' : '') + '</td>';
    h += '<td ' + C + '>' + _bsW(r.qty) + (r.qty !== r.qp ? '<div style="font-size:10.5px;color:#7c3aed">계획 ' + _bsW(r.qp) + '</div>' : '') + (sh[r.id] ? '<div style="font-size:11px;color:#fff;background:#dc2626;border-radius:8px;padding:0 5px;margin-top:2px">재고 ' + _bsW(sh[r.id].short) + ' 모자람</div>' : '') + '</td>';
    h += '<td ' + C + '>' + _bsW(r.doo) + '</td><td ' + C + '>' + (r.days ? r.days + "일" : "-") + (r.walkA && r.days !== _bsN(r.dur) ? '<div style="font-size:10.5px;color:#7c3aed">예정 ' + r.dur + '일</div>' : '') + '</td>';
    h += '<td ' + C + '><b>' + (r.hold ? '<span style="color:#7c3aed">보류</span>' : _bsDH(r.walk)) + '</b>' + (r.walkA ? '<div style="font-size:10.5px;color:#16a34a">실제</div>' : '') + '</td>';
    h += '<td ' + C + '>' + (dd == null ? "" : dd === 0 ? '<b style="color:#dc2626">오늘</b>' : dd > 0 ? '<b style="color:' + (dd <= 3 ? "#d97706" : "#0e7490") + '">D-' + dd + '</b>' : '<span style="font-size:11px">지남</span>') + '</td>';
    h += '<td ' + C + '>' + _bsLocTxt(r, true) + (ovf.ids[r.id] ? '<div style="font-size:11px;color:#fff;background:#dc2626;border-radius:8px;padding:0 6px;margin-top:2px;white-space:nowrap">⚠ 자리 넘침 ' + esc(ovf.ids[r.id].join("·")) + '</div>' + _bsLapTxt(r, ovf) : ovf.slids[r.id] ? '<div style="font-size:11px;color:#fff;background:#f59e0b;border-radius:8px;padding:0 6px;margin-top:2px;white-space:nowrap">≈ 살짝 넘침 · 널 수 있겠음</div>' : ovf.sids[r.id] ? '<div style="font-size:11px;color:#fff;background:#16a34a;border-radius:8px;padding:0 6px;margin-top:2px;white-space:nowrap;font-weight:800">↔ 겹침 · 양 OK</div>' : '') + '</td><td ' + C + '><span style="background:' + st[1] + ';color:#fff;border-radius:9px;padding:1px 8px;font-size:11.5px;font-weight:700">' + st[0] + '</span></td>';
    h += '<td style="padding:6px;border-bottom:1px solid #f1f5f9;font-size:12px;max-width:160px">' + esc(r.note || "") + '</td><td ' + C + '>' + (can ? _bsActs(r, t) : "") + '</td></tr>';
  });
  _bsAlertPop();
  if(list.length) h += '<tr style="background:#f1f5f9;font-weight:800"><td colspan="4" style="padding:7px;text-align:center">합계</td><td style="text-align:center">' + _bsW(tq) + '</td><td style="text-align:center">' + _bsW(tdoo) + '</td><td colspan="7"></td></tr>';
  h += '</tbody></table></div></div>';
  return h;
}
// 줄마다 빠른 버튼: 널기 미루기 · 보류(얼려 둠) · 걷음 · 수정
function _bsActs(r, t){
  var b = function(bg, l, on){ return '<button class="btn" style="background:' + bg + ';color:#fff;padding:3px 7px;margin:1px;font-size:11.5px" onclick="' + on + '">' + l + '</button>'; }, h = '';
  if(!(r.walk && t >= r.walk)){
    if(!r.dry || t <= r.dry || r.hold) h += b("#0e7490", "📅 미루기", "bsDelay('" + r.id + "')");
    h += r.hold ? b("#16a34a", "🪝 널기", "bsDelay('" + r.id + "')") : (!r.dry || t < r.dry ? b("#7c3aed", "🧊 보류", "bsHold('" + r.id + "')") : "");
    if(r.dry && t >= r.dry && !r.hold) h += b("#dc2626", "🧺 걷음", "bsWalkNow('" + r.id + "')");
    if(_bsSwapOk(r, t)) h += b("#b45309", "🔁 맞바꾸기", "bsSwap('" + r.id + "')");
  }
  return '<div style="white-space:normal;min-width:120px">' + h + b("#2563eb", "수정", "bsWorkEdit('" + r.id + "')") + '</div>';
}
function _bsPatch(id, o, msg){
  var S = BS.ALL[BS.cur], w = Object.assign({}, S.work[id], o);
  Object.keys(o).forEach(function(k){ if(o[k] === null) delete w[k]; });
  return _bsRef("work/" + id).set(w).then(function(){ S.work[id] = w; closePopup(); toast(msg); draw(); }).catch(function(e){ toast("저장 실패: " + e.message, true); });
}
// 📅 널기 미루기 — 달력에서 새 너는 날 고르기 (고르는 대로 구역 자리 바로 확인)
function bsDelay(id){
  var w = _bsS().work[id], cur = w.dry || _bsToday(), def = w.hold ? _bsToday() : _bsAdd(cur, 1);
  var q = function(lb, dt){ return _bsB("#475569", lb, "document.getElementById('bdDt').value='" + dt + "';_bsDelayChk('" + id + "')", "padding:5px 10px"); };
  var h = '<h3 style="margin:0 0 6px">' + (w.hold ? "🪝 널기 (보류 풀기)" : "📅 널기 미루기") + ' <button class="btn" style="background:#475569;float:right" onclick="closePopup()">닫기</button></h3>';
  h += '<div style="font-size:13px;color:#475569;margin-bottom:8px"><b>' + esc(_bsLbl(w.item)) + '</b> ' + _bsW(_bsQE(w)) + '개 · ' + esc(w.loc || "위치 없음") + ' · 지금 너는 날 ' + (w.dry ? _bsDH(w.dry) : "-") + (w.hold ? ' · <b style="color:#7c3aed">보류 중</b>' : '') + '</div>';
  h += '<label style="font-size:14px;font-weight:700">새로 너는 날 <input id="bdDt" type="date" value="' + def + '" min="' + esc(w.thaw || "") + '" onchange="_bsDelayChk(\'' + id + '\')" style="padding:8px;border:2px solid #0e7490;border-radius:8px;font-size:16px;margin-left:6px"></label>';
  h += '<div style="display:flex;gap:4px;flex-wrap:wrap;margin-top:8px">' + q("오늘", _bsToday()) + q("내일", _bsAdd(_bsToday(), 1)) + (w.dry ? q("+1일", _bsAdd(cur, 1)) + q("+2일", _bsAdd(cur, 2)) + q("+3일", _bsAdd(cur, 3)) + q("+7일", _bsAdd(cur, 7)) : "") + '</div>';
  h += '<div id="bdChk" style="margin-top:10px"></div><div style="text-align:right;margin-top:12px">' + '<span style="display:inline-flex;gap:6px">' + _bsB("#475569", "닫기", "closePopup()", "padding:9px 18px;font-size:14px") + _bsB("#16a34a", "💾 이 날로 널기", "bsDelayGo('" + id + "')", "padding:9px 22px;font-size:14px") + '</span>' + '</div>';
  openPopup(h, 560); _bsDelayChk(id);
}
// 고른 날로 널면: 걷는 날 + 구역마다 ✅/🟠/❌ + 날짜 띠
function _bsDelayChk(id){
  var el = document.getElementById("bdChk"), inp = document.getElementById("bdDt"); if(!el || !inp) return;
  var w = Object.assign({}, _bsS().work[id]), nd = inp.value; if(!nd){ el.innerHTML = ""; return; }
  var rows = _bsWork(), r = rows.filter(function(x){ return x.id === id; })[0] || {}, n = _bsN(w.dur), wk = _bsAdd(nd, n), h = '<div style="background:#ecfeff;border-radius:8px;padding:9px 12px;font-size:13.5px;line-height:1.8">너는 날 <b>' + _bsDH(nd) + '</b> → 걷는 날 <b style="color:#dc2626">' + _bsDH(wk) + '</b> (' + n + '일)';
  if(w.thaw && nd < w.thaw) h += '<br><b style="color:#dc2626">⚠️ 해동일(' + _bsMS(w.thaw) + ')보다 빨라요</b>';
  (r.parts || []).forEach(function(pt){
    var cap = _bsCap(pt.loc); if(!cap || !n) return;
    var o0 = _bsOcc(pt.loc, nd, id, rows).doo, mx = 0, first = null;
    for(var i = 0; i < n; i++){ var dd = _bsAdd(nd, i), tt = _bsOcc(pt.loc, dd, id, rows).doo + pt.doo; if(tt > mx) mx = tt; if(tt > cap && !first) first = dd; }
    var sl = first && mx - cap <= cap * BS_SLIGHT;
    h += '<div style="margin-top:6px"><b>' + esc(pt.loc) + '</b>: ' + (!first ? '<b style="color:#16a34a">✅ 가능</b> — 말리는 동안 가장 많은 날 ' + _bsW(mx) + ' / ' + _bsW(cap) + '두름' + (o0 > 0 || mx > pt.doo ? ' <span style="color:#166534">(같이 걸려도 최대 안)</span>' : '') :
      sl ? '<b style="color:#d97706">🟠 널 수 있겠어요</b> — ' + _bsMS(first) + '부터 살짝 넘침 +' + _bsW(mx - cap) + '두름' :
      (o0 + pt.doo > cap ? '<b style="color:#dc2626">❌ ' + _bsMS(nd) + '엔 자리가 없어요</b>' : '<b style="color:#16a34a">✅ ' + _bsMS(nd) + ' 널기는 가능</b> · <b style="color:#dc2626">⚠️ ' + _bsMS(first) + '부터 넘쳐요</b>') + ' (가장 많은 날 ' + _bsW(mx) + ' / ' + _bsW(cap) + ')') + _bsStrip(pt.loc, nd, n, pt.doo, id, rows, cap) + '</div>';
  });
  el.innerHTML = h + '</div>';
}
function bsDelayGo(id){
  var w = _bsS().work[id], nd = (document.getElementById("bdDt") || {}).value || "";
  if(!/^\d{4}-\d{2}-\d{2}$/.test(nd)) return toast("달력에서 날짜를 골라 주세요", true);
  if(w.thaw && nd < w.thaw) return toast("해동일보다 빠를 수 없어요", true);
  var note = w.dry && w.dry !== nd ? ((w.note ? w.note + " / " : "") + "널기 " + _bsMS(w.dry) + "→" + _bsMS(nd)) : w.note;
  _bsPatch(id, { dry: nd, hold: null, note: note || "" }, "너는 날 " + _bsMS(nd) + " · 걷는 날 " + _bsMS(_bsAdd(nd, w.dur)));
}
function bsHold(id){
  if(!confirm("이 작업을 '널기 보류(얼려 둠)'로 할까요?\n날씨가 좋아지면 🪝 널기 를 눌러 너는 날을 정하면 돼요. 보류 중엔 건조장 자리 계산에서 빠져요.")) return;
  var w = _bsS().work[id]; _bsPatch(id, { hold: true, note: (w.note ? w.note + " / " : "") + "보류 " + _bsMS(_bsToday()) }, "🧊 보류했어요");
}
// 🧺 걷음 — 달력에서 실제 걷은 날 고르기
function bsWalkNow(id){
  var w = _bsS().work[id], wp = _bsAdd(w.dry, w.dur), def = _bsToday() < w.dry ? wp : _bsToday();
  var q = function(lb, dt){ return _bsB("#475569", lb, "document.getElementById('bkDt').value='" + dt + "';_bsWalkChk('" + id + "')", "padding:5px 10px"); };
  var h = '<h3 style="margin:0 0 6px">🧺 걷은 날 <button class="btn" style="background:#475569;float:right" onclick="closePopup()">닫기</button></h3>';
  h += '<div style="font-size:13px;color:#475569;margin-bottom:8px"><b>' + esc(_bsLbl(w.item)) + '</b> ' + _bsW(_bsQE(w)) + '개 · 너는 날 ' + _bsDH(w.dry) + ' · 예정 걷는 날 ' + _bsDH(wp) + ' (' + w.dur + '일)</div>';
  h += '<label style="font-size:14px;font-weight:700">실제 걷은 날 <input id="bkDt" type="date" value="' + def + '" min="' + esc(w.dry) + '" onchange="_bsWalkChk(\'' + id + '\')" style="padding:8px;border:2px solid #dc2626;border-radius:8px;font-size:16px;margin-left:6px"></label>';
  h += '<div style="display:flex;gap:4px;flex-wrap:wrap;margin-top:8px">' + q("오늘", _bsToday()) + q("예정일", wp) + q("예정 −2일", _bsAdd(wp, -2)) + q("예정 −1일", _bsAdd(wp, -1)) + q("예정 +1일", _bsAdd(wp, 1)) + '</div>';
  h += '<div id="bkChk" style="margin-top:10px;font-size:14px"></div><div style="text-align:right;margin-top:12px">' + '<span style="display:inline-flex;gap:6px">' + _bsB("#475569", "닫기", "closePopup()", "padding:9px 18px;font-size:14px") + _bsB("#dc2626", "🧺 걷음으로 저장", "bsWalkGo('" + id + "')", "padding:9px 22px;font-size:14px") + '</span>' + '</div>';
  openPopup(h, 520); _bsWalkChk(id);
}
function _bsWalkChk(id){ var el = document.getElementById("bkChk"), d = (document.getElementById("bkDt") || {}).value, w = _bsS().work[id]; if(!el) return; if(!d){ el.innerHTML = ""; return; } var n = _bsDiff(d, w.dry); el.innerHTML = d < w.dry ? '<b style="color:#dc2626">⚠️ 너는 날보다 빨라요</b>' : '말린 날 <b style="font-size:17px">' + n + '일</b>' + (n !== _bsN(w.dur) ? ' <span style="color:#7c3aed">(예정 ' + w.dur + '일 → ' + (n > w.dur ? '+' : '') + (n - w.dur) + '일)</span>' : ' (예정대로)'); }
function bsWalkGo(id){
  var w = _bsS().work[id], wp = _bsAdd(w.dry, w.dur), d = (document.getElementById("bkDt") || {}).value || "";
  if(!/^\d{4}-\d{2}-\d{2}$/.test(d)) return toast("달력에서 날짜를 골라 주세요", true);
  if(d < w.dry) return toast("너는 날보다 빠를 수 없어요", true);
  _bsPatch(id, { walkA: d }, "🧺 걷음 — " + _bsDiff(d, w.dry) + "일 말림" + (d !== wp ? " (예정 " + w.dur + "일)" : ""));
}
function bsWorkEdit(id){
  var w = id ? (_bsS().work || {})[id] : null, last = _bsWork().slice(-1)[0];
  var d = w ? Object.assign({}, w) : { thaw: _bsToday(), dry: _bsAdd(_bsToday(), 2), item: last ? last.item : "", qty: "", dur: 13, loc: "", note: "" };
  var items = _bsSummary().map(function(r){ return r.k; }), zones = _bsZones();
  var I = function(lb, k, typ, ex){ return '<label style="font-size:13px">' + lb + '<input id="bw_' + k + '" type="' + (typ || "text") + '" value="' + esc(d[k] == null ? "" : d[k]) + '" oninput="_bsWorkCalc(\'' + (id || "") + '\')" ' + (ex || "") + ' style="width:100%;padding:7px;border:1px solid #cbd5e1;border-radius:6px;box-sizing:border-box;font-size:14px"></label>'; };
  var h = '<h3 style="margin:0 0 10px">🐟 ' + (id ? "작업 고치기" : "작업 추가") + ' <span class="mut" style="font-size:12px">' + BS.cur + ' 시즌</span><button class="btn" style="background:#475569;float:right" onclick="closePopup()">닫기</button></h3>';
  h += '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">' + I("🧊 해동일", "thaw", "date") + I("🪝 건조일 (걸기)", "dry", "date");
  h += I("품목 (미수 · kg)", "item", "text", 'list="bwItems"') + I("계획 수량 (개)", "qty", "number", 'inputmode="numeric"');
  h += I("실제 작업 수량 <span class=mut style=font-size:11px>(다르면 · 비우면 계획대로)</span>", "qtyA", "number", 'inputmode="numeric"') + I("실제 걷은 날 <span class=mut style=font-size:11px>(일찍·늦게 걷었으면)</span>", "walkA", "date") + '</div><div id="bwStock"></div>';
  h += '<label style="font-size:13px;display:block;margin-top:8px"><input type="checkbox" id="bw_hold"' + (d.hold ? " checked" : "") + ' onchange="_bsWorkCalc(\'' + (id || "") + '\')"> 🧊 널기 보류 (날씨 때문에 얼려 둠 — 건조장 자리 계산에서 빠짐)</label>';
  h += '<datalist id="bwItems">' + items.map(function(x){ return '<option value="' + esc(x) + '">' + esc(_bsLbl(x)) + '</option>'; }).join("") + '</datalist><datalist id="bwNms">' + _bsNms().map(function(x){ return '<option value="' + esc(x) + '">'; }).join("") + '</datalist>';
  h += '<label style="font-size:13px;display:block;margin-top:10px">품명 <span class="mut" style="font-size:11px">(건조 일수·kg 따라 달라져요 — 전에 쓴 품명 자동)</span><input id="bw_nm" list="bwNms" value="' + esc(d.nm || "") + '" oninput="this.dataset.manual=1" style="width:100%;padding:7px;border:1px solid #cbd5e1;border-radius:6px;box-sizing:border-box;font-size:14px"></label>';
  h += '<div style="margin-top:10px;font-size:13px">건조 기간 ';
  BS_DUR.forEach(function(n){ h += '<button class="btn" style="background:#0e7490;color:#fff;padding:5px 12px;margin-right:4px" onclick="document.getElementById(\'bw_dur\').value=' + n + ';_bsWorkCalc(\'' + (id || "") + '\')">' + n + '일</button>'; });
  h += '<input id="bw_dur" type="number" value="' + esc(d.dur == null ? "" : d.dur) + '" oninput="_bsWorkCalc(\'' + (id || "") + '\')" style="width:70px;padding:6px;border:1px solid #cbd5e1;border-radius:6px"> 일 <span class="mut" style="font-size:11.5px">(0 = 건조 안 함)</span></div>';
  window._bwLocs = (d.locs && d.locs.length ? d.locs : (d.loc ? [{ loc: d.loc }] : [])).map(function(p){ return { loc: p.loc, doo: p.doo == null ? "" : p.doo }; });
  var zl = zones.map(function(z){ return z.nm; }); window._bwLocs.forEach(function(p){ if(!zones.some(function(z){ return _bsZK(z.nm) === _bsZK(p.loc); })) zl.push(p.loc); });
  h += '<div style="font-size:13px;margin-top:10px">작업 위치 <span class="mut" style="font-size:11.5px">— 한 곳에 다 안 들어가면 여러 곳 체크해서 나눠 널기</span><div id="bwZones" style="display:flex;flex-wrap:wrap;gap:4px;margin-top:5px">';
  zl.forEach(function(nm){ var z = zones.filter(function(x){ return _bsZK(x.nm) === _bsZK(nm); })[0], on = window._bwLocs.some(function(p){ return _bsZK(p.loc) === _bsZK(nm); });
    h += '<label style="display:inline-flex;align-items:center;gap:3px;border:1px solid ' + (on ? "#0e7490" : "#cbd5e1") + ';background:' + (on ? "#ecfeff" : "#fff") + ';border-radius:14px;padding:3px 9px;cursor:pointer;font-size:12.5px"><input type="checkbox" class="bwZ" value="' + esc(nm) + '"' + (on ? " checked" : "") + ' onchange="_bsLocToggle(this,\'' + (id || "") + '\')"> ' + esc(nm) + (z ? ' <span style="color:#64748b;font-size:11px">' + _bsW(z.cap) + '</span>' : ' <span style="color:#a16207;font-size:11px">목록에 없음</span>') + '</label>'; });
  h += '</div><div id="bwSplit"></div></div>' + '<label style="font-size:13px;display:block;margin-top:10px">비고<input id="bw_note" value="' + esc(d.note || "") + '" style="width:100%;padding:7px;border:1px solid #cbd5e1;border-radius:6px;box-sizing:border-box"></label>';
  h += '<div id="bwCalc" style="margin-top:12px"></div><div style="display:flex;justify-content:space-between;margin-top:12px">' + (id ? _bsB("#dc2626", "🗑 삭제", "bsWorkDel('" + id + "')") + (_bsSwapOk(w, _bsToday()) ? " " + _bsB("#b45309", "🔁 다른 작업과 날짜 맞바꾸기", "bsSwap('" + id + "')") : "") : "<span></span>") + '<span style="display:inline-flex;gap:6px">' + _bsB("#475569", "닫기", "closePopup()", "padding:9px 18px;font-size:14px") + _bsB("#16a34a", "💾 저장", "bsWorkSave('" + (id || "") + "')", "padding:9px 24px;font-size:14px") + '</span>' + '</div>';
  openPopup(h, 600); _bsLocUI(id || ""); _bsWorkCalc(id || "");
}
function _bsLocToggle(cb, id){
  var L = window._bwLocs || [], k = _bsZK(cb.value);
  if(cb.checked){ if(!L.some(function(p){ return _bsZK(p.loc) === k; })) L.push({ loc: cb.value, doo: "" }); }
  else window._bwLocs = L.filter(function(p){ return _bsZK(p.loc) !== k; });
  var lb = cb.parentNode; lb.style.borderColor = cb.checked ? "#0e7490" : "#cbd5e1"; lb.style.background = cb.checked ? "#ecfeff" : "#fff";
  _bsLocUI(id); _bsWorkCalc(id);
}
function _bsLocSet(nm, id){ window._bwLocs = [{ loc: nm, doo: "" }]; Array.prototype.forEach.call(document.querySelectorAll(".bwZ"), function(c){ c.checked = _bsZK(c.value) === _bsZK(nm); c.parentNode.style.borderColor = c.checked ? "#0e7490" : "#cbd5e1"; c.parentNode.style.background = c.checked ? "#ecfeff" : "#fff"; }); _bsLocUI(id); _bsWorkCalc(id); }
// 2곳 이상이면 구역별 두름 칸 (마지막은 나머지 자동)
function _bsLocUI(id){
  var el = document.getElementById("bwSplit"), L = window._bwLocs || []; if(!el) return;
  if(L.length < 2){ el.innerHTML = ""; return; }
  var h = '<div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:8px 10px;margin-top:6px"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px"><b style="font-size:12.5px">구역별 두름 나누기</b>' + _bsB("#0e7490", "빈 자리대로 나누기", "_bsLocAuto('" + (id || "") + "')", "padding:3px 9px;font-size:12px") + '</div>';
  L.forEach(function(p, i){ var last = i === L.length - 1;
    h += '<div style="display:flex;align-items:center;gap:6px;margin:3px 0;font-size:13px"><span style="min-width:90px"><b>' + esc(p.loc) + '</b></span>' + (last ? '<span id="bwRem" style="font-weight:800;color:#0e7490"></span> <span class="mut" style="font-size:11.5px">두름 (나머지 자동)</span>' : '<input type="number" inputmode="decimal" value="' + esc(p.doo) + '" oninput="window._bwLocs[' + i + '].doo=this.value;_bsWorkCalc(\'' + (id || "") + '\')" style="width:100px;padding:5px;border:1px solid #cbd5e1;border-radius:5px;text-align:right"> 두름') + '</div>'; });
  el.innerHTML = h + '</div>';
}
// 빈 자리대로 나누기: 건조 기간 동안 각 구역의 가장 적은 여유만큼 앞에서부터
function _bsLocAuto(id){
  var v = _bsWorkVal(), L = window._bwLocs || [], q = v.qtyA != null ? v.qtyA : v.qty, left = _bsDoo(v.item, q); if(!v.dry) return toast("건조일을 먼저 넣어 주세요", true);
  var rows = _bsWork(), n = Math.max(1, v.dur || 1);
  L.forEach(function(p, i){ if(i === L.length - 1) return;
    var cap = _bsCap(p.loc), mx = 0; for(var j = 0; j < n; j++){ var o = _bsOcc(p.loc, _bsAdd(v.dry, j), id, rows).doo; if(o > mx) mx = o; }
    var give = Math.max(0, Math.min(left, (cap || left) - mx)); p.doo = Math.round(give * 10) / 10; left -= give; });
  _bsLocUI(id); _bsWorkCalc(id); toast("빈 자리대로 나눴어요" + (left > 0 ? " — 마지막 구역에 " + _bsW(left) + "두름" : ""));
}
function _bsWorkVal(){
  var g = function(k){ var e = document.getElementById("bw_" + k); return e ? e.value.trim() : ""; };
  var L = window._bwLocs || [], v = { thaw: g("thaw"), dry: g("dry"), item: g("item"), qty: _bsN(g("qty")), dur: Math.max(0, Math.round(_bsN(g("dur")))), loc: L.map(function(p){ return p.loc; }).join("·"), note: g("note"), nm: g("nm") };
  if(L.length > 1) v.locs = L.map(function(p){ return { loc: p.loc, doo: _bsN(p.doo) }; });
  if(g("qtyA") !== "") v.qtyA = _bsN(g("qtyA"));
  if(g("walkA")) v.walkA = g("walkA");
  var hb = document.getElementById("bw_hold"); if(hb && hb.checked) v.hold = true;
  return v;
}
function _bsWorkCalc(id){
  var v = _bsWorkVal(), el = document.getElementById("bwCalc"); if(!el) return;
  var bst = document.getElementById("bwStock"); if(bst) bst.innerHTML = _bsSimHtml({ t: "work", id: id, dt: v.thaw, item: v.item, qty: v.qtyA != null ? v.qtyA : v.qty });
  var ne = document.getElementById("bw_nm");   // 품명 자동 (직접 고치지 않았으면)
  if(ne && !ne.dataset.manual && v.item){ var gs = _bsNmGuess(v.item, v.dur, id) || ((_bsS().items || {})[v.item] || {}).nm || ""; if(gs && ne.value !== gs){ ne.value = gs; v.nm = gs; } }
  var q = v.qtyA != null ? v.qtyA : v.qty, walk = v.hold ? "" : (v.walkA || (v.dry ? _bsAdd(v.dry, v.dur) : "")), doo = _bsDoo(v.item, q), warn = [];
  if(v.walkA && v.dry && v.walkA < v.dry) warn.push("실제 걷은 날이 너는 날보다 빨라요");
  if(v.item && !_bsMi(v.item)) warn.push("품목 이름은 숫자(미수)로 시작해야 두름이 계산돼요 (예: 27미)");
  if(v.item && !(_bsS().items || {})[v.item]) warn.push(esc(v.item) + " 은(는) 품목 목록에 없어요 — 발주에서 미수·kg 으로 먼저 넣어 주세요");
  if(v.thaw && v.dry && v.dry < v.thaw) warn.push("건조일이 해동일보다 빨라요");
  if(v.item && v.thaw && _bsAv(v.item).f && v.thaw < _bsAv(v.item).f) warn.push("📅 " + esc(v.item) + " 원료는 " + _bsMS(_bsAv(v.item).f) + "부터 들어와요 — 그 전에 해동하게 잡혀 있어요");
  // 냉장고 재고: 해동일까지 들어온 것 − 그날까지 작업(이 작업 빼고)
  if(v.item && v.qty && v.thaw){
    var stock = 0; _bsLedger().forEach(function(e){ if(e.item === v.item && e.dt <= v.thaw && !(e.t === "work" && e.id === id)) stock += e.t === "in" ? e.qty : -e.qty; });
    var bus = (_bsOrd()[v.item] || 0) - _bsLedger().filter(function(e){ return e.t === "in" && e.item === v.item; }).reduce(function(a, e){ return a + e.qty; }, 0);
    if(stock - q < 0) warn.push("냉장고 재고가 모자라요 — " + _bsMS(v.thaw) + " 기준 " + esc(v.item) + " " + _bsW(stock) + "개 남음 (" + _bsW(q - stock) + "개 부족)" + (bus > 0 ? " · 거래처에 " + _bsW(bus) + "개 있음 → 그 전에 입고 필요" : " · 거래처에도 없음"));
  }
  // 구역 자리: 구역마다 건조 기간 동안 가장 많이 찬 날 + 이번 몫
  var capTxt = "", fit = "", parts = _bsParts({ doo: doo, loc: v.loc, locs: v.locs }), rows0 = _bsWork();
  var rem = document.getElementById("bwRem"); if(rem && parts.length > 1) rem.textContent = _bsW(parts[parts.length - 1].doo);
  if(parts.length && v.dry && v.dur && !v.hold){
    parts.forEach(function(pt){
      var cap = _bsCap(pt.loc), n = v.dur, zk = _bsZK(pt.loc), firstOver = null, wk = _bsAdd(v.dry, n);
      var occ0 = _bsOcc(pt.loc, v.dry, id, rows0).doo;
      // 너는 날 즈음(3일 전~당일)에 걷혀서 자리가 빈 작업
      var freed = rows0.filter(function(r){ return r.id !== id && r.walk && r.walk <= v.dry && r.walk >= _bsAdd(v.dry, -3) && (r.parts || []).some(function(q){ return _bsZK(q.loc) === zk; }); });
      var maxTot = 0; for(var i = 0; i < n; i++){ var dd = _bsAdd(v.dry, i), tt = _bsOcc(pt.loc, dd, id, rows0).doo + pt.doo; if(tt > maxTot) maxTot = tt; if(cap && tt > cap && !firstOver) firstOver = dd; }
      var slight = !!(cap && firstOver && maxTot - cap <= cap * BS_SLIGHT);
      var line = '<b>' + esc(pt.loc) + '</b>' + (parts.length > 1 ? ' <span style="color:#475569">(이번 ' + _bsW(pt.doo) + '두름)</span>' : '');
      if(!cap) line += ': 최대 두름이 정해지지 않은 구역이에요';
      else if(occ0 + pt.doo <= cap) line += ': <b style="color:#16a34a">✅ ' + _bsMS(v.dry) + ' 널기 가능</b> — 그날 여유 ' + _bsW(cap - occ0) + '두름' + (occ0 > 0 ? ' <span style="color:#166534">(다른 작업 ' + _bsOcc(pt.loc, v.dry, id, rows0).list.map(function(c){ return esc(_bsBase(c.item)) + ' ' + _bsW(c.doo); }).join(", ") + ' 과 같이 걸려도 합 ' + _bsW(occ0 + pt.doo) + ' / ' + _bsW(cap) + ' 이라 괜찮아요)</span>' : '') + (freed.length ? ' <span style="color:#16a34a">(' + freed.map(function(r){ return _bsMS(r.walk) + ' ' + esc(_bsLbl(r.item)) + ' 걷어서 비었어요'; }).join(", ") + ')</span>' : '');
      else if(slight) line += ': <b style="color:#d97706">🟠 ' + _bsMS(v.dry) + ' 널 수 있겠어요</b> — 살짝 넘침 +' + _bsW(occ0 + pt.doo - cap) + '두름 (겹치지만 빽빽하게 널면 돼요)';
      else line += ': <b style="color:#dc2626">❌ ' + _bsMS(v.dry) + '엔 자리가 없어요</b> — 그날 여유 ' + _bsW(Math.max(0, cap - occ0)) + ' / 이번 ' + _bsW(pt.doo) + '두름';
      var news = [];
      if(firstOver && slight){ if(firstOver > v.dry) line += '<br>　<b style="color:#d97706">🟠 ' + _bsMS(firstOver) + '부터 살짝 넘쳐요</b> (가장 많은 날 ' + _bsW(maxTot) + ' / ' + _bsW(cap) + ' · +' + _bsW(maxTot - cap) + '두름) — 겹치지만 널 수 있겠어요'; }
      else if(firstOver){
        var o1 = _bsOcc(pt.loc, firstOver, id, rows0);
        news = o1.list.filter(function(c){ return c.dry > v.dry; });   // 이번 작업보다 뒤에 들어오는 것
        var who = (news.length ? news : o1.list).map(function(c){ return _bsMS(c.dry) + "~" + _bsMS(c.walk) + " " + esc(_bsLbl(c.item)) + " " + _bsW(c.doo) + "두름"; });
        if(firstOver > v.dry) line += '<br>　<b style="color:#dc2626">⚠️ ' + _bsMS(firstOver) + '부터 넘쳐요</b> (' + _bsW(o1.doo + pt.doo) + ' / ' + _bsW(cap) + ') — 그날 ' + (news.length ? '들어오는 ' : '걸려 있는 ') + who.join(", ") + ' 때문 · 이번 작업은 ' + _bsMS(wk) + '까지 말려야 해서';
        warn.push(esc(pt.loc) + (firstOver > v.dry ? " — 널 수는 있지만 " + _bsMS(firstOver) + "부터 넘쳐요" : " — " + _bsMS(v.dry) + "엔 자리가 없어요") + " (" + _bsW(o1.doo + pt.doo) + " / " + _bsW(cap) + "두름)<br>　└ " + (news.length ? "뒤에 들어오는 작업: " : "겹치는 작업: ") + who.join(", "));
        if(parts.length === 1){
          var f = _bsFit(pt.loc, pt.doo, v.dry, v.dur, id);
          if(news.length) fit += '<div>👉 <b>' + who.join(", ") + '</b> 을(를) 다른 구역으로 옮기거나 나눠 널면 ' + _bsMS(v.dry) + '에 그대로 널 수 있어요</div>';
          fit += f === "over" ? '<div>📌 ' + esc(pt.loc) + '은(는) 최대 ' + _bsW(cap) + '두름이라 한 번에 못 널어요 — 구역을 더 체크해서 나눠 널기</div>' : f ? '<div>📌 이번 작업을 미룬다면: <b>' + esc(pt.loc) + ' ' + _bsMS(f) + '부터</b> ' + n + '일 내내 자리가 돼요 <button class="btn" style="background:#0e7490;color:#fff;padding:2px 8px" onclick="document.getElementById(\'bw_dry\').value=\'' + f + '\';_bsWorkCalc(\'' + (id || "") + '\')">그 날로</button></div>' : '';
        }
      }
      if(cap && !firstOver){   // 말리는 동안 겹치는 작업이 있어도 양이 되면 '가능'
        var mx2 = 0, mxd2 = v.dry, others = {};
        for(var j = 0; j < n; j++){ var dj = _bsAdd(v.dry, j), oj = _bsOcc(pt.loc, dj, id, rows0); if(oj.doo > mx2){ mx2 = oj.doo; mxd2 = dj; } oj.list.forEach(function(c){ others[c.id] = c; }); }
        var ok2 = Object.keys(others).map(function(k){ var c = others[k]; return esc(_bsBase(c.item)) + ' ' + _bsW(c.doo) + '(' + _bsMS(c.dry) + '~' + _bsMS(c.walk) + ')'; });
        if(ok2.length) line += '<br>　<b style="color:#16a34a">✅ 말리는 동안(~' + _bsMS(wk) + ') 겹쳐도 양이 돼요</b> — 가장 많은 날 ' + _bsMS(mxd2) + ' ' + _bsW(mx2 + pt.doo) + ' / ' + _bsW(cap) + '두름 <span style="color:#166534">(같이 걸리는 작업: ' + ok2.join(", ") + ')</span>';
      }
      if(cap) line += _bsStrip(pt.loc, v.dry, n, pt.doo, id, rows0, cap);
      capTxt += (capTxt ? '<div style="height:6px"></div>' : '') + line;
    });
  }
  // 그 날 바로 널 수 있는 다른 구역 (한 곳만 골랐거나 안 골랐을 때)
  if(v.dry && doo && !v.hold && parts.length <= 1 && (!parts.length || warn.some(function(x){ return /넘쳐요/.test(x); }))){
    var free = _bsZones().filter(function(z){ return !parts.some(function(pt){ return _bsZK(pt.loc) === _bsZK(z.nm); }) && _bsFit(z.nm, doo, v.dry, v.dur || 1, id) === v.dry; });
    if(free.length) fit += '<div>🟢 ' + _bsMS(v.dry) + '에 바로 널 수 있는 곳: ' + free.map(function(z){ return '<a href="javascript:void 0" onclick="_bsLocSet(\'' + esc(z.nm) + '\',\'' + (id || "") + '\')"><b>' + esc(z.nm) + '</b></a>'; }).join(", ") + '</div>';
    else if(!parts.length || warn.some(function(x){ return /넘쳐요/.test(x); })) fit += '<div>💡 한 곳에 다 들어가는 구역이 없으면, 구역을 여러 개 체크하고 <b>빈 자리대로 나누기</b></div>';
  }
  if(parts.length > 1){ var sum = 0; parts.forEach(function(pt, i){ if(i < parts.length - 1) sum += pt.doo; }); var ent = (v.locs || []).slice(0, -1).reduce(function(a, x){ return a + x.doo; }, 0); if(ent > doo) warn.push("앞 구역에 적은 두름(" + _bsW(ent) + ")이 전체(" + _bsW(doo) + ")보다 많아요 — 줄여 주세요"); }
  el.innerHTML = '<div style="background:#ecfeff;border-radius:8px;padding:9px 12px;font-size:13.5px;line-height:1.8">두름 <b style="font-size:16px">' + _bsW(doo) + '</b> · 걷는 날 <b style="font-size:16px;color:#dc2626">' + (walk ? _bsMD(walk) : "-") + '</b>' + (walk ? ' (D-' + _bsDiff(walk, _bsToday()) + ')' : '') + (capTxt ? '<br><span style="font-size:12.5px">' + capTxt + '</span>' : '') + (v.hold ? '<br><b style="color:#7c3aed">🧊 보류 중 — 자리 계산에서 빠짐</b>' : '') + '</div>' + (fit ? '<div style="background:#f0fdf4;border-radius:8px;padding:8px 12px;margin-top:6px;font-size:13px;line-height:1.8">' + fit + '</div>' : '') +
    (warn.length ? '<div style="background:#fef3c7;border-radius:8px;padding:8px 12px;margin-top:6px;font-size:13px;color:#92400e">⚠️ ' + warn.join("<br>⚠️ ") + '</div>' : '');
}
function _bsStrip(loc, dry, n, mine, id, rows, cap){
  var st = _bsAdd(dry, -3), N = n + 5, wk = _bsAdd(dry, n), h = '<div style="display:flex;gap:1px;margin-top:4px;overflow-x:auto;padding-bottom:2px">';
  for(var i = 0; i < N; i++){
    var d = _bsAdd(st, i), o = _bsOcc(loc, d, id, rows).doo, inW = d >= dry && d < wk, tot = o + (inW ? mine : 0), w = _bsWd(d);
    var bg = tot > cap * (1 + BS_SLIGHT) ? "#dc2626" : tot > cap ? "#f59e0b" : inW ? "#0e7490" : o > 0 ? "#bbf7d0" : "#e2e8f0", fg = tot > cap || inW ? "#fff" : "#334155";
    h += '<div title="' + _bsMD(d) + ' · 다른 작업 ' + _bsW(o) + (inW ? ' + 이번 ' + _bsW(mine) : '') + ' = ' + _bsW(tot) + ' / ' + _bsW(cap) + '두름" style="flex:none;width:23px;text-align:center;font-size:9.5px;line-height:1.15;padding:2px 0;border-radius:3px;background:' + bg + ';color:' + fg + ';' + (d === dry || d === wk ? "outline:2px solid #0f172a;outline-offset:-2px;" : "") + '">' + (+d.slice(8)) + '<br><span style="' + (w === "토" ? "color:" + (inW || tot > cap ? "#bfdbfe" : "#2563eb") : w === "일" ? "color:" + (inW || tot > cap ? "#fecaca" : "#dc2626") : "") + '">' + w + '</span></div>';
  }
  return h + '</div><div style="font-size:10.5px;color:#64748b">칸 = 하루 · <span style="color:#0e7490">■ 이번 작업 말리는 날</span> · <span style="color:#f59e0b">■ 살짝 넘침</span> · <span style="color:#dc2626">■ 넘침</span> · <span style="color:#16a34a">■ 다른 작업 있음</span> · 굵은 테두리 = 너는 날·걷는 날</div>';
}
function bsWorkSave(id){
  var v = _bsWorkVal();
  if(!v.thaw || !v.dry) return toast("해동일과 건조일을 넣어 주세요", true);
  if(v.dry < v.thaw) return toast("건조일(" + _bsMS(v.dry) + ")이 해동일(" + _bsMS(v.thaw) + ")보다 빨라요 — 해동한 뒤에 널 수 있어요", true);
  if(!v.item || !v.qty) return toast("품목과 수량을 넣어 주세요", true);
  if(v.walkA && v.walkA < v.dry) return toast("실제 걷은 날이 너는 날보다 빨라요", true);
  var ref = id ? _bsRef("work/" + id) : _bsRef("work").push(), key = id || ref.key;
  showLoading("저장 중...");
  ref.set(v).then(function(){ hideLoading(); var S = BS.ALL[BS.cur]; S.work = S.work || {}; S.work[key] = v; closePopup(); toast(v.hold ? "저장했어요 — 🧊 보류" : "저장했어요 — 걷는 날 " + _bsMD(v.walkA || _bsAdd(v.dry, v.dur))); draw(); })
    .catch(function(e){ hideLoading(); toast("저장 실패: " + e.message, true); });
}
// 🗑 작업 삭제 — 그냥 삭제 / 뒤 작업들이 한 칸씩 앞 자리(해동일·건조일·건조장)로 당겨오기
var BS_SLOT = ["thaw", "dry", "loc", "locs"];   // 일정 자리 = 날짜·건조장. 나머지(품목·수량·기간…)는 작업 내용이라 따라 올라감
function _bsShiftPlan(id){
  var R = _bsWork().filter(function(r){ return !r.hold; }), i = -1, W = _bsS().work;
  R.forEach(function(r, k){ if(r.id === id) i = k; });
  if(i < 0) return [];
  var out = [];
  for(var k = i + 1; k < R.length; k++){
    var from = W[R[k - 1].id], to = W[R[k].id], o = {};
    BS_SLOT.forEach(function(f){ o[f] = from[f] == null ? null : JSON.parse(JSON.stringify(from[f])); });
    out.push({ id: R[k].id, w: to, slot: o });
  }
  return out;
}
function bsWorkDel(id){
  var w = _bsS().work[id], P = _bsShiftPlan(id), t = _bsToday();
  var h = '<div style="font-size:17px;font-weight:800;margin-bottom:8px">🗑 작업 지우기</div>';
  h += '<div style="padding:10px;background:#fef2f2;border:1px solid #fecaca;border-radius:8px;margin-bottom:10px">' + _bsDH(w.thaw) + ' 해동 · <b>' + esc(_bsLbl(w.item)) + ' ' + esc(w.qty) + '개</b> · ' + esc(_bsLocTxt(Object.assign({ doo: _bsDoo(w.item, _bsQE(w)) }, w))) + '</div>';
  if(P.length){
    var started = P.filter(function(p){ return p.w.thaw && p.w.thaw <= t; }).length;
    h += '<div style="font-size:14px;margin-bottom:6px"><b>앞당기기</b>를 고르면 뒤 작업 <b>' + P.length + '건</b>이 한 칸씩 올라가서, 바로 앞 작업의 <b>해동일·건조일·건조장 자리</b>를 받아요. (품목·수량·건조 기간은 그대로, 맨 끝 자리 하나가 비어요)</div>';
    if(started) h += '<div style="font-size:13px;color:#dc2626;font-weight:700;margin-bottom:6px">⚠️ 이미 해동 시작한 작업 ' + started + '건도 날짜가 바뀌어요 — 확인하세요</div>';
    h += '<div style="max-height:260px;overflow:auto;border:1px solid #e2e8f0;border-radius:8px"><table style="width:100%;border-collapse:collapse;font-size:12.5px"><tr style="background:#f1f5f9"><th style="padding:5px">작업</th><th>해동일</th><th>건조일</th><th>건조장</th></tr>';
    P.forEach(function(p){
      var a = p.w, b = p.slot, la = a.loc || "", lb = b.loc || "";
      var c = function(x, y, f){ return x === y ? '<td style="padding:4px;color:#64748b">' + f(x) + '</td>' : '<td style="padding:4px"><span style="color:#94a3b8;text-decoration:line-through">' + f(x) + '</span><br><b style="color:#0e7490">→ ' + f(y) + '</b></td>'; };
      h += '<tr style="border-top:1px solid #e2e8f0"><td style="padding:4px">' + esc(_bsLbl(a.item)) + ' ' + esc(a.qty) + '개</td>' + c(a.thaw || "", b.thaw || "", _bsMS) + c(a.dry || "", b.dry || "", _bsMS) + c(la, lb, esc) + '</tr>';
    });
    h += '</table></div>';
  } else h += '<div style="font-size:14px;color:#475569">뒤에 이어지는 작업이 없어서 그냥 지우면 돼요.</div>';
  h += '<div style="display:flex;justify-content:flex-end;gap:6px;flex-wrap:wrap;margin-top:12px">' + _bsB("#475569", "닫기", "closePopup()", "padding:9px 18px;font-size:14px") + _bsB("#dc2626", "🗑 그냥 삭제만", "bsWorkDelGo('" + id + "',0)", "padding:9px 18px;font-size:14px") + (P.length ? _bsB("#0e7490", "⬆ 지우고 뒤 일정 앞당기기", "bsWorkDelGo('" + id + "',1)", "padding:9px 18px;font-size:14px") : "") + '</div>';
  openPopup(h, 620);
}
function bsWorkDelGo(id, shift){
  var P = shift ? _bsShiftPlan(id) : [], up = {}, W = _bsS().work, nw = {};
  up["work/" + id] = null;
  P.forEach(function(p){ var x = Object.assign({}, p.w); BS_SLOT.forEach(function(f){ if(p.slot[f] == null) delete x[f]; else x[f] = p.slot[f]; }); nw[p.id] = x; up["work/" + p.id] = x; });
  showLoading("지우는 중...");
  _bsRef().update(up).then(function(){ hideLoading(); delete W[id]; Object.keys(nw).forEach(function(k){ W[k] = nw[k]; }); closePopup(); toast(shift ? "지우고 뒤 작업 " + P.length + "건을 앞당겼어요" : "지웠어요"); draw(); })
    .catch(function(e){ hideLoading(); toast("실패: " + e.message, true); });
}

// 🔁 두 작업의 자리(해동일·건조일 / 건조장까지) 맞바꾸기 — 품목·수량·건조 기간은 각자 그대로
function _bsSwapOk(w, t){ return !!(w && w.thaw && w.dry && !w.hold && !w.walkA && t < _bsAdd(w.dry, _bsN(w.dur))); }
function _bsSwapNew(a, b, zone){
  var W = _bsS().work, F = zone ? BS_SLOT : ["thaw", "dry"], mk = function(x, y){ var o = JSON.parse(JSON.stringify(x)); F.forEach(function(f){ if(y[f] == null) delete o[f]; else o[f] = JSON.parse(JSON.stringify(y[f])); }); return o; };
  return [mk(W[a], W[b]), mk(W[b], W[a])];
}
function bsSwap(id){
  var W = _bsS().work, w = W[id], t = _bsToday(), L = _bsWork().filter(function(r){ return r.id !== id && _bsSwapOk(r, t); });
  if(!L.length) return toast("맞바꿀 다른 작업이 없어요", true);
  var def = (L.filter(function(r){ return r.thaw >= w.thaw; })[0] || L[L.length - 1]).id;
  var h = '<h3 style="margin:0 0 8px">🔁 두 작업 날짜 맞바꾸기 <button class="btn" style="background:#475569;float:right" onclick="closePopup()">닫기</button></h3>';
  h += '<div style="padding:9px 12px;background:#fff7ed;border:1px solid #fdba74;border-radius:8px;font-size:14px;margin-bottom:8px"><b>' + esc(_bsLbl(w.item)) + ' ' + _bsW(_bsQE(w)) + '개</b> · ' + _bsMS(w.thaw) + ' 해동 · ' + _bsMS(w.dry) + ' 널기 · ' + esc(_bsLocTxt(Object.assign({ doo: _bsDoo(w.item, _bsQE(w)) }, w)) || "위치 없음") + '</div>';
  h += '<label style="font-size:14px;font-weight:700;display:block">어느 작업과 바꿀까요?<select id="bsSwB" onchange="_bsSwapChk(\'' + id + '\')" style="width:100%;margin-top:4px;padding:8px;border:2px solid #b45309;border-radius:8px;font-size:15px;box-sizing:border-box">' + L.map(function(r){ return '<option value="' + r.id + '"' + (r.id === def ? " selected" : "") + '>' + _bsMS(r.thaw) + ' 해동 · ' + _bsMS(r.dry) + ' 널기 · ' + esc(_bsLbl(r.item)) + ' ' + _bsW(r.qty) + '개' + (r.loc ? ' · ' + esc(r.loc) : '') + '</option>'; }).join("") + '</select></label>';
  h += '<label style="font-size:14px;display:block;margin-top:8px"><input type="checkbox" id="bsSwZ" checked onchange="_bsSwapChk(\'' + id + '\')"> 건조장 자리도 같이 바꾸기</label>';
  h += '<div id="bsSwChk" style="margin-top:10px"></div><div style="display:flex;justify-content:flex-end;gap:6px;margin-top:12px">' + _bsB("#475569", "닫기", "closePopup()", "padding:9px 18px;font-size:14px") + _bsB("#b45309", "🔁 맞바꾸기", "bsSwapGo('" + id + "')", "padding:9px 22px;font-size:14px") + '</div>';
  openPopup(h, 620); _bsSwapChk(id);
}
// 바꾸면 어떻게 되나 + 새로 생기는 문제(냉장고 재고·건조장 자리)
function _bsSwapChk(a){
  var el = document.getElementById("bsSwChk"), b = (document.getElementById("bsSwB") || {}).value, z = (document.getElementById("bsSwZ") || {}).checked, W = _bsS().work; if(!el || !W[a] || !W[b]) return;
  var t = _bsToday(), N = _bsSwapNew(a, b, z), oa = W[a], ob = W[b], s0 = _bsShort(), o0 = _bsOverflow(), s1, o1;
  try { W[a] = N[0]; W[b] = N[1]; s1 = _bsShort(); o1 = _bsOverflow(); } finally { W[a] = oa; W[b] = ob; }
  var c = function(x, y){ return x === y ? '<td style="padding:5px;color:#64748b">' + esc(x || "-") + '</td>' : '<td style="padding:5px"><span style="color:#94a3b8;text-decoration:line-through">' + esc(x || "-") + '</span><br><b style="color:#0e7490">→ ' + esc(y || "-") + '</b></td>'; };
  var lt = function(w){ return _bsLocTxt(Object.assign({ doo: _bsDoo(w.item, _bsQE(w)) }, w)); };
  var h = '<div style="overflow-x:auto;border:1px solid #e2e8f0;border-radius:8px"><table style="width:100%;border-collapse:collapse;font-size:13px"><tr style="background:#f1f5f9"><th style="padding:5px;text-align:left">작업</th><th style="text-align:left;padding:5px">해동</th><th style="text-align:left;padding:5px">널기</th><th style="text-align:left;padding:5px">걷기</th><th style="text-align:left;padding:5px">건조장</th></tr>';
  [[oa, N[0]], [ob, N[1]]].forEach(function(p){ var x = p[0], y = p[1]; h += '<tr style="border-top:1px solid #e2e8f0"><td style="padding:5px;font-weight:700">' + esc(_bsLbl(x.item)) + '<br>' + _bsW(_bsQE(x)) + '개</td>' + c(_bsMS(x.thaw), _bsMS(y.thaw)) + c(_bsMS(x.dry), _bsMS(y.dry)) + c(_bsMS(_bsAdd(x.dry, _bsN(x.dur))), _bsMS(_bsAdd(y.dry, _bsN(y.dur)))) + c(lt(x), lt(y)) + '</tr>'; });
  h += '</table></div>';
  var bad = [];
  if((oa.thaw && oa.thaw <= t) || (ob.thaw && ob.thaw <= t)) bad.push(["이미 해동을 시작한 작업이 있어요 — 정말 바꿀지 확인하세요", ""]);
  Object.keys(s1).forEach(function(k){ var n = s1[k].short - ((s0[k] || {}).short || 0); if(n > 0) bad.push([_bsMS(s1[k].dt) + " 해동 " + _bsLbl(s1[k].item) + " — 냉장고 재고 " + _bsW(s1[k].short) + "개 모자라요 (그날까지 안 들어와요)", "bsGoRow('bsWork','" + k + "')"]); });
  o1.zones.forEach(function(zn){ if(!zn.hard) return; var mx = function(q){ return q ? q.ranges.reduce(function(m, g){ return g.max > m.max ? g : m; }, { max: 0 }) : { max: 0 }; }, p = o0.zones.filter(function(q){ return q.nm === zn.nm; })[0], m1 = mx(zn); if(m1.max > mx(p).max || !p || zn.days > p.days) bad.push([zn.nm + " — " + _bsMS(m1.maxd) + " 자리 넘침 (" + _bsW(m1.max) + " / 최대 " + _bsW(zn.cap) + "두름)", "bsGoZone('" + m1.maxd + "')"]); });
  h += bad.length ? '<div style="margin-top:8px;padding:8px 12px;background:#fef2f2;border:1px solid #fecaca;border-radius:8px;color:#b91c1c;font-size:13.5px;font-weight:700;line-height:1.7">' + bad.map(function(x){ return '⚠️ ' + (x[1] ? _bsLk(x[1], esc(x[0])) : esc(x[0])); }).join("<br>") + '</div>' : '<div style="margin-top:8px;padding:8px 12px;background:#f0fdf4;border:1px solid #86efac;border-radius:8px;color:#166534;font-size:13.5px;font-weight:700">✅ 바꿔도 새로 모자라는 원료나 넘치는 건조장이 없어요</div>';
  el.innerHTML = h;
}
function bsSwapGo(a){
  var b = (document.getElementById("bsSwB") || {}).value, z = (document.getElementById("bsSwZ") || {}).checked, W = _bsS().work; if(!W[a] || !W[b]) return;
  var N = _bsSwapNew(a, b, z), up = {};
  [[a, N[0]], [b, N[1]]].forEach(function(p){ (z ? BS_SLOT : ["thaw", "dry"]).forEach(function(f){ up["work/" + p[0] + "/" + f] = p[1][f] == null ? null : p[1][f]; }); });
  showLoading("바꾸는 중...");
  _bsRef().update(up).then(function(){ hideLoading(); W[a] = N[0]; W[b] = N[1]; closePopup(); toast("🔁 두 작업 날짜를 맞바꿨어요"); draw(); })
    .catch(function(e){ hideLoading(); toast("실패: " + e.message, true); });
}

// ════════ 📦 원료 입고·재고 ════════
function dBsStock(){
  var g = _bsGate(); if(g) return g;
  var can = _bsCan(), sm = _bsSummary(), led = _bsLedger();
  _bsAlertPop();
  _bsPrLoad();
  var h = _bsHead("📦 원료 입고·재고", "발주 → 거래처에서 입고 → 작업(해동)은 작업 일정에서 저절로 빠져요") + _bsShortBox() + _bsPubBox() + _bsOrdBox() + _bsSlackBox();
  // 품목별 요약
  h += '<div class="card" style="padding:0;overflow:hidden;margin-bottom:10px"><div style="display:flex;justify-content:space-between;align-items:center;padding:10px 12px;flex-wrap:wrap;gap:6px"><b>품목별 현황</b>' + (can ? _bsB("#0e7490", "+ 품목 추가", "bsItemEdit('')") : "") + '</div><div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:13px;min-width:1000px"><thead><tr style="background:#ecfeff">';
  ["품목", "원료 품명 / 작업 품명", "상자 kg", "마리당 g", "총 발주", "입고", "거래처 남은", "작업(해동)", "작업 남은", "냉장고 재고", "실재고", "오차", "총 두름", "키로수", ""].forEach(function(x, i){ h += '<th style="padding:7px 6px;border-bottom:2px solid #a5f3fc;white-space:nowrap;text-align:' + (i < 2 ? "left" : i === 14 ? "center" : "right") + '">' + x + '</th>'; });
  h += '</tr></thead><tbody>';
  var T = { order: 0, inq: 0, busan: 0, work: 0, left: 0, fridge: 0, doo: 0, kgTot: 0 };
  sm.forEach(function(r){
    Object.keys(T).forEach(function(k){ T[k] += r[k]; });
    var C = 'style="padding:6px;border-bottom:1px solid #f1f5f9;text-align:right;white-space:nowrap"';
    var byD = {}; Object.keys(_bsS().work || {}).forEach(function(i){ var w = _bsS().work[i]; if(w.item === r.k && w.nm) (byD[w.nm] = byD[w.nm] || {})[_bsN(w.dur)] = 1; });
    var nmTxt = Object.keys(byD).map(function(n){ return Object.keys(byD[n]).sort(function(a, b){ return a - b; }).map(function(d){ return d + "일"; }).join("·") + " " + n; }).join("<br>");
    h += '<tr style="' + (r.fridge < 0 ? "background:#fee2e2" : r.busan < 0 ? "background:#fff7ed" : "") + '"><td style="padding:6px;border-bottom:1px solid #f1f5f9;font-weight:800;white-space:nowrap"><a href="javascript:void 0" onclick="BS.item=(BS.item===\'' + esc(r.k) + '\'?\'\':\'' + esc(r.k) + '\');draw()" style="color:#0e7490">' + esc(_bsBase(r.k)) + '</a>' + (_bsAvTxt(r.k) ? '<div style="font-size:11px;color:#7c3aed;font-weight:700;white-space:nowrap">📅 ' + _bsAvTxt(r.k) + '</div>' : '') + '</td><td style="padding:6px;border-bottom:1px solid #f1f5f9;font-size:12.5px">' + (esc(r.nm) || '<span class="mut">-</span>') + (can ? ' <button class="btn" title="품명·kg·들어오는 날 고치기" style="background:#2563eb;color:#fff;padding:0 6px;font-size:11px" onclick="bsItemEdit(\'' + esc(r.k) + '\')">✏️ 고치기</button>' : '') + (nmTxt ? '<div style="font-size:11.5px;color:#0e7490">' + nmTxt + '</div>' : '') + '</td>';
    h += '<td ' + C + '><b>' + (r.kg || "") + '</b></td><td ' + C + '>' + (r.gram ? Math.round(r.gram) : "") + '</td><td ' + C + '><b>' + _bsW(r.order) + '</b></td><td ' + C + '>' + _bsW(r.inq) + '</td>';
    h += '<td ' + C + '>' + (r.busan < 0 ? '<span style="background:#ea580c;color:#fff;border-radius:8px;padding:1px 7px;font-weight:800">' + _bsW(-r.busan) + ' 더 들어옴</span>' : '<span style="color:' + (r.busan ? "#a16207" : "#94a3b8") + '">' + _bsW(r.busan) + '</span>') + '</td><td ' + C + '>' + _bsW(r.work) + (r.sale ? '<div style="font-size:11px;color:#be185d;font-weight:700">📤 판매 ' + _bsW(r.sale) + '</div>' : '') + '</td><td ' + C + '><span style="color:' + (r.left < 0 ? "#dc2626" : r.left ? "#7c3aed" : "#94a3b8") + '">' + _bsW(r.left) + '</span></td>';
    h += '<td ' + C + '>' + (r.fridge < 0 ? '<span style="background:#dc2626;color:#fff;border-radius:8px;padding:1px 7px;font-weight:800">' + _bsW(-r.fridge) + ' 모자람</span>' : '<b style="color:' + (r.fridge ? "#0e7490" : "#94a3b8") + '">' + _bsW(r.fridge) + '</b>') + '</td><td ' + C + '>' + (r.real === "" || r.real == null ? '<span class="mut">-</span>' : _bsW(_bsN(r.real))) + '</td>';
    h += '<td ' + C + '>' + (r.diff == null ? "" : '<b style="color:' + (r.diff ? "#dc2626" : "#16a34a") + '">' + (r.diff > 0 ? "+" : "") + _bsW(r.diff) + '</b>') + '</td><td ' + C + '>' + _bsW(r.doo) + '</td><td ' + C + '>' + _bsW(r.kgTot) + '</td>';
    h += '<td ' + C + '>' + (can ? _bsB("#2563eb", "수정", "bsItemEdit('" + esc(r.k) + "')", "padding:3px 9px") : "") + '</td></tr>';
  });
  h += '<tr style="background:#f1f5f9;font-weight:800;text-align:right"><td colspan="4" style="padding:7px;text-align:center">합계</td><td style="padding:6px">' + _bsW(T.order) + '</td><td style="padding:6px">' + _bsW(T.inq) + '</td><td style="padding:6px">' + _bsW(T.busan) + '</td><td style="padding:6px">' + _bsW(T.work) + '</td><td style="padding:6px">' + _bsW(T.left) + '</td><td style="padding:6px">' + _bsW(T.fridge) + '</td><td colspan="2"></td><td style="padding:6px">' + _bsW(T.doo) + '</td><td style="padding:6px">' + _bsW(T.kgTot) + '<div style="font-size:11px;color:#64748b">' + _bsW(T.kgTot / 1000) + ' 톤</div></td><td></td></tr>';
  h += '</tbody></table></div><div class="mut" style="font-size:11.5px;padding:6px 12px">마리당 g = 8,000 ÷ 미수 (엑셀과 같게) · 총 두름 = 발주 × 미수 ÷ 10 · 키로수 = 발주 × 상자 kg · 작업 남은 = 발주 − 작업 − 판매 · 냉장고 재고 = 입고 − 작업 − 판매 · 오차 = 실재고 − 냉장고 재고</div></div>';
  // 날짜별 장부
  var L = _bsStockRows(led);
  var ovf = _bsOverflow();
  h += '<div class="card" style="padding:0;overflow:hidden"><div style="display:flex;justify-content:space-between;align-items:center;padding:10px 12px;flex-wrap:wrap;gap:6px"><div><b>날짜별 입고·작업</b> ' + (BS.item ? '<span style="background:#0e7490;color:#fff;border-radius:10px;padding:2px 9px;font-size:12px">' + esc(_bsLbl(BS.item)) + ' 만</span> <a href="javascript:void 0" onclick="BS.item=\'\';draw()" style="font-size:12px">전체 보기</a>' : '<span class="mut" style="font-size:12px">— 위 품목 이름을 누르면 그 품목만</span>') + '</div>';
  h += _bsSfBar();
  if(can) h += '<div style="display:flex;gap:6px;flex-wrap:wrap">' + _bsB("#7c3aed", "📨 거래처 입고 양식 (링크·QR)", "bsPubLink()") + _bsB("#16a34a", "+ 입고 등록", "bsInEdit('')", "padding:8px 16px") + _bsB("#be185d", "📤 판매 (작업 안 함)", "bsSaleEdit('')", "padding:8px 16px") + '</div>';
  h += '</div><div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:13px;min-width:720px"><thead><tr style="background:#ecfeff">';
  ["날짜", "품목", "가문 입고", "작업·판매", "냉장고 재고", "거래처 남은", "내용", ""].forEach(function(x, i){ h += '<th style="padding:7px 6px;border-bottom:2px solid #a5f3fc;white-space:nowrap;text-align:' + (i >= 2 && i <= 5 ? "right" : "left") + '">' + x + '</th>'; });
  h += '</tr></thead><tbody>';
  if(!L.length) h += '<tr><td colspan="8" style="padding:30px;text-align:center;color:#94a3b8">아직 없어요</td></tr>';
  L.forEach(function(e){
    var isIn = e.t === "in", isSale = e.t === "sale", C = 'style="padding:6px;border-bottom:1px solid #f1f5f9;text-align:right;white-space:nowrap"';
    var ovW = e.t === "work" && ovf.ids[e.id], slW = e.t === "work" && !ovW && ovf.slids[e.id];
    h += '<tr id="bsR_' + e.id + '" style="' + (ovW ? 'box-shadow:inset 4px 0 0 #dc2626;' : '') + 'background:' + (e.fridge < 0 || ovW ? "#fee2e2" : isIn && e.busanS < 0 ? "#fff7ed" : isIn ? "#f0fdf4" : isSale ? "#fdf2f8" : "#fff") + '"><td style="padding:6px;border-bottom:1px solid #f1f5f9;white-space:nowrap">' + _bsDH(e.dt) + '</td><td style="padding:6px;border-bottom:1px solid #f1f5f9;font-weight:700">' + esc(_bsLbl(e.item)) + '</td>';
    h += '<td ' + C + '>' + (isIn ? '<b style="color:#16a34a">+' + _bsW(e.qty) + '</b>' : '') + '</td><td ' + C + '>' + (isSale ? '<b style="color:#be185d">−' + _bsW(e.qty) + '</b>' : !isIn ? '<b style="color:#2563eb">−' + _bsW(e.qty) + '</b>' : '') + '</td>';
    h += '<td ' + C + '>' + (e.fridge < 0 ? '<span style="background:#dc2626;color:#fff;border-radius:8px;padding:1px 7px;font-weight:800">' + _bsW(-e.fridge) + ' 모자람</span>' : '<b>' + _bsW(e.fridge) + '</b>') + '</td>';
    h += '<td ' + C + '>' + (!isIn ? '' : e.busanS < 0 ? '<span style="background:#ea580c;color:#fff;border-radius:8px;padding:1px 7px;font-weight:800">' + (e.from ? esc(e.from) + ' ' : '') + '발주보다 ' + _bsW(-e.busanS) + ' 더</span>' : _bsW(e.busanS)) + '</td>';
    h += '<td style="padding:6px;border-bottom:1px solid #f1f5f9;font-size:12px;color:#475569">' + (isIn ? "🚚 입고" : isSale ? "📤 판매 → " : "🧊 해동 ") + esc(e.note) + (e.t === "work" ? ' <span style="display:inline-block;background:' + (e.days >= 25 ? "#fef3c7;border:1px solid #d97706;color:#92400e" : "#ecfeff;border:1px solid #0e7490;color:#0e7490") + ';border-radius:8px;padding:0 6px;font-weight:800;white-space:nowrap">' + (e.hold ? '🧊 널기 보류' : (e.days ? e.days + '일 ' + (e.days >= 25 ? '🐢 ' : '') : '') + (e.dry ? _bsMS(e.dry) + ' 널기' : '') + (e.walk ? ' → ' + _bsMS(e.walk) + ' 걷기' : '')) + '</span>' : '') + (ovW ? '<div style="margin-top:2px"><span style="font-size:11px;color:#fff;background:#dc2626;border-radius:8px;padding:0 6px;font-weight:800">⚠ 건조장 자리 넘침 ' + esc(ovf.ids[e.id].join("·")) + '</span></div><div style="text-align:left">' + _bsLapTxt({ id: e.id }, ovf).replace(/margin:2px auto 0/g, "margin:2px 0 0") + '</div>' : slW ? '<div style="margin-top:2px"><span style="font-size:11px;color:#fff;background:#f59e0b;border-radius:8px;padding:0 6px;font-weight:800">≈ 살짝 넘침 · 널 수 있겠음</span></div>' : '') + '</td><td style="padding:6px;border-bottom:1px solid #f1f5f9;text-align:center">' + (can ? (isIn ? _bsB("#2563eb", "수정", "bsInDay('" + e.dt + "','" + e.slip + "')", "padding:3px 9px") : isSale ? _bsB("#be185d", "수정", "bsSaleEdit('" + e.id + "')", "padding:3px 9px") : _bsB("#0e7490", "작업", "bsWorkEdit('" + e.id + "')", "padding:3px 9px")) : "") + '</td></tr>';
  });
  h += '</tbody></table></div></div>';
  return h;
}
// ── 날짜별 목록: 판매 포함 / 빼고 / 판매만 + 인쇄·PDF·그림·엑셀 ──
var BS_SF = { all: "전부", nosale: "판매 빼고", sale: "판매만" };
function _bsSf(){ if(!BS.sf){ try { BS.sf = localStorage.getItem("gm_buse_sf") || "all"; } catch(e){ BS.sf = "all"; } } return BS_SF[BS.sf] ? BS.sf : "all"; }
function bsSetSf(v){ BS.sf = v; try { localStorage.setItem("gm_buse_sf", v); } catch(e){} draw(); }
function _bsStockRows(led){
  var sf = _bsSf(); led = led || _bsLedger();
  return led.filter(function(e){ return (!BS.item || e.item === BS.item) && (sf === "all" || (sf === "sale" ? e.t === "sale" : e.t !== "sale")); });
}
function _bsSfBar(){
  var sf = _bsSf(), h = '<div style="display:flex;gap:4px;align-items:center;flex-wrap:wrap">';
  Object.keys(BS_SF).forEach(function(k){ h += '<button class="btn" onclick="bsSetSf(\'' + k + '\')" style="padding:5px 11px;font-size:12.5px;border-radius:14px;' + (sf === k ? 'background:#be185d;color:#fff;font-weight:800' : 'background:#fff;color:#334155;border:1px solid #cbd5e1') + '">' + BS_SF[k] + '</button>'; });
  return h + _bsB("#0f766e", "🖨 인쇄·저장", "bsStockPrint()", "padding:6px 12px;font-size:12.5px;margin-left:4px") + '</div>';
}
function _bsStockTitle(){ return BS.cur + " 시즌 원료 입고·재고" + (BS.item ? " — " + _bsLbl(BS.item) : "") + (_bsSf() !== "all" ? " (" + BS_SF[_bsSf()] + ")" : ""); }
// 인쇄·엑셀에 같이 쓰는 표 2개
function _bsStockData(){
  var sf = _bsSf(), sm = _bsSummary().filter(function(r){ return !BS.item || r.k === BS.item; });
  if(sf === "sale") sm = sm.filter(function(r){ return r.sale; });
  var sh = ["품목", "품명", "총 발주", "입고", "거래처 남은", "작업(해동)"].concat(sf === "nosale" ? [] : ["판매"]).concat(["작업 남은", "냉장고 재고", "실재고", "오차", "총 두름", "키로수"]);
  var sr = sm.map(function(r){ return [_bsLbl(r.k), r.nm || "", r.order, r.inq, r.busan, r.work].concat(sf === "nosale" ? [] : [r.sale || 0]).concat([r.left, r.fridge, r.real === "" || r.real == null ? "" : _bsN(r.real), r.diff == null ? "" : r.diff, r.doo, r.kgTot]); });
  var lh = ["날짜", "품목", "구분", "가문 입고", "작업·판매", "냉장고 재고", "거래처 남은", "내용"];
  var lr = _bsStockRows().map(function(e){ var isIn = e.t === "in", isSale = e.t === "sale";
    return [e.dt, _bsLbl(e.item), isIn ? "입고" : isSale ? "판매" : "해동", isIn ? e.qty : "", isIn ? "" : e.qty, e.fridge, isIn ? e.busanS : "", (isSale ? "→ " : "") + (e.note || "") + (e.t === "work" && e.days ? " · " + e.days + "일" + (e.dry ? " · " + _bsMD(e.dry) + " 널기" : "") + (e.walk ? " → " + _bsMD(e.walk) + " 걷기" : "") : "")]; });
  return { sh: sh, sr: sr, lh: lh, lr: lr };
}
function bsStockPrint(){
  var D = _bsStockData(), t = _bsToday(), title = _bsStockTitle();
  var num = function(v){ return typeof v === "number" ? (v < 0 ? '<b style="color:#dc2626">' + _bsW(v) + '</b>' : _bsW(v)) : esc(v); };
  var tbl = function(head, rows, numFrom, numTo){
    var h = '<table><thead><tr>' + head.map(function(x){ return '<th>' + esc(x) + '</th>'; }).join("") + '</tr></thead><tbody>';
    if(!rows.length) h += '<tr><td colspan="' + head.length + '" style="text-align:center;color:#888;padding:12px">없음</td></tr>';
    rows.forEach(function(r){ h += '<tr' + (r[2] === "판매" ? ' class="sale"' : r[2] === "입고" ? ' class="in"' : '') + '>' + r.map(function(v, i){ return '<td' + (i >= numFrom && i <= numTo ? ' class="n"' : '') + '>' + (i >= numFrom && i <= numTo ? num(v) : esc(v)) + '</td>'; }).join("") + '</tr>'; });
    return h + '</tbody></table>';
  };
  var css = '@page{size:A4 landscape;margin:8mm}*{box-sizing:border-box}body{margin:0;font-family:"Malgun Gothic","맑은 고딕",sans-serif;color:#111;font-size:11px;background:#fff}#pg{padding:4mm 2mm;background:#fff}h1{font-size:18px;margin:0 0 1mm}.sub{color:#444;margin-bottom:3mm}h2{font-size:13px;margin:4mm 0 1.5mm}table{width:100%;border-collapse:collapse}th,td{border:1px solid #444;padding:1.2mm 1.5mm}th{background:#e0f2fe}td.n{text-align:right;white-space:nowrap}tr.sale td{background:#fdf2f8}tr.in td{background:#f0fdf4}thead{display:table-header-group}tr{break-inside:avoid}' +
    '.tb{position:sticky;top:0;background:#f1f5f9;padding:8px;display:flex;gap:6px;border-bottom:1px solid #cbd5e1;z-index:5}.tb button{border:0;color:#fff;padding:8px 14px;border-radius:6px;font-weight:700;cursor:pointer;font-size:13px}@media print{.tb{display:none}}';
  var body = '<div id="pg"><h1>' + esc(title) + '</h1><div class="sub">가문굴비영어조합법인 · ' + esc(t) + ' 기준' + (_bsSf() === "nosale" ? ' · 날짜별 목록에서 판매는 뺐어요 (냉장고 재고는 판매까지 뺀 실제 숫자)' : '') + '</div>' +
    '<h2>품목별 현황</h2>' + tbl(D.sh, D.sr, 2, D.sh.length - 1) + '<h2>날짜별 입고·작업' + (_bsSf() === "sale" ? ' (판매만)' : '') + '</h2>' + tbl(D.lh, D.lr, 3, 6) + '</div>';
  var w = window.open("", "_blank", "width=1200,height=900"); if(!w){ toast("팝업이 막혔어요 — 허용 후 다시", true); return; }
  var fn = (BS.cur + "_원료입고재고_" + t).replace(/[\\/:*?"<>|\s]+/g, "_");
  w.document.write('<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>' + esc(fn) + '</title><style>' + css + '</style><script src="https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js"><\/script></head><body>' +
    '<div class="tb"><button style="background:#2563eb" onclick="window.print()">🖨️ 인쇄 / PDF 저장</button><button style="background:#7c3aed" onclick="_img()">🖼 그림 저장</button><button style="background:#16a34a" onclick="opener&&opener.bsStockExcel?opener.bsStockExcel():alert(\'원래 창이 닫혀서 엑셀을 못 만들어요\')">📊 엑셀 저장</button><button style="background:#475569" onclick="window.close()">닫기</button>' +
    '<span style="align-self:center;color:#475569;font-size:12px">PDF는 인쇄 창에서 대상 → "PDF로 저장"</span></div>' + body +
    '<script>function _img(){ if(typeof html2canvas==="undefined"){ alert("그림 도구를 불러오는 중이에요. 잠시 뒤 다시 눌러 주세요"); return; } html2canvas(document.getElementById("pg"),{backgroundColor:"#fff",scale:2}).then(function(c){ var a=document.createElement("a"); a.href=c.toDataURL("image/png"); a.download=' + JSON.stringify(fn + ".png") + '; document.body.appendChild(a); a.click(); a.remove(); }); }<\/script></body></html>');
  w.document.close();
}
async function bsStockExcel(){
  showLoading("엑셀 만드는 중...");
  var EJ; try { EJ = await _loadExcelJS(); } catch(e){ hideLoading(); toast(e.message, true); return; }
  var D = _bsStockData(), t = _bsToday(), wb = new EJ.Workbook(), thin = { style: "thin" }, BOX = { top: thin, left: thin, bottom: thin, right: thin };
  var sheet = function(nm, title, head, rows, widths, nFrom, nTo){
    var ws = wb.addWorksheet(nm); ws.mergeCells(1, 1, 1, head.length); ws.getCell(1, 1).value = title; ws.getCell(1, 1).font = { size: 14, bold: true }; ws.getRow(1).height = 24;
    ws.getRow(2).values = head; ws.getRow(2).font = { bold: true }; ws.getRow(2).alignment = { horizontal: "center", vertical: "middle", wrapText: true };
    rows.forEach(function(r, i){ ws.getRow(3 + i).values = r; });
    ws.columns.forEach(function(c, i){ c.width = widths[i] || 11; });
    for(var r = 2; r < 3 + rows.length; r++) for(var c = 1; c <= head.length; c++){ var cl = ws.getCell(r, c); cl.border = BOX; if(r === 2) cl.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE0F2FE" } }; if(c >= nFrom && c <= nTo) cl.numFmt = "#,##0"; }
    ws.views = [{ state: "frozen", ySplit: 2 }];
    ws.pageSetup = { paperSize: 9, orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: "2:2" };
  };
  var title = _bsStockTitle() + " (" + t + ")";
  sheet("품목별 현황", title, D.sh, D.sr, [10, 14].concat(D.sh.slice(2).map(function(){ return 10; })), 3, D.sh.length);
  sheet("날짜별 입고·작업", title, D.lh, D.lr, [12, 10, 7, 10, 10, 11, 11, 46], 4, 7);
  var buf = await wb.xlsx.writeBuffer(), a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" })); a.download = (BS.cur + "_원료입고재고" + (_bsSf() !== "all" ? "_" + BS_SF[_bsSf()] : "") + "_" + t + ".xlsx").replace(/\s+/g, "_");
  document.body.appendChild(a); a.click(); a.remove(); hideLoading(); toast("엑셀 받았어요");
}
// 거래처(부산)에 몇 개 남았나 — 입고 고치기·입고 등록 창에서 바로 보이게
// skip: 고치는 중인 입고 id (자기 몫은 빼고 계산) · add: 아직 등록 안 한 쌓인 수량 · qty: 지금 적는 수량
function _bsLeftHtml(item, from, qty, skip, add){
  item = String(item || "").trim(); if(!item) return "";
  var S = _bsS(), m = {}, g = function(f){ f = f || BS_NOFROM; return m[f] || (m[f] = { order: 0, inq: 0 }); };
  if(_bsN(((S.items || {})[item] || {}).order)) g("").order += _bsN(S.items[item].order);
  Object.keys(S.ord || {}).forEach(function(i){ var o = S.ord[i]; if(o.item === item) g(o.from).order += _bsN(o.qty); });
  Object.keys(S.inb || {}).forEach(function(i){ var x = S.inb[i]; if(x.item === item && i !== skip) g(x.from).inq += _bsN(x.qty); });
  from = String(from || "").trim(); qty = _bsN(qty); add = _bsN(add);
  var ks = Object.keys(m).filter(function(f){ return m[f].order || m[f].inq; }); if(!ks.length) return '<div style="margin-top:8px;padding:8px 10px;border-radius:8px;background:#fef3c7;color:#92400e;font-size:13px">📦 ' + esc(item) + ' — 발주 기록이 없어요</div>';
  var h = '<div style="margin-top:8px;padding:8px 10px;border-radius:8px;border:2px solid #0e7490;background:#ecfeff;font-size:13.5px;line-height:1.7"><b>📦 ' + esc(_bsLbl(item)) + ' 거래처에 남은 것</b>';
  ks.sort(function(a, b){ return (b === from) - (a === from) || a.localeCompare(b); }).forEach(function(f){ var r = m[f], me = !from || f === from || (f === BS_NOFROM && !from), left = r.order - r.inq - (me ? add : 0), after = left - (me ? qty : 0);
    h += '<div style="' + (from && f !== from ? "opacity:.55" : "") + '"><b>' + esc(f) + '</b> 발주 ' + _bsW(r.order) + ' · 들어옴 ' + _bsW(r.inq) + (me && add ? ' · 위에 쌓은 것 ' + _bsW(add) : '') + ' → <b style="font-size:15px;color:' + (left < 0 ? "#dc2626" : "#0e7490") + '">남은 ' + _bsW(left) + '개</b>' +
      (me && qty ? ' · 이번 ' + _bsW(qty) + '개 넣으면 <b style="color:' + (after < 0 ? "#dc2626" : "#166534") + '">' + (after < 0 ? _bsW(-after) + '개 더 들어옴 ⚠' : _bsW(after) + '개 남음') + '</b>' : '') + '</div>'; });
  return h + '</div>';
}
function bsInEdit(id){
  if(!id) return bsInBatch();   // 새 입고는 '그 날짜에 품목 추가' 창
  var x = id ? _bsS().inb[id] : { dt: _bsToday(), item: BS.item || "", qty: "", note: "" }, items = _bsSummary().map(function(r){ return r.k; });
  var h = '<h3 style="margin:0 0 10px">🚚 ' + (id ? "입고 고치기" : "입고 등록") + '<button class="btn" style="background:#475569;float:right" onclick="closePopup()">닫기</button></h3><div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">';
  h += '<label style="font-size:13px">날짜<input id="bi_dt" type="date" value="' + esc(x.dt) + '" oninput="_bsInSim(\'' + (id || "") + '\')" style="width:100%;padding:7px;border:1px solid #cbd5e1;border-radius:6px;box-sizing:border-box"></label>';
  h += '<label style="font-size:13px">품목<input id="bi_item" value="' + esc(x.item) + '" list="biItems" oninput="_bsInSim(\'' + (id || "") + '\')" style="width:100%;padding:7px;border:1px solid #cbd5e1;border-radius:6px;box-sizing:border-box"></label>';
  h += '<label style="font-size:13px">가문 입고 수량 (개)<input id="bi_qty" type="number" inputmode="numeric" value="' + esc(x.qty) + '" oninput="_bsInSim(\'' + (id || "") + '\')" style="width:100%;padding:7px;border:1px solid #cbd5e1;border-radius:6px;box-sizing:border-box"></label>';
  h += '<label style="font-size:13px">거래처<input id="bi_from" value="' + esc(x.from || "") + '" list="biFroms" placeholder="예: 대영물산" oninput="_bsInSim(\'' + (id || "") + '\')" style="width:100%;padding:7px;border:1px solid #cbd5e1;border-radius:6px;box-sizing:border-box"></label>';
  h += '<label style="font-size:13px">비고<input id="bi_note" value="' + esc(x.note || "") + '" style="width:100%;padding:7px;border:1px solid #cbd5e1;border-radius:6px;box-sizing:border-box"></label></div>' + _bsFromList("biFroms");
  h += '<datalist id="biItems">' + items.map(function(k){ return '<option value="' + esc(k) + '">' + esc(_bsLbl(k)) + '</option>'; }).join("") + '</datalist>';
  h += '<div id="biStock"></div><div class="mut" style="font-size:12px;margin-top:8px">거래처 남은 재고 = 그 품목 총 발주 − 지금까지 입고 (품목별 현황에서 발주 수량을 넣어 두세요)</div>';
  h += '<div style="display:flex;justify-content:space-between;margin-top:12px">' + (id ? _bsB("#dc2626", "🗑 삭제", "bsInDel('" + id + "')") : "<span></span>") + '<span style="display:inline-flex;gap:6px">' + _bsB("#475569", "닫기", "closePopup()", "padding:9px 18px;font-size:14px") + _bsB("#16a34a", "💾 저장", "bsInSave('" + (id || "") + "')", "padding:9px 24px") + '</span>' + '</div>';
  openPopup(h, 520); _bsInSim(id || "");
}
function _bsInSim(id){ var g = function(k){ var e = document.getElementById("bi_" + k); return e ? e.value.trim() : ""; }, el = document.getElementById("biStock"); if(el) el.innerHTML = _bsLeftHtml(g("item"), g("from"), g("qty"), id) + _bsSimHtml({ t: "in", id: id, dt: g("dt"), item: g("item"), qty: _bsN(g("qty")) }); }
function bsInSave(id){
  var g = function(k){ return document.getElementById("bi_" + k).value.trim(); }, v = Object.assign({}, id ? (_bsS().inb || {})[id] : {}, { dt: g("dt"), item: g("item"), qty: _bsN(g("qty")), from: g("from"), note: g("note") });
  if(!v.dt || !v.item || !v.qty) return toast("날짜·품목·수량을 넣어 주세요", true);
  if(!v.from) v.from = _bsOneFrom(v.item);
  var avm = _bsAvBad(v.item, v.dt); if(avm && !confirm(v.item + " — " + avm + "\n그래도 저장할까요?")) return;
  var ref = id ? _bsRef("inb/" + id) : _bsRef("inb").push(), key = id || ref.key, S = BS.ALL[BS.cur], newItem = !(S.items || {})[v.item];
  var up = {}; up["inb/" + key] = v; if(newItem) up["items/" + v.item] = { nm: "", kg: 8.8, order: 0, real: "" };
  _bsRef().update(up).then(function(){ S.inb = S.inb || {}; S.inb[key] = v; if(newItem){ S.items = S.items || {}; S.items[v.item] = up["items/" + v.item]; } closePopup(); toast("입고 저장했어요" + (newItem ? " (새 품목 " + v.item + " 추가됨 — 발주 수량을 넣어 주세요)" : "")); draw(); })
    .catch(function(e){ toast("저장 실패: " + e.message, true); });
}
// 🚚 입고 등록 (여러 품목) — 날짜·거래처 한 번 → 품목·수량 한 줄씩 [추가] → 아래 쌓임 → 한 번에 등록
function bsInBatch(){ BS.ib = { dt: BS.ibDt || _bsToday(), from: BS.ibFrom || "", rows: [] }; _bsIbDraw(); }
function _bsIbDraw(keep){
  var B = BS.ib, items = _bsSummary(), by = {}; items.forEach(function(r){ by[r.k] = r; });
  var inS = 'padding:9px;font-size:15px;border:2px solid #93c5fd;border-radius:7px;box-sizing:border-box;width:100%';
  var h = '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px"><h3 style="margin:0">🚚 원료 입고 등록</h3><span style="display:flex;gap:8px;flex-wrap:wrap"><label style="font-size:14px;font-weight:800">날짜 <input id="ib_dt" type="date" value="' + esc(B.dt) + '" onchange="_bsIbAll(this.value)" style="padding:7px;font-size:15px;border:2px solid #0e7490;border-radius:7px"></label><label style="font-size:14px;font-weight:800">거래처 <input id="ib_from" value="' + esc(B.from) + '" list="biFroms" placeholder="예: 대영물산" oninput="BS.ib.from=this.value;_bsIbHint()" style="width:150px;padding:7px;font-size:15px;border:2px solid #0e7490;border-radius:7px"></label></span></div>' + _bsFromList("biFroms");
  h += '<datalist id="biItems">' + items.map(function(r){ return '<option value="' + esc(r.k) + '">' + esc(_bsLbl(r.k)) + (r.order ? ' · 거래처 남은 ' + _bsW(r.order - r.inq) : '') + '</option>'; }).join("") + '</datalist>';
  h += '<table style="width:100%;border-collapse:collapse;table-layout:fixed"><colgroup><col style="width:140px"><col><col style="width:120px"><col style="width:28%"><col style="width:86px"></colgroup><tr style="background:#ecfeff;font-size:12.5px"><th style="padding:6px;text-align:left">들어오는 날</th><th style="padding:6px;text-align:left">품목</th><th style="padding:6px;text-align:right">입고 수량 (개)</th><th style="padding:6px;text-align:left">비고</th><th></th></tr>';
  h += '<tr onkeydown="if(event.key===\'Enter\'){event.preventDefault();bsIbAdd()}"><td style="padding:4px 2px"><input id="ib_rdt" type="date" value="' + esc(B.dt) + '" style="' + inS + ';padding:8px 3px;font-size:13.5px"></td><td style="padding:4px 2px"><input id="ib_item" list="biItems" autocomplete="off" placeholder="품목 (예: 30미)" oninput="_bsIbHint()" style="' + inS + '"></td><td style="padding:4px 2px"><input id="ib_qty" type="number" inputmode="numeric" placeholder="수량" oninput="_bsIbHint()" style="' + inS + ';text-align:right"></td><td style="padding:4px 2px"><input id="ib_note" placeholder="비고" style="' + inS + '"></td><td style="padding:4px 2px">' + _bsB("#0e7490", "＋ 추가", "bsIbAdd()", "width:100%;padding:10px 4px;font-weight:800") + '</td></tr></table>';
  h += '<div id="ib_hint" style="font-size:12.5px;min-height:18px;margin:4px 2px;color:#475569"></div><div class="mut" style="font-size:12px;margin-bottom:6px">⌨ 품목·수량 적고 <b>Enter</b> (또는 ＋ 추가) → 아래에 쌓여요 · 쌓인 줄을 누르면 다시 위로 올려서 고쳐요 · 다 적으면 <b>등록</b></div>';
  var tq = 0;
  h += '<div style="max-height:44vh;overflow:auto;border:1px solid #e2e8f0;border-radius:8px"><table style="width:100%;border-collapse:collapse;table-layout:fixed;font-size:14px"><colgroup><col style="width:140px"><col><col style="width:120px"><col style="width:28%"><col style="width:86px"></colgroup><thead><tr style="background:#f1f5f9;position:sticky;top:0"><th style="padding:6px;text-align:left;font-size:12.5px">들어오는 날</th><th style="padding:6px;text-align:left;font-size:12.5px">품목</th><th style="padding:6px;text-align:right;font-size:12.5px">입고 수량</th><th style="padding:6px;text-align:left;font-size:12.5px">비고</th><th style="font-size:12px;color:#64748b">빼기</th></tr></thead><tbody>';
  if(!B.rows.length) h += '<tr><td colspan="5" style="padding:22px;text-align:center;color:#94a3b8">아직 추가한 품목이 없어요</td></tr>';
  B.rows.forEach(function(x, i){ tq += x.qty; var r = by[x.item];
    h += '<tr style="cursor:pointer;' + (i % 2 ? "background:#f8fafc" : "") + '" onclick="bsIbBack(' + i + ')" title="누르면 위로 올려서 고쳐요"><td style="padding:8px 6px;border-bottom:1px solid #f1f5f9;font-size:13px;' + (x.dt && x.dt !== B.dt ? 'color:#6d28d9;font-weight:800' : 'color:#475569') + '">' + _bsMS(x.dt || B.dt) + '</td><td style="padding:8px 6px;border-bottom:1px solid #f1f5f9;font-weight:800">' + esc(_bsLbl(x.item)) + (r ? '' : ' <span style="background:#fef3c7;color:#92400e;border-radius:6px;font-size:11px;padding:0 5px">새 품목</span>') + '</td><td style="padding:8px 6px;border-bottom:1px solid #f1f5f9;text-align:right;font-weight:800">' + _bsW(x.qty) + '</td><td style="padding:8px 6px;border-bottom:1px solid #f1f5f9;color:#475569;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(x.note || "") + '</td><td style="text-align:center;border-bottom:1px solid #f1f5f9"><button class="btn" style="background:#fff;color:#dc2626;border:1px solid #fecaca;padding:2px 8px" onclick="event.stopPropagation();BS.ib.rows.splice(' + i + ',1);_bsIbDraw()">✕</button></td></tr>'; });
  h += '</tbody></table></div>';
  h += '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-top:12px"><div style="font-size:14px"><b>' + B.rows.length + '품목</b> · 합계 <b>' + _bsW(tq) + '개</b></div><div style="display:flex;gap:6px">' + _bsB("#475569", "닫기", "bsIbClose()") + (B.rows.length ? _bsB("#16a34a", "💾 " + B.rows.length + "품목 등록", "bsIbSave()", "padding:10px 24px;font-size:15px;font-weight:800") : '') + '</div></div>';
  openPopup(h, 760);
  if(keep){ ["rdt", "item", "qty", "note"].forEach(function(k){ var e = document.getElementById("ib_" + k); if(e && keep[k] != null) e.value = keep[k]; }); _bsIbHint(); }
  setTimeout(function(){ var e = document.getElementById("ib_item"); if(e) e.focus(); }, 30);
}
function _bsIbHint(){ var e = document.getElementById("ib_item"), el = document.getElementById("ib_hint"); if(!e || !el) return; var k = e.value.trim(), r = _bsSummary().filter(function(x){ return x.k === k; })[0];
  var fe = document.getElementById("ib_from"), qe = document.getElementById("ib_qty"), fr = fe ? fe.value.trim() : (BS.ib && BS.ib.from) || "", add = ((BS.ib && BS.ib.rows) || []).reduce(function(a, x){ return a + (x.item === k ? x.qty : 0); }, 0);
  el.innerHTML = (k && r ? _bsLeftHtml(k, fr, qe ? qe.value : 0, null, add) : "") + !k ? "" : r ? '💡 <b>' + esc(_bsLbl(k)) + '</b> · 총 발주 ' + _bsW(r.order) + ' · 지금까지 입고 ' + _bsW(r.inq) + ' · <b>거래처 남은 ' + _bsW(r.order - r.inq) + '</b> · 냉장고 재고 ' + _bsW(r.fridge) + (_bsAvTxt(k) ? ' · <b style="color:' + (_bsAvBad(k, BS.ib && BS.ib.dt) ? "#dc2626" : "#7c3aed") + '">📅 ' + _bsAvTxt(k) + (_bsAvBad(k, BS.ib && BS.ib.dt) ? " — 이 날짜엔 " + _bsAvBad(k, BS.ib.dt) : "") + '</b>' : '') : '<span style="color:#92400e">목록에 없는 품목이에요 — 등록하면 새 품목으로 추가돼요 (상자 8.8kg)</span>'; }
function bsIbAdd(){
  var g = function(k){ var e = document.getElementById("ib_" + k); return e ? e.value.trim() : ""; }, it = g("item"), q = _bsN(g("qty"));
  if(!it || !q) return toast("품목과 수량을 넣어 주세요", true);
  if(/[.#$\[\]\/]/.test(it)) return toast("품목 이름에 . # $ [ ] / 는 못 써요", true);
  var d = document.getElementById("ib_dt"), f = document.getElementById("ib_from"); if(d) BS.ib.dt = d.value; if(f) BS.ib.from = f.value.trim();
  var avm = _bsAvBad(it, g("rdt") || BS.ib.dt); if(avm && !confirm(it + " — " + avm + "\n그래도 넣을까요?")) return;
  var rd = g("rdt") || BS.ib.dt; BS.ib.rows.push({ dt: rd, item: it, qty: q, note: g("note") }); _bsIbDraw({ rdt: rd });
}
function bsIbBack(i){ var x = BS.ib.rows.splice(i, 1)[0]; x.rdt = x.dt; _bsIbDraw(x); }
function _bsIbAll(v){ var B = BS.ib, old = B.dt; B.dt = v; B.rows.forEach(function(x){ if(!x.dt || x.dt === old) x.dt = v; }); var e = document.getElementById("ib_rdt"), keep = {}; ["rdt", "item", "qty", "note"].forEach(function(k){ var el = document.getElementById("ib_" + k); if(el) keep[k] = el.value; }); if(!keep.rdt || keep.rdt === old) keep.rdt = v; _bsIbDraw(keep); }
function bsIbClose(){ if(BS.ib && BS.ib.rows.length && !confirm("추가한 " + BS.ib.rows.length + "품목을 등록하지 않고 닫을까요?")) return; BS.ib = null; closePopup(); }
function bsIbSave(){
  var B = BS.ib; if(!B || !B.rows.length) return; var d = document.getElementById("ib_dt"), f = document.getElementById("ib_from"); if(d) B.dt = d.value; if(f) B.from = f.value.trim();
  if(!B.dt) return toast("날짜를 넣어 주세요", true);
  var S = BS.ALL[BS.cur], up = {}, newIt = [], saved = [];
  var slip = ""; B.rows.forEach(function(x){ var key = _bsRef("inb").push().key, v = { dt: x.dt || B.dt, item: x.item, qty: x.qty, from: B.from || _bsOneFrom(x.item), note: x.note || "", slip: slip || (slip = key) }; up["inb/" + key] = v; saved.push([key, v]);
    if(!(S.items || {})[x.item] && !up["items/" + x.item]){ up["items/" + x.item] = { nm: "", kg: 8.8, order: 0, real: "" }; newIt.push(x.item); } });
  _bsRef().update(up).then(function(){ S.inb = S.inb || {}; saved.forEach(function(p){ S.inb[p[0]] = p[1]; }); newIt.forEach(function(k){ S.items = S.items || {}; S.items[k] = up["items/" + k]; });
    BS.ibDt = B.dt; BS.ibFrom = B.from; BS.ib = null; closePopup(); toast("입고 " + saved.length + "품목 등록했어요" + (newIt.length ? " (새 품목 " + newIt.join(", ") + " — 발주 수량을 넣어 주세요)" : "")); draw(); })
    .catch(function(e){ toast("저장 실패: " + e.message, true); });
}
// 📤 판매 — 작업 안 하고 원료째 다른 곳에 줌 (냉장고에서 빠짐)
function bsSaleEdit(id){
  var x = id ? _bsS().sale[id] : { dt: _bsToday(), item: BS.item || "", qty: "", to: "", note: "" }, items = _bsSummary().map(function(r){ return r.k; });
  var tos = {}; Object.keys(_bsS().sale || {}).forEach(function(i){ if(_bsS().sale[i].to) tos[_bsS().sale[i].to] = 1; });
  var I = 'width:100%;padding:7px;border:1px solid #cbd5e1;border-radius:6px;box-sizing:border-box';
  var h = '<h3 style="margin:0 0 6px">📤 ' + (id ? "판매 고치기" : "판매 등록") + '<button class="btn" style="background:#475569;float:right" onclick="closePopup()">닫기</button></h3><div class="mut" style="font-size:12px;margin-bottom:10px">작업(건조)에 안 들어가고 원료째 나가는 것 — 냉장고 재고에서 빠져요</div><div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">';
  h += '<label style="font-size:13px">나가는 날<input id="bsl_dt" oninput="_bsSaleSim(\'' + (id || "") + '\')" type="date" value="' + esc(x.dt) + '" style="' + I + '"></label>';
  h += '<label style="font-size:13px">누구에게 (업체)<input id="bsl_to" value="' + esc(x.to || "") + '" list="bslTos" placeholder="예: 장수굴비" style="' + I + '"></label>';
  h += '<label style="font-size:13px">품목<input id="bsl_item" oninput="_bsSaleSim(\'' + (id || "") + '\')" value="' + esc(x.item) + '" list="bslItems" style="' + I + '"></label>';
  h += '<label style="font-size:13px">수량 (개)<input id="bsl_qty" oninput="_bsSaleSim(\'' + (id || "") + '\')" type="number" value="' + esc(x.qty) + '" style="' + I + '"></label>';
  h += '<label style="font-size:13px;grid-column:1/3">비고<input id="bsl_note" value="' + esc(x.note || "") + '" style="' + I + '"></label></div>';
  h += '<div id="bslStock"></div>';
  h += '<datalist id="bslItems">' + items.map(function(k){ return '<option value="' + esc(k) + '">' + esc(_bsLbl(k)) + '</option>'; }).join("") + '</datalist><datalist id="bslTos">' + Object.keys(tos).map(function(t){ return '<option value="' + esc(t) + '">'; }).join("") + '</datalist>';
  h += '<div style="display:flex;justify-content:space-between;margin-top:12px">' + (id ? _bsB("#dc2626", "🗑 지우기", "bsSaleDel('" + id + "')") : "<span></span>") + '<span style="display:inline-flex;gap:6px">' + _bsB("#475569", "닫기", "closePopup()", "padding:9px 18px;font-size:14px") + _bsB("#16a34a", "💾 저장", "bsSaleSave('" + (id || "") + "')", "padding:9px 24px") + '</span>' + '</div>';
  openPopup(h, 520); _bsSaleSim(id || "");
}
function _bsSaleSim(id){ var g = function(k){ var e = document.getElementById("bsl_" + k); return e ? e.value.trim() : ""; }, el = document.getElementById("bslStock"); if(el) el.innerHTML = _bsSimHtml({ t: "sale", id: id, dt: g("dt"), item: g("item"), qty: _bsN(g("qty")) }); }
function bsSaleSave(id){
  var g = function(k){ return document.getElementById("bsl_" + k).value.trim(); }, v = { dt: g("dt"), item: g("item"), qty: _bsN(g("qty")), to: g("to"), note: g("note") };
  if(!v.dt || !v.item || !v.qty) return toast("날짜·품목·수량을 넣어 주세요", true);
  if(!(_bsS().items || {})[v.item]) return toast(v.item + " 은(는) 품목 목록에 없어요", true);
  var ref = id ? _bsRef("sale/" + id) : _bsRef("sale").push(), key = id || ref.key, S = BS.ALL[BS.cur];
  ref.set(v).then(function(){ S.sale = S.sale || {}; S.sale[key] = v; closePopup(); toast("📤 판매 저장했어요"); draw(); }).catch(function(e){ toast("저장 실패: " + e.message, true); });
}
function bsSaleDel(id){ var x = _bsS().sale[id]; if(!confirm(x.dt + " " + x.item + " " + _bsW(x.qty) + "개 판매를 지울까요?")) return; _bsRef("sale/" + id).remove().then(function(){ delete BS.ALL[BS.cur].sale[id]; closePopup(); toast("지웠어요"); draw(); }); }
// 🚚 같은 날짜 입고 한꺼번에 고치기 — 그 날 들어오는 줄을 한 창에: 품목·수량·거래처·비고 고치기 · 줄 추가·빼기 · 합계(한 차 목표와 비교)
// 전표 = 한 번에 등록한 묶음. 예전 기록은 id 모양으로 짐작 (t1_0 → t1 · 푸시 id 앞 8자 = 같은 순간)
function _bsSlip(id, x){ x = x || {}; return x.slip || (/^t\d+_/.test(id) ? id.split("_")[0] : id.charAt(0) === "-" ? id.slice(0, 8) : id); }
function bsInDay(dt, slip){
  var S = _bsS(), others = 0, seen = {};
  Object.keys(S.inb || {}).forEach(function(i){ var x = S.inb[i], k = _bsSlip(i, x); if(x.dt === dt && slip && k !== slip && !seen[k]){ seen[k] = 1; others++; } });
  var rows = Object.keys(S.inb || {}).filter(function(i){ return slip ? _bsSlip(i, S.inb[i]) === slip : S.inb[i].dt === dt; }).map(function(i){ var x = S.inb[i]; return { id: i, dt: x.dt || dt, item: x.item || "", qty: _bsN(x.qty), from: x.from || "", note: x.note || "", del: false }; });
  rows.sort(function(a, b){ return a.from.localeCompare(b.from) || _bsMi(a.item) - _bsMi(b.item); });
  BS.id = { dt0: dt, dt: dt, slip: slip || "", others: others, rows: rows, tgt: BS.idTgt || 2250 }; _bsIdDraw();
}
function _bsIdDraw(){
  var B = BS.id, items = _bsSummary();
  var inS = 'padding:7px;font-size:14px;border:1px solid #93c5fd;border-radius:6px;box-sizing:border-box;width:100%';
  var h = '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px"><h3 style="margin:0">🚚 ' + _bsMS(B.dt0) + ' 입고 전표 고치기' + (B.others ? ' <span style="font-size:12px;font-weight:600;color:#7c3aed">· 같은 날 다른 전표 ' + B.others + '개 <a href="javascript:void 0" onclick="bsInDay(BS.id.dt0)">모두 보기</a></span>' : '') + '</h3><span style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><label style="font-size:13.5px;font-weight:800">모두 이 날로 <input id="id_dt" type="date" value="' + esc(B.dt) + '" onchange="_bsIdAll(this.value)" style="padding:6px;font-size:14px;border:2px solid #0e7490;border-radius:7px"></label>' + _bsB("#475569", "닫기", "bsIdClose()") + '</span></div>';
  h += '<datalist id="idItems">' + items.map(function(r){ return '<option value="' + esc(r.k) + '">' + esc(_bsLbl(r.k)) + '</option>'; }).join("") + '</datalist>' + _bsFromList("idFroms");
  h += '<div style="max-height:52vh;overflow:auto;border:1px solid #e2e8f0;border-radius:8px"><table style="width:100%;border-collapse:collapse;table-layout:fixed;font-size:13.5px"><colgroup><col style="width:132px"><col style="width:18%"><col style="width:12%"><col style="width:17%"><col><col style="width:62px"></colgroup><thead><tr style="background:#ecfeff;position:sticky;top:0;z-index:1"><th style="padding:6px;text-align:left">들어오는 날</th><th style="padding:6px;text-align:left">품목</th><th style="padding:6px;text-align:right">수량 (개)</th><th style="padding:6px;text-align:left">거래처</th><th style="padding:6px;text-align:left">비고 · 거래처에 남은 것</th><th style="padding:6px">빼기</th></tr></thead><tbody>';
  B.rows.forEach(function(r, i){
    var off = r.del ? 'opacity:.4;text-decoration:line-through;' : '';
    h += '<tr style="' + off + (r.id ? '' : 'background:#f0fdf4;') + '"><td style="padding:3px 2px;border-bottom:1px solid #f1f5f9"><input type="date" value="' + esc(r.dt) + '" onchange="_bsIdSet(' + i + ',\'dt\',this.value)" style="' + inS + ';padding:6px 3px;font-size:13px' + (r.dt !== B.dt0 ? ';border:2px solid #7c3aed;color:#6d28d9;font-weight:800' : '') + '"' + (r.del ? ' disabled' : '') + '></td><td style="padding:3px 2px;border-bottom:1px solid #f1f5f9"><input value="' + esc(r.item) + '" list="idItems" autocomplete="off" placeholder="품목" oninput="_bsIdSet(' + i + ',\'item\',this.value)" style="' + inS + ';font-weight:800"' + (r.del ? ' disabled' : '') + '>' + (r.id ? '' : '<div style="font-size:10.5px;color:#16a34a;font-weight:700">새 줄</div>') + '</td>';
    h += '<td style="padding:3px 2px;border-bottom:1px solid #f1f5f9"><input type="number" inputmode="numeric" value="' + (r.qty || "") + '" placeholder="수량" oninput="_bsIdSet(' + i + ',\'qty\',this.value)" style="' + inS + ';text-align:right;font-weight:800"' + (r.del ? ' disabled' : '') + '></td>';
    h += '<td style="padding:3px 2px;border-bottom:1px solid #f1f5f9"><input value="' + esc(r.from) + '" list="idFroms" placeholder="거래처" oninput="_bsIdSet(' + i + ',\'from\',this.value)" style="' + inS + '"' + (r.del ? ' disabled' : '') + '></td>';
    h += '<td style="padding:3px 2px;border-bottom:1px solid #f1f5f9"><input value="' + esc(r.note) + '" placeholder="비고" oninput="_bsIdSet(' + i + ',\'note\',this.value)" style="' + inS + '"' + (r.del ? ' disabled' : '') + '><div id="idL' + i + '" style="font-size:11.5px;line-height:1.3;margin-top:1px"></div></td>';
    h += '<td style="padding:3px 2px;border-bottom:1px solid #f1f5f9;text-align:center">' + (r.del ? _bsB("#0e7490", "되살림", "BS.id.rows[" + i + "].del=false;_bsIdDraw()", "padding:4px 6px;font-size:11.5px") : _bsB("#dc2626", "✕", "_bsIdDel(" + i + ")", "padding:4px 10px")) + '</td></tr>';
  });
  if(!B.rows.length) h += '<tr><td colspan="6" style="padding:20px;text-align:center;color:#94a3b8">줄이 없어요 — 아래 ＋ 줄 추가</td></tr>';
  h += '</tbody></table></div>';
  h += '<div style="display:flex;gap:6px;margin-top:6px">' + _bsB("#0e7490", "＋ 줄 추가", "_bsIdAdd()", "padding:8px 14px;font-weight:800") + '</div>';
  h += '<div id="idTot" style="margin-top:8px"></div>';
  h += '<div style="display:flex;justify-content:flex-end;gap:6px;margin-top:10px">' + _bsB("#475569", "닫기", "bsIdClose()", "padding:9px 18px;font-size:14px") + _bsB("#16a34a", "💾 한꺼번에 저장", "bsIdSave()", "padding:9px 24px;font-size:14px;font-weight:800") + '</div>';
  openPopup(h, 860); _bsIdCalc();
}
function _bsIdSet(i, k, v){ var r = BS.id.rows[i]; r[k] = k === "qty" ? _bsN(v) : String(v); r.dirty = true; if(k === "dt") return _bsIdDraw(); _bsIdCalc(); }
function _bsIdAll(v){ if(!v) return; BS.id.dt = v; BS.id.rows.forEach(function(r){ if(!r.del){ r.dt = v; r.dirty = true; } }); _bsIdDraw(); }
function _bsIdDel(i){ var r = BS.id.rows[i]; if(!r.id){ BS.id.rows.splice(i, 1); } else r.del = true; _bsIdDraw(); }
function _bsIdAdd(){ var L = BS.id.rows, last = L[L.length - 1]; L.push({ id: "", dt: last ? last.dt : BS.id.dt, item: "", qty: 0, from: last ? last.from : (BS.ibFrom || ""), note: "", del: false }); _bsIdDraw();
  setTimeout(function(){ var t = document.querySelectorAll("#popBody tbody tr"), r = t[t.length - 1]; if(r){ var e = r.querySelector("input"); if(e) e.focus(); } }, 30); }
function bsIdClose(){ var B = BS.id; if(B && (B.rows.some(function(r){ return r.dirty || r.del || !r.id; })) && !confirm("고친 것을 저장하지 않고 닫을까요?")) return; BS.id = null; closePopup(); }
// 합계 · 줄마다 거래처 남은 것 (이 창 줄들은 화면에 적힌 대로 계산)
function _bsIdCalc(){
  var B = BS.id, S = _bsS(), mine = {}, live = B.rows.filter(function(r){ return !r.del; });
  B.rows.forEach(function(r){ if(r.id) mine[r.id] = 1; });
  var key = function(f, k){ return (f || BS_NOFROM) + "\u0001" + k; }, ord = {}, inq = {}, here = {};
  Object.keys(S.items || {}).forEach(function(k){ if(_bsN(S.items[k].order)) ord[key("", k)] = (ord[key("", k)] || 0) + _bsN(S.items[k].order); });
  Object.keys(S.ord || {}).forEach(function(i){ var o = S.ord[i]; ord[key(o.from, o.item)] = (ord[key(o.from, o.item)] || 0) + _bsN(o.qty); });
  Object.keys(S.inb || {}).forEach(function(i){ if(mine[i]) return; var x = S.inb[i]; inq[key(x.from, x.item)] = (inq[key(x.from, x.item)] || 0) + _bsN(x.qty); });
  live.forEach(function(r){ var k = key(r.from.trim(), r.item.trim()); here[k] = (here[k] || 0) + r.qty; });
  B.rows.forEach(function(r, i){ var el = document.getElementById("idL" + i); if(!el) return; if(r.del || !r.item.trim()){ el.innerHTML = ""; return; }
    var k = key(r.from.trim(), r.item.trim()), o = ord[k] || 0, before = o - (inq[k] || 0), after = before - (here[k] || 0);
    el.innerHTML = !o ? '<span style="color:#92400e">' + esc(r.from.trim() || BS_NOFROM) + ' 발주 기록 없음</span>' : '<span style="color:#475569">' + esc(r.from.trim() || BS_NOFROM) + ' 발주 ' + _bsW(o) + ' · 다른 날 들어옴 ' + _bsW(inq[k] || 0) + ' → 이 날 것까지 넣으면 </span><b style="color:' + (after < 0 ? "#dc2626" : "#166534") + '">' + (after < 0 ? _bsW(-after) + '개 더 들어옴 ⚠' : '남은 ' + _bsW(after) + '개') + '</b>'; });
  var tot = live.reduce(function(a, r){ return a + r.qty; }, 0), byD = {}; live.forEach(function(r){ byD[r.dt] = (byD[r.dt] || 0) + r.qty; }); var by = {}; live.forEach(function(r){ if(r.item.trim()) by[r.item.trim()] = (by[r.item.trim()] || 0) + r.qty; });
  var tgt = _bsN(B.tgt), df = tgt ? tot - tgt : 0;
  var el = document.getElementById("idTot"); if(!el) return;
  el.innerHTML = '<div style="border:2px solid ' + (!tgt ? "#0e7490" : df === 0 ? "#16a34a" : "#dc2626") + ';background:' + (!tgt ? "#ecfeff" : df === 0 ? "#f0fdf4" : "#fef2f2") + ';border-radius:10px;padding:8px 12px;display:flex;gap:12px;align-items:center;flex-wrap:wrap">' +
    '<span style="font-size:15px">합계 <b style="font-size:22px">' + _bsW(tot) + '</b>개 <span class="mut" style="font-size:12px">(' + live.length + '줄)</span></span>' +
    '<label style="font-size:13px">한 차 목표 <input type="number" value="' + (tgt || "") + '" oninput="BS.id.tgt=BS.idTgt=_bsN(this.value);_bsIdCalc()" style="width:80px;padding:5px;border:1px solid #cbd5e1;border-radius:6px;text-align:right"> 개</label>' +
    (tgt ? '<b style="font-size:16px;color:' + (df === 0 ? "#166534" : "#dc2626") + '">' + (df === 0 ? '✅ 딱 맞아요' : df < 0 ? _bsW(-df) + '개 더 넣어야 해요' : _bsW(df) + '개 넘어요') + '</b>' : '') +
    (Object.keys(byD).length > 1 ? '<div style="width:100%;font-size:12.5px;color:#6d28d9;font-weight:700">날짜별: ' + Object.keys(byD).sort().map(function(d){ return _bsMS(d) + ' ' + _bsW(byD[d]); }).join(" · ") + '</div>' : '') + '<div style="width:100%;font-size:12px;color:#475569">' + Object.keys(by).sort(function(a, b){ return _bsMi(a) - _bsMi(b); }).map(function(k){ return esc(_bsBase(k)) + ' <b>' + _bsW(by[k]) + '</b>'; }).join(" · ") + '</div></div>';
}
function bsIdSave(){
  var B = BS.id; if(!B) return;
  if(B.rows.some(function(r){ return !r.del && !r.dt; })) return toast("들어오는 날이 빈 줄이 있어요", true);
  var bad = B.rows.filter(function(r){ return !r.del && (!r.item.trim() || !r.qty); }); if(bad.length) return toast("품목·수량이 빈 줄이 " + bad.length + "개 있어요 (안 쓸 줄은 ✕)", true);
  if(B.rows.some(function(r){ return !r.del && /[.#$\[\]\/]/.test(r.item); })) return toast("품목 이름에 . # $ [ ] / 는 못 써요", true);
  var dels = B.rows.filter(function(r){ return r.del && r.id; }); if(dels.length && !confirm(dels.length + "줄을 지워요. 저장할까요?")) return;
  var S = BS.ALL[BS.cur], up = {}, newIt = [], saved = [];
  B.rows.forEach(function(r){
    if(r.del){ if(r.id) up["inb/" + r.id] = null; return; }
    var key = r.id || _bsRef("inb").push().key, it = r.item.trim(), v = Object.assign({}, r.id ? S.inb[r.id] : {}, { dt: r.dt, item: it, qty: r.qty, from: r.from.trim() || _bsOneFrom(it), note: r.note.trim() }); v.slip = B.slip || (r.id ? _bsSlip(r.id, S.inb[r.id]) : "") || B.newSlip || (B.newSlip = key);
    up["inb/" + key] = v; saved.push([key, v]);
    if(!(S.items || {})[it] && !up["items/" + it]){ up["items/" + it] = { nm: "", kg: 8.8, order: 0, real: "" }; newIt.push(it); }
  });
  _bsRef().update(up).then(function(){ S.inb = S.inb || {}; dels.forEach(function(r){ delete S.inb[r.id]; }); saved.forEach(function(p){ S.inb[p[0]] = p[1]; }); newIt.forEach(function(k){ S.items = S.items || {}; S.items[k] = up["items/" + k]; });
    BS.id = null; closePopup(); toast("입고 " + saved.length + "줄 저장" + (dels.length ? " · " + dels.length + "줄 지움" : "") + (newIt.length ? " (새 품목 " + newIt.join(", ") + ")" : "")); draw(); })
    .catch(function(e){ toast("저장 실패: " + e.message, true); });
}
function bsInDel(id){ if(!confirm("이 입고 기록을 지울까요?")) return; _bsRef("inb/" + id).remove().then(function(){ delete BS.ALL[BS.cur].inb[id]; closePopup(); toast("지웠어요"); draw(); }); }
function bsItemEdit(k){
  var it = k ? ((_bsS().items || {})[k] || {}) : { nm: "", kg: 8.8, order: "", real: "" };
  var F = function(lb, id, v, typ, ph){ return '<label style="font-size:13px">' + lb + '<input id="bt_' + id + '" type="' + (typ || "text") + '" value="' + esc(v == null ? "" : v) + '" placeholder="' + (ph || "") + '" style="width:100%;padding:7px;border:1px solid #cbd5e1;border-radius:6px;box-sizing:border-box"></label>'; };
  var h = '<h3 style="margin:0 0 10px">🐟 ' + (k ? esc(k) + " 품목" : "품목 추가") + '<button class="btn" style="background:#475569;float:right" onclick="closePopup()">닫기</button></h3><div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">';
  h += (k ? '<div style="font-size:13px">품목<div style="font-size:18px;font-weight:800">' + esc(_bsLbl(k)) + '</div></div>' : F("품목 (예: 27미, 24미가문)", "k", "", "text", "27미")) + F("품명", "nm", it.nm, "text", "마오가, 생마소오가...");
  h += F("상자 kg", "kg", it.kg, "number") + F("실재고 (센 숫자 · 비우면 안 씀)", "real", it.real, "number");
  h += F("📅 원료 들어올 수 있는 날 — 부터", "avF", it.avF || "", "date") + F("📅 ~ 까지 (비우면 끝 없음)", "avT", it.avT || "", "date") + '</div>';
  h += '<div class="mut" style="font-size:12px;margin-top:4px">이 기간 밖으로 입고·해동이 잡히면 🟣 로 알려 줘요 (비우면 언제든 가능)</div>';
  h += '<div class="mut" style="font-size:12px;margin-top:8px">발주 수량은 위 <b>📝 발주</b>에서 넣어요' + (_bsN(it.order) ? ' (엑셀에서 온 발주 ' + _bsW(it.order) + '개 포함)' : '') + '</div>';
  h += '<div style="display:flex;justify-content:space-between;margin-top:12px">' + (k ? _bsB("#dc2626", "🗑 품목 삭제", "bsItemDel('" + esc(k) + "')") : "<span></span>") + '<span style="display:inline-flex;gap:6px">' + _bsB("#475569", "닫기", "closePopup()", "padding:9px 18px;font-size:14px") + _bsB("#16a34a", "💾 저장", "bsItemSave('" + esc(k || "") + "')", "padding:9px 24px") + '</span>' + '</div>';
  openPopup(h, 500);
}
function bsItemSave(k){
  var g = function(id){ var e = document.getElementById("bt_" + id); return e ? e.value.trim() : ""; };
  var key = k || g("k"); if(!key) return toast("품목 이름을 넣어 주세요", true);
  if(/[.#$\[\]\/]/.test(key)) return toast("품목 이름에 . # $ [ ] / 는 못 써요", true);
  if(!k && (_bsS().items || {})[key]) return toast("이미 있는 품목이에요", true);
  var v = { nm: g("nm"), kg: _bsN(g("kg")), order: k ? _bsN(((_bsS().items || {})[k] || {}).order) : 0, real: g("real") === "" ? "" : _bsN(g("real")) };
  if(g("avF")) v.avF = g("avF");
  if(g("avT")) v.avT = g("avT");
  if(v.avF && v.avT && v.avT < v.avF) return toast("'까지'가 '부터'보다 빨라요", true);
  _bsRef("items/" + key).set(v).then(function(){ var S = BS.ALL[BS.cur]; S.items = S.items || {}; S.items[key] = v; closePopup(); toast("저장했어요"); _bsPubSync(); draw(); }).catch(function(e){ toast("저장 실패: " + e.message, true); });
}
function bsItemDel(k){
  var used = ["work", "inb", "ord", "sale"].some(function(n){ var o = _bsS()[n] || {}; return Object.keys(o).some(function(i){ return o[i].item === k; }); });
  if(used) return toast("이 품목으로 된 발주·입고·작업이 있어서 못 지워요", true);
  if(!confirm(k + " 품목을 지울까요?")) return;
  _bsRef("items/" + k).remove().then(function(){ delete BS.ALL[BS.cur].items[k]; closePopup(); draw(); });
}

// ════════ 🗺 건조장 자리 ════════
// 🎨 품목 색 (같은 품목은 어디서나 같은 색)
var BS_ICOL = ["#2563eb", "#16a34a", "#ea580c", "#9333ea", "#0891b2", "#ca8a04", "#db2777", "#4f46e5", "#65a30d", "#dc2626", "#0d9488", "#7c2d12", "#475569"];
function _bsIcol(item){ var ks = _bsSummary().map(function(r){ return r.k; }), i = ks.indexOf(item); if(i < 0){ var hsh = 0; String(item).split("").forEach(function(c){ hsh = (hsh * 31 + c.charCodeAt(0)) >>> 0; }); i = hsh; } return BS_ICOL[i % BS_ICOL.length]; }
// 배치도 칸 안 두름 막대 — 품목별 색으로 나눔 · 숫자 크게
function _bsZBar(o, cap){
  var p = cap ? o.doo / cap : 0, by = {}; o.list.forEach(function(r){ by[r.item] = (by[r.item] || 0) + r.doo; });
  var full = Math.max(cap, o.doo) || 1, seg = Object.keys(by).map(function(it){ return '<div title="' + esc(_bsLbl(it)) + ' ' + _bsW(by[it]) + '두름" style="width:' + (by[it] / full * 100) + '%;background:' + _bsIcol(it) + ';height:100%"></div>'; }).join("");
  var capMark = o.doo > cap && cap ? '<div style="position:absolute;left:' + (cap / full * 100) + '%;top:-2px;bottom:-2px;width:2px;background:#0f172a"></div>' : '';
  var h = '<div style="position:relative;height:12px;border-radius:4px;background:#e2e8f0;overflow:visible;margin:2px 2px 0"><div style="display:flex;height:100%;border-radius:4px;overflow:hidden">' + seg + '</div>' + capMark + '</div>';
  h += '<div style="font-size:15px;font-weight:900;line-height:1.1;color:' + (p > 1 + BS_SLIGHT ? "#dc2626" : p > 1 ? "#c2410c" : "#0f172a") + '">' + _bsW(o.doo) + '<span style="font-size:10.5px;font-weight:600;color:#64748b"> / ' + _bsW(cap) + ' · ' + (cap ? Math.round(p * 100) : 0) + '%</span></div>';
  if(o.list.length) h += '<div style="font-size:10px;line-height:1.25;color:#334155">' + Object.keys(by).map(function(it){ return '<span style="white-space:nowrap"><span style="display:inline-block;width:7px;height:7px;border-radius:2px;background:' + _bsIcol(it) + ';margin-right:2px"></span>' + esc(_bsBase(it)) + ' ' + _bsW(by[it]) + '</span>'; }).join(" ") + '</div>';
  return h;
}
// ③ 날짜별 두름 흐름 — 날마다 건조장 전체에 몇 두름 걸렸나 (품목 색으로 쌓음) · 막대 누르면 그 날 배치도
function _bsFlow(dt){
  var rows = _bsWork().filter(function(r){ return r.dry && r.walk; }); if(!rows.length) return "";
  var st = rows.reduce(function(a, r){ return r.dry < a ? r.dry : a; }, rows[0].dry), en = rows.reduce(function(a, r){ return r.walk > a ? r.walk : a; }, rows[0].walk);
  st = _bsAdd(st, -1); en = _bsAdd(en, 1);
  var N = _bsDiff(en, st) + 1, tot = _bsZones().reduce(function(a, z){ return a + _bsN(z.cap); }, 0), days = [], mx = tot, t = _bsToday();
  for(var i = 0; i < N; i++){ var d = _bsAdd(st, i), by = {}, sum = 0; rows.forEach(function(r){ if(r.dry <= d && d < r.walk){ by[r.item] = (by[r.item] || 0) + r.doo; sum += r.doo; } }); days.push({ d: d, by: by, sum: sum }); if(sum > mx) mx = sum; }
  var W = 26, CH = 170, X = 46, h = '<div class="card" style="margin-bottom:10px"><div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:6px;align-items:center"><b style="font-size:15px">📈 날짜별 두름 흐름 — 건조장 전체에 몇 두름 걸려 있나</b><span class="mut" style="font-size:12px">막대 = 그날 걸린 두름 (품목 색) · 빨간 점선 = 건조장 전체 최대 ' + _bsW(tot) + '두름 · 막대를 누르면 그 날 배치도</span></div>';
  h += '<div style="overflow-x:auto;margin-top:8px"><svg width="' + (X + N * W + 10) + '" height="' + (CH + 46) + '" style="display:block;font-family:inherit">';
  [0, 0.25, 0.5, 0.75, 1].forEach(function(f){ var v = Math.round(mx * f), y = 8 + CH - CH * f; h += '<line x1="' + X + '" x2="' + (X + N * W) + '" y1="' + y + '" y2="' + y + '" stroke="#e2e8f0"/><text x="' + (X - 4) + '" y="' + (y + 3) + '" font-size="10" text-anchor="end" fill="#64748b">' + _bsW(v) + '</text>'; });
  var yc = 8 + CH - CH * tot / mx; h += '<line x1="' + X + '" x2="' + (X + N * W) + '" y1="' + yc + '" y2="' + yc + '" stroke="#dc2626" stroke-width="1.5" stroke-dasharray="5 3"/>';
  days.forEach(function(o, i){ var x = X + i * W + 3, y = 8 + CH, wk = new Date(o.d + "T00:00:00").getDay();
    h += '<g style="cursor:pointer" onclick="bsZGo(\'' + o.d + '\')"><title>' + o.d + ' · ' + _bsW(o.sum) + '두름' + Object.keys(o.by).map(function(it){ return '\n' + _bsLbl(it) + ' ' + _bsW(o.by[it]); }).join("") + '</title><rect x="' + (x - 3) + '" y="0" width="' + W + '" height="' + (CH + 44) + '" fill="' + (o.d === dt ? "#0e749022" : "transparent") + '"/>';
    Object.keys(o.by).forEach(function(it){ var hh = CH * o.by[it] / mx; y -= hh; h += '<rect x="' + x + '" y="' + y + '" width="' + (W - 6) + '" height="' + hh + '" fill="' + _bsIcol(it) + '"/>'; });
    h += '<text x="' + (x + (W - 6) / 2) + '" y="' + (CH + 22) + '" font-size="10" text-anchor="middle" fill="' + (o.d === t ? "#dc2626" : wk === 0 ? "#dc2626" : wk === 6 ? "#2563eb" : "#475569") + '" font-weight="' + (o.d === dt || o.d === t ? 800 : 400) + '">' + (+o.d.slice(8)) + '</text>' + (+o.d.slice(8) === 1 || i === 0 ? '<text x="' + (x + (W - 6) / 2) + '" y="' + (CH + 36) + '" font-size="10" text-anchor="middle" fill="#0f172a" font-weight="800">' + (+o.d.slice(5, 7)) + '월</text>' : '') + '</g>'; });
  h += '</svg></div>';
  var its = {}; rows.forEach(function(r){ its[r.item] = 1; });
  h += '<div style="display:flex;gap:10px;flex-wrap:wrap;font-size:12px;margin-top:4px">' + Object.keys(its).map(function(it){ return '<span><span style="display:inline-block;width:10px;height:10px;border-radius:2px;background:' + _bsIcol(it) + ';margin-right:3px;vertical-align:-1px"></span>' + esc(_bsLbl(it)) + '</span>'; }).join("") + '</div></div>';
  return h;
}
// 배치도 바로 위 날짜 줄 — 그 날 가서 볼 수 있게: 날짜 크게 · ◀ ▶ · 그 날 널 것 / 걷을 것
function bsZGo(d){ BS.zdt = d === _bsToday() ? "" : d; draw(); setTimeout(function(){ var m = document.getElementById("bsZMap"); if(m) m.scrollIntoView({ block: "start" }); }, 30); }
function _bsZDay(dt){
  var t = _bsToday(), wk = new Date(dt + "T00:00:00").getDay(), df = _bsDiff(dt, t);
  var tag = df === 0 ? "오늘" : df === 1 ? "내일" : df === -1 ? "어제" : df > 0 ? df + "일 뒤" : (-df) + "일 전";
  var h = '<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;background:#ecfeff;border:2px solid #0e7490;border-radius:10px;padding:8px 10px;margin-bottom:8px">';
  h += _bsB("#475569", "◀ 하루 전", "bsZGo(_bsAdd('" + dt + "',-1))");
  h += '<span style="font-size:18px;font-weight:900;color:' + (wk === 0 ? "#dc2626" : wk === 6 ? "#2563eb" : "#0f172a") + '">📅 ' + (+dt.slice(0, 4)) + '년 ' + (+dt.slice(5, 7)) + '월 ' + (+dt.slice(8, 10)) + '일 (' + _bsWd(dt) + ')</span>';
  h += '<span style="background:' + (df === 0 ? "#dc2626" : "#0e7490") + ';color:#fff;border-radius:6px;font-size:12px;font-weight:800;padding:1px 7px">' + tag + '</span>';
  h += _bsB("#475569", "하루 뒤 ▶", "bsZGo(_bsAdd('" + dt + "',1))");
  h += '<input type="date" value="' + dt + '" onchange="if(this.value)bsZGo(this.value)" style="width:auto;padding:6px;border:1px solid #cbd5e1;border-radius:6px;font-size:14px">';
  if(df !== 0) h += _bsB("#dc2626", "오늘로", "bsZGo('" + t + "')");
  var rows = _bsWork().filter(function(r){ return r.dry && r.walk; });
  // 이 날 걸린 게 없으면 — 다음에 걸리는 날로 바로 가기
  if(!rows.some(function(r){ return r.dry <= dt && dt < r.walk; })){ var nx = rows.filter(function(r){ return r.dry > dt; }).sort(function(x, y){ return x.dry.localeCompare(y.dry); })[0];
    if(nx) h += _bsB("#16a34a", "▶▶ 다음 너는 날 " + _bsMS(nx.dry) + " 로", "bsZGo('" + nx.dry + "')"); }
  h += '</div>';
  var put = rows.filter(function(r){ return r.dry === dt; }), take = rows.filter(function(r){ return r.walk === dt; });
  var ln = function(r){ return '<b>' + esc(_bsLbl(r.item)) + '</b> ' + _bsW(r.doo) + '두름' + (r.parts.length ? ' <span class="mut">(' + r.parts.map(function(p){ return esc(p.loc); }).join(", ") + ')</span>' : ''); };
  if(put.length || take.length) h += '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px;font-size:13px">' +
    (put.length ? '<div style="flex:1;min-width:220px;border-left:4px solid #16a34a;background:#f0fdf4;border-radius:6px;padding:6px 8px"><b style="color:#166534">🪝 이 날 널 것</b><br>' + put.map(ln).join("<br>") + '</div>' : '') +
    (take.length ? '<div style="flex:1;min-width:220px;border-left:4px solid #dc2626;background:#fef2f2;border-radius:6px;padding:6px 8px"><b style="color:#991b1b">🧺 이 날 걷을 것</b><br>' + take.map(ln).join("<br>") + '</div>' : '') + '</div>';
  return h;
}
// 💡 빈 자리 알려주기 — 고른 날 구역마다 여유가 언제까지 있나 · 그 동안 끝나는 (나중 계획된) 작업을 앞당길 수 있나
// 뒤에 걸 계획이 없는 구역 = 오래 너는 것을 일찍 널기 좋은 자리 (오래 너는 것 먼저 보여줌)
function _bsFreeHint(dt){
  var rows = _bsWork(), live = rows.filter(function(r){ return r.dry && r.walk && !r.hold; }), S = _bsS(), out = [];
  // 원료: 그 날까지 들어온 것 − 판매 − (이 작업 말고) 그 날까지 해동하는 작업
  var raw = function(r){ var n = 0; Object.keys(S.inb || {}).forEach(function(i){ var x = S.inb[i]; if(x.item === r.item && x.dt && x.dt <= dt) n += _bsN(x.qty); });
    Object.keys(S.sale || {}).forEach(function(i){ var x = S.sale[i]; if(x.item === r.item && x.dt && x.dt <= dt) n -= _bsN(x.qty); });
    rows.forEach(function(w){ if(w.id !== r.id && w.item === r.item && w.thaw && w.thaw <= dt) n -= _bsN(w.qty); }); return n; };
  var later = live.filter(function(r){ return r.dry > dt; }).sort(function(a, b){ return b.days - a.days || a.dry.localeCompare(b.dry); });
  _bsZones().forEach(function(z){
    var zk = _bsZK(z.nm), cap = _bsN(z.cap); if(!cap) return;
    var free = cap - _bsOcc(z.nm, dt, null, rows).doo; if(free < cap * 0.1) return;
    var nx = live.filter(function(r){ return r.dry > dt && r.parts.some(function(p){ return _bsZK(p.loc) === zk; }); }).sort(function(a, b){ return a.dry.localeCompare(b.dry); })[0];
    var gap = nx ? _bsDiff(nx.dry, dt) : null;
    var fit = later.filter(function(r){ return r.doo <= free * (1 + BS_SLIGHT) && (gap === null || r.days <= gap); }).slice(0, 3);
    out.push({ z: z.nm, free: free, cap: cap, nx: nx, gap: gap, fit: fit });
  });
  if(!out.length) return "";
  var ln = function(r, zs){ var n = raw(r), ok = n >= r.qty;
    return '<div style="padding:2px 0 2px 10px">👉 <b>' + esc(_bsLbl(r.item)) + '</b> ' + _bsW(r.qty) + '개 · ' + _bsW(r.doo) + '두름 · <b>' + r.days + '일</b> 너는 것 <span class="mut">(지금 계획 ' + _bsMS(r.dry) + ' ' + esc(r.loc || "") + ')</span> <span style="color:' + (ok ? "#166534" : "#dc2626") + ';font-weight:700">' + (ok ? '✓ 원료 있음' : '✗ 원료 ' + _bsW(Math.max(0, n)) + '개뿐') + '</span>' + (zs ? '<br><span style="font-size:11.5px;color:#475569">　들어갈 곳: ' + zs.map(esc).join(", ") + '</span>' : '') + '</div>'; };
  var open = out.filter(function(o){ return o.gap === null; }), brief = out.filter(function(o){ return o.gap !== null; }).sort(function(a, b){ return b.gap - a.gap; });
  var h = '<details open style="margin-bottom:8px;border:2px solid #16a34a;border-radius:10px;background:#f0fdf4;padding:6px 10px"><summary style="cursor:pointer;font-weight:900;color:#166534">💡 이 날 빈 자리 — 앞당겨 널 수 있는 것 <span class="mut" style="font-weight:400;font-size:11.5px">(오래 너는 것 먼저 · 날짜는 🪝 작업에서 직접 고치세요)</span></summary><div style="font-size:12.5px;margin-top:4px">';
  if(open.length){
    h += '<div style="padding:4px 0"><b style="color:#166534">🟢 뒤에 걸 계획 없는 곳 (계속 빔) → 오래 너는 것 일찍 널기 좋아요</b><br>' + open.map(function(o){ return esc(o.z) + ' <b>' + _bsW(o.free) + '</b>'; }).join(" · ") + ' 두름 여유';
    // 한 곳에 다 안 들어가면 큰 곳부터 나눠 널기 (2곳 이상)
    var split = function(r){ var L = open.slice().sort(function(x, y){ return y.free - x.free; }), got = 0, pick = []; for(var i = 0; i < L.length && got < r.doo; i++){ pick.push(L[i].z + " " + _bsW(Math.min(L[i].free, r.doo - got))); got += L[i].free; } return got >= r.doo ? ["나눠서 → " + pick.join(" + ")] : []; };
    var c = later.map(function(r){ var zs = open.filter(function(o){ return r.doo <= o.free * (1 + BS_SLIGHT); }).map(function(o){ return o.z; }); return { r: r, zs: zs.length ? zs : split(r) }; }).filter(function(x){ return x.zs.length; }).slice(0, 4);
    h += c.length ? c.map(function(x){ return ln(x.r, x.zs); }).join("") : '<div class="mut" style="padding-left:10px">앞당길 작업 없음</div>';
    h += '</div>';
  }
  var bf = brief.filter(function(o){ return o.fit.length; }), bn = brief.filter(function(o){ return !o.fit.length; });
  bf.forEach(function(o){ h += '<div style="border-top:1px dashed #bbf7d0;padding:4px 0"><b>' + esc(o.z) + '</b> 여유 <b style="color:#166534">' + _bsW(o.free) + '두름</b> · <b>' + o.gap + '일</b> 빔 (' + _bsMS(o.nx.dry) + ' ' + esc(_bsBase(o.nx.item)) + ' 널 때까지) — 그 안에 끝나는 것' + o.fit.map(function(r){ return ln(r); }).join("") + '</div>'; });
  if(bn.length) h += '<div style="border-top:1px dashed #bbf7d0;padding:4px 0" class="mut">잠깐 비지만 그 안에 끝나는 작업 없음: ' + bn.map(function(o){ return esc(o.z) + ' ' + o.gap + '일 (' + _bsMS(o.nx.dry) + '까지)'; }).join(" · ") + '</div>';
  return h + '</div></details>';
}
// 🔁 구역별 마디 — 한 구역에 몇 번 돌려 너나 (①②③…) · 마지막 마디 뒤는 계속 빔 = 오래 너는 것 자리
function _bsRounds(dt){
  var all = _bsWork(), live = all.filter(function(r){ return r.dry && r.walk && !r.hold; }), ovf = _bsOverflow(all), h = '', bad = 0;
  _bsZones().forEach(function(z){ var zk = _bsZK(z.nm), L = live.filter(function(r){ return r.parts.some(function(p){ return _bsZK(p.loc) === zk; }); }).sort(function(a, b){ return a.dry.localeCompare(b.dry); });
    // 같은 날 같이 넌 것은 한 마디로
    var R = []; L.forEach(function(r){ var g = R[R.length - 1]; if(g && g.dry === r.dry) { g.rs.push(r); if(r.walk > g.walk) g.walk = r.walk; } else R.push({ dry: r.dry, walk: r.walk, rs: [r] }); });
    var zBad = false, n = R.length, cells = R.map(function(g, i){ var lg = g.rs.some(function(r){ return r.days >= 25; }), now = g.dry <= dt && dt < g.walk, gap = i ? _bsDiff(g.dry, R[i - 1].walk) : 0;
      var ov = g.rs.some(function(r){ return (ovf.ids[r.id] || []).some(function(x){ return _bsZK(x) === zk; }); }), sl = !ov && g.rs.some(function(r){ return (ovf.slids[r.id] || []).some(function(x){ return _bsZK(x) === zk; }); });
      // 앞 마디 걷기 전에 널면 겹침 — 최대 두름 넘으면 빨강
      var lap = gap < 0 ? '<span style="background:' + (ov ? "#dc2626" : sl ? "#f59e0b" : "#16a34a") + ';color:#fff;border-radius:6px;font-size:11px;font-weight:800;padding:1px 6px">' + (ov ? '⚠ ' : sl ? '≈ ' : '↔ ') + (-gap) + '일 겹침 (' + _bsMS(g.dry) + '~' + _bsMS(_bsAdd(R[i - 1].walk, -1)) + ')' + (ov ? ' · 자리 넘침' : sl ? ' · 살짝 넘침' : ' · 자리 됨') + '</span> → ' : '';
      if(ov) zBad = true;
      return lap + (gap > 1 ? '<span style="color:#94a3b8;font-size:11px">' + gap + '일 빔 → </span>' : '') + '<span style="display:inline-block;border-radius:6px;padding:2px 6px;margin:2px 0;border:' + (ov ? "2px solid #dc2626" : now ? "2px solid #0f172a" : "1px solid #cbd5e1") + ';background:' + (ov ? "#fee2e2" : lg ? "#fef3c7" : "#fff") + '"><b>' + "①②③④⑤⑥⑦⑧⑨⑩".charAt(i) + '</b> ' + g.rs.map(function(r){ return esc(_bsBase(r.item)); }).join("·") + ' <span style="font-size:11px;color:#475569">' + _bsMS(g.dry) + '~' + _bsMS(g.walk) + ' · ' + _bsDiff(g.walk, g.dry) + '일' + (lg ? ' 🐢' : '') + '</span></span>'; }).join(' → ');
    if(zBad) bad++;
    h += '<tr' + (zBad ? ' style="background:#fef2f2;box-shadow:inset 4px 0 0 #dc2626"' : '') + '><td style="padding:5px 7px;border-bottom:1px solid #f1f5f9;font-weight:700;white-space:nowrap">' + esc(z.nm) + (zBad ? ' <span style="color:#dc2626">⚠</span>' : '') + '<br><span style="font-size:11px;color:#0e7490">' + (n ? n + '마디' : '안 씀') + '</span></td><td style="padding:5px 7px;border-bottom:1px solid #f1f5f9;font-size:12.5px">' + (n ? cells + ' → <b style="color:#166534">' + _bsMS(R[n - 1].walk) + '부터 계속 빔</b>' : '<b style="color:#166534">계속 빔</b> — 오래 너는 것 놓기 좋아요') + '</td></tr>';
  });
  return '<div class="card" style="padding:0;overflow:hidden;margin-bottom:10px"><div style="padding:8px 10px;background:#ecfeff"><b style="font-size:15px">🔁 구역별 마디 — 한 자리에 몇 번 돌려 너나</b>' + (bad ? ' <span style="background:#dc2626;color:#fff;border-radius:8px;padding:1px 8px;font-weight:800;font-size:12.5px">⚠ 겹쳐서 넘치는 곳 ' + bad + '곳</span>' : '') + '<div class="mut" style="font-size:12px;margin-top:2px">①②③ = 그 자리에 널고 걷는 순서 · 🐢 노란 칸 = 오래 너는 것(25일 넘게) · 굵은 테두리 = 고른 날 걸려 있는 마디<br>오래 너는 걸 <b>중간 마디</b>에 넣으면 그 뒤 마디가 다 밀려요. <b>마지막 마디(뒤가 계속 빔)</b>에 넣거나, 짧은 마디 2~3개 자리를 통째로 비워 그 자리에 넣으세요.</div></div><table style="width:100%;border-collapse:collapse">' + h + '</table></div>';
}
function dBsZone(){
  var g = _bsGate(); if(g) return g;
  var dt = BS.zdt || _bsToday(), can = _bsCan(), zones = _bsZones(), tot = 0, used = 0;
  var ovf = _bsOverflow(); _bsAlertPop();
  var h = _bsHead("🗺 건조장 자리", "그 날 어느 구역에 몇 두름 걸려 있는지") + (ovf.zones.length ? '<div class="card" style="margin-bottom:10px;padding:10px">' + _bsOverHtml(ovf) + '</div>' : '<div class="card" style="margin-bottom:10px;padding:10px 14px;background:#f0fdf4;border:2px solid #16a34a;font-weight:800;color:#166534">✅ 이 시즌 건조장 자리 넘치는 곳 없어요</div>') + (ovf.shared.length ? '<div class="card" style="margin-bottom:10px;padding:10px">' + _bsSharedHtml(ovf) + '</div>' : '');
  h += '<div class="card" style="margin-bottom:10px;display:flex;gap:8px;align-items:center;flex-wrap:wrap"><b>날짜</b><input type="date" value="' + dt + '" onchange="if(this.value)bsZGo(this.value)" style="width:auto;padding:7px;border:1px solid #cbd5e1;border-radius:6px;font-size:14px">';
  h += _bsB("#475569", "◀ 하루 전", "BS.zdt=_bsAdd('" + dt + "',-1);draw()") + _bsB("#0e7490", "오늘", "BS.zdt='';draw()") + _bsB("#475569", "하루 뒤 ▶", "BS.zdt=_bsAdd('" + dt + "',1);draw()");
  if(can) h += '<span style="margin-left:auto">' + _bsB("#7c3aed", "⚙️ 구역·최대 두름 고치기", "bsZoneEdit()") + ' ' + _bsB("#b45309", "🧱 배치도 칸 위치 고치기", "bsMapEdit()") + '</span>';
  h += '</div>';
  var occ = {}; zones.forEach(function(z){ var o = _bsOcc(z.nm, dt); occ[_bsZK(z.nm)] = o; tot += _bsN(z.cap); used += o.doo; });
  var col = function(p){ return p > 1 + BS_SLIGHT ? "#dc2626" : p > 1 ? "#f59e0b" : p > 0 ? "#16a34a" : "#e2e8f0"; };
  h += _bsFlow(dt) + _bsGantt(dt, ovf);
  // 배치도
  h += '<div class="card" id="bsZMap" style="margin-bottom:10px"><div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:6px;margin-bottom:8px;align-items:center"><b>건조장 배치도</b><span style="font-size:13px">전체 <b>' + _bsW(used) + '</b> / ' + _bsW(tot) + '두름 (' + (tot ? Math.round(used / tot * 100) : 0) + '%)</span></div>';
  h += _bsZDay(dt) + _bsFreeHint(dt);
  h += '<div style="overflow-x:auto"><div style="display:grid;grid-template-columns:repeat(' + MC + ',minmax(78px,1fr));grid-auto-rows:minmax(52px,auto);gap:4px;min-width:' + (MC * 80) + 'px">';
  var MP = _bsMap(), MC = Math.max(9, Math.max.apply(null, MP.map(function(m){ return (+m[3] || 1) + (+m[5] || 1) - 1; })));
  MP.forEach(function(m, mi){
    var dbl = can ? ' ondblclick="_bsTileDbl(' + mi + ')" title="두 번 누르면 고치기"' : '';
    var st = 'grid-row:' + m[2] + '/span ' + m[4] + ';grid-column:' + m[3] + '/span ' + m[5] + ';border-radius:6px;padding:4px;font-size:12px;text-align:center;display:flex;flex-direction:column;justify-content:center;';
    if(!m[1]){ h += '<div' + dbl + ' style="' + st + (can ? 'cursor:pointer;' : '') + 'background:' + (/도 로/.test(m[0]) ? "#475569;color:#fff;font-weight:700" : "#f1f5f9;color:#64748b;border:1px dashed #cbd5e1") + '">' + esc(m[0]) + '</div>'; return; }
    var k = _bsZK(m[1]), cap = _bsCap(m[1]), o = occ[k] || { doo: 0, list: [] }, p = cap ? o.doo / cap : (o.doo ? 1 : 0), sel = BS.zsel === k;
    h += '<div' + dbl + ' onclick="_bsTileClick(\'' + k + '\')" style="' + st + 'cursor:pointer;justify-content:flex-start;gap:2px;background:' + (p > 1 + BS_SLIGHT ? "#fee2e2" : p > 1 ? "#fff7ed" : "#fff") + ';border:' + (p > 1 || o.list.length > 1 ? "3px" : "2px") + ' solid ' + (sel ? "#0f172a" : col(p)) + '"><b>' + esc(m[0]) + '</b>' + (cap ? '' : '<span style="font-size:10.5px;color:#a16207;font-weight:700">두름수 없음</span>') + _bsZBar(o, cap) + (p > 1 ? '<span style="background:' + col(p) + ';color:#fff;border-radius:6px;font-size:11px;font-weight:800;padding:0 4px">' + (p > 1 + BS_SLIGHT ? '⚠ 넘침' : '≈ 살짝 넘침') + ' +' + _bsW(o.doo - cap) + '</span>' : o.list.length > 1 ? '<span style="background:#16a34a;color:#fff;border-radius:6px;font-size:11px;font-weight:800;padding:0 4px">↔ 겹침 OK</span>' : '') + '</div>';
  });
  h += '</div></div><div class="mut" style="font-size:11.5px;margin-top:6px">칸 색: <span style="color:#16a34a">● 최대 안</span> <span style="color:#f59e0b">● 살짝 넘침(' + Math.round(BS_SLIGHT * 100) + '% 이내 · 널 수 있겠음)</span> <span style="color:#dc2626">● 넘침</span> · 굵은 테두리 = 겹침 · 칸을 누르면 아래에 그 구역 작업이 나와요</div></div>';
  h += _bsRounds(dt);
  // 구역별 표
  h += '<div class="card" style="padding:0;overflow:hidden"><table style="width:100%;border-collapse:collapse;font-size:13px"><thead><tr style="background:#ecfeff"><th style="padding:7px">구역</th><th>걸린 두름 / 최대</th><th style="width:40%">걸린 작업 (걷는 날)</th></tr></thead><tbody>';
  var rows = zones.filter(function(z){ return !BS.zsel || _bsZK(z.nm) === BS.zsel; });
  rows.forEach(function(z){ var o = occ[_bsZK(z.nm)], cap = _bsN(z.cap), p = cap ? o.doo / cap : 0;
    h += '<tr style="' + (p > 1 + BS_SLIGHT ? "background:#fee2e2" : p > 1 ? "background:#fff7ed" : "") + '"><td' + (can ? ' ondblclick="bsTileEditZ(\'' + esc(z.nm).replace(/'/g, "\\'") + '\')" title="두 번 누르면 고치기"' : '') + ' style="padding:7px;border-bottom:1px solid #f1f5f9;font-weight:700' + (can ? ';cursor:pointer' : '') + '">' + esc(z.nm) + (p > 1 ? ' <span style="background:' + col(p) + ';color:#fff;border-radius:6px;font-size:11px;padding:0 5px">' + (p > 1 + BS_SLIGHT ? '⚠ 넘침' : '≈ 살짝 넘침 · 널 수 있겠음') + '</span>' : o.list.length > 1 ? ' <span style="background:#16a34a;color:#fff;border-radius:6px;font-size:11px;padding:0 5px">↔ 겹침 OK</span>' : '') + '</td><td style="padding:7px;border-bottom:1px solid #f1f5f9"><div style="background:#e2e8f0;border-radius:6px;height:16px;overflow:hidden"><div style="height:100%;width:' + Math.min(100, Math.round(p * 100)) + '%;background:' + col(p) + '"></div></div><div style="font-size:12px;margin-top:2px">' + _bsW(o.doo) + ' / ' + _bsW(cap) + '두름 (' + Math.round(p * 100) + '%)</div></td>';
    h += '<td style="padding:7px;border-bottom:1px solid #f1f5f9;font-size:12.5px">' + (o.list.length ? o.list.map(function(r){ return '<b>' + esc(_bsLbl(r.item)) + '</b> ' + _bsW(r.doo) + '두름 <span style="color:#dc2626">(' + _bsMS(r.walk) + ')</span>'; }).join("<br>") : '<span class="mut">비어 있음</span>') + '</td></tr>'; });
  // 구역 목록에 없는 위치
  var known = {}; zones.forEach(function(z){ known[_bsZK(z.nm)] = 1; });
  var other = []; _bsWork().forEach(function(r){ if(r.dry && r.dry <= dt && dt < r.walk) r.parts.forEach(function(p){ if(!known[_bsZK(p.loc)]) other.push({ loc: p.loc, item: r.item, doo: p.doo }); }); });
  if(other.length && !BS.zsel) h += '<tr><td style="padding:7px;font-weight:700;color:#a16207">구역 목록에 없는 위치</td><td colspan="2" style="padding:7px;font-size:12.5px">' + other.map(function(r){ return esc(r.loc) + ': <b>' + esc(_bsLbl(r.item)) + '</b> ' + _bsW(r.doo) + '두름'; }).join("<br>") + '</td></tr>';
  h += '</tbody></table></div>';
  return h;
}
function bsZoneEdit(){
  var z = _bsZones(), h = '<h3 style="margin:0 0 6px">⚙️ 구역 · 최대 두름 <button class="btn" style="background:#475569;float:right" onclick="closePopup()">닫기</button></h3><div class="mut" style="font-size:12px;margin-bottom:8px">' + BS.cur + ' 시즌 구역. 이름은 작업 위치와 같게 (띄어쓰기는 상관없어요)</div><div id="bzList">';
  z.forEach(function(x){ h += _bsZoneRow(x.nm, x.cap); });
  var miss = []; _bsMap().forEach(function(m){ if(m[1] && !z.some(function(x){ return _bsZK(x.nm) === _bsZK(m[1]); }) && miss.indexOf(m[1]) < 0) miss.push(m[1]); });
  if(miss.length){ h += '<div style="margin:8px 0 4px;font-size:12.5px;font-weight:800;color:#a16207">▼ 배치도에 있는데 두름수가 없는 곳 — 최대 두름 넣고 저장하세요 (비워 두면 빠져요)</div>'; miss.forEach(function(nm){ h += _bsZoneRow(nm, ""); }); }
  h += '</div>' + _bsB("#0e7490", "+ 구역 추가", "document.getElementById('bzList').insertAdjacentHTML('beforeend',_bsZoneRow('',0))") + '<div style="text-align:right;margin-top:12px">' + '<span style="display:inline-flex;gap:6px">' + _bsB("#475569", "닫기", "closePopup()", "padding:9px 18px;font-size:14px") + _bsB("#16a34a", "💾 저장", "bsZoneSave()", "padding:9px 24px") + '</span>' + '</div>';
  openPopup('<div style="max-height:80vh;overflow:auto">' + h + '</div>', 460);
}
function _bsZoneRow(nm, cap){ return '<div class="bzRow" style="display:flex;gap:6px;margin-bottom:5px"><input class="bzN" value="' + esc(nm) + '" placeholder="구역 이름" style="flex:2;padding:6px;border:1px solid #cbd5e1;border-radius:5px"><input class="bzC" type="number" value="' + esc(cap) + '" placeholder="최대 두름" style="flex:1;padding:6px;border:1px solid #cbd5e1;border-radius:5px"><button class="btn" style="background:#dc2626;color:#fff" onclick="this.parentNode.remove()">✕</button></div>'; }
// ── 배치도 칸 위치 고치기 ── 칸 누르고 화살표로 옮기기/늘리기
function bsMapEdit(si){ BS.me = { L: _bsMap().map(function(m){ return m.slice(); }), sel: si > 0 ? si : 0 }; openPopup('<div id="bmBox"></div>', 760); _bsMeDraw(); }
function _bsMeDraw(){
  var M = BS.me, L = M.L, el = document.getElementById("bmBox"); if(!el) return;
  var MC = Math.max(9, Math.max.apply(null, L.map(function(m){ return (+m[3] || 1) + (+m[5] || 1) - 1; }).concat([1])));
  var h = '<h3 style="margin:0 0 6px">🧱 배치도 칸 위치 고치기</h3><div class="mut" style="font-size:12px;margin-bottom:8px">① 아래 그림에서 칸을 누르세요 ② 화살표로 옮기고, 넓게·좁게로 크기를 바꿔요. 모든 시즌에 같이 적용돼요.</div>';
  h += '<div style="overflow-x:auto;margin-bottom:8px"><div style="display:grid;grid-template-columns:repeat(' + MC + ',minmax(60px,1fr));grid-auto-rows:42px;gap:3px;min-width:' + (MC * 62) + 'px">';
  L.forEach(function(m, i){ var on = i === M.sel;
    h += '<div onclick="BS.me.sel=' + i + ';_bsMeDraw()" style="grid-row:' + m[2] + '/span ' + m[4] + ';grid-column:' + m[3] + '/span ' + m[5] + ';cursor:pointer;border-radius:5px;font-size:11.5px;display:flex;align-items:center;justify-content:center;text-align:center;padding:2px;' + (on ? 'background:#b45309;color:#fff;font-weight:800;border:2px solid #0f172a' : m[1] ? 'background:#fff;border:2px solid #16a34a;font-weight:700' : 'background:#f1f5f9;color:#64748b;border:1px dashed #94a3b8') + '">' + esc(m[0]) + '</div>'; });
  h += '</div></div>';
  var m = L[M.sel];
  if(m){
    var bt = function(t, f, c){ return _bsB(c || "#0e7490", t, f, "padding:6px 10px"); };
    h += '<div class="card" style="padding:10px;border:2px solid #b45309">';
    h += '<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-bottom:8px"><b>칸 이름</b><input value="' + esc(m[0]) + '" oninput="BS.me.L[BS.me.sel][0]=this.value" onchange="_bsMeDraw()" style="flex:1;min-width:120px;padding:6px;border:1px solid #cbd5e1;border-radius:5px">';
    h += '<label style="font-size:13px;font-weight:700;white-space:nowrap"><input type="checkbox"' + (m[1] ? ' checked' : '') + ' onchange="_bsMeZone(this.checked)"> 굴비 거는 곳 (두름수 있음)</label></div>';
    h += '<div style="display:flex;gap:14px;flex-wrap:wrap;align-items:center">';
    h += '<span><b style="font-size:12.5px">옮기기</b> ' + bt("◀", "_bsMeMv(0,-1)") + ' ' + bt("▲", "_bsMeMv(-1,0)") + ' ' + bt("▼", "_bsMeMv(1,0)") + ' ' + bt("▶", "_bsMeMv(0,1)") + '</span>';
    h += '<span><b style="font-size:12.5px">가로 ' + m[5] + '칸</b> ' + bt("좁게", "_bsMeSz(0,-1)", "#475569") + ' ' + bt("넓게", "_bsMeSz(0,1)") + '</span>';
    h += '<span><b style="font-size:12.5px">세로 ' + m[4] + '줄</b> ' + bt("짧게", "_bsMeSz(-1,0)", "#475569") + ' ' + bt("길게", "_bsMeSz(1,0)") + '</span>';
    h += '<span style="margin-left:auto">' + bt("✕ 이 칸 빼기", "_bsMeDel()", "#dc2626") + '</span></div>';
    if(m[1] && _bsZK(m[1]) !== _bsZK(m[0])) h += '<div class="mut" style="font-size:12px;margin-top:6px">구역 이름: ' + esc(m[1]) + ' (작업 위치·두름수는 이 이름으로 맞춰요)</div>';
    h += '</div>';
  }
  h += '<div style="display:flex;gap:6px;margin-top:10px;align-items:center">' + _bsB("#0e7490", "＋ 칸 추가", "_bsMeAdd()") + _bsB("#64748b", "처음 모양으로", "BS.me.L=BS_MAP.map(function(m){return m.slice();});BS.me.sel=0;_bsMeDraw()") + '<span style="margin-left:auto;display:inline-flex;gap:6px">' + _bsB("#475569", "닫기", "closePopup()", "padding:9px 18px;font-size:14px") + _bsB("#16a34a", "💾 저장", "bsMapSave()", "padding:9px 24px") + '</span></div>';
  el.innerHTML = h;
}
function _bsMeMv(dr, dc){ var m = BS.me.L[BS.me.sel]; if(!m) return; m[2] = Math.max(1, m[2] + dr); m[3] = Math.max(1, m[3] + dc); _bsMeDraw(); }
function _bsMeSz(dr, dc){ var m = BS.me.L[BS.me.sel]; if(!m) return; m[4] = Math.max(1, m[4] + dr); m[5] = Math.max(1, m[5] + dc); _bsMeDraw(); }
function _bsMeZone(on){ var m = BS.me.L[BS.me.sel]; if(!m) return; m[1] = on ? (m[1] || m[0]) : ""; _bsMeDraw(); }
function _bsMeDel(){ var m = BS.me.L[BS.me.sel]; if(!m || !confirm("'" + m[0] + "' 칸을 배치도에서 뺄까요? (두름수·작업 기록은 그대로예요)")) return; BS.me.L.splice(BS.me.sel, 1); BS.me.sel = 0; _bsMeDraw(); }
function _bsMeAdd(){ var L = BS.me.L, r = Math.max.apply(null, L.map(function(m){ return m[2] + m[4] - 1; }).concat([0])) + 1; L.push(["새 칸", "", r, 1, 1, 1]); BS.me.sel = L.length - 1; _bsMeDraw(); }
// ── 배치도 칸 두 번 누르기 → 그 칸 고치기 (한 번 누르기 = 그 구역 작업 보기는 그대로) ──
var _bsTileT = null;
function _bsTileClick(k){ clearTimeout(_bsTileT); _bsTileT = setTimeout(function(){ BS.zsel = (BS.zsel === k ? "" : k); draw(); }, 260); }
function _bsTileDbl(i){ clearTimeout(_bsTileT); bsTileEdit(i); }
function bsTileEditZ(nm){ var i = -1; _bsMap().forEach(function(m, j){ if(i < 0 && m[1] && _bsZK(m[1]) === _bsZK(nm)) i = j; }); bsTileEdit(i, nm); }
function bsTileEdit(i, zn){
  if(!_bsCan()) return;
  var m = i >= 0 ? _bsMap()[i] : null, zone = m ? m[1] : zn, cap = zone ? _bsCap(zone) : 0;
  BS.te = { i: i, zone: zone || "" };
  var inp = 'padding:7px;border:1px solid #cbd5e1;border-radius:6px;font-size:14px;width:100%;box-sizing:border-box';
  var h = '<h3 style="margin:0 0 10px">✏️ ' + esc(m ? m[0] : zn) + ' 고치기</h3>';
  if(m) h += '<div style="margin-bottom:8px"><b style="font-size:13px">칸 이름 (배치도에 보이는 글씨)</b><input id="te_nm" value="' + esc(m[0]) + '" style="' + inp + '"></div>' +
    '<label style="display:block;margin-bottom:8px;font-weight:700;font-size:13px"><input type="checkbox" id="te_on"' + (zone ? ' checked' : '') + ' onchange="document.getElementById(\'te_capBox\').style.display=this.checked?\'\':\'none\'"> 굴비 거는 곳 (두름수 있음)</label>';
  h += '<div id="te_capBox" style="margin-bottom:8px;' + (zone ? '' : 'display:none') + '"><b style="font-size:13px">최대 두름</b> <span class="mut" style="font-size:12px">(' + esc(BS.cur) + ' 시즌)</span><input id="te_cap" type="number" value="' + (cap || "") + '" placeholder="예: 1800" style="' + inp + '"></div>';
  if(zone && m && _bsZK(zone) !== _bsZK(m[0])) h += '<div class="mut" style="font-size:12px;margin-bottom:8px">작업 위치 이름: ' + esc(zone) + ' (칸 이름을 바꿔도 이 이름은 그대로라 작업 기록이 안 끊겨요)</div>';
  h += '<div style="display:flex;gap:6px;align-items:center;margin-top:12px">' + (m ? _bsB("#b45309", "🧱 위치·크기 옮기기", "closePopup();bsMapEdit(" + i + ")") : '') + '<span style="margin-left:auto;display:inline-flex;gap:6px">' + _bsB("#475569", "닫기", "closePopup()", "padding:9px 18px;font-size:14px") + _bsB("#16a34a", "💾 저장", "bsTileSave()", "padding:9px 24px") + '</span></div>';
  openPopup(h, 420);
  setTimeout(function(){ var e = document.getElementById(m ? "te_nm" : "te_cap"); if(e && e.focus) e.focus(); }, 50);
}
function bsTileSave(){
  var T = BS.te || {}, L = _bsMap().map(function(x){ return x.slice(); }), m = T.i >= 0 ? L[T.i] : null, jobs = [];
  var g = function(id){ var e = document.getElementById(id); return e ? e : null; };
  var zone = T.zone, on = m ? g("te_on").checked : true;
  if(m){
    var nm = String(g("te_nm").value || "").trim(); if(!nm){ toast("칸 이름을 넣어 주세요", true); return; }
    var oldNm = m[0]; m[0] = nm;
    if(on && !m[1]) m[1] = nm;              // 새로 거는 곳이 됨 → 구역 이름 = 칸 이름
    if(!on) m[1] = "";
    zone = m[1];
    if(nm !== oldNm || (on ? m[1] : "") !== (T.zone || "")) jobs.push(fbDb.ref("/main/BuseMap").set(L).then(function(){ BS.MAP = L; }));
  }
  if(on && zone){
    var cap = _bsN(g("te_cap").value);
    if(!(cap > 0)){ toast("최대 두름을 넣어 주세요", true); return; }
    var z = _bsZones().map(function(x){ return { nm: x.nm, cap: _bsN(x.cap) }; }), hit = false;
    z.forEach(function(x){ if(_bsZK(x.nm) === _bsZK(zone)){ x.cap = cap; hit = true; } });
    if(!hit) z.push({ nm: zone, cap: cap });
    if(hit ? _bsCap(zone) !== cap : true) jobs.push(_bsRef("zones").set(z).then(function(){ BS.ALL[BS.cur].zones = z; }));
  }
  if(!jobs.length){ closePopup(); return; }
  Promise.all(jobs).then(function(){ closePopup(); toast("저장했어요"); draw(); }).catch(function(e){ toast("저장 실패: " + e.message, true); });
}
function bsMapSave(){
  var L = BS.me.L.filter(function(m){ return String(m[0]).trim(); }).map(function(m){ var n = String(m[0]).trim(); return [n, m[1] ? String(m[1]).trim() : "", +m[2] || 1, +m[3] || 1, +m[4] || 1, +m[5] || 1]; });
  fbDb.ref("/main/BuseMap").set(L).then(function(){ BS.MAP = L; closePopup(); toast("배치도 저장했어요" + (_bsMeNoCap(L) ? " — 두름수 없는 곳은 ⚙️ 구역·최대 두름에서 넣어 주세요" : "")); draw(); }).catch(function(e){ toast("저장 실패: " + e.message, true); });
}
function _bsMeNoCap(L){ return L.some(function(m){ return m[1] && !_bsCap(m[1]); }); }
function bsZoneSave(){
  var z = Array.prototype.map.call(document.querySelectorAll(".bzRow"), function(r){ return { nm: r.querySelector(".bzN").value.trim(), cap: _bsN(r.querySelector(".bzC").value) }; }).filter(function(x){ return x.nm && x.cap > 0; });
  _bsRef("zones").set(z).then(function(){ BS.ALL[BS.cur].zones = z; closePopup(); toast("구역 저장했어요"); draw(); }).catch(function(e){ toast("저장 실패: " + e.message, true); });
}

// ── 새 시즌 ──
function bsNewSeason(){
  var ss = _bsSeasons(), rs = _bsRealSeasons(), last = rs[rs.length - 1], nx = String(last && parseInt(last, 10) ? parseInt(last, 10) + 1 : new Date().getFullYear() + 1);
  var s = prompt("새 시즌 이름 (년도, 예: " + nx + ")\n" + (last ? last + " 시즌의 품목(품명·상자 kg)과 건조장 구역을 그대로 가져와요 — 발주·입고·작업은 비어서 시작" : ""), nx);
  if(s == null) return; s = s.trim();
  if(!/^\d{4}$/.test(s)) return toast("년도 4자리로 넣어 주세요 (예: " + nx + ")", true);
  if(ss.indexOf(s) >= 0) return toast(s + " 시즌은 이미 있어요", true);
  var P = last ? BS.ALL[last] : {}, items = {};
  Object.keys(P.items || {}).forEach(function(k){ items[k] = { nm: P.items[k].nm || "", kg: _bsN(P.items[k].kg) || 8.8, order: 0, real: "" }; });
  var v = { items: items, zones: P.zones && P.zones.length ? P.zones : BS_ZONES.map(function(a){ return { nm: a[0], cap: a[1] }; }), mkAt: new Date().toISOString(), mkBy: CID || "" };
  fbDb.ref("/main/Buse/" + s).set(v).then(function(){ BS.ALL[s] = v; bsSeason(s); toast(s + " 시즌을 만들었어요"); }).catch(function(e){ toast("만들기 실패: " + e.message, true); });
}

// ── 📑 다른 버전 (지금 시즌을 통째로 복사해서 숫자 바꿔 보기) ──
function bsCopyVer(){
  if(!BS.cur) return;
  var src = BS.ALL[BS.cur], base = src.ver ? src.ver.of : BS.cur;
  var nm = prompt(BS.cur + " 을(를) 통째로 복사해서 다른 버전을 만들어요 (작업·입고·발주·품목·구역 전부)\n진짜 시즌은 안 바뀌어요.\n\n버전 이름 (예: 한 차 2250개)", "한 차 2250개");
  if(nm == null) return; nm = nm.trim().replace(/[.#$\[\]\/]/g, " ").trim(); if(!nm) return toast("이름을 넣어 주세요", true);
  var key = base + " " + nm;
  if(BS.ALL[key]) return toast("같은 이름 버전이 이미 있어요", true);
  var inq = {}; Object.keys(src.inb || {}).forEach(function(i){ var q = _bsN(src.inb[i].qty); if(q) inq[q] = (inq[q] || 0) + 1; });
  var common = Object.keys(inq).sort(function(a, b){ return inq[b] - inq[a]; })[0] || "";
  var chg = prompt("입고 한 번(차 한 대) 양도 바꿀까요?\n예) 1500 2250  → 입고 1500개짜리를 전부 2250개로\n비워 두면 그대로 복사만 해요", common && inq[common] > 1 ? common + " 2250" : "");
  if(chg == null) return;
  var m = String(chg).match(/(\d[\d,]*)\D+(\d[\d,]*)/), from = m ? _bsN(m[1]) : 0, to = m ? _bsN(m[2]) : 0;
  var v = JSON.parse(JSON.stringify(src)); delete v.ver;
  var n = 0; if(from && to) Object.keys(v.inb || {}).forEach(function(i){ if(_bsN(v.inb[i].qty) === from){ v.inb[i].qty = to; n++; } });
  v.ver = { of: base, from: BS.cur, nm: nm, chg: n ? "입고 " + _bsW(from) + " → " + _bsW(to) + "개 " + n + "번 바꿈" : "", at: new Date().toISOString(), by: CID || "" };
  v.mkAt = v.ver.at; v.mkBy = CID || "";
  fbDb.ref("/main/Buse/" + key).set(v).then(function(){ BS.ALL[key] = v; bsSeason(key); toast("📑 " + nm + " 버전을 만들었어요" + (n ? " (입고 " + n + "번 바꿈)" : "")); }).catch(function(e){ toast("만들기 실패: " + e.message, true); });
}
function bsDelVer(){
  if(!_bsIsVer(BS.cur)) return;
  var v = BS.ALL[BS.cur].ver;
  if(!confirm("📑 " + (v.nm || BS.cur) + " 버전을 지울까요?\n(복사본만 지워지고 진짜 " + v.of + " 시즌은 그대로예요)")) return;
  var k = BS.cur;
  fbDb.ref("/main/Buse/" + k).remove().then(function(){ if(_bsPrOn() && BS.PR[k]) fbDb.ref("/busePrice/" + k).remove().then(function(){ delete BS.PR[k]; }).catch(function(){}); delete BS.ALL[k]; BS.cur = BS.ALL[v.of] ? v.of : (_bsRealSeasons().slice(-1)[0] || ""); bsSeason(BS.cur); toast("지웠어요"); }).catch(function(e){ toast("지우기 실패: " + e.message, true); });
}

// ── 📥 엑셀 (작업순서표 · 현황 · 품목 · 구역) ──
async function bsExcel(){
  showLoading("엑셀 만드는 중...");
  var EJ; try { EJ = await _loadExcelJS(); } catch(e){ hideLoading(); toast(e.message, true); return; }
  var wb = new EJ.Workbook(), thin = { style: "thin" }, BOX = { top: thin, left: thin, bottom: thin, right: thin }, t = _bsToday();
  var sheet = function(nm, title, head, rows, widths, numCols){
    var ws = wb.addWorksheet(nm); ws.mergeCells(1, 1, 1, head.length); ws.getCell(1, 1).value = title; ws.getCell(1, 1).font = { size: 15, bold: true }; ws.getRow(1).height = 26;
    ws.getRow(2).values = head; ws.getRow(2).font = { bold: true }; ws.getRow(2).alignment = { horizontal: "center", vertical: "middle", wrapText: true };
    rows.forEach(function(r, i){ ws.getRow(3 + i).values = r; });
    ws.columns.forEach(function(c, i){ c.width = widths[i] || 10; });
    for(var r = 2; r < 3 + rows.length; r++) for(var c = 1; c <= head.length; c++){ var cl = ws.getCell(r, c); cl.border = BOX; if(r === 2) cl.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFCFFAFE" } }; if((numCols || []).indexOf(c) >= 0) cl.numFmt = "#,##0.##"; }
    ws.views = [{ state: "frozen", ySplit: 2 }];
    return ws;
  };
  if(_bsBoss() && !BS.PR){ try { BS.PR = (await fbDb.ref("/busePrice").once("value")).val() || {}; } catch(e){ BS.PR = { __err: e.message }; } }
  var W = _bsWork(), pK = _bsPrOn() ? _bsPay().item : null;   // 단가·금액 칸은 관리자가 받을 때만
  sheet("작업순서표", BS.cur + " 시즌 건조 작업 현황 (" + t + ")", ["해동일자", "건조일자", "품목", "상자kg", "품명", "수량", "두름수", "걷는일자", "걷는 순번", "건조기간", "D-Day", "작업라인(위치)", "비고"],
    W.map(function(r){ return [_bsMD(r.thaw), _bsMD(r.dry), _bsBase(r.item), _bsKg(r.item) || "", r.nm || "", _bsN(r.qty), r.doo, _bsMD(r.walk), r.seq, r.days, r.walk ? _bsDiff(r.walk, t) : "", _bsLocTxt(r), r.note || ""]; }), [15, 15, 10, 7, 12, 8, 9, 15, 8, 8, 7, 22, 20], [6, 7]);
  sheet("걷는순서", BS.cur + " 시즌 걷는 순번 순 (" + t + ")", ["걷는 순번", "걷는일자", "품목", "수량", "두름수", "해동일자", "건조일자", "건조기간", "작업라인(위치)"],
    W.slice().sort(function(a, b){ return a.seq - b.seq; }).map(function(r){ return [r.seq, r.walk, r.item, _bsN(r.qty), r.doo, r.thaw, r.dry, r.dur, _bsLocTxt(r)]; }), [8, 12, 10, 8, 9, 12, 12, 8, 22], [4, 5]);
  sheet("현황", BS.cur + " 시즌 원료 입출고 현황", ["일자", "품목", "상자kg", "가문 입고수량", "작업수량", "냉장고 재고수량", "거래처 남은 재고수량", "거래처", "비고"],
    _bsLedger().map(function(e){ var nt = e.t === "in" ? String(e.note || "").replace(e.from ? new RegExp("^" + e.from.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "( · )?") : /^$/, "") : (e.t === "sale" ? "판매 → " : "해동 ") + (e.note || ""); return [_bsMD(e.dt), _bsBase(e.item), _bsKg(e.item) || "", e.t === "in" ? e.qty : "", e.t !== "in" ? e.qty : "", e.fridge, e.t === "in" ? e.busan : "", e.from || "", nt]; }), [15, 10, 7, 12, 10, 13, 15, 16, 30], [4, 5, 6, 7]);
  sheet("품목", BS.cur + " 시즌 품목별 현황", ["품목", "품명", "상자kg", "마리당 g", "총 발주", "입고", "거래처 남은", "작업", "작업 남은", "냉장고 재고", "실재고", "오차", "총 두름", "키로수"].concat(pK ? ["발주 단가", "발주 금액"] : []),
    _bsSummary().map(function(r){ return [r.k, r.nm, r.kg, Math.round(r.gram), r.order, r.inq, r.busan, r.work, r.left, r.fridge, r.real === "" || r.real == null ? "" : _bsN(r.real), r.diff == null ? "" : r.diff, r.doo, r.kgTot].concat(pK ? (pK[r.k] ? [Math.round(pK[r.k].amt / pK[r.k].q * 100) / 100, Math.round(pK[r.k].amt)] : ["", ""]) : []); }), [10, 12, 8, 9, 9, 9, 10, 9, 9, 11, 9, 8, 10, 11, 11, 14], [5, 6, 7, 8, 9, 10, 13, 14, 15, 16]);
  sheet("구역", BS.cur + " 시즌 건조장 구역 (" + t + " 기준)", ["구역", "두름 가능 수", "오늘 걸린 두름"], _bsZones().map(function(z){ return [z.nm, _bsN(z.cap), _bsOcc(z.nm, t).doo]; }), [16, 14, 14], [2, 3]);
  var buf = await wb.xlsx.writeBuffer(), a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" })); a.download = BS.cur + "년 부세입출고작업현황표_" + t + ".xlsx";
  document.body.appendChild(a); a.click(); a.remove(); hideLoading(); toast("엑셀 받았어요");
}

// ════════ 📊 구역별 기간표 — 구역마다 '널은 날 ~ 걷는 날' 막대 + 날마다 찬 정도 ════════
//   막대가 끝나는 날 = 자리가 비는 날 → 그 다음 작업을 거기 널 수 있는지 한눈에
var BS_GW = 24;   // 하루 칸 너비(px)
function _bsGantt(sel, ovf){
  var rows = _bsWork(), t = _bsToday(), zones = _bsZones(), can = _bsCan(); ovf = ovf || _bsOverflow(rows);
  var live = rows.filter(function(r){ return r.dry && r.walk; });
  if(!live.length) return "";
  var st = live.reduce(function(a, r){ return r.dry < a ? r.dry : a; }, live[0].dry), en = live.reduce(function(a, r){ return r.walk > a ? r.walk : a; }, live[0].walk);
  st = _bsAdd(st, -2); en = _bsAdd(en, 3);
  var N = _bsDiff(en, st) + 1, W = BS_GW, LW = 118, X = function(d){ return _bsDiff(d, st) * W; };
  var col = function(p){ return p > 1 + BS_SLIGHT ? "#dc2626" : p > 1 ? "#f59e0b" : p > 0 ? "#86efac" : "#f1f5f9"; };
  var h = '<div class="card" style="margin-bottom:10px"><div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:6px;align-items:center"><b style="font-size:15px">📊 구역별 기간표 — 언제 널고, 언제 비나</b>';
  h += '<span class="mut" style="font-size:12px">막대 = 널은 날 ~ 걷는 날 (끝나는 날부터 자리가 빔) · 막대 위 칸 색 = 그 날 찬 정도' + (can ? ' · 막대를 누르면 고치기' : '') + '</span></div>';
  h += '<div id="bsGanttBox" style="overflow-x:auto;margin-top:8px;border:1px solid #e2e8f0;border-radius:8px"><div style="position:relative;width:' + (LW + N * W) + 'px">';
  // 날짜 머리
  h += '<div style="display:flex;position:sticky;top:0;background:#fff;z-index:3;border-bottom:1px solid #cbd5e1"><div style="width:' + LW + 'px;flex:none;position:sticky;left:0;background:#fff;z-index:4;font-size:11px;padding:3px 6px;font-weight:700">구역 / 날짜</div>';
  for(var i = 0; i < N; i++){ var d = _bsAdd(st, i), dd = +d.slice(8), wk = new Date(d + "T00:00:00").getDay();
    h += '<div onclick="bsZGo(\'' + d + '\')" title="' + _bsMD(d) + ' 배치도 보기" style="cursor:pointer;width:' + W + 'px;flex:none;text-align:center;font-size:10px;line-height:1.25;padding:2px 0;' + (d === t ? "background:#dc2626;color:#fff;font-weight:800;" : d === sel ? "background:#0e7490;color:#fff;" : wk === 0 ? "color:#dc2626;font-weight:700;" : wk === 6 ? "color:#2563eb;font-weight:700;" : "") + '">' + (dd === 1 || i === 0 ? '<b>' + (+d.slice(5, 7)) + '월</b><br>' : '<br>') + dd + '<br>' + _bsWd(d) + '</div>'; }
  h += '</div>';
  zones.forEach(function(z){
    var zk = _bsZK(z.nm), cap = _bsN(z.cap), mine = [];
    live.forEach(function(r){ r.parts.forEach(function(p){ if(_bsZK(p.loc) === zk) mine.push(Object.assign({}, r, { doo: p.doo, split: r.parts.length > 1 })); }); });
    mine.sort(function(a, b){ return a.dry.localeCompare(b.dry); });
    // 줄(레인) 나누기 — 겹치는 막대는 아래 줄로
    var lanes = []; mine.forEach(function(r){ for(var L = 0; L < lanes.length; L++){ if(lanes[L] <= r.dry){ lanes[L] = r.walk; r._ln = L; return; } } r._ln = lanes.length; lanes.push(r.walk); });
    var nl = Math.max(1, lanes.length), H = Math.max(64, 16 + nl * 22 + 4);
    // 지금 여유 · 다음 비는 날
    var oNow = _bsOcc(z.nm, t, null, rows).doo, nxt = mine.filter(function(r){ return r.walk > t && r.dry <= t; }).sort(function(a, b){ return a.walk.localeCompare(b.walk); })[0];
    h += '<div style="display:flex;border-bottom:1px solid #e2e8f0;position:relative;height:' + H + 'px">';
    var zo = ovf.zones.filter(function(x){ return _bsZK(x.nm) === zk; })[0], zs = ovf.shared.filter(function(x){ return _bsZK(x.nm) === zk; })[0];
    h += '<div style="width:' + LW + 'px;flex:none;position:sticky;left:0;background:' + (zo && zo.hard ? "#fee2e2;box-shadow:inset 4px 0 0 #dc2626" : zo ? "#fff7ed;box-shadow:inset 4px 0 0 #f59e0b" : zs ? "#f0fdf4;box-shadow:inset 4px 0 0 #16a34a" : "#f8fafc") + ';z-index:2;padding:3px 6px;border-right:1px solid #cbd5e1;font-size:12px;line-height:1.35"><b>' + esc(z.nm) + '</b>' + (zo ? '<div style="font-size:10.5px;color:#fff;background:' + (zo.hard ? "#dc2626" : "#f59e0b") + ';border-radius:5px;padding:0 4px;font-weight:800;margin:1px 0">' + (zo.hard ? '⚠ 넘침 ' : '≈ 살짝 넘침 ') + zo.days + '일</div>' : '') + (zs ? '<div style="font-size:10.5px;color:#fff;background:#16a34a;border-radius:5px;padding:0 4px;font-weight:800;margin:1px 0">↔ 겹침 OK</div>' : '') + '<div style="font-size:10.5px;color:#475569">최대 ' + _bsW(cap) + '</div><div style="font-size:10.5px;color:' + (cap - oNow > 0 ? "#16a34a" : "#dc2626") + '">오늘 여유 ' + _bsW(Math.max(0, cap - oNow)) + '</div>' + (nxt ? '<div style="font-size:10.5px;color:#0e7490">' + _bsMS(nxt.walk) + ' +' + _bsW(nxt.doo) + ' 빔</div>' : '') + '</div>';
    h += '<div style="position:relative;flex:none;width:' + (N * W) + 'px">';
    // 날마다 찬 정도 띠
    for(var i2 = 0; i2 < N; i2++){ var d2 = _bsAdd(st, i2), o = _bsOcc(z.nm, d2, null, rows).doo, p = cap ? o / cap : (o ? 2 : 0);
      h += '<div title="' + _bsMD(d2) + ' · ' + _bsW(o) + ' / ' + _bsW(cap) + '두름 · 여유 ' + _bsW(cap - o) + '" style="position:absolute;left:' + (i2 * W) + 'px;top:0;width:' + (W - 1) + 'px;height:12px;background:' + col(p) + '"></div>'; }
    // 오늘 선
    if(t >= st && t <= en) h += '<div style="position:absolute;left:' + (X(t) + W / 2) + 'px;top:0;bottom:0;border-left:2px dashed #dc2626;z-index:1"></div>';
    var ovIds = {}, slIds = {}, shIds = {}; if(zo) zo.ranges.forEach(function(g){ Object.keys(g.ids).forEach(function(k){ (g.slight ? slIds : ovIds)[k] = 1; }); }); if(zs) zs.ranges.forEach(function(g){ Object.keys(g.ids).forEach(function(k){ shIds[k] = 1; }); });
    mine.forEach(function(r){ var s2 = _bsState(r, t), left = X(r.dry), w = Math.max(W, X(r.walk) - left), bad = ovIds[r.id], sl2 = !bad && slIds[r.id], sh2 = !bad && !sl2 && shIds[r.id], gone = r.walk <= t;
      h += '<div' + (can ? ' onclick="bsWorkEdit(\'' + r.id + '\')"' : '') + ' title="' + esc(_bsLbl(r.item)) + ' ' + _bsW(r.qty) + '개 · ' + _bsW(r.doo) + '두름\n' + _bsMD(r.dry) + ' 널기 → ' + _bsMD(r.walk) + ' 걷기 (' + r.days + '일)" style="position:absolute;left:' + left + 'px;top:' + (15 + r._ln * 22) + 'px;width:' + (w - 2) + 'px;height:19px;background:' + (bad ? "#dc2626" : sl2 ? "#f59e0b" : gone ? "#94a3b8" : "#16a34a") + ';color:#fff;border-radius:5px;font-size:11px;line-height:19px;padding:0 5px;overflow:hidden;white-space:nowrap;' + (can ? "cursor:pointer;" : "") + 'box-shadow:' + (bad ? "0 0 0 2px #7f1d1d,0 0 0 4px #fecaca" : sl2 ? "0 0 0 2px #9a3412" : sh2 ? "0 0 0 3px #14532d" : "0 1px 2px rgba(0,0,0,.2)") + '">' + (bad ? '⚠ ' : sl2 ? '≈ ' : sh2 ? '↔ 겹침 ' : '') + '<b>' + esc(_bsBase(r.item)) + '</b> ' + _bsW(r.doo) + (r.split ? '(나눔)' : '') + ' · ' + _bsMS(r.dry) + '~' + _bsMS(r.walk) + '</div>'; });
    h += '</div></div>';
  });
  // 구역 목록에 없는 위치 · 보류
  var known = {}; zones.forEach(function(z){ known[_bsZK(z.nm)] = 1; });
  var other = live.filter(function(r){ return !r.parts.length || r.parts.some(function(p){ return !known[_bsZK(p.loc)]; }); }), hold = rows.filter(function(r){ return r.hold; });
  h += '</div></div>';
  if(other.length) h += '<div style="font-size:12px;margin-top:6px;color:#a16207">구역이 없거나 목록에 없는 위치: ' + other.map(function(r){ return esc(r.loc || "위치 없음") + ' ' + esc(_bsLbl(r.item)) + ' ' + _bsMS(r.dry) + '~' + _bsMS(r.walk); }).join(" · ") + '</div>';
  if(hold.length) h += '<div style="font-size:12px;margin-top:4px;color:#7c3aed">🧊 널기 보류(얼려 둠): ' + hold.map(function(r){ return esc(_bsLbl(r.item)) + ' ' + _bsW(r.qty) + '개' + (r.loc ? ' (' + esc(r.loc) + ')' : ''); }).join(" · ") + '</div>';
  h += '<div class="mut" style="font-size:11.5px;margin-top:6px">색: <span style="color:#16a34a">■ 최대 안</span> · <span style="color:#f59e0b">■ ≈ 살짝 넘침(' + Math.round(BS_SLIGHT * 100) + '% 이내 · 널 수 있겠음)</span> · <span style="color:#dc2626">■ ⚠ 넘침</span> · <span style="color:#94a3b8">■ 걷음</span> · <b style="color:#14532d">↔ 겹침</b> = 같은 구역에 같이 걸림(진한 테두리) · 빨간 점선 = 오늘</div></div>';
  setTimeout(function(){ var b = document.getElementById("bsGanttBox"); if(b && t >= st) b.scrollLeft = Math.max(0, X(sel || t) - 220); }, 0);
  return h;
}

// ════════ 📝 발주 ════════
function _bsOrdBox(){
  var S = _bsS(), O = S.ord || {}, ids = Object.keys(O).sort(function(a, b){ return String(O[b].dt).localeCompare(String(O[a].dt)); }), can = _bsCan();
  var legacy = Object.keys(S.items || {}).filter(function(k){ return _bsN(S.items[k].order); }), pr = _bsPrOn();
  var Pc = function(kind, id, q){ if(!pr) return ""; var p = _bsPr(kind, id), c = '<td style="padding:6px;border-bottom:1px solid #f1f5f9;text-align:right;white-space:nowrap;background:#fffbeb'; return c + '">' + (can ? _bsPrInp(kind, id) : (p ? _bsWon(p) : "")) + '</td>' + c + ';font-weight:800;color:#b45309">' + (p ? _bsWon(p * _bsN(q)) : "") + '</td>'; };
  var h = '<div class="card" style="margin-bottom:10px"><div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px"><b>📝 발주</b> <span class="mut" style="font-size:12px">몇 미를 몇 개 시켰는지 — 품목별 총 발주·거래처 남은에 바로 반영</span>' + (can ? _bsB("#7c3aed", "+ 발주 넣기", "bsOrdEdit('')", "padding:8px 16px") : "") + '</div>';
  if(!ids.length && !legacy.length) return h + '<div class="mut" style="padding:12px;text-align:center">아직 발주가 없어요</div></div>';
  h += _bsPayBox() + '<div style="overflow-x:auto;margin-top:8px"><table style="width:100%;border-collapse:collapse;font-size:13px;min-width:' + (pr ? 760 : 520) + 'px"><thead><tr style="background:#f5f3ff"><th style="padding:6px;text-align:left">발주일</th><th style="text-align:left">품목</th><th style="text-align:left">품명</th><th style="text-align:right">발주 수량</th><th style="text-align:right">두름</th>' + (pr ? '<th style="text-align:right">🔒 단가 (상자당)</th><th style="text-align:right;padding-right:6px">🔒 금액</th>' : '') + '<th style="text-align:left">거래처</th><th style="text-align:left">메모</th><th></th></tr></thead><tbody>';
  ids.forEach(function(id){ var o = O[id], it = (S.items || {})[o.item] || {};
    h += '<tr><td style="padding:6px;border-bottom:1px solid #f1f5f9">' + _bsDH(o.dt || "") + '</td><td style="padding:6px;border-bottom:1px solid #f1f5f9;font-weight:800">' + esc(_bsLbl(o.item)) + '</td><td style="padding:6px;border-bottom:1px solid #f1f5f9">' + esc(it.nm || "") + '</td><td style="padding:6px;border-bottom:1px solid #f1f5f9;text-align:right"><b>' + _bsW(o.qty) + '</b></td><td style="padding:6px;border-bottom:1px solid #f1f5f9;text-align:right;color:#7c3aed;font-weight:700">' + _bsW(_bsDoo(o.item, o.qty)) + '</td>' + Pc("ord", id, o.qty) + '<td style="padding:6px;border-bottom:1px solid #f1f5f9;font-size:12.5px">' + esc(o.from || "") + '</td><td style="padding:6px;border-bottom:1px solid #f1f5f9;font-size:12px;color:#475569">' + esc(o.note || "") + '</td><td style="padding:6px;border-bottom:1px solid #f1f5f9;text-align:center">' + (can ? _bsB("#2563eb", "수정", "bsOrdEdit('" + id + "')", "padding:3px 9px") : "") + '</td></tr>'; });
  legacy.forEach(function(k){ h += '<tr style="color:#64748b"><td style="padding:6px;border-bottom:1px solid #f1f5f9">(엑셀)</td><td style="padding:6px;border-bottom:1px solid #f1f5f9;font-weight:800">' + esc(k) + '</td><td style="padding:6px;border-bottom:1px solid #f1f5f9">' + esc(S.items[k].nm || "") + '</td><td style="padding:6px;border-bottom:1px solid #f1f5f9;text-align:right">' + _bsW(S.items[k].order) + '</td><td style="padding:6px;border-bottom:1px solid #f1f5f9;text-align:right">' + _bsW(_bsDoo(k, S.items[k].order)) + '</td>' + Pc("items", k, S.items[k].order) + '<td style="padding:6px;border-bottom:1px solid #f1f5f9"></td><td style="padding:6px;border-bottom:1px solid #f1f5f9;font-size:12px">엑셀에서 가져온 발주</td><td></td></tr>'; });
  return h + '</tbody></table></div></div>' + _bsSupBox();
}
function _bsSupBox(){
  var L = _bsSup(); if(!L.length) return ""; var pr = _bsPrOn(), PY = pr ? _bsPay().rows : {}, sum = {};
  if(pr) L.forEach(function(r){ var y = PY[r.from + "\u0001" + r.k], z = sum[r.from] = sum[r.from] || { ord: 0, left: 0 }; z.ord += y.ord; z.left += y.left; });
  var h = '<div class="card" style="margin-bottom:10px"><b>🏢 거래처별 발주 · 입고</b> <span class="mut" style="font-size:12px">— 어느 업체에 몇 미·몇 kg 을 시켰고 얼마나 들어왔는지</span><div style="overflow-x:auto;margin-top:8px"><table style="width:100%;border-collapse:collapse;font-size:13px;min-width:560px"><thead><tr style="background:#eff6ff"><th style="padding:6px;text-align:left">거래처</th><th style="text-align:left">품목</th><th style="text-align:right">발주</th><th style="text-align:right">입고</th><th style="text-align:right">남은</th><th style="text-align:right">발주 두름</th>' + (pr ? '<th style="text-align:right">🔒 발주 금액</th><th style="text-align:right">🔒 들어올 금액</th>' : '') + '<th style="text-align:center">상태</th></tr></thead><tbody>';
  var last = "";
  L.forEach(function(r){ var st = r.inq > r.order ? ['더 들어옴 ' + _bsW(r.inq - r.order), "#ea580c"] : r.inq === r.order ? ["다 들어옴", "#16a34a"] : r.inq ? ['덜 들어옴', "#2563eb"] : ["아직", "#64748b"];
    h += '<tr style="' + (r.from !== last ? "border-top:2px solid #cbd5e1;" : "") + (r.inq > r.order ? "background:#fff7ed" : "") + '"><td style="padding:6px;font-weight:800">' + (r.from !== last ? esc(r.from) + (pr && sum[r.from].ord ? '<div style="font-size:11.5px;color:#b45309;white-space:nowrap">발주 ' + _bsMan(sum[r.from].ord) + '</div><div style="font-size:11.5px;color:#dc2626;white-space:nowrap">들어올 것 ' + _bsMan(sum[r.from].left) + '</div>' : '') : '') + '</td><td style="padding:6px"><b>' + esc(_bsBase(r.k)) + '</b> · ' + _bsKg(r.k) + 'kg</td><td style="padding:6px;text-align:right">' + _bsW(r.order) + '</td><td style="padding:6px;text-align:right">' + _bsW(r.inq) + '</td><td style="padding:6px;text-align:right;font-weight:800;color:' + (r.left < 0 ? "#ea580c" : r.left ? "#0e7490" : "#94a3b8") + '">' + _bsW(r.left) + '</td><td style="padding:6px;text-align:right;color:#7c3aed;font-weight:700">' + _bsW(_bsDoo(r.k, r.order)) + '</td>' + (pr ? (function(y){ return '<td style="padding:6px;text-align:right;color:#b45309;font-weight:700">' + (y.ord ? _bsWon(y.ord) : "") + '</td><td style="padding:6px;text-align:right;color:#dc2626;font-weight:700">' + (y.left ? _bsWon(y.left) : "") + '</td>'; })(PY[r.from + "\u0001" + r.k]) : '') + '<td style="padding:6px;text-align:center"><span style="background:' + st[1] + ';color:#fff;border-radius:9px;padding:1px 8px;font-size:11.5px;font-weight:700">' + st[0] + '</span></td></tr>';
    last = r.from; });
  return h + '</tbody></table></div></div>';
}
function bsOrdEdit(id){
  var S = _bsS(), o = id ? S.ord[id] : { dt: _bsToday(), item: "", qty: "", note: "" }, it = (S.items || {})[o.item] || {};
  var items = _bsSummary().map(function(r){ return r.k; });
  var F = function(lb, k, v, typ, ex){ return '<label style="font-size:13px">' + lb + '<input id="bo_' + k + '" type="' + (typ || "text") + '" value="' + esc(v == null ? "" : v) + '" ' + (ex || "") + ' style="width:100%;padding:7px;border:1px solid #cbd5e1;border-radius:6px;box-sizing:border-box;font-size:14px"></label>'; };
  var h = '<h3 style="margin:0 0 10px">📝 ' + (id ? "발주 고치기" : "발주 넣기") + ' <span class="mut" style="font-size:12px">' + BS.cur + ' 시즌</span><button class="btn" style="background:#475569;float:right" onclick="closePopup()">닫기</button></h3><div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">';
  h += F("발주일", "dt", o.dt, "date") + F("미수 (예: 27미, 24미가문)", "item", o.item ? _bsBase(o.item) : "", "text", 'list="boItems" oninput="_bsOrdItem()"');
  h += F("상자 kg (같은 미수라도 kg 다르면 따로 셈)", "kg", o.item ? _bsKg(o.item) : "", "number", 'step="0.1" inputmode="decimal" oninput="_bsOrdItem()"') + F("발주 수량 (개)", "qty", o.qty, "number", 'inputmode="numeric" oninput="_bsOrdItem()"') + '<div id="boDoo" style="margin:-4px 0 8px;font-weight:800;color:#7c3aed"></div>' + F("거래처", "from", o.from || "", "text", 'list="boFroms" placeholder="예: 대영물산"') + F("메모", "note", o.note);
  if(_bsPrOn()) h += F("🔒 단가 (상자당 원 · 관리자만 보임)", "price", id && _bsPr("ord", id) ? _bsWon(_bsPr("ord", id)) : "", "text", 'inputmode="numeric" data-won oninput="setTimeout(_bsOrdItem,0)" placeholder="대충이라도 적어 두세요"') + '<div id="boAmt" style="align-self:end;padding-bottom:8px;font-weight:800;color:#b45309"></div>';
  h += '</div>' + _bsFromList("boFroms") + '<div id="boKey" style="margin-top:8px;font-size:13px"></div>';
  var bases = {}; items.forEach(function(k){ bases[_bsBase(k)] = 1; });
  h += '<datalist id="boItems">' + Object.keys(bases).map(function(k){ return '<option value="' + esc(k) + '">'; }).join("") + '</datalist>';
  h += '<div id="boNew" style="display:none;margin-top:10px;background:#f5f3ff;border-radius:8px;padding:8px 10px"><div style="font-size:12.5px;font-weight:700;color:#6d28d9;margin-bottom:6px">새 품목이에요 — 원료 품명도 넣어 두면 좋아요 (선택)</div>' + F("원료 품명", "nm", it.nm || "", "text", 'placeholder="마오가, 생마소오가..."') + '</div>';
  h += '<div style="display:flex;justify-content:space-between;margin-top:12px">' + (id ? _bsB("#dc2626", "🗑 삭제", "bsOrdDel('" + id + "')") : "<span></span>") + '<span style="display:inline-flex;gap:6px">' + _bsB("#475569", "닫기", "closePopup()", "padding:9px 18px;font-size:14px") + _bsB("#16a34a", "💾 저장", "bsOrdSave('" + (id || "") + "')", "padding:9px 24px") + '</span>' + '</div>';
  openPopup(h, 520); _bsOrdItem();
}
function _bsOrdItem(){
  var i = document.getElementById("bo_item"), g = document.getElementById("bo_kg"), b = document.getElementById("boNew"), t = document.getElementById("boKey"); if(!i) return;
  var base = i.value.trim(), kg = _bsN(g && g.value);
  if(g && !g.value && base){ var ex = (_bsS().items || {})[base]; if(ex && ex.kg){ g.value = ex.kg; kg = _bsN(ex.kg); } }
  var key = base ? _bsItemKey(base, kg) : "", isNew = key && !(_bsS().items || {})[key];
  if(b) b.style.display = isNew ? "" : "none";
  var q = document.getElementById("bo_qty"), dd = document.getElementById("boDoo"); if(dd) dd.innerHTML = key && q && _bsN(q.value) ? '= <b>' + _bsW(_bsDoo(key, q.value)) + '두름</b> <span style="font-weight:400;color:#64748b;font-size:12px">(수량 × 미수 ÷ 10)</span>' : '';
  var pe = document.getElementById("bo_price"), am = document.getElementById("boAmt"); if(pe && am){ var pv = _bsN(pe.value), qv = _bsN(q && q.value); am.innerHTML = pv ? (qv ? '= ' + _bsWon(pv * qv) + '원 <span style="font-size:12px">(' + _bsMan(pv * qv) + ')</span>' : '') + (kg ? '<div style="font-weight:400;color:#64748b;font-size:12px">kg당 ' + _bsWon(pv / kg) + '원</div>' : '') : ''; }
  if(t) t.innerHTML = key ? (isNew ? '🆕 새 품목 <b>' + esc(_bsBase(key)) + (kg ? ' · ' + kg + 'kg' : '') + '</b> 로 따로 세요' : '→ <b>' + esc(_bsLbl(key)) + '</b> 에 더해요') : '';
}
function bsOrdSave(id){
  var g = function(k){ var e = document.getElementById("bo_" + k); return e ? e.value.trim() : ""; }, kg = _bsN(g("kg"));
  var v = { dt: g("dt"), item: g("item") ? _bsItemKey(g("item"), kg) : "", qty: _bsN(g("qty")), from: g("from"), note: g("note") };
  if(!v.dt || !v.item || !v.qty) return toast("발주일·미수·수량을 넣어 주세요", true);
  if(!kg) return toast("상자 kg 을 넣어 주세요 (같은 미수라도 kg 따라 따로 세요)", true);
  if(!_bsMi(v.item)) return toast("품목은 숫자(미수)로 시작해야 해요 (예: 27미)", true);
  if(/[.#$\[\]\/]/.test(v.item)) return toast("품목 이름에 . # $ [ ] / 는 못 써요", true);
  var prE = _bsPrOn() ? document.getElementById("bo_price") : null, prV = prE ? _bsN(prE.value) : 0; if(prV < 0) return toast("단가를 확인해 주세요", true);
  var S = BS.ALL[BS.cur], key = id || _bsRef("ord").push().key, up = {}, newItem = !(S.items || {})[v.item];
  up["ord/" + key] = v; if(newItem) up["items/" + v.item] = { nm: g("nm"), kg: kg, order: 0, real: "" };
  _bsRef().update(up).then(function(){ S.ord = S.ord || {}; S.ord[key] = v; if(newItem){ S.items = S.items || {}; S.items[v.item] = up["items/" + v.item]; } closePopup(); toast("발주 저장했어요 — " + _bsBase(v.item) + " · " + kg + "kg " + _bsW(v.qty) + "개"); _bsPubSync(); draw();
      if(prE && prV !== _bsPr("ord", key)) _bsPrSet("ord", key, prV).then(function(){ draw(); }).catch(function(e){ toast("발주는 저장됐는데 단가 저장 실패: " + e.message, true); }); })
    .catch(function(e){ toast("저장 실패: " + e.message, true); });
}
function bsOrdDel(id){ var o = _bsS().ord[id]; if(!confirm(o.dt + " " + o.item + " " + _bsW(o.qty) + "개 발주를 지울까요?")) return; _bsRef("ord/" + id).remove().then(function(){ delete BS.ALL[BS.cur].ord[id]; if(_bsPrOn() && ((BS.PR[BS.cur] || {}).ord || {})[id] != null) fbDb.ref("/busePrice/" + BS.cur + "/ord/" + id).remove().then(function(){ delete BS.PR[BS.cur].ord[id]; }).catch(function(){}); closePopup(); toast("지웠어요"); draw(); }); }

// ════════ 📨 거래처 입고 양식 (로그인 없이 링크로) ════════
var BS_PUB = null, BS_PUB_S = "";
function _bsPubUrl(){ try { return location.href.split("?")[0].split("#")[0].replace(/[^\/]*$/, "") + "buse-in.html"; } catch(e){ return "buse-in.html"; } }
// 양식에 보여 줄 시즌·품목 목록 (누구나 읽는 칸)
function _bsPubSync(){
  if(!_bsCan() || !BS.cur || typeof fbDb === "undefined" || _bsIsVer(BS.cur)) return;
  var cfg = { season: BS.cur, items: _bsSummary().map(function(r){ return { k: r.k, nm: r.nm, kg: r.kg }; }), froms: _bsFroms(), at: new Date().toISOString() };
  fbDb.ref("/busePubCfg").set(cfg).catch(function(){});
}
function _bsPubLoad(){
  if(BS_PUB_S === BS.cur || typeof fbDb === "undefined") return; BS_PUB_S = BS.cur;
  fbDb.ref("/busePub/" + BS.cur).once("value").then(function(s){ BS_PUB = s.val() || {}; if(CTAB === "bsStock") draw(); }).catch(function(){ BS_PUB = {}; });
  _bsPubSync();
}
function _bsPubBox(){
  _bsPubLoad(); if(!BS_PUB) return "";
  var ids = Object.keys(BS_PUB).filter(function(k){ return !BS_PUB[k].done; }).sort(function(a, b){ return String(BS_PUB[a].at).localeCompare(String(BS_PUB[b].at)); });
  if(!ids.length) return "";
  var can = _bsCan(), h = '<div class="card" style="margin-bottom:10px;border:2px solid #7c3aed;background:#faf5ff"><div style="font-weight:800;color:#6d28d9;margin-bottom:6px">📨 거래처에서 보낸 입고 ' + ids.length + '건 — 실제 들어온 수량을 확인하고 넣어 주세요</div>';
  ids.forEach(function(k){ var x = BS_PUB[k];
    h += '<div style="background:#fff;border:1px solid #ddd6fe;border-radius:8px;padding:8px 10px;margin-bottom:6px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap"><div style="font-size:13px"><b>' + _bsDH(x.dt) + '</b> · ' + esc(x.from || "") + (x.car ? ' · 🚚 ' + esc(x.car) : '') + '<div>' + (x.lines || []).map(function(l){ return '<b>' + esc(_bsLbl(l.item)) + '</b> ' + _bsW(l.qty) + '개'; }).join(" · ") + '</div>' + (x.memo ? '<div class="mut" style="font-size:12px">' + esc(x.memo) + '</div>' : '') + '</div>';
    h += '<div style="display:flex;gap:4px">' + (x.photo ? _bsB("#475569", "📷 사진", "bsPubPhoto('" + k + "')") : "") + (can ? _bsB("#16a34a", "✅ 확인하고 입고", "bsPubOk('" + k + "')") + _bsB("#dc2626", "✕", "bsPubDel('" + k + "')") : "") + '</div></div>'; });
  return h + '</div>';
}
// 양식에 적은 이름 → 등록된 거래처 (예: '대영물산 김○○' → '대영물산')
function _bsFromGuess(f){ f = String(f || "").trim(); var L = _bsFroms(); if(L.indexOf(f) >= 0) return f; var hit = L.filter(function(x){ return f.indexOf(x) >= 0 || x.indexOf(f) >= 0; }).sort(function(a, b){ return b.length - a.length; })[0]; return hit || f; }
function bsPubPhoto(k){ openPopup('<div style="text-align:right"><button class="btn" style="background:#475569" onclick="closePopup()">닫기</button></div><img src="' + BS_PUB[k].photo + '" style="max-width:100%;max-height:75vh;display:block;margin:8px auto">', 720); }
function bsPubOk(k){
  var x = BS_PUB[k], h = '<h3 style="margin:0 0 6px">✅ 입고 확인 <button class="btn" style="background:#475569;float:right" onclick="closePopup()">닫기</button></h3><div style="font-size:13px;margin-bottom:8px">' + _bsDH(x.dt) + ' · ' + esc(x.from || "") + (x.car ? ' · 🚚 ' + esc(x.car) : '') + '</div>';
  h += '<label style="font-size:13px">입고일 <input id="bp_dt" type="date" value="' + esc(x.dt) + '" style="padding:6px;border:1px solid #cbd5e1;border-radius:6px"></label> <label style="font-size:13px;margin-left:8px">거래처 <input id="bp_from" value="' + esc(_bsFromGuess(x.from)) + '" list="bpFroms" style="width:150px;padding:6px;border:1px solid #cbd5e1;border-radius:6px;font-weight:700"></label>' + _bsFromList("bpFroms") + '<div class="mut" style="font-size:11.5px;margin-top:2px">양식에 적은 이름: ' + esc(x.from || "") + ' — 발주 업체 이름과 같게 맞춰 주세요</div><table style="width:100%;border-collapse:collapse;font-size:13.5px;margin-top:8px"><tr style="background:#f5f3ff"><th style="padding:6px;text-align:left">품목</th><th style="text-align:right">거래처가 보낸 수량</th><th style="text-align:right">실제 받은 수량</th></tr>';
  (x.lines || []).forEach(function(l, i){ h += '<tr><td style="padding:6px"><input class="bpI" value="' + esc(l.item) + '" list="bpItems" style="width:110px;padding:5px;border:1px solid #cbd5e1;border-radius:5px;font-weight:700"></td><td style="text-align:right">' + _bsW(l.qty) + '</td><td style="text-align:right"><input class="bpQ" data-sent="' + _bsN(l.qty) + '" type="number" value="' + _bsN(l.qty) + '" style="width:100px;padding:5px;border:1px solid #cbd5e1;border-radius:5px;text-align:right"></td></tr>'; });
  h += '</table><datalist id="bpItems">' + _bsSummary().map(function(r){ return '<option value="' + esc(r.k) + '">' + esc(_bsLbl(r.k)) + '</option>'; }).join("") + '</datalist><div class="mut" style="font-size:12px;margin-top:6px">실제로 센 수량이 다르면 고쳐서 넣으세요 (차이는 비고에 남아요)</div>';
  h += '<div style="text-align:right;margin-top:12px">' + '<span style="display:inline-flex;gap:6px">' + _bsB("#475569", "닫기", "closePopup()", "padding:9px 18px;font-size:14px") + _bsB("#16a34a", "💾 입고로 넣기", "bsPubSave('" + k + "')", "padding:9px 22px") + '</span>' + '</div>';
  openPopup(h, 520);
}
function bsPubSave(k){
  var x = BS_PUB[k], dt = document.getElementById("bp_dt").value || x.dt, from = (document.getElementById("bp_from") || {}).value || x.from || "", S = BS.ALL[BS.cur], up = {}, made = [], diffs = [];
  var I = document.querySelectorAll(".bpI"), Q = document.querySelectorAll(".bpQ");
  for(var i = 0; i < Q.length; i++){
    var item = I[i].value.trim(), q = _bsN(Q[i].value), sent = _bsN(Q[i].getAttribute("data-sent")); if(!item || !q) continue;
    if(/[.#$\[\]\/]/.test(item)) return toast("품목 이름에 . # $ [ ] / 는 못 써요", true);
    var key = _bsRef("inb").push().key, note = "양식 신고" + (x.car ? " · " + x.car : "") + (q !== sent ? " · 보낸 " + _bsW(sent) + " → 받은 " + _bsW(q) : "");
    if(q !== sent) diffs.push(item + " " + _bsW(q - sent));
    up["inb/" + key] = { dt: dt, item: item, qty: q, from: from.trim(), note: (note + (x.from && x.from !== from ? " · 적은 이름 " + x.from : "")).trim(), pub: k }; made.push(key);
    if(!(S.items || {})[item] && !up["items/" + item]) up["items/" + item] = { nm: "", kg: 8.8, order: 0, real: "" };
  }
  if(!made.length) return toast("넣을 수량이 없어요", true);
  showLoading("저장 중...");
  _bsRef().update(up).then(function(){
    return fbDb.ref("/busePub/" + BS.cur + "/" + k).update({ done: true, doneAt: new Date().toISOString(), doneBy: CID || "", inb: made.join(",") });
  }).then(function(){
    hideLoading(); S.inb = S.inb || {}; S.items = S.items || {};
    Object.keys(up).forEach(function(p){ var a = p.split("/"); S[a[0]][a[1]] = up[p]; });
    x.done = true; closePopup(); toast("입고 " + made.length + "줄 넣었어요" + (diffs.length ? " · 차이: " + diffs.join(", ") : "")); draw();
  }).catch(function(e){ hideLoading(); toast("저장 실패: " + e.message, true); });
}
function bsPubDel(k){ if(!confirm("이 신고를 지울까요? (입고로 안 넣고 버림)")) return; fbDb.ref("/busePub/" + BS.cur + "/" + k).remove().then(function(){ delete BS_PUB[k]; toast("지웠어요"); draw(); }); }
function bsPubLink(){
  _bsPubSync();
  var u = _bsPubUrl(), qr = "";
  try { if(typeof qrcode === "function"){ var q = qrcode(0, "M"); q.addData(u); q.make(); qr = q.createSvgTag({ cellSize: 6, margin: 2 }); } } catch(e){}
  var h = '<h3 style="margin:0 0 6px">📨 거래처 입고 양식 <button class="btn" style="background:#475569;float:right" onclick="closePopup()">닫기</button></h3><div style="font-size:13px;color:#475569;margin-bottom:10px">거래처(보내는 쪽)에서 <b>로그인 없이</b> 이 링크로 열어 보낸 날짜·품목·수량을 적어요. 들어온 신고는 <b>원료 입고·재고</b> 위에 뜨고, 직원이 실제 받은 수량을 확인해서 넣어요.</div>';
  h += '<div style="text-align:center">' + (qr || '<div class="mut">QR 을 못 만들었어요 (인터넷 확인)</div>') + '</div><div style="background:#f1f5f9;border-radius:6px;padding:8px;font-size:12.5px;word-break:break-all;margin-top:8px">' + esc(u) + '</div>';
  h += '<div style="display:flex;gap:6px;justify-content:center;margin-top:10px">' + _bsB("#2563eb", "📋 링크 복사", "navigator.clipboard&&navigator.clipboard.writeText('" + esc(u) + "').then(function(){toast('복사했어요')})") + _bsB("#0e7490", "🔗 열어 보기", "window.open('" + esc(u) + "','_blank')") + '</div><div class="mut" style="font-size:11.5px;margin-top:8px;text-align:center">양식에는 지금 시즌(' + BS.cur + ') 품목 목록만 보여요. 보낸 사람은 기록을 볼 수도 고칠 수도 없어요(보내기만).</div>';
  openPopup(h, 460);
}

// ════════ 📤 엑셀 가져오기 · 📄 빈 양식 ════════
//   읽는 모양: ① 원래 '부세입출고작업현황표'(작업순서표 · 현황+오른쪽 요약표 · 전개도)  ② 이 시스템 '엑셀로 받기'·'빈 양식'
//   칸은 제목 글자로 찾음(띄어쓰기·줄바꿈 무시) — 칸 순서가 달라도 됨
function _bsXv(v){   // ExcelJS 칸 값 → 글자/숫자/날짜
  if(v == null) return "";
  if(v instanceof Date) return v;
  if(typeof v === "object"){ if(v.result !== undefined) return _bsXv(v.result); if(v.richText) return v.richText.map(function(t){ return t.text; }).join(""); if(v.text != null) return String(v.text); if(v.error) return ""; }
  return v;
}
function _bsXd(v){   // 날짜 → YYYY-MM-DD
  v = _bsXv(v); if(v === "" || v == null) return "";
  if(v instanceof Date) return v.getUTCFullYear() + "-" + ("0" + (v.getUTCMonth() + 1)).slice(-2) + "-" + ("0" + v.getUTCDate()).slice(-2);
  if(typeof v === "number" && v > 30000 && v < 80000){ var d = new Date(Math.round((v - 25569) * 86400000)); return _bsXd(d); }
  var m = /(\d{4})\s*[.\-\/년]\s*(\d{1,2})\s*[.\-\/월]\s*(\d{1,2})/.exec(String(v));
  return m ? m[1] + "-" + ("0" + m[2]).slice(-2) + "-" + ("0" + m[3]).slice(-2) : "";
}
function _bsXn(v){ v = _bsXv(v); return typeof v === "number" ? v : _bsN(String(v).replace(/[^\d.\-]/g, "")); }
function _bsXs(v){ v = _bsXv(v); return v instanceof Date ? _bsXd(v) : String(v == null ? "" : v).trim(); }
function _bsHk(v){ return _bsXs(v).replace(/[\s\n\r]/g, ""); }
// 한 줄에서 제목 찾기: 필드 → [가능한 제목들] (처음 나온 칸)
function _bsHdr(ws, r, spec, from){
  var row = ws.getRow(r), map = {}, n = ws.columnCount || 30;
  for(var c = from || 1; c <= n; c++){ var t = _bsHk(row.getCell(c).value); if(!t) continue;
    Object.keys(spec).forEach(function(f){ if(map[f] == null && spec[f].indexOf(t) >= 0) map[f] = c; }); }
  return map;
}
function _bsFindRow(ws, need, spec, maxR){ for(var r = 1; r <= Math.min(maxR || 6, ws.rowCount); r++){ var m = _bsHdr(ws, r, spec); if(need.every(function(f){ return m[f] != null; })) return { r: r, m: m }; } return null; }
var BS_XH = {
  work: { thaw: ["해동일자", "해동일"], dry: ["건조일자", "건조일", "너는날"], item: ["품목"], kg: ["상자kg", "상자키로", "키로수"], nm: ["품명"], qty: ["수량"], dur: ["건조기간", "건조일수"], loc: ["작업라인(위치)", "작업라인", "작업위치", "위치"], note: ["비고", "비고(예상)"] },
  inb: { dt: ["일자", "날짜", "입고일"], item: ["품목"], kg: ["상자kg"], qty: ["가문입고수량", "입고수량", "가문입고"], from: ["거래처", "보낸곳"], note: ["비고", "내용"] },
  items: { item: ["품목"], nm: ["품명"], kg: ["상자kg", "키로수", "키로"], order: ["총발주수량", "총발주", "발주수량"], real: ["실재고파악", "실재고"], price: ["발주단가", "단가", "상자당단가"] },
  zones: { nm: ["구역"], cap: ["두름가능수", "두름가능", "최대두름", "두름가능수(최대)"] }
};
function _bsParseWb(wb, fname){
  var out = { work: [], inb: [], items: {}, price: {}, hasPrice: false, zones: [], warn: [], season: "", sheets: [] }, it = out.items;
  var m = /(20\d\d)\s*년/.exec(fname || "") || /(20\d\d)/.exec(fname || ""); if(m) out.season = m[1];
  wb.worksheets.forEach(function(ws){
    var nm = ws.name, used = false;
    // 품목 요약 (원래 현황 오른쪽 · 품목 시트)
    var hi = _bsFindRow(ws, ["item", "order"], BS_XH.items, 4);
    if(hi){
      var mi = hi.m, ic = mi.item; // 요약표 '품목' 칸은 '총 발주' 왼쪽에 있는 품목 칸
      var row = ws.getRow(hi.r); for(var c = mi.order; c >= 1; c--){ if(BS_XH.items.item.indexOf(_bsHk(row.getCell(c).value)) >= 0){ ic = c; break; } }
      var nmC = null, kgC = null, rlC = null, prC = null; for(var c2 = ic; c2 <= (ws.columnCount || 30); c2++){ var t = _bsHk(row.getCell(c2).value); if(nmC == null && BS_XH.items.nm.indexOf(t) >= 0) nmC = c2; if(kgC == null && BS_XH.items.kg.indexOf(t) >= 0) kgC = c2; if(rlC == null && BS_XH.items.real.indexOf(t) >= 0) rlC = c2; if(prC == null && BS_XH.items.price.indexOf(t) >= 0) prC = c2; }
      if(prC) out.hasPrice = true;
      var addP = function(key, q, p){ if(!prC || !(p > 0)) return; var o = out.price[key] || (out.price[key] = { q: 0, amt: 0 }); o.q += q || 1; o.amt += (q || 1) * p; };
      for(var r = hi.r + 1; r <= ws.rowCount; r++){ var R2 = ws.getRow(r), k = _bsXs(R2.getCell(ic).value);
        if(!k || !/^\d+\s*미/.test(k)) continue;
        if(/[.#$\[\]\/]/.test(k)){ out.warn.push(nm + " " + r + "줄 품목 '" + k + "' 에 . # $ [ ] / 가 있어 뺐어요"); continue; }
        var real = rlC ? _bsXv(R2.getCell(rlC).value) : "", kg0 = kgC ? _bsXn(R2.getCell(kgC).value) : 0, ord0 = _bsXn(R2.getCell(mi.order).value), key = k, pr0 = prC ? _bsXn(R2.getCell(prC).value) : 0;
        // 같은 미수가 또 나오면: kg 같으면 발주 더하기, kg 다르면 따로 품목 (27미·8_2kg)
        if(it[k] && (!kg0 || !it[k].kg || _bsN(it[k].kg) === kg0)){ it[k].order += ord0; addP(k, ord0, pr0); continue; }
        if(it[k]){ key = _bsBase(k) + "·" + String(kg0).replace(".", "_") + "kg"; if(it[key]){ it[key].order += ord0; addP(key, ord0, pr0); continue; } }
        addP(key, ord0, pr0);
        it[key] = { nm: nmC ? _bsXs(R2.getCell(nmC).value) : "", kg: kg0, order: ord0, real: real === "" || real == null ? "" : _bsXn(real) }; }
      used = true;
    }
    // 작업순서표
    var hw = _bsFindRow(ws, ["thaw", "dry", "item", "qty"], BS_XH.work, 4);
    if(hw && out.work.length) hw = null;   // 작업은 첫 작업 시트에서만 (엑셀로 받기의 '걷는순서' 시트는 같은 내용이라 건너뜀)
    if(hw){ var w = hw.m;
      for(var r3 = hw.r + 1; r3 <= ws.rowCount; r3++){ var R3 = ws.getRow(r3), item = _bsXs(R3.getCell(w.item).value), qty = _bsXn(R3.getCell(w.qty).value);
        if(!item || !qty) continue;
        var th = _bsXd(R3.getCell(w.thaw).value), dr = _bsXd(R3.getCell(w.dry).value);
        if(!th || !dr){ out.warn.push(nm + " " + r3 + "줄: 해동일·건조일이 날짜가 아니라 뺐어요 (" + item + ")"); continue; }
        if(dr < th){ out.warn.push(nm + " " + r3 + "줄: 건조일(" + dr + ")이 해동일(" + th + ")보다 빨라서 뺐어요 (" + item + ") — 엑셀에서 날짜 고친 뒤 다시 올려 주세요"); continue; }
        var loc = w.loc ? _bsXs(R3.getCell(w.loc).value) : "", locs = null; if(loc === "0") loc = "";
        var pcs = loc.split(/\s*[·,\/]\s*/).filter(function(x){ return x; });   // '마당1(1000)·마당2(860)' → 여러 구역
        if(pcs.length > 1){ locs = pcs.map(function(x){ var m2 = /^(.*?)\s*\(([\d.]+)\)$/.exec(x); return m2 ? { loc: m2[1].trim(), doo: _bsN(m2[2]) } : { loc: x.trim(), doo: 0 }; }); loc = locs.map(function(x){ return x.loc; }).join("·"); }
        else loc = loc.replace(/\s*\([\d.]+\)$/, "");
        out.work.push({ thaw: th, dry: dr, item: item, kg: w.kg ? _bsXn(R3.getCell(w.kg).value) : 0, nm: w.nm ? _bsXs(R3.getCell(w.nm).value) : "", qty: qty, dur: w.dur ? Math.max(0, Math.round(_bsXn(R3.getCell(w.dur).value))) : 0, loc: loc, locs: locs, note: w.note ? _bsXs(R3.getCell(w.note).value) : "", _r: nm + " " + r3 + "줄" }); }
      used = true;
    }
    // 입고 (원래 현황 왼쪽 · 현황 시트)
    var hn = _bsFindRow(ws, ["dt", "item", "qty"], BS_XH.inb, 4);
    if(hn && !hw){ var b = hn.m;
      for(var r4 = hn.r + 1; r4 <= ws.rowCount; r4++){ var R4 = ws.getRow(r4), q = _bsXn(R4.getCell(b.qty).value), it4 = _bsXs(R4.getCell(b.item).value);
        if(!q || !it4) continue; var d4 = _bsXd(R4.getCell(b.dt).value);
        if(!d4){ out.warn.push(nm + " " + r4 + "줄: 입고 날짜가 날짜가 아니라 뺐어요"); continue; }
        out.inb.push({ dt: d4, item: it4, kg: b.kg ? _bsXn(R4.getCell(b.kg).value) : 0, qty: q, from: b.from ? _bsXs(R4.getCell(b.from).value) : "", note: b.note ? _bsXs(R4.getCell(b.note).value).replace(/^입고\s*/, "") : "", _r: nm + " " + r4 + "줄" }); }
      used = true;
    }
    // 구역 (전개도 · 구역 시트) — '구역' 칸 오른쪽이 '두름 가능 수'
    for(var r5 = 1; r5 <= Math.min(ws.rowCount, 60) && !out.zones.length; r5++){ var R5 = ws.getRow(r5);
      for(var c5 = 1; c5 <= Math.min(ws.columnCount || 20, 20); c5++){
        if(BS_XH.zones.nm.indexOf(_bsHk(R5.getCell(c5).value)) >= 0 && BS_XH.zones.cap.indexOf(_bsHk(R5.getCell(c5 + 1).value)) >= 0){
          for(var r6 = r5 + 1; r6 <= ws.rowCount; r6++){ var zn = _bsXs(ws.getRow(r6).getCell(c5).value), zc = _bsXn(ws.getRow(r6).getCell(c5 + 1).value); if(!zn || /총/.test(zn)) { if(!zn) break; continue; } out.zones.push({ nm: zn, cap: Math.round(zc) }); }
          used = true; break; } } }
    if(used) out.sheets.push(nm);
  });
  // 품목 이름 맞추기: 작업·입고의 (미수, kg) → 품목 목록의 이름 (같은 미수 kg 다르면 따로)
  var keyOf = function(base, kg){
    base = String(base || "").trim(); kg = _bsN(kg);
    if(it[base] && (!kg || !it[base].kg || _bsN(it[base].kg) === kg)){ if(kg && !it[base].kg) it[base].kg = kg; return base; }
    var b0 = _bsBase(base), f = Object.keys(it).filter(function(k){ return _bsBase(k) === b0 && (!kg || _bsN(it[k].kg) === kg); })[0];
    if(f) return f;
    var k2 = it[b0] ? b0 + "·" + String(kg).replace(".", "_") + "kg" : b0;
    it[k2] = { nm: "", kg: kg || 8.8, order: 0, real: "" }; out.warn.push("품목 목록에 없던 " + b0 + (kg ? " · " + kg + "kg" : "") + " 를 새로 넣었어요" + (kg ? "" : " (상자 kg 8.8 로 — 맞는지 확인)"));
    return k2;
  };
  out.work.forEach(function(w){ w.item = keyOf(w.item, w.kg); delete w.kg; });
  out.inb.forEach(function(x){ x.item = keyOf(x.item, x.kg); delete x.kg; });
  Object.keys(it).forEach(function(k){ if(!it[k].kg) it[k].kg = 8.8; });
  return out;
}
function bsImportPick(){
  var f = document.createElement("input"); f.type = "file"; f.accept = ".xlsx,.xlsm";
  f.onchange = function(){ if(f.files && f.files[0]) bsImportFile(f.files[0]); };
  f.click();
}
async function bsImportFile(file){
  if(_bsBoss() && !BS.PR){ try { BS.PR = (await fbDb.ref("/busePrice").once("value")).val() || {}; } catch(e){ BS.PR = { __err: e.message }; } }
  showLoading("엑셀 읽는 중...");
  try {
    var EJ = await _loadExcelJS(), wb = new EJ.Workbook(); await wb.xlsx.load(await file.arrayBuffer());
    var P = _bsParseWb(wb, file.name); hideLoading();
    if(!P.work.length && !P.inb.length && !Object.keys(P.items).length) return toast("읽을 내용이 없어요 — 작업순서표·현황 시트 제목줄(해동일자·품목·수량 등)을 확인해 주세요", true);
    window._bsImp = P; _bsImportPreview(P, file.name);
  } catch(e){ hideLoading(); toast("엑셀을 못 읽었어요: " + e.message, true); }
}
function _bsImportPreview(P, fname){
  var ss = _bsSeasons(), sea = P.season || BS.cur || String(new Date().getFullYear() + 1), exist = ss.indexOf(sea) >= 0;
  // 미리 계산해 보기 (가짜 시즌으로)
  var save = BS.ALL[sea], cur = BS.cur, tmp = _bsImpSeason(P, save);
  BS.ALL[sea] = tmp; BS.cur = sea;
  var rows = _bsWork(), sm = _bsSummary(), sh = _bsShort(), doo = rows.reduce(function(a, r){ return a + r.doo; }, 0), qty = rows.reduce(function(a, r){ return a + r.qty; }, 0);
  if(save === undefined) delete BS.ALL[sea]; else BS.ALL[sea] = save; BS.cur = cur;
  var h = '<h3 style="margin:0 0 6px">📤 엑셀 가져오기 — 미리보기 <button class="btn" style="background:#475569;float:right" onclick="closePopup()">닫기</button></h3><div class="mut" style="font-size:12.5px;margin-bottom:8px">' + esc(fname) + ' · 읽은 시트: ' + esc(P.sheets.join(", ")) + '</div>';
  h += '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:8px;text-align:center;margin-bottom:10px">';
  [["🪝 작업", P.work.length + "건", _bsW(qty) + "개 · " + _bsW(doo) + "두름"], ["🚚 입고", P.inb.length + "줄", _bsW(P.inb.reduce(function(a, x){ return a + x.qty; }, 0)) + "개"], ["🐟 품목", sm.length + "개", "총 발주 " + _bsW(sm.reduce(function(a, r){ return a + r.order; }, 0))], ["🗺 구역", (P.zones.length || "그대로") + (P.zones.length ? "곳" : ""), P.zones.length ? _bsW(P.zones.reduce(function(a, z){ return a + z.cap; }, 0)) + "두름" : "엑셀에 없음"]].forEach(function(b){
    h += '<div style="background:#f8fafc;border-radius:8px;padding:8px"><div style="font-size:12px;color:#475569">' + b[0] + '</div><div style="font-size:18px;font-weight:800">' + b[1] + '</div><div style="font-size:11.5px;color:#64748b">' + b[2] + '</div></div>'; });
  h += '</div><div style="max-height:180px;overflow:auto;border:1px solid #e2e8f0;border-radius:6px"><table style="width:100%;border-collapse:collapse;font-size:12.5px"><tr style="background:#ecfeff"><th style="padding:4px;text-align:left">품목</th><th style="text-align:right">발주</th><th style="text-align:right">입고</th><th style="text-align:right">작업</th><th style="text-align:right">냉장고 재고</th></tr>';
  sm.forEach(function(r){ h += '<tr><td style="padding:3px 4px"><b>' + esc(_bsBase(r.k)) + '</b> · ' + r.kg + 'kg ' + esc(r.nm || "") + '</td><td style="text-align:right">' + _bsW(r.order) + '</td><td style="text-align:right">' + _bsW(r.inq) + '</td><td style="text-align:right">' + _bsW(r.work) + '</td><td style="text-align:right;color:' + (r.fridge < 0 ? "#dc2626" : "") + '">' + _bsW(r.fridge) + '</td></tr>'; });
  h += '</table></div>';
  var ws = P.warn.slice(); if(Object.keys(sh).length) ws.unshift("🔴 원료가 모자란 작업 " + Object.keys(sh).length + "건 (넣은 뒤 빨간 표시)");
  if(ws.length) h += '<div style="background:#fef3c7;border-radius:8px;padding:8px 10px;margin-top:8px;font-size:12.5px;color:#92400e;max-height:110px;overflow:auto">⚠️ ' + ws.map(esc).join("<br>⚠️ ") + '</div>';
  h += '<div style="margin-top:10px;font-size:13.5px"><b>넣을 시즌</b> <input id="bimSea" value="' + esc(sea) + '" style="width:80px;padding:6px;border:1px solid #cbd5e1;border-radius:6px;font-weight:800" oninput="document.getElementById(\'bimEx\').style.display=_bsSeasons().indexOf(this.value.trim())>=0?\'\':\'none\'"> 시즌';
  h += '<div id="bimEx" style="display:' + (exist ? "" : "none") + ';margin-top:6px;background:#fef2f2;border-radius:6px;padding:7px 9px;font-size:12.5px;color:#991b1b">이미 있는 시즌이에요 — <b>엑셀 내용으로 통째로 바뀌어요</b> — 발주도 엑셀의 「총 발주」로 (지금 내용은 백업해 둬요).</div></div>';
  h += '<div style="text-align:right;margin-top:12px">' + '<span style="display:inline-flex;gap:6px">' + _bsB("#475569", "닫기", "closePopup()", "padding:9px 18px;font-size:14px") + _bsB("#16a34a", "✅ 이대로 넣기", "bsImportGo()", "padding:10px 22px;font-size:14px") + '</span>' + '</div>';
  openPopup('<div style="max-height:85vh;overflow:auto">' + h + '</div>', 620);
}
// 엑셀 내용 → 시즌 데이터 (통째로 — 발주는 엑셀 '총 발주'가 기준. 받기 파일의 총 발주엔 발주 기록이 이미 더해져 있어서 ord 를 남기면 두 번 셈)
function _bsImpSeason(P, old){
  var v = { work: {}, inb: {}, items: P.items, zones: P.zones.length ? P.zones : ((old && old.zones) || BS_ZONES.map(function(a){ return { nm: a[0], cap: a[1] }; })) }, n = 0;
  var id = function(p){ n++; return p + Date.now().toString(36) + ("00" + n).slice(-3); };
  P.work.forEach(function(w){ var o = { thaw: w.thaw, dry: w.dry, item: w.item, qty: w.qty, dur: w.dur, loc: w.loc, note: w.note }; if(w.nm) o.nm = w.nm; if(w.locs) o.locs = w.locs; v.work[id("w")] = o; });
  P.inb.forEach(function(x){ v.inb[id("i")] = { dt: x.dt, item: x.item, qty: x.qty, from: x.from || "", note: x.note }; });
  return v;
}
// 엑셀로 바꾼 뒤 단가: 엑셀에 단가 칸이 있으면 그걸로, 없으면 지금 단가(품목 평균)를 그대로 옮겨 둠 — 관리자가 올릴 때만
function _bsImpPrice(P, sea, old){
  if(!_bsPrOn()) return null; var m = {};
  if(P.hasPrice) Object.keys(P.price).forEach(function(k){ m[k] = P.price[k].amt / P.price[k].q; });
  else if(old){ var c = BS.cur; BS.cur = sea; var K = _bsPay().item; BS.cur = c; Object.keys(K).forEach(function(k){ if(P.items[k]) m[k] = K[k].amt / K[k].q; }); }
  Object.keys(m).forEach(function(k){ m[k] = Math.round(m[k] * 100) / 100; });
  return { items: m };
}
function bsImportGo(){
  var P = window._bsImp; if(!P) return;
  var sea = document.getElementById("bimSea").value.trim();
  if(!/^\d{4}$/.test(sea)) return toast("시즌은 년도 4자리로 넣어 주세요", true);
  var old = BS.ALL[sea];
  if(old && !confirm(sea + " 시즌을 엑셀 내용으로 바꿀까요?\n(지금 내용은 백업해 둬요)")) return;
  var v = _bsImpSeason(P, old); v.mkAt = new Date().toISOString(); v.mkBy = CID || ""; v.src = "엑셀 가져오기";
  var np = _bsImpPrice(P, sea, old), op = np && BS.PR[sea];
  showLoading("넣는 중...");
  var bk = old ? fbDb.ref("/main/BuseBak/" + sea + "_" + new Date().toISOString().replace(/[^\d]/g, "").slice(0, 14)).set(old) : Promise.resolve();
  bk.then(function(){ return fbDb.ref("/main/Buse/" + sea).set(_bsClean(v)); }).then(function(){
    hideLoading(); BS.ALL[sea] = _bsClean(v); window._bsImp = null; closePopup(); bsSeason(sea); _bsPubSync();
    if(np) (op ? fbDb.ref("/busePrice/bak " + sea + " " + Date.now()).set(op) : Promise.resolve()).then(function(){ return fbDb.ref("/busePrice/" + sea).set(np); }).then(function(){ BS.PR[sea] = np; draw(); }).catch(function(e){ toast("단가는 못 넣었어요: " + e.message, true); });
    toast(sea + " 시즌 넣었어요 — 작업 " + P.work.length + "건 · 입고 " + P.inb.length + "줄 · 품목 " + Object.keys(P.items).length + "개" + (old ? " (예전 내용 백업함)" : ""));
  }).catch(function(e){ hideLoading(); toast("넣기 실패: " + e.message, true); });
}
function _bsClean(o){ return JSON.parse(JSON.stringify(o, function(k, v){ return v === undefined ? null : v; })); }
// 📄 빈 양식 — 안내 · 작업순서표 · 현황(입고) · 품목(발주) · 구역
async function bsTemplate(){
  showLoading("양식 만드는 중...");
  var EJ; try { EJ = await _loadExcelJS(); } catch(e){ hideLoading(); toast(e.message, true); return; }
  var wb = new EJ.Workbook(), thin = { style: "thin" }, BOX = { top: thin, left: thin, bottom: thin, right: thin }, sea = BS.cur ? String(+BS.cur + (BS.ALL && BS.ALL[BS.cur] && Object.keys(BS.ALL[BS.cur].work || {}).length ? 1 : 0)) : String(new Date().getFullYear() + 1);
  var mk = function(nm, title, head, widths, rows, dateCols, note){
    var ws = wb.addWorksheet(nm); ws.mergeCells(1, 1, 1, head.length); ws.getCell(1, 1).value = title; ws.getCell(1, 1).font = { size: 14, bold: true }; ws.getRow(1).height = 24;
    ws.getRow(2).values = head; ws.getRow(2).font = { bold: true }; ws.getRow(2).alignment = { horizontal: "center", vertical: "middle", wrapText: true }; ws.getRow(2).height = 30;
    ws.columns.forEach(function(c, i){ c.width = widths[i] || 12; });
    (rows || []).forEach(function(r, i){ ws.getRow(3 + i).values = r; });
    for(var r = 2; r < 3 + Math.max((rows || []).length, 60); r++) for(var c = 1; c <= head.length; c++){ var cl = ws.getCell(r, c); cl.border = BOX; if(r === 2) cl.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFCFFAFE" } }; else if((dateCols || []).indexOf(c) >= 0) cl.numFmt = "yyyy-mm-dd"; }
    ws.views = [{ state: "frozen", ySplit: 2 }];
    if(note){ ws.getCell(1, head.length + 2).value = note; ws.getCell(1, head.length + 2).font = { color: { argb: "FF64748B" }, size: 10 }; }
    return ws;
  };
  var g = wb.addWorksheet("안내"); g.getColumn(1).width = 100;
  ["🐟 부세 작업 엑셀 양식 (" + sea + " 시즌)", "", "■ 파일 이름에 시즌 년도를 넣어 두면 그 시즌으로 들어가요 (예: " + sea + "년 부세입출고작업현황표.xlsx) — 가져올 때 바꿀 수도 있어요",
   "■ 날짜는 2026-12-12 처럼 · 품목은 미수부터 (27미, 24미가문, 19미대호)", "■ 같은 미수라도 상자 kg 이 다르면 다른 원료로 따로 세요 → 상자kg 칸을 꼭 적어 주세요",
   "", "① 품목 시트: 품목 · 원료 품명 · 상자kg · 총 발주 · 실재고(센 숫자, 없으면 비움)", "② 현황 시트: 거래처에서 가문으로 들어온 입고 (일자 · 품목 · 상자kg · 가문 입고수량 · 거래처)",
   "③ 작업순서표 시트: 해동일자 · 건조일자(너는 날) · 품목 · 상자kg · 품명(건조 일수에 따라) · 수량 · 건조기간(13/30/45일, 0=건조 안 함) · 작업라인(위치)",
   "    → 두름 수 · 걷는 날 · 걷는 순번 · 냉장고 재고는 시스템이 계산해요 (적지 않아도 돼요)", "④ 구역 시트: 건조장 구역 이름과 두름 가능 수 (지금 시스템 구역이 미리 들어 있어요)",
   "", "■ 웹 '🐟 부세 작업' → '📤 엑셀 가져오기' 로 올리면 미리보기 후 넣어요. 이미 있는 시즌이면 엑셀 내용으로 통째로 바뀌어요(전 내용은 백업)."].forEach(function(t, i){ var c = g.getCell(i + 1, 1); c.value = t; if(i === 0) c.font = { size: 15, bold: true }; c.alignment = { wrapText: true }; });
  mk("품목", sea + " 시즌 품목 · 발주", ["품목", "품명", "상자kg", "총 발주", "실재고"].concat(_bsBoss() ? ["발주 단가"] : []), [12, 16, 9, 11, 10, 11], [], [], "예: 27미 | 생마소오가 | 8.8 | 3000" + (_bsBoss() ? " | (실재고) | 상자당 단가" : ""));
  mk("현황", sea + " 시즌 원료 입고 (거래처 → 가문)", ["일자", "품목", "상자kg", "가문 입고수량", "거래처", "비고"], [13, 12, 9, 14, 18, 24], [], [1], "예: 2026-12-11 | 31미 | 8.8 | 1500 | 대영물산");
  mk("작업순서표", sea + " 시즌 건조 작업", ["해동일자", "건조일자", "품목", "상자kg", "품명", "수량", "건조기간", "작업라인(위치)", "비고"], [13, 13, 11, 8, 13, 8, 9, 15, 22], [], [1, 2], "예: 2026-12-12 | 2026-12-15 | 31미 | 8.8 | 진공용 | 600 | 13 | 마당1");
  mk("구역", "건조장 구역", ["구역", "두름 가능 수"], [16, 14], _bsZones().map(function(z){ return [z.nm, _bsN(z.cap)]; }), []);
  var buf = await wb.xlsx.writeBuffer(), a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" })); a.download = sea + "년 부세입출고작업현황표_양식.xlsx";
  document.body.appendChild(a); a.click(); a.remove(); hideLoading(); toast("빈 양식 받았어요 — 채워서 📤 엑셀 가져오기");
}

// ── 표의 줄을 두 번 누르면 그 줄의 [수정] 버튼을 누른 것과 같게 (부세·엮거리·원료수불부 공통) ──
(function(){
  if(typeof document === "undefined" || !document.addEventListener || window.__bsDbl) return; window.__bsDbl = 1;
  function edBtn(tr){ if(!tr || !tr.querySelectorAll) return null; var bs = tr.querySelectorAll("button"), alt = null;
    for(var i = 0; i < bs.length; i++){ var t = (bs[i].textContent || "").trim(); if(/수정$/.test(t)) return bs[i]; if(!alt && /^(작업|고치기)$/.test(t)) alt = bs[i]; } return alt; }
  document.addEventListener("dblclick", function(e){
    var el = e.target; if(!el || !el.closest || el.closest("input,select,textarea,button,a,label")) return;
    var tr = el.closest("tr"); if(!tr || tr.closest("thead")) return; var b = edBtn(tr); if(!b) return;
    if(window.getSelection) try{ window.getSelection().removeAllRanges(); }catch(x){}
    b.click();
  });
  document.addEventListener("mouseover", function(e){ var tr = e.target && e.target.closest && e.target.closest("tr"); if(!tr || tr.__bsD) return; tr.__bsD = 1; if(edBtn(tr)){ tr.title = tr.title || "두 번 누르면 수정"; tr.style.cursor = "pointer"; } });
})();
