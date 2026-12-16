#!/usr/bin/env python3
"""Turn a batch of WRITING paper JSON files into what the site needs, WITHOUT putting them in this public repo.
The format is in WRITING-FORMAT.md at the repo root.

    python3 tools/publish_writing.py --pack c1 --batch "<folder with wr-c1-w1-01.json ...>" --check
    python3 tools/publish_writing.py --pack c1 --batch "<folder>" --private ~/Documents/johnplusexams-private [--sort-start 11]

Every paper is validated first. Any error stops the run and nothing is written.
Writes to --private:
  seed-<pack>-writing.sql   paste into the Supabase SQL editor: fills paper_index (kind 'writing') and papers
  pdfs/<pack>/...           the student and teacher PDFs, ready to upload to the private "pdfs" bucket
"""
import argparse, glob, json, os, re, shutil, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from publish_papers import BANNED, EMOJI, q, strings

LEVELS = {
    "b2": {"level": "B2", "minutes": 80, "words": {1: (140, 190), 2: (140, 190)},
           "types": ["article", "email", "letter", "report", "review"]},
    "c1": {"level": "C1", "minutes": 90, "words": {1: (220, 260), 2: (220, 260)},
           "types": ["email", "letter", "proposal", "report", "review"]},
    "c2": {"level": "C2", "minutes": 90, "words": {1: (240, 280), 2: (280, 320)},
           "types": ["article", "letter", "report", "review"]},
}
CRITERIA = ["content", "communicative", "organisation", "language"]


def count_words(text):
    """Words as the site counts them: runs between spaces that contain a letter or a digit. Headings count, the '# ' marker does not."""
    return sum(1 for w in text.split() if re.search(r"[^\W_]", w))


def filled(x):
    return isinstance(x, str) and bool(x.strip())


def str_list(x, n=None, at_least=None):
    if not isinstance(x, list) or not all(filled(s) for s in x):
        return False
    if n is not None and len(x) != n:
        return False
    return at_least is None or len(x) >= at_least


def validate(d, pack, name):
    """Return a list of errors for one writing paper file (empty when it is fine)."""
    E = []
    err = lambda m: E.append("%s: %s" % (name, m))
    L = LEVELS[pack]
    for s in strings(d):
        for bad, what in BANNED:
            if bad in s:
                err("contains an %s: %r" % (what, s[:60]))
        if EMOJI.search(s):
            err("contains an emoji: %r" % s[:60])
    if not filled(d.get("title")):
        err("has no title")
    tasks = d.get("tasks")
    if not isinstance(tasks, list) or [t.get("q") for t in tasks if isinstance(t, dict)] != [1, 2, 3, 4] or len(tasks) != 4:
        return E + ["%s: needs four tasks with q 1, 2, 3 and 4 in order" % name]
    seen = []
    for t in tasks:
        n = t["q"]
        tag = "q%d" % n
        part = 1 if n == 1 else 2
        if t.get("part") != part:
            err("%s must be part %d" % (tag, part))
        ty = t.get("type")
        if part == 1:
            if ty != "essay":
                err("q1 type must be essay")
        else:
            if ty not in L["types"]:
                err("%s type %r is not a %s Part 2 type (%s)" % (tag, ty, pack.upper(), ", ".join(L["types"])))
            fam = "letter" if ty == "email" else ty
            if fam in seen:
                err("%s repeats a Part 2 type (%s); the three must differ, and email and letter count as one" % (tag, ty))
            seen.append(fam)
        if not filled(t.get("rubric")):
            err("%s has no rubric" % tag)

        inp = t.get("input")
        if not isinstance(inp, dict):
            err("%s has no input" % tag)
            inp = {}
        if not filled(inp.get("context")):
            err("%s input has no context" % tag)
        if part == 1 and pack in ("b2", "c1"):
            if not filled(inp.get("question")):
                err("q1 input has no question")
            want = 2 if pack == "b2" else 3
            if not str_list(inp.get("notes"), n=want):
                err("q1 input needs exactly %d notes" % want)
            if pack == "c1" and not str_list(inp.get("opinions"), n=3):
                err("q1 input needs exactly 3 opinions")
        if part == 1 and pack == "c2":
            tx = inp.get("texts")
            if not isinstance(tx, list) or len(tx) != 2 or not all(isinstance(x, dict) and filled(x.get("title")) and filled(x.get("body")) for x in tx):
                err("q1 input needs exactly 2 texts, each with a title and a body")
        if "notice" in inp and not (isinstance(inp["notice"], dict) and filled(inp["notice"].get("body"))):
            err("%s input notice needs a body" % tag)

        plan = t.get("plan")
        if not isinstance(plan, list) or len(plan) < 3 or not all(isinstance(s, dict) and filled(s.get("stage")) and filled(s.get("aim")) for s in plan):
            err("%s plan needs at least 3 stages, each with a stage and an aim" % tag)
            plan = []
        bank = t.get("bank")
        if not isinstance(bank, list) or not all(isinstance(g, dict) for g in bank):
            err("%s has no language bank" % tag)
        else:
            if [g.get("stage") for g in bank] != [s.get("stage") for s in plan]:
                err("%s bank must have one group for each plan stage, same names, same order" % tag)
            for g in bank:
                if not str_list(g.get("phrases"), at_least=3):
                    err("%s bank group %r needs at least 3 phrases" % (tag, g.get("stage")))

        models = t.get("models")
        if not isinstance(models, list) or [m.get("band") for m in models if isinstance(m, dict)] != ["top", "mid"] or len(models) != 2:
            err("%s needs exactly two models: band top, then band mid" % tag)
            models = []
        totals = {}
        lo, hi = L["words"][part]
        for m in models:
            b = m["band"]
            if not filled(m.get("text")):
                err("%s %s model has no text" % (tag, b))
                continue
            marks, com = m.get("marks") or {}, m.get("comments") or {}
            for c in CRITERIA:
                if not (isinstance(marks.get(c), int) and not isinstance(marks.get(c), bool) and 0 <= marks[c] <= 5):
                    err("%s %s model needs a mark from 0 to 5 for %s" % (tag, b, c))
                if not filled(com.get(c)):
                    err("%s %s model has no comment for %s" % (tag, b, c))
            totals[b] = sum(marks.get(c, 0) for c in CRITERIA if isinstance(marks.get(c), int))
            w = count_words(m["text"])
            if b == "top" and not lo <= w <= hi:
                err("%s top model is %d words; the task allows %d to %d" % (tag, w, lo, hi))
            if b == "mid":
                notes = m.get("notes")
                if not isinstance(notes, list) or len(notes) < 4:
                    err("%s mid model needs at least 4 notes" % tag)
                    notes = []
                for i, nt in enumerate(notes, 1):
                    if not isinstance(nt, dict) or not filled(nt.get("quote")) or not filled(nt.get("comment")):
                        err("%s mid note %d needs a quote and a comment" % (tag, i))
                    elif m["text"].count(nt["quote"]) != 1:
                        err("%s mid note %d: the quote %r is found %d times in the text (must be exactly once)" % (tag, i, nt["quote"][:40], m["text"].count(nt["quote"])))
        if len(totals) == 2 and totals["top"] <= totals["mid"]:
            err("%s the top model must score more in total than the mid model" % tag)

        if not str_list(t.get("mistakes"), at_least=3):
            err("%s needs at least 3 common mistakes" % tag)
        ck = t.get("checklist")
        if not isinstance(ck, dict) or sorted(ck) != sorted(CRITERIA):
            err("%s checklist needs exactly the four criteria: %s" % (tag, ", ".join(CRITERIA)))
        else:
            for c in CRITERIA:
                if not str_list(ck[c]) or not 2 <= len(ck[c]) <= 4:
                    err("%s checklist needs 2 to 4 lines for %s" % (tag, c))
    return E


def topics(tasks):
    ty = [t["type"] for t in tasks[1:]]
    an = lambda w: ("an " if w[0] in "aeiou" else "a ") + w
    return "Essay, then %s, %s or %s" % (an(ty[0]), an(ty[1]), an(ty[2]))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--pack", required=True, choices=sorted(LEVELS))
    ap.add_argument("--batch", required=True)
    ap.add_argument("--private")
    ap.add_argument("--demo")
    ap.add_argument("--sort-start", type=int, default=1)
    ap.add_argument("--check", action="store_true", help="validate the batch and stop")
    ap.add_argument("--no-pdfs", action="store_true", help="allow papers without their two PDFs")
    a = ap.parse_args()
    L = LEVELS[a.pack]
    batch = os.path.expanduser(a.batch)
    files = sorted(glob.glob(os.path.join(batch, "wr-%s-w*-[0-9][0-9].json" % a.pack)))
    assert files, "no wr-%s-w<batch>-<NN>.json files in %s" % (a.pack, batch)

    errors, papers = [], []
    for f in files:
        name = os.path.basename(f)
        try:
            d = json.load(open(f, encoding="utf-8"))
        except ValueError as e:
            errors.append("%s: not valid JSON (%s)" % (name, e))
            continue
        errors += validate(d, a.pack, name)
        base = os.path.splitext(f)[0]
        for kind in ("student", "teacher"):
            if not a.no_pdfs and not os.path.exists(base + "-%s.pdf" % kind):
                errors.append("%s: missing %s" % (name, os.path.basename(base) + "-%s.pdf" % kind))
        papers.append((f, d))
    titles = [d.get("title") for _, d in papers]
    for t in set(titles):
        if t and titles.count(t) > 1:
            errors.append("the title %r is used by %d papers in this batch" % (t, titles.count(t)))
    if errors:
        print("\n".join(errors))
        sys.exit("%d problem(s) in %d file(s). Nothing was written." % (len(errors), len(files)))
    if a.check:
        print("%d %s writing papers pass. Nothing was written (--check)." % (len(files), a.pack.upper()))
        return
    assert a.private, "--private is required unless --check"

    priv = os.path.expanduser(a.private)
    os.makedirs(os.path.join(priv, "pdfs", a.pack), exist_ok=True)
    index, sql = [], ["-- Generated by tools/publish_writing.py. Contains paid content: never commit.", "begin;"]
    for n, (f, d) in enumerate(papers, a.sort_start):
        pid = "%s-w%02d" % (a.pack, n)
        tasks = d["tasks"]
        for t in tasks:
            t["words"] = list(L["words"][t["part"]])
            for m in t["models"]:
                m["words"] = count_words(m["text"])
        base = os.path.splitext(f)[0]
        pdfs = {}
        for kind in ("student", "teacher"):
            src = base + "-%s.pdf" % kind
            if os.path.exists(src):
                rel = "%s/%s-%s.pdf" % (a.pack, pid, kind)
                shutil.copy(src, os.path.join(priv, "pdfs", rel))
                pdfs[kind] = rel
        row = {"id": pid, "pack": a.pack, "kind": "writing", "title": d["title"].strip(), "topics": topics(tasks),
               "sort": n, "pdf_student": pdfs.get("student"), "pdf_teacher": pdfs.get("teacher")}
        index.append(row)
        paper = {"id": pid, "pack": a.pack, "kind": "writing", "level": L["level"], "name": "Writing paper %d" % n,
                 "title": row["title"], "minutes": L["minutes"], "tasks": tasks}
        nul = lambda v: q(v) if v else "null"
        sql.append("insert into paper_index (id, pack, kind, live, title, topics, sort, pdf_student, pdf_teacher) values (%s, %s, 'writing', false, %s, %s, %d, %s, %s)\n"
                   "  on conflict (id) do update set kind = excluded.kind, title = excluded.title, topics = excluded.topics, sort = excluded.sort, pdf_student = excluded.pdf_student, pdf_teacher = excluded.pdf_teacher;"
                   % (q(pid), q(a.pack), q(row["title"]), q(row["topics"]), n, nul(row["pdf_student"]), nul(row["pdf_teacher"])))
        sql.append("insert into papers (id, pack, data) values (%s, %s, %s::jsonb)\n  on conflict (id) do update set data = excluded.data;"
                   % (q(pid), q(a.pack), q(json.dumps(paper, ensure_ascii=False))))
        if a.demo:
            os.makedirs(a.demo, exist_ok=True)
            json.dump(paper, open(os.path.join(a.demo, pid + ".json"), "w"), ensure_ascii=False)
    sql.append("commit;")
    out = os.path.join(priv, "seed-%s-writing.sql" % a.pack)
    if a.sort_start > 1:
        out = os.path.join(priv, "seed-%s-writing-from-%02d.sql" % (a.pack, a.sort_start))
    open(out, "w", encoding="utf-8").write("\n".join(sql) + "\n")
    if a.demo:
        json.dump(index, open(os.path.join(a.demo, a.pack + "-writing-index.json"), "w"), ensure_ascii=False)
    print("%d writing papers (%s-w%02d to %s-w%02d) -> %s and %s/pdfs/%s/" % (len(papers), a.pack, a.sort_start, a.pack, a.sort_start + len(papers) - 1, out, priv, a.pack))


if __name__ == "__main__":
    main()
