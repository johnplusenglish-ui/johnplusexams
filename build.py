#!/usr/bin/env python3
"""Build johnplusexams.com: shared header and footer around each page in pages/.

    python3 build.py

Each file in pages/ starts with a front-matter block:
    title: Page title
    description: One line for search results
    path: c1-use-of-english/index.html
    nav: c1            (optional, marks the active nav link)
    app: true          (optional, loads Supabase and app.js)
---
<html body content>
"""
import os, re, glob, hashlib, json, sys

ROOT = os.path.dirname(os.path.abspath(__file__))
SITE = "https://johnplusexams.com"
sys.path.insert(0, os.path.join(ROOT, "src")); sys.dont_write_bytecode = True
from levels import LEVELS, SHARED_DESC
FONTS = open(os.path.join(ROOT, "assets/fonts/fonts.css")).read()
SUPABASE_JS = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.58.0/dist/umd/supabase.min.js"

HEAD = """<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>{title}</title>
<meta name="description" content="{description}">
<link rel="canonical" href="{url}">
<meta property="og:title" content="{title}">
<meta property="og:description" content="{description}">
<meta property="og:url" content="{url}">
<meta property="og:type" content="website">
<meta property="og:image" content="{site}/assets/img/og.jpg">
<meta name="theme-color" content="#FFFFFF">
<link rel="icon" href="/favicon.svg?v=2" type="image/svg+xml">
{warm}<link rel="preload" href="/assets/fonts/outfit-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/assets/fonts/inter-latin.woff2" as="font" type="font/woff2" crossorigin>
<style>{fonts}</style>
<link rel="stylesheet" href="/assets/site.css">
{extra_head}</head>
<body{body_attr}>
<a class="sr" href="#main">Skip to the content</a>
<header class="top"><div class="wrap">
  <a class="logo" href="/" aria-label="johnplusexams home"><svg class="logo-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 2 8l10 5 10-5-10-5z"></path><path d="M6 10.5v4.5c0 1.5 3 3 6 3s6-1.5 6-3v-4.5"></path><path d="M22 8v6"></path></svg><span class="logo-text">john<span>plus</span>exams</span></a>
{nav}
</div></header>
<main id="main" class="wrap">
"""

# Visitors see the shop; signed-in pages (app: true) see the app's own links instead.
NAV_PUBLIC = """<nav class="nav" aria-label="Main">
    <span class="links"><a href="/#levels"{c1}>Exams</a>
    <a href="/guides/"{guides}>Free guides</a>
    <a href="/free/"{free}>Free test</a>
    <a href="/pricing/"{pricing}>Pricing</a></span>
    <a class="btn small" href="/app/" data-account>Sign in</a>
  </nav>"""
NAV_APP = """<nav class="nav app-nav" aria-label="Main">
    <a href="/app/"{home}><span class="hide-xs">My </span>papers</a>
    <a href="/app/mistakes.html"{mistakes}><span class="hide-xs">My </span>Mistakes<span class="ncount" data-mcount></span></a>
    <a href="/app/review.html"{review} data-reviewer hidden>Review</a>
    <button class="btn small" type="button" data-signout hidden>Sign out</button>
  </nav>"""

FOOT = """</main>
<footer class="site-foot"><div class="wrap">
  <div><a class="logo" href="/"><svg class="logo-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 2 8l10 5 10-5-10-5z"></path><path d="M6 10.5v4.5c0 1.5 3 3 6 3s6-1.5 6-3v-4.5"></path><path d="M22 8v6"></path></svg><span class="logo-text">john<span>plus</span>exams</span></a><p class="small">Exam practice by John from <a href="https://johnplusenglish.com">johnplusenglish</a>.</p></div>
  <nav aria-label="Footer">
    <a href="/b2-first/">B2 First</a>
    <a href="/c1-use-of-english/">C1 Advanced</a>
    <a href="/c2-proficiency/">C2 Proficiency</a>
    <a href="/guides/">Free guides</a>
    <a href="/free/">Free tests</a>
    <a href="/pricing/">Pricing</a>
    <a href="/app/">My account</a>
    <a href="/terms/">Terms</a>
    <a href="/refunds/">Refunds</a>
    <a href="/privacy/">Privacy</a>
    <a href="https://www.instagram.com/johnplusenglish/" rel="noopener">Instagram</a>
  </nav>
  <p class="disclaimer">johnplusexams is an independent practice resource and is not affiliated with or endorsed by Cambridge University Press &amp; Assessment. B2 First, C1 Advanced and C2 Proficiency are names of Cambridge English Qualifications, used here only to say which exam the material prepares for.</p>
</div></footer>
<script type="speculationrules">{{"prefetch":[{{"where":{{"href_matches":"/*"}},"eagerness":"moderate"}}],"prerender":[{{"where":{{"and":[{{"href_matches":"/app/*.html?id=*"}},{{"not":{{"href_matches":"/app/*review=1*"}}}}]}},"eagerness":"moderate"}}]}}</script>
{scripts}</body>
</html>
"""


# Signed-in pages open the connection to the database while the page is still loading.
CONNECT = '<link rel="preconnect" href="%s" crossorigin>\n<link rel="preconnect" href="https://cdn.jsdelivr.net">\n' % re.search(r'supabaseUrl: "([^"]+)"', open(os.path.join(ROOT, "assets/config.js"), encoding="utf-8").read()).group(1)


# Runs before anything is drawn on a page that opens a paper, so the exam's top bar is there at once (see html.pre in exam.css).
PRE = """<script>if(!/review=1/.test(location.search)){var h=document.documentElement;h.className='pre';h.setAttribute('data-lv',(/(?:id=|\\/free\\/)(\\w\\d)/.exec(location.href)||[])[1]||'')}</script>"""


def guide_row():
    """The three guides side by side, on the home page and on /guides/."""
    return '<div class="gd3">\n' + "\n".join(
        '  <div data-lv="{lv}"><a class="gcov" href="/guides/{guide}" target="_blank" rel="noopener" tabindex="-1" aria-hidden="true"><img src="/assets/img/guide-{lv}-1.webp" alt="" width="700" height="990" loading="lazy"></a>'
        '<div><h3>{name}</h3><p>{pages} pages, PDF</p><a class="btn main" href="/guides/{guide}" target="_blank" rel="noopener" aria-label="Open the {name} guide">Open the guide</a></div></div>'.format(lv=lv, **d) for lv, d in LEVELS.items()) + "\n</div>"


def level_pages():
    """The B2, C1 and C2 pages: src/level_template.html filled in from src/levels.py."""
    t = open(os.path.join(ROOT, "src/level_template.html"), encoding="utf-8").read()
    for lv, d in LEVELS.items():
        q = d["q"]
        v = dict(d, lv=lv, LV=lv.upper(), desc=SHARED_DESC.format(name=d["name"]), **{"q" + k: q[k] for k in ("n", "before", "after", "fill", "why", "answer")})
        v["qoptions"] = "\n".join('      <label class="opt %s"><input type="radio" name="t"><b>%s</b>%s</label>' % ("yes" if a == q["answer"] else "no", a, o) for a, o in zip("ABCD", q["options"]))
        assert q["options"]["ABCD".index(q["answer"])] == q["fill"] and os.path.exists(os.path.join(ROOT, "guides", d["guide"]))
        v["others"] = " or ".join('<a href="/%s">%s</a>' % (o["path"].replace("index.html", ""), o["name"]) for k, o in LEVELS.items() if k != lv)
        yield "level " + lv, re.sub(r"\{\{(\w+)\}\}", lambda m: str(v[m.group(1)]), t)


def build():
    out = []
    for f, raw in [(f, open(f, encoding="utf-8").read()) for f in sorted(glob.glob(os.path.join(ROOT, "pages", "*.html")))] + list(level_pages()):
        meta_s, body = raw.replace("{{guides}}", guide_row()).split("\n---\n", 1)
        meta = dict(l.split(":", 1) for l in meta_s.strip().splitlines() if ":" in l)
        meta = {k.strip(): v.strip() for k, v in meta.items()}
        path = meta["path"]
        url = SITE + "/" + re.sub(r"index\.html$", "", path)
        app = meta.get("app") == "true"
        scripts = ""
        if app:
            scripts = '<script src="%s"></script>\n<script src="/assets/config.js"></script>\n<script src="/assets/app.js"></script>\n' % SUPABASE_JS
        else:
            # config.js first and versioned, so new prices never pair with old checkout links
            scripts = '<script src="/assets/config.js" defer></script>\n<script src="/assets/nav.js" defer></script>\n'
        nav = meta.get("nav", "")
        pg = meta.get("page", "")
        cur = ' aria-current="page"'
        if app:
            navhtml = NAV_APP.format(home=cur if pg in ("app-home", "app-writing", "app-speaking", "app-listening", "app-reading") else "", mistakes=cur if pg == "app-mistakes" else "", review=cur if pg == "app-review" else "")
        else:
            navhtml = NAV_PUBLIC.format(guides=cur if nav == "guides" else "", free=cur if nav == "free" else "", c1=cur if nav == "c1" else "", pricing=cur if nav == "pricing" else "")
        html = HEAD.format(nav=navhtml, title=meta["title"], description=meta["description"].replace('"', "&quot;"), url=url, site=SITE,
                           fonts=FONTS, warm=CONNECT if app else "", extra_head=meta.get("head", "") + (PRE if pg in ("app-writing", "app-speaking", "app-listening") else ""), body_attr=' data-page="%s"' % meta.get("page", nav or "page") + (' data-lv="%s"' % meta["lv"] if "lv" in meta else ""))
        html += body.strip() + "\n" + FOOT.format(scripts=scripts)
        for bad in ("—", "–"):
            assert bad not in html, "dash in %s" % f
        dest = os.path.join(ROOT, path)
        os.makedirs(os.path.dirname(dest), exist_ok=True)
        open(dest, "w", encoding="utf-8").write(html)
        out.append(path)
    # sitemap of public pages
    pub = [p for p in out if not p.startswith("app/")]
    sm = ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
    for p in pub:
        sm.append("  <url><loc>%s/%s</loc></url>" % (SITE, re.sub(r"index\.html$", "", p)))
    sm.append("</urlset>")
    open(os.path.join(ROOT, "sitemap.xml"), "w").write("\n".join(sm) + "\n")
    print("built", len(out), "pages:", ", ".join(out))


def build_reader():
    """app/paper.html: the exam page from src/paper_template.html, with its code split out into
    assets/paper-engine.js so the paper data can arrive after sign-in instead of being baked in."""
    t = open(os.path.join(ROOT, "src/paper_template.html"), encoding="utf-8").read()
    i, j = t.index("<script>"), t.rindex("</script>")
    engine = t[i + len("<script>"):j]
    engine = engine.replace("var DATA = __DATA__;", "var DATA = window.__PAPER__;")
    engine = engine.replace("var PHOTO = '__PHOTO__'", "var PHOTO = '/assets/img/john.jpg'")
    hook = "    var ps = document.getElementById('ps-' + pk); if(ps) ps.textContent = 'You scored ' + sub + ' out of ' + pm + '.';\n    return [sub, pm];"
    assert hook in engine, "checkPart hook point moved"
    engine = engine.replace(hook, hook.replace("    return [sub, pm];",
        "    try{ window.dispatchEvent(new CustomEvent('uoe:part-checked', {detail:{pk:pk, test:cur(), sub:sub, max:pm, marks:marks}})); }catch(e){}\n    return [sub, pm];"))
    open(os.path.join(ROOT, "assets/paper-engine.js"), "w", encoding="utf-8").write("/* Built from src/paper_template.html by build.py. Do not edit by hand. */\n" + engine)
    # app.js loads the engine after sign-in; stamp its URL with a version so browsers fetch a new engine at once
    ver = hashlib.md5(engine.encode("utf-8")).hexdigest()[:8]
    ap = os.path.join(ROOT, "assets/app.js")
    js = open(ap, encoding="utf-8").read()
    js2 = re.sub(r"/assets/paper-engine\.js(\?v=\w+)?'", "/assets/paper-engine.js?v=%s'" % ver, js)
    assert "paper-engine.js?v=" in js2, "engine URL not found in app.js"
    rec = hashlib.md5(open(os.path.join(ROOT, "assets/recording.js"), "rb").read()).hexdigest()[:8]
    js2 = re.sub(r"/assets/recording\.js(\?v=\w+)?'", "/assets/recording.js?v=%s'" % rec, js2)
    assert "recording.js?v=" in js2, "recording URL not found in app.js"
    if js2 != js:
        open(ap, "w", encoding="utf-8").write(js2)
    page = t[:i] + ('<script src="%s"></script>\n<script src="/assets/config.js"></script>\n<script src="/assets/app.js"></script>\n' % SUPABASE_JS) + t[j + len("</script>"):]
    page = page.replace("__TITLE__", "Your paper · johnplusexams")
    gate = ('<main>\n  <div class="jpx-bar"><a href="/app/">&larr; My papers</a><a href="/app/mistakes.html">My Mistakes</a></div>\n'
            '  <div id="gate" class="jpx-gate" role="status">Opening your paper...</div>\n  <div id="paper"></div>')
    assert "<main>\n  <div id=\"paper\"></div>" in page
    page = page.replace("<main>\n  <div id=\"paper\"></div>", gate)
    page = page.replace("</style>", ".jpx-bar{display:flex;justify-content:space-between;gap:12px;margin:0 0 14px;font-size:.95rem}.jpx-bar a{color:var(--ink);text-decoration:none;font-weight:600}.jpx-bar a:hover{color:var(--sky)}"
                        ".jpx-gate{background:#fff;border-radius:6px;padding:28px;text-align:center;color:var(--soft)}.jpx-gate:empty{display:none}.jpx-gate a{color:var(--sky)}\n</style>", 1)
    page = page.replace('<meta name="viewport"', '<link rel="icon" href="/favicon.svg?v=2" type="image/svg+xml">\n<meta name="robots" content="noindex">\n<meta name="viewport"', 1)
    page = page.replace("</head>", CONNECT + '<link rel="preload" href="/assets/paper-engine.js?v=%s" as="script">\n' % ver + '<style>%s</style>\n<link rel="stylesheet" href="/assets/exam.css">\n%s\n<script src="/assets/exam.js"></script>\n</head>' % (FONTS, PRE), 1)
    for bad in ("—", "–"):
        assert bad not in page + engine
    open(os.path.join(ROOT, "app/paper.html"), "w", encoding="utf-8").write(page)
    print("built app/paper.html and assets/paper-engine.js")


def build_free():
    """free/<pack>/: the free tests, on the same screens as the paid papers. The papers are public files in free/data, written by
    tools/publish_free.py. The pages set JPX_FREE, so app.js asks for no sign-in and saves only in this browser."""
    paper = open(os.path.join(ROOT, "app/paper.html"), encoding="utf-8").read()
    for pack, level in (("b2", "B2 First"), ("c1", "C1 Advanced"), ("c2", "C2 Proficiency")):
        for kind, name, pid in (("use-of-english", "Reading and Use of English", "00"), ("writing", "Writing", "w00"), ("listening", "Listening", "l00"), ("speaking", "Speaking", "s00")):
            page = paper if kind == "use-of-english" else open(os.path.join(ROOT, "app/%s.html" % kind), encoding="utf-8").read()
            page = page.replace(CONNECT, "").replace('<script src="%s"></script>\n' % SUPABASE_JS, "<script>window.JPX_FREE = '%s-%s';</script>\n" % (pack, pid))
            assert "JPX_FREE" in page and "supabase-js" not in page
            page = re.sub(r"<title>.*?</title>", "<title>Free %s %s test · johnplusexams</title>" % (level, name), page)
            page = page.replace("/app/%s.html" % kind, "/free/%s/%s.html" % (pack, kind)).replace('href="/app/">&larr; My papers', 'href="/free/">&larr; Free test')
            dest = os.path.join(ROOT, "free", pack, kind + ".html"); os.makedirs(os.path.dirname(dest), exist_ok=True)
            open(dest, "w", encoding="utf-8").write(page)
    # the first free paper lived here; old links go to the new free test
    open(os.path.join(ROOT, "sample/c1-use-of-english.html"), "w", encoding="utf-8").write(
        '<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex"><title>Free C1 test · johnplusexams</title>'
        '<link rel="canonical" href="%s/free/"><meta http-equiv="refresh" content="0;url=/free/#c1"></head><body><p><a href="/free/#c1">Go to the free C1 test</a></p></body></html>\n' % SITE)
    print("built 12 free pages")


def stamp():
    """Stamp site.css and app.js with a version in every built page, so a change reaches visitors at once
    and a page never pairs new code with old styles."""
    ver = {}
    for a in ("site.css", "app.js", "exam.css", "exam.js", "config.js", "nav.js", "recording.js"):
        ver[a] = hashlib.md5(open(os.path.join(ROOT, "assets", a), "rb").read()).hexdigest()[:8]
    pages = glob.glob(os.path.join(ROOT, "*.html")) + glob.glob(os.path.join(ROOT, "*", "*.html")) + glob.glob(os.path.join(ROOT, "*", "*", "*.html"))
    n = 0
    for f in pages:
        if "/private-demo/" in f or "/src/" in f or "/pages/" in f:
            continue
        h = open(f, encoding="utf-8").read()
        h2 = h
        for a, v in ver.items():
            h2 = re.sub(r'"/assets/%s(\?v=\w+)?"' % re.escape(a), '"/assets/%s?v=%s"' % (a, v), h2)
        if h2 != h:
            open(f, "w", encoding="utf-8").write(h2)
            n += 1
    print("stamped site.css v=%s and app.js v=%s in %d pages" % (ver["site.css"], ver["app.js"], n))


if __name__ == "__main__":
    build()
    build_reader()
    build_free()
    stamp()
