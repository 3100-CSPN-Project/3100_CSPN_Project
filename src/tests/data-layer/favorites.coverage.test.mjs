import { beforeEach, describe, expect, it, jest } from '@jest/globals';

const getSupabaseClient = jest.fn();
await jest.unstable_mockModule(
  '../../../.test-build/src/lib/supabase.js',
  () => ({ getSupabaseClient }),
);

const favorites = await import('../../../.test-build/src/lib/favorites.js');

const user = { id: '00000000-0000-0000-0000-000000000007' };
const ok = (data) => ({ data, error: null });
const failed = (message) => ({ data: null, error: { message } });

function createClient() {
  const queues = new Map();
  const auth = {
    getUser: jest.fn(async () => ({ data: { user }, error: null })),
  };
  const take = (table) => {
    const queue = queues.get(table) ?? [];
    return queue.shift() ?? ok([]);
  };
  const client = {
    auth,
    from: jest.fn((table) => {
      const query = {
        select: jest.fn(() => query),
        eq: jest.fn(() => query),
        in: jest.fn(() => query),
        order: jest.fn(() => query),
        insert: jest.fn(() => query),
        delete: jest.fn(() => query),
        maybeSingle: jest.fn(async () => take(table)),
        then(resolve, reject) {
          return Promise.resolve(take(table)).then(resolve, reject);
        },
      };
      return query;
    }),
  };

  return {
    client,
    enqueue(table, response) {
      const queue = queues.get(table) ?? [];
      queue.push(response);
      queues.set(table, queue);
    },
  };
}

describe('favorites data access', () => {
  let backend;

  beforeEach(() => {
    backend = createClient();
    getSupabaseClient.mockReset().mockReturnValue(backend.client);
  });

  it('reads the user and distinguishes missing-session errors from other failures', async () => {
    backend.client.auth.getUser.mockResolvedValueOnce({
      data: { user: null },
      error: { name: 'AuthSessionMissingError', message: 'No session' },
    });
    await expect(favorites.getCurrentUser()).resolves.toBeNull();

    backend.client.auth.getUser.mockResolvedValueOnce({
      data: { user: null },
      error: { name: 'AuthApiError', message: 'Auth unavailable' },
    });
    await expect(favorites.getCurrentUser()).rejects.toThrow(
      'Could not read the signed-in user: Auth unavailable',
    );

    backend.client.auth.getUser.mockResolvedValueOnce({
      data: { user },
      error: null,
    });
    await expect(favorites.getCurrentUser()).resolves.toBe(user);
  });

  it('returns null for signed-out users and empty lists for users without favorites', async () => {
    backend.client.auth.getUser.mockResolvedValueOnce({
      data: { user: null },
      error: null,
    });
    await expect(favorites.getProfileFavorites()).resolves.toBeNull();

    backend.enqueue('user_favorite_teams', ok([]));
    backend.enqueue('user_favorite_players', ok([]));
    await expect(favorites.getProfileFavorites()).resolves.toEqual({
      user,
      teams: [],
      players: [],
    });
    expect(backend.client.from).toHaveBeenCalledTimes(2);
  });

  it('maps favorite IDs, ignores missing rows, and reports collection errors', async () => {
    backend.enqueue(
      'user_favorite_teams',
      ok([{ team_id: '147' }, { team_id: 999 }]),
    );
    backend.enqueue(
      'user_favorite_players',
      ok([{ player_id: '501' }, { player_id: 999 }]),
    );
    backend.enqueue(
      'mlb_teams',
      ok([{ team_id: 147, name: 'Yankees', logo_url: null }]),
    );
    backend.enqueue(
      'mlb_players',
      ok([
        { player_id: 501, full_name: 'Aaron Example', primary_position: 'RF' },
      ]),
    );

    await expect(favorites.getProfileFavorites()).resolves.toEqual({
      user,
      teams: [{ teamId: 147, name: 'Yankees', logoUrl: null }],
      players: [
        { playerId: 501, fullName: 'Aaron Example', primaryPosition: 'RF' },
      ],
    });

    backend.enqueue('user_favorite_teams', failed('team IDs failed'));
    backend.enqueue('user_favorite_players', ok([]));
    await expect(favorites.getProfileFavorites()).rejects.toThrow(
      'Could not read favorite teams: team IDs failed',
    );

    backend.enqueue('user_favorite_teams', ok([]));
    backend.enqueue('user_favorite_players', failed('player IDs failed'));
    await expect(favorites.getProfileFavorites()).rejects.toThrow(
      'Could not read favorite players: player IDs failed',
    );
  });

  it('reports errors loading the referenced team and player rows', async () => {
    backend.enqueue('user_favorite_teams', ok([{ team_id: 147 }]));
    backend.enqueue('user_favorite_players', ok([]));
    backend.enqueue('mlb_teams', failed('team rows failed'));
    await expect(favorites.getProfileFavorites()).rejects.toThrow(
      'Could not load favorite teams: team rows failed',
    );

    backend.enqueue('user_favorite_teams', ok([]));
    backend.enqueue('user_favorite_players', ok([{ player_id: 501 }]));
    backend.enqueue('mlb_players', failed('player rows failed'));
    await expect(favorites.getProfileFavorites()).rejects.toThrow(
      'Could not load favorite players: player rows failed',
    );
  });

  it('checks both favorite kinds and reports check errors', async () => {
    backend.enqueue('user_favorite_teams', ok({ team_id: 147 }));
    await expect(favorites.getFavoriteState('team', 147)).resolves.toEqual({
      authenticated: true,
      favorite: true,
    });
    backend.enqueue('user_favorite_teams', ok(null));
    await expect(favorites.getFavoriteState('team', 147)).resolves.toEqual({
      authenticated: true,
      favorite: false,
    });

    backend.enqueue('user_favorite_players', ok({ player_id: 501 }));
    await expect(favorites.getFavoriteState('player', 501)).resolves.toEqual({
      authenticated: true,
      favorite: true,
    });
    backend.enqueue('user_favorite_teams', failed('team check failed'));
    await expect(favorites.getFavoriteState('team', 147)).rejects.toThrow(
      'Could not check favorite team: team check failed',
    );
    backend.enqueue('user_favorite_players', failed('player check failed'));
    await expect(favorites.getFavoriteState('player', 501)).rejects.toThrow(
      'Could not check favorite player: player check failed',
    );

    backend.client.auth.getUser.mockResolvedValueOnce({
      data: { user: null },
      error: null,
    });
    await expect(favorites.getFavoriteState('team', 147)).resolves.toEqual({
      authenticated: false,
      favorite: false,
    });
  });

  it('inserts and deletes each kind and reports write errors', async () => {
    await favorites.setFavorite('team', 147, true);
    await favorites.setFavorite('team', 147, false);
    await favorites.setFavorite('player', 501, true);
    await favorites.setFavorite('player', 501, false);

    expect(backend.client.from).toHaveBeenNthCalledWith(
      1,
      'user_favorite_teams',
    );
    expect(backend.client.from).toHaveBeenNthCalledWith(
      2,
      'user_favorite_teams',
    );
    expect(backend.client.from).toHaveBeenNthCalledWith(
      3,
      'user_favorite_players',
    );
    expect(backend.client.from).toHaveBeenNthCalledWith(
      4,
      'user_favorite_players',
    );

    backend.enqueue('user_favorite_teams', failed('team write failed'));
    await expect(favorites.setFavorite('team', 147, true)).rejects.toThrow(
      'Could not update favorite team: team write failed',
    );
    backend.enqueue('user_favorite_players', failed('player write failed'));
    await expect(favorites.setFavorite('player', 501, false)).rejects.toThrow(
      'Could not update favorite player: player write failed',
    );

    backend.client.auth.getUser.mockResolvedValueOnce({
      data: { user: null },
      error: null,
    });
    await expect(favorites.setFavorite('team', 147, true)).rejects.toThrow(
      'Sign in to save favorites.',
    );
  });
});
