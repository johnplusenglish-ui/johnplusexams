-- johnplusexams database. Run once in the Supabase SQL editor of the NEW project.
-- Who can read what is decided here, not in the website: the anon key in config.js is public.

-- Packs a person has paid for. Written only by the Stripe webhook (service role).
create table if not exists entitlements (
  id bigint generated always as identity primary key,
  email text not null,
  product text not null,              -- the pack, e.g. 'c1' (older 'c1-student' / 'c1-teacher' rows still count)
  expires_at timestamptz not null,
  order_id text unique,
  created_at timestamptz not null default now()
);
create index if not exists entitlements_email on entitlements (lower(email));

-- The list of papers in each pack (no questions here, safe to show to signed-in users).
create table if not exists paper_index (
  id text primary key,                -- 'c1-01'
  pack text not null,                 -- 'c1'
  title text not null,
  topics text,
  sort int not null default 0,
  pdf_student text,                   -- path in the private 'pdfs' bucket
  pdf_teacher text
);

-- The papers themselves (the paid content).
create table if not exists papers (
  id text primary key references paper_index(id) on delete cascade,
  pack text not null,
  data jsonb not null
);

-- Every part a student checks.
create table if not exists attempts (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  paper_id text not null,
  part text not null,
  score int not null,
  max int not null,
  created_at timestamptz not null default now()
);
create index if not exists attempts_user on attempts (user_id);

-- Every question a student got wrong, until they get it right.
create table if not exists mistakes (
  user_id uuid not null references auth.users(id) on delete cascade,
  paper_id text not null,
  part text not null,
  q int not null,
  given text,
  resolved boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, paper_id, q)
);

-- Does the signed-in person have an active pack whose product belongs to this pack?
create or replace function has_pack(p text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from entitlements e
    where lower(e.email) = lower(auth.jwt() ->> 'email')
      and e.expires_at > now()
      and split_part(e.product, '-', 1) = p
  );
$$;
create or replace function has_teacher(p text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from entitlements e
    where lower(e.email) = lower(auth.jwt() ->> 'email')
      and e.expires_at > now()
      and e.product = p || '-teacher'
  );
$$;

alter table entitlements enable row level security;
alter table paper_index enable row level security;
alter table papers enable row level security;
alter table attempts enable row level security;
alter table mistakes enable row level security;

drop policy if exists "own entitlements" on entitlements;
create policy "own entitlements" on entitlements for select to authenticated
  using (lower(email) = lower(auth.jwt() ->> 'email'));

drop policy if exists "index for buyers" on paper_index;
create policy "index for buyers" on paper_index for select to authenticated using (has_pack(pack));

drop policy if exists "papers for buyers" on papers;
create policy "papers for buyers" on papers for select to authenticated using (has_pack(pack));

drop policy if exists "own attempts read" on attempts;
create policy "own attempts read" on attempts for select to authenticated using (user_id = auth.uid());
drop policy if exists "own attempts write" on attempts;
create policy "own attempts write" on attempts for insert to authenticated with check (user_id = auth.uid() and has_pack(split_part(paper_id, '-', 1)));

drop policy if exists "own mistakes" on mistakes;
create policy "own mistakes" on mistakes for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid() and has_pack(split_part(paper_id, '-', 1)));

-- Private bucket for the PDFs. Folder = pack ('c1/c1-01-student.pdf'). One pack price unlocks every PDF in it.
insert into storage.buckets (id, name, public) values ('pdfs', 'pdfs', false) on conflict (id) do nothing;
drop policy if exists "pdfs for buyers" on storage.objects;
create policy "pdfs for buyers" on storage.objects for select to authenticated
  using (
    bucket_id = 'pdfs'
    and has_pack((storage.foldername(name))[1])
  );

-- ---------- Review mode (added December 2026) ----------
-- The people who check papers before they go out. Add a person in the SQL editor:
--   insert into reviewers (email) values ('name@example.com');
-- A reviewer can open every paper in review mode and keep notes on what needs changing.
create table if not exists reviewers (email text primary key);
alter table reviewers enable row level security;
drop policy if exists "am i a reviewer" on reviewers;
create policy "am i a reviewer" on reviewers for select to authenticated
  using (lower(email) = lower(auth.jwt() ->> 'email'));

create or replace function is_reviewer() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from reviewers r where lower(r.email) = lower(auth.jwt() ->> 'email'));
$$;

-- One row for each question marked for changing; q = 0 is the paper as a whole ('done' = checked).
create table if not exists review_notes (
  paper_id text not null,
  q int not null,
  part text not null default '',
  status text not null default 'flag',
  note text not null default '',
  updated_at timestamptz not null default now(),
  primary key (paper_id, q)
);
alter table review_notes enable row level security;
drop policy if exists "review notes for reviewers" on review_notes;
create policy "review notes for reviewers" on review_notes for all to authenticated
  using (is_reviewer()) with check (is_reviewer());

-- Reviewers can read every paper without buying it.
drop policy if exists "index for buyers" on paper_index;
create policy "index for buyers" on paper_index for select to authenticated using (has_pack(pack) or is_reviewer());
drop policy if exists "papers for buyers" on papers;
create policy "papers for buyers" on papers for select to authenticated using (has_pack(pack) or is_reviewer());

-- ---------- Writing, speaking and reading papers (added December 2026) ----------
-- kind: 'uoe' (Use of English), 'writing', 'speaking' or 'reading'.
-- live: a new paper is loaded with live = false, so only reviewers can open it. Buyers see it once it is switched on:
--   update paper_index set live = true where pack = 'c1' and kind = 'writing';
-- Upload a paper's PDFs only when it goes live: the storage rule below is by folder and does not know about live.
alter table paper_index add column if not exists kind text not null default 'uoe';
alter table paper_index add column if not exists live boolean not null default true;

drop policy if exists "index for buyers" on paper_index;
create policy "index for buyers" on paper_index for select to authenticated
  using ((live and has_pack(pack)) or is_reviewer());
drop policy if exists "papers for buyers" on papers;
create policy "papers for buyers" on papers for select to authenticated
  using ((has_pack(pack) and exists (select 1 from paper_index i where i.id = papers.id and i.live)) or is_reviewer());

-- What a student writes in a writing paper (and, later, their self-check in a speaking test).
-- One row for each paper and question; q = 0 is the paper's own row (timer, chosen Part 2 question).
create table if not exists practice_drafts (
  user_id uuid not null references auth.users(id) on delete cascade,
  paper_id text not null,
  q int not null,
  body text not null default '' check (char_length(body) <= 20000),
  words int not null default 0,
  finished_at timestamptz,
  self jsonb,
  meta jsonb,
  updated_at timestamptz not null default now(),
  primary key (user_id, paper_id, q)
);
alter table practice_drafts enable row level security;
drop policy if exists "own drafts" on practice_drafts;
create policy "own drafts" on practice_drafts for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and (has_pack(split_part(paper_id, '-', 1)) or is_reviewer()));
