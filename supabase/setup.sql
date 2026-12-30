-- EAZY LAB · Comunidad compartida (Supabase)
-- Pega TODO este archivo en el SQL Editor de tu proyecto Supabase y ejecútalo.
-- Crea la tabla de proyectos publicados con seguridad por filas (RLS):
-- cualquiera puede leer y publicar (con límites), nadie puede editar ni
-- borrar desde la app. Tú administras/borras desde el panel de Supabase
-- (Table Editor → community_projects), donde tu sesión tiene acceso total.

create extension if not exists pgcrypto;

create table if not exists public.community_projects (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 80),
  artist text not null check (char_length(btrim(artist)) between 1 and 40),
  bpm integer not null default 120 check (bpm between 40 and 300),
  musical_key text not null default '' check (char_length(musical_key) <= 20),
  payload jsonb not null,
  size_bytes integer not null check (size_bytes > 0 and size_bytes <= 8388608), -- máx. 8 MB
  created_at timestamptz not null default now(),
  -- El payload debe ser un respaldo .eazylab y su tamaño declarado debe
  -- coincidir aproximadamente con el real (evita declarar menos de lo que pesa).
  constraint payload_is_eazylab_backup check (
    payload ->> 'format' = 'eazy-lab-backup'
    and jsonb_typeof(payload -> 'project') = 'object'
    and jsonb_typeof(payload -> 'assets') = 'array'
  ),
  constraint size_matches_payload check (
    size_bytes >= octet_length(payload::text) / 2
    and size_bytes <= octet_length(payload::text) + 1024
    and octet_length(payload::text) <= 8388608
  )
);

create index if not exists community_projects_created_at_idx
  on public.community_projects (created_at desc);

alter table public.community_projects enable row level security;

-- Lectura pública (la app lista y abre proyectos de cualquiera).
drop policy if exists "community read" on public.community_projects;
create policy "community read"
  on public.community_projects
  for select
  to anon, authenticated
  using (true);

-- Publicación pública con los límites de la tabla. Sin cuentas: cualquiera
-- con el link puede publicar, así que puede entrar spam; bórralo desde el
-- Table Editor. No hay políticas de update/delete: desde la app nadie
-- puede modificar ni borrar lo publicado.
drop policy if exists "community publish" on public.community_projects;
create policy "community publish"
  on public.community_projects
  for insert
  to anon, authenticated
  with check (
    char_length(btrim(title)) between 1 and 80
    and char_length(btrim(artist)) between 1 and 40
    and bpm between 40 and 300
    and size_bytes between 1 and 8388608
  );

-- Permisos de tabla para la API (sin esto PostgREST devuelve 401 aunque
-- existan las políticas RLS; RLS sigue mandando sobre qué filas se ven).
grant select, insert on public.community_projects to anon, authenticated;

-- ---------------------------------------------------------------------------
-- v0.7 · Límites anti-llenado (ejecuta también esta parte si ya tenías la
-- tabla creada: es idempotente y no borra nada).
-- Sin cuentas no se puede limitar por persona, así que se limita el total:
-- máximo 400 proyectos y 350 MB guardados, y máximo 60 publicaciones al
-- día entre todos. Al llegar al tope, publicar devuelve un error claro y
-- toca borrar filas viejas desde el Table Editor.
create or replace function public.community_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  total_rows bigint;
  total_bytes bigint;
  today_rows bigint;
begin
  select count(*), coalesce(sum(size_bytes), 0) into total_rows, total_bytes
    from public.community_projects;
  if total_rows >= 400 or total_bytes + new.size_bytes > 350 * 1024 * 1024 then
    raise exception 'La comunidad está llena por ahora. Inténtalo más tarde.';
  end if;
  select count(*) into today_rows
    from public.community_projects
    where created_at > now() - interval '24 hours';
  if today_rows >= 60 then
    raise exception 'Hoy ya se publicaron muchos proyectos en la comunidad. Vuelve mañana.';
  end if;
  return new;
end;
$$;

drop trigger if exists community_guard_trigger on public.community_projects;
create trigger community_guard_trigger
  before insert on public.community_projects
  for each row execute function public.community_guard();
