import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import GameBoxScore from '../../components/GameBoxScore';
import GamePage from '../../pages/GamePage';
import HomePage from '../../pages/HomePage';
import {
  getGameComments,
  postGameComment,
  type GameComment,
} from '../../lib/gameComments';
import {
  getMlbGame,
  getMlbGameBoxScore,
  type MlbGameData,
  type MlbGamePlayerStats,
} from '../../lib/mlbGames';
import {
  getLiveGamePreviews,
  getPastGamePreviews,
  getUpcomingGamePreviews,
  type LiveGamePreview,
  type PastGamePreview,
  type UpcomingGamePreview,
} from '../../lib/mlbPreviews';

jest.mock('../../lib/mlbPreviews', () => ({
  getUpcomingGamePreviews: jest.fn(),
  getPastGamePreviews: jest.fn(),
  getLiveGamePreviews: jest.fn(),
}));

jest.mock('../../lib/mlbGames', () => ({
  getMlbGame: jest.fn(),
  getMlbGameBoxScore: jest.fn(),
}));

jest.mock('../../lib/gameComments', () => ({
  getGameComments: jest.fn(),
  postGameComment: jest.fn(),
}));

const mockGetUpcomingGamePreviews = jest.mocked(getUpcomingGamePreviews);
const mockGetPastGamePreviews = jest.mocked(getPastGamePreviews);
const mockGetLiveGamePreviews = jest.mocked(getLiveGamePreviews);
const mockGetMlbGame = jest.mocked(getMlbGame);
const mockGetMlbGameBoxScore = jest.mocked(getMlbGameBoxScore);
const mockGetGameComments = jest.mocked(getGameComments);
const mockPostGameComment = jest.mocked(postGameComment);

const upcomingPreview: UpcomingGamePreview = {
  game_pk: 2001,
  status_abstract: 'Preview',
  official_date: '2026-04-20',
  home_team: { team_id: 147, team_name: 'Yankees' },
  away_team: { team_id: 111, team_name: 'Red Sox' },
};

const livePreview: LiveGamePreview = {
  game_pk: 2002,
  status_abstract: 'In Progress',
  official_date: '2026-04-21',
  home_team: { team_id: 147, team_name: 'Yankees' },
  away_team: { team_id: 111, team_name: 'Red Sox' },
  home_score: 2,
  away_score: 1,
  linescore: { inningState: 'Top', currentInningOrdinal: '7th' },
};

const pastPreview: PastGamePreview = {
  game_pk: 2003,
  status_abstract: 'Final',
  official_date: '2026-04-19',
  home_team: { team_id: 147, team_name: 'Yankees' },
  away_team: { team_id: 111, team_name: 'Red Sox' },
  home_score: 5,
  away_score: 3,
};

const finalGame: MlbGameData = {
  status_abstract: 'Final',
  official_date: '2026-04-19',
  is_final: true,
  venue_name: 'Yankee Stadium',
  home_team: { team_name: 'Yankees' },
  home_team_id: '147',
  home_score: '5',
  away_team: { team_name: 'Red Sox' },
  away_team_id: '111',
  away_score: '3',
  linescore: {
    inningState: 'End',
    currentInningOrdinal: '9th',
    innings: [
      { num: 1, away: { runs: 0 }, home: { runs: 1 } },
      { num: 2, away: { runs: 2 }, home: {} },
    ],
    teams: {
      away: { runs: 3, hits: 5, errors: 1 },
      home: { runs: 5, hits: 8, errors: 0 },
    },
  },
};

const scheduledGame: MlbGameData = {
  ...finalGame,
  status_abstract: 'Preview',
  official_date: 'not-a-date',
  is_final: false,
  venue_name: '',
  linescore: { innings: [] },
};

function playerStats(
  playerId: number,
  side: 'home' | 'away',
  fullName: string,
  battingStats: MlbGamePlayerStats['batting_stats'],
  pitchingStats: MlbGamePlayerStats['pitching_stats'],
  battingOrder: string | null = null,
): MlbGamePlayerStats {
  return {
    player_id: playerId,
    team_id: side === 'home' ? 147 : 111,
    side,
    jersey_number: null,
    position_abbreviation: null,
    batting_order: battingOrder,
    batting_stats: battingStats,
    pitching_stats: pitchingStats,
    fielding_stats: {},
    player: { full_name: fullName },
  };
}

function renderBoxScore(
  game: MlbGameData,
  comments: GameComment[] = [],
  commentsError: string | null = null,
) {
  return render(
    <MemoryRouter>
      <GameBoxScore
        game={game}
        gameId="2003"
        comments={comments}
        commentsError={commentsError}
        onPostComment={jest.fn(async () => {})}
      />
    </MemoryRouter>,
  );
}

function renderGameRoute(path = '/games/2003') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/games" element={<GamePage />} />
        <Route path="/games/:gameId" element={<GamePage />} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  mockGetUpcomingGamePreviews.mockReset();
  mockGetPastGamePreviews.mockReset();
  mockGetLiveGamePreviews.mockReset();
  mockGetMlbGame.mockReset();
  mockGetMlbGameBoxScore.mockReset();
  mockGetGameComments.mockReset();
  mockPostGameComment.mockReset();
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('home game previews', () => {
  it('shows loading while the three preview requests are pending', () => {
    mockGetUpcomingGamePreviews.mockReturnValue(new Promise(() => {}));
    mockGetPastGamePreviews.mockReturnValue(new Promise(() => {}));
    mockGetLiveGamePreviews.mockReturnValue(new Promise(() => {}));

    render(
      <MemoryRouter>
        <HomePage />
      </MemoryRouter>,
    );

    expect(screen.getByText('Loading...')).toBeInTheDocument();
    expect(mockGetUpcomingGamePreviews).toHaveBeenCalledTimes(1);
    expect(mockGetPastGamePreviews).toHaveBeenCalledTimes(1);
    expect(mockGetLiveGamePreviews).toHaveBeenCalledTimes(1);
  });

  it('renders successful live, upcoming, and completed game sections', async () => {
    mockGetUpcomingGamePreviews.mockResolvedValue({
      data: [upcomingPreview],
      error: null,
    } as never);
    mockGetPastGamePreviews.mockResolvedValue({
      data: [pastPreview],
      error: null,
    } as never);
    mockGetLiveGamePreviews.mockResolvedValue({
      data: [livePreview],
      error: null,
    } as never);

    render(
      <MemoryRouter>
        <HomePage />
      </MemoryRouter>,
    );

    expect(
      await screen.findByRole('heading', { name: 'MLB Games' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Live Games' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Upcoming Games' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Past Games' }),
    ).toBeInTheDocument();
  });

  it('shows the error state when a preview request fails', async () => {
    mockGetUpcomingGamePreviews.mockResolvedValue({
      data: null,
      error: { message: 'schedule offline' },
    } as never);
    mockGetPastGamePreviews.mockResolvedValue({
      data: null,
      error: null,
    } as never);
    mockGetLiveGamePreviews.mockResolvedValue({
      data: null,
      error: null,
    } as never);

    render(
      <MemoryRouter>
        <HomePage />
      </MemoryRouter>,
    );

    expect(
      await screen.findByText('There was an error...'),
    ).toBeInTheDocument();
  });
});

describe('game detail page', () => {
  it('handles a route without a game ID', () => {
    renderGameRoute('/games');

    expect(screen.getByText('No game was selected.')).toBeInTheDocument();
    expect(mockGetMlbGame).not.toHaveBeenCalled();
  });

  it('shows loading, then keeps the game visible when comments fail', async () => {
    let resolveGame!: (result: unknown) => void;
    mockGetMlbGame.mockReturnValue(
      new Promise((resolve) => {
        resolveGame = resolve;
      }) as never,
    );
    mockGetGameComments.mockRejectedValue('comments unavailable');
    mockGetMlbGameBoxScore.mockResolvedValue({ teams: [], players: [] });

    renderGameRoute();
    expect(screen.getByText('Loading...')).toBeInTheDocument();

    resolveGame({ data: finalGame, error: null });

    expect(
      await screen.findByRole('heading', { name: 'Line score' }),
    ).toBeInTheDocument();
    expect(
      await screen.findByText(
        'Unable to load game comments: Unable to load game comments.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByText('Yankee Stadium')).toBeInTheDocument();
  });

  it('displays an Error message when comments reject', async () => {
    mockGetMlbGame.mockResolvedValue({ data: finalGame, error: null } as never);
    mockGetGameComments.mockRejectedValue(new Error('comment query failed'));
    mockGetMlbGameBoxScore.mockResolvedValue({ teams: [], players: [] });

    renderGameRoute();

    expect(
      await screen.findByText(
        'Unable to load game comments: comment query failed',
      ),
    ).toBeInTheDocument();
  });

  it('renders an API error and a generic rejected-request error', async () => {
    mockGetMlbGame.mockResolvedValue({
      data: null,
      error: { message: 'game unavailable' },
    } as never);
    mockGetGameComments.mockResolvedValue([]);

    const { unmount } = renderGameRoute();
    expect(
      await screen.findByText('Unable to load game: game unavailable'),
    ).toBeInTheDocument();
    unmount();

    mockGetMlbGame.mockRejectedValue('network down');
    renderGameRoute();
    expect(
      await screen.findByText('Unable to load game: Unable to load game.'),
    ).toBeInTheDocument();
  });

  it('uses the message from an Error rejection', async () => {
    mockGetMlbGame.mockRejectedValue(new Error('connection lost'));
    mockGetGameComments.mockResolvedValue([]);

    renderGameRoute();

    expect(
      await screen.findByText('Unable to load game: connection lost'),
    ).toBeInTheDocument();
  });

  it('posts a flagged comment, alerts the user, and reloads comments', async () => {
    mockGetMlbGame.mockResolvedValue({ data: finalGame, error: null } as never);
    mockGetGameComments
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        { comment_id: 9, author: 'Fan', body: 'review this comment' },
      ]);
    mockPostGameComment.mockResolvedValue(true);
    mockGetMlbGameBoxScore.mockResolvedValue({ teams: [], players: [] });
    const alert = jest.spyOn(window, 'alert').mockImplementation(() => {});

    renderGameRoute();
    const author = await screen.findByPlaceholderText('Your name');
    fireEvent.change(author, { target: { value: 'Fan' } });
    fireEvent.change(screen.getByPlaceholderText('Add to the discussion'), {
      target: { value: 'review this comment' },
    });
    fireEvent.submit(author.closest('form')!);

    await waitFor(() =>
      expect(mockPostGameComment).toHaveBeenCalledWith(
        '2003',
        'Fan',
        'review this comment',
      ),
    );
    expect(alert).toHaveBeenCalledWith(
      'Comment was sent to moderator for review.',
    );
    expect(await screen.findByText('review this comment')).toBeInTheDocument();
  });

  it('posts an unflagged comment without an alert', async () => {
    mockGetMlbGame.mockResolvedValue({ data: finalGame, error: null } as never);
    mockGetGameComments.mockResolvedValueOnce([]).mockResolvedValueOnce([]);
    mockPostGameComment.mockResolvedValue(false);
    mockGetMlbGameBoxScore.mockResolvedValue({ teams: [], players: [] });
    const alert = jest.spyOn(window, 'alert').mockImplementation(() => {});

    renderGameRoute();
    const author = await screen.findByPlaceholderText('Your name');
    fireEvent.change(author, { target: { value: 'Fan' } });
    fireEvent.change(screen.getByPlaceholderText('Add to the discussion'), {
      target: { value: 'Nice play' },
    });
    fireEvent.submit(author.closest('form')!);

    await waitFor(() => expect(mockPostGameComment).toHaveBeenCalled());
    expect(alert).not.toHaveBeenCalled();
  });
});

describe('game box score rendering', () => {
  it('shows a loading message while player stats are pending', () => {
    mockGetMlbGameBoxScore.mockReturnValue(new Promise(() => {}));

    renderBoxScore(finalGame);

    expect(screen.getByText('Loading player box score…')).toBeInTheDocument();
  });

  it('renders scheduled games without scores, venue, or inning details', async () => {
    mockGetMlbGameBoxScore.mockResolvedValue({ teams: [], players: [] });

    renderBoxScore(scheduledGame);

    expect(await screen.findByText('VS')).toBeInTheDocument();
    expect(
      screen.getByText('The game has not started yet.'),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        'Player box scores will appear after the game is final.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByText('not-a-date')).toBeInTheDocument();
    expect(screen.queryByText('Yankee Stadium')).not.toBeInTheDocument();
  });

  it('renders line-score totals, batting and pitching tables, comments, and empty tables', async () => {
    const players = [
      playerStats(10, 'away', 'Away Batter Two', { atBats: 2 }, {}, '2'),
      playerStats(11, 'away', 'Away Batter One', { atBats: 3 }, {}, '1'),
      playerStats(12, 'home', 'Home Batter', {}, {}),
      playerStats(13, 'away', 'Away Pitcher', {}, { inningsPitched: '6.0' }),
    ];
    mockGetMlbGameBoxScore.mockResolvedValue({
      teams: [],
      players,
    });

    renderBoxScore(
      finalGame,
      [{ comment_id: 1, author: 'Sam', body: 'Great game!' }],
      'one comment failed',
    );

    expect(
      await screen.findByRole('heading', { name: 'Batting box score' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Away Batter One')).toBeInTheDocument();
    expect(screen.getByText('Away Batter Two')).toBeInTheDocument();
    expect(screen.getByText('Away Pitcher')).toBeInTheDocument();
    expect(
      screen.getByText('No pitching box score available.'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('No batting box score available.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Great game!')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Unable to load game comments: one comment failed',
    );
    expect(screen.getByText('Yankee Stadium')).toBeInTheDocument();
    expect(screen.getAllByText('-').length).toBeGreaterThan(0);
  });

  it('distinguishes an empty final box score and a box-score request failure', async () => {
    mockGetMlbGameBoxScore.mockResolvedValue({ teams: [], players: [] });

    const { unmount } = renderBoxScore(finalGame);
    expect(
      await screen.findByText(
        'No player box score is available for this game.',
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(
        'Inning-by-inning scoring is not available for this game.',
      ),
    ).not.toBeInTheDocument();
    unmount();

    mockGetMlbGameBoxScore.mockRejectedValue(new Error('stats query failed'));
    const errorResult = renderBoxScore(finalGame);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'stats query failed',
    );
    errorResult.unmount();

    mockGetMlbGameBoxScore.mockRejectedValue('box score unavailable');
    renderBoxScore({
      ...finalGame,
      status_abstract: 'In Progress',
      linescore: {},
    });
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Unable to load box score.',
    );
    expect(screen.getByText('In Progress')).toBeInTheDocument();
    expect(
      screen.getByText(
        'Inning-by-inning scoring is not available for this game.',
      ),
    ).toBeInTheDocument();
  });
});
