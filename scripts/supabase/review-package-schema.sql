-- One latest reviewed ZIP per isolated case, never a published administrative package.
create table public.contrata_ia_review_packages (
  case_id text primary key references public.contrata_ia_review_cases(case_id),
  commit_sha text not null check (commit_sha ~ '^[0-9a-f]{40}$'),
  snapshot_sha text not null check (snapshot_sha ~ '^[0-9a-f]{64}$'),
  selection_sha text not null check (selection_sha ~ '^[0-9a-f]{64}$'),
  package_sha text not null check (package_sha ~ '^[0-9a-f]{64}$'),
  file_name text not null check(length(file_name)<=240),
  content_base64 text not null check(octet_length(content_base64)<=5592408),
  byte_length integer not null check(byte_length between 1 and 4194304),
  saved_at timestamptz not null default now()
);
alter table public.contrata_ia_review_packages enable row level security;
revoke all on public.contrata_ia_review_packages from public,anon,authenticated;
grant select,insert,update on public.contrata_ia_review_packages to service_role;
