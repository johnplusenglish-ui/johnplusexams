/* A whole listening test as one MP3, for a classroom or to keep. It's put together in the browser from the same recordings the
   test plays, so nothing extra is stored and it can never differ from the test. Every recording is MP3 at 24 kHz, mono,
   64 kbps: each frame is 192 bytes and lasts 24 ms, so files can be joined frame by frame without changing the sound.
   One tone comes before a recording, two tones before its second hearing. */
(function(){
  var SIZE = 192, STEP = .024, TONE = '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AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA//OExAAAAANIAAAAAExBTUU0LjAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA//OExAAAAANIAAAAAExBTUU0LjAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';
  /* seconds to read before each part, from the official recordings; for Part 1 it is before every extract */
  var READ = {b2: [10, 45, 30, 60], c1: [15, 45, 70, 45], c2: [15, 45, 60, 45]};
  function bytes(b64){ var s = atob(b64), u = new Uint8Array(s.length); for(var i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }
  function head(u, i){ return u[i] === 0xFF && u[i + 1] === 0xF3 && (u[i + 2] & 0xFC) === 0x84 && (u[i + 3] & 0xC0) === 0xC0; }
  /* only the sound: no tags in front, and not the first frame, which says how long that one file is */
  function frames(u){
    var i = 0; if(u[0] === 0x49 && u[1] === 0x44 && u[2] === 0x33) i = 10 + (u[6] << 21 | u[7] << 14 | u[8] << 7 | u[9]);
    if(!head(u, i)) throw new Error('not the expected kind of MP3');
    var t = ''; for(var k = i; k < i + 60; k++) t += String.fromCharCode(u[k]); if(/Info|Xing/.test(t)) i += SIZE;
    var z = i; while(z + SIZE <= u.length && head(u, z)) z += SIZE;
    if(u.length - z > SIZE) throw new Error('an odd frame in the middle'); /* never leave some of it out without saying so */
    return u.subarray(i, z);
  }
  function quiet(sec){ var n = Math.round(sec / STEP), u = new Uint8Array(n * SIZE); for(var i = 0; i < n; i++){ u[i * SIZE] = 0xFF; u[i * SIZE + 1] = 0xF3; u[i * SIZE + 2] = 0x84; u[i * SIZE + 3] = 0xC0; } return u; }
  function title(t){ /* the name a player shows */
    var n = t.length + 1, b = new Uint8Array(21 + t.length), h = [0x49, 0x44, 0x33, 3, 0, 0, 0, 0, (n + 10) >> 7 & 127, (n + 10) & 127, 0x54, 0x49, 0x54, 0x32, 0, 0, n >> 8, n & 255, 0, 0, 0];
    b.set(h); for(var i = 0; i < t.length; i++) b[21 + i] = t.charCodeAt(i) & 255; return b;
  }
  /* The order of everything, so it can be checked: ['tone'|'quiet'|'sound', ...] */
  function plan(D, pack){
    var out = [['quiet', 2]];
    [1, 2, 3, 4].forEach(function(n){
      var l = D['part' + n].sound || [], long = n > 1; if(!l.length) throw new Error('no recording for Part ' + n);
      l.forEach(function(x){
        out.push(['quiet', READ[pack][n - 1]], ['tone'], ['quiet', 1], ['sound', x.src], ['quiet', long ? 10 : 5], ['tone'], ['tone'], ['quiet', 1], ['sound', x.src], ['quiet', 3]);
      });
    });
    return out;
  }
  /* link(src) gives the address of a recording; step(done, all) hears how far it has got */
  function make(D, pack, name, link, step){
    var P = plan(D, pack), srcs = P.filter(function(x){ return x[0] === 'sound'; }).map(function(x){ return x[1]; }).filter(function(s, i, a){ return a.indexOf(s) === i; }), got = {}, n = 0, tone = bytes(TONE);
    return Promise.all(srcs.map(function(s){
      return Promise.resolve(link(s)).then(function(u){ return fetch(u); }).then(function(r){ if(!r.ok) throw new Error('recording missing'); return r.arrayBuffer(); }).then(function(b){ got[s] = frames(new Uint8Array(b)); n++; if(step) step(n, srcs.length); });
    })).then(function(){
      return new Blob([title(name)].concat(P.map(function(x){ return x[0] === 'tone' ? tone : x[0] === 'quiet' ? quiet(x[1]) : got[x[1]]; })), {type: 'audio/mpeg'});
    });
  }
  function save(blob, file){ var a = document.createElement('a'), u = URL.createObjectURL(blob); a.href = u; a.download = file; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function(){ URL.revokeObjectURL(u); }, 120000); }
  /* One button: press, wait a few seconds, get the file. paper() gives the test's data. */
  function wire(b, o){
    var word = b.textContent, busy = false;
    b.addEventListener('click', function(){
      if(busy) return; busy = true; b.setAttribute('aria-busy', 'true'); b.textContent = 'Preparing';
      Promise.resolve().then(o.paper).then(function(D){ return make(D, o.pack, o.name, o.link); }).then(function(x){ save(x, o.name + '.mp3'); b.textContent = 'Downloaded'; }, function(e){ if(window.console) console.error(e); b.textContent = 'Didn\u2019t work. Try again'; })
        .then(function(){ busy = false; b.removeAttribute('aria-busy'); setTimeout(function(){ if(!busy) b.textContent = word; }, 6000); });
    });
  }
  window.Recording = {plan: plan, make: make, wire: wire};
  /* the free tests page */
  Array.prototype.forEach.call(document.querySelectorAll('[data-recording]'), function(b){
    var p = b.getAttribute('data-recording');
    wire(b, {pack: p, name: p.toUpperCase() + ' Listening free test', paper: function(){ return fetch('/free/data/' + p + '-l00.json').then(function(r){ if(!r.ok) throw new Error('missing'); return r.json(); }); }, link: function(s){ return '/free/sound/' + s; }});
  });
})();
