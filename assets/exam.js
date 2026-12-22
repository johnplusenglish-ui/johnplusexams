/* The exam screen: one bar for the parts, the text and the questions side by side (one at a time on a phone),
   and a foot with a chip for every question and one button. Used by the reading papers and by Use of English. */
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

/* parts: [{key, label, total}]. The caller fills the stage for a part and tells the frame what is answered. */
function Frame(o){
  var app = el('div', 'xapp'), bar = el('header', 'xbar'), stage = el('main', 'xstage'), foot = el('footer', 'xfoot'), now = null, tabs = {};
  stage.id = 'xmain';
  var back = el('a', 'xback'); back.href = o.back; back.setAttribute('aria-label', 'Back to my papers'); back.appendChild(el('span', 'xarrow', '\u2190')); back.appendChild(el('span', 'xbt', 'My papers'));
  var nm = el('div', 'xname'); nm.appendChild(el('b', null, o.name)); nm.appendChild(el('span', null, o.level));
  var tl = el('div', 'xtabs'); tl.setAttribute('role', 'tablist'); tl.setAttribute('aria-label', 'Parts of the paper');
  o.parts.forEach(function(p, i){
    var b = btn('xtab'); b.setAttribute('role', 'tab'); b.setAttribute('aria-controls', 'xmain'); var a = el('span', 'xtl'); a.appendChild(el('span', 'xpw', 'Part ')); a.appendChild(document.createTextNode(p.label));
    var c = el('span', 'xtc'); b.appendChild(a); b.appendChild(c); tabs[p.key] = {b: b, c: c, p: p};
    b.addEventListener('click', function(){ open(p.key); });
    b.addEventListener('keydown', function(e){ var d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if(!d) return; e.preventDefault(); var q = o.parts[(i + d + o.parts.length) % o.parts.length]; open(q.key); tabs[q.key].b.focus(); });
    tl.appendChild(b);
  });
  bar.appendChild(back); bar.appendChild(nm); bar.appendChild(tl);
  app.appendChild(bar); app.appendChild(stage); app.appendChild(foot);
  document.body.classList.add('x'); document.body.appendChild(app);
  function open(k){
    now = k;
    o.parts.forEach(function(p){ var on = p.key === k; tabs[p.key].b.setAttribute('aria-selected', on ? 'true' : 'false'); tabs[p.key].b.tabIndex = on ? 0 : -1; });
    stage.className = 'xstage'; o.show(k, stage, foot);
  }
  function count(k, done, res){
    var t = tabs[k]; t.b.classList.toggle('marked', !!res); t.b.classList.toggle('full', !res && done === t.p.total);
    t.c.textContent = res ? '\u2713 ' + res.score + '/' + res.max : done + '/' + t.p.total;
    t.b.setAttribute('aria-label', 'Part ' + t.p.label + ', ' + (res ? 'you scored ' + res.score + ' out of ' + res.max : done + ' of ' + t.p.total + ' answered'));
  }
  /* A badge in words, for parts that are written or spoken rather than marked. */
  function badge(k, text, cls, say){ var t = tabs[k]; t.c.textContent = text || ''; t.c.hidden = !text; t.b.classList.toggle('marked', cls === 'marked'); t.b.classList.toggle('full', cls === 'full'); t.b.setAttribute('aria-label', 'Part ' + t.p.label + (say ? ', ' + say : '')); }
  function after(k){ var i = o.parts.map(function(p){ return p.key; }).indexOf(k); return o.parts[i + 1] || null; }
  return {open: open, count: count, badge: badge, after: after, stage: stage, foot: foot, app: app, back: o.back, at: function(){ return now; }};
}

/* The foot: chips, then the button. state(q) gives '', 'on', 'ok' or 'bad'. */
function Foot(F, o){
  var f = F.foot; f.textContent = '';
  var chips = el('div', 'xchips' + (o.qs.length > 8 ? ' many' : '')), acts = el('div', 'xacts'), map = {}; chips.setAttribute('role', 'group'); chips.setAttribute('aria-label', 'Go to a question');
  o.qs.forEach(function(q){ var b = btn('xchip', String(q)); b.addEventListener('click', function(){ o.go(q); }); map[q] = b; chips.appendChild(b); });
  f.appendChild(chips); f.appendChild(acts);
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
  function done(res, key){
    acts.textContent = ''; var s = el('p', 'xscore'); s.setAttribute('role', 'status'); s.appendChild(el('span', null, 'You scored ')); s.appendChild(el('b', null, res.score + '/' + res.max)); acts.appendChild(s);
    var ag = btn('xbtn', 'Try again'); ag.addEventListener('click', o.again); acts.appendChild(ag);
    var nx = F.after(key), n = nx ? btn('xbtn main', 'Part ' + nx.label + ' \u2192') : el('a', 'xbtn main', 'Finish');
    if(nx) n.addEventListener('click', function(){ F.open(nx.key); }); else n.href = F.back;
    acts.appendChild(n);
  }
  return {sync: sync, before: before, done: done};
}

/* Text and questions: two panes that scroll on their own; on a phone, a switch shows one of them. */
function Panes(stage, names){
  stage.textContent = ''; stage.classList.add('two');
  var sw = el('div', 'xswitch'), a = el('section', 'xpane xtext'), b = el('section', 'xpane xqs'), bs = [];
  sw.setAttribute('role', 'group'); sw.setAttribute('aria-label', 'Show');
  a.tabIndex = b.tabIndex = -1; a.setAttribute('aria-label', names[0]); b.setAttribute('aria-label', names[1]);
  names.forEach(function(n, i){ var x = btn('xsw', n); x.addEventListener('click', function(){ show(i); }); bs.push(x); sw.appendChild(x); });
  function show(i){ stage.dataset.pane = i; bs.forEach(function(x, j){ x.setAttribute('aria-pressed', j === i ? 'true' : 'false'); }); }
  stage.appendChild(sw); stage.appendChild(a); stage.appendChild(b); show(0);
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
  p.appendChild(document.createTextNode(l + ' ')); p.appendChild(el('b', 'xnum', String(q))); p.appendChild(document.createTextNode(' ' + r)); return p;
}

/* ---------- a reading paper ---------- */
function reading(o){
  var D = o.data, st = o.state, keys = o.parts, id = o.id;
  var F = Frame({back: o.back, name: o.name, level: o.level, show: show, parts: keys.map(function(k){ return {key: k, label: k.slice(4), total: D[k].items.length}; })});
  function done(k){ return D[k].items.filter(function(it){ return st.a[it.q]; }).length; }
  keys.forEach(function(k){ F.count(k, done(k), st.done[k]); });
  function show(k, stage){
    var p = D[k], qs = p.items.map(function(it){ return it.q; }), by = {}, marks = p.marks || (p.type === 'match' ? 1 : 2), res = st.done[k] || null, cur = null, box = {}, active = function(){};
    st.at = k; o.save(); p.items.forEach(function(it){ by[it.q] = it; });
    var unit = o.pack === 'b2' ? 'sentence' : 'paragraph', gapped = p.type === 'gapped';
    var P = Panes(stage, [gapped ? 'Text and gaps' : 'Text', gapped ? (res ? 'Explanations' : unit.charAt(0).toUpperCase() + unit.slice(1) + 's') : 'Questions']);
    var A = P.text, B = P.qs, inA = el('div', 'xin'), inB = el('div', 'xin'); A.appendChild(inA); B.appendChild(inB);
    var kick = el('p', 'xkick'); kick.appendChild(el('b', null, 'Part ' + k.slice(4))); kick.appendChild(document.createTextNode(' ' + o.types[p.type] + ', ' + p.items.length * marks + ' marks')); inA.appendChild(kick);
    inA.appendChild(el('p', 'xrub', o.rubric(p))); inA.appendChild(el('h1', 'xtitle', p.title));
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
        var f = el('fieldset', 'xq'), lg = el('legend'); lg.appendChild(el('b', 'xnum', String(it.q))); lg.appendChild(el('span', null, it.stem)); f.appendChild(lg); box[it.q] = f;
        ['A', 'B', 'C', 'D'].forEach(function(L){
          var l = el('label', 'xopt'), c = el('input'); c.type = 'radio'; c.name = 'x' + it.q; c.value = L; c.checked = st.a[it.q] === L; c.disabled = !!res;
          if(res){ if(L === it.answer) l.classList.add('right'); else if(c.checked) l.classList.add('wrong'); }
          c.addEventListener('change', function(){ set(it.q, L); }); l.appendChild(c); l.appendChild(el('b', null, L)); l.appendChild(el('span', null, it.options[L])); f.appendChild(l);
        });
        if(res) verdict(it, f); inB.appendChild(f);
      });
    } else if(gapped) gaps(); else matching();

    function matching(){
      var labs = p.sections.map(function(s){ return s.label; }), hd = {};
      var jump = el('div', 'xjump'); jump.setAttribute('role', 'group'); jump.setAttribute('aria-label', 'Go to a section');
      p.sections.forEach(function(s){ var j = btn('xlet', s.label); j.setAttribute('aria-label', 'Go to section ' + s.label + (s.name ? ', ' + s.name : '')); j.addEventListener('click', function(){ into(A, hd[s.label], 'sec'); var y = hd[s.label]; A.scrollTo({top: A.scrollTop + y.getBoundingClientRect().top - A.getBoundingClientRect().top - 64, behavior: calm() ? 'auto' : 'smooth'}); }); jump.appendChild(j); });
      inA.appendChild(jump);
      p.sections.forEach(function(s){ var d = el('div', 'xsec'), h = el('h2'); h.appendChild(el('b', 'xnum', s.label)); if(s.name) h.appendChild(el('span', null, s.name)); d.appendChild(h); hd[s.label] = h; var b = el('div', 'xread'); o.paras(b, s.text, evs().filter(function(e){ return e.sec === s.label; })); tag(b); d.appendChild(b); inA.appendChild(d); });
      inB.appendChild(el('p', 'xlead', p.lead + ' ...'));
      p.items.forEach(function(it){
        var r = el('div', 'xq xrow'), t = el('p', 'xst'); t.id = 'xs' + it.q; t.appendChild(el('b', 'xnum', String(it.q))); t.appendChild(el('span', null, it.statement)); r.appendChild(t); box[it.q] = r;
        var g = el('div', 'xlets'); g.setAttribute('role', 'radiogroup'); g.setAttribute('aria-labelledby', t.id);
        labs.forEach(function(L){ var l = el('label', 'xlet'), c = el('input'); c.type = 'radio'; c.name = 'x' + it.q; c.value = L; c.checked = st.a[it.q] === L; c.disabled = !!res; if(res){ if(L === it.answer) l.classList.add('right'); else if(c.checked) l.classList.add('wrong'); } c.addEventListener('change', function(){ set(it.q, L); }); l.appendChild(c); l.appendChild(el('span', null, L)); g.appendChild(l); });
        r.appendChild(g); if(res) verdict(it, r); inB.appendChild(r);
      });
    }

    function gaps(){
      var ks = Object.keys(p.options), body = el('div', 'xread'), act = null, sheet = null; inA.appendChild(body);
      function where(L){ return qs.filter(function(q){ return st.a[q] === L; })[0]; }
      function draw(){
        o.paras(body, p.text, null, function(q, alone){
          var g = el(alone ? 'div' : 'span', 'xgap' + (alone ? ' block' : '')), L = st.a[q], it = by[q], ok = L === it.answer; box[q] = g;
          g.appendChild(el('b', 'xnum', String(q)));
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
          var c = btn('xcard'), u = where(L); c.appendChild(el('b', null, L)); var t = el('span'); t.appendChild(document.createTextNode(p.options[L]));
          if(u){ t.appendChild(el('span', 'xused', u === q ? 'In this gap. Tap to take it out' : 'In gap ' + u)); c.classList.add(u === q ? 'mine' : 'used'); }
          c.appendChild(t); c.setAttribute('aria-pressed', u === q ? 'true' : 'false'); c.addEventListener('click', function(){ place(L); }); host.appendChild(c);
        });
      }
      function tray(q){ var b = el('div', 'xsheetb'); b.appendChild(around(p.text, q)); list(b, q); sheet = Sheet('Gap ' + q + ': choose a ' + unit, b, function(){ sheet = null; }); }
      function cards(){
        inB.textContent = ''; box = box || {};
        if(res){ p.items.forEach(function(it){ var d = el('div', 'xq xrow'), t = el('p', 'xst'); t.appendChild(el('b', 'xnum', String(it.q))); t.appendChild(el('span', null, 'Gap ' + it.q)); d.appendChild(t); var v = verdict(it, d), s = v.querySelector('.xsee'), g = box[it.q]; var n = s.cloneNode(true); s.replaceWith(n); n.textContent = 'Show me the gap'; n.addEventListener('click', function(){ P.show(0); requestAnimationFrame(function(){ into(A, g); g.classList.remove('flash'); void g.offsetWidth; g.classList.add('flash'); }); }); inB.appendChild(d); it._row = d; });
          p.items.forEach(function(it){ box[it.q] = it._row; delete it._row; }); return; }
        var h = el('p', 'xlead'); h.appendChild(document.createTextNode('Which ' + unit + ' fits gap ')); h.appendChild(el('b', 'xnum', String(act))); inB.appendChild(h); list(inB, act);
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
    if(res) ft.done(res, k); else ft.before();
    ft.sync(cur);
    B.addEventListener('focusin', function(e){ if(gapped) return; qs.forEach(function(q){ if(box[q] && box[q].contains(e.target)) here(q); }); });
  }
  F.open(keys.indexOf(o.part) >= 0 ? o.part : keys.indexOf(st.at) >= 0 ? st.at : keys[0]);
}

/* ---------- Use of English: the paper engine draws and marks the parts; this puts them in the same frame ---------- */
function uoe(o){
  var paper = document.getElementById('paper'), t = window.__PAPER__.tests[0], keys = ['part1', 'part2', 'part3', 'part4'].filter(function(k){ return t[k]; }), results = {}, KEY = 'jpx-uoe-at-' + o.id;
  var sheets = {}; keys.forEach(function(k){ sheets[k] = paper.querySelector('.p-' + k); });
  var F = Frame({back: o.back, name: o.name, level: o.level, show: show, parts: keys.map(function(k){ return {key: k, label: k.slice(4), total: t[k].items.length}; })});
  function g(q){ return document.getElementById('g-' + q); }
  function has(k, q){ var x = g(q); return !!(x && (k === 'part1' ? x.textContent.trim() : x.value.trim())); }
  function n(k){ return t[k].items.filter(function(it){ return has(k, it.q); }).length; }
  keys.forEach(function(k){ F.count(k, n(k), null); });
  var ft = null, curq = null;
  window.addEventListener('uoe:part-checked', function(e){ results[e.detail.pk] = {score: e.detail.sub, max: e.detail.max, marks: e.detail.marks}; });
  F.stage.addEventListener('input', upd); F.stage.addEventListener('click', function(){ setTimeout(upd, 0); });
  function upd(){ var k = F.at(); if(results[k] && !t[k].items.some(function(it){ return /\bm[012]\b/.test(g(it.q).className); })) delete results[k]; F.count(k, n(k), results[k]); if(ft) ft.sync(curq); }
  function show(k, stage){
    try{ localStorage.setItem(KEY, k); }catch(e){}
    keys.forEach(function(x){ paper.appendChild(sheets[x]); });
    var p = t[k], sh = sheets[k], one = k !== 'part1', P = null; curq = null;
    if(!sh._split){
      sh._split = true; var h = sh.querySelector('.head h1, .head h2'); if(h){ h.textContent = 'Part ' + k.slice(4); }
      if(!one){ var l = el('div', 'ucol'), r = el('div', 'ucol2'), op = sh.querySelector('.opts'), ex = sh.querySelector('.exps'); while(sh.firstChild) l.appendChild(sh.firstChild); r.appendChild(op); r.appendChild(ex); sh.appendChild(l); sh.appendChild(r);
        p.items.forEach(function(it){ var s = g(it.q); s.setAttribute('role', 'button'); s.tabIndex = 0; function tap(){ pick(it); } s.addEventListener('click', tap); s.addEventListener('keydown', function(e){ if(e.key === 'Enter' || e.key === ' '){ e.preventDefault(); tap(); } }); }); }
    }
    stage.textContent = ''; stage.classList.add(one ? 'one' : 'uone'); stage.appendChild(sh); stage.scrollTop = 0;
    window.dispatchEvent(new Event('resize'));
    function pick(it){
      curq = it.q; ft.sync(it.q); if(results[k]) return;
      var row = sh.querySelector('.opt[data-q="' + it.q + '"]').closest('.orow');
      if(!phone.matches){ into(sh.querySelector('.ucol2'), row); row.classList.remove('flash'); void row.offsetWidth; row.classList.add('flash'); return; }
      var b = el('div', 'xsheetb'), S; b.appendChild(around(t.part1.text.replace('{{0}}', t.part1.example ? t.part1.example.options[t.part1.example.answer] : ''), it.q));
      ['A', 'B', 'C', 'D'].forEach(function(L){ var c = btn('xcard'), src = sh.querySelector('.opt[data-q="' + it.q + '"][data-l="' + L + '"]'); c.appendChild(el('b', null, L)); c.appendChild(el('span', null, it.options[L])); var on = src.getAttribute('aria-pressed') === 'true'; c.setAttribute('aria-pressed', on ? 'true' : 'false'); if(on) c.classList.add('mine'); c.addEventListener('click', function(){ src.click(); S.close(); setTimeout(upd, 0); }); b.appendChild(c); });
      S = Sheet('Gap ' + it.q, b);
    }
    ft = Foot(F, {qs: p.items.map(function(it){ return it.q; }),
      state: function(q){ var r = results[k]; if(r){ var i = p.items.map(function(it){ return it.q; }).indexOf(q), m = r.marks[i]; return m.full ? 'ok' : m.part ? 'half' : 'bad'; } return has(k, q) ? 'on' : ''; },
      go: function(q){ var x = g(q); curq = q; into(one || phone.matches ? stage : sh.querySelector('.ucol'), x); if(one && !results[k]) x.focus({preventScroll: true}); else if(!one) pick(p.items.filter(function(it){ return it.q === q; })[0]); ft.sync(q); },
      check: function(){ sh.querySelector('.pcheck').click(); marked(true); },
      again: function(){ var c = sh.querySelector('.pclear'); c.click(); c.click(); delete results[k]; F.count(k, 0, null); F.open(k); }});
    function marked(fresh){ var x = document.getElementById('ex-' + k); if(x){ x.open = true; } F.count(k, n(k), results[k]); ft.done(results[k], k); ft.sync(); if(fresh) into(one || phone.matches ? stage : sh.querySelector('.ucol2'), one || phone.matches ? x : x, 'top'); }
    if(results[k]) marked(false); else ft.before();
    ft.sync(null);
    if(!sh._foc){ sh._foc = true; sh.addEventListener('focusin', function(e){ var m = /^g-(\d+)$/.exec(e.target.id || ''); if(m){ curq = Number(m[1]); ft.sync(curq); } }); }
  }
  var at = null; try{ at = localStorage.getItem(KEY); }catch(e){}
  F.open(keys.indexOf(at) >= 0 ? at : keys[0]);
}
window.Exam = {reading: reading, uoe: uoe, Frame: Frame, Panes: Panes, into: into};
})();
