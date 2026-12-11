import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals';
import { createFixtures, SEASON } from './fixtures.mjs';
import { createInMemorySupabase } from './in-memory-supabase.mjs';
import { createMockSupabase } from './mock-supabase.mjs';
import * as dataStore from '../../../scripts/mlb/dataStore.mjs';
import {
  buildPlayerStatSplitRows,
  sumStatGroup,
} from '../../../.test-build/scripts/mlb/aggregator.mjs';

const getSupabaseClient = jest.fn();
await jest.unstable_mockModule(
  '../../../.test-build/src/lib/supabase.js',
  () => ({
    getSupabaseClient,
  }),
);

const [games, previews, comments, teams, players, stats, images] =
  await Promise.all([
    import('../../../.test-build/src/lib/mlbGames.js'),
    import('../../../.test-build/src/lib/mlbPreviews.js'),
    import('../../../.test-build/src/lib/gameComments.js'),
    import('../../../.test-build/src/lib/mlbTeams.js'),
    import('../../../.test-build/src/lib/mlbPlayers.js'),
    import('../../../.test-build/src/lib/mlbStats.js'),
    import('../../../.test-build/src/lib/mlbImages.js'),
  ]);

const suiteTimings = {};

describe('MLB stat aggregation edge cases', () => {
  it('skips malformed values and derives rates only with valid denominators', () => {
    const batting = sumStatGroup(
      [
        {
          batting_stats: {
            atBats: 3,
            hits: 1,
            doubles: 0,
            triples: 0,
            homeRuns: 0,
            baseOnBalls: 0,
            hitByPitch: 0,
            sacFlies: 0,
            runs: 'invalid',
            totalBases: '',
            stolenBases: 0,
            caughtStealing: 0,
            gameScore: 9,
            position: 2,
            battingOrder: 3,
            rank: 1,
          },
        },
        { batting_stats: null },
        { batting_stats: [] },
      ],
      'batting_stats',
    );

    expect(batting).toMatchObject({
      atBats: 3,
      hits: 1,
      totalBases: 1,
      avg: 0.333,
      obp: 0.333,
      slg: 0.333,
      ops: 0.666,
    });
    expect(batting).not.toHaveProperty('runs');
    expect(batting).not.toHaveProperty('gameScore');
    expect(batting).not.toHaveProperty('stolenBasePercentage');

    const noAtBats = sumStatGroup(
      [{ batting_stats: { hits: 2, stolenBases: 0, caughtStealing: 0 } }],
      'batting_stats',
    );
    expect(noAtBats).not.toHaveProperty('avg');
    expect(noAtBats).not.toHaveProperty('ops');
    expect(noAtBats).not.toHaveProperty('stolenBasePercentage');
  });

  it('parses innings notation and guards pitching and fielding rate denominators', () => {
    const pitching = sumStatGroup(
      [
        {
          pitching_stats: {
            inningsPitched: '0.0',
            earnedRuns: 1,
            hits: 1,
            baseOnBalls: 1,
            numberOfPitches: 0,
            strikes: 0,
            groundOuts: 4,
            airOuts: 0,
          },
        },
        { pitching_stats: { inningsPitched: 'invalid' } },
        { pitching_stats: { inningsPitched: null } },
        { pitching_stats: { inningsPitched: undefined } },
      ],
      'pitching_stats',
    );
    expect(pitching).toMatchObject({ inningsPitched: '0.0' });
    expect(pitching).not.toHaveProperty('era');
    expect(pitching).not.toHaveProperty('whip');
    expect(pitching).not.toHaveProperty('strikePercentage');
    expect(pitching).not.toHaveProperty('groundOutsToAirouts');

    const nonStandardInnings = sumStatGroup(
      [
        {
          pitching_stats: {
            inningsPitched: '1.5',
            earnedRuns: 1,
            hits: 3,
            baseOnBalls: 1,
            numberOfPitches: 20,
            strikes: 12,
            groundOuts: 4,
            airOuts: 2,
          },
        },
        { pitching_stats: { inningsPitched: 'bad.value' } },
      ],
      'pitching_stats',
    );
    expect(nonStandardInnings).toMatchObject({
      inningsPitched: '1.2',
      era: 5.4,
      whip: 7.2,
      strikePercentage: 0.6,
      pitchesPerInning: 12,
      groundOutsToAirouts: 2,
    });

    const fielding = sumStatGroup(
      [
        {
          fielding_stats: {
            putOuts: 2,
            assists: 3,
            errors: 1,
            chances: null,
          },
        },
      ],
      'fielding_stats',
    );
    expect(fielding.fielding).toBe(0.833);
    expect(
      sumStatGroup(
        [
          {
            fielding_stats: {
              putOuts: 0,
              assists: 0,
              errors: 0,
              chances: 0,
            },
          },
        ],
        'fielding_stats',
      ),
    ).not.toHaveProperty('fielding');
  });

  it('filters invalid games and preserves the requested game type', () => {
    const game = {
      season: String(SEASON),
      official_date: `${SEASON}-04-01T20:00:00Z`,
      game_type: 'P',
      is_final: true,
    };
    const base = {
      game_pk: '101',
      player_id: '42',
      team_id: '14',
      game,
      batting_stats: { atBats: 1, hits: 1 },
    };
    const rows = buildPlayerStatSplitRows(
      [
        base,
        { ...base, game_pk: 0 },
        { ...base, game_pk: 'bad-id' },
        { ...base, game_pk: 102, official_date: 'bad-date' },
        { ...base, game_pk: 103, game: { ...game, season: SEASON - 1 } },
        { ...base, game_pk: 104, game: { ...game, is_final: false } },
        { ...base, game_pk: 105, game: { ...game, game_type: 'R' } },
        { ...base, game_pk: 106, player_id: null },
      ],
      SEASON,
      undefined,
      { gameType: 'P' },
    );
    const season = rows.find((row) => row.split_value === 'season');

    expect(rows).toHaveLength(4);
    expect(season).toMatchObject({
      game_type: 'P',
      player_id: 42,
      games: 1,
      source_game_pks: [101],
      team_ids: [14],
    });
    expect(Number.isFinite(Date.parse(season.calculated_at))).toBe(true);
  });
});

const backendTypes = [
  {
    name: 'in-memory Supabase database',
    create: (fixtures) => createInMemorySupabase(fixtures),
  },
  {
    name: 'Jest mock objects',
    create: (fixtures) => createMockSupabase(fixtures, jest),
  },
];

function expectMockOperation(backend, table, method, args) {
  if (backend.database) return;
  const query = backend.calls.queries.find(
    (candidate) =>
      candidate.table === table &&
      candidate.operations.some((operation) => operation.method === method),
  );
  expect(query?.operations).toContainEqual({ method, args });
}

describe.each(backendTypes)('$name data-layer contract', ({ name, create }) => {
  let backend;
  let startedAt;

  beforeAll(async () => {
    startedAt = performance.now();
    backend = await create(createFixtures());
  });

  beforeEach(async () => {
    await backend.reset?.(createFixtures());
    getSupabaseClient.mockReset().mockReturnValue(backend.client);
  });

  afterAll(async () => {
    await backend.close?.();
    const elapsedMs = performance.now() - startedAt;
    suiteTimings[name] = elapsedMs;
    console.info(`DATA_LAYER_SUITE_TIME ${name}: ${elapsedMs.toFixed(2)} ms`);

    if (Object.keys(suiteTimings).length === backendTypes.length) {
      const memoryMs = suiteTimings['in-memory Supabase database'];
      const mocksMs = suiteTimings['Jest mock objects'];
      const faster = memoryMs < mocksMs ? 'in-memory database' : 'Jest mocks';
      const ratio =
        Math.max(memoryMs, mocksMs) /
        Math.max(0.01, Math.min(memoryMs, mocksMs));
      console.info(
        `DATA_LAYER_TIMING_COMPARISON in-memory=${memoryMs.toFixed(2)}ms ` +
          `mocks=${mocksMs.toFixed(2)}ms; ${faster} was ${ratio.toFixed(2)}x faster in this run`,
      );
    }
  });

  it('reads a game with its home and away team models', async () => {
    backend.prepare('game.detail');

    const { data, error } = await games.getMlbGame('1001');

    expect(error).toBeNull();
    expect(data.status_abstract).toBe('Final');
    expect(data.home_team).toEqual({ team_name: 'Yankees' });
    expect(data.away_team).toEqual({ team_name: 'Red Sox' });
    expect(data.linescore.innings[0].home.runs).toBe(1);
  });

  it('reads team and player box-score models for one game', async () => {
    backend.prepare('game.boxscore');

    const boxScore = await games.getMlbGameBoxScore('1001');

    expect(boxScore.teams).toHaveLength(2);
    expect(boxScore.teams[0]).toMatchObject({
      team_id: 147,
      side: 'home',
      batting_stats: { runs: 5 },
    });
    expect(boxScore.players).toHaveLength(2);
    expect(boxScore.players[0]).toMatchObject({
      player_id: 501,
      player: { full_name: 'Aaron Example' },
    });
  });

  it('returns empty box-score arrays when Supabase returns null data', async () => {
    if (backend.database) {
      const fixtures = createFixtures();
      fixtures.mlb_game_team_stats = [];
      fixtures.mlb_game_player_stats = [];
      await backend.reset?.(fixtures);
    } else {
      backend.prepare('game.boxscore.empty');
    }

    const boxScore = await games.getMlbGameBoxScore('1001');

    expect(boxScore.teams).toEqual([]);
    expect(boxScore.players).toEqual([]);
  });

  it('finds the next scheduled game for a team', async () => {
    backend.prepare('game.next');

    const nextGame = await games.getMlbNextGameForTeam(147, SEASON);

    expect(nextGame).toMatchObject({
      gamePk: 2001,
      homeTeamName: 'Yankees',
      awayTeamName: 'Red Sox',
    });
    expect(nextGame.officialDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('uses the current season when finding the next team game', async () => {
    backend.prepare('game.next');

    const nextGame = await games.getMlbNextGameForTeam(147);

    expect(nextGame?.gamePk).toBe(2001);
    expectMockOperation(backend, 'mlb_games', 'eq', [
      'season',
      new Date().getUTCFullYear(),
    ]);
  });

  it('reports errors from the next-game and player box-score queries', async () => {
    backend.prepare('game.next');
    backend.failNext('mlb_games', 'schedule unavailable');
    await expect(games.getMlbNextGameForTeam(147, SEASON)).rejects.toThrow(
      'Could not read the next game for team 147: schedule unavailable',
    );

    backend.prepare('game.boxscore');
    backend.failNext('mlb_game_player_stats', 'player stats unavailable');
    await expect(games.getMlbGameBoxScore('1001')).rejects.toThrow(
      'Could not read player stats for game 1001: player stats unavailable',
    );
  });

  it('reads upcoming, past, and live game preview models', async () => {
    backend.prepare('previews.groups');

    const [upcomingResult, pastResult, liveResult] = await Promise.all([
      previews.getUpcomingGamePreviews(),
      previews.getPastGamePreviews(),
      previews.getLiveGamePreviews(),
    ]);
    const { data: upcoming, error: upcomingError } = upcomingResult;
    const { data: past, error: pastError } = pastResult;
    const { data: live, error: liveError } = liveResult;

    expect(upcomingError).toBeNull();
    expect(pastError).toBeNull();
    expect(liveError).toBeNull();
    expect(upcoming).toHaveLength(1);
    expect(upcoming[0]).toMatchObject({
      game_pk: 2001,
      status_abstract: 'Preview',
      home_team: { team_name: 'Yankees' },
    });
    expect(past[0]).toMatchObject({
      game_pk: 1003,
      status_abstract: 'Final',
      away_team: { team_name: 'Blue Jays' },
    });
    expect(live[0]).toMatchObject({
      game_pk: 2002,
      status_abstract: 'In Progress',
      linescore: { currentInningOrdinal: '5th' },
    });
  });

  it('lists comments, inserts one, and sees the inserted comment', async () => {
    backend.prepare('comments.lifecycle');

    const before = await comments.getGameComments('1001');
    await comments.postGameComment('1001', 'Alex', 'Nice hit!');
    const after = await comments.getGameComments('1001');

    expect(before).toHaveLength(2);
    expect(before[0]).toEqual({
      comment_id: 1,
      author: 'Sam',
      body: 'Great start!',
    });
    expect(after).toHaveLength(3);
    expect(after[2]).toEqual({
      comment_id: 3,
      author: 'Alex',
      body: 'Nice hit!',
    });
    expectMockOperation(backend, 'game_comments', 'insert', [
      {
        game_pk: '1001',
        author: 'Alex',
        body: 'Nice hit!',
        sentiment_score: 3,
        flagged: false,
      },
    ]);
  });

  it('enforces comment length and game foreign-key constraints', async () => {
    backend.prepare('comments.constraints');
    if (!backend.database) {
      backend.failNext(
        'game_comments',
        'new row violates check constraint "game_comments_author_check"',
        '23514',
      );
      backend.failNext(
        'game_comments',
        'insert violates foreign key constraint "game_comments_game_pk_fkey"',
        '23503',
      );
    }

    await expect(
      comments.postGameComment('1001', 'A'.repeat(41), 'Too long'),
    ).rejects.toThrow(/constraint/i);
    await expect(
      comments.postGameComment('99999', 'Alex', 'Unknown game'),
    ).rejects.toThrow(/constraint/i);
  });

  it('upserts every MLB model in batches and reports database errors', async () => {
    backend.prepare('persistence.upserts');

    const rowsByModel = [
      [
        'mlb_teams',
        [
          { team_id: 147, name: 'Updated Yankees' },
          { team_id: 111, name: 'Updated Red Sox' },
        ],
        'team_id',
      ],
      [
        'mlb_players',
        [{ player_id: 501, full_name: 'Aaron Example' }],
        'player_id',
      ],
      [
        'mlb_games',
        [{ game_pk: 1001, season: SEASON, game_type: 'R' }],
        'game_pk',
      ],
      [
        'mlb_game_team_stats',
        [
          {
            game_pk: 1001,
            team_id: 147,
            side: 'home',
            batting_stats: { runs: 8 },
          },
        ],
        'game_pk,team_id',
      ],
      [
        'mlb_game_player_stats',
        [
          {
            game_pk: 1001,
            player_id: 501,
            team_id: 147,
            side: 'home',
            batting_stats: { hits: 3 },
          },
        ],
        'game_pk,player_id,team_id',
      ],
      [
        'mlb_source_payloads',
        [
          {
            game_pk: 1001,
            payload_type: 'schedule',
            payload: { gamePk: 1001 },
          },
        ],
        'game_pk,payload_type',
      ],
    ];

    for (const [table, rows, conflictKey] of rowsByModel) {
      await dataStore.upsertRows(backend.client, table, rows, conflictKey, 1);
    }

    const { data: changedTeam } = await backend.client
      .from('mlb_teams')
      .select('team_id, name')
      .eq('team_id', 147)
      .single();
    expect(changedTeam).toEqual({ team_id: 147, name: 'Updated Yankees' });
    expectMockOperation(backend, 'mlb_teams', 'upsert', [
      [{ team_id: 147, name: 'Updated Yankees' }],
      { onConflict: 'team_id' },
    ]);

    backend.failNext('mlb_teams', 'write unavailable');
    await expect(
      dataStore.upsertRows(
        backend.client,
        'mlb_teams',
        [{ team_id: 147, name: 'Updated Yankees' }],
        'team_id',
        1,
      ),
    ).rejects.toThrow(
      'Supabase upsert failed for mlb_teams: write unavailable',
    );
  });

  it('treats an empty upsert batch as a no-op', async () => {
    backend.prepare('persistence.upserts');

    await expect(
      dataStore.upsertRows(backend.client, 'mlb_teams', [], 'team_id', 100),
    ).resolves.toBeUndefined();
    expect(backend.calls.queries).toHaveLength(0);
  });

  it('creates and updates an ingest run', async () => {
    backend.prepare('persistence.ingest-run');

    const runId = await dataStore.startIngestRun(
      backend.client,
      SEASON,
      'sync',
    );
    await dataStore.updateIngestRun(backend.client, runId, {
      status: 'completed',
      games_found: 3,
      games_processed: 3,
      error_details: [],
    });
    const { data } = await backend.client
      .from('mlb_ingest_runs')
      .select('run_id, season, status, games_found')
      .eq('run_id', runId)
      .single();

    expect(data).toMatchObject({
      run_id: runId,
      season: SEASON,
      status: 'completed',
      games_found: 3,
    });
    expectMockOperation(backend, 'mlb_ingest_runs', 'insert', [
      { season: SEASON, mode: 'sync', status: 'running' },
    ]);
    expectMockOperation(backend, 'mlb_ingest_runs', 'update', [
      {
        status: 'completed',
        games_found: 3,
        games_processed: 3,
        error_details: [],
      },
    ]);
  });

  it('reports ingest-run and image-sync read/write errors', async () => {
    backend.prepare('persistence.ingest-run');
    backend.failNext('mlb_ingest_runs', 'insert unavailable');
    await expect(
      dataStore.startIngestRun(backend.client, SEASON, 'sync'),
    ).rejects.toThrow('Unable to start ingest run: insert unavailable');

    backend.prepare('persistence.ingest-run');
    const runId = await dataStore.startIngestRun(
      backend.client,
      SEASON,
      'sync',
    );
    backend.failNext('mlb_ingest_runs', 'update unavailable');
    await expect(
      dataStore.updateIngestRun(backend.client, runId, { status: 'completed' }),
    ).rejects.toThrow(
      `Unable to update ingest run ${runId}: update unavailable`,
    );

    const target = {
      table: 'mlb_teams',
      idColumn: 'team_id',
      urlColumn: 'logo_url',
      publicIdColumn: 'logo_public_id',
    };
    backend.prepare('images.sync');
    backend.failNext('mlb_teams', 'image IDs unavailable');
    await expect(
      dataStore.fetchPendingImageIds(backend.client, target),
    ).rejects.toThrow('Could not read mlb_teams: image IDs unavailable');

    backend.prepare('images.sync');
    backend.failNext('mlb_teams', 'image update unavailable');
    await expect(
      dataStore.saveUploadedImage(backend.client, target, 111, {
        secure_url: 'https://cdn.example.test/teams/111.svg',
        public_id: '111',
      }),
    ).rejects.toThrow('image update unavailable');
  });

  it('finds pending image models and saves Cloudinary delivery data', async () => {
    backend.prepare('images.sync');
    const target = {
      table: 'mlb_teams',
      idColumn: 'team_id',
      urlColumn: 'logo_url',
      publicIdColumn: 'logo_public_id',
    };

    const pendingIds = await dataStore.fetchPendingImageIds(
      backend.client,
      target,
    );
    await dataStore.saveUploadedImage(backend.client, target, 111, {
      secure_url: 'https://cdn.example.test/teams/111.svg',
      public_id: '111',
    });
    const { data } = await backend.client
      .from('mlb_teams')
      .select('team_id, logo_url, logo_public_id')
      .eq('team_id', 111)
      .single();

    expect(pendingIds).toEqual([111, 141]);
    expect(data).toEqual({
      team_id: 111,
      logo_url: 'https://cdn.example.test/teams/111.svg',
      logo_public_id: '111',
    });
    expectMockOperation(backend, 'mlb_teams', 'is', ['logo_url', null]);
    expectMockOperation(backend, 'mlb_teams', 'update', [
      {
        logo_url: 'https://cdn.example.test/teams/111.svg',
        logo_public_id: '111',
      },
    ]);
  });

  it('calculates the latest team season records', async () => {
    backend.prepare('teams.records');

    const { season, records } = await teams.getMlbTeamSeasonRecords();

    expect(season).toBe(SEASON);
    expect(records.get(147)).toEqual({ wins: 1, losses: 1, ties: 1 });
    expect(records.get(111)).toEqual({ wins: 1, losses: 1, ties: 0 });
    expect(records.get(141)).toEqual({ wins: 0, losses: 0, ties: 1 });
  });

  it('skips games with missing scores and counts an away-team win', async () => {
    const fixtures = createFixtures();
    fixtures.mlb_games = fixtures.mlb_games.slice(0, 2);
    fixtures.mlb_games[0].home_score = null;
    fixtures.mlb_games[1].home_score = 2;
    fixtures.mlb_games[1].away_score = 4;
    await backend.reset?.(fixtures);
    backend.prepare('teams.records');

    const { records } = await teams.getMlbTeamSeasonRecords();

    expect(records.get(147)).toEqual({ wins: 1, losses: 0, ties: 0 });
    expect(records.get(111)).toEqual({ wins: 0, losses: 1, ties: 0 });
  });

  it('ignores non-numeric scores returned by the database', async () => {
    if (backend.database) return;
    backend.prepare('teams.records.invalid-score');

    const { records } = await teams.getMlbTeamSeasonRecords();

    expect(records.get(147)).toEqual({ wins: 0, losses: 0, ties: 0 });
    expect(records.get(111)).toEqual({ wins: 0, losses: 0, ties: 0 });
  });

  it('returns no records when the team list is null', async () => {
    if (backend.database) return;
    backend.prepare('teams.records.null-teams');

    const { season, records } = await teams.getMlbTeamSeasonRecords();

    expect(season).toBe(SEASON);
    expect(records.size).toBe(0);
  });

  it('builds a team page with standings, roster splits, and recent games', async () => {
    backend.prepare('teams.page');

    const page = await teams.getMlbTeamPageData(147);

    expect(page).toMatchObject({
      team: { teamId: 147, name: 'Yankees', abbreviation: 'NYY' },
      season: SEASON,
      wins: 1,
      losses: 1,
      ties: 1,
      standing: '2nd in AL East',
    });
    expect(page.positionPlayers.map((player) => player.playerId)).toEqual([
      501,
    ]);
    expect(page.pitchers.map((player) => player.playerId)).toEqual([502]);
    expect(page.recentGames[0]).toMatchObject({
      gamePk: 1003,
      opponent: 'Blue Jays',
      result: 'T',
    });
  });

  it('uses the current season and league standings when a team has no division data', async () => {
    const fixtures = createFixtures();
    fixtures.mlb_games = [];
    fixtures.mlb_game_player_stats = [];
    fixtures.mlb_game_team_stats = [];
    fixtures.game_comments = [];
    fixtures.mlb_teams.find((team) => team.team_id === 147).division_id = null;
    fixtures.mlb_teams.find((team) => team.team_id === 147).team_name = null;
    await backend.reset?.(fixtures);
    backend.prepare('teams.page');

    const page = await teams.getMlbTeamPageData(147);

    expect(page).toMatchObject({
      team: { name: 'New York Yankees' },
      season: new Date().getUTCFullYear(),
      standing: '2nd in American League',
      wins: 0,
      losses: 0,
      ties: 0,
      positionPlayers: [],
      pitchers: [],
      recentGames: [],
    });
  });

  it('uses a fallback label and first-place ordinal for an unknown division', async () => {
    const fixtures = createFixtures();
    fixtures.mlb_games = [];
    fixtures.mlb_game_player_stats = [];
    fixtures.mlb_game_team_stats = [];
    fixtures.game_comments = [];
    fixtures.mlb_teams.find((team) => team.team_id === 147).division_id = 999;
    await backend.reset?.(fixtures);
    backend.prepare('teams.page');

    const page = await teams.getMlbTeamPageData(147);

    expect(page?.standing).toBe('1st in Division 999');
  });

  it('uses the National League label when league data has no division', async () => {
    const fixtures = createFixtures();
    fixtures.mlb_games = [];
    fixtures.mlb_game_player_stats = [];
    fixtures.mlb_game_team_stats = [];
    fixtures.game_comments = [];
    fixtures.mlb_teams.find((team) => team.team_id === 147).division_id = null;
    fixtures.mlb_teams.find((team) => team.team_id === 147).league_id = 104;
    await backend.reset?.(fixtures);
    backend.prepare('teams.page');

    const page = await teams.getMlbTeamPageData(147);

    expect(page?.standing).toBe('1st in National League');
  });

  it('uses empty collections when team page queries return null data', async () => {
    if (backend.database) return;
    backend.prepare('teams.page.empty-lists');

    const page = await teams.getMlbTeamPageData(147);

    expect(page).toMatchObject({
      team: { teamId: 147, name: 'Yankees' },
      wins: 0,
      losses: 0,
      ties: 0,
      standing: '1st in AL East',
      positionPlayers: [],
      pitchers: [],
      recentGames: [],
    });
  });

  it('returns empty team results when there are no teams or completed games', async () => {
    const fixtures = createFixtures();
    fixtures.mlb_teams = [];
    fixtures.mlb_players = [];
    fixtures.mlb_games = [];
    fixtures.mlb_game_team_stats = [];
    fixtures.mlb_game_player_stats = [];
    fixtures.game_comments = [];
    await backend.reset?.(fixtures);
    backend.prepare('empty.results');

    await expect(teams.getMlbTeamPageData(147)).resolves.toBeNull();

    backend.prepare('empty.results');
    const { season, records } = await teams.getMlbTeamSeasonRecords();
    expect(season).toBeNull();
    expect(records.size).toBe(0);
  });

  it('uses third, fourth, and teen ordinals in team standings', async () => {
    backend.prepare('teams.page', { teamId: 141 });
    const thirdPlace = await teams.getMlbTeamPageData(141);
    expect(thirdPlace?.standing).toBe('3rd in AL East');

    const fourTeamFixtures = createFixtures();
    fourTeamFixtures.mlb_games = [];
    fourTeamFixtures.mlb_game_player_stats = [];
    fourTeamFixtures.mlb_game_team_stats = [];
    fourTeamFixtures.game_comments = [];
    fourTeamFixtures.mlb_teams.find((team) => team.team_id === 147).name =
      'Zzz Yankees';
    fourTeamFixtures.mlb_teams.push({
      team_id: 143,
      name: 'Boston Braves',
      team_name: 'Braves',
      abbreviation: 'BB',
      league_id: 103,
      division_id: 201,
      logo_url: null,
    });
    await backend.reset?.(fourTeamFixtures);
    backend.prepare('teams.page');
    const fourthPlace = await teams.getMlbTeamPageData(147);
    expect(fourthPlace?.standing).toBe('4th in AL East');

    const thirteenTeamFixtures = createFixtures();
    thirteenTeamFixtures.mlb_games = [];
    thirteenTeamFixtures.mlb_game_player_stats = [];
    thirteenTeamFixtures.mlb_game_team_stats = [];
    thirteenTeamFixtures.game_comments = [];
    for (const team of thirteenTeamFixtures.mlb_teams) {
      team.division_id = 999;
    }
    const target = thirteenTeamFixtures.mlb_teams.find(
      (team) => team.team_id === 147,
    );
    target.name = 'Zzz Yankees';
    for (let index = 0; index < 10; index += 1) {
      thirteenTeamFixtures.mlb_teams.push({
        team_id: 1000 + index,
        name: `A Club ${String(index).padStart(2, '0')}`,
        team_name: `Club ${index}`,
        abbreviation: `C${index}`,
        league_id: 103,
        division_id: 999,
        logo_url: null,
      });
    }
    await backend.reset?.(thirteenTeamFixtures);
    backend.prepare('teams.page');
    const thirteenthPlace = await teams.getMlbTeamPageData(147);
    expect(thirteenthPlace?.standing).toBe('13th in Division 999');
  });

  it('uses the latest roster position and separates pitchers by position or innings', async () => {
    const fixtures = createFixtures();
    const batter = fixtures.mlb_game_player_stats.find(
      (row) => row.player_id === 501,
    );
    fixtures.mlb_game_player_stats.push({
      ...batter,
      game_pk: 1002,
      side: 'away',
      position_abbreviation: '1B',
    });
    fixtures.mlb_game_player_stats.push({
      ...batter,
      player_id: 503,
      position_abbreviation: null,
    });
    fixtures.mlb_players.push(
      {
        player_id: 504,
        full_name: 'Casey Example',
        first_name: 'Casey',
        last_name: 'Example',
        primary_position: 'DH',
        bat_side: null,
        throw_hand: null,
        image_url: null,
      },
      {
        player_id: 505,
        full_name: 'Pat Example',
        first_name: 'Pat',
        last_name: 'Example',
        primary_position: 'Pitcher',
        bat_side: null,
        throw_hand: null,
        image_url: null,
      },
    );
    fixtures.mlb_game_player_stats.push(
      {
        ...batter,
        player_id: 504,
        position_abbreviation: 'DH',
        batting_stats: {},
        pitching_stats: { inningsPitched: '1.0', gamesStarted: 0, saves: 0 },
        fielding_stats: {},
      },
      {
        ...batter,
        player_id: 505,
        position_abbreviation: null,
        batting_stats: {},
        pitching_stats: {},
        fielding_stats: {},
      },
    );
    await backend.reset?.(fixtures);
    backend.prepare('teams.page');

    const page = await teams.getMlbTeamPageData(147);

    expect(page?.positionPlayers.map((player) => player.playerId)).toEqual([
      503, 501,
    ]);
    expect(page?.positionPlayers.map((player) => player.position)).toEqual([
      'C',
      '1B',
    ]);
    expect(page?.pitchers.map((player) => player.playerId)).toEqual([
      502, 504, 505,
    ]);
  });

  it('reports errors when reading team and season data', async () => {
    backend.prepare('teams.page');
    backend.failNext('mlb_teams', 'Team lookup unavailable');
    await expect(teams.getMlbTeamPageData(147)).rejects.toThrow(
      'Could not read MLB team 147: Team lookup unavailable',
    );

    backend.prepare('teams.page');
    backend.failNext('mlb_games', 'Team season unavailable');
    await expect(teams.getMlbTeamPageData(147)).rejects.toThrow(
      'Could not find a completed season for team 147: Team season unavailable',
    );

    backend.prepare('teams.records');
    backend.failNext('mlb_games', 'Latest season unavailable');
    await expect(teams.getMlbTeamSeasonRecords()).rejects.toThrow(
      'Could not find the latest MLB season: Latest season unavailable',
    );

    backend.prepare('teams.records');
    backend.failNext('mlb_teams', 'Team list unavailable');
    await expect(teams.getMlbTeamSeasonRecords()).rejects.toThrow(
      'Could not read MLB teams: Team list unavailable',
    );
  });

  it('reads a player, the directory, search results, and random teammates', async () => {
    backend.prepare('players.operations');

    const player = await players.getMlbPlayer(501);
    const directory = await players.getMlbPlayers(2);
    const search = await players.searchMlbPlayers('  Aaron  ', 5);
    const teammates = await players.getRandomMlbTeammates(147, 501, SEASON, 3);
    const emptySearch = await players.searchMlbPlayers('   ');

    expect(player).toMatchObject({
      playerId: 501,
      fullName: 'Aaron Example',
      batSide: 'L',
    });
    expect(directory.map((item) => item.fullName)).toEqual([
      'Aaron Example',
      'Blake Example',
    ]);
    expect(search[0]).toMatchObject({ playerId: 501 });
    expect(search[0].rank).toBeGreaterThan(0);
    expect(teammates).toEqual([
      expect.objectContaining({ playerId: 502, fullName: 'Blake Example' }),
    ]);
    expect(emptySearch).toEqual([]);
  });

  it('maps optional player fields and deduplicates multiple teammate candidates', async () => {
    const fixtures = createFixtures();
    const sparsePlayer = fixtures.mlb_players.find(
      (player) => player.player_id === 503,
    );
    Object.assign(sparsePlayer, {
      first_name: null,
      last_name: null,
      primary_position: null,
      bat_side: null,
      throw_hand: null,
      image_url: null,
    });
    const pitcherGame = fixtures.mlb_game_player_stats.find(
      (row) => row.player_id === 502,
    );
    fixtures.mlb_game_player_stats.push(
      { ...pitcherGame, game_pk: 1002, side: 'away' },
      { ...pitcherGame, player_id: 503, position_abbreviation: 'C' },
    );
    await backend.reset?.(fixtures);
    backend.prepare('players.edge');

    const directory = await players.getMlbPlayers(10);
    const sparseResult = directory.find((player) => player.playerId === 503);
    const search = await players.searchMlbPlayers('Aaron');
    const teammates = await players.getRandomMlbTeammates(147, 501, SEASON, 3);

    expect(sparseResult).toMatchObject({
      firstName: null,
      lastName: null,
      primaryPosition: null,
      batSide: null,
      throwHand: null,
      imageUrl: null,
    });
    if (backend.database) {
      expect(search[0].rank).toBeGreaterThan(0);
    } else {
      expect(search[0].rank).toBe(0);
    }
    expect(teammates.map((player) => player.playerId).sort()).toEqual([
      502, 503,
    ]);
  });

  it('returns no random teammates when no player game rows exist', async () => {
    const fixtures = createFixtures();
    fixtures.mlb_game_player_stats = [];
    await backend.reset?.(fixtures);
    backend.prepare('empty.results');

    await expect(
      players.getRandomMlbTeammates(147, 501, SEASON),
    ).resolves.toEqual([]);
  });

  it('propagates player, search, and teammate lookup errors', async () => {
    backend.prepare('players.operations');
    backend.failNext('mlb_players', 'Player lookup unavailable');
    await expect(players.getMlbPlayer(501)).rejects.toThrow(
      'Could not read MLB player 501: Player lookup unavailable',
    );

    backend.prepare('players.operations');
    backend.failNext('mlb_players', 'Player directory unavailable');
    await expect(players.getMlbPlayers()).rejects.toThrow(
      'Could not read MLB players: Player directory unavailable',
    );

    backend.prepare('players.operations');
    backend.failNextRpc('search_mlb_players', 'Player search unavailable');
    await expect(players.searchMlbPlayers('Aaron')).rejects.toThrow(
      'Could not search MLB players: Player search unavailable',
    );

    backend.prepare('players.operations');
    backend.failNext('mlb_game_player_stats', 'Teammate stats unavailable');
    await expect(
      players.getRandomMlbTeammates(147, 501, SEASON),
    ).rejects.toThrow(
      'Could not read teammates for team 147: Teammate stats unavailable',
    );

    backend.prepare('players.operations');
    backend.failNext('mlb_players', 'Teammate profiles unavailable');
    await expect(
      players.getRandomMlbTeammates(147, 501, SEASON),
    ).rejects.toThrow(
      'Could not read teammate profiles: Teammate profiles unavailable',
    );
  });

  it('builds player season splits and a profile game log', async () => {
    backend.prepare('stats.operations');

    const defaultSplit = await stats.getMlbPlayerStats({
      season: SEASON,
      playerId: 501,
    });
    const seasonSplit = await stats.getMlbPlayerStats({
      season: SEASON,
      split: 'season',
      playerId: 501,
    });
    const profile = await stats.getMlbPlayerProfileStats(501, SEASON);
    const last14Split = await stats.getMlbPlayerStats({
      season: SEASON,
      split: 'last14',
      playerId: 501,
    });
    const monthSplit = await stats.getMlbPlayerStats({
      season: SEASON,
      split: { type: 'month', value: `${SEASON}-04` },
      playerId: 501,
    });
    const allPlayerSeasons = await stats.getMlbPlayerStats({
      season: SEASON,
      split: 'season',
    });

    expect(defaultSplit[0]).toMatchObject({
      split_type: 'last_games',
      split_value: '7',
      games: 1,
      at_bats: 4,
      hits: 2,
      home_runs: 1,
    });
    expect(seasonSplit[0].split_type).toBe('season');
    expect(last14Split[0]).toMatchObject({
      split_type: 'last_games',
      split_value: '14',
    });
    expect(monthSplit[0]).toMatchObject({
      split_type: 'month',
      split_value: `${SEASON}-04`,
    });
    expect(allPlayerSeasons.map((row) => row.player_id)).toEqual(
      backend.database ? [501, 502] : [501],
    );
    expect(profile.season).toMatchObject({ player_id: 501, games: 1, hits: 2 });
    expect(profile.gameLog[0]).toMatchObject({
      gamePk: 1001,
      teamName: 'Yankees',
      opponent: 'Red Sox',
      isHome: true,
      homeScore: 5,
      awayScore: 3,
    });
  });

  it('rejects malformed month splits and propagates stats read errors', async () => {
    await expect(
      stats.getMlbPlayerStats({
        season: SEASON,
        split: { type: 'month', value: `${SEASON}-13` },
      }),
    ).rejects.toThrow('Month split must use YYYY-MM format.');

    backend.prepare('stats.operations');
    backend.failNext('mlb_game_player_stats', 'player stats unavailable');
    await expect(
      stats.getMlbPlayerStats({ season: SEASON, playerId: 501 }),
    ).rejects.toThrow(
      'Unable to read MLB player game stats: player stats unavailable',
    );
  });

  it('returns an empty player profile when there are no game rows', async () => {
    const fixtures = createFixtures();
    fixtures.mlb_game_player_stats = [];
    await backend.reset?.(fixtures);
    backend.prepare('empty.results');

    await expect(stats.getMlbPlayerProfileStats(501, SEASON)).resolves.toEqual({
      season: null,
      splits: [],
      gameLog: [],
    });
  });

  it('builds an away game log and normalizes null scores and array stats', async () => {
    const fixtures = createFixtures();
    const game = fixtures.mlb_games.find((row) => row.game_pk === 1002);
    game.home_score = null;
    const batter = fixtures.mlb_game_player_stats.find(
      (row) => row.player_id === 501,
    );
    fixtures.mlb_game_player_stats.push({
      ...batter,
      game_pk: 1002,
      side: 'away',
      batting_stats: [],
      pitching_stats: null,
    });
    await backend.reset?.(fixtures);
    backend.prepare('stats.profile.edge');

    const profile = await stats.getMlbPlayerProfileStats(501, SEASON);

    expect(profile.gameLog[0]).toMatchObject({
      gamePk: 1002,
      isHome: false,
      teamName: 'Yankees',
      opponent: 'Red Sox',
      homeScore: null,
      awayScore: 2,
      battingStats: {},
      pitchingStats: {},
    });
  });

  it('reads team logos and transforms Cloudinary URLs', async () => {
    backend.prepare('images.read');

    const logos = await images.getMlbTeamLogos();

    expect(logos[0]).toMatchObject({
      teamId: 111,
      name: 'Boston Red Sox',
      logoUrl: null,
    });
    expect(
      images.transformedImageUrl(
        'https://res.cloudinary.com/cspn/image/upload/v1/teams/147.svg',
        128,
      ),
    ).toBe(
      'https://res.cloudinary.com/cspn/image/upload/f_auto,q_auto,w_128/v1/teams/147.svg',
    );
    expect(
      images.transformedImageUrl(
        'https://res.cloudinary.com/cspn/image/upload/v1/teams/147.svg',
      ),
    ).toBe(
      'https://res.cloudinary.com/cspn/image/upload/f_auto,q_auto/v1/teams/147.svg',
    );
    expect(
      images.transformedImageUrl('https://images.example.test/501.jpg'),
    ).toBe('https://images.example.test/501.jpg');
    expect(images.transformedImageUrl(null)).toBeUndefined();
  });

  it('preserves null team logo league and division values', async () => {
    const fixtures = createFixtures();
    const team = fixtures.mlb_teams.find((row) => row.team_id === 147);
    team.league_id = null;
    team.division_id = null;
    await backend.reset?.(fixtures);
    backend.prepare('images.read');

    const logos = await images.getMlbTeamLogos();
    const yankees = logos.find((logo) => logo.teamId === 147);

    expect(yankees).toMatchObject({ leagueId: null, divisionId: null });
  });

  it('reports errors while reading team logos', async () => {
    backend.prepare('images.read');
    backend.failNext('mlb_teams', 'logo data unavailable');

    await expect(images.getMlbTeamLogos()).rejects.toThrow(
      'Could not read mlb_teams: logo data unavailable',
    );
  });

  it('returns empty or missing models for absent rows and empty queries', async () => {
    await backend.clear();
    backend.prepare('empty.results');

    expect(await players.getMlbPlayer(999)).toBeNull();
    expect(await games.getMlbNextGameForTeam(147, SEASON)).toBeNull();
    expect(await teams.getMlbTeamPageData(999)).toBeNull();
    expect(await teams.getMlbTeamSeasonRecords()).toEqual({
      season: null,
      records: new Map(),
    });
    expect(
      await stats.getMlbPlayerStats({ season: SEASON, playerId: 501 }),
    ).toEqual([]);
    expect(await players.searchMlbPlayers(' ')).toEqual([]);
  });

  it('propagates database errors from comments and box-score reads', async () => {
    backend.prepare('errors');
    backend.failNext('game_comments', 'comments are unavailable');
    backend.failNext('mlb_game_team_stats', 'team stats are unavailable');

    await expect(comments.getGameComments('1001')).rejects.toThrow(
      'comments are unavailable',
    );
    await expect(games.getMlbGameBoxScore('1001')).rejects.toThrow(
      'Could not read team stats for game 1001: team stats are unavailable',
    );
  });
});
