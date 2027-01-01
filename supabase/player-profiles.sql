-- =====================================================================
-- My Road - L'Ascesa — Profili giocatore, codice via email e storico delle carriere.
-- Da eseguire UNA VOLTA. Sostituisce tutto lo schema precedente della classifica
-- (schema.sql, one-row-per-device.sql, nickname-uniqueness.sql, career-ranks*.sql).
--
-- DISTRUTTIVO, voluto: azzera classifica e nickname rivendicati (fase di test).
--
-- Il database è CONDIVISO con un'altra applicazione: qui si toccano solo oggetti "myroad_".
--
-- Modello:
--   * un profilo possiede il nickname; più dispositivi puntano allo stesso profilo;
--   * il device_id resta la credenziale del dispositivo: non va mai esposto in lettura;
--   * il codice inviato per email dimostra il possesso dell'indirizzo. Se l'indirizzo è già di un
--     profilo il dispositivo ci si collega, altrimenti l'indirizzo si lega al profilo corrente;
--   * di email e codici si salva solo l'impronta (sha256), mai il valore in chiaro;
--   * ogni carriera si salva una volta sola, la classifica mostra la migliore per profilo e pista.
--
-- Supabase concede ad anon privilegi ampi su ogni nuovo oggetto di "public": ogni tabella, vista
-- e funzione qui sotto ha quindi la sua revoke esplicita.
-- =====================================================================

begin;

-- ---------- Rimozione dello schema precedente ----------

drop view if exists public.myroad_career_ranks_public;
drop view if exists public.myroad_leaderboard_by_ovr;
drop view if exists public.myroad_leaderboard_by_trophies;
drop view if exists public.myroad_leaderboard_by_savings;
drop view if exists public.myroad_leaderboard_by_popularity;
drop view if exists public.myroad_leaderboard_public;
drop function if exists public.myroad_submit_career_rank(
  uuid, text, text, smallint, smallint, smallint, bigint, text, text, text, text, text, text, text, jsonb, jsonb
);
drop function if exists public.myroad_nickname_available(text, uuid);
drop table if exists public.myroad_career_ranks;
drop table if exists public.myroad_leaderboard_entries;
drop table if exists public.myroad_nickname_claims;
drop function if exists public.myroad_claim_nickname();
drop function if exists public.myroad_leaderboard_keep_best();

-- ---------- Tabelle ----------

create table public.myroad_profiles (
  id uuid primary key default gen_random_uuid(),
  nickname text not null,
  nickname_key text generated always as (lower(trim(nickname))) stored,
  email_hash bytea,
  created_at timestamptz not null default now(),
  constraint myroad_profiles_nickname_key_unique unique (nickname_key),
  constraint myroad_profiles_email_hash_unique unique (email_hash),
  constraint myroad_profiles_nickname_len check (char_length(trim(nickname)) between 2 and 20),
  constraint myroad_profiles_nickname_charset check (nickname ~ '^[[:alnum:] _.-]+$')
);

create table public.myroad_profile_devices (
  device_id uuid primary key,
  profile_id uuid not null references public.myroad_profiles (id) on delete cascade,
  linked_at timestamptz not null default now()
);
create index myroad_profile_devices_profile_idx on public.myroad_profile_devices (profile_id);

-- Un solo codice valido per indirizzo: quello dell'ultima email ricevuta.
create table public.myroad_email_codes (
  email_hash bytea primary key,
  code_hash bytea not null unique,
  created_at timestamptz not null default now()
);

-- Registro degli invii, solo per i limiti: le righe più vecchie di un giorno si cancellano da sole.
create table public.myroad_code_requests (
  id bigint generated always as identity primary key,
  email_hash bytea not null,
  device_id uuid not null,
  created_at timestamptz not null default now()
);
create index myroad_code_requests_created_idx on public.myroad_code_requests (created_at);

-- Valore casuale mescolato alle email prima dell'impronta. Se cambia, nessuno recupera più il profilo.
create table public.myroad_secrets (
  id boolean primary key default true check (id),
  email_pepper text not null
);
insert into public.myroad_secrets (email_pepper)
values (gen_random_uuid()::text || gen_random_uuid()::text);

create table public.myroad_careers (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  profile_id uuid not null references public.myroad_profiles (id) on delete cascade,
  track text not null,
  -- OVR di picco per il calciatore, reputazione di picco per l'allenatore.
  peak_rating smallint not null,
  trophy_count smallint not null,
  award_count smallint not null,
  final_savings_eur bigint not null,
  last_name text not null,
  nationality text not null,
  role_label text not null,
  career_title text not null default '',
  archetype_id text,
  trophy_breakdown jsonb not null default '[]'::jsonb,
  award_breakdown jsonb not null default '[]'::jsonb,
  app_version text not null default 'unknown',
  -- Id della carriera sul dispositivo: rende innocuo un secondo invio della stessa carriera.
  client_entry_id text not null,

  -- Pesi tarati su 18.000 carriere simulate (2027-01-01): l'OVR di picco sta quasi sempre tra 79 e
  -- 90, quindi conta la parte sopra una base, altrimenti copre da solo l'84-99% del punteggio.
  -- L'allenatore vince di rado, perciò un suo trofeo vale il doppio. Il patrimonio ha un tetto.
  career_score integer generated always as (
    case when track = 'player'
      then greatest(peak_rating - 60, 0) * 25 + trophy_count * 60
      else greatest(peak_rating - 30, 0) * 20 + trophy_count * 120
    end
    + award_count * 120
    + least(final_savings_eur / 1000000, 100)::integer * 2
  ) stored,

  constraint myroad_careers_entry_unique unique (profile_id, client_entry_id),
  constraint myroad_careers_track_valid check (track in ('player', 'coach')),
  constraint myroad_careers_peak_rating_range check (peak_rating between 1 and 99),
  constraint myroad_careers_trophy_count_range check (trophy_count between 0 and 80),
  constraint myroad_careers_award_count_range check (award_count between 0 and 60),
  constraint myroad_careers_savings_range check (final_savings_eur between 0 and 5000000000),
  constraint myroad_careers_last_name_len check (char_length(last_name) between 1 and 40),
  constraint myroad_careers_nationality_len check (char_length(nationality) between 1 and 60),
  constraint myroad_careers_role_label_len check (char_length(role_label) between 1 and 20),
  constraint myroad_careers_career_title_len check (char_length(career_title) <= 120),
  constraint myroad_careers_archetype_len check (char_length(archetype_id) <= 30),
  constraint myroad_careers_app_version_len check (char_length(app_version) <= 20),
  constraint myroad_careers_entry_id_len check (char_length(client_entry_id) between 1 and 80),
  constraint myroad_careers_trophy_breakdown_shape
    check (jsonb_typeof(trophy_breakdown) = 'array' and octet_length(trophy_breakdown::text) <= 4000),
  constraint myroad_careers_award_breakdown_shape
    check (jsonb_typeof(award_breakdown) = 'array' and octet_length(award_breakdown::text) <= 1500)
);
create index myroad_careers_best_idx
  on public.myroad_careers (profile_id, track, career_score desc, created_at);

-- RLS senza policy più revoke: nessun accesso diretto, si passa solo da vista pubblica e funzioni.
alter table public.myroad_profiles enable row level security;
alter table public.myroad_profile_devices enable row level security;
alter table public.myroad_email_codes enable row level security;
alter table public.myroad_code_requests enable row level security;
alter table public.myroad_secrets enable row level security;
alter table public.myroad_careers enable row level security;
revoke all on
  public.myroad_profiles, public.myroad_profile_devices, public.myroad_email_codes,
  public.myroad_code_requests, public.myroad_secrets, public.myroad_careers
from anon, authenticated;

-- ---------- Classifica ----------

-- Interna: contiene profile_id. A parità di punteggio sta davanti chi ci è arrivato prima.
create view public.myroad_career_ranking as
select best.*, p.nickname,
  row_number() over (partition by best.track order by best.career_score desc, best.created_at, best.id) as rank_position
from (
  select distinct on (profile_id, track) *
  from public.myroad_careers
  order by profile_id, track, career_score desc, created_at
) best
join public.myroad_profiles p on p.id = best.profile_id;

-- Stesso nome e stesse colonne di prima più rank_position: le versioni già installate la leggono.
-- Senza security_invoker, che richiederebbe ad anon un grant sulle tabelle base.
create view public.myroad_career_ranks_public as
select
  id, created_at, nickname, track, peak_rating, trophy_count, award_count, final_savings_eur,
  last_name, nationality, role_label, career_title, archetype_id, app_version, career_score,
  trophy_breakdown, award_breakdown, rank_position
from public.myroad_career_ranking;

revoke all on public.myroad_career_ranking, public.myroad_career_ranks_public from anon, authenticated;
grant select on public.myroad_career_ranks_public to anon;

-- ---------- Funzioni interne ----------

create function public.myroad_email_hash(p_email text)
returns bytea language sql stable set search_path = public as $$
  select sha256(convert_to(email_pepper || lower(trim(p_email)), 'UTF8')) from public.myroad_secrets;
$$;

-- Maiuscole, spazi e trattini non contano: il codice si può ricopiare a mano.
create function public.myroad_code_hash(p_code text)
returns bytea language sql immutable set search_path = public as $$
  select sha256(convert_to(regexp_replace(upper(p_code), '[^A-Z0-9]', '', 'g'), 'UTF8'));
$$;

create function public.myroad_profile_json(p_profile_id uuid)
returns jsonb language sql stable set search_path = public as $$
  select jsonb_build_object('nickname', nickname, 'emailLinked', email_hash is not null)
  from public.myroad_profiles where id = p_profile_id;
$$;

-- Profilo del dispositivo, creato se manca. Solleva NICKNAME_TAKEN se il nome è di un altro profilo.
create function public.myroad_ensure_profile(p_device_id uuid, p_nickname text, p_rename boolean)
returns uuid language plpgsql set search_path = public as $$
declare
  v_profile_id uuid;
  v_nickname text := trim(coalesce(p_nickname, ''));
begin
  -- Due richieste insieme dallo stesso dispositivo non devono creare due profili.
  perform pg_advisory_xact_lock(hashtextextended('myroad:' || p_device_id::text, 0));

  select profile_id into v_profile_id
  from public.myroad_profile_devices where device_id = p_device_id;

  if v_profile_id is not null and not p_rename then
    return v_profile_id;
  end if;
  if v_nickname = '' then
    raise exception 'NICKNAME_REQUIRED' using errcode = '22023';
  end if;

  -- Un nome tenuto da oltre 30 giorni senza carriere né email torna libero.
  delete from public.myroad_profiles p
  where p.nickname_key = lower(v_nickname)
    and p.id is distinct from v_profile_id
    and p.email_hash is null
    and p.created_at < now() - interval '30 days'
    and not exists (select 1 from public.myroad_careers c where c.profile_id = p.id);

  begin
    if v_profile_id is null then
      insert into public.myroad_profiles (nickname) values (v_nickname) returning id into v_profile_id;
      insert into public.myroad_profile_devices (device_id, profile_id) values (p_device_id, v_profile_id);
    else
      update public.myroad_profiles set nickname = v_nickname
      where id = v_profile_id and nickname <> v_nickname;
    end if;
  exception when unique_violation then
    raise exception 'NICKNAME_TAKEN' using errcode = '23505';
  end;

  return v_profile_id;
end;
$$;

-- ---------- Funzioni chiamate dal gioco ----------

create function public.myroad_get_profile(p_device_id uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select public.myroad_profile_json(profile_id)
  from public.myroad_profile_devices where device_id = p_device_id;
$$;

create function public.myroad_save_nickname(p_device_id uuid, p_nickname text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_profile_id uuid := public.myroad_ensure_profile(p_device_id, p_nickname, true);
begin
  -- Istruzione a parte: nella stessa, myroad_profile_json non vedrebbe il profilo appena creato.
  return public.myroad_profile_json(v_profile_id);
end;
$$;

-- Il nickname serve solo se il dispositivo non ha ancora un profilo: su un dispositivo collegato
-- vale quello del profilo, così una copia locale vecchia non annulla un cambio fatto altrove.
create function public.myroad_publish_career(
  p_device_id uuid,
  p_nickname text,
  p_track text,
  p_peak_rating integer,
  p_trophy_count integer,
  p_award_count integer,
  p_final_savings_eur bigint,
  p_last_name text,
  p_nationality text,
  p_role_label text,
  p_career_title text,
  p_archetype_id text,
  p_app_version text,
  p_client_entry_id text,
  p_trophy_breakdown jsonb,
  p_award_breakdown jsonb
)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_profile_id uuid := public.myroad_ensure_profile(p_device_id, p_nickname, false);
  v_score integer;
  v_best public.myroad_career_ranking%rowtype;
begin
  if (select count(*) from public.myroad_careers
      where profile_id = v_profile_id and created_at > now() - interval '1 hour') >= 60 then
    raise exception 'RATE_LIMITED' using errcode = 'PT429';
  end if;

  insert into public.myroad_careers (
    profile_id, track, peak_rating, trophy_count, award_count, final_savings_eur, last_name,
    nationality, role_label, career_title, archetype_id, app_version, client_entry_id,
    trophy_breakdown, award_breakdown
  ) values (
    v_profile_id, p_track, p_peak_rating, p_trophy_count, p_award_count, p_final_savings_eur, p_last_name,
    p_nationality, p_role_label, p_career_title, p_archetype_id, p_app_version, p_client_entry_id,
    p_trophy_breakdown, p_award_breakdown
  )
  on conflict (profile_id, client_entry_id) do nothing;

  select career_score into v_score from public.myroad_careers
  where profile_id = v_profile_id and client_entry_id = p_client_entry_id;
  select * into v_best from public.myroad_career_ranking
  where profile_id = v_profile_id and track = p_track;

  return jsonb_build_object(
    'careerScore', v_score,
    'bestScore', v_best.career_score,
    'isRecord', v_best.client_entry_id = p_client_entry_id,
    'position', v_best.rank_position
  );
end;
$$;

-- Riga del proprio profilo, anche fuori dai primi 20.
create function public.myroad_my_ranking(p_device_id uuid, p_track text)
returns setof public.myroad_career_ranks_public
language sql stable security definer set search_path = public as $$
  select v.*
  from public.myroad_profile_devices d
  join public.myroad_career_ranking r on r.profile_id = d.profile_id and r.track = p_track
  join public.myroad_career_ranks_public v on v.id = r.id
  where d.device_id = p_device_id;
$$;

-- Usa il codice ricevuto per email. Un profilo senza email confluisce in quello dell'indirizzo; un
-- profilo con una sua email resta intatto e solo il dispositivo cambia profilo.
create function public.myroad_redeem_code(p_device_id uuid, p_code text, p_nickname text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_email_hash bytea;
  v_target uuid;
  v_current uuid;
begin
  select email_hash into v_email_hash
  from public.myroad_email_codes where code_hash = public.myroad_code_hash(p_code);
  if v_email_hash is null then
    raise exception 'CODE_INVALID' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('myroad:' || p_device_id::text, 0));
  select profile_id into v_current from public.myroad_profile_devices where device_id = p_device_id;
  select id into v_target from public.myroad_profiles where email_hash = v_email_hash;

  if v_target is null then
    if v_current is null then
      v_current := public.myroad_ensure_profile(p_device_id, p_nickname, false);
    end if;
    update public.myroad_profiles set email_hash = v_email_hash where id = v_current;
    return public.myroad_profile_json(v_current);
  end if;

  if v_current is distinct from v_target then
    if exists (select 1 from public.myroad_profiles where id = v_current and email_hash is null) then
      update public.myroad_careers c set profile_id = v_target
      where c.profile_id = v_current
        and not exists (
          select 1 from public.myroad_careers t
          where t.profile_id = v_target and t.client_entry_id = c.client_entry_id
        );
      update public.myroad_profile_devices set profile_id = v_target where profile_id = v_current;
      delete from public.myroad_profiles where id = v_current;
    else
      insert into public.myroad_profile_devices (device_id, profile_id) values (p_device_id, v_target)
      on conflict (device_id) do update set profile_id = excluded.profile_id, linked_at = now();
    end if;
  end if;

  return public.myroad_profile_json(v_target);
end;
$$;

-- ---------- Compatibilità con le versioni fino alla 0.19.0 ----------

create function public.myroad_nickname_available(p_nickname text, p_device_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select not exists (
    select 1 from public.myroad_profiles p
    where p.nickname_key = lower(trim(p_nickname))
      and not exists (
        select 1 from public.myroad_profile_devices d
        where d.profile_id = p.id and d.device_id = p_device_id
      )
  );
$$;

-- Quelle versioni inviano il nuovo nickname solo insieme a un punteggio: qui il cambio nome vale.
create function public.myroad_submit_career_rank(
  p_device_id uuid, p_nickname text, p_track text, p_peak_rating smallint, p_trophy_count smallint,
  p_award_count smallint, p_final_savings_eur bigint, p_last_name text, p_nationality text,
  p_role_label text, p_career_title text, p_archetype_id text, p_app_version text,
  p_client_entry_id text, p_trophy_breakdown jsonb default '[]'::jsonb, p_award_breakdown jsonb default '[]'::jsonb
)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.myroad_ensure_profile(p_device_id, p_nickname, true);
  perform public.myroad_publish_career(
    p_device_id, p_nickname, p_track, p_peak_rating, p_trophy_count, p_award_count, p_final_savings_eur,
    p_last_name, p_nationality, p_role_label, p_career_title, p_archetype_id, p_app_version,
    p_client_entry_id, p_trophy_breakdown, p_award_breakdown
  );
end;
$$;

-- ---------- Funzioni per la sola Edge Function myroad-send-code ----------

-- Conta l'invio prima di spedire. I limiti proteggono la casella del destinatario e l'account SMTP.
create function public.myroad_reserve_code(p_email text, p_device_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_email_hash bytea := public.myroad_email_hash(p_email);
begin
  perform pg_advisory_xact_lock(hashtextextended('myroad:send-code', 0));
  delete from public.myroad_code_requests where created_at < now() - interval '1 day';

  if exists (select 1 from public.myroad_code_requests
             where email_hash = v_email_hash and created_at > now() - interval '1 minute') then
    return jsonb_build_object('status', 'wait');
  end if;
  if (select count(*) from public.myroad_code_requests where email_hash = v_email_hash) >= 5
    or (select count(*) from public.myroad_code_requests where device_id = p_device_id) >= 5
    or (select count(*) from public.myroad_code_requests) >= 100 then
    return jsonb_build_object('status', 'limit');
  end if;

  insert into public.myroad_code_requests (email_hash, device_id) values (v_email_hash, p_device_id);
  return jsonb_build_object(
    'status', 'ok',
    'nickname', (select nickname from public.myroad_profiles where email_hash = v_email_hash)
  );
end;
$$;

create function public.myroad_store_code(p_email text, p_code text)
returns void language sql security definer set search_path = public as $$
  insert into public.myroad_email_codes (email_hash, code_hash)
  values (public.myroad_email_hash(p_email), public.myroad_code_hash(p_code))
  on conflict (email_hash) do update set code_hash = excluded.code_hash, created_at = now();
$$;

-- ---------- Permessi delle funzioni ----------

do $$
declare
  f record;
begin
  for f in
    select p.oid::regprocedure as signature, p.proname
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname like 'myroad\_%'
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f.signature);
    if f.proname in (
      'myroad_get_profile', 'myroad_save_nickname', 'myroad_publish_career', 'myroad_my_ranking',
      'myroad_redeem_code', 'myroad_nickname_available', 'myroad_submit_career_rank'
    ) then
      execute format('grant execute on function %s to anon', f.signature);
    end if;
  end loop;
end;
$$;

commit;

notify pgrst, 'reload schema';
