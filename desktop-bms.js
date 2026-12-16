/* Battery Service Log: desktop website layout + BMS log-file import.
   Load it with ONE line in index.html, just before </body>:   <script src="desktop-bms.js"></script>
   - Everything here is limited to desktop browsers (width 1024px+, mouse). Phones and the Android app are not touched.
   - The BMS import reads a saved log file you attach; no port connection is used. */
(function () {
  'use strict';
  var DESK = '(min-width:1024px) and (hover:hover) and (pointer:fine)';
  /* decimals kept when a reading is copied into a box (change here if the team wants more or fewer) */
  var DEC_V = 3, DEC_SOC = 2;
  var ZERO_KEYS = ['pack_voltage', 'max_string_voltage', 'max_string_no', 'min_string_voltage', 'min_string_no', 'max_temp', 'min_temp', 'diff_voltage', 'fuel_gauge', 'soc', 'capacity_ah'];
  var MANUAL_KEYS = ['max_temp', 'min_temp', 'capacity_ah', 'ip67_psi', 'status'];

  var CSS = `
@media ${DESK}{
:root{--side:232px;--pad:clamp(28px,4vw,64px);--r:18px}
body{font-size:16px}
#app{max-width:none;margin:0 0 0 var(--side);padding:0 var(--pad) 120px}
#app:not(:has(.nav)){margin:0 auto;max-width:880px}
#app>*{max-width:1080px}
.nb{margin:0;padding-left:0;padding-right:0}
.lt{padding:0 0 14px}.lt h1{font-size:32px}
#app>.nav{left:0;top:0;bottom:0;right:auto;width:var(--side);max-width:none;margin:0;flex-direction:column;justify-content:flex-start;align-items:stretch;gap:4px;padding:26px 14px;border-radius:0;border:0;border-right:1px solid var(--sep);box-shadow:none;background:var(--bar)}
#app>.nav::before{content:"Raptee.HV";display:block;font-size:22px;font-weight:700;padding:0 14px;margin-bottom:22px}
.nav a,.nav button{flex:none;flex-direction:row;justify-content:flex-start;gap:12px;font-size:15px;font-weight:500;min-height:44px;padding:0 14px;border-radius:12px;cursor:pointer}
.nav svg{width:22px;height:22px}
.nav a:hover,.nav button:hover{background:var(--fill)}
.nav .on{background:color-mix(in srgb,var(--tint) 13%,transparent)}
.stats{gap:16px;margin:8px 0 22px}
.stat{padding:18px 22px;border-radius:var(--r);box-shadow:0 1px 3px rgba(0,0,0,.08)}
.stat b{font-size:34px}
input[type=search],.tabs{max-width:440px}
.fchips{margin:0 0 16px;padding:4px 0 8px;flex-wrap:wrap;overflow:visible}
#list{display:grid;grid-template-columns:repeat(auto-fill,minmax(400px,1fr));gap:14px;background:transparent;box-shadow:none;border-radius:0;overflow:visible}
#list .card{border-radius:var(--r);box-shadow:0 1px 3px rgba(0,0,0,.08);transition:transform .18s,box-shadow .18s;cursor:pointer}
#list .card::after{display:none}
#list .card:hover{transform:translateY(-2px);box-shadow:0 8px 22px rgba(0,0,0,.13)}
#list .card:active{background:var(--surface)}
#list .card .cl{padding:16px 40px 16px 20px}
#list .blank{grid-column:1/-1}
.steps{max-width:680px;margin-bottom:26px}
.n{width:40px;height:40px}
.steps a,.fchips button,.tabs button,summary{cursor:pointer}
.gc{display:grid;grid-template-columns:1fr 1fr;gap:1px;background:var(--sep)}
.gc>label{background:var(--surface);min-height:54px}
.gc>label::after{display:none}
.gc>label:hover{background:color-mix(in srgb,var(--tint) 5%,var(--surface))}
.gc>label:focus-within{background:color-mix(in srgb,var(--tint) 9%,var(--surface))}
.gc>label.stack,.gc>label:last-child:nth-child(odd),.gc>:not(label){grid-column:1/-1}
.gc>:not(label){background:var(--surface)}
.sh{margin:28px 4px 10px}
details{max-width:640px}
#app>.bar{left:var(--side);right:0;max-width:600px;margin:0 auto;bottom:22px}
.b{cursor:pointer}.b:hover{filter:brightness(1.05)}
:focus-visible{outline:2px solid var(--tint);outline-offset:2px}
.sheet-bg,.al-bg{padding-left:var(--side)}
.sheet-bg{align-items:center}
.sheet{max-width:620px;margin-bottom:0;border-radius:26px}.sheet::before{display:none}
#toast{left:calc(var(--side) + 16px)}
}
#bms{margin:0 0 4px}
#bms .bhead{display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:14px 18px}
#bms .dot{width:10px;height:10px;border-radius:50%;background:var(--ter);flex:none}
#bms .dot.on{background:var(--green)}
#bms .bq{display:flex;align-items:center;gap:8px;font-size:14px;color:var(--sec)}
#bms select{font:inherit;font-size:14px;color:var(--label);background:var(--fill);border:0;border-radius:10px;padding:6px 10px}
#bms .btns{display:flex;gap:10px;flex-wrap:wrap;padding:0 18px 14px}
#bms .btns .b{flex:none;min-height:42px;font-size:15px;padding:0 18px}
#bms .btns .b:disabled{opacity:.4;cursor:default}
#bms .msg{padding:0 18px 16px;font-size:14px;color:var(--sec);white-space:pre-line}
#bms .msg.bad{color:var(--red)}
#bms .tip{padding:0 18px 14px;font-size:13px;color:var(--sec)}
label.bms-need{box-shadow:inset 4px 0 0 var(--orange)}
label.bms-ok{box-shadow:inset 4px 0 0 var(--green)}
`;

  var st = { msg: '', bad: false };
  var $ = function (s) { return document.querySelector(s); };
  var enabled = function () { return window.matchMedia(DESK).matches; };
  var num = function (x, d) { var n = parseFloat(x); return isNaN(n) ? '' : String(+n.toFixed(d)); };
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };

  /* ---- reading the log text (the last complete reading in the file wins) ---- */
  var RE1 = /Total Voltage of the Pack\s*--\s*([-\d.]+)[\s\S]*?Min volt\s*-\s*([-\d.]+)\s+Min Cellno\s*-\s*(\d+)\s+Max volt\s*-\s*([-\d.]+)\s+Max Cellno\s*-\s*(\d+)\s+Max Temp\s*-\s*([-\d.]+)\s+Max tempno\s*-\s*(\d+)\s+Min Temp\s*-\s*([-\d.]+)\s+Min Tempno\s*-\s*(\d+)\s+Difference between min and max\s*-\s*([-\d.]+)\s*V/g;
  var RE2 = /Fuel Gauge Pack Voltage\s*--\s*([-\d.]+)[\s\S]*?SOC percentage\s*-\s*([-\d.]+)(?=\s|$)/g;
  function last(re, text) { var m, r = null; re.lastIndex = 0; while ((m = re.exec(text))) r = m; return r; }
  function decode(buf) {
    var u = new Uint8Array(buf);
    if (u[0] === 0xFF && u[1] === 0xFE) return new TextDecoder('utf-16le').decode(u);
    if (u[0] === 0xFE && u[1] === 0xFF) return new TextDecoder('utf-16be').decode(u);
    return new TextDecoder('utf-8').decode(u);
  }
  function readFile(f) {
    return new Promise(function (res, rej) {
      var r = new FileReader();
      r.onload = function () { res(decode(r.result)); };
      r.onerror = function () { rej(new Error('The file could not be read.')); };
      r.readAsArrayBuffer(f);
    });
  }

  /* ---- filling the Inward / Outward boxes ---- */
  function box(k) { var el = $('#f [data-k="' + k + '"]'); return el && !el.disabled ? el : null; }
  function put(k, v, manual) {
    var el = box(k); if (!el) return;
    el.value = manual ? '' : v;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    var lb = el.closest('label');
    if (lb) { lb.classList.remove('bms-ok', 'bms-need'); lb.classList.add(manual ? 'bms-need' : 'bms-ok'); }
  }
  function labelOf(k) { var el = box(k), l = el && el.closest('label'), s = l && l.querySelector('.lb'); return s ? s.textContent : k; }
  function pending() {
    var names = [];
    MANUAL_KEYS.forEach(function (k) {
      var el = box(k); if (!el || String(el.value).trim() !== '') return;
      var lb = el.closest('label'); if (lb) lb.classList.add('bms-need');
      if (names.indexOf(labelOf(k)) < 0) names.push(labelOf(k));
    });
    return names;
  }
  function fill1(m) {
    put('pack_voltage', num(m[1], DEC_V));
    put('min_string_voltage', num(m[2], DEC_V)); put('min_string_no', num(m[3], 0));
    put('max_string_voltage', num(m[4], DEC_V)); put('max_string_no', num(m[5], 0));
    var hot = parseFloat(m[6]) <= -270, cold = parseFloat(m[8]) <= -270;
    put('max_temp', hot ? '' : num(m[6], 2), hot);
    put('min_temp', cold ? '' : num(m[8], 2), cold);
    put('diff_voltage', num(m[10], DEC_V));
    return 'Cell log: pack ' + num(m[1], DEC_V) + ' V, min ' + num(m[2], DEC_V) + ' V (cell ' + m[3] + '), max ' + num(m[4], DEC_V) + ' V (cell ' + m[5] + '), difference ' + num(m[10], DEC_V) + ' V.' +
      (hot || cold ? '\nTemperature reads -273.149 (no sensor), so it is left empty for you to type.' : '');
  }
  function fill2(m) {
    put('fuel_gauge', num(m[1], DEC_V)); put('soc', num(m[2], DEC_SOC));
    return 'Idle state: fuel gauge ' + num(m[1], DEC_V) + ' V, SOC ' + num(m[2], DEC_SOC) + ' %.';
  }
  async function loadFiles(files) {
    var m1 = null, m2 = null, names = [];
    for (var i = 0; i < files.length; i++) {
      var t = await readFile(files[i]), a = last(RE1, t), b = last(RE2, t);
      names.push(files[i].name); if (a) m1 = a; if (b) m2 = b;
    }
    if (!box('pack_voltage')) return;
    if (!m1 && !m2) return say('No BMS readings found in ' + names.join(', ') + '.\nThe file should hold the cell log (Min volt, Max volt, Difference) or the idle-state lines (Fuel Gauge Pack Voltage, SOC percentage).', true);
    var out = ['Read ' + names.join(', ') + '.'];
    if (m1) out.push(fill1(m1)); else out.push('No cell log in this file, so the voltage and temperature boxes are unchanged.');
    if (m2) out.push(fill2(m2)); else out.push('No idle-state values (fuel gauge, SOC) in this file. Attach that file too if you have it.');
    var left = pending(); out.push('Still to enter by hand: ' + (left.join(', ') || 'nothing') + '.');
    say(out.join('\n'));
  }
  function zeroFill() {
    if (!box('pack_voltage')) return;
    ZERO_KEYS.forEach(function (k) { put(k, '0'); });
    say('All readings set to 0 for a pack with no values.\nStill to enter by hand: ' + (pending().join(', ') || 'nothing') + '.');
  }

  /* ---- the panel above the Inward and Outward forms ---- */
  function say(t, bad) { st.msg = t; st.bad = !!bad; var m = $('#bms .msg'); if (m) { m.textContent = t; m.className = 'msg' + (bad ? ' bad' : ''); } }
  function paint() {
    var d = $('#bms'); if (!d) return;
    d.innerHTML = '<div class="sh">BMS log file</div><div class="gc">' +
      '<div class="btns" style="padding-top:14px"><button class="b p" data-a="attach">Attach BMS log file</button><button class="b d" data-a="zero">No values (defect pack)</button><input type="file" id="bmsf" multiple hidden></div>' +
      '<div class="tip">Attach the saved BMS output (or drop it here). The readings are mapped into the boxes below. If the cell log and the idle-state values are in two files, select both together or attach them one after the other. Battery number, VIN, BMS number, capacity and IP67 test stay manual.</div>' +
      '<div class="msg' + (st.bad ? ' bad' : '') + '">' + esc(st.msg) + '</div></div>';
  }
  function take(list) { loadFiles(Array.prototype.slice.call(list)).catch(function (e) { say(e.message, true); }); }
  function onClick(e) {
    var a = e.target.closest('[data-a]'); if (!a) return; a = a.dataset.a;
    if (a === 'attach') $('#bmsf').click();
    else if (a === 'zero') {
      if (typeof ask === 'function') ask('Fill every reading with 0?', 'Use this for a defect pack that gives no values. Capacity and the IP67 test stay for you to enter.', 'Fill zeros', 'danger').then(function (ok) { if (ok) zeroFill(); });
      else if (window.confirm('Fill every reading with 0?')) zeroFill();
    }
  }
  function inject() {
    if (!enabled() || $('#bms')) return;
    var f = $('#f'); if (!f || !f.querySelector('[data-k="pack_voltage"]') || f.querySelector('[data-k]:disabled')) return;
    var d = document.createElement('div'); d.id = 'bms'; f.parentNode.insertBefore(d, f);
    st.msg = ''; st.bad = false; paint();
    d.addEventListener('click', onClick);
    d.addEventListener('change', function (e) { if (e.target.id === 'bmsf') { var l = e.target.files; take(l); e.target.value = ''; } });
    d.addEventListener('dragover', function (e) { e.preventDefault(); });
    d.addEventListener('drop', function (e) { e.preventDefault(); if (e.dataTransfer && e.dataTransfer.files.length) take(e.dataTransfer.files); });
  }

  var s = document.createElement('style'); s.textContent = CSS; document.head.appendChild(s);
  document.addEventListener('input', function (e) { if (!e.isTrusted) return; var lb = e.target.closest && e.target.closest('label.bms-need'); if (lb && String(e.target.value).trim() !== '') lb.classList.remove('bms-need'); }, true);
  var app = $('#app'); if (app) new MutationObserver(inject).observe(app, { childList: true, subtree: true });
  inject();
})();
