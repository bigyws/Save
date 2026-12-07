-- ============================================================
-- 학부모 방문 QR: Supabase에서 한 번만 실행하는 설정
--
-- ▼▼▼ 아래 세 줄의 '작은따옴표 안 글자'만 바꾸세요 ▼▼▼
-- ============================================================
create temp table if not exists sv_input (school_name text, admin_pw text, guard_pw text);
truncate sv_input;
insert into sv_input values (
  '여기에-학교-이름',          -- 학교 이름        예) '행복초등학교'
  '여기에-관리자-비밀번호',    -- 관리자 비밀번호  예) 'school2026'  (선생님·행정실용)
  '여기에-경비실-비밀번호'     -- 경비실 비밀번호  예) 'gate1234'    (경비실용, 보기만 가능)
);
-- ============================================================
-- ▲▲▲ 여기까지만 바꾸고, 오른쪽 아래 Run 을 누르세요 ▲▲▲
--
-- · 다시 실행해도 괜찮습니다. 등록된 방문은 지워지지 않습니다.
-- · '여기에-…' 를 그대로 둔 항목은 이미 넣어 둔 값이 유지됩니다.
-- · 비밀번호를 비워 둔 채 실행해도 됩니다: 방문 관리 화면을 처음 열 때 '처음 설정' 화면에서 정할 수 있어요.
-- · 주차카드와 같은 Supabase 프로젝트에 실행해도 됩니다 (school 이라는 별도 칸에 저장).
-- ============================================================

create schema if not exists school;
revoke all on schema school from public;

create table if not exists school.settings (k text primary key, v text not null);

create or replace function school.hash(role text, pw text) returns text
language sql immutable as $$
  select encode(sha256(convert_to('school-visit:' || role || ':' || pw, 'UTF8')), 'hex')
$$;

insert into school.settings (k, v)
select 'school_name', trim(school_name) from sv_input
 where trim(school_name) <> '' and school_name <> '여기에-학교-이름'
on conflict (k) do update set v = excluded.v;

insert into school.settings (k, v)
select 'admin_hash', school.hash('admin', admin_pw) from sv_input
 where admin_pw <> '' and admin_pw <> '여기에-관리자-비밀번호'
on conflict (k) do update set v = excluded.v;

insert into school.settings (k, v)
select 'guard_hash', school.hash('guard', guard_pw) from sv_input
 where guard_pw <> '' and guard_pw <> '여기에-경비실-비밀번호'
on conflict (k) do update set v = excluded.v;

-- 경비실 QR에 들어가는 열쇠 (처음 한 번 무작위로 만들고 그대로 유지)
insert into school.settings (k, v)
values ('gate_key', substr(md5(random()::text || clock_timestamp()::text), 1, 12))
on conflict (k) do nothing;

-- 방문 기록은 방문일로부터 이 날수가 지나면 자동으로 지워집니다 (개인정보 보호)
insert into school.settings (k, v) values ('keep_days', '30') on conflict (k) do nothing;

create table if not exists school.visits (
  id            bigserial primary key,
  visit_date    date not null,
  visit_time    text,              -- 예정 시간 (자유 입력, 예: 14:00)
  parent_name   text not null,
  phone         text not null,     -- 숫자만
  student       text,              -- 예: 3학년 2반 김민수
  teacher       text,              -- 만날 분
  purpose       text,              -- 방문 목적
  memo          text,
  created_at    timestamptz not null default now(),
  checked_in_at timestamptz
);
alter table school.visits add column if not exists checked_out_at timestamptz;  -- 퇴실 시각
create index if not exists visits_date_phone on school.visits (visit_date, phone);
alter table school.visits enable row level security;  -- 직접 읽기·쓰기 막음 (아래 함수로만)

-- 등록되지 않은 번호로 QR을 찍은 기록 (경비실 화면에 보임)
create table if not exists school.gate_log (
  id    bigserial primary key,
  at    timestamptz not null default now(),
  phone text not null,
  ok    boolean not null
);
alter table school.gate_log enable row level security;

-- 비밀번호 잠금 (5번 틀리면 10분)
create table if not exists school.auth_fails (
  role       text primary key,
  fails      int not null default 0,
  lock_until timestamptz
);
alter table school.auth_fails enable row level security;
alter table school.settings enable row level security;

-- ---------- 내부 도우미 ----------
create or replace function school.setting(name text) returns text
language sql stable security definer set search_path = '' as $$
  select v from school.settings where k = name
$$;

create or replace function school.today() returns date
language sql stable as $$ select (now() at time zone 'Asia/Seoul')::date $$;

create or replace function school.digits(t text) returns text
language sql immutable as $$ select regexp_replace(coalesce(t, ''), '\D', '', 'g') $$;

create or replace function school.phone_ok(d text) returns boolean
language sql immutable as $$ select d ~ '^(01\d{8,9}|02\d{7,8}|0[3-9]\d{8,9}|050\d{8,9})$' $$;

create or replace function school.mask(n text) returns text
language sql immutable as $$
  select case
    when n is null or char_length(trim(n)) = 0 then ''
    when char_length(trim(n)) = 1 then trim(n)
    when char_length(trim(n)) = 2 then left(trim(n), 1) || '*'
    else left(trim(n), 1) || repeat('*', char_length(trim(n)) - 2) || right(trim(n), 1) end
$$;

-- 학생 칸에서 마지막 단어(이름)만 가리기: "3학년 2반 김민수" → "3학년 2반 김*수"
create or replace function school.mask_student(s text) returns text
language sql immutable as $$
  select case when s is null or trim(s) = '' then ''
    else regexp_replace(trim(s), '(\S+)$', '') || school.mask(substring(trim(s) from '(\S+)$')) end
$$;

create or replace function school.clip(t text, n int) returns text
language sql immutable as $$ select nullif(left(trim(coalesce(t, '')), n), '') $$;

-- 비밀번호 확인: 'admin' / 'guard' 를 돌려주고, 틀리면 'BAD_PW' / 'LOCKED'
create or replace function school.who(p_pw text) returns text
language plpgsql security definer set search_path = '' as $$
declare f school.auth_fails; r text;
begin
  select * into f from school.auth_fails where role = 'any';
  if found and f.lock_until is not null and f.lock_until > now() then return 'LOCKED'; end if;
  if school.hash('admin', coalesce(p_pw, '')) = school.setting('admin_hash')
     and school.setting('admin_hash') <> school.hash('admin', '여기에-관리자-비밀번호') then r := 'admin';
  elsif school.hash('guard', coalesce(p_pw, '')) = school.setting('guard_hash')
     and school.setting('guard_hash') <> school.hash('guard', '여기에-경비실-비밀번호') then r := 'guard';
  end if;
  if r is null then
    insert into school.auth_fails (role, fails) values ('any', 1)
    on conflict (role) do update
      set fails      = case when school.auth_fails.fails + 1 >= 5 then 0 else school.auth_fails.fails + 1 end,
          lock_until = case when school.auth_fails.fails + 1 >= 5 then now() + interval '10 minutes'
                            else school.auth_fails.lock_until end;
    return 'BAD_PW';
  end if;
  update school.auth_fails set fails = 0, lock_until = null where role = 'any' and fails > 0;
  return r;
end $$;

create or replace function school.cleanup() returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from school.visits
   where visit_date < school.today() - coalesce(school.setting('keep_days'), '30')::int;
  delete from school.gate_log where at < now() - interval '7 days';
end $$;

create or replace function school.visit_json(v school.visits) returns json
language sql stable as $$
  select json_build_object('id', v.id, 'date', v.visit_date, 'time', v.visit_time,
    'name', v.parent_name, 'phone', v.phone, 'student', v.student, 'teacher', v.teacher,
    'purpose', v.purpose, 'memo', v.memo,
    'checked_in', to_char(v.checked_in_at at time zone 'Asia/Seoul', 'HH24:MI'),
    'checked_out', to_char(v.checked_out_at at time zone 'Asia/Seoul', 'HH24:MI'))
$$;

-- ---------- 페이지가 부르는 함수 (모두 {ok: true/false, ...}) ----------

-- 로그인: 역할, 학교 이름, (관리자만) 경비실 QR 열쇠
create or replace function public.sv_login(p_pw text) returns json
language plpgsql security definer set search_path = '' as $$
declare r text := school.who(p_pw);
begin
  if r not in ('admin', 'guard') then return json_build_object('ok', false, 'error', r); end if;
  return json_build_object('ok', true, 'role', r, 'school', school.setting('school_name'),
    'gate_key', case when r = 'admin' then school.setting('gate_key') end,
    'today', school.today());
end $$;

-- 날짜별 방문 목록 (관리자·경비실). 오늘이면 등록 안 된 번호로 찍은 기록도 함께
create or replace function public.sv_list(p_pw text, p_date date) returns json
language plpgsql security definer set search_path = '' as $$
declare r text := school.who(p_pw); d date := coalesce(p_date, school.today());
begin
  if r not in ('admin', 'guard') then return json_build_object('ok', false, 'error', r); end if;
  perform school.cleanup();
  return json_build_object('ok', true, 'date', d, 'today', school.today(),
    'visits', coalesce((select json_agg(school.visit_json(v)
                          order by v.visit_time nulls last, v.id)
                          from school.visits v where v.visit_date = d), '[]'::json),
    'misses', case when d = school.today() then coalesce((
        select json_agg(json_build_object('phone', g.phone,
                 'at', to_char(g.at at time zone 'Asia/Seoul', 'HH24:MI')) order by g.at desc)
          from (select * from school.gate_log
                 where not ok and at >= (school.today()::timestamp at time zone 'Asia/Seoul')
                 order by at desc limit 30) g), '[]'::json) else '[]'::json end);
end $$;

-- 방문 등록·고치기 (관리자만). p_id 가 없으면 새로 등록
create or replace function public.sv_save(p_pw text, p_id bigint, p_date date, p_time text,
  p_name text, p_phone text, p_student text, p_teacher text, p_purpose text, p_memo text) returns json
language plpgsql security definer set search_path = '' as $$
declare r text := school.who(p_pw); d text := school.digits(p_phone); new_id bigint;
begin
  if r <> 'admin' then return json_build_object('ok', false, 'error', case when r = 'guard' then 'NO_RIGHT' else r end); end if;
  if p_date is null then return json_build_object('ok', false, 'error', 'BAD_DATE'); end if;
  if school.clip(p_name, 30) is null then return json_build_object('ok', false, 'error', 'NO_NAME'); end if;
  if not school.phone_ok(d) then return json_build_object('ok', false, 'error', 'BAD_PHONE'); end if;
  if p_id is null then
    insert into school.visits (visit_date, visit_time, parent_name, phone, student, teacher, purpose, memo)
    values (p_date, school.clip(p_time, 20), school.clip(p_name, 30), d, school.clip(p_student, 40),
            school.clip(p_teacher, 30), school.clip(p_purpose, 60), school.clip(p_memo, 200))
    returning id into new_id;
  else
    update school.visits
       set visit_date = p_date, visit_time = school.clip(p_time, 20), parent_name = school.clip(p_name, 30),
           phone = d, student = school.clip(p_student, 40), teacher = school.clip(p_teacher, 30),
           purpose = school.clip(p_purpose, 60), memo = school.clip(p_memo, 200)
     where id = p_id returning id into new_id;
    if new_id is null then return json_build_object('ok', false, 'error', 'NOT_FOUND'); end if;
  end if;
  return json_build_object('ok', true, 'id', new_id);
end $$;

-- 방문 지우기 (관리자만)
create or replace function public.sv_delete(p_pw text, p_id bigint) returns json
language plpgsql security definer set search_path = '' as $$
declare r text := school.who(p_pw);
begin
  if r <> 'admin' then return json_build_object('ok', false, 'error', case when r = 'guard' then 'NO_RIGHT' else r end); end if;
  delete from school.visits where id = p_id;
  return json_build_object('ok', true);
end $$;

-- 입실 표시 되돌리기·직접 표시 (관리자·경비실): 학부모가 폰이 없을 때 경비실에서 직접 승인
create or replace function public.sv_mark(p_pw text, p_id bigint, p_in boolean) returns json
language plpgsql security definer set search_path = '' as $$
declare r text := school.who(p_pw);
begin
  if r not in ('admin', 'guard') then return json_build_object('ok', false, 'error', r); end if;
  update school.visits
     set checked_in_at  = case when p_in then coalesce(checked_in_at, now()) end,
         checked_out_at = case when p_in then checked_out_at end
   where id = p_id;
  return json_build_object('ok', true);
end $$;

-- 퇴실 표시·되돌리기 (관리자·경비실)
create or replace function public.sv_mark_out(p_pw text, p_id bigint, p_out boolean) returns json
language plpgsql security definer set search_path = '' as $$
declare r text := school.who(p_pw);
begin
  if r not in ('admin', 'guard') then return json_build_object('ok', false, 'error', r); end if;
  update school.visits
     set checked_out_at = case when p_out then coalesce(checked_out_at, now()) end,
         checked_in_at  = case when p_out then coalesce(checked_in_at, now()) else checked_in_at end
   where id = p_id;
  return json_build_object('ok', true);
end $$;

-- 학부모 화면에 보여 줄 오늘 방문 (이름 일부 가림)
create or replace function school.gate_rows(d text, t date) returns json
language sql stable security definer set search_path = '' as $$
  select json_agg(json_build_object(
           'name', school.mask(v.parent_name), 'student', school.mask_student(v.student),
           'teacher', v.teacher, 'purpose', v.purpose, 'time', v.visit_time,
           'checked_in', to_char(v.checked_in_at at time zone 'Asia/Seoul', 'HH24:MI'),
           'checked_out', to_char(v.checked_out_at at time zone 'Asia/Seoul', 'HH24:MI'))
         order by v.visit_time nulls last, v.id)
    from school.visits v where v.visit_date = t and v.phone = d
$$;

-- 학부모가 경비실 QR을 찍고 번호를 넣었을 때 (누구나, 단 QR 열쇠가 맞아야 함)
--   mode = 'in'       : 방금 입실 → 승인 화면
--          'inside'   : 이미 입실해 있음 → 퇴실할지 묻기
--          'left'     : 이미 퇴실함
create or replace function public.sv_checkin(p_key text, p_phone text) returns json
language plpgsql security definer set search_path = '' as $$
declare d text := school.digits(p_phone); t date := school.today(); misses int; nxt date; rows json;
        n_new int; n_inside int; mode text;
begin
  if coalesce(p_key, '') <> school.setting('gate_key') then return json_build_object('ok', false, 'error', 'BAD_KEY'); end if;
  if not school.phone_ok(d) then return json_build_object('ok', false, 'error', 'BAD_PHONE'); end if;
  -- 번호를 마구 넣어 보는 장난 막기: 10분 동안 틀린 번호가 30번을 넘으면 잠시 쉼
  select count(*) into misses from school.gate_log where not ok and at > now() - interval '10 minutes';
  if misses >= 30 then return json_build_object('ok', false, 'error', 'BUSY'); end if;

  update school.visits set checked_in_at = now()
   where visit_date = t and phone = d and checked_in_at is null;
  get diagnostics n_new = row_count;
  select count(*) into n_inside from school.visits
   where visit_date = t and phone = d and checked_in_at is not null and checked_out_at is null;

  rows := school.gate_rows(d, t);
  insert into school.gate_log (phone, ok) values (d, rows is not null);

  if rows is null then
    select min(visit_date) into nxt from school.visits where phone = d and visit_date > t;
    return json_build_object('ok', false, 'error', case when nxt is null then 'NOT_FOUND' else 'OTHER_DAY' end,
                             'date', nxt, 'school', school.setting('school_name'));
  end if;
  mode := case when n_new > 0 then 'in' when n_inside > 0 then 'inside' else 'left' end;
  return json_build_object('ok', true, 'mode', mode, 'school', school.setting('school_name'), 'today', t, 'visits', rows);
end $$;

-- 학부모가 나갈 때 "퇴실하기"를 눌렀을 때
create or replace function public.sv_checkout(p_key text, p_phone text) returns json
language plpgsql security definer set search_path = '' as $$
declare d text := school.digits(p_phone); t date := school.today(); n int;
begin
  if coalesce(p_key, '') <> school.setting('gate_key') then return json_build_object('ok', false, 'error', 'BAD_KEY'); end if;
  if not school.phone_ok(d) then return json_build_object('ok', false, 'error', 'BAD_PHONE'); end if;
  update school.visits set checked_out_at = now()
   where visit_date = t and phone = d and checked_in_at is not null and checked_out_at is null;
  get diagnostics n = row_count;
  if n = 0 and school.gate_rows(d, t) is null then return json_build_object('ok', false, 'error', 'NOT_FOUND'); end if;
  return json_build_object('ok', true, 'school', school.setting('school_name'), 'today', t, 'visits', school.gate_rows(d, t));
end $$;

-- 경비실 QR 안내 (누구나): 열쇠가 맞는지와 학교 이름만
create or replace function public.sv_gate(p_key text) returns json
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(p_key, '') <> school.setting('gate_key') then return json_build_object('ok', false, 'error', 'BAD_KEY'); end if;
  return json_build_object('ok', true, 'school', school.setting('school_name'));
end $$;

-- 설치 상태 (누구나): 처음 설정이 필요한지
create or replace function public.sv_status() returns json
language plpgsql security definer set search_path = '' as $$
begin
  return json_build_object('ok', true, 'needs_setup', school.setting('admin_hash') is null,
                           'school', school.setting('school_name'));
end $$;

-- 처음 설정 (관리자 비밀번호가 아직 없을 때 한 번만): 학교 이름·관리자·경비실 비밀번호 정하기
create or replace function public.sv_setup(p_school text, p_admin text, p_guard text) returns json
language plpgsql security definer set search_path = '' as $$
begin
  if school.clip(p_school, 40) is null then return json_build_object('ok', false, 'error', 'NO_SCHOOL'); end if;
  if char_length(coalesce(p_admin, '')) < 6 then return json_build_object('ok', false, 'error', 'SHORT_ADMIN'); end if;
  if char_length(coalesce(p_guard, '')) < 4 then return json_build_object('ok', false, 'error', 'SHORT_GUARD'); end if;
  if p_admin = p_guard then return json_build_object('ok', false, 'error', 'SAME_PW'); end if;
  insert into school.settings (k, v) values ('admin_hash', school.hash('admin', p_admin)) on conflict (k) do nothing;
  if not found then return json_build_object('ok', false, 'error', 'ALREADY'); end if;
  insert into school.settings (k, v) values ('guard_hash', school.hash('guard', p_guard))
  on conflict (k) do update set v = excluded.v;
  insert into school.settings (k, v) values ('school_name', school.clip(p_school, 40))
  on conflict (k) do update set v = excluded.v;
  return json_build_object('ok', true);
end $$;

-- 학교 이름·비밀번호 바꾸기 (관리자만). 빈 칸은 그대로 둠
create or replace function public.sv_change(p_pw text, p_school text, p_new_admin text, p_new_guard text) returns json
language plpgsql security definer set search_path = '' as $$
declare r text := school.who(p_pw);
begin
  if r <> 'admin' then return json_build_object('ok', false, 'error', case when r = 'guard' then 'NO_RIGHT' else r end); end if;
  if coalesce(p_new_admin, '') <> '' and char_length(p_new_admin) < 6 then return json_build_object('ok', false, 'error', 'SHORT_ADMIN'); end if;
  if coalesce(p_new_guard, '') <> '' and char_length(p_new_guard) < 4 then return json_build_object('ok', false, 'error', 'SHORT_GUARD'); end if;
  -- 관리자와 경비실 비밀번호가 같아지지 않게
  if coalesce(p_new_admin, '') <> '' and (p_new_admin = p_new_guard
       or (coalesce(p_new_guard, '') = '' and school.hash('guard', p_new_admin) = school.setting('guard_hash'))) then
    return json_build_object('ok', false, 'error', 'SAME_PW'); end if;
  if coalesce(p_new_guard, '') <> '' and coalesce(p_new_admin, '') = ''
     and school.hash('admin', p_new_guard) = school.setting('admin_hash') then
    return json_build_object('ok', false, 'error', 'SAME_PW'); end if;
  if school.clip(p_school, 40) is not null then
    update school.settings set v = school.clip(p_school, 40) where k = 'school_name';
    if not found then insert into school.settings (k, v) values ('school_name', school.clip(p_school, 40)); end if;
  end if;
  if coalesce(p_new_admin, '') <> '' then update school.settings set v = school.hash('admin', p_new_admin) where k = 'admin_hash'; end if;
  if coalesce(p_new_guard, '') <> '' then
    insert into school.settings (k, v) values ('guard_hash', school.hash('guard', p_new_guard))
    on conflict (k) do update set v = excluded.v;
  end if;
  return json_build_object('ok', true);
end $$;

-- 권한: 내부 도우미는 막고, 페이지용 함수만 공개
revoke all on all functions in schema school from public;
revoke all on function public.sv_login(text), public.sv_list(text, date),
  public.sv_save(text, bigint, date, text, text, text, text, text, text, text),
  public.sv_delete(text, bigint), public.sv_mark(text, bigint, boolean), public.sv_mark_out(text, bigint, boolean),
  public.sv_checkin(text, text), public.sv_checkout(text, text), public.sv_gate(text),
  public.sv_status(), public.sv_setup(text, text, text), public.sv_change(text, text, text, text) from public;
grant execute on function public.sv_login(text), public.sv_list(text, date),
  public.sv_save(text, bigint, date, text, text, text, text, text, text, text),
  public.sv_delete(text, bigint), public.sv_mark(text, bigint, boolean), public.sv_mark_out(text, bigint, boolean),
  public.sv_checkin(text, text), public.sv_checkout(text, text), public.sv_gate(text),
  public.sv_status(), public.sv_setup(text, text, text), public.sv_change(text, text, text, text) to anon, authenticated;

-- 페이지가 새 함수를 바로 찾도록 알림
notify pgrst, 'reload schema';

-- 설정 결과 확인: 아래 표에 '예' 가 세 개 나오면 성공입니다
select coalesce(school.setting('school_name'), '(아직 없음)') as "학교 이름",
       case when school.setting('admin_hash') is not null then '예' else '아직 - 방문 관리 화면의 처음 설정에서 정하세요' end as "관리자 비밀번호 설정됨",
       case when school.setting('guard_hash') is not null then '예' else '아직 - 방문 관리 화면의 처음 설정에서 정하세요' end as "경비실 비밀번호 설정됨",
       case when to_regprocedure('public.sv_login(text)') is not null then '예' else '아니요' end as "프로그램 설치됨";
