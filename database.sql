-- Jalankan seluruh file ini sekali di Supabase > SQL Editor

-- TABEL & RELASI
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  email text,
  role text not null default 'user' check (role in ('user','admin'))
);
create table public.books (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  author text not null,
  category text not null,
  description text,
  cover_url text,
  pdf_url text,
  published_year int check (published_year between 1000 and 2100),
  created_at timestamptz not null default now()
);
create table public.favorites (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  book_id uuid not null references public.books(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (user_id, book_id)
);
create table public.reading_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  book_id uuid not null references public.books(id) on delete cascade,
  read_at timestamptz not null default now(),
  unique (user_id, book_id)
);

-- INDEX (user_id sudah tercakup oleh unique)
create index on public.books (created_at desc);
create index on public.books (category);
create index on public.favorites (book_id);
create index on public.reading_history (book_id);

-- FUNGSI & TRIGGER
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name, email)
  values (new.id, new.raw_user_meta_data->>'full_name', new.email);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
for each row execute function public.handle_new_user();

-- Akun yang sudah ada sebelum SQL ini dijalankan
insert into public.profiles (id, email) select id, email from auth.users;

create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

create function public.popular_books() returns setof public.books
language sql stable security definer set search_path = '' as $$
  select b.* from public.books b
  join public.reading_history h on h.book_id = b.id
  group by b.id order by count(*) desc limit 4;
$$;

-- HAK AKSES (pengguna tidak bisa mengubah role sendiri)
revoke all on public.profiles, public.books, public.favorites, public.reading_history from anon, authenticated;
grant select on public.books to anon, authenticated;
grant insert, update, delete on public.books to authenticated;
grant select on public.profiles to authenticated;
grant update (full_name) on public.profiles to authenticated;
grant select, insert, update, delete on public.favorites, public.reading_history to authenticated;
grant execute on function public.is_admin(), public.popular_books() to anon, authenticated;

-- ROW LEVEL SECURITY
alter table public.profiles enable row level security;
alter table public.books enable row level security;
alter table public.favorites enable row level security;
alter table public.reading_history enable row level security;

create policy "lihat profil" on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_admin());
create policy "ubah profil sendiri" on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());
create policy "baca buku" on public.books for select using (true);
create policy "admin kelola buku" on public.books for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "favorit sendiri" on public.favorites for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "riwayat sendiri" on public.reading_history for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- STORAGE: cover publik, PDF privat (hanya pengguna login)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('covers', 'covers', true, 2097152, array['image/jpeg','image/png','image/webp']),
  ('pdfs', 'pdfs', false, 20971520, array['application/pdf']);
create policy "admin kelola file" on storage.objects for all to authenticated
  using (bucket_id in ('covers','pdfs') and public.is_admin())
  with check (bucket_id in ('covers','pdfs') and public.is_admin());
create policy "pengguna baca pdf" on storage.objects for select to authenticated
  using (bucket_id = 'pdfs');

-- DATA CONTOH (memakai PDF uji publik)
insert into public.books (title, author, category, description, published_year, pdf_url)
select t, a, c, d, y, 'https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf'
from (values
  ('Dasar Pemrograman Web','Tim Contoh','Teknologi','Pengantar HTML, CSS, dan JavaScript.',2024),
  ('Mengenal Database','Tim Contoh','Teknologi','Konsep tabel, relasi, dan query.',2023),
  ('Jejak Nusantara','Penulis Contoh','Sejarah','Ringkasan sejarah untuk data uji.',2021),
  ('Sains Sehari-hari','Penulis Contoh','Sains','Penjelasan fenomena di sekitar kita.',2022),
  ('Cerita dari Tepi Sungai','Penulis Contoh','Fiksi','Kumpulan cerita fiktif.',2020)
) as s(t,a,c,d,y);
