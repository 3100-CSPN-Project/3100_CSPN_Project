import { test, beforeEach, afterEach, beforeAll, expect } from '@jest/globals';
import { Preview } from '../../lib/mlbPreviews';
import GamePreviewRow from '../../components/GamePreviewRow';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

let liveData: Preview[];
let upcomingData: Preview[];
let pastData: Preview[];
let badData: Preview[];

//ensuring that the function returns the same amount of cards as the
//amount of Preview objects passed in.

beforeEach(() => {});

afterEach(() => {});

beforeAll(() => {
  //liveData = [{},{},{}];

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

  //pastData = [{}, {}, {}];

  //badData = [{}, {}, {}];
});

//todo: complete the rest of the tests, taking into consideration global changes.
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
