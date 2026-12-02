import type { User } from '@supabase/supabase-js';
import { getSupabaseClient } from './supabase.js';

export type FavoriteKind = 'team' | 'player';

export interface FavoriteTeam {
  teamId: number;
  name: string;
  logoUrl: string | null;
}

export interface FavoritePlayer {
  playerId: number;
  fullName: string;
  primaryPosition: string | null;
}

export interface ProfileFavorites {
  user: User;
  teams: FavoriteTeam[];
  players: FavoritePlayer[];
}

export async function getCurrentUser(): Promise<User | null> {
  const { data, error } = await getSupabaseClient().auth.getUser();

  if (error?.name === 'AuthSessionMissingError') return null;
  if (error) {
    throw new Error(`Could not read the signed-in user: ${error.message}`);
  }

  return data.user;
}

export async function getProfileFavorites(): Promise<ProfileFavorites | null> {
  const supabase = getSupabaseClient();
  const user = await getCurrentUser();
  if (!user) return null;

  const [teamFavorites, playerFavorites] = await Promise.all([
    supabase
      .from('user_favorite_teams')
      .select('team_id')
      .eq('user_id', user.id)
      .order('created_at', { ascending: true }),
    supabase
      .from('user_favorite_players')
      .select('player_id')
      .eq('user_id', user.id)
      .order('created_at', { ascending: true }),
  ]);

  if (teamFavorites.error) {
    throw new Error(
      `Could not read favorite teams: ${teamFavorites.error.message}`,
    );
  }
  if (playerFavorites.error) {
    throw new Error(
      `Could not read favorite players: ${playerFavorites.error.message}`,
    );
  }

  const teamIds = (teamFavorites.data ?? []).map((row) => Number(row.team_id));
  const playerIds = (playerFavorites.data ?? []).map((row) =>
    Number(row.player_id),
  );

  const [teamRows, playerRows] = await Promise.all([
    teamIds.length > 0
      ? supabase
          .from('mlb_teams')
          .select('team_id, name, logo_url')
          .in('team_id', teamIds)
      : Promise.resolve({ data: [], error: null }),
    playerIds.length > 0
      ? supabase
          .from('mlb_players')
          .select('player_id, full_name, primary_position')
          .in('player_id', playerIds)
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (teamRows.error) {
    throw new Error(`Could not load favorite teams: ${teamRows.error.message}`);
  }
  if (playerRows.error) {
    throw new Error(
      `Could not load favorite players: ${playerRows.error.message}`,
    );
  }

  const teamsById = new Map(
    (teamRows.data ?? []).map((row) => [Number(row.team_id), row]),
  );
  const playersById = new Map(
    (playerRows.data ?? []).map((row) => [Number(row.player_id), row]),
  );

  return {
    user,
    teams: teamIds.flatMap((teamId) => {
      const row = teamsById.get(teamId);
      return row
        ? [
            {
              teamId,
              name: String(row.name),
              logoUrl: (row.logo_url as string | null) ?? null,
            },
          ]
        : [];
    }),
    players: playerIds.flatMap((playerId) => {
      const row = playersById.get(playerId);
      return row
        ? [
            {
              playerId,
              fullName: String(row.full_name),
              primaryPosition: (row.primary_position as string | null) ?? null,
            },
          ]
        : [];
    }),
  };
}

export async function getFavoriteState(
  kind: FavoriteKind,
  itemId: number,
): Promise<{ authenticated: boolean; favorite: boolean }> {
  const supabase = getSupabaseClient();
  const user = await getCurrentUser();
  if (!user) return { authenticated: false, favorite: false };

  if (kind === 'team') {
    const { data, error } = await supabase
      .from('user_favorite_teams')
      .select('team_id')
      .eq('user_id', user.id)
      .eq('team_id', itemId)
      .maybeSingle();
    if (error) {
      throw new Error(`Could not check favorite team: ${error.message}`);
    }
    return { authenticated: true, favorite: data !== null };
  }

  const { data, error } = await supabase
    .from('user_favorite_players')
    .select('player_id')
    .eq('user_id', user.id)
    .eq('player_id', itemId)
    .maybeSingle();
  if (error) {
    throw new Error(`Could not check favorite player: ${error.message}`);
  }
  return { authenticated: true, favorite: data !== null };
}

export async function setFavorite(
  kind: FavoriteKind,
  itemId: number,
  favorite: boolean,
): Promise<void> {
  const supabase = getSupabaseClient();
  const user = await getCurrentUser();
  if (!user) throw new Error('Sign in to save favorites.');

  if (kind === 'team') {
    const result = favorite
      ? await supabase
          .from('user_favorite_teams')
          .insert({ user_id: user.id, team_id: itemId })
      : await supabase
          .from('user_favorite_teams')
          .delete()
          .eq('user_id', user.id)
          .eq('team_id', itemId);
    if (result.error) {
      throw new Error(
        `Could not update favorite team: ${result.error.message}`,
      );
    }
    return;
  }

  const result = favorite
    ? await supabase
        .from('user_favorite_players')
        .insert({ user_id: user.id, player_id: itemId })
    : await supabase
        .from('user_favorite_players')
        .delete()
        .eq('user_id', user.id)
        .eq('player_id', itemId);
  if (result.error) {
    throw new Error(
      `Could not update favorite player: ${result.error.message}`,
    );
  }
}
