/* johnplusexams app: sign-in, My papers, the paper reader and My Mistakes.
   With Supabase configured in config.js it uses the real database; without it, it runs a local
   demo that keeps everything in this browser (for previewing before launch). */
(function(){
'use strict';
var CFG = window.JPX || {};
var LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname); /* a local preview always runs the demo */
var LIVE = !LOCAL && !!(CFG.supabaseUrl && CFG.supabaseAnonKey && window.supabase);
var sb = LIVE ? window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseAnonKey) : null;
var PAGE = document.body.getAttribute('data-page') || (document.getElementById('paper') ? 'app-paper' : '');
/* One entry per level on sale. The key is the pack: paper ids start with it ('c1-01') and the PDFs sit in its folder. */
var PACKS = {
  b2: {name: 'B2 First · Use of English', short: 'B2 Use of English', level: 'B2', page: '/pricing/', products: ['b2']},
  c1: {name: 'C1 Advanced · Use of English', short: 'C1 Use of English', level: 'C1', page: '/c1-use-of-english/', products: ['c1', 'c1-student', 'c1-teacher']},
  c2: {name: 'C2 Proficiency · Use of English', short: 'C2 Use of English', level: 'C2', page: '/pricing/', products: ['c2']}
};
/* b2 and c2 have no level page yet, so their page is pricing. */

function $(id){ return document.getElementById(id); }
function el(t, c, x){ var n = document.createElement(t); if(c) n.className = c; if(x != null) n.textContent = x; return n; }
function qs(k){ return new URLSearchParams(location.search).get(k); }
function showDemo(){ var d = $('demo-note'); if(d && !LIVE) d.hidden = false; }

/* ---------- data layer ---------- */
var LS = {
  get: function(k, d){ try{ var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; }catch(e){ return d; } },
  set: function(k, v){ try{ localStorage.setItem(k, JSON.stringify(v)); }catch(e){} }
};
var Demo = {
  user: function(){ return Promise.resolve(LS.get('jpx-demo-user', null)); },
  signIn: function(email){ LS.set('jpx-demo-user', {email: email, id: 'demo'}); return Promise.resolve({demo: true}); },
  signOut: function(){ try{ localStorage.removeItem('jpx-demo-user'); }catch(e){} return Promise.resolve(); },
  entitlements: function(){
    var exp = new Date(Date.now() + 365 * 864e5).toISOString();
    return Promise.resolve(Object.keys(PACKS).map(function(p){ return {product: p, expires_at: exp}; }));
  },
  index: function(pack){ return fetch('/private-demo/' + pack + '-index.json').then(function(r){ if(!r.ok) throw 0; return r.json(); }).catch(function(){ return []; }); },
  paper: function(id){ return fetch('/private-demo/' + id + '.json').then(function(r){ if(!r.ok) throw new Error('missing'); return r.json(); }); },
  attempts: function(){ return Promise.resolve(LS.get('jpx-demo-attempts', [])); },
  saveAttempt: function(a){ var l = LS.get('jpx-demo-attempts', []); a.created_at = new Date().toISOString(); l.push(a); LS.set('jpx-demo-attempts', l); return Promise.resolve(); },
  mistakes: function(){ return Promise.resolve(LS.get('jpx-demo-mistakes', []).filter(function(m){ return !m.resolved; })); },
  allMistakes: function(){ return Promise.resolve(LS.get('jpx-demo-mistakes', [])); },
  saveMarks: function(paperId, rows){
    var l = LS.get('jpx-demo-mistakes', []);
    rows.forEach(function(r){
      var m = l.find(function(x){ return x.paper_id === paperId && x.q === r.q; });
      if(r.ok){ if(m) m.resolved = true; return; }
      if(m){ m.given = r.given; m.part = r.part; m.resolved = false; m.updated_at = new Date().toISOString(); }
      else l.push({paper_id: paperId, part: r.part, q: r.q, given: r.given, resolved: false, updated_at: new Date().toISOString()});
    });
    LS.set('jpx-demo-mistakes', l); return Promise.resolve();
  },
  resolve: function(paperId, q){ var l = LS.get('jpx-demo-mistakes', []); l.forEach(function(m){ if(m.paper_id === paperId && m.q === q) m.resolved = true; }); LS.set('jpx-demo-mistakes', l); return Promise.resolve(); },
  pdf: function(path){ return Promise.resolve('/private-demo/pdf/' + path.split('/').pop()); },
  photo: function(path){ return Promise.resolve('/private-demo/' + path); },
  reviewer: function(){ return Promise.resolve(true); },
  notes: function(paperId){ return Promise.resolve(LS.get('jpx-demo-notes', []).filter(function(n){ return !paperId || n.paper_id === paperId; })); },
  setNote: function(n){ var l = LS.get('jpx-demo-notes', []).filter(function(x){ return !(x.paper_id === n.paper_id && x.q === n.q); }); n.updated_at = new Date().toISOString(); l.push(n); LS.set('jpx-demo-notes', l); return Promise.resolve(); },
  delNote: function(paperId, q){ LS.set('jpx-demo-notes', LS.get('jpx-demo-notes', []).filter(function(x){ return !(x.paper_id === paperId && x.q === q); })); return Promise.resolve(); },
  drafts: function(paperId){ return Promise.resolve(LS.get('jpx-demo-drafts', []).filter(function(d){ return d.paper_id === paperId; })); },
  draftStates: function(){ return Promise.resolve(LS.get('jpx-demo-drafts', [])); },
  saveDraft: function(d){ var l = LS.get('jpx-demo-drafts', []).filter(function(x){ return !(x.paper_id === d.paper_id && x.q === d.q); }); d.updated_at = new Date().toISOString(); l.push(d); LS.set('jpx-demo-drafts', l); return Promise.resolve(); }
};
var Live = {
  user: function(){ return sb.auth.getSession().then(function(r){ var s = r.data && r.data.session; return s ? {email: s.user.email, id: s.user.id} : null; }); },
  signIn: function(email){ return sb.auth.signInWithOtp({email: email, options: {emailRedirectTo: location.origin + '/app/'}}).then(function(r){ if(r.error) throw r.error; return r; }); },
  signOut: function(){ return sb.auth.signOut(); },
  entitlements: function(){ return sb.from('entitlements').select('product,expires_at').gt('expires_at', new Date().toISOString()).then(function(r){ if(r.error) throw r.error; return r.data; }); },
  index: function(pack){ return sb.from('paper_index').select('id,title,topics,sort,pdf_student,pdf_teacher').eq('pack', pack).order('sort').then(function(r){ if(r.error) throw r.error; return r.data; }); },
  paper: function(id){ return sb.from('papers').select('data').eq('id', id).maybeSingle().then(function(r){ if(r.error) throw r.error; if(!r.data) throw new Error('locked'); return r.data.data; }); },
  attempts: function(){ return sb.from('attempts').select('paper_id,part,score,max,created_at').order('created_at').then(function(r){ if(r.error) throw r.error; return r.data; }); },
  saveAttempt: function(a){ return Live.user().then(function(u){ a.user_id = u.id; return sb.from('attempts').insert(a); }); },
  allMistakes: function(){ return sb.from('mistakes').select('paper_id,part,q,given,resolved,updated_at').order('updated_at', {ascending: false}).then(function(r){ if(r.error) throw r.error; return r.data; }); },
  mistakes: function(){ return sb.from('mistakes').select('paper_id,part,q,given,updated_at').eq('resolved', false).order('updated_at', {ascending: false}).then(function(r){ if(r.error) throw r.error; return r.data; }); },
  saveMarks: function(paperId, rows){
    return Live.user().then(function(u){
      var wrong = rows.filter(function(r){ return !r.ok; }).map(function(r){ return {user_id: u.id, paper_id: paperId, part: r.part, q: r.q, given: r.given, resolved: false, updated_at: new Date().toISOString()}; });
      var right = rows.filter(function(r){ return r.ok; }).map(function(r){ return r.q; });
      var jobs = [];
      if(wrong.length) jobs.push(sb.from('mistakes').upsert(wrong, {onConflict: 'user_id,paper_id,q'}));
      if(right.length) jobs.push(sb.from('mistakes').update({resolved: true}).eq('paper_id', paperId).in('q', right));
      return Promise.all(jobs);
    });
  },
  resolve: function(paperId, q){ return sb.from('mistakes').update({resolved: true}).eq('paper_id', paperId).eq('q', q); },
  pdf: function(path, saveAs){ return sb.storage.from('pdfs').createSignedUrl(path, 3600, saveAs ? {download: saveAs} : undefined).then(function(r){ if(r.error) throw r.error; return r.data.signedUrl; }); },
  /* A speaking photo, from the same private bucket as the PDFs. */
  photo: function(path){ return Live.pdf(path); },
  /* Review mode is for the people listed in the reviewers table; the database decides, not this file. */
  reviewer: function(){ return sb.from('reviewers').select('email').limit(1).then(function(r){ return !r.error && !!(r.data && r.data.length); }).catch(function(){ return false; }); },
  notes: function(paperId){ var q = sb.from('review_notes').select('paper_id,q,part,status,note,updated_at'); if(paperId) q = q.eq('paper_id', paperId); return q.order('paper_id').order('q').then(function(r){ if(r.error) throw r.error; return r.data; }); },
  setNote: function(n){ n.updated_at = new Date().toISOString(); return sb.from('review_notes').upsert(n, {onConflict: 'paper_id,q'}).then(function(r){ if(r.error) throw r.error; }); },
  delNote: function(paperId, q){ return sb.from('review_notes').delete().eq('paper_id', paperId).eq('q', q).then(function(r){ if(r.error) throw r.error; }); },
  /* What a student has written in a writing paper: one row for each question, and q = 0 for the paper's timer. */
  drafts: function(paperId){ return sb.from('practice_drafts').select('paper_id,q,body,words,finished_at,self,meta,updated_at').eq('paper_id', paperId).then(function(r){ if(r.error) throw r.error; return r.data; }); },
  draftStates: function(){ return sb.from('practice_drafts').select('paper_id,q,words,finished_at').then(function(r){ if(r.error) throw r.error; return r.data; }); },
  saveDraft: function(d){ return Live.user().then(function(u){ d.user_id = u.id; d.updated_at = new Date().toISOString(); return sb.from('practice_drafts').upsert(d, {onConflict: 'user_id,paper_id,q'}); }).then(function(r){ if(r.error) throw r.error; }); }
};
var DB = LIVE ? Live : Demo;

function access(ents){
  var a = {};
  ents.forEach(function(e){
    Object.keys(PACKS).forEach(function(p){
      if(PACKS[p].products.indexOf(e.product) >= 0){
        a[p] = a[p] || {expires: e.expires_at};
        if(e.expires_at > a[p].expires) a[p].expires = e.expires_at;
      }
    });
  });
  return a;
}
function fmtDate(s){ try{ return new Date(s).toLocaleDateString('en-GB', {day: 'numeric', month: 'long', year: 'numeric'}); }catch(e){ return s; } }
function packOf(id){ return (id || '').split('-')[0]; }
/* What a paper is, from its id: 'c1-07' is Use of English, 'c1-w07' writing, 'c1-s07' speaking, 'c1-r07' reading. */
function kindOf(id){ var m = /-([wsr])\d+$/.exec(id || ''); return m ? {w: 'writing', s: 'speaking', r: 'reading'}[m[1]] : 'uoe'; }
function onlyKind(list, kind){ return (list || []).filter(function(p){ return kindOf(p.id) === kind; }); }

/* ---------- sign in ---------- */
function showSignIn(){
  $('signin').hidden = false; var dash = $('dash'); if(dash) dash.hidden = true;
  var f = $('signin-form'), msg = $('signin-msg');
  f.addEventListener('submit', function(e){
    e.preventDefault();
    var email = $('email').value.trim();
    if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)){ msg.hidden = false; msg.className = 'msg err'; msg.textContent = 'Check the email address and try again.'; $('email').focus(); return; }
    $('signin-btn').disabled = true;
    DB.signIn(email).then(function(r){
      if(r && r.demo){ location.reload(); return; }
      msg.hidden = false; msg.className = 'msg ok'; msg.textContent = 'Check your inbox: we sent a sign-in link to ' + email + '. It works once and opens your papers here.';
    }).catch(function(err){
      msg.hidden = false; msg.className = 'msg err'; msg.textContent = 'We could not send the link (' + ((err && err.message) || 'unknown error') + '). Wait a minute and try again.';
    }).then(function(){ $('signin-btn').disabled = false; });
  });
}

/* ---------- dashboard ---------- */
function best(attempts){
  var b = {};
  attempts.forEach(function(a){
    var k = a.paper_id + '|' + a.part;
    if(!b[k] || a.score / a.max > b[k].score / b[k].max) b[k] = a;
  });
  return b;
}
var PKS = ['part1', 'part2', 'part3', 'part4'];
var PARTNAMES = {part1: 'Multiple-choice cloze', part2: 'Open cloze', part3: 'Word formation', part4: 'Key word transformations'};
function pct(s, m){ return m ? Math.round(100 * s / m) : 0; }
/* Everything My papers shows for one level, worked out from the best attempt at each part. */
function summarise(pack, list, bp, all){
  var S = {pack: pack, papers: [], done: 0, started: 0, score: 0, max: 0, parts: {}, open: 0, fixed: 0, openBy: {part1: 0, part2: 0, part3: 0, part4: 0}};
  PKS.forEach(function(pk){ S.parts[pk] = {score: 0, max: 0, n: 0}; });
  list.forEach(function(p, i){
    var P = {row: p, n: i + 1, score: 0, max: 0, nparts: 0, parts: {}};
    PKS.forEach(function(pk){
      var x = bp[p.id + '|' + pk]; if(!x) return;
      P.parts[pk] = x; P.score += x.score; P.max += x.max; P.nparts++;
      S.parts[pk].score += x.score; S.parts[pk].max += x.max; S.parts[pk].n++;
    });
    if(P.nparts){ S.started++; S.score += P.score; S.max += P.max; }
    if(P.nparts === 4) S.done++;
    S.papers.push(P);
  });
  all.forEach(function(m){ if(packOf(m.paper_id) !== pack) return; if(m.resolved) S.fixed++; else { S.open++; if(S.openBy[m.part] != null) S.openBy[m.part]++; } });
  var tried = PKS.filter(function(pk){ return S.parts[pk].n; });
  S.weak = tried.length > 1 ? tried.slice().sort(function(x, y){ return S.parts[x].score / S.parts[x].max - S.parts[y].score / S.parts[y].max; })[0] : null;
  if(S.weak && pct(S.parts[S.weak].score, S.parts[S.weak].max) === 100) S.weak = null;
  return S;
}
/* ---------- Progress: one results sheet. Ink on paper, hairline rules, one blue for "you are here". ---------- */
var SVGNS = 'http://www.w3.org/2000/svg';
function svgEl(tag, at){ var e = document.createElementNS(SVGNS, tag); for(var k in at) e.setAttribute(k, at[k]); return e; }
var pgTip = null;
function tipShow(title, lines, x, y){
  if(!pgTip){ pgTip = el('div'); pgTip.id = 'pg-tip'; pgTip.hidden = true; document.body.appendChild(pgTip); window.addEventListener('scroll', tipHide, true); }
  pgTip.textContent = ''; pgTip.appendChild(el('b', null, title)); lines.forEach(function(l){ pgTip.appendChild(el('span', null, l)); });
  pgTip.hidden = false;
  var w = pgTip.offsetWidth, h = pgTip.offsetHeight;
  pgTip.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, x - w / 2)) + 'px';
  pgTip.style.top = (y - h - 12 < 8 ? y + 16 : y - h - 12) + 'px';
}
function tipHide(){ if(pgTip) pgTip.hidden = true; }
var PASS = 60; /* roughly the pass level, as a percentage */
function paperHref(P){ return '/app/paper.html?id=' + encodeURIComponent(P.row.id); }
function dayKey(d){ return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function pgSec(cls, title, sub){
  var s = el('section', 'pg-sec' + (cls ? ' ' + cls : '')), h = el('div', 'pg-h');
  s.setAttribute('aria-label', title); h.appendChild(el('h3', null, title)); if(sub) h.appendChild(el('span', null, sub)); s.appendChild(h);
  return s;
}

/* Up next: the one thing to do now. */
function pgNext(S){
  var c = el('section', 'pg-next'); c.setAttribute('aria-label', 'Up next');
  var P = S.papers.filter(function(x){ return x.nparts < 4; })[0], t = el('div', 'pg-next-t'), a = el('a', 'btn main');
  t.appendChild(el('span', 'pg-lab', 'Up next'));
  if(P){
    var miss = PKS.filter(function(pk){ return !P.parts[pk]; })[0];
    t.appendChild(el('h3', null, 'Paper ' + P.n + ' · ' + P.row.title));
    t.appendChild(el('p', null, P.nparts ? P.nparts + ' of 4 parts checked. Part ' + (PKS.indexOf(miss) + 1) + ' is next.' : 'Not started yet. Four parts, 30 questions.'));
    a.textContent = P.nparts ? 'Continue paper ' + P.n : 'Start paper ' + P.n; a.href = paperHref(P);
  } else {
    var low = S.papers.slice().sort(function(x, y){ return x.score / x.max - y.score / y.max; })[0];
    t.appendChild(el('h3', null, 'All papers finished'));
    t.appendChild(el('p', null, 'Your lowest score is Paper ' + low.n + ', ' + pct(low.score, low.max) + '%. Try it again to beat it.'));
    a.textContent = 'Open paper ' + low.n; a.href = paperHref(low);
  }
  c.appendChild(t); c.appendChild(a);
  return c;
}
/* The headline: average score on a 0 to 100 ruler, beside the score for each finished paper. */
function pgTop(S, fin, sc){
  var top = el('div', 'pg-top'), l = el('div', 'pg-score'), avg = S.max ? pct(S.score, S.max) : null;
  l.appendChild(el('span', 'pg-lab', 'Average score'));
  var big = el('p', 'pg-big');
  if(avg == null) big.appendChild(el('strong', null, 'No score yet'));
  else { big.appendChild(el('b', 'num', String(avg))); big.appendChild(el('span', null, '%')); }
  l.appendChild(big);
  var r = el('div', 'pg-ruler'); r.setAttribute('aria-hidden', 'true');
  var pass = el('i', 'pass'); pass.style.left = PASS + '%'; r.appendChild(pass);
  if(avg != null){ var me = el('i', 'me'); me.style.left = avg + '%'; r.appendChild(me); }
  [['0', 0], ['Pass ' + PASS, PASS], ['100', 100]].forEach(function(x){ var s = el('span', x[1] === 0 ? 'a' : x[1] === 100 ? 'z' : null, x[0]); s.style.left = x[1] + '%'; r.appendChild(s); });
  l.appendChild(r);
  var dl = el('p', 'pg-delta'), h = Math.min(5, Math.floor(sc.length / 2));
  if(h >= 1){
    var sum = function(a){ return a.reduce(function(x, y){ return x + y; }, 0); };
    var df = Math.round(sum(sc.slice(-h)) / h - sum(sc.slice(0, h)) / h), since = h === 1 ? ' since your first paper' : ' since your first ' + h + ' papers';
    dl.appendChild(el('b', df < 0 ? 'down' : null, df > 0 ? 'Up ' + df + (df === 1 ? ' point' : ' points') : df < 0 ? 'Down ' + (-df) + (df === -1 ? ' point' : ' points') : 'No change'));
    dl.appendChild(document.createTextNode(since + '.'));
  } else dl.textContent = S.max ? 'Across the parts you have checked so far.' : 'Check a part of any paper and your score shows here.';
  l.appendChild(dl); top.appendChild(l);
  var c = el('div', 'pg-chart'), hd = el('div', 'pg-h'); hd.appendChild(el('h3', null, 'Score by paper')); hd.appendChild(el('span', null, 'Finished papers, best attempt')); c.appendChild(hd);
  var tr = el('div', 'pg-trend'); c.appendChild(tr); top.appendChild(c);
  if(!fin.length){ tr.appendChild(el('p', 'pg-none', S.started ? 'Finish all four parts of a paper and it shows here.' : 'Each paper you finish adds a point to this graph.')); return top; }
  var lastW = 0;
  if(window.ResizeObserver) new ResizeObserver(function(){ var w = tr.clientWidth; if(w && Math.abs(w - lastW) > 1){ lastW = w; drawTrend(tr, S, fin); } }).observe(tr);
  else setTimeout(function(){ drawTrend(tr, S, fin); }, 0);
  return top;
}
function drawTrend(box, S, fin){
  box.textContent = '';
  var W = Math.max(280, box.clientWidth), H = 230, l = 30, rt = 16, t = 24, b = 28, n = S.papers.length;
  var INK = '#0B0D12', SOFT = '#6B7185', RULE = '#E3E6EC', SKY = '#2176FF';
  var pts = fin.map(function(P){ return {P: P, v: pct(P.score, P.max)}; });
  var lo = Math.min(40, Math.floor(Math.min.apply(null, pts.map(function(q){ return q.v; })) / 20) * 20);
  function X(i){ return l + (n === 1 ? (W - l - rt) / 2 : (i - 1) * (W - l - rt) / (n - 1)); }
  function Y(v){ return t + (100 - v) * (H - t - b) / (100 - lo); }
  var s = svgEl('svg', {viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': 'Score for each finished paper: ' + pts.map(function(q){ return 'Paper ' + q.P.n + ' ' + q.v + '%'; }).join(', ')});
  function txt(x, y, a, v, at){ var e = svgEl('text', Object.assign({x: x, y: y, 'text-anchor': a, fill: SOFT, 'font-size': 11.5, 'font-family': 'Inter,sans-serif'}, at || {})); e.textContent = v; s.appendChild(e); return e; }
  for(var v = lo; v <= 100; v += 20){ s.appendChild(svgEl('line', {x1: l, x2: W - rt, y1: Y(v), y2: Y(v), stroke: v === lo ? INK : RULE, 'stroke-width': 1})); txt(l - 8, Y(v) + 4, 'end', v); }
  if(lo < PASS){ s.appendChild(svgEl('line', {x1: l, x2: W - rt, y1: Y(PASS), y2: Y(PASS), stroke: SOFT, 'stroke-width': 1, 'stroke-dasharray': '2 4'})); txt(W - rt, Y(PASS) + 14, 'end', 'Pass, about ' + PASS + '%'); }
  var every = n > 24 ? 4 : n > 12 ? 2 : 1;
  for(var i = 1; i <= n; i += every) txt(X(i), H - 8, 'middle', i);
  var d = pts.map(function(q, i){ return (i ? 'L' : 'M') + X(q.P.n).toFixed(1) + ' ' + Y(q.v).toFixed(1); }).join(' '), last = pts[pts.length - 1];
  if(pts.length > 1) s.appendChild(svgEl('path', {d: d, fill: 'none', stroke: INK, 'stroke-width': 1.75, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', pathLength: 1, 'class': 'pg-tline'}));
  pts.forEach(function(q){ if(q !== last) s.appendChild(svgEl('circle', {cx: X(q.P.n), cy: Y(q.v), r: 3, fill: '#fff', stroke: INK, 'stroke-width': 1.75})); });
  s.appendChild(svgEl('circle', {cx: X(last.P.n), cy: Y(last.v), r: 5.5, fill: SKY, stroke: '#fff', 'stroke-width': 2}));
  txt(Math.max(l + 14, Math.min(X(last.P.n), W - rt - 14)), Y(last.v) - 13, 'middle', last.v + '%', {fill: INK, 'font-size': 13, 'font-weight': 600, 'font-family': 'Outfit,sans-serif'});
  var cross = svgEl('line', {y1: t, y2: H - b, stroke: INK, 'stroke-width': 1, visibility: 'hidden'}), hot = svgEl('circle', {r: 5.5, fill: SKY, stroke: '#fff', 'stroke-width': 2, visibility: 'hidden'});
  s.appendChild(cross); s.appendChild(hot);
  var hit = svgEl('rect', {x: l - 10, y: 0, width: W - l - rt + 20, height: H - b, fill: 'transparent'}); hit.style.cursor = 'pointer'; s.appendChild(hit);
  function near(e){ var bb = s.getBoundingClientRect(), mx = (e.clientX - bb.left) * W / bb.width, q0 = pts[0]; pts.forEach(function(q){ if(Math.abs(X(q.P.n) - mx) < Math.abs(X(q0.P.n) - mx)) q0 = q; }); return {q: q0, bb: bb}; }
  hit.addEventListener('pointermove', function(e){
    var r = near(e), q = r.q, bb = r.bb;
    cross.setAttribute('x1', X(q.P.n)); cross.setAttribute('x2', X(q.P.n)); cross.setAttribute('visibility', 'visible');
    hot.setAttribute('cx', X(q.P.n)); hot.setAttribute('cy', Y(q.v)); hot.setAttribute('visibility', 'visible');
    tipShow('Paper ' + q.P.n + ' · ' + q.v + '%', [q.P.row.title, q.P.score + ' of ' + q.P.max + ' marks'], bb.left + X(q.P.n) * bb.width / W, bb.top + Y(q.v) * bb.height / H);
  });
  hit.addEventListener('pointerleave', function(){ cross.setAttribute('visibility', 'hidden'); hot.setAttribute('visibility', 'hidden'); tipHide(); });
  hit.addEventListener('click', function(e){ location.href = paperHref(near(e).q.P); });
  box.appendChild(s);
}
function pgFacts(S, fin, sc, streak){
  var dl = el('dl', 'pg-facts'), bi = sc.length ? sc.indexOf(Math.max.apply(null, sc)) : -1;
  [['Papers finished', String(S.done), 'of ' + S.papers.length], ['Marks earned', String(S.score), 'of ' + S.max], ['Best paper', bi < 0 ? 'None yet' : sc[bi] + '%', bi < 0 ? '' : 'Paper ' + fin[bi].n], ['Day streak', String(streak), streak === 1 ? 'day' : 'days']].forEach(function(f){
    var d = el('div'); d.appendChild(el('dt', null, f[0])); var dd = el('dd'); dd.appendChild(el('b', 'num', f[1])); if(f[2]) dd.appendChild(el('span', null, f[2])); d.appendChild(dd); dl.appendChild(d);
  });
  return dl;
}
function pgSpark(vals){
  var s = svgEl('svg', {viewBox: '0 0 84 30', 'class': 'pg-spark', 'aria-hidden': 'true'});
  if(vals.length < 2) return s;
  var lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals); if(hi === lo){ lo -= 1; hi += 1; }
  function Y(v){ return 25 - (v - lo) * 20 / (hi - lo); }
  s.appendChild(svgEl('path', {d: vals.map(function(v, i){ return (i ? 'L' : 'M') + (4 + i * 74 / (vals.length - 1)).toFixed(1) + ' ' + Y(v).toFixed(1); }).join(' '), fill: 'none', stroke: '#0B0D12', 'stroke-width': 1.5, 'stroke-linejoin': 'round', 'stroke-linecap': 'round'}));
  s.appendChild(svgEl('circle', {cx: 78, cy: Y(vals[vals.length - 1]), r: 3, fill: '#2176FF', stroke: '#fff', 'stroke-width': 1.5}));
  return s;
}
function pgParts(S){
  var c = pgSec('pg-parts', 'Score by part', 'The mark on each bar is ' + PASS + '%, roughly the pass level');
  PKS.forEach(function(pk, j){
    var x = S.parts[pk], row = el('div', 'pg-part'), lab = el('div', 'pg-plab'), v = pct(x.score, x.max);
    lab.appendChild(el('b', null, 'Part ' + (j + 1))); lab.appendChild(el('span', null, PARTNAMES[pk]));
    if(S.weak === pk) lab.appendChild(el('span', 'chip some', 'Work on this first'));
    row.appendChild(lab);
    var tr = el('div', 'pg-track'), f = el('i'); f.style.width = (x.n ? Math.max(v, 1) : 0) + '%'; tr.appendChild(f); tr.appendChild(el('u')); row.appendChild(tr);
    row.appendChild(pgSpark(S.papers.filter(function(P){ return P.parts[pk]; }).map(function(P){ return pct(P.parts[pk].score, P.parts[pk].max); })));
    var pv = el('div', 'pg-pval');
    if(x.n){ pv.appendChild(el('b', 'num', v + '%')); pv.appendChild(el('span', 'num', x.score + ' of ' + x.max)); } else pv.appendChild(el('span', null, 'Not tried'));
    row.appendChild(pv);
    row.title = x.n ? x.score + ' out of ' + x.max + ' marks, from ' + x.n + (x.n === 1 ? ' paper' : ' papers') : 'Not tried yet';
    c.appendChild(row);
  });
  return c;
}
function pgMistakes(S){
  var tot = S.open + S.fixed, c = pgSec('pg-mk', 'My Mistakes', tot ? S.fixed + ' of ' + tot + ' fixed' : '');
  var top = el('p', 'pg-mk-n'); top.appendChild(el('b', 'num', String(S.open))); top.appendChild(el('span', null, 'still to fix')); c.appendChild(top);
  var ul = el('ul', 'pg-mlist');
  PKS.forEach(function(pk, j){ var li = el('li'); li.appendChild(el('span', null, 'Part ' + (j + 1) + ' · ' + PARTNAMES[pk])); li.appendChild(el('b', 'num', String(S.openBy[pk]))); ul.appendChild(li); });
  c.appendChild(ul);
  var go = el('a', 'btn', S.open ? 'Practise my mistakes' : 'Open My Mistakes'); go.href = '/app/mistakes.html?level=' + S.pack; c.appendChild(go);
  return c;
}
/* Days in a row with a part checked in this level, counting back from today (or yesterday). */
function practice(S, attempts){
  var per = {}, today = new Date(); today.setHours(0, 0, 0, 0);
  attempts.forEach(function(a){ if(!a.created_at || packOf(a.paper_id) !== S.pack) return; var k = dayKey(new Date(a.created_at)); per[k] = (per[k] || 0) + 1; });
  var streak = 0, s = new Date(today);
  if(!per[dayKey(s)]) s.setDate(s.getDate() - 1);
  while(per[dayKey(s)]){ streak++; s.setDate(s.getDate() - 1); }
  return {per: per, today: today, streak: streak};
}
function progressView(S, attempts){
  var pg = el('div', 'pg'), A = practice(S, attempts);
  if(!S.papers.length){ pg.appendChild(el('p', 'empty', 'Your papers will appear here.')); return pg; }
  var fin = S.papers.filter(function(P){ return P.nparts === 4; }), sc = fin.map(function(P){ return pct(P.score, P.max); });
  pg.appendChild(pgNext(S));
  var sh = el('section', 'sheet pg-sheet'); sh.setAttribute('aria-label', 'Your progress in ' + PACKS[S.pack].level);
  var hd = el('div', 'sheet-head'); hd.appendChild(el('h2', null, 'Progress')); hd.appendChild(el('span', 'lv', PACKS[S.pack].name)); sh.appendChild(hd);
  sh.appendChild(pgTop(S, fin, sc));
  sh.appendChild(pgFacts(S, fin, sc, A.streak));
  var two = el('div', 'pg-two'); two.appendChild(pgParts(S)); two.appendChild(pgMistakes(S)); sh.appendChild(two);
  pg.appendChild(sh);
  return pg;
}
function paperCard(P){
  var p = P.row, a = el('a', 'pcard'); a.href = '/app/paper.html?id=' + encodeURIComponent(p.id);
  var top = el('span', 'ptop'); top.appendChild(el('span', 'eyebrow', 'Paper ' + P.n));
  if(P.nparts === 4) top.appendChild(el('span', 'chip done', P.score + '/' + P.max));
  else if(P.nparts) top.appendChild(el('span', 'chip some', P.nparts + ' of 4 parts'));
  a.appendChild(top);
  a.appendChild(el('span', 't', p.title));
  a.appendChild(el('span', 'topics', p.topics || ''));
  var bars = el('div', 'bars4');
  PKS.forEach(function(pk, j){
    var x = P.parts[pk], w = el('div', 'bar4'), lab = 'Part ' + (j + 1);
    w.appendChild(el('span', null, lab)); w.appendChild(el('span', 'sc', x ? x.score + '/' + x.max : '\u00a0')); var i2 = el('i'); var bb = el('b'); bb.style.width = x ? (100 * x.score / x.max) + '%' : '0'; i2.appendChild(bb); w.appendChild(i2); bars.appendChild(w);
  });
  a.appendChild(bars);
  return a;
}
/* Joining or zipping several PDFs: the libraries load only when needed. */
var LIBS = {zip: 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js', pdf: 'https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/pdf-lib.min.js'};
function lib(k){
  if(k === 'zip' && window.JSZip) return Promise.resolve(window.JSZip);
  if(k === 'pdf' && window.PDFLib) return Promise.resolve(window.PDFLib);
  return new Promise(function(ok, no){ var sc = document.createElement('script'); sc.src = LIBS[k]; sc.onload = function(){ ok(k === 'zip' ? window.JSZip : window.PDFLib); }; sc.onerror = no; document.head.appendChild(sc); });
}
function saveBlob(blob, name){
  var u = URL.createObjectURL(blob), a = el('a'); a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(function(){ URL.revokeObjectURL(u); }, 60000);
}
/* The whole level as one book: every paper, then the answers and explanations. It sits in the same private
   folder as the papers' PDFs; the card shows only once the book is there. */
function bookCard(pack){
  /* The file name carries the edition: a new edition goes up beside the old one under the next number,
     then this line moves on. v2 was the first edition with the guide to the four parts; v3 follows John's
     review of the B2 papers (December 2026). */
  var BOOK_ED = {c1: 'v4', c2: 'v4'};  /* the newest edition of each book in Supabase; the rest are v3 */
  var path = pack + '/' + pack + '-use-of-english-book-' + (BOOK_ED[pack] || 'v3') + '.pdf', card = el('div', 'bookcard'); card.hidden = true;
  DB.pdf(path).then(function(){
    var pic = el('div', 'cover'), tx = el('div', 'tx');
    DB.pdf(pack + '/' + pack + '-book-cover.png').then(function(u){ var im = new Image(); im.alt = ''; im.onload = function(){ pic.appendChild(im); }; im.src = u; }).catch(function(){});
    pic.appendChild(el('span', 'lvl', PACKS[pack].level));
    tx.appendChild(el('h3', null, 'The ' + PACKS[pack].level + ' book'));
    tx.appendChild(el('p', 'muted', 'All ' + (BOOK[pack] || 'the') + ' papers in one PDF, with the answers and an explanation for every question at the back. Print it or keep it on a tablet.'));
    var b = el('button', 'btn main', 'Download the book'), msg = el('span', 'small muted'); b.type = 'button'; msg.setAttribute('aria-live', 'polite');
    b.addEventListener('click', function(){
      b.disabled = true; msg.textContent = 'Getting the book...';
      DB.pdf(path, 'johnplusexams-' + pack + '-use-of-english-book.pdf').then(function(u){ var a = el('a'); a.href = u; a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove(); msg.textContent = 'It is a big file, so give it a moment.'; })
        .catch(function(){ msg.textContent = 'The book could not be opened. Try again in a moment.'; }).then(function(){ b.disabled = false; });
    });
    var row = el('div', 'batch-row'); row.appendChild(b); row.appendChild(msg); tx.appendChild(row);
    card.appendChild(pic); card.appendChild(tx); card.hidden = false;
  }).catch(function(){});
  return card;
}
var BOOK = {b2: '30', c1: '30', c2: '30'};
/* One list of papers. Open a single PDF from its row, or tick several and download them together. */
function pdfPicker(S){
  var pack = S.pack, papers = S.papers.filter(function(P){ return P.row.pdf_student || P.row.pdf_teacher; });
  var box = el('div', 'picker'), boxes = [], kind = 'pdf_student';
  var top = el('label', 'pickall'), allc = el('input'); allc.type = 'checkbox';
  top.appendChild(allc); top.appendChild(el('span', null, 'Tick all ' + papers.length)); box.appendChild(top);
  var list = el('ol', 'picklist');
  papers.forEach(function(P){
    var p = P.row, li = el('li'), l = el('label'), c = el('input'); c.type = 'checkbox';
    c.addEventListener('change', sync);
    l.appendChild(c); l.appendChild(el('span', 'n', String(P.n))); l.appendChild(el('span', 't', p.title)); li.appendChild(l);
    var btns = el('span', 'pdfbtns');
    [['pdf_student', 'Paper'], ['pdf_teacher', 'Answers']].forEach(function(k){
      if(!p[k[0]]) return;
      var b = el('button', 'btn small', k[1]); b.type = 'button'; b.setAttribute('aria-label', k[1] + ' PDF for paper ' + P.n);
      b.addEventListener('click', function(){ b.disabled = true; DB.pdf(p[k[0]]).then(function(u){ window.open(u, '_blank', 'noopener'); }).catch(function(){ alertMsg('That PDF could not be opened. Try again in a moment.'); }).then(function(){ b.disabled = false; }); });
      btns.appendChild(b);
    });
    li.appendChild(btns); list.appendChild(li); boxes.push(c);
  });
  box.appendChild(list);
  allc.addEventListener('change', function(){ boxes.forEach(function(c){ c.checked = allc.checked; }); sync(); });
  /* The bar for the ticked papers */
  var bar = el('div', 'pickbar'), count = el('b', null, ''), msg = el('p', 'small muted'); msg.setAttribute('aria-live', 'polite');
  var which = el('div', 'batch-row'); which.setAttribute('role', 'radiogroup'); which.setAttribute('aria-label', 'Which PDFs');
  [['pdf_student', 'Papers'], ['pdf_teacher', 'Answers'], ['both', 'Both']].forEach(function(o, i){
    var b = el('button', 'btn small' + (i === 0 ? ' main' : ''), o[1]); b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', i === 0 ? 'true' : 'false');
    b.addEventListener('click', function(){ Array.prototype.forEach.call(which.querySelectorAll('button'), function(x){ x.classList.remove('main'); x.setAttribute('aria-checked', 'false'); }); b.classList.add('main'); b.setAttribute('aria-checked', 'true'); kind = o[0]; });
    which.appendChild(b);
  });
  var one = el('button', 'btn main', 'Download as one PDF'), zip = el('button', 'btn', 'Download as a ZIP'); one.type = zip.type = 'button';
  var act = el('div', 'batch-row'); act.appendChild(one); act.appendChild(zip);
  bar.appendChild(count); bar.appendChild(which); bar.appendChild(act); bar.appendChild(msg); box.appendChild(bar);
  function picked(){ return papers.filter(function(P, i){ return boxes[i].checked; }); }
  function sync(){
    var n = picked().length; bar.hidden = !n; count.textContent = n + (n === 1 ? ' paper ticked' : ' papers ticked');
    allc.checked = n === papers.length; allc.indeterminate = n > 0 && n < papers.length; msg.textContent = '';
  }
  function run(joined){
    var f = [];
    /* papers first, then answers: a joined PDF prints the class set in one go, answers at the end */
    (kind === 'both' ? ['pdf_student', 'pdf_teacher'] : [kind]).forEach(function(k){ picked().forEach(function(P){ if(P.row[k]) f.push({P: P, path: P.row[k], k: k}); }); });
    if(!f.length) return;
    var nums = f.map(function(x){ return x.P.n; }), lo = Math.min.apply(null, nums), hi = Math.max.apply(null, nums);
    var base = 'johnplusexams-' + pack + '-paper' + (lo === hi ? '-' + lo : 's-' + lo + '-' + hi) + (kind === 'both' ? '' : (kind === 'pdf_student' ? '-student' : '-answer-key'));
    one.disabled = zip.disabled = true; msg.textContent = 'Getting ' + f.length + (f.length === 1 ? ' PDF...' : ' PDFs...');
    Promise.all([lib(joined ? 'pdf' : 'zip')].concat(f.map(function(x){
      return DB.pdf(x.path).then(function(u){ return fetch(u); }).then(function(r){ if(!r.ok) throw new Error('fetch'); return r.arrayBuffer(); });
    }))).then(function(r){
      var L = r[0], bufs = r.slice(1);
      msg.textContent = joined ? 'Joining them into one file...' : 'Zipping...';
      if(joined){
        return L.PDFDocument.create().then(function(out){
          return bufs.reduce(function(chain, b){
            return chain.then(function(){ return L.PDFDocument.load(b); }).then(function(src){ return out.copyPages(src, src.getPageIndices()); }).then(function(pages){ pages.forEach(function(pg){ out.addPage(pg); }); });
          }, Promise.resolve()).then(function(){ return out.save(); });
        }).then(function(bytes){ saveBlob(new Blob([bytes], {type: 'application/pdf'}), base + '.pdf'); });
      }
      var z = new L();
      f.forEach(function(x, i){ z.file(pack + '-paper-' + String(x.P.n).padStart(2, '0') + (x.k === 'pdf_student' ? '-student' : '-answer-key') + '.pdf', bufs[i]); });
      return z.generateAsync({type: 'blob'}).then(function(b){ saveBlob(b, base + '.zip'); });
    }).then(function(){ msg.textContent = 'Done. Check your downloads.'; }).catch(function(e){ console.error(e); msg.textContent = 'Something went wrong. Try fewer papers, or try again in a moment.'; }).then(function(){ one.disabled = zip.disabled = false; });
  }
  one.addEventListener('click', function(){ run(true); }); zip.addEventListener('click', function(){ run(false); });
  sync();
  return box;
}
function levelPanel(S, acc, attempts, wlist, wstates, slist){
  var pack = S.pack, panel = el('div', 'stack');
  panel.appendChild(progressView(S, attempts));
  var sec = el('section'); sec.setAttribute('aria-label', PACKS[pack].name + ' papers');
  var ph = el('div', 'sheet-head'); ph.style.borderColor = 'var(--ink)';
  ph.appendChild(el('h2', null, 'Papers')); ph.appendChild(el('span', 'lv', 'Access until ' + fmtDate(acc[pack].expires))); sec.appendChild(ph);
  var list = el('div', 'paperlist');
  if(!S.papers.length) list.appendChild(el('p', 'empty', 'Your papers will appear here.'));
  S.papers.forEach(function(P){ list.appendChild(paperCard(P)); });
  sec.appendChild(list); panel.appendChild(sec);
  if(wlist && wlist.length) panel.appendChild(writingSection(pack, wlist, wstates || []));
  if(slist && slist.length) panel.appendChild(speakingSection(pack, slist, wstates || []));
  if(S.papers.some(function(P){ return P.row.pdf_student || P.row.pdf_teacher; })){
    var ps = el('section', 'sheet pdfs'); ps.setAttribute('aria-label', 'Print and download');
    var h = el('div', 'sheet-head'); h.style.borderColor = 'var(--ink)'; h.appendChild(el('h2', null, 'Print and download')); h.appendChild(el('span', 'lv', PACKS[pack].level)); ps.appendChild(h);
    ps.appendChild(bookCard(pack));
    ps.appendChild(el('h3', null, 'Single papers'));
    ps.appendChild(el('p', 'muted small', 'Each paper is four A4 pages, one part per page. The answers PDF has the key and the explanations. Tick a few to download them together.'));
    ps.appendChild(pdfPicker(S)); panel.appendChild(ps);
  }
  return panel;
}
function home(user){
  $('dash').hidden = false; $('who').textContent = user.email;
  $('signout').addEventListener('click', function(){ DB.signOut().then(function(){ location.href = '/'; }); });
  if(LIVE) DB.reviewer().then(function(yes){ var so = $('signout'); if(!yes || !so) return; var a = el('a', so.className, 'Review papers'); a.href = '/app/review.html'; so.parentNode.insertBefore(a, so); });
  Promise.all([DB.entitlements(), DB.attempts(), DB.allMistakes()]).then(function(r){
    var acc = access(r[0]), attempts = r[1], all = r[2], bp = best(attempts);
    var open = all.filter(function(m){ return !m.resolved; }).length;
    $('mcount').textContent = open ? '(' + open + ')' : '';
    var owned = Object.keys(PACKS).filter(function(p){ return acc[p]; });
    if(!owned.length){ $('noaccess').hidden = false; return; }
    return Promise.all([DB.draftStates().catch(function(){ return []; })].concat(owned.map(function(p){ return DB.index(p); }))).then(function(rr){
      var states = rr[0], lists = rr.slice(1), sums = {}, writing = {}, speaking = {}, tabs = $('lvtabs'), panel = $('lvpanel'), btns = {};
      owned.forEach(function(p, n){ sums[p] = summarise(p, onlyKind(lists[n], 'uoe'), bp, all); writing[p] = onlyKind(lists[n], 'writing'); speaking[p] = onlyKind(lists[n], 'speaking'); });
      function show(pack, focus){
        owned.forEach(function(p){ btns[p].setAttribute('aria-selected', p === pack ? 'true' : 'false'); btns[p].tabIndex = p === pack ? 0 : -1; });
        panel.textContent = ''; panel.setAttribute('aria-labelledby', 'lvtab-' + pack); tipHide(); panel.appendChild(levelPanel(sums[pack], acc, attempts, writing[pack], states, speaking[pack]));
        try{ localStorage.setItem('jpx-level', pack); }catch(e){}
        if(focus) btns[pack].focus();
      }
      owned.forEach(function(p, n){
        var S = sums[p], b = el('button', 'lvtab'); b.type = 'button'; b.id = 'lvtab-' + p; b.setAttribute('role', 'tab'); b.setAttribute('aria-controls', 'lvpanel');
        b.appendChild(el('b', null, PACKS[p].level)); b.appendChild(el('span', 'nm', PACKS[p].name.split(' · ')[0].replace(PACKS[p].level + ' ', '')));
        b.appendChild(el('span', 'pr', S.papers.length ? S.done + ' of ' + S.papers.length + ' done' : 'Coming soon'));
        var tr = el('i'); var f = el('u'); f.style.width = (S.papers.length ? 100 * S.done / S.papers.length : 0) + '%'; tr.appendChild(f); b.appendChild(tr);
        b.addEventListener('click', function(){ show(p); });
        b.addEventListener('keydown', function(e){
          var d = e.key === 'ArrowRight' ? 1 : (e.key === 'ArrowLeft' ? -1 : 0); if(!d) return;
          e.preventDefault(); show(owned[(n + d + owned.length) % owned.length], true);
        });
        btns[p] = b; tabs.appendChild(b);
      });
      tabs.hidden = owned.length < 2; $('lvwrap').hidden = false;
      var saved = null; try{ saved = localStorage.getItem('jpx-level'); }catch(e){}
      var last = attempts.length ? packOf(attempts[attempts.length - 1].paper_id) : null;
      show(owned.indexOf(saved) >= 0 ? saved : (owned.indexOf(last) >= 0 ? last : owned[0]));
    });
  }).catch(function(e){ $('lvwrap').hidden = false; $('lvpanel').appendChild(el('p', 'msg err', 'Your papers could not be loaded. Check your connection and refresh.')); console.error(e); });
}
function alertMsg(t){ var m = el('p', 'msg err', t); document.querySelector('main').prepend(m); setTimeout(function(){ m.remove(); }, 5000); }

/* ---------- paper reader ---------- */
function reader(user){
  var id = qs('id'), gate = $('gate');
  if(!user){ gate.innerHTML = ''; gate.appendChild(document.createTextNode('Sign in to open this paper. ')); var a = el('a', null, 'Sign in'); a.href = '/app/'; gate.appendChild(a); return; }
  var wantReview = qs('review') === '1';
  Promise.all([DB.paper(id), wantReview ? DB.reviewer() : false]).then(function(r0){
    if(r0[1]) return Promise.all([DB.notes(id), DB.index(packOf(id))]).then(function(r1){ return reviewPaper(id, r0[0], r1[0], onlyKind(r1[1], 'uoe')); });
    var data = r0[0];
    var pk = PACKS[packOf(id)] || {};
    data.slug = 'jpx-' + id;
    data.level = data.level || pk.level || packOf(id).toUpperCase();
    window.__PAPER__ = data;
    document.title = (data.tests[0] && data.tests[0].name ? data.tests[0].name + ' · ' : '') + (pk.short || 'Use of English') + ' · johnplusexams';
    gate.textContent = '';
    window.addEventListener('uoe:part-checked', function(e){
      var d = e.detail, items = d.test[d.pk].items;
      var any = d.marks.some(function(m){ return m && String(m.v || '').trim(); });
      if(!any) return; /* a part left blank is not an attempt */
      DB.saveAttempt({paper_id: id, part: d.pk, score: d.sub, max: d.max});
      var rows = [];
      items.forEach(function(it, i){
        var m = d.marks[i]; if(!m) return;
        if(!m.full && !String(m.v || '').trim()) return; /* left blank: not a mistake, just not done */
        rows.push({q: it.q, part: d.pk, given: d.pk === 'part1' ? ((it.options || {})[m.v] || String(m.v || '')) : String(m.v || ''), ok: !!m.full});
      });
      DB.saveMarks(id, rows);
    });
    var s = document.createElement('script'); s.src = '/assets/paper-engine.js?v=9a21da40'; document.body.appendChild(s);
  }).catch(function(){
    gate.innerHTML = '';
    gate.appendChild(document.createTextNode('This paper is part of a pack your account does not have yet. '));
    var pk = PACKS[packOf(id)] || PACKS.c1;
    var a = el('a', null, 'See the ' + pk.level + ' pack'); a.href = pk.page + '#pricing'; gate.appendChild(a);
  });
}

/* ---------- review mode: John checks a paper with the answers filled in and flags what needs changing ---------- */
var PARTNAME = {part1: 'Part 1', part2: 'Part 2', part3: 'Part 3', part4: 'Part 4'};
function reviewHref(id){ return '/app/paper.html?id=' + encodeURIComponent(id) + '&review=1'; }
function saver(st, job){
  /* Runs a save and says so; typing saves a moment after the last key. */
  var t = null;
  function run(){ st.textContent = 'Saving...'; job().then(function(){ st.textContent = 'Saved'; }).catch(function(){ st.textContent = 'Not saved. Check your connection.'; }); }
  return {now: function(){ clearTimeout(t); run(); }, soon: function(){ clearTimeout(t); st.textContent = ''; t = setTimeout(run, 700); }};
}
function reviewPaper(id, data, notes, index){
  var pack = packOf(id), pk = PACKS[pack] || {}, gate = $('gate'), by = {};
  notes.forEach(function(n){ by[n.q] = n; });
  var pos = index.map(function(p){ return p.id; }).indexOf(id), next = index[pos + 1], row = index[pos] || {};
  data.slug = 'jpx-review-' + id; data.level = data.level || pk.level || pack.toUpperCase(); data.review = true;
  window.__PAPER__ = data;
  document.title = 'Review · ' + (pk.level || '') + ' paper ' + (pos + 1) + ' · johnplusexams';
  var bar = document.querySelector('.jpx-bar');
  if(bar){ bar.textContent = ''; var back = el('a', null, '← All papers'); back.href = '/app/review.html#' + pack; bar.appendChild(back); var cnt = el('span', 'rvcount'); bar.appendChild(cnt); }
  function count(){ var n = Object.keys(by).filter(function(q){ return q !== '0' && by[q].status === 'flag'; }).length; if(cnt) cnt.textContent = n ? n + (n === 1 ? ' question' : ' questions') + ' to change' : 'Nothing marked yet'; }
  gate.textContent = ''; gate.className = 'jpx-gate rvhead';
  gate.appendChild(el('b', null, 'Review: ' + (pk.level || '') + ' paper ' + (pos + 1) + ' of ' + index.length));
  gate.appendChild(el('span', null, row.title || ''));
  /* A question is unmarked, marked for changing ('flag'), or dealt with ('fixed': the change has been made;
     the note stays as a record and the question drops off the list of changes). */
  window.__REVIEW__ = {item: function(box, part, it){
    var q = it.q, n = by[q], w = el('div', 'rv'), b = el('button', 'btn', 'Needs changing'), d = el('button', 'btn', 'Dealt with'), ta = document.createElement('textarea'), st = el('span', 'st'), tag = el('span', 'rvdone', 'Dealt with'), was = el('p', 'rvwas');
    b.type = d.type = 'button'; st.setAttribute('role', 'status'); ta.placeholder = 'What should change? You can leave this empty.'; ta.setAttribute('aria-label', 'What should change in question ' + q);
    var state = n && (n.status === 'flag' || n.status === 'fixed') ? n.status : ''; ta.value = n ? (n.note || '') : '';
    var sv = saver(st, function(){ return state ? DB.setNote({paper_id: id, q: q, part: part, status: state, note: ta.value.trim()}) : DB.delNote(id, q); });
    function paint(){
      b.setAttribute('aria-pressed', state === 'flag' ? 'true' : 'false'); b.textContent = state === 'fixed' ? 'Mark it again' : 'Needs changing';
      d.hidden = state !== 'flag'; ta.hidden = state !== 'flag'; tag.hidden = state !== 'fixed';
      was.hidden = !(state === 'fixed' && ta.value.trim()); was.textContent = 'Your note: ' + ta.value.trim();
      box.parentNode.classList.toggle('flag', state === 'flag'); box.parentNode.classList.toggle('fixed', state === 'fixed');
    }
    function set(v){ state = v; if(v) by[q] = {q: q, status: v}; else delete by[q]; paint(); count(); sv.now(); }
    b.addEventListener('click', function(){ set(state === 'flag' ? '' : 'flag'); if(state === 'flag') ta.focus(); });
    d.addEventListener('click', function(){ set('fixed'); });
    ta.addEventListener('input', function(){ sv.soon(); });
    w.appendChild(tag); w.appendChild(b); w.appendChild(d); w.appendChild(st); w.appendChild(was); w.appendChild(ta); box.appendChild(w); paint();
  }};
  /* The end of the paper: a note on the whole paper, then on to the next one. */
  var end = el('div', 'sheet rvend'), whole = by[0] || {}, done = whole.status === 'done';
  end.appendChild(el('h2', null, 'The whole paper'));
  var ta = document.createElement('textarea'), st = el('span', 'st'); st.setAttribute('role', 'status');
  ta.placeholder = 'Anything about the paper as a whole? You can leave this empty.'; ta.setAttribute('aria-label', 'Note on the whole paper'); ta.value = whole.note || '';
  function saveWhole(){ return DB.setNote({paper_id: id, q: 0, part: '', status: done ? 'done' : 'open', note: ta.value.trim()}); }
  var sv = saver(st, saveWhole); ta.addEventListener('input', function(){ sv.soon(); });
  var rowb = el('div', 'rv'), ok = el('button', 'btn main', next ? 'Checked. Next paper' : 'Checked. Back to the list'), skip = el('a', 'btn', next ? 'Skip to the next paper' : 'Back to the list');
  ok.type = 'button'; skip.href = next ? reviewHref(next.id) : '/app/review.html#' + pack;
  ok.addEventListener('click', function(){ done = true; ok.disabled = true; st.textContent = 'Saving...'; saveWhole().then(function(){ location.href = skip.href; }).catch(function(){ ok.disabled = false; st.textContent = 'Not saved. Check your connection.'; }); });
  end.appendChild(ta); rowb.appendChild(ok); rowb.appendChild(skip); rowb.appendChild(st); end.appendChild(rowb);
  if(done) end.appendChild(el('p', 'st', 'You have already marked this paper as checked.'));
  var paper = $('paper'); paper.parentNode.insertBefore(end, paper.nextSibling);
  count();
  var s = document.createElement('script'); s.src = '/assets/paper-engine.js?v=9a21da40'; document.body.appendChild(s);
}

function reviewPage(user){
  var box = $('rvlist'), sum = $('rvsum');
  if(!user){ box.textContent = ''; var p0 = el('p', 'empty', 'Sign in to open this page. '); var a0 = el('a', null, 'Sign in'); a0.href = '/app/'; p0.appendChild(a0); box.appendChild(p0); return; }
  DB.reviewer().then(function(yes){
    if(!yes){ box.textContent = ''; box.appendChild(el('p', 'empty', 'This page is for checking papers before they go out. Your account does not have it.')); return; }
    var packs = Object.keys(PACKS);
    return Promise.all([DB.notes()].concat(packs.map(function(p){ return DB.index(p); }))).then(function(r){
      var notes = r[0], by = {}, total = 0, checked = 0, flags = 0, fixed = 0, lines = [];
      notes.forEach(function(n){ (by[n.paper_id] = by[n.paper_id] || []).push(n); });
      box.textContent = '';
      var groups = [];
      packs.forEach(function(p, i){ ['uoe', 'writing', 'speaking'].forEach(function(k){ groups.push({p: p, k: k, w: k === 'writing', s: k === 'speaking', list: onlyKind(r[i + 1], k)}); }); });
      groups.forEach(function(G){
        var p = G.p, W = G.w, SP = G.s, list = G.list; if(!list.length) return;
        var sec = el('section', 'rvlevel'); sec.id = W ? p + '-writing' : (SP ? p + '-speaking' : p); var h = el('h2', null, PACKS[p].level + (W ? ' Writing' : (SP ? ' Speaking' : ''))), hc = el('span', 'muted'); h.appendChild(hc); sec.appendChild(h);
        var ol = el('ol', 'rvrows'), c = 0, lvFlags = [];
        list.forEach(function(row, k){
          var ns = by[row.id] || [], fl = ns.filter(function(n){ return n.q !== 0 && n.status === 'flag'; }), whole = ns.filter(function(n){ return n.q === 0; })[0];
          var fx = ns.filter(function(n){ return n.q !== 0 && n.status === 'fixed'; });
          var isDone = !!(whole && whole.status === 'done'); total++; if(isDone){ checked++; c++; } flags += fl.length; fixed += fx.length; lvFlags = lvFlags.concat(fl);
          var li = el('li'), a = el('a', null); a.href = W ? writingHref(row.id, true) : (SP ? speakingHref(row.id, true) : reviewHref(row.id));
          a.appendChild(el('span', 'n', String(k + 1))); a.appendChild(el('span', 't', row.title));
          var chips = el('span', 'chips');
          if(fl.length) chips.appendChild(el('span', 'chip flag', fl.length + ' to change'));
          if(fx.length) chips.appendChild(el('span', 'chip done', fx.length + ' dealt with'));
          chips.appendChild(el('span', 'chip ' + (isDone ? 'done' : 'todo'), isDone ? 'Checked' : (ns.length ? 'Started' : 'Not checked')));
          a.appendChild(chips); li.appendChild(a); ol.appendChild(li);
          var out = [];
          fl.sort(function(x, y){ return x.q - y.q; }).forEach(function(n){ out.push('  ' + (W ? 'Question ' + n.q : (SP ? 'Part ' + n.q : (PARTNAME[n.part] || n.part) + ', question ' + n.q)) + ': ' + (n.note || 'needs changing (no note)')); });
          if(whole && whole.note) out.push('  Whole paper: ' + whole.note);
          if(out.length) lines.push(PACKS[p].level + (W ? ' writing paper ' : (SP ? ' speaking test ' : ' paper ')) + (k + 1) + ' (' + row.id + '), ' + row.title + '\n' + out.join('\n'));
        });
        hc.textContent = ' ' + c + ' of ' + list.length + ' checked';
        if(lvFlags.length){
          /* When the papers session has made the changes: clear a whole level's list in one go (second press confirms). */
          var all = el('button', 'btn small rvall', 'Mark all ' + lvFlags.length + ' as dealt with'), lab = all.textContent; all.type = 'button';
          all.addEventListener('click', function(){
            if(!all.dataset.sure){ all.dataset.sure = '1'; all.textContent = 'Press again to confirm'; setTimeout(function(){ delete all.dataset.sure; if(!all.disabled) all.textContent = lab; }, 4000); return; }
            all.disabled = true; all.textContent = 'Saving...';
            Promise.all(lvFlags.map(function(n){ return DB.setNote({paper_id: n.paper_id, q: n.q, part: n.part, status: 'fixed', note: n.note || ''}); }))
              .then(function(){ location.hash = sec.id; location.reload(); }).catch(function(){ all.disabled = false; all.textContent = 'Not saved. Try again'; });
          });
          h.appendChild(all);
        }
        sec.appendChild(ol); box.appendChild(sec);
      });
      sum.hidden = false; sum.textContent = '';
      sum.appendChild(el('p', 'big', checked + ' of ' + total + ' papers checked'));
      sum.appendChild(el('p', 'muted', (flags ? flags + (flags === 1 ? ' question' : ' questions') + ' marked for changing.' : (fixed ? 'Nothing left to change.' : 'Nothing marked for changing yet.')) + (fixed ? ' ' + fixed + ' dealt with.' : '')));
      if(lines.length){
        var out = $('rvout'); out.hidden = false;
        var ta = $('rvtext'); ta.value = lines.join('\n\n');
        $('rvcopy').addEventListener('click', function(){
          var b = this, okay = function(){ b.textContent = 'Copied'; setTimeout(function(){ b.textContent = 'Copy the list'; }, 2000); };
          if(navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(ta.value).then(okay, function(){ ta.select(); });
          else { ta.select(); try{ document.execCommand('copy'); okay(); }catch(e){} }
        });
      }
      if(location.hash){ var t = document.getElementById(location.hash.slice(1)); if(t) t.scrollIntoView(); }
    });
  }).catch(function(e){ box.textContent = ''; box.appendChild(el('p', 'msg err', 'The review list could not be loaded. Check your connection and refresh.')); console.error(e); });
}

/* ---------- My Mistakes ---------- */
var CONTR = [[/\bcan't\b/g, 'cannot'], [/\bwon't\b/g, 'will not'], [/n't\b/g, ' not'], [/'ll\b/g, ' will'], [/'ve\b/g, ' have'], [/'re\b/g, ' are'], [/'m\b/g, ' am']];
function norm(s){ s = String(s || '').toLowerCase().replace(/[‘’]/g, "'").replace(/\|/g, ' '); CONTR.forEach(function(c){ s = s.replace(c[0], c[1]); }); return s.replace(/[.,!?;:]/g, ' ').replace(/\s+/g, ' ').trim(); }
/* 'd is had or would, and only the sentence says which, so both are tried and the better mark counts. */
function dForms(s){
  s = String(s || '').replace(/[‘’]/g, "'");
  var n = Math.min((s.match(/'d\b/gi) || []).length, 3), out = [];
  for(var m = 0; m < (1 << n); m++){ var k = 0; out.push(s.replace(/'d\b/gi, function(x){ var w = k < n ? ((m >> k) & 1 ? ' would' : ' had') : ' had'; k++; return w; })); }
  return out;
}
function same(a, v){ var A = dForms(a).map(norm); return dForms(v).some(function(x){ return A.indexOf(norm(x)) >= 0; }); }
function accepted(pk, it){
  if(pk === 'part1') return [it.options[it.answer]];
  if(pk === 'part4') return [it.answer].concat(it.alts || []);
  return Array.isArray(it.answer) ? it.answer : [it.answer];
}
function sentenceFor(text, q, items, pk){
  var paras = text.split(/\n\n/), tag = '{{' + q + '}}', para = paras.find(function(p){ return p.indexOf(tag) >= 0; }) || '';
  var parts = para.split(/(?<=[.!?])\s+(?=[A-Z'"])/), s = parts.find(function(x){ return x.indexOf(tag) >= 0; }) || para;
  return s.replace(/\{\{(\d+)\}\}/g, function(m, n){
    if(String(n) === String(q)) return m;
    var o = items.find(function(x){ return String(x.q) === n; });
    if(!o) return '';
    return pk === 'part1' ? o.options[o.answer] : (Array.isArray(o.answer) ? o.answer[0] : o.answer);
  });
}
/* What a mistake was testing, in a few words, so repeated slips of one kind show up as a weak spot. */
function topicOf(pk, it){
  var t = pk === 'part3' ? String(it.change || '').split(',')[0] : (pk === 'part4' ? 'transformations' : String(it.category || ''));
  t = t.trim() || 'other';
  return t.charAt(0).toUpperCase() + t.slice(1);
}
function mistakesPage(user){
  var list = $('mlist');
  if(!user){ list.innerHTML = ''; var p = el('p', 'empty'); p.appendChild(document.createTextNode('Sign in to see your mistakes. ')); var a = el('a', null, 'Sign in'); a.href = '/app/'; p.appendChild(a); list.appendChild(p); return; }
  DB.allMistakes().then(function(all){
    var ms = all.filter(function(m){ return !m.resolved; }), fixed = all.length - ms.length;
    if(!all.length){ list.innerHTML = ''; list.appendChild(el('p', 'empty', 'No mistakes to fix. Check a part of any paper and anything you get wrong will appear here.')); return; }
    var ids = Array.from(new Set(ms.map(function(m){ return m.paper_id; })));
    return Promise.all(ids.map(function(i){ return DB.paper(i).then(function(d){ return [i, d]; }).catch(function(){ return [i, null]; }); })).then(function(pairs){
      var papers = {}; pairs.forEach(function(p){ papers[p[0]] = p[1]; });
      /* keep only mistakes whose paper and question can still be opened */
      var rows = [];
      ms.forEach(function(m){
        var paper = papers[m.paper_id]; if(!paper) return;
        var t = paper.tests[0], p = t[m.part], it = p && p.items.find(function(x){ return x.q === m.q; }); if(!it) return;
        rows.push({m: m, t: t, p: p, it: it, level: packOf(m.paper_id), topic: topicOf(m.part, it), done: false});
      });
      var want = (qs('level') || '').toLowerCase();
      var F = {level: rows.some(function(r){ return r.level === want; }) ? want : 'all', part: 'all', topic: 'all'};
      var sum = $('msum'), weak = $('mweak'), filt = $('mfilter');
      function left(){ return rows.filter(function(r){ return !r.done; }); }
      function match(r, skip){
        return !r.done && (skip === 'level' || F.level === 'all' || r.level === F.level) && (skip === 'part' || F.part === 'all' || r.m.part === F.part)
          && (skip === 'topic' || F.topic === 'all' || r.m.part + '|' + r.topic === F.topic);
      }
      function chip(label, n, on, fn){
        var b = el('button', 'btn small' + (on ? ' main' : ''), label + ' (' + n + ')'); b.type = 'button'; b.setAttribute('aria-pressed', on ? 'true' : 'false');
        b.addEventListener('click', fn); return b;
      }
      function summary(){
        var todo = left().length, got = fixed + rows.length - todo, total = todo + got;
        sum.textContent = ''; sum.hidden = false;
        var line = el('p', 'msum-line'); line.appendChild(el('b', null, String(todo))); line.appendChild(document.createTextNode(todo === 1 ? ' mistake to fix' : ' mistakes to fix'));
        line.appendChild(el('span', 'muted', '  ·  ' + got + ' fixed so far'));
        sum.appendChild(line);
        var tr = el('div', 'track'); tr.setAttribute('role', 'img'); tr.setAttribute('aria-label', got + ' of ' + total + ' mistakes fixed');
        var f = el('b'); f.style.width = (total ? 100 * got / total : 0) + '%'; tr.appendChild(f); sum.appendChild(tr);
      }
      function weakSpots(){
        weak.textContent = '';
        var c = {}; left().forEach(function(r){ if(r.m.part === 'part4' || (F.level !== 'all' && r.level !== F.level)) return; var k = r.m.part + '|' + r.topic; c[k] = (c[k] || 0) + 1; });
        var top = Object.keys(c).filter(function(k){ return c[k] > 1 || k === F.topic; }).sort(function(x, y){ return c[y] - c[x]; }).slice(0, 6);
        weak.hidden = !top.length; if(!top.length){ F.topic = 'all'; return; }
        weak.appendChild(el('h2', null, 'Your weak spots'));
        weak.appendChild(el('p', 'muted small', 'The kinds of question you miss most often. Pick one to practise just those.'));
        var row = el('div', 'cta');
        top.forEach(function(k){
          var bits = k.split('|');
          row.appendChild(chip(bits[1] + ' · ' + bits[0].replace('part', 'Part '), c[k], F.topic === k, function(){ F.topic = F.topic === k ? 'all' : k; draw(); }));
        });
        weak.appendChild(row);
      }
      function filters(){
        filt.textContent = '';
        var levels = Array.from(new Set(left().map(function(r){ return r.level; }))).sort();
        if(levels.length > 1){
          var g = el('div', 'cta'); g.setAttribute('role', 'group'); g.setAttribute('aria-label', 'Level');
          g.appendChild(chip('All levels', left().filter(function(r){ return match(r, 'level'); }).length, F.level === 'all', function(){ F.level = 'all'; F.topic = 'all'; draw(); }));
          levels.forEach(function(L){ g.appendChild(chip(L.toUpperCase(), left().filter(function(r){ return r.level === L && match(r, 'level'); }).length, F.level === L, function(){ F.level = L; F.topic = 'all'; draw(); })); });
          filt.appendChild(g);
        }
        var g2 = el('div', 'cta'); g2.setAttribute('role', 'group'); g2.setAttribute('aria-label', 'Part');
        g2.appendChild(chip('All parts', left().filter(function(r){ return match(r, 'part'); }).length, F.part === 'all', function(){ F.part = 'all'; draw(); }));
        PKS.forEach(function(pk, j){
          var n = left().filter(function(r){ return r.m.part === pk && match(r, 'part'); }).length; if(!n && F.part !== pk) return;
          g2.appendChild(chip('Part ' + (j + 1), n, F.part === pk, function(){ F.part = pk; draw(); }));
        });
        filt.appendChild(g2);
      }
      function draw(){
        $('mreview').hidden = false; summary(); weakSpots(); filters();
        list.innerHTML = ''; var shown = 0;
        rows.forEach(function(r){
          if(!match(r)) return;
          list.appendChild(card(r.m, r.t, r.p, r.it, function(){ r.done = true; summary(); })); shown++;
        });
        if(!shown) list.appendChild(el('p', 'empty', left().length ? 'Nothing here. Try another filter.' : 'All fixed. Nothing left to review.'));
      }
      draw();
    });
  }).catch(function(e){ list.innerHTML = ''; list.appendChild(el('p', 'msg err', 'Your mistakes could not be loaded. Check your connection and refresh.')); console.error(e); });
}
function card(m, t, p, it, onFixed){
  var pk = m.part, box = el('div', 'mist');
  box.appendChild(el('div', 'meta', packOf(m.paper_id).toUpperCase() + ' ' + (t.name || 'Paper') + ' · ' + pk.replace('part', 'Part ') + ' · question ' + it.q + (p.title ? ' · ' + p.title : '')));
  var ctx = el('div', 'ctx'), input = null, choice = null;
  if(pk === 'part4'){
    ctx.appendChild(el('p', null, it.lead));
    var k = el('p'); k.style.margin = '8px 0'; k.appendChild(el('span', 'keyword', it.key)); ctx.appendChild(k);
    var g = it.gapped.split(/_{3,}/); var sp = el('p'); sp.appendChild(document.createTextNode(g[0]));
    input = el('input'); input.type = 'text'; input.style.width = '14em'; input.setAttribute('aria-label', 'Your answer, using ' + it.key); sp.appendChild(input);
    sp.appendChild(document.createTextNode(g[1] || '')); ctx.appendChild(sp);
  } else {
    var s = sentenceFor(p.text, it.q, p.items, pk).split('{{' + it.q + '}}');
    ctx.appendChild(document.createTextNode(s[0]));
    if(pk === 'part1'){ var span = el('span', 'gapline', '?'); span.id = 'mg-' + m.paper_id + it.q; ctx.appendChild(span); choice = span; }
    else { input = el('input'); input.type = 'text'; input.setAttribute('aria-label', 'Your answer' + (it.stem ? ', from ' + it.stem : '')); ctx.appendChild(input); }
    if(pk === 'part3'){ ctx.appendChild(document.createTextNode(' ')); ctx.appendChild(el('span', 'keyword', it.stem)); }
    ctx.appendChild(document.createTextNode(s[1] || ''));
  }
  box.appendChild(ctx);
  box.appendChild(el('p', 'was', 'You wrote: ' + (m.given || '(blank)')));
  var fb = el('p', 'fix'); fb.hidden = true;
  var row = el('div', 'row'), picked = null;
  if(pk === 'part1'){
    var opts = el('div', 'opts'); opts.style.width = '100%';
    ['A', 'B', 'C', 'D'].forEach(function(L){
      var b = el('button', 'opt'); b.type = 'button'; b.appendChild(el('b', null, L)); b.appendChild(document.createTextNode(it.options[L]));
      b.addEventListener('click', function(){ picked = L; choice.textContent = it.options[L]; Array.prototype.forEach.call(opts.children, function(x){ x.classList.remove('on'); }); b.classList.add('on'); });
      opts.appendChild(b);
    });
    box.appendChild(opts);
  }
  var chk = el('button', 'btn small main', 'Check'); chk.type = 'button';
  var show = el('button', 'btn small', 'Show answer'); show.type = 'button';
  function reveal(ok){
    fb.hidden = false; fb.className = ok ? 'fix' : 'was';
    var ans = accepted(pk, it)[0].replace(/\s*\|\s*/g, ' ');
    fb.textContent = (ok ? 'Correct. ' : 'Answer: ' + ans + '. ') + (it.explain ? it.explain.replace(/\*\*/g, '') : '');
  }
  chk.addEventListener('click', function(){
    var v = pk === 'part1' ? (picked ? it.options[picked] : '') : (input ? input.value : '');
    if(!String(v).trim()){ if(input) input.focus(); return; }
    var ok = accepted(pk, it).some(function(a){ return same(a, v); });
    reveal(ok);
    if(ok){ DB.resolve(m.paper_id, it.q); chk.disabled = true; show.disabled = true; box.classList.add('fixed');
      if(input){ input.readOnly = true; } if(choice) choice.classList.add('right');
      Array.prototype.forEach.call(box.querySelectorAll('.opts .opt'), function(x){ x.disabled = true; });
      if(!box.querySelector('.done')) box.firstChild.appendChild(el('span', 'done', 'Fixed'));
      if(onFixed) onFixed(); }
  });
  show.addEventListener('click', function(){ reveal(false); });
  if(input) input.addEventListener('keydown', function(e){ if(e.key === 'Enter'){ e.preventDefault(); chk.click(); } });
  row.appendChild(chk); row.appendChild(show); box.appendChild(row); box.appendChild(fb);
  return box;
}

/* ---------- writing: write in the browser, then compare with two model answers ---------- */
var CRIT = [['content', 'Content'], ['communicative', 'Communicative Achievement'], ['organisation', 'Organisation'], ['language', 'Language']];
var TYPENAME = {essay: 'Essay', article: 'Article', email: 'Email', letter: 'Letter', report: 'Report', review: 'Review', proposal: 'Proposal'};
function writingHref(id, review){ return '/app/writing.html?id=' + encodeURIComponent(id) + (review ? '&review=1' : ''); }
/* The same count as tools/publish_writing.py: a run between spaces with a letter or a digit in it is a word. */
function countWords(t){ return (String(t || '').match(/\S+/g) || []).filter(function(w){ return /[\p{L}\p{N}]/u.test(w); }).length; }
function rich(box, text){
  /* **double stars** become bold; everything else is plain text. */
  String(text || '').split(/\*\*(.+?)\*\*/).forEach(function(s, i){ if(!s) return; box.appendChild(i % 2 ? el('b', null, s) : document.createTextNode(s)); });
  return box;
}
function addLines(p, s){ s.split('\n').forEach(function(line, i){ if(i) p.appendChild(el('br')); p.appendChild(document.createTextNode(line)); }); }
/* Paragraphs split by a blank line; a paragraph starting with '# ' is a heading; a single line break stays a line break. */
function paras(box, text, notes){
  var used = {};
  String(text || '').split(/\n{2,}/).forEach(function(par){
    if(!par.trim()) return;
    var head = /^# /.test(par), s = head ? par.slice(2) : par, p = el('p', head ? 'wh' : null), spots = [];
    (notes || []).forEach(function(n, i){ var at = s.indexOf(n.quote); if(at >= 0 && !used[i]) spots.push({at: at, end: at + n.quote.length, i: i}); });
    spots.sort(function(a, b){ return a.at - b.at; });
    var pos = 0;
    spots.forEach(function(sp){
      if(sp.at < pos) return; /* overlapping quotes: the first one gets the mark, the other is still in the list */
      used[sp.i] = true;
      addLines(p, s.slice(pos, sp.at));
      var m = el('mark', 'wq'); addLines(m, s.slice(sp.at, sp.end)); m.appendChild(el('sup', null, String(sp.i + 1))); p.appendChild(m);
      pos = sp.end;
    });
    addLines(p, s.slice(pos)); box.appendChild(p);
  });
  return box;
}
/* The task as the exam prints it. Part 1: context, question, notes, opinions, texts, rubric. Part 2: context, notice, question, rubric. */
function taskSheet(t, pack){
  var box = el('div', 'wtask'), inp = t.input || {}, w = t.words || [];
  var lim = el('p', 'wlim', (t.part === 1 ? 'You must answer this question. ' : '') + 'Write your answer in ' + w[0] + ' to ' + w[1] + ' words in an appropriate style.');
  box.appendChild(lim);
  paras(box, inp.context);
  function question(){ if(inp.question) box.appendChild(el('p', 'wquestion', inp.question)); }
  if(t.part === 1){
    question();
    if(inp.notes && inp.notes.length){
      var nb = el('div', 'wnotes'); nb.appendChild(el('b', null, 'Notes')); nb.appendChild(el('p', null, 'Write about:'));
      var ol = el('ol'); inp.notes.forEach(function(n){ ol.appendChild(el('li', null, n)); });
      if(pack === 'b2') ol.appendChild(el('li', null, '.................... (your own idea)'));
      nb.appendChild(ol);
      if(inp.opinions && inp.opinions.length){
        nb.appendChild(el('p', null, 'Some opinions expressed in the discussion:'));
        var ul = el('ul'); inp.opinions.forEach(function(o){ ul.appendChild(el('li', null, o)); }); nb.appendChild(ul);
      }
      box.appendChild(nb);
    }
    (inp.texts || []).forEach(function(x, i){ var tb = el('div', 'wtext'); tb.appendChild(el('b', null, 'Text ' + (i + 1) + ': ' + x.title)); paras(tb, x.body); box.appendChild(tb); });
  }
  if(inp.notice){ var no = el('div', 'wnotice'); if(inp.notice.title) no.appendChild(el('b', null, inp.notice.title)); paras(no, inp.notice.body); box.appendChild(no); }
  if(t.part !== 1) question();
  var r = el('div', 'wrubric'); paras(r, t.rubric); box.appendChild(r);
  return box;
}
function planAndBank(t){
  var box = el('div', 'wplan');
  (t.plan || []).forEach(function(s, i){
    var row = el('div', 'wstage'); row.appendChild(el('b', null, s.stage)); rich(row.appendChild(el('p', null)), s.aim);
    var ph = ((t.bank || [])[i] || {}).phrases || [];
    if(ph.length){ var ul = el('ul'); ph.forEach(function(x){ ul.appendChild(el('li', null, x)); }); row.appendChild(ul); }
    box.appendChild(row);
  });
  return box;
}
function modelView(m, label){
  var box = el('div', 'wmodel'), tot = 0;
  var body = el('div', 'wanswer'); paras(body, m.text, m.notes); box.appendChild(body);
  box.appendChild(el('p', 'muted small', (m.words || countWords(m.text.replace(/^# /gm, ''))) + ' words'));
  if(m.notes && m.notes.length){
    box.appendChild(el('h4', null, 'The examiner\'s notes'));
    var ol = el('ol', 'wnotelist');
    m.notes.forEach(function(n){
      var li = el('li'); li.appendChild(el('q', null, n.quote)); rich(li.appendChild(el('span', null)), ' ' + n.comment);
      if(n.fix){ var f = el('span', 'wfix'); f.appendChild(el('b', null, 'Better: ')); f.appendChild(document.createTextNode(n.fix)); li.appendChild(f); }
      ol.appendChild(li);
    });
    box.appendChild(ol);
  }
  box.appendChild(el('h4', null, 'Marks and comments'));
  var dl = el('dl', 'wmarks');
  CRIT.forEach(function(c){
    var v = (m.marks || {})[c[0]]; tot += v || 0;
    var dt = el('dt'); dt.appendChild(document.createTextNode(c[1])); dt.appendChild(el('b', null, v + ' / 5')); dl.appendChild(dt);
    rich(dl.appendChild(el('dd')), (m.comments || {})[c[0]]);
  });
  box.appendChild(dl);
  box.appendChild(el('p', 'wtotal', label + ': ' + tot + ' out of 20'));
  return box;
}
function mistakesList(t){
  var box = el('div'); box.appendChild(el('h4', null, 'Common mistakes in this task'));
  var ul = el('ul', 'wmist'); (t.mistakes || []).forEach(function(x){ rich(ul.appendChild(el('li')), x); }); box.appendChild(ul);
  return box;
}
/* The self-check: tick what's true of your answer, then give yourself a mark out of 5 for each criterion. */
function selfCheck(t, self, onChange){
  var box = el('div', 'wself'), tot = el('p', 'wtotal');
  self.ticks = self.ticks || {}; self.marks = self.marks || {};
  function total(){ var s = 0, n = 0; CRIT.forEach(function(c){ if(self.marks[c[0]] != null){ s += self.marks[c[0]]; n++; } }); tot.textContent = n === 4 ? 'Your own estimate: ' + s + ' out of 20' : 'Give yourself a mark for each of the four to see your total.'; }
  CRIT.forEach(function(c){
    var k = c[0], fs = el('fieldset'), lines = (t.checklist || {})[k] || []; fs.appendChild(el('legend', null, c[1]));
    self.ticks[k] = self.ticks[k] || [];
    lines.forEach(function(line, i){
      var l = el('label', 'wtick'), cb = el('input'); cb.type = 'checkbox'; cb.checked = !!self.ticks[k][i]; cb.disabled = !onChange;
      cb.addEventListener('change', function(){ self.ticks[k][i] = cb.checked; onChange(); });
      l.appendChild(cb); rich(l.appendChild(el('span')), line); fs.appendChild(l);
    });
    if(onChange){
      var row = el('div', 'wscore'); row.setAttribute('role', 'radiogroup'); row.setAttribute('aria-label', 'Your mark for ' + c[1]); row.appendChild(el('span', null, 'Your mark'));
      [0, 1, 2, 3, 4, 5].forEach(function(v){
        var b = el('button', 'btn small', String(v)); b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', self.marks[k] === v ? 'true' : 'false');
        b.addEventListener('click', function(){ self.marks[k] = v; Array.prototype.forEach.call(row.querySelectorAll('button'), function(x){ x.setAttribute('aria-checked', x === b ? 'true' : 'false'); }); total(); onChange(); });
        row.appendChild(b);
      });
      fs.appendChild(row);
    }
    box.appendChild(fs);
  });
  if(onChange){ total(); box.appendChild(tot); }
  return box;
}
function tabset(names, panels, label){
  var wrap = el('div'), bar = el('div', 'wtabs'); bar.setAttribute('role', 'tablist'); bar.setAttribute('aria-label', label);
  var btns = names.map(function(n, i){
    var b = el('button', 'wtab', n); b.type = 'button'; b.setAttribute('role', 'tab');
    b.addEventListener('click', function(){ show(i); });
    b.addEventListener('keydown', function(e){ var d = e.key === 'ArrowRight' ? 1 : (e.key === 'ArrowLeft' ? -1 : 0); if(!d) return; e.preventDefault(); show((i + d + names.length) % names.length, true); });
    bar.appendChild(b); return b;
  });
  function show(i, focus){ btns.forEach(function(b, j){ b.setAttribute('aria-selected', j === i ? 'true' : 'false'); b.tabIndex = j === i ? 0 : -1; panels[j].hidden = j !== i; }); if(focus) btns[i].focus(); }
  wrap.appendChild(bar); panels.forEach(function(p){ p.setAttribute('role', 'tabpanel'); wrap.appendChild(p); }); show(0);
  wrap.show = show;
  return wrap;
}
function fmtClock(s){ s = Math.abs(Math.round(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }

function writingPage(user){
  var id = qs('id'), gate = $('wgate'), root = $('wr'), pack = packOf(id), pk = PACKS[pack] || {};
  if(!user){ gate.textContent = 'Sign in to open this paper. '; var a = el('a', null, 'Sign in'); a.href = '/app/'; gate.appendChild(a); return; }
  var wantReview = qs('review') === '1';
  Promise.all([DB.paper(id), wantReview ? DB.reviewer() : false]).then(function(r){
    var D = r[0];
    document.title = (wantReview && r[1] ? 'Review · ' : '') + (D.name || 'Writing') + ' · ' + (pk.level || '') + ' · johnplusexams';
    $('wname').textContent = (D.name || 'Writing paper') + ' · ' + (pk.name || '').split(' · ')[0];
    $('wtitle').textContent = D.title || '';
    if(r[1]) return Promise.all([DB.notes(id), DB.index(pack)]).then(function(x){ gate.remove(); writingReview(id, D, x[0], onlyKind(x[1], 'writing')); });
    return DB.drafts(id).catch(function(){ return []; }).then(function(rows){ gate.remove(); writingTask(id, D, rows); });
  }).catch(function(e){
    console.error(e);
    gate.textContent = 'This paper is part of a pack your account does not have yet. ';
    var a = el('a', null, 'See the ' + (pk.level || 'C1') + ' pack'); a.href = (pk.page || '/pricing/') + '#pricing'; gate.appendChild(a);
  });

  function writingTask(id, D, rows){
    var pack = packOf(id), KEY = 'jpx-wr-' + id, local = LS.get(KEY, {}), st = {}, meta = {seconds: 0, choice: null};
    rows.forEach(function(x){ if(x.q === 0){ meta = Object.assign(meta, x.meta || {}); return; } st[x.q] = {body: x.body || '', finished_at: x.finished_at || null, self: x.self || {}, at: x.updated_at || ''}; });
    D.tasks.forEach(function(t){
      st[t.q] = st[t.q] || {body: '', finished_at: null, self: {}, at: ''};
      var l = local[t.q]; if(l && l.at > st[t.q].at && l.body !== st[t.q].body){ st[t.q].body = l.body; st[t.q].dirty = true; } /* typed here and never reached the account */
    });
    if(local.seconds > meta.seconds) meta.seconds = local.seconds;
    var p2 = D.tasks.filter(function(t){ return t.part === 2; });
    if(!meta.choice){ var has = p2.filter(function(t){ return st[t.q].body.trim(); })[0]; meta.choice = has ? has.q : null; }

    /* ---- the bar: timer and save status ---- */
    var bar = el('div', 'wbar'), clock = el('b', 'wclock'), tgl = el('button', 'btn small', 'Start the timer'), status = el('span', 'wstatus'); tgl.type = 'button'; status.setAttribute('role', 'status');
    var tw = el('span', 'wtime'); tw.appendChild(clock); tw.appendChild(el('span', 'small muted', ' of ' + D.minutes + ' minutes')); bar.appendChild(tw); bar.appendChild(tgl); bar.appendChild(status); root.appendChild(bar);
    var running = false, tick = null;
    function paintClock(){
      var left = D.minutes * 60 - meta.seconds; clock.textContent = left >= 0 ? fmtClock(left) : fmtClock(left) + ' over'; clock.classList.toggle('over', left < 0);
      clock.setAttribute('aria-label', left >= 0 ? Math.ceil(left / 60) + ' minutes left' : 'Time is up');
    }
    function run(on){
      if(on === running) return; running = on; tgl.textContent = on ? 'Pause' : (meta.seconds ? 'Carry on' : 'Start the timer');
      clearInterval(tick);
      if(on) tick = setInterval(function(){ meta.seconds++; paintClock(); if(meta.seconds % 15 === 0){ local.seconds = meta.seconds; LS.set(KEY, local); } if(meta.seconds % 60 === 0) saveMeta(); }, 1000);
      else { local.seconds = meta.seconds; LS.set(KEY, local); saveMeta(); }
    }
    tgl.addEventListener('click', function(){ run(!running); });
    paintClock(); if(meta.seconds) tgl.textContent = 'Carry on';

    /* ---- saving: this device at once, the account a moment after typing stops ---- */
    var timers = {}, failed = false;
    function say(t){ status.textContent = t; }
    function push(q){
      var s = st[q]; clearTimeout(timers[q]); say('Saving...');
      return DB.saveDraft({paper_id: id, q: q, body: s.body, words: countWords(s.body), finished_at: s.finished_at, self: s.self, meta: null}).then(function(){
        s.dirty = false; failed = false; say('Saved to your account');
      }).catch(function(e){ console.error(e); failed = true; say('Saved on this device only. We\'ll keep trying.'); timers[q] = setTimeout(function(){ push(q); }, 20000); });
    }
    function saveMeta(){ return DB.saveDraft({paper_id: id, q: 0, body: '', words: 0, finished_at: null, self: null, meta: meta}).catch(function(){}); }
    function touched(q){
      var s = st[q]; s.dirty = true; local[q] = {body: s.body, at: new Date().toISOString()}; LS.set(KEY, local);
      clearTimeout(timers[q]); say(''); timers[q] = setTimeout(function(){ push(q); }, 2000);
    }
    function flush(){ D.tasks.forEach(function(t){ if(st[t.q].dirty) push(t.q); }); if(running){ local.seconds = meta.seconds; LS.set(KEY, local); saveMeta(); } }
    document.addEventListener('visibilitychange', function(){ if(document.visibilityState === 'hidden') flush(); });
    window.addEventListener('pagehide', flush);
    D.tasks.forEach(function(t){ if(st[t.q].dirty) push(t.q); });

    /* ---- one task: the question, the answer box, and after Finish the models ---- */
    function taskView(t){
      var s = st[t.q], box = el('div', 'wgrid'), left = el('div', 'sheet wleft'), right = el('div', 'sheet wright');
      left.appendChild(el('h2', null, 'Question ' + t.q + (t.part === 2 ? ' · ' + (TYPENAME[t.type] || t.type) : '')));
      left.appendChild(taskSheet(t, pack));
      var help = el('details', 'whelp'); help.appendChild(el('summary', null, 'Help with this task: a plan and useful language')); help.appendChild(planAndBank(t)); left.appendChild(help);
      var lab = el('label', 'wlabel', 'Your answer'), ta = el('textarea', 'wbox'); ta.id = 'wans-' + t.q; lab.htmlFor = ta.id; ta.value = s.body; ta.rows = 16; ta.spellcheck = false;
      ta.setAttribute('autocapitalize', 'sentences'); ta.setAttribute('autocomplete', 'off'); ta.setAttribute('autocorrect', 'off');
      var wc = el('p', 'wcount'); wc.setAttribute('aria-live', 'off');
      function paintCount(){
        var n = countWords(s.body), lo = t.words[0], hi = t.words[1];
        wc.textContent = n + (n === 1 ? ' word' : ' words') + ' · aim for ' + lo + ' to ' + hi; wc.className = 'wcount ' + (n < lo ? 'low' : (n > hi ? 'high' : 'ok'));
      }
      function grow(){ ta.style.height = 'auto'; ta.style.height = Math.max(320, ta.scrollHeight + 4) + 'px'; }
      ta.addEventListener('input', function(){ s.body = ta.value; paintCount(); grow(); touched(t.q); if(!running && !s.finished_at) run(true); });
      var fin = el('button', 'btn main', 'Finish and see the answers'), again = el('button', 'btn small', 'Start this task again'); fin.type = again.type = 'button';
      var acts = el('div', 'wacts'), after = el('div', 'wafter');
      function showAfter(scroll){
        after.textContent = ''; fin.hidden = !!s.finished_at; again.hidden = !s.finished_at;
        if(!s.finished_at) return;
        var panels = [el('div'), el('div'), el('div')];
        panels[0].appendChild(el('p', 'muted', 'A full-marks answer to this task. Read it beside your own: what does it do that yours doesn\'t?'));
        panels[0].appendChild(modelView(t.models[0], 'This answer'));
        panels[1].appendChild(el('p', 'muted', 'A pass, but not a strong one. The numbers in the text match the examiner\'s notes under it.'));
        panels[1].appendChild(modelView(t.models[1], 'This answer')); panels[1].appendChild(mistakesList(t));
        panels[2].appendChild(el('p', 'muted', 'Tick what\'s true of your answer, then give yourself a mark out of 5 for each of the four things the examiner marks.'));
        panels[2].appendChild(selfCheck(t, s.self, function(){ s.dirty = true; clearTimeout(timers[t.q]); timers[t.q] = setTimeout(function(){ push(t.q); }, 800); }));
        var sh = el('div', 'sheet'); sh.appendChild(el('h2', null, 'Compare your answer')); sh.appendChild(tabset(['Top band', 'Band 3', 'Your check'], panels, 'Compare your answer')); after.appendChild(sh);
        if(scroll) sh.scrollIntoView({behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start'});
      }
      fin.addEventListener('click', function(){
        var n = countWords(s.body);
        if(!n){ ta.focus(); return; }
        if(n < t.words[0] && !fin.dataset.sure){ fin.dataset.sure = '1'; fin.textContent = 'Only ' + n + ' words. Press again to finish'; setTimeout(function(){ delete fin.dataset.sure; fin.textContent = 'Finish and see the answers'; }, 4000); return; }
        s.finished_at = new Date().toISOString(); push(t.q); showAfter(true);
        if(st[t1.q].finished_at && p2.some(function(x){ return st[x.q].finished_at; })) run(false); /* both parts done: stop the clock */
      });
      again.addEventListener('click', function(){
        if(!again.dataset.sure){ again.dataset.sure = '1'; again.textContent = 'This clears your answer. Press again'; setTimeout(function(){ delete again.dataset.sure; again.textContent = 'Start this task again'; }, 4000); return; }
        delete again.dataset.sure; again.textContent = 'Start this task again';
        s.body = ''; s.finished_at = null; s.self = {}; ta.value = ''; paintCount(); grow(); delete local[t.q]; LS.set(KEY, local); push(t.q); showAfter(); ta.focus();
      });
      acts.appendChild(fin); acts.appendChild(again);
      right.appendChild(lab); right.appendChild(ta); right.appendChild(wc); right.appendChild(acts);
      box.appendChild(left); box.appendChild(right);
      var wrap = el('div', 'stack'); wrap.appendChild(box); wrap.appendChild(after);
      paintCount(); showAfter(); setTimeout(grow, 0);
      return wrap;
    }

    /* ---- Part 1 and Part 2 ---- */
    var part1 = el('div'), part2 = el('div', 'stack'), t1 = D.tasks.filter(function(t){ return t.part === 1; })[0];
    part1.appendChild(taskView(t1));
    var pick = el('div', 'sheet wpick'), holder = el('div'), views = {};
    pick.appendChild(el('h2', null, 'Part 2')); pick.appendChild(el('p', 'muted', 'Write an answer to one of the questions ' + p2[0].q + ' to ' + p2[p2.length - 1].q + '. Read all three, then choose.'));
    var row = el('div', 'wchoose'); row.setAttribute('role', 'radiogroup'); row.setAttribute('aria-label', 'Which question');
    function choose(q, user){
      meta.choice = q; if(user) saveMeta();
      Array.prototype.forEach.call(row.children, function(b){ b.setAttribute('aria-checked', String(b.dataset.q === String(q))); });
      holder.textContent = ''; if(!q) return;
      var t = p2.filter(function(x){ return x.q === q; })[0]; views[q] = views[q] || taskView(t); holder.appendChild(views[q]);
      var ta = views[q].querySelector('textarea'); if(ta){ ta.style.height = 'auto'; ta.style.height = Math.max(320, ta.scrollHeight + 4) + 'px'; }
    }
    p2.forEach(function(t){
      var b = el('button', 'wopt'); b.type = 'button'; b.dataset.q = t.q; b.setAttribute('role', 'radio');
      b.appendChild(el('b', null, 'Question ' + t.q)); b.appendChild(el('span', null, TYPENAME[t.type] || t.type));
      var n = countWords(st[t.q].body); if(n) b.appendChild(el('span', 'chip ' + (st[t.q].finished_at ? 'done' : 'some'), st[t.q].finished_at ? 'Finished' : n + ' words'));
      b.addEventListener('click', function(){ choose(t.q, true); });
      row.appendChild(b);
    });
    pick.appendChild(row); part2.appendChild(pick); part2.appendChild(holder);
    var tabs = tabset(['Part 1: essay', 'Part 2: choose one'], [part1, part2], 'Parts of the paper'); tabs.className = 'wparts';
    root.appendChild(tabs);
    choose(meta.choice);
    if(!meta.choice){ var hint = el('p', 'empty', 'Choose a question above to see it and write your answer.'); holder.appendChild(hint); }
  }

  /* ---- review mode: every task with both answers, all on one page, with a note for each task ---- */
  function writingReview(id, D, notes, index){
    var pack = packOf(id), by = {}, pos = index.map(function(p){ return p.id; }).indexOf(id), next = index[pos + 1];
    notes.forEach(function(n){ by[n.q] = n; });
    var back = $('wback'); back.textContent = '← All papers'; back.href = '/app/review.html#' + pack + '-writing';
    var head = el('div', 'sheet rvhead-w'), cnt = el('span', 'muted');
    head.appendChild(el('b', null, 'Review: ' + (PACKS[pack] || {}).level + ' writing paper ' + (pos + 1) + ' of ' + index.length + '. ')); head.appendChild(cnt); root.appendChild(head);
    function count(){ var n = Object.keys(by).filter(function(q){ return q !== '0' && by[q].status === 'flag'; }).length; cnt.textContent = n ? n + (n === 1 ? ' task' : ' tasks') + ' to change' : 'Nothing marked yet'; }
    D.tasks.forEach(function(t){
      var sh = el('div', 'sheet wreview');
      sh.appendChild(el('h2', null, 'Part ' + t.part + ', question ' + t.q + ' · ' + (TYPENAME[t.type] || t.type)));
      sh.appendChild(taskSheet(t, pack));
      sh.appendChild(el('h3', null, 'Plan and useful language')); sh.appendChild(planAndBank(t));
      sh.appendChild(el('h3', null, 'Top-band answer')); sh.appendChild(modelView(t.models[0], 'This answer'));
      sh.appendChild(el('h3', null, 'Band 3 answer')); sh.appendChild(modelView(t.models[1], 'This answer')); sh.appendChild(mistakesList(t));
      sh.appendChild(el('h3', null, 'Self-check')); sh.appendChild(selfCheck(t, {}, null));
      flagBox(sh, id, t.q, 'question', by, count, 'What should change in question ' + t.q);
      root.appendChild(sh);
    });
    var end = el('div', 'sheet rvend'), whole = by[0] || {}, done = whole.status === 'done';
    end.appendChild(el('h2', null, 'The whole paper'));
    var ta = el('textarea'), stt = el('span', 'st'); stt.setAttribute('role', 'status'); ta.placeholder = 'Anything about the paper as a whole? You can leave this empty.'; ta.setAttribute('aria-label', 'Note on the whole paper'); ta.value = whole.note || '';
    function saveWhole(){ return DB.setNote({paper_id: id, q: 0, part: '', status: done ? 'done' : 'open', note: ta.value.trim()}); }
    var sv = saver(stt, saveWhole); ta.addEventListener('input', function(){ sv.soon(); });
    var rowb = el('div', 'rv'), ok = el('button', 'btn main', next ? 'Checked. Next paper' : 'Checked. Back to the list'), skip = el('a', 'btn', next ? 'Skip to the next paper' : 'Back to the list');
    ok.type = 'button'; skip.href = next ? writingHref(next.id, true) : back.href;
    ok.addEventListener('click', function(){ done = true; ok.disabled = true; stt.textContent = 'Saving...'; saveWhole().then(function(){ location.href = skip.href; }).catch(function(){ ok.disabled = false; stt.textContent = 'Not saved. Check your connection.'; }); });
    end.appendChild(ta); rowb.appendChild(ok); rowb.appendChild(skip); rowb.appendChild(stt); end.appendChild(rowb);
    if(done) end.appendChild(el('p', 'st', 'You have already marked this paper as checked.'));
    root.appendChild(end); count();
  }
}
/* A "Needs changing" note on one question or task, kept in review_notes (the same three states as the Use of English review). */
function flagBox(host, id, q, part, by, count, label){
  var n = by[q], w = el('div', 'rv'), b = el('button', 'btn', 'Needs changing'), d = el('button', 'btn', 'Dealt with'), ta = el('textarea'), st = el('span', 'st'), tag = el('span', 'rvdone', 'Dealt with'), was = el('p', 'rvwas');
  b.type = d.type = 'button'; st.setAttribute('role', 'status'); ta.placeholder = 'What should change? You can leave this empty.'; ta.setAttribute('aria-label', label);
  var state = n && (n.status === 'flag' || n.status === 'fixed') ? n.status : ''; ta.value = n ? (n.note || '') : '';
  var sv = saver(st, function(){ return state ? DB.setNote({paper_id: id, q: q, part: part, status: state, note: ta.value.trim()}) : DB.delNote(id, q); });
  function paint(){
    b.setAttribute('aria-pressed', state === 'flag' ? 'true' : 'false'); b.textContent = state === 'fixed' ? 'Mark it again' : 'Needs changing';
    d.hidden = state !== 'flag'; ta.hidden = state !== 'flag'; tag.hidden = state !== 'fixed';
    was.hidden = !(state === 'fixed' && ta.value.trim()); was.textContent = 'Your note: ' + ta.value.trim();
    host.classList.toggle('flag', state === 'flag'); host.classList.toggle('fixed', state === 'fixed');
  }
  function set(v){ state = v; if(v) by[q] = {q: q, status: v}; else delete by[q]; paint(); count(); sv.now(); }
  b.addEventListener('click', function(){ set(state === 'flag' ? '' : 'flag'); if(state === 'flag') ta.focus(); });
  d.addEventListener('click', function(){ set('fixed'); });
  ta.addEventListener('input', function(){ sv.soon(); });
  w.appendChild(tag); w.appendChild(b); w.appendChild(d); w.appendChild(st); w.appendChild(was); w.appendChild(ta); host.appendChild(w); paint();
}
/* The Writing section on My papers. */
function writingSection(pack, list, states){
  var sec = el('section'); sec.setAttribute('aria-label', 'Writing papers');
  var by = {}; states.forEach(function(d){ (by[d.paper_id] = by[d.paper_id] || {})[d.q] = d; });
  var done = 0, cards = el('div', 'paperlist');
  list.forEach(function(p, i){
    var d = by[p.id] || {}, a = el('a', 'pcard'); a.href = writingHref(p.id);
    var f1 = !!(d[1] && d[1].finished_at), f2 = [2, 3, 4].some(function(q){ return d[q] && d[q].finished_at; });
    var words = [1, 2, 3, 4].reduce(function(s, q){ return s + ((d[q] && d[q].words) || 0); }, 0);
    var top = el('span', 'ptop'); top.appendChild(el('span', 'eyebrow', 'Writing paper ' + (i + 1)));
    if(f1 && f2){ done++; top.appendChild(el('span', 'chip done', 'Finished')); }
    else if(f1 || f2) top.appendChild(el('span', 'chip some', f1 ? 'Part 1 finished' : 'Part 2 finished'));
    else if(words) top.appendChild(el('span', 'chip some', 'Draft saved'));
    a.appendChild(top); a.appendChild(el('span', 't', p.title)); a.appendChild(el('span', 'topics', p.topics || '')); cards.appendChild(a);
  });
  var ph = el('div', 'sheet-head'); ph.style.borderColor = 'var(--ink)';
  ph.appendChild(el('h2', null, 'Writing')); ph.appendChild(el('span', 'lv', done + ' of ' + list.length + ' finished')); sec.appendChild(ph);
  sec.appendChild(el('p', 'muted', 'Write your answer on the page with a timer and a word count. When you finish a task, you compare it with a top-band answer and a band 3 answer with the examiner\'s comments.'));
  sec.appendChild(cards);
  if(list.some(function(p){ return p.pdf_student || p.pdf_teacher; })){
    var det = el('details', 'wpdfs'); det.appendChild(el('summary', null, 'Print the writing papers'));
    var ul = el('ul', 'picklist');
    list.forEach(function(p, i){
      var li = el('li'), l = el('span', 'wpdfrow'); l.appendChild(el('span', 'n', String(i + 1))); l.appendChild(el('span', 't', p.title)); li.appendChild(l);
      var btns = el('span', 'pdfbtns');
      [['pdf_student', 'Paper'], ['pdf_teacher', 'Models and comments']].forEach(function(k){
        if(!p[k[0]]) return;
        var b = el('button', 'btn small', k[1]); b.type = 'button'; b.setAttribute('aria-label', k[1] + ' PDF for writing paper ' + (i + 1));
        b.addEventListener('click', function(){ b.disabled = true; DB.pdf(p[k[0]]).then(function(u){ window.open(u, '_blank', 'noopener'); }).catch(function(){ alertMsg('That PDF could not be opened. Try again in a moment.'); }).then(function(){ b.disabled = false; }); });
        btns.appendChild(b);
      });
      li.appendChild(btns); ul.appendChild(li);
    });
    det.appendChild(ul); sec.appendChild(det);
  }
  return sec;
}

/* ---------- speaking: go through the test part by part, then compare with model answers ---------- */
function speakingHref(id, review){ return '/app/speaking.html?id=' + encodeURIComponent(id) + (review ? '&review=1' : ''); }
var SCRIT = {
  b2: [['gv', 'Grammar and Vocabulary', 'Did I use a range of grammar and words, not only the simplest ones, with few mistakes?']],
  c: [['gr', 'Grammatical Resource', 'Did I use a range of grammar, including longer sentences, with few mistakes?'], ['lr', 'Lexical Resource', 'Did I use precise words and natural phrases, and find a way round any word I didn\'t know?']]
};
var SCRIT_ALL = [['dm', 'Discourse Management', 'Did I give full answers with reasons and examples, linked clearly, without long pauses?'], ['pr', 'Pronunciation', 'Was I easy to understand, with natural stress and intonation?'], ['ic', 'Interactive Communication', 'Did I react to what was said, ask the other person things and keep the talk moving?']];
function scrit(pack){ return (pack === 'b2' ? SCRIT.b2 : SCRIT.c).concat(SCRIT_ALL); }
function cap(s){ s = String(s || '').trim(); return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }
function stop(s){ s = String(s || '').trim(); return /[.?!]$/.test(s) ? s : s + '.'; }
function qText(x){ return typeof x === 'string' ? x : (x.q + (x.follow && x.follow.length ? ' (' + x.follow.join(' ') + ')' : '')); }
function sParts(pack){ return pack === 'c2' ? ['part1', 'part2', 'part3'] : ['part1', 'part2', 'part3', 'part4']; }
var SPARTNAME = {
  b2: {part1: 'Interview', part2: 'Long turn', part3: 'Collaborative task', part4: 'Discussion'},
  c1: {part1: 'Interview', part2: 'Long turn', part3: 'Collaborative task', part4: 'Discussion'},
  c2: {part1: 'Interview', part2: 'Collaborative task', part3: 'Long turn and discussion'}
};
/* Every screen of a test, in exam order. The examiner's lines are the site's own wording. */
function sSteps(D, pack){
  var S = [], c2 = pack === 'c2';
  function add(o){ S.push(o); }
  var p1 = D.part1 || {}, qs1 = [];
  if(p1.sets) p1.sets.forEach(function(s){ s.questions.forEach(function(q){ qs1.push({set: s.name, q: q}); }); });
  else (p1.questions || []).forEach(function(q){ qs1.push({q: q}); });
  add({part: 'part1', ex: 'In this first part, I\'m going to ask you some questions about yourself.', hint: 'Answer each question in two or three sentences. Say a little more than yes or no, but don\'t give a speech.'});
  qs1.forEach(function(x){ add({part: 'part1', ex: qText(x.q), big: true, set: x.set, secs: 30}); });
  if(!c2){
    (D.part2.tasks || []).forEach(function(t, i){
      var extra = i === 2;
      add({part: 'part2', label: 'Task ' + (i + 1), extra: extra,
        ex: (pack === 'b2' ? 'Here are your photographs. They show ' + t.theme + '. I\'d like you to compare the photographs, and say ' : 'Here are your pictures. They show ' + t.theme + '. I\'d like you to compare two of the pictures, and say ') + stop(t.say) + ' You have about a minute.',
        printed: t.questions, photos: t.photos, secs: 60});
      add({part: 'part2', label: 'Task ' + (i + 1) + ', the other candidate', extra: extra, ex: cap(t.follow), big: true, secs: 30,
        hint: 'In the exam this question goes to the other candidate. On your own, answer it in about 30 seconds.'});
    });
    var p3 = D.part3;
    add({part: 'part3', ex: 'Now I\'d like you to talk about something together for about two minutes. ' + p3.lead + ' and a question for you to discuss. Talk to each other about ' + stop(p3.talk_about), sheet: p3, secs: 120});
    add({part: 'part3', ex: 'Now you have about a minute to decide ' + stop(p3.decision), sheet: p3, secs: 60});
    add({part: 'part4', ex: 'Now some questions on the same subject.', hint: 'Give a full answer to each one: your view, a reason and an example. With a partner, react to what they say too.'});
    (D.part4.questions || []).forEach(function(q){ add({part: 'part4', ex: qText(q), big: true, secs: 60}); });
  } else {
    var P = D.part2, first = P.first_pictures || [], all = (P.pictures || []).map(function(p, i){ p.letter = String.fromCharCode(65 + i); return p; });
    add({part: 'part2', ex: 'In this part you\'re going to do something together. Here are some pictures showing ' + P.theme + '. First, I\'d like you to look at pictures ' + first.join(' and ') + ' and talk together about ' + stop(P.first) + ' You have about a minute for this.',
      photos: all.filter(function(p){ return first.indexOf(p.letter) >= 0; }), secs: 60});
    add({part: 'part2', ex: 'Now look at all the pictures. I\'d like you to imagine that ' + stop(P.imagine) + ' Talk together about ' + stop(P.talk) + ' Then ' + stop(P.then) + ' You have about three minutes to talk about this.', photos: all, secs: 180});
    (D.part3.cards || []).forEach(function(c, i){
      var extra = i === 2;
      add({part: 'part3', label: 'Card ' + (i + 1), extra: extra, ex: 'Now you\'re going to talk on your own for about two minutes. Here\'s a card with a question on it, and some ideas you can use if you like. You can start when you\'re ready.', card: c, secs: 120});
      add({part: 'part3', label: 'Card ' + (i + 1) + ', the other candidate', extra: extra, ex: cap(c.partner[0]), more: c.partner.slice(1).map(cap).concat(c.both ? ['And for you both: ' + c.both] : []), big: true, secs: 60,
        hint: 'In the exam the examiner asks the other candidate one of these, then both of you. On your own, answer one or two.'});
    });
    add({part: 'part3', ex: 'Now, to finish, some questions for you both on the same subject.', hint: 'Give a full answer to each one: your view, a reason and an example.'});
    (D.part3.discussion || []).forEach(function(q){ add({part: 'part3', ex: qText(q), big: true, secs: 60}); });
  }
  sParts(pack).forEach(function(pk){ var last = -1; S.forEach(function(s, i){ if(s.part === pk) last = i; }); S.splice(last + 1, 0, {part: pk, end: true}); });
  return S;
}
function sPhotos(list, urls, review){
  var g = el('div', 'sphotos n' + list.length);
  list.forEach(function(p){
    var f = el('figure'), b = el('button', 'sphoto'); b.type = 'button';
    var img = el('img'); img.alt = p.shows || 'Photo'; img.loading = 'lazy'; if(urls[p.src]) img.src = urls[p.src];
    b.setAttribute('aria-label', 'Show this photo full size' + (p.letter ? ', picture ' + p.letter : ''));
    b.appendChild(img); if(p.letter) b.appendChild(el('span', 'sletter', p.letter));
    b.addEventListener('click', function(){ sZoom(img.src, img.alt); });
    f.appendChild(b);
    if(review) f.appendChild(el('figcaption', null, (p.slot || '') + ': ' + (p.shows || '')));
    g.appendChild(f);
  });
  return g;
}
function sZoom(src, alt){
  if(!src) return;
  var d = el('dialog', 'szoom'), img = el('img'), x = el('button', 'btn small', 'Close'); x.type = 'button';
  img.src = src; img.alt = alt || ''; d.appendChild(img); d.appendChild(x); document.body.appendChild(d);
  function close(){ try{ d.close(); }catch(e){} d.remove(); }
  x.addEventListener('click', close); d.addEventListener('click', function(e){ if(e.target === d) close(); }); d.addEventListener('cancel', function(e){ e.preventDefault(); close(); });
  if(d.showModal) d.showModal(); else d.setAttribute('open', '');
  x.focus();
}
function sSheet(p3){
  var m = el('div', 'smap'); m.appendChild(el('p', 'smapq', p3.question));
  var ul = el('ul'); (p3.prompts || []).forEach(function(x){ ul.appendChild(el('li', null, x)); }); m.appendChild(ul);
  return m;
}
function sCard(c){
  var m = el('div', 'scard'); m.appendChild(el('p', 'smapq', c.question));
  var ul = el('ul'); (c.ideas || []).forEach(function(x){ ul.appendChild(el('li', null, x)); }); m.appendChild(ul);
  return m;
}
function sDialogue(turns){
  var box = el('div', 'sdia');
  (turns || []).forEach(function(t){ var p = el('p'); p.appendChild(el('b', null, (t.who === 'A' ? 'Candidate A' : 'Candidate B') + ': ')); p.appendChild(document.createTextNode(t.says)); box.appendChild(p); });
  return box;
}
function sWhy(list){ var box = el('div'); box.appendChild(el('h4', null, 'Why this works')); var ul = el('ul', 'wmist'); (list || []).forEach(function(x){ rich(ul.appendChild(el('li')), x); }); box.appendChild(ul); return box; }
function sQA(list){
  var box = el('div', 'sqa');
  (list || []).forEach(function(x){ var d = el('div'); d.appendChild(el('p', 'sqaq', x.q)); d.appendChild(el('p', null, x.answer)); box.appendChild(d); });
  return box;
}
/* Model answers for one part. */
function sModels(D, pack, pk){
  var M = D.models || {}, box = el('div', 'smodels');
  function h(t){ box.appendChild(el('h4', null, t)); }
  if(pk === 'part1'){ box.appendChild(sQA(M.part1)); }
  else if(pk === 'part4' || (pack === 'c2' && pk === 'discussion')){ box.appendChild(sQA(M[pk])); }
  else if(pack !== 'c2' && pk === 'part2'){
    (M.part2 || []).forEach(function(m, i){
      var t = D.part2.tasks[i] || {};
      h('Task ' + (i + 1) + ': ' + (t.title || '') + (i === 2 ? ' (extra)' : ''));
      box.appendChild(el('p', 'slabel', 'The long turn, about a minute'));
      box.appendChild(el('div', 'wanswer')).appendChild(el('p', null, m.long));
      box.appendChild(el('p', 'slabel', 'The other candidate: ' + cap(t.follow)));
      box.appendChild(el('div', 'wanswer')).appendChild(el('p', null, m.follow));
      box.appendChild(sWhy(m.why));
    });
  }
  else if(pack !== 'c2' && pk === 'part3'){
    var p3 = M.part3 || {};
    box.appendChild(el('p', 'slabel', 'The two-minute discussion')); box.appendChild(sDialogue(p3.talk));
    box.appendChild(el('p', 'slabel', 'The one-minute decision')); box.appendChild(sDialogue(p3.decide));
    box.appendChild(sWhy(p3.why));
  }
  else if(pack === 'c2' && pk === 'part2'){
    var c = M.part2 || {};
    box.appendChild(el('p', 'slabel', 'The first minute, two pictures')); box.appendChild(sDialogue(c.first));
    box.appendChild(el('p', 'slabel', 'The three-minute discussion')); box.appendChild(sDialogue(c.talk));
    box.appendChild(sWhy(c.why));
  }
  else if(pack === 'c2' && pk === 'part3'){
    (M.part3 || []).forEach(function(m, i){
      var cd = (D.part3.cards || [])[i] || {};
      h('Card ' + (i + 1) + ': ' + (cd.question || '') + (i === 2 ? ' (extra)' : ''));
      box.appendChild(el('div', 'wanswer')).appendChild(el('p', null, m.long));
      box.appendChild(sWhy(m.why));
    });
    h('The discussion'); box.appendChild(sQA(M.discussion));
  }
  return box;
}
function sBank(D, pk){
  var ul = el('ul', 'sbank'); ((D.bank || {})[pk] || []).forEach(function(x){ ul.appendChild(el('li', null, x)); });
  return ul;
}
function sSelf(pack, self, onChange){
  var box = el('div', 'wself'), tot = el('p', 'wtotal'), C = scrit(pack);
  self.marks = self.marks || {};
  function total(){ var s = 0, n = 0; C.forEach(function(c){ if(self.marks[c[0]] != null){ s += self.marks[c[0]]; n++; } }); tot.textContent = n === C.length ? 'Your own estimate: ' + s + ' out of ' + (5 * C.length) : 'Give yourself a mark for each one to see your total.'; }
  box.appendChild(el('p', 'muted', 'Listen to your recording if you made one, then be honest with yourself. 5 is a top-band answer at this level, 3 is a pass.'));
  C.forEach(function(c){
    var fs = el('fieldset'); fs.appendChild(el('legend', null, c[1])); fs.appendChild(el('p', 'smuted', c[2]));
    if(onChange){
      var row = el('div', 'wscore'); row.setAttribute('role', 'radiogroup'); row.setAttribute('aria-label', 'Your mark for ' + c[1]); row.appendChild(el('span', null, 'Your mark'));
      [0, 1, 2, 3, 4, 5].forEach(function(v){
        var b = el('button', 'btn small', String(v)); b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', self.marks[c[0]] === v ? 'true' : 'false');
        b.addEventListener('click', function(){ self.marks[c[0]] = v; Array.prototype.forEach.call(row.querySelectorAll('button'), function(x){ x.setAttribute('aria-checked', x === b ? 'true' : 'false'); }); total(); onChange(); });
        row.appendChild(b);
      });
      fs.appendChild(row);
    }
    box.appendChild(fs);
  });
  if(onChange){ total(); box.appendChild(tot); }
  return box;
}
function sBeep(){
  try{
    var A = window.AudioContext || window.webkitAudioContext; if(!A) return;
    var a = sBeep.ctx = sBeep.ctx || new A(), o = a.createOscillator(), g = a.createGain();
    o.frequency.value = 660; g.gain.setValueAtTime(0.0001, a.currentTime); g.gain.exponentialRampToValueAtTime(0.15, a.currentTime + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + 0.5);
    o.connect(g); g.connect(a.destination); o.start(); o.stop(a.currentTime + 0.55);
  }catch(e){}
}
function sSay(text){
  try{
    var S = window.speechSynthesis; if(!S) return false;
    S.cancel(); var u = new SpeechSynthesisUtterance(text), vs = S.getVoices();
    var v = vs.filter(function(x){ return /en-GB/i.test(x.lang); })[0] || vs.filter(function(x){ return /^en/i.test(x.lang); })[0];
    if(v) u.voice = v; u.lang = v ? v.lang : 'en-GB'; u.rate = 0.95; S.speak(u); return true;
  }catch(e){ return false; }
}

function speakingPage(user){
  var id = qs('id'), gate = $('sgate'), root = $('sp'), pack = packOf(id), pk = PACKS[pack] || {};
  if(!user){ gate.textContent = 'Sign in to open this test. '; var a = el('a', null, 'Sign in'); a.href = '/app/'; gate.appendChild(a); return; }
  var wantReview = qs('review') === '1';
  Promise.all([DB.paper(id), wantReview ? DB.reviewer() : false]).then(function(r){
    var D = r[0], srcs = [];
    document.title = (wantReview && r[1] ? 'Review · ' : '') + (D.name || 'Speaking') + ' · ' + (pk.level || '') + ' · johnplusexams';
    $('sname').textContent = (D.name || 'Speaking test') + ' · ' + (pk.name || '').split(' · ')[0];
    $('stitle').textContent = String(D.title || '').split(':').pop().trim();
    (pack === 'c2' ? (D.part2.pictures || []) : [].concat.apply([], (D.part2.tasks || []).map(function(t){ return t.photos || []; }))).forEach(function(p){ if(p.src) srcs.push(p.src); });
    var urls = {};
    var photos = Promise.all(srcs.map(function(s){ return DB.photo(s).then(function(u){ urls[s] = u; }).catch(function(){}); }));
    if(r[1]) return Promise.all([DB.notes(id), DB.index(pack), photos]).then(function(x){ gate.remove(); speakingReview(id, D, x[0], onlyKind(x[1], 'speaking'), urls); });
    return Promise.all([DB.drafts(id).catch(function(){ return []; }), photos]).then(function(x){ gate.remove(); speakingTest(id, D, x[0], urls); });
  }).catch(function(e){
    console.error(e);
    gate.textContent = 'This test is part of a pack your account does not have yet. ';
    var a = el('a', null, 'See the ' + (pk.level || 'C1') + ' pack'); a.href = (pk.page || '/pricing/') + '#pricing'; gate.appendChild(a);
  });

  function speakingTest(id, D, rows, urls){
    var parts = sParts(pack), steps = sSteps(D, pack), st = {}, mode = LS.get('jpx-sp-mode', 'alone'), mic = null, recs = {}, at = -1, timer = null;
    rows.forEach(function(x){ if(x.q > 0) st[x.q] = {finished_at: x.finished_at || null, self: x.self || {}}; });
    var stage = el('div', 'sheet sstage'); root.appendChild(stage);
    function partNo(p){ return parts.indexOf(p) + 1; }
    function firstOf(p){ for(var i = 0; i < steps.length; i++) if(steps[i].part === p) return i; return 0; }
    function cleanup(){ if(timer){ timer.stop(true); timer = null; } try{ window.speechSynthesis && window.speechSynthesis.cancel(); }catch(e){} }
    function partBar(cur){
      var bar = el('div', 'sparts'); bar.setAttribute('aria-label', 'Parts of the test');
      parts.forEach(function(p){
        var n = partNo(p), b = el('button', 'spart'); b.type = 'button';
        b.appendChild(el('b', null, 'Part ' + n)); b.appendChild(el('span', null, SPARTNAME[pack][p]));
        if(st[n] && st[n].finished_at) b.appendChild(el('span', 'chip done', 'Done'));
        if(p === cur) b.setAttribute('aria-current', 'step');
        b.addEventListener('click', function(){ go(firstOf(p)); });
        bar.appendChild(b);
      });
      return bar;
    }
    function start(){
      cleanup(); at = -1; stage.textContent = '';
      stage.appendChild(partBar(null));
      stage.appendChild(el('h2', null, 'Before you start'));
      stage.appendChild(el('p', null, 'The test goes one screen at a time, as in the exam. Each screen has the examiner\'s words and a timer you can start when you\'re ready. After each part you see model answers, useful language and a check of how you did.'));
      var ch = el('div', 'wchoose'); ch.setAttribute('role', 'radiogroup'); ch.setAttribute('aria-label', 'How you are doing the test');
      [['alone', 'On my own', 'Answer every question yourself, including the ones for the other candidate.'], ['partner', 'With a partner', 'Take turns as candidate A and B, as in the exam.']].forEach(function(o){
        var b = el('button', 'wopt'); b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', mode === o[0] ? 'true' : 'false');
        b.appendChild(el('b', null, o[1])); b.appendChild(el('span', null, o[2]));
        b.addEventListener('click', function(){ mode = o[0]; LS.set('jpx-sp-mode', mode); Array.prototype.forEach.call(ch.children, function(x){ x.setAttribute('aria-checked', x === b ? 'true' : 'false'); }); });
        ch.appendChild(b);
      });
      stage.appendChild(ch);
      var ml = el('label', 'wtick smic'), cb = el('input'); cb.type = 'checkbox'; cb.checked = !!mic;
      ml.appendChild(cb); ml.appendChild(el('span', null, 'Record myself with the microphone. Recordings stay on this device and are gone when you close the page.'));
      var mst = el('p', 'smuted'); mst.setAttribute('role', 'status');
      cb.addEventListener('change', function(){
        if(!cb.checked){ if(mic){ mic.getTracks().forEach(function(t){ t.stop(); }); mic = null; } mst.textContent = ''; return; }
        if(!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder)){ cb.checked = false; mst.textContent = 'This browser can\'t record. You can still do the test.'; return; }
        navigator.mediaDevices.getUserMedia({audio: true}).then(function(s){ mic = s; mst.textContent = 'The microphone is on. Each timer you start also records you.'; }).catch(function(){ cb.checked = false; mst.textContent = 'The microphone wasn\'t allowed. You can still do the test.'; });
      });
      stage.appendChild(ml); stage.appendChild(mst);
      var go1 = el('button', 'btn main', 'Start Part 1'); go1.type = 'button'; go1.addEventListener('click', function(){ go(0); });
      var acts = el('div', 'wacts'); acts.appendChild(go1); stage.appendChild(acts);
    }
    function clock(s, box){
      /* A countdown that beeps at the end and never stops the student. Starting it also records, if the microphone is on. */
      var row = el('div', 'sclock'), face = el('span', 'stime', fmtClock(s.secs)), b = el('button', 'btn', 'Start the timer'), left = s.secs, iv = null, rec = null, chunks = [], play = el('div', 'splay');
      b.type = 'button'; face.setAttribute('role', 'timer'); face.setAttribute('aria-live', 'off');
      function show(){ face.textContent = (left < 0 ? '+' : '') + fmtClock(left); face.classList.toggle('over', left < 0); }
      function stopIt(silent){
        if(iv){ clearInterval(iv); iv = null; }
        if(rec && rec.state !== 'inactive'){ try{ rec.stop(); }catch(e){} }
        if(!silent){ b.textContent = 'Start again'; }
      }
      function paintRec(url){ play.textContent = ''; if(!url) return; play.appendChild(el('span', 'smuted', 'Your recording')); var au = el('audio'); au.controls = true; au.src = url; play.appendChild(au); }
      b.addEventListener('click', function(){
        if(iv){ stopIt(); return; }
        var idx = at;
        left = s.secs; show(); b.textContent = 'Stop';
        if(mic){ try{ chunks = []; rec = new MediaRecorder(mic); rec.ondataavailable = function(e){ if(e.data && e.data.size) chunks.push(e.data); }; rec.onstop = function(){ if(!chunks.length) return; if(recs[idx]) URL.revokeObjectURL(recs[idx]); recs[idx] = URL.createObjectURL(new Blob(chunks, {type: rec.mimeType || 'audio/webm'})); paintRec(recs[idx]); }; rec.start(); }catch(e){ rec = null; } }
        iv = setInterval(function(){ left--; show(); if(left === 0){ sBeep(); face.setAttribute('aria-live', 'polite'); } if(left < -59) stopIt(); }, 1000);
      });
      row.appendChild(face); row.appendChild(b); box.appendChild(row); box.appendChild(play); paintRec(recs[at]);
      return {stop: stopIt};
    }
    function go(i){
      cleanup(); at = i; stage.textContent = '';
      var s = steps[i], n = partNo(s.part);
      if(s.end && !(st[n] && st[n].finished_at)) st[n] = {finished_at: new Date().toISOString(), self: (st[n] || {}).self || {}};
      stage.appendChild(partBar(s.part));
      if(s.end) return endOfPart(s.part, n);
      var inPart = steps.filter(function(x){ return x.part === s.part && !x.end; }), k = inPart.indexOf(s) + 1;
      var top = el('p', 'smuted sstep', 'Part ' + n + ' · ' + k + ' of ' + inPart.length + (s.set ? ' · ' + s.set : '') + (s.label ? ' · ' + s.label : ''));
      stage.appendChild(top);
      if(s.extra) stage.appendChild(el('p', 'snote', pack === 'c2' ? 'This card is the extra one used when there are three candidates. Use it for more practice.' : 'This task is the extra one used when there are three candidates. Use it for more practice.'));
      var exb = el('div', 'sex' + (s.big ? ' big' : ''));
      exb.appendChild(el('span', 'swho', 'Examiner'));
      exb.appendChild(el('p', null, s.ex));
      if(s.more) s.more.forEach(function(m){ exb.appendChild(el('p', 'smore', m)); });
      var say = el('button', 'btn small', 'Hear the examiner'); say.type = 'button';
      say.addEventListener('click', function(){ if(!sSay([s.ex].concat(s.more || []).join(' '))) say.textContent = 'Not available in this browser'; });
      if(window.speechSynthesis) exb.appendChild(say);
      stage.appendChild(exb);
      if(s.printed && s.printed.length){ var pq = el('div', 'sprinted'); s.printed.forEach(function(q){ pq.appendChild(el('p', null, q)); }); stage.appendChild(pq); }
      if(s.photos) stage.appendChild(sPhotos(s.photos, urls));
      if(s.sheet) stage.appendChild(sSheet(s.sheet));
      if(s.card) stage.appendChild(sCard(s.card));
      var hint = s.hint || (mode === 'alone' && s.part === 'part3' && pack !== 'c2' ? 'On your own, give your view on each idea and say why, then compare with the model conversation.' : (mode === 'alone' && s.part === 'part2' && pack === 'c2' ? 'On your own, talk through the pictures as if you were sharing your ideas, then compare with the model conversation.' : ''));
      if(hint) stage.appendChild(el('p', 'snote', hint));
      if(s.secs) timer = clock(s, stage);
      nav(i);
    }
    function nav(i){
      var acts = el('div', 'wacts snav'), back = el('button', 'btn', i > 0 ? 'Back' : 'Start screen'), next = el('button', 'btn main', steps[i + 1] && steps[i + 1].end ? 'Finish Part ' + partNo(steps[i].part) : 'Next');
      back.type = next.type = 'button';
      back.addEventListener('click', function(){ if(i > 0) go(i - 1); else start(); });
      next.addEventListener('click', function(){ go(i + 1); window.scrollTo(0, Math.max(0, root.offsetTop - 10)); });
      acts.appendChild(back); acts.appendChild(next); stage.appendChild(acts);
    }
    function endOfPart(p, n){
      var row = st[n] = st[n] || {finished_at: null, self: {}}, self = row.self = row.self || {};
      if(!row.finished_at) row.finished_at = new Date().toISOString();
      var sst = el('span', 'smuted'); sst.setAttribute('role', 'status');
      var sv = saver(sst, function(){ return DB.saveDraft({paper_id: id, q: n, body: '', words: 0, finished_at: row.finished_at, self: self, meta: {mode: mode}}); });
      sv.now();
      stage.appendChild(el('h2', null, 'Part ' + n + ' done'));
      var pk2 = pack === 'c2' && p === 'part3' ? ['part3', 'discussion'] : [p];
      var models = el('div'); pk2.forEach(function(k){ models.appendChild(sModels(D, pack, k)); });
      var bank = el('div'); bank.appendChild(el('p', 'muted', 'Phrases that work well in this part. Try a few of them next time.')); bank.appendChild(sBank(D, p));
      var check = el('div'); check.appendChild(sSelf(pack, self, function(){ sv.soon(); })); check.appendChild(sst);
      stage.appendChild(tabset(['Models', 'Language', 'Your check'], [models, bank, check], 'After Part ' + n));
      var acts = el('div', 'wacts snav'), nx = parts[parts.indexOf(p) + 1];
      var again = el('button', 'btn', 'Do Part ' + n + ' again'); again.type = 'button'; again.addEventListener('click', function(){ go(firstOf(p)); });
      var next = el('button', 'btn main', nx ? 'Go on to Part ' + (n + 1) : 'Back to My papers'); next.type = 'button';
      next.addEventListener('click', function(){ if(nx){ go(firstOf(nx)); window.scrollTo(0, Math.max(0, root.offsetTop - 10)); } else location.href = '/app/'; });
      acts.appendChild(again); acts.appendChild(next); stage.appendChild(acts);
    }
    window.addEventListener('pagehide', cleanup);
    start();
  }

  function speakingReview(id, D, notes, index, urls){
    var by = {}, pos = index.map(function(p){ return p.id; }).indexOf(id), next = index[pos + 1], parts = sParts(pack), steps = sSteps(D, pack);
    notes.forEach(function(n){ by[n.q] = n; });
    var back = $('sback'); back.textContent = '← All papers'; back.href = '/app/review.html#' + pack + '-speaking';
    var head = el('div', 'sheet rvhead-w'), cnt = el('span', 'muted');
    head.appendChild(el('b', null, 'Review: ' + (PACKS[pack] || {}).level + ' speaking test ' + (pos + 1) + ' of ' + index.length + '. ')); head.appendChild(cnt);
    head.appendChild(el('p', 'smuted', 'Tap a photo to see it full size. To mark a photo, say its name (for example 2a-1) in the note for that part.'));
    root.appendChild(head);
    function count(){ var n = Object.keys(by).filter(function(q){ return q !== '0' && by[q].status === 'flag'; }).length; cnt.textContent = n ? n + (n === 1 ? ' part' : ' parts') + ' to change' : 'Nothing marked yet'; }
    parts.forEach(function(p, i){
      var n = i + 1, sh = el('div', 'sheet wreview sreview');
      sh.appendChild(el('h2', null, 'Part ' + n + ' · ' + SPARTNAME[pack][p]));
      steps.forEach(function(s){
        if(s.part !== p || s.end) return;
        var b = el('div', 'srvstep');
        if(s.label || s.set) b.appendChild(el('p', 'slabel', (s.set || s.label) + (s.extra ? ' (extra)' : '')));
        b.appendChild(el('p', s.big ? 'sqaq' : null, s.ex));
        if(s.more) s.more.forEach(function(m){ b.appendChild(el('p', 'smore', m)); });
        if(s.printed) s.printed.forEach(function(q){ b.appendChild(el('p', 'smuted', 'Printed: ' + q)); });
        if(s.photos) b.appendChild(sPhotos(s.photos, urls, true));
        if(s.sheet && /two minutes/.test(s.ex)) b.appendChild(sSheet(s.sheet));
        if(s.card) b.appendChild(sCard(s.card));
        sh.appendChild(b);
      });
      sh.appendChild(el('h3', null, 'Model answers'));
      (pack === 'c2' && p === 'part3' ? ['part3', 'discussion'] : [p]).forEach(function(k){ sh.appendChild(sModels(D, pack, k)); });
      sh.appendChild(el('h3', null, 'Useful language')); sh.appendChild(sBank(D, p));
      flagBox(sh, id, n, p, by, count, 'What should change in Part ' + n);
      root.appendChild(sh);
    });
    var end = el('div', 'sheet rvend'), whole = by[0] || {}, done = whole.status === 'done';
    end.appendChild(el('h2', null, 'The whole test'));
    var ta = el('textarea'), stt = el('span', 'st'); stt.setAttribute('role', 'status'); ta.placeholder = 'Anything about the test as a whole? You can leave this empty.'; ta.setAttribute('aria-label', 'Note on the whole test'); ta.value = whole.note || '';
    function saveWhole(){ return DB.setNote({paper_id: id, q: 0, part: '', status: done ? 'done' : 'open', note: ta.value.trim()}); }
    var sv = saver(stt, saveWhole); ta.addEventListener('input', function(){ sv.soon(); });
    var rowb = el('div', 'rv'), ok = el('button', 'btn main', next ? 'Checked. Next test' : 'Checked. Back to the list'), skip = el('a', 'btn', next ? 'Skip to the next test' : 'Back to the list');
    ok.type = 'button'; skip.href = next ? speakingHref(next.id, true) : back.href;
    ok.addEventListener('click', function(){ done = true; ok.disabled = true; stt.textContent = 'Saving...'; saveWhole().then(function(){ location.href = skip.href; }).catch(function(){ ok.disabled = false; stt.textContent = 'Not saved. Check your connection.'; }); });
    end.appendChild(ta); rowb.appendChild(ok); rowb.appendChild(skip); rowb.appendChild(stt); end.appendChild(rowb);
    if(done) end.appendChild(el('p', 'st', 'You have already marked this test as checked.'));
    root.appendChild(end); count();
  }
}
/* The Speaking section on My papers. */
function speakingSection(pack, list, states){
  var sec = el('section'); sec.setAttribute('aria-label', 'Speaking tests');
  var by = {}, np = sParts(pack).length; states.forEach(function(d){ (by[d.paper_id] = by[d.paper_id] || {})[d.q] = d; });
  var done = 0, cards = el('div', 'paperlist');
  list.forEach(function(p, i){
    var d = by[p.id] || {}, a = el('a', 'pcard'); a.href = speakingHref(p.id);
    var fin = Object.keys(d).filter(function(q){ return d[q].finished_at; }).length;
    var top = el('span', 'ptop'); top.appendChild(el('span', 'eyebrow', 'Speaking test ' + (i + 1)));
    if(fin >= np){ done++; top.appendChild(el('span', 'chip done', 'Finished')); }
    else if(fin) top.appendChild(el('span', 'chip some', fin + ' of ' + np + ' parts done'));
    a.appendChild(top); a.appendChild(el('span', 't', p.title)); a.appendChild(el('span', 'topics', p.topics || '')); cards.appendChild(a);
  });
  var ph = el('div', 'sheet-head'); ph.style.borderColor = 'var(--ink)';
  ph.appendChild(el('h2', null, 'Speaking')); ph.appendChild(el('span', 'lv', done + ' of ' + list.length + ' finished')); sec.appendChild(ph);
  sec.appendChild(el('p', 'muted', 'Go through a full test with the examiner\'s questions, the photos and a timer for each part, alone or with a partner. After each part you compare with model answers and check yourself on the exam criteria.'));
  sec.appendChild(cards);
  if(list.some(function(p){ return p.pdf_student || p.pdf_teacher; })){
    var det = el('details', 'wpdfs'); det.appendChild(el('summary', null, 'Print the speaking tests'));
    var ul = el('ul', 'picklist');
    list.forEach(function(p, i){
      var li = el('li'), l = el('span', 'wpdfrow'); l.appendChild(el('span', 'n', String(i + 1))); l.appendChild(el('span', 't', p.title)); li.appendChild(l);
      var btns = el('span', 'pdfbtns');
      [['pdf_student', 'Candidate paper'], ['pdf_teacher', 'Examiner\'s script and models']].forEach(function(k){
        if(!p[k[0]]) return;
        var b = el('button', 'btn small', k[1]); b.type = 'button'; b.setAttribute('aria-label', k[1] + ' PDF for speaking test ' + (i + 1));
        b.addEventListener('click', function(){ b.disabled = true; DB.pdf(p[k[0]]).then(function(u){ window.open(u, '_blank', 'noopener'); }).catch(function(){ alertMsg('That PDF could not be opened. Try again in a moment.'); }).then(function(){ b.disabled = false; }); });
        btns.appendChild(b);
      });
      li.appendChild(btns); ul.appendChild(li);
    });
    det.appendChild(ul); sec.appendChild(det);
  }
  return sec;
}

/* ---------- boot ---------- */
function boot(){
  showDemo();
  if(LIVE){ sb.auth.onAuthStateChange(function(ev){ if(ev === 'SIGNED_IN' && PAGE === 'app-home' && $('signin') && !$('signin').hidden) location.reload(); }); }
  DB.user().then(function(user){
    var acc = document.querySelector('[data-account]'); if(acc && user){ acc.textContent = 'My papers'; acc.href = '/app/'; }
    if(PAGE === 'app-home'){ if(user) home(user); else showSignIn(); }
    else if(PAGE === 'app-paper') reader(user);
    else if(PAGE === 'app-mistakes') mistakesPage(user);
    else if(PAGE === 'app-review') reviewPage(user);
    else if(PAGE === 'app-writing') writingPage(user);
    else if(PAGE === 'app-speaking') speakingPage(user);
  });
}
if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
