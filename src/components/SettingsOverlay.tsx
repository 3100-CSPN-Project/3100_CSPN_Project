export default function SettingsOverlay({
  username,
  isSaving,
  onClose,
  onSave,
}: {
  username: string;
  isSaving: boolean;
  onClose: () => void;
  onSave: (username: string) => Promise<void>;
}) {
  return (
    <div className="settings-backdrop">
      <form
        className="settings-form"
        onSubmit={(event) => {
          event.preventDefault();
          void onSave(
            String(new FormData(event.currentTarget).get('username')),
          );
        }}
      >
        <h2 className="settings-title">Settings</h2>

        <label className="settings-field">
          Username
          <input name="username" defaultValue={username} required />
        </label>

        <div className="settings-actions">
          <button type="button" onClick={onClose} disabled={isSaving}>
            cancel
          </button>
          <button type="submit" disabled={isSaving}>
            {isSaving ? 'saving…' : 'save'}
          </button>
        </div>
      </form>
    </div>
  );
}
