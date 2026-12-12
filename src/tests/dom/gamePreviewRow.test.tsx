import { test, beforeAll, expect } from '@jest/globals';
import { Preview } from '../../lib/mlbPreviews';
import GamePreviewRow, {
  parseGameCards,
} from '../../components/GamePreviewRow';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

let liveData: Preview[];
let upcomingData: Preview[];
let pastData: Preview[];
let badData: Preview[];

beforeAll(() => {
  upcomingData = [
    {
      game_pk: 12345,
      status_abstract: 'Preview',
      official_date: '2026-04-01',
      home_team: {
        team_id: 137,
        team_name: 'Giants',
      },
      away_team: {
        team_id: 119,
        team_name: 'Dodgers',
      },
    },
    {
      game_pk: 12346,
      status_abstract: 'Preview',
      official_date: '2026-04-02',
      home_team: {
        team_id: 137,
        team_name: 'Giants',
      },
      away_team: {
        team_id: 119,
        team_name: 'Dodgers',
      },
    },
    {
      game_pk: 12347,
      status_abstract: 'Preview',
      official_date: '2026-04-03',
      home_team: {
        team_id: 137,
        team_name: 'Giants',
      },
      away_team: {
        team_id: 119,
        team_name: 'Dodgers',
      },
    },
  ];

  liveData = [
    {
      game_pk: 22345,
      status_abstract: 'In Progress',
      official_date: '2026-04-01',
      home_team: { team_id: 137, team_name: 'Giants' },
      away_team: { team_id: 119, team_name: 'Dodgers' },
      home_score: 3,
      away_score: 2,
      linescore: {
        inningState: 'Top',
        currentInningOrdinal: '7th',
      },
    },
  ];

  pastData = [
    {
      game_pk: 32345,
      status_abstract: 'Final',
      official_date: '2026-03-31',
      home_team: { team_id: 137, team_name: 'Giants' },
      away_team: { team_id: 119, team_name: 'Dodgers' },
      home_score: 2,
      away_score: 4,
    },
  ];

  badData = [
    {
      game_pk: 42345,
      status_abstract: 'Delayed',
      official_date: '2026-04-01',
      home_team: { team_id: 137, team_name: 'Giants' },
      away_team: { team_id: 119, team_name: 'Dodgers' },
    },
  ];
});

test('Upcoming games are properly rendered into a Row', () => {
  render(
    <MemoryRouter>
      <GamePreviewRow previews={upcomingData} />
    </MemoryRouter>,
  );

  expect(screen.getByText('Upcoming Games')).toBeInTheDocument();

  const links = screen.getAllByRole('link');
  expect(links).toHaveLength(3);
});

test('Live games are rendered into a Row', () => {
  render(
    <MemoryRouter>
      <GamePreviewRow previews={liveData} />
    </MemoryRouter>,
  );

  expect(
    screen.getByRole('heading', { name: 'Live Games' }),
  ).toBeInTheDocument();
  expect(screen.getByText('3 - 2')).toBeInTheDocument();
  expect(screen.getByText('TOP 7TH')).toBeInTheDocument();
  expect(screen.getByRole('link')).toHaveAttribute('href', '/games/22345');
});

test('Final games are rendered into a Row', () => {
  render(
    <MemoryRouter>
      <GamePreviewRow previews={pastData} />
    </MemoryRouter>,
  );

  expect(
    screen.getByRole('heading', { name: 'Past Games' }),
  ).toBeInTheDocument();
  expect(screen.getByText('2 - 4')).toBeInTheDocument();
  expect(screen.getByRole('link')).toHaveAttribute('href', '/games/32345');
});

test('An empty preview list renders no heading or cards', () => {
  render(
    <MemoryRouter>
      <GamePreviewRow previews={[]} />
    </MemoryRouter>,
  );

  expect(screen.queryByRole('heading')).not.toBeInTheDocument();
  expect(screen.queryAllByRole('link')).toHaveLength(0);
});

test('parseGameCards returns empty data for an empty preview list', () => {
  expect(parseGameCards([])).toEqual({
    previewType: undefined,
    previewData: [],
  });
});

test('An unsupported game status renders no heading or cards', () => {
  render(
    <MemoryRouter>
      <GamePreviewRow previews={badData} />
    </MemoryRouter>,
  );

  expect(screen.queryByRole('heading')).not.toBeInTheDocument();
  expect(screen.queryAllByRole('link')).toHaveLength(0);
});
