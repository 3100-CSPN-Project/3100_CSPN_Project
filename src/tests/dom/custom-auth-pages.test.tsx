import { beforeEach, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import AuthPage from '../../pages/AuthPage';
import ProfilePage from '../../pages/ProfilePage';
import { getProfileFavorites } from '../../lib/favorites.js';
import {
  AuthApiError,
  clearAuthToken,
  getAuthToken,
  submitCredentials,
} from '../../lib/auth.js';

jest.mock('../../lib/auth.js', () => ({
  AuthApiError: class AuthApiError extends Error {
    status: number;

    constructor(status: number, message: string) {
      super(message);
      this.status = status;
    }
  },
  clearAuthToken: jest.fn(),
  customAuthEnabled: true,
  getAuthToken: jest.fn(),
  submitCredentials: jest.fn(),
}));
jest.mock('../../lib/favorites.js', () => ({
  getProfileFavorites: jest.fn(),
}));
jest.mock('../../lib/supabase.js', () => ({
  getSupabaseClient: jest.fn(),
}));

const mockClearAuthToken = jest.mocked(clearAuthToken);
const mockGetAuthToken = jest.mocked(getAuthToken);
const mockGetProfileFavorites = jest.mocked(getProfileFavorites);
const mockSubmitCredentials = jest.mocked(submitCredentials);

function renderAuthPage() {
  return render(
    <MemoryRouter initialEntries={['/auth']}>
      <Routes>
        <Route path="/auth" element={<AuthPage />} />
        <Route path="/profile" element={<p>Profile route</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

function renderCspnProfile() {
  return render(
    <MemoryRouter initialEntries={['/profile']}>
      <Routes>
        <Route path="/profile" element={<ProfilePage />} />
        <Route path="/auth" element={<p>Auth route</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  mockGetAuthToken.mockReturnValue(null);
  mockGetProfileFavorites.mockResolvedValue({
    user: { id: 7, username: 'BaseballFan' },
    teams: [{ teamId: 147, name: 'Yankees', logoUrl: null }],
    players: [
      { playerId: 501, fullName: 'Aaron Example', primaryPosition: 'RF' },
    ],
  });
  mockSubmitCredentials.mockResolvedValue(undefined);
});

it('uses custom username login and signup flows', async () => {
  renderAuthPage();

  expect(screen.getByLabelText('Username:')).toHaveAttribute('type', 'text');
  const username = screen.getByLabelText('Username:');
  const password = screen.getByLabelText('Password:');
  fireEvent.change(username, { target: { value: ' BaseballFan ' } });
  fireEvent.change(password, { target: { value: 'correct-horse-battery' } });
  fireEvent.submit(
    screen.getByRole('button', { name: 'Login' }).closest('form')!,
  );
  expect(await screen.findByText('Profile route')).toBeInTheDocument();
  expect(mockSubmitCredentials).toHaveBeenCalledWith(
    'login',
    'BaseballFan',
    'correct-horse-battery',
  );

  renderAuthPage();
  fireEvent.click(
    screen.getByRole('button', { name: 'Need an account? Sign up' }),
  );
  expect(screen.getByLabelText('Password:')).toHaveAttribute('minLength', '8');
  fireEvent.change(screen.getByLabelText('Username:'), {
    target: { value: 'NewFan' },
  });
  fireEvent.change(screen.getByLabelText('Password:'), {
    target: { value: 'another-password' },
  });
  mockSubmitCredentials.mockRejectedValueOnce('unexpected failure');
  fireEvent.submit(
    screen.getByRole('button', { name: 'Sign Up' }).closest('form')!,
  );
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Authentication could not be completed. Please try again.',
  );

  mockSubmitCredentials.mockResolvedValueOnce(undefined);
  fireEvent.submit(
    screen.getByRole('button', { name: 'Sign Up' }).closest('form')!,
  );
  expect(await screen.findByText('Profile route')).toBeInTheDocument();
  expect(mockSubmitCredentials).toHaveBeenLastCalledWith(
    'signup',
    'NewFan',
    'another-password',
  );
});

it('redirects signed-out users and loads, logs out, or reports profile errors', async () => {
  const signedOut = renderCspnProfile();
  expect(await screen.findByText('Auth route')).toBeInTheDocument();
  signedOut.unmount();

  mockGetAuthToken.mockReturnValue('session-token');
  const success = renderCspnProfile();
  expect(await screen.findByText('BaseballFan')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Yankees' })).toHaveAttribute(
    'href',
    '/teams/147',
  );
  expect(screen.getByRole('link', { name: /Aaron Example/ })).toHaveAttribute(
    'href',
    '/players/501',
  );
  fireEvent.click(screen.getByRole('button', { name: 'Log out' }));
  expect(await screen.findByText('Auth route')).toBeInTheDocument();
  expect(mockClearAuthToken).toHaveBeenCalledTimes(1);
  success.unmount();

  mockGetProfileFavorites.mockRejectedValueOnce(
    new AuthApiError(401, 'expired session'),
  );
  renderCspnProfile();
  await waitFor(() => expect(mockClearAuthToken).toHaveBeenCalledTimes(2));

  mockGetProfileFavorites.mockRejectedValueOnce({ status: 500 });
  renderCspnProfile();
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Could not load your profile. Try reloading the page.',
  );
});
