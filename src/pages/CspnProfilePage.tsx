import { useEffect, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import {
  AuthApiError,
  clearAuthToken,
  getAuthToken,
  getCurrentUser,
} from '../lib/auth';

export default function CspnProfilePage() {
  const navigate = useNavigate();
  const token = getAuthToken();
  const [username, setUsername] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();

    getCurrentUser(token, controller.signal)
      .then((user) => {
        if (!controller.signal.aborted) setUsername(user.username);
      })
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return;
        if (cause instanceof AuthApiError && cause.status === 401) {
          clearAuthToken();
          navigate('/auth', { replace: true });
          return;
        }
        setError('Could not load your profile. Try reloading the page.');
      });

    return () => controller.abort();
  }, [navigate, token]);

  if (!token) return <Navigate to="/auth" replace />;

  return (
    <section className="profile-page">
      <div className="profile-shell">
        <header className="profile-header">Your CSPN Profile</header>
        <div className="profile-inner-shell">
          {error && <p role="alert">{error}</p>}
          {!error && !username && <p role="status">Loading profile…</p>}
          {username && <p className="profile-name">{username}</p>}
          <button
            type="button"
            className="profile-action"
            onClick={() => {
              clearAuthToken();
              navigate('/auth', { replace: true });
            }}
          >
            Log out
          </button>
        </div>
      </div>
    </section>
  );
}
