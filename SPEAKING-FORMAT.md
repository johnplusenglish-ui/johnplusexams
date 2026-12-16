# Speaking test format for johnplusexams.com

This is the contract for Speaking tests, between the content sessions (B2, C1, C2), which write them, and the site, which shows them. It sits beside `PAPER-FORMAT.md` (Use of English) and `WRITING-FORMAT.md`, and the same ground rules apply:

- Content sessions write JSON, photos and PDFs into the private folder and run the check. They never edit the site code. If the format needs to change, ask the platform session.
- Paid tests never go in this repo. Not the JSON, not the photos, not the PDFs, not the seed SQL.
- Speaking is part of the existing level packs (`b2`, `c1`, `c2`). There is no separate product.

What the student does on the site: opens a test and goes through it part by part, as in the exam. The examiner's questions come up one at a time, the photos are shown, and each part has its timer. They can record themself; the recording stays on their own device. After each part they see a model answer, why it works, useful language, and a self-check on the Cambridge speaking criteria. Parts written for two candidates can be done with a partner or alone. Nothing is marked by the site.

## 1. The test itself comes from the level's speaking skill

The JSON is the one the speaking skills already write (`b2-first-speaking`, `c1-advanced-speaking`, `c2-proficiency-speaking`), unchanged: `part1` to `part4` at B2 and C1, `part1` to `part3` at C2, with every field the skill's own format section describes. The skill's `validate_speaking.py` must pass. This file only lists what the site needs on top.

| | B2 First | C1 Advanced | C2 Proficiency |
|---|---|---|---|
| Pack | `b2` | `c1` | `c2` |
| Test ids | `b2-s01` ... | `c1-s01` ... | `c2-s01` ... |
| Photos | 2 for each Part 2 task | 3 for each Part 2 task | the Part 2 picture sheet |
| Photo file names | `2a-1`, `2a-2`, `2b-1` ... | `2a-1`, `2a-2`, `2a-3`, `2b-1` ... | `pic-A`, `pic-B` ... |
| Long turn | 1 minute (Part 2) | 1 minute (Part 2) | 2 minutes (Part 3) |

Part 2 at B2 and C1 has three tasks in every test (the third is the group-of-three material). On the site all three are there to practise. The same goes for the three Part 3 cards at C2.

## 2. Files and the private folder

```
~/Documents/johnplusexams-private/
  batches/<pack>/speaking/s<batch>/
    sp-c1-s1-01.json                 one test
    sp-c1-s1-01-photos/              its photos, named by slot: 2a-1.jpg, 2a-2.jpg ...
    sp-c1-s1-01-student.pdf          the candidate paper
    sp-c1-s1-01-teacher.pdf          the examiner's script, with the models
  seed-<pack>-speaking.sql           written by the publisher
  pdfs/<pack>/<id>-student.pdf       written by the publisher, e.g. pdfs/c1/c1-s01-student.pdf
  pdfs/<pack>/<id>-teacher.pdf
  pdfs/<pack>/photos/<id>/2a-1.jpg   written by the publisher, resized for the site
```

File names must be exactly `sp-<pack>-s<batch>-<NN>.json`. The publisher numbers the tests by file order (`<pack>-s01` up, or from `--sort-start`). You never choose the id; the skill's own `id` field is replaced.

## 3. What to add to the skill's JSON

Two top-level keys, `models` and `bank`. Everything else stays as the skill wrote it.

### B2 and C1

```json
"models": {
  "part1": [
    {"q": "How do you usually unwind after a busy day?", "answer": "A natural answer of two or three sentences."}
  ],
  "part2": [
    {"long": "The one-minute long turn for task 1, as one candidate would say it.",
     "follow": "The other candidate's answer to the follow-up question, about 30 seconds.",
     "why": ["Compares the two pictures instead of describing them one by one.", "..."]}
  ],
  "part3": {
    "talk": [{"who": "A", "says": "..."}, {"who": "B", "says": "..."}],
    "decide": [{"who": "A", "says": "..."}, {"who": "B", "says": "..."}],
    "why": ["Each speaker reacts to the other before adding a point.", "..."]
  },
  "part4": [
    {"q": "One of the Part 4 questions, word for word.", "answer": "A developed answer of four or five sentences."}
  ]
},
"bank": {
  "part1": ["Useful phrase ...", "at least five"],
  "part2": ["..."], "part3": ["..."], "part4": ["..."]
}
```

### C2

```json
"models": {
  "part1": [{"q": "...", "answer": "..."}],
  "part2": {
    "first": [{"who": "A", "says": "..."}, {"who": "B", "says": "..."}],
    "talk": [{"who": "A", "says": "..."}, {"who": "B", "says": "..."}],
    "why": ["..."]
  },
  "part3": [
    {"long": "The two-minute long turn for card 1.", "why": ["..."]}
  ],
  "discussion": [{"q": "One of the Part 3 discussion questions, word for word.", "answer": "..."}]
},
"bank": {"part1": ["..."], "part2": ["..."], "part3": ["..."]}
```

### Rules

| Field | Rule |
|---|---|
| `models.part1`, `part4`, `discussion` | at least three, each `q` copied word for word from a question in that part of the test |
| `models.part2` (B2, C1) | one for each Part 2 task, in the same order |
| `long` | a one-minute turn is 110 to 200 words; a two-minute turn (C2) is 250 to 420 |
| `follow` | 30 to 90 words |
| `talk` | the two-minute discussion: at least eight turns, speakers A and B taking turns. C2 `first`: at least four |
| `decide` | the one-minute decision: at least four turns, and the two speakers reach (or openly fail to reach) a decision |
| `why` | two to four short points on what makes this answer score well |
| `bank` | at least five phrases for each part, matched to what that part asks for |

- Models are top-band answers at the level, in natural spoken English: contractions, fillers used sparingly, the odd self-correction. They are what a strong candidate could really say in the time, not an essay read aloud.
- A long turn talks about the photos as they actually came out, so write or check it after the photos are final.
- The self-check lines are the site's own, the same for every test at a level, so there is no checklist to write.
- Text rules are the same as everywhere: plain text, `**double stars**` for key language in `why` only, no em or en dashes, no italics, no emojis, British spelling.

## 4. Photos

John's rule: the photos must look like the photographs in the official exam books. They are made in ChatGPT from the skill's prompts (`references/photo-style.md` in each skill), and a photo that looks generated is not used.

Format: JPEG (or PNG), landscape, close to 3:2, at least 1200 pixels wide, one file for each slot, named by slot. No text, labels, borders or logos in the image. The publisher resizes to 1600 pixels wide and strips the metadata.

Reject a photo, and regenerate it, if any of these is true:

- Skin looks smooth, waxy or airbrushed, or faces look alike or all model-handsome.
- The light is glossy, glowing or too even, or the colours have the warm orange and teal film look. Real stock photos have plain daylight or flat indoor light.
- Hands, fingers, teeth, ears, glasses or jewellery are wrong in any way.
- Any writing in the picture is garbled: signs, screens, book spines, labels, clothing.
- The background is too clean or too empty. Real rooms and streets have ordinary clutter.
- The composition is perfectly centred or symmetrical, or everything is equally sharp from front to back.
- Objects don't make sense: tools held wrongly, equipment that doesn't exist, things merging into each other.
- People aren't looking where the scene says they should be.
- It doesn't give a candidate what the skill's `says` line promises.

Judge each photo at full size, never as a thumbnail. John approves every photo before a test is published.

## 5. PDFs

Two per test, made by the skill's `build_speaking.py <file>.json --pdf` once the photos are in place: the candidate paper and the examiner's script. The examiner's script also carries the models and the language bank.

## 6. Publishing

```bash
python3 tools/publish_speaking.py --pack c1 --batch ~/Documents/johnplusexams-private/batches/c1/speaking/s1 --check
python3 tools/publish_speaking.py --pack c1 --batch ~/Documents/johnplusexams-private/batches/c1/speaking/s1 --private ~/Documents/johnplusexams-private
```

For a later batch add `--sort-start 11`. The seed, the PDFs and the photos folder then go into Supabase the same way as Use of English papers. The photo prompts are left out of what goes to the site.

No speaking test is loaded into Supabase until John has reviewed the first ones.

## 7. Checklist before publishing

- [ ] (auto) The file is named `sp-<pack>-s<batch>-<NN>.json` and its `level` matches the pack.
- [ ] (auto) The parts the level needs are there, with a photo file for every slot.
- [ ] (auto) Every photo is landscape and at least 1200 pixels wide.
- [ ] (auto) `models` and `bank` follow section 3: counts, word ranges, turn-taking, questions copied word for word.
- [ ] (auto) No em or en dashes, no `<i>` or `<em>`, no emojis anywhere.
- [ ] (auto) Both PDFs are next to the JSON.
- [ ] The skill's `validate_speaking.py` passes.
- [ ] Every photo has been checked at full size against section 4, and John has approved it.
- [ ] Each long-turn model matches what is really in its photos.
- [ ] The PDFs open and match the JSON and the photos.

## 8. What the site stores, for reference

- `paper_index.kind` is `speaking` for these tests. They are listed in their own section on My papers.
- `papers.data` holds the JSON, without the photo prompts, plus each photo's path.
- Photos sit in the private `pdfs` bucket under `<pack>/photos/<id>/`, so only buyers of the pack can load them.
- `practice_drafts` holds each student's self-check and which parts they've finished. Recordings are never uploaded.
