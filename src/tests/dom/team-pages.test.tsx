import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import TeamListPage from '../../pages/TeamListPage';
import TeamPage from '../../pages/TeamPage';
import {
  getMlbTeamLogos,
  transformedImageUrl,
  type MlbTeamLogo,
} from '../../lib/mlbImages.js';
import {
  getMlbTeamPageData,
  getMlbTeamSeasonRecords,
  type MlbTeamPageData,
  type MlbTeamPlayer,
  type MlbTeamRecord,
} from '../../lib/mlbTeams.js';

jest.mock('../../lib/mlbImages.js', () => ({
  getMlbTeamLogos: jest.fn(),
  transformedImageUrl: jest.fn((url: string | null, width?: number) =>
    url ? `${url}?width=${width}` : undefined,
  ),
}));

jest.mock('../../lib/mlbTeams.js', () => ({
  getMlbTeamPageData: jest.fn(),
  getMlbTeamSeasonRecords: jest.fn(),
}));

jest.mock('../../components/FavoriteButton', () => ({
  __esModule: true,
  default: () => <button type="button">Favorite team</button>,
}));

const mockGetTeamLogos = jest.mocked(getMlbTeamLogos);
const mockTransformImageUrl = jest.mocked(transformedImageUrl);
const mockGetTeamPageData = jest.mocked(getMlbTeamPageData);
const mockGetTeamSeasonRecords = jest.mocked(getMlbTeamSeasonRecords);

const teamLogos = [
  {
    teamId: 147,
    name: 'New York Yankees',
    logoUrl: 'https://assets.example/yankees.svg',
    leagueId: 103,
    divisionId: 201,
  },
  {
    teamId: 111,
    name: 'Boston Red Sox',
    logoUrl: null,
    leagueId: 103,
    divisionId: 201,
  },
  {
    teamId: 141,
    name: 'Toronto Blue Jays',
    logoUrl: null,
    leagueId: 103,
    divisionId: 201,
  },
  {
    teamId: 700,
    name: 'Unrecorded Alpha',
    logoUrl: null,
    leagueId: 103,
    divisionId: 201,
  },
  {
    teamId: 701,
    name: 'Unrecorded Beta',
    logoUrl: null,
    leagueId: 103,
    divisionId: 201,
  },
  {
    teamId: 119,
    name: 'Los Angeles Dodgers',
    logoUrl: null,
    leagueId: 104,
    divisionId: 203,
  },
  {
    teamId: 999,
    name: 'Unclassified Team',
    logoUrl: null,
    leagueId: 999,
    divisionId: 999,
  },
] satisfies MlbTeamLogo[];

const records = new Map<number, MlbTeamRecord>([
  [147, { wins: 10, losses: 5, ties: 0 }],
  [111, { wins: 8, losses: 4, ties: 0 }],
  [141, { wins: 8, losses: 4, ties: 0 }],
]);

function makePlayer(
  playerId: number,
  fullName: string,
  position: string,
  stats: Record<string, number | string | null>,
): MlbTeamPlayer {
  return {
    playerId,
    fullName,
    position,
    stats: {
      season: 2026,
      game_type: 'R',
      player_id: playerId,
      split_type: 'season',
      split_value: 'season',
      start_date: '2026-04-01',
      end_date: '2026-09-01',
      games: 10,
      at_bats: null,
      runs: null,
      hits: null,
      home_runs: null,
      rbi: null,
      stolen_bases: null,
      batting_average: null,
      obp: null,
      ops: null,
      wins: null,
      losses: null,
      era: null,
      games_started: null,
      saves: null,
      innings_pitched: null,
      strikeouts: null,
      whip: null,
      team_ids: [147],
      batting_stats: {},
      pitching_stats: {},
      fielding_stats: {},
      source_game_pks: [],
      calculated_at: '2026-09-01T12:00:00.000Z',
      ...stats,
    },
  } as unknown as MlbTeamPlayer;
}

function pending<T>(): Promise<T> {
  return new Promise<T>(() => undefined);
}

function makeTeamPage(
  overrides: Partial<MlbTeamPageData> = {},
): MlbTeamPageData {
  return {
    team: {
      teamId: 147,
      name: 'New York Yankees',
      abbreviation: 'NYY',
      logoUrl: 'https://assets.example/yankees.svg',
    },
    season: 2026,
    wins: 8,
    losses: 4,
    ties: 1,
    standing: '1st in AL East',
    positionPlayers: [],
    pitchers: [],
    recentGames: [],
    ...overrides,
  };
}

function renderTeamDetail(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/teams/:teamId" element={<TeamPage />} />
        <Route path="/teams/*" element={<TeamPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('team directory page', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetTeamLogos.mockResolvedValue(teamLogos);
    mockGetTeamSeasonRecords.mockResolvedValue({
      season: 2026,
      records,
    });
    mockTransformImageUrl.mockImplementation((url, width) =>
      url ? `${url}?width=${width}` : undefined,
    );
  });

  it('shows loading, empty, and error states', async () => {
    mockGetTeamLogos.mockReturnValue(pending<MlbTeamLogo[]>());
    mockGetTeamSeasonRecords.mockReturnValue(
      pending<Awaited<ReturnType<typeof getMlbTeamSeasonRecords>>>(),
    );
    const loading = render(
      <MemoryRouter>
        <TeamListPage />
      </MemoryRouter>,
    );
    expect(screen.getByText('Loading teams...')).toBeInTheDocument();
    loading.unmount();

    mockGetTeamLogos.mockResolvedValueOnce([]);
    mockGetTeamSeasonRecords.mockResolvedValueOnce({
      season: 2026,
      records,
    });
    const empty = render(
      <MemoryRouter>
        <TeamListPage />
      </MemoryRouter>,
    );
    expect(
      await screen.findByText('No teams have been imported yet.'),
    ).toBeInTheDocument();
    expect(screen.getByText('0 teams')).toBeInTheDocument();
    empty.unmount();

    mockGetTeamLogos.mockRejectedValueOnce(new Error('Logo service offline'));
    const error = render(
      <MemoryRouter>
        <TeamListPage />
      </MemoryRouter>,
    );
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Logo service offline',
    );
    error.unmount();

    mockGetTeamLogos.mockRejectedValueOnce('logo response unavailable');
    render(
      <MemoryRouter>
        <TeamListPage />
      </MemoryRouter>,
    );
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'logo response unavailable',
    );
  });

  it('ignores directory requests that settle after unmount', async () => {
    let resolveLogos!: (logos: MlbTeamLogo[]) => void;
    let resolveRecords!: (
      value: Awaited<ReturnType<typeof getMlbTeamSeasonRecords>>,
    ) => void;
    mockGetTeamLogos.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveLogos = resolve;
      }),
    );
    mockGetTeamSeasonRecords.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveRecords = resolve;
      }),
    );
    const first = render(
      <MemoryRouter>
        <TeamListPage />
      </MemoryRouter>,
    );
    first.unmount();
    await act(async () => {
      resolveLogos([]);
      resolveRecords({ season: 2026, records });
      await Promise.resolve();
    });

    let rejectLogos!: (reason: Error) => void;
    let rejectRecords!: (reason: Error) => void;
    mockGetTeamLogos.mockReturnValueOnce(
      new Promise((_, reject) => {
        rejectLogos = reject;
      }),
    );
    mockGetTeamSeasonRecords.mockReturnValueOnce(
      new Promise((_, reject) => {
        rejectRecords = reject;
      }),
    );
    const second = render(
      <MemoryRouter>
        <TeamListPage />
      </MemoryRouter>,
    );
    second.unmount();
    await act(async () => {
      rejectLogos(new Error('late logo failure'));
      rejectRecords(new Error('late record failure'));
      await Promise.resolve();
    });
  });

  it('groups teams, sorts standings, filters case-insensitively, and handles no matches', async () => {
    render(
      <MemoryRouter>
        <TeamListPage />
      </MemoryRouter>,
    );

    expect(
      await screen.findByRole('heading', { name: 'American League (AL)' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'National League (NL)' }),
    ).toBeInTheDocument();
    expect(screen.getByText('7 teams')).toBeInTheDocument();

    const yankeesLink = screen.getByRole('link', {
      name: 'New York Yankees',
    });
    expect(yankeesLink).toHaveAttribute('href', '/teams/147');
    expect(yankeesLink.querySelector('img')).toHaveAttribute(
      'src',
      'https://assets.example/yankees.svg?width=128',
    );

    const teamLinks = screen
      .getAllByRole('link')
      .filter((link) => link.getAttribute('href')?.startsWith('/teams/'));
    expect(teamLinks.map((link) => link.getAttribute('href'))).toEqual([
      '/teams/147',
      '/teams/111',
      '/teams/141',
      '/teams/700',
      '/teams/701',
      '/teams/119',
    ]);

    fireEvent.change(screen.getByRole('searchbox', { name: 'Search teams' }), {
      target: { value: '  yAnKeEs  ' },
    });
    expect(screen.getByText('1 team')).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'New York Yankees' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: 'Boston Red Sox' }),
    ).not.toBeInTheDocument();

    fireEvent.change(screen.getByRole('searchbox', { name: 'Search teams' }), {
      target: { value: 'absent' },
    });
    expect(screen.getByText('0 teams')).toBeInTheDocument();
    expect(screen.getByText('No teams match "absent".')).toBeInTheDocument();
  });
});

describe('team detail page', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetTeamPageData.mockResolvedValue(makeTeamPage());
    mockTransformImageUrl.mockImplementation((url, width) =>
      url ? `${url}?width=${width}` : undefined,
    );
  });

  it('handles invalid IDs, loading, missing teams, and errors', async () => {
    const invalid = renderTeamDetail('/teams/not-a-number');
    expect(screen.getByRole('alert')).toHaveTextContent('Invalid team ID.');
    expect(mockGetTeamPageData).not.toHaveBeenCalled();
    invalid.unmount();

    const missingId = renderTeamDetail('/teams/');
    expect(screen.getByRole('alert')).toHaveTextContent('Invalid team ID.');
    missingId.unmount();

    mockGetTeamPageData.mockReturnValueOnce(pending<MlbTeamPageData | null>());
    const loading = renderTeamDetail('/teams/147');
    expect(screen.getByText('Loading team...')).toBeInTheDocument();
    loading.unmount();

    mockGetTeamPageData.mockResolvedValueOnce(null);
    renderTeamDetail('/teams/147');
    expect(await screen.findByText('Team not found.')).toBeInTheDocument();

    mockGetTeamPageData.mockRejectedValueOnce('service unavailable');
    renderTeamDetail('/teams/147');
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'service unavailable',
    );
  });

  it('renders team leaders, depth charts, recent results, and a transformed logo', async () => {
    const positionPlayers = [
      makePlayer(501, 'Aaron Able', '1B', {
        at_bats: 100,
        batting_average: 0.31,
        home_runs: 25,
        rbi: 80,
        ops: 0.95,
      }),
      makePlayer(502, 'Bench Bat', 'OF', {
        at_bats: 0,
        batting_average: 0.99,
        home_runs: null,
        rbi: null,
        ops: 0.99,
      }),
      makePlayer(503, 'Zack Zed', 'C', {
        at_bats: 90,
        batting_average: 0.29,
        home_runs: 25,
        rbi: 80,
        ops: 0.91,
      }),
    ];
    const pitchers = [
      makePlayer(601, 'Pat Starter', 'SP', {
        wins: 12,
        era: 2.1,
        innings_pitched: '80.0',
        strikeouts: 100,
        saves: 0,
        games_started: 10,
      }),
      makePlayer(602, 'Sam Closer', 'RP', {
        wins: 3,
        era: 0,
        innings_pitched: '0.0',
        strikeouts: 20,
        saves: 12,
        games_started: 0,
      }),
    ];
    mockGetTeamPageData.mockResolvedValueOnce(
      makeTeamPage({
        positionPlayers,
        pitchers,
        recentGames: [
          {
            gamePk: 1001,
            date: '2026-09-01',
            opponent: 'Red Sox',
            isHome: true,
            teamScore: 5,
            opponentScore: 2,
            result: 'W',
          },
          {
            gamePk: 1002,
            date: '2026-08-31',
            opponent: 'Blue Jays',
            isHome: false,
            teamScore: 2,
            opponentScore: 4,
            result: 'L',
          },
          {
            gamePk: 1003,
            date: '2026-08-30',
            opponent: 'Orioles',
            isHome: true,
            teamScore: 3,
            opponentScore: 3,
            result: 'T',
          },
        ],
      }),
    );

    renderTeamDetail('/teams/147');

    expect(
      await screen.findByRole('heading', { name: 'New York Yankees' }),
    ).toBeInTheDocument();
    expect(screen.getByText('8-4-1')).toBeInTheDocument();
    expect(screen.getByText('.310')).toBeInTheDocument();
    expect(
      screen
        .getAllByRole('link', { name: 'Aaron Able' })
        .some((link) => link.getAttribute('href') === '/players/501'),
    ).toBe(true);
    expect(
      screen.getAllByRole('link', { name: 'Pat Starter' }).length,
    ).toBeGreaterThan(0);
    expect(
      screen.getAllByRole('link', { name: 'Sam Closer' }).length,
    ).toBeGreaterThan(0);
    expect(screen.getByText('vs. Red Sox')).toBeInTheDocument();
    expect(screen.getByText('@ Blue Jays')).toBeInTheDocument();
    expect(screen.getByText('5–2')).toBeInTheDocument();
    expect(screen.getByText('W')).toBeInTheDocument();
    expect(screen.getByText('L')).toBeInTheDocument();
    expect(screen.getByText('T')).toBeInTheDocument();
    expect(document.querySelector('.team-logo')).toHaveAttribute(
      'src',
      'https://assets.example/yankees.svg?width=256',
    );
  });

  it('shows empty roster and recent-game states with the fallback logo', async () => {
    mockGetTeamPageData.mockResolvedValueOnce(
      makeTeamPage({
        team: {
          teamId: 147,
          name: 'New York Yankees',
          abbreviation: 'NYY',
          logoUrl: null,
        },
        ties: 0,
      }),
    );
    mockTransformImageUrl.mockReturnValueOnce(undefined);

    renderTeamDetail('/teams/147');

    expect(
      await screen.findByRole('heading', { name: 'New York Yankees' }),
    ).toBeInTheDocument();
    expect(screen.getByText('8-4')).toBeInTheDocument();
    expect(
      screen.getAllByText('No players found for this season.'),
    ).toHaveLength(2);
    expect(screen.getByText('No completed games found.')).toBeInTheDocument();
    expect(screen.getAllByText('No stats')).toHaveLength(8);
    expect(screen.getByAltText('New York Yankees logo')).toHaveAttribute(
      'src',
      'https://www.mlbstatic.com/team-logos/147.svg',
    );
  });
});
