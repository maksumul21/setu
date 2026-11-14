-- =====================================================================
-- Setu (সেতু) — initial schema
-- Run in the Supabase SQL editor, or with `supabase db push`.
--
-- Security model: Row Level Security is ENABLED on every table with NO
-- policies, so the public anon key can read/write nothing. All data access
-- goes through Next.js server code using the service-role key, which
-- enforces roles itself. (Supabase Auth is used only to prove phone numbers.)
-- =====================================================================

create extension if not exists pgcrypto;
create extension if not exists pg_trgm;

-- ---------------------------------------------------------------------
-- Reference data
-- ---------------------------------------------------------------------
create table if not exists facilities (
  id        uuid primary key default gen_random_uuid(),
  name      text not null,
  district  text not null,
  type      text not null            -- e.g. 'medical_college_hospital', 'district_hospital'
);

create table if not exists users (
  id           uuid primary key default gen_random_uuid(),
  name         text not null,
  phone        text not null unique, -- local format 01XXXXXXXXX
  role         text not null check (role in ('doctor', 'pharmacist', 'admin')),
  facility_id  uuid references facilities(id),
  bmdc_reg_no  text,
  created_at   timestamptz not null default now()
);

create table if not exists patients (
  id          uuid primary key default gen_random_uuid(),
  health_id   text not null unique,
  name        text not null,
  age         int check (age between 0 and 130),
  sex         text check (sex in ('male', 'female', 'other')),
  phone       text not null,
  created_at  timestamptz not null default now()
);
create index if not exists patients_phone_idx on patients (phone);

create table if not exists medicines (
  id             uuid primary key default gen_random_uuid(),
  generic_name   text not null,
  brand_name     text,
  strength       text,
  form           text,              -- tablet, capsule, syrup, injection, sachet, inhaler, cream, drops
  is_antibiotic  boolean not null default false
);
-- Fuzzy search over generic + brand (used by autocomplete and AI matching).
create index if not exists medicines_search_trgm on medicines
  using gin ((lower(generic_name || ' ' || coalesce(brand_name, ''))) gin_trgm_ops);

-- ---------------------------------------------------------------------
-- Prescriptions
-- ---------------------------------------------------------------------
create table if not exists prescriptions (
  id            uuid primary key default gen_random_uuid(),
  code          char(4) not null check (code ~ '^[0-9]{4}$'),
  patient_id    uuid not null references patients(id),
  doctor_id     uuid not null references users(id),
  facility_id   uuid not null references facilities(id),
  status        text not null default 'active' check (status in ('active', 'dispensed', 'expired')),
  input_mode    text not null default 'manual' check (input_mode in ('voice', 'photo', 'manual')),
  created_at    timestamptz not null default now(),
  expires_at    timestamptz not null default (now() + interval '7 days'),
  dispensed_at  timestamptz
);
-- 4 digits = only 10,000 codes, so uniqueness is enforced among ACTIVE prescriptions only.
-- Verification additionally requires the last 4 digits of the patient's phone.
create unique index if not exists prescriptions_active_code_uq on prescriptions (code) where status = 'active';
create index if not exists prescriptions_patient_idx on prescriptions (patient_id, created_at desc);
create index if not exists prescriptions_created_idx on prescriptions (created_at);

create table if not exists prescription_items (
  id                 uuid primary key default gen_random_uuid(),
  prescription_id    uuid not null references prescriptions(id) on delete cascade,
  medicine_id        uuid not null references medicines(id),
  dose               numeric(6,2) not null default 1 check (dose > 0),
  frequency_per_day  int not null default 1 check (frequency_per_day > 0),
  duration_days      int not null default 1 check (duration_days > 0),
  quantity           int not null check (quantity >= 0),   -- default dose × frequency × days, editable
  instructions       text
);
create index if not exists prescription_items_rx_idx on prescription_items (prescription_id);

-- ---------------------------------------------------------------------
-- Dispensing & stock
-- ---------------------------------------------------------------------
create table if not exists dispenses (
  id               uuid primary key default gen_random_uuid(),
  prescription_id  uuid not null references prescriptions(id),
  pharmacist_id    uuid not null references users(id),
  facility_id      uuid not null references facilities(id),
  medicine_id      uuid not null references medicines(id),
  quantity_given   int not null check (quantity_given >= 0),
  given_at         timestamptz not null default now()
);
create index if not exists dispenses_rx_idx on dispenses (prescription_id);
create index if not exists dispenses_pharmacist_idx on dispenses (pharmacist_id, given_at);

create table if not exists stock (
  facility_id  uuid not null references facilities(id),
  medicine_id  uuid not null references medicines(id),
  quantity     int not null default 0 check (quantity >= 0),
  updated_at   timestamptz not null default now(),
  primary key (facility_id, medicine_id)
);

-- Ledger of every stock change (added beyond the brief) so the admin can detect
-- "dispensed total ≠ stock decrease" mismatches.
create table if not exists stock_movements (
  id           uuid primary key default gen_random_uuid(),
  facility_id  uuid not null references facilities(id),
  medicine_id  uuid not null references medicines(id),
  delta        int not null,
  reason       text not null check (reason in ('opening', 'receive', 'dispense', 'adjust')),
  ref_id       uuid,               -- dispense id for reason='dispense'
  created_by   uuid references users(id),
  created_at   timestamptz not null default now()
);
create index if not exists stock_movements_fm_idx on stock_movements (facility_id, medicine_id, created_at);

-- ---------------------------------------------------------------------
-- SMS & complaints
-- ---------------------------------------------------------------------
create table if not exists sms_log (
  id                       uuid primary key default gen_random_uuid(),
  patient_phone            text not null,
  type                     text not null check (type in ('rx', 'receipt')),
  body                     text not null,
  sent_at                  timestamptz not null default now(),
  reply                    text,
  replied_at               timestamptz,
  flagged                  boolean not null default false,
  related_dispense_id      uuid references dispenses(id),
  related_prescription_id  uuid references prescriptions(id)
);
create index if not exists sms_log_phone_idx on sms_log (patient_phone, sent_at desc);
create index if not exists sms_log_sent_idx on sms_log (sent_at desc);

create table if not exists complaints (
  id               uuid primary key default gen_random_uuid(),
  prescription_id  uuid references prescriptions(id),
  dispense_id      uuid references dispenses(id),
  sms_id           uuid references sms_log(id),
  patient_phone    text not null,
  reason           text not null,
  status           text not null default 'open' check (status in ('open', 'resolved')),
  created_at       timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- RLS: on, no policies (service role only). See header.
-- ---------------------------------------------------------------------
alter table facilities          enable row level security;
alter table users               enable row level security;
alter table patients            enable row level security;
alter table medicines           enable row level security;
alter table prescriptions       enable row level security;
alter table prescription_items  enable row level security;
alter table dispenses           enable row level security;
alter table stock               enable row level security;
alter table stock_movements     enable row level security;
alter table sms_log             enable row level security;
alter table complaints          enable row level security;

-- =====================================================================
-- RPC: create a prescription + items atomically with a fresh 4-digit code.
-- p_items: [{ medicine_id, dose, frequency_per_day, duration_days, quantity, instructions }]
-- =====================================================================
create or replace function create_prescription(
  p_patient_id uuid,
  p_doctor_id uuid,
  p_facility_id uuid,
  p_input_mode text,
  p_items jsonb
) returns prescriptions
language plpgsql
as $$
declare
  v_rx prescriptions;
  v_code char(4);
  v_try int := 0;
begin
  if jsonb_array_length(coalesce(p_items, '[]'::jsonb)) = 0 then
    raise exception 'EMPTY_PRESCRIPTION';
  end if;

  -- Expire stale active prescriptions first so their codes are freed.
  update prescriptions set status = 'expired' where status = 'active' and expires_at < now();

  loop
    v_try := v_try + 1;
    v_code := lpad((floor(random() * 10000))::int::text, 4, '0');
    begin
      insert into prescriptions (code, patient_id, doctor_id, facility_id, input_mode)
      values (v_code, p_patient_id, p_doctor_id, p_facility_id, coalesce(p_input_mode, 'manual'))
      returning * into v_rx;
      exit;
    exception when unique_violation then
      if v_try > 50 then raise exception 'NO_FREE_CODE'; end if;
    end;
  end loop;

  insert into prescription_items (prescription_id, medicine_id, dose, frequency_per_day, duration_days, quantity, instructions)
  select v_rx.id,
         (i->>'medicine_id')::uuid,
         coalesce((i->>'dose')::numeric, 1),
         coalesce((i->>'frequency_per_day')::int, 1),
         coalesce((i->>'duration_days')::int, 1),
         coalesce((i->>'quantity')::int, 0),
         nullif(i->>'instructions', '')
  from jsonb_array_elements(p_items) as i;

  return v_rx;
end;
$$;

-- =====================================================================
-- RPC: dispense a prescription in ONE transaction.
-- Locks the prescription row so two counters cannot dispense the same code.
-- p_items: [{ medicine_id, quantity_given }]  (partial quantities allowed, 0 = skipped)
-- Returns the inserted dispense rows.
-- =====================================================================
create or replace function dispense_prescription(
  p_prescription_id uuid,
  p_pharmacist_id uuid,
  p_facility_id uuid,
  p_items jsonb
) returns setof dispenses
language plpgsql
as $$
declare
  v_rx prescriptions;
  v_item jsonb;
  v_med uuid;
  v_qty int;
  v_disp dispenses;
begin
  select * into v_rx from prescriptions where id = p_prescription_id for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if v_rx.status = 'dispensed' then raise exception 'ALREADY_USED'; end if;
  if v_rx.status = 'expired' or v_rx.expires_at < now() then
    update prescriptions set status = 'expired' where id = v_rx.id;
    raise exception 'EXPIRED';
  end if;

  for v_item in select * from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) loop
    v_med := (v_item->>'medicine_id')::uuid;
    v_qty := coalesce((v_item->>'quantity_given')::int, 0);
    if v_qty < 0 then raise exception 'BAD_QUANTITY'; end if;
    if v_qty = 0 then continue; end if;

    if not exists (select 1 from prescription_items where prescription_id = v_rx.id and medicine_id = v_med) then
      raise exception 'NOT_ON_PRESCRIPTION';
    end if;

    update stock set quantity = quantity - v_qty, updated_at = now()
      where facility_id = p_facility_id and medicine_id = v_med and quantity >= v_qty;
    if not found then raise exception 'INSUFFICIENT_STOCK:%', v_med; end if;

    insert into dispenses (prescription_id, pharmacist_id, facility_id, medicine_id, quantity_given)
    values (v_rx.id, p_pharmacist_id, p_facility_id, v_med, v_qty)
    returning * into v_disp;

    insert into stock_movements (facility_id, medicine_id, delta, reason, ref_id, created_by)
    values (p_facility_id, v_med, -v_qty, 'dispense', v_disp.id, p_pharmacist_id);

    return next v_disp;
  end loop;

  -- Single-use: the code is consumed even for a partial dispense.
  update prescriptions set status = 'dispensed', dispensed_at = now() where id = v_rx.id;
  return;
end;
$$;

-- =====================================================================
-- RPC: receive stock ("স্টক এসেছে").
-- =====================================================================
create or replace function receive_stock(
  p_facility_id uuid,
  p_medicine_id uuid,
  p_quantity int,
  p_user_id uuid
) returns stock
language plpgsql
as $$
declare v_stock stock;
begin
  if p_quantity <= 0 then raise exception 'BAD_QUANTITY'; end if;
  insert into stock (facility_id, medicine_id, quantity, updated_at)
  values (p_facility_id, p_medicine_id, p_quantity, now())
  on conflict (facility_id, medicine_id)
  do update set quantity = stock.quantity + excluded.quantity, updated_at = now()
  returning * into v_stock;

  insert into stock_movements (facility_id, medicine_id, delta, reason, created_by)
  values (p_facility_id, p_medicine_id, p_quantity, 'receive', p_user_id);
  return v_stock;
end;
$$;

-- RPCs run with the caller's rights; only the service role may call them.
revoke execute on function create_prescription(uuid, uuid, uuid, text, jsonb) from public, anon, authenticated;
revoke execute on function dispense_prescription(uuid, uuid, uuid, jsonb) from public, anon, authenticated;
revoke execute on function receive_stock(uuid, uuid, int, uuid) from public, anon, authenticated;
