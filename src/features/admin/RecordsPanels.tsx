import { useMemo } from "react";
import { useData } from "../../data/context";
import type { Reservation } from "../../domain/types";
import { downloadCsv, isoDay } from "../../lib/csv";
import { attempt, thankYouRows, titleFor, type Toast } from "./admin-logic";
import { PanelHeading } from "./shared";

export function ReservationsPanel({ toast }: { toast: Toast }) {
  const { adapter, state } = useData();
  const active = state.reservations.filter((reservation) => reservation.status === "reserved");
  const settle = (reservation: Reservation, outcome: "purchased" | "cancelled") =>
    attempt(
      toast,
      () => adapter.settleReservation(reservation.id, outcome),
      outcome === "purchased" ? "Marked bought" : "Reservation released",
    );
  return (
    <section className="admin-card">
      <PanelHeading eyebrow="holding a gift" title="Open reservations" />
      <p className="admin-lead">
        Reservations release on their own after seven days. Use these buttons when a guest tells you
        directly.
      </p>
      <div className="admin-table">
        {active.map((reservation) => (
          <article key={reservation.id}>
            <div>
              <strong>{titleFor(state.items, reservation.itemId)}</strong>
              <small>
                {reservation.giverName} · {reservation.giverEmail || "no email"}
                {reservation.quantity > 1 ? ` · ×${reservation.quantity}` : ""}
              </small>
              {reservation.message && <small>“{reservation.message}”</small>}
              {reservation.reservedUntil && (
                <small>Held until {isoDay(reservation.reservedUntil)}</small>
              )}
            </div>
            <div className="row-actions">
              <button
                className="text-button"
                type="button"
                onClick={() => settle(reservation, "purchased")}
              >
                Mark bought
              </button>
              <button
                className="text-button danger"
                type="button"
                onClick={() => settle(reservation, "cancelled")}
              >
                Release
              </button>
            </div>
          </article>
        ))}
        {!active.length && <p>No open reservations.</p>}
      </div>
    </section>
  );
}

export function ThankYouPanel({ toast }: { toast: Toast }) {
  const { adapter, state } = useData();
  const purchased = state.reservations.filter((reservation) => reservation.status === "purchased");
  const remaining = purchased.filter((reservation) => !reservation.thankedAt).length;
  return (
    <section className="admin-card">
      <PanelHeading eyebrow="thank-yous" title="Thank-you tracker">
        <button
          className="button"
          type="button"
          disabled={!purchased.length}
          onClick={() =>
            downloadCsv(thankYouRows(state.items, state.reservations), "thank-yous.csv")
          }
        >
          Export CSV
        </button>
      </PanelHeading>
      <p className="admin-lead">
        {remaining} of {purchased.length} still to thank
      </p>
      <div className="admin-table">
        {purchased.map((reservation) => (
          <article key={reservation.id} className={reservation.thankedAt ? "is-done" : ""}>
            <div>
              <strong>{titleFor(state.items, reservation.itemId)}</strong>
              <small>
                {reservation.giverName} · {reservation.giverEmail || "no email"}
              </small>
              {reservation.message && <small>“{reservation.message}”</small>}
            </div>
            <label className="check-field">
              <input
                type="checkbox"
                checked={Boolean(reservation.thankedAt)}
                onChange={(event) =>
                  attempt(
                    toast,
                    () => adapter.setReservationThanked(reservation.id, event.target.checked),
                    event.target.checked ? "Marked thanked" : "Moved back to the list",
                  )
                }
              />
              <span>
                {reservation.thankedAt ? `Thanked ${isoDay(reservation.thankedAt)}` : "Thanked"}
              </span>
            </label>
          </article>
        ))}
        {!purchased.length && <p>No purchases yet, so nothing to thank for.</p>}
      </div>
    </section>
  );
}

export function RsvpPanel({ toast }: { toast: Toast }) {
  const { adapter, state } = useData();
  const stats = useMemo(() => {
    const yes = state.rsvps.filter((rsvp) => rsvp.attending);
    return {
      yes: yes.length,
      no: state.rsvps.length - yes.length,
      headcount: yes.reduce((sum, rsvp) => sum + 1 + rsvp.guestCount, 0),
    };
  }, [state.rsvps]);
  const exportRows = () =>
    downloadCsv(
      [
        ["Name", "Email", "Phone", "Attending", "Extra guests", "Dietary", "Note", "Sent"],
        ...state.rsvps.map((rsvp) => [
          rsvp.name,
          rsvp.email,
          rsvp.phone ?? "",
          rsvp.attending ? "Yes" : "No",
          rsvp.attending ? String(rsvp.guestCount) : "",
          rsvp.dietary ?? "",
          rsvp.note ?? "",
          isoDay(rsvp.createdAt),
        ]),
      ],
      "shower-rsvps.csv",
    );
  return (
    <section className="admin-card">
      <PanelHeading eyebrow="private records" title="Shower RSVPs">
        <button
          className="button"
          type="button"
          disabled={!state.rsvps.length}
          onClick={exportRows}
        >
          Export CSV
        </button>
      </PanelHeading>
      <p className="admin-lead">
        {stats.yes} said yes · {stats.headcount} people in total · {stats.no} can’t make it
      </p>
      <div className="admin-table">
        {state.rsvps.map((rsvp) => (
          <article key={rsvp.id}>
            <div>
              <strong>{rsvp.name}</strong>
              <small>
                {rsvp.email}
                {rsvp.phone ? ` · ${rsvp.phone}` : ""}
              </small>
              {rsvp.dietary && <small>Dietary: {rsvp.dietary}</small>}
              {rsvp.note && <small>“{rsvp.note}”</small>}
            </div>
            <span>{rsvp.attending ? `Attending +${rsvp.guestCount}` : "Not attending"}</span>
            <button
              className="text-button danger"
              type="button"
              onClick={() => {
                if (window.confirm(`Delete the RSVP from ${rsvp.name}?`))
                  void attempt(toast, () => adapter.deleteRsvp(rsvp.id), "RSVP deleted");
              }}
            >
              Delete
            </button>
          </article>
        ))}
        {!state.rsvps.length && <p>No RSVPs yet.</p>}
      </div>
    </section>
  );
}

export function GuestbookPanel({ toast }: { toast: Toast }) {
  const { adapter, state } = useData();
  const notes = [...state.notes].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return (
    <section className="admin-card">
      <PanelHeading eyebrow="moderation" title="Guestbook" />
      <p className="admin-lead">Notes appear right away. Remove anything that should not stay.</p>
      <div className="admin-table">
        {notes.map((note) => (
          <article key={note.id}>
            <div>
              <strong>{note.name}</strong>
              <small>“{note.body}”</small>
              <small>{isoDay(note.createdAt)}</small>
            </div>
            <span />
            <button
              className="text-button danger"
              type="button"
              onClick={() => {
                if (window.confirm(`Remove the note from ${note.name}?`))
                  void attempt(toast, () => adapter.deleteGuestbookNote(note.id), "Note removed");
              }}
            >
              Remove
            </button>
          </article>
        ))}
        {!notes.length && <p>No notes yet.</p>}
      </div>
    </section>
  );
}
