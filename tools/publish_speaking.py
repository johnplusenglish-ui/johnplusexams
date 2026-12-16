#!/usr/bin/env python3
"""Turn a batch of SPEAKING test JSON files into what the site needs, WITHOUT putting them in this public repo.
The format is in SPEAKING-FORMAT.md at the repo root. The test itself is the level skill's own JSON
(run that skill's validate_speaking.py as well); this checks what the site adds: models, bank and photos.

    python3 tools/publish_speaking.py --pack c1 --batch "<folder with sp-c1-s1-01.json ...>" --check
    python3 tools/publish_speaking.py --pack c1 --batch "<folder>" --private ~/Documents/johnplusexams-private [--sort-start 11]

Every test is validated first. Any error stops the run and nothing is written.
Writes to --private:
  seed-<pack>-speaking.sql        paste into the Supabase SQL editor
  pdfs/<pack>/...                 the two PDFs for each test
  pdfs/<pack>/photos/<id>/...     the photos, resized, ready to upload to the private "pdfs" bucket
"""
import argparse, copy, glob, json, os, shutil, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from publish_papers import BANNED, EMOJI, q, strings
from publish_writing import count_words, filled, str_list

LEVELS = {"b2": "B2", "c1": "C1", "c2": "C2"}
LETTERS = "ABCDEFGHIJ"
EXT = (".jpg", ".jpeg", ".png")
MIN_W, OUT_W = 1200, 1600


def slots(d, pack):
    """(slot id, the photo's dict) for every photo in the test, named as the skills name them."""
    out = []
    if pack == "c2":
        for i, ph in enumerate((d.get("part2") or {}).get("pictures") or []):
            out.append(("pic-" + LETTERS[i], ph))
    else:
        for ti, t in enumerate((d.get("part2") or {}).get("tasks") or []):
            for pi, ph in enumerate(t.get("photos") or []):
                out.append(("2%s-%d" % ("abc"[ti], pi + 1), ph))
    return out


def find_photo(folder, slot):
    for e in EXT:
        p = os.path.join(folder, slot + e)
        if os.path.exists(p):
            return p
    return None


def qtexts(lst):
    return [(x.get("q") if isinstance(x, dict) else x) for x in (lst or [])]


def validate(d, pack, name):
    E = []
    err = lambda m: E.append("%s: %s" % (name, m))
    for s in strings(d):
        for bad, what in BANNED:
            if bad in s:
                err("contains an %s: %r" % (what, s[:60]))
        if EMOJI.search(s):
            err("contains an emoji: %r" % s[:60])
    if d.get("level") != LEVELS[pack]:
        err("level must be %s" % LEVELS[pack])
    if not filled(d.get("title")):
        err("has no title")
    parts = ["part1", "part2", "part3"] + ([] if pack == "c2" else ["part4"])
    for p in parts:
        if not isinstance(d.get(p), dict):
            err("%s is missing" % p)
    if E:
        return E
    want = {"b2": 2, "c1": 3}.get(pack)
    if pack == "c2":
        if len(d["part2"].get("pictures") or []) < 4:
            err("part2 needs its picture sheet (at least 4 pictures)")
        if len(d["part3"].get("cards") or []) < 2:
            err("part3 needs at least 2 cards")
    else:
        tasks = d["part2"].get("tasks") or []
        if len(tasks) < 2:
            err("part2 needs at least 2 tasks")
        for i, t in enumerate(tasks, 1):
            if len(t.get("photos") or []) != want:
                err("part2 task %d needs exactly %d photos" % (i, want))
    for sid, ph in slots(d, pack):
        if not filled(ph.get("shows")):
            err("photo %s has no shows line (the site uses it as the description for screen readers)" % sid)

    M, B = d.get("models"), d.get("bank")
    if not isinstance(M, dict) or not isinstance(B, dict):
        return E + ["%s: needs models and bank (SPEAKING-FORMAT.md, section 3)" % name]

    def qa(key, source, label):
        got = M.get(key)
        if not isinstance(got, list) or len(got) < 3:
            return err("models.%s needs at least 3 answers" % key)
        for i, m in enumerate(got, 1):
            if not isinstance(m, dict) or not filled(m.get("q")) or not filled(m.get("answer")):
                err("models.%s %d needs a q and an answer" % (key, i))
            elif m["q"] not in source:
                err("models.%s %d: %r is not one of the %s questions, word for word" % (key, i, m["q"][:50], label))

    def turns(x, tag, least):
        if not isinstance(x, list) or len(x) < least or not all(isinstance(t, dict) and t.get("who") in ("A", "B") and filled(t.get("says")) for t in x):
            return err("%s needs at least %d turns, each with who (A or B) and says" % (tag, least))
        if any(x[i]["who"] == x[i + 1]["who"] for i in range(len(x) - 1)):
            err("%s: the speakers must take turns" % tag)

    def why(x, tag):
        if not str_list(x) or not 2 <= len(x) <= 4:
            err("%s needs 2 to 4 why points" % tag)

    def long_turn(m, tag, lo, hi):
        if not isinstance(m, dict) or not filled(m.get("long")):
            return err("%s has no long turn" % tag)
        w = count_words(m["long"])
        if not lo <= w <= hi:
            err("%s long turn is %d words; it should be %d to %d" % (tag, w, lo, hi))
        why(m.get("why"), tag)

    if pack == "c2":
        p1 = qtexts(d["part1"].get("questions"))
    elif pack == "b2":
        p1 = [x for s in d["part1"].get("sets") or [] for x in qtexts(s.get("questions"))]
    else:
        p1 = qtexts(d["part1"].get("questions"))
    qa("part1", p1, "Part 1")

    if pack == "c2":
        m2 = M.get("part2") if isinstance(M.get("part2"), dict) else {}
        turns(m2.get("first"), "models.part2.first", 4)
        turns(m2.get("talk"), "models.part2.talk", 8)
        why(m2.get("why"), "models.part2")
        m3, cards = M.get("part3"), d["part3"].get("cards") or []
        if not isinstance(m3, list) or len(m3) != len(cards):
            err("models.part3 needs one long turn for each of the %d cards" % len(cards))
        else:
            for i, m in enumerate(m3, 1):
                long_turn(m, "models.part3 card %d" % i, 250, 420)
        qa("discussion", qtexts(d["part3"].get("discussion")), "Part 3 discussion")
    else:
        m2, tasks = M.get("part2"), d["part2"].get("tasks") or []
        if not isinstance(m2, list) or len(m2) != len(tasks):
            err("models.part2 needs one model for each of the %d tasks" % len(tasks))
        else:
            for i, m in enumerate(m2, 1):
                long_turn(m, "models.part2 task %d" % i, 110, 200)
                if isinstance(m, dict):
                    if not filled(m.get("follow")):
                        err("models.part2 task %d has no follow answer" % i)
                    elif not 30 <= count_words(m["follow"]) <= 90:
                        err("models.part2 task %d follow answer is %d words; it should be 30 to 90" % (i, count_words(m["follow"])))
        m3 = M.get("part3") if isinstance(M.get("part3"), dict) else {}
        turns(m3.get("talk"), "models.part3.talk", 8)
        turns(m3.get("decide"), "models.part3.decide", 4)
        why(m3.get("why"), "models.part3")
        qa("part4", qtexts(d["part4"].get("questions")), "Part 4")
    for p in parts:
        if not str_list(B.get(p), at_least=5):
            err("bank.%s needs at least 5 phrases" % p)
    return E


def check_photos(base, d, pack, name):
    E, folder = [], base + "-photos"
    try:
        from PIL import Image
    except ImportError:
        Image = None
    for sid, _ in slots(d, pack):
        p = find_photo(folder, sid)
        if not p:
            E.append("%s: no photo for %s in %s/" % (name, sid, os.path.basename(folder)))
        elif Image:
            w, h = Image.open(p).size
            if w < MIN_W:
                E.append("%s: photo %s is %d pixels wide; it needs at least %d" % (name, sid, w, MIN_W))
            if not 1.2 <= w / float(h) <= 1.85:
                E.append("%s: photo %s is %dx%d; it must be landscape, close to 3:2" % (name, sid, w, h))
    return E


def save_photo(src, dst):
    """Resize to OUT_W wide and re-save as JPEG without metadata (needs Pillow; otherwise copies the file)."""
    try:
        from PIL import Image
    except ImportError:
        shutil.copy(src, dst)
        return
    im = Image.open(src).convert("RGB")
    if im.width > OUT_W:
        im = im.resize((OUT_W, round(im.height * OUT_W / im.width)), Image.LANCZOS)
    im.save(dst, "JPEG", quality=84, optimize=True)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--pack", required=True, choices=sorted(LEVELS))
    ap.add_argument("--batch", required=True)
    ap.add_argument("--private")
    ap.add_argument("--sort-start", type=int, default=1)
    ap.add_argument("--check", action="store_true", help="validate the batch and stop")
    ap.add_argument("--no-pdfs", action="store_true", help="allow tests without their two PDFs")
    ap.add_argument("--no-photos", action="store_true", help="allow tests without photos (test runs only)")
    a = ap.parse_args()
    batch = os.path.expanduser(a.batch)
    files = sorted(glob.glob(os.path.join(batch, "sp-%s-s*-[0-9][0-9].json" % a.pack)))
    assert files, "no sp-%s-s<batch>-<NN>.json files in %s" % (a.pack, batch)

    errors, tests = [], []
    for f in files:
        name = os.path.basename(f)
        try:
            d = json.load(open(f, encoding="utf-8"))
        except ValueError as e:
            errors.append("%s: not valid JSON (%s)" % (name, e))
            continue
        errors += validate(d, a.pack, name)
        base = os.path.splitext(f)[0]
        if not a.no_photos:
            errors += check_photos(base, d, a.pack, name)
        for kind in ("student", "teacher"):
            if not a.no_pdfs and not os.path.exists(base + "-%s.pdf" % kind):
                errors.append("%s: missing %s" % (name, os.path.basename(base) + "-%s.pdf" % kind))
        tests.append((f, d))
    if errors:
        print("\n".join(errors))
        sys.exit("%d problem(s) in %d file(s). Nothing was written." % (len(errors), len(files)))
    if a.check:
        print("%d %s speaking tests pass. Nothing was written (--check)." % (len(files), a.pack.upper()))
        return
    assert a.private, "--private is required unless --check"

    priv = os.path.expanduser(a.private)
    sql = ["-- Generated by tools/publish_speaking.py. Contains paid content: never commit.", "begin;"]
    for n, (f, src) in enumerate(tests, a.sort_start):
        d = copy.deepcopy(src)
        pid = "%s-s%02d" % (a.pack, n)
        base = os.path.splitext(f)[0]
        os.makedirs(os.path.join(priv, "pdfs", a.pack, "photos", pid), exist_ok=True)
        for sid, ph in slots(d, a.pack):
            ph.pop("prompt", None)
            ph.pop("says", None)
            ph["slot"] = sid
            p = find_photo(base + "-photos", sid)
            if p:
                rel = "%s/photos/%s/%s.jpg" % (a.pack, pid, sid)
                save_photo(p, os.path.join(priv, "pdfs", rel))
                ph["src"] = rel
        pdfs = {}
        for kind in ("student", "teacher"):
            s = base + "-%s.pdf" % kind
            if os.path.exists(s):
                rel = "%s/%s-%s.pdf" % (a.pack, pid, kind)
                shutil.copy(s, os.path.join(priv, "pdfs", rel))
                pdfs[kind] = rel
        d.pop("written", None)
        d.update(id=pid, pack=a.pack, kind="speaking", name="Speaking test %d" % n)
        title = d["title"].split(":", 1)[-1].strip()
        if a.pack == "c2":
            topics = " · ".join(x for x in [d["part2"].get("title", "").split(":", 1)[-1].strip(), d["part3"].get("topic", "")] if x)
        else:
            topics = " · ".join([t.get("title", "") for t in d["part2"]["tasks"][:2]] + [d["part3"].get("title", "")])
        nul = lambda v: q(v) if v else "null"
        sql.append("insert into paper_index (id, pack, kind, live, title, topics, sort, pdf_student, pdf_teacher) values (%s, %s, 'speaking', false, %s, %s, %d, %s, %s)\n"
                   "  on conflict (id) do update set kind = excluded.kind, title = excluded.title, topics = excluded.topics, sort = excluded.sort, pdf_student = excluded.pdf_student, pdf_teacher = excluded.pdf_teacher;"
                   % (q(pid), q(a.pack), q(title), q(topics), n, nul(pdfs.get("student")), nul(pdfs.get("teacher"))))
        sql.append("insert into papers (id, pack, data) values (%s, %s, %s::jsonb)\n  on conflict (id) do update set data = excluded.data;"
                   % (q(pid), q(a.pack), q(json.dumps(d, ensure_ascii=False))))
    sql.append("commit;")
    out = os.path.join(priv, "seed-%s-speaking.sql" % a.pack)
    if a.sort_start > 1:
        out = os.path.join(priv, "seed-%s-speaking-from-%02d.sql" % (a.pack, a.sort_start))
    open(out, "w", encoding="utf-8").write("\n".join(sql) + "\n")
    print("%d speaking tests (%s-s%02d to %s-s%02d) -> %s and %s/pdfs/%s/" % (len(tests), a.pack, a.sort_start, a.pack, a.sort_start + len(tests) - 1, out, priv, a.pack))


if __name__ == "__main__":
    main()
