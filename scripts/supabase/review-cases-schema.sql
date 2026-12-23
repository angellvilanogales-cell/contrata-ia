-- Isolated trial namespace. No grants, reads or writes on canonical tables.
create table public.contrata_ia_review_cases (
  case_id text primary key check (case_id ~ '^EXP-[A-Za-z0-9-]{8,80}$'),
  payload jsonb not null check (jsonb_typeof(payload)='object' and payload->>'caseId'=case_id and octet_length(payload::text)<=5000000),
  saved_at timestamptz not null default now()
);
create table public.contrata_ia_review_evidence (
  session_id uuid primary key,
  case_id text not null references public.contrata_ia_review_cases(case_id),
  template_id text not null unique,
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  byte_length integer not null check (byte_length between 1 and 10000000),
  expected_chunks integer not null check (expected_chunks between 1 and 26),
  metadata jsonb not null,
  finalized boolean not null default false,
  created_at timestamptz not null default now()
);
create index contrata_ia_review_evidence_case_idx on public.contrata_ia_review_evidence(case_id);
create table public.contrata_ia_review_evidence_chunks (
  session_id uuid not null references public.contrata_ia_review_evidence(session_id) on delete cascade,
  chunk_index integer not null check (chunk_index between 0 and 25),
  content_base64 text not null check (octet_length(content_base64)<=524288),
  primary key (session_id,chunk_index)
);
alter table public.contrata_ia_review_cases enable row level security;
alter table public.contrata_ia_review_evidence enable row level security;
alter table public.contrata_ia_review_evidence_chunks enable row level security;
revoke all on public.contrata_ia_review_cases,public.contrata_ia_review_evidence,public.contrata_ia_review_evidence_chunks from public,anon,authenticated;
grant select,insert,update on public.contrata_ia_review_cases to service_role;
grant select,insert,update,delete on public.contrata_ia_review_evidence,public.contrata_ia_review_evidence_chunks to service_role;
