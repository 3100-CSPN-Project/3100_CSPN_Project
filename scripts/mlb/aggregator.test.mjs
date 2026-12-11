import assert from 'node:assert/strict';
import test from 'node:test';
import { buildPlayerStatSplitRows, sumStatGroup } from './aggregator.mjs';

function makeRecord(index) {
  const month = index < 5 ? '04' : '05';
  const day = String(index < 5 ? index + 1 : index - 4).padStart(2, '0');

  return {
    game_pk: 1000 + index,
    player_id: 42,
    team_id: 10,
    batting_stats: {
      atBats: 4,
      runs: 1,
      hits: 2,
      homeRuns: index === 14 ? 1 : 0,
      rbi: 2,
      stolenBases: 1,
      doubles: 1,
      totalBases: index === 14 ? 4 : 3,
      baseOnBalls: 1,
      sacFlies: 0,
    },
    pitching_stats: {
      wins: index === 14 ? 1 : 0,
      losses: 0,
      gamesStarted: 1,
      saves: 0,
      inningsPitched: '1.2',
      earnedRuns: 1,
      hits: 2,
      baseOnBalls: 1,
      strikeOuts: 3,
    },
    game: {
      season: 2026,
      official_date: `2026-${month}-${day}`,
      game_type: 'R',
      is_final: true,
    },
  };
}

test('sumStatGroup adds counting stats and recalculates rate stats', () => {
  const batting = sumStatGroup(
    [
      {
        batting_stats: {
          atBats: 4,
          hits: 2,
          doubles: 1,
          totalBases: 3,
          baseOnBalls: 1,
          sacFlies: 0,
          avg: '.500',
        },
      },
      {
        batting_stats: {
          atBats: 4,
          hits: 1,
          doubles: 0,
          totalBases: 1,
          baseOnBalls: 0,
          sacFlies: 0,
          avg: '.250',
        },
      },
    ],
    'batting_stats',
  );

  assert.equal(batting.atBats, 8);
  assert.equal(batting.hits, 3);
  assert.equal(batting.avg, 0.375);
  assert.equal(batting.obp, 0.444);
  assert.equal(batting.slg, 0.5);
  assert.equal(batting.ops, 0.944);
});

test('buildPlayerStatSplitRows creates season, rolling, and monthly rows', () => {
  const rows = buildPlayerStatSplitRows(
    [
      ...Array.from({ length: 15 }, (_, index) => makeRecord(index)),
      {
        ...makeRecord(99),
        game_pk: 1999,
        game: {
          ...makeRecord(99).game,
          game_type: 'P',
        },
      },
      {
        ...makeRecord(98),
        game_pk: 1998,
        game: {
          ...makeRecord(98).game,
          is_final: false,
        },
      },
    ],
    2026,
    '2026-10-15T12:00:00.000Z',
  );

  assert.equal(rows.length, 5);

  const season = rows.find((row) => row.split_value === 'season');
  assert.equal(season?.games, 15);
  assert.equal(season?.at_bats, 60);
  assert.equal(season?.hits, 30);
  assert.equal(season?.home_runs, 1);
  assert.equal(season?.batting_average, 0.5);
  assert.equal(season?.innings_pitched, '25.0');
  assert.equal(season?.strikeouts, 45);
  assert.equal(season?.games_started, 15);
  assert.equal(season?.wins, 1);
  assert.equal(season?.era, 5.4);
  assert.equal(season?.whip, 5.4);

  const last7 = rows.find(
    (row) => row.split_type === 'last_games' && row.split_value === '7',
  );
  assert.equal(last7?.games, 7);
  assert.deepEqual(
    last7?.source_game_pks,
    [1008, 1009, 1010, 1011, 1012, 1013, 1014],
  );

  const april = rows.find((row) => row.split_value === '2026-04');
  const may = rows.find((row) => row.split_value === '2026-05');
  assert.equal(april?.games, 5);
  assert.equal(may?.games, 10);
});

test('filters invalid game rows and keeps valid metadata fallbacks', () => {
  const nestedGame = {
    season: '2026',
    official_date: '2026-04-01T20:00:00Z',
    game_type: 'R',
    is_final: true,
  };
  const base = {
    game_pk: '101',
    player_id: '42',
    team_id: '14',
    mlb_games: nestedGame,
    batting_stats: { atBats: 1, hits: 1 },
  };
  const acceptedWithoutGameMetadata = {
    game_pk: 102,
    player_id: 42,
    team_id: 20,
    official_date: '2026-04-02',
    batting_stats: {},
  };

  const rows = buildPlayerStatSplitRows(
    [
      base,
      acceptedWithoutGameMetadata,
      { ...base, game_pk: 0 },
      { ...base, game_pk: null },
      { ...base, game_pk: '' },
      { ...base, game_pk: 'not-a-number' },
      { ...base, game_pk: 103, official_date: 'not-a-date' },
      {
        ...base,
        game_pk: 108,
        official_date: null,
        mlb_games: { ...nestedGame, official_date: null },
      },
      { ...base, game_pk: 104, mlb_games: { ...nestedGame, season: 2025 } },
      {
        ...base,
        game_pk: 105,
        mlb_games: { ...nestedGame, is_final: false },
      },
      { ...base, game_pk: 106, mlb_games: { ...nestedGame, game_type: 'P' } },
      { ...base, game_pk: 107, player_id: null },
    ],
    2026,
    '2026-10-15T12:00:00.000Z',
  );

  const season = rows.find((row) => row.split_value === 'season');
  assert.equal(rows.length, 4);
  assert.deepEqual(season?.source_game_pks, [101, 102]);
  assert.deepEqual(season?.team_ids, [14, 20]);
  assert.equal(season?.games, 2);
});

test('sumStatGroup handles missing and invalid batting counts and rate denominators', () => {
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

  assert.equal(batting.atBats, 3);
  assert.equal(batting.runs, undefined);
  assert.equal(batting.gameScore, undefined);
  assert.equal(batting.totalBases, 1);
  assert.equal(batting.avg, 0.333);
  assert.equal(batting.slg, 0.333);
  assert.equal(batting.obp, 0.333);
  assert.equal(batting.ops, 0.666);
  assert.equal(batting.stolenBasePercentage, undefined);

  const noAtBats = sumStatGroup(
    [{ batting_stats: { hits: 2, stolenBases: 0, caughtStealing: 0 } }],
    'batting_stats',
  );
  assert.equal(noAtBats.avg, undefined);
  assert.equal(noAtBats.ops, undefined);
  assert.equal(noAtBats.stolenBasePercentage, undefined);

  const stolenBaseRate = sumStatGroup(
    [
      {
        batting_stats: {
          atBats: 1,
          hits: 0,
          stolenBases: 2,
          caughtStealing: 1,
        },
      },
    ],
    'batting_stats',
  );
  assert.equal(stolenBaseRate.stolenBasePercentage, 0.667);
});

test('sumStatGroup parses innings and guards pitching rate denominators', () => {
  const zeroInnings = sumStatGroup(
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
  assert.equal(zeroInnings.inningsPitched, '0.0');
  assert.equal(zeroInnings.era, undefined);
  assert.equal(zeroInnings.whip, undefined);
  assert.equal(zeroInnings.strikePercentage, undefined);
  assert.equal(zeroInnings.groundOutsToAirouts, undefined);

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
  assert.equal(nonStandardInnings.inningsPitched, '1.2');
  assert.equal(nonStandardInnings.era, 5.4);
  assert.equal(nonStandardInnings.whip, 7.2);
  assert.equal(nonStandardInnings.strikePercentage, 0.6);
  assert.equal(nonStandardInnings.pitchesPerInning, 12);
  assert.equal(nonStandardInnings.groundOutsToAirouts, 2);
});

test('sumStatGroup derives fielding rate from fallback chances and skips zero chances', () => {
  const fallbackChances = sumStatGroup(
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
  assert.equal(fallbackChances.fielding, 0.833);

  const zeroChances = sumStatGroup(
    [{ fielding_stats: { putOuts: 0, assists: 0, errors: 0, chances: 0 } }],
    'fielding_stats',
  );
  assert.equal(zeroChances.fielding, undefined);
});

test('rolling splits count distinct games and sort distinct teams', () => {
  const duplicateGame = {
    ...makeRecord(14),
    team_id: 20,
    batting_stats: {},
    pitching_stats: {},
    fielding_stats: {},
  };
  const rows = buildPlayerStatSplitRows(
    [
      ...Array.from({ length: 15 }, (_, index) => makeRecord(index)),
      duplicateGame,
    ],
    2026,
    '2026-10-15T12:00:00.000Z',
  );
  const season = rows.find((row) => row.split_value === 'season');
  const last7 = rows.find(
    (row) => row.split_type === 'last_games' && row.split_value === '7',
  );

  assert.equal(season?.games, 15);
  assert.deepEqual(season?.team_ids, [10, 20]);
  assert.equal(last7?.games, 7);
  assert.deepEqual(
    last7?.source_game_pks,
    [1008, 1009, 1010, 1011, 1012, 1013, 1014],
  );
  assert.deepEqual(last7?.team_ids, [10, 20]);
});

test('supports explicit game types and the default calculation timestamp', () => {
  const rows = buildPlayerStatSplitRows(
    [
      {
        game_pk: 2001,
        player_id: 42,
        team_id: 10,
        game: {
          season: 2026,
          official_date: '2026-10-01',
          game_type: 'P',
        },
      },
    ],
    2026,
    undefined,
    { gameType: 'P' },
  );
  const season = rows.find((row) => row.split_value === 'season');

  assert.equal(season?.game_type, 'P');
  assert.equal(season?.games, 1);
  assert.ok(Number.isFinite(Date.parse(season?.calculated_at ?? '')));
});
