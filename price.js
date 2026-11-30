// ════════ 💲 단가표 — 우리 기본 단가표 + 업체마다 따로 (업체가 부르는 이름 · 포장 방식별 단가 · 뺄 품목) ════════
//   /main/Price/packs/{pk} = { nm 포장 방식(박스째·지함상자+가방·스티로폼만 …), ord }
//   /main/Price/base = { ttl 제목, foot:[아래 줄…], items:{k:{g 품명(장대·오가…), w 중량·규격, n 입수, pp:{pk: 단가(숫자 또는 "상담")}, ord}}, at }
//   /main/Price/cust/{id} = { nm 업체명, packs:[pk…](이 업체에 보여 줄 포장), adj:{t:"won"|"pct", v}, al:{품목키: 업체가 부르는 이름}, p:{품목키:{pk: 단가}}, off:{품목키:true}, note, ord, at }
//   업체 단가 = 따로 적은 값 → 없으면 우리 기본 단가(같은 포장) + 조정(원 그대로 · %는 100원 단위 반올림) · "상담" 같은 글자는 그대로
//   인쇄·엑셀: 포장 한 가지면 왼쪽/오른쪽 두 칸(가문굴비 단가표 엑셀 모양), 여러 가지면 포장마다 단가 칸
//   ⚠ 공개 코드 — 업체 이름·단가·계좌는 DB에만
var PR = { D: null, loading: false, sel: "base", dt: "" };
function _prRef(p){ return fbDb.ref("/main/Price" + (p ? "/" + p : "")); }
function _prCan(){ return typeof _bsCan === "function" ? _bsCan() : !!ME; }
function _prN(v){ var n = Number(String(v == null ? "" : v).replace(/[,원\s]/g, "")); return isFinite(n) ? n : 0; }
function _prIsN(v){ return v !== "" && v != null && /^-?[\d,]+(\.\d+)?$/.test(String(v).trim()); }
function _prW(v){ return _prIsN(v) ? Math.round(_prN(v)).toLocaleString("ko-KR") : String(v == null ? "" : v); }
function _prE(v){ return v === undefined || v === null || v === ""; }
function _prB(bg, lb, on, ex){ return '<button class="btn" style="background:' + bg + ';color:#fff;font-weight:800;' + (ex || "") + '" onclick="' + on + '">' + lb + '</button>'; }
function _prToday(){ return typeof _bsToday === "function" ? _bsToday() : new Date().toISOString().slice(0, 10); }
function _prLoad(){
  if(PR.loading) return; PR.loading = true;
  _prRef().once("value").then(function(s){ PR.loading = false; PR.D = s.val() || {}; if(/^pr/.test(CTAB)) draw(); })
    .catch(function(e){ PR.loading = false; PR.D = {}; toast("단가표 불러오기 실패: " + e.message, true); });
}
function _prBase(){ return (PR.D || {}).base || {}; }
function _prCusts(){ return (PR.D || {}).cust || {}; }
function _prSort(O){ return Object.keys(O || {}).sort(function(a, b){ return _prN(O[a].ord) - _prN(O[b].ord) || (a < b ? -1 : 1); }); }
function _prPackKs(){ return _prSort((PR.D || {}).packs); }
function _prPackNm(pk){ return (((PR.D || {}).packs || {})[pk] || {}).nm || ""; }
function _prItemKs(){ return _prSort(_prBase().items); }
function _prGroups(){   // [{g, ks:[…]}] 품명 처음 나온 순서
  var I = _prBase().items || {}, G = [], at = {};
  _prItemKs().forEach(function(k){ var g = I[k].g || ""; if(!(g in at)){ at[g] = G.length; G.push({ g: g, ks: [] }); } G[at[g]].ks.push(k); });
  return G;
}
function _prCustKs(){ var C = _prCusts(); return Object.keys(C).sort(function(a, b){ return _prN(C[a].ord) - _prN(C[b].ord) || String(C[a].nm || "").localeCompare(String(C[b].nm || "")); }); }
function _prCu(cid){ return cid && cid !== "base" ? _prCusts()[cid] || null : null; }
function _prPacksOf(cid, scr){ var C = _prCu(cid), all = _prPackKs(); if(!C){ if(scr) return all; var I = _prBase().items || {}, u = all.filter(function(pk){ return Object.keys(I).some(function(k){ return !_prE((I[k].pp || {})[pk]); }); }); return u.length ? u : all.slice(0, 1); } var s = (C.packs || []).filter(function(pk){ return all.indexOf(pk) >= 0; }); return s.length ? all.filter(function(pk){ return s.indexOf(pk) >= 0; }) : all.slice(0, 1); }
// 단가
function _prBaseP(k, pk){ return (((_prBase().items || {})[k] || {}).pp || {})[pk]; }
function _prAdj(p, A){ if(!_prIsN(p) || !A || !_prN(A.v)) return p; var b = _prN(p);
  return A.t === "pct" ? Math.round(b * (1 + _prN(A.v) / 100) / 100) * 100 : b + _prN(A.v); }
function _prOwn(k, pk, cid){ var C = _prCu(cid); return C ? ((C.p || {})[k] || {})[pk] : undefined; }
function _prPrice(k, pk, cid){ var C = _prCu(cid), b = _prBaseP(k, pk); if(!C) return b; var o = _prOwn(k, pk, cid); return !_prE(o) ? o : _prAdj(b, C.adj); }
function _prOff(k, cid){ var C = _prCu(cid); return !!(C && (C.off || {})[k]); }
function _prAl(k, cid){ var C = _prCu(cid); return C ? ((C.al || {})[k] || "") : ""; }

// ════════ 화면 ════════
function dPrList(){
  if(!PR.D){ _prLoad(); return '<div class="card"><div class="mut">📡 단가표 불러오는 중...</div></div>'; }
  var can = _prCan(), mob = window.innerWidth < 760, B = _prBase(), C = _prCusts(), sel = PR.sel;
  if(sel !== "base" && !C[sel]) sel = PR.sel = "base";
  var h = '<div class="card" style="margin-bottom:10px;background:#fffbeb;border:1px solid #fcd34d"><b style="font-size:18px;color:#92400e">💲 단가표</b>'
    + '<div class="mut" style="font-size:12.5px">우리 기본 단가표를 포장 방식별로 적어 두고 · 업체마다 부르는 이름 · 받는 포장 · 단가를 따로 · 인쇄·엑셀로 보내기</div></div>';
  // 업체 고르기
  h += '<div style="display:flex;gap:5px;flex-wrap:wrap;align-items:center;margin-bottom:10px">';
  var pill = function(id, lb){ var on = id === sel; return '<button class="btn" onclick="PR.sel=\'' + id + '\';draw()" style="padding:6px 13px;font-weight:900;font-size:14px;background:' + (on ? "#92400e" : "#fff") + ';color:' + (on ? "#fff" : "#92400e") + ';border:1.5px solid #92400e">' + lb + '</button>'; };
  h += pill("base", "📋 우리 기본 단가표") + _prCustKs().map(function(id){ return pill(id, "🏢 " + esc(C[id].nm || "")); }).join("");
  if(can) h += _prB("#16a34a", "+ 업체", "prCustEdit('')", "padding:6px 12px");
  h += '</div>';
  var isB = sel === "base", Cs = _prCu(sel), PK = _prPacksOf(sel, 1);   // 우리 기본 화면은 포장 다 · 인쇄는 단가 있는 포장만
  if(!_prItemKs().length || !_prPackKs().length){
    return h + '<div class="card" style="text-align:center;padding:22px"><div style="font-weight:800;margin-bottom:8px">' + (!_prPackKs().length ? "포장 방식을 먼저 넣어 주세요" : "아직 품목이 없어요") + '</div>' + (can ? _prB("#475569", "📦 포장 방식", "prPackEdit()") + ' ' + _prB("#16a34a", "+ 품목", "prItemEdit('')") : '<div class="mut">관리자가 넣으면 보여요</div>') + '</div>';
  }
  // 위 버튼줄
  if(!PR.dt) PR.dt = _prToday();
  h += '<div class="card" style="margin-bottom:10px;display:flex;gap:6px;flex-wrap:wrap;align-items:center">'
    + '<b style="font-size:16px">' + (isB ? "📋 우리 기본 단가표" : "🏢 " + esc(Cs.nm || "")) + '</b>'
    + (Cs && Cs.adj && _prN(Cs.adj.v) ? '<span style="font-weight:800;color:' + (_prN(Cs.adj.v) < 0 ? "#1d4ed8" : "#b91c1c") + '">기본에서 ' + (_prN(Cs.adj.v) > 0 ? "+" : "") + (Cs.adj.t === "pct" ? _prN(Cs.adj.v) + "%" : _prW(Cs.adj.v) + "원") + '</span>' : '')
    + (Cs ? '<span style="font-size:12.5px;color:#92400e;font-weight:700">📦 ' + PK.map(function(pk){ return esc(_prPackNm(pk)); }).join(" · ") + '</span>' : '')
    + (Cs && Cs.note ? '<span class="mut" style="font-size:12.5px">' + esc(Cs.note) + '</span>' : '')
    + '<span style="flex:1"></span><span class="mut" style="font-size:12.5px">찍을 날짜</span><input type="date" value="' + PR.dt + '" onchange="PR.dt=this.value" style="padding:4px;font-size:14px;border:1px solid #cbd5e1;border-radius:6px">'
    + _prB("#334155", "🖨 인쇄", "prPrint('" + sel + "')") + _prB("#047857", "📊 엑셀", "prXl('" + sel + "')")
    + (can ? (isB ? _prB("#16a34a", "+ 품목", "prItemEdit('')") + _prB("#475569", "📦 포장 방식", "prPackEdit()") + _prB("#475569", "⚙ 제목·아래 글", "prFootEdit()") : _prB("#475569", "⚙ 업체 설정 (포장·조정)", "prCustEdit('" + sel + "')")) : '')
    + '</div>';
  // 표
  var th = function(t, a, ex){ return '<th style="padding:7px 8px;background:#92400e;color:#fff;font-size:13px;white-space:nowrap;text-align:' + (a || "center") + ';' + (ex || "") + '">' + t + '</th>'; };
  var td = function(v, a, ex){ return '<td style="padding:5px 8px;border-bottom:1px solid #f1f5f9;text-align:' + (a || "center") + ';' + (ex || "") + '">' + v + '</td>'; };
  var I = B.items || {}, W = mob ? 80 : 96;
  var inp = function(v, ph, on, w, num){ return '<input value="' + esc(_prE(v) ? "" : String(_prIsN(v) ? _prN(v) : v)) + '" placeholder="' + esc(ph || "") + '"' + (num ? ' inputmode="numeric"' : '') + ' onchange="' + on + '" onkeydown="if(event.key===\'Enter\')this.blur()" style="width:' + (w || W) + 'px;padding:5px;font-size:14px;text-align:' + (num ? "right" : "left") + ';border:1px solid #cbd5e1;border-radius:6px">'; };
  h += '<div class="card" style="padding:0;overflow:auto"><table style="width:100%;border-collapse:collapse;font-size:14px"><thead><tr>' + th("품 명") + th("중 량") + th("입 수") + (isB ? "" : th("이 업체가 부르는 이름"))
    + PK.map(function(pk){ return th("📦 " + esc(_prPackNm(pk)), "center", isB ? "" : "min-width:" + (W + 20) + "px"); }).join("") + (isB ? "" : th("뺌")) + (can && isB ? th("") : "") + '</tr></thead><tbody>';
  _prGroups().forEach(function(G){
    G.ks.forEach(function(k, i){ var it = I[k], off = _prOff(k, sel);
      h += '<tr style="' + (off ? "opacity:.45;" : "") + (i === 0 ? "border-top:2px solid #92400e" : "") + '">'
        + td(i === 0 ? '<b style="font-size:15px">' + esc(G.g) + '</b>' : '', "center", "white-space:nowrap")
        + td(esc(it.w || "")) + td(esc(_prE(it.n) ? "" : String(it.n)))
        + (isB ? "" : td(can ? inp(_prAl(k, sel), G.g + " " + (it.w || ""), "prAl('" + k + "',this.value)", mob ? 110 : 140) : esc(_prAl(k, sel)), "left"))
        + PK.map(function(pk){
            if(isB) return td(can ? inp(it.pp && it.pp[pk], "단가", "prBaseP('" + k + "','" + pk + "',this.value)", W, 1) : '<b>' + esc(_prW(_prBaseP(k, pk))) + '</b>', "right");
            var own = _prOwn(k, pk, sel), cur = _prPrice(k, pk, sel);
            return td((can ? inp(own, _prW(cur), "prCustP('" + k + "','" + pk + "',this.value)", W, 1) : '<b>' + esc(_prW(cur)) + '</b>')
              + '<div style="font-size:11px;' + (!_prE(own) ? "color:#b45309;font-weight:800" : "color:#94a3b8") + '">' + (!_prE(own) ? "따로 넣은 값" : "우리 " + esc(_prW(_prBaseP(k, pk)) || "-")) + '</div>', "right"); }).join("")
        + (isB ? "" : td('<input type="checkbox"' + (off ? " checked" : "") + (can ? ' onclick="prOff(\'' + k + '\',this.checked)"' : " disabled") + ' style="width:18px;height:18px">'))
        + (can && isB ? td(_prB("#475569", "✏", "prItemEdit('" + k + "')", "padding:3px 8px;font-size:12px")) : '')
        + '</tr>';
    });
  });
  h += '</tbody></table></div>';
  if(!isB) h += '<div class="mut" style="font-size:12px;margin-top:6px">단가 칸을 비우면 우리 기본 단가' + (Cs.adj && _prN(Cs.adj.v) ? '에 조정한 값' : '') + '을 따라가요 (흐린 글씨가 지금 값) · 이름 칸을 비우면 우리 이름 그대로 · 「뺌」 체크하면 이 업체 단가표에 안 나와요 · 받는 포장은 「⚙ 업체 설정」에서</div>';
  else h += '<div class="mut" style="font-size:12px;margin-top:6px">포장 방식마다 단가를 적어요 · 안 하는 포장은 비워 두면 돼요 · 업체 단가표는 이 값을 따라가요</div>';
  return h;
}

// ── 우리 기본 단가 · 품목 · 포장 ──
function _prPutVal(v){ v = String(v == null ? "" : v).trim(); return _prIsN(v) ? _prN(v) : v; }
function _prSave(path, val, then){ return _prRef(path).set(_prE(val) ? null : val).then(then || function(){}).then(function(){ draw(); }).catch(function(e){ toast("저장 실패: " + e.message, true); }); }
function prBaseP(k, pk, v){ var x = _prPutVal(v), it = PR.D.base.items[k];
  _prSave("base/items/" + k + "/pp/" + pk, x, function(){ it.pp = it.pp || {}; if(_prE(x)) delete it.pp[pk]; else it.pp[pk] = x; _prRef("base/at").set(_prToday()); }); }
function prItemEdit(k){
  var it = k ? (_prBase().items || {})[k] || {} : {}, gs = _prGroups().map(function(G){ return G.g; });
  var I = function(lb, id, v, ph){ return '<label style="display:block;font-size:13px;font-weight:700;margin-bottom:8px">' + lb + '<input id="' + id + '" value="' + esc(_prE(v) ? "" : String(v)) + '" placeholder="' + (ph || "") + '" style="width:100%;padding:8px;font-size:16px;border:1px solid #cbd5e1;border-radius:7px;box-sizing:border-box;font-weight:400"></label>'; };
  var h = '<h3 style="margin:0 0 10px">' + (k ? "품목 고치기" : "+ 품목") + '</h3>' + I("품명", "prI_g", it.g || (gs[gs.length - 1] || ""), "예: 장대 · 오가 · 보리굴비");
  h += '<div style="display:flex;gap:4px;flex-wrap:wrap;margin:-4px 0 8px">' + gs.map(function(g){ return '<button class="btn" type="button" onclick="document.getElementById(\'prI_g\').value=this.textContent" style="padding:3px 9px;font-size:12.5px;background:#fffbeb;color:#92400e;border:1px solid #fcd34d">' + esc(g) + '</button>'; }).join("") + '</div>';
  h += '<div style="display:flex;gap:6px"><div style="flex:1">' + I("중량·규격", "prI_w", it.w, "예: 1.2 · 중") + '</div><div style="flex:1">' + I("입수", "prI_n", it.n, "예: 12 · 27~28cm") + '</div></div>';
  h += '<div style="font-size:13px;font-weight:700;margin-bottom:4px">포장 방식별 단가 (원 · 글자도 돼요 · 안 하면 비움)</div>' + _prPackKs().map(function(pk){ return I("📦 " + esc(_prPackNm(pk)), "prI_p_" + pk, (it.pp || {})[pk], "예: 19500 · 상담"); }).join("");
  h += '<div style="display:flex;justify-content:space-between;gap:6px;margin-top:10px"><span>' + (k ? _prB("#dc2626", "🗑 지우기", "prItemDel('" + k + "')") : "") + '</span><span style="display:flex;gap:6px">' + _prB("#475569", "취소", "closePopup()") + _prB("#16a34a", "💾 저장", "prItemSave('" + (k || "") + "')", "padding:8px 20px") + '</span></div>';
  openPopup(h, 440);
}
function prItemSave(k){
  var g = function(id){ return String((document.getElementById(id) || {}).value || "").trim(); };
  var o = Object.assign({}, k ? _prBase().items[k] : {}, { g: g("prI_g"), w: g("prI_w"), n: _prPutVal(g("prI_n")), pp: {} });
  _prPackKs().forEach(function(pk){ var v = _prPutVal(g("prI_p_" + pk)); if(!_prE(v)) o.pp[pk] = v; });
  if(!o.g || !o.w) return toast("품명과 중량을 넣어 주세요", true);
  if(!k){   // 같은 품명 맨 끝에 넣기
    var ks = _prItemKs(), I = _prBase().items || {}, last = -1; ks.forEach(function(x, i){ if(I[x].g === o.g) last = i; });
    var before = last >= 0 ? _prN(I[ks[last]].ord) : ks.length ? _prN(I[ks[ks.length - 1]].ord) : 0, after = last >= 0 && ks[last + 1] ? _prN(I[ks[last + 1]].ord) : before + 2;
    o.ord = (before + after) / 2;
  }
  var id = k || _prRef("base/items").push().key;
  _prRef("base/items/" + id).set(o).then(function(){ PR.D.base = PR.D.base || {}; PR.D.base.items = PR.D.base.items || {}; PR.D.base.items[id] = o; _prRef("base/at").set(_prToday()); closePopup(); toast("💾 " + o.g + " " + o.w); draw(); }).catch(function(e){ toast("저장 실패: " + e.message, true); });
}
function prItemDel(k){ var it = _prBase().items[k]; if(!confirm((it.g || "") + " " + (it.w || "") + " 품목을 지울까요? (모든 업체 단가표에서 빠져요)")) return;
  var up = {}; up["base/items/" + k] = null; Object.keys(_prCusts()).forEach(function(c){ ["p", "off", "al"].forEach(function(f){ up["cust/" + c + "/" + f + "/" + k] = null; }); });
  _prRef().update(up).then(function(){ PR.D = null; closePopup(); toast("지웠어요"); _prLoad(); }).catch(function(e){ toast("지우기 실패: " + e.message, true); }); }
function prPackEdit(){
  var P = (PR.D || {}).packs || {}, ks = _prPackKs();
  var row = function(id, v){ return '<div style="display:flex;gap:6px;margin-bottom:6px"><input data-pk="' + id + '" value="' + esc(v || "") + '" placeholder="예: 스티로폼+보자기" style="flex:1;padding:8px;font-size:16px;border:1px solid #cbd5e1;border-radius:7px"></div>'; };
  var h = '<h3 style="margin:0 0 6px">📦 포장 방식</h3><div class="mut" style="font-size:12.5px;margin-bottom:8px">이름을 고쳐도 적어 둔 단가는 그대로예요 · 칸을 비우면 그 포장은 지워져요 (그 포장 단가도 같이) · 위에서부터 순서대로 칸이 나와요</div><div id="prPkBox">'
    + ks.map(function(pk){ return row(pk, P[pk].nm); }).join("") + row("", "") + row("", "") + '</div>';
  h += '<div style="display:flex;justify-content:flex-end;gap:6px;margin-top:8px">' + _prB("#475569", "취소", "closePopup()") + _prB("#16a34a", "💾 저장", "prPackSave()", "padding:8px 20px") + '</div>';
  openPopup(h, 420);
}
function prPackSave(){
  var P = (PR.D || {}).packs || {}, up = {}, ord = 0, gone = [], nw = {};
  Array.prototype.forEach.call(document.querySelectorAll("#prPkBox input"), function(e){ var id = e.getAttribute("data-pk"), nm = String(e.value || "").trim();
    if(id && !nm){ gone.push(id); return; } if(!nm) return; ord++; if(!id) id = _prRef("packs").push().key; nw[id] = { nm: nm, ord: ord }; up["packs/" + id] = nw[id]; });
  if(gone.length && !confirm(gone.map(function(pk){ return P[pk].nm; }).join(", ") + " 포장을 지울까요? 그 포장 단가도 같이 지워져요")) return;
  gone.forEach(function(pk){ up["packs/" + pk] = null; _prItemKs().forEach(function(k){ up["base/items/" + k + "/pp/" + pk] = null; }); Object.keys(_prCusts()).forEach(function(c){ _prItemKs().forEach(function(k){ up["cust/" + c + "/p/" + k + "/" + pk] = null; }); }); });
  _prRef().update(up).then(function(){ PR.D = null; closePopup(); toast("📦 포장 방식 저장"); _prLoad(); }).catch(function(e){ toast("저장 실패: " + e.message, true); });
}
function prFootEdit(){
  var B = _prBase(), h = '<h3 style="margin:0 0 10px">⚙ 제목 · 아래 글</h3>';
  h += '<label style="display:block;font-size:13px;font-weight:700;margin-bottom:8px">제목<input id="prF_t" value="' + esc(B.ttl || "") + '" style="width:100%;padding:8px;font-size:16px;border:1px solid #cbd5e1;border-radius:7px;box-sizing:border-box;font-weight:400"></label>';
  h += '<label style="display:block;font-size:13px;font-weight:700;margin-bottom:8px">아래 글 (한 줄에 하나 · 전화·주소·계좌 등)<textarea id="prF_f" rows="5" style="width:100%;padding:8px;font-size:15px;border:1px solid #cbd5e1;border-radius:7px;box-sizing:border-box;font-weight:400">' + esc((B.foot || []).join("\n")) + '</textarea></label>';
  h += '<div style="display:flex;justify-content:flex-end;gap:6px">' + _prB("#475569", "취소", "closePopup()") + _prB("#16a34a", "💾 저장", "prFootSave()", "padding:8px 20px") + '</div>';
  openPopup(h, 480);
}
function prFootSave(){
  var t = String(document.getElementById("prF_t").value || "").trim(), f = String(document.getElementById("prF_f").value || "").split(/\n/).map(function(x){ return x.trim(); }).filter(Boolean);
  _prRef("base").update({ ttl: t, foot: f }).then(function(){ PR.D.base = PR.D.base || {}; PR.D.base.ttl = t; PR.D.base.foot = f; closePopup(); toast("💾 저장"); draw(); }).catch(function(e){ toast("저장 실패: " + e.message, true); });
}

// ── 업체 ──
function prCustEdit(id){
  var C = id ? _prCusts()[id] || {} : {}, A = C.adj || {}, cur = id ? _prPacksOf(id) : [];
  var I = function(lb, fid, v, ph){ return '<label style="display:block;font-size:13px;font-weight:700;margin-bottom:8px">' + lb + '<input id="' + fid + '" value="' + esc(_prE(v) ? "" : String(v)) + '" placeholder="' + (ph || "") + '" style="width:100%;padding:8px;font-size:16px;border:1px solid #cbd5e1;border-radius:7px;box-sizing:border-box;font-weight:400"></label>'; };
  var h = '<h3 style="margin:0 0 10px">' + (id ? "⚙ 업체 설정" : "+ 업체") + '</h3>' + I("업체 이름", "prC_nm", C.nm, "예: ○○수산");
  h += '<div style="font-size:13px;font-weight:700;margin-bottom:4px">이 업체가 받는 포장 (단가표에 나올 칸)</div><div style="display:flex;flex-direction:column;gap:3px;margin-bottom:10px">'
    + _prPackKs().map(function(pk){ return '<label style="display:flex;align-items:center;gap:6px;font-size:14px"><input type="checkbox" class="prC_pk" value="' + pk + '"' + (cur.indexOf(pk) >= 0 ? " checked" : "") + ' style="width:18px;height:18px">' + esc(_prPackNm(pk)) + '</label>'; }).join("") + '</div>';
  h += '<div style="font-size:13px;font-weight:700;margin-bottom:4px">우리 기본 단가에서 모두 같이 바꾸기 <span class="mut" style="font-weight:400">(싸게는 앞에 - · 안 바꾸면 비움)</span></div>';
  h += '<div style="display:flex;gap:6px;align-items:center;margin-bottom:8px"><input id="prC_v" value="' + esc(_prE(A.v) ? "" : String(A.v)) + '" placeholder="예: -2000" inputmode="numeric" style="flex:1;padding:8px;font-size:16px;border:1px solid #cbd5e1;border-radius:7px">'
    + '<select id="prC_t" style="padding:8px;font-size:16px;border:1px solid #cbd5e1;border-radius:7px"><option value="won"' + (A.t !== "pct" ? " selected" : "") + '>원</option><option value="pct"' + (A.t === "pct" ? " selected" : "") + '>% (100원 단위)</option></select></div>';
  h += I("메모", "prC_note", C.note, "예: 거래 조건 · 담당자");
  if(!id && _prCustKs().length) h += '<label style="display:block;font-size:13px;font-weight:700;margin-bottom:8px">다른 업체 것 그대로 가져오기 (이름·단가·포장)<select id="prC_from" style="width:100%;padding:8px;font-size:15px;border:1px solid #cbd5e1;border-radius:7px"><option value="">안 가져옴 (우리 기본으로 시작)</option>' + _prCustKs().map(function(c){ return '<option value="' + c + '">' + esc(_prCusts()[c].nm || "") + '</option>'; }).join("") + '</select></label>';
  h += '<div style="display:flex;justify-content:space-between;gap:6px;margin-top:10px"><span>' + (id ? _prB("#dc2626", "🗑 업체 지우기", "prCustDel('" + id + "')") : "") + '</span><span style="display:flex;gap:6px">' + _prB("#475569", "취소", "closePopup()") + _prB("#16a34a", "💾 저장", "prCustSave('" + (id || "") + "')", "padding:8px 20px") + '</span></div>';
  openPopup(h, 440); if(!id) setTimeout(function(){ var e = document.getElementById("prC_nm"); if(e) e.focus(); }, 50);
}
function prCustSave(id){
  var g = function(fid){ return String((document.getElementById(fid) || {}).value || "").trim(); };
  var nm = g("prC_nm"); if(!nm) return toast("업체 이름을 넣어 주세요", true);
  var C = _prCusts(), dup = Object.keys(C).filter(function(c){ return c !== id && String(C[c].nm || "").replace(/\s/g, "") === nm.replace(/\s/g, ""); })[0];
  if(dup) return toast("같은 이름 업체가 벌써 있어요", true);
  var pks = Array.prototype.filter.call(document.querySelectorAll(".prC_pk"), function(e){ return e.checked; }).map(function(e){ return e.value; });
  var v = _prN(g("prC_v")), o = Object.assign({}, id ? C[id] : {}, { nm: nm, note: g("prC_note"), at: _prToday() });
  if(pks.length) o.packs = pks; else delete o.packs;
  if(v) o.adj = { t: g("prC_t") === "pct" ? "pct" : "won", v: v }; else delete o.adj;
  if(!id){ var mx = 0; Object.keys(C).forEach(function(c){ mx = Math.max(mx, _prN(C[c].ord)); }); o.ord = mx + 1;
    var fr = g("prC_from"); if(fr && C[fr]){ ["p", "off", "al"].forEach(function(f){ if(C[fr][f]) o[f] = JSON.parse(JSON.stringify(C[fr][f])); }); if(!pks.length && C[fr].packs) o.packs = C[fr].packs.slice(); if(!v && C[fr].adj) o.adj = Object.assign({}, C[fr].adj); } }
  var nid = id || _prRef("cust").push().key;
  _prRef("cust/" + nid).set(o).then(function(){ PR.D.cust = PR.D.cust || {}; PR.D.cust[nid] = o; PR.sel = nid; closePopup(); toast("💾 " + nm); draw(); }).catch(function(e){ toast("저장 실패: " + e.message, true); });
}
function prCustDel(id){ var C = _prCusts()[id] || {}; if(!confirm((C.nm || "") + " 업체 단가표를 지울까요? (되돌릴 수 없어요)")) return;
  _prRef("cust/" + id).remove().then(function(){ delete PR.D.cust[id]; PR.sel = "base"; closePopup(); toast("지웠어요"); draw(); }).catch(function(e){ toast("지우기 실패: " + e.message, true); }); }
function prCustP(k, pk, v){ var id = PR.sel, x = _prPutVal(v), C = _prCusts()[id]; if(!C) return;
  _prSave("cust/" + id + "/p/" + k + "/" + pk, x, function(){ C.p = C.p || {}; C.p[k] = C.p[k] || {}; if(_prE(x)) delete C.p[k][pk]; else C.p[k][pk] = x; _prRef("cust/" + id + "/at").set(_prToday()); }); }
function prAl(k, v){ var id = PR.sel, x = String(v || "").trim(), C = _prCusts()[id]; if(!C) return;
  _prSave("cust/" + id + "/al/" + k, x, function(){ C.al = C.al || {}; if(x) C.al[k] = x; else delete C.al[k]; }); }
function prOff(k, on){ var id = PR.sel, C = _prCusts()[id]; if(!C) return;
  _prSave("cust/" + id + "/off/" + k, on ? true : null, function(){ C.off = C.off || {}; if(on) C.off[k] = true; else delete C.off[k]; }); }

// ── 인쇄 · 엑셀 ──
//   줄 = { nm 품명칸(업체 이름 있으면 그것), w, n, ps:[포장별 단가] } · 품명칸이 위 줄과 같으면 한 칸으로 합침
function _prRows(cid){
  var I = _prBase().items || {}, PK = _prPacksOf(cid), G = [];
  _prGroups().forEach(function(x){ var ks = x.ks.filter(function(k){ return !_prOff(k, cid); }); if(!ks.length) return;
    G.push(ks.map(function(k){ var it = I[k], al = _prAl(k, cid);
      return { nm: al || x.g, al: !!al, w: al ? "" : it.w || "", n: _prE(it.n) ? "" : String(it.n), ps: PK.map(function(pk){ return _prPrice(k, pk, cid); }) }; })); });
  return G;   // 품명 묶음별 줄들
}
function _prSpan(rows){ for(var i = 0; i < rows.length; i++){ var r = rows[i]; if(!r) continue; r.span = 0; r.first = !(i > 0 && rows[i - 1] && rows[i - 1].nm === r.nm && !r.al); if(r.first){ var j = i; while(j < rows.length && rows[j] && rows[j].nm === r.nm && (j === i || !rows[j].al)) j++; r.span = j - i; } } return rows; }
function _prLayout(cid){   // 포장 한 가지면 두 칸, 여러 가지면 한 칸
  var G = _prRows(cid), two = _prPacksOf(cid).length === 1, flat = function(A){ var o = []; A.forEach(function(g){ o = o.concat(g); }); return o; };
  if(!two) return { two: false, L: _prSpan(flat(G)), R: [] };
  var tot = 0; G.forEach(function(g){ tot += g.length; });
  var L = [], R = [], n = 0; G.forEach(function(g){ if(!R.length && (n === 0 || n + g.length / 2 <= tot / 2)){ L.push(g); n += g.length; } else R.push(g); });
  return { two: true, L: _prSpan(flat(L)), R: _prSpan(flat(R)) };
}
function _prDateTxt(){ var d = PR.dt || _prToday(); return (+d.slice(0, 4)) + "년 " + (+d.slice(5, 7)) + "월 " + (+d.slice(8, 10)) + "일"; }
function _prTtl(){ return _prBase().ttl || "단가표"; }
function _prWho(cid){ var C = _prCu(cid); return C ? C.nm + " 귀하" : ""; }
function _prFile(cid){ var C = _prCu(cid); return (C ? C.nm + " " : "") + "단가표_" + (PR.dt || _prToday()).replace(/-/g, ""); }
function _prHead(cid){ var PK = _prPacksOf(cid); return ["품 명", "중 량", "입 수"].concat(PK.length === 1 ? ["단 가(원)"] : PK.map(function(pk){ return _prPackNm(pk); })); }
function prPrint(cid){
  var Y = _prLayout(cid), n = Math.max(Y.L.length, Y.R.length), hd = _prHead(cid), nc = hd.length, PK = _prPacksOf(cid);
  var cs = 'border:1px solid #000;padding:5px 6px;text-align:center;font-size:' + (nc > 6 ? 10.5 : 12) + 'pt';
  var half = function(r){ if(!r){ var e = ""; for(var i = 0; i < nc; i++) e += '<td style="' + cs + '"></td>'; return e; }
    return (r.first ? '<td rowspan="' + r.span + '" style="' + cs + ';font-weight:900;font-size:' + (r.span > 2 && !r.al ? 14 : 12) + 'pt' + (r.span > 2 && !r.al ? ';writing-mode:vertical-rl;letter-spacing:6px' : '') + '">' + esc(r.nm) + '</td>' : '')
      + '<td style="' + cs + '">' + esc(r.w) + '</td><td style="' + cs + '">' + esc(r.n) + '</td>' + r.ps.map(function(p){ return '<td style="' + cs + ';text-align:right;font-weight:700">' + esc(_prW(p)) + '</td>'; }).join(""); };
  var th = hd.map(function(t){ return '<th style="' + cs + ';background:#f3f4f6">' + esc(t) + '</th>'; }).join("");
  var h = '<div style="font-family:\'Malgun Gothic\',sans-serif;color:#000;padding:10mm 8mm"><h1 style="text-align:center;font-size:22pt;margin:0 0 4px">' + esc(_prTtl()) + '</h1>'
    + '<div style="display:flex;justify-content:space-between;font-size:12pt;margin-bottom:8px"><b>' + esc(_prWho(cid)) + '</b><span>' + (PK.length === 1 && _prCu(cid) ? '📦 ' + esc(_prPackNm(PK[0])) + ' &nbsp; ' : '') + _prDateTxt() + '</span></div>'
    + '<table style="width:100%;border-collapse:collapse"><thead><tr>' + th + (Y.two ? th : "") + '</tr></thead><tbody>';
  for(var i = 0; i < n; i++) h += '<tr>' + half(Y.L[i]) + (Y.two ? half(Y.R[i]) : "") + '</tr>';
  h += '</tbody></table>' + (_prBase().foot || []).map(function(f, i){ return '<div style="font-size:' + (i ? 12 : 13) + 'pt;margin-top:' + (i ? 3 : 10) + 'px;' + (i ? '' : 'font-weight:800') + '">' + esc(f) + '</div>'; }).join("") + '</div>';
  if(typeof _docPrint === "function") _docPrint({ title: _prFile(cid), html: h, landscape: !Y.two && nc > 6, key: "gm_prPrint", xl: "prXl('" + cid + "')" });
}
function prXl(cid){
  if(typeof XLSX === "undefined") return toast("엑셀 도구를 아직 못 불러왔어요 — 잠시 뒤 다시", true);
  var Y = _prLayout(cid), n = Math.max(Y.L.length, Y.R.length), hd = _prHead(cid), nc = hd.length, W = Y.two ? nc * 2 : nc, foot = _prBase().foot || [], PK = _prPacksOf(cid);
  var blank = function(){ var a = []; for(var i = 0; i < W; i++) a.push(""); return a; };
  var r0 = blank(); r0[0] = _prTtl(); var r1 = blank(); r1[0] = _prWho(cid); r1[W - 1] = (PK.length === 1 && _prCu(cid) ? _prPackNm(PK[0]) + "  " : "") + _prDateTxt();
  var aoa = [r0, r1, Y.two ? hd.concat(hd) : hd.slice()], M = [{ s: { r: 0, c: 0 }, e: { r: 0, c: W - 1 } }];
  var cell = function(r){ if(!r){ var e = []; for(var i = 0; i < nc; i++) e.push(""); return e; } return [r.first ? r.nm : "", r.w, r.n].concat(r.ps.map(function(p){ return _prIsN(p) ? _prN(p) : (p || ""); })); };
  for(var i = 0; i < n; i++) aoa.push(Y.two ? cell(Y.L[i]).concat(cell(Y.R[i])) : cell(Y.L[i]));
  [Y.L, Y.R].forEach(function(A, side){ A.forEach(function(r, i){ if(r && r.first && r.span > 1) M.push({ s: { r: 3 + i, c: side * nc }, e: { r: 3 + i + r.span - 1, c: side * nc } }); }); });
  var f0 = aoa.length; foot.forEach(function(f){ var a = blank(); a[0] = f; aoa.push(a); M.push({ s: { r: aoa.length - 1, c: 0 }, e: { r: aoa.length - 1, c: W - 1 } }); });
  var ws = XLSX.utils.aoa_to_sheet(aoa); ws["!merges"] = M;
  var cw = [9, 9, 10].concat(hd.slice(3).map(function(t){ return Math.max(12, String(t).length * 2); })); ws["!cols"] = (Y.two ? cw.concat(cw) : cw).map(function(w){ return { wch: w }; });
  var bd = { style: "thin", color: { rgb: "000000" } }, BD = { top: bd, bottom: bd, left: bd, right: bd };
  for(var r = 2; r < f0; r++) for(var c = 0; c < W; c++){ var ad = XLSX.utils.encode_cell({ r: r, c: c }); if(!ws[ad]) ws[ad] = { t: "s", v: "" }; }
  Object.keys(ws).forEach(function(a){ if(a[0] === "!") return; var c = XLSX.utils.decode_cell(a), cc = c.c % nc, st = { font: { name: "맑은 고딕", sz: 11 }, alignment: { horizontal: "center", vertical: "center", wrapText: true } };
    if(c.r === 0) st.font = { name: "맑은 고딕", sz: 18, bold: true };
    else if(c.r === 1){ st.font.bold = true; st.alignment.horizontal = c.c === W - 1 ? "right" : "left"; }
    else if(c.r < f0){ st.border = BD; if(c.r === 2){ st.font.bold = true; st.fill = { fgColor: { rgb: "F3F4F6" } }; } else if(cc === 0) st.font = { name: "맑은 고딕", sz: 12, bold: true }; else if(cc >= 3){ st.alignment.horizontal = "right"; if(ws[a].t === "n") ws[a].z = "#,##0"; } }
    else { st.alignment.horizontal = "left"; if(c.r === f0) st.font.bold = true; }
    ws[a].s = st; });
  ws["!rows"] = [{ hpt: 32 }];
  var wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, "단가표");
  XLSX.writeFile(wb, _prFile(cid).replace(/[\\\/:*?"<>|]/g, "_") + ".xlsx");
}
