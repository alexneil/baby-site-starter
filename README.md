# Baby Site Starter

A privacy minded, open source family website with an alpine visual system, universal registry, shower RSVP, guestbook, and private admin dashboard.

> This repository contains only fictional content. The hosted demo stores interactions in your browser and never sends email or collects shared personal data.

## Why this exists

Built for a personal baby website. Baby Site Starter includes: duplicate safe gift reservations, quantity aware registry status, private RSVP and giver records, a shared-word (password) guest gate, admin managed content, expiring reservations, and email confirmations.

What a family gets out of the box:

- **Registry:** search, sort, grid or list layout, quantity-aware gifts, cash funds, and help-and-favor requests.
- **Guest conveniences:** the visitor's name and email are remembered once per browser, so every form reuses them; dark mode follows the device until changed.
- **Admin dashboard:** a gift editor with "fill from link" and photo upload, open reservations, a thank-you tracker, funds, favors, journey milestones, guestbook moderation, RSVPs, the shipping address, and page settings. Thank-yous and RSVPs export to CSV, with formula-injection-safe cells.
- **Photo privacy:** uploads are resized in the browser and lose their EXIF and GPS metadata before they leave the device. Milestone photos stay behind the family word.

The project deliberately separates three layers:

- React feature modules for Home, Registry, Shower, and Admin.
- A typed `SiteDataAdapter` contract used by both the browser-local demo and Firebase production implementation.
- Callable Firebase functions as the only path for guest writes, keeping personally identifying records out of public Firestore reads.

Registry and RSVP remain internal modules in v1. They are structured for later extraction, but are not published as packages until real integration requirements exist.

## Quick start

```bash
npm install
npm run setup
npm run dev
```

The default is a complete fictional demo. Try reserving a gift, submitting an RSVP, editing feature flags at `/admin`, and resetting everything from the banner.

## Real deployment

Firebase remains the security and persistence boundary; Vercel serves the static application.

1. Create a new Firebase project with Auth, Firestore, Storage, and Functions.
2. Run `npm run setup` and choose `firebase`.
3. Configure the function secrets and project IAM described in [Deployment](docs/DEPLOYMENT.md).
4. Deploy rules, indexes, Storage rules, and Functions.
5. Connect this repository to Vercel and add the `VITE_FIREBASE_*` values from `.env.local`.
6. Grant the first parent an admin custom claim, then enter real family content through `/admin`.

Never place real names, private event details, an address, a shared word, recipient emails, or family photos in tracked files. The public Firebase web configuration is not a server secret, but this template still keeps deployment-specific values in environment configuration.

## Security model

| Tier   | Reads                                                            | Writes                                          |
| ------ | ---------------------------------------------------------------- | ----------------------------------------------- |
| Public | Registry catalog, funds, favor definitions, public configuration | Callable functions only                         |
| Guest  | Gated family copy, milestones, guestbook                         | Validated and rate-limited callable functions   |
| Admin  | Reservations, giver details, RSVPs, claims, address logs         | Rules-protected admin UI and callable functions |

Reservation-management tokens are returned once, stored only as SHA-256 hashes, and removed after purchase, release, or expiration. Gift quantities update transactionally. A scheduled function releases expired reservations. Email triggers use an event ledger so retries do not send duplicates.

See [Security](SECURITY.md) and the complete [Firestore schema](docs/SCHEMA.md).

## Project quality

```bash
npm run check            # formatting, lint, content audit, unit tests, app + function builds
npm run test:rules       # Firestore emulator permissions
npm run test:e2e         # desktop and 360px browser journeys
npm --prefix functions test
```

CI also runs secret scanning. Before publishing a family deployment, add family-specific words to an ignored `.sensitive-terms.local` file and run `npm run audit:content`.

## Portfolio notes

This starter showcases a deliberate migration from a rapid browser-prototype architecture to a typed production application. The visual identity remains editorial and alpine, while the data boundary is portable: the same build can run on any static host because Firebase—not the host—controls private content.

## License and credit

Code and original template assets are available under the [MIT License](LICENSE). Visible footer credit is controlled by `features.attribution`; set `VITE_SOURCE_URL` to make it link to the source repository. Credit is appreciated but not required. Third-party asset and font terms are listed in [Asset licenses](ASSET_LICENSES.md).
