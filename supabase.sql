-- Kita Berdua: database untuk sync berdua.
-- Jalankan sekali di Supabase > SQL Editor > New query > Run.

create table if not exists public.couples (
  id uuid primary key default gen_random_uuid(),
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table if not exists public.couple_members (
  couple_id uuid not null references public.couples(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  joined_at timestamptz not null default now(),
  primary key (couple_id, user_id),
  unique (user_id)
);

alter table public.couples enable row level security;
alter table public.couple_members enable row level security;

-- Helper: id pasangan milik user yang sedang login (dipakai di aturan akses, menghindari rekursi).
create or replace function public.my_couple_id()
returns uuid language sql stable security definer set search_path = public as $$
  select couple_id from couple_members where user_id = auth.uid()
$$;
revoke all on function public.my_couple_id() from public, anon;
grant execute on function public.my_couple_id() to authenticated;

-- Hanya anggota pasangan yang boleh baca & ubah data pasangannya.
drop policy if exists "anggota baca" on public.couples;
create policy "anggota baca" on public.couples for select to authenticated
  using (id = public.my_couple_id());
drop policy if exists "anggota ubah" on public.couples;
create policy "anggota ubah" on public.couples for update to authenticated
  using (id = public.my_couple_id()) with check (id = public.my_couple_id());
drop policy if exists "lihat keanggotaan sendiri" on public.couple_members;
create policy "lihat keanggotaan sendiri" on public.couple_members for select to authenticated
  using (couple_id = public.my_couple_id());

-- Bikin "ruang" pasangan baru; pembuatnya otomatis jadi anggota. Mengembalikan kode undangan.
create or replace function public.create_couple(initial jsonb default '{}'::jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare cid uuid;
begin
  if auth.uid() is null then raise exception 'Harus login'; end if;
  select couple_id into cid from couple_members where user_id = auth.uid();
  if cid is not null then return cid; end if;
  insert into couples(data) values (coalesce(initial, '{}'::jsonb)) returning id into cid;
  insert into couple_members(couple_id, user_id) values (cid, auth.uid());
  return cid;
end $$;

-- Gabung pakai kode undangan. Maksimal 2 orang per pasangan.
create or replace function public.join_couple(code uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare n int; existing uuid;
begin
  if auth.uid() is null then raise exception 'Harus login'; end if;
  select couple_id into existing from couple_members where user_id = auth.uid();
  if existing = code then return code; end if;
  if existing is not null then raise exception 'Akun ini sudah tersambung ke pasangan lain'; end if;
  if not exists (select 1 from couples where id = code) then raise exception 'Kode undangan tidak ditemukan'; end if;
  select count(*) into n from couple_members where couple_id = code;
  if n >= 2 then raise exception 'Pasangan ini sudah berisi 2 orang'; end if;
  insert into couple_members(couple_id, user_id) values (code, auth.uid());
  return code;
end $$;

revoke all on function public.create_couple(jsonb) from public, anon;
revoke all on function public.join_couple(uuid) from public, anon;
grant execute on function public.create_couple(jsonb) to authenticated;
grant execute on function public.join_couple(uuid) to authenticated;
grant select, update on public.couples to authenticated;
grant select on public.couple_members to authenticated;
