-- ============================================================
-- 선물용 주차 카드: Supabase에서 한 번만 실행하는 설정
--
-- 1) 아래 '여기에-봇-토큰' 을 BotFather에게 받은 알림 봇 토큰으로 바꾸세요.
--    (선물받은 분들이 모두 이 봇 하나로 알림을 받습니다)
-- 2) Supabase 대시보드 > SQL Editor > New query 에 통째로 붙여넣고 Run 을 누르세요.
-- 3) 다시 실행해도 괜찮습니다. 등록된 카드는 지워지지 않습니다.
--    토큰을 이미 넣었다면 '여기에-봇-토큰' 그대로 실행해도 기존 토큰이 유지됩니다.
-- ============================================================

create extension if not exists http with schema extensions;

create schema if not exists parking;
revoke all on schema parking from public;

create table if not exists parking.settings (k text primary key, v text not null);
insert into parking.settings (k, v) values ('bot_token', '여기에-봇-토큰')
on conflict (k) do update set v = excluded.v where excluded.v <> '여기에-봇-토큰';
insert into parking.settings (k, v) values
  ('tg_base',   'https://api.telegram.org'),
  ('site',      'https://bigyws.github.io/Save/parking/')
on conflict (k) do update set v = excluded.v;
delete from parking.settings where k = 'bot_name'; -- 봇이 바뀌었을 수 있으니 다시 확인

-- 텔레그램을 부르는 동안 기다리는 시간 (기본 3초는 짧아서 15초로)
alter role anon set statement_timeout = '15s';
alter role authenticated set statement_timeout = '15s';
notify pgrst, 'reload config';

create table if not exists parking.cards (
  id         text primary key check (id ~ '^[a-z0-9]{8,16}$'),
  created_at timestamptz not null default now(),
  pin_hash   text not null,
  pin_fails  int not null default 0,
  pin_lock   timestamptz,
  plate      text,
  phone      text,
  note       text,
  chat_id    bigint,
  last_alert timestamptz
);
alter table parking.cards enable row level security; -- 직접 읽기·쓰기 막음 (아래 함수로만)

-- 응급 정보 (선택): 응급 버튼을 누른 사람에게만 보여줌
alter table parking.cards
  add column if not exists blood_owner    text,
  add column if not exists blood_child    text,
  add column if not exists ice_phone      text,
  add column if not exists medical        text,
  add column if not exists last_emergency timestamptz;

-- ---------- 내부 도우미 ----------
create or replace function parking.setting(name text) returns text
language sql stable security definer set search_path = '' as $$
  select v from parking.settings where k = name
$$;

create or replace function parking.tg(method text, body jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r jsonb;
begin
  perform extensions.http_set_curlopt('CURLOPT_TIMEOUT', '6');
  select (extensions.http_post(
            parking.setting('tg_base') || '/bot' || parking.setting('bot_token') || '/' || method,
            body::text, 'application/json')).content::jsonb
    into r;
  return coalesce(r, '{"ok":false}'::jsonb);
exception when others then
  return jsonb_build_object('ok', false, 'description', sqlerrm);
end $$;

create or replace function parking.bot_name() returns text
language plpgsql security definer set search_path = '' as $$
declare n text; r jsonb;
begin
  n := parking.setting('bot_name');
  if n is null then
    r := parking.tg('getMe', '{}'::jsonb);
    n := r->'result'->>'username';
    if n is not null then
      insert into parking.settings (k, v) values ('bot_name', n) on conflict (k) do update set v = excluded.v;
    end if;
  end if;
  return n;
end $$;

create or replace function parking.digits(t text) returns text
language sql immutable as $$ select regexp_replace(coalesce(t, ''), '\D', '', 'g') $$;

create or replace function parking.phone_ok(d text) returns boolean
language sql immutable as $$ select d ~ '^(01\d{8,9}|02\d{7,8}|0[3-9]\d{8,9}|050\d{8,9})$' $$;

create or replace function parking.pretty_phone(d text) returns text
language sql immutable as $$
  select case
    when d ~ '^02' then regexp_replace(d, '^(02)(\d{3,4})(\d{4})$', '\1-\2-\3')
    when d ~ '^050' then regexp_replace(d, '^(050\d)(\d{3,4})(\d{4})$', '\1-\2-\3')
    else regexp_replace(d, '^(0\d{2})(\d{3,4})(\d{4})$', '\1-\2-\3') end
$$;

create or replace function parking.esc(t text) returns text
language sql immutable as $$
  select replace(replace(replace(coalesce(t, ''), '&', '&amp;'), '<', '&lt;'), '>', '&gt;')
$$;

create or replace function parking.urlenc(t text) returns text
language sql immutable as $$
  select regexp_replace(encode(convert_to(coalesce(t, ''), 'UTF8'), 'hex'), '(..)', '%\1', 'g')
$$;

create or replace function parking.hash(card text, pin text) returns text
language sql immutable as $$
  select encode(sha256(convert_to('parking:' || card || ':' || pin, 'UTF8')), 'hex')
$$;

-- 비밀번호 확인: 5번 틀리면 10분 잠금. 맞으면 null, 틀리면 오류 이름을 돌려줌
create or replace function parking.check_pin(p_id text, p_pin text) returns text
language plpgsql security definer set search_path = '' as $$
declare c parking.cards;
begin
  select * into c from parking.cards where id = p_id;
  if not found then return 'NOT_FOUND'; end if;
  if c.pin_lock is not null and c.pin_lock > now() then return 'LOCKED'; end if;
  if c.pin_hash <> parking.hash(p_id, coalesce(p_pin, '')) then
    update parking.cards
       set pin_fails = case when pin_fails + 1 >= 5 then 0 else pin_fails + 1 end,
           pin_lock  = case when pin_fails + 1 >= 5 then now() + interval '10 minutes' else pin_lock end
     where id = p_id;
    return 'BAD_PIN';
  end if;
  update parking.cards set pin_fails = 0, pin_lock = null where id = p_id and (pin_fails > 0 or pin_lock is not null);
  return null;
end $$;

-- 봇에 온 "/start 카드번호" 메시지를 모두 읽어 카드와 텔레그램을 연결
create or replace function parking.sync_links() returns void
language plpgsql security definer set search_path = '' as $$
declare r jsonb; last_id bigint; card text; chat bigint; prev bigint;
begin
  r := parking.tg('getUpdates', '{"limit":100,"timeout":0,"allowed_updates":["message"]}'::jsonb);
  if coalesce((r->>'ok')::boolean, false) is not true then return; end if;
  select max((u->>'update_id')::bigint) into last_id from jsonb_array_elements(coalesce(r->'result', '[]'::jsonb)) u;
  if last_id is null then return; end if;
  -- 같은 메시지를 두 번 처리하지 않도록 먼저 '읽음' 처리
  perform parking.tg('getUpdates', jsonb_build_object('offset', last_id + 1, 'limit', 1, 'timeout', 0));
  for card, chat in
    select distinct on (x.card) x.card, x.chat from (
      select substring(u->'message'->>'text' from '^/start\s+([a-z0-9]{8,16})\s*$') as card,
             (u->'message'->'chat'->>'id')::bigint as chat,
             (u->>'update_id')::bigint as uid
        from jsonb_array_elements(r->'result') u
       where (u->'message'->'chat'->>'type') = 'private') x
     where x.card is not null and x.chat is not null
     order by x.card, x.uid desc
  loop
    select chat_id into prev from parking.cards where id = card;
    if found then
      update parking.cards set chat_id = chat where id = card;
      if prev is distinct from chat then
        perform parking.tg('sendMessage', jsonb_build_object('chat_id', chat,
          'text', '✅ 주차 카드 알림이 연결됐어요!' || chr(10) || '누군가 QR을 찍고 번호를 남기면 여기로 알려드릴게요.'));
      end if;
    end if;
  end loop;
end $$;

create or replace function parking.send_alert(c parking.cards, visitor text, words text, test boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
declare plate text := coalesce(c.plate, ''); link text; msg text; r jsonb;
begin
  link := parking.setting('site') || 'call.html#n=' || visitor || '&c=' || parking.urlenc(plate);
  msg := case when test then '🧪 <b>테스트 알림</b>' || chr(10) || chr(10) else '' end
      || '🚗 <b>차 빼주세요!</b>' || chr(10) || chr(10)
      || case when plate <> '' then '차량  <b>' || parking.esc(plate) || '</b>' || chr(10) else '' end
      || '요청한 분  <b>' || parking.pretty_phone(visitor) || '</b>' || chr(10)
      || '전할 말  ' || parking.esc(left(coalesce(words, '차 좀 빼주세요'), 60)) || chr(10)
      || '시간  ' || to_char(now() at time zone 'Asia/Seoul', 'MM"월" DD"일" HH24:MI') || chr(10) || chr(10)
      || '👇 눌러서 바로 전화·문자하세요';
  r := parking.tg('sendMessage', jsonb_build_object(
         'chat_id', c.chat_id, 'text', msg, 'parse_mode', 'HTML',
         'reply_markup', jsonb_build_object('inline_keyboard', jsonb_build_array(jsonb_build_array(
            jsonb_build_object('text', '📞 전화하기', 'url', link || '&a=call'),
            jsonb_build_object('text', '💬 문자하기', 'url', link || '&a=sms'))))));
  return coalesce((r->>'ok')::boolean, false);
end $$;

-- ---------- 페이지가 부르는 함수 (모두 {ok: true/false, ...} 를 돌려줌) ----------

-- 카드 상태 (누구나): 등록 여부, 차량번호, 한마디
create or replace function public.card_info(p_id text) returns json
language plpgsql security definer set search_path = '' as $$
declare c parking.cards;
begin
  select * into c from parking.cards where id = p_id;
  if not found then
    return json_build_object('ok', true, 'registered', false, 'bot', parking.bot_name());
  end if;
  if c.chat_id is null then
    perform parking.sync_links();
    select * into c from parking.cards where id = p_id;
  end if;
  return json_build_object('ok', true, 'registered', true, 'plate', c.plate, 'note', c.note,
                           'linked', c.chat_id is not null, 'callable', c.phone is not null);
end $$;

-- 처음 등록 (선물받은 분)
create or replace function public.card_register(p_id text, p_pin text, p_plate text, p_phone text, p_note text) returns json
language plpgsql security definer set search_path = '' as $$
declare d text := parking.digits(p_phone);
begin
  if coalesce(p_id, '') !~ '^[a-z0-9]{8,16}$' then return json_build_object('ok', false, 'error', 'BAD_ID'); end if;
  if coalesce(p_pin, '') !~ '^\d{4}$' then return json_build_object('ok', false, 'error', 'BAD_PIN_FORMAT'); end if;
  if d <> '' and not parking.phone_ok(d) then return json_build_object('ok', false, 'error', 'BAD_PHONE'); end if;
  insert into parking.cards (id, pin_hash, plate, phone, note)
  values (p_id, parking.hash(p_id, p_pin), nullif(left(trim(coalesce(p_plate, '')), 20), ''), nullif(d, ''), nullif(left(trim(coalesce(p_note, '')), 60), ''))
  on conflict (id) do nothing;
  if not found then return json_build_object('ok', false, 'error', 'TAKEN'); end if;
  return json_build_object('ok', true, 'bot', parking.bot_name());
end $$;

-- 카드 주인 확인 + 정보 보기
create or replace function public.card_owner(p_id text, p_pin text) returns json
language plpgsql security definer set search_path = '' as $$
declare e text; c parking.cards;
begin
  e := parking.check_pin(p_id, p_pin);
  if e is not null then return json_build_object('ok', false, 'error', e); end if;
  select * into c from parking.cards where id = p_id;
  if c.chat_id is null then perform parking.sync_links(); select * into c from parking.cards where id = p_id; end if;
  return json_build_object('ok', true, 'plate', c.plate, 'phone', c.phone, 'note', c.note,
                           'linked', c.chat_id is not null, 'bot', parking.bot_name(),
                           'blood_owner', c.blood_owner, 'blood_child', c.blood_child,
                           'ice_phone', c.ice_phone, 'medical', c.medical);
end $$;

-- 정보 고치기 (비밀번호 바꾸기 포함)
create or replace function public.card_update(p_id text, p_pin text, p_plate text, p_phone text, p_note text, p_new_pin text default null) returns json
language plpgsql security definer set search_path = '' as $$
declare e text; d text := parking.digits(p_phone);
begin
  e := parking.check_pin(p_id, p_pin);
  if e is not null then return json_build_object('ok', false, 'error', e); end if;
  if d <> '' and not parking.phone_ok(d) then return json_build_object('ok', false, 'error', 'BAD_PHONE'); end if;
  if p_new_pin is not null and p_new_pin !~ '^\d{4}$' then return json_build_object('ok', false, 'error', 'BAD_PIN_FORMAT'); end if;
  update parking.cards
     set plate = nullif(left(trim(coalesce(p_plate, '')), 20), ''),
         phone = nullif(d, ''),
         note  = nullif(left(trim(coalesce(p_note, '')), 60), ''),
         pin_hash = case when p_new_pin is not null then parking.hash(p_id, p_new_pin) else pin_hash end
   where id = p_id;
  return json_build_object('ok', true);
end $$;

-- 텔레그램 연결 확인
create or replace function public.card_link(p_id text, p_pin text) returns json
language plpgsql security definer set search_path = '' as $$
declare e text; linked boolean;
begin
  e := parking.check_pin(p_id, p_pin);
  if e is not null then return json_build_object('ok', false, 'error', e); end if;
  perform parking.sync_links();
  select chat_id is not null into linked from parking.cards where id = p_id;
  return json_build_object('ok', true, 'linked', linked);
end $$;

-- 테스트 알림
create or replace function public.card_test(p_id text, p_pin text) returns json
language plpgsql security definer set search_path = '' as $$
declare e text; c parking.cards;
begin
  e := parking.check_pin(p_id, p_pin);
  if e is not null then return json_build_object('ok', false, 'error', e); end if;
  select * into c from parking.cards where id = p_id;
  if c.chat_id is null then return json_build_object('ok', false, 'error', 'NOT_LINKED'); end if;
  if not parking.send_alert(c, '01000000000', '차 좀 빼주세요', true) then return json_build_object('ok', false, 'error', 'TG_FAIL'); end if;
  return json_build_object('ok', true);
end $$;

-- 카드 초기화 (다른 분께 다시 선물할 때)
create or replace function public.card_reset(p_id text, p_pin text) returns json
language plpgsql security definer set search_path = '' as $$
declare e text;
begin
  e := parking.check_pin(p_id, p_pin);
  if e is not null then return json_build_object('ok', false, 'error', e); end if;
  delete from parking.cards where id = p_id;
  return json_build_object('ok', true);
end $$;

-- QR을 찍은 분이 번호를 남기면 차주에게 알림 (같은 카드는 30초에 한 번)
create or replace function public.card_alert(p_id text, p_visitor text, p_words text) returns json
language plpgsql security definer set search_path = '' as $$
declare c parking.cards; d text := parking.digits(p_visitor); wait int;
begin
  select * into c from parking.cards where id = p_id;
  if not found then return json_build_object('ok', false, 'error', 'NOT_REGISTERED'); end if;
  if c.chat_id is null then
    perform parking.sync_links();
    select * into c from parking.cards where id = p_id;
  end if;
  if c.chat_id is null then return json_build_object('ok', false, 'error', 'NOT_LINKED'); end if;
  if not parking.phone_ok(d) then return json_build_object('ok', false, 'error', 'BAD_PHONE'); end if;
  if c.last_alert is not null and c.last_alert > now() - interval '30 seconds' then
    wait := ceil(extract(epoch from (c.last_alert + interval '30 seconds' - now())));
    return json_build_object('ok', false, 'error', 'WAIT', 'wait', wait);
  end if;
  if not parking.send_alert(c, d, p_words, false) then return json_build_object('ok', false, 'error', 'TG_FAIL'); end if;
  update parking.cards set last_alert = now() where id = p_id;
  return json_build_object('ok', true, 'phone', c.phone);
end $$;

-- 응급 정보 저장 (카드 주인)
create or replace function public.card_emergency_set(p_id text, p_pin text, p_blood_owner text, p_blood_child text, p_ice_phone text, p_medical text) returns json
language plpgsql security definer set search_path = '' as $$
declare e text; d text := parking.digits(p_ice_phone);
begin
  e := parking.check_pin(p_id, p_pin);
  if e is not null then return json_build_object('ok', false, 'error', e); end if;
  if coalesce(p_blood_owner, '') !~ '^((A|B|O|AB)[+-])?$' or coalesce(p_blood_child, '') !~ '^((A|B|O|AB)[+-])?$' then
    return json_build_object('ok', false, 'error', 'BAD_BLOOD');
  end if;
  if d <> '' and not parking.phone_ok(d) then return json_build_object('ok', false, 'error', 'BAD_PHONE'); end if;
  update parking.cards
     set blood_owner = nullif(p_blood_owner, ''),
         blood_child = nullif(p_blood_child, ''),
         ice_phone   = nullif(d, ''),
         medical     = nullif(left(trim(coalesce(p_medical, '')), 80), '')
   where id = p_id;
  return json_build_object('ok', true);
end $$;

-- 응급 버튼 (누구나): 차주에게 응급 알림 + 응급 정보 보여주기
create or replace function public.card_emergency(p_id text, p_visitor text) returns json
language plpgsql security definer set search_path = '' as $$
declare c parking.cards; d text := parking.digits(p_visitor); sent boolean := false; msg text; kb jsonb; r jsonb;
begin
  select * into c from parking.cards where id = p_id;
  if not found then return json_build_object('ok', false, 'error', 'NOT_REGISTERED'); end if;
  if c.chat_id is null then
    perform parking.sync_links();
    select * into c from parking.cards where id = p_id;
  end if;
  if c.chat_id is not null and (c.last_emergency is null or c.last_emergency < now() - interval '30 seconds') then
    msg := '🚨 <b>응급 상황 버튼이 눌렸어요!</b>' || chr(10) || chr(10)
        || case when coalesce(c.plate, '') <> '' then '차량  <b>' || parking.esc(c.plate) || '</b>' || chr(10) else '' end
        || '누른 분  ' || case when parking.phone_ok(d) then '<b>' || parking.pretty_phone(d) || '</b>' else '번호 없음' end || chr(10)
        || '시간  ' || to_char(now() at time zone 'Asia/Seoul', 'MM"월" DD"일" HH24:MI') || chr(10) || chr(10)
        || '바로 확인해 주세요.';
    kb := case when parking.phone_ok(d) then jsonb_build_object('inline_keyboard', jsonb_build_array(jsonb_build_array(
            jsonb_build_object('text', '📞 누른 분께 전화', 'url', parking.setting('site') || 'call.html#n=' || d || '&c=' || parking.urlenc(coalesce(c.plate, '')) || '&a=call'))))
          else null end;
    r := parking.tg('sendMessage', jsonb_strip_nulls(jsonb_build_object('chat_id', c.chat_id, 'text', msg, 'parse_mode', 'HTML', 'reply_markup', kb)));
    sent := coalesce((r->>'ok')::boolean, false);
    if sent then update parking.cards set last_emergency = now() where id = p_id; end if;
  end if;
  return json_build_object('ok', true, 'notified', sent or (c.last_emergency is not null and c.last_emergency >= now() - interval '30 seconds'),
                           'plate', c.plate, 'phone', c.phone, 'ice_phone', c.ice_phone,
                           'blood_owner', c.blood_owner, 'blood_child', c.blood_child, 'medical', c.medical);
end $$;

-- 권한: 내부 도우미는 막고, 페이지용 함수만 공개
revoke all on all functions in schema parking from public;
revoke all on function public.card_info(text), public.card_register(text, text, text, text, text),
  public.card_owner(text, text), public.card_update(text, text, text, text, text, text),
  public.card_link(text, text), public.card_test(text, text), public.card_reset(text, text),
  public.card_alert(text, text, text), public.card_emergency_set(text, text, text, text, text, text),
  public.card_emergency(text, text) from public;
grant execute on function public.card_info(text), public.card_register(text, text, text, text, text),
  public.card_owner(text, text), public.card_update(text, text, text, text, text, text),
  public.card_link(text, text), public.card_test(text, text), public.card_reset(text, text),
  public.card_alert(text, text, text), public.card_emergency_set(text, text, text, text, text, text),
  public.card_emergency(text, text) to anon, authenticated;
