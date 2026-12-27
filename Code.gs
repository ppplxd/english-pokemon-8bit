/**
 * 영어 포켓몬 · 8비트 DMG — 학습·보상 기록 백엔드 (Google Apps Script)
 * ------------------------------------------------------------------
 * '영어 포켓몬 8비트 · 학습·보상 기록' 스프레드시트에 바인딩해서 쓴다.
 *
 * 배포 순서
 *  1) 스프레드시트 → 확장 프로그램 → Apps Script
 *  2) 기본 Code.gs 내용을 지우고 이 파일 전체를 붙여넣고 저장
 *  3) (선택) 함수 목록에서 setup 을 한 번 실행 → 탭/헤더가 없으면 만들어 줌 (여러 번 실행해도 안전)
 *  4) 배포 → 새 배포 → 유형: 웹 앱 / 실행: 나 / 액세스 권한: 모든 사용자 → 배포
 *  5) 나오는 '웹 앱 URL'(https://script.google.com/macros/s/…/exec)을 복사
 *  6) 미니앱의 이모부관리 탭 → '웹 앱 URL' 칸에 붙여넣기 → 웹 앱 연결
 *     (또는 주소 끝에 ?api=<웹 앱 URL> 을 붙여 한 번 열면 localStorage 에 저장됨)
 *
 * 지원 API
 *  GET  ?action=ping                       서비스 상태
 *  GET  ?action=load                       상태(상태 탭) + 보상요청 + 추가문제 읽기 (JSONP callback= 지원)
 *  GET  ?action=getLogs&limit=200          학습기록 최근 N행
 *  GET  ?action=getState                   상태 탭만 읽기
 *  POST {action:'setState', items:[{key, value, ts}]}     상태 탭 key/value upsert (ts 최신 값 보호)
 *  POST {action:'addLog', date, time, kind, content, result, coin, level}
 *  POST {action:'addRequest', id, at, name, price, status, memo}
 *  POST {action:'updateRequest', id, status, memo?}
 *  POST {action:'addQuestion', d, cat, q, sub, ans, opts:[…], hint}
 *
 * 클라이언트는 POST 를 Content-Type: text/plain 으로 보내 CORS 프리플라이트를 피한다.
 * GET 은 JSONP(callback=함수명)로 응답하므로 어느 주소의 페이지에서도 읽을 수 있다.
 * 주의: 웹 앱 액세스가 '모든 사용자'이므로 URL을 아는 사람은 이 시트에 기록을 쓸 수 있다.
 *       웹 앱 URL은 가족끼리만 공유한다.
 */

var SHEET = { STATE: '상태', LOG: '학습기록', REQ: '보상요청', Q: '추가문제' };
var HEADERS = {
  '상태': ['key', 'value', 'updated_at'],
  '학습기록': ['날짜', '시각', '구분', '내용', '결과', '코인변동', '레벨'],
  '보상요청': ['요청ID', '시각', '보상명', '가격', '상태', '메모'],
  '추가문제': ['d', 'cat', 'q', 'sub', 'ans', 'opt1', 'opt2', 'opt3', 'opt4', 'hint']
};
var TZ = 'Asia/Seoul';
var MAX_CELL = 48000;   // 시트 셀 글자 수 한도(50,000자) 보호
var MAX_LOGS = 2000;    // getLogs 최대 조회 수
var STATUS_TO_KO = { wait: '대기', ok: '승인', hold: '보류' };
var KO_TO_STATUS = { '대기': 'wait', '승인': 'ok', '보류': 'hold' };

/** 탭/헤더를 보장한다. 처음 한 번(또는 탭이 지워졌을 때) 실행 - 여러 번 실행해도 안전. */
function setup() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(HEADERS).forEach(function (name) {
    var sh = ss.getSheetByName(name);
    if (!sh) sh = ss.insertSheet(name);
    var header = HEADERS[name];
    var cur = sh.getRange(1, 1, 1, header.length).getValues()[0];
    var ok = cur.every(function (v, i) { return String(v) === header[i]; });
    if (!ok) sh.getRange(1, 1, 1, header.length).setValues([header]);
    try { sh.setFrozenRows(1); } catch (_) {}
  });
  return 'ok';
}

// ---------- HTTP handlers ----------

function doGet(e) {
  var p = (e && e.parameter) || {};
  var action = String(p.action || 'ping');
  var callback = p.callback ? String(p.callback).replace(/[^A-Za-z0-9_.$]/g, '') : '';
  var out;
  try {
    if (action === 'ping') out = { ok: true, service: 'pk8-sync', time: tsToKst_(Date.now()) };
    else if (action === 'load') out = loadAll_();
    else if (action === 'getLogs') out = getLogs_(parseInt(p.limit, 10) || 200);
    else if (action === 'getState') out = { ok: true, state: readState_(), serverTime: Date.now() };
    else out = { ok: false, error: 'unknown_action', action: action };
  } catch (err) {
    out = { ok: false, error: String((err && err.message) || err) };
  }
  if (callback) {
    return ContentService.createTextOutput(callback + '(' + JSON.stringify(out) + ')')
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  var body = parseBody_(e);
  var action = String(body.action || '');
  var out;
  try {
    out = withLock_(function () {
      if (action === 'ping') return { ok: true, service: 'pk8-sync', time: tsToKst_(Date.now()) };
      if (action === 'setState') return setState_(body);
      if (action === 'addLog') return addLog_(body);
      if (action === 'addRequest') return addRequest_(body);
      if (action === 'updateRequest') return updateRequest_(body);
      if (action === 'addQuestion') return addQuestion_(body);
      return { ok: false, error: 'unknown_action', action: action };
    });
  } catch (err) {
    out = { ok: false, error: String((err && err.message) || err) };
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

// ---------- actions ----------

function loadAll_() {
  var requests = dataRows_(getSheet_(SHEET.REQ), 6).map(function (r) {
    var statusKo = String(r[4] || '').trim();
    return {
      id: String(r[0] || '').trim(), at: String(r[1] || ''), name: String(r[2] || ''),
      price: num_(r[3]), status: KO_TO_STATUS[statusKo] || 'wait', statusKo: statusKo, memo: String(r[5] || '')
    };
  }).filter(function (x) { return x.id; });

  var questions = dataRows_(getSheet_(SHEET.Q), 10).map(function (r) {
    return {
      d: num_(r[0]) || 1, cat: String(r[1] || '추가'), q: String(r[2] || ''), sub: String(r[3] || ''),
      ans: String(r[4] || ''),
      opts: [r[5], r[6], r[7], r[8]].map(function (x) { return x === null || x === undefined ? '' : String(x); })
        .filter(function (x) { return x !== ''; }),
      hint: String(r[9] || '')
    };
  }).filter(function (x) { return x.q && x.ans; });

  return { ok: true, state: readState_(), requests: requests, questions: questions, serverTime: Date.now() };
}

function readState_() {
  var state = {};
  dataRows_(getSheet_(SHEET.STATE), 3).forEach(function (r) {
    var key = String(r[0] || '').trim();
    if (!key) return;
    var raw = (r[1] === null || r[1] === undefined) ? '' : String(r[1]);
    var value = raw;
    if (raw !== '') { try { value = JSON.parse(raw); } catch (_) {} }
    var ts = parseTs_(r[2]);
    state[key] = { value: value, ts: ts, updated_at: ts ? tsToKst_(ts) : '' };
  });
  return state;
}

function getLogs_(limit) {
  limit = Math.max(1, Math.min(MAX_LOGS, limit || 200));
  var rows = dataRows_(getSheet_(SHEET.LOG), 7);
  var logs = rows.slice(-limit).map(function (r) {
    return {
      date: String(r[0] || ''), time: String(r[1] || ''), kind: String(r[2] || ''),
      content: String(r[3] || ''), result: String(r[4] || ''), coin: num_(r[5]), level: num_(r[6])
    };
  });
  return { ok: true, logs: logs, total: rows.length };
}

function setState_(b) {
  var items = Array.isArray(b.items) ? b.items : [{ key: b.key, value: b.value, ts: b.ts }];
  var sh = getSheet_(SHEET.STATE);
  var index = {};
  dataRows_(sh, 3).forEach(function (r, i) {
    var k = String(r[0] || '').trim();
    if (k) index[k] = i + 2;
  });
  var updated = 0, skipped = [];
  items.forEach(function (it) {
    if (!it) return;
    var key = String(it.key || '').trim();
    if (!key) return;
    var value = (typeof it.value === 'string') ? it.value : JSON.stringify(it.value);
    if (value.length > MAX_CELL) { skipped.push({ key: key, reason: 'too_large', length: value.length }); return; }
    var ts = Number(it.ts) || Date.now();
    var tsStr = tsToKst_(ts);
    var rowIdx = index[key];
    if (rowIdx) {
      var curTs = parseTs_(sh.getRange(rowIdx, 3).getValue());
      if (curTs > ts) { skipped.push({ key: key, reason: 'stale', ts: curTs }); return; } // 더 최신 값 보호
      sh.getRange(rowIdx, 1, 1, 3).setValues([[key, value, tsStr]]);
    } else {
      sh.appendRow([key, value, tsStr]);
      index[key] = sh.getLastRow();
    }
    updated++;
  });
  return { ok: true, updated: updated, skipped: skipped };
}

function addLog_(b) {
  var sh = getSheet_(SHEET.LOG);
  var now = new Date();
  var row = [
    String(b.date || Utilities.formatDate(now, TZ, 'yyyy-MM-dd')),
    String(b.time || Utilities.formatDate(now, TZ, 'HH:mm:ss')),
    String(b.kind || ''),
    String(b.content || '').slice(0, 900),
    String(b.result || ''),
    b.coin === undefined || b.coin === null || b.coin === '' ? '' : num_(b.coin),
    b.level === undefined || b.level === null || b.level === '' ? '' : num_(b.level)
  ];
  // 응답 유실 후 재전송 등으로 인한 중복 행 방지: 최근 15행과 같은 내용이면 건너뜀
  var last = sh.getLastRow();
  if (last >= 2) {
    var start = Math.max(2, last - 14);
    var sig = row.slice(0, 5).join('\u0001');
    var recent = sh.getRange(start, 1, last - start + 1, 7).getValues();
    var dup = recent.some(function (r) { return r.slice(0, 5).map(String).join('\u0001') === sig; });
    if (dup) return { ok: true, deduped: true };
  }
  sh.appendRow(row);
  return { ok: true };
}

function addRequest_(b) {
  var sh = getSheet_(SHEET.REQ);
  var id = String(b.id || Date.now());
  var rowIdx = findReqRow_(sh, id);
  var statusKo = STATUS_TO_KO[b.status] || (b.status === '승인' || b.status === '보류' || b.status === '대기' ? b.status : '대기');
  var row = [
    id, String(b.at || Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm')),
    String(b.name || ''), num_(b.price), statusKo, String(b.memo || '')
  ];
  if (rowIdx) sh.getRange(rowIdx, 1, 1, 6).setValues([row]);
  else sh.appendRow(row);
  return { ok: true, id: id };
}

function updateRequest_(b) {
  var sh = getSheet_(SHEET.REQ);
  var id = String(b.id || '');
  var rowIdx = findReqRow_(sh, id);
  if (!rowIdx) return { ok: false, error: 'not_found', id: id };
  var statusKo = STATUS_TO_KO[b.status] || (b.status === '승인' || b.status === '보류' || b.status === '대기' ? b.status : '');
  if (statusKo) sh.getRange(rowIdx, 5).setValue(statusKo);
  if (b.memo !== undefined && b.memo !== null) sh.getRange(rowIdx, 6).setValue(String(b.memo));
  return { ok: true, id: id, status: statusKo || '' };
}

function addQuestion_(b) {
  var sh = getSheet_(SHEET.Q);
  var opts = Array.isArray(b.opts) ? b.opts.slice(0, 4).map(String) : [];
  while (opts.length < 4) opts.push('');
  var row = [
    num_(b.d) || 1, String(b.cat || '추가'), String(b.q || ''), String(b.sub || ''), String(b.ans || ''),
    opts[0], opts[1], opts[2], opts[3], String(b.hint || '')
  ];
  if (!row[2] || !row[4]) return { ok: false, error: 'missing_q_or_ans' };
  var last = sh.getLastRow();
  if (last >= 2) {
    var rows = sh.getRange(2, 1, last - 1, 10).getValues();
    var dup = rows.some(function (r) { return String(r[2]) === row[2] && String(r[4]) === row[4]; });
    if (dup) return { ok: true, deduped: true };
  }
  sh.appendRow(row);
  return { ok: true };
}

// ---------- helpers ----------

function findReqRow_(sh, id) {
  var last = sh.getLastRow();
  if (last < 2) return 0;
  var ids = sh.getRange(2, 1, last - 1, 1).getValues();
  for (var i = 0; i < ids.length; i++) {
    if (String(ids[i][0]).trim() === id) return i + 2;
  }
  return 0;
}

function parseBody_(e) {
  var raw = '';
  if (e && e.postData && e.postData.contents) raw = e.postData.contents;
  else if (e && e.parameter && e.parameter.payload) raw = e.parameter.payload;
  if (!raw) return {};
  try { return JSON.parse(raw); } catch (_) { return {}; }
}

function withLock_(fn) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { return fn(); } finally { try { lock.releaseLock(); } catch (_) {} }
}

function tsToKst_(ts) {
  return Utilities.formatDate(new Date(Number(ts) || Date.now()), TZ, "yyyy-MM-dd'T'HH:mm:ssXXX");
}

function parseTs_(v) {
  if (v === null || v === undefined || v === '') return 0;
  if (typeof v === 'number') return v;
  if (Object.prototype.toString.call(v) === '[object Date]') return v.getTime();
  var s = String(v).trim();
  if (/^\d+$/.test(s)) return Number(s);
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(s)) s = s.replace(' ', 'T') + '+09:00';
  var t = Date.parse(s);
  return isNaN(t) ? 0 : t;
}

function num_(v) { var n = Number(v); return isNaN(n) ? 0 : n; }

function getSheet_(name) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    var h = HEADERS[name];
    sh.getRange(1, 1, 1, h.length).setValues([h]);
    try { sh.setFrozenRows(1); } catch (_) {}
  }
  return sh;
}

function dataRows_(sh, cols) {
  var last = sh.getLastRow();
  if (last < 2) return [];
  return sh.getRange(2, 1, last - 1, cols).getValues();
}
