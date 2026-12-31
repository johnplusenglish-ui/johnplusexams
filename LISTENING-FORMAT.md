# Listening test format for johnplusexams.com

This is the contract for Listening tests at B2, C1 and C2, beside `PAPER-FORMAT.md`, `READING-FORMAT.md`, `WRITING-FORMAT.md` and `SPEAKING-FORMAT.md`. The same ground rules apply: paid tests never go in this repo (no scripts, no audio, no keys), content sessions never edit the site code, and nothing is loaded into Supabase until John has heard and approved it.

The lengths and language figures were measured in December 2026 from official current-format transcripts in John's books: B2 First 5 and First for Schools 2; C1 Advanced 1 to 4; Proficiency 1 and 2 and sample paper 1; and the three handbooks. **The real transcripts are a guide to length, situation and level only. Never copy a script, a question or a situation from one.** Run a seven-word overlap check against them before a test is accepted.

## 1. The papers

About 40 minutes at every level, four parts, every recording heard twice, 30 questions, 1 mark each.

| | B2 First | C1 Advanced | C2 Proficiency |
|---|---|---|---|
| **Part 1** | 8 short extracts, 1 question each, A to C (1 to 8) | 3 extracts, 2 questions each, A to C (1 to 6) | 3 extracts, 2 questions each, A to C (1 to 6) |
| Who speaks | one person or two, about half and half | always two people talking to each other | one person or two |
| **Part 2** | one speaker, 10 sentences to complete (9 to 18) | one speaker, 8 sentences (7 to 14) | one speaker, 9 sentences (7 to 15) |
| **Part 3** | 5 short monologues on one theme, match to A to H (19 to 23) | conversation, 6 questions, A to D (15 to 20) | conversation, 5 questions, A to D (16 to 20) |
| **Part 4** | interview or discussion, 7 questions, A to C (24 to 30) | 5 short monologues, two matching tasks at once, A to H each (21 to 30) | the same as C1 (21 to 30) |

## 2. Length, in words actually spoken

| | B2 | C1 | C2 |
|---|---|---|---|
| Part 1, one extract | 95 to 120 | 180 to 215 | 150 to 230 |
| Part 2 | 640 to 720 | 500 to 570 | 590 to 780 |
| The conversation (B2 Part 4, C1 and C2 Part 3) | 660 to 800 | 720 to 840 | 750 to 880 |
| Each short monologue (B2 Part 3, C1 and C2 Part 4) | 100 to 115 | 105 to 122 | 100 to 135 |

Speed on the official C1 and C2 recordings is about 155 to 175 words a minute. Don't slow it down for B2: B2 is easier because of what is said, not because people speak slowly.

## 3. The language at each level

| Measured | B2 | C1 | C2 |
|---|---|---|---|
| Words in a sentence, short dialogues | 14 to 15 | 14 | 19 |
| Words in a sentence, long monologue | 17 | 19 | 21 |
| Contractions in every 100 words | 3 to 4 | 2.5 to 4 | 1 to 2 |

- **B2:** everyday situations (work, travel, shops, hobbies, study). People say what they feel fairly directly, but in different words from the question. Common phrasal verbs and everyday idioms only. One clear distractor for each wrong option.
- **C1:** two friends or colleagues comparing views. Opinions are hinted at, partly agreed with, then qualified ("That's all very well, but ..."). Attitude and purpose matter more than facts. Natural idiom, a few less common words that the context explains.
- **C2:** ideas, not just experiences: a historian, a critic, a researcher, two specialists who half disagree. The point is often made indirectly, by contrast or irony, and the speaker may give up one position for another. Denser sentences and more precise vocabulary, but still speech, never an essay read aloud.

At every level it must sound like somebody talking: contractions, short replies, a change of mind, the odd "well" or "mind you". No slang that dates quickly, no swearing, no brand names, no real people said to have done things they didn't, British spelling, no dashes or italics. Mix ages, jobs and accents, mostly British and Irish, with some others.

## 4. How the questions work

- The question comes in the order you hear it. The right option says it **in different words**; an option that repeats a striking word from the recording is usually wrong.
- **Every wrong option must be there for a reason**: something the speaker says about something else, something the other speaker thinks, or something true that doesn't answer the question. The key says which.
- One answer only. Have each test solved from the script by somebody who hasn't seen the key, and fix every option they could defend.
- Options are parallel in grammar and close in length. The three or four letters are used about equally.
- It mustn't be possible to answer without the recording.
- Ask about: feeling, attitude, opinion, purpose ("What is she doing when she ...?"), agreement, reason, main point, and detail. In two-person extracts at C1 and C2, include one "both agree" question in most papers.
- **Sentence completion:** the answer is one to three words, heard exactly as written, normally a noun or noun phrase. The sentence around the gap paraphrases the recording. There's at least one tempting wrong word nearby that could fill the gap. No answer needs a spelling that the level wouldn't know. List every other form that should be accepted.
- **Matching:** eight options, five used, three spare, each spare one touched on by at least one speaker. In C1 and C2 Part 4 the two tasks ask about different things (for example why they did it, and how they feel now) and both answers are in the same short monologue, in either order.

## 5. The JSON

One file is one test: `ls-<pack>-l<batch>-<NN>.json`, published as `<pack>-l01` up. It has `title`, `level` and `part1` to `part4`.

```json
{
  "intro": "You hear two friends talking about ...",
  "scene": "Where they are and what's going on, for the voices.",
  "context": "What has just happened, so the first line doesn't sound cold.",
  "speakers": [{"name": "Woman", "voice": "Sulafat", "spare": "Aoede", "accent": "British (RP)", "profile": "...", "pace": "Natural"}],
  "script": [["Woman", "..."], ["Man", "..."]],
  "items": [{"q": 1, "stem": "...", "options": {"A": "...", "B": "...", "C": "..."}, "answer": "B", "evidence": "exact words from the script", "explain": "...", "why": "A: ... C: ..."}]
}
```

- `part1.extracts` is a list of these blocks. `part2`, and the conversation part, are one block each.
- `part2.items` have `before`, `after` and `answer` (a list of accepted forms) instead of options.
- The matching part has `speakers` (five blocks with one script each) and `tasks` (one at B2, two at C1 and C2), each with `lead`, `options` A to H and `items`.
- `evidence` is copied exactly from the script. After checking, the site shows the transcript with it marked.

**Publishing.** `python3 tools/publish_listening.py SOURCE.json <pack>-l01.json --sound FOLDER` checks a test (counts, numbering, every `evidence` in its script, reasons, options, dashes) and writes what the screen reads, without the voice notes. Both files stay in the private folder. The screen is `listening` in `assets/exam.js`; the page is `app/listening.html?id=c1-l01`.

- Finished recordings sit in the private bucket at `<pack>/listening/<id>/`: `p1-1.mp3` up for Part 1, then `p2.mp3`, `p3.mp3`, `p4.mp3`. One file for each part, already joined, with no second hearing: the screen plays it twice.
- With no file for a part, the screen says the recording isn't ready and the questions still work.
- Scores are saved for each part. Listening mistakes don't go to My Mistakes yet.

## 6. The recordings

John makes the voices with Google's Gemini speech model. What we know:

- **Two speakers at most in one recording.** A conversation with a presenter and two guests is made in pieces, so write it so that each stretch uses only two of the three voices, and note the cuts.
- **Voices John likes:** Puck, Charon (men); Sulafat, Aoede, Despina, Autonoe (women). **Not** Iapetus (sounds like a newsreader or a machine), Kore (robotic) or Leda (annoying). In one extract the two voices must be easy to tell apart, so prefer a man and a woman.
- Label lines `Speaker 1:` and `Speaker 2:`, never with names. Give the scene, the sample context, and for each speaker an audio profile, style, pace, accent and voice. Temperature 0.95 to 1.
- Write "normal conversational volume, full clear voice". Never "soft", "quiet" or "breathy": the voice whispers. Accents go in the accent box, never in the spelling.
- Never tell the voice which words matter. A stressed answer gives the question away.
- **Record each piece once.** The announcer, the tone, the pauses and the second hearing are added afterwards, so both hearings are identical, as in the exam.

Pauses on the official recordings. The site gives the reading time itself (`READING` in `assets/exam.js`, and `READ` in `assets/recording.js` for the MP3), so never record it:

| | |
|---|---|
| Before each C1 or C2 Part 1 extract | 15 seconds |
| Before Part 2 | 45 seconds |
| Before C1 Part 3 | 70 seconds |
| Before C2 Part 3, and B2 Part 4 | 60 seconds |
| Before the matching part | 45 seconds at C1 and C2, 30 at B2 |
| Between the two hearings of a long recording | about 10 seconds |

## 7. Checklist

- [ ] Lengths inside the ranges in section 2, and the figures in section 3 about right.
- [ ] Read aloud: nobody would say "that was written down".
- [ ] Every wrong option has its reason, and the key says so.
- [ ] Solved by somebody without the key; every rival answer dealt with.
- [ ] Every `evidence` and every accepted gap answer is in the script word for word.
- [ ] No overlap of seven words or more with any real transcript or any earlier test.
- [ ] Topics not used elsewhere in the same test, and spread across the pack.
- [ ] John has heard it before it's published.
