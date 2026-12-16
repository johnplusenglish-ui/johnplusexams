#!/usr/bin/env python3
"""Turn a batch of READING paper JSON files into what the site needs, WITHOUT putting them in this public repo.
The format is in READING-FORMAT.md at the repo root.

    python3 tools/publish_reading.py --pack c1 --batch "<folder with rd-c1-r1-01.json ...>" --check
    python3 tools/publish_reading.py --pack c1 --batch "<folder>" --private ~/Documents/johnplusexams-private [--sort-start 11]

Every paper is validated first. Any error stops the run and nothing is written.
Writes to --private:
  seed-<pack>-reading.sql   paste into the Supabase SQL editor: fills paper_index (kind 'reading') and papers
  pdfs/<pack>/...           the student and teacher PDFs, ready to upload to the private "pdfs" bucket
"""
import argparse, glob, json, os, re, shutil, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from publish_papers import BANNED, EMOJI, GAP, q, strings
from publish_writing import filled

ABC = "ABCDEFGH"
# part -> (type, first question, last question, marks each, number of options for a gapped text)
LEVELS = {
    "b2": {"level": "B2", "minutes": 45, "parts": {
        "part5": ("mc", 31, 36, 2, 0), "part6": ("gapped", 37, 42, 2, 7), "part7": ("match", 43, 52, 1, 0)}},
    "c1": {"level": "C1", "minutes": 55, "parts": {
        "part5": ("mc", 31, 36, 2, 0), "part6": ("cross", 37, 40, 2, 0), "part7": ("gapped", 41, 46, 2, 7), "part8": ("match", 47, 56, 1, 0)}},
    "c2": {"level": "C2", "minutes": 55, "parts": {
        "part5": ("mc", 31, 36, 2, 0), "part6": ("gapped", 37, 43, 2, 8), "part7": ("match", 44, 53, 1, 0)}},
}


def validate(d, pack, name):
    """Return a list of errors for one reading paper file (empty when it is fine)."""
    E = []
    err = lambda m: E.append("%s: %s" % (name, m))
    for s in strings(d):
        for bad, what in BANNED:
            if bad in s:
                err("contains an %s: %r" % (what, s[:60]))
        if EMOJI.search(s):
            err("contains an emoji: %r" % s[:60])
    for pk, (ty, first, last, _, nopt) in LEVELS[pack]["parts"].items():
        p = d.get(pk)
        if not isinstance(p, dict):
            err("%s is missing" % pk)
            continue
        if p.get("type") != ty:
            err("%s type must be %s" % (pk, ty))
        for f in ("title", "intro"):
            if not filled(p.get(f)):
                err("%s has no %s" % (pk, f))
        items = [it for it in (p.get("items") or []) if isinstance(it, dict)]
        qs = list(range(first, last + 1))
        if [it.get("q") for it in items] != qs:
            err("%s questions must be %d to %d in order, found %s" % (pk, first, last, [it.get("q") for it in items]))
        for it in items:
            if not filled(it.get("explain")):
                err("%s q%s has no explain" % (pk, it.get("q")))

        if ty == "mc":
            text = p.get("text") if filled(p.get("text")) else ""
            if not text:
                err("%s has no text" % pk)
            for it in items:
                tag = "%s q%s" % (pk, it.get("q"))
                o = it.get("options") or {}
                if not filled(it.get("stem")):
                    err("%s has no stem" % tag)
                if sorted(o) != ["A", "B", "C", "D"] or not all(filled(v) for v in o.values()):
                    err("%s needs options A, B, C and D" % tag)
                if it.get("answer") not in ("A", "B", "C", "D"):
                    err("%s answer must be a letter A to D" % tag)
                if not filled(it.get("why")):
                    err("%s has no why" % tag)
                if not filled(it.get("evidence")):
                    err("%s has no evidence" % tag)
                elif text.count(it["evidence"]) != 1:
                    err("%s evidence %r is found %d times in the text (must be exactly once)" % (tag, it["evidence"][:40], text.count(it["evidence"])))

        elif ty == "gapped":
            text = p.get("text") if filled(p.get("text")) else ""
            found = [int(x) for x in GAP.findall(text)]
            if found != qs:
                err("%s text must have {{%d}} to {{%d}} once each, in order; found %s" % (pk, first, last, found))
            o = p.get("options") or {}
            letters = list(ABC[:nopt])
            if sorted(o) != letters or not all(filled(v) for v in o.values()):
                err("%s needs options %s to %s" % (pk, letters[0], letters[-1]))
            ans = [it.get("answer") for it in items]
            if any(a not in letters for a in ans):
                err("%s answers must be letters %s to %s" % (pk, letters[0], letters[-1]))
            elif len(set(ans)) != len(ans):
                err("%s uses an option for more than one gap" % pk)

        else:  # match, cross
            secs = p.get("sections") or []
            labels = [s.get("label") for s in secs if isinstance(s, dict)]
            ok_n = len(secs) == 4 if ty == "cross" else 4 <= len(secs) <= 6
            if not ok_n or labels != list(ABC[:len(secs)]) or not all(filled(s.get("text")) for s in secs):
                err("%s needs %s sections labelled A, B, C ... in order, each with text" % (pk, "exactly four" if ty == "cross" else "four to six"))
                continue
            if not filled(p.get("lead")):
                err("%s has no lead" % pk)
            by = {s["label"]: s["text"] for s in secs}
            for it in items:
                tag = "%s q%s" % (pk, it.get("q"))
                if not filled(it.get("statement")):
                    err("%s has no statement" % tag)
                a = it.get("answer")
                if a not in by:
                    err("%s answer must be one of %s" % (tag, ", ".join(labels)))
                    continue
                ev = it.get("evidence")
                if ty == "match" and not filled(ev):
                    err("%s has no evidence" % tag)
                elif filled(ev) and by[a].count(ev) != 1:
                    err("%s evidence %r is found %d times in section %s (must be exactly once)" % (tag, ev[:40], by[a].count(ev), a))
            if ty == "match":
                unused = [l for l in labels if l not in [it.get("answer") for it in items]]
                if unused:
                    err("%s never uses section %s as an answer" % (pk, ", ".join(unused)))
    return E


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
    files = sorted(glob.glob(os.path.join(batch, "rd-%s-r*-[0-9][0-9].json" % a.pack)))
    assert files, "no rd-%s-r<batch>-<NN>.json files in %s" % (a.pack, batch)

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
    if errors:
        print("\n".join(errors))
        sys.exit("%d problem(s) in %d file(s). Nothing was written." % (len(errors), len(files)))
    if a.check:
        print("%d %s reading papers pass. Nothing was written (--check)." % (len(files), a.pack.upper()))
        return
    assert a.private, "--private is required unless --check"

    priv = os.path.expanduser(a.private)
    os.makedirs(os.path.join(priv, "pdfs", a.pack), exist_ok=True)
    sql = ["-- Generated by tools/publish_reading.py. Contains paid content: never commit.", "begin;"]
    for n, (f, d) in enumerate(papers, a.sort_start):
        pid = "%s-r%02d" % (a.pack, n)
        paper = {"id": pid, "pack": a.pack, "kind": "reading", "level": L["level"], "name": "Reading paper %d" % n, "minutes": L["minutes"]}
        for pk, (_, _, _, marks, _) in L["parts"].items():
            paper[pk] = dict(d[pk], marks=marks)
        titles = [d[pk]["title"].strip() for pk in L["parts"]]
        base = os.path.splitext(f)[0]
        pdfs = {}
        for kind in ("student", "teacher"):
            src = base + "-%s.pdf" % kind
            if os.path.exists(src):
                rel = "%s/%s-%s.pdf" % (a.pack, pid, kind)
                shutil.copy(src, os.path.join(priv, "pdfs", rel))
                pdfs[kind] = rel
        nul = lambda v: q(v) if v else "null"
        sql.append("insert into paper_index (id, pack, kind, live, title, topics, sort, pdf_student, pdf_teacher) values (%s, %s, 'reading', false, %s, %s, %d, %s, %s)\n"
                   "  on conflict (id) do update set kind = excluded.kind, title = excluded.title, topics = excluded.topics, sort = excluded.sort, pdf_student = excluded.pdf_student, pdf_teacher = excluded.pdf_teacher;"
                   % (q(pid), q(a.pack), q(titles[0]), q(" · ".join(titles[1:])), n, nul(pdfs.get("student")), nul(pdfs.get("teacher"))))
        sql.append("insert into papers (id, pack, data) values (%s, %s, %s::jsonb)\n  on conflict (id) do update set data = excluded.data;"
                   % (q(pid), q(a.pack), q(json.dumps(paper, ensure_ascii=False))))
        if a.demo:
            os.makedirs(a.demo, exist_ok=True)
            json.dump(paper, open(os.path.join(a.demo, pid + ".json"), "w"), ensure_ascii=False)
    sql.append("commit;")
    out = os.path.join(priv, "seed-%s-reading.sql" % a.pack)
    if a.sort_start > 1:
        out = os.path.join(priv, "seed-%s-reading-from-%02d.sql" % (a.pack, a.sort_start))
    open(out, "w", encoding="utf-8").write("\n".join(sql) + "\n")
    print("%d reading papers (%s-r%02d to %s-r%02d) -> %s and %s/pdfs/%s/" % (len(papers), a.pack, a.sort_start, a.pack, a.sort_start + len(papers) - 1, out, priv, a.pack))


if __name__ == "__main__":
    main()
