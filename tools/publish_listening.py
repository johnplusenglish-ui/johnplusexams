#!/usr/bin/env python3
"""Checks a listening test and turns it into what the exam screen reads.

  python3 tools/publish_listening.py SOURCE.json OUT.json [--sound FOLDER]

SOURCE is the working file (questions, scripts and the notes for the voices). OUT has no voice notes: it's what goes in the
papers table. Nothing here is public: keep both files in the private folder. Recordings are named p1-1.mp3 and so on for
Part 1, then p2.mp3, p3.mp3 and p4.mp3. With --sound, only the ones in that folder are used, and a missing one is reported."""
import json, os, re, sys

COUNTS = {"b2": (8, 10, 5, 7), "c1": (6, 8, 6, 10), "c2": (6, 9, 5, 10)}


def split(r):
    m = re.match(r"(.*?[.])\s+(For questions .*)", r)
    return [m[1], m[2]] if m else [r]


def lines(b, name="Speaker"):
    s = b["script"]
    return [[name, s]] if isinstance(s, str) else [[a, t] for a, t in s]


def item(i):
    o = {"q": i["q"], "answer": i["answer"], "evidence": i["evidence"], "explain": i["why"]}
    if "stem" in i:
        o["stem"] = i["stem"]
        o["options"] = dict(zip("ABCD", i["options"]))
    if "before" in i:
        o["before"], o["after"] = i["before"], i["after"]
    return o


def convert(d, pack, pid, sound):
    def track(label, f):
        path = "%s/listening/%s/%s.mp3" % (pack, pid, f)
        if sound and not os.path.exists(os.path.join(sound, f + ".mp3")):
            missing.append(f)
            return []
        return [{"label": label, "src": path}]

    missing, X = [], d["part1"]["extracts"]
    word = lambda x: ("Question " if pack == "b2" else "Extract ") + x["n"]
    p1 = {"type": "extracts", "rubric": split(d["part1"]["rubric"]) if pack == "b2" else [d["part1"]["rubric"]],
          "extracts": [{"name": word(x), "intro": x["intro"], "qs": [i["q"] for i in x["items"]]} for x in X],
          "items": [item(i) for x in X for i in x["items"]],
          "script": [{"name": word(x), "qs": [i["q"] for i in x["items"]], "lines": lines(x)} for x in X],
          "sound": [t for n, x in enumerate(X, 1) for t in track(word(x), "p1-%d" % n)]}
    if len(p1["sound"]) != len(X):
        p1["sound"] = []

    def block(p, n):
        qs = [i["q"] for i in p["items"]]
        return {"rubric": split(p["rubric"]), "items": [item(i) for i in p["items"]], "script": [{"name": "", "qs": qs, "lines": lines(p)}], "sound": track("Part %d" % n, "p%d" % n)}

    def match(p, n):
        ts = p["tasks"]
        ru = split(p["rubric"]) if len(ts) == 1 else [p["rubric"].replace(" While you listen, you must complete both tasks.", "")]
        return {"type": "match", "rubric": ru, "items": [item(i) for t in ts for i in t["items"]],
                "tasks": [{"name": t.get("name", ""), "lead": t["lead"], "options": dict(zip("ABCDEFGH", t["options"])), "qs": [i["q"] for i in t["items"]]} for t in ts],
                "script": [{"name": "Speaker %d" % (k + 1), "qs": [t["items"][k]["q"] for t in ts], "lines": lines(s)} for k, s in enumerate(p["speakers"])],
                "sound": track("Part %d" % n, "p%d" % n)}

    p2 = dict(block(d["part2"], 2), type="gaps", title=d["part2"]["title"])
    p3, p4 = (match(d["part3"], 3), dict(block(d["part4"], 4), type="mc")) if pack == "b2" else (dict(block(d["part3"], 3), type="mc"), match(d["part4"], 4))
    return {"name": d["title"], "level": d["level"], "minutes": 40, "part1": p1, "part2": p2, "part3": p3, "part4": p4}, missing


def check(D, pack):
    bad, q = [], 1
    for n in range(1, 5):
        p = D["part%d" % n]
        if len(p["items"]) != COUNTS[pack][n - 1]:
            bad.append("part %d has %d questions" % (n, len(p["items"])))
        for i in p["items"]:
            if i["q"] != q:
                bad.append("question %s should be %d" % (i["q"], q))
            q += 1
            if not any(i["evidence"] in t for s in p["script"] if i["q"] in s["qs"] for _, t in s["lines"]):
                bad.append("%d: the words for the answer aren't in the script" % i["q"])
            if len(i["explain"]) < 20:
                bad.append("%d: no reason" % i["q"])
            if "options" in i and i["answer"] not in i["options"]:
                bad.append("%d: the answer isn't an option" % i["q"])
            if "before" in i and not all(isinstance(a, str) and a.strip() for a in i["answer"]):
                bad.append("%d: empty answer" % i["q"])
        for t in p.get("tasks", []):
            if len(t["options"]) != 8 or len({i["answer"] for i in p["items"] if i["q"] in t["qs"]}) != 5:
                bad.append("part %d: each task needs eight options and five different answers" % n)
    s = json.dumps(D, ensure_ascii=False)
    if re.search("[\u2013\u2014]", s):
        bad.append("a dash")
    for w in ("voice", "accent", "profile", "scene", "context"):
        if '"%s":' % w in s:
            bad.append("voice notes left in: " + w)
    return bad


if __name__ == "__main__":
    src, out = sys.argv[1:3]
    snd = sys.argv[sys.argv.index("--sound") + 1] if "--sound" in sys.argv else ""
    pid = os.path.basename(out)[:-5]
    pack = pid[:2]
    D, missing = convert(json.load(open(src, encoding="utf-8")), pack, pid, snd)
    bad = check(D, pack)
    if bad:
        sys.exit(pid + ": " + "; ".join(bad))
    json.dump(D, open(out, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    print(pid, "30 questions, checked", ("| no recording yet: " + ", ".join(missing)) if missing else "")
