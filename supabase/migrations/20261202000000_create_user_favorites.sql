create table if not exists public.user_favorite_teams (
  user_id uuid not null references auth.users(id) on delete cascade,
  team_id bigint not null references public.mlb_teams(team_id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, team_id)
);

create table if not exists public.user_favorite_players (
  user_id uuid not null references auth.users(id) on delete cascade,
  player_id bigint not null references public.mlb_players(player_id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, player_id)
);

alter table public.user_favorite_teams enable row level security;
alter table public.user_favorite_players enable row level security;

drop policy if exists "Users can read their favorite teams"
  on public.user_favorite_teams;
create policy "Users can read their favorite teams"
  on public.user_favorite_teams for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can add their favorite teams"
  on public.user_favorite_teams;
create policy "Users can add their favorite teams"
  on public.user_favorite_teams for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users can remove their favorite teams"
  on public.user_favorite_teams;
create policy "Users can remove their favorite teams"
  on public.user_favorite_teams for delete to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can read their favorite players"
  on public.user_favorite_players;
create policy "Users can read their favorite players"
  on public.user_favorite_players for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can add their favorite players"
  on public.user_favorite_players;
create policy "Users can add their favorite players"
  on public.user_favorite_players for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users can remove their favorite players"
  on public.user_favorite_players;
create policy "Users can remove their favorite players"
  on public.user_favorite_players for delete to authenticated
  using (auth.uid() = user_id);

grant select, insert, delete on
  public.user_favorite_teams,
  public.user_favorite_players
to authenticated;
