import { test, beforeEach, afterEach, expect } from '@jest/globals';
import { render, screen } from '@testing-library/react';
import GameCard from '../../../src/components/GameCard';
import { MemoryRouter } from 'react-router-dom';
import {
  UpcomingGamePreview,
  LiveGamePreview,
  PastGamePreview,
} from '../../lib/mlbPreviews';

let upcomingData: UpcomingGamePreview = {
  game_pk: 12345,
  status_abstract: 'Preview',
  official_date: '2026-11-10',
  home_team: {
    team_id: 119,
    team_name: 'Dodgers',
  },
  away_team: {
    team_id: 137,
    team_name: 'Giants',
  },
};

let liveData: LiveGamePreview = {
  game_pk: 67678,
  status_abstract: 'In Progress',
  official_date: '2026-11-10',
  home_team: {
    team_id: 144,
    team_name: 'Braves',
  },
  away_team: {
    team_id: 158,
    team_name: 'Brewers',
  },
  home_score: 6,
  away_score: 7,
  linescore: {
    inningState: 'top',
    currentInningOrdinal: '1st',
  },
};

let pastData: PastGamePreview = {
  game_pk: 54321,
  status_abstract: 'Final',
  official_date: '2026-11-10',
  home_team: {
    team_id: 119,
    team_name: 'Dodgers',
  },
  away_team: {
    team_id: 137,
    team_name: 'Giants',
  },
  home_score: 1,
  away_score: 10,
};

beforeEach(() => {});

afterEach(() => {});

test('Preview game cards render correctly', () => {
  render(
    <MemoryRouter>
      <GameCard game={upcomingData} />
    </MemoryRouter>,
  );

  const links = screen.getAllByRole('link');
  expect(links).toHaveLength(1);
  expect(links[0]).toHaveAttribute('href', '/games/12345');

  expect(screen.getByAltText('Dodgers logo')).toBeInTheDocument();
  expect(screen.getByAltText('Giants logo')).toBeInTheDocument();

  expect(screen.getByText('2026-11-10')).toBeInTheDocument();
});

test('In Progress Game Cards render correctly', () => {
  render(
    <MemoryRouter>
      <GameCard game={liveData} />
    </MemoryRouter>,
  );

  const links = screen.getAllByRole('link');
  expect(links).toHaveLength(1);
  expect(links[0]).toHaveAttribute('href', '/games/67678');

  expect(screen.getByAltText('Braves logo')).toBeInTheDocument();
  expect(screen.getByAltText('Brewers logo')).toBeInTheDocument();

  expect(screen.getByText('6 - 7')).toBeInTheDocument();
  expect(screen.getByText('TOP 1ST')).toBeInTheDocument();
});

test('Final Game Cards render correctly', () => {
  render(
    <MemoryRouter>
      <GameCard game={pastData} />
    </MemoryRouter>,
  );

  const links = screen.getAllByRole('link');
  expect(links).toHaveLength(1);
  expect(links[0]).toHaveAttribute('href', '/games/54321');

  expect(screen.getByAltText('Dodgers logo')).toBeInTheDocument();
  expect(screen.getByAltText('Giants logo')).toBeInTheDocument();

  expect(screen.getByText('1 - 10')).toBeInTheDocument();
});
