-- 1. Ενεργοποίηση της επέκτασης pgvector για AI Embeddings
create extension if not exists vector;

-- 2. Πίνακας αποθήκευσης σημειώσεων PDF (3072 διαστάσεις για gemini-embedding-001)
create table if not exists public.documents (
  id bigserial primary key,
  content text,
  metadata jsonb,
  embedding vector(3072)
);

-- Συνάρτηση αναζήτησης ομοιότητας (RAG)
create or replace function public.match_documents (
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
  from public.documents
  where metadata @> filter
  order by documents.embedding <=> query_embedding
  limit match_count;
end;
$$;

-- 3. Πίνακας μηνυμάτων Live Study Room ανά μάθημα
create table if not exists public.study_messages (
  id bigserial primary key,
  course_name text not null,
  sender_name text not null,
  message text not null,
  created_at timestamptz default now()
);

-- 4. Πίνακας προφίλ φοιτητών & Live Peer Matching
create table if not exists public.student_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text not null,
  department text default 'Πληροφορική',
  semester text default '3ο Εξάμηνο',
  active_course text default 'Αντικειμενοστρεφής Προγραμματισμός',
  last_seen timestamptz default now()
);

-- 5. Ρυθμίσεις δικαιωμάτων (Permissions) για το MVP
alter table public.documents disable row level security;
alter table public.study_messages disable row level security;
alter table public.student_profiles disable row level security;

grant usage on schema public to anon, authenticated, service_role;
grant all on table public.documents to anon, authenticated, service_role;
grant all on sequence public.documents_id_seq to anon, authenticated, service_role;
grant all on table public.study_messages to anon, authenticated, service_role;
grant all on sequence public.study_messages_id_seq to anon, authenticated, service_role;
grant all on table public.student_profiles to anon, authenticated, service_role;

-- 6. Αυτόματο Trigger: Δημιουργεί προφίλ στο student_profiles σε κάθε νέα εγγραφή
create or replace function public.handle_new_student()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.student_profiles (id, email, full_name, department, semester, active_course, last_seen)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)),
    coalesce(new.raw_user_meta_data->>'department', 'Πληροφορική'),
    coalesce(new.raw_user_meta_data->>'semester', '3ο Εξάμηνο'),
    'Αντικειμενοστρεφής Προγραμματισμός',
    now()
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_student();