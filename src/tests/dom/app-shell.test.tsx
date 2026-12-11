import { expect, it, jest } from '@jest/globals';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import App from '../../App';
import GameListPage from '../../pages/GameListPage';
import NotFoundPage from '../../pages/NotFoundPage';
import PlayTextBox from '../../components/PlayTextBox';

jest.mock('../../pages/AuthPage', () => ({
  __esModule: true,
  default: () => <p>auth route content</p>,
}));
jest.mock('../../pages/GamePage', () => ({
  __esModule: true,
  default: () => <p>game detail route content</p>,
}));
jest.mock('../../pages/HomePage', () => ({
  __esModule: true,
  default: () => <p>home route content</p>,
}));
jest.mock('../../pages/PlayerListPage', () => ({
  __esModule: true,
  default: () => <p>player list route content</p>,
}));
jest.mock('../../pages/PlayerPage', () => ({
  __esModule: true,
  default: () => <p>player detail route content</p>,
}));
jest.mock('../../pages/ProfilePage', () => ({
  __esModule: true,
  default: () => <p>profile route content</p>,
}));
jest.mock('../../pages/TeamListPage', () => ({
  __esModule: true,
  default: () => <p>team list route content</p>,
}));
jest.mock('../../pages/TeamPage', () => ({
  __esModule: true,
  default: () => <p>team detail route content</p>,
}));

function renderApp(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
}

it.each([
  ['/', 'home route content'],
  ['/auth', 'auth route content'],
  ['/players', 'player list route content'],
  ['/players/501', 'player detail route content'],
  ['/teams', 'team list route content'],
  ['/teams/147', 'team detail route content'],
  ['/games/1001', 'game detail route content'],
  ['/profile', 'profile route content'],
])('routes %s through the shared layout', (path, content) => {
  renderApp(path);

  expect(screen.getByText(content)).toBeInTheDocument();
  expect(
    screen.getByRole('navigation', { name: 'Main navigation' }),
  ).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'CSPN home' })).toHaveAttribute(
    'href',
    '/',
  );
  expect(screen.getByRole('link', { name: 'Players' })).toHaveAttribute(
    'href',
    '/players',
  );
  expect(screen.getByRole('link', { name: 'Teams' })).toHaveAttribute(
    'href',
    '/teams',
  );
});

it('shows the actual game directory and unknown-route fallback', () => {
  const { unmount } = render(
    <MemoryRouter>
      <GameListPage />
    </MemoryRouter>,
  );
  expect(screen.getByRole('heading', { name: 'Games' })).toBeInTheDocument();
  expect(screen.getAllByRole('link')).toHaveLength(3);
  unmount();

  renderApp('/this-route-does-not-exist');
  expect(
    screen.getByRole('heading', { name: 'Page not found' }),
  ).toBeInTheDocument();
});

it('renders the static play text box', () => {
  render(<PlayTextBox />);
  expect(screen.getByText('Home Run by Shohei Ohtani')).toBeInTheDocument();
});
