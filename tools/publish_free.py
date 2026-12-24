#!/usr/bin/env python3
"""Turn the free tests into the public files the site shows.

    python3 tools/publish_free.py --src ~/Documents/johnplusexams-private/free [--check]

The free tests are public on purpose: one full test for each level, written only for this, and checked by the same rules as the
paid papers. Reads free-<pack>-uoe.json, -reading.json, -writing.json and -speaking.json, and the photos in free-<pack>-photos/.
C1 Use of English is src/sample-c1.json. Writes free/data/ and free/photos/; then run build.py.
"""
import argparse, json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import publish_papers as U, publish_reading as R, publish_writing as W, publish_speaking as S

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LEVEL = {"b2": "B2", "c1": "C1", "c2": "C2"}


def load(p):
    return json.load(open(p, encoding="utf-8"))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--src", required=True)
    ap.add_argument("--check", action="store_true")
    a = ap.parse_args()
    src = os.path.expanduser(a.src)
    errs, out, pics = [], {}, []
    for p, lv in LEVEL.items():
        got = {}
        for kind, M in (("uoe", U), ("reading", R), ("writing", W), ("speaking", S)):
            f = os.path.join(ROOT, "src/sample-c1.json") if (p, kind) == ("c1", "uoe") else os.path.join(src, "free-%s-%s.json" % (p, kind))
            if not os.path.exists(f):
                errs.append("missing " + os.path.basename(f))
                continue
            got[kind] = load(f)
            errs += M.validate(got[kind], p, os.path.basename(f))
        if errs or len(got) < 4:
            continue
        base = lambda k, kind: {"id": "%s-%s00" % (p, k), "pack": p, "kind": kind, "level": lv, "name": "Free test"}
        t = dict(got["uoe"]["tests"][0], name="Free test")
        out[p + "-00"] = {"title": "Reading and Use of English", "level": lv, "tests": [t]}
        r = dict(got["reading"], **base("r", "reading"), minutes=R.LEVELS[p]["minutes"])
        for k, v in R.LEVELS[p]["parts"].items():
            r[k]["marks"] = v[3]
        out[p + "-r00"] = r
        w = dict(got["writing"], **base("w", "writing"), minutes=W.LEVELS[p]["minutes"])
        for x in w["tasks"]:
            x["words"] = list(W.LEVELS[p]["words"][x["part"]])
            for m in x["models"]:
                m["words"] = W.count_words(m["text"])
        out[p + "-w00"] = w
        s = dict(got["speaking"], **base("s", "speaking"))
        s.pop("written", None)
        errs += S.check_photos(os.path.join(src, "free-" + p), s, p, "free-%s-speaking" % p)
        for sid, ph in S.slots(s, p):
            ph.pop("prompt", None)
            ph.pop("says", None)
            ph.update(slot=sid, src="%s/%s.jpg" % (p, sid))
            pics.append((S.find_photo(os.path.join(src, "free-%s-photos" % p), sid), ph["src"]))
        out[p + "-s00"] = s
    if errs:
        print("\n".join(errs))
        sys.exit("%d problem(s). Nothing was written." % len(errs))
    print("all checks pass: %d papers, %d photos" % (len(out), len(pics)))
    if a.check:
        return
    os.makedirs(os.path.join(ROOT, "free/data"), exist_ok=True)
    for i, d in out.items():
        json.dump(d, open(os.path.join(ROOT, "free/data", i + ".json"), "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    for q, dst in pics:
        dst = os.path.join(ROOT, "free/photos", dst)
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        S.save_photo(q, dst)
    print("written to free/data and free/photos. Now run build.py")


if __name__ == "__main__":
    main()
