import { useState } from "react";
import { useData } from "../../data/context";

export function GatePage() {
  const { adapter, state } = useData();
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await adapter.unlock(password);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "That word did not work.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="gate-page topo-panel">
      <div className="hero-inner narrow">
        <span className="eyebrow">a quiet word first</span>
        <h1>This trail is for friends and family.</h1>
        <p>Enter the shared word to see family updates and event details.</p>
        <form className="gate-form" onSubmit={submit}>
          <input
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder={state.config.passwordHint}
            aria-label="Shared word"
            autoFocus
          />
          <button className="button primary" disabled={!password.trim() || busy}>
            {busy ? "Checking…" : "Come in"}
          </button>
        </form>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
      </div>
    </main>
  );
}
