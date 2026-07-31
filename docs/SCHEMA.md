# Firestore schema and privacy map

## Public documents

- `config/public`: site identity, registry copy, theme, password hint, and feature flags. Never store a venue address or private family copy here.
- `registry_items/{id}`: catalog metadata plus `quantityWanted`, `quantityReserved`, `quantityPurchased`, derived `status`, and `sortOrder`.
- `cash_funds/{id}`: title, description, progress amounts, payment URL, method, and order.
- `favors/{id}`: public definition and aggregate status only.

## Guest-gated documents

- `config/family`: home welcome copy and shower details.
- `milestones/{id}`: dated family updates and gated Storage references.
- `notes/{id}`: guestbook entries. Creation uses `addGuestbookNote`; clients do not write directly.

## Admin-only records

- `gift_reservations/{id}`: item ID, giver details, quantity, state, token hash, expiration, and timestamps.
- `favor_claims/{id}`: favor ID and claimant details, separated from the public favor definition.
- `rsvps/{id}`: attendee contact details, attendance, party size, dietary notes, and message.
- `private/address`: `{ recipient, lines[] }`; guests receive it only through the gated `recordAddressView` callable.
- `address_access_logs/{id}`: viewer details and timestamp.
- `rate_limits/{id}` and `email_events/{id}`: server-only operational records.

## Callable interface

Guest/public actions are `unlockSite`, `reserveGift`, `purchaseGiftDirectly`, `markReservationPurchased`, `releaseReservation`, `claimFavor`, `submitRsvp`, `addGuestbookNote`, and `recordAddressView`. `fetchProductMetadata` is admin-only and rejects private-network destinations.

Admin catalog/configuration changes use direct Firestore writes protected by the `admin` custom claim.
