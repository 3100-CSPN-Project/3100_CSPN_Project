import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, jest, test } from '@jest/globals';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import PlayerListPage from '../../pages/PlayerListPage';
import PlayerPage from '../../pages/PlayerPage';
import {
  getMlbPlayer,
  getMlbPlayers,
  getRandomMlbTeammates,
  searchMlbPlayers,
} from '../../lib/mlbPlayers.js';
import { getMlbNextGameForTeam } from '../../lib/mlbGames.js';
import { getMlbPlayerProfileStats } from '../../lib/mlbStats.js';
import type { MlbPlayer } from '../../lib/mlbPlayers.js';
import type {
  MlbPlayerGameLogRow,
  MlbPlayerProfileStats,
  MlbPlayerStatRow,
} from '../../lib/mlbStats.js';

jest.mock('../../lib/mlbPlayers.js', () => ({
  getMlbPlayer: jest.fn(),
  getMlbPlayers: jest.fn(),
  getRandomMlbTeammates: jest.fn(),
  searchMlbPlayers: jest.fn(),
}));
jest.mock('../../lib/mlbGames.js', () => ({
  getMlbNextGameForTeam: jest.fn(),
}));
jest.mock('../../lib/mlbStats.js', () => ({
  getMlbPlayerProfileStats: jest.fn(),
}));
jest.mock('../../lib/mlbImages.js', () => ({
  transformedImageUrl: jest.fn((url: string | null) => url ?? undefined),
}));
jest.mock('../../components/FavoriteButton', () => ({
  __esModule: true,
  default: () => <button type="button">Favorite player</button>,
}));

const mockGetMlbPlayer = jest.mocked(getMlbPlayer);
const mockGetMlbPlayers = jest.mocked(getMlbPlayers);
const mockGetRandomMlbTeammates = jest.mocked(getRandomMlbTeammates);
const mockSearchMlbPlayers = jest.mocked(searchMlbPlayers);
const mockGetMlbNextGame = jest.mocked(getMlbNextGameForTeam);
const mockGetProfileStats = jest.mocked(getMlbPlayerProfileStats);

const batter: MlbPlayer = {
  playerId: 501,
  fullName: 'Aaron Example',
  firstName: 'Aaron',
  lastName: 'Example',
  primaryPosition: 'RF',
  batSide: 'L',
  throwHand: 'R',
  imageUrl: 'https://images.example.test/501.jpg',
};

const teammate: MlbPlayer = {
  playerId: 503,
  fullName: 'Casey Teammate',
  firstName: 'Casey',
  lastName: 'Teammate',
  primaryPosition: 'C',
  batSide: null,
  throwHand: null,
  imageUrl: null,
};

function makeStatRow(
  overrides: Partial<MlbPlayerStatRow> = {},
): MlbPlayerStatRow {
  return {
    season: 2026,
    game_type: 'R',
    player_id: 501,
    split_type: 'season',
    split_value: 'season',
    start_date: '2026-04-15',
    end_date: '2026-04-15',
    games: 1,
    at_bats: 4,
    runs: 1,
    hits: 2,
    home_runs: 1,
    rbi: 3,
    stolen_bases: 0,
    batting_average: 0.5,
    obp: 0.6,
    ops: 1.85,
    wins: null,
    losses: null,
    era: null,
    games_started: null,
    saves: null,
    innings_pitched: null,
    strikeouts: null,
    whip: null,
    team_ids: [147],
    batting_stats: { atBats: 4, hits: 2, homeRuns: 1, rbi: 3 },
    pitching_stats: {},
    fielding_stats: {},
    source_game_pks: [1001],
    calculated_at: '2026-04-16T00:00:00.000Z',
    ...overrides,
  };
}

function makeGameLogRow(
  gamePk: number,
  overrides: Partial<MlbPlayerGameLogRow> = {},
): MlbPlayerGameLogRow {
  return {
    gamePk,
    date: `2026-04-${String(gamePk - 1000).padStart(2, '0')}`,
    teamId: 147,
    teamName: 'Yankees',
    opponent: 'Red Sox',
    isHome: true,
    homeScore: 5,
    awayScore: 3,
    battingStats: { atBats: '4', hits: '2', homeRuns: '1', rbi: '3' },
    pitchingStats: {
      inningsPitched: '6.0',
      earnedRuns: '2',
      strikeOuts: '7',
    },
    ...overrides,
  };
}

function makeProfileStats(
  overrides: Partial<MlbPlayerProfileStats> = {},
): MlbPlayerProfileStats {
  return {
    season: makeStatRow(),
    splits: [
      makeStatRow({ split_type: 'season', split_value: 'season' }),
      makeStatRow({
        split_type: 'last_games',
        split_value: '7',
        wins: null,
        losses: null,
      }),
      makeStatRow({
        split_type: 'month',
        split_value: '2026-04',
        wins: 2,
        losses: 1,
      }),
    ],
    gameLog: [makeGameLogRow(1001)],
    ...overrides,
  };
}

function renderPlayerPage(initialEntry = '/players/501') {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route path="/players/:playerId" element={<PlayerPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

async function flushSearchDelay() {
  await act(async () => {
    jest.advanceTimersByTime(250);
    await Promise.resolve();
  });
}

beforeEach(() => {
  mockGetMlbPlayers.mockReset().mockResolvedValue([batter]);
  mockSearchMlbPlayers.mockReset().mockResolvedValue([]);
  mockGetMlbPlayer.mockReset().mockResolvedValue(batter);
  mockGetProfileStats.mockReset().mockResolvedValue(makeProfileStats());
  mockGetRandomMlbTeammates.mockReset().mockResolvedValue([teammate]);
  mockGetMlbNextGame.mockReset().mockResolvedValue({
    gamePk: 2001,
    officialDate: '2026-04-20',
    homeTeamName: 'Yankees',
    awayTeamName: 'Red Sox',
  });
});

afterEach(() => {
  jest.useRealTimers();
});

test('player directory loads, searches after its debounce, and shows empty matches', async () => {
  jest.useFakeTimers();
  mockGetMlbPlayers.mockResolvedValue([
    batter,
    { ...teammate, primaryPosition: null },
  ]);
  render(
    <MemoryRouter>
      <PlayerListPage />
    </MemoryRouter>,
  );

  expect(screen.getByText('Loading players...')).toBeInTheDocument();
  await flushSearchDelay();
  expect(
    screen.getByRole('link', { name: 'Aaron Example · RF' }),
  ).toHaveAttribute('href', '/players/501');
  expect(screen.getByRole('link', { name: 'Casey Teammate' })).toHaveAttribute(
    'href',
    '/players/503',
  );

  fireEvent.change(screen.getByRole('searchbox'), {
    target: { value: '  Aaron  ' },
  });
  await flushSearchDelay();
  expect(mockSearchMlbPlayers).toHaveBeenCalledWith('  Aaron  ');
  expect(
    screen.getByText('No players matched that search.'),
  ).toBeInTheDocument();

  fireEvent.change(screen.getByRole('searchbox'), {
    target: { value: '   ' },
  });
  await flushSearchDelay();
  expect(mockGetMlbPlayers).toHaveBeenCalledTimes(2);
  expect(mockSearchMlbPlayers).toHaveBeenCalledTimes(1);

  mockSearchMlbPlayers.mockRejectedValueOnce(
    new Error('player directory unavailable'),
  );
  fireEvent.change(screen.getByRole('searchbox'), {
    target: { value: 'Morgan' },
  });
  await flushSearchDelay();
  expect(screen.getByRole('alert')).toHaveTextContent(
    'player directory unavailable',
  );
});

test('player directory shows initial empty results and reports rejected searches', async () => {
  jest.useFakeTimers();
  mockGetMlbPlayers.mockResolvedValue([]);
  render(
    <MemoryRouter>
      <PlayerListPage />
    </MemoryRouter>,
  );
  await flushSearchDelay();
  expect(screen.getByText('No players found.')).toBeInTheDocument();

  mockSearchMlbPlayers.mockRejectedValue('search unavailable');
  fireEvent.change(screen.getByRole('searchbox'), {
    target: { value: 'Aaron' },
  });
  await flushSearchDelay();
  expect(screen.getByRole('alert')).toHaveTextContent('search unavailable');
});

test('player page handles invalid IDs, missing players, and load errors', async () => {
  const invalidPage = renderPlayerPage('/players/not-a-number');
  expect(screen.getByRole('alert')).toHaveTextContent('Invalid player ID.');
  expect(mockGetMlbPlayer).not.toHaveBeenCalled();
  invalidPage.unmount();

  mockGetMlbPlayer.mockResolvedValueOnce(null);
  const missingPlayerPage = renderPlayerPage('/players/502');
  expect(screen.getByText('Loading player...')).toBeInTheDocument();
  expect(await screen.findByText('Player not found.')).toBeInTheDocument();
  missingPlayerPage.unmount();

  mockGetMlbPlayer.mockRejectedValueOnce(new Error('player service offline'));
  renderPlayerPage('/players/503');
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'player service offline',
  );
});

test('batter page renders stats, teammates, next game, splits, and full game log', async () => {
  const gameLog = [
    makeGameLogRow(1001),
    makeGameLogRow(1002, {
      isHome: false,
      homeScore: 4,
      awayScore: 2,
      opponent: 'Orioles',
      battingStats: { atBats: '3', hits: '1', rbi: '1' },
      pitchingStats: { strikeouts: '3' },
    }),
    makeGameLogRow(1003, { homeScore: 1, awayScore: 1 }),
    makeGameLogRow(1004, { homeScore: null, awayScore: 2, opponent: null }),
    ...Array.from({ length: 4 }, (_, index) =>
      makeGameLogRow(1005 + index, {
        battingStats: { atBats: 'bad', hits: null },
        pitchingStats: { inningsPitched: '', strikeouts: '2' },
      }),
    ),
  ];
  mockGetProfileStats.mockResolvedValue(makeProfileStats({ gameLog }));
  renderPlayerPage();

  expect(screen.getByText('Loading player...')).toBeInTheDocument();
  expect(
    await screen.findByRole('heading', { name: /Aaron Example/ }),
  ).toBeInTheDocument();
  expect(screen.getByAltText('Aaron Example')).toHaveAttribute(
    'src',
    batter.imageUrl,
  );
  expect(screen.getByText('AVG')).toBeInTheDocument();
  expect(screen.getAllByText('.500').length).toBeGreaterThan(0);
  expect(
    screen.getByRole('link', { name: /Red Sox at Yankees/ }),
  ).toHaveAttribute('href', '/game/2001');
  expect(
    screen.getByRole('link', { name: 'Casey Teammate · C' }),
  ).toHaveAttribute('href', '/players/503');

  const tablist = screen.getByRole('tablist');
  fireEvent.keyDown(tablist, { key: 'x' });
  expect(screen.getByRole('tab', { name: 'Stats' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  fireEvent.keyDown(tablist, { key: 'ArrowRight' });
  expect(screen.getByRole('tab', { name: 'Splits' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  expect(screen.getByRole('row', { name: /Season/ })).toBeInTheDocument();
  expect(screen.getByRole('row', { name: /Last 7 games/ })).toBeInTheDocument();
  expect(screen.getByRole('row', { name: /April/ })).toBeInTheDocument();

  fireEvent.keyDown(tablist, { key: 'ArrowLeft' });
  fireEvent.click(screen.getByRole('tab', { name: 'Game Log' }));
  const gameLogTable = screen.getByRole('table');
  let gameLogRows = within(gameLogTable).getAllByRole('row');
  expect(gameLogRows.some((row) => row.textContent?.includes('W 5–3'))).toBe(
    true,
  );
  expect(gameLogRows.some((row) => row.textContent?.includes('L 2–4'))).toBe(
    true,
  );
  expect(gameLogRows.some((row) => row.textContent?.includes('T 1–1'))).toBe(
    true,
  );
  expect(gameLogRows.some((row) => row.textContent?.includes('—'))).toBe(true);
  expect(gameLogRows).toHaveLength(8);

  fireEvent.change(screen.getByLabelText('Games shown'), {
    target: { value: '7' },
  });
  gameLogRows = within(gameLogTable).getAllByRole('row');
  expect(gameLogRows).toHaveLength(8);
  fireEvent.change(screen.getByLabelText('Games shown'), {
    target: { value: 'all' },
  });
  gameLogRows = within(gameLogTable).getAllByRole('row');
  expect(gameLogRows).toHaveLength(9);

  fireEvent.keyDown(tablist, { key: 'End' });
  expect(screen.getByRole('heading', { name: 'Bio' })).toBeInTheDocument();
  fireEvent.keyDown(tablist, { key: 'Home' });
  expect(
    screen.getByRole('heading', { name: 'Performance Stats' }),
  ).toBeInTheDocument();
});

test('empty player profiles use fallback identity and empty split and game states', async () => {
  const playerWithoutDetails: MlbPlayer = {
    ...batter,
    fullName: 'Unknown Player',
    primaryPosition: null,
    batSide: null,
    throwHand: null,
    imageUrl: null,
  };
  mockGetMlbPlayer.mockResolvedValue(playerWithoutDetails);
  mockGetProfileStats.mockResolvedValue({
    season: null,
    splits: [],
    gameLog: [],
  });
  mockGetRandomMlbTeammates.mockResolvedValue([]);
  renderPlayerPage('/players/504');

  expect(
    await screen.findByRole('heading', { name: 'Unknown Player' }),
  ).toBeInTheDocument();
  expect(screen.getByText('Position unavailable')).toBeInTheDocument();
  expect(
    screen.getByText('Batting and throwing information unavailable'),
  ).toBeInTheDocument();
  expect(
    screen.getByText('Player', { selector: '.player-icon' }),
  ).toBeInTheDocument();
  expect(screen.getByText('next game not found')).toBeInTheDocument();
  expect(screen.getByText('No teammates found.')).toBeInTheDocument();

  fireEvent.click(screen.getByRole('tab', { name: 'Splits' }));
  expect(screen.getByText('Splits not found.')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('tab', { name: 'Game Log' }));
  expect(screen.getByText('Game log not found.')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('tab', { name: 'News' }));
  expect(
    screen.getByRole('heading', { name: 'Related News' }),
  ).toBeInTheDocument();
});

test('relief pitchers highlight saves instead of wins', async () => {
  mockGetMlbPlayer.mockResolvedValue({
    ...batter,
    fullName: 'Reliever Example',
    primaryPosition: 'RP',
    imageUrl: null,
  });
  mockGetProfileStats.mockResolvedValue(
    makeProfileStats({
      season: makeStatRow({
        wins: 3,
        losses: 1,
        games_started: 0,
        saves: 12,
        era: 2.5,
        strikeouts: 40,
        whip: 1.1,
      }),
      splits: [],
      gameLog: [],
    }),
  );

  renderPlayerPage('/players/505');
  expect(
    await screen.findByRole('heading', { name: 'Reliever Example' }),
  ).toBeInTheDocument();
  expect(screen.getByText('Saves')).toBeInTheDocument();
  expect(screen.getByText('12')).toBeInTheDocument();
});

test('starting pitchers show wins when they have started games', async () => {
  mockGetMlbPlayer.mockResolvedValue({
    ...batter,
    fullName: 'Starter Example',
    primaryPosition: 'SP',
    imageUrl: null,
  });
  mockGetProfileStats.mockResolvedValue(
    makeProfileStats({
      season: makeStatRow({
        wins: 14,
        losses: 6,
        games_started: 20,
        saves: 0,
        era: 3.1,
        strikeouts: 125,
        whip: 1.2,
      }),
      splits: [],
      gameLog: [],
    }),
  );

  renderPlayerPage('/players/506');
  expect(
    await screen.findByRole('heading', { name: 'Starter Example' }),
  ).toBeInTheDocument();
  expect(screen.getByText('Wins')).toBeInTheDocument();
  expect(screen.getByText('14')).toBeInTheDocument();
});
