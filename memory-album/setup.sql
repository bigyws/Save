-- 우리들의 추억 앨범: Supabase 한 번만 실행하는 설정
-- 1) 아래 '여기에-비밀번호' 를 우리끼리 쓸 앨범 비밀번호로 바꾸세요 (한글도 됩니다).
-- 2) Supabase 대시보드 > SQL Editor 에 통째로 붙여넣고 Run 을 누르세요.

create or replace function album_ok() returns boolean
language sql stable as $$
  select coalesce(current_setting('request.headers', true)::json->>'x-album-key', '')
       = encode(sha256(convert_to('여기에-비밀번호', 'UTF8')), 'hex')
$$;
grant execute on function album_ok() to anon;

create table if not exists memories (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  path text not null,
  poster text,
  kind text not null check (kind in ('image','video')),
  caption text,
  date date,
  place text,
  frame text,
  w int,
  h int,
  author text
);
alter table memories enable row level security;
drop policy if exists "album read" on memories;
drop policy if exists "album add" on memories;
drop policy if exists "album delete" on memories;
create policy "album read" on memories for select to anon using (album_ok());
create policy "album add" on memories for insert to anon with check (album_ok());
create policy "album delete" on memories for delete to anon using (album_ok());
grant select, insert, delete on memories to anon;

-- 사진·동영상 보관함 (파일 하나 최대 50MB)
insert into storage.buckets (id, name, public, file_size_limit)
values ('album', 'album', true, 52428800)
on conflict (id) do update set public = true, file_size_limit = 52428800;

drop policy if exists "album upload" on storage.objects;
drop policy if exists "album see" on storage.objects;
drop policy if exists "album remove" on storage.objects;
create policy "album upload" on storage.objects for insert to anon with check (bucket_id = 'album');
create policy "album see" on storage.objects for select to anon using (bucket_id = 'album');
create policy "album remove" on storage.objects for delete to anon using (bucket_id = 'album');

-- 비밀번호를 나중에 바꾸려면 맨 위 함수(create or replace function ...)만 다시 실행하면 됩니다.
