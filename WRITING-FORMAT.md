# Writing paper format for johnplusexams.com

This is the contract for Writing papers, between the content sessions (B2, C1, C2), which write them, and the site, which shows them. It sits beside `PAPER-FORMAT.md` (Use of English) and the same ground rules apply:

- Content sessions write JSON and PDFs into the private folder and run the check. They never edit the site code. If the format needs to change, ask the platform session.
- Paid papers never go in this repo. Not the JSON, not the PDFs, not the seed SQL.
- Writing is part of the existing level packs (`b2`, `c1`, `c2`). There is no separate product.

What the student does on the site: opens a paper, writes in the browser with a timer and a live word count, and the draft saves to their account. When they press Finish on a task they see a top-band model answer, a mid-range answer with examiner-style comments, and a self-check on the four Cambridge criteria. Nothing is marked by the site.

## 1. Levels at a glance

Every paper has four tasks at every level: question 1 is Part 1 (compulsory), and questions 2, 3 and 4 are Part 2 (the student picks one).

| | B2 First | C1 Advanced | C2 Proficiency |
|---|---|---|---|
| Pack | `b2` | `c1` | `c2` |
| Paper ids | `b2-w01` ... | `c1-w01` ... | `c2-w01` ... |
| Time (set by the site) | 80 minutes | 90 minutes | 90 minutes |
| Part 1 | essay, two notes given plus the student's own idea | essay, three notes and three opinions given, the student uses two notes | essay summarising and evaluating two short texts |
| Part 1 words | 140 to 190 | 220 to 260 | 240 to 280 |
| Part 2 types allowed | `article`, `email`, `letter`, `report`, `review` | `email`, `letter`, `proposal`, `report`, `review` | `article`, `letter`, `report`, `review` |
| Part 2 words | 140 to 190 | 220 to 260 | 280 to 320 |

- The three Part 2 tasks in one paper are three different types. An email and a letter count as the same type here, so a paper has one or the other, not both.
- There is no set text question at C2 and no story at B2.
- The four criteria at every level are Content, Communicative Achievement, Organisation and Language, each out of 5. In the JSON their keys are always `content`, `communicative`, `organisation`, `language`.

## 2. Files and the private folder

```
~/Documents/johnplusexams-private/
  batches/<pack>/writing/w<batch>/
    wr-c1-w1-01.json                 one paper
    wr-c1-w1-01-student.pdf          the task paper
    wr-c1-w1-01-teacher.pdf          models, comments, plan, language bank, checklist
  seed-<pack>-writing.sql            written by the publisher (first batch)
  seed-<pack>-writing-from-<NN>.sql  written by the publisher (later batches)
  pdfs/<pack>/<id>-student.pdf       written by the publisher, e.g. pdfs/c1/c1-w01-student.pdf
  pdfs/<pack>/<id>-teacher.pdf
```

File names must be exactly `wr-<pack>-w<batch>-<NN>.json`. The publisher sorts the batch by file name and numbers the papers in that order. You never choose the paper id: the first file becomes `<pack>-w01`, or `<pack>-w<sort-start>` with `--sort-start 11` for a later batch.

## 3. The JSON

One file is one paper.

```json
{
  "title": "Cities and green space",
  "tasks": [
    {
      "q": 1, "part": 1, "type": "essay",
      "input": {
        "context": "Your class has attended a panel discussion on ...",
        "question": "Which facilities should receive money from local authorities?",
        "notes": ["museums", "sports centres", "public gardens"],
        "opinions": ["'Museums aren't popular with everybody!'", "'...'", "'...'"]
      },
      "rubric": "Write an essay discussing two of the facilities in your notes. You should explain which facility it is more important for local authorities to give money to, giving reasons in support of your answer.",
      "plan": [
        {"stage": "Introduction", "aim": "Say what the question is about and which two notes you'll discuss."}
      ],
      "bank": [
        {"stage": "Introduction", "phrases": ["It is often said that ...", "..."]}
      ],
      "models": [
        {"band": "top", "text": "First paragraph.\n\nSecond paragraph.",
         "marks": {"content": 5, "communicative": 5, "organisation": 5, "language": 5},
         "comments": {"content": "...", "communicative": "...", "organisation": "...", "language": "..."}},
        {"band": "mid", "text": "...",
         "marks": {"content": 4, "communicative": 3, "organisation": 3, "language": 3},
         "comments": {"content": "...", "communicative": "...", "organisation": "...", "language": "..."},
         "notes": [
           {"quote": "peoples is more interested", "comment": "Subject and verb don't agree.", "fix": "people are more interested"}
         ]}
      ],
      "mistakes": ["Discussing all three notes instead of two."],
      "checklist": {
        "content": ["I discussed two of the three notes.", "I said which one matters more and why."],
        "communicative": ["...", "..."],
        "organisation": ["...", "..."],
        "language": ["...", "..."]
      }
    },
    {"q": 2, "part": 2, "type": "report", "input": {"context": "..."}, "rubric": "Write your report.", "...": "the same fields as question 1"},
    {"q": 3, "part": 2, "type": "review", "...": "..."},
    {"q": 4, "part": 2, "type": "proposal", "...": "..."}
  ]
}
```

The publisher adds these itself, so leave them out (they are overwritten if present): the paper `id`, `pack`, `kind`, `level`, `name` ("Writing paper 3"), `minutes`, each task's `words` range, and each model's `words` count.

### Paper

- `title`: a short theme title for the card on My papers, for example "Cities and green space". It must be different from every published writing paper in the pack. The line under it on the card is made by the publisher from the task types ("Essay, then a report, a review or a proposal").

### Task

| Field | Required | What it is |
|---|---|---|
| `q` | yes | 1 for Part 1; 2, 3 and 4 for Part 2, in order |
| `part` | yes | 1 or 2 |
| `type` | yes | `essay` for question 1; one of the level's Part 2 types otherwise |
| `input` | yes | what the student reads, see below |
| `rubric` | yes | the closing instruction of the task, in the real exam's wording ("Write your report.") |
| `plan` | yes | at least three stages, each with `stage` and `aim` |
| `bank` | yes | the language bank: exactly one group for each plan stage, with the same `stage` names in the same order, and at least three `phrases` in each |
| `models` | yes | exactly two, `top` first and then `mid` |
| `mistakes` | yes | at least three common mistakes for this task, one sentence each |
| `checklist` | yes | the student's self-check: two to four lines for each of the four criteria, written as "I ..." statements they can tick |

The site prints the part headings, "You must answer this question", "Write an answer to one of the questions 2 to 4" and the "Write your answer in 220 to 260 words in an appropriate style" line itself, with the right numbers for the level. Don't repeat them in `rubric`.

### `input`

| Field | Used for | Rule |
|---|---|---|
| `context` | every task | the situation, as one or more paragraphs. For Part 2 this is the whole task text before the closing instruction |
| `question` | B2 and C1 Part 1 (required); optional elsewhere | the essay question |
| `notes` | B2 Part 1: exactly two. C1 Part 1: exactly three | B2: the site adds the third line, "your own idea", itself |
| `opinions` | C1 Part 1: exactly three | the opinions from the discussion, each in single quotes |
| `texts` | C2 Part 1: exactly two | each has a `title` and a `body` |
| `notice` | optional, Part 2 | a boxed advert or announcement the task quotes: `{"title": "...", "body": "..."}` |

### Models

- `band`: `top` is a full-marks or near full-marks answer. `mid` is a mid-range answer, with real mistakes that are typical for the level. Mark each criterion on the official scale: at C1 a 3 for Language allows only occasional errors, and at C2 only slips or errors in rarer words, so most of these get 2.
- `text`: what a candidate would write, as plain text. Paragraphs are separated by a blank line (`\n\n`). A single `\n` is a line break inside a paragraph (for "Dear Ms Hall," or a sign-off). A paragraph that starts with `# ` is a heading, for reports and proposals; the site shows it in bold.
- `marks`: a whole number from 0 to 5 for each criterion. The top model must score more in total than the mid model.
- `comments`: one or two sentences for each criterion, written the way an examiner would comment on this answer.
- `notes` (mid model only, at least four): the examiner's comments on particular places in the answer. `quote` is copied exactly from the model's `text` and must appear there exactly once; `comment` says what is wrong or weak; `fix` (optional) is the corrected wording. The site highlights each quote in the answer and shows the comment beside it.
- The top model must be inside the task's word range. The mid model may be a little outside it if the comments say so.

How words are counted, on the site and by the publisher: every run of characters between spaces that contains a letter or a digit is one word. Headings count. The `# ` marker does not. This is the same count the student sees while typing.

### Text rules

All strings are plain text. In `comments`, `notes`, `aim`, `mistakes` and `checklist` you can mark key language with `**double stars**`, which the site shows in bold. Nothing else: no HTML, no single stars. John's house style applies everywhere: no em dashes or en dashes, no italics, no emojis, contractions are fine, plain English, British spelling. The publisher refuses a file that breaks this.

## 4. PDFs

Two per paper, made by the level's writing skill and placed next to the JSON: `-student.pdf` (the task paper: Part 1 and the three Part 2 tasks) and `-teacher.pdf` (for each task: the plan, the language bank, both models with comments, the common mistakes and the checklist). The publisher copies them to `pdfs/<pack>/<id>-student.pdf` and `-teacher.pdf`. Buyers of the pack can open them from My papers.

## 5. Publishing

Check (writes nothing):

```bash
python3 tools/publish_writing.py --pack c1 --batch ~/Documents/johnplusexams-private/batches/c1/writing/w1 --check
```

Publish:

```bash
python3 tools/publish_writing.py --pack c1 --batch ~/Documents/johnplusexams-private/batches/c1/writing/w1 --private ~/Documents/johnplusexams-private
```

For a later batch add `--sort-start 11`. The seed and the PDFs then go into Supabase the same way as Use of English papers (PAPER-FORMAT.md, section 5, step 3).

No writing paper is loaded into Supabase until John has reviewed the first ones.

## 6. Checklist before publishing

Run `--check` first; it covers the items marked (auto).

- [ ] (auto) The file is named `wr-<pack>-w<batch>-<NN>.json`.
- [ ] (auto) A title, and four tasks numbered 1 to 4: an essay in Part 1 and three different allowed types in Part 2.
- [ ] (auto) Each task's `input` has the fields its level and part need, and a `rubric`.
- [ ] (auto) At least three plan stages, and a language bank group for each one, in the same order.
- [ ] (auto) Two models, `top` then `mid`, each with four marks and four comments; the top model scores more and is inside the word range.
- [ ] (auto) The mid model has at least four `notes`, and every `quote` is found exactly once in its text.
- [ ] (auto) At least three common mistakes; two to four checklist lines for each criterion.
- [ ] (auto) No em or en dashes, no `<i>` or `<em>`, no emojis anywhere.
- [ ] (auto) Both PDFs are next to the JSON.
- [ ] The level skill's own validator passes, including its repeat check across earlier papers.
- [ ] The task wording matches the real exam's style for the level.
- [ ] The mid model's mistakes are ones a real candidate at that level makes, and the marks match the comments.
- [ ] The PDFs open and match the JSON.

## 7. What the site stores, for reference

- `paper_index` has a `kind` column: `uoe` for Use of English papers and `writing` for these. Writing papers are listed in their own section on My papers and never counted with the Use of English papers.
- `papers.data` holds the JSON above plus the fields the publisher adds.
- `practice_drafts` holds each student's text, one row for each paper and question, readable and writable only by that student.
