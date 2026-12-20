import { useEffect, useState } from "react";
import { Field, TextArea } from "../../components/Field";
import { useData } from "../../data/context";
import type { Address, SiteConfig } from "../../domain/types";
import { agendaText, attempt, lines, parseAgenda, type Toast } from "./admin-logic";
import { PanelHeading } from "./shared";

export function SettingsPanel({ toast }: { toast: Toast }) {
  const { state } = useData();
  // The form copies the config once, so it must not start from defaults that
  // a later snapshot would replace; saving those would overwrite real settings.
  if (!state.configReady) {
    return (
      <section className="admin-card wide-card">
        <PanelHeading eyebrow="configuration" title="Site settings" />
        <p className="admin-lead">Loading the saved settings…</p>
      </section>
    );
  }
  return <SettingsForm toast={toast} />;
}

function SettingsForm({ toast }: { toast: Toast }) {
  const { adapter, state } = useData();
  const [config, setConfig] = useState<SiteConfig>(state.config);
  const [agenda, setAgenda] = useState(() => agendaText(state.config.shower.agenda));
  const update = <K extends keyof SiteConfig>(key: K, value: SiteConfig[K]) =>
    setConfig((current) => ({ ...current, [key]: value }));
  const shower = <K extends keyof SiteConfig["shower"]>(key: K, value: SiteConfig["shower"][K]) =>
    setConfig((current) => ({ ...current, shower: { ...current.shower, [key]: value } }));

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    await attempt(
      toast,
      () =>
        adapter.saveConfig({
          ...config,
          shower: { ...config.shower, agenda: parseAgenda(agenda) },
        }),
      "Settings saved",
    );
  };

  return (
    <section className="admin-card wide-card">
      <PanelHeading eyebrow="configuration" title="Site settings" />
      <form className="admin-form" onSubmit={save}>
        <fieldset>
          <legend>Basics</legend>
          <div className="form-pair">
            <Field
              label="Site name"
              value={config.siteName}
              onChange={(event) => update("siteName", event.target.value)}
            />
            <Field
              label="Family label"
              value={config.familyLabel}
              onChange={(event) => update("familyLabel", event.target.value)}
            />
          </div>
          <div className="form-pair">
            <Field
              label="Baby nickname"
              value={config.babyNickname}
              onChange={(event) => update("babyNickname", event.target.value)}
            />
            <Field
              label="Due date"
              type="date"
              required
              value={config.dueDate}
              onChange={(event) => update("dueDate", event.target.value)}
            />
          </div>
          <Field
            label="Home subtitle"
            value={config.subtitle}
            onChange={(event) => update("subtitle", event.target.value)}
          />
          <TextArea
            label="Home welcome"
            rows={3}
            value={config.welcomeMessage}
            onChange={(event) => update("welcomeMessage", event.target.value)}
          />
          <Field
            label="Family word hint (public)"
            value={config.passwordHint}
            onChange={(event) => update("passwordHint", event.target.value)}
          />
        </fieldset>

        <fieldset>
          <legend>Look</legend>
          <Field
            label="Accent color"
            type="color"
            value={config.theme.accent}
            onChange={(event) => update("theme", { ...config.theme, accent: event.target.value })}
          />
        </fieldset>

        <fieldset>
          <legend>Registry page</legend>
          <Field
            label="Registry title"
            value={config.registry.title}
            onChange={(event) =>
              update("registry", { ...config.registry, title: event.target.value })
            }
          />
          <TextArea
            label="Registry welcome"
            rows={3}
            value={config.registry.welcome}
            onChange={(event) =>
              update("registry", { ...config.registry, welcome: event.target.value })
            }
          />
        </fieldset>

        <fieldset>
          <legend>Shower page (visible only after the family word)</legend>
          <Field
            label="Event title"
            value={config.shower.title}
            onChange={(event) => shower("title", event.target.value)}
          />
          <div className="form-pair">
            <Field
              label="Date"
              placeholder="Saturday, January 23"
              value={config.shower.date}
              onChange={(event) => shower("date", event.target.value)}
            />
            <Field
              label="Time"
              value={config.shower.time}
              onChange={(event) => shower("time", event.target.value)}
            />
          </div>
          <Field
            label="Venue name"
            value={config.shower.venueName}
            onChange={(event) => shower("venueName", event.target.value)}
          />
          <TextArea
            label="Venue address (one line each)"
            rows={2}
            value={config.shower.venueLines.join("\n")}
            onChange={(event) => shower("venueLines", event.target.value.split("\n"))}
          />
          <TextArea
            label="Welcome note"
            rows={3}
            value={config.shower.welcome}
            onChange={(event) => shower("welcome", event.target.value)}
          />
          <TextArea
            label="Agenda (one per line: time | what happens)"
            rows={4}
            value={agenda}
            onChange={(event) => setAgenda(event.target.value)}
          />
        </fieldset>

        <fieldset>
          <legend>Pages and sections</legend>
          <div className="feature-switches">
            {Object.entries(config.features).map(([key, value]) => (
              <label key={key}>
                <input
                  type="checkbox"
                  checked={value}
                  onChange={(event) =>
                    update("features", { ...config.features, [key]: event.target.checked })
                  }
                />
                <span>{key}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <button className="button primary">Save settings</button>
      </form>
    </section>
  );
}

export function AddressPanel({ toast }: { toast: Toast }) {
  const { adapter } = useData();
  const [address, setAddress] = useState<{ recipient: string; lines: string }>();
  const [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    adapter
      .getShippingAddress()
      .then((saved: Address | null) => {
        if (live)
          setAddress({ recipient: saved?.recipient ?? "", lines: saved?.lines.join("\n") ?? "" });
      })
      .catch((cause: unknown) => {
        if (live) setError(cause instanceof Error ? cause.message : "Could not load the address.");
      });
    return () => {
      live = false;
    };
  }, [adapter]);

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!address) return;
    await attempt(
      toast,
      () =>
        adapter.saveShippingAddress({
          recipient: address.recipient.trim(),
          lines: lines(address.lines, 4),
        }),
      "Address saved",
    );
  };

  return (
    <section className="admin-card">
      <PanelHeading eyebrow="private" title="Shipping address" />
      <p className="admin-lead">
        Guests see this only after giving their name, and every view is logged.
      </p>
      {error && <p className="form-error">{error}</p>}
      {address && (
        <form className="admin-form" onSubmit={save}>
          <Field
            label="Recipient"
            value={address.recipient}
            maxLength={120}
            onChange={(event) => setAddress({ ...address, recipient: event.target.value })}
          />
          <TextArea
            label="Address (up to four lines)"
            rows={4}
            value={address.lines}
            onChange={(event) => setAddress({ ...address, lines: event.target.value })}
          />
          <button className="button primary" disabled={!address.recipient.trim()}>
            Save address
          </button>
        </form>
      )}
    </section>
  );
}
