"""What's different on the B2, C1 and C2 pages. The shared wording is in src/level_template.html and build.py joins them."""

SHARED_DESC = "10 full {name} practice tests with instant marking and an explanation for every answer, plus a free test and a free guide to the exam."

LEVELS = {
    "b2": dict(
        name="B2 First", path="b2-first/index.html", guide="b2-first-guide.pdf", pages=12,
        q=dict(n=8, before="When the last song is over, the audience are", after="to a bowl of hot soup, made from the vegetables that weren't used.", options=["offered", "given", "presented", "treated"], answer="D",
               fill="treated", why="To <b>treat someone to</b> something nice is to give it to them as a present. 'to a bowl' is the clue."),
        r_parts=7, r_time="1 hour 15 minutes", w_time="1 hour 20 minutes", s_time="14 minutes",
        w_what="An essay, then an article, email, letter, report or review", w_words="140 to 190 words each",
        s_what="Questions, two photos to compare, a task with a partner and a discussion",
        r_marks="52 questions",
        score="You need 160 on the exam's scale. From 160 to 172 is a Grade C, from 173 to 179 is a Grade B, and 180 or more is a Grade A, with a certificate that says C1. You don't have to pass every paper, because your result is an average."),
    "c1": dict(
        name="C1 Advanced", path="c1-use-of-english/index.html", guide="c1-advanced-guide.pdf", pages=13,
        q=dict(n=3, before="Young crows that had never seen the trap joined in, which suggests that the birds had", after="the information to their young.", options=["taken in", "put off", "carried out", "passed on"], answer="D",
               fill="passed on", why="To <b>pass on</b> information is to give it to someone else. 'to their young' is the clue."),
        r_parts=8, r_time="1 hour 30 minutes", w_time="1 hour 30 minutes", s_time="15 minutes",
        w_what="An essay, then an email, letter, proposal, report or review", w_words="220 to 260 words each",
        s_what="Questions, two photos to compare from a set of three, a task with a partner and a discussion",
        r_marks="56 questions",
        score="You need 180 on the exam's scale. From 180 to 192 is a Grade C, from 193 to 199 is a Grade B, and 200 or more is a Grade A, with a certificate that says C2. You don't have to pass every paper, because your result is an average."),
    "c2": dict(
        name="C2 Proficiency", path="c2-proficiency/index.html", guide="c2-proficiency-guide.pdf", pages=12,
        q=dict(n=7, before="People who can", after="the urge to fill every spare moment find more opportunities to plan ahead.", options=["resist", "refuse", "reject", "deny"], answer="A",
               fill="resist", why="To <b>resist the urge</b> to do something is to stop yourself doing it, although you want to. 'the urge to' is the clue."),
        r_parts=7, r_time="1 hour 30 minutes", w_time="1 hour 30 minutes", s_time="16 minutes",
        w_what="An essay about two short texts, then an article, letter, report or review", w_words="240 to 280 words, then 280 to 320",
        s_what="Questions, a task about pictures with a partner, and a two-minute talk with a discussion",
        r_marks="53 questions",
        score="You need 200 on the exam's scale. From 200 to 212 is a Grade C, from 213 to 219 is a Grade B, and 220 or more is a Grade A. You don't have to pass every paper, because your result is an average."),
}
