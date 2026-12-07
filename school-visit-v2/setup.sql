-- ============================================================
-- 학부모 방문 신청 (새 버전): Supabase에서 실행하는 설정
--
--  흐름: ① 학부모가 직접 방문 신청 → ② 학교(관리자)가 승인
--        ③ 경비실은 승인된 방문을 확인 → ④ 학부모는 경비실 QR + 폰 뒷자리 4자리로 입실·퇴실
--
-- · 원본(school 칸)과 따로 school2 라는 칸에 저장합니다. 원본 프로그램과 데이터는 건드리지 않습니다.
-- · 원본이 이미 설치되어 있으면 학교 이름·관리자/경비실 비밀번호를 그대로 가져옵니다.
--   (원본이 없으면 방문 관리 화면을 처음 열 때 '처음 설정' 화면에서 정하면 됩니다.)
-- · 다시 실행해도 괜찮습니다. 신청·등록된 방문은 지워지지 않습니다.
-- ============================================================

create schema if not exists school2;
revoke all on schema school2 from public;

create table if not exists school2.settings (k text primary key, v text not null);
alter table school2.settings enable row level security;

create or replace function school2.hash(role text, pw text) returns text
language sql immutable as $$
  select encode(sha256(convert_to('school-visit:' || role || ':' || pw, 'UTF8')), 'hex')
$$;

-- 원본에서 학교 이름·비밀번호 가져오기 (새 버전에 아직 없을 때만)
do $$
begin
  if to_regclass('school.settings') is not null then
    insert into school2.settings (k, v)
    select k, v from school.settings where k in ('school_name', 'admin_hash', 'guard_hash', 'keep_days')
    on conflict (k) do nothing;
  end if;
end $$;

-- 경비실 QR 열쇠, 학부모 신청 링크 열쇠 (처음 한 번 무작위로 만들고 그대로 유지)
insert into school2.settings (k, v)
values ('gate_key',  substr(md5(random()::text || clock_timestamp()::text), 1, 12)),
       ('apply_key', substr(md5(clock_timestamp()::text || random()::text), 1, 12)),
       ('keep_days', '30')
on conflict (k) do nothing;

create table if not exists school2.visits (
  id             bigserial primary key,
  status         text not null default 'pending',   -- pending(승인 대기) / approved(승인) / rejected(반려)
  source         text not null default 'parent',    -- parent(학부모 신청) / school(학교 등록)
  visit_date     date not null,
  visit_time     text,
  parent_name    text not null,
  phone          text not null,      -- 숫자만
  relation       text,               -- 학생과의 관계 (어머니, 아버지 …)
  student        text,               -- 예: 3학년 2반 김민수
  teacher        text,               -- 만날 분
  purpose        text,               -- 방문 목적
  detail         text,               -- 자세한 내용
  car            text,               -- 차량 번호
  companions     int not null default 0,  -- 함께 오는 사람 수
  memo           text,               -- 학교 메모 (경비실에 보임)
  reject_reason  text,
  decided_at     timestamptz,
  created_at     timestamptz not null default now(),
  checked_in_at  timestamptz,
  checked_out_at timestamptz
);
create index if not exists v2_date on school2.visits (visit_date, status);
create index if not exists v2_phone on school2.visits (phone);
alter table school2.visits enable row level security;

create table if not exists school2.gate_log (
  id    bigserial primary key,
  at    timestamptz not null default now(),
  phone text not null,      -- 넣은 뒷자리 4자리
  ok    boolean not null
);
alter table school2.gate_log enable row level security;

create table if not exists school2.auth_fails (
  role       text primary key,
  fails      int not null default 0,
  lock_until timestamptz
);
alter table school2.auth_fails enable row level security;

-- ---------- 내부 도우미 ----------
create or replace function school2.setting(name text) returns text
language sql stable security definer set search_path = '' as $$
  select v from school2.settings where k = name
$$;

create or replace function school2.today() returns date
language sql stable as $$ select (now() at time zone 'Asia/Seoul')::date $$;

create or replace function school2.digits(t text) returns text
language sql immutable as $$ select regexp_replace(coalesce(t, ''), '\D', '', 'g') $$;

create or replace function school2.phone_ok(d text) returns boolean
language sql immutable as $$ select d ~ '^(01\d{8,9}|02\d{7,8}|0[3-9]\d{8,9}|050\d{8,9})$' $$;

create or replace function school2.mask(n text) returns text
language sql immutable as $$
  select case
    when n is null or char_length(trim(n)) = 0 then ''
    when char_length(trim(n)) = 1 then trim(n)
    when char_length(trim(n)) = 2 then left(trim(n), 1) || '*'
    else left(trim(n), 1) || repeat('*', char_length(trim(n)) - 2) || right(trim(n), 1) end
$$;

create or replace function school2.mask_student(s text) returns text
language sql immutable as $$
  select case when s is null or trim(s) = '' then ''
    else regexp_replace(trim(s), '(\S+)$', '') || school2.mask(substring(trim(s) from '(\S+)$')) end
$$;

create or replace function school2.clip(t text, n int) returns text
language sql immutable as $$ select nullif(left(trim(coalesce(t, '')), n), '') $$;

create or replace function school2.who(p_pw text) returns text
language plpgsql security definer set search_path = '' as $$
declare f school2.auth_fails; r text;
begin
  select * into f from school2.auth_fails where role = 'any';
  if found and f.lock_until is not null and f.lock_until > now() then return 'LOCKED'; end if;
  if school2.hash('admin', coalesce(p_pw, '')) = school2.setting('admin_hash') then r := 'admin';
  elsif school2.hash('guard', coalesce(p_pw, '')) = school2.setting('guard_hash') then r := 'guard';
  end if;
  if r is null then
    insert into school2.auth_fails (role, fails) values ('any', 1)
    on conflict (role) do update
      set fails      = case when school2.auth_fails.fails + 1 >= 5 then 0 else school2.auth_fails.fails + 1 end,
          lock_until = case when school2.auth_fails.fails + 1 >= 5 then now() + interval '10 minutes'
                            else school2.auth_fails.lock_until end;
    return 'BAD_PW';
  end if;
  update school2.auth_fails set fails = 0, lock_until = null where role = 'any' and fails > 0;
  return r;
end $$;

create or replace function school2.cleanup() returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from school2.visits
   where visit_date < school2.today() - coalesce(school2.setting('keep_days'), '30')::int;
  delete from school2.gate_log where at < now() - interval '7 days';
end $$;

create or replace function school2.visit_json(v school2.visits) returns json
language sql stable as $$
  select json_build_object('id', v.id, 'status', v.status, 'source', v.source,
    'date', v.visit_date, 'time', v.visit_time,
    'name', v.parent_name, 'phone', v.phone, 'relation', v.relation, 'student', v.student,
    'teacher', v.teacher, 'purpose', v.purpose, 'detail', v.detail, 'car', v.car,
    'companions', v.companions, 'memo', v.memo, 'reason', v.reject_reason,
    'created', to_char(v.created_at at time zone 'Asia/Seoul', 'MM/DD HH24:MI'),
    'checked_in', to_char(v.checked_in_at at time zone 'Asia/Seoul', 'HH24:MI'),
    'checked_out', to_char(v.checked_out_at at time zone 'Asia/Seoul', 'HH24:MI'))
$$;

create or replace function school2.err(e text) returns json
language sql immutable as $$ select json_build_object('ok', false, 'error', e) $$;

-- =================== 학부모: 방문 신청 ===================

-- 신청 화면 열 때: 링크가 맞는지와 학교 이름
create or replace function public.sv2_apply_info(p_key text) returns json
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(p_key, '') <> school2.setting('apply_key') then return school2.err('BAD_KEY'); end if;
  return json_build_object('ok', true, 'school', school2.setting('school_name'), 'today', school2.today());
end $$;

-- 방문 신청 (승인 대기로 들어감)
create or replace function public.sv2_apply(p_key text, p_date date, p_time text, p_name text, p_phone text,
  p_relation text, p_student text, p_teacher text, p_purpose text, p_detail text, p_car text, p_companions int) returns json
language plpgsql security definer set search_path = '' as $$
declare d text := school2.digits(p_phone); t date := school2.today(); n int; new_id bigint;
begin
  if coalesce(p_key, '') <> school2.setting('apply_key') then return school2.err('BAD_KEY'); end if;
  if p_date is null or p_date < t or p_date > t + 60 then return school2.err('BAD_DATE'); end if;
  if school2.clip(p_name, 30) is null then return school2.err('NO_NAME'); end if;
  if not school2.phone_ok(d) then return school2.err('BAD_PHONE'); end if;
  if school2.clip(p_student, 40) is null then return school2.err('NO_STUDENT'); end if;
  if school2.clip(p_purpose, 60) is null then return school2.err('NO_PURPOSE'); end if;
  -- 장난 신청 막기: 한 번호로 아직 지나지 않은 신청은 5건까지, 학교 전체 1시간에 100건까지
  select count(*) into n from school2.visits where phone = d and visit_date >= t and status <> 'rejected';
  if n >= 5 then return school2.err('TOO_MANY'); end if;
  select count(*) into n from school2.visits where source = 'parent' and created_at > now() - interval '1 hour';
  if n >= 100 then return school2.err('BUSY'); end if;
  insert into school2.visits (status, source, visit_date, visit_time, parent_name, phone, relation, student,
                              teacher, purpose, detail, car, companions)
  values ('pending', 'parent', p_date, school2.clip(p_time, 20), school2.clip(p_name, 30), d,
          school2.clip(p_relation, 20), school2.clip(p_student, 40), school2.clip(p_teacher, 30),
          school2.clip(p_purpose, 60), school2.clip(p_detail, 300), school2.clip(p_car, 20),
          greatest(0, least(coalesce(p_companions, 0), 9)))
  returning id into new_id;
  return json_build_object('ok', true, 'id', new_id);
end $$;

-- 내 신청 확인 (휴대폰 번호로): 오늘 이후 신청 목록과 승인 상태
create or replace function public.sv2_my(p_key text, p_phone text) returns json
language plpgsql security definer set search_path = '' as $$
declare d text := school2.digits(p_phone);
begin
  if coalesce(p_key, '') <> school2.setting('apply_key') then return school2.err('BAD_KEY'); end if;
  if not school2.phone_ok(d) then return school2.err('BAD_PHONE'); end if;
  return json_build_object('ok', true, 'today', school2.today(), 'list', coalesce((
    select json_agg(json_build_object('id', v.id, 'status', v.status, 'date', v.visit_date, 'time', v.visit_time,
             'name', school2.mask(v.parent_name), 'student', school2.mask_student(v.student),
             'teacher', v.teacher, 'purpose', v.purpose, 'reason', v.reject_reason,
             'checked_in', to_char(v.checked_in_at at time zone 'Asia/Seoul', 'HH24:MI'),
             'checked_out', to_char(v.checked_out_at at time zone 'Asia/Seoul', 'HH24:MI'))
           order by v.visit_date, v.visit_time nulls last, v.id)
      from school2.visits v where v.phone = d and v.visit_date >= school2.today()), '[]'::json));
end $$;

-- 신청 취소 (학부모, 입실 전까지)
create or replace function public.sv2_cancel(p_key text, p_phone text, p_id bigint) returns json
language plpgsql security definer set search_path = '' as $$
declare d text := school2.digits(p_phone);
begin
  if coalesce(p_key, '') <> school2.setting('apply_key') then return school2.err('BAD_KEY'); end if;
  delete from school2.visits where id = p_id and phone = d and checked_in_at is null;
  if not found then return school2.err('NOT_FOUND'); end if;
  return json_build_object('ok', true);
end $$;

-- =================== 학교(관리자)·경비실 ===================

create or replace function public.sv2_login(p_pw text) returns json
language plpgsql security definer set search_path = '' as $$
declare r text := school2.who(p_pw);
begin
  if r not in ('admin', 'guard') then return school2.err(r); end if;
  return json_build_object('ok', true, 'role', r, 'school', school2.setting('school_name'),
    'gate_key',  case when r = 'admin' then school2.setting('gate_key') end,
    'apply_key', case when r = 'admin' then school2.setting('apply_key') end,
    'today', school2.today());
end $$;

-- 날짜별 목록. 관리자는 모든 상태 + 승인 대기 전체, 경비실은 승인된 방문만
create or replace function public.sv2_list(p_pw text, p_date date) returns json
language plpgsql security definer set search_path = '' as $$
declare r text := school2.who(p_pw); d date := coalesce(p_date, school2.today()); t date := school2.today();
begin
  if r not in ('admin', 'guard') then return school2.err(r); end if;
  perform school2.cleanup();
  return json_build_object('ok', true, 'date', d, 'today', t,
    'visits', coalesce((select json_agg(school2.visit_json(v) order by v.visit_time nulls last, v.id)
                          from school2.visits v
                         where v.visit_date = d and (r = 'admin' or v.status = 'approved')), '[]'::json),
    'pending', case when r = 'admin' then coalesce((select json_agg(school2.visit_json(v)
                          order by v.visit_date, v.visit_time nulls last, v.id)
                          from school2.visits v where v.status = 'pending' and v.visit_date >= t), '[]'::json)
                    else '[]'::json end,
    'misses', case when d = t then coalesce((
        select json_agg(json_build_object('phone', g.phone,
                 'at', to_char(g.at at time zone 'Asia/Seoul', 'HH24:MI')) order by g.at desc)
          from (select * from school2.gate_log
                 where not ok and at >= (t::timestamp at time zone 'Asia/Seoul')
                 order by at desc limit 30) g), '[]'::json) else '[]'::json end);
end $$;

-- 승인 / 반려 (관리자만)
create or replace function public.sv2_decide(p_pw text, p_id bigint, p_ok boolean, p_reason text) returns json
language plpgsql security definer set search_path = '' as $$
declare r text := school2.who(p_pw);
begin
  if r <> 'admin' then return school2.err(case when r = 'guard' then 'NO_RIGHT' else r end); end if;
  update school2.visits
     set status = case when p_ok then 'approved' else 'rejected' end,
         reject_reason = case when p_ok then null else school2.clip(p_reason, 100) end,
         decided_at = now(),
         checked_in_at = case when p_ok then checked_in_at end,
         checked_out_at = case when p_ok then checked_out_at end
   where id = p_id;
  if not found then return school2.err('NOT_FOUND'); end if;
  return json_build_object('ok', true);
end $$;

-- 학교에서 직접 등록·고치기 (관리자만). 직접 등록은 바로 승인 상태
drop function if exists public.sv2_save(text, bigint, date, text, text, text, text, text, text, text);
create or replace function public.sv2_save(p_pw text, p_id bigint, p_date date, p_time text,
  p_name text, p_phone text, p_relation text, p_student text, p_teacher text, p_purpose text,
  p_detail text, p_car text, p_companions int, p_memo text) returns json
language plpgsql security definer set search_path = '' as $$
declare r text := school2.who(p_pw); d text := school2.digits(p_phone); new_id bigint;
        comp int := greatest(0, least(coalesce(p_companions, 0), 9));
begin
  if r <> 'admin' then return school2.err(case when r = 'guard' then 'NO_RIGHT' else r end); end if;
  if p_date is null then return school2.err('BAD_DATE'); end if;
  if school2.clip(p_name, 30) is null then return school2.err('NO_NAME'); end if;
  if not school2.phone_ok(d) then return school2.err('BAD_PHONE'); end if;
  if p_id is null then
    insert into school2.visits (status, source, visit_date, visit_time, parent_name, phone, relation, student, teacher,
                                purpose, detail, car, companions, memo, decided_at)
    values ('approved', 'school', p_date, school2.clip(p_time, 20), school2.clip(p_name, 30), d,
            school2.clip(p_relation, 20), school2.clip(p_student, 40), school2.clip(p_teacher, 30),
            school2.clip(p_purpose, 60), school2.clip(p_detail, 300), school2.clip(p_car, 20), comp,
            school2.clip(p_memo, 200), now())
    returning id into new_id;
  else
    update school2.visits
       set visit_date = p_date, visit_time = school2.clip(p_time, 20), parent_name = school2.clip(p_name, 30),
           phone = d, relation = school2.clip(p_relation, 20), student = school2.clip(p_student, 40),
           teacher = school2.clip(p_teacher, 30), purpose = school2.clip(p_purpose, 60),
           detail = school2.clip(p_detail, 300), car = school2.clip(p_car, 20), companions = comp,
           memo = school2.clip(p_memo, 200)
     where id = p_id returning id into new_id;
    if new_id is null then return school2.err('NOT_FOUND'); end if;
  end if;
  return json_build_object('ok', true, 'id', new_id);
end $$;

create or replace function public.sv2_delete(p_pw text, p_id bigint) returns json
language plpgsql security definer set search_path = '' as $$
declare r text := school2.who(p_pw);
begin
  if r <> 'admin' then return school2.err(case when r = 'guard' then 'NO_RIGHT' else r end); end if;
  delete from school2.visits where id = p_id;
  return json_build_object('ok', true);
end $$;

-- 경비실·관리자가 직접 입실 표시 (승인된 방문만)
create or replace function public.sv2_mark(p_pw text, p_id bigint, p_in boolean) returns json
language plpgsql security definer set search_path = '' as $$
declare r text := school2.who(p_pw);
begin
  if r not in ('admin', 'guard') then return school2.err(r); end if;
  update school2.visits
     set checked_in_at  = case when p_in then coalesce(checked_in_at, now()) end,
         checked_out_at = case when p_in then checked_out_at end
   where id = p_id and status = 'approved';
  return json_build_object('ok', true);
end $$;

create or replace function public.sv2_mark_out(p_pw text, p_id bigint, p_out boolean) returns json
language plpgsql security definer set search_path = '' as $$
declare r text := school2.who(p_pw);
begin
  if r not in ('admin', 'guard') then return school2.err(r); end if;
  update school2.visits
     set checked_out_at = case when p_out then coalesce(checked_out_at, now()) end,
         checked_in_at  = case when p_out then coalesce(checked_in_at, now()) else checked_in_at end
   where id = p_id and status = 'approved';
  return json_build_object('ok', true);
end $$;

-- =================== 경비실 QR: 뒷자리 4자리로 입실·퇴실 ===================

-- 학부모 화면에 보여 줄 오늘 승인된 방문 (이름 일부 가림)
create or replace function school2.gate_rows(d text, t date) returns json
language sql stable security definer set search_path = '' as $$
  select json_agg(json_build_object(
           'name', school2.mask(v.parent_name), 'student', school2.mask_student(v.student),
           'teacher', v.teacher, 'purpose', v.purpose, 'time', v.visit_time,
           'companions', v.companions, 'car', v.car,
           'checked_in', to_char(v.checked_in_at at time zone 'Asia/Seoul', 'HH24:MI'),
           'checked_out', to_char(v.checked_out_at at time zone 'Asia/Seoul', 'HH24:MI'))
         order by v.visit_time nulls last, v.id)
    from school2.visits v where v.visit_date = t and v.phone = d and v.status = 'approved'
$$;

-- 뒷자리 4자리(+ 여러 명이면 고른 방문 번호)로 오늘 승인된 방문의 전화번호 찾기
--   돌려주는 값: 전화번호 / 'CHOOSE'(같은 뒷자리가 여러 명) / null(없음)
create or replace function school2.find_phone(l text, p_pick bigint) returns text
language plpgsql stable security definer set search_path = '' as $$
declare t date := school2.today(); d text; n int;
begin
  if p_pick is not null then
    select phone into d from school2.visits
     where id = p_pick and visit_date = t and status = 'approved' and right(phone, 4) = l;
    return d;
  end if;
  select count(distinct phone), min(phone) into n, d from school2.visits
   where visit_date = t and status = 'approved' and right(phone, 4) = l;
  if n > 1 then return 'CHOOSE'; end if;
  return d;
end $$;

-- 같은 뒷자리가 여러 명일 때 고를 목록 (이름 가림)
create or replace function school2.choices(l text) returns json
language sql stable security definer set search_path = '' as $$
  select json_agg(x order by x->>'time' nulls last) from (
    select json_build_object('pick', min(v.id), 'name', school2.mask(min(v.parent_name)),
             'student', school2.mask_student(min(v.student)), 'time', min(v.visit_time)) x
      from school2.visits v
     where v.visit_date = school2.today() and v.status = 'approved' and right(v.phone, 4) = l
     group by v.phone) s
$$;

--   mode = 'in' : 방금 입실 → 승인 화면 / 'inside' : 이미 입실 → 퇴실할지 묻기 / 'left' : 이미 퇴실
create or replace function public.sv2_checkin(p_key text, p_last4 text, p_pick bigint) returns json
language plpgsql security definer set search_path = '' as $$
declare l text := school2.digits(p_last4); t date := school2.today(); d text; misses int; st text; nxt date;
        n_new int; n_inside int; rows json;
begin
  if coalesce(p_key, '') <> school2.setting('gate_key') then return school2.err('BAD_KEY'); end if;
  if char_length(l) <> 4 then return school2.err('BAD_LAST4'); end if;
  -- 아무 숫자나 넣어 보는 장난 막기: 10분 동안 틀린 번호가 30번을 넘으면 잠시 쉼
  select count(*) into misses from school2.gate_log where not ok and at > now() - interval '10 minutes';
  if misses >= 30 then return school2.err('BUSY'); end if;

  d := school2.find_phone(l, p_pick);
  if d = 'CHOOSE' then
    return json_build_object('ok', false, 'error', 'CHOOSE', 'choices', school2.choices(l),
                             'school', school2.setting('school_name'));
  end if;
  if d is null then
    insert into school2.gate_log (phone, ok) values (l, false);
    -- 승인 전이거나 반려된 신청이면 알려 주기
    select status into st from school2.visits
     where visit_date = t and right(phone, 4) = l and status <> 'approved'
     order by (status = 'pending') desc limit 1;
    if st is not null then
      return json_build_object('ok', false, 'error', case when st = 'pending' then 'PENDING' else 'REJECTED' end,
                               'school', school2.setting('school_name'));
    end if;
    select min(visit_date) into nxt from school2.visits
     where right(phone, 4) = l and visit_date > t and status = 'approved';
    return json_build_object('ok', false, 'error', case when nxt is null then 'NOT_FOUND' else 'OTHER_DAY' end,
                             'date', nxt, 'school', school2.setting('school_name'));
  end if;

  update school2.visits set checked_in_at = now()
   where visit_date = t and phone = d and status = 'approved' and checked_in_at is null;
  get diagnostics n_new = row_count;
  select count(*) into n_inside from school2.visits
   where visit_date = t and phone = d and status = 'approved' and checked_in_at is not null and checked_out_at is null;
  insert into school2.gate_log (phone, ok) values (l, true);
  rows := school2.gate_rows(d, t);
  return json_build_object('ok', true,
    'mode', case when n_new > 0 then 'in' when n_inside > 0 then 'inside' else 'left' end,
    'pick', (select min(id) from school2.visits where visit_date = t and phone = d and status = 'approved'),
    'school', school2.setting('school_name'), 'today', t, 'visits', rows);
end $$;

create or replace function public.sv2_checkout(p_key text, p_last4 text, p_pick bigint) returns json
language plpgsql security definer set search_path = '' as $$
declare l text := school2.digits(p_last4); t date := school2.today(); d text;
begin
  if coalesce(p_key, '') <> school2.setting('gate_key') then return school2.err('BAD_KEY'); end if;
  d := school2.find_phone(l, p_pick);
  if d is null or d = 'CHOOSE' then return school2.err('NOT_FOUND'); end if;
  update school2.visits set checked_out_at = now()
   where visit_date = t and phone = d and status = 'approved' and checked_in_at is not null and checked_out_at is null;
  return json_build_object('ok', true, 'school', school2.setting('school_name'), 'today', t,
                           'visits', school2.gate_rows(d, t));
end $$;

create or replace function public.sv2_gate(p_key text) returns json
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(p_key, '') <> school2.setting('gate_key') then return school2.err('BAD_KEY'); end if;
  return json_build_object('ok', true, 'school', school2.setting('school_name'));
end $$;

-- =================== 설치·설정 ===================

create or replace function public.sv2_status() returns json
language plpgsql security definer set search_path = '' as $$
begin
  return json_build_object('ok', true, 'needs_setup', school2.setting('admin_hash') is null,
                           'school', school2.setting('school_name'));
end $$;

create or replace function public.sv2_setup(p_school text, p_admin text, p_guard text) returns json
language plpgsql security definer set search_path = '' as $$
begin
  if school2.clip(p_school, 40) is null then return school2.err('NO_SCHOOL'); end if;
  if char_length(coalesce(p_admin, '')) < 6 then return school2.err('SHORT_ADMIN'); end if;
  if char_length(coalesce(p_guard, '')) < 4 then return school2.err('SHORT_GUARD'); end if;
  if p_admin = p_guard then return school2.err('SAME_PW'); end if;
  insert into school2.settings (k, v) values ('admin_hash', school2.hash('admin', p_admin)) on conflict (k) do nothing;
  if not found then return school2.err('ALREADY'); end if;
  insert into school2.settings (k, v) values ('guard_hash', school2.hash('guard', p_guard))
  on conflict (k) do update set v = excluded.v;
  insert into school2.settings (k, v) values ('school_name', school2.clip(p_school, 40))
  on conflict (k) do update set v = excluded.v;
  return json_build_object('ok', true);
end $$;

create or replace function public.sv2_change(p_pw text, p_school text, p_new_admin text, p_new_guard text) returns json
language plpgsql security definer set search_path = '' as $$
declare r text := school2.who(p_pw);
begin
  if r <> 'admin' then return school2.err(case when r = 'guard' then 'NO_RIGHT' else r end); end if;
  if coalesce(p_new_admin, '') <> '' and char_length(p_new_admin) < 6 then return school2.err('SHORT_ADMIN'); end if;
  if coalesce(p_new_guard, '') <> '' and char_length(p_new_guard) < 4 then return school2.err('SHORT_GUARD'); end if;
  if coalesce(p_new_admin, '') <> '' and (p_new_admin = p_new_guard
       or (coalesce(p_new_guard, '') = '' and school2.hash('guard', p_new_admin) = school2.setting('guard_hash'))) then
    return school2.err('SAME_PW'); end if;
  if coalesce(p_new_guard, '') <> '' and coalesce(p_new_admin, '') = ''
     and school2.hash('admin', p_new_guard) = school2.setting('admin_hash') then
    return school2.err('SAME_PW'); end if;
  if school2.clip(p_school, 40) is not null then
    insert into school2.settings (k, v) values ('school_name', school2.clip(p_school, 40))
    on conflict (k) do update set v = excluded.v;
  end if;
  if coalesce(p_new_admin, '') <> '' then update school2.settings set v = school2.hash('admin', p_new_admin) where k = 'admin_hash'; end if;
  if coalesce(p_new_guard, '') <> '' then
    insert into school2.settings (k, v) values ('guard_hash', school2.hash('guard', p_new_guard))
    on conflict (k) do update set v = excluded.v;
  end if;
  return json_build_object('ok', true);
end $$;

-- 권한: 내부 도우미는 막고, 페이지용 함수만 공개
revoke all on all functions in schema school2 from public;
do $$
declare f text;
begin
  foreach f in array array[
    'sv2_apply_info(text)', 'sv2_apply(text, date, text, text, text, text, text, text, text, text, text, int)',
    'sv2_my(text, text)', 'sv2_cancel(text, text, bigint)',
    'sv2_login(text)', 'sv2_list(text, date)', 'sv2_decide(text, bigint, boolean, text)',
    'sv2_save(text, bigint, date, text, text, text, text, text, text, text, text, text, int, text)', 'sv2_delete(text, bigint)',
    'sv2_mark(text, bigint, boolean)', 'sv2_mark_out(text, bigint, boolean)',
    'sv2_checkin(text, text, bigint)', 'sv2_checkout(text, text, bigint)', 'sv2_gate(text)',
    'sv2_status()', 'sv2_setup(text, text, text)', 'sv2_change(text, text, text, text)']
  loop
    execute format('revoke all on function public.%s from public', f);
    execute format('grant execute on function public.%s to anon, authenticated', f);
  end loop;
end $$;

notify pgrst, 'reload schema';

select coalesce(school2.setting('school_name'), '(아직 없음)') as "학교 이름",
       case when school2.setting('admin_hash') is not null then '예' else '아직 - 방문 관리 화면의 처음 설정에서 정하세요' end as "관리자 비밀번호 설정됨",
       case when school2.setting('guard_hash') is not null then '예' else '아직 - 방문 관리 화면의 처음 설정에서 정하세요' end as "경비실 비밀번호 설정됨",
       case when to_regprocedure('public.sv2_login(text)') is not null then '예' else '아니요' end as "새 버전 설치됨";
