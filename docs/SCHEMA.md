# Firestore schema and privacy map

## Public documents

- `config/public`: site identity, registry copy, theme, password hint, and feature flags. Never store a venue address or private family copy here.
- `registry_items/{id}`: catalog metadata (including an optional public `imageUrl` under the `registry-items/` Storage folder) plus `quantityWanted`, `quantityReserved`, `quantityPurchased`, derived `status`, and `sortOrder`. Gifts with status `hidden` are readable by admins only; non-admin list queries must filter on the visible statuses (`status in [available, reserved, purchased]`, backed by a composite index with `sortOrder`).
- `cash_funds/{id}`: title, description, progress amounts, payment URL, method, and order.
- `favors/{id}`: public definition and aggregate status only.

## Guest-gated documents

- `config/family`: home welcome copy and shower details.
- `milestones/{id}`: dated family updates and an optional `imagePath` in the guest-only `milestones/` Storage folder. No download URL is stored; the app reads the photo with the visitor's auth, so a leaked link opens nothing.
- `notes/{id}`: guestbook entries. Creation uses `addGuestbookNote`; clients do not write directly.

## Admin-only records

- `gift_reservations/{id}`: item ID, giver details, quantity, state, token hash, expiration, `purchasedAt`, `thankedAt` (set from the admin thank-you tracker), and timestamps.
- `favor_claims/{id}`: favor ID and claimant details, separated from the public favor definition.
- `rsvps/{id}`: attendee contact details, attendance, party size, dietary notes, and message.
- `private/address`: `{ recipient, lines[] }`; guests receive it only through the gated `recordAddressView` callable.
- `address_access_logs/{id}`: viewer details and timestamp.
- `rate_limits/{id}` and `email_events/{id}`: server-only operational records.

## Callable interface

Guest/public actions are `unlockSite`, `reserveGift`, `purchaseGiftDirectly`, `markReservationPurchased`, `releaseReservation`, `claimFavor`, `submitRsvp`, `addGuestbookNote`, and `recordAddressView`. `fetchProductMetadata` (the admin "Fill from link" button) `adminSettleReservation` (admin "Mark bought" and "Release"), and `adminSetFavorStatus` (admin "Done" and "Reopen" on favors) are admin-only. The importer rejects private-network destinations. Settling a reservation runs in a transaction so gift quantities never drift, and changing a favor's status shares a transaction boundary with `claimFavor` so a guest claim is never orphaned.

Other admin changes (gifts, funds, favors, milestones, guestbook moderation, RSVPs, thank-you checkboxes, the shipping address, settings) use direct Firestore writes protected by the `admin` custom claim.
