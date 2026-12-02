import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  getFavoriteState,
  setFavorite,
  type FavoriteKind,
} from '../lib/favorites.js';

export default function FavoriteButton({
  kind,
  itemId,
}: {
  kind: FavoriteKind;
  itemId: number;
}) {
  const [authenticated, setAuthenticated] = useState<boolean | null>(null);
  const [favorite, setIsFavorite] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string>();
  const itemLabel = kind === 'team' ? 'team' : 'player';
  const favoriteLabel = kind === 'team' ? 'My Teams' : 'My Players';

  useEffect(() => {
    let active = true;
    setAuthenticated(null);
    setIsFavorite(false);
    setError(undefined);

    getFavoriteState(kind, itemId)
      .then((state) => {
        if (!active) return;
        setAuthenticated(state.authenticated);
        setIsFavorite(state.favorite);
      })
      .catch((cause: unknown) => {
        if (active) {
          setError(cause instanceof Error ? cause.message : String(cause));
        }
      });

    return () => {
      active = false;
    };
  }, [itemId, kind]);

  async function handleToggle() {
    setIsSaving(true);
    setError(undefined);
    try {
      const nextFavorite = !favorite;
      await setFavorite(kind, itemId, nextFavorite);
      setIsFavorite(nextFavorite);
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="favorite-control">
      {authenticated === false ? (
        <Link className="favorite-sign-in" to="/auth">
          Sign in to save this {itemLabel}
        </Link>
      ) : (
        <button
          className="favorite-button"
          type="button"
          aria-pressed={favorite}
          disabled={authenticated === null || isSaving}
          onClick={handleToggle}
        >
          {authenticated === null
            ? error
              ? 'Unavailable'
              : 'Loading…'
            : isSaving
              ? 'Saving…'
              : favorite
                ? `Saved to ${favoriteLabel} · Remove`
                : `Add to ${favoriteLabel}`}
        </button>
      )}
      {error && (
        <span className="favorite-error" role="alert">
          {error}
        </span>
      )}
    </div>
  );
}
