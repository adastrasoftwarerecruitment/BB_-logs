/* Battery Service Log: desktop website layout + BMS port reader.
   Load it with ONE line in index.html, just before </body>:   <script src="desktop-bms.js"></script>
   - Everything here is limited to desktop browsers (width 1024px+, mouse). Phones and the Android app are not touched.
   - The BMS reader needs Chrome or Edge on a computer (Web Serial) and the site opened over https. */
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

  var st = { port: null, reader: null, buf: '', baud: +(localStorage.getItem('bms_baud') || 115200), msg: '', bad: false, timer: null };
  var $ = function (s) { return document.querySelector(s); };
  var enabled = function () { return 'serial' in navigator && window.matchMedia(DESK).matches; };
  var num = function (x, d) { var n = parseFloat(x); return isNaN(n) ? '' : String(+n.toFixed(d)); };
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };

  /* ---- reading the port text ---- */
  var RE1 = /Total Voltage of the Pack\s*--\s*([-\d.]+)[\s\S]*?Min volt\s*-\s*([-\d.]+)\s+Min Cellno\s*-\s*(\d+)\s+Max volt\s*-\s*([-\d.]+)\s+Max Cellno\s*-\s*(\d+)\s+Max Temp\s*-\s*([-\d.]+)\s+Max tempno\s*-\s*(\d+)\s+Min Temp\s*-\s*([-\d.]+)\s+Min Tempno\s*-\s*(\d+)\s+Difference between min and max\s*-\s*([-\d.]+)\s*V/;
  var RE2 = /Fuel Gauge Pack Voltage\s*--\s*([-\d.]+)[\s\S]*?SOC percentage\s*-\s*([-\d.]+)\s/;

  /* ---- filling the Inward boxes ---- */
  function box(k) { var el = $('#f [data-k="' + k + '"]'); return el && !el.disabled ? el : null; }
  function put(k, v, manual) {
    var el = box(k); if (!el) return;
    el.value = manual ? '' : v;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    var lb = el.closest('label');
    if (lb) { lb.classList.remove('bms-ok', 'bms-need'); lb.classList.add(manual ? 'bms-need' : 'bms-ok'); }
  }
  function labelOf(k) { var el = box(k), l = el && el.closest('label'); var s = l && l.querySelector('.lb'); return s ? s.textContent : k; }
  function pending() {
    var names = [];
    MANUAL_KEYS.forEach(function (k) {
      var el = box(k); if (!el || String(el.value).trim() !== '') return;
      var lb = el.closest('label'); if (lb) lb.classList.add('bms-need');
      if (names.indexOf(labelOf(k)) < 0) names.push(labelOf(k));
    });
    return names;
  }
  function apply(n, m) {
    if (!$('#f') || !box('pack_voltage')) { return; }
    if (n === 1) {
      put('pack_voltage', num(m[1], DEC_V));
      put('min_string_voltage', num(m[2], DEC_V)); put('min_string_no', num(m[3], 0));
      put('max_string_voltage', num(m[4], DEC_V)); put('max_string_no', num(m[5], 0));
      var hot = parseFloat(m[6]) <= -270, cold = parseFloat(m[8]) <= -270;
      put('max_temp', hot ? '' : num(m[6], 2), hot);
      put('min_temp', cold ? '' : num(m[8], 2), cold);
      put('diff_voltage', num(m[10], DEC_V));
      var left = pending();
      say('Cell log captured.\nPack ' + num(m[1], DEC_V) + ' V, min ' + num(m[2], DEC_V) + ' V (cell ' + m[3] + '), max ' + num(m[4], DEC_V) + ' V (cell ' + m[5] + '), difference ' + num(m[10], DEC_V) + ' V.' +
        (hot || cold ? '\nTemperature read -273.149 (no sensor), so it is left empty for you to type.' : '') +
        '\nStill to enter by hand: ' + left.join(', ') + '.');
    } else {
      put('fuel_gauge', num(m[1], DEC_V)); put('soc', num(m[2], DEC_SOC));
      say('Idle-state values captured.\nFuel gauge ' + num(m[1], DEC_V) + ' V, SOC ' + num(m[2], DEC_SOC) + ' %.\nStill to enter by hand: ' + (pending().join(', ') || 'nothing') + '.');
    }
  }
  function zeroFill() {
    if (!box('pack_voltage')) return;
    ZERO_KEYS.forEach(function (k) { put(k, '0'); });
    say('All readings set to 0 for a pack with no values.\nStill to enter by hand: ' + (pending().join(', ') || 'nothing') + '.');
  }

  /* ---- serial port ---- */
  function say(t, bad) { st.msg = t; st.bad = !!bad; var m = $('#bms .msg'); if (m) { m.textContent = t; m.className = 'msg' + (bad ? ' bad' : ''); } }
  async function connect(choose) {
    try {
      var ps = await navigator.serial.getPorts(), p;
      p = (!choose && ps.length === 1) ? ps[0] : await navigator.serial.requestPort();
      await p.open({ baudRate: st.baud, bufferSize: 65536 });
      st.port = p; st.buf = ''; say('Connected. The BMS keeps sending values; press 1 or 2 when its program is running.');
      paint(); readLoop(p);
    } catch (e) {
      if (e && e.name === 'NotFoundError') return;
      say('Could not open the port: ' + (e && e.message ? e.message : e) + '\nClose any other program using it (serial monitor, upload tool) and try again.', true); paint();
    }
  }
  async function readLoop(p) {
    var dec = new TextDecoder();
    while (p.readable) {
      var rd = p.readable.getReader(); st.reader = rd;
      try { for (;;) { var r = await rd.read(); if (r.done) break; st.buf += dec.decode(r.value, { stream: true }); if (st.buf.length > 120000) st.buf = st.buf.slice(-60000); } }
      catch (e) { /* fatal errors null p.readable and end the loop */ }
      finally { rd.releaseLock(); }
      if (st.port !== p) break;
    }
    try { await p.close(); } catch (e) { }
    if (st.port === p) { st.port = null; clearInterval(st.timer); say('Port disconnected. Press Connect again (needed after uploading new code).', true); paint(); }
  }
  function disconnect() { var r = st.reader; st.port = null; clearInterval(st.timer); if (r) { try { r.cancel(); } catch (e) { } } say('Disconnected.'); paint(); }
  function capture(n) {
    if (!st.port) return say('Connect the BMS port first.', true);
    st.buf = ''; var t0 = Date.now(), re = n === 1 ? RE1 : RE2;
    say('Waiting for ' + (n === 1 ? 'the cell log' : 'the idle-state values') + ' from the BMS...');
    clearInterval(st.timer);
    st.timer = setInterval(function () {
      var m = re.exec(st.buf);
      if (m) { clearInterval(st.timer); apply(n, m); }
      else if (Date.now() - t0 > 45000) { clearInterval(st.timer); say('Nothing readable arrived in 45 seconds. Check the cable and baud rate, and that the right BMS program is running.', true); }
    }, 150);
  }

  /* ---- the panel above the Inward and Outward forms ---- */
  function paint() {
    var d = $('#bms'); if (!d) return;
    var bauds = [9600, 19200, 38400, 57600, 115200, 230400, 460800, 921600];
    d.innerHTML = '<div class="sh">BMS reader</div><div class="gc">' +
      '<div class="bhead"><span class="dot' + (st.port ? ' on' : '') + '"></span><b>' + (st.port ? 'Connected at ' + st.baud + ' baud' : 'Not connected') + '</b><span style="flex:1"></span>' +
      '<span class="bq">Baud <select data-a="baud"' + (st.port ? ' disabled' : '') + '>' + bauds.map(function (b) { return '<option' + (b === st.baud ? ' selected' : '') + '>' + b + '</option>'; }).join('') + '</select></span></div>' +
      '<div class="btns"><button class="b p" data-a="' + (st.port ? 'disc' : 'conn') + '">' + (st.port ? 'Disconnect' : 'Connect port') + '</button>' +
      (st.port ? '' : '<button class="b" data-a="choose">Choose port</button>') +
      '<button class="b" data-a="c1"' + (st.port ? '' : ' disabled') + '>1 &middot; Capture cell log</button>' +
      '<button class="b" data-a="c2"' + (st.port ? '' : ' disabled') + '>2 &middot; Capture idle values</button>' +
      '<button class="b d" data-a="zero">No values (defect pack)</button></div>' +
      '<div class="tip">Upload the first BMS code and press 1, then upload the second code, reconnect if the port dropped, and press 2. Battery number, VIN, BMS number, capacity and IP67 test stay manual.</div>' +
      '<div class="msg' + (st.bad ? ' bad' : '') + '">' + esc(st.msg) + '</div></div>';
  }
  function onClick(e) {
    var a = e.target.closest('[data-a]'); if (!a || a.disabled) return; a = a.dataset.a;
    if (a === 'conn') connect(false); else if (a === 'choose') connect(true); else if (a === 'disc') disconnect();
    else if (a === 'c1') capture(1); else if (a === 'c2') capture(2);
    else if (a === 'zero') {
      if (typeof ask === 'function') ask('Fill every reading with 0?', 'Use this for a defect pack that gives no values. Capacity and the IP67 test stay for you to enter.', 'Fill zeros', 'danger').then(function (ok) { if (ok) zeroFill(); });
      else if (window.confirm('Fill every reading with 0?')) zeroFill();
    }
  }
  function inject() {
    if (!enabled() || $('#bms')) return;
    var f = $('#f'); if (!f || !f.querySelector('[data-k="pack_voltage"]') || f.querySelector('[data-k]:disabled')) return;
    var d = document.createElement('div'); d.id = 'bms'; f.parentNode.insertBefore(d, f);
    d.addEventListener('click', onClick);
    d.addEventListener('change', function (e) { if (e.target.dataset.a === 'baud') { st.baud = +e.target.value; localStorage.setItem('bms_baud', st.baud); } });
    paint();
  }

  var s = document.createElement('style'); s.textContent = CSS; document.head.appendChild(s);
  document.addEventListener('input', function (e) { if (!e.isTrusted) return; var lb = e.target.closest && e.target.closest('label.bms-need'); if (lb && String(e.target.value).trim() !== '') lb.classList.remove('bms-need'); }, true);
  var app = $('#app'); if (app) new MutationObserver(inject).observe(app, { childList: true, subtree: true });
  inject();
})();
