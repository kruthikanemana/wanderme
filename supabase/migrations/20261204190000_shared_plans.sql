-- Planning with friends: a plan the owner puts online, friends join with a private link and a
-- name, and everyone in it can add places. Visitors sign in anonymously (a name, no password);
-- they can add an email later to keep access on other devices. Books that aren't shared never
-- reach this database.

create table public.shared_plans (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80),
  trip_start date,
  trip_end date,
  -- Secret part of the invite link. Only people already in the plan can read it.
  invite_token text not null default replace(gen_random_uuid()::text, '-', ''),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.plan_members (
  plan_id uuid not null references public.shared_plans (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 40),
  joined_at timestamptz not null default now(),
  primary key (plan_id, user_id)
);

create table public.plan_places (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.shared_plans (id) on delete cascade,
  added_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  added_by_name text not null check (char_length(added_by_name) between 1 and 40),
  -- The place exactly as the app stores it (name, coordinates, category, story, small photo...).
  place jsonb not null check (jsonb_typeof(place) = 'object' and pg_column_size(place) < 250000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index plan_places_plan_idx on public.plan_places (plan_id, created_at);
create index plan_members_user_idx on public.plan_members (user_id);

-- Signed-in people (anonymous ones included) reach the tables only through the policies below; the
-- public key on its own reaches nothing.
revoke all on public.shared_plans, public.plan_members, public.plan_places from anon;
grant select, update, delete on public.shared_plans to authenticated;
grant select, update, delete on public.plan_members to authenticated;
grant select, insert, update, delete on public.plan_places to authenticated;

alter table public.shared_plans enable row level security;
alter table public.plan_members enable row level security;
alter table public.plan_places enable row level security;

-- Membership check used by the policies. Security definer so it can read plan_members without
-- the policies on plan_members calling back into themselves.
create function public.is_plan_member(p_plan uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.plan_members m where m.plan_id = p_plan and m.user_id = (select auth.uid()));
$$;
create function public.is_plan_owner(p_plan uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.shared_plans s where s.id = p_plan and s.owner_id = (select auth.uid()));
$$;

-- Plans: members read; the owner renames, changes dates or deletes. Creating goes through create_shared_plan.
create policy "members read plans" on public.shared_plans for select to authenticated using (public.is_plan_member(id));
create policy "owner updates plan" on public.shared_plans for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "owner deletes plan" on public.shared_plans for delete to authenticated using (owner_id = (select auth.uid()));

-- Members: members see who else is in; you can rename yourself or leave; the owner can remove anyone.
create policy "members read members" on public.plan_members for select to authenticated using (public.is_plan_member(plan_id));
create policy "rename yourself" on public.plan_members for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "leave or remove" on public.plan_members for delete to authenticated using (user_id = (select auth.uid()) or public.is_plan_owner(plan_id));

-- Places: any member reads and adds (as themselves); you edit your own; the owner can edit or remove any.
create policy "members read places" on public.plan_places for select to authenticated using (public.is_plan_member(plan_id));
create policy "members add places" on public.plan_places for insert to authenticated with check (public.is_plan_member(plan_id) and added_by = (select auth.uid()));
create policy "edit own places" on public.plan_places for update to authenticated using (added_by = (select auth.uid()) or public.is_plan_owner(plan_id)) with check (public.is_plan_member(plan_id));
create policy "remove own places" on public.plan_places for delete to authenticated using (added_by = (select auth.uid()) or public.is_plan_owner(plan_id));

-- Create a plan and join it as its first member in one step.
create function public.create_shared_plan(p_name text, p_display_name text, p_trip_start date default null, p_trip_end date default null)
returns public.shared_plans language plpgsql security definer set search_path = '' as $$
declare created public.shared_plans;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  insert into public.shared_plans (name, trip_start, trip_end, owner_id) values (left(trim(p_name), 80), p_trip_start, p_trip_end, auth.uid()) returning * into created;
  insert into public.plan_members (plan_id, user_id, display_name) values (created.id, auth.uid(), left(trim(p_display_name), 40));
  return created;
end $$;

-- What an invite link shows before joining: the plan's name, who made it, and how many places it has.
create function public.plan_invite(p_plan uuid, p_token text)
returns table (name text, owner_name text, places integer, trip_start date, trip_end date)
language sql stable security definer set search_path = '' as $$
  select s.name,
         (select m.display_name from public.plan_members m where m.plan_id = s.id and m.user_id = s.owner_id),
         (select count(*)::int from public.plan_places p where p.plan_id = s.id),
         s.trip_start, s.trip_end
  from public.shared_plans s where s.id = p_plan and s.invite_token = p_token;
$$;

-- Join with the link's token. Joining again just updates your name.
create function public.join_plan(p_plan uuid, p_token text, p_display_name text)
returns public.shared_plans language plpgsql security definer set search_path = '' as $$
declare found public.shared_plans;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  select * into found from public.shared_plans where id = p_plan and invite_token = p_token;
  if found.id is null then raise exception 'This invite link is not valid any more'; end if;
  if (select count(*) from public.plan_members where plan_id = p_plan) >= 20 and not public.is_plan_member(p_plan) then raise exception 'This plan is full'; end if;
  insert into public.plan_members (plan_id, user_id, display_name) values (p_plan, auth.uid(), left(trim(p_display_name), 40))
    on conflict (plan_id, user_id) do update set display_name = excluded.display_name;
  return found;
end $$;

-- The owner can make a new link, which stops the old one from letting anyone else in.
create function public.reset_invite(p_plan uuid) returns text language plpgsql security definer set search_path = '' as $$
declare token text := replace(gen_random_uuid()::text, '-', '');
begin
  update public.shared_plans set invite_token = token where id = p_plan and owner_id = auth.uid();
  if not found then raise exception 'Only the plan owner can reset the link'; end if;
  return token;
end $$;

revoke execute on function public.create_shared_plan, public.plan_invite, public.join_plan, public.reset_invite, public.is_plan_member, public.is_plan_owner from public, anon;
grant execute on function public.create_shared_plan, public.plan_invite, public.join_plan, public.reset_invite, public.is_plan_member, public.is_plan_owner to authenticated;

-- Who added a place always comes from their membership, so nobody can post as someone else.
create function public.stamp_plan_place() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  select m.display_name into new.added_by_name from public.plan_members m where m.plan_id = new.plan_id and m.user_id = new.added_by;
  if tg_op = 'UPDATE' then new.added_by := old.added_by; new.plan_id := old.plan_id; new.created_at := old.created_at; end if;
  new.updated_at := now();
  return new;
end $$;
create trigger plan_places_stamp before insert or update on public.plan_places for each row execute function public.stamp_plan_place();

-- Live updates when a friend adds a place (row level security still applies).
alter publication supabase_realtime add table public.plan_places, public.plan_members;
