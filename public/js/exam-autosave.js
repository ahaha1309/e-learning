/**
 * Tự lưu đáp án bài thi.
 * - Lưu ngay vào localStorage của trình duyệt (hoạt động cả khi mất mạng).
 * - Gửi bản nháp lên máy chủ sau mỗi thay đổi (trễ 2 giây) và định kỳ 15 giây.
 * - Khi có mạng trở lại, gửi ngay bản nháp mới nhất.
 * - Khi tải lại trang, khôi phục đáp án từ bản mới hơn giữa máy chủ và localStorage.
 * Script chạy trước khi CodeMirror khởi tạo nên giá trị textarea được giữ nguyên.
 */
(function () {
  var form = document.getElementById('exam-form');
  var cfgEl = document.getElementById('exam-autosave-config');
  if (!form || !cfgEl) return;
  var cfg = JSON.parse(cfgEl.textContent || '{}');
  var storageKey = 'exam-draft-' + cfg.submissionId;

  // ── Badge trạng thái ───────────────────────────────────────────────
  var badge = document.createElement('div');
  badge.setAttribute('role', 'status');
  badge.setAttribute('aria-live', 'polite');
  badge.style.cssText = 'position:fixed;left:16px;bottom:64px;z-index:400;padding:6px 12px;border-radius:999px;' +
    'font-size:12px;font-weight:600;background:hsl(var(--muted));color:hsl(var(--muted-foreground));' +
    'border:1px solid hsl(var(--border));pointer-events:none;';
  document.body.appendChild(badge);
  function setStatus(text, warn) {
    badge.textContent = text;
    badge.style.color = warn ? 'hsl(var(--destructive))' : 'hsl(var(--muted-foreground))';
  }
  function hhmmss(d) { return d.toLocaleTimeString('vi-VN', { hour12: false }); }

  // ── Đọc / ghi đáp án trên form ─────────────────────────────────────
  function collect() {
    if (window.codeEditors) window.codeEditors.forEach(function (cm) { cm.save(); });
    var data = {};
    Array.prototype.forEach.call(form.elements, function (el) {
      if (!el.name || el.name.indexOf('q_') !== 0) return;
      if (el.type === 'radio') { if (el.checked) data[el.name] = el.value; }
      else if (el.type === 'checkbox') {
        if (!data[el.name]) data[el.name] = [];
        if (el.checked) data[el.name].push(el.value);
      } else if (el.tagName === 'TEXTAREA' || el.type === 'text') { data[el.name] = el.value; }
    });
    return data;
  }
  function apply(data) {
    if (!data) return;
    Array.prototype.forEach.call(form.elements, function (el) {
      if (!el.name || !(el.name in data)) return;
      var v = data[el.name];
      if (el.type === 'radio') el.checked = (v === el.value);
      else if (el.type === 'checkbox') el.checked = Array.isArray(v) && v.indexOf(el.value) !== -1;
      else if (el.tagName === 'TEXTAREA' || el.type === 'text') el.value = typeof v === 'string' ? v : '';
    });
  }
  function readLocal() {
    try { return JSON.parse(window.localStorage.getItem(storageKey) || 'null'); } catch (e) { return null; }
  }
  function writeLocal(data) {
    try { window.localStorage.setItem(storageKey, JSON.stringify({ savedAt: Date.now(), answers: data })); } catch (e) { /* bộ nhớ không khả dụng */ }
  }

  // ── Khôi phục khi tải trang ───────────────────────────────────────
  (function restore() {
    var serverData = null, serverAt = 0;
    var draftEl = document.getElementById('exam-draft');
    if (draftEl) {
      try { serverData = JSON.parse(draftEl.textContent || '{}'); } catch (e) { serverData = null; }
      serverAt = draftEl.dataset.savedAt ? new Date(draftEl.dataset.savedAt).getTime() : 0;
    }
    var local = readLocal();
    var chosen = serverData;
    if (local && local.answers && local.savedAt > serverAt) chosen = local.answers;
    if (chosen && Object.keys(chosen).length) {
      apply(chosen);
      setStatus('Đã khôi phục bài làm đã lưu', false);
    }
  })();

  // ── Gửi lên máy chủ ───────────────────────────────────────────────
  var lastSent = JSON.stringify(collect());
  var sending = false, timer = null;
  function save(force) {
    var data = collect();
    var json = JSON.stringify(data);
    writeLocal(data);
    if (!navigator.onLine) { setStatus('Mất kết nối – đáp án đang được lưu tạm trên máy', true); return; }
    if (sending || (!force && json === lastSent)) return;
    sending = true;
    fetch(cfg.url, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'CSRF-Token': cfg.csrfToken },
      body: JSON.stringify({ submissionId: cfg.submissionId, answers: data }),
    }).then(function (r) { return r.json().then(function (b) { return { ok: r.ok, body: b }; }); })
      .then(function (res) {
        if (res.ok && res.body.ok) { lastSent = json; setStatus('Đã lưu lúc ' + hhmmss(new Date()), false); }
        else setStatus('Chưa lưu được lên máy chủ – đáp án vẫn được giữ trên máy', true);
      })
      .catch(function () { setStatus('Mất kết nối – đáp án đang được lưu tạm trên máy', true); })
      .then(function () { sending = false; });
  }
  function schedule() { clearTimeout(timer); timer = setTimeout(save, 2000); }
  form.addEventListener('change', schedule);
  form.addEventListener('input', schedule);
  setInterval(save, 15000);
  window.addEventListener('online', function () { save(true); });
  window.addEventListener('offline', function () { setStatus('Mất kết nối – đáp án đang được lưu tạm trên máy', true); });

  // Nộp bài khi đang mất mạng: giữ bài làm, tự nộp lại ngay khi có mạng trở lại.
  // Áp dụng cho cả nộp thủ công (sự kiện submit) và tự nộp do hết giờ / vượt số lần vi phạm (form.submit()).
  var nativeSubmit = HTMLFormElement.prototype.submit;
  var pendingSubmit = false;
  function waitForNetwork() {
    pendingSubmit = true;
    setStatus('Mất kết nối – bài làm đã được lưu, hệ thống sẽ tự nộp khi có mạng', true);
  }
  form.submit = function () {
    writeLocal(collect());
    if (!navigator.onLine) { waitForNetwork(); return; }
    nativeSubmit.call(form);
  };
  form.addEventListener('submit', function (e) {
    writeLocal(collect());
    if (!navigator.onLine) { e.preventDefault(); waitForNetwork(); }
  });
  window.addEventListener('online', function () {
    if (pendingSubmit) { pendingSubmit = false; nativeSubmit.call(form); }
  });
})();
