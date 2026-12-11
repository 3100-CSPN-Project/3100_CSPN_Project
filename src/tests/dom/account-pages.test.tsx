import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import AuthPage from '../../pages/AuthPage';
import FavoriteButton from '../../components/FavoriteButton';
import ProfilePage from '../../pages/ProfilePage';
import SettingsOverlay from '../../components/SettingsOverlay';
import {
  getFavoriteState,
  getProfileFavorites,
  setFavorite,
} from '../../lib/favorites.js';
import { getSupabaseClient } from '../../lib/supabase.js';

jest.mock('../../lib/auth.js', () => ({
  customAuthEnabled: false,
  submitCredentials: jest.fn(),
}));
jest.mock('../../lib/favorites.js', () => ({
  getFavoriteState: jest.fn(),
  getProfileFavorites: jest.fn(),
  setFavorite: jest.fn(),
}));
jest.mock('../../lib/mlbImages.js', () => ({
  transformedImageUrl: jest.fn((url: string | null) => url ?? undefined),
}));
jest.mock('../../lib/supabase.js', () => ({
  getSupabaseClient: jest.fn(),
}));

const mockGetFavoriteState = jest.mocked(getFavoriteState);
const mockGetProfileFavorites = jest.mocked(getProfileFavorites);
const mockSetFavorite = jest.mocked(setFavorite);
const mockGetSupabaseClient = jest.mocked(getSupabaseClient);

function makeProfile(
  options: {
    username?: string;
    email?: string | undefined;
    teams?: unknown[];
    players?: unknown[];
  } = {},
) {
  const { username = '', teams = [], players = [] } = options;
  const email = Object.hasOwn(options, 'email')
    ? options.email
    : 'fan@example.test';
  return {
    user: {
      id: 'user-1',
      email,
      user_metadata: { username },
    },
    teams,
    players,
  } as never;
}

function renderProfile() {
  return render(
    <MemoryRouter initialEntries={['/profile']}>
      <Routes>
        <Route path="/profile" element={<ProfilePage />} />
        <Route path="/" element={<p>Home page</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

type AsyncMock<TArguments extends unknown[], TResult> = jest.Mock<
  (...args: TArguments) => Promise<TResult>
>;

describe('account pages and controls', () => {
  let auth: {
    signInWithPassword: AsyncMock<
      [{ email: string; password: string }],
      { error: Error | null }
    >;
    signUp: AsyncMock<
      [
        {
          email: string;
          password: string;
          options: { emailRedirectTo: string };
        },
      ],
      { data: { session: null }; error: Error | null }
    >;
    signOut: AsyncMock<[], { error: Error | null }>;
    updateUser: AsyncMock<
      [{ data: { username: string } }],
      {
        data: {
          user: { id: string; user_metadata: { username: string } } | null;
        };
        error: Error | null;
      }
    >;
  };

  beforeEach(() => {
    jest.clearAllMocks();
    auth = {
      signInWithPassword: jest
        .fn<
          (params: { email: string; password: string }) => Promise<{
            error: Error | null;
          }>
        >()
        .mockResolvedValue({ error: null }),
      signUp: jest
        .fn<
          (params: {
            email: string;
            password: string;
            options: { emailRedirectTo: string };
          }) => Promise<{
            data: { session: null };
            error: Error | null;
          }>
        >()
        .mockResolvedValue({ data: { session: null }, error: null }),
      signOut: jest
        .fn<() => Promise<{ error: Error | null }>>()
        .mockResolvedValue({ error: null }),
      updateUser: jest
        .fn<
          (params: { data: { username: string } }) => Promise<{
            data: {
              user: {
                id: string;
                user_metadata: { username: string };
              } | null;
            };
            error: Error | null;
          }>
        >()
        .mockResolvedValue({
          data: {
            user: { id: 'user-1', user_metadata: { username: 'New Fan' } },
          },
          error: null,
        }),
    };
    mockGetSupabaseClient.mockReturnValue({ auth } as never);
    mockGetProfileFavorites.mockResolvedValue(null);
    mockGetFavoriteState.mockResolvedValue({
      authenticated: true,
      favorite: false,
    });
    mockSetFavorite.mockResolvedValue(undefined);
  });

  it('logs in, reveals the password, and reports authentication errors', async () => {
    render(
      <MemoryRouter>
        <AuthPage />
      </MemoryRouter>,
    );

    const email = screen.getByLabelText('Email:');
    const password = screen.getByLabelText('Password:');
    fireEvent.change(email, { target: { value: ' fan@example.test ' } });
    fireEvent.change(password, {
      target: { value: 'secret-password' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Show password' }));
    expect(password).toHaveAttribute('type', 'text');

    let finishLogin!: (result: { error: Error | null }) => void;
    const pending = new Promise<{ error: Error | null }>((resolve) => {
      finishLogin = resolve;
    });
    auth.signInWithPassword.mockReturnValueOnce(pending);
    fireEvent.submit(
      screen.getByRole('button', { name: 'Login' }).closest('form')!,
    );
    expect(
      await screen.findByRole('button', { name: 'Signing in…' }),
    ).toBeDisabled();
    expect(auth.signInWithPassword).toHaveBeenCalledWith({
      email: 'fan@example.test',
      password: 'secret-password',
    });
    finishLogin({ error: new Error('invalid credentials') });
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'invalid credentials',
    );
  });

  it('switches between login and signup and displays the confirmation message', async () => {
    render(
      <MemoryRouter>
        <AuthPage />
      </MemoryRouter>,
    );

    fireEvent.click(
      screen.getByRole('button', { name: 'Need an account? Sign up' }),
    );
    expect(screen.getByRole('button', { name: 'Sign Up' })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Email:'), {
      target: { value: 'new@example.test' },
    });
    fireEvent.change(screen.getByLabelText('Password:'), {
      target: { value: 'new-password' },
    });
    fireEvent.submit(
      screen.getByRole('button', { name: 'Sign Up' }).closest('form')!,
    );

    expect(await screen.findByRole('status')).toHaveTextContent(
      'Account created. Check your email',
    );
    expect(auth.signUp).toHaveBeenCalledWith({
      email: 'new@example.test',
      password: 'new-password',
      options: { emailRedirectTo: `${window.location.origin}/auth` },
    });
    expect(screen.getByRole('button', { name: 'Login' })).toBeInTheDocument();
  });

  it('renders signed-out state and loads saved favorites for a profile', async () => {
    mockGetProfileFavorites.mockResolvedValueOnce(null);
    const { unmount } = renderProfile();
    expect(await screen.findByText('Guest')).toBeInTheDocument();
    expect(
      screen
        .getAllByRole('link', { name: 'Sign in or create an account' })
        .every((link) => link.getAttribute('href') === '/auth'),
    ).toBe(true);
    unmount();

    mockGetProfileFavorites.mockResolvedValueOnce(
      makeProfile({
        teams: [{ teamId: 147, name: 'Yankees', logoUrl: null }],
        players: [
          { playerId: 501, fullName: 'Aaron Example', primaryPosition: 'RF' },
        ],
      }),
    );
    renderProfile();
    expect(await screen.findByText('fan')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Yankees' })).toHaveAttribute(
      'href',
      '/teams/147',
    );
    expect(screen.getByRole('link', { name: /Aaron Example/ })).toHaveAttribute(
      'href',
      '/players/501',
    );
  });

  it('shows empty favorites, saves a username, and logs out', async () => {
    mockGetProfileFavorites.mockResolvedValueOnce(makeProfile());
    renderProfile();
    expect(await screen.findByText('fan')).toBeInTheDocument();
    expect(
      screen.getByText('You haven’t saved any teams yet.'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('You haven’t saved any players yet.'),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    const username = screen.getByLabelText('Username');
    fireEvent.change(username, { target: { value: ' New Fan ' } });
    fireEvent.submit(
      screen.getByRole('button', { name: 'save' }).closest('form')!,
    );
    await waitFor(() =>
      expect(auth.updateUser).toHaveBeenCalledWith({
        data: { username: 'New Fan' },
      }),
    );
    expect(await screen.findByText('New Fan')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Settings' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Log out' }));
    await waitFor(() => expect(auth.signOut).toHaveBeenCalledTimes(1));
    expect(await screen.findByText('Home page')).toBeInTheDocument();
  });

  it('shows profile load and save errors', async () => {
    mockGetProfileFavorites.mockRejectedValueOnce(
      new Error('favorites failed'),
    );
    const { unmount } = renderProfile();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'favorites failed',
    );
    unmount();

    mockGetProfileFavorites.mockResolvedValueOnce(makeProfile());
    auth.updateUser.mockResolvedValueOnce({
      data: { user: null },
      error: new Error('write denied'),
    });
    renderProfile();
    await screen.findByText('fan');
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    fireEvent.submit(
      screen.getByRole('button', { name: 'save' }).closest('form')!,
    );
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not save username: write denied',
    );
  });

  it('shows sign-out failures and falls back when the profile has no email', async () => {
    mockGetProfileFavorites.mockResolvedValueOnce(
      makeProfile({ email: undefined }),
    );
    auth.signOut.mockResolvedValueOnce({ error: new Error('logout denied') });
    renderProfile();
    expect(await screen.findByText('MLB fan')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Log out' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not log out: logout denied',
    );
  });

  it('covers favorite loading, sign-in, load failure, add, remove, and write failure', async () => {
    mockGetFavoriteState.mockResolvedValueOnce({
      authenticated: false,
      favorite: false,
    });
    const { unmount } = render(
      <MemoryRouter>
        <FavoriteButton kind="player" itemId={501} />
      </MemoryRouter>,
    );
    expect(
      await screen.findByRole('link', { name: 'Sign in to save this player' }),
    ).toHaveAttribute('href', '/auth');
    unmount();

    mockGetFavoriteState.mockRejectedValueOnce(
      new Error('favorite read failed'),
    );
    const failed = render(<FavoriteButton kind="team" itemId={147} />);
    expect(
      await screen.findByRole('button', { name: 'Unavailable' }),
    ).toBeDisabled();
    expect(screen.getByRole('alert')).toHaveTextContent('favorite read failed');
    failed.unmount();

    mockSetFavorite.mockRejectedValueOnce(new Error('favorite write failed'));
    render(<FavoriteButton kind="team" itemId={147} />);
    const add = await screen.findByRole('button', { name: 'Add to My Teams' });
    fireEvent.click(add);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'favorite write failed',
    );
    mockSetFavorite.mockResolvedValue(undefined);
    fireEvent.click(screen.getByRole('button', { name: 'Add to My Teams' }));
    expect(
      await screen.findByRole('button', { name: 'Saved to My Teams · Remove' }),
    ).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(
      screen.getByRole('button', { name: 'Saved to My Teams · Remove' }),
    );
    expect(
      await screen.findByRole('button', { name: 'Add to My Teams' }),
    ).toHaveAttribute('aria-pressed', 'false');
  });

  it('submits settings, supports cancel, and disables actions while saving', () => {
    const onSave = jest
      .fn<(username: string) => Promise<void>>()
      .mockResolvedValue(undefined);
    const onClose = jest.fn();
    const { rerender } = render(
      <SettingsOverlay
        username="Fan"
        isSaving={false}
        onClose={onClose}
        onSave={onSave}
      />,
    );
    fireEvent.change(screen.getByLabelText('Username'), {
      target: { value: 'New Fan' },
    });
    fireEvent.submit(
      screen.getByRole('button', { name: 'save' }).closest('form')!,
    );
    expect(onSave).toHaveBeenCalledWith('New Fan');
    fireEvent.click(screen.getByRole('button', { name: 'cancel' }));
    expect(onClose).toHaveBeenCalledTimes(1);

    rerender(
      <SettingsOverlay
        username="Fan"
        isSaving
        onClose={onClose}
        onSave={onSave}
      />,
    );
    expect(screen.getByRole('button', { name: 'cancel' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'saving…' })).toBeDisabled();
  });
});
