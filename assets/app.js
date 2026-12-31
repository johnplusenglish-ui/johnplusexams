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
/* The free tests (/free/) use the same screens as the paid papers. Their pages set JPX_FREE to the id of a free paper ('b2-00',
   'b2-w00', 'b2-s00'). There's no sign-in and nothing reaches the database: the papers are public files and answers stay in this browser. */
var FREE = window.JPX_FREE || '';
function qs(k){ if(FREE && k !== 'part') return k === 'id' ? FREE : null; return new URLSearchParams(location.search).get(k); }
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
  papers: function(ids){ return Promise.all(ids.map(function(i){ return Demo.paper(i).catch(function(){ return null; }); })).then(function(l){ var m = {}; ids.forEach(function(i, n){ if(l[n]) m[i] = l[n]; }); return m; }); },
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
  photos: function(list){ var m = {}; list.forEach(function(p){ m[p] = '/private-demo/' + p; }); return Promise.resolve(m); },
  sound: function(path){ return Promise.resolve('/private-demo/' + path); },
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
  papers: function(ids){ return sb.from('papers').select('id,data').in('id', ids).then(function(r){ if(r.error) throw r.error; var m = {}; r.data.forEach(function(x){ m[x.id] = x.data; }); return m; }); },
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
  /* The speaking photos, from the same private bucket as the PDFs: links for all of them in one request. */
  photos: function(list){ return sb.storage.from('pdfs').createSignedUrls(list, 3600).then(function(r){ if(r.error) throw r.error; var m = {}; r.data.forEach(function(x){ if(x.signedUrl) m[x.path] = x.signedUrl; }); return m; }); },
  /* A listening recording, from the same private bucket. The link lasts three hours, longer than the test. */
  sound: function(path){ return sb.storage.from('pdfs').createSignedUrl(path, 10800).then(function(r){ if(r.error) throw r.error; return r.data.signedUrl; }); },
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
var Free = Object.assign({}, Demo, {
  user: function(){ return Promise.resolve({email: '', id: 'free'}); },
  index: function(){ return Promise.resolve([]); },
  paper: function(id){ return fetch('/free/data/' + id + '.json').then(function(r){ if(!r.ok) throw new Error('missing'); return r.json(); }); },
  attempts: function(){ return Promise.resolve([]); }, saveAttempt: function(){ return Promise.resolve(); }, saveMarks: function(){ return Promise.resolve(); },
  mistakes: function(){ return Promise.resolve([]); }, allMistakes: function(){ return Promise.resolve([]); }, reviewer: function(){ return Promise.resolve(false); },
  photos: function(list){ var m = {}; list.forEach(function(p){ m[p] = '/free/photos/' + p; }); return Promise.resolve(m); },
  sound: function(path){ return Promise.resolve('/free/sound/' + path); },
  drafts: function(paperId){ return Promise.resolve(LS.get('jpx-free-drafts', []).filter(function(d){ return d.paper_id === paperId; })); },
  saveDraft: function(d){ var l = LS.get('jpx-free-drafts', []).filter(function(x){ return !(x.paper_id === d.paper_id && x.q === d.q); }); d.updated_at = new Date().toISOString(); l.push(d); LS.set('jpx-free-drafts', l); return Promise.resolve(); }
});
var DB = FREE ? Free : LIVE || LS.get('jpx-test-cache', 0) ? remember(LIVE ? Live : Demo) : Demo;
/* What was fetched is kept for this browser tab, so moving between pages doesn't ask for it all again. Two callers at once share
   one request. Anything you save clears the lists it changes, signing out clears everything, and review mode never uses the copy. */
function remember(D){
  var PRE = 'jpx-c:', flying = {}, M = Object.create(D), REVIEW = qs('review') === '1', MIN = 60000;
  function read(k, ttl){ try{ var v = JSON.parse(sessionStorage.getItem(PRE + k)); return v && Date.now() - v.t < ttl ? v : null; }catch(e){ return null; } }
  function drop(re){ try{ Object.keys(sessionStorage).forEach(function(k){ if(k.indexOf(PRE) === 0 && (!re || re.test(k.slice(PRE.length)))) sessionStorage.removeItem(k); }); }catch(e){} }
  function write(k, d){ var v = JSON.stringify({t: Date.now(), d: d}); try{ sessionStorage.setItem(PRE + k, v); }catch(e){ drop(/^paper:/); try{ sessionStorage.setItem(PRE + k, v); }catch(e2){} } }
  function keep(k, ttl, get, ok){
    if(!REVIEW){ var v = read(k, ttl); if(v) return Promise.resolve(v.d); }
    if(flying[k]) return flying[k];
    var f = flying[k] = get().then(function(d){ if(flying[k] === f){ delete flying[k]; if(!REVIEW && (!ok || ok(d))) write(k, d); } return d; }, function(e){ if(flying[k] === f) delete flying[k]; throw e; });
    return f;
  }
  function some(d){ return !!(d && d.length); }
  M.entitlements = function(){ return keep('ent', 10 * MIN, D.entitlements, some); };
  M.index = function(p){ return keep('index:' + p, 10 * MIN, function(){ return D.index(p); }, some); };
  M.paper = function(id){ return keep('paper:' + id, 15 * MIN, function(){ return D.paper(id); }).then(function(d){ return JSON.parse(JSON.stringify(d)); }); };
  /* Several papers in one request: the ones already here come from the copy. */
  M.papers = function(ids){
    var got = {}, need = ids.filter(function(i){ var v = REVIEW ? null : read('paper:' + i, 15 * MIN); if(v) got[i] = v.d; return !v; });
    if(!need.length) return Promise.resolve(got);
    return D.papers(need).then(function(m){ Object.keys(m).forEach(function(i){ got[i] = m[i]; if(!REVIEW) write('paper:' + i, m[i]); }); return got; });
  };
  M.attempts = function(){ return keep('attempts', 2 * MIN, D.attempts); };
  M.allMistakes = function(){ return keep('mistakes', 2 * MIN, D.allMistakes); };
  M.draftStates = function(){ return keep('drafts', 2 * MIN, D.draftStates); };
  M.reviewer = function(){ return keep('reviewer', 10 * MIN, D.reviewer); };
  function changes(name, re){ M[name] = function(){ function clear(){ drop(re); Object.keys(flying).forEach(function(k){ if(re.test(k)) delete flying[k]; }); } clear(); var r = D[name].apply(D, arguments); Promise.resolve(r).then(clear, clear); return r; }; }
  changes('saveAttempt', /^attempts$/); changes('saveMarks', /^mistakes$/); changes('resolve', /^mistakes$/); changes('saveDraft', /^drafts$/);
  M.signOut = function(){ drop(); return D.signOut(); };
  /* Photo links last an hour; keeping them means the browser can use the photo it already has. */
  M.photos = function(list){
    var got = {}, need = list.filter(function(p){ var v = read('photo:' + p, 50 * MIN); if(v) got[p] = v.d; return !v; });
    if(!need.length) return Promise.resolve(got);
    return D.photos(need).then(function(m){ Object.keys(m).forEach(function(p){ got[p] = m[p]; write('photo:' + p, m[p]); }); return got; });
  };
  return M;
}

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
/* What a paper is, from its id: 'c1-07' is Use of English, 'c1-w07' writing, 'c1-s07' speaking, 'c1-r07' reading, 'c1-l07' listening. */
function kindOf(id){ var m = /-([wsrl])\d+$/.exec(id || ''); return m ? {w: 'writing', s: 'speaking', r: 'reading', l: 'listening'}[m[1]] : 'uoe'; }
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
/* Parts 5 and up are Reading. In the exam they are the same paper as Parts 1 to 4, so 'c1-01' and 'c1-r01' make full paper 1. */
var RPARTS = ['part5', 'part6', 'part7', 'part8'];
function rKeys(pack){ return pack === 'c1' ? RPARTS : RPARTS.slice(0, 3); }
function partName(pack, pk){
  if(PARTNAMES[pk]) return PARTNAMES[pk];
  return (pack === 'c1' ? {part5: 'Multiple choice', part6: 'Cross-text multiple matching', part7: 'Gapped text', part8: 'Multiple matching'} : {part5: 'Multiple choice', part6: 'Gapped text', part7: 'Multiple matching'})[pk];
}
function readingOf(id){ return id.replace('-', '-r'); }
function uoeOf(rid){ return rid.replace('-r', '-'); }
var NOLOAD = 'This page did not load. Check your connection and refresh.';
var BACKLABEL = FREE ? 'Free tests' : undefined;
var EXAMTIME = {b2: 75, c1: 90, c2: 90};
/* Everything My papers shows for one level, worked out from the best attempt at each part. rlist is the level's reading papers. */
function summarise(pack, list, bp, all, rlist){
  var rd = {}; (rlist || []).forEach(function(r){ rd[r.id] = r; });
  var S = {pack: pack, papers: [], done: 0, started: 0, score: 0, max: 0, parts: {}, open: 0, fixed: 0, openBy: {}, keys: PKS.concat(rlist && rlist.length ? rKeys(pack) : [])};
  S.keys.forEach(function(pk){ S.parts[pk] = {score: 0, max: 0, n: 0}; S.openBy[pk] = 0; });
  list.forEach(function(p, i){
    var r = rd[readingOf(p.id)] || null, P = {row: p, reading: r, keys: PKS.concat(r ? rKeys(pack) : []), n: i + 1, score: 0, max: 0, nparts: 0, parts: {}};
    P.keys.forEach(function(pk){
      var x = bp[(RPARTS.indexOf(pk) >= 0 ? r.id : p.id) + '|' + pk]; if(!x) return;
      P.parts[pk] = x; P.score += x.score; P.max += x.max; P.nparts++;
      S.parts[pk].score += x.score; S.parts[pk].max += x.max; S.parts[pk].n++;
    });
    P.full = P.nparts === P.keys.length;
    if(P.nparts){ S.started++; S.score += P.score; S.max += P.max; }
    if(P.full) S.done++;
    S.papers.push(P);
  });
  all.forEach(function(m){ if(packOf(m.paper_id) !== pack) return; if(m.resolved) S.fixed++; else { S.open++; if(S.openBy[m.part] != null) S.openBy[m.part]++; } });
  var tried = S.keys.filter(function(pk){ return S.parts[pk].n; });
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
var PASS = 60, PASSES = {b2: 60, c1: 62, c2: 63}; /* the pass level for the whole Reading and Use of English paper, from Cambridge's conversion guide (November 2023) */
function paperHref(P){ return '/app/paper.html?id=' + encodeURIComponent(P.row.id); }
function dayKey(d){ return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function pgSec(cls, title, sub){
  var s = el('section', 'pg-sec' + (cls ? ' ' + cls : '')), h = el('div', 'pg-h');
  s.setAttribute('aria-label', title); h.appendChild(el('h3', null, title)); if(sub) h.appendChild(el('span', null, sub)); s.appendChild(h);
  return s;
}

/* The headline: average score on a 0 to 100 ruler, beside the score for each finished paper. */
function pgTop(S, fin, sc){
  PASS = PASSES[S.pack] || 60;
  var top = el('div', 'pg-top'), l = el('div', 'pg-score'), avg = S.max ? pct(S.score, S.max) : null;
  l.appendChild(el('span', 'pg-lab', 'Average score'));
  var big = el('p', 'pg-big');
  if(avg == null) big.appendChild(el('strong', null, 'No score yet'));
  else { big.appendChild(el('b', 'num', String(avg))); big.appendChild(el('span', null, '%')); }
  l.appendChild(big);
  var r = el('div', 'pg-ruler'); r.setAttribute('aria-hidden', 'true');
  var pass = el('i', 'pass'); pass.style.left = PASS + '%'; r.appendChild(pass);
  if(avg != null){ var me = el('i', 'me'); me.style.left = avg + '%'; r.appendChild(me); }
  [['0', 0], ['About a pass: ' + PASS, PASS], ['100', 100]].forEach(function(x){ var s = el('span', x[1] === 0 ? 'a' : x[1] === 100 ? 'z' : null, x[0]); s.style.left = x[1] + '%'; r.appendChild(s); });
  l.appendChild(r); l.appendChild(el('p', 'pg-note', 'For Reading and Use of English only. Your exam result is an average of five scores.'));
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
  if(!fin.length){ tr.appendChild(el('p', 'pg-none', S.started ? 'Finish every part of a paper and it shows here.' : 'Each paper you finish adds a point to this graph.')); return top; }
  var lastW = 0;
  if(window.ResizeObserver) new ResizeObserver(function(){ var w = tr.clientWidth; if(w && Math.abs(w - lastW) > 1){ lastW = w; drawTrend(tr, S, fin); } }).observe(tr);
  else setTimeout(function(){ drawTrend(tr, S, fin); }, 0);
  return top;
}
function trendMax(S){ var xs = T10(S), l = S.papers.filter(function(P){ return !xs || P.reading; }); return !xs || S.papers.some(function(P){ return !P.reading && P.full; }) ? S.papers.length : l[l.length - 1].n; }
function drawTrend(box, S, fin){
  box.textContent = '';
  var big = (parseFloat(getComputedStyle(document.documentElement).fontSize) || 16) / 16, W = Math.max(280, box.clientWidth / big), H = 230, l = 30, rt = 16, t = 24, b = 28, n = trendMax(S);
  var INK = '#0B0D12', SOFT = '#6B7185', RULE = '#E3E6EC', SKY = '#2176FF';
  var pts = fin.map(function(P){ return {P: P, v: pct(P.score, P.max)}; });
  var lo = Math.min(40, Math.floor(Math.min.apply(null, pts.map(function(q){ return q.v; })) / 20) * 20);
  function X(i){ return l + (n === 1 ? (W - l - rt) / 2 : (i - 1) * (W - l - rt) / (n - 1)); }
  function Y(v){ return t + (100 - v) * (H - t - b) / (100 - lo); }
  var s = svgEl('svg', {viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': 'Score for each finished paper: ' + pts.map(function(q){ return 'Paper ' + q.P.n + ' ' + q.v + '%'; }).join(', ')});
  function txt(x, y, a, v, at){ var e = svgEl('text', Object.assign({x: x, y: y, 'text-anchor': a, fill: SOFT, 'font-size': 13, 'font-family': 'Inter,sans-serif'}, at || {})); e.textContent = v; s.appendChild(e); return e; }
  for(var v = lo; v <= 100; v += 20){ s.appendChild(svgEl('line', {x1: l, x2: W - rt, y1: Y(v), y2: Y(v), stroke: v === lo ? INK : RULE, 'stroke-width': 1})); txt(l - 8, Y(v) + 4, 'end', v); }
  if(lo < PASS){ s.appendChild(svgEl('line', {x1: l, x2: W - rt, y1: Y(PASS), y2: Y(PASS), stroke: SOFT, 'stroke-width': 1, 'stroke-dasharray': '2 4'})); txt(W - rt, Y(PASS) + 14, 'end', 'Pass, about ' + PASS + '%'); }
  var every = n > 24 ? 4 : n > 12 ? 2 : 1;
  for(var i = 1; i <= n; i += every) txt(X(i), H - 8, 'middle', i);
  var d = pts.map(function(q, i){ return (i ? 'L' : 'M') + X(q.P.n).toFixed(1) + ' ' + Y(q.v).toFixed(1); }).join(' '), last = pts[pts.length - 1];
  if(pts.length > 1) s.appendChild(svgEl('path', {d: d, fill: 'none', stroke: INK, 'stroke-width': 1.75, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', pathLength: 1, 'class': 'pg-tline'}));
  pts.forEach(function(q){ if(q !== last) s.appendChild(svgEl('circle', {cx: X(q.P.n), cy: Y(q.v), r: 3, fill: '#fff', stroke: INK, 'stroke-width': 1.75})); });
  s.appendChild(svgEl('circle', {cx: X(last.P.n), cy: Y(last.v), r: 5.5, fill: SKY, stroke: '#fff', 'stroke-width': 2}));
  txt(Math.max(l + 14, Math.min(X(last.P.n), W - rt - 14)), Y(last.v) - 13, 'middle', last.v + '%', {fill: INK, 'font-size': 14, 'font-weight': 600, 'font-family': 'Outfit,sans-serif'});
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
  var xs = T10(S), core = S.papers.filter(function(P){ return !xs || P.reading; }), cd = core.filter(function(P){ return P.full; }).length;
  [['Papers finished', String(cd), 'of ' + core.length + (S.done > cd ? ', and ' + (S.done - cd) + ' extra' : '')], ['Marks earned', String(S.score), 'of ' + S.max], ['Best paper', bi < 0 ? 'None yet' : sc[bi] + '%', bi < 0 ? '' : 'Paper ' + fin[bi].n], ['Day streak', String(streak), streak === 1 ? 'day' : 'days']].forEach(function(f){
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
  var c = pgSec('pg-parts', 'Score by part', 'Your best marks so far');
  S.keys.forEach(function(pk, j){
    var x = S.parts[pk], row = el('div', 'pg-part'), lab = el('div', 'pg-plab'), v = pct(x.score, x.max);
    lab.appendChild(el('b', null, 'Part ' + (j + 1))); lab.appendChild(el('span', null, partName(S.pack, pk)));
    if(S.weak === pk) lab.appendChild(el('span', 'chip some', 'Work on this first'));
    row.appendChild(lab);
    var tr = el('div', 'pg-track'), f = el('i'); f.style.width = (x.n ? Math.max(v, 1) : 0) + '%'; tr.appendChild(f); row.appendChild(tr);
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
  S.keys.forEach(function(pk, j){ var li = el('li'); li.appendChild(el('span', null, 'Part ' + (j + 1) + ', ' + partName(S.pack, pk).toLowerCase())); li.appendChild(el('b', 'num', String(S.openBy[pk]))); ul.appendChild(li); });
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
  var fin = S.papers.filter(function(P){ return P.full; }), sc = fin.map(function(P){ return pct(P.score, P.max); });
  var sh = el('section', 'sheet pg-sheet'); sh.setAttribute('aria-label', 'Your progress in ' + PACKS[S.pack].level);
  var hd = el('div', 'sheet-head'); hd.appendChild(el('h2', null, 'Progress')); hd.appendChild(el('span', 'lv', PACKS[S.pack].name)); sh.appendChild(hd);
  sh.appendChild(pgTop(S, fin, sc));
  sh.appendChild(pgFacts(S, fin, sc, A.streak));
  var two = el('div', 'pg-two'); two.appendChild(pgParts(S)); two.appendChild(pgMistakes(S)); sh.appendChild(two);
  pg.appendChild(sh);
  return pg;
}
/* A list of papers as a mark sheet: one row each, a box for every part, the total at the end.
   rows: [{n, href, title, topics, cells: ['7/8', '', ...], total}]. */
function markSheet(label, cols, first, rows, totalHead){
  var t = el('table', 'ms' + (cols.length > 4 ? ' eight' : '')), h = el('thead'), tr = el('tr'), b = el('tbody'); t.setAttribute('aria-label', label); t.style.setProperty('--np', cols.length);
  var th = el('th', 'n'); th.appendChild(el('span', 'sr', 'Number')); tr.appendChild(th); tr.appendChild(el('th', 't', first));
  cols.forEach(function(c){ tr.appendChild(el('th', 'c', c)); }); tr.appendChild(el('th', 'tot', totalHead));
  Array.prototype.forEach.call(tr.children, function(x){ x.scope = 'col'; }); h.appendChild(tr); t.appendChild(h);
  rows.forEach(function(r){
    var x = el('tr'); x.appendChild(el('td', 'n', String(r.n)));
    var c = el('td', 't'), a = el('a', null, r.title); a.href = r.href; c.appendChild(a); if(r.topics) c.appendChild(el('small', null, r.topics.replace(/ · /g, ', '))); x.appendChild(c);
    r.cells.forEach(function(v, i){ var d = el('td', 'c' + (v ? ' has' : '')), bx = el('i'); bx.dataset.n = cols[i].replace('Part ', ''); bx.appendChild(el('span', null, v || '')); if(!v) bx.appendChild(el('span', 'sr', 'not done')); d.appendChild(bx); x.appendChild(d); });
    x.appendChild(el('td', 'tot', r.total || '')); b.appendChild(x);
  });
  t.appendChild(b); return t;
}
/* The one paper to do now. */
function nextLine(noun, n, title, note, started, href){
  var c = el('div', 'next'), t = el('div'), a = el('a', 'btn main', (started ? 'Continue ' : 'Start ') + noun + ' ' + n); a.href = href;
  t.appendChild(el('b', null, title)); t.appendChild(el('span', null, note)); c.appendChild(t); c.appendChild(a); return c;
}
function sheetPart(label, rows, cols, first, noun, total, note, quiet){
  var sec = el('section'); sec.setAttribute('aria-label', label); if(note) sec.appendChild(el('p', 'secnote', note));
  var nx = quiet ? null : rows.filter(function(r){ return !r.full; })[0];
  if(nx){ var got = nx.cells.filter(Boolean).length, miss = cols[nx.cells.map(function(v){ return !!v; }).indexOf(false)]; sec.appendChild(nextLine(noun, nx.n, nx.title, got || nx.begun ? (miss ? miss + ' is next.' : 'You have started this one.') : 'Your next ' + noun + '.', !!(got || nx.begun), nx.href)); }
  sec.appendChild(markSheet(label, cols, first, rows, total)); return sec;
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
  var BOOK_ED = {b2: 'v5', c1: 'v6', c2: 'v10'};  /* the newest edition of each book in Supabase */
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
/* My papers shows one level and one section at a time. The address keeps both (#c1-writing), so the back
   link on a paper returns to the same place. */
/* The extra Use of English papers have no tab: a line under the tests opens them (#c1-extra). */
var SECS = [['tests', 'Full tests'], ['parts', 'By part'], ['progress', 'Progress'], ['downloads', 'Files']];
function secHead(title, side){
  var h = el('div', 'sheet-head'); h.style.borderColor = 'var(--ink)'; h.appendChild(el('h2', null, title)); if(side) h.appendChild(el('span', 'lv', side)); return h;
}
/* A full test is the whole exam under one number: test 3 is 'c1-03' with 'c1-r03', then 'c1-w03', listening and 'c1-s03'.
   A paper the account can't see yet, or one that isn't made yet, keeps its place as Coming soon. */
function numOf(id){ return Number(/(\d+)$/.exec(id)[1]); }
var PAPERTIME = {
  b2: {uoe: '1 hour 15 minutes', writing: '1 hour 20 minutes', listening: 'About 40 minutes', speaking: '14 minutes'},
  c1: {uoe: '1 hour 30 minutes', writing: '1 hour 30 minutes', listening: 'About 40 minutes', speaking: '15 minutes'},
  c2: {uoe: '1 hour 30 minutes', writing: '1 hour 30 minutes', listening: 'About 40 minutes', speaking: '16 minutes'}
};
function tests(S, wlist, slist, states, llist, bp){
  var by = {}, at = {}, pack = S.pack; states.forEach(function(d){ (by[d.paper_id] = by[d.paper_id] || {})[d.q] = d; });
  function t(n){ return at[n] = at[n] || {n: n, papers: {}}; }
  function parts(n){ var a = []; for(var i = 1; i <= n; i++) a.push('Part ' + i); return a; }
  S.papers.forEach(function(P){
    if(!P.reading) return;
    t(numOf(P.row.id)).papers.uoe = {href: paperHref(P), title: P.row.title, cols: parts(P.keys.length), cells: P.keys.map(function(pk){ var x = P.parts[pk]; return x ? x.score + '/' + x.max : ''; }), full: P.full, total: P.full ? P.score + '/' + P.max : ''};
  });
  wlist.forEach(function(p){
    var d = by[p.id] || {}, one = function(qs){ var f = qs.some(function(q){ return d[q] && d[q].finished_at; }), w = qs.some(function(q){ return d[q] && d[q].words; }); return f ? 'Done' : w ? 'Draft' : ''; }, c = [one([1]), one([2, 3, 4])];
    t(numOf(p.id)).papers.writing = {href: writingHref(p.id), title: p.title, cols: parts(2), cells: c, full: c[0] === 'Done' && c[1] === 'Done', total: ''};
  });
  (llist || []).forEach(function(p){
    var sc = 0, mx = 0, c = PKS.map(function(k){ var x = bp[p.id + '|' + k]; if(!x) return ''; sc += x.score; mx += x.max; return x.score + '/' + x.max; }), f = c.every(Boolean);
    t(numOf(p.id)).papers.listening = {href: listeningHref(p.id), title: p.title, cols: parts(4), cells: c, full: f, total: f ? sc + '/' + mx : ''};
  });
  slist.forEach(function(p){
    var d = by[p.id] || {}, np = sParts(pack).length, c = parts(np).map(function(x, j){ return d[j + 1] && d[j + 1].finished_at ? 'Done' : ''; });
    t(numOf(p.id)).papers.speaking = {href: speakingHref(p.id), title: p.title, cols: parts(np), cells: c, full: c.every(Boolean), total: ''};
  });
  return Object.keys(at).map(Number).sort(function(a, b){ return a - b; }).map(function(n){
    var x = at[n], ks = Object.keys(x.papers); x.full = ks.every(function(k){ return x.papers[k].full; }); x.begun = ks.some(function(k){ return x.papers[k].cells.some(Boolean); }); return x;
  });
}
function testsView(pack, T, n, X){
  var box = el('section'), strip = el('div', 'tstrip'), row = el('div', 'tnums'), body = el('div'), KEY = 'jpx-test-' + pack, bs = {}; box.setAttribute('aria-label', 'Full tests');
  strip.appendChild(el('span', 'tlab', 'Test')); strip.appendChild(row); box.appendChild(strip); box.appendChild(body);
  var fin = T.filter(function(t){ return t.full; }).length; if(fin) strip.appendChild(el('span', 'tdone', fin + ' of ' + T.length + ' done'));
  if(X && X.length){
    var m = el('p', 'textra'), xa = el('a', null, X.length + ' extra papers'), xd = X.filter(function(P){ return P.full; }).length; xa.href = '#' + pack + '-extra';
    m.appendChild(document.createTextNode('Want more Use of English? ')); m.appendChild(xa); if(xd) m.appendChild(el('span', null, xd + ' of ' + X.length + ' done')); box.appendChild(m);
  } row.setAttribute('role', 'group'); row.setAttribute('aria-label', 'Choose a test');
  T.forEach(function(t){
    var b = el('button', 'tnum' + (t.full ? ' full' : t.begun ? ' begun' : ''), String(t.n)); b.type = 'button'; b.setAttribute('aria-label', 'Test ' + t.n + (t.full ? ', finished' : t.begun ? ', started' : ''));
    b.addEventListener('click', function(){ open(t.n); }); bs[t.n] = b; row.appendChild(b);
  });
  function open(k){
    var t = T.filter(function(x){ return x.n === k; })[0]; Object.keys(bs).forEach(function(x){ if(Number(x) === k) bs[x].setAttribute('aria-current', 'true'); else bs[x].removeAttribute('aria-current'); });
    try{ localStorage.setItem(KEY, String(k)); history.replaceState(null, '', '#' + pack + '-test' + k); }catch(e){}
    warm(k); body.textContent = ''; body.appendChild(el('h2', 'tname', 'Test ' + k));
    var next = ['uoe', 'writing', 'listening', 'speaking'].filter(function(x){ return t.papers[x] && !t.papers[x].full; })[0];
    [['uoe', 'Reading and Use of English'], ['writing', 'Writing'], ['listening', 'Listening'], ['speaking', 'Speaking']].forEach(function(x){
      var P = t.papers[x[0]], r = el('div', 'tpaper' + (P ? '' : ' soon')), h = el('div', 'thead'), hd = el('h3');
      if(P){ var a = el('a', null, x[1]); a.href = P.href; hd.appendChild(a); } else hd.textContent = x[1];
      h.appendChild(hd); h.appendChild(el('p', null, P ? PAPERTIME[pack][x[0]] : 'Coming soon')); r.appendChild(h);
      if(P){
        var c = el('div', 'tcells'); P.cells.forEach(function(v, i){ var b = el('span', 'tcell' + (v ? ' has' : '')); b.appendChild(el('b', null, String(i + 1))); b.appendChild(el('span', null, v)); b.setAttribute('role', 'img'); b.setAttribute('aria-label', P.cols[i] + ', ' + (v || 'not done')); c.appendChild(b); }); r.appendChild(c);
        var go = el('div', 'tgo'), begun = P.cells.some(Boolean); if(P.total) go.appendChild(el('b', null, P.total));
        var g = el('a', 'btn' + (x[0] === next ? ' main' : ''), P.full ? 'Open' : begun ? 'Continue' : 'Start'); g.href = P.href; g.setAttribute('aria-label', g.textContent + ' ' + x[1] + ', test ' + k); go.appendChild(g); r.appendChild(go);
      }
      body.appendChild(r);
    });
  }
  /* fetch the open test's papers while the student is looking at the list, so they open at once */
  function warm(k){ clearTimeout(warm.t); warm.t = setTimeout(function(){ ['-', '-r', '-w', '-s'].concat((T.filter(function(t){ return t.n === k; })[0] || {papers: {}}).papers.listening ? ['-l'] : []).forEach(function(x){ if(LIVE) DB.paper(pack + x + ('0' + k).slice(-2)).catch(function(){}); }); }, 600); }
  var saved = 0; try{ saved = Number(localStorage.getItem(KEY)); }catch(e){}
  var has = function(k){ return !!bs[k]; }, first = T.filter(function(t){ return !t.full; })[0] || T[0];
  open(has(n) ? n : has(saved) && !T.filter(function(t){ return t.n === saved; })[0].full ? saved : first.n);
  return box;
}
/* By part: choose a kind of task, then do it in one paper after another. Keys: u1 to u8 (Reading and Use of English), w1 and w2, l1 to l4, s1 to s4. */
function partHref(id, k){
  var n = k.slice(1), base = k[0] === 'w' ? '/app/writing.html?id=' + id + '&part=p' + n : k[0] === 's' ? '/app/speaking.html?id=' + id + '&part=part' + n : k[0] === 'l' ? '/app/listening.html?id=' + id + '&part=part' + n : '/app/paper.html?id=' + (kindOf(id) === 'reading' ? uoeOf(id) : id) + '&part=part' + n;
  return base + '&by=part';
}
function partList(ix, pack, k){
  var kind = k[0] === 'w' ? 'writing' : k[0] === 's' ? 'speaking' : k[0] === 'l' ? 'listening' : Number(k[1]) > 4 ? 'reading' : 'uoe'; return onlyKind(ix, kind);
}
function partTitle(pack, k){ var n = k.slice(1); return k[0] === 'w' ? (n === '1' ? 'Essay' : 'Choose one question') : k[0] === 's' ? SPARTNAME[pack]['part' + n] : k[0] === 'l' ? lPartName(pack, n) : partName(pack, 'part' + n); }
/* When a paper was opened from By part: its own name, the way back and the same part of the next paper. */
function byPart(ix, id){
  if(qs('by') !== 'part') return null;
  var kind = kindOf(id), pt = qs('part') || '', k = (kind === 'writing' ? 'w' : kind === 'speaking' ? 's' : kind === 'listening' ? 'l' : 'u') + pt.replace(/\D/g, ''), pack = packOf(id), l = partList(ix || [], pack, k), i = l.map(function(p){ return numOf(p.id); }).indexOf(numOf(id)), nx = l[i + 1];
  return {k: k, name: 'Paper ' + numOf(id), level: (PACKS[pack].name || '').split(' \u00b7 ')[0] + (k[0] === 'w' ? ' Writing' : k[0] === 's' ? ' Speaking' : k[0] === 'l' ? ' Listening' : l.length && numOf(id) > 10 ? ' Use of English' : ' Reading and Use of English'),
    finish: nx ? {href: partHref(nx.id, k), label: 'Next: paper ' + numOf(nx.id)} : {href: '/app/#' + pack + '-part' + k, label: 'Finish'}};
}
/* The other parts of the paper stay one tap away; the address, the way back and the next paper follow the part in view. */
function movedTo(pack){
  return function(k, back){ var u = new URL(location.href); u.searchParams.set('part', k); history.replaceState(null, '', u); back.href = backTo(pack); };
}
/* The numbers of the extra papers (no reading half), or null when the pack has no full tests to put first. */
function T10(S){ var x = {}, full = 0, n = 0; S.papers.forEach(function(P){ if(P.reading) full++; else { x[numOf(P.row.id)] = true; n++; } }); return full && n ? x : null; }
function partsView(S, wlist, slist, states, rlist, bp, k, llist){
  var pack = S.pack, box = el('section'), pick = el('div', 'ppick'), body = el('div'), KEY = 'jpx-part-' + pack, bs = {}, by = {}; box.setAttribute('aria-label', 'By part');
  states.forEach(function(d){ (by[d.paper_id] = by[d.paper_id] || {})[d.q] = d; });
  var ulist = S.papers.map(function(P){ return P.row; }), all = ulist.concat(rlist, wlist, slist, llist || []), groups = [['Reading and Use of English', 'u', rlist.length ? S.keys.length : 4], ['Writing', 'w', wlist.length ? 2 : 0], ['Listening', 'l', (llist || []).length ? 4 : 0], ['Speaking', 's', slist.length ? sParts(pack).length : 0]];
  groups.forEach(function(g){
    if(!g[2]) return; var row = el('div', 'prow1'), nums = el('div', 'tnums'); row.appendChild(el('span', 'tlab', g[0])); nums.setAttribute('role', 'group'); nums.setAttribute('aria-label', g[0] + ', choose a part');
    for(var i = 1; i <= g[2]; i++) (function(key, n){ var b = el('button', 'tnum', String(n)); b.type = 'button'; b.setAttribute('aria-label', g[0] + ' Part ' + n + ', ' + partTitle(pack, key)); b.addEventListener('click', function(){ open(key); }); bs[key] = b; nums.appendChild(b); })(g[1] + i, i);
    row.appendChild(nums); pick.appendChild(row);
  });
  box.appendChild(pick); box.appendChild(body);
  function open(key){
    Object.keys(bs).forEach(function(x){ if(x === key) bs[x].setAttribute('aria-current', 'true'); else bs[x].removeAttribute('aria-current'); });
    try{ localStorage.setItem(KEY, key); history.replaceState(null, '', '#' + pack + '-part' + key); }catch(e){}
    var n = Number(key.slice(1)), t = key[0], list = partList(all, pack, key), rows = list.map(function(p){
      var v = '', full = false, title = p.title, tp = String(p.topics || '').split(' \u00b7 '), d = by[p.id] || {};
      if(t === 'l'){ var y = bp[p.id + '|part' + n]; if(y){ v = y.score + '/' + y.max; full = true; } title = tp[n - 1] || p.title; }
      else if(t === 'u'){ var x = bp[p.id + '|part' + n]; if(x){ v = x.score + '/' + x.max; full = true; } var j = n > 4 ? n - 5 : n - 1; title = n === 4 ? 'Paper ' + numOf(p.id) : j ? tp[j - 1] || p.title : p.title; }
      else if(t === 'w'){ var q = n === 1 ? [1] : [2, 3, 4]; full = q.some(function(a){ return d[a] && d[a].finished_at; }); v = full ? 'Done' : q.some(function(a){ return d[a] && d[a].words; }) ? 'Draft' : ''; }
      else { full = !!(d[n] && d[n].finished_at); v = full ? 'Done' : ''; }
      return {n: numOf(p.id), href: partHref(p.id, key), title: cap(title), topics: '', cells: [v], full: full, begun: !!v, total: ''};
    });
    body.textContent = ''; body.appendChild(el('h2', 'tname', 'Part ' + n + ': ' + partTitle(pack, key).toLowerCase()));
    var xs = T10(S), more = xs ? rows.filter(function(r){ return xs[r.n]; }) : [], main = rows.filter(function(r){ return more.indexOf(r) < 0; });
    var nx = rows.filter(function(r){ return !r.full; })[0], set = nx && more.indexOf(nx) >= 0 ? more : main, dn = set.filter(function(r){ return r.full; }).length;
    if(nx) body.appendChild(nextLine('paper', nx.n, nx.title, dn + ' of ' + set.length + (set === more ? ' extra papers done' : ' done'), nx.begun, nx.href));
    var sheet = function(label, l){ var ms = markSheet(label, [t === 'u' || t === 'l' ? 'Best score' : 'Done'], 'Paper', l, ''); ms.classList.add('onecol'); return ms; };
    body.appendChild(sheet('Part ' + n + ' in every test', main));
    if(more.length){ var d2 = el('details', 'pmore'); d2.appendChild(el('summary', null, more.length + ' extra papers')); d2.appendChild(sheet('Part ' + n + ' in the extra papers', more)); d2.open = set === more; body.appendChild(d2); }
  }
  var saved = ''; try{ saved = localStorage.getItem(KEY); }catch(e){}
  open(bs[k] ? k : bs[saved] ? saved : 'u1'); return box;
}
function levelSections(S, attempts, wlist, states, slist, rlist, bp, llist){
  rlist = rlist || []; llist = llist || [];
  var pack = S.pack, out = {};
  var T = tests(S, wlist, slist, states, llist, bp || {}), X = S.papers.filter(function(P){ return !P.reading; });
  if(T.length) out.tests = function(n){ return testsView(pack, T, n, X); };
  if(S.papers.length || T.length) out.parts = function(k){ return partsView(S, wlist, slist, states, rlist, bp || {}, k, llist); };
  if(X.length) out.extra = function(){
    var part = sheetPart('Extra Use of English papers', X.map(function(P){
      return {n: P.n, href: paperHref(P), title: P.row.title, topics: P.row.topics, full: P.full, total: P.full ? P.score + '/' + P.max : '',
        cells: P.keys.map(function(pk){ var x = P.parts[pk]; return x ? x.score + '/' + x.max : ''; })};
    }), ['Part 1', 'Part 2', 'Part 3', 'Part 4'], 'Paper', 'paper', 'Total', T.length ? 'More practice for Parts 1 to 4, whenever you want it.' : '');
    if(T.length){ var bk = el('a', 'xback', 'Back to the full tests'); bk.href = '#' + pack + '-tests'; part.insertBefore(el('h2', 'tname', 'Extra Use of English papers'), part.firstChild); part.insertBefore(bk, part.firstChild); }
    return part;
  };
  if(S.papers.length) out.progress = function(){ return progressView(S, attempts); };
  var hasPdf = function(l){ return l.some(function(p){ return p.pdf_student || p.pdf_teacher; }); };
  var uoePdf = S.papers.some(function(P){ return P.row.pdf_student || P.row.pdf_teacher; });
  if(uoePdf || hasPdf(wlist) || hasPdf(slist) || hasPdf(rlist) || hasPdf(llist)) out.downloads = function(){
    var box = el('div', 'stack');
    if(uoePdf){
      var ps = el('section', 'sheet pdfs'); ps.setAttribute('aria-label', 'Use of English PDFs');
      ps.appendChild(secHead('Use of English', PACKS[pack].level)); ps.appendChild(bookCard(pack));
      ps.appendChild(el('h3', null, 'Single papers'));
      ps.appendChild(el('p', 'muted small', 'Each paper is four A4 pages, one part per page. The answers PDF has the key and the explanations. Tick a few to download them together.'));
      ps.appendChild(pdfPicker(S)); box.appendChild(ps);
    }
    if(hasPdf(rlist)) box.appendChild(pdfList('Reading', 'reading paper', rlist, [['pdf_student', 'Paper'], ['pdf_teacher', 'Answers and explanations']]));
    if(hasPdf(wlist)) box.appendChild(pdfList('Writing', 'writing paper', wlist, [['pdf_student', 'Paper'], ['pdf_teacher', 'Models and comments']]));
    if(hasPdf(llist)) box.appendChild(recordings(pack, pdfList('Listening', 'listening paper', llist, [['pdf_student', 'Paper'], ['pdf_teacher', 'Script and answers']]), llist));
    if(hasPdf(slist)) box.appendChild(pdfList('Speaking', 'speaking test', slist, [['pdf_student', 'Candidate paper'], ['pdf_teacher', 'Examiner\'s script and models']]));
    return box;
  };
  return out;
}
/* A plain list of PDFs for one section: one row per paper, a button per file. */
function pdfList(title, noun, list, kinds){
  var sec = el('section', 'sheet pdfs'); sec.setAttribute('aria-label', title + ' PDFs');
  sec.appendChild(secHead(title, list.length + ' ' + noun + 's'));
  var ul = el('ul', 'picklist');
  list.forEach(function(p, i){
    if(!p.pdf_student && !p.pdf_teacher) return;
    var li = el('li'), l = el('span', 'wpdfrow'); l.appendChild(el('span', 'n', String(i + 1))); l.appendChild(el('span', 't', p.title)); li.appendChild(l);
    var btns = el('span', 'pdfbtns');
    kinds.forEach(function(k){
      if(!p[k[0]]) return;
      var b = el('button', 'btn small', k[1]); b.type = 'button'; b.setAttribute('aria-label', k[1] + ' PDF for ' + noun + ' ' + (i + 1));
      b.addEventListener('click', function(){ b.disabled = true; DB.pdf(p[k[0]]).then(function(u){ window.open(u, '_blank', 'noopener'); }).catch(function(){ alertMsg('That PDF could not be opened. Try again in a moment.'); }).then(function(){ b.disabled = false; }); });
      btns.appendChild(b);
    });
    li.appendChild(btns); ul.appendChild(li);
  });
  sec.appendChild(ul); return sec;
}
/* Listening: a third button on each row, for the whole test as one MP3. */
function recordings(pack, sec, list){
  var ul = sec.querySelector('.picklist'), rows = ul.children, n = 0; sec.classList.add('three'); sec.insertBefore(el('p', 'muted small', RECNOTE), ul);
  list.forEach(function(p, i){
    if(!p.pdf_student && !p.pdf_teacher) return;
    var b = el('button', 'btn small recbtn', 'Recording'); b.type = 'button'; b.setAttribute('aria-label', 'Recording for listening paper ' + (i + 1)); b.setAttribute('aria-live', 'polite'); rows[n++].querySelector('.pdfbtns').appendChild(b);
    b.addEventListener('click', function first(){ b.removeEventListener('click', first); recorder().then(function(){ b.removeAttribute('aria-label'); Recording.wire(b, {pack: pack, name: pack.toUpperCase() + ' Listening Test ' + numOf(p.id), paper: function(){ return DB.paper(p.id); }, link: DB.sound}); b.click(); }, function(){ b.addEventListener('click', first); alertMsg('The recording could not be downloaded. Try again in a moment.'); }); });
  });
  return sec;
}
var RECNOTE = 'The recording is the whole test in one MP3, 30 to 40 minutes long, with time to read before each part. One tone means a new recording. Two tones mean you\u2019ll hear it again.', recjs = null;
function recorder(){ return recjs = recjs || new Promise(function(ok, no){ var s = document.createElement('script'); s.src = '/assets/recording.js?v=f6553f84'; s.onload = ok; s.onerror = function(){ recjs = null; no(); }; document.head.appendChild(s); }); }
/* Back from a paper: to its test, or to the extra papers. The full tests are the ones with a reading paper, 1 to 10 today. */
function backTo(pack){ if(FREE) return '/free/#' + pack; var id = qs('id') || ''; if(qs('by') === 'part' && id) return '/app/#' + pack + '-part' + byPart([], id).k; return '/app/#' + pack + '-' + (id && (kindOf(id) !== 'uoe' || numOf(id) <= 10) ? 'test' + numOf(id) : 'extra'); }
var homeHash = null;
window.addEventListener('hashchange', function(){ if(PAGE === 'app-home' && homeHash) homeHash(); });
function home(user){
  $('dash').hidden = false; $('who').textContent = user.email;
  /* everything at once: the database sends an empty list for a level the account doesn't have */
  var drafts = DB.draftStates().catch(function(){ return []; }), ixs = {}; Object.keys(PACKS).forEach(function(p){ ixs[p] = DB.index(p); ixs[p].catch(function(){}); });
  Promise.all([DB.entitlements(), DB.attempts(), DB.allMistakes()]).then(function(r){
    var acc = access(r[0]), attempts = r[1], all = r[2], bp = best(attempts);
    var owned = Object.keys(PACKS).filter(function(p){ return acc[p]; });
    if(!owned.length){ $('noaccess').hidden = false; return; }
    return Promise.all([drafts].concat(owned.map(function(p){ return ixs[p]; }))).then(function(rr){
      var states = rr[0], lists = rr.slice(1), sums = {}, secs = {}, tabs = $('lvtabs'), stabs = $('sectabs'), panel = $('lvpanel'), btns = {}, cur = {}, shown = false;
      owned.forEach(function(p, n){
        sums[p] = summarise(p, onlyKind(lists[n], 'uoe'), bp, all, onlyKind(lists[n], 'reading'));
        secs[p] = levelSections(sums[p], attempts, onlyKind(lists[n], 'writing'), states, onlyKind(lists[n], 'speaking'), onlyKind(lists[n], 'reading'), bp, onlyKind(lists[n], 'listening'));
      });
      function keys(pack){ var l = SECS.filter(function(x){ return secs[pack][x[0]]; }); return !secs[pack].tests && secs[pack].extra ? [['extra', 'Papers']].concat(l) : l; }
      function show(pack, sec, focus){
        var ks = keys(pack), tm = /^test(\d+)$/.exec(sec || ''), pm = /^part([uwsl]\d)$/.exec(sec || ''), tn = tm ? Number(tm[1]) : pm ? pm[1] : 0; if(tm) sec = 'tests'; if(pm) sec = 'parts';
        if(!(sec === 'extra' && secs[pack].extra) && !ks.some(function(x){ return x[0] === sec; })) sec = ks.length ? ks[0][0] : '';
        var tab = sec === 'extra' && secs[pack].tests ? 'tests' : sec; /* the extra papers belong to Full tests */
        cur = {pack: pack, sec: sec}; document.body.setAttribute('data-lv', pack);
        owned.forEach(function(p){ btns[p].setAttribute('aria-selected', p === pack ? 'true' : 'false'); btns[p].tabIndex = p === pack ? 0 : -1; });
        stabs.textContent = '';
        var sb2 = ks.map(function(x, i){
          var tool = x[0] === 'progress' || x[0] === 'downloads', b = el('button', 'sectab' + '' + (tool ? ' tool' : '') + (x[0] === 'progress' ? ' first' : ''), x[1]); b.type = 'button'; b.id = 'sectab-' + x[0]; b.setAttribute('role', 'tab'); b.setAttribute('aria-controls', 'lvpanel');
          b.setAttribute('aria-selected', x[0] === tab ? 'true' : 'false'); b.tabIndex = x[0] === tab ? 0 : -1;
          b.addEventListener('click', function(){ show(pack, x[0]); });
          b.addEventListener('keydown', function(e){
            var d = e.key === 'ArrowRight' ? 1 : (e.key === 'ArrowLeft' ? -1 : 0); if(!d) return;
            e.preventDefault(); show(pack, ks[(i + d + ks.length) % ks.length][0], 'sec');
          });
          stabs.appendChild(b); return b;
        });
        stabs.hidden = ks.length < 2;
        var on = sb2.filter(function(b){ return b.getAttribute('aria-selected') === 'true'; })[0]; if(on && on.scrollIntoView && stabs.scrollWidth > stabs.clientWidth) stabs.scrollLeft = Math.max(0, on.offsetLeft - 24);
        panel.textContent = ''; tipHide();
        panel.setAttribute('aria-labelledby', ks.length > 1 ? 'sectab-' + tab : 'lvtab-' + pack);
        panel.classList.remove('swap'); if(shown){ void panel.offsetWidth; panel.classList.add('swap'); } shown = true;
        if(sec) panel.appendChild(secs[pack][sec](tn)); else panel.appendChild(el('p', 'empty', 'Your papers will appear here.'));
        $('until').textContent = acc[pack] ? ' · ' + PACKS[pack].level + ' access until ' + fmtDate(acc[pack].expires) : '';
        try{ localStorage.setItem('jpx-level', pack); if(sec !== 'tests' && sec !== 'parts') history.replaceState(null, '', '#' + pack + '-' + sec); }catch(e){}
        if(focus === 'lv') btns[pack].focus();
        if(focus === 'sec'){ var f = sb2.filter(function(b){ return b.getAttribute('aria-selected') === 'true'; })[0]; if(f) f.focus(); }
      }
      owned.forEach(function(p, n){
        var S = sums[p], b = el('button', 'lvtab'); b.type = 'button'; b.id = 'lvtab-' + p; b.setAttribute('role', 'tab'); b.setAttribute('aria-controls', 'lvpanel');
        b.appendChild(el('span', null, PACKS[p].level)); b.appendChild(el('span', 'nm', ' ' + PACKS[p].name.split(' · ')[0].replace(PACKS[p].level + ' ', '')));
        b.addEventListener('click', function(){ show(p, cur.sec); });
        b.addEventListener('keydown', function(e){
          var d = e.key === 'ArrowRight' ? 1 : (e.key === 'ArrowLeft' ? -1 : 0); if(!d) return;
          e.preventDefault(); show(owned[(n + d + owned.length) % owned.length], cur.sec, 'lv');
        });
        btns[p] = b; tabs.appendChild(b);
      });
      tabs.hidden = owned.length < 2; $('lvwrap').hidden = false;
      var m = /^#(b2|c1|c2)-(\w+)$/.exec(location.hash), saved = null; try{ saved = localStorage.getItem('jpx-level'); }catch(e){}
      var last = attempts.length ? packOf(attempts[attempts.length - 1].paper_id) : null;
      var start = m && owned.indexOf(m[1]) >= 0 ? m[1] : (owned.indexOf(saved) >= 0 ? saved : (owned.indexOf(last) >= 0 ? last : owned[0]));
      show(start, m ? m[2] : 'tests');
      homeHash = function(){ var h = /^#(b2|c1|c2)-(\w+)$/.exec(location.hash); if(h && owned.indexOf(h[1]) >= 0) show(h[1], h[2]); };
    });
  }).catch(function(e){ $('lvwrap').hidden = false; $('lvpanel').appendChild(el('p', 'msg err', 'Your papers could not be loaded. Check your connection and refresh.')); console.error(e); });
}
function alertMsg(t){ var m = el('p', 'msg err', t); document.querySelector('main').prepend(m); setTimeout(function(){ m.remove(); }, 5000); }

/* The paper after this one in the same test, if the account has it. */
function nextIn(ix, id){
  if(FREE) return packOf(id) + ({writing: '-l00', listening: '-s00'}[kindOf(id)] || '-w00');
  var n = numOf(id), want = {writing: ['listening', 'speaking'], listening: ['speaking']}[kindOf(id)] || ['writing'], out = '';
  want.forEach(function(w){ var hit = ix.filter(function(p){ return kindOf(p.id) === w && numOf(p.id) === n; })[0]; if(!out && hit) out = hit.id; }); return out;
}
/* ---------- paper reader ---------- */
function reader(user){
  var id = qs('id'), gate = $('gate');
  if(!user){ gate.innerHTML = ''; gate.appendChild(document.createTextNode('Sign in to open this paper. ')); var a = el('a', null, 'Sign in'); a.href = '/app/'; gate.appendChild(a); return; }
  var wantReview = qs('review') === '1', rid = readingOf(id);
  /* the paper, its reading half, the list and the scores all at once; a paper with no reading half just gets none */
  var ixp = DB.index(packOf(id)).catch(function(){ return []; }), rdp = wantReview || numOf(id) > 10 ? Promise.resolve(null) : DB.paper(rid).catch(function(){ return null; }), atp = wantReview ? null : DB.attempts().catch(function(){ return []; });
  Promise.all([DB.paper(id), wantReview ? DB.reviewer() : false]).then(function(r0){
    if(r0[1]) return Promise.all([DB.notes(id), DB.index(packOf(id))]).then(function(r1){ return reviewPaper(id, r0[0], r1[0], onlyKind(r1[1], 'uoe')); });
    return Promise.all([rdp, atp, ixp]).then(function(x){ return open(r0, x[0], x[1], x[2]); });
  }).catch(function(){
    if(FREE){ gate.textContent = NOLOAD; return; }
    gate.innerHTML = '';
    gate.appendChild(document.createTextNode('This paper is part of a pack your account does not have yet. '));
    var pk = PACKS[packOf(id)] || PACKS.c1;
    var a = el('a', null, 'See the ' + pk.level + ' pack'); a.href = pk.page + '#pricing'; gate.appendChild(a);
  });
  function open(r0, RD, attempts, ix){
    var data = r0[0], x = RD, by = byPart(ix, id);
    var pk = PACKS[packOf(id)] || {};
    data.slug = 'jpx-' + id;
    data.level = data.level || pk.level || packOf(id).toUpperCase();
    window.__PAPER__ = data;
    document.title = (data.tests[0] && data.tests[0].name ? data.tests[0].name + ' · ' : '') + (x ? (pk.level || '') + ' Reading and Use of English' : (pk.short || 'Use of English')) + ' · johnplusexams';
    gate.textContent = '';
    var bk = document.querySelector('.jpx-bar a'); if(bk) bk.href = backTo(packOf(id), 'uoe');
    var top = {}; if(x || by){ var bp = best(attempts); PKS.forEach(function(k){ top[k] = bp[id + '|' + k]; }); RPARTS.forEach(function(k){ top[k] = bp[rid + '|' + k]; }); }
    function note(k, sc, mx){ if(!top[k] || sc / mx > top[k].score / top[k].max) top[k] = {score: sc, max: mx}; }
    window.addEventListener('uoe:part-checked', function(e){
      if(window.Exam && Exam.quiet) return; /* a mark being shown again, not a new one */
      var d = e.detail, items = d.test[d.pk].items;
      var any = d.marks.some(function(m){ return m && String(m.v || '').trim(); });
      if(!any) return; /* a part left blank is not an attempt */
      DB.saveAttempt({paper_id: id, part: d.pk, score: d.sub, max: d.max}); note(d.pk, d.sub, d.max);
      var rows = [];
      items.forEach(function(it, i){
        var m = d.marks[i]; if(!m) return;
        if(!m.full && !String(m.v || '').trim()) return; /* left blank: not a mistake, just not done */
        rows.push({q: it.q, part: d.pk, given: d.pk === 'part1' ? ((it.options || {})[m.v] || String(m.v || '')) : String(m.v || ''), ok: !!m.full});
      });
      DB.saveMarks(id, rows);
    });
    var s = document.createElement('script'); s.src = '/assets/paper-engine.js?v=ef7b7590'; s.onload = function(){
      if(!window.Exam) return;
      var lv = (pk.name || '').split(' \u00b7 ')[0], o = {id: id, back: backTo(packOf(id), 'uoe'), backLabel: BACKLABEL, name: FREE ? 'Free test' : x ? 'Test ' + numOf(id) : (data.tests[0] && data.tests[0].name) || 'Paper', level: lv + (x ? ' Reading and Use of English' : ' Use of English')};
      if(!x && !by){ Exam.uoe(o); return; }
      if(x) o.reading = readingOpts(rid, x, note);
      o.part = qs('part'); o.best = function(){ return top; };
      if(by){ o.name = by.name; o.level = by.level; o.moved = movedTo(packOf(id)); o.finish = function(){ return byPart(ix, id).finish; }; }
      else { var nw = nextIn(ix, id); o.minutes = EXAMTIME[packOf(id)]; if(nw) o.finish = {href: writingHref(nw), label: 'Next: Writing'}; }
      Exam.full(o);
    }; document.body.appendChild(s);
  }
}

/* ---------- review mode: John checks a paper with the answers filled in and flags what needs changing ---------- */
var PARTNAME = {part1: 'Part 1', part2: 'Part 2', part3: 'Part 3', part4: 'Part 4', part5: 'Part 5', part6: 'Part 6', part7: 'Part 7', part8: 'Part 8'};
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
  var s = document.createElement('script'); s.src = '/assets/paper-engine.js?v=ef7b7590'; document.body.appendChild(s);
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
      packs.forEach(function(p, i){ ['uoe', 'reading', 'writing', 'speaking'].forEach(function(k){ groups.push({p: p, k: k, w: k === 'writing', s: k === 'speaking', r: k === 'reading', list: onlyKind(r[i + 1], k)}); }); });
      groups.forEach(function(G){
        var p = G.p, W = G.w, SP = G.s, RD = G.r, list = G.list; if(!list.length) return;
        var sec = el('section', 'rvlevel'); sec.id = W ? p + '-writing' : (SP ? p + '-speaking' : (RD ? p + '-reading' : p)); var h = el('h2', null, PACKS[p].level + (W ? ' Writing' : (SP ? ' Speaking' : (RD ? ' Reading' : ' Use of English')))), hc = el('span', 'muted'); h.appendChild(hc); sec.appendChild(h);
        var ol = el('ol', 'rvrows'), c = 0, lvFlags = [];
        list.forEach(function(row, k){
          var ns = by[row.id] || [], fl = ns.filter(function(n){ return n.q !== 0 && n.status === 'flag'; }), whole = ns.filter(function(n){ return n.q === 0; })[0];
          var fx = ns.filter(function(n){ return n.q !== 0 && n.status === 'fixed'; });
          var isDone = !!(whole && whole.status === 'done'); total++; if(isDone){ checked++; c++; } flags += fl.length; fixed += fx.length; lvFlags = lvFlags.concat(fl);
          var li = el('li'), a = el('a', null); a.href = W ? writingHref(row.id, true) : (SP ? speakingHref(row.id, true) : (RD ? readingHref(row.id, true) : reviewHref(row.id)));
          a.appendChild(el('span', 'n', String(k + 1))); a.appendChild(el('span', 't', row.title));
          var chips = el('span', 'chips');
          if(fl.length) chips.appendChild(el('span', 'chip flag', fl.length + ' to change'));
          if(fx.length) chips.appendChild(el('span', 'chip done', fx.length + ' dealt with'));
          chips.appendChild(el('span', 'chip ' + (isDone ? 'done' : 'todo'), isDone ? 'Checked' : (ns.length ? 'Started' : 'Not checked')));
          a.appendChild(chips); li.appendChild(a); ol.appendChild(li);
          var out = [];
          fl.sort(function(x, y){ return x.q - y.q; }).forEach(function(n){ out.push('  ' + (W ? 'Question ' + n.q : (SP ? (n.q >= 100 ? 'Photo ' + String(n.part).replace(/^photo /, '') : 'Part ' + n.q) : (PARTNAME[n.part] || n.part) + ', question ' + n.q)) + ': ' + (n.note || 'needs changing (no note)')); });
          if(whole && whole.note) out.push('  Whole paper: ' + whole.note);
          if(out.length) lines.push(PACKS[p].level + (W ? ' writing paper ' : (SP ? ' speaking test ' : (RD ? ' reading paper ' : ' paper '))) + (k + 1) + ' (' + row.id + '), ' + row.title + '\n' + out.join('\n'));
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
/* 'd is had or would and 's is is or has (or belongs to somebody: Sam's fault), and only the sentence says which.
   So every reading is tried and the best mark counts. */
function dForms(s){
  var out = [''], n = 0, at = 0, re = /'(d|s)\b/gi, m;
  s = String(s || '').replace(/[‘’]/g, "'");
  while((m = re.exec(s))){
    var had = m[1].toLowerCase() === 'd', word = (/([a-z]*)$/i.exec(s.slice(0, m.index)) || [])[1].toLowerCase();
    var ways = had ? [' had', ' would'] : word === 'let' ? ["'s", ' us'] : !word || /^(it|that|there|he|she|what|who|here|where|how)$/.test(word) ? [' is', ' has'] : ["'s", ' is', ' has'];
    if(++n > 4) ways = ways.slice(0, 1);
    var piece = s.slice(at, m.index), next = []; at = m.index + m[0].length;
    out.forEach(function(o){ ways.forEach(function(w){ next.push(o + piece + w); }); }); out = next;
  }
  return out.map(function(o){ return o + s.slice(at); });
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
/* My Mistakes, set out like the review section of a coursebook: choose a part, read one line for each mistake, grouped by language
   point (or by text, for Reading), and open a line to try it again. Or practise ten at a time, one on the screen. */
function mistakesPage(user){
  var root = $('mk'); root.textContent = '';
  function msg(t){ root.textContent = ''; var p = el('p', 'empty', t); root.appendChild(p); return p; }
  if(!user){ var sp = msg('Sign in to see your mistakes. '), sa = el('a', null, 'Sign in'); sa.href = '/app/'; sp.appendChild(sa); return; }
  DB.allMistakes().then(function(all){
    if(!all.length){ msg('No mistakes to fix. Check a part of any paper and anything you get wrong will appear here.'); return; }
    var rows = all.filter(function(m){ return !m.resolved; }).map(function(m){ return {m: m, level: packOf(m.paper_id), part: m.part, done: false}; }), fixed = {}, papers = {}, showing = false;
    all.forEach(function(m){ if(m.resolved){ var l = packOf(m.paper_id); fixed[l] = (fixed[l] || 0) + 1; } });
    var levels = Object.keys(PACKS).filter(function(l){ return all.some(function(m){ return packOf(m.paper_id) === l; }); }), saved = ''; try{ saved = localStorage.getItem('jpx-level') || ''; }catch(e){}
    var want = (qs('level') || saved).toLowerCase(), lv = levels.indexOf(want) >= 0 ? want : '', part = '';
    if(!lv) lv = levels.slice().sort(function(a, b){ return left(b).length - left(a).length; })[0];
    function left(l, k){ return rows.filter(function(r){ return !r.done && !r.lost && r.level === l && (!k || r.part === k); }); }
    function partsOf(l){ return PKS.concat(l === 'c1' ? RPARTS : RPARTS.slice(0, 3)); }

    /* ---- the frame: levels, how many, and the parts ---- */
    var band = el('div', 'lvband mkband'), tabs = el('div', 'lvtabs'), top = el('div', 'mktop'), count = el('p', 'mkcount'), track = el('div', 'track'), bar = el('b'), pick = el('div', 'mkparts'), body = el('div', 'mkbody');
    tabs.setAttribute('role', 'group'); tabs.setAttribute('aria-label', 'Level'); pick.setAttribute('role', 'group'); pick.setAttribute('aria-label', 'Choose a part'); body.setAttribute('aria-live', 'polite');
    var h1 = el('h1', null, 'My Mistakes'); track.appendChild(bar); track.setAttribute('role', 'img'); band.appendChild(tabs); top.appendChild(h1); top.appendChild(count); top.appendChild(track);
    root.appendChild(band); root.appendChild(top); root.appendChild(pick); root.appendChild(body);
    function openLevel(l){
      lv = l; document.body.setAttribute('data-lv', l); part = ''; tabs.textContent = '';
      levels.forEach(function(x){
        var b = el('button', 'lvtab'), nm = PACKS[x].name.split(' \u00b7 ')[0].split(' '); b.type = 'button'; b.setAttribute('aria-selected', x === l ? 'true' : 'false'); b.setAttribute('aria-pressed', x === l ? 'true' : 'false'); b.removeAttribute('aria-selected');
        b.dataset.on = x === l ? '1' : ''; b.appendChild(document.createTextNode(nm[0])); b.appendChild(el('span', 'hide-xs', ' ' + nm[1])); b.addEventListener('click', function(){ openLevel(x); }); tabs.appendChild(b);
      });
      var keep = ''; try{ keep = localStorage.getItem('jpx-mistakes-' + l) || ''; }catch(e){}
      var ks = partsOf(l), most = ks.slice().sort(function(a, b){ return left(l, b).length - left(l, a).length; })[0];
      openPart(keep && left(l, keep).length ? keep : most);
    }
    function counts(){
      var n = left(lv).length, f = (fixed[lv] || 0) + rows.filter(function(r){ return r.done && r.level === lv; }).length;
      count.textContent = ''; count.appendChild(el('b', null, String(n))); count.appendChild(document.createTextNode(' to fix')); if(f){ count.appendChild(document.createTextNode(' ')); count.appendChild(el('span', null, f + ' fixed')); };
      bar.style.width = 100 * f / Math.max(1, n + f) + '%'; track.setAttribute('aria-label', f + ' of ' + (n + f) + ' mistakes fixed'); track.hidden = !f;
      pick.textContent = '';
      partsOf(lv).forEach(function(k){
        var c = left(lv, k).length, b = el('button', 'mkpart'); b.type = 'button'; b.disabled = !c && k !== part; b.appendChild(el('span', 'mkp', 'Part ' + k.slice(4))); b.appendChild(el('span', 'mkn', String(c)));
        b.setAttribute('aria-pressed', k === part ? 'true' : 'false'); b.setAttribute('aria-label', 'Part ' + k.slice(4) + ', ' + partName(lv, k) + ', ' + c + ' to fix'); b.addEventListener('click', function(){ openPart(k); }); pick.appendChild(b);
      });
      var mc = document.querySelector('[data-mcount]'), t = rows.filter(function(r){ return !r.done && !r.lost; }).length; if(mc) navCount(mc, t); navKeep('count', t);
    }

    /* ---- one part: only its own papers are fetched ---- */
    function openPart(k){
      var l = lv; part = k; try{ localStorage.setItem('jpx-mistakes-' + l, k); }catch(e){}
      counts(); body.textContent = ''; if(!left(l, k).length){ body.appendChild(el('p', 'empty', 'All fixed. Nothing left to review here.')); return; }
      body.appendChild(el('p', 'empty wait', 'Loading...'));
      var mine = left(l, k), ids = Array.from(new Set(mine.map(function(r){ return r.m.paper_id; }))).filter(function(i){ return !(i in papers); });
      (ids.length ? DB.papers(ids) : Promise.resolve({})).then(function(got){
        ids.forEach(function(i){ papers[i] = got[i] || null; });
        mine.forEach(function(r){
          if(r.it) return; var d = papers[r.m.paper_id], rd = kindOf(r.m.paper_id) === 'reading', t = d && (rd ? d : (d.tests || [])[0]), p = t && t[k];
          r.it = p && p.items && p.items.find(function(x){ return x.q === r.m.q; }); r.p = p; r.rd = rd; if(!r.it) r.lost = true;
          else r.group = rd ? r.m.paper_id : mPoint(k, r.it);
        });
        if(lv === l && part === k){ counts(); list(); }
      }).catch(function(e){ console.error(e); if(lv === l && part === k){ body.textContent = ''; body.appendChild(el('p', 'msg err', 'These mistakes could not be loaded. Check your connection and refresh.')); } });
    }
    function groups(){
      var g = {}, rs = left(lv, part), rd = RPARTS.indexOf(part) >= 0; rs.forEach(function(r){ (g[r.group] = g[r.group] || []).push(r); });
      var ks = Object.keys(g).sort(function(a, b){ return rd ? numOf(a) - numOf(b) : g[b].length - g[a].length || (a < b ? -1 : 1); });
      if(!rd && ks.length > 6){ /* one-offs go together at the end, so the list stays short */
        var small = ks.filter(function(x, i){ return i > 1 && g[x].length < 3; });
        if(small.length > 1){ var o = []; small.forEach(function(x){ o = o.concat(g[x]); }); ks = ks.filter(function(x){ return small.indexOf(x) < 0; }); g['Other points'] = o; ks.push('Other points'); }
      }
      return ks.map(function(x){ var r = g[x][0]; return {name: rd ? r.p.title : x, ref: rd ? mPaper(x) : '', rows: g[x], id: rd ? x : ''}; });
    }
    function list(){
      body.textContent = ''; var gs = groups(), n = left(lv, part).length, rd = gs[0].rows[0].rd;
      if(!n){ body.appendChild(el('p', 'empty', 'All fixed. Nothing left to review here.')); return; }
      var head = el('div', 'mkhead'), acts = el('div', 'mkacts'), sh = el('button', 'btn', showing ? 'Hide answers' : 'Show answers'); sh.type = 'button';
      head.appendChild(el('h2', null, 'Part ' + part.slice(4) + ': ' + partName(lv, part).toLowerCase()));
      sh.setAttribute('aria-pressed', showing ? 'true' : 'false'); sh.addEventListener('click', function(){ showing = !showing; sh.textContent = showing ? 'Hide answers' : 'Show answers'; sh.setAttribute('aria-pressed', showing ? 'true' : 'false'); body.classList.toggle('show', showing); }); body.classList.toggle('show', showing);
      acts.appendChild(sh);
      if(!rd){ var go = el('button', 'btn main', n === 1 ? 'Practise it' : n <= 10 ? 'Practise all ' + n : 'Practise 10'); go.type = 'button'; go.addEventListener('click', function(){ practise(left(lv, part).slice().sort(function(a, b){ return a.m.updated_at < b.m.updated_at ? -1 : 1; })); }); acts.appendChild(go); }
      head.appendChild(acts); body.appendChild(head);
      var one = gs.length === 1, cols = el('div', 'mkcols'); cols.setAttribute('aria-hidden', 'true'); cols.appendChild(el('span', null, rd ? 'Question' : 'Sentence')); cols.appendChild(el('span', null, rd || part === 'part1' ? 'You chose' : 'You wrote')); cols.appendChild(el('span', 'mkca', 'Answer')); body.appendChild(cols);
      gs.forEach(function(g, i){
        var d = el(one && !rd ? 'div' : 'details', 'mkgroup'), hd = null; if(!(one && !rd)){
          d.open = i === 0; hd = el('summary'); var nm = el('span', 'mkname', g.name); if(g.ref) nm.appendChild(el('small', null, g.ref)); hd.appendChild(nm); hd.appendChild(el('span', 'mkn', String(g.rows.length))); d.appendChild(hd); }
        var ul = el('ul', 'mkrows'), at = 0, more = el('button', 'mkmore'); more.type = 'button';
        function add(){ g.rows.slice(at, at + 10).forEach(function(r){ ul.appendChild(line(r)); }); at = Math.min(g.rows.length, at + 10); more.hidden = at >= g.rows.length; more.textContent = 'Show ' + Math.min(10, g.rows.length - at) + ' more'; }
        more.addEventListener('click', function(){ var k = ul.children.length; add(); var nx = ul.children[k]; if(nx) nx.querySelector('button').focus({preventScroll: true}); });
        function fill(){ if(!at) add(); } if(!hd || d.open) fill(); d.addEventListener('toggle', fill); d.appendChild(ul);
        var ft = el('div', 'mkfoot'); ft.appendChild(more);
        if(rd){ var a = el('a', 'mklink', 'Open the text and try again'); a.href = readingHref(g.id) + '&part=' + part; ft.appendChild(a); }
        else if(!one && g.rows.length > 1){ var pr = el('button', 'mklink', 'Practise these' + (g.rows.length > 10 ? ', 10 at a time' : '')); pr.type = 'button'; pr.addEventListener('click', function(){ practise(g.rows.filter(function(r){ return !r.done; })); }); ft.appendChild(pr); }
        d.appendChild(ft); body.appendChild(d);
      });
    }
    /* One mistake on one line: the words round the gap, what the student put, and the answer when it's asked for. */
    function line(r){
      var li = el('li', 'mkrow'), b = el('button', 'mkline'), t = el('span', 'mktext'), box = null; b.type = 'button'; b.setAttribute('aria-expanded', 'false');
      mShort(t, r); b.appendChild(t);
      var g = el('span', 'mkgiven', mGiven(r) || 'nothing'); g.insertBefore(el('span', 'mkl', (r.rd || r.part === 'part1' ? 'You chose' : 'You wrote') + ' '), g.firstChild); b.appendChild(g);
      var a = el('span', 'mkans', mAnswer(r)); a.insertBefore(el('span', 'mkl', 'Answer '), a.firstChild); b.appendChild(a);
      b.appendChild(el('span', 'mkclose', 'Close')); if(r.rd) li.classList.add('rd'); li.appendChild(b); if(r.done) li.classList.add('fixed');
      b.addEventListener('click', function(){
        if(box){ box.hidden = !box.hidden; } else { box = mTry(r, function(ok){ if(ok){ r.done = true; li.classList.add('fixed'); counts(); } }); li.appendChild(box); }
        li.classList.toggle('open', !box.hidden); b.setAttribute('aria-expanded', box.hidden ? 'false' : 'true'); if(!box.hidden){ var i = box.querySelector('input'); if(i && !i.readOnly) i.focus({preventScroll: true}); }
      });
      return li;
    }

    /* ---- practice: ten at a time, one on the screen ---- */
    function practise(rs){
      var set = rs.slice(0, 10), i = 0, right = 0, y = window.scrollY; root.classList.add('practising'); body.textContent = '';
      var wrap = el('section', 'mkprac'), head = el('div', 'mkphead'), stop = el('button', 'btn small', 'Stop'), pos = el('p', 'mkpos'), dots = el('div', 'mkdots'), stage = el('div'), foot = el('div', 'mkpfoot'), next = el('button', 'btn main'); wrap.setAttribute('aria-label', 'Practice');
      stop.type = next.type = 'button'; dots.setAttribute('aria-hidden', 'true'); set.forEach(function(){ dots.appendChild(el('i')); });
      head.appendChild(pos); head.appendChild(stop); wrap.appendChild(head); wrap.appendChild(dots); wrap.appendChild(stage); foot.appendChild(next); wrap.appendChild(foot); body.appendChild(wrap);
      stop.addEventListener('click', function(){ leave(); });
      function leave(){ root.classList.remove('practising'); counts(); if(left(lv, part).length) list(); else { body.textContent = ''; body.appendChild(el('p', 'empty', 'All fixed. Nothing left to review here.')); } window.scrollTo(0, 0); }
      function show(){
        var r = set[i], said = false; stage.textContent = ''; pos.textContent = 'Question ' + (i + 1) + ' of ' + set.length; next.textContent = 'Skip'; next.className = 'btn'; dots.children[i].className = 'now';
        stage.appendChild(mTry(r, function(ok){
          if(said) return; said = true; if(ok){ r.done = true; right++; } dots.children[i].className = ok ? 'ok' : 'bad'; counts();
          next.textContent = i + 1 < set.length ? 'Next' : 'See how you did'; next.className = 'btn main'; next.focus({preventScroll: true});
        }, true));
        var inp = stage.querySelector('input'); if(inp) inp.focus({preventScroll: true}); window.scrollTo(0, 0);
      }
      next.addEventListener('click', function(){ if(dots.children[i].className === 'now') dots.children[i].className = 'skip'; i++; if(i < set.length) show(); else end(); });
      function end(){
        pos.textContent = 'Finished'; stage.textContent = ''; stop.hidden = true; foot.textContent = '';
        stage.appendChild(el('p', 'mkres', right + ' of ' + set.length + ' fixed')); stage.appendChild(el('p', 'muted', right === set.length ? 'All of them are off your list.' : 'The ones you missed stay on your list.'));
        var rest = rs.filter(function(r){ return !r.done; }).filter(function(r){ return set.indexOf(r) < 0; }), back = el('button', 'btn' + (rest.length ? '' : ' main'), 'Back to the list'); back.type = 'button'; back.addEventListener('click', leave);
        if(rest.length){ var again = el('button', 'btn main', rest.length === 1 ? 'Next one' : 'Next ' + Math.min(10, rest.length)); again.type = 'button'; again.addEventListener('click', function(){ practise(rest); }); foot.appendChild(again); again.focus({preventScroll: true}); }
        foot.appendChild(back);
      }
      show();
    }
    openLevel(lv);
  }).catch(function(e){ root.textContent = ''; root.appendChild(el('p', 'msg err', 'Your mistakes could not be loaded. Check your connection and refresh.')); console.error(e); });
}
/* The language point a mistake belongs to, in words a student knows. Near-twins share a name. */
var MPOINT = {'Meaning precision': 'Words close in meaning', 'Particle': 'Phrasal verbs', 'Phrasal verb particle': 'Phrasal verbs', 'Phrasal verb': 'Phrasal verbs', 'Relative': 'Relative pronouns', 'Relative pronoun': 'Relative pronouns', 'Dependent preposition': 'Prepositions', 'Preposition': 'Prepositions',
  'Fixed phrase word': 'Fixed phrases', 'Auxiliary / modal': 'Auxiliary verbs', 'Relative pronoun or adverb': 'Relative pronouns', 'Negation': 'Negatives', 'Negative': 'Negatives', 'Meaning': 'Words close in meaning', 'Collocation': 'Collocations', 'Fixed phrase': 'Fixed phrases', 'Linker': 'Linkers', 'Auxiliary': 'Auxiliary verbs', 'Pronoun': 'Pronouns', 'Quantifier': 'Quantifiers', 'Verb pattern': 'Verb patterns', 'Transformations': 'Key word transformations'};
function mPoint(k, it){ var t = topicOf(k, it); return MPOINT[t] || t; }
function mPaper(id){ var n = numOf(id); return (n <= 10 ? 'Test ' : 'Paper ') + n; }
function mGiven(r){ return String(r.m.given || ''); }
function mAnswer(r){ return r.rd ? r.it.answer : String(accepted(r.part, r.it)[0]).replace(/\s*\|\s*/g, ' '); }
/* A few words each side of the gap; the whole sentence is there when the line is opened. */
function mShort(box, r){
  var it = r.it, k = r.part;
  if(r.rd){ box.appendChild(el('b', 'mkq', String(it.q))); box.appendChild(document.createTextNode(r.p.type === 'mc' ? it.stem : r.p.type === 'gapped' ? 'Which ' + (r.level === 'b2' ? 'sentence' : 'paragraph') + ' fits gap ' + it.q + '?' : it.statement)); return; }
  if(k === 'part4'){ box.appendChild(document.createTextNode(it.lead + ' ')); box.appendChild(el('span', 'keyword', it.key)); return; }
  var s = sentenceFor(r.p.text, it.q, r.p.items, k).split('{{' + it.q + '}}'), a = s[0].trim().split(/\s+/).filter(Boolean), b = (s[1] || '').trim().split(/\s+/).filter(Boolean), glue = /^[,.;:?!]/.test(s[1] || '');
  box.appendChild(document.createTextNode((a.length > 6 ? '... ' : '') + a.slice(-6).join(' ') + ' ')); box.appendChild(el('span', 'mkgap')); box.lastChild.appendChild(el('span', 'sr', 'gap'));
  if(k === 'part3'){ box.appendChild(document.createTextNode(' ')); box.appendChild(el('span', 'keyword', it.stem)); }
  box.appendChild(document.createTextNode((glue ? '' : ' ') + b.slice(0, 5).join(' ') + (b.length > 5 ? '\u00a0...' : '')));
}
/* The question itself, to try again. said(true) when it's right, said(false) when it's wrong or the answer was shown. */
function mTry(r, said, once){
  var it = r.it, p = r.p, pk = r.part, m = r.m, box = el('div', 'mist'), ctx = el('div', 'ctx'), input = null, choice = null, picked = null, fb = el('div', 'mkfb'); fb.hidden = true; fb.setAttribute('role', 'status');
  function why(ok, shown){
    fb.hidden = false; fb.textContent = ''; fb.className = 'mkfb ' + (ok ? 'ok' : 'bad'); var v = el('p'); v.appendChild(el('b', null, ok ? 'Correct.' : shown ? 'Answer:' : 'Not quite.')); if(!ok){ var ans = full(r.rd ? it.answer : ''); v.appendChild(document.createTextNode(shown ? ' ' : ' The answer is ')); v.appendChild(el('span', 'mkright', ans)); if(!/[.?!]$/.test(ans)) v.appendChild(document.createTextNode('.')); } fb.appendChild(v); if(it.explain) fb.appendChild(rich(el('p'), it.explain));
  }
  function full(L){
    if(!r.rd) return mAnswer(r); if(!L) return ''; var s = (p.sections || []).find(function(x){ return x.label === L; }), t = (it.options || p.options || {})[L] || (s && s.name) || ''; return L + (t ? ': ' + t : '');
  }
  if(r.rd){
    /* the line above already shows the question */
    if(m.given) box.appendChild(el('p', 'was', 'You chose ' + full(m.given))); why(false, true); box.appendChild(fb); return box;
  }
  if(pk === 'part4'){
    ctx.appendChild(el('p', null, it.lead)); var kw = el('p'); kw.appendChild(el('span', 'keyword', it.key)); ctx.appendChild(kw);
    var g = it.gapped.split(/_{3,}/), sn = el('p'); sn.appendChild(document.createTextNode(g[0])); input = el('input', 'long'); input.setAttribute('aria-label', 'Your answer, using ' + it.key); sn.appendChild(input); sn.appendChild(document.createTextNode(g[1] || '')); ctx.appendChild(sn);
  } else {
    var s = sentenceFor(p.text, it.q, p.items, pk).split('{{' + it.q + '}}'); ctx.appendChild(document.createTextNode(s[0]));
    if(pk === 'part1'){ choice = el('span', 'gapline', '\u00a0'); ctx.appendChild(choice); } else { input = el('input'); input.setAttribute('aria-label', 'Your answer' + (it.stem ? ', from ' + it.stem : '')); ctx.appendChild(input); }
    if(pk === 'part3'){ ctx.appendChild(document.createTextNode(' ')); ctx.appendChild(el('span', 'keyword', it.stem)); }
    ctx.appendChild(document.createTextNode(s[1] || ''));
  }
  box.appendChild(ctx); if(input){ input.type = 'text'; input.autocomplete = 'off'; input.spellcheck = false; input.setAttribute('autocapitalize', 'off'); }
  var row = el('div', 'row'), chk = el('button', 'btn small main', 'Check'), show = el('button', 'btn small', 'Show answer'), opts = null; chk.type = show.type = 'button';
  if(pk === 'part1'){
    opts = el('div', 'opts'); ['A', 'B', 'C', 'D'].forEach(function(L){
      var b = el('button', 'opt'); b.type = 'button'; b.dataset.l = L; b.setAttribute('aria-pressed', 'false'); b.appendChild(el('b', null, L)); b.appendChild(document.createTextNode(it.options[L]));
      b.addEventListener('click', function(){ picked = L; choice.textContent = it.options[L]; Array.prototype.forEach.call(opts.children, function(x){ var on = x === b; x.classList.toggle('on', on); x.classList.remove('wrong'); x.setAttribute('aria-pressed', on ? 'true' : 'false'); }); }); opts.appendChild(b);
    }); box.appendChild(opts);
  }
  function lock(ok){
    chk.hidden = show.hidden = true; if(input) input.readOnly = true; if(choice) choice.classList.toggle('right', ok);
    if(opts) Array.prototype.forEach.call(opts.children, function(x){ x.disabled = true; if(x.dataset.l === it.answer) x.classList.add('right'); });
  }
  chk.addEventListener('click', function(){
    var v = pk === 'part1' ? (picked ? it.options[picked] : '') : input.value; if(!String(v).trim()){ if(input) input.focus(); return; }
    var ok = accepted(pk, it).some(function(a){ return same(a, v); }); box.classList.toggle('fixed', ok);
    if(ok) DB.resolve(m.paper_id, it.q); else if(opts) Array.prototype.forEach.call(opts.children, function(x){ if(x.dataset.l === picked) x.classList.add('wrong'); });
    why(ok); if(ok || once) lock(ok); said(ok);
  });
  show.addEventListener('click', function(){ why(false, true); if(once) lock(false); said(false); });
  if(input) input.addEventListener('keydown', function(e){ if(e.key === 'Enter' && !chk.hidden){ e.preventDefault(); chk.click(); } });
  row.appendChild(chk); row.appendChild(show); box.appendChild(row); box.appendChild(fb);
  return box;
}


/* ---------- writing: write in the browser, then compare with two model answers ---------- */
var CRIT = [['content', 'Content'], ['communicative', 'Communicative Achievement'], ['organisation', 'Organisation'], ['language', 'Language']];
var TYPENAME = {essay: 'Essay', article: 'Article', email: 'Email', letter: 'Letter', report: 'Report', review: 'Review', proposal: 'Proposal'};
function writingHref(id, review){ if(FREE) return '/free/' + packOf(id) + '/writing.html'; return '/app/writing.html?id=' + encodeURIComponent(id) + (review ? '&review=1' : ''); }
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
  /* One numbered step per paragraph: what to write, then words to write it with (set in the paper's serif, like an answer). */
  var box = el('div', 'wplan');
  box.appendChild(el('p', 'wplan-how', 'Work through the steps in order. Under each one are words and phrases you can use in that part of your answer.'));
  var ol = el('ol'); box.appendChild(ol);
  (t.plan || []).forEach(function(s, i){
    var row = el('li', 'wstage'); row.appendChild(el('b', null, s.stage)); rich(row.appendChild(el('p', null)), s.aim);
    var ph = ((t.bank || [])[i] || {}).phrases || [];
    if(ph.length){ var ul = el('ul'); ul.setAttribute('aria-label', 'Useful language'); ph.forEach(function(x){ ul.appendChild(el('li', null, x)); }); row.appendChild(ul); }
    ol.appendChild(row);
  });
  return box;
}
function modelView(m, label){
  var box = el('div', 'wmodel'), tot = 0;
  var body = el('div', 'wanswer'); paras(body, m.text, m.notes); box.appendChild(body);
  box.appendChild(el('p', 'muted small', (m.words || countWords(m.text.replace(/^# /gm, ''))) + ' words'));
  if(m.notes && m.notes.length){
    box.appendChild(el('h4', null, 'Notes on this answer'));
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

/* exam.js did not load: say so plainly and offer a reload */
function noExam(root){
  var sh = el('div', 'sheet'); sh.setAttribute('role', 'alert'); sh.appendChild(el('p', null, 'This page didn\'t load properly. Please reload it. Your saved work is safe.'));
  var b = el('button', 'btn main', 'Reload the page'); b.type = 'button'; b.style.marginTop = '14px'; b.addEventListener('click', function(){ location.reload(); }); sh.appendChild(b); root.appendChild(sh);
}
function writingPage(user){
  var id = qs('id'), gate = $('wgate'), root = $('wr'), pack = packOf(id), pk = PACKS[pack] || {};
  if(!user){ gate.textContent = 'Sign in to open this paper. '; var a = el('a', null, 'Sign in'); a.href = '/app/'; gate.appendChild(a); return; }
  var wantReview = qs('review') === '1';
  var rowsp = wantReview ? null : DB.drafts(id).catch(function(){ return []; }), ixp = wantReview ? null : DB.index(pack).catch(function(){ return []; });
  Promise.all([DB.paper(id), wantReview ? DB.reviewer() : false]).then(function(r){
    var D = r[0];
    document.title = (wantReview && r[1] ? 'Review · ' : '') + (D.name || 'Writing') + ' · ' + (pk.level || '') + ' · johnplusexams';
    $('wname').textContent = (D.name || 'Writing paper') + ' · ' + (pk.name || '').split(' · ')[0];
    $('wtitle').textContent = D.title || '';
    if(r[1]) return Promise.all([DB.notes(id), DB.index(pack)]).then(function(x){ gate.remove(); writingReview(id, D, x[0], onlyKind(x[1], 'writing')); });
    return Promise.all([rowsp, ixp]).then(function(x){ gate.remove(); writingTask(id, D, x[0], x[1]); });
  }).catch(function(e){
    console.error(e);
    if(FREE){ gate.textContent = NOLOAD; return; }
    gate.textContent = 'This paper is part of a pack your account does not have yet. ';
    var a = el('a', null, 'See the ' + (pk.level || 'C1') + ' pack'); a.href = (pk.page || '/pricing/') + '#pricing'; gate.appendChild(a);
  });

  function writingTask(id, D, rows, ix){
    if(!window.Exam){ noExam(root); return; }
    var pack = packOf(id), KEY = 'jpx-wr-' + id, local = LS.get(KEY, {}), st = {}, meta = {seconds: 0, choice: null};
    $('wback').href = backTo(pack, 'writing');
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
    var tw = el('span', 'wtime'); tw.appendChild(clock); tw.appendChild(el('span', 'small muted', ' of ' + D.minutes + ' minutes')); bar.appendChild(tw); bar.appendChild(tgl); bar.appendChild(status); bar.className = 'xtimer';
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
        s.dirty = false; failed = false; say(FREE ? 'Saved on this device' : 'Saved to your account');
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
      var s = st[t.q], left = el('div', 'wleft'), right = el('div', 'wright'), topw = el('div', 'wtop');
      left.appendChild(el('h2', null, 'Part ' + t.part + ', question ' + t.q + (t.part === 2 ? ': ' + (TYPENAME[t.type] || t.type).toLowerCase() : '')));
      left.appendChild(taskSheet(t, pack));
      var help = el('details', 'whelp'); help.appendChild(el('summary', null, 'Help with this task: a plan and useful language')); help.appendChild(planAndBank(t)); left.appendChild(help);
      var lab = el('label', 'wlabel', 'Your answer'), ta = el('textarea', 'wbox'); ta.id = 'wans-' + t.q; lab.htmlFor = ta.id; ta.value = s.body; ta.rows = 16; ta.spellcheck = false;
      ta.setAttribute('autocapitalize', 'sentences'); ta.setAttribute('autocomplete', 'off'); ta.setAttribute('autocorrect', 'off');
      var wc = el('p', 'wcount'); wc.setAttribute('aria-live', 'off');
      function paintCount(){
        var n = countWords(s.body), lo = t.words[0], hi = t.words[1];
        wc.textContent = n + (n === 1 ? ' word' : ' words') + ' of ' + lo + ' to ' + hi; badges(); wc.className = 'wcount ' + (n < lo ? 'low' : (n > hi ? 'high' : 'ok'));
      }
      function grow(){ var pn = ta.closest('.xpane'), y = pn ? pn.scrollTop : 0; ta.style.height = 'auto'; ta.style.height = Math.max(320, ta.scrollHeight + 4) + 'px'; if(pn) pn.scrollTop = y; }
      ta.addEventListener('input', function(){ s.body = ta.value; paintCount(); grow(); touched(t.q); if(!running && !s.finished_at) run(true); });
      var fin = el('button', 'xbtn main', 'Finish'), again = el('button', 'xbtn', 'Start again'); fin.type = again.type = 'button';
      var after = el('div', 'wafter');
      function showAfter(scroll){
        after.textContent = ''; topw.classList.toggle('done', !!s.finished_at); fin.hidden = !!s.finished_at; again.hidden = !s.finished_at;
        if(!s.finished_at) return;
        var panels = [el('div'), el('div'), el('div')];
        panels[0].appendChild(el('p', 'muted', 'A full-marks answer to this task. Read it beside your own: what does it do that yours doesn\'t?'));
        panels[0].appendChild(modelView(t.models[0], 'This answer'));
        panels[1].appendChild(el('p', 'muted', 'A mid-range answer, with the mistakes left in. Look at the four marks separately. The numbers in the text match the notes under it.'));
        panels[1].appendChild(modelView(t.models[1], 'This answer')); panels[1].appendChild(mistakesList(t));
        panels[2].appendChild(el('p', 'muted', 'Tick what\'s true of your answer, then give yourself a mark out of 5 for each of the four things the examiner marks.'));
        panels[2].appendChild(selfCheck(t, s.self, function(){ s.dirty = true; clearTimeout(timers[t.q]); timers[t.q] = setTimeout(function(){ push(t.q); }, 800); }));
        var sh = el('div', 'wcompare'); sh.appendChild(el('h2', null, 'Compare your answer')); sh.appendChild(tabset(['Top band', 'Mid-range', 'Your check'], panels, 'Compare your answer')); after.appendChild(sh);
        if(scroll) Exam.into(sh.closest('.xpane'), sh, 'top');
      }
      fin.addEventListener('click', function(){
        var n = countWords(s.body);
        if(!n){ panes.show(1); ta.focus(); return; }
        if(n < t.words[0] && !fin.dataset.sure){ fin.dataset.sure = '1'; fin.textContent = 'Only ' + n + ' words. Finish?'; setTimeout(function(){ delete fin.dataset.sure; fin.textContent = 'Finish'; }, 4000); return; }
        s.finished_at = new Date().toISOString(); push(t.q); panes.show(1); showAfter(true); badges(); foot();
        if(st[t1.q].finished_at && p2.some(function(x){ return st[x.q].finished_at; })) run(false); /* both parts done: stop the clock */
      });
      again.addEventListener('click', function(){
        if(!again.dataset.sure){ again.dataset.sure = '1'; again.textContent = 'Clear your answer?'; setTimeout(function(){ delete again.dataset.sure; again.textContent = 'Start again'; }, 4000); return; }
        delete again.dataset.sure; again.textContent = 'Start again';
        s.body = ''; s.finished_at = null; s.self = {}; ta.value = ''; paintCount(); grow(); delete local[t.q]; LS.set(KEY, local); push(t.q); showAfter(); badges(); foot(); ta.focus();
      });
      topw.appendChild(lab); topw.appendChild(wc); right.appendChild(topw); right.appendChild(ta); right.appendChild(after);
      paintCount(); showAfter();
      return {left: left, right: right, fin: fin, again: again, grow: grow, t: t};
    }

    /* ---- Part 1 and Part 2 in the exam screen: the question on one side, the answer on the other ---- */
    var t1 = D.tasks.filter(function(t){ return t.part === 1; })[0], views = {}, panes = null, view = null, F = null, now = 'p1';
    function badges(){
      if(!F) return;
      [['p1', [t1]], ['p2', p2.filter(function(t){ return !meta.choice || t.q === meta.choice; })]].forEach(function(x){
        var fin = x[1].some(function(t){ return st[t.q].finished_at; }), n = Math.max.apply(null, x[1].map(function(t){ return countWords(st[t.q].body); }));
        F.badge(x[0], fin ? 'Finished' : n ? n + ' words' : '', fin ? 'marked' : n ? 'full' : '', fin ? 'finished' : n ? n + ' words written' : 'not started');
      });
    }
    var by = byPart(ix, id), after = by ? '' : nextIn(ix, id);
    function foot(){
      F.foot.textContent = ''; F.foot.appendChild(bar); if(!view) return;
      var a = el('div', 'xacts'); a.appendChild(view.again); a.appendChild(view.fin); F.foot.appendChild(a);
      if(by){ if(st[view.t.q].finished_at){ var bf = byPart(ix, id).finish, nb = el('a', 'xbtn main', bf.label); nb.href = bf.href; a.appendChild(nb); } return; }
      if(st[view.t.q].finished_at && now === 'p1'){ var nx = el('button', 'xbtn main', 'Next: Part 2'); nx.type = 'button'; nx.addEventListener('click', function(){ F.open('p2'); }); a.appendChild(nx); }
      if(st[view.t.q].finished_at && now === 'p2' && after){ var lk = kindOf(after) === 'listening', ns = el('a', 'xbtn main', lk ? 'Next: Listening' : 'Next: Speaking'); ns.href = lk ? listeningHref(after) : speakingHref(after); a.appendChild(ns); }
    }
    function show(k, stage){
      now = k; meta.part = k; view = null;
      if(k === 'p2' && !meta.choice){
        stage.textContent = ''; stage.classList.add('one'); var pick = el('div', 'xin wpick1'), pgw = el('div', 'xpage'); pick.appendChild(el('h1', 'xpart', 'Part 2')); pick.appendChild(el('p', 'xrub', 'Write an answer to one of the questions ' + p2[0].q + ' to ' + p2[p2.length - 1].q + '. Read them all, then choose. You can change your mind later.'));
        p2.forEach(function(t){
          var c = el('div', 'wcardq'), h = el('h2'); h.appendChild(el('b', 'xno', String(t.q))); h.appendChild(el('span', null, TYPENAME[t.type] || t.type)); c.appendChild(h); c.appendChild(taskSheet(t, pack));
          var b = el('button', 'xbtn main', 'Answer question ' + t.q); b.type = 'button'; b.addEventListener('click', function(){ meta.choice = t.q; saveMeta(); F.open('p2'); }); c.appendChild(b); pick.appendChild(c);
        });
        pgw.appendChild(pick); stage.appendChild(pgw); foot(); return;
      }
      var t = k === 'p1' ? t1 : p2.filter(function(x){ return x.q === meta.choice; })[0];
      view = views[t.q] = views[t.q] || taskView(t); panes = Exam.Panes(stage, ['Question', 'Your answer']);
      var a = el('div', 'xin'), b = el('div', 'xin'); a.appendChild(view.left); b.appendChild(view.right); panes.text.appendChild(a); panes.qs.appendChild(b);
      if(k === 'p2' && !view.sw){ var sw = view.sw = el('button', 'xsee', 'Choose a different question'); sw.type = 'button'; sw.addEventListener('click', function(){ meta.choice = null; F.open('p2'); }); view.left.appendChild(sw); }
      view.grow(); if(st[t.q].body && !st[t.q].finished_at) panes.show(1); foot();
    }
    F = Exam.Frame({back: backTo(pack, 'writing'), backLabel: BACKLABEL, name: by ? by.name : FREE ? 'Free test' : 'Test ' + numOf(id), level: by ? by.level : (pk.name || '').split(' \u00b7 ')[0] + ' Writing', parts: [{key: 'p1', label: '1', total: 1}, {key: 'p2', label: '2', total: 1}], moved: by ? movedTo(pack) : null, show: show});
    window.addEventListener('resize', function(){ if(view) view.grow(); });
    badges(); F.open(by ? qs('part') : meta.part === 'p2' || (st[t1.q].finished_at && !meta.part) ? 'p2' : 'p1');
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
      sh.appendChild(el('h3', null, 'Mid-range answer')); sh.appendChild(modelView(t.models[1], 'This answer')); sh.appendChild(mistakesList(t));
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
function flagBox(host, id, q, part, by, count, label, words){
  words = words || {};
  var n = by[q], w = el('div', 'rv'), b = el('button', 'btn', words.mark || 'Needs changing'), d = el('button', 'btn', 'Dealt with'), ta = el('textarea'), st = el('span', 'st'), tag = el('span', 'rvdone', 'Dealt with'), was = el('p', 'rvwas');
  b.type = d.type = 'button'; st.setAttribute('role', 'status'); ta.placeholder = words.hint || 'What should change? You can leave this empty.'; ta.setAttribute('aria-label', label);
  var state = n && (n.status === 'flag' || n.status === 'fixed') ? n.status : ''; ta.value = n ? (n.note || '') : '';
  var sv = saver(st, function(){ return state ? DB.setNote({paper_id: id, q: q, part: part, status: state, note: ta.value.trim()}) : DB.delNote(id, q); });
  function paint(){
    b.setAttribute('aria-pressed', state === 'flag' ? 'true' : 'false'); b.textContent = state === 'fixed' ? 'Mark it again' : (words.mark || 'Needs changing');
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
/* ---------- speaking: go through the test part by part, then compare with model answers ---------- */
function speakingHref(id, review){ if(FREE) return '/free/' + packOf(id) + '/speaking.html'; return '/app/speaking.html?id=' + encodeURIComponent(id) + (review ? '&review=1' : ''); }
function cap(s){ s = String(s || '').trim(); return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }
function stop(s){ s = String(s || '').trim(); return /[.?!]$/.test(s) ? s : s + '.'; }
function qText(x){ return typeof x === 'string' ? x : (x.q + (x.follow && x.follow.length ? ' (' + x.follow.join(' ') + ')' : '')); }
function sParts(pack){ return pack === 'c2' ? ['part1', 'part2', 'part3'] : ['part1', 'part2', 'part3', 'part4']; }
var SPARTNAME = {
  b2: {part1: 'Interview', part2: 'Long turn', part3: 'Collaborative task', part4: 'Discussion'},
  c1: {part1: 'Interview', part2: 'Long turn', part3: 'Collaborative task', part4: 'Discussion'},
  c2: {part1: 'Interview', part2: 'Collaborative task', part3: 'Long turn and discussion'}
};
var STIME = {b2: [2, 4, 4, 4], c1: [2, 4, 4, 5], c2: [2, 4, 10]}; /* minutes for a pair, from the September 2026 handbooks */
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
    add({part: 'part3', ex: 'Now I\'d like you to talk about something together for about two minutes. ' + p3.lead + ' and a question for you to discuss. First you have some time to look at the task. Now, talk to each other about ' + stop(p3.talk_about), sheet: p3, secs: 120});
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
      add({part: 'part3', label: 'Card ' + (i + 1), extra: extra, ex: (i ? '' : 'Each of you is going to talk on your own for about two minutes. Listen carefully to your partner, because you\'ll be asked about it afterwards. ') + 'Here\'s a card with a question on it, and some ideas you can use if you like. You can start when you\'re ready.', card: c, secs: 120});
      add({part: 'part3', label: 'Card ' + (i + 1) + ', the other candidate is asked one of these', extra: extra, ex: cap(c.partner[0]), more: c.partner.slice(1).map(cap).concat(c.both ? ['Then, to the person who gave the talk: ' + c.both] : []), big: true, secs: 60,
        hint: 'In the exam the examiner asks the other candidate one of these, then both of you. On your own, answer one or two.'});
    });
    add({part: 'part3', ex: 'Now, to finish, some questions for you both on the same subject.', hint: 'Give a full answer to each one: your view, a reason and an example.'});
    (D.part3.discussion || []).forEach(function(q){ add({part: 'part3', ex: qText(q), big: true, secs: 60}); });
  }
  sParts(pack).forEach(function(pk){ var last = -1; S.forEach(function(s, i){ if(s.part === pk) last = i; }); S.splice(last + 1, 0, {part: pk, end: true}); });
  return S;
}
/* A photo's review note goes in review_notes with q from its name: 2a-1 is 111, 2c-3 is 133, pic-A is 201. */
function photoQ(slot){
  var m = /^2([a-z])-(\d)$/.exec(slot || ''); if(m) return 100 + (m[1].charCodeAt(0) - 96) * 10 + Number(m[2]);
  m = /^pic-([A-Z])$/.exec(slot || ''); if(m) return 200 + m[1].charCodeAt(0) - 64;
  return 0;
}
function sPhotos(list, urls, review){
  var g = el('div', 'sphotos n' + list.length);
  list.forEach(function(p){
    var f = el('figure'), b = el('button', 'sphoto'); b.type = 'button';
    var img = el('img'); img.alt = p.shows || 'Photo'; img.loading = 'lazy'; if(urls[p.src]) img.src = urls[p.src]; else if(urls._ready) urls._ready.then(function(){ if(urls[p.src]) img.src = urls[p.src]; });
    b.setAttribute('aria-label', 'Show this photo full size' + (p.letter ? ', picture ' + p.letter : ''));
    b.appendChild(img); if(p.letter) b.appendChild(el('span', 'sletter', p.letter));
    b.addEventListener('click', function(){ sZoom(img.src, img.alt); });
    f.appendChild(b);
    if(review) f.appendChild(el('figcaption', null, (p.slot || '') + ': ' + (p.shows || '')));
    /* in review, each photo gets its own flag; at C2 the same picture shows twice, so only its first copy has one */
    var pq = photoQ(p.slot);
    if(review && review.id && pq && !review.seen[pq]){
      review.seen[pq] = true; f.classList.add('sflag');
      flagBox(f, review.id, pq, 'photo ' + p.slot, review.by, review.count, 'What is wrong with photo ' + p.slot, {mark: 'Flag this photo', hint: 'What is wrong with it? For example: two people in a photo meant for one, an odd hand, the wrong setting.'});
    }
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
/* Part 3 at B2 and C1, as printed in the exam: the question in a box in the middle, the five prompts around it,
   each joined to the box by a line. The lines are drawn once the sheet is on screen and again when it resizes. */
function sSheet(p3){
  var m = el('div', 'sspider'), q = el('div', 'ssq', p3.question), svg = svgEl('svg', {'class': 'sslines', 'aria-hidden': 'true', focusable: 'false'});
  m.appendChild(svg); m.appendChild(q);
  var ul = el('ul', 'ssps'); ul.setAttribute('aria-label', 'Prompts');
  (p3.prompts || []).forEach(function(x, i){ ul.appendChild(el('li', 'ssp ssp' + (i + 1), x)); });
  m.appendChild(ul);
  /* where the line from (cx, cy) towards (tx, ty) leaves the rectangle r, pushed out by pad */
  function edge(r, cx, cy, tx, ty, pad){
    var dx = tx - cx, dy = ty - cy, hw = r.width / 2 + pad, hh = r.height / 2 + pad;
    var k = Math.min(dx ? hw / Math.abs(dx) : Infinity, dy ? hh / Math.abs(dy) : Infinity);
    return [cx + dx * k, cy + dy * k];
  }
  function draw(){
    var bb = m.getBoundingClientRect(); if(!bb.width) return;
    svg.setAttribute('viewBox', '0 0 ' + bb.width + ' ' + bb.height); svg.setAttribute('width', bb.width); svg.setAttribute('height', bb.height); svg.textContent = '';
    var qr = q.getBoundingClientRect(), cx = qr.left + qr.width / 2 - bb.left, cy = qr.top + qr.height / 2 - bb.top;
    Array.prototype.forEach.call(ul.children, function(li){
      var r = li.getBoundingClientRect(), tx = r.left + r.width / 2 - bb.left, ty = r.top + r.height / 2 - bb.top;
      /* aim at the point of the box nearest the prompt, so side prompts get a diagonal and the middle one a straight line */
      var ax = Math.max(cx - qr.width * .32, Math.min(cx + qr.width * .32, tx));
      var from = edge(qr, ax, cy, tx, ty, 0), to = edge(r, tx, ty, ax, cy, 5);
      from[0] = ax + (from[0] - ax); 
      svg.appendChild(svgEl('line', {x1: from[0], y1: from[1], x2: to[0], y2: to[1], stroke: '#000', 'stroke-width': 1.3, 'stroke-linecap': 'round'}));
    });
  }
  if(window.ResizeObserver) new ResizeObserver(draw).observe(m);
  requestAnimationFrame(draw);
  return m;
}
/* Part 3 at C2: the prompt card, as printed. A grey tab with the card's name, then a ruled box with the question and the ideas. */
function sCard(c, label){
  var w = el('div', 'scardwrap');
  if(label) w.appendChild(el('p', 'stab', label));
  var m = el('div', 'scard'); m.appendChild(el('p', 'scardq', c.question));
  var ul = el('ul'); (c.ideas || []).forEach(function(x){ ul.appendChild(el('li', null, x)); }); m.appendChild(ul);
  w.appendChild(m); return w;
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
/* One part of a speaking test as a page: the examiner's words, the questions, the photos and the task. */
function sPartBody(steps, p, urls, review){
  var box = el('div', 'spart-body'), ol = null;
  steps.forEach(function(s){
    if(s.part !== p || s.end) return;
    if(s.big){
      if(!ol){ ol = el('ol', 'sqs'); box.appendChild(ol); }
      var li = el('li'); if(s.label) li.appendChild(el('span', 'slabel', s.label + (s.extra ? ' (extra)' : '') + ': ')); li.appendChild(document.createTextNode(s.ex));
      if(s.more) s.more.forEach(function(m){ li.appendChild(el('span', 'smore', m)); });
      ol.appendChild(li); return;
    }
    ol = null;
    var b = el('div', 'sblock');
    if(s.label && !s.card) b.appendChild(el('h3', null, s.label + (s.extra ? ' (extra, for a group of three)' : '')));
    else if(s.card) b.classList.add('scardstep');
    b.appendChild(el('p', 'sinstr', s.ex));
    /* what the candidate sees goes on a plain black and white sheet, like the exam booklet */
    if(s.photos || (s.printed && s.printed.length)){
      var bk = el('div', 'sbook');
      if(s.printed && s.printed.length){ var pq = el('div', 'sprinted'); s.printed.forEach(function(q){ pq.appendChild(el('p', null, q)); }); bk.appendChild(pq); }
      if(s.photos) bk.appendChild(sPhotos(s.photos, urls, review));
      b.appendChild(bk);
    }
    if(s.sheet && /two minutes/.test(s.ex)){ var sk = el('div', 'sbook'); sk.appendChild(sSheet(s.sheet)); b.appendChild(sk); }
    if(s.card) b.appendChild(sCard(s.card, s.label + (s.extra ? ' (extra, for a group of three)' : '')));
    box.appendChild(b);
  });
  return box;
}
function sAnswers(D, pack, p){
  var box = el('div', 'sanswers');
  (pack === 'c2' && p === 'part3' ? ['part3', 'discussion'] : [p]).forEach(function(k){ box.appendChild(sModels(D, pack, k)); });
  box.appendChild(el('h4', null, 'Useful language')); box.appendChild(sBank(D, p));
  return box;
}

function speakingPage(user){
  var id = qs('id'), gate = $('sgate'), root = $('sp'), pack = packOf(id), pk = PACKS[pack] || {};
  if(!user){ gate.textContent = 'Sign in to open this test. '; var a = el('a', null, 'Sign in'); a.href = '/app/'; gate.appendChild(a); return; }
  var wantReview = qs('review') === '1';
  var rowsp = wantReview ? null : DB.drafts(id).catch(function(){ return []; }), ixp = wantReview ? null : DB.index(pack).catch(function(){ return []; });
  Promise.all([DB.paper(id), wantReview ? DB.reviewer() : false]).then(function(r){
    var D = r[0], srcs = [];
    document.title = (wantReview && r[1] ? 'Review · ' : '') + (D.name || 'Speaking') + ' · ' + (pk.level || '') + ' · johnplusexams';
    $('sname').textContent = (D.name || 'Speaking test') + ' · ' + (pk.name || '').split(' · ')[0];
    $('stitle').textContent = String(D.title || '').split(':').pop().trim();
    (pack === 'c2' ? (D.part2.pictures || []) : [].concat.apply([], (D.part2.tasks || []).map(function(t){ return t.photos || []; }))).forEach(function(p){ if(p.src) srcs.push(p.src); });
    var urls = {};
    var photos = srcs.length ? DB.photos(srcs).then(function(m){ Object.keys(m).forEach(function(k){ urls[k] = m[k]; }); }).catch(function(){}) : Promise.resolve();
    Object.defineProperty(urls, '_ready', {value: photos, enumerable: false});
    if(r[1]) return Promise.all([DB.notes(id), DB.index(pack), photos]).then(function(x){ gate.remove(); speakingReview(id, D, x[0], onlyKind(x[1], 'speaking'), urls); });
    return Promise.all([rowsp, ixp]).then(function(x){ gate.remove(); speakingPaper(id, D, x[0], urls, x[1]); });
  }).catch(function(e){
    console.error(e);
    if(FREE){ gate.textContent = NOLOAD; return; }
    gate.textContent = 'This test is part of a pack your account does not have yet. ';
    var a = el('a', null, 'See the ' + (pk.level || 'C1') + ' pack'); a.href = (pk.page || '/pricing/') + '#pricing'; gate.appendChild(a);
  });

  /* The student's view: one part at a time, like the Use of English papers, with the model answers under a button. */
  function speakingPaper(id, D, rows, urls, ix){
    if(!window.Exam){ noExam(root); return; }
    $('sback').href = backTo(pack, 'speaking');
    var parts = sParts(pack), steps = sSteps(D, pack), seen = {};
    rows.forEach(function(x){ if(x.q > 0 && x.finished_at) seen[x.q] = true; });
    var by = byPart(ix, id), built = {}, F = Exam.Frame({back: backTo(pack, 'speaking'), backLabel: BACKLABEL, name: by ? by.name : FREE ? 'Free test' : 'Test ' + numOf(id), level: by ? by.level : (pk.name || '').split(' \u00b7 ')[0] + ' Speaking', show: show, parts: parts.map(function(p, i){ return {key: p, label: String(i + 1), total: 1}; }), moved: by ? movedTo(pack) : null});
    function badges(){ parts.forEach(function(p, i){ F.badge(p, seen[i + 1] ? 'Seen' : '', 'marked', seen[i + 1] ? 'model answers seen' : ''); if(!seen[i + 1]) F.badge(p, '', '', ''); }); }
    function show(p, stage, foot, open){
      var n = parts.indexOf(p) + 1, x = built[p];
      if(!x){ x = built[p] = {q: el('div', 'xin'), a: el('div', 'xin')}; x.q.appendChild(el('h1', 'xpart', 'Part ' + n)); x.q.appendChild(el('p', 'xkind', SPARTNAME[pack][p] + ' \u00b7 ' + STIME[pack][n - 1] + ' minutes')); x.q.appendChild(sPartBody(steps, p, urls, false)); x.a.appendChild(el('h2', 'xpart', 'Model answers')); x.a.appendChild(sAnswers(D, pack, p)); if(FREE && p === parts[parts.length - 1]){ var fb = el('p', 'freeend', 'That\'s the end of the free test. The ' + PACKS[pack].level + ' pack has 10 more. '), fa = el('a', null, 'See the price'); fa.href = '/pricing/'; fb.appendChild(fa); x.a.appendChild(fb); } }
      stage.className = 'xstage'; stage.textContent = ''; delete stage.dataset.pane;
      if(open){ var P = Exam.Panes(stage, ['Questions', 'Model answers']); P.text.appendChild(x.q); P.qs.appendChild(x.a); P.show(1); }
      else { var pg = el('div', 'xpage'); stage.classList.add('one'); pg.appendChild(x.q); stage.appendChild(pg); }
      foot.textContent = ''; var acts = el('div', 'xacts'), b = el('button', 'xbtn main', open ? 'Hide answers' : 'Show answers'); b.type = 'button'; if(open) b.className = 'xbtn';
      b.addEventListener('click', function(){ if(!open && !seen[n]){ seen[n] = true; badges(); DB.saveDraft({paper_id: id, q: n, body: '', words: 0, finished_at: new Date().toISOString(), self: {}, meta: {}}).catch(function(){}); } show(p, stage, foot, !open); });
      acts.appendChild(b); if(by && open){ var bf = byPart(ix, id).finish, nb = el('a', 'xbtn main', bf.label); nb.href = bf.href; acts.appendChild(nb); } foot.appendChild(acts); window.dispatchEvent(new Event('resize'));
    }
    badges(); F.open(by ? qs('part') : parts[0]);
  }

  function speakingReview(id, D, notes, index, urls){
    var by = {}, pos = index.map(function(p){ return p.id; }).indexOf(id), next = index[pos + 1], parts = sParts(pack), steps = sSteps(D, pack);
    notes.forEach(function(n){ by[n.q] = n; });
    var back = $('sback'); back.textContent = '← All papers'; back.href = '/app/review.html#' + pack + '-speaking';
    var head = el('div', 'sheet rvhead-w'), cnt = el('span', 'muted');
    head.appendChild(el('b', null, 'Review: ' + (PACKS[pack] || {}).level + ' speaking test ' + (pos + 1) + ' of ' + index.length + '. ')); head.appendChild(cnt);
    head.appendChild(el('p', 'smuted', 'Tap a photo to see it full size. If a photo is off, press Flag this photo under it and say what is wrong. Use the box at the end of each part for anything else.'));
    root.appendChild(head);
    function count(){
      var fl = Object.keys(by).filter(function(q){ return q !== '0' && by[q].status === 'flag'; }), ph = fl.filter(function(q){ return Number(q) >= 100; }).length, pt = fl.length - ph, bits = [];
      if(pt) bits.push(pt + (pt === 1 ? ' part' : ' parts')); if(ph) bits.push(ph + (ph === 1 ? ' photo' : ' photos'));
      cnt.textContent = bits.length ? bits.join(' and ') + ' to change' : 'Nothing marked yet';
    }
    var rv = {id: id, by: by, count: count, seen: {}};
    parts.forEach(function(p, i){
      var n = i + 1, sh = el('div', 'sheet wreview sreview');
      sh.appendChild(el('h2', null, 'Part ' + n + ' · ' + SPARTNAME[pack][p]));
      sh.appendChild(sPartBody(steps, p, urls, rv));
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
/* ---------- reading: the text beside its questions, checked one part at a time ---------- */
function readingHref(id, review){ return review ? '/app/reading.html?id=' + encodeURIComponent(id) + '&review=1' : '/app/paper.html?id=' + encodeURIComponent(uoeOf(id)); }
var RTYPE = {mc: 'Multiple choice', gapped: 'Gapped text', cross: 'Cross-text multiple matching', match: 'Multiple matching'};
var RNUM = {4: 'Four', 5: 'Five', 6: 'Six', 7: 'Seven', 8: 'Eight'};
function rParts(D){ return RPARTS.filter(function(k){ return D && D[k]; }); }
/* The first sentence of the rubric comes with the paper; the rest is the exam's own wording for that kind of task. */
function rRubric(p, pack){
  var it = p.items, f = it[0].q, l = it[it.length - 1].q, intro = stop(p.intro), ks = Object.keys(p.options || {}), secs = p.sections || [];
  if(p.type === 'mc') return intro + ' For questions ' + f + ' to ' + l + ', choose the answer (A, B, C or D) which you think fits best according to the text.';
  if(p.type === 'gapped'){
    var unit = pack === 'b2' ? 'sentence' : 'paragraph', lo = (p.intro || '').toLowerCase(), src = lo.indexOf('article') >= 0 ? 'article' : lo.indexOf('extract') >= 0 ? 'extract' : 'text';
    return intro + ' ' + (RNUM[it.length] || it.length) + ' ' + unit + 's have been removed from the ' + src + '. Choose from the ' + unit + 's ' + ks[0] + ' to ' + ks[ks.length - 1] + ' the one which fits each gap (' + f + ' to ' + l + '). There is one extra ' + unit + ' which you do not need to use.';
  }
  /* same wording as the PDFs: texts for cross-text, people when the lead is Which person, otherwise sections */
  var noun = p.type === 'cross' ? 'texts' : /person$/i.test((p.lead || '').trim()) ? 'people' : 'sections';
  return intro + ' For questions ' + f + ' to ' + l + ', choose from the ' + noun + ' (A to ' + secs[secs.length - 1].label + '). The ' + noun + ' may be chosen more than once.';
}
/* Paragraphs of a text. evs marks the words that give an answer ({s: words, q: 31}); gap(q) builds the slot for {{q}}. */
function rParas(host, text, evs, gap){
  host.textContent = '';
  String(text || '').split(/\n\s*\n/).forEach(function(par){
    par = par.trim(); if(!par) return;
    var cuts = [], re = /\{\{(\d+)\}\}/g, m;
    while((m = re.exec(par))) cuts.push({a: m.index, b: m.index + m[0].length, gap: Number(m[1])});
    (evs || []).forEach(function(e){ var i = e.s ? par.indexOf(e.s) : -1; if(i >= 0) cuts.push({a: i, b: i + e.s.length, ev: e}); });
    cuts.sort(function(x, y){ return x.a - y.a; });
    var alone = cuts.length === 1 && cuts[0].gap && cuts[0].a === 0 && cuts[0].b === par.length;
    var box = el(alone ? 'div' : 'p', alone ? 'rgapblock' : null), at = 0;
    cuts.forEach(function(c){
      if(c.a < at) return;
      if(c.a > at) box.appendChild(document.createTextNode(par.slice(at, c.a)));
      if(c.gap) box.appendChild(gap ? gap(c.gap, alone) : document.createTextNode(''));
      else { var mk = el('mark', 'rev', par.slice(c.a, c.b)); mk.appendChild(el('sup', null, String(c.ev.q))); box.appendChild(mk); }
      at = c.b;
    });
    if(at < par.length) box.appendChild(document.createTextNode(par.slice(at)));
    host.appendChild(box);
  });
  return host;
}
/* One part. st.a holds the letters chosen (by question number); onCheck(score, max, any) is called when it is checked. */
function rPart(D, pk, pack, st, opts){
  var p = D[pk], n = Number(pk.slice(4)), marks = p.marks || (p.type === 'match' ? 1 : 2), review = !!opts.review;
  var sh = el('div', 'sheet rpart' + (review ? ' wreview' : '')), head = el('div', 'sheet-head');
  head.appendChild(el('h2', null, 'Part ' + n)); head.appendChild(el('span', 'lv', RTYPE[p.type] + ' · ' + p.items.length * marks + ' marks')); sh.appendChild(head);
  sh.appendChild(el('p', 'rrubric', rRubric(p, pack)));
  var grid = el('div', 'rgrid'), tx = el('div', 'rtext'), qsb = el('div', 'rqs'), rows = {}, inputs = [], checked = false, redraw = function(){};
  tx.appendChild(el('h3', null, p.title));
  function fb(it){ var d = el('div', 'rfb'); d.hidden = true; rows[it.q].fb = d; return d; }
  function pick(q, v){ if(checked) return; if(v) st.a[q] = v; else delete st.a[q]; opts.save(); }
  function letters(it, labs, name){
    var g = el('span', 'rlets'); g.setAttribute('role', 'radiogroup'); g.setAttribute('aria-label', 'Answer to question ' + it.q);
    labs.forEach(function(L){
      var l = el('label', 'rlet'), c = el('input'); c.type = 'radio'; c.name = name + it.q; c.value = L; c.checked = st.a[it.q] === L;
      c.addEventListener('change', function(){ pick(it.q, L); });
      l.appendChild(c); l.appendChild(el('span', null, L)); g.appendChild(l); inputs.push(c);
    });
    return g;
  }
  if(p.type === 'mc'){
    var body = el('div'); tx.appendChild(body);
    redraw = function(evs){ rParas(body, p.text, evs); }; redraw();
    p.items.forEach(function(it){
      var f = el('fieldset', 'ritem'), lg = el('legend'); lg.appendChild(el('b', 'rq', String(it.q))); lg.appendChild(document.createTextNode(' ' + it.stem)); f.appendChild(lg);
      ['A', 'B', 'C', 'D'].forEach(function(L){
        var l = el('label', 'ropt'), c = el('input'); c.type = 'radio'; c.name = 'r' + it.q; c.value = L; c.checked = st.a[it.q] === L;
        c.addEventListener('change', function(){ pick(it.q, L); });
        l.appendChild(c); l.appendChild(el('b', null, L)); l.appendChild(el('span', null, it.options[L])); f.appendChild(l); inputs.push(c);
      });
      rows[it.q] = {box: f, it: it}; f.appendChild(fb(it)); qsb.appendChild(f);
    });
  } else if(p.type === 'gapped'){
    var gbody = el('div'), ks = Object.keys(p.options), optrow = {}, by = {}; tx.appendChild(gbody);
    p.items.forEach(function(it){ by[it.q] = it; });
    var used = function(){ ks.forEach(function(L){ optrow[L].classList.toggle('used', !checked && p.items.some(function(it){ return st.a[it.q] === L; })); }); };
    rParas(gbody, p.text, null, function(q, alone){
      var w = el(alone ? 'div' : 'span', 'rgap'), sel = el('select'); sel.setAttribute('aria-label', 'Gap ' + q);
      sel.appendChild(new Option(String(q) + ' ...', ''));
      ks.forEach(function(L){ sel.appendChild(new Option(String(q) + '  ' + L, L)); });
      sel.value = st.a[q] || '';
      sel.addEventListener('change', function(){ pick(q, sel.value); used(); });
      var fill = el('span', 'rfill'); fill.hidden = true;
      w.appendChild(sel); w.appendChild(fill); inputs.push(sel);
      rows[q] = {box: w, it: by[q], fill: fill, sel: sel}; return w;
    });
    var ol = el('ul', 'rbank');
    ks.forEach(function(L){ var li = el('li'); li.appendChild(el('b', null, L)); li.appendChild(el('span', null, p.options[L])); optrow[L] = li; ol.appendChild(li); });
    qsb.appendChild(ol);
    var fbs = el('div', 'rfbs'); p.items.forEach(function(it){ var d = fb(it); fbs.appendChild(d); }); qsb.appendChild(fbs);
    used();
  } else {
    var secs = p.sections, sbody = {};
    secs.forEach(function(s){
      var d = el('div', 'rsec'), h = el('h4'); h.appendChild(el('b', 'rlab', s.label)); if(s.name) h.appendChild(document.createTextNode(' ' + s.name)); d.appendChild(h);
      sbody[s.label] = el('div'); d.appendChild(sbody[s.label]); tx.appendChild(d);
    });
    redraw = function(evs){ secs.forEach(function(s){ rParas(sbody[s.label], s.text, (evs || []).filter(function(e){ return e.sec === s.label; })); }); }; redraw();
    qsb.appendChild(el('p', 'rlead', p.lead + ' ...'));
    p.items.forEach(function(it){
      var r = el('div', 'ritem rrow'), t = el('p'); t.appendChild(el('b', 'rq', String(it.q))); t.appendChild(document.createTextNode(' ' + it.statement)); r.appendChild(t);
      r.appendChild(letters(it, secs.map(function(s){ return s.label; }), 'r'));
      rows[it.q] = {box: r, it: it}; r.appendChild(fb(it)); qsb.appendChild(r);
    });
  }
  grid.appendChild(tx); grid.appendChild(qsb); sh.appendChild(grid);
  var acts = el('div', 'wacts'), go = el('button', 'btn main', 'Check Part ' + n), again = el('button', 'btn', 'Try this part again'), score = el('p', 'rscore'); go.type = again.type = 'button'; again.hidden = true; score.setAttribute('role', 'status');
  acts.appendChild(go); acts.appendChild(again); if(!review){ sh.appendChild(acts); sh.appendChild(score); }
  function show(){
    checked = true; var sc = 0, max = p.items.length * marks, any = false, evs = [], mk = [];
    p.items.forEach(function(it){
      var r = rows[it.q], given = st.a[it.q] || '', ok = given === it.answer; if(given){ any = true; mk.push({q: it.q, ok: ok, given: given, part: pk}); } if(ok) sc += marks;
      r.box.classList.add(ok ? 'ok' : 'bad');
      r.fb.hidden = false; r.fb.textContent = ''; r.fb.className = 'rfb ' + (ok ? 'ok' : 'bad');
      var top = el('p', 'rverdict'); top.appendChild(el('b', null, (p.type === 'gapped' ? it.q + ': ' : '') + (ok ? 'Correct' : (given ? 'Not quite' : 'Not answered')) + '. '));
      top.appendChild(document.createTextNode('The answer is ' + it.answer + '.')); r.fb.appendChild(top);
      rich(r.fb.appendChild(el('p')), it.explain);
      if(it.why) rich(r.fb.appendChild(el('p', 'rwhy')), it.why);
      if(r.fill){ r.fill.hidden = false; r.fill.textContent = ''; r.fill.appendChild(el('b', null, it.answer + ' ')); r.fill.appendChild(document.createTextNode(p.options[it.answer])); }
      if(it.evidence) evs.push({s: it.evidence, q: it.q, sec: it.answer});
    });
    redraw(evs);
    inputs.forEach(function(c){ c.disabled = true; });
    go.hidden = true; again.hidden = false; score.textContent = 'You scored ' + sc + ' out of ' + max + '.';
    return {score: sc, max: max, any: any, marks: mk};
  }
  go.addEventListener('click', function(){ var r = show(); opts.checked(pk, r); score.scrollIntoView({block: 'nearest'}); });
  again.addEventListener('click', function(){
    p.items.forEach(function(it){ delete st.a[it.q]; }); delete st.done[pk]; opts.save();
    var fresh = rPart(D, pk, pack, st, opts); sh.parentNode.replaceChild(fresh.el, sh); fresh.el.scrollIntoView({block: 'start'});
  });
  if(review || st.done[pk]) show();
  return {el: sh, rows: rows};
}
/* What the exam screen needs for a reading paper: its answers so far, and where to save and score. note(part, score, max) hears each mark. */
function readingOpts(rid, D, note){
  var KEY = 'jpx-rd-' + rid, st = LS.get(KEY, {}), pack = packOf(rid); st.a = st.a || {}; st.done = st.done || {};
  function save(){ LS.set(KEY, st); }
  return {data: D, id: rid, pack: pack, parts: rParts(D), state: st, types: RTYPE, rubric: function(p){ return rRubric(p, pack); }, paras: rParas, save: save, checked: function(k, res){
    st.done[k] = {score: res.score, max: res.max}; save();
    if(res.any){ DB.saveAttempt({paper_id: rid, part: k, score: res.score, max: res.max}); DB.saveMarks(rid, res.marks); if(note) note(k, res.score, res.max); }
  }};
}
function readingPage(user){
  var id = qs('id'), gate = $('rgate'), root = $('rd'), pack = packOf(id), pk = PACKS[pack] || {};
  if(!user){ gate.textContent = 'Sign in to open this paper. '; var a = el('a', null, 'Sign in'); a.href = '/app/'; gate.appendChild(a); return; }
  var wantReview = qs('review') === '1';
  /* Reading is part of the full paper now, so an old link to it opens the full paper at that part. */
  if(!wantReview){ DB.index(pack).then(function(ix){ var u = uoeOf(id); if(ix.some(function(p){ return p.id === u; })) location.replace(readingHref(id) + '&part=' + (qs('part') || 'part5')); else load(); }).catch(load); } else load();
  function load(){ Promise.all([DB.paper(id), wantReview ? DB.reviewer() : false]).then(function(r){
    var D = r[0], parts = rParts(D);
    document.title = (wantReview && r[1] ? 'Review · ' : '') + (D.name || 'Reading') + ' · ' + (pk.level || '') + ' · johnplusexams';
    $('rname').textContent = (D.name || 'Reading paper') + ' · ' + (pk.name || '').split(' · ')[0] + (D.minutes ? ' · Suggested time: ' + D.minutes + ' minutes' : '');
    $('rtitle').textContent = D.part5.title;
    if(r[1]) return Promise.all([DB.notes(id), DB.index(pack)]).then(function(x){ gate.remove(); review(D, parts, x[0], onlyKind(x[1], 'reading')); });
    gate.remove(); $('rback').href = backTo(pack, 'uoe');
    var ro = readingOpts(id, D), st = ro.state, opts = {save: ro.save, checked: ro.checked};
    if(!window.Exam){ /* exam.js did not load: the plain version still works */
      var panels = parts.map(function(k){ var w = el('div'); w.appendChild(rPart(D, k, pack, st, opts).el); return w; });
      var tabs = tabset(parts.map(function(k){ return 'Part ' + k.slice(4); }), panels, 'Parts of the paper'), at = parts.indexOf(qs('part'));
      root.appendChild(tabs); if(at > 0) tabs.show(at); return;
    }
    ro.part = qs('part'); ro.back = backTo(pack, 'uoe'); ro.name = D.name || 'Reading paper'; ro.level = (pk.name || '').split(' \u00b7 ')[0]; Exam.reading(ro);
  }).catch(function(e){
    console.error(e);
    if(FREE){ gate.textContent = NOLOAD; return; }
    gate.textContent = 'This paper is part of a pack your account does not have yet. ';
    var a = el('a', null, 'See the ' + (pk.level || 'C1') + ' pack'); a.href = (pk.page || '/pricing/') + '#pricing'; gate.appendChild(a);
  }); }

  /* Review: every part with the answers in, the explanations open, and a flag on every question. */
  function review(D, parts, notes, index){
    var by = {}, pos = index.map(function(p){ return p.id; }).indexOf(id), next = index[pos + 1];
    notes.forEach(function(n){ by[n.q] = n; });
    var back = $('rback'); back.textContent = '\u2190 All papers'; back.href = '/app/review.html#' + pack + '-reading';
    var head = el('div', 'sheet rvhead-w'), cnt = el('span', 'muted');
    head.appendChild(el('b', null, 'Review: ' + (PACKS[pack] || {}).level + ' reading paper ' + (pos + 1) + ' of ' + index.length + '. ')); head.appendChild(cnt); root.appendChild(head);
    function count(){ var n = Object.keys(by).filter(function(q){ return q !== '0' && by[q].status === 'flag'; }).length; cnt.textContent = n ? n + (n === 1 ? ' question' : ' questions') + ' to change' : 'Nothing marked yet'; }
    var st = {a: {}, done: {}};
    parts.forEach(function(k){ D[k].items.forEach(function(it){ st.a[it.q] = it.answer; }); });
    parts.forEach(function(k){
      var P = rPart(D, k, pack, st, {review: true, save: function(){}, checked: function(){}});
      D[k].items.forEach(function(it){ flagBox(P.rows[it.q].fb, id, it.q, k, by, count, 'What should change in question ' + it.q); });
      root.appendChild(P.el);
    });
    var end = el('div', 'sheet rvend'), whole = by[0] || {}, done = whole.status === 'done';
    end.appendChild(el('h2', null, 'The whole paper'));
    var ta = el('textarea'), stt = el('span', 'st'); stt.setAttribute('role', 'status'); ta.placeholder = 'Anything about the paper as a whole? You can leave this empty.'; ta.setAttribute('aria-label', 'Note on the whole paper'); ta.value = whole.note || '';
    function saveWhole(){ return DB.setNote({paper_id: id, q: 0, part: '', status: done ? 'done' : 'open', note: ta.value.trim()}); }
    var sv = saver(stt, saveWhole); ta.addEventListener('input', function(){ sv.soon(); });
    var rowb = el('div', 'rv'), ok = el('button', 'btn main', next ? 'Checked. Next paper' : 'Checked. Back to the list'), skip = el('a', 'btn', next ? 'Skip to the next paper' : 'Back to the list');
    ok.type = 'button'; skip.href = next ? readingHref(next.id, true) : back.href;
    ok.addEventListener('click', function(){ done = true; ok.disabled = true; stt.textContent = 'Saving...'; saveWhole().then(function(){ location.href = skip.href; }).catch(function(){ ok.disabled = false; stt.textContent = 'Not saved. Check your connection.'; }); });
    end.appendChild(ta); rowb.appendChild(ok); rowb.appendChild(skip); rowb.appendChild(stt); end.appendChild(rowb);
    if(done) end.appendChild(el('p', 'st', 'You have already marked this paper as checked.'));
    root.appendChild(end); count();
  }
}
/* ---------- listening: the exam screen draws it; answers stay in this browser and each checked part is saved as a score ---------- */
function listeningHref(id){ if(FREE) return '/free/' + packOf(id) + '/listening.html'; return '/app/listening.html?id=' + encodeURIComponent(id); }
function lPartName(pack, n){ return (pack === 'b2' ? ['Short extracts', 'Sentence completion', 'Matching', 'Interview'] : ['Three extracts', 'Sentence completion', 'Interview or discussion', 'Matching'])[n - 1]; }
function listeningPage(user){
  var id = qs('id'), gate = $('lgate'), pack = packOf(id), pk = PACKS[pack] || {};
  if(!user){ gate.textContent = 'Sign in to open this paper. '; var a = el('a', null, 'Sign in'); a.href = '/app/'; gate.appendChild(a); return; }
  Promise.all([DB.paper(id), DB.index(pack).catch(function(){ return []; })]).then(function(r){
    if(!window.Exam || !Exam.listening){ gate.textContent = NOLOAD; return; }
    var D = r[0], ix = r[1], KEY = 'jpx-ls-' + id, st = LS.get(KEY, {}), by = byPart(ix, id), nx = nextIn(ix, id), lv = (pk.name || '').split(' \u00b7 ')[0]; st.a = st.a || {}; st.done = st.done || {};
    document.title = 'Listening \u00b7 ' + lv + ' \u00b7 johnplusexams'; $('ls').hidden = true;
    Exam.listening({data: D, id: id, pack: pack, state: st, save: function(){ LS.set(KEY, st); }, sound: DB.sound, paras: rParas, part: qs('part'), back: backTo(pack), backLabel: BACKLABEL, name: by ? by.name : FREE ? 'Free test' : 'Test ' + numOf(id), level: by ? by.level : lv + ' Listening', moved: by ? movedTo(pack) : null,
      finish: by ? function(){ return byPart(ix, id).finish; } : nx ? {href: speakingHref(nx), label: 'Next: Speaking'} : undefined,
      checked: function(k, res){ if(res.any) DB.saveAttempt({paper_id: id, part: k, score: res.score, max: res.max}); }});
  }).catch(function(e){
    console.error(e); if(FREE){ gate.textContent = NOLOAD; return; }
    gate.textContent = 'This paper is part of a pack your account does not have yet. '; var a = el('a', null, 'See the ' + (pk.level || 'C1') + ' pack'); a.href = (pk.page || '/pricing/') + '#pricing'; gate.appendChild(a);
  });
}
/* The header on signed-in pages: Sign out, the count on My Mistakes, and Review for reviewers. */
function navParts(){ return {so: document.querySelector('[data-signout]'), mc: document.querySelector('[data-mcount]'), rv: document.querySelector('[data-reviewer]')}; }
function navCount(mc, n){ mc.textContent = n ? String(n) : ''; mc.classList.toggle('long', n > 99); }
function navKeep(k, v){ var n = LS.get('jpx-nav', {}); n[k] = v; LS.set('jpx-nav', n); }
function navEarly(){ var n = LS.get('jpx-nav', null), p = navParts(); if(!n) return; if(p.so) p.so.hidden = false; if(p.mc && n.count) navCount(p.mc, n.count); if(p.rv && n.review) p.rv.hidden = false; }
function appNav(user){
  var p = navParts(), so = p.so, mc = p.mc, rv = p.rv;
  if(!user){ try{ localStorage.removeItem('jpx-nav'); }catch(e){} if(so) so.hidden = true; if(mc) mc.textContent = ''; if(rv) rv.hidden = true; return; }
  navKeep('on', 1);
  if(so){ so.hidden = false; so.addEventListener('click', function(){ try{ localStorage.removeItem('jpx-nav'); }catch(e){} DB.signOut().then(function(){ location.href = '/'; }); }); }
  if(mc) DB.allMistakes().then(function(all){ var n = all.filter(function(m){ return !m.resolved; }).length; navCount(mc, n); navKeep('count', n); }).catch(function(){});
  if(rv && LIVE) DB.reviewer().then(function(yes){ rv.hidden = !yes; navKeep('review', yes ? 1 : 0); }).catch(function(){});
}

/* ---------- moving between My papers, My Mistakes and Review ----------
   These three share a header and all their code, so a click swaps only the middle of the page. The old page stays on the screen
   until the new one is ready, then one fades into the other. Anything unusual falls back to an ordinary link. */
var ROUTES = {'/app/': 'app-home', '/app/mistakes.html': 'app-mistakes', '/app/review.html': 'app-review'};
var READY = {'app-home': '#lvpanel>*, #noaccess:not([hidden])', 'app-mistakes': '.mkrow, .mk .empty:not(.wait), .mk .msg', 'app-review': '#rvlist section, #rvlist .empty:not(.wait)'};
function draw(user){
  if(PAGE === 'app-home'){ if(user) home(user); else showSignIn(); } else if(PAGE === 'app-mistakes') mistakesPage(user); else reviewPage(user);
  settle();
}
/* The footer waits until the page above it is there, so nothing jumps. */
function settle(){ var n = 0, p = PAGE; (function look(){ if(p !== PAGE) return; if(document.querySelector(READY[p]) || ($('signin') && !$('signin').hidden) || n++ > 200) document.body.classList.add('drawn'); else setTimeout(look, 16); })(); }
function router(user){
  var pages = {}, at = location.pathname, going = 0, ys = {}, main = document.querySelector('main'), code = (document.querySelector('script[src*="/assets/app.js"]') || {}).src || '';
  function key(){ return location.pathname + location.search + location.hash; }
  function get(path){
    return pages[path] = pages[path] || fetch(path).then(function(r){ if(!r.ok) throw 0; return r.text(); }).then(function(t){
      var d = new DOMParser().parseFromString(t, 'text/html'), s = d.querySelector('script[src*="/assets/app.js"]');
      if(!s || new URL(s.getAttribute('src'), location.origin).href !== code) throw new Error('newer version'); /* the site was updated: load it properly */
      return {title: d.title, html: d.querySelector('main').innerHTML};
    }).catch(function(e){ delete pages[path]; throw e; });
  }
  function mark(path){ Array.prototype.forEach.call(document.querySelectorAll('.app-nav a'), function(a){ if(a.pathname === path) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); }); }
  function put(t, path, y){
    at = path; PAGE = ROUTES[path]; document.title = t.title; main.innerHTML = t.html; document.body.setAttribute('data-page', PAGE); document.body.classList.remove('drawn'); if(PAGE === 'app-review') document.body.removeAttribute('data-lv');
    showDemo(); draw(user); window.scrollTo(0, y || 0);
  }
  function ready(most){ return new Promise(function(ok){ var t0 = Date.now(); (function look(){ if(document.querySelector(READY[PAGE]) || Date.now() - t0 > most) ok(); else setTimeout(look, 10); })(); }); }
  function go(url, y, push){
    var me = ++going, path = url.pathname; mark(path); /* the menu answers at once */
    get(path).then(function(t){
      if(me !== going) return; if(push){ ys[key()] = window.scrollY; history.pushState({jpx: 1}, '', url.href); }
      function swap(){ put(t, path, y); return ready(700).then(function(){ if(y) window.scrollTo(0, y); }); }
      if(document.startViewTransition && !document.hidden) { var vt = document.startViewTransition(swap); [vt.ready, vt.finished, vt.updateCallbackDone].forEach(function(x){ x.catch(function(){}); }); } else swap();
    }).catch(function(){ location.href = url.href; if(!push) location.reload(); });
  }
  document.addEventListener('click', function(e){
    if(e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var a = e.target.closest && e.target.closest('a[href]'); if(!a || a.target || a.origin !== location.origin || !ROUTES[a.pathname]) return;
    if(a.pathname === at && a.hash) return; /* a link inside this page */
    e.preventDefault(); if(a.pathname === at && a.search === location.search){ window.scrollTo(0, 0); return; }
    go(new URL(a.href), 0, true);
  });
  window.addEventListener('popstate', function(){ if(location.pathname !== at){ if(ROUTES[location.pathname]) go(new URL(location.href), ys[key()] || 0, false); else location.reload(); } });
  /* have the other pages waiting, and a paper on its way as soon as a finger or the pointer is on its link */
  (window.requestIdleCallback || function(f){ setTimeout(f, 400); })(function(){ Object.keys(ROUTES).forEach(function(p){ if(p !== at && (p !== '/app/review.html' || LS.get('jpx-nav', {}).review)) get(p).catch(function(){}); }); if(PAGE !== 'app-mistakes') warmMistakes(); });
  /* the papers behind the part My Mistakes will open on, in one quiet request */
  function warmMistakes(){
    if(!LS.get('jpx-nav', {}).count) return;
    DB.allMistakes().then(function(all){
      var open = all.filter(function(m){ return !m.resolved; }), lv = '', kept = ''; if(!open.length) return; try{ lv = localStorage.getItem('jpx-level') || ''; }catch(e){}
      function most(rows, f){ var c = {}; rows.forEach(function(m){ var k = f(m); c[k] = (c[k] || 0) + 1; }); return Object.keys(c).sort(function(a, b){ return c[b] - c[a]; })[0]; }
      function lvOf(m){ return packOf(m.paper_id); } if(!open.some(function(m){ return lvOf(m) === lv; })) lv = most(open, lvOf);
      var mine = open.filter(function(m){ return lvOf(m) === lv; }); try{ kept = localStorage.getItem('jpx-mistakes-' + lv) || ''; }catch(e){}
      if(!mine.some(function(m){ return m.part === kept; })) kept = most(mine, function(m){ return m.part; });
      return DB.papers(Array.from(new Set(mine.filter(function(m){ return m.part === kept; }).map(function(m){ return m.paper_id; }))));
    }).catch(function(){});
  }
  function warm(e){ var a = e.target.closest && e.target.closest('a[href*="?id="]'); if(!a || a.dataset.warm || a.origin !== location.origin || /review=1/.test(a.search)) return; a.dataset.warm = '1'; var i = new URLSearchParams(a.search).get('id'); if(!i) return; DB.paper(i).catch(function(){}); if(kindOf(i) === 'uoe' && numOf(i) <= 10) DB.paper(readingOf(i)).catch(function(){}); }
  document.addEventListener('pointerover', warm, {passive: true}); document.addEventListener('touchstart', warm, {passive: true});
}

/* ---------- boot ---------- */
function boot(){
  if(FREE) return (function(){ document.body.setAttribute('data-lv', packOf(FREE)); var u = {email: '', id: 'free'}; if(PAGE === 'app-writing') writingPage(u); else if(PAGE === 'app-speaking') speakingPage(u); else if(PAGE === 'app-listening') listeningPage(u); else reader(u); })();
  /* each exam has its own colour: green for B2, blue for C1, purple for C2 */
  var lv0 = packOf(qs('id') || ''); if(PACKS[lv0]) document.body.setAttribute('data-lv', lv0);
  /* On the real site, no connection to the account means a script did not load: say so, never fall back to the demo. */
  if(!LOCAL && !LIVE){
    var mn = document.querySelector('main'), bx = el('div', 'sheet loadfail'), rb = el('button', 'btn main', 'Refresh the page'); rb.type = 'button';
    rb.addEventListener('click', function(){ location.reload(); });
    bx.style.cssText = 'max-width:520px;margin:40px auto;background:#fff;border-radius:6px;padding:28px;display:flex;flex-direction:column;gap:14px;align-items:flex-start;font-family:Inter,system-ui,sans-serif;color:#0B0D12';
    rb.style.cssText = 'min-height:44px;padding:10px 18px;border-radius:8px;border:1px solid #0B0D12;background:#0B0D12;color:#fff;font:600 .95rem/1.2 Inter,system-ui,sans-serif;cursor:pointer';
    bx.setAttribute('role', 'alert'); var fh = el('h1', null, 'This page did not load properly'); fh.style.cssText = 'font-size:1.4rem;margin:0'; bx.appendChild(fh);
    bx.appendChild(el('p', null, 'Part of the page could not be fetched, usually because of a weak connection. Nothing is lost. Refresh and it should open.'));
    bx.appendChild(rb); if(mn){ mn.textContent = ''; mn.appendChild(bx); }
    return;
  }
  navEarly(); showDemo();
  if(LIVE){ sb.auth.onAuthStateChange(function(ev){ if(ev === 'SIGNED_IN' && PAGE === 'app-home' && $('signin') && !$('signin').hidden) location.reload(); }); }
  DB.user().then(function(user){
    var acc = document.querySelector('[data-account]'); if(acc && user){ acc.textContent = 'My papers'; acc.href = '/app/'; }
    appNav(user);
    if(READY[PAGE]){ draw(user); if(user && ROUTES[location.pathname]) router(user); }
    else if(PAGE === 'app-paper') reader(user);
    else if(PAGE === 'app-writing') writingPage(user);
    else if(PAGE === 'app-speaking') speakingPage(user);
    else if(PAGE === 'app-reading') readingPage(user);
    else if(PAGE === 'app-listening') listeningPage(user);
  });
}
if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
