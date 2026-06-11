# 🧱 brikbak

A browsable catalogue of **all known LEGO sets**, built from the
[Rebrickable](https://rebrickable.com/downloads/) bulk data exports.

- **27,000+ sets** with name, year, theme, piece count, and box art
- **490+ themes** organised as a tree (e.g. _Star Wars → Ultimate Collector Series_)
- Search by name/number, filter by theme and year, paginated results
- Per-set detail pages with a link back to Rebrickable

## Stack

| Layer    | Choice                                    |
| -------- | ----------------------------------------- |
| Framework | [Next.js](https://nextjs.org) (App Router) |
| Language | TypeScript                                |
| Database | SQLite via [Prisma](https://www.prisma.io) |
| Data     | Rebrickable `sets.csv` / `themes.csv`     |

SQLite keeps the project zero-config to run locally. Because the data model is
plain Prisma, switching to Postgres later is a one-line change in
`prisma/schema.prisma`.

## Getting started

```bash
npm install

# Create the SQLite schema and load the full catalogue from Rebrickable.
# (Downloads ~0.5 MB of gzipped CSVs, then imports ~27k sets — takes <1 min.)
npm run setup

# Start the dev server at http://localhost:3000
npm run dev
```

### Scripts

| Command                  | What it does                                                    |
| ------------------------ | -------------------------------------------------------------- |
| `npm run setup`          | `prisma db push` + import — first-run convenience               |
| `npm run import`         | Download fresh Rebrickable data and (re)load it into the DB     |
| `npm run import -- --local` | Re-import from cached `./data/*.csv.gz` without the network |
| `npm run dev`            | Next.js dev server                                              |
| `npm run build`          | Production build                                                |

The importer is **idempotent** — it upserts by primary key, so re-running it
refreshes the catalogue without creating duplicates. Run it on a schedule to
keep up with new Rebrickable releases.

## Data model

```
Theme (id, name, parentId?)  ──┐
                               └──< Set (setNum, name, year, numParts, imgUrl, themeId)
```

Themes form a self-referential tree via `parentId`. Each set belongs to exactly
one theme; sets with a missing/unknown theme are attached to a placeholder
`(Unknown)` theme (id `0`).

## Roadmap

This is the foundation. Natural next steps:

- [ ] Parts / minifigure data (Rebrickable also ships `parts.csv`, `minifigs.csv`, …)
- [ ] Full-text search and theme browse pages
- [ ] User collections / wishlists
- [ ] Move from SQLite to Postgres for a hosted deployment

## Attribution

Set and theme data is provided by [Rebrickable](https://rebrickable.com/) under
their [API/Data terms](https://rebrickable.com/api/). **brikbak** is an
unofficial, non-commercial project and is not affiliated with, authorised, or
endorsed by the LEGO Group. LEGO® is a trademark of the LEGO Group.
