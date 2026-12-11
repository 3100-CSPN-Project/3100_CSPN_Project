import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import SettingsOverlay from '../components/SettingsOverlay';
import {
  getProfileFavorites,
  type ProfileFavorites,
} from '../lib/favorites.js';
import { transformedImageUrl } from '../lib/mlbImages.js';
import { getSupabaseClient } from '../lib/supabase.js';
import {
  AuthApiError,
  clearAuthToken,
  customAuthEnabled,
  getAuthToken,
} from '../lib/auth.js';

function defaultUsername(profile: ProfileFavorites): string {
  if ('username' in profile.user) return profile.user.username;

  const metadataUsername = profile.user.user_metadata.username;
  if (typeof metadataUsername === 'string' && metadataUsername.trim()) {
    return metadataUsername.trim();
  }

  return profile.user.email?.split('@')[0] ?? 'MLB fan';
}

export default function ProfilePage() {
  const navigate = useNavigate();
  const token = customAuthEnabled ? getAuthToken() : null;
  const [profile, setProfile] = useState<ProfileFavorites | null>();
  const [username, setUsername] = useState('');
  const [showSettings, setShowSettings] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string>();

  useEffect(() => {
    if (customAuthEnabled && !token) return;
    const controller = new AbortController();

    getProfileFavorites(controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        setProfile(result);
        setUsername(result ? defaultUsername(result) : '');
      })
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return;
        if (
          customAuthEnabled &&
          cause instanceof AuthApiError &&
          cause.status === 401
        ) {
          clearAuthToken();
          navigate('/auth', { replace: true });
          return;
        }
        setError(
          cause instanceof Error
            ? cause.message
            : customAuthEnabled
              ? 'Could not load your profile. Try reloading the page.'
              : String(cause),
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false);
      });

    return () => controller.abort();
  }, [navigate, token]);

  async function handleSignOut() {
    if (customAuthEnabled) {
      clearAuthToken();
      navigate('/auth', { replace: true });
      return;
    }

    setError(undefined);
    try {
      const { error: signOutError } = await getSupabaseClient().auth.signOut();
      if (signOutError) throw signOutError;
      navigate('/');
    } catch (cause: unknown) {
      setError(
        `Could not log out: ${cause instanceof Error ? cause.message : String(cause)}`,
      );
    }
  }

  async function handleSaveUsername(nextUsername: string) {
    const normalizedUsername = nextUsername.trim();
    if (!normalizedUsername) return;

    setIsSaving(true);
    setError(undefined);
    try {
      const { data, error: updateError } =
        await getSupabaseClient().auth.updateUser({
          data: { username: normalizedUsername },
        });
      if (updateError) throw updateError;

      if (profile) setProfile({ ...profile, user: data.user });
      setUsername(normalizedUsername);
      setShowSettings(false);
    } catch (cause: unknown) {
      setError(
        `Could not save username: ${cause instanceof Error ? cause.message : String(cause)}`,
      );
    } finally {
      setIsSaving(false);
    }
  }

  if (customAuthEnabled && (!token || profile === null)) {
    return <Navigate to="/auth" replace />;
  }

  return (
    <section className="profile-page">
      <div className="profile-shell">
        <header className="profile-header">Your Profile</header>

        <div className="profile-inner-shell">
          {error && (
            <p className="profile-error" role="alert">
              {error}
            </p>
          )}
          <div className="profile-content">
            <aside className="profile-sidebar">
              <div className="profile-avatar" aria-label="Profile avatar" />
              <div className="profile-name">
                {isLoading
                  ? 'Loading profile…'
                  : error
                    ? 'Profile unavailable'
                    : profile
                      ? username
                      : 'Guest'}
              </div>
              {profile || (customAuthEnabled && token) ? (
                <>
                  {profile && !customAuthEnabled && (
                    <button
                      type="button"
                      className="profile-action"
                      onClick={() => setShowSettings(true)}
                    >
                      Settings
                    </button>
                  )}
                  <button
                    type="button"
                    className="profile-action"
                    onClick={handleSignOut}
                  >
                    Log out
                  </button>
                </>
              ) : (
                !isLoading &&
                !error && (
                  <Link className="profile-action profile-auth-link" to="/auth">
                    Sign in or create an account
                  </Link>
                )
              )}
            </aside>

            {profile ? (
              <div className="profile-panels">
                <section className="profile-panel" aria-labelledby="my-teams">
                  <h2 className="profile-panel-header" id="my-teams">
                    My Teams
                  </h2>
                  {profile.teams.length > 0 ? (
                    <ul className="profile-list">
                      {profile.teams.map((team) => (
                        <li key={team.teamId}>
                          <Link
                            className="profile-list-item profile-list-link"
                            to={`/teams/${team.teamId}`}
                          >
                            {transformedImageUrl(team.logoUrl, 96) && (
                              <img
                                src={transformedImageUrl(team.logoUrl, 96)}
                                alt=""
                              />
                            )}
                            <span>{team.name}</span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <div className="profile-empty-state">
                      <p>You haven’t saved any teams yet.</p>
                      <Link to="/teams">Browse teams</Link>
                    </div>
                  )}
                </section>

                <section className="profile-panel" aria-labelledby="my-players">
                  <h2 className="profile-panel-header" id="my-players">
                    My Players
                  </h2>
                  {profile.players.length > 0 ? (
                    <ul className="profile-list">
                      {profile.players.map((player) => (
                        <li key={player.playerId}>
                          <Link
                            className="profile-list-item profile-list-link"
                            to={`/players/${player.playerId}`}
                          >
                            <span>{player.fullName}</span>
                            {player.primaryPosition && (
                              <small>{player.primaryPosition}</small>
                            )}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <div className="profile-empty-state">
                      <p>You haven’t saved any players yet.</p>
                      <Link to="/players">Browse players</Link>
                    </div>
                  )}
                </section>
              </div>
            ) : (
              !isLoading &&
              !error && (
                <div className="profile-signed-out">
                  <h2>Save your favorites</h2>
                  <p>
                    Sign in to build a personal list of teams and players and
                    find them here any time.
                  </p>
                  <Link to="/auth">Sign in or create an account</Link>
                </div>
              )
            )}
          </div>
        </div>
      </div>

      {showSettings && (
        <SettingsOverlay
          username={username}
          isSaving={isSaving}
          onClose={() => setShowSettings(false)}
          onSave={handleSaveUsername}
        />
      )}
    </section>
  );
}
