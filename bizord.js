// ════════ 📦 업체 주문 — 업체 고르기 → 그 업체 상품 고르기 → 받는 사람(문자 붙여넣기) → 업체별로 쌓임 → 롯데 와꾸 하나로 → 송장 붙이기 → 업체별로 돌려주기 ════════
//   /main/BizOrdCat = { cfg:{snm 보내는분, stel, saddr, kind 냉동굴비칸 기본값, cour 택배사}, cust:{cid:{nm, tel, note, ord, items:{ik:{nm 상품명, cost 업체에 줄 단가, sale 판매가, kind, ord}}}} }
//   /bizOrd/{YYYY-MM-DD}/{oid} = { cid, cnm, ik, inm, qty, cost, sale, nm 받는분, tel, tel2, addr, msg, inv 송장, at, by }   ← 매일 쌓여서 /main 밖 (로그인 때 통째로 안 받게)
//   업체마다 ship: "us"(우리가 모아서 롯데로) | "them"(업체가 직접 보냄 → 주문 넘기고 송장 받아 넣기), cour: 그 업체 택배사 · 주문마다 cour(송장 붙인 택배사)
//   업체에 줄 돈 = cost × qty · 판매 금액 = sale × qty · 남는 돈 = 판매 − 줄 돈
//   ⚠ 공개 코드 — 업체·손님 이름·전화·주소·금액은 DB에만
var BO = { C: null, loading: false, day: "", D: {}, dLoading: {}, cid: "", ik: "", qty: 1, pre: null, view: "day", ym: "", M: null };
function _boRef(p){ return fbDb.ref("/main/BizOrdCat" + (p ? "/" + p : "")); }
function _boDRef(p){ return fbDb.ref("/bizOrd" + (p ? "/" + p : "")); }
function _boCan(){ return typeof _bsCan === "function" ? _bsCan() : !!ME; }
function _boN(v){ var n = Number(String(v == null ? "" : v).replace(/[,원\s]/g, "")); return isFinite(n) ? n : 0; }
function _boW(n){ return Math.round(_boN(n)).toLocaleString("ko-KR"); }
function _boB(bg, lb, on, ex){ return '<button class="btn" style="background:' + bg + ';color:#fff;font-weight:800;' + (ex || "") + '" onclick="' + on + '">' + lb + '</button>'; }
function _boToday(){ return typeof _bsToday === "function" ? _bsToday() : new Date().toISOString().slice(0, 10); }
function _boAdd(dt, n){ var d = new Date(dt + "T00:00:00"); d.setDate(d.getDate() + n); return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); }
function _boSort(O){ return Object.keys(O || {}).sort(function(a, b){ return _boN(O[a].ord) - _boN(O[b].ord) || String(O[a].nm || "").localeCompare(String(O[b].nm || "")); }); }
function _boCfg(){ return (BO.C || {}).cfg || {}; }
function _boCust(){ return (BO.C || {}).cust || {}; }
function _boLoad(){
  if(BO.loading) return; BO.loading = true;
  _boRef().once("value").then(function(s){ BO.loading = false; BO.C = s.val() || {}; if(/^bo/.test(CTAB)) draw(); })
    .catch(function(e){ BO.loading = false; BO.C = {}; toast("업체 주문 불러오기 실패: " + e.message, true); });
}
function _boDay(d){
  if(BO.D[d]) return BO.D[d]; if(BO.dLoading[d]) return null; BO.dLoading[d] = 1;
  _boDRef(d).once("value").then(function(s){ BO.D[d] = s.val() || {}; delete BO.dLoading[d]; if(/^bo/.test(CTAB)) draw(); })
    .catch(function(e){ delete BO.dLoading[d]; BO.D[d] = {}; toast("주문 불러오기 실패: " + e.message, true); });
  return null;
}
function _boOrdKs(O){ return Object.keys(O || {}).sort(function(a, b){ return String(O[a].cnm || "").localeCompare(String(O[b].cnm || "")) || (_boN(O[a].at) - _boN(O[b].at)) || (a < b ? -1 : 1); }); }
function _boSum(list){ var s = { n: 0, q: 0, cost: 0, sale: 0 }; list.forEach(function(o){ s.n++; s.q += _boN(o.qty) || 1; s.cost += _boN(o.cost) * (_boN(o.qty) || 1); s.sale += _boN(o.sale) * (_boN(o.qty) || 1); }); s.gain = s.sale - s.cost; return s; }
function _boMoney(s, big){ var f = big ? 15 : 13;
  return '<span style="font-size:' + f + 'px">줄 돈 <b style="color:#b45309">' + _boW(s.cost) + '</b> · 판매 <b style="color:#1d4ed8">' + _boW(s.sale) + '</b> · 남는 돈 <b style="color:' + (s.gain < 0 ? "#dc2626" : "#15803d") + '">' + _boW(s.gain) + '</b></span>'; }

// ── 문자 붙여넣기 → 받는 사람 나누기 ──
var BO_COURS = ["롯데택배", "CJ대한통운", "한진택배", "우체국택배", "로젠택배", "경동택배", "대신택배", "일양로지스", "합동택배", "직접배송"];
function _boShip(c){ return ((_boCust()[c] || {}).ship) === "them" ? "them" : "us"; }
function _boCour(c){ var C = _boCust()[c] || {}; return C.ship === "them" ? (C.cour || "롯데택배") : (_boCfg().cour || "롯데택배"); }
function _boOCour(o){ return o.cour || _boCour(o.cid); }
var BO_TEL = /(?:\+?82[\s-]?)?0?1[016789][\s.-]?\d{3,4}[\s.-]?\d{4}|0\d{1,2}[\s.-]\d{3,4}[\s.-]\d{4}/;
function _boTel(s){ var d = String(s).replace(/\D/g, ""); if(/^82/.test(d)) d = "0" + d.slice(2); if(d.length === 11) return d.slice(0, 3) + "-" + d.slice(3, 7) + "-" + d.slice(7); if(d.length === 10) return d.slice(0, 3) + "-" + d.slice(3, 6) + "-" + d.slice(6); return s.trim(); }
function _boIsAddr(t){ return t.length >= 8 && /\d/.test(t) && /(특별시|광역시|자치시|자치도|[가-힣]도\s|[가-힣]시\s|[가-힣]군\s|[가-힣]구\s|로\s?\d|길\s?\d|읍\s|면\s|동\s|\d+호)/.test(t + " "); }
function _boFindItem(t, cid){   // 문자 속 상품 글자 → 그 업체 상품
  var I = (_boCust()[cid] || {}).items || {}, best = "", bl = 0, z = String(t).replace(/\s/g, "");
  Object.keys(I).forEach(function(k){ var n = String(I[k].nm || "").replace(/\s/g, ""); if(n && z.indexOf(n) >= 0 && n.length > bl){ best = k; bl = n.length; } });
  return best;
}
function _boParse(txt, cid){
  var blocks = String(txt || "").replace(/\r/g, "").split(/\n\s*\n/).map(function(b){ return b.trim(); }).filter(Boolean), out = [];
  blocks.forEach(function(b){
    // 한 덩어리에 여러 명이 줄마다 있으면(줄마다 전화가 하나씩) 줄로 나눔
    var ls = b.split(/\n/).filter(function(l){ return l.trim(); }), perLine = ls.length > 1 && ls.filter(function(l){ return BO_TEL.test(l); }).length === ls.length;
    (perLine ? ls : [b]).forEach(function(chunk){
      var toks = [];   // 전화 앞뒤로도 나눔 (빗금 없이 "홍길동 010-… 주소" 한 줄)
      chunk.split(/\n|\s\/\s|\/|\t|,\s(?=\S)/).forEach(function(x){ x = x.trim(); var m = x.match(BO_TEL); if(m && x.length > m[0].length + 3){ var i = x.indexOf(m[0]); toks.push(x.slice(0, i).trim(), m[0], x.slice(i + m[0].length).trim()); } else toks.push(x); });
      toks = toks.map(function(x){ return x.trim(); }).filter(Boolean); var o = { nm: "", tel: "", tel2: "", addr: "", msg: "", ik: "", raw: [] };
      toks.forEach(function(t){
        var m = t.match(BO_TEL);
        if(m && t.replace(m[0], "").replace(/[^가-힣a-zA-Z0-9]/g, "").length <= 3){ if(!o.tel) o.tel = _boTel(m[0]); else if(!o.tel2) o.tel2 = _boTel(m[0]); return; }
        if(_boIsAddr(t) && !o.addr){ o.addr = t.replace(/\s+/g, " "); return; }
        var ik = _boFindItem(t, cid); if(ik && !o.ik){ o.ik = ik; var q = t.match(/(\d+)\s*(개|박스|box|세트|set)\b/i); if(q) o.qty = +q[1]; return; }
        if(/kg|키로|미\b|마리|두름|세트|박스|팩/i.test(t) && !o.prod){ o.prod = t; return; }
        if(!o.nm && /^[가-힣]{2,5}(\s?님)?$/.test(t)){ o.nm = t.replace(/\s?님$/, ""); return; }
        o.raw.push(t);
      });
      if(!o.nm && o.raw.length){ var i = o.raw.findIndex(function(x){ return /^[가-힣a-zA-Z\s]{2,10}$/.test(x); }); if(i >= 0) o.nm = o.raw.splice(i, 1)[0]; }
      o.msg = o.raw.filter(function(x){ return !/^(안녕|감사|주문|부탁|가격|문의)/.test(x); }).join(" ").slice(0, 60);
      if(o.tel) out.push(o);   // 전화 없는 덩어리(인사말 등)는 건너뜀
    });
  });
  return out;
}

// ════════ 화면 ════════
function dBoList(){
  if(!BO.C){ _boLoad(); return '<div class="card"><div class="mut">📡 업체 주문 불러오는 중...</div></div>'; }
  var can = _boCan(), mob = window.innerWidth < 760, C = _boCust(), cks = _boSort(C);
  if(!BO.day) BO.day = _boToday(); if(!BO.ym) BO.ym = BO.day.slice(0, 7);
  var h = '<div class="card" style="margin-bottom:10px;background:#eff6ff;border:1px solid #93c5fd"><div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;align-items:center"><div><b style="font-size:18px;color:#1d4ed8">📦 업체 주문</b>'
    + '<div class="mut" style="font-size:12.5px">업체 고르고 → 상품 고르고 → 받는 사람(문자 붙여넣기) → 업체별로 쌓여요 · 롯데 와꾸 하나로 뽑고 송장 붙이면 업체별로 돌려주기</div></div>'
    + '<div style="display:flex;gap:4px">' + [["day", "📅 날짜별"], ["mon", "🏢 업체별 한 달 정산"]].map(function(v){ var on = BO.view === v[0]; return '<button class="btn" onclick="BO.view=\'' + v[0] + '\';draw()" style="padding:5px 12px;font-weight:900;background:' + (on ? "#1d4ed8" : "#fff") + ';color:' + (on ? "#fff" : "#1d4ed8") + ';border:1.5px solid #1d4ed8">' + v[1] + '</button>'; }).join("")
    + (can ? _boB("#475569", "⚙ 업체·상품", "boCatEdit()", "padding:5px 10px") + _boB("#475569", "⚙ 보내는 분", "boCfgEdit()", "padding:5px 10px") : '') + '</div></div></div>';
  if(!cks.length) return h + '<div class="card" style="text-align:center;padding:22px"><div style="font-weight:800;margin-bottom:8px">업체가 아직 없어요</div>' + (can ? _boB("#16a34a", "+ 업체 넣기", "boCustEdit('')") : '<div class="mut">관리자가 넣으면 보여요</div>') + '</div>';
  if(BO.view === "mon") return h + _boMonth();
  var O = _boDay(BO.day);
  // 날짜
  h += '<div class="card" style="margin-bottom:10px;display:flex;gap:6px;align-items:center;flex-wrap:wrap">' + _boB("#475569", "◀", "BO.day=_boAdd(BO.day,-1);BO.pre=null;draw()", "padding:4px 10px")
    + '<input type="date" value="' + BO.day + '" onchange="BO.day=this.value||_boToday();BO.pre=null;draw()" style="padding:5px;font-size:15px;font-weight:800;border:1.5px solid #1d4ed8;border-radius:7px">' + _boB("#475569", "▶", "BO.day=_boAdd(BO.day,1);BO.pre=null;draw()", "padding:4px 10px")
    + (BO.day !== _boToday() ? _boB("#1d4ed8", "오늘", "BO.day=_boToday();draw()", "padding:4px 10px") : '') + '</div>';
  // 주문 넣기
  if(can) h += _boEntry(mob);
  if(!O) return h + '<div class="card"><div class="mut">📡 ' + BO.day + ' 주문 불러오는 중...</div></div>';
  var ks = _boOrdKs(O);
  if(!ks.length) return h + '<div class="card mut" style="text-align:center;padding:18px">' + BO.day + ' 주문이 아직 없어요</div>';
  var all = ks.map(function(k){ return O[k]; }), S = _boSum(all), noInv = all.filter(function(o){ return !o.inv; }).length;
  h += '<div class="card" style="margin-bottom:10px;border:2px solid #1d4ed8"><div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center"><b style="font-size:16px">' + BO.day.slice(5).replace("-", "/") + ' 전체 ' + S.n + '건</b>' + _boMoney(S, 1)
    + '<span style="flex:1"></span>' + _boB("#7c2d12", "📦 롯데 와꾸 만들기 (" + all.filter(function(o){ return _boShip(o.cid) === "us"; }).length + "건)", "boWaku()") + (can ? _boB("#047857", "📥 송장 파일 올리기", "document.getElementById('boInvF').click()") : '')
    + '<input type="file" id="boInvF" accept=".xlsx,.xls,.csv" style="display:none" onchange="boInvFile(this)"></div>'
    + '<div class="mut" style="font-size:12px;margin-top:4px">' + (noInv ? "송장 아직 없는 주문 " + noInv + "건 · 롯데에서 뽑은 송장 파일을 올리면 이름·전화로 저절로 붙어요" : "✅ 송장 다 붙었어요 — 업체마다 📤 파일 · 💬 문자로 돌려주세요") + '</div></div>';
  // 업체별
  var G = {}; ks.forEach(function(k){ var c = O[k].cid || "?"; (G[c] = G[c] || []).push(k); });
  Object.keys(G).sort(function(a, b){ return String(O[G[a][0]].cnm || "").localeCompare(String(O[G[b][0]].cnm || "")); }).forEach(function(c){
    var L = G[c].map(function(k){ return O[k]; }), s = _boSum(L), nm = (C[c] || {}).nm || O[G[c][0]].cnm || "";
    h += '<div class="card" style="margin-bottom:10px;padding:0;overflow:hidden"><div style="background:#dbeafe;padding:8px 10px;display:flex;gap:8px;flex-wrap:wrap;align-items:center"><b style="font-size:16px">🏢 ' + esc(nm) + ' · ' + s.n + '건</b>' + _boMoney(s)
      + '<span style="flex:1"></span>' + (_boShip(c) === "them" ? '<span style="font-size:12px;font-weight:800;color:#7c3aed">🚚 업체가 직접 보냄 · ' + esc(_boCour(c)) + '</span>' : '') + (can ? _boB("#047857", "🚚 송장 넣기", "boInvEdit('" + c + "')", "padding:4px 10px;font-size:13px") : '') + _boB("#1d4ed8", _boShip(c) === "them" && L.some(function(o){ return !o.inv; }) ? "📤 주문 넘기기 파일" : "📤 이 업체 파일", "boCustFile('" + c + "')", "padding:4px 10px;font-size:13px") + _boB("#0f766e", "💬 송장 문자", "boCustSms('" + c + "')", "padding:4px 10px;font-size:13px") + '</div>';
    if(mob){
      h += G[c].map(function(k){ var o = O[k], q = _boN(o.qty) || 1;
        return '<div style="padding:8px 10px;border-bottom:1px solid #f1f5f9"><div style="display:flex;gap:6px;align-items:center"><b style="font-size:15px;flex:1">' + esc(o.nm || "(이름 없음)") + ' <span style="font-weight:400;font-size:13px">' + esc(o.tel || "") + '</span></b>' + (can ? _boB("#475569", "✏", "boOrdEdit('" + k + "')", "padding:2px 7px;font-size:12px") : '') + '</div>'
          + '<div style="font-size:12.5px;color:#334155">' + esc(o.addr || "") + '</div><div style="font-size:13px;margin-top:2px"><b>' + esc(o.inm || "") + (q > 1 ? " ×" + q : "") + '</b> · 줄 ' + _boW(_boN(o.cost) * q) + ' · 판매 ' + _boW(_boN(o.sale) * q) + (o.inv ? ' · <b style="color:#15803d">🚚 ' + esc(_boOCour(o)) + ' ' + esc(o.inv) + '</b>' : ' · <span style="color:#dc2626">송장 없음</span>') + '</div></div>'; }).join("");
    } else {
      var th = function(t, a){ return '<th style="padding:6px 8px;background:#eff6ff;font-size:12.5px;white-space:nowrap;text-align:' + (a || "left") + '">' + t + '</th>'; };
      var td = function(v, a, ex){ return '<td style="padding:5px 8px;border-top:1px solid #f1f5f9;text-align:' + (a || "left") + ';' + (ex || "") + '">' + v + '</td>'; };
      h += '<div style="overflow:auto"><table style="width:100%;border-collapse:collapse;font-size:13.5px"><thead><tr>' + th("받는분") + th("전화") + th("주소") + th("상품") + th("수량", "right") + th("업체에 줄 돈", "right") + th("판매 금액", "right") + th("송장") + (can ? th("") : '') + '</tr></thead><tbody>';
      G[c].forEach(function(k){ var o = O[k], q = _boN(o.qty) || 1;
        h += '<tr>' + td('<b>' + esc(o.nm || "") + '</b>') + td(esc(o.tel || "") + (o.tel2 ? '<div style="font-size:11.5px;color:#64748b">' + esc(o.tel2) + '</div>' : ''), "", "white-space:nowrap") + td(esc(o.addr || "") + (o.msg ? '<div style="font-size:11.5px;color:#64748b">💬 ' + esc(o.msg) + '</div>' : ''), "", "font-size:12.5px")
          + td('<b>' + esc(o.inm || "") + '</b>') + td(q, "right") + td(_boW(_boN(o.cost) * q), "right", "color:#b45309") + td(_boW(_boN(o.sale) * q), "right", "color:#1d4ed8")
          + td(o.inv ? '<span style="font-size:11.5px;color:#475569">' + esc(_boOCour(o)) + '</span> <b style="color:#15803d">' + esc(o.inv) + '</b>' : '<span style="color:#dc2626;font-size:12px">없음</span>', "", "white-space:nowrap") + (can ? td(_boB("#475569", "✏", "boOrdEdit('" + k + "')", "padding:2px 8px;font-size:12px")) : '') + '</tr>'; });
      h += '</tbody></table></div>';
    }
    h += '</div>';
  });
  return h;
}
function _boItemOpts(cid, sel){ var I = (_boCust()[cid] || {}).items || {};
  return _boSort(I).map(function(k){ var it = I[k]; return '<option value="' + k + '"' + (k === sel ? " selected" : "") + '>' + esc(it.nm || "") + ' — 줄 ' + _boW(it.cost) + ' · 판매 ' + _boW(it.sale) + '</option>'; }).join(""); }
function _boEntry(mob){
  var C = _boCust(), cks = _boSort(C); if(!C[BO.cid]) BO.cid = cks[0]; var I = (C[BO.cid] || {}).items || {}; if(!I[BO.ik]) BO.ik = _boSort(I)[0] || "";
  var sty = 'padding:7px;font-size:15px;border:1.5px solid #1d4ed8;border-radius:7px';
  var h = '<div class="card" style="margin-bottom:10px;border:2px solid #16a34a"><b style="font-size:15px;color:#15803d">➕ 주문 넣기</b><div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-top:6px">'
    + '<select onchange="BO.cid=this.value;BO.ik=\'\';BO.pre=null;draw()" style="' + sty + ';font-weight:800">' + cks.map(function(c){ return '<option value="' + c + '"' + (c === BO.cid ? " selected" : "") + '>🏢 ' + esc(C[c].nm || "") + '</option>'; }).join("") + '</select>'
    + (Object.keys(I).length ? '<select onchange="BO.ik=this.value" style="' + sty + ';flex:1;min-width:200px">' + _boItemOpts(BO.cid, BO.ik) + '</select>' : '<span style="color:#dc2626;font-weight:700">이 업체 상품이 없어요 → </span>' + _boB("#16a34a", "+ 상품", "boCustEdit('" + BO.cid + "')"))
    + '<span>수량</span><input type="number" min="1" value="' + (BO.qty || 1) + '" onchange="BO.qty=Math.max(1,+this.value||1)" style="' + sty + ';width:64px;text-align:center"></div>';
  h += '<textarea id="boTxt" rows="' + (mob ? 5 : 4) + '" placeholder="받는 사람 붙여넣기 — 문자 그대로 붙여도 돼요&#10;예) 장어 초벌 2kg / 홍길동 / 010-1234-5678 / 충남 천안시 서북구 …&#10;여러 명이면 빈 줄로 나누거나 한 줄에 한 명" style="width:100%;margin-top:6px;padding:8px;font-size:14.5px;border:1.5px solid #cbd5e1;border-radius:7px;box-sizing:border-box"></textarea>';
  h += '<div style="display:flex;gap:6px;margin-top:6px;flex-wrap:wrap">' + _boB("#1d4ed8", "🔍 나눠 보기", "boPre()") + _boB("#64748b", "✍ 한 명 직접 넣기", "boOrdEdit('')") + '</div>';
  if(BO.pre && BO.pre.length){
    var td = function(v){ return '<td style="padding:3px 4px">' + v + '</td>'; }, ip = function(i, f, v, w){ return '<input value="' + esc(v || "") + '" onchange="BO.pre[' + i + '].' + f + '=this.value" style="width:' + w + ';padding:5px;font-size:13.5px;border:1px solid #cbd5e1;border-radius:5px;box-sizing:border-box">'; };
    h += '<div style="margin-top:8px;overflow:auto"><div class="mut" style="font-size:12px;margin-bottom:4px">이렇게 나눴어요 — 틀린 칸은 고치고 「넣기」 (상품은 문자에서 찾은 것 · 못 찾으면 위에서 고른 것)</div><table style="width:100%;border-collapse:collapse;font-size:13px"><thead><tr style="background:#f1f5f9"><th>받는분</th><th>전화</th><th>주소</th><th>상품</th><th>수량</th><th>메모</th><th></th></tr></thead><tbody>'
      + BO.pre.map(function(o, i){ return '<tr>' + td(ip(i, "nm", o.nm, "80px")) + td(ip(i, "tel", o.tel, "120px") + (o.tel2 ? '<div style="font-size:11px">' + esc(o.tel2) + '</div>' : '')) + td(ip(i, "addr", o.addr, "100%")) + td('<select onchange="BO.pre[' + i + '].ik=this.value" style="padding:5px;font-size:13px;max-width:190px">' + _boItemOpts(BO.cid, o.ik || BO.ik) + '</select>' + (o.prod && !o.ik ? '<div style="font-size:11px;color:#b45309">문자: ' + esc(o.prod) + '</div>' : ''))
        + td('<input type="number" min="1" value="' + (o.qty || BO.qty || 1) + '" onchange="BO.pre[' + i + '].qty=+this.value" style="width:48px;padding:5px;font-size:13px">') + td(ip(i, "msg", o.msg, "110px")) + td('<button class="btn" style="background:#dc2626;color:#fff;padding:2px 7px" onclick="BO.pre.splice(' + i + ',1);draw()">✕</button>') + '</tr>'; }).join("")
      + '</tbody></table></div><div style="text-align:right;margin-top:6px">' + _boB("#475569", "취소", "BO.pre=null;draw()") + ' ' + _boB("#16a34a", "✅ " + BO.pre.length + "명 넣기", "boPreSave()", "padding:7px 18px") + '</div>';
  }
  return h + '</div>';
}
function boPre(){
  var t = (document.getElementById("boTxt") || {}).value || ""; if(!t.trim()) return toast("받는 사람을 붙여넣어 주세요", true);
  var L = _boParse(t, BO.cid); if(!L.length) return toast("전화나 주소를 못 찾았어요 — 「한 명 직접 넣기」로 넣어 주세요", true);
  BO.pre = L; BO.preTxt = t; draw();
}
function _boMk(cid, ik, x){ var C = _boCust()[cid] || {}, it = (C.items || {})[ik] || {};
  return { cid: cid, cnm: C.nm || "", ik: ik, inm: it.nm || "", qty: Math.max(1, _boN(x.qty) || 1), cost: _boN(it.cost), sale: _boN(it.sale), nm: String(x.nm || "").trim(), tel: _boTel(x.tel || ""), tel2: x.tel2 ? _boTel(x.tel2) : "", addr: String(x.addr || "").trim(), msg: String(x.msg || "").trim(), at: Date.now(), by: (ME && (ME.n || ME.id)) || "" }; }
function boPreSave(){
  var P = BO.pre || [], up = {}, d = BO.day, bad = P.filter(function(o){ return !String(o.nm || "").trim() || !String(o.addr || "").trim(); }).length;
  if(bad && !confirm("이름이나 주소가 빈 줄이 " + bad + "개 있어요. 그래도 넣을까요?")) return;
  P.forEach(function(o, i){ var id = _boDRef(d).push().key, r = _boMk(BO.cid, o.ik || BO.ik, Object.assign({ qty: BO.qty }, o)); r.at += i; up[id] = r; });
  _boDRef(d).update(up).then(function(){ BO.D[d] = Object.assign(BO.D[d] || {}, up); BO.pre = null; toast("✅ " + P.length + "건 넣었어요"); draw(); }).catch(function(e){ toast("저장 실패: " + e.message, true); });
}
// 한 줄 고치기·직접 넣기
function boOrdEdit(k){
  var O = BO.D[BO.day] || {}, o = k ? O[k] || {} : { cid: BO.cid, ik: BO.ik, qty: BO.qty || 1 }, C = _boCust();
  var I = function(lb, id, v, ph, ty){ return '<label style="display:block;font-size:13px;font-weight:700;margin-bottom:7px">' + lb + '<input id="' + id + '" ' + (ty ? 'type="' + ty + '" ' : '') + 'value="' + esc(v == null ? "" : String(v)) + '" placeholder="' + (ph || "") + '" style="width:100%;padding:7px;font-size:15px;border:1px solid #cbd5e1;border-radius:7px;box-sizing:border-box;font-weight:400"></label>'; };
  var h = '<h3 style="margin:0 0 8px">' + (k ? "주문 고치기" : "✍ 한 명 직접 넣기") + '</h3>';
  h += '<label style="display:block;font-size:13px;font-weight:700;margin-bottom:7px">업체<select id="boE_c" onchange="document.getElementById(\'boE_i\').innerHTML=_boItemOpts(this.value,\'\')" style="width:100%;padding:7px;font-size:15px;border:1px solid #cbd5e1;border-radius:7px">' + _boSort(C).map(function(c){ return '<option value="' + c + '"' + (c === o.cid ? " selected" : "") + '>' + esc(C[c].nm || "") + '</option>'; }).join("") + '</select></label>';
  h += '<label style="display:block;font-size:13px;font-weight:700;margin-bottom:7px">상품<select id="boE_i" style="width:100%;padding:7px;font-size:15px;border:1px solid #cbd5e1;border-radius:7px">' + _boItemOpts(o.cid || _boSort(C)[0], o.ik) + '</select></label>';
  h += '<div style="display:flex;gap:6px"><div style="flex:1">' + I("받는분", "boE_nm", o.nm) + '</div><div style="width:80px">' + I("수량", "boE_q", o.qty || 1, "", "number") + '</div></div>';
  h += '<div style="display:flex;gap:6px"><div style="flex:1">' + I("전화", "boE_t", o.tel, "010-") + '</div><div style="flex:1">' + I("전화2", "boE_t2", o.tel2) + '</div></div>' + I("주소", "boE_a", o.addr) + I("배송 메모", "boE_m", o.msg);
  if(k){ h += '<div style="display:flex;gap:6px"><div style="flex:1">' + I("업체에 줄 단가 (이 주문만)", "boE_cost", o.cost, "", "number") + '</div><div style="flex:1">' + I("판매가 (이 주문만)", "boE_sale", o.sale, "", "number") + '</div></div>' + I("송장번호", "boE_inv", o.inv); }
  h += '<div style="display:flex;justify-content:space-between;gap:6px;margin-top:8px"><span>' + (k ? _boB("#dc2626", "🗑 지우기", "boOrdDel('" + k + "')") : "") + '</span><span style="display:flex;gap:6px">' + _boB("#475569", "취소", "closePopup()") + _boB("#16a34a", "💾 저장", "boOrdSave('" + (k || "") + "')", "padding:8px 20px") + '</span></div>';
  openPopup(h, 460);
}
function boOrdSave(k){
  var g = function(id){ return String((document.getElementById(id) || {}).value || "").trim(); }, d = BO.day, O = BO.D[d] = BO.D[d] || {};
  var cid = g("boE_c"), ik = g("boE_i"); if(!cid || !ik) return toast("업체와 상품을 골라 주세요", true);
  var r = _boMk(cid, ik, { nm: g("boE_nm"), qty: g("boE_q"), tel: g("boE_t"), tel2: g("boE_t2"), addr: g("boE_a"), msg: g("boE_m") });
  if(!r.nm || !r.addr) return toast("받는분과 주소를 넣어 주세요", true);
  if(k){ var old = O[k] || {}; r.at = old.at || r.at; r.by = old.by || r.by;
    if(cid === old.cid && ik === old.ik){ r.cost = _boN(g("boE_cost")); r.sale = _boN(g("boE_sale")); }   // 같은 상품이면 이 주문만 바꾼 값
    var inv = g("boE_inv"); if(inv) r.inv = inv; }
  var id = k || _boDRef(d).push().key;
  _boDRef(d + "/" + id).set(r).then(function(){ O[id] = r; closePopup(); toast("💾 저장"); draw(); }).catch(function(e){ toast("저장 실패: " + e.message, true); });
}
function boOrdDel(k){ var o = (BO.D[BO.day] || {})[k] || {}; if(!confirm((o.nm || "") + " 주문을 지울까요?")) return;
  _boDRef(BO.day + "/" + k).remove().then(function(){ delete BO.D[BO.day][k]; closePopup(); toast("지웠어요"); draw(); }).catch(function(e){ toast("지우기 실패: " + e.message, true); }); }

// ── 업체·상품 ──
function boCatEdit(){
  var C = _boCust(), h = '<h3 style="margin:0 0 8px">⚙ 업체 · 상품 <button class="btn" style="background:#475569;color:#fff;float:right" onclick="closePopup()">닫기</button></h3>';
  h += '<div class="mut" style="font-size:12.5px;margin-bottom:8px">업체마다 상품 이름 · 업체에 줄 단가 · 판매가를 적어 두면 주문 넣을 때 고르기만 하면 돼요</div>';
  h += _boSort(C).map(function(c){ var I = C[c].items || {}; return '<div style="border:1px solid #cbd5e1;border-radius:8px;padding:8px;margin-bottom:6px"><div style="display:flex;justify-content:space-between;align-items:center"><b style="font-size:15px">🏢 ' + esc(C[c].nm || "") + '</b>' + _boB("#475569", "✏ 고치기", "boCustEdit('" + c + "')", "padding:3px 10px;font-size:12.5px") + '</div>'
    + '<div style="font-size:12.5px;color:#334155;margin-top:3px">' + (_boSort(I).map(function(k){ return esc(I[k].nm) + ' (줄 ' + _boW(I[k].cost) + ' · 판매 ' + _boW(I[k].sale) + ')'; }).join(" · ") || '<span style="color:#dc2626">상품 없음</span>') + '</div></div>'; }).join("");
  h += _boB("#16a34a", "+ 업체", "boCustEdit('')");
  openPopup(h, 560);
}
function boCustEdit(c){
  var C = c ? _boCust()[c] || {} : {}, I = C.items || {}, ks = _boSort(I);
  var inp = function(cls, v, ph, w, num){ return '<input class="' + cls + '" value="' + esc(v == null || v === "" ? "" : String(v)) + '" placeholder="' + ph + '"' + (num ? ' inputmode="numeric"' : '') + ' style="width:' + w + ';padding:6px;font-size:14px;border:1px solid #cbd5e1;border-radius:6px;box-sizing:border-box' + (num ? ';text-align:right' : '') + '">'; };
  var row = function(k, it){ return '<tr data-ik="' + (k || "") + '"><td style="padding:2px">' + inp("boI_nm", it.nm, "예: 장어 초벌 2kg", "100%") + '</td><td style="padding:2px">' + inp("boI_c", it.cost, "줄 단가", "92px", 1) + '</td><td style="padding:2px">' + inp("boI_s", it.sale, "판매가", "92px", 1) + '</td></tr>'; };
  var h = '<h3 style="margin:0 0 8px">' + (c ? "🏢 업체 고치기" : "+ 업체") + '</h3>';
  h += '<div style="display:flex;gap:6px"><label style="flex:1;font-size:13px;font-weight:700">업체 이름<input id="boC_nm" value="' + esc(C.nm || "") + '" style="width:100%;padding:7px;font-size:15px;border:1px solid #cbd5e1;border-radius:7px;box-sizing:border-box"></label><label style="flex:1;font-size:13px;font-weight:700">전화 (송장 문자 받을 번호)<input id="boC_tel" value="' + esc(C.tel || "") + '" style="width:100%;padding:7px;font-size:15px;border:1px solid #cbd5e1;border-radius:7px;box-sizing:border-box"></label></div>';
  h += '<div style="display:flex;gap:6px;margin-top:6px"><label style="flex:1;font-size:13px;font-weight:700">누가 보내나요<select id="boC_ship" style="width:100%;padding:7px;font-size:15px;border:1px solid #cbd5e1;border-radius:7px"><option value="us"' + (C.ship !== "them" ? " selected" : "") + '>우리가 모아서 보냄 (롯데 와꾸에 같이)</option><option value="them"' + (C.ship === "them" ? " selected" : "") + '>업체가 직접 보냄 (주문 넘기고 송장 받음)</option></select></label>'
    + '<label style="width:150px;font-size:13px;font-weight:700">업체 택배사<select id="boC_cour" style="width:100%;padding:7px;font-size:15px;border:1px solid #cbd5e1;border-radius:7px">' + BO_COURS.map(function(x){ return '<option' + ((C.cour || "롯데택배") === x ? " selected" : "") + '>' + x + '</option>'; }).join("") + '</select></label></div>';
  h += '<label style="display:block;font-size:13px;font-weight:700;margin:6px 0">메모<input id="boC_note" value="' + esc(C.note || "") + '" style="width:100%;padding:7px;font-size:15px;border:1px solid #cbd5e1;border-radius:7px;box-sizing:border-box"></label>';
  h += '<div style="font-size:13px;font-weight:700;margin:6px 0 2px">상품 <span class="mut" style="font-weight:400">— 이름을 비우면 그 상품은 지워져요 (이미 넣은 주문은 그대로)</span></div><table style="width:100%;border-collapse:collapse" id="boItBox"><thead><tr style="font-size:12px;color:#475569"><th style="text-align:left">상품 이름</th><th>업체에 줄 단가</th><th>판매가</th></tr></thead><tbody>'
    + ks.map(function(k){ return row(k, I[k]); }).join("") + row("", {}) + row("", {}) + row("", {}) + '</tbody></table>';
  h += '<div style="display:flex;justify-content:space-between;gap:6px;margin-top:10px"><span>' + (c ? _boB("#dc2626", "🗑 업체 지우기", "boCustDel('" + c + "')") : "") + '</span><span style="display:flex;gap:6px">' + _boB("#475569", "취소", "closePopup()") + _boB("#16a34a", "💾 저장", "boCustSave('" + (c || "") + "')", "padding:8px 20px") + '</span></div>';
  openPopup(h, 560);
}
function boCustSave(c){
  var g = function(id){ return String((document.getElementById(id) || {}).value || "").trim(); }, nm = g("boC_nm"); if(!nm) return toast("업체 이름을 넣어 주세요", true);
  var C = _boCust(), old = c ? C[c] || {} : {}, items = {}, ord = 0;
  Array.prototype.forEach.call(document.querySelectorAll("#boItBox tbody tr"), function(tr){ var q = function(cl){ var e = tr.querySelector("." + cl); return e ? String(e.value || "").trim() : ""; };
    var n = q("boI_nm"); if(!n) return; ord++; var k = tr.getAttribute("data-ik") || _boRef("cust").push().key; items[k] = Object.assign({}, (old.items || {})[k] || {}, { nm: n, cost: _boN(q("boI_c")), sale: _boN(q("boI_s")), ord: ord }); });
  var o = Object.assign({}, old, { nm: nm, tel: g("boC_tel"), note: g("boC_note"), items: items, ship: g("boC_ship") === "them" ? "them" : "us", cour: g("boC_cour") || "롯데택배" });
  if(!c){ var mx = 0; Object.keys(C).forEach(function(x){ mx = Math.max(mx, _boN(C[x].ord)); }); o.ord = mx + 1; }
  var id = c || _boRef("cust").push().key;
  _boRef("cust/" + id).set(o).then(function(){ BO.C.cust = BO.C.cust || {}; BO.C.cust[id] = o; BO.cid = id; closePopup(); toast("💾 " + nm); draw(); }).catch(function(e){ toast("저장 실패: " + e.message, true); });
}
function boCustDel(c){ var C = _boCust()[c] || {}; if(!confirm((C.nm || "") + " 업체를 지울까요? (이미 넣은 주문은 그대로 남아요)")) return;
  _boRef("cust/" + c).remove().then(function(){ delete BO.C.cust[c]; BO.cid = ""; closePopup(); toast("지웠어요"); draw(); }).catch(function(e){ toast("지우기 실패: " + e.message, true); }); }
function boCfgEdit(){
  var F = _boCfg(), I = function(lb, id, v, ph){ return '<label style="display:block;font-size:13px;font-weight:700;margin-bottom:7px">' + lb + '<input id="' + id + '" value="' + esc(v || "") + '" placeholder="' + (ph || "") + '" style="width:100%;padding:7px;font-size:15px;border:1px solid #cbd5e1;border-radius:7px;box-sizing:border-box;font-weight:400"></label>'; };
  var h = '<h3 style="margin:0 0 8px">⚙ 롯데 와꾸 · 보내는 분</h3>' + I("보내는분", "boF_n", F.snm) + I("보내는분 핸드폰", "boF_t", F.stel) + I("보내는분 주소", "boF_a", F.saddr) + I("「냉동굴비」 칸에 넣을 말", "boF_k", F.kind, "예: 냉동굴비") + I("택배사 (업체에 돌려줄 때 표시)", "boF_c", F.cour || "롯데택배");
  h += '<div style="display:flex;justify-content:flex-end;gap:6px">' + _boB("#475569", "취소", "closePopup()") + _boB("#16a34a", "💾 저장", "boCfgSave()", "padding:8px 20px") + '</div>';
  openPopup(h, 440);
}
function boCfgSave(){ var g = function(id){ return String((document.getElementById(id) || {}).value || "").trim(); }, o = { snm: g("boF_n"), stel: g("boF_t"), saddr: g("boF_a"), kind: g("boF_k"), cour: g("boF_c") || "롯데택배" };
  _boRef("cfg").set(o).then(function(){ BO.C.cfg = o; closePopup(); toast("💾 저장"); draw(); }).catch(function(e){ toast("저장 실패: " + e.message, true); }); }

// ── 롯데 와꾸 · 송장 · 업체별 돌려주기 ──
var BO_WAKU = ["받는분", "받는분 전화번호1", "받는분 전화번호2", "받는분 주소", "보내는분", "보내는분 핸드폰번호", "보내는분 전화번호", "보내는분 주소", "BOX수량", "냉동굴비", "상품명", "배송메세지", "운임", "박스타입", "우편번호", "박스크기", "주문번호", "금액", "운송장번호"];
function _boXl(aoa, cols, file, sheet){
  if(typeof XLSX === "undefined") return toast("엑셀 도구를 아직 못 불러왔어요 — 잠시 뒤 다시", true);
  var ws = XLSX.utils.aoa_to_sheet(aoa); ws["!cols"] = cols.map(function(w){ return { wch: w }; });
  Object.keys(ws).forEach(function(a){ if(a[0] === "!") return; var c = XLSX.utils.decode_cell(a); if(ws[a].t === "s" || c.r === 0) ws[a].z = "@";
    ws[a].s = { font: { name: "맑은 고딕", sz: 10, bold: c.r === 0 }, alignment: { vertical: "center" }, fill: c.r === 0 ? { fgColor: { rgb: "DBEAFE" } } : undefined }; });
  var wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, sheet || "Sheet1"); XLSX.writeFile(wb, file.replace(/[\\\/:*?"<>|]/g, "_"));
}
function boWaku(){
  var O = BO.D[BO.day] || {}, F = _boCfg(), ks = _boOrdKs(O).filter(function(k){ return _boShip(O[k].cid) === "us"; }); if(!ks.length) return toast("우리가 보내는 주문이 없어요 (업체가 직접 보내는 것만 있어요)", true);
  if(!F.snm && !confirm("보내는 분이 비어 있어요 (⚙ 보내는 분). 그래도 만들까요?")) return;
  var aoa = [BO_WAKU.slice()];
  ks.forEach(function(k){ var o = O[k], q = _boN(o.qty) || 1;
    aoa.push([o.nm || "", o.tel || "", o.tel2 || "", o.addr || "", F.snm || "", F.stel || "", "", F.saddr || "", q, F.kind || "", o.inm || "", o.msg || "", "", "", "", "", "BO" + BO.day.replace(/-/g, "").slice(2) + "-" + k.slice(-6), _boN(o.sale) * q || "", o.inv || ""]); });
  _boXl(aoa, [10, 15, 15, 55, 16, 15, 12, 26, 8, 10, 16, 14, 6, 8, 8, 8, 16, 10, 14], "롯데택배와꾸_업체주문_" + BO.day.replace(/-/g, "") + ".xlsx", "Sheet1");
}
function boInvFile(inp){
  var f = inp.files && inp.files[0]; inp.value = ""; if(!f) return;
  if(typeof XLSX === "undefined") return toast("엑셀 도구를 아직 못 불러왔어요", true);
  var rd = new FileReader();
  rd.onload = function(ev){
    try {
      var wb = XLSX.read(ev.target.result, { type: "array" }), R = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: "", raw: false });
      var hi = -1, col = {};
      for(var i = 0; i < Math.min(R.length, 15) && hi < 0; i++){ var r = R[i].map(function(x){ return String(x).replace(/\s/g, ""); });
        var fi = function(re){ for(var j = 0; j < r.length; j++) if(re.test(r[j])) return j; return -1; };
        var iv = fi(/운송장|송장번호/); if(iv >= 0){ hi = i; col = { inv: iv, ord: fi(/주문번호/), nm: fi(/^(받는분|수하인|수취인|수령인|받는사람)(명|성명)?$/), tel: fi(/^(받는분|수하인|수취인|수령인)?(전화|핸드폰|휴대폰|연락처)/) }; } }
      if(hi < 0) return toast("송장번호 칸을 못 찾았어요", true);
      var O = BO.D[BO.day] || {}, ks = _boOrdKs(O).filter(function(k){ return _boShip(O[k].cid) === "us"; }), up = {}, n = 0, miss = 0, used = {}, cr = _boCfg().cour || "롯데택배";
      var key4 = function(t){ var d = String(t || "").replace(/\D/g, ""); return d.slice(-4); };
      R.slice(hi + 1).forEach(function(r){ var inv = String(r[col.inv] || "").replace(/\s/g, ""); if(!/\d{8,}/.test(inv)) return;
        var on = col.ord >= 0 ? String(r[col.ord] || "") : "", nm = col.nm >= 0 ? String(r[col.nm] || "").trim() : "", t4 = col.tel >= 0 ? key4(r[col.tel]) : "", hit = "";
        if(on){ var m = on.match(/BO\d{6}-(.{6})$/); if(m) hit = ks.filter(function(k){ return k.slice(-6) === m[1]; })[0] || ""; }   // ① 주문번호
        if(!hit && nm && t4) hit = ks.filter(function(k){ return !used[k] && O[k].nm === nm && (key4(O[k].tel) === t4 || key4(O[k].tel2) === t4); })[0] || "";   // ② 이름+전화 끝4
        if(!hit && nm){ var c = ks.filter(function(k){ return !used[k] && O[k].nm === nm; }); if(c.length === 1) hit = c[0]; }   // ③ 이름이 딱 하나
        if(hit){ used[hit] = 1; up[hit + "/inv"] = inv; up[hit + "/cour"] = cr; n++; } else miss++; });
      if(!n) return toast("맞는 주문을 못 찾았어요 (날짜 " + BO.day + " 맞나요?)", true);
      _boDRef(BO.day).update(up).then(function(){ Object.keys(up).forEach(function(p){ var a = p.split("/"); O[a[0]][a[1]] = up[p]; }); toast("🚚 송장 " + n + "건 붙였어요" + (miss ? " · 못 맞춘 줄 " + miss + "개" : "")); draw(); })
        .catch(function(e){ toast("저장 실패: " + e.message, true); });
    } catch(e){ toast("파일 읽기 실패: " + e.message, true); }
  };
  rd.readAsArrayBuffer(f);
}
// ── 🚚 업체별 송장 넣기 (업체마다 따로 · 택배사도 따로) ──
function boInvEdit(c){
  var O = BO.D[BO.day] || {}, ks = _boOrdKs(O).filter(function(k){ return O[k].cid === c; }), C = _boCust()[c] || {}, dc = _boCour(c);
  var h = '<h3 style="margin:0 0 6px">🚚 ' + esc(C.nm || "") + ' 송장 넣기 <span class="mut" style="font-size:12.5px;font-weight:400">' + BO.day + ' · ' + ks.length + '건</span></h3>';
  h += '<div class="mut" style="font-size:12.5px;margin-bottom:6px">업체가 보내 준 송장을 칸마다 넣거나, 아래에 「이름 송장번호」 줄을 붙여넣고 「채우기」 · 이 업체 주문에만 붙어요</div>';
  h += '<div style="display:flex;gap:6px;align-items:center;margin-bottom:6px"><span style="font-size:13px;font-weight:700">택배사</span><select id="boIv_c" style="padding:6px;font-size:14px;border:1px solid #cbd5e1;border-radius:6px">' + BO_COURS.map(function(x){ return '<option' + (x === dc ? " selected" : "") + '>' + x + '</option>'; }).join("") + '</select><span class="mut" style="font-size:12px">줄마다 다르면 줄에서 고르세요</span></div>';
  h += '<div style="max-height:46vh;overflow:auto"><table style="width:100%;border-collapse:collapse;font-size:13.5px"><tbody>' + ks.map(function(k){ var o = O[k];
    return '<tr data-k="' + k + '" style="border-bottom:1px solid #f1f5f9"><td style="padding:4px"><b>' + esc(o.nm || "") + '</b><div style="font-size:11.5px;color:#64748b">' + esc(o.tel || "") + ' · ' + esc(o.inm || "") + '</div></td>'
      + '<td style="padding:4px"><select class="boIv_rc" style="padding:5px;font-size:13px;max-width:110px"><option value="">(위 택배사)</option>' + BO_COURS.map(function(x){ return '<option' + (o.cour === x && o.cour !== dc ? " selected" : "") + '>' + x + '</option>'; }).join("") + '</select></td>'
      + '<td style="padding:4px"><input class="boIv_n" value="' + esc(o.inv || "") + '" inputmode="numeric" placeholder="송장번호" style="width:140px;padding:6px;font-size:14px;border:1px solid #cbd5e1;border-radius:6px"></td></tr>'; }).join("") + '</tbody></table></div>';
  h += '<textarea id="boIv_t" rows="3" placeholder="붙여넣기 예)&#10;홍길동 123456789012&#10;김철수 010-1234-5678 223456789012" style="width:100%;margin-top:6px;padding:7px;font-size:13.5px;border:1px solid #cbd5e1;border-radius:7px;box-sizing:border-box"></textarea>';
  h += '<div style="display:flex;justify-content:space-between;gap:6px;margin-top:6px">' + _boB("#1d4ed8", "📋 채우기", "boInvFill('" + c + "')") + '<span style="display:flex;gap:6px">' + _boB("#475569", "취소", "closePopup()") + _boB("#16a34a", "💾 저장", "boInvSave('" + c + "')", "padding:8px 20px") + '</span></div>';
  openPopup(h, 560);
}
function boInvFill(c){
  var O = BO.D[BO.day] || {}, t = (document.getElementById("boIv_t") || {}).value || "", rows = Array.prototype.slice.call(document.querySelectorAll("#popBody tr[data-k]")), n = 0, used = {};
  var lines = t.split(/\n/).map(function(l){ return l.trim(); }).filter(Boolean), nums = [];
  lines.forEach(function(l){ var m = l.replace(BO_TEL, " ").match(/\d[\d-]{8,}\d/); if(!m) return; var inv = m[0].replace(/-/g, ""), nm = (l.match(/[가-힣]{2,5}/) || [""])[0], tm = l.match(BO_TEL), t4 = tm ? tm[0].replace(/\D/g, "").slice(-4) : "";
    var tr = rows.filter(function(r){ var o = O[r.getAttribute("data-k")]; return !used[r.getAttribute("data-k")] && nm && o.nm === nm && (!t4 || String(o.tel || "").replace(/\D/g, "").slice(-4) === t4 || String(o.tel2 || "").replace(/\D/g, "").slice(-4) === t4); });
    if(tr.length >= 1 && (tr.length === 1 || t4)){ used[tr[0].getAttribute("data-k")] = 1; tr[0].querySelector(".boIv_n").value = inv; n++; } else nums.push(inv); });
  // 이름 없이 번호만 → 비어 있는 칸에 위에서부터 (개수가 딱 맞을 때만)
  var empty = rows.filter(function(r){ return !used[r.getAttribute("data-k")] && !r.querySelector(".boIv_n").value; });
  if(nums.length && nums.length === empty.length){ empty.forEach(function(r, i){ r.querySelector(".boIv_n").value = nums[i]; }); n += nums.length; nums = []; }
  toast(n ? "📋 " + n + "칸 채웠어요" + (nums.length ? " · 못 맞춘 번호 " + nums.length + "개" : "") + " — 확인하고 저장" : "맞는 이름을 못 찾았어요", !n);
}
function boInvSave(c){
  var O = BO.D[BO.day] || {}, dc = (document.getElementById("boIv_c") || {}).value || _boCour(c), up = {}, n = 0;
  Array.prototype.forEach.call(document.querySelectorAll("#popBody tr[data-k]"), function(r){ var k = r.getAttribute("data-k"), v = String(r.querySelector(".boIv_n").value || "").replace(/[\s-]/g, ""), rc = r.querySelector(".boIv_rc").value || dc;
    if(v === String(O[k].inv || "") && (!v || rc === _boOCour(O[k]))) return; up[k + "/inv"] = v || null; up[k + "/cour"] = v ? rc : null; if(v) n++; });
  if(!Object.keys(up).length){ closePopup(); return; }
  _boDRef(BO.day).update(up).then(function(){ Object.keys(up).forEach(function(p){ var a = p.split("/"); if(up[p] === null) delete O[a[0]][a[1]]; else O[a[0]][a[1]] = up[p]; }); closePopup(); toast("🚚 송장 " + n + "건 저장"); draw(); }).catch(function(e){ toast("저장 실패: " + e.message, true); });
}
function _boCustList(c, O){ O = O || BO.D[BO.day] || {}; return _boOrdKs(O).filter(function(k){ return O[k].cid === c; }).map(function(k){ return O[k]; }); }
function boCustFile(c){
  var L = _boCustList(c), C = _boCust()[c] || {}, nm = C.nm || (L[0] || {}).cnm || "", cour = _boCfg().cour || "롯데택배"; if(!L.length) return;
  var aoa = [["받는분", "전화", "주소", "상품", "수량", "단가", "금액", "택배사", "송장번호", "배송 메모"]];
  L.forEach(function(o){ var q = _boN(o.qty) || 1; aoa.push([o.nm || "", o.tel || "", o.addr || "", o.inm || "", q, _boN(o.cost), _boN(o.cost) * q, o.inv ? _boOCour(o) : "", o.inv || "", o.msg || ""]); });
  var s = _boSum(L); aoa.push(["합계", "", "", "", s.q, "", s.cost, "", "", ""]);
  _boXl(aoa, [10, 15, 50, 18, 6, 10, 12, 10, 16, 16], nm + "_송장_" + BO.day.replace(/-/g, "") + ".xlsx", "송장");
}
function boCustSms(c){
  var L = _boCustList(c), C = _boCust()[c] || {}, nm = C.nm || (L[0] || {}).cnm || "", cour = _boCfg().cour || "롯데택배"; if(!L.length) return;
  var t = "[" + (_boCfg().snm || "가문굴비") + "] " + nm + "님 " + (+BO.day.slice(5, 7)) + "/" + (+BO.day.slice(8, 10)) + " 주문 송장입니다\n" + L.map(function(o){ var q = _boN(o.qty) || 1; return "- " + (o.nm || "") + " " + (o.inm || "") + (q > 1 ? " ×" + q : "") + " : " + (o.inv ? _boOCour(o) + " " + o.inv : "송장 준비중"); }).join("\n");
  var h = '<h3 style="margin:0 0 6px">💬 ' + esc(nm) + ' 송장 문자</h3><div class="mut" style="font-size:12.5px;margin-bottom:6px">받는 번호: <b>' + esc(C.tel || "(업체 전화 없음 — ⚙ 업체에서 넣어 주세요)") + '</b> · 복사해서 문자·카톡으로 보내세요</div>'
    + '<textarea id="boSmsT" rows="' + Math.min(14, L.length + 3) + '" style="width:100%;padding:8px;font-size:14px;border:1px solid #cbd5e1;border-radius:7px;box-sizing:border-box">' + esc(t) + '</textarea>'
    + '<div style="display:flex;justify-content:flex-end;gap:6px;margin-top:6px">' + _boB("#475569", "닫기", "closePopup()") + _boB("#0f766e", "📋 복사", "boCopy()", "padding:8px 18px") + '</div>';
  openPopup(h, 480);
}
function boCopy(){ var e = document.getElementById("boSmsT"); if(!e) return; var ok = function(){ toast("📋 복사했어요"); };
  if(navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(e.value).then(ok, function(){ e.select(); document.execCommand("copy"); ok(); }); else { e.select(); document.execCommand("copy"); ok(); } }

// ── 🏢 업체별 한 달 정산 ──
function _boMonth(){
  var ym = BO.ym, C = _boCust();
  var h = '<div class="card" style="margin-bottom:10px;display:flex;gap:6px;align-items:center;flex-wrap:wrap"><input type="month" value="' + ym + '" onchange="BO.ym=this.value;BO.M=null;draw()" style="padding:5px;font-size:15px;font-weight:800;border:1.5px solid #1d4ed8;border-radius:7px"><span class="mut" style="font-size:12.5px">업체마다 이 달에 쌓인 주문 · 줄 돈 · 판매 · 남는 돈</span></div>';
  if(!BO.M || BO.M.ym !== ym){ if(!BO.mLoading){ BO.mLoading = 1; _boDRef().orderByKey().startAt(ym + "-01").endAt(ym + "-31").once("value").then(function(s){ BO.mLoading = 0; BO.M = { ym: ym, D: s.val() || {} }; Object.keys(BO.M.D).forEach(function(d){ BO.D[d] = BO.M.D[d]; }); draw(); }).catch(function(e){ BO.mLoading = 0; toast("불러오기 실패: " + e.message, true); }); }
    return h + '<div class="card"><div class="mut">📡 ' + ym + ' 불러오는 중...</div></div>'; }
  var G = {}, days = Object.keys(BO.M.D).sort();
  days.forEach(function(d){ var O = BO.M.D[d]; Object.keys(O).forEach(function(k){ var o = O[k]; (G[o.cid] = G[o.cid] || { nm: (C[o.cid] || {}).nm || o.cnm, L: [], days: {} }).L.push(o); G[o.cid].days[d] = (G[o.cid].days[d] || 0) + 1; }); });
  var cs = Object.keys(G).sort(function(a, b){ return String(G[a].nm).localeCompare(String(G[b].nm)); });
  if(!cs.length) return h + '<div class="card mut" style="text-align:center;padding:18px">' + ym + ' 주문이 없어요</div>';
  var all = []; cs.forEach(function(c){ all = all.concat(G[c].L); }); var S = _boSum(all);
  h += '<div class="card" style="margin-bottom:10px;border:2px solid #1d4ed8"><b style="font-size:16px">' + ym.replace("-", "년 ") + '월 전체 ' + S.n + '건</b> &nbsp; ' + _boMoney(S, 1) + '</div>';
  var th = function(t, a){ return '<th style="padding:7px 8px;background:#1d4ed8;color:#fff;font-size:13px;white-space:nowrap;text-align:' + (a || "left") + '">' + t + '</th>'; };
  var td = function(v, a, ex){ return '<td style="padding:6px 8px;border-bottom:1px solid #f1f5f9;text-align:' + (a || "left") + ';' + (ex || "") + '">' + v + '</td>'; };
  h += '<div class="card" style="padding:0;overflow:auto"><table style="width:100%;border-collapse:collapse;font-size:14px"><thead><tr>' + th("업체") + th("건수", "right") + th("수량", "right") + th("업체에 줄 돈", "right") + th("판매 금액", "right") + th("남는 돈", "right") + th("주문한 날") + th("") + '</tr></thead><tbody>';
  cs.forEach(function(c){ var s = _boSum(G[c].L);
    h += '<tr>' + td('<b>' + esc(G[c].nm || "") + '</b>') + td(s.n, "right") + td(s.q, "right") + td('<b style="color:#b45309">' + _boW(s.cost) + '</b>', "right") + td(_boW(s.sale), "right", "color:#1d4ed8") + td('<b style="color:' + (s.gain < 0 ? "#dc2626" : "#15803d") + '">' + _boW(s.gain) + '</b>', "right")
      + td(Object.keys(G[c].days).map(function(d){ return '<a href="javascript:void(0)" onclick="BO.view=\'day\';BO.day=\'' + d + '\';draw()" style="margin-right:6px">' + (+d.slice(8)) + '일(' + G[c].days[d] + ')</a>'; }).join(""), "", "font-size:12.5px")
      + td(_boB("#1d4ed8", "📤 정산 엑셀", "boMonXl('" + c + "')", "padding:3px 9px;font-size:12px")) + '</tr>'; });
  h += '</tbody></table></div>';
  return h;
}
function boMonXl(c){
  var M = BO.M || { D: {} }, C = _boCust()[c] || {}, L = [], cour = _boCfg().cour || "롯데택배";
  Object.keys(M.D).sort().forEach(function(d){ var O = M.D[d]; _boOrdKs(O).forEach(function(k){ if(O[k].cid === c) L.push([d, O[k]]); }); });
  if(!L.length) return; var nm = C.nm || L[0][1].cnm || "";
  var aoa = [["날짜", "받는분", "주소", "상품", "수량", "업체에 줄 단가", "업체에 줄 돈", "판매가", "판매 금액", "택배사", "송장번호"]];
  L.forEach(function(x){ var o = x[1], q = _boN(o.qty) || 1; aoa.push([x[0], o.nm || "", o.addr || "", o.inm || "", q, _boN(o.cost), _boN(o.cost) * q, _boN(o.sale), _boN(o.sale) * q, o.inv ? _boOCour(o) : "", o.inv || ""]); });
  var s = _boSum(L.map(function(x){ return x[1]; })); aoa.push(["합계", "", "", "", s.q, "", s.cost, "", s.sale, "", ""]);
  _boXl(aoa, [11, 10, 46, 18, 6, 12, 12, 10, 12, 10, 16], nm + "_정산_" + M.ym.replace("-", "") + ".xlsx", "정산");
}
