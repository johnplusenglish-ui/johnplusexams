# Reading paper format for johnplusexams.com

This is the contract for Reading papers (the reading parts of Reading and Use of English), between the content sessions (B2, C1, C2), which write them, and the site, which shows them. It sits beside `PAPER-FORMAT.md` (Use of English, Parts 1 to 4), `WRITING-FORMAT.md` and `SPEAKING-FORMAT.md`, and the same ground rules apply:

- Content sessions write JSON and PDFs into the private folder and run the check. They never edit the site code. If the format needs to change, ask the platform session.
- Paid papers never go in this repo. Not the JSON, not the PDFs, not the seed SQL.
- Reading is part of the existing level packs (`b2`, `c1`, `c2`). There is no separate product.

What the student does on the site: reads each text with its questions beside it, answers, and checks a part when they're ready. The site marks it, shows the explanation for every question and highlights the place in the text that gives the answer. Scores go into their progress and wrong answers into My Mistakes, as with Use of English.

## 1. Levels at a glance

A reading paper has the exam's reading parts, with the exam's own part and question numbers.

| | B2 First | C1 Advanced | C2 Proficiency |
|---|---|---|---|
| Pack | `b2` | `c1` | `c2` |
| Paper ids | `b2-r01` ... | `c1-r01` ... | `c2-r01` ... |
| Part 5 | `mc`, questions 31 to 36 | `mc`, 31 to 36 | `mc`, 31 to 36 |
| Part 6 | `gapped`, 37 to 42, sentences A to G | `cross`, 37 to 40, four texts A to D | `gapped`, 37 to 43, paragraphs A to H |
| Part 7 | `match`, 43 to 52 | `gapped`, 41 to 46, paragraphs A to G | `match`, 44 to 53 |
| Part 8 | none | `match`, 47 to 56 | none |
| Marks | 12 + 12 + 10 = 34 | 12 + 8 + 12 + 10 = 42 | 12 + 14 + 10 = 36 |
| Suggested time (shown by the site) | 45 minutes | 55 minutes | 55 minutes |

The four task types:

- `mc`: one long text and six four-option questions. 2 marks each.
- `gapped`: a text with sentences (B2) or paragraphs (C1, C2) taken out, and one more option than there are gaps. 2 marks each.
- `cross`: C1 only. Four short texts on one subject and four questions that compare the writers' views. 2 marks each.
- `match`: ten statements to match to the sections of a text, or to several short texts. 1 mark each. Four to six sections.

Text lengths are house targets from the level skills, not checked by the publisher.

## 2. Files and the private folder

```
~/Documents/johnplusexams-private/
  batches/<pack>/reading/r<batch>/
    rd-c1-r1-01.json                 one paper
    rd-c1-r1-01-student.pdf          the paper
    rd-c1-r1-01-teacher.pdf          the paper with the key and explanations
  seed-<pack>-reading.sql            written by the publisher
  pdfs/<pack>/<id>-student.pdf       written by the publisher, e.g. pdfs/c1/c1-r01-student.pdf
  pdfs/<pack>/<id>-teacher.pdf
```

File names must be exactly `rd-<pack>-r<batch>-<NN>.json`. The publisher numbers the papers by file order (`<pack>-r01` up, or from `--sort-start`). You never choose the id.

## 3. The JSON

One file is one paper: `part5`, `part6`, `part7` and, at C1, `part8`.

```json
{
  "part5": {
    "type": "mc",
    "title": "The last lighthouse keepers",
    "intro": "You are going to read an article about people who look after lighthouses.",
    "text": "First paragraph.\n\nSecond paragraph.",
    "items": [
      { "q": 31,
        "stem": "What does the writer suggest about the job in the first paragraph?",
        "options": {"A": "...", "B": "...", "C": "...", "D": "..."},
        "answer": "C",
        "evidence": "few people who apply have any idea what the winters involve",
        "explain": "The writer says applicants **don't know what to expect**, which is option C.",
        "why": "A: the pay is mentioned but not as a reason. B: ... D: ..." }
    ]
  },
  "part6": {
    "type": "gapped",
    "title": "...",
    "intro": "You are going to read a newspaper article about ...",
    "text": "Opening paragraph.\n\n{{37}}\n\nNext paragraph.\n\n{{38}}\n\n...",
    "options": {"A": "...", "B": "...", "C": "...", "D": "...", "E": "...", "F": "...", "G": "..."},
    "items": [
      { "q": 37, "answer": "E",
        "explain": "'This approach' in E points back to the method described just before the gap, and 'the results' after the gap follow from it." }
    ]
  },
  "part7": {
    "type": "match",
    "title": "...",
    "intro": "You are going to read an article in which four people talk about ...",
    "lead": "Which person",
    "sections": [
      {"label": "A", "name": "Marta, nurse", "text": "..."},
      {"label": "B", "name": "...", "text": "..."}
    ],
    "items": [
      { "q": 43, "statement": "regrets not asking for advice sooner?", "answer": "B",
        "evidence": "I wish I had spoken to someone before I signed",
        "explain": "..." }
    ]
  }
}
```

A `cross` part (C1 Part 6) has the same fields as `match`, with exactly four sections A to D and four items.

The publisher adds the id, `pack`, `kind`, `level`, `name` ("Reading paper 3") and each part's marks. Leave them out.

### Every part

| Field | Required | What it is |
|---|---|---|
| `type` | yes | the type the level's table gives for that part |
| `title` | yes | the text's title. Part 5's title is the paper's title on My papers; the others make its topics line |
| `intro` | yes | the first sentence of the exam rubric: "You are going to read ...". The site adds the rest of the rubric itself |
| `items` | yes | the questions, numbered as in the table, in order |

Every item has `q`, `answer` and `explain`.

### `mc`

- `text`: the passage, paragraphs separated by a blank line.
- `stem`: the question, or the start of a sentence for the options to finish.
- `options`: exactly A, B, C and D. `answer`: one letter.
- `why`: why each wrong option is wrong, one short clause for each.
- `evidence`: the words in the text that give the answer, copied exactly. It must appear in the text exactly once. The site highlights it when the student checks.

### `gapped`

- `text`: the passage with each gap written as `{{q}}` on its own, in order, each number once. At B2 a gap is a missing sentence and can sit inside a paragraph; at C1 and C2 it is a missing paragraph and stands alone between blank lines.
- `options`: one more letter than there are gaps (A to G, or A to H at C2). Every answer is a different letter, so exactly one option is never used.
- `explain`: name the links that fix the answer: what the option points back to before the gap and what picks it up after the gap. Put words quoted from the text in single quotes.

### `match` and `cross`

- `lead`: the words printed above the statements: "Which person", "In which section does the writer", "Which reviewer".
- `sections`: four to six for `match` (exactly four for `cross`), labelled A, B, C ... in order. `name` is optional (a person's name or a section heading). `text` is that section's text.
- `statement`: the rest of the question after the lead.
- `answer`: one letter. In a `match` part every section is the answer to at least one question.
- `evidence`: the words that give the answer, copied exactly from the answer's section, appearing there exactly once. Required for `match`. For `cross` it is optional, because the answer usually rests on two texts; say which in `explain`.

### Text rules

Texts are plain text. In `explain` and `why` you can mark key language with `**double stars**`. John's house style applies everywhere: no em dashes or en dashes, no italics, no emojis, plain English, British spelling. The publisher refuses a file that breaks this. Texts are written for the paper, never copied from published material.

## 4. PDFs

Two per paper, made by the level's reading skill and placed next to the JSON: `-student.pdf` (the paper) and `-teacher.pdf` (the paper with the key and the explanations).

## 5. Publishing

```bash
python3 tools/publish_reading.py --pack c1 --batch ~/Documents/johnplusexams-private/batches/c1/reading/r1 --check
python3 tools/publish_reading.py --pack c1 --batch ~/Documents/johnplusexams-private/batches/c1/reading/r1 --private ~/Documents/johnplusexams-private
```

For a later batch add `--sort-start 11`. The seed and the PDFs then go into Supabase the same way as Use of English papers.

No reading paper is loaded into Supabase until John has reviewed the first ones.

## 6. Checklist before publishing

- [ ] (auto) The file is named `rd-<pack>-r<batch>-<NN>.json`.
- [ ] (auto) The level's parts are all there, each with the right type, a title, an intro and the right question numbers in order.
- [ ] (auto) `mc`: options A to D, an answer letter, `why`, and `evidence` found exactly once in the text.
- [ ] (auto) `gapped`: every gap marker once and in order, one spare option, every answer a different letter.
- [ ] (auto) `match`: four to six sections, every section used as an answer, `evidence` found exactly once in the answer's section.
- [ ] (auto) `cross`: four sections and four questions.
- [ ] (auto) Every question has `explain`.
- [ ] (auto) No em or en dashes, no `<i>` or `<em>`, no emojis anywhere.
- [ ] (auto) Both PDFs are next to the JSON.
- [ ] The level skill's own validator passes, including its repeat check across earlier papers.
- [ ] Each question has one defensible answer, and every wrong option is wrong for a reason in the text.
- [ ] In a gapped text, the spare option fits nowhere, and no option fits two gaps.
- [ ] The titles are different from every published paper in the pack.
- [ ] The PDFs open and match the JSON.

## 7. What the site stores, for reference

- `paper_index.kind` is `reading` for these papers. They are listed in their own section on My papers.
- `papers.data` holds the JSON plus the fields the publisher adds.
- Scores go to `attempts` and wrong answers to `mistakes`, one part at a time, as for Use of English. The part names are `part5` to `part8`.
