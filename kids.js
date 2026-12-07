// ============================================================================
// 👦 아이들 공부 기록 — 받아쓰기·수학(dictation.html) 아이 계정 기록 보기 + 알림 설정
//   /kids/{uid} = { name, rec, xp, rk, st, day, speed, at, log:{…} }   (아이 앱이 저장)
//   /kids/_cfg  = { tok, chats, on:{test,rank,daily} }                  (여기서 저장 → 아이 앱이 알림 보냄)
//   아이 계정 = /main/Users 의 역할 "kid" (아이디 = 이름) — 로그인은 가문굴비와 같은 로그인 도우미
//   읽기: 가문굴비 최고관리자·관리자만 (DB 규칙)
// ============================================================================
var KD_AT = 0;   // 기록 불러온 때 — 1분 지나면 아이들 탭 열 때 새로
var KD = null, KD_LOADING = false, KD_SEL = "", KD_TAB = "rec", KD_RECVIEW = "new";   // 기록지 보기: new=최신순 / lv=단계별
var KD_URL = "https://junghaewon9776.github.io/gamun-gulbi/dictation.html";

function _kdLoad(){
  if(KD_LOADING) return; KD_LOADING = true;
  // /kids 통째로 읽으면 손글씨 시험지(paper)까지 다 받아 와서 느려짐 → 아이마다 필요한 칸만. 시험지는 누를 때 따로
  var F = ["name", "rec", "log", "xp", "rk", "day", "at", "pend"], G = function(p){ return fbDb.ref(p).once("value").then(function(s){ return s.val(); }); };
  Promise.all([G("/kids/_board"), G("/kids/_cfg").catch(function(){ return null; })]).then(function(r){
    var ids = {}; Object.keys(r[0] || {}).forEach(function(k){ ids[k] = 1; });
    if(typeof US !== "undefined") Object.keys(US).forEach(function(k){ if(US[k] && US[k].r === "kid") ids[k] = 1; });
    if(typeof US !== "undefined") Object.keys(ids).forEach(function(k){ if(US[k] && US[k].r === "parent") delete ids[k]; });
    var out = {}; if(r[1]) out._cfg = r[1];
    return Promise.all(Object.keys(ids).map(function(k){
      return Promise.all(F.map(function(f){ return G("/kids/" + k + "/" + f); })).then(function(v){
        var x = {}, any = false; F.forEach(function(f, i){ if(v[i] != null){ x[f] = v[i]; any = true; } }); if(any) out[k] = x;
      });
    })).then(function(){ return out; });
  }).then(function(o){ KD_LOADING = false; KD = o; KD_AT = Date.now(); Object.keys(KD).forEach(function(k){ if(KD[k] && k.charAt(0) !== "_" && typeof US !== "undefined" && US[k] && US[k].nm) KD[k].name = US[k].nm; }); if(CTAB === "kids") draw(); })
    .catch(function(e){ KD_LOADING = false; KD = {}; toast("아이들 기록을 못 읽었어요: " + e.message, true); });
}
// 📝 시험지 보기 — 회차를 누르면: 문제마다 정답 · 아이가 쓴 것(타자 글자 / 손글씨) · ⭕❌
var KD_RIX = [];   // 기록지 표의 줄 → { k, key, r }
function _kdRowAttr(k, key, r){ var i = KD_RIX.push({ k: k, key: key, r: r }) - 1; return ' onclick="kdPaper(' + i + ')" style="cursor:pointer" title="눌러서 쓴 것 보기"'; }
function _kdDiff(ans, mine){
  // 정답과 다른 글자는 빨간색 (앞에서부터 같은 글자, 뒤에서부터 같은 글자 빼고 가운데)
  ans = String(ans || ""); mine = String(mine || "");
  var a = 0; while(a < ans.length && a < mine.length && ans[a] === mine[a]) a++;
  var b = 0; while(b < ans.length - a && b < mine.length - a && ans[ans.length - 1 - b] === mine[mine.length - 1 - b]) b++;
  var mid = mine.slice(a, mine.length - b), miss = ans.slice(a, ans.length - b);
  return esc(mine.slice(0, a)) + (mid ? '<span style="background:#fee2e2;color:#b91c1c;font-weight:900">' + esc(mid).replace(/ /g, "␣") + '</span>' : (miss ? '<span style="background:#fef9c3;color:#a16207">[' + esc(miss).replace(/ /g, "␣") + ' 빠짐]</span>' : '')) + esc(mine.slice(mine.length - b));
}
var KD_PP = null;   // 지금 열린 시험지 (채점 고치기용)
function kdPaper(i){
  var o = KD_RIX[i]; if(!o) return; var r = o.r, nm = (KD[o.k] && KD[o.k].name) || "";
  var head = '<h3>📝 ' + esc(nm) + ' · ' + esc(_kdKeyName(o.key)) + ' ' + (r.no || "") + '회 <span style="font-weight:400;font-size:13px;color:#64748b">' + esc(r.d || "") + ' · ' + (r.score || 0) + '점</span> <button class="close-x" onclick="closePopup()">&times;</button></h3>';
  var row = function(n, m, q, body){ return '<div style="border:1px solid #e2e8f0;border-radius:10px;padding:8px 10px;margin-bottom:8px;background:' + (m ? "#fff" : "#fff7f7") + '"><div style="display:flex;gap:8px;align-items:center"><b style="font-size:20px;color:' + (m ? "#15803d" : "#b91c1c") + '">' + (m ? "⭕" : "❌") + '</b><span style="color:#64748b">' + n + '번</span><span style="font-weight:800">' + q + '</span></div>' + (body || "") + '</div>'; };
  // 수학은 기록에 「내 답」이 이미 들어 있음
  var res = Array.isArray(r.res) ? r.res : Object.keys(r.res || {}).map(function(j){ return r.res[j]; });
  if(!r.id && res.length && res[0] && res[0][3] != null){
    openPopup(head + '<div style="max-height:70vh;overflow:auto">' + res.map(function(q){ return row(q[1], q[2], esc(q[3])); }).join("") + '</div>'); return;
  }
  if(!r.id){ openPopup(head + '<div style="padding:24px;text-align:center;color:#64748b">이 시험은 「쓴 것 저장」 기능이 생기기 전에 본 거라<br>쓴 글씨·답이 안 남아 있어요.<br><br>지금부터 보는 시험은 여기서 볼 수 있어요.</div>'); return; }
  openPopup(head + '<div id="kdPaperBox" style="padding:20px;text-align:center;color:#64748b">📡 시험지 불러오는 중...</div>');
  fbDb.ref("/kids/" + o.k + "/paper/" + r.id).once("value").then(function(s){
    var p = s.val(), box = document.getElementById("kdPaperBox"); if(!box) return;
    if(!p){ box.innerHTML = '시험지가 서버에 없어요 (인터넷이 끊겼을 때 본 시험일 수 있어요)'; return; }
    var q = p.q || [], m = p.m || [], a = p.a || [], img = p.img || [], rimg = p.rimg || [], memo = p.memo || {};
    var wh = { screen: "폰으로 타자", hand: "폰에 손글씨", paper: "종이에 씀 (폰엔 안 남아요)" }[p.where] || "";
    box.style.cssText = "max-height:70vh;overflow:auto;text-align:left";
    KD_PP = { o: o, p: p };
    // ✏️ 채점 고치기 — 맨 위에 붙어 있어서 내려가며 봐도 늘 보임 (문제마다 「이 문제 고치기」도)
    box.innerHTML = (q.length ? '<div style="position:sticky;top:0;z-index:3;background:#fff;display:flex;justify-content:flex-end;padding:4px 0 6px;margin-bottom:6px;box-shadow:0 4px 6px -6px rgba(0,0,0,.4)"><button class="btn" style="background:#b45309;color:#fff;font-weight:800" onclick="kdRegrade()">✏️ 채점 고치기</button></div>' : '')
      + '<div style="font-size:12.5px;color:#475569;margin-bottom:8px">✍️ ' + wh + (p.where === "screen" ? ' · 빨간 글자 = 틀리게 쓴 곳, 노란 칸 = 빠진 것 (␣ = 띄어쓰기)' : '') + '</div>'
      + q.map(function(t, j){
        var body = "";
        if(p.where === "screen") body = '<div style="margin-top:4px;font-size:17px">쓴 것: ' + (a[j] ? (m[j] ? esc(a[j]) : _kdDiff(t, a[j])) : '<span style="color:#94a3b8">(안 썼어요)</span>') + '</div>';
        else if(p.where === "hand") body = '<div style="margin-top:6px">' + ((rimg[j] || img[j]) ? '<img src="' + (rimg[j] || img[j]) + '" alt="쓴 글씨" style="width:100%;max-width:420px;border:2px solid #fbbf24;border-radius:8px;background:#fff">' : '<span style="color:#94a3b8">(안 썼어요)</span>') + '</div>';
        if(memo[j]) body += '<div style="margin-top:4px;font-size:14px;color:#b91c1c;font-weight:700">💬 ' + esc(memo[j]) + '</div>';
        body += '<div style="text-align:right;margin-top:4px"><button class="btn btn-s" style="background:#b45309;color:#fff;font-weight:800" data-j="' + j + '" onclick="kdRegrade(+this.dataset.j)">✏️ 이 문제 고치기 · 펜 · 메모</button></div>';
        return row(j + 1, m[j], esc(t), body);
      }).join("");
  }).catch(function(e){ var box = document.getElementById("kdPaperBox"); if(box) box.innerHTML = "못 불러왔어요: " + esc(e.message); });
}
function _kdKids(){ return Object.keys(KD || {}).filter(function(k){ return k.charAt(0) !== "_" && KD[k] && KD[k].name; }).sort(function(a, b){ return String(KD[a].name).localeCompare(String(KD[b].name)); }); }
function _kdLogs(k){ var L = (KD[k] && KD[k].log) || {}; return Object.keys(L).map(function(i){ return L[i]; }).sort(function(a, b){ return String(b.t).localeCompare(String(a.t)); }); }
function _kdTime(t){ try { return new Date(t).toLocaleString("ko-KR", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" }); } catch(e){ return t || ""; } }

function dKids(){
  if(!KD){ _kdLoad(); return _kdAcctCard() + '<div class="card"><div class="mut">📡 아이들 기록 불러오는 중...</div></div>'; }
  if(!KD_LOADING && Date.now() - KD_AT > 60000) _kdLoad();
  var ids = _kdKids(), B = function(bg, l, on, ex){ return '<button class="btn" style="background:' + bg + ';color:#fff;' + (ex || "") + '" onclick="' + on + '">' + l + '</button>'; };
  var h = '<div class="card" style="margin-bottom:10px"><div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px"><strong style="font-size:18px">👦 아이들 공부 기록</strong><div style="display:flex;gap:6px;flex-wrap:wrap">' + B("#475569", "🔄 새로", "KD=null;draw()") + B("#2563eb", "✏️ 받아쓰기 열기", "window.open(KD_URL,'_blank')") + (ME && ME.r === "parent" ? "" : B("#7c3aed", "🔔 알림 설정", "kdCfg()")) + '</div></div>';
  h += '<div class="mut" style="font-size:12.5px;margin-top:4px">아이가 받아쓰기에서 <b>이름 + 비밀번호</b>로 들어가면 여기 기록이 쌓여요. 시험을 보거나 진급하면 텔레그램으로 알려요.</div></div>';
  h += _kdAcctCard();
  if(ids.length){ _kdLiveOn(ids); h += '<div class="card" id="kdLiveCard" style="margin-bottom:10px">' + _kdLiveInner() + '</div>'; }
  if(!ids.length) return h + '<div class="card" style="padding:30px;text-align:center;color:#94a3b8">아직 로그인해서 공부한 아이가 없어요</div>';
  h += _kdPendCard(ids);
  // 아이 카드
  h += '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:10px;margin-bottom:10px">';
  ids.forEach(function(k){ var x = KD[k], on = KD_SEL === k, logs = _kdLogs(k), last = logs[0], tests = 0, ok = 0, n = 0;
    Object.keys(x.rec || {}).forEach(function(key){ (x.rec[key] || []).forEach(function(r){ tests++; ok += r.ok || 0; n += r.n || 0; }); });
    var dd = x.day && x.day.d, td = todayKST ? todayKST() : "";
    h += '<div onclick="KD_SEL=\'' + k + '\';draw()" style="cursor:pointer;border:3px solid ' + (on ? "#2563eb" : "#e5e7eb") + ';border-radius:12px;padding:12px;background:' + (on ? "#eff6ff" : "#fff") + '"><div style="font-size:19px;font-weight:900">' + esc(x.name) + ' <span style="font-size:13px;color:#4d7c0f">🎖 ' + esc(x.rk || "") + '</span></div>';
    h += '<div style="font-size:12.5px;color:#475569;margin-top:4px">경험치 <b>' + (x.xp || 0) + '</b> · 시험 ' + tests + '회 · 정답률 ' + (n ? Math.round(ok / n * 100) : 0) + '%</div>';
    h += '<div style="font-size:12.5px;margin-top:4px">' + (dd === td ? '<b style="color:#16a34a">✅ 오늘 공부함</b>' : '<span style="color:#b45309">오늘 아직</span>') + (x.day && x.day.streak > 1 ? ' · 🔥 ' + x.day.streak + '일 연속' : '') + '</div>';
    if(last) h += '<div style="font-size:12px;color:#64748b;margin-top:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">최근: ' + esc(String(last.txt || "").split("\n")[0]) + '</div>';
    h += '</div>'; });
  h += '</div>';
  if(!KD_SEL || !KD[KD_SEL]) KD_SEL = ids[0];
  var x = KD[KD_SEL];
  h += '<div class="card"><div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-bottom:10px"><strong style="font-size:17px;margin-right:8px">' + esc(x.name) + '</strong>';
  [["rec", "📝 시험 기록지"], ["bt", "⚔️ 대결 기록"], ["log", "📚 공부한 일"]].forEach(function(v){ var on = KD_TAB === v[0]; h += '<button class="btn" style="background:' + (on ? "#1e293b" : "#e2e8f0") + ';color:' + (on ? "#fff" : "#1e293b") + '" onclick="KD_TAB=\'' + v[0] + '\';draw()">' + v[1] + '</button>'; });
  h += '<span style="margin-left:auto">' + B("#7c4a21", "🖨️ 기록지 인쇄", "kdPrint('" + KD_SEL + "')") + '</span></div>';
  h += KD_TAB === "log" ? _kdLogHtml(KD_SEL) : KD_TAB === "bt" ? _kdBtHtml(KD_SEL) : _kdRecHtml(KD_SEL, false);
  return h + '</div>';
}
// 기록 이름 알아보기 쉽게 (수학 a10 → 10까지 덧셈, 漢·h8-1 → 한자 8급 ①)
var KD_MATH = { a10: "10까지 덧셈", s10: "10까지 뺄셈", a20: "20까지 덧셈(받아올림)", s20: "20까지 뺄셈(받아내림)", m20: "덧셈·뺄셈 섞기(20까지)", a21: "두 자리 + 한 자리", s21: "두 자리 − 한 자리", a22: "두 자리 + 두 자리", s22: "두 자리 − 두 자리", a33: "세 자리 덧셈", s33: "세 자리 뺄셈",
  g25: "구구단 2·5단", g34: "구구단 3·4단", g67: "구구단 6·7단", g89: "구구단 8·9단", gall: "구구단 전체", x21: "곱셈 두 자리 × 한 자리", x31: "곱셈 세 자리 × 한 자리", x22: "곱셈 두 자리 × 두 자리", x32: "곱셈 세 자리 × 두 자리",
  v1: "나눗셈(구구단 거꾸로)", v21r: "두 자리 ÷ 한 자리(나머지)", v31: "세 자리 ÷ 한 자리", v31r: "세 자리 ÷ 한 자리(나머지)", v32: "세 자리 ÷ 두 자리", v32r: "세 자리 ÷ 두 자리(나머지)",
  f4a: "분모 같은 분수 덧셈", f4s: "분모 같은 분수 뺄셈", c4a: "소수 덧셈(0.1)", c4s: "소수 뺄셈(0.1)", c4b: "소수 덧셈(0.01)", k5m: "혼합 계산", k5g: "최대공약수", k5l: "최소공배수", k5r: "약분", k5a: "분모 다른 분수 덧셈", k5s: "분모 다른 분수 뺄셈", k5x: "분수 × 자연수", k5d: "소수 × 자연수",
  k6f: "분수 ÷ 자연수", k6F: "분수 ÷ 분수", k6d: "소수 ÷ 자연수", k6p: "백분율", k6r: "비례식" };
var KD_CIRC = "①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳";
var KD_HAN = { "9": "9급(처음)", "8": "8급", "7.5": "7급Ⅱ", "7": "7급", "6.5": "6급Ⅱ", "6": "6급", "4.5": "준4급" };
var KD_ENG = { p: "파닉스", "0": "처음 영어", "3": "3학년", "4": "4학년", "5": "5학년", "6": "6학년" };
var KD_ABC = { u1: "대·소문자 A~M", u2: "대·소문자 N~Z", u3: "대·소문자 전체", a1: "소리 A~I", a2: "소리 J~R", a3: "소리 S~Z", a4: "소리 전체" };
function _kdKeyName(k){
  k = String(k);
  var lv = function(id, map){ var A = String(id).match(/^.(.+)-all$/); if(A) return "🏆 " + (map[A[1]] || A[1]) + " 전체"; var m = String(id).match(/^.(.+)-(\d+)$/); return m ? (map[m[1]] || m[1]) + " " + (KD_CIRC[+m[2] - 1] || m[2]) : id; };
  if(k.indexOf("漢·") === 0) return "🈶 한자 " + lv(k.slice(2), KD_HAN);
  if(k.indexOf("英·") === 0) return "🔤 영어 " + lv(k.slice(2), KD_ENG);
  if(k.indexOf("ABC·") === 0) return "🔤 알파벳 " + (KD_ABC[k.slice(4)] || k.slice(4));
  if(k.indexOf("NAT·") === 0){ var NT = { "m-as": "주요 국가 · 아시아", "m-eu": "주요 국가 · 유럽", "m-am": "주요 국가 · 아메리카", "m-af": "주요 국가 · 아프리카·오세아니아", "m-all": "주요 국가 전체", "o-as": "덜 알려진 나라 · 아시아", "o-eu": "덜 알려진 나라 · 유럽", "o-am": "덜 알려진 나라 · 아메리카", "o-af": "덜 알려진 나라 · 아프리카", "o-oc": "덜 알려진 나라 · 오세아니아", "o-all": "덜 알려진 나라 전체", "all": "세계 전체" }; return "🌍 나라 " + (NT[k.slice(4)] || k.slice(4)); }
  if(k.indexOf("수·") === 0){ var id = k.slice(2), dm = id.match(/^d(\d)$/); return "🔢 수학 " + (KD_MATH[id] || (dm ? "구구단 " + dm[1] + "단" : id)); }
  if(k === "all") return "✏️ 받아쓰기 전체"; if(k === "wrong") return "✏️ 받아쓰기 틀린 것";
  var m = k.split("·"); return m.length > 1 ? "✏️ " + m[0] + " 급수표 " + _kdKeyName(m[1]).replace(/^✏️ /, "") : "✏️ 받아쓰기 " + k + "급";
}
// 단계별 순서 — 과목(받아쓰기·수학·한자·영어·알파벳) → 그 과목 안의 단계 순서
function _kdLvOrder(k){
  k = String(k);
  var sub = function(id, keys){ var A = String(id).match(/^.(.+)-all$/); if(A){ var gA = keys.indexOf(A[1]); return (gA < 0 ? 99 : gA) * 100 + 99; } var m = String(id).match(/^.(.+)-(\d+)$/); var gi = m ? keys.indexOf(m[1]) : -1; return (gi < 0 ? 99 : gi) * 100 + (m ? +m[2] : 0); };
  if(k.indexOf("수·") === 0){ var id = k.slice(2), mk = Object.keys(KD_MATH), i = mk.indexOf(id), dm = id.match(/^d(\d)$/); return [1, i >= 0 ? i : (dm ? 100 + +dm[1] : 999)]; }
  if(k.indexOf("漢·") === 0) return [2, sub(k.slice(2), ["9", "8", "7.5", "7", "6.5", "6", "4.5"])];
  if(k.indexOf("英·") === 0) return [3, sub(k.slice(2), ["p", "0", "3", "4", "5", "6"])];
  if(k.indexOf("ABC·") === 0) return [4, ["u1", "u2", "u3", "a1", "a2", "a3", "a4"].indexOf(k.slice(4))];
  if(k.indexOf("NAT·") === 0) return [5, ["m-as", "m-eu", "m-am", "m-af", "m-all", "o-as", "o-eu", "o-am", "o-af", "o-oc", "o-all", "all"].indexOf(k.slice(4))];
  var n = parseInt(k.split("·").pop(), 10); return [0, isNaN(n) ? 900 : n];
}
var KD_SUBJ = ["✏️ 받아쓰기", "🔢 수학", "🈶 한자", "🔤 영어", "🔤 알파벳", "🌍 나라"];
// "11. 3. 오후 07:08" → 비교용 숫자 (해는 없어서 월·일·시·분만)
function _kdWhen(d){
  var m = String(d || "").match(/(\d+)\.\s*(\d+)\.\s*(오전|오후)?\s*(\d+):(\d+)/); if(!m) return 0;
  var h = +m[4] % 12 + (m[3] === "오후" ? 12 : 0);
  return ((+m[1] * 100 + +m[2]) * 100 + h) * 100 + +m[5];
}
function _kdSeen(r){ return r && r.id && (r.where === "hand" || r.where === "screen") ? ' <span style="background:#fef3c7;color:#92400e;border-radius:6px;padding:0 5px;font-size:11px;font-weight:800">' + (r.where === "hand" ? "✍️ 글씨 보기" : "⌨️ 답 보기") + '</span>' : ''; }
function _kdRecHtml(k, print){
  var x = KD[k], rec = x.rec || {};
  if(!print) KD_RIX = [];
  var arrOf = function(a){ return (Array.isArray(a) ? a : Object.keys(a || {}).map(function(i){ return a[i]; })).filter(function(r){ return r && typeof r === "object"; }); };
  var keys = Object.keys(rec).filter(function(key){ return arrOf(rec[key]).length; });
  var pendH = print ? '' : _kdPendList([k]).map(function(o){ var p = o.p; return '<div onclick="kdGrade(\'' + o.k + '\',\'' + o.id + '\')" style="cursor:pointer;display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:8px;margin-bottom:6px;border:2px dashed #f59e0b;border-radius:10px;background:#fffbeb"><b>📝 채점 기다림</b><span>' + esc(p.lv || _kdKeyName(p.key)) + '</span><span style="font-size:12px;color:#64748b">' + esc(p.d || "") + ' · ' + (p.n || 0) + '문제</span><span style="margin-left:auto;background:#d97706;color:#fff;border-radius:8px;padding:3px 10px;font-size:13px;font-weight:800">채점하기 ▶</span></div>'; }).join("");
  if(!keys.length) return pendH + (pendH ? '' : '<div style="padding:20px;text-align:center;color:#94a3b8">아직 본 시험이 없어요</div>');
  // 틀린 문장: 로그에 남긴 것(새 기록)에서 회차별로 찾기
  var wt = {}; _kdLogs(k).forEach(function(l){ if(l.type === "test" && l.key != null && l.no != null) wt[l.key + "#" + l.no] = l.wrongTxt || []; });
  var wrongOf = function(key, r){ return (wt[key + "#" + r.no] || (r.wrong || []).map(function(q){ return String(q).replace(/^q:/, ""); })).join(" / "); };
  var S = print ? "" : "padding:6px 8px;border-bottom:1px solid #f1f5f9;";
  var scoreTd = function(r){ return '<td style="' + S + 'text-align:right;font-weight:900;color:' + ((r.score || 0) >= 90 ? "#15803d" : "#b91c1c") + '">' + (r.score || 0) + (r.score === 100 ? " 💯" : "") + '</td>'; };
  var where = function(r){ return { screen: "폰 타자", hand: "폰 손글씨", paper: "종이" }[r.where] || r.where || ""; };
  // 칸 너비 고정 — 어느 표든 같은 자리에 (왔다 갔다 안 하게)
  var tbl = function(cols){ return '<table style="width:100%;max-width:980px;table-layout:fixed;border-collapse:collapse;font-size:13px"><colgroup>' + cols.map(function(w){ return '<col style="width:' + w + '">'; }).join("") + '</colgroup>'; };
  var th = function(t, al){ return '<th style="' + S + 'text-align:' + (al || "left") + '">' + t + '</th>'; };
  var all = [];
  keys.forEach(function(key){ arrOf(rec[key]).forEach(function(r){ all.push({ key: key, r: r, w: _kdWhen(r.d) }); }); });
  all.sort(function(a, b){ return b.w - a.w; });
  var h = '';
  if(!print) h += '<div style="font-size:12.5px;color:#475569;margin:0 0 6px">👆 줄을 누르면 그 시험에서 <b>아이가 쓴 글씨·답</b>을 보고, <b>✏️ 채점 고치기</b>도 할 수 있어요</div><div style="display:flex;gap:6px;margin:2px 0 10px">' + [["new", "🕘 최신순 (위가 최근)"], ["lv", "📚 단계별 (과목·단계 순서)"]].map(function(v){ var on = KD_RECVIEW === v[0]; return '<button class="btn" style="background:' + (on ? "#1e3a8a" : "#e2e8f0") + ';color:' + (on ? "#fff" : "#1e293b") + ';font-weight:800" onclick="KD_RECVIEW=\'' + v[0] + '\';draw()">' + v[1] + '</button>'; }).join("") + '</div>';
  h += pendH;
  var view = print ? "lv" : KD_RECVIEW;
  if(view === "new"){
  // 🕘 최신순 — 어느 과목이든 본 시험 전부, 위가 가장 최근
  h += tbl(["120px", "auto", "60px", "64px", "38%"])
    + '<thead><tr' + (print ? "" : ' style="background:#eff6ff"') + '>' + th("날짜") + th("무슨 시험") + th("점수", "right") + th("맞음", "center") + th("틀린 것") + '</tr></thead><tbody>'
    + all.map(function(o){ return '<tr' + (print ? '' : _kdRowAttr(k, o.key, o.r)) + '><td style="' + S + 'white-space:nowrap">' + esc(o.r.d || "") + '</td><td style="' + S + 'font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(_kdKeyName(o.key)) + ' <span style="color:#64748b;font-weight:400">' + (o.r.no || "") + '회</span>' + _kdSeen(o.r) + '</td>' + scoreTd(o.r) + '<td style="' + S + 'text-align:center">' + (o.r.ok || 0) + '/' + (o.r.n || 0) + '</td><td style="' + S + 'font-size:12px;color:#b91c1c;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="' + esc(wrongOf(o.key, o.r)) + '">' + esc(wrongOf(o.key, o.r)) + '</td></tr>'; }).join("")
    + '</tbody></table>';
  return h;
  }
  // 📚 단계별 — 과목 묶음 → 단계 순서, 단계 안의 회차는 최신부터
  keys.sort(function(a, b){ var x = _kdLvOrder(a), y = _kdLvOrder(b); return x[0] - y[0] || x[1] - y[1] || a.localeCompare(b); });
  var curSub = -1;
  keys.forEach(function(key){
    var so = _kdLvOrder(key)[0];
    if(so !== curSub){ curSub = so; h += '<div style="font-weight:900;font-size:16px;margin:18px 0 2px;padding:6px 10px;background:#f1f5f9;border-left:5px solid #1e3a8a;border-radius:6px">' + KD_SUBJ[so] + '</div>'; }
    var arr = arrOf(rec[key]).slice().sort(function(a, b){ return _kdWhen(b.d) - _kdWhen(a.d) || (b.no || 0) - (a.no || 0); });
    h += '<div style="font-weight:800;margin:12px 0 4px">' + esc(_kdKeyName(key)) + ' <span style="font-weight:400;color:#64748b;font-size:12px">' + arr.length + '회 · 최고 ' + Math.max.apply(null, arr.map(function(r){ return r.score || 0; })) + '점</span></div>';
    h += tbl(["60px", "120px", "60px", "64px", "84px", "auto"]) + '<thead><tr' + (print ? "" : ' style="background:#f8fafc"') + '>' + th("회차") + th("날짜") + th("점수", "right") + th("맞음", "center") + th("어디에") + th("틀린 것") + '</tr></thead><tbody>';
    arr.forEach(function(r){
      h += '<tr' + (print ? '' : _kdRowAttr(k, key, r)) + '><td style="' + S + '">' + (r.no || "") + '회</td><td style="' + S + 'white-space:nowrap">' + esc(r.d || "") + '</td>' + scoreTd(r) + '<td style="' + S + 'text-align:center">' + (r.ok || 0) + '/' + (r.n || 0) + '</td><td style="' + S + 'font-size:12px">' + esc(where(r)) + _kdSeen(r) + '</td><td style="' + S + 'font-size:12px;color:#b91c1c">' + esc(wrongOf(key, r)) + '</td></tr>';
    });
    h += '</tbody></table>';
  });
  return h;
}
function _kdLogHtml(k){
  var L = _kdLogs(k).slice(0, 200);
  if(!L.length) return '<div style="padding:20px;text-align:center;color:#94a3b8">아직 기록이 없어요</div>';
  var ic = { test: "📝", rank: "🎖", daily: "📚", battle: "⚔️" };
  return '<table style="width:100%;border-collapse:collapse;font-size:13px">' + L.map(function(l){ return '<tr style="border-bottom:1px solid #f1f5f9"><td style="padding:6px;white-space:nowrap;color:#64748b">' + _kdTime(l.t) + '</td><td style="padding:6px">' + (ic[l.type] || "✏️") + '</td><td style="padding:6px;white-space:pre-wrap">' + esc(l.txt || "") + '</td></tr>'; }).join("") + '</table>';
}
function kdPrint(k){
  var x = KD[k], w = window.open("", "_blank", "width=900,height=1100"); if(!w){ toast("팝업이 막혔어요 — 허용 후 다시", true); return; }
  w.document.write('<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>' + esc(x.name) + ' 시험 기록지</title><style>@page{size:A4;margin:12mm}body{font-family:"Malgun Gothic",sans-serif;color:#111}table{border-collapse:collapse;width:100%}td,th{border:1px solid #333;padding:4px 6px;font-size:12px}th{background:#eef2f7}h1{text-align:center;letter-spacing:8px}.tb{text-align:center;padding:8px;background:#1e293b}.tb button{padding:8px 18px;font-weight:700;border:none;border-radius:6px;background:#2563eb;color:#fff}@media print{.tb{display:none}}</style></head><body><div class="tb"><button onclick="window.print()">🖨️ 인쇄 / PDF</button></div>'
    + '<h1>' + esc(x.name) + ' 시험 기록지</h1><div style="text-align:right;font-size:13px;margin-bottom:6px">🎖 ' + esc(x.rk || "") + ' · 경험치 ' + (x.xp || 0) + ' · ' + esc(todayKST ? todayKST() : "") + '</div>' + _kdRecHtml(k, true) + '</body></html>');
  w.document.close();
}
// 👦 아이 계정 (받아쓰기 로그인) — 계정관리 · 아이들 탭에 같이 나옴. 역할 "kid"
//   아이디 = "k" + 이름 UTF-8 16진수 (예: 정다원 → k1a2b…) — 로그인 도우미가 한글 아이디를 "??" 로 깨뜨려서 영문·숫자로만
//   nm = 아이가 칠 이름 (예: 정다원) — 받아쓰기는 성을 빼고(다원) 급수표·학년·형제 순서를 찾음
var KD_NAMES = ["다원", "라온", "은우", "도겸", "은교", "다윤"], KD_SURNAME = "정";
function _kdShort(id){ id = String(id || ""); return KD_NAMES.indexOf(id) >= 0 ? id : (id.length >= 3 && KD_NAMES.indexOf(id.slice(1)) >= 0 ? id.slice(1) : id); }
function _kdId(name){ return "k" + Array.prototype.map.call(new TextEncoder().encode(String(name).trim()), function(b){ return ("0" + b.toString(16)).slice(-2); }).join(""); }
function _kdOk(id){ return /^k([0-9a-f]{2})+$/.test(String(id || "")); }
function _kdNm(id){ return (US[id] && US[id].nm) || id; }
function _kdAcctList(){ var a = []; for(var k in US){ if(US[k] && (US[k].r === "kid" || US[k].r === "parent")) a.push(k); } return a.sort(function(x, y){ var i = KD_NAMES.indexOf(_kdShort(_kdNm(x))), j = KD_NAMES.indexOf(_kdShort(_kdNm(y))); return (i < 0 ? 99 : i) - (j < 0 ? 99 : j) || _kdNm(x).localeCompare(_kdNm(y)); }); }
function _kdAcctCard(){
  if(typeof _isGlobalAdm !== "function" || !_isGlobalAdm()) return "";
  var L = _kdAcctList(), have = L.map(function(id){ return _kdShort(_kdNm(id)); }), miss = KD_NAMES.filter(function(n){ return have.indexOf(n) < 0; });
  var bad = L.filter(function(id){ return !_kdOk(id); });
  var noSur = L.filter(function(id){ return KD_NAMES.indexOf(_kdNm(id)) >= 0; });
  var h = '<div class="card" style="border:2px solid #16a34a;background:#f0fdf4"><div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;margin-bottom:6px"><h3 style="margin:0;color:#14532d;font-weight:800">👦 아이 계정 (받아쓰기)</h3>';
  h += '<div style="display:flex;gap:6px"><button class="btn btn-s" style="background:#16a34a;color:#fff;font-weight:700" onclick="kdAddKid()">+ 아이 추가</button><button class="btn btn-s" style="background:#7c3aed;color:#fff;font-weight:700" onclick="kdAddKid(null, this.dataset.r)" data-r="parent">+ 부모님 추가</button></div></div>';
  h += '<div style="font-size:12px;color:#5b21b6;margin-bottom:6px">👨‍👩 <b>부모님 계정</b>은 받아쓰기 첫 화면(또는 가문굴비 로그인)에서 이름 + 비밀번호로 들어가면 <b>아이들 관전·채점·기록지만</b> 보는 화면으로 가요. 업무 자료는 못 봐요. 주소: ' + esc(KD_URL.replace("dictation.html", "parent.html")) + '</div>';
  h += '<div style="font-size:12px;color:#166534;margin-bottom:8px">아이는 받아쓰기 첫 화면에서 <b>이름 + 비밀번호</b>로 들어가요 (처음 비밀번호 1234 · 들어가서 바꿀 수 있어요). 성 없이 이름만 쳐도 돼요. 이 계정으로는 가문굴비 업무 화면은 못 봐요.</div>';
  if(bad.length) h += '<div style="margin-bottom:8px;padding:10px;background:#fef2f2;border:2px solid #dc2626;border-radius:8px;font-size:13px;color:#7f1d1d"><b>🔧 로그인하면 이름이 「??」로 나오는 계정 ' + bad.length + '개</b> (' + esc(bad.map(_kdNm).join(", ")) + ') — 한 번 고쳐 주세요. 비밀번호는 그대로예요.<br><button class="btn btn-s" style="background:#dc2626;color:#fff;margin-top:6px" onclick="kdFixIds()">🔧 지금 고치기</button>' + (noSur.length ? ' <label style="margin-left:6px"><input type="checkbox" id="kdFixSur" checked> 고치면서 이름 앞에 「' + KD_SURNAME + '」도 붙이기</label>' : '') + '</div>';
  if(miss.length) h += '<div style="margin-bottom:8px">' + miss.map(function(n){ return '<button class="btn btn-s" style="background:#15803d;color:#fff;margin:2px" onclick="kdAddKid(\'' + esc(KD_SURNAME + n) + '\')">+ ' + esc(KD_SURNAME + n) + '</button>'; }).join("") + '</div>';
  if(!bad.length && noSur.length) h += '<div style="margin-bottom:8px;padding:8px 10px;background:#fefce8;border:1px solid #fde047;border-radius:8px;font-size:13px">성이 없는 이름 ' + noSur.length + '개 (' + esc(noSur.map(_kdNm).join(", ")) + ') <button class="btn btn-s" style="background:#a16207;color:#fff;margin-left:6px" onclick="kdAddSurname()">🏷 모두 「' + KD_SURNAME + '」 붙이기</button> <span style="color:#713f12">공부 기록·비밀번호는 그대로 옮겨져요</span></div>';
  h += '<div class="scrollx"><table><tr><th>이름 (로그인할 때 치는 이름)</th><th>관리</th></tr>';
  if(!L.length) h += '<tr><td colspan="2" style="text-align:center;color:#999;padding:14px">아직 아이 계정이 없어요 — 위 이름 버튼을 누르면 바로 만들어져요</td></tr>';
  L.forEach(function(id){ var isP = US[id] && US[id].r === "parent"; h += '<tr><td style="font-weight:800;font-size:15px">' + (isP ? '<span style="background:#7c3aed;color:#fff;border-radius:6px;padding:0 6px;font-size:11px;margin-right:4px">👨‍👩 부모</span>' : '<span style="background:#16a34a;color:#fff;border-radius:6px;padding:0 6px;font-size:11px;margin-right:4px">👦 아이</span>') + esc(_kdNm(id)) + (_kdOk(id) ? '' : ' <span style="color:#dc2626;font-size:12px">🔧 고치기 필요</span>') + '</td><td><button class="btn btn-s" style="background:' + (isP ? "#16a34a" : "#7c3aed") + ';color:#fff" data-id="' + esc(id) + '" data-r="' + (isP ? "kid" : "parent") + '" onclick="kdSetRole(this.dataset.id, this.dataset.r)">' + (isP ? "👦 아이로" : "👨‍👩 부모로") + '</button> <button class="btn btn-b btn-s" onclick="kdEditKid(\'' + esc(id) + '\')">✏️ 수정</button> <button class="btn btn-s" style="background:#b45309;color:#fff" onclick="kdResetPw(\'' + esc(id) + '\')">🔑 비번 1234로</button> <button class="btn btn-r btn-s" onclick="kdDelKid(\'' + esc(id) + '\')">삭제</button></td></tr>'; });
  return h + '</table></div></div>';
}
// ✏️ 이름·비밀번호 수정
function kdEditKid(id){
  openPopup('<h3>✏️ ' + esc(_kdNm(id)) + ' 수정 <button class="close-x" onclick="closePopup()">&times;</button></h3>'
    + '<div class="frow fr2"><div><label>이름 (받아쓰기에서 칠 이름)</label><input type="text" id="kdEdId" value="' + esc(_kdNm(id)) + '"></div>'
    + '<div><label>새 비밀번호 <span style="font-weight:400;color:#64748b">(비우면 그대로)</span></label><input type="text" id="kdEdPw" inputmode="numeric" placeholder="숫자 4개 이상"></div></div>'
    + '<div style="font-size:12px;color:#475569;margin-top:6px">이름을 바꿔도 <b>공부 기록·계급은 그대로</b> 따라가요.</div>'
    + '<div style="text-align:right;margin-top:14px"><button class="btn" style="background:#16a34a;color:#fff" onclick="kdEditSave(\'' + esc(id) + '\')">💾 저장</button></div>');
}
async function kdEditSave(oldId){
  var nm = document.getElementById("kdEdId").value.trim(), pw = document.getElementById("kdEdPw").value.trim();
  if(!nm){ alert("이름을 넣어 주세요"); return; }
  if(pw && pw.length < 4){ alert("비밀번호는 4자 이상이에요"); return; }
  var nid = _kdId(nm);
  showLoading("저장 중...");
  var r = nid !== oldId ? await _kdRename(oldId, nid, pw, nm) : (pw ? await secHelper({ action: "setPw", id: oldId, newPw: pw }) : { ok: true });
  hideLoading();
  if(!r || !r.ok){ alert("실패: " + ((r && r.err) || "")); return; }
  closePopup(); toast("✏️ " + nm + " 저장했어요" + (pw ? " (비밀번호 바뀜)" : "")); draw();
}
// 아이디 바꾸기: 회원명단 + 비밀번호(도우미가 옮김) + 공부 기록(/kids/옛아이디 → /kids/새아이디)
async function _kdRename(oldId, nid, pw, nm){
  if(US[nid]) return { ok: false, err: "이미 있는 이름이에요: " + (nm || nid) };
  var users = (_cache.Users || []).slice(), idx = -1;
  for(var i = 0; i < users.length; i++) if(users[i] && users[i].id === oldId){ idx = i; break; }
  if(idx < 0) return { ok: false, err: "계정을 찾을 수 없어요" };
  nm = nm || _kdNm(oldId);
  try {
    var rec = (await fbDb.ref("/kids/" + oldId).once("value")).val(), bd = (await fbDb.ref("/kids/_board/" + oldId).once("value")).val();
    // ① 공부 기록부터 새 아이디로 복사 (여기서 막히면 아무것도 안 바뀜)
    try { if(rec) await fbDb.ref("/kids/" + nid).set(rec); if(bd) await fbDb.ref("/kids/_board/" + nid).set(bd); }
    catch(e){ return { ok: false, err: "공부 기록을 옮길 권한이 없어요 (보안 규칙에 관리자 쓰기 필요) — 아무것도 안 바뀌었어요" }; }
    // ② 회원명단 + 비밀번호
    users[idx] = Object.assign({}, users[idx], { id: nid, nm: nm });
    await saveMainNode("Users", users); _cache.Users = users;
    var h = await secHelper({ action: "setPw", id: nid, newPw: pw || "", fromId: oldId });
    if(!h.ok) return { ok: false, err: "비밀번호 옮기기 실패: " + h.err };
    // ③ 옛 기록 정리
    if(rec) await fbDb.ref("/kids/" + oldId).remove().catch(function(){});
    if(bd) await fbDb.ref("/kids/_board/" + oldId).remove().catch(function(){});
    US[nid] = Object.assign({}, US[oldId], { nm: nm }); delete US[oldId];
    if(KD){ if(KD[oldId]){ KD[nid] = KD[oldId]; delete KD[oldId]; } if(KD_SEL === oldId) KD_SEL = nid; }
    return { ok: true };
  } catch(e){ return { ok: false, err: (e && e.message) || String(e) }; }
}
async function _kdRenameMany(list, title){
  if(!list.length) return;
  if(!confirm(list.map(function(x){ return x[1] === _kdNm(x[0]) ? x[1] : _kdNm(x[0]) + " → " + x[1]; }).join("\n") + "\n\n" + title + "\n(공부 기록·비밀번호는 그대로 옮겨져요)")) return;
  showLoading("고치는 중...");
  var bad = [];
  for(var i = 0; i < list.length; i++){ var r = await _kdRename(list[i][0], _kdId(list[i][1]), "", list[i][1]); if(!r.ok) bad.push(_kdNm(list[i][0]) + ": " + r.err); }
  hideLoading();
  if(bad.length) alert("일부 실패:\n" + bad.join("\n")); else toast("✅ 다 고쳤어요");
  draw();
}
// 🔧 한글 아이디(로그인하면 ??) → 영문 아이디로 (성 붙이기 같이 선택)
function kdFixIds(){
  var sur = document.getElementById("kdFixSur"), addSur = sur ? sur.checked : false;
  _kdRenameMany(_kdAcctList().filter(function(id){ return !_kdOk(id); }).map(function(id){ var n = _kdNm(id); return [id, addSur && KD_NAMES.indexOf(n) >= 0 ? KD_SURNAME + n : n]; }), "이렇게 고칠까요?");
}
// 🏷 성 없는 이름에 모두 성 붙이기 (다원 → 정다원)
function kdAddSurname(){
  _kdRenameMany(_kdAcctList().filter(function(id){ return KD_NAMES.indexOf(_kdNm(id)) >= 0; }).map(function(id){ return [id, KD_SURNAME + _kdNm(id)]; }), "이렇게 바꿀까요? 아이들은 성 없이 이름만 쳐도 들어가져요.");
}
async function kdAddKid(nm, role){
  role = role === "parent" ? "parent" : "kid";
  if(!nm){ nm = prompt(role === "parent" ? "👨‍👩 부모님 이름 (로그인할 때 칠 이름, 예: 구은혜)" : "👦 아이 이름 (받아쓰기에서 칠 이름, 예: 정다원)"); if(nm === null) return; nm = nm.trim(); }
  if(!nm) return;
  var id = _kdId(nm);
  if(US[id]){ alert("이미 있는 이름이에요: " + nm); return; }
  showLoading("만드는 중...");
  var r = await api("addAcct", { id: id, pw: "1234", r: role, ar: "", nm: nm, tel: "", _who: CID });
  hideLoading();
  if(!r.ok){ alert(r.err || "실패"); return; }
  US[id] = { r: role, ar: "", nm: nm, tel: "" };
  toast(r.warn ? r.warn : (role === "parent" ? "👨‍👩 " : "👦 ") + nm + " 계정 만들었어요 (비밀번호 1234)", !!r.warn); draw();
}
// 👦 아이 ↔ 👨‍👩 부모 바꾸기 (비밀번호·아이디 그대로, 회원명단의 역할만)
async function kdSetRole(id, role){
  if(role !== "kid" && role !== "parent") return;
  if(!confirm(_kdNm(id) + " 계정을 " + (role === "parent" ? "👨‍👩 부모님 계정으로 바꿀까요?\n(아이들 관전·채점·기록지만 보는 화면으로 들어가요)" : "👦 아이 계정으로 바꿀까요?\n(받아쓰기로 들어가요)"))) return;
  var users = (_cache.Users || []).slice(), idx = -1;
  for(var i = 0; i < users.length; i++) if(users[i] && users[i].id === id){ idx = i; break; }
  if(idx < 0){ alert("계정을 찾을 수 없어요"); return; }
  showLoading("바꾸는 중...");
  try { users[idx] = Object.assign({}, users[idx], { r: role }); await saveMainNode("Users", users); _cache.Users = users; US[id] = Object.assign({}, US[id], { r: role }); }
  catch(e){ hideLoading(); alert("실패: " + ((e && e.message) || e)); return; }
  hideLoading(); toast((role === "parent" ? "👨‍👩 " : "👦 ") + _kdNm(id) + " → " + (role === "parent" ? "부모님" : "아이") + " 계정 (다음 로그인부터)"); draw();
}
async function kdResetPw(id){
  if(!confirm(_kdNm(id) + " 비밀번호를 1234 로 되돌릴까요?")) return;
  showLoading("바꾸는 중...");
  var r = typeof secHelper === "function" ? await secHelper({ action: "setPw", id: id, newPw: "1234" }) : await api("updateAcct", { oldId: id, id: id, pw: "1234", r: "kid", ar: "", nm: _kdNm(id) });
  hideLoading();
  if(r && r.ok) toast("🔑 " + _kdNm(id) + " 비밀번호 1234 로 바꿨어요"); else alert("실패: " + ((r && r.err) || ""));
}
async function kdDelKid(id){
  if(!confirm(_kdNm(id) + " 아이 계정을 지울까요?\n(공부 기록은 그대로 남아요)")) return;
  showLoading("지우는 중...");
  var r = await api("deleteAcct", { id: id });
  hideLoading();
  if(!r.ok){ alert(r.err || "실패"); return; }
  delete US[id]; toast("계정 지웠어요"); draw();
}
// 🔔 알림 설정 — 아이 앱이 /kids/_cfg 를 읽어 텔레그램으로 보냄
function kdCfg(){
  var c = (KD && KD._cfg) || {}, on = c.on || { test: 1, rank: 1, daily: 1 };
  var me = (typeof _tgOf === "function" && CID) ? _tgOf(CID) : "";
  var h = '<h3 style="margin:0 0 8px">🔔 아이들 알림 <button class="btn" style="background:#475569;color:#fff;float:right" onclick="closePopup()">닫기</button></h3>';
  h += '<div style="font-size:13px;color:#475569;margin-bottom:10px">아이가 받아쓰기를 하면 이 텔레그램으로 알려요 (가문굴비 알림 봇).</div>';
  h += '<label style="font-size:13px;font-weight:700">받을 텔레그램 숫자 ID <span style="font-weight:400;color:#64748b">(여러 개는 쉼표)</span></label><input id="kdChats" value="' + esc(c.chats || me || (typeof TG_CHAT_IDS !== "undefined" ? TG_CHAT_IDS : "")) + '" style="width:100%;padding:8px;border:1px solid #cbd5e1;border-radius:6px;box-sizing:border-box;margin:4px 0 12px">';
  [["test", "📝 시험 끝났을 때 (점수 · 틀린 것)"], ["rank", "🎖 진급했을 때"], ["daily", "📚 그날 처음 공부 시작할 때"]].forEach(function(o){ h += '<label style="display:block;font-size:14px;margin:6px 0"><input type="checkbox" id="kdOn_' + o[0] + '"' + (on[o[0]] ? " checked" : "") + '> ' + o[1] + '</label>'; });
  h += '<div style="margin-top:14px;padding-top:10px;border-top:1px solid #e5e7eb"><label style="font-size:13px;font-weight:700">🔒 받아쓰기 부모님 비밀번호 <span style="font-weight:400;color:#64748b">(설정·채점 잠금 · 모든 폰 공통 · ' + (c.ppw ? "정해져 있음" : "아직 안 정함 → 폰마다 처음 1234") + ')</span></label>'
    + '<input id="kdPpw" type="text" placeholder="바꿀 때만 입력 (4자 이상) — 비우면 그대로" style="width:100%;padding:8px;border:1px solid #cbd5e1;border-radius:6px;box-sizing:border-box;margin-top:4px"></div>';
  h += '<div style="text-align:right;margin-top:12px"><button class="btn" style="background:#16a34a;color:#fff;padding:9px 20px" onclick="kdCfgSave()">💾 저장</button></div>';
  openPopup(h, 520);
}
// 받아쓰기 앱과 같은 암호값 (dictation.html _pph 와 같아야 함)
function _kdPph(s){ s = "gamun-parent:" + String(s == null ? "" : s).trim(); var h = 5381; for(var i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0; return "p" + h.toString(36); }
function kdCfgSave(){
  var o = { tok: (typeof TG_BOT_TOKEN !== "undefined" ? TG_BOT_TOKEN : ""), chats: document.getElementById("kdChats").value.trim(), on: {} };
  ["test", "rank", "daily"].forEach(function(k){ if(document.getElementById("kdOn_" + k).checked) o.on[k] = 1; });
  var pp = (document.getElementById("kdPpw").value || "").trim(), old = (KD && KD._cfg) || {};
  if(pp && pp.length < 4){ alert("부모님 비밀번호는 4자 이상이에요"); return; }
  if(pp) o.ppw = _kdPph(pp); else if(old.ppw) o.ppw = old.ppw;
  showLoading("저장 중...");
  fbDb.ref("/kids/_cfg").set(o).then(function(){ hideLoading(); KD._cfg = o; closePopup(); toast("🔔 알림 설정 저장했어요"); })
    .catch(function(e){ hideLoading(); toast("저장 실패: " + e.message, true); });
}

// ───────── 👀 관전 — 아이 폰 화면을 실시간으로 (/kids/{uid}/live, 아이 앱이 1초마다 바뀐 것만 올림) ─────────
var KD_LIVE = {}, KD_LIVE_ON = {}, KD_LIVE_T = null, KD_LIVE_BIG = "";
function _kdLiveOn(ids){
  ids.forEach(function(k){ if(KD_LIVE_ON[k]) return; KD_LIVE_ON[k] = 1;
    fbDb.ref("/kids/" + k + "/live").on("value", function(s){ KD_LIVE[k] = s.val(); _kdLivePaint(); }, function(){}); });
  if(!KD_BT_ON){ KD_BT_ON = 1; fbDb.ref("/kids/_battle").on("value", function(s){ KD_BT = s.val() || {}; _kdLivePaint(); }, function(){}); }
  if(!KD_LIVE_T) KD_LIVE_T = setInterval(function(){ if(CTAB === "kids") _kdLivePaint(); }, 5000);
}
function _kdLivePaint(){ var el = document.getElementById("kdLiveCard"); if(el) el.innerHTML = _kdLiveInner(); var m = document.getElementById("kgLive"); if(m) m.innerHTML = _kdLiveMini(); }
// 📱 채점 창 맨 위 작은 관전 줄 — 지금 하는 아이만 한 줄씩, 누르면 그 아이 손글씨·답 펼치기
var KD_MINI = "";
function kdMini(k){ KD_MINI = KD_MINI === k ? "" : k; _kdLivePaint(); }
function _kdLiveMini(){
  var now = Date.now(), L0 = _kdKids().filter(function(k){ var L = KD_LIVE[k]; return L && !L.off && L.ts && now - L.ts < 45000 && L.v; });
  if(!L0.length) return '<div style="font-size:12px;color:#94a3b8;padding:2px 0">👀 지금 공부하는 아이 없음</div>';
  return L0.map(function(k){ var L = KD_LIVE[k], q = L.q && typeof L.q === "object" ? L.q.s : L.q, op = KD_MINI === k;
    var h = '<div onclick="kdMini(\'' + k + '\')" style="cursor:pointer;display:flex;gap:6px;align-items:center;font-size:13px;padding:4px 6px;border-radius:8px;background:' + (op ? "#dcfce7" : "#f0fdf4") + ';margin-bottom:3px"><span>🟢</span><b>' + esc((KD[k] && KD[k].name) || k) + '</b><span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#1e3a8a">' + esc(L.nm || "") + (L.n ? ' · ' + L.n + '/' + L.of + '번' : '') + '</span><span style="color:#64748b;font-size:11px">' + (op ? "▲ 접기" : "▼ 보기") + '</span></div>';
    if(op){
      if(q) h += '<div style="font-size:15px;margin:2px 4px">📖 <b>' + esc(q) + '</b></div>';
      if(L.a) h += '<div style="font-size:15px;margin:2px 4px;background:#fff;border:1px solid #93c5fd;border-radius:6px;padding:3px 6px">✍️ ' + (q ? _kdDiff(q, L.a) : esc(L.a)) + '</div>';
      if(L.img) h += '<img src="' + L.img + '" alt="쓰는 글씨" style="width:100%;max-width:420px;border:2px solid #fbbf24;border-radius:8px;background:#fff;margin:2px 0 4px">';
      if(L.fb) h += '<div style="font-size:12px;color:#334155;margin:0 4px 4px">💬 ' + esc(L.fb) + '</div>';
    }
    return h; }).join("");
}
function _kdLiveAgo(ts){ var s = Math.round((Date.now() - ts) / 1000); return s < 60 ? s + "초 전" : s < 3600 ? Math.round(s / 60) + "분 전" : _kdTime(new Date(ts).toISOString()); }
function kdLiveBig(k){ KD_LIVE_BIG = KD_LIVE_BIG === k ? "" : k; _kdLivePaint(); }
function _kdLiveInner(){
  var ids = _kdKids(), now = Date.now();
  var h = '<div style="display:flex;align-items:center;gap:8px;margin-bottom:8px"><strong style="font-size:17px">👀 지금 뭐 하나 보기</strong><span class="mut" style="font-size:12px">아이 폰 화면이 몇 초 안에 그대로 보여요 · 칸을 누르면 크게</span></div>';
  h += '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(' + (KD_LIVE_BIG ? "100%" : "260px") + ',1fr));gap:10px">';
  ids.forEach(function(k){
    if(KD_LIVE_BIG && KD_LIVE_BIG !== k) return;
    var L = KD_LIVE[k], nm = esc((KD[k] && KD[k].name) || k), on = L && !L.off && L.ts && now - L.ts < 45000;
    h += '<div onclick="kdLiveBig(\'' + k + '\')" style="cursor:pointer;border:3px solid ' + (on ? "#16a34a" : "#e5e7eb") + ';border-radius:12px;padding:10px 12px;background:' + (on ? "#f0fdf4" : "#f8fafc") + '">';
    h += '<div style="display:flex;justify-content:space-between;gap:6px;align-items:center"><b style="font-size:18px">' + nm + '</b>'
      + (on ? '<span style="background:#16a34a;color:#fff;border-radius:99px;padding:2px 9px;font-size:12px;font-weight:800">🟢 지금 하는 중</span>' : '<span style="color:#64748b;font-size:12px">⚪ ' + (L && L.ts ? "쉬는 중 · 마지막 " + _kdLiveAgo(L.ts) : "아직 기록 없음") + '</span>') + '</div>';
    if(L && !L.off && L.v){
      h += '<div style="margin-top:4px;font-weight:800;color:#1e3a8a">' + esc(L.nm || "") + (L.lv ? ' <span style="font-weight:600;color:#475569">· ' + esc(L.lv) + '</span>' : '') + (L.n ? ' <span style="color:#475569">· ' + L.n + ' / ' + L.of + '번</span>' : '') + '</div>';
      if(L.q && typeof L.q === "object") L.q = L.q.s || "";   // 예전 폰: 문제를 묶음으로 보냄
      if(L.q) h += '<div style="margin-top:6px;font-size:' + (KD_LIVE_BIG ? 24 : 17) + 'px">📖 문제: <b>' + esc(L.q) + '</b></div>';
      if(L.heard != null) h += '<div style="font-size:12.5px;color:#475569">🔊 들은 횟수 ' + L.heard + (L.max < 99 ? ' / ' + L.max : '') + ' · ' + ({ screen: "타자로 쓰는 중", hand: "손글씨로 쓰는 중", paper: "종이에 쓰는 중" }[L.where] || "") + '</div>';
      if(L.a != null && L.v !== "vMQuiz") h += '<div style="margin-top:4px;font-size:' + (KD_LIVE_BIG ? 26 : 18) + 'px;background:#fff;border:2px solid #93c5fd;border-radius:8px;padding:6px 8px;min-height:1.6em">✍️ ' + (L.a ? (L.q ? _kdDiff(L.q, L.a) : esc(L.a)) : '<span style="color:#94a3b8">(아직 안 씀)</span>') + '</div>';
      if(L.v === "vMQuiz") h += '<div style="margin-top:4px;font-size:' + (KD_LIVE_BIG ? 26 : 18) + 'px">✍️ 쓰는 답: <b>' + esc(L.a || "…") + '</b></div>' + (L.info ? '<div style="font-size:12px;color:#475569">' + esc(L.info) + '</div>' : '');
      if(L.img) h += '<img src="' + L.img + '" alt="쓰는 글씨" style="margin-top:6px;width:100%;max-width:' + (KD_LIVE_BIG ? 700 : 420) + 'px;border:2px solid #fbbf24;border-radius:8px;background:#fff">';
      if(L.fb) h += '<div style="margin-top:4px;font-size:13px;color:#334155">💬 ' + esc(L.fb) + '</div>';
      if(on) h += '<div style="font-size:11px;color:#94a3b8;margin-top:4px">' + _kdLiveAgo(L.ts) + ' 화면</div>';
    }
    h += '</div>';
  });
  h += '</div>';
  return h + _kdBattleHtml();
}
// ⚔️ 대결 관전 — 열린 대결방마다: 점수판 · 지금 문제 · 보기 · 누가 뭘 골랐는지
var KD_BT = {}, KD_BT_ON = 0;
function _kdBattleHtml(){
  var now = Date.now(), ids = Object.keys(KD_BT || {}).filter(function(id){ var R = KD_BT[id]; return R && R.st && now - (R.qt || R.ct || 0) < 3 * 3600000; });
  if(!ids.length) return '<div class="mut" style="font-size:12.5px;margin-top:8px">⚔️ 지금 열린 대결방은 없어요 (방이 열리면 여기서 같이 볼 수 있어요)</div>';
  return ids.map(function(id){
    var R = KD_BT[id], ps = R.p || {}, us = Object.keys(ps), nm = function(u){ return esc((ps[u] || {}).nm || "?"); }, qs = R.qs || [], A = R.a || {};
    var ok = {}; us.forEach(function(u){ ok[u] = 0; });
    qs.forEach(function(q, i){ var a = A["q" + i] || {}; Object.keys(a).forEach(function(u){ if(a[u] && a[u].c === q.k && (i < R.cur || R.ph === "rv" || R.st === "end")) ok[u] = (ok[u] || 0) + 1; }); });
    var st = R.st === "wait" ? "⏳ 시작 기다리는 중" : R.st === "end" ? "🏁 끝남" : (R.ph === "rv" ? "✅ 정답 공개" : "🤔 푸는 중");
    var h = '<div style="margin-top:10px;border:3px solid #dc2626;border-radius:12px;padding:10px 12px;background:#fff7f7">';
    h += '<div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:6px"><b style="font-size:17px">⚔️ ' + esc(R.title || "대결") + '</b><span style="font-weight:800;color:#b91c1c">' + st + (R.st === "play" ? ' · ' + (R.cur + 1) + ' / ' + R.n + '번' : '') + '</span></div>';
    h += '<div style="display:flex;flex-wrap:wrap;gap:6px;margin:6px 0">' + us.sort(function(x, y){ return ok[y] - ok[x]; }).map(function(u){ return '<span style="background:#fff;border:1px solid #fecaca;border-radius:8px;padding:3px 9px;font-weight:800">' + (u === R.host ? "👑 " : "") + nm(u) + ' <b style="color:#b91c1c">' + ok[u] + '개 맞힘</b></span>'; }).join("") + '</div>';
    if(R.st === "play" && qs[R.cur]){
      var Q = qs[R.cur], a = A["q" + R.cur] || {}, rv = R.ph === "rv";
      h += '<div style="font-size:22px;font-weight:900;text-align:center;background:#fff;border-radius:10px;padding:8px">' + esc(Q.q) + (Q.say ? '<div style="font-size:14px;color:#0f766e">🔊 들려준 것: ' + esc(Q.say.map(function(x){ return x.t; }).join(" ")) + '</div>' : '') + '</div>';
      h += '<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:6px">' + (Q.c || []).map(function(c, j){
        var who = us.filter(function(u){ return a[u] && a[u].c === j; }).map(function(u){ return nm(u) + _kdSec(a[u], R); }).join(", ");
        return '<div style="border-radius:10px;padding:8px;font-weight:900;color:#fff;background:' + (j === Q.k ? "#15803d" : "#1e3a8a") + '">' + (j === Q.k ? "⭕ " : "") + esc(c) + (who ? '<div style="font-size:12.5px;font-weight:700;background:rgba(255,255,255,.2);border-radius:6px;padding:2px 6px;margin-top:4px">✋ ' + who + '</div>' : '') + '</div>';
      }).join("") + '</div>';
      if(Q.ty) h += '<div style="margin-top:6px;font-size:14px">' + us.filter(function(u){ return a[u]; }).map(function(u){ return '<div>' + (a[u].c === Q.k ? "⭕" : "❌") + ' <b>' + nm(u) + '</b> 쓴 답: <b>' + esc(a[u].v || "") + '</b>' + _kdSec(a[u], R) + '</div>'; }).join("") + '</div>';
      if(Q.g === "spot"){ var qk = id + "|" + R.cur + "|" + R.qt; h += '<div style="margin-top:6px;font-size:14px">🔍 찾은 개수: ' + us.map(function(u){ var g = (ps[u] || {}).g, n = g && g.q === qk ? g.n : 0; return '<b>' + nm(u) + '</b> ' + n + '/' + Q.d.length; }).join(" · ") + '</div>'; }
      var notYet = us.filter(function(u){ return !a[u]; }).map(nm);
      if(!rv && notYet.length) h += '<div style="font-size:12.5px;color:#64748b;margin-top:4px">아직 안 고름: ' + notYet.join(", ") + '</div>';
    }
    return h + '</div>';
  }).join("");
}

// ⚔️ 대결 기록 — /kids/{k}/bt (누를 때 불러옴). 줄을 누르면 문제마다 정답·고른 답
var KD_BTREC = {}, KD_BTROWS = [];
function _kdBtHtml(k){
  if(!KD_BTREC[k]){ KD_BTREC[k] = "loading"; fbDb.ref("/kids/" + k + "/bt").on("value", function(s){ var v = s.val() || {}; KD_BTREC[k] = Object.keys(v).map(function(i){ return v[i]; }).sort(function(a, b){ return String(b.t).localeCompare(String(a.t)); }); if(CTAB === "kids" && KD_TAB === "bt") draw(); }, function(e){ KD_BTREC[k] = { err: e.message }; if(CTAB === "kids") draw(); }); }   // 대결 끝나면 바로 새로 나옴
  var L = KD_BTREC[k];
  if(L === "loading") return '<div style="padding:20px;text-align:center;color:#64748b">📡 대결 기록 불러오는 중...</div>';
  if(L.err) return '<div style="padding:20px;color:#b91c1c">못 불러왔어요: ' + esc(L.err) + '</div>';
  var hd = '<div style="display:flex;justify-content:flex-end;margin-bottom:6px"><button class="btn" style="background:#1e293b;color:#fff" onclick="delete KD_BTREC[\'' + k + '\'];draw()">🔄 새로 불러오기</button></div>';
  if(!L.length) return hd + '<div style="padding:20px;text-align:center;color:#94a3b8">아직 대결 기록이 없어요<br><span style="font-size:12px">(오늘 이후 끝까지 한 대결부터 남아요)</span></div>';
  KD_BTROWS = L; var S = 'padding:6px;border-bottom:1px solid #f1f5f9;';
  var win = L.filter(function(r){ return r.rank === 1 && r.of > 1; }).length, ok = 0, n = 0; L.forEach(function(r){ ok += r.ok || 0; n += r.n || 0; });
  // 승률 = 같이 한 판(2명 이상) 중 1등 한 비율 · 상대별 이긴/진 횟수
  var isMe = function(x){ x = String(x || ""); var m = String((KD[k] && KD[k].name) || ""); return x === m || (x.length >= 2 && m.length > x.length && m.slice(m.length - x.length) === x); };
  var vs = L.filter(function(r){ return r.of > 1; }), rate = vs.length ? Math.round(win / vs.length * 100) : 0, opp = {}, me = (KD[k] && KD[k].name) || "";
  vs.forEach(function(r){ var pl = r.pl || [], mine = r.sc || 0; pl.forEach(function(p){ if(isMe(p.nm)) return; var o = opp[p.nm] = opp[p.nm] || { w: 0, l: 0, d: 0 }; if(mine > p.sc) o.w++; else if(mine < p.sc) o.l++; else o.d++; }); });
  var box = function(t, v, c){ return '<div style="flex:1;min-width:90px;background:' + c + ';border-radius:10px;padding:8px;text-align:center"><div style="font-size:12px;color:#475569">' + t + '</div><div style="font-size:22px;font-weight:900">' + v + '</div></div>'; };
  // 🎯 킬/데스: 킬 = 제일 먼저 맞힌 문제, 데스 = 틀리거나 못 고른 문제 · 연승
  var KDA = function(r){ var K = 0, D = 0; (r.qs || []).forEach(function(q){ var f = (q.w || []).filter(function(y){ return y.o; })[0]; if(q.o && (!q.w || (f && isMe(f.nm)))) K++; if(!q.o) D++; }); return { K: K, D: D }; };
  var KK = 0, DD = 0; vs.forEach(function(r){ var x = KDA(r); r._K = x.K; r._D = x.D; KK += x.K; DD += x.D; });
  var lose = vs.length - win, stk = 0, best = 0, cur = 0;
  vs.slice().reverse().forEach(function(r){ if(r.rank === 1){ cur++; if(cur > best) best = cur; } else cur = 0; });
  for(var z = 0; z < vs.length && vs[z].rank === 1; z++) stk++;
  hd += '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px">' + box("⚔️ 전적", win + "승 " + lose + "패", "#fee2e2") + box("🏆 승률", rate + "%", "#fef3c7") + box("🎯 킬 / 데스", KK + " / " + DD, "#e0e7ff") + box("K/D", DD ? (KK / DD).toFixed(2) : (KK ? "∞" : "0"), "#ede9fe") + box("🔥 연승", stk + "연승" + (best > stk ? '<div style="font-size:11px;font-weight:600">최고 ' + best + '연승</div>' : ''), "#ffedd5") + box("맞힌 비율", (n ? Math.round(ok / n * 100) : 0) + "%", "#dcfce7") + '</div>'
    + '<div class="mut" style="font-size:11.5px;margin:-4px 0 8px">🎯 킬 = 친구보다 <b>제일 먼저</b> 맞힌 문제 · 데스 = 틀리거나 못 고른 문제 · 승패는 2명 이상 같이 한 판만 (1등 = 승)</div>';
  var on = Object.keys(opp);
  if(on.length) hd += '<div style="font-size:13px;margin-bottom:8px">🤼 상대별: ' + on.map(function(nm){ var o = opp[nm], t = o.w + o.l + o.d; return '<span style="display:inline-block;background:#fff;border:1px solid #e2e8f0;border-radius:8px;padding:3px 8px;margin:2px"><b>' + esc(nm) + '</b>와 ' + o.w + '승 ' + o.l + '패' + (o.d ? ' ' + o.d + '무' : '') + ' <span style="color:#b45309;font-weight:800">(' + Math.round(o.w / t * 100) + '%)</span></span>'; }).join("") + '</div>';
  return hd + '<div class="mut" style="font-size:12.5px;margin-bottom:6px">총 ' + L.length + '판 · 줄을 누르면 문제마다 누가 뭘 몇 초에 골랐는지 보여요</div>'
    + '<table style="width:100%;border-collapse:collapse;font-size:13px"><tr style="background:#f1f5f9"><th style="' + S + '">언제</th><th style="' + S + '">대결</th><th style="' + S + '">등수</th><th style="' + S + '">점수</th><th style="' + S + '">맞힘</th><th style="' + S + '">킬/데스</th><th style="' + S + '">함께한 아이</th></tr>'
    + L.map(function(r, i){ var md = ["🥇", "🥈", "🥉"][r.rank - 1] || ""; return '<tr onclick="kdBtShow(' + i + ')" style="cursor:pointer"><td style="' + S + 'white-space:nowrap;color:#64748b">' + _kdTime(r.t) + '</td><td style="' + S + '">' + esc(r.title || "") + ' <span class="mut">' + (r.mode === "buzz" ? "🔔" : "⚡") + '</span></td><td style="' + S + 'text-align:center;font-weight:800">' + md + ' ' + r.rank + ' / ' + r.of + '</td><td style="' + S + 'text-align:center">' + (r.sc || 0) + '</td><td style="' + S + 'text-align:center">' + (r.ok || 0) + ' / ' + (r.n || 0) + '</td><td style="' + S + 'text-align:center">' + (r._K != null ? '🎯' + r._K + ' / 💀' + r._D : '<span class="mut">혼자</span>') + '</td><td style="' + S + '">' + esc((r.pl || []).map(function(p){ return p.nm + " " + p.sc; }).join(" · ")) + '</td></tr>'; }).join("") + '</table>';
}
function kdBtShow(i){
  var r = KD_BTROWS[i]; if(!r) return;
  openPopup('<h3>⚔️ ' + esc(r.title || "대결") + ' <span style="font-weight:400;font-size:13px;color:#64748b">' + _kdTime(r.t) + ' · ' + r.rank + '등 / ' + r.of + '명 · ' + (r.sc || 0) + '점</span> <button class="close-x" onclick="closePopup()">&times;</button></h3>'
    + '<div style="font-size:13px;margin-bottom:8px">🏆 ' + esc((r.pl || []).map(function(p, j){ return (j + 1) + "등 " + p.nm + " " + p.sc + "점"; }).join(" · ")) + '</div>'
    + '<div style="max-height:65vh;overflow:auto">' + (r.qs || []).map(function(q, j){ return '<div style="border:1px solid #e2e8f0;border-radius:10px;padding:8px 10px;margin-bottom:6px;background:' + (q.o ? "#fff" : "#fff7f7") + '"><b style="color:' + (q.o ? "#15803d" : "#b91c1c") + '">' + (q.o ? "⭕" : q.m ? "❌" : "⏰") + '</b> <span class="mut">' + (j + 1) + '번</span> <b>' + esc(q.q) + '</b><div style="margin-top:3px">정답 <b>' + esc(q.a) + '</b> · 고른 것 ' + (q.m ? '<b style="color:' + (q.o ? "#15803d" : "#b91c1c") + '">' + esc(q.m) + '</b>' : '<span class="mut">(못 골랐어요)</span>') + '</div>'
      + (q.w && q.w.length ? '<table style="width:100%;border-collapse:collapse;font-size:12.5px;margin-top:5px">' + q.w.map(function(x){ var first = x.o && q.w.filter(function(y){ return y.o; })[0] === x; return '<tr style="border-top:1px solid #f1f5f9"><td style="padding:3px 4px;width:30px">' + (x.o ? "⭕" : x.m ? "❌" : "⏰") + '</td><td style="padding:3px 4px;font-weight:800">' + esc(x.nm) + (first ? ' <span style="background:#fef3c7;border-radius:6px;padding:0 5px">🥇 제일 먼저</span>' : '') + '</td><td style="padding:3px 4px">' + (x.m ? esc(x.m) : '<span class="mut">안 고름</span>') + '</td><td style="padding:3px 4px;text-align:right;color:#475569;white-space:nowrap">' + (x.s !== "" && x.s != null ? x.s + "초" : "") + '</td></tr>'; }).join("") + '</table>' : '')
      + '</div>'; }).join("") + '</div>');
}

// 고른 데 걸린 초 — 새 앱은 s 를 같이 보냄, 예전 앱이면 고른 시각 − 문제 나온 시각
function _kdSec(a, R){ var v = a && a.s != null ? a.s : (a && a.t && R && R.qt ? Math.max(0, Math.round((a.t - R.qt) / 100) / 10) : null); return v != null ? " " + v + "초" : ""; }

// ───────── 📝 채점 기다리는 시험 — 아이는 다 쓰면 저장만, 부모님이 여기서 (PC·폰 다 됨) ⭕❌ ─────────
//   저장하면 /kids/{아이}/graded/{id} 로 보냄 → 아이 폰이 받아서 점수·경험치 넣음 (기록은 아이 폰이 주인이라)
var KG = null;
function _kdPendList(ids){
  var L = [];
  (ids || _kdKids()).forEach(function(k){ var P = (KD[k] && KD[k].pend) || {}; Object.keys(P).forEach(function(id){ if(P[id]) L.push({ k: k, id: id, p: P[id] }); }); });
  return L.sort(function(a, b){ return String(a.p.at || "").localeCompare(String(b.p.at || "")); });
}
function _kdPendCard(ids){
  var L = _kdPendList(ids); if(!L.length) return '';
  var wh = { hand: "✍️ 폰 손글씨", paper: "📄 종이" };
  return '<div class="card" style="margin-bottom:10px;border:3px solid #f59e0b;background:#fffbeb"><div style="font-size:17px;font-weight:900;margin-bottom:6px">📝 채점할 시험 <span style="background:#dc2626;color:#fff;border-radius:10px;padding:1px 8px;font-size:13px">' + L.length + '</span></div>'
    + L.map(function(o){ var p = o.p;
      return '<div onclick="kdGrade(\'' + o.k + '\',\'' + o.id + '\')" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:8px;border-bottom:1px solid #fde68a;cursor:pointer"><b style="font-size:15px">' + esc((KD[o.k] && KD[o.k].name) || "") + '</b><span style="font-size:14px">' + esc(p.lv || _kdKeyName(p.key)) + '</span><span style="font-size:12px;color:#64748b">' + esc(p.d || "") + ' · ' + (p.n || 0) + '문제 · ' + (wh[p.where] || "") + '</span><span style="margin-left:auto;background:#d97706;color:#fff;border-radius:8px;padding:4px 10px;font-size:13px;font-weight:800">채점하기 ▶</span></div>';
    }).join("") + '</div>';
}
// ✏️ 이미 채점한 시험 고치기 — 기록(rec)의 문제 번호 + 시험지 문장으로 같은 채점 화면
function kdRegrade(go){
  if(!KD_PP) return; var o = KD_PP.o, p = KD_PP.p, r = o.r, q = p.q || [];
  var res = Array.isArray(r.res) ? r.res : Object.keys(r.res || {}).map(function(j){ return r.res[j]; });
  var m0 = p.m || [], m0a = Array.isArray(m0) ? m0 : Object.keys(m0).map(function(j){ return m0[j]; });
  var P = { key: o.key, lv: _kdKeyName(o.key), d: r.d || p.d || "", n: q.length, where: p.where, diff: r.diff || "", sheet: r.sheet || "",
    qs: q.map(function(t, j){ var x = res[j] || []; return [x[0] != null ? x[0] : "", x[1] != null ? x[1] : j + 1, t]; }) };
  KG = { k: o.k, id: r.id, P: P, p: p, m: q.map(function(t, j){ return m0a[j] ? 1 : 0; }), re: true, old: r.score, red: {}, memo: {}, pen: false };
  openPopup('<h3>✏️ 채점 고치기 · ' + esc((KD[o.k] || {}).name || "") + ' · ' + esc(P.lv) + ' ' + (r.no || "") + '회 <span style="font-weight:400;font-size:13px;color:#64748b">' + esc(P.d) + ' · 지금 ' + (r.score || 0) + '점</span> <button class="close-x" onclick="closePopup()">&times;</button></h3><div id="kgLive" style="margin-bottom:6px">' + _kdLiveMini() + '</div><div id="kgBox"></div>', 560);
  _kgDraw();
  if(go != null && go >= 0) _kgGoTo(go);
}
// 채점 화면 목록에서 j번 문제로 내려가기 (그림이 다 뜬 뒤 위치 잡음)
function _kgGoTo(j){
  var sc = document.querySelector("#kgBox > div[style*='max-height']"); if(!sc) return;
  var ims = Array.prototype.slice.call(sc.querySelectorAll("img"));
  Promise.all(ims.map(function(im){ return im.complete ? 0 : new Promise(function(ok){ im.onload = im.onerror = ok; setTimeout(ok, 1500); }); })).then(function(){
    var s2 = document.querySelector("#kgBox > div[style*='max-height']"), el = s2 && s2.children[j]; if(!el) return;
    s2.scrollTop += el.getBoundingClientRect().top - s2.getBoundingClientRect().top - 4;
    el.style.boxShadow = "0 0 0 3px #f59e0b"; setTimeout(function(){ el.style.boxShadow = ""; }, 1500);
  });
}
function kdGrade(k, id){
  var P = ((KD[k] || {}).pend || {})[id]; if(!P) return;
  KG = { k: k, id: id, P: P, p: null, m: [], red: {}, memo: {}, pen: false };
  openPopup('<h3>📝 ' + esc((KD[k] || {}).name || "") + ' · ' + esc(P.lv || _kdKeyName(P.key)) + ' <span style="font-weight:400;font-size:13px;color:#64748b">' + esc(P.d || "") + '</span> <button class="close-x" onclick="closePopup()">&times;</button></h3><div id="kgLive" style="margin-bottom:6px">' + _kdLiveMini() + '</div><div id="kgBox" style="padding:20px;text-align:center;color:#64748b">📡 시험지 불러오는 중...</div>', 560);
  fbDb.ref("/kids/" + k + "/paper/" + id).once("value").then(function(s){ if(!KG || KG.id !== id) return; KG.p = s.val() || {}; _kgDraw(); })
    .catch(function(e){ var b = document.getElementById("kgBox"); if(b) b.innerHTML = "못 불러왔어요: " + esc(e.message); });
}
function _kgQs(){ var q = KG.P.qs || []; return (Array.isArray(q) ? q : Object.keys(q).map(function(i){ return q[i]; })).map(function(x){ return Array.isArray(x) ? x : [x[0], x[1], x[2]]; }); }
function _kgDraw(){
  var b = document.getElementById("kgBox"); if(!b || !KG) return;
  var Q = _kgQs(), img = KG.p.img || [], rimg = KG.p.rimg || [], memo = KG.p.memo || {}, n = Q.length, ok = KG.m.filter(function(v){ return v === 1; }).length, done = Q.every(function(q, j){ return KG.m[j] === 1 || KG.m[j] === 0; });
  b.style.cssText = "text-align:left";
  var h = '<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-bottom:8px;font-size:13px;color:#475569">' + (KG.P.where === "paper" ? "📄 종이에 쓴 시험 — 종이를 보면서 채점해요" : "✍️ 아이가 쓴 글씨와 정답을 비교해요") + '<button class="btn" style="margin-left:auto;background:#15803d;color:#fff;font-weight:800" onclick="kgAll()">⭕ 모두 맞음</button></div>'
    + (KG.pen ? '<div style="font-size:12px;color:#b91c1c;margin:-4px 0 6px">🖍 글씨 위에 손가락(마우스)으로 표시해요 · 아래에서 색·굵기 골라요 · <b>Shift</b> 누르고 그으면 곧은 줄 · <b>Ctrl+Z</b> 한 획 취소 · 화면 움직이려면 빨간펜을 꺼요</div>' : '');
  h += '<div style="max-height:58vh;overflow:auto">';
  Q.forEach(function(q, j){ var v = KG.m[j];
    h += '<div style="border:2px solid ' + (v === 1 ? "#86efac" : v === 0 ? "#fca5a5" : "#e2e8f0") + ';border-radius:10px;padding:8px;margin-bottom:8px;background:' + (v === 0 ? "#fff7f7" : "#fff") + '">'
      + '<div style="display:flex;gap:6px;align-items:center"><span style="color:#64748b;font-size:13px;white-space:nowrap">' + (j + 1) + '번</span><b style="flex:1;font-size:16px;word-break:keep-all">' + esc(q[2]) + '</b>'
      + '<button onclick="kgMark(' + j + ',1)" style="border:2px solid #15803d;background:' + (v === 1 ? "#15803d" : "#fff") + ';color:' + (v === 1 ? "#fff" : "#15803d") + ';border-radius:8px;font-size:17px;font-weight:900;padding:3px 10px;cursor:pointer">⭕</button>'
      + '<button onclick="kgMark(' + j + ',0)" style="border:2px solid #b91c1c;background:' + (v === 0 ? "#b91c1c" : "#fff") + ';color:' + (v === 0 ? "#fff" : "#b91c1c") + ';border-radius:8px;font-size:17px;font-weight:900;padding:3px 10px;cursor:pointer">❌</button></div>'
      + (KG.P.where === "hand" ? '<div style="margin-top:6px">' + ((rimg[j] || img[j]) ? '<div style="position:relative;width:100%;max-width:480px"><img src="' + (rimg[j] || img[j]) + '" alt="쓴 글씨" style="display:block;width:100%;' + (KG.ar && KG.ar[j] ? 'aspect-ratio:' + KG.ar[j] + ';' : '') + 'border:2px solid ' + (KG.pen ? "#dc2626" : "#fbbf24") + ';border-radius:8px;background:#fff"><canvas class="kgPad" data-j="' + j + '" style="position:absolute;inset:0;width:100%;height:100%;touch-action:' + (KG.pen ? "none" : "auto") + ';pointer-events:' + (KG.pen ? "auto" : "none") + '"></canvas></div>'
        + '<div class="kgPB" data-j="' + j + '">' + _kgPB(j) + '</div>' :'<span style="color:#94a3b8">(안 썼어요)</span>') + '</div>' : '')
      + '<input class="kgMemo" data-j="' + j + '" value="' + esc(KG.memo[j] != null ? KG.memo[j] : (memo[j] || "")) + '" placeholder="💬 메모 (예: 받침 틀림, 띄어쓰기)" oninput="KG.memo[this.dataset.j]=this.value" style="width:100%;margin-top:6px;padding:6px 8px;font-size:14px;border:1px solid #cbd5e1;border-radius:8px">'
      + '</div>'; });
  h += '</div>';
  // 🖍 펜 도구 — 목록 밖 아래(채점 저장 위)에 붙어 있어서 목록을 내려도 늘 보임
  if(KG.P.where === "hand"){
    var ci = KG.ci || 0, wi = KG.wi == null ? 1 : KG.wi, pc = KG_COLORS[ci][0];
    h += '<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-top:8px;padding:6px;border-radius:10px;background:' + (KG.pen ? "#fef2f2" : "#f8fafc") + ';border:1px solid ' + (KG.pen ? "#fca5a5" : "#e2e8f0") + '">'
      + '<button class="btn btn-s" style="background:' + (KG.pen ? pc : "#fff") + ';color:' + (KG.pen ? (ci === 4 ? "#111" : "#fff") : "#dc2626") + ';border:2px solid ' + (KG.pen ? pc : "#dc2626") + ';font-weight:800" onclick="kgPen()">🖍 펜 ' + (KG.pen ? "켜짐" : "꺼짐") + '</button>';
    if(KG.pen){
      h += KG_COLORS.map(function(c, i){ return '<button title="' + c[1] + '" data-i="' + i + '" onclick="kgColor(this.dataset.i)" style="width:28px;height:28px;border-radius:50%;cursor:pointer;background:' + c[0] + ';border:' + (i === ci ? "3px solid #0f172a;box-shadow:0 0 0 2px #fff inset" : "2px solid #cbd5e1") + '"></button>'; }).join('')
        + '<span style="width:1px;height:24px;background:#cbd5e1;margin:0 2px"></span>'
        + KG_WIDTHS.map(function(w, i){ return '<button title="' + w[1] + '" data-i="' + i + '" onclick="kgWidth(this.dataset.i)" style="width:34px;height:28px;border-radius:8px;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;background:' + (i === wi ? "#0f172a" : "#fff") + ';border:2px solid ' + (i === wi ? "#0f172a" : "#cbd5e1") + '"><i style="display:block;width:20px;height:' + Math.max(2, Math.round(w[0] * 3)) + 'px;border-radius:4px;background:' + (i === wi ? "#fff" : pc) + '"></i></button>'; }).join('')
        + '<span style="width:1px;height:24px;background:#cbd5e1;margin:0 2px"></span>'
        + '<button class="btn btn-s" style="background:' + (KG.line ? "#1d4ed8" : "#fff") + ';color:' + (KG.line ? "#fff" : "#1d4ed8") + ';border:2px solid #1d4ed8;font-weight:800" onclick="kgLine()">📏 직선</button>'
        + '<button class="btn btn-s" style="background:#334155;color:#fff;font-weight:800" onclick="kgPenUndo()">↩ 취소</button>'
        + '<button class="btn btn-s" style="background:#7f1d1d;color:#fff;font-weight:800" onclick="kgPenClearAll()">🗑 전부</button>';
    }
    h += '</div>';
  }
  h += '<div style="display:flex;gap:8px;align-items:center;margin-top:8px;flex-wrap:wrap"><b style="font-size:16px">' + (done ? Math.round(ok / n * 100) + '점 (' + ok + ' / ' + n + ')' : '⭕❌ ' + KG.m.filter(function(v){ return v === 0 || v === 1; }).length + ' / ' + n) + '</b>'
    + '<button class="btn" style="margin-left:auto;background:' + (done ? "#1d4ed8" : "#94a3b8") + ';color:#fff;font-weight:900" ' + (done ? '' : 'disabled ') + 'onclick="kgSave()">💾 채점 저장</button></div>';
  b.innerHTML = h;
  _kgPads();
}
// 🖍 빨간펜 — 획은 그림 크기 기준 0~1 좌표로 기억 (다시 그려도 그대로), 저장할 때 그림에 합쳐서 paper/{id}/rimg/{번호}
function kgPen(){ if(!KG) return; KG.pen = !KG.pen; _kgRedraw(); }
// 다시 그려도 화면이 위로 튀지 않게: 목록·팝업 스크롤 둘 다 기억했다가 되돌림 (그림 높이는 KG.ar 로 미리 잡아 둠)
function _kgRedraw(){
  var sc = document.querySelector("#kgBox > div[style*='max-height']"), y = sc ? sc.scrollTop : 0, pp = document.getElementById("popup"), py = pp ? pp.scrollTop : 0;
  _kgDraw();
  sc = document.querySelector("#kgBox > div[style*='max-height']"); if(sc) sc.scrollTop = y; if(pp) pp.scrollTop = py;
}
// 그림 아래 「한 획 취소 · 다 지우기」 — 획 그을 때는 이 칸만 바꿈 (목록 전체 다시 안 그림)
function _kgPB(j){ return (KG && (KG.red[j] || []).length) ? '<button class="btn btn-s" style="background:#64748b;color:#fff;margin-top:4px" data-j="' + j + '" onclick="kgPenUndo(+this.dataset.j)">↩ 한 획 취소</button> <button class="btn btn-s" style="background:#7f1d1d;color:#fff;margin-top:4px" data-j="' + j + '" onclick="kgPenClear(+this.dataset.j)">🗑 이 그림 다 지우기</button>' : ''; }
function _kgPBUp(j){ var d = document.querySelector('#kgBox .kgPB[data-j="' + j + '"]'); if(d) d.innerHTML = _kgPB(j); }
// 획만 바뀐 경우(취소·지우기): 그림 판만 다시 칠하고 버튼 칸만 바꿈
function _kgRepaint(){ Array.prototype.forEach.call(document.querySelectorAll("#kgBox canvas.kgPad"), function(cv){ if(cv._paint) cv._paint(); _kgPBUp(+cv.dataset.j); }); }
// 한 획 취소: j 주면 그 그림의 마지막 획, 없으면 마지막으로 그은 획 (Ctrl+Z)
function kgPenUndo(j){
  if(!KG) return; KG.hist = KG.hist || [];
  if(j == null){ while(KG.hist.length && !(KG.red[KG.hist[KG.hist.length - 1]] || []).length) KG.hist.pop(); if(!KG.hist.length) return; j = KG.hist.pop(); }
  else { var k = KG.hist.lastIndexOf(j); if(k >= 0) KG.hist.splice(k, 1); }
  if(!KG.red[j] || !KG.red[j].length) return; KG.red[j].pop(); _kgRepaint();
}
function kgPenClear(j){ if(!KG || !(KG.red[j] || []).length) return; if(!confirm((+j + 1) + "번 빨간펜을 다 지울까요?")) return; KG.red[j] = []; KG.hist = (KG.hist || []).filter(function(x){ return x !== j; }); _kgRepaint(); }
function kgPenClearAll(){ if(!KG) return; var n = Object.keys(KG.red).filter(function(j){ return (KG.red[j] || []).length; }).length; if(!n) return; if(!confirm("빨간펜을 전부 지울까요?")) return; KG.red = {}; KG.hist = []; _kgRepaint(); }
function kgLine(){ if(!KG) return; KG.line = !KG.line; _kgRedraw(); }
document.addEventListener("keydown", function(e){ if(typeof KG === "undefined" || !KG || !KG.pen || !document.getElementById("kgBox")) return; if((e.ctrlKey || e.metaKey) && (e.key === "z" || e.key === "Z") && !/INPUT|TEXTAREA/.test((e.target && e.target.tagName) || "")){ e.preventDefault(); kgPenUndo(); } });
// 펜 색·두께 — 획마다 sk.c(색)·sk.w(두께 배수)·sk.a(투명도, 형광펜) 붙여 둠
var KG_COLORS = [["#dc2626", "빨강"], ["#2563eb", "파랑"], ["#16a34a", "초록"], ["#111827", "검정"], ["#facc15", "형광", 0.4]];
var KG_WIDTHS = [[0.6, "가늘게"], [1, "보통"], [2, "굵게"], [3.5, "아주 굵게"]];
function kgColor(i){ if(!KG) return; KG.ci = +i; _kgRedraw(); }
function kgWidth(i){ if(!KG) return; KG.wi = +i; _kgRedraw(); }
function _kgStroke(g, sk, W, H, lw){ g.save(); g.globalAlpha = sk.a || 1; g.strokeStyle = sk.c || "#dc2626"; g.lineWidth = lw * (sk.w || 1);g.lineCap = "round"; g.lineJoin = "round"; g.beginPath(); sk.forEach(function(pt, i){ i ? g.lineTo(pt[0] * W, pt[1] * H) : g.moveTo(pt[0] * W, pt[1] * H); }); if(sk.length === 1) g.lineTo(sk[0][0] * W + 0.5, sk[0][1] * H); g.stroke(); g.restore(); }
function _kgPads(){
  Array.prototype.forEach.call(document.querySelectorAll("#kgBox canvas.kgPad"), function(cv){
    var j = +cv.dataset.j, dpr = window.devicePixelRatio || 1, cur = null, g = null;
    var fit = function(){ var W = cv.clientWidth, H = cv.clientHeight; if(!W || !H) return; cv.width = W * dpr; cv.height = H * dpr; g = cv.getContext("2d"); g.setTransform(dpr, 0, 0, dpr, 0, 0); (KG.red[j] || []).forEach(function(sk){ _kgStroke(g, sk, W, H, 3); }); };
    var paint = function(){ if(!g) return; g.clearRect(0, 0, cv.clientWidth, cv.clientHeight); (KG.red[j] || []).forEach(function(sk){ _kgStroke(g, sk, cv.clientWidth, cv.clientHeight, 3); }); };
    var im = cv.previousElementSibling, keepAr = function(){ if(im && im.naturalWidth){ KG.ar = KG.ar || {}; KG.ar[j] = im.naturalWidth + "/" + im.naturalHeight; } };
    if(im && !im.complete) im.onload = function(){ keepAr(); fit(); }; else keepAr();
    fit(); cv._paint = paint;
    var pos = function(e){ var r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
    cv.addEventListener("pointerdown", function(e){ if(!KG || !KG.pen) return; e.preventDefault(); if(!g) fit(); try { cv.setPointerCapture(e.pointerId); } catch(x){} cur = [pos(e)]; var C = KG_COLORS[KG.ci || 0], Wd = KG_WIDTHS[KG.wi == null ? 1 : KG.wi]; cur.c = C[0]; cur.a = C[2] || 1; cur.w = Wd[0] * (C[2] ? 3 : 1); (KG.red[j] = KG.red[j] || []).push(cur); (KG.hist = KG.hist || []).push(j); _kgStroke(g, cur, cv.clientWidth, cv.clientHeight, 3); });
    // 📏 Shift 누르고 긋거나 「직선」 켜면 → 처음 점에서 지금 점까지 곧은 줄
    cv.addEventListener("pointermove", function(e){ if(!cur) return; e.preventDefault(); var p = pos(e);
      if(e.shiftKey || KG.line){ cur.length = 1; cur.push(p); paint(); }
      else { cur.push(p); if(cur.a < 1) paint(); else { var sg = cur.slice(-2); sg.c = cur.c; sg.w = cur.w; _kgStroke(g, sg, cv.clientWidth, cv.clientHeight, 3); } } });
    ["pointerup", "pointercancel"].forEach(function(ev){ cv.addEventListener(ev, function(){ if(cur){ cur = null; _kgPBUp(j); } }); });
  });
}
// 저장용: 그림 + 빨간펜 합치기 → JPEG
function _kgMerge(src, strokes){
  return new Promise(function(ok){
    var im = new Image();
    im.onload = function(){ try { var W = im.naturalWidth, H = im.naturalHeight, c = document.createElement("canvas"); c.width = W; c.height = H; var g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, W, H); g.drawImage(im, 0, 0); strokes.forEach(function(sk){ _kgStroke(g, sk, W, H, Math.max(3, W / 140)); }); ok(c.toDataURL("image/jpeg", 0.7)); } catch(e){ ok(""); } };
    im.onerror = function(){ ok(""); }; im.src = src;
  });
}
function kgMark(j, v){ if(!KG) return; KG.m[j] = v; _kgRedraw(); }
function kgAll(){ if(!KG) return; _kgQs().forEach(function(q, j){ if(KG.m[j] !== 0) KG.m[j] = 1; }); _kgRedraw(); }
function kgSave(){
  if(!KG) return; var Q = _kgQs(), n = Q.length;
  if(!Q.every(function(q, j){ return KG.m[j] === 1 || KG.m[j] === 0; })) return toast("⭕❌ 를 다 눌러 주세요", true);
  var m = Q.map(function(q, j){ return KG.m[j]; }), ok = m.filter(function(v){ return v === 1; }).length, sc = Math.round(ok / n * 100), k = KG.k, id = KG.id;
  var up = {};
  up["graded/" + id] = JSON.parse(JSON.stringify(Object.assign({}, KG.P, { m: m, score: sc, ok: ok, gat: new Date().toISOString(), by: (typeof ME !== "undefined" && ME && ME.id) || "" })));
  if(KG.re){ up["graded/" + id].re = 1; var rr = (KD_PP && KD_PP.o && KD_PP.o.r) || null; if(rr){ rr.score = sc; rr.ok = ok; rr.n = n; } }
  var G = KG, img0 = (G.p && G.p.img) || [], rimg0 = (G.p && G.p.rimg) || [];
  Object.keys(G.memo || {}).forEach(function(j){ var t = String(G.memo[j] || "").trim().slice(0, 200); up["paper/" + id + "/memo/" + j] = t || null; });
  var memoAll = {}; Object.keys((G.p && G.p.memo) || {}).forEach(function(j){ if(G.p.memo[j]) memoAll[j] = G.p.memo[j]; }); Object.keys(G.memo || {}).forEach(function(j){ var t = String(G.memo[j] || "").trim(); if(t) memoAll[j] = t; else delete memoAll[j]; });
  if(Object.keys(memoAll).length) up["graded/" + id].memo = memoAll;
  var reds = Object.keys(G.red || {}).filter(function(j){ return (G.red[j] || []).length && (rimg0[j] || img0[j]); });
  up["pend/" + id] = null; up["paper/" + id + "/m"] = m; up["paper/" + id + "/score"] = sc; up["paper/" + id + "/pend"] = null;
  Promise.all(reds.map(function(j){ return _kgMerge(rimg0[j] || img0[j], G.red[j]).then(function(u){ if(u) up["paper/" + id + "/rimg/" + j] = u; }); })).then(function(){ return fbDb.ref("/kids/" + k).update(up); }).then(function(){
    if(KD[k] && KD[k].pend) delete KD[k].pend[id];
    closePopup(); toast("💾 채점 " + (KG && KG.re ? "고침" : "저장") + " — " + sc + "점 · 아이가 받아쓰기를 열면 점수·경험치가 바뀌어요"); KG = null; draw();
  }).catch(function(e){ toast("저장 실패: " + e.message, true); });
}
