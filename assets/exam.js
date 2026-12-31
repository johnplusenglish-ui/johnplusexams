/* The exam screen: the text on the left page and the questions on the right (one at a time on a phone), one button at
   the top, and one strip at the bottom with every part and the questions of the open one. Used by all four papers. */
(function(){
'use strict';
function el(t, c, x){ var n = document.createElement(t); if(c) n.className = c; if(x != null) n.textContent = x; return n; }
function btn(c, x){ var b = el('button', c, x); b.type = 'button'; return b; }
var phone = window.matchMedia('(max-width:899px)');
function calm(){ return window.matchMedia('(prefers-reduced-motion:reduce)').matches; }
function rich(box, s){ String(s || '').split(/\*\*/).forEach(function(p, i){ if(p) box.appendChild(i % 2 ? el('b', null, p) : document.createTextNode(p)); }); return box; }
function into(pane, node, block){
  if(!node || !pane) return;
  var a = pane.getBoundingClientRect(), b = node.getBoundingClientRect(), off = block === 'top' ? 16 : Math.max(16, (a.height - b.height) / 3);
  pane.scrollTo({top: pane.scrollTop + b.top - a.top - off, behavior: calm() ? 'auto' : 'smooth'});
}

/* The exam timer: one button that starts, pauses and carries on. It counts down from the paper's own time and is remembered. */
function Clock(minutes, key){
  var b = btn('xclock'), t = el('span', 'xct'), l = el('span', 'xcl'), left = minutes * 60, run = 0, end = 0;
  try{ var v = parseInt(localStorage.getItem(key), 10); if(!isNaN(v)) left = v; }catch(e){}
  b.appendChild(t); b.appendChild(l);
  function paint(){
    var a = Math.abs(left), m = Math.floor(a / 60) + ':' + ('0' + a % 60).slice(-2), fresh = left === minutes * 60;
    t.textContent = left < 0 ? '+' + m : m; l.textContent = left <= 0 ? 'Time\'s up' : run ? 'Pause' : fresh ? 'Start timer' : 'Carry on'; b.classList.toggle('over', left < 0);
    b.setAttribute('aria-label', (run ? 'Pause the timer' : fresh ? 'Start the timer' : 'Carry on with the timer') + ', ' + (left < 0 ? Math.ceil(a / 60) + ' minutes over' : Math.ceil(a / 60) + ' minutes left'));
  }
  function keep(){ try{ localStorage.setItem(key, String(left)); }catch(e){} }
  b.addEventListener('click', function(){
    if(run){ clearInterval(run); run = 0; keep(); paint(); return; }
    end = Date.now() + left * 1000; run = setInterval(function(){ left = Math.round((end - Date.now()) / 1000); if(left % 5 === 0) keep(); paint(); }, 1000); paint();
  });
  window.addEventListener('pagehide', function(){ if(run) keep(); });
  paint(); return b;
}

/* parts: [{key, label, total}]. The caller fills the stage for a part and tells the frame what is answered. */
function Frame(o){
  var app = el('div', 'xapp'), bar = el('header', 'xbar'), stage = el('main', 'xstage'), foot = el('div', 'xfoot'), nav = el('nav', 'xnav'), now = null, tabs = {};
  stage.id = 'xmain'; nav.setAttribute('aria-label', 'Parts and questions'); if(o.parts.length > 5) nav.classList.add('many');
  var bl = o.backLabel || 'My papers', back = el('a', 'xback'); back.href = o.back; back.setAttribute('aria-label', 'Back to ' + bl); back.innerHTML = '<svg class="xarrow" viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M9.5 3 2.5 10l7 7M3 10h15" fill="none" stroke="currentColor" stroke-width="2.75"/></svg>'; back.appendChild(el('span', 'xbt', bl));
  var nm = el('div', 'xname'); nm.appendChild(el('b', null, o.name)); nm.appendChild(el('span', null, o.level));
  o.parts.forEach(function(p){
    var g = el('div', 'xp'), b = btn('xtab'); b.appendChild(el('span', 'xtl', 'Part ' + p.label));
    var c = el('span', 'xtc'); b.appendChild(c); g.appendChild(b); nav.appendChild(g); tabs[p.key] = {b: b, c: c, p: p, g: g};
    b.addEventListener('click', function(){ open(p.key); });
  });
  bar.appendChild(back); bar.appendChild(nm); if(o.minutes) bar.appendChild(Clock(o.minutes, o.timeKey)); bar.appendChild(foot);
  app.appendChild(bar); app.appendChild(stage); app.appendChild(nav);
  document.body.classList.add('x'); document.body.appendChild(app);
  function open(k){
    now = k;
    o.parts.forEach(function(p){ var on = p.key === k, t = tabs[p.key], ch = t.g.querySelector('.xchips'); t.g.classList.toggle('on', on); if(on) t.b.setAttribute('aria-current', 'step'); else t.b.removeAttribute('aria-current'); if(ch) ch.remove(); });
    if(o.moved) o.moved(k, back); /* opened from By part: keep the address and the way back on the part in view */
    stage.className = 'xstage'; o.show(k, stage, foot);
  }
  function count(k, done, res){
    var t = tabs[k]; if(!t) return; t.g.classList.toggle('marked', !!res); t.g.classList.toggle('full', !res && done === t.p.total); t.c.classList.add('n'); t.c.classList.toggle('zero', !res && !done);
    t.c.textContent = res ? res.score + '/' + res.max : done + ' of ' + t.p.total;
    t.b.setAttribute('aria-label', 'Part ' + t.p.label + ', ' + (res ? 'you scored ' + res.score + ' out of ' + res.max : done + ' of ' + t.p.total + ' answered'));
  }
  /* A badge in words, for parts that are written or spoken rather than marked. */
  function badge(k, text, cls, say){ var t = tabs[k]; if(!t) return; t.c.textContent = text || ''; t.c.hidden = !text; t.g.classList.toggle('marked', cls === 'marked'); t.g.classList.toggle('full', cls === 'full'); t.b.setAttribute('aria-label', 'Part ' + t.p.label + (say ? ', ' + say : '')); }
  function after(k){ var i = o.parts.map(function(p){ return p.key; }).indexOf(k); return o.parts[i + 1] || null; }
  return {open: open, count: count, badge: badge, after: after, stage: stage, foot: foot, app: app, back: o.back, finish: o.finish, slot: function(){ return tabs[now].g; }, at: function(){ return now; }};
}

/* The question numbers go in the strip, beside the open part; the button goes at the top. state(q) gives '', 'on', 'ok' or 'bad'. */
function Foot(F, o){
  var f = F.foot; f.textContent = '';
  var chips = el('div', 'xchips'), acts = el('div', 'xacts'), map = {}; chips.setAttribute('role', 'group'); chips.setAttribute('aria-label', 'Go to a question');
  o.qs.forEach(function(q){ var b = btn('xchip', String(q)); b.addEventListener('click', function(){ o.go(q); }); map[q] = b; chips.appendChild(b); });
  F.slot().appendChild(chips); f.appendChild(acts);
  function sync(cur){
    o.qs.forEach(function(q){
      var s = o.state(q); map[q].className = 'xchip' + (s ? ' ' + s : '') + (cur === q ? ' cur' : '');
      map[q].setAttribute('aria-label', 'Question ' + q + ', ' + ({on: 'answered', ok: 'right', half: 'half right', bad: 'wrong'}[s] || 'not answered'));
      if(cur === q){ var a = chips.getBoundingClientRect(), b = map[q].getBoundingClientRect(); if(b.left < a.left || b.right > a.right) chips.scrollLeft += b.left - a.left - a.width / 2; }
    });
  }
  function before(){
    acts.textContent = ''; var go = btn('xbtn main', (phone.matches ? 'Check' : 'Check answers')), sure = 0;
    go.addEventListener('click', function(){
      var left = o.qs.filter(function(q){ return !o.state(q); }).length;
      if(left && !sure){ sure = setTimeout(function(){ sure = 0; go.textContent = (phone.matches ? 'Check' : 'Check answers'); go.classList.remove('sure'); }, 5000); go.textContent = left + (phone.matches ? ' empty. Sure?' : ' not answered. Check anyway?'); go.classList.add('sure'); return; }
      clearTimeout(sure); o.check();
    });
    acts.appendChild(go);
  }
  /* host is where the mark goes: the top of the questions page. */
  function done(res, key, host, first){
    acts.textContent = ''; var old = F.stage.querySelector('.xres'); if(old){ if(old === first) first = old.nextSibling; old.remove(); }
    var r = el('div', 'xres'), s = el('p'); s.setAttribute('role', 'status'); s.appendChild(document.createTextNode('You scored ')); s.appendChild(el('b', null, String(res.score))); s.appendChild(document.createTextNode(' out of ' + res.max)); r.appendChild(s);
    var ag = btn('xbtn', 'Try again'); ag.addEventListener('click', o.again); r.appendChild(ag); var wh = F.whole && F.whole(); if(wh) r.appendChild(el('p', 'xwhole', wh)); host.insertBefore(r, first || null);
    var fin = typeof F.finish === 'function' ? F.finish() : F.finish, nx = typeof F.finish === 'function' ? null : F.after(key), n = nx ? btn('xbtn main', 'Next: Part ' + nx.label) : el('a', 'xbtn main', fin ? fin.label : 'Finish');
    if(nx) n.addEventListener('click', function(){ F.open(nx.key); }); else n.href = fin ? fin.href : F.back;
    acts.appendChild(n);
  }
  return {sync: sync, before: before, done: done};
}

/* The fold between two pages. Drag it to make one page wider; double-click puts it back in the middle. It's remembered. */
var SPLIT = 'jpx-split', split = .5;
try{ var sv = Number(localStorage.getItem(SPLIT)); if(sv >= .3 && sv <= .7) split = sv; }catch(e){}
function Fold(stage){
  var f = el('div', 'xfold'), left = 0, wide = 1, raf = 0;
  f.tabIndex = 0; f.setAttribute('role', 'separator'); f.setAttribute('aria-orientation', 'vertical'); f.setAttribute('aria-label', 'Page width'); f.setAttribute('aria-valuemin', '30'); f.setAttribute('aria-valuemax', '70'); f.title = 'Drag to make a page wider. Double-click to reset.';
  function set(v, keep){
    split = Math.min(.7, Math.max(.3, v)); stage.style.setProperty('--fold', split); stage.style.setProperty('--split', split * 100 + '%'); f.setAttribute('aria-valuenow', Math.round(split * 100));
    if(keep){ try{ localStorage.setItem(SPLIT, split.toFixed(3)); }catch(e){} }
    if(!raf) raf = requestAnimationFrame(function(){ raf = 0; window.dispatchEvent(new Event('resize')); });
  }
  f.addEventListener('pointerdown', function(e){ if(e.button) return; var cs = getComputedStyle(stage), b = stage.getBoundingClientRect(); left = b.left + parseFloat(cs.paddingLeft); wide = b.width - 2 * parseFloat(cs.paddingLeft); f.setPointerCapture(e.pointerId); f.classList.add('on'); document.body.classList.add('xdrag'); e.preventDefault(); });
  f.addEventListener('pointermove', function(e){ if(f.classList.contains('on')) set((e.clientX - left) / wide); });
  function end(){ if(!f.classList.contains('on')) return; f.classList.remove('on'); document.body.classList.remove('xdrag'); set(split, true); }
  f.addEventListener('pointerup', end); f.addEventListener('pointercancel', end); f.addEventListener('lostpointercapture', end);
  f.addEventListener('dblclick', function(){ set(.5, true); });
  f.addEventListener('keydown', function(e){ var d = e.key === 'ArrowRight' ? .02 : e.key === 'ArrowLeft' ? -.02 : 0; if(!d) return; e.preventDefault(); set(split + d, true); });
  stage.appendChild(f); set(split);
}

/* Text and questions: two panes that scroll on their own; on a phone, a switch shows one of them. */
function Panes(stage, names){
  stage.textContent = ''; stage.classList.add('two');
  var sw = el('div', 'xswitch'), a = el('section', 'xpane xtext'), b = el('section', 'xpane xqs'), bs = [];
  sw.setAttribute('role', 'group'); sw.setAttribute('aria-label', 'Show');
  a.tabIndex = b.tabIndex = -1; a.setAttribute('aria-label', names[0]); b.setAttribute('aria-label', names[1]);
  names.forEach(function(n, i){ var x = btn('xsw', n); x.addEventListener('click', function(){ show(i); }); bs.push(x); sw.appendChild(x); });
  function show(i){ stage.dataset.pane = i; bs.forEach(function(x, j){ x.setAttribute('aria-pressed', j === i ? 'true' : 'false'); }); }
  stage.appendChild(sw); stage.appendChild(a); stage.appendChild(b); Fold(stage); show(0);
  return {text: a, qs: b, show: show, sw: sw, names: bs};
}

/* A tray that comes up from the bottom on a phone. */
function Sheet(title, body, onClose){
  var back = document.activeElement, w = el('div', 'xsheetw'), s = el('div', 'xsheet'), h = el('div', 'xsheeth'), x = btn('xclose', '\u00d7');
  s.setAttribute('role', 'dialog'); s.setAttribute('aria-modal', 'true'); s.setAttribute('aria-label', title); x.setAttribute('aria-label', 'Close');
  h.appendChild(el('b', null, title)); h.appendChild(x); s.appendChild(h); s.appendChild(body); w.appendChild(s); document.body.appendChild(w);
  function close(){ document.removeEventListener('keydown', key); w.remove(); if(onClose) onClose(); if(back && back.isConnected) back.focus({preventScroll: true}); }
  function key(e){
    if(e.key === 'Escape'){ close(); return; }
    if(e.key !== 'Tab') return;
    var fs = s.querySelectorAll('button:not(:disabled)'), l = fs[fs.length - 1];
    if(e.shiftKey && document.activeElement === fs[0]){ e.preventDefault(); l.focus(); } else if(!e.shiftKey && document.activeElement === l){ e.preventDefault(); fs[0].focus(); }
  }
  x.addEventListener('click', close); w.addEventListener('click', function(e){ if(e.target === w) close(); }); document.addEventListener('keydown', key); x.focus();
  return {close: close};
}
/* The words on each side of a gap, so nobody has to remember them while choosing. */
function around(text, q){
  var parts = String(text).split('{{' + q + '}}'), clean = function(s){ return s.replace(/\{\{(\d+)\}\}/g, '(gap $1)').replace(/\s+/g, ' ').trim(); };
  var l = clean(parts[0] || ''), r = clean(parts[1] || ''), p = el('p', 'xaround');
  if(l.length > 150) l = '...' + l.slice(-150).replace(/^\S*\s/, ' '); if(r.length > 150) r = r.slice(0, 150).replace(/\s\S*$/, '') + ' ...';
  p.appendChild(document.createTextNode(l + ' ')); p.appendChild(el('b', 'xno', String(q))); p.appendChild(document.createTextNode(' ' + r)); return p;
}

/* The exam prints the question numbers and the letters in its instructions in bold. */
function strong(box, s){ String(s).split(/(\d+ to \d+|\b[A-H] to [A-H]\b|A, B, C or D)/).forEach(function(x, i){ if(x) box.appendChild(i % 2 ? el('b', null, x) : document.createTextNode(x)); }); return box; }

/* ---------- a reading paper ---------- */
function reading(o, F0){
  var D = o.data, st = o.state, keys = o.parts, id = o.id;
  var parts = keys.map(function(k){ return {key: k, label: k.slice(4), total: D[k].items.length}; }), F = F0 || Frame({back: o.back, name: o.name, level: o.level, show: show, parts: parts});
  function done(k){ return D[k].items.filter(function(it){ return st.a[it.q]; }).length; }
  keys.forEach(function(k){ F.count(k, done(k), st.done[k]); });
  function show(k, stage){
    var p = D[k], qs = p.items.map(function(it){ return it.q; }), by = {}, marks = p.marks || (p.type === 'match' ? 1 : 2), res = st.done[k] || null, cur = null, box = {}, active = function(){};
    st.at = k; o.save(); p.items.forEach(function(it){ by[it.q] = it; });
    var unit = o.pack === 'b2' ? 'sentence' : 'paragraph', gapped = p.type === 'gapped';
    var P = Panes(stage, [gapped ? 'Text and gaps' : 'Text', gapped ? (res ? 'Explanations' : unit.charAt(0).toUpperCase() + unit.slice(1) + 's') : 'Questions']);
    var A = P.text, B = P.qs, inA = el('div', 'xin'), inB = el('div', 'xin'); A.appendChild(inA); B.appendChild(inB);
    inA.appendChild(el('h1', 'xpart', 'Part ' + k.slice(4))); inA.appendChild(strong(el('p', 'xrub'), o.rubric(p))); inA.appendChild(el('h2', 'xtitle', p.title));
    var ft = Foot(F, {qs: qs, check: check, again: again, state: function(q){ var a = st.a[q]; return res ? (a === by[q].answer ? 'ok' : 'bad') : (a ? 'on' : ''); }, go: go});
    function touch(){ o.save(); F.count(k, done(k), res); ft.sync(cur); }
    function here(q){ cur = q; ft.sync(q); }
    function set(q, v){ if(res) return; if(v) st.a[q] = v; else delete st.a[q]; cur = q; touch(); }
    function go(q){ here(q); if(gapped && !res){ if(phone.matches) P.show(0); active(q); into(A, box[q]); return; } P.show(1); into(B, box[q], 'top'); }
    /* After checking: right or wrong, why, and a way to the words in the text. */
    function verdict(it, host){
      var g = st.a[it.q] || '', ok = g === it.answer, d = el('div', 'xfb ' + (ok ? 'ok' : 'bad')), t = el('p', 'xv');
      t.appendChild(el('b', null, ok ? 'Correct. ' : g ? 'Not quite. ' : 'Not answered. ')); if(!ok) t.appendChild(document.createTextNode((g ? 'You chose ' + g + '. ' : '') + 'The answer is ' + it.answer + '.')); d.appendChild(t);
      d.appendChild(rich(el('p'), it.explain));
      if(it.why){ var w = el('details', 'xwhy'); w.appendChild(el('summary', null, 'Why not the others?')); var ul = el('ul'); String(it.why).split(/\s(?=[A-D]: )/).forEach(function(x){ var li = el('li'), m = /^([A-D]): ([\s\S]*)$/.exec(x); if(m){ li.appendChild(el('b', null, m[1])); rich(li.appendChild(el('span')), m[2]); } else rich(li, x); ul.appendChild(li); }); w.appendChild(ul); d.appendChild(w); }
      var s = btn('xsee', 'Show me in the text'); s.addEventListener('click', function(){ var m = inA.querySelector('[data-ev="' + it.q + '"]'); if(!m) return; P.show(0); requestAnimationFrame(function(){ into(A, m); m.classList.remove('flash'); void m.offsetWidth; m.classList.add('flash'); }); });
      d.appendChild(s); host.appendChild(d); return d;
    }
    function evs(){ return res ? p.items.filter(function(it){ return it.evidence; }).map(function(it){ return {s: it.evidence, q: it.q, sec: it.answer}; }) : []; }
    function tag(host){ Array.prototype.forEach.call(host.querySelectorAll('mark.rev'), function(m){ var s = m.querySelector('sup'); if(s) m.dataset.ev = s.textContent; }); }

    if(p.type === 'mc'){
      var body = el('div', 'xread'); inA.appendChild(body); o.paras(body, p.text, evs()); tag(body);
      p.items.forEach(function(it){
        var f = el('fieldset', 'xq'), lg = el('legend'); lg.appendChild(el('b', 'xno', String(it.q))); lg.appendChild(el('span', null, it.stem)); f.appendChild(lg); box[it.q] = f;
        ['A', 'B', 'C', 'D'].forEach(function(L){
          var l = el('label', 'xopt'), c = el('input'); c.type = 'radio'; c.name = 'x' + it.q; c.value = L; c.checked = st.a[it.q] === L; c.disabled = !!res;
          if(res){ if(L === it.answer) l.classList.add('right'); else if(c.checked) l.classList.add('wrong'); }
          c.addEventListener('change', function(){ set(it.q, L); }); l.appendChild(c); l.appendChild(el('b', 'xloz', L)); l.appendChild(el('span', null, it.options[L])); f.appendChild(l);
        });
        if(res) verdict(it, f); inB.appendChild(f);
      });
    } else if(gapped) gaps(); else matching();

    function matching(){
      var labs = p.sections.map(function(s){ return s.label; }), hd = {};
      var jump = el('div', 'xjump'); jump.setAttribute('role', 'group'); jump.setAttribute('aria-label', 'Go to a section'); jump.appendChild(el('span', null, 'Go to'));
      p.sections.forEach(function(s){ var j = btn(null, s.label); j.setAttribute('aria-label', 'Go to section ' + s.label + (s.name ? ', ' + s.name : '')); j.addEventListener('click', function(){ into(A, hd[s.label], 'sec'); var y = hd[s.label]; A.scrollTo({top: A.scrollTop + y.getBoundingClientRect().top - A.getBoundingClientRect().top - jump.offsetHeight - 6, behavior: calm() ? 'auto' : 'smooth'}); }); jump.appendChild(j); });
      inA.appendChild(jump);
      p.sections.forEach(function(s){ var d = el('div', 'xsec'), h = el('h2', null, s.label); d.appendChild(h); if(s.name) h.after(el('p', 'xsn', s.name)); hd[s.label] = h; var b = el('div', 'xread'); o.paras(b, s.text, evs().filter(function(e){ return e.sec === s.label; })); tag(b); d.appendChild(b); inA.appendChild(d); });
      inB.appendChild(el('p', 'xlead', p.lead));
      p.items.forEach(function(it){
        var r = el('div', 'xq xrow'), t = el('p', 'xst'); t.id = 'xs' + it.q; t.appendChild(el('b', 'xno', String(it.q))); t.appendChild(el('span', null, it.statement)); r.appendChild(t); box[it.q] = r;
        var g = el('div', 'xlets'); g.setAttribute('role', 'radiogroup'); g.setAttribute('aria-labelledby', t.id);
        labs.forEach(function(L){ var l = el('label', 'xlet'), c = el('input'); c.type = 'radio'; c.name = 'x' + it.q; c.value = L; c.checked = st.a[it.q] === L; c.disabled = !!res; if(res){ if(L === it.answer) l.classList.add('right'); else if(c.checked) l.classList.add('wrong'); } c.addEventListener('change', function(){ set(it.q, L); }); l.appendChild(c); l.appendChild(el('b', 'xloz', L)); g.appendChild(l); });
        r.appendChild(g); if(res) verdict(it, r); inB.appendChild(r);
      });
    }

    function gaps(){
      var ks = Object.keys(p.options), body = el('div', 'xread'), act = null, sheet = null; inA.appendChild(body);
      function where(L){ return qs.filter(function(q){ return st.a[q] === L; })[0]; }
      function draw(){
        o.paras(body, p.text, null, function(q, alone){
          var g = el(alone ? 'div' : 'span', 'xgap' + (alone ? ' block' : '')), L = st.a[q], it = by[q], ok = L === it.answer; box[q] = g;
          g.appendChild(el('b', 'xno', String(q)));
          if(res){
            g.classList.add(ok ? 'ok' : 'bad');
            var x = el('span', 'xgt'); x.appendChild(el('b', null, it.answer + ' ')); x.appendChild(document.createTextNode(p.options[it.answer])); g.appendChild(x);
            if(!ok) g.appendChild(el('span', 'xyou', L ? 'You chose ' + L : 'Not answered')); return g;
          }
          g.setAttribute('role', 'button'); g.tabIndex = 0; g.setAttribute('aria-haspopup', 'dialog'); g.setAttribute('aria-label', 'Gap ' + q + ', ' + (L ? unit + ' ' + L + ' chosen. Change it' : 'choose a ' + unit));
          if(L){ g.classList.add('filled'); var y = el('span', 'xgt'); y.appendChild(el('b', null, L + ' ')); y.appendChild(document.createTextNode(p.options[L])); g.appendChild(y); }
          else g.appendChild(el('span', 'xgp', 'Choose a ' + unit));
          if(act === q) g.classList.add('act');
          function tap(){ active(q); if(phone.matches) tray(q); }
          g.addEventListener('click', tap); g.addEventListener('keydown', function(e){ if(e.key === 'Enter' || e.key === ' '){ e.preventDefault(); tap(); if(!phone.matches){ var f = inB.querySelector('.xcard:not(:disabled)'); if(f) f.focus(); } } });
          return g;
        });
      }
      function place(L){
        var q = act; if(q == null) return; var old = where(L);
        if(st.a[q] === L){ delete st.a[q]; } else { if(old) delete st.a[old]; st.a[q] = L; }
        if(sheet){ var s = sheet; sheet = null; s.close(); }
        if(st.a[q] && !phone.matches){ var i = qs.indexOf(q), nx = qs.slice(i + 1).concat(qs.slice(0, i)).filter(function(x){ return !st.a[x]; })[0]; if(nx) act = nx; }
        cur = act; touch(); draw(); cards();
        if(!phone.matches && act !== q) into(A, box[act]);
      }
      function list(host, q){
        ks.forEach(function(L){
          var c = btn('xcard'), u = where(L); c.appendChild(el('b', 'xloz', L)); var t = el('span'); t.appendChild(document.createTextNode(p.options[L]));
          if(u){ t.appendChild(el('span', 'xused', u === q ? 'In this gap. Tap to take it out' : 'In gap ' + u)); c.classList.add(u === q ? 'mine' : 'used'); }
          c.appendChild(t); c.setAttribute('aria-pressed', u === q ? 'true' : 'false'); c.addEventListener('click', function(){ place(L); }); host.appendChild(c);
        });
      }
      function tray(q){ var b = el('div', 'xsheetb'); b.appendChild(around(p.text, q)); list(b, q); sheet = Sheet('Gap ' + q + ': choose a ' + unit, b, function(){ sheet = null; }); }
      function cards(){
        inB.textContent = ''; box = box || {};
        if(res){ p.items.forEach(function(it){ var d = el('div', 'xq xrow'), t = el('p', 'xst'); t.appendChild(el('b', 'xno', String(it.q))); t.appendChild(el('span', null, 'Gap ' + it.q)); d.appendChild(t); var v = verdict(it, d), s = v.querySelector('.xsee'), g = box[it.q]; var n = s.cloneNode(true); s.replaceWith(n); n.textContent = 'Show me the gap'; n.addEventListener('click', function(){ P.show(0); requestAnimationFrame(function(){ into(A, g); g.classList.remove('flash'); void g.offsetWidth; g.classList.add('flash'); }); }); inB.appendChild(d); it._row = d; });
          p.items.forEach(function(it){ box[it.q] = it._row; delete it._row; }); return; }
        var h = el('p', 'xlead'); h.textContent = 'Which ' + unit + ' fits gap ' + act + '?'; inB.appendChild(h); list(inB, act);
      }
      active = function(q){ act = q; cur = q; Object.keys(box).forEach(function(x){ box[x].classList.toggle('act', Number(x) === q); }); cards(); ft.sync(q); };
      act = qs.filter(function(q){ return !st.a[q]; })[0] || qs[0]; if(!res) cur = act;
      draw(); cards(); stage.classList.toggle('gapphone', !res);
    }

    function check(){
      var sc = 0, any = false, mk = [];
      p.items.forEach(function(it){ var g = st.a[it.q] || ''; if(g){ any = true; mk.push({q: it.q, ok: g === it.answer, given: g, part: k}); } if(g === it.answer) sc += marks; });
      st.done[k] = {score: sc, max: p.items.length * marks}; o.save(); o.checked(k, {score: sc, max: p.items.length * marks, any: any, marks: mk});
      F.count(k, done(k), st.done[k]); F.open(k); F.stage.querySelectorAll('.xsw')[1].click();
    }
    function again(){ p.items.forEach(function(it){ delete st.a[it.q]; }); delete st.done[k]; o.save(); F.count(k, 0, null); F.open(k); }
    if(res) ft.done(res, k, inB, inB.firstChild); else ft.before();
    ft.sync(cur);
    B.addEventListener('focusin', function(e){ if(gapped) return; qs.forEach(function(q){ if(box[q] && box[q].contains(e.target)) here(q); }); });
  }
  if(F0) return {keys: keys, show: show};
  F.open(keys.indexOf(o.part) >= 0 ? o.part : keys.indexOf(st.at) >= 0 ? st.at : keys[0]);
}

/* ---------- Use of English: the paper engine draws and marks the parts; this puts them in the same frame ---------- */
function uoe(o, F0){
  var paper = document.getElementById('paper'), t = window.__PAPER__.tests[0], keys = ['part1', 'part2', 'part3', 'part4'].filter(function(k){ return t[k]; }), results = {}, KEY = 'jpx-uoe-at-' + o.id;
  var sheets = {}; keys.forEach(function(k){ sheets[k] = paper.querySelector('.p-' + k); });
  var F = F0 || Frame({back: o.back, backLabel: o.backLabel, finish: o.finish, name: o.name, level: o.level, show: show, parts: keys.map(function(k){ return {key: k, label: k.slice(4), total: t[k].items.length}; })});
  function g(q){ return document.getElementById('g-' + q); }
  function has(k, q){ var x = g(q); return !!(x && (k === 'part1' ? x.textContent.trim() : x.value.trim())); }
  function n(k){ return t[k].items.filter(function(it){ return has(k, it.q); }).length; }
  var ft = null, curq = null, MK = 'jpx-uoe-done-' + o.id, was = {}; try{ was = JSON.parse(localStorage.getItem(MK)) || {}; }catch(e){}
  function keepDone(){ var d = {}; keys.forEach(function(k){ if(results[k]) d[k] = 1; }); try{ localStorage.setItem(MK, JSON.stringify(d)); }catch(e){} }
  window.addEventListener('uoe:part-checked', function(e){ results[e.detail.pk] = {score: e.detail.sub, max: e.detail.max, marks: e.detail.marks}; keepDone(); });
  /* Parts already checked come back marked. quiet: this is not a new attempt, so nothing is scored or saved again. */
  window.Exam.quiet = true; keys.forEach(function(k){ if(was[k] && n(k)) sheets[k].querySelector('.pcheck').click(); F.count(k, n(k), results[k] || null); }); window.Exam.quiet = false;
  F.stage.addEventListener('input', upd); F.stage.addEventListener('click', function(){ setTimeout(upd, 0); });
  function upd(){ var k = F.at(); if(!t[k]) return; if(results[k] && !t[k].items.some(function(it){ return /\bm[012]\b/.test(g(it.q).className); })){ delete results[k]; keepDone(); } F.count(k, n(k), results[k]); if(ft) ft.sync(curq); }
  function park(){ keys.forEach(function(x){ paper.appendChild(sheets[x]); }); }
  function show(k, stage){
    try{ localStorage.setItem(KEY, k); }catch(e){}
    park();
    var p = t[k], sh = sheets[k], one = k !== 'part1', P = null; curq = null;
    if(!sh._split){
      sh._split = true; var h = sh.querySelector('.head h1, .head h2'); if(h){ h.textContent = 'Part ' + k.slice(4); }
      Array.prototype.forEach.call(sh.querySelectorAll('.rubric p'), function(x){ Array.prototype.slice.call(x.childNodes).forEach(function(c){ if(c.nodeType === 3){ var f = document.createDocumentFragment(); strong(f, c.data); c.replaceWith(f); } }); });
      if(!one){ var l = el('div', 'ucol'), r = el('div', 'ucol2'), op = sh.querySelector('.opts'), ex = sh.querySelector('.exps'); while(sh.firstChild) l.appendChild(sh.firstChild); r.appendChild(op); r.appendChild(ex); sh.appendChild(l); sh.appendChild(r);
        p.items.forEach(function(it){ var s = g(it.q); s.setAttribute('role', 'button'); s.tabIndex = 0; function tap(){ pick(it); } s.addEventListener('click', tap); s.addEventListener('keydown', function(e){ if(e.key === 'Enter' || e.key === ' '){ e.preventDefault(); tap(); } }); }); }
    }
    stage.textContent = ''; stage.classList.add(one ? 'one' : 'uone'); if(one){ var pg = el('div', 'xpage'); pg.appendChild(sh); stage.appendChild(pg); } else { stage.appendChild(sh); Fold(stage); }
    var scroller = one ? pg : phone.matches ? stage : null;
    window.dispatchEvent(new Event('resize'));
    function pick(it){
      curq = it.q; ft.sync(it.q); if(results[k]) return;
      var row = sh.querySelector('.opt[data-q="' + it.q + '"]').closest('.orow');
      if(!phone.matches){ into(sh.querySelector('.ucol2'), row); row.classList.remove('flash'); void row.offsetWidth; row.classList.add('flash'); return; }
      var b = el('div', 'xsheetb'), S; b.appendChild(around(t.part1.text.replace('{{0}}', t.part1.example ? t.part1.example.options[t.part1.example.answer] : ''), it.q));
      ['A', 'B', 'C', 'D'].forEach(function(L){ var c = btn('xcard plain'), src = sh.querySelector('.opt[data-q="' + it.q + '"][data-l="' + L + '"]'); c.appendChild(el('b', 'xloz', L)); c.appendChild(el('span', null, it.options[L])); var on = src.getAttribute('aria-pressed') === 'true'; c.setAttribute('aria-pressed', on ? 'true' : 'false'); if(on) c.classList.add('mine'); c.addEventListener('click', function(){ src.click(); S.close(); setTimeout(upd, 0); }); b.appendChild(c); });
      S = Sheet('Gap ' + it.q, b);
    }
    ft = Foot(F, {qs: p.items.map(function(it){ return it.q; }),
      state: function(q){ var r = results[k]; if(r){ var i = p.items.map(function(it){ return it.q; }).indexOf(q), m = r.marks[i]; return m.full ? 'ok' : m.part ? 'half' : 'bad'; } return has(k, q) ? 'on' : ''; },
      go: function(q){ var x = g(q); curq = q; into(scroller || sh.querySelector('.ucol'), x); if(one && !results[k]) x.focus({preventScroll: true}); else if(!one) pick(p.items.filter(function(it){ return it.q === q; })[0]); ft.sync(q); },
      check: function(){ sh.querySelector('.pcheck').click(); marked(true); },
      again: function(){ var or = sh.querySelector('.xres'); if(or) or.remove(); var c = sh.querySelector('.pclear'); c.click(); c.click(); delete results[k]; keepDone(); F.count(k, 0, null); F.open(k); }});
    function marked(fresh){ var x = document.getElementById('ex-' + k); if(x){ x.open = true; } F.count(k, n(k), results[k]); var c2 = sh.querySelector('.ucol2'), r1; ft.done(results[k], k, one ? sh : c2, one ? x : c2.firstChild); r1 = sh.querySelector('.xres'); ft.sync(); if(fresh) into(scroller || c2, r1, 'top'); }
    if(results[k]) marked(false); else ft.before();
    ft.sync(null);
    if(!sh._foc){ sh._foc = true; sh.addEventListener('focusin', function(e){ var m = /^g-(\d+)$/.exec(e.target.id || ''); if(m){ curq = Number(m[1]); ft.sync(curq); } }); }
  }
  if(F0) return {keys: keys, show: show, park: park};
  var at = null; try{ at = localStorage.getItem(KEY); }catch(e){}
  F.open(keys.indexOf(at) >= 0 ? at : keys[0]);
}
/* ---------- the full paper: Use of English and Reading together, as in the exam ---------- */
function full(o){
  var t = window.__PAPER__.tests[0], D = o.reading ? o.reading.data : {}, KEY = 'jpx-full-at-' + o.id, run = {}, U, G;
  var ps = ['part1', 'part2', 'part3', 'part4'].filter(function(k){ return t[k]; }).map(function(k){ return {key: k, label: k.slice(4), total: t[k].items.length}; })
    .concat((o.reading ? o.reading.parts : []).map(function(k){ return {key: k, label: k.slice(4), total: D[k].items.length}; }));
  var F = Frame({back: o.back, backLabel: o.backLabel, finish: o.finish, moved: o.moved, name: o.name, level: o.level, parts: ps, minutes: o.minutes, timeKey: 'jpx-time-' + o.id, show: function(k, stage, foot){ if(!o.moved) try{ localStorage.setItem(KEY, k); }catch(e){} U.park(); run[k](k, stage, foot); }});
  if(!o.moved) F.whole = function(){ var b = o.best(), s = 0, m = 0; if(!ps.every(function(p){ return b[p.key]; })) return ''; ps.forEach(function(p){ s += b[p.key].score; m += b[p.key].max; }); return 'Whole paper: ' + s + ' out of ' + m + ', counting your best score for each part.'; };
  U = uoe({id: o.id}, F); G = o.reading ? reading(o.reading, F) : {keys: [], show: null};
  U.keys.forEach(function(k){ run[k] = U.show; }); G.keys.forEach(function(k){ run[k] = G.show; });
  var at = null; try{ at = localStorage.getItem(KEY); }catch(e){}
  F.open(run[o.part] ? o.part : run[at] && !o.moved ? at : ps[0].key);
}
/* ---------- a listening paper: the booklet page, a strip that plays the recording, and the script beside it after checking ---------- */
/* Seconds to read the questions before each part, as on the official recordings; in Part 1 it is before every extract.
   The same numbers are in recording.js (READ), which makes the one-file version. */
var READING = {b2: [10, 45, 30, 60], c1: [15, 45, 70, 45], c2: [15, 45, 60, 45]};
/* One recording at a time, heard twice as in the exam. tracks: [{label, src}]; link(src) gives a fresh address for a file.
   The first Play of a recording starts the reading time, and the recording follows by itself. "Start now" skips it, and it isn't given twice.
   Between the two hearings: 10 seconds, or 5 for the short extracts in Part 1, as in recording.js. After checking it's 3. */
function Player(link){
  var box = el('div', 'lplay'), go = btn('lgo'), ic = el('span', 'lic'), gt = el('span', null, 'Play'), lab = el('b', 'llab'), bar = el('input', 'lbar'), tm = el('span', 'ltm'), hr = el('span', 'lhear'), msg = el('p', 'lmsg'), rd = el('span', 'lread'), rt = el('span'), rn = el('b'), au = new Audio();
  var tracks = [], at = 0, time = 1, wait = 0, then = null, tried = false, want = 0, id = null, drag = false, secs = 0, heard = {}, till = 0, tick = 0, due = false;
  rt.setAttribute('role', 'status'); rn.setAttribute('aria-hidden', 'true'); rd.appendChild(rt); rd.appendChild(rn);
  ic.setAttribute('aria-hidden', 'true'); go.appendChild(ic); go.appendChild(gt); bar.type = 'range'; bar.min = 0; bar.max = 1000; bar.value = 0; bar.setAttribute('aria-label', 'Place in the recording'); msg.setAttribute('role', 'status'); hr.setAttribute('role', 'status'); au.preload = 'metadata';
  [go, lab, rd, bar, tm, hr, msg].forEach(function(x){ box.appendChild(x); }); box.setAttribute('role', 'region'); box.setAttribute('aria-label', 'Recording');
  function mmss(s){ s = Math.max(0, Math.floor(s || 0)); return Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2); }
  function on(){ return !au.paused || !!wait; }
  function paint(){
    var d = au.duration || 0, over = !on() && time === 2 && d && au.currentTime >= d - .05;
    box.classList.toggle('on', on()); box.classList.toggle('read', !!till); if(till) rn.textContent = mmss(Math.ceil((till - Date.now()) / 1000));
    gt.textContent = till ? 'Start now' : on() ? 'Pause' : over ? 'Play again' : au.currentTime > .1 || time === 2 ? 'Carry on' : 'Play';
    lab.textContent = (tracks[at] || {}).label || ''; hr.textContent = wait && then === next ? 'Next one in a moment' : wait && then === second ? 'Again soon' : time === 1 ? 'First time' : 'Second time';
    if(!drag) bar.value = d ? Math.round(1000 * au.currentTime / d) : 0; bar.style.setProperty('--p', bar.value / 10 + '%'); tm.textContent = mmss(au.currentTime) + ' / ' + mmss(d); bar.setAttribute('aria-valuetext', mmss(au.currentTime) + ' of ' + mmss(d));
  }
  function say(t){ msg.textContent = t || ''; box.classList.toggle('quiet', !!t); }
  function hush(){ clearTimeout(wait); wait = 0; then = null; clearInterval(tick); till = tick = 0; due = false; rt.textContent = ''; }
  function unread(i){ return !!secs && !!tracks[i] && !heard[tracks[i].src]; }
  function ask(l){ return /^Question/.test(l) ? 'Read q' + l.slice(1) + '.' : /^Extract/.test(l) ? 'Read the questions for ' + l + '.' : 'Read the questions.'; }
  function read(){
    hush(); till = Date.now() + secs * 1000; rt.textContent = ask(tracks[at].label) + ' The recording starts in ';
    start(); au.pause(); /* nothing is heard: a phone only lets a recording start by itself later if a tap has started it once */
    tick = setInterval(function(){ if(Date.now() >= till) begin(); else paint(); }, 250); paint();
  }
  function begin(){ hush(); heard[tracks[at].src] = true; if(au.getAttribute('src')) start(); else due = true; paint(); }
  function load(i, play){
    hush(); at = i; time = 1; tried = false; want = 0; var me = id = {}; au.pause(); au.removeAttribute('src'); paint();
    if(play && unread(i)){ read(); play = false; }
    return fetchIt(me, play);
  }
  function fetchIt(me, play){ return link(tracks[at].src).then(function(u){ if(id !== me) return; if(!u) throw 0; au.src = u; if(want) au.currentTime = want; if(play || due){ due = false; start(); } }).catch(function(){ if(id === me) fail(); }); }
  function fail(){ hush(); say('The recording didn\u2019t load. Check your connection.'); var b = btn('lagain', 'Try again'); b.addEventListener('click', function(){ say(''); tried = false; if(unread(at) && !want) load(at, true); else fetchIt(id = {}, true); }); msg.appendChild(document.createTextNode(' ')); msg.appendChild(b); }
  function start(){ var p = au.play(); if(p) p.catch(function(e){ if(e && e.name === 'NotAllowedError') paint(); }); }
  function second(){ hush(); time = 2; au.currentTime = 0; start(); }
  function next(){ load(at + 1, true); }
  function later(f, ms){ then = f; wait = setTimeout(f, ms); paint(); }
  go.addEventListener('click', function(){
    if(till){ begin(); return; } if(au.paused && time === 1 && au.currentTime < .1 && unread(at)){ read(); return; }
    if(wait){ clearTimeout(wait); wait = 0; paint(); return; } if(then){ then(); return; }
    if(!au.paused){ au.pause(); return; }
    if(time === 2 && au.duration && au.currentTime >= au.duration - .05){ time = 1; au.currentTime = 0; } start();
  });
  bar.addEventListener('pointerdown', function(){ drag = true; }); window.addEventListener('pointerup', function(){ drag = false; });
  bar.addEventListener('input', function(){ hush(); if(au.duration) au.currentTime = au.duration * bar.value / 1000; paint(); });
  au.addEventListener('ended', function(){ if(time === 1) later(second, !secs ? 3000 : tracks.length > 1 ? 5000 : 10000); else if(at + 1 < tracks.length){ if(unread(at + 1)) next(); else later(next, 4000); } else paint(); });
  ['timeupdate', 'play', 'pause', 'loadedmetadata', 'seeked'].forEach(function(e){ au.addEventListener(e, paint); });
  /* The address of a file runs out after a while: ask for a new one, once, and carry on from the same place. */
  au.addEventListener('error', function(){ if(!au.getAttribute('src')) return; if(tried){ fail(); return; } tried = true; want = au.currentTime || 0; fetchIt(id, on()); });
  return {el: box, au: au, reading: function(s){ secs = s; if(!s && till){ hush(); paint(); } }, set: function(l, i){ tracks = l || []; hush(); if(!tracks.length){ id = null; au.pause(); au.removeAttribute('src'); say('The recording for this part isn\u2019t ready yet.'); return; } say(''); load(i || 0); }, play: function(i){ if(!tracks.length) return; load(i, true); }, state: function(){ return {at: at, time: time, wait: !!wait, reading: !!till}; }};
}
/* What a student types is compared without capitals, full stops or a leading a, an or the. */
function plain(s){ return String(s || '').toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/[.,!?;:"]/g, ' ').replace(/-/g, ' ').replace(/\s+/g, ' ').trim().replace(/^(a|an|the) (?=\S)/, ''); }
/* A small spelling slip: one letter missing, added or swapped with its neighbour, or one wrong vowel, in a word of six letters
   or more. Never the first letter, a number, or a final s, which would be a different word. */
function nearly(a, g){
  var x = a.split(' '), y = g.split(' '), slips = 0; if(x.length !== y.length) return false;
  for(var i = 0; i < x.length; i++){ if(x[i] === y[i]) continue; if(!slipped(x[i], y[i])) return false; slips++; }
  return slips === 1;
}
function slipped(a, g){
  if(a.length < 6 || a[0] !== g[0] || /\d/.test(a + g) || a + 's' === g || g + 's' === a || Math.abs(a.length - g.length) > 1) return false;
  var i = 0; while(i < a.length && a[i] === g[i]) i++;
  var p = a.slice(i), q = g.slice(i), V = /[aeiou]/;
  if(p.slice(1) === q || p === q.slice(1)) return true;
  if(p[0] === q[1] && p[1] === q[0] && p.slice(2) === q.slice(2)) return true;
  return p.slice(1) === q.slice(1) && V.test(p[0]) && V.test(q[0]);
}
function listening(o){
  var D = o.data, st = o.state, keys = ['part1', 'part2', 'part3', 'part4'].filter(function(k){ return D[k]; }), P = Player(o.sound), now = null;
  var F = Frame({back: o.back, backLabel: o.backLabel, name: o.name, level: o.level, finish: o.finish, moved: o.moved, show: show, parts: keys.map(function(k){ return {key: k, label: k.slice(4), total: D[k].items.length}; })});
  F.app.insertBefore(P.el, F.stage); F.app.classList.add('xl-' + o.pack);
  F.whole = function(){ var s = 0, m = 0; if(!keys.every(function(k){ return st.done[k]; })) return ''; keys.forEach(function(k){ s += st.done[k].score; m += st.done[k].max; }); return 'Whole paper: ' + s + ' out of ' + m + '.'; };
  function right(it){ var g = st.a[it.q]; return Array.isArray(it.answer) ? !!plain(g) && (it.answer.some(function(a){ return plain(a) === plain(g); }) || !!slip(it)) : g === it.answer; }
  /* B2 First doesn't take a mark off for a small spelling slip in Listening Part 2 (handbook, September 2026). C1 and C2 do. */
  function slip(it){ var g = plain(st.a[it.q]); if(o.pack !== 'b2' || !Array.isArray(it.answer) || !g || it.answer.some(function(a){ return plain(a) === g; })) return ''; return it.answer.filter(function(a){ return nearly(plain(a), g); })[0] || ''; }
  function has(it){ return !!String(st.a[it.q] || '').trim(); }
  function done(k){ return D[k].items.filter(has).length; }
  keys.forEach(function(k){ F.count(k, done(k), st.done[k]); });
  function show(k, stage){
    var p = D[k], qs = p.items.map(function(it){ return it.q; }), by = {}, box = {}, cur = null, res = st.done[k] || null, scr = null, A = null, V = null, host = el('div', 'xin lin'), wide = p.type === 'match' && p.tasks.length > 1;
    p.items.forEach(function(it){ by[it.q] = it; }); if(!o.moved){ st.at = k; o.save(); }
    P.reading(res ? 0 : READING[o.pack][k.slice(4) - 1]);
    if(now !== k){ now = k; P.set(p.sound); }
    stage.textContent = '';
    if(res){ V = Panes(stage, ['Script', 'Questions']); A = el('div', 'xin'); V.text.appendChild(A); V.qs.appendChild(host); scr = V.qs; script(); V.show(1); }
    else { stage.classList.add('one'); if(wide) stage.classList.add('lwide'); scr = el('div', 'xpage'); scr.appendChild(host); stage.appendChild(scr); }
    if(!res){ host.appendChild(el('h1', 'xpart', 'Part ' + k.slice(4))); var ru = el('div', 'xrub'); p.rubric.forEach(function(x){ rich(ru.appendChild(el('p')), x); }); host.appendChild(ru); }
    var ft = Foot(F, {qs: qs, check: check, again: again, go: go, state: function(q){ return res ? (right(by[q]) ? 'ok' : 'bad') : has(by[q]) ? 'on' : ''; }}), pickBox = null;
    function touch(q){ cur = q; o.save(); F.count(k, done(k), res); ft.sync(q); }
    function go(q){ cur = q; ft.sync(q); if(V) V.show(1); into(scr, box[q], res ? 'top' : ''); if(res) return; if(pickBox) pickBox(q); var i = box[q].querySelector('.lin1'); if(i) i.focus({preventScroll: true}); }
    function verdict(it, at, before){
      var g = String(st.a[it.q] || '').trim(), ok = right(it), d = el('div', 'xfb ' + (ok ? 'ok' : 'bad')), t = el('p', 'xv'), gap = Array.isArray(it.answer), ans = gap ? it.answer[0] : it.answer; if(before) t.appendChild(document.createTextNode(before));
      var sl = ok && gap ? slip(it) : ''; t.appendChild(el('b', null, ok ? 'Correct. ' : g ? 'Not quite. ' : 'Not answered. ')); if(!ok){ t.appendChild(document.createTextNode((g ? (gap ? 'You wrote ' : 'You chose ') + g + '. ' : '') + 'The answer is ')); t.appendChild(el('b', 'lans', ans)); t.appendChild(document.createTextNode('.')); }
      if(sl) t.appendChild(document.createTextNode('Check the spelling: ' + sl + '. A small slip like this doesn\'t usually lose the mark here.'));
      d.appendChild(t); d.appendChild(rich(el('p'), it.explain));
      var s = btn('xsee', 'Show me in the script'); s.addEventListener('click', function(){ var m = A.querySelector('[data-ev="' + it.q + '"]'); if(!m) return; V.show(0); requestAnimationFrame(function(){ into(V.text, m); m.classList.remove('flash'); void m.offsetWidth; m.classList.add('flash'); }); }); d.appendChild(s); at.appendChild(d);
    }
    function options(it, f){
      Object.keys(it.options).forEach(function(L){
        var l = el('label', 'xopt'), c = el('input'); c.type = 'radio'; c.name = 'x' + it.q; c.value = L; c.checked = st.a[it.q] === L; c.disabled = !!res;
        if(res){ if(L === it.answer) l.classList.add('right'); else if(c.checked) l.classList.add('wrong'); }
        c.addEventListener('change', function(){ st.a[it.q] = L; touch(it.q); }); l.appendChild(c); l.appendChild(el('b', 'xloz', L)); l.appendChild(el('span', null, it.options[L])); f.appendChild(l);
      });
      if(res) verdict(it, f);
    }
    function mc(it, at, intro){
      var f = el('fieldset', 'xq'), lg = el('legend'), s = el('span'); lg.appendChild(el('b', 'xno', String(it.q))); if(intro) s.appendChild(el('span', 'lsit', intro)); s.appendChild(document.createTextNode(it.stem)); lg.appendChild(s); f.appendChild(lg); box[it.q] = f; options(it, f); at.appendChild(f); return f;
    }
    function hear(i, name){ var b = btn('lthis', 'Play'); b.setAttribute('aria-label', 'Play ' + name); b.addEventListener('click', function(){ P.play(i); }); if(!(p.sound || []).length) b.hidden = true; return b; }

    if(p.type === 'extracts') p.extracts.forEach(function(x, i){
      var s = el('section', 'lex'), its = x.qs.map(function(q){ return by[q]; }), one = its.length === 1;
      if(!one){ var h = el('div', 'lexh'); h.appendChild(el('h2', 'lbx', x.name)); h.appendChild(hear(i, x.name)); s.appendChild(h); s.appendChild(el('p', 'lsit', x.intro)); }
      its.forEach(function(it){ var f = mc(it, s, one ? x.intro : ''); if(one){ s.classList.add('lone'); s.insertBefore(hear(i, x.name), f); } }); host.appendChild(s);
    });
    else if(p.type === 'mc') p.items.forEach(function(it){ mc(it, host); });
    else if(p.type === 'gaps') gaps(); else match();

    function gaps(){
      if(o.pack !== 'c2') host.appendChild(el('h2', 'ltitle', p.title));
      p.items.forEach(function(it){
        var r = el('div', 'lgl'), t = el('p'), g = el('span', 'lgap'), i = el('input', 'lin1'), n = el('b', 'lno', o.pack === 'c2' ? String(it.q) : '(' + it.q + ')'), a = it.after, end = /^[.,]/.exec(a); i.type = 'text'; i.autocomplete = 'off'; i.spellcheck = false; i.setAttribute('autocapitalize', 'off'); i.setAttribute('autocorrect', 'off'); i.maxLength = 60; i.value = st.a[it.q] || ''; i.setAttribute('aria-label', 'Question ' + it.q + '. ' + it.before + ' (gap) ' + it.after);
        t.appendChild(document.createTextNode(it.before + ' ')); if(o.pack === 'c2'){ g.appendChild(i); g.appendChild(n); } else { g.appendChild(n); g.appendChild(i); } if(end){ g.appendChild(el('span', 'lend', end[0])); a = a.slice(1); } t.appendChild(g); t.appendChild(document.createTextNode((end ? '' : ' ') + a)); r.appendChild(t); box[it.q] = r; host.appendChild(r);
        if(res){ i.readOnly = true; g.classList.add(right(it) ? 'ok' : 'bad'); verdict(it, r); return; }
        i.addEventListener('focus', function(){ cur = it.q; ft.sync(it.q); }); i.addEventListener('input', function(){ if(i.value.trim()) st.a[it.q] = i.value; else delete st.a[it.q]; touch(it.q); });
        i.addEventListener('keydown', function(e){ if(e.key !== 'Enter') return; e.preventDefault(); var x = qs[qs.indexOf(it.q) + 1]; if(x) go(x); });
      });
    }
    function match(){
      var two = el('div', p.tasks.length > 1 ? 'ltwo' : 'lonely'), act = null, draws = [], sheet = null;
      function task(T){ return p.tasks.filter(function(x){ return x.qs.indexOf(T) >= 0; })[0]; }
      p.tasks.forEach(function(T){
        var c = el('div', 'ltask'), g = el('div', 'lmt'), ol = el('div', 'lopts'), ul = el('div', 'lsp'); if(T.name){ c.appendChild(el('h2', 'ltk', T.name)); rich(c.appendChild(el('p', 'lld')), T.lead); }
        g.appendChild(ol); g.appendChild(ul); c.appendChild(g); two.appendChild(c); ol.setAttribute('role', 'group'); ol.setAttribute('aria-label', (T.name || 'Answers') + ', the list');
        function draw(){
          ol.textContent = ''; ul.textContent = ''; var Ls = Object.keys(T.options), mine = T.qs.indexOf(act) >= 0;
          Ls.forEach(function(L){
            var w = T.qs.filter(function(q){ return st.a[q] === L; })[0], b = el(res || phone.matches ? 'div' : 'button', 'lopt'); b.appendChild(el('b', 'xloz', L)); b.appendChild(el('span', null, T.options[L])); if(w && !res) b.classList.add('used');
            if(b.tagName === 'BUTTON'){ b.type = 'button'; b.dataset.l = L; b.setAttribute('aria-label', L + ', ' + T.options[L] + (w ? ', chosen for speaker ' + (T.qs.indexOf(w) + 1) : '')); if(w && w === act) b.classList.add('mine'); b.addEventListener('click', function(){ if(!mine) act = T.qs.filter(function(q){ return !st.a[q]; })[0] || T.qs[0]; put(act, L); }); }
            ol.appendChild(b);
          });
          T.qs.forEach(function(q, i){
            var r = el('div', 'lsr'), b = btn('lbox' + (q === act && !res ? ' act' : '')), v = st.a[q] || ''; r.appendChild(el('span', null, 'Speaker ' + (i + 1))); b.appendChild(el('i', null, v)); b.appendChild(el('b', null, String(q))); b.setAttribute('aria-label', 'Question ' + q + ', speaker ' + (i + 1) + ', ' + (v ? v + ' chosen' : 'choose a letter')); r.appendChild(b); box[q] = r; ul.appendChild(r);
            if(res){ b.disabled = true; b.classList.add(right(by[q]) ? 'ok' : 'bad'); return; }
            b.addEventListener('click', function(){ act = q; cur = q; ft.sync(q); redraw(q); if(phone.matches) tray(q, T, i); });
            b.addEventListener('keydown', function(e){ var L = e.key.toUpperCase(); if(e.metaKey || e.ctrlKey || e.altKey) return; if(T.options[L]){ e.preventDefault(); put(q, L, true); } else if(e.key === 'Backspace' || e.key === 'Delete'){ e.preventDefault(); delete st.a[q]; act = q; touch(q); redraw(q); } });
          });
        }
        draws.push(draw);
      });
      function redraw(f){ draws.forEach(function(d){ d(); }); if(f && box[f]) box[f].querySelector('button').focus({preventScroll: true}); }
      function put(q, L, keep){
        var T = task(q), old = T.qs.filter(function(x){ return st.a[x] === L; })[0];
        if(old === q && !keep) delete st.a[q]; else { if(old && old !== q) delete st.a[old]; st.a[q] = L; }
        if(sheet){ var s = sheet; sheet = null; s.close(); }
        var i = T.qs.indexOf(q), nx = st.a[q] ? T.qs.slice(i + 1).concat(T.qs.slice(0, i)).filter(function(x){ return !st.a[x]; })[0] : q; act = nx || q; touch(act); var f = document.activeElement && document.activeElement.dataset.l; redraw(keep || phone.matches ? act : 0);
        if(f && !keep){ var b = two.querySelectorAll('.lopts')[p.tasks.indexOf(T)].querySelector('[data-l="' + f + '"]'); if(b) b.focus({preventScroll: true}); }
      }
      function tray(q, T, i){
        var b = el('div', 'xsheetb'); if(T.lead) rich(b.appendChild(el('p', 'lld')), T.lead.replace(/^.*?choose from the list \(.*?\) /, '').replace(/^./, function(x){ return x.toUpperCase(); }));
        Object.keys(T.options).forEach(function(L){ var c = btn('xcard plain'), w = T.qs.filter(function(x){ return st.a[x] === L; })[0], t = el('span'); c.appendChild(el('b', 'xloz', L)); t.appendChild(document.createTextNode(T.options[L])); if(w){ t.appendChild(el('span', 'xused', w === q ? 'Chosen. Tap to take it out' : 'Chosen for speaker ' + (T.qs.indexOf(w) + 1))); c.classList.add(w === q ? 'mine' : 'used'); } c.appendChild(t); c.addEventListener('click', function(){ put(q, L); }); b.appendChild(c); });
        sheet = Sheet((T.name ? T.name + ', speaker ' : 'Speaker ') + (i + 1), b, function(){ sheet = null; });
      }
      act = qs.filter(function(q){ return !st.a[q]; })[0] || qs[0]; pickBox = function(q){ act = q; redraw(q); }; host.appendChild(two); redraw(); if(wide) host.appendChild(el('p', 'lboth', 'While you listen, you must complete both tasks.'));
      if(res) p.tasks.forEach(function(T, n){ var c = two.children[n], w = el('div', 'lwhy'); T.qs.forEach(function(q, i){ verdict(by[q], w, 'Speaker ' + (i + 1) + ' (' + q + '): '); }); c.appendChild(w); T.qs.forEach(function(q, i){ box[q] = w.children[i]; }); });
    }

    function script(){
      A.appendChild(el('h2', 'xpart', 'Script'));
      p.script.forEach(function(b){
        var s = el('div', 'lscr'), ev = p.items.filter(function(it){ return b.qs.indexOf(it.q) >= 0; }).map(function(it){ return {s: it.evidence, q: it.q}; }), names = b.lines.length > 1; if(b.name) s.appendChild(el('h3', 'lsn', b.name));
        b.lines.forEach(function(ln){ var h = el('div', 'xread'); o.paras(h, ln[1], ev); if(names && h.firstChild) h.firstChild.insertBefore(el('b', 'lwho', ln[0] + ': '), h.firstChild.firstChild); s.appendChild(h); }); A.appendChild(s);
      });
      Array.prototype.forEach.call(A.querySelectorAll('mark.rev'), function(m){ m.dataset.ev = m.querySelector('sup').textContent; });
    }
    function check(){
      var sc = 0, any = false; p.items.forEach(function(it){ if(has(it)) any = true; if(right(it)) sc++; }); st.done[k] = {score: sc, max: p.items.length}; o.save(); o.checked(k, {score: sc, max: p.items.length, any: any});
      F.count(k, done(k), st.done[k]); F.open(k);
    }
    function again(){ p.items.forEach(function(it){ delete st.a[it.q]; }); delete st.done[k]; o.save(); F.count(k, 0, null); F.open(k); }
    if(res) ft.done(res, k, host, host.firstChild); else ft.before();
    ft.sync(cur);
    scr.addEventListener('focusin', function(e){ qs.forEach(function(q){ if(box[q] && box[q].contains(e.target) && cur !== q){ cur = q; ft.sync(q); } }); });
  }
  phone.addEventListener('change', function(){ if(now && D[now].type === 'match' && !st.done[now]) F.open(now); });
  F.open(keys.indexOf(o.part) >= 0 ? o.part : keys.indexOf(st.at) >= 0 ? st.at : keys[0]);
  return P;
}
window.Exam = {reading: reading, uoe: uoe, full: full, listening: listening, Frame: Frame, Panes: Panes, into: into};
})();
