-- Ενεργοποίηση της επέκτασης pgvector για AI Embeddings
create extension if not exists vector;

-- 1. Πίνακας αποθήκευσης σημειώσεων PDF (3072 διαστάσεις για gemini-embedding-001)
create table if not exists documents (
  id bigserial primary key,
  content text,
  metadata jsonb,
  embedding vector(3072)
);

-- Συνάρτηση αναζήτησης ομοιότητας (RAG)
create or replace function match_documents (
  query_embedding vector(3072),
  match_count int default 5,
  filter jsonb default '{}'
) returns table (
  id bigint,
  content text,
  metadata jsonb,
  similarity float
)
language plpgsql
as $$
#variable_conflict use_column
begin
  return query
  select
    id,
    content,
    metadata,
    1 - (documents.embedding <=> query_embedding) as similarity
  from documents
  where metadata @> filter
  order by documents.embedding <=> query_embedding
  limit match_count;
end;
$$;

-- 2. Πίνακας μηνυμάτων Live Study Room ανά μάθημα
create table if not exists study_messages (
  id bigserial primary key,
  course_name text not null,
  sender_name text not null,
  message text not null,
  created_at timestamptz default now()
);

-- 3. Πίνακας προφίλ φοιτητών & Live Peer Matching
create table if not exists student_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text not null,
  department text default 'Πληροφορική',
  semester text default '3ο Εξάμηνο',
  active_course text default 'Αντικειμενοστρεφής Προγραμματισμός',
  last_seen timestamptz default now()
);

-- Ρυθμίσεις δικαιωμάτων για το MVP
alter table documents disable row level security;
alter table study_messages disable row level security;
alter table student_profiles disable row level security;

grant usage on schema public to anon, authenticated, service_role;
grant all on table documents to anon, authenticated, service_role;
grant all on sequence documents_id_seq to anon, authenticated, service_role;
grant all on table study_messages to anon, authenticated, service_role;
grant all on sequence study_messages_id_seq to anon, authenticated, service_role;
grant all on table student_profiles to anon, authenticated, service_role;