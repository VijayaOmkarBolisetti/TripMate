# TripMate AI

An AI travel planner: describe a trip, get a day-by-day itinerary built from **real places on the map**, then edit it, see it on a map, track a budget, pack from a checklist and share it.

Built to run at **zero cost**. The only things you must supply are a PostgreSQL database and (optionally) a free Google Gemini key.

## Quick start

```bash
npm install
cp .env.example .env          # then fill in the two required values below
npm run db:migrate            # creates the tables
npm run dev                   # http://localhost:3000
```

### Required in `.env`

| Variable | What it is |
| --- | --- |
| `DATABASE_URL` | Your PostgreSQL connection string |
| `AUTH_SECRET` | Any long random string. Generate one with `npx auth secret` |

### Optional

| Variable | Effect |
| --- | --- |
| `GEMINI_API_KEY` | Free key from Google AI Studio. Turns on AI-written itineraries and cost estimates. Without it, days are arranged from map data by a rules-based planner |
| `GEMINI_MODEL` | Pin a Gemini model. By default the newest Flash model is picked automatically |
| `ANTHROPIC_API_KEY` | Use Claude instead of Gemini (paid) |
| `GOOGLE_MAPS_SERVER_API_KEY` | Use Google Places/Routes instead of OpenStreetMap (paid beyond free quota; needed for public-transport routing) |
| `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET` | Adds "Continue with Google" |
| `OSM_CONTACT` | Contact shown to OpenStreetMap/Wikipedia in the User-Agent, as their usage policies ask |

No key is ever sent to the browser; all provider calls go through the app's own API routes.

## Where the data comes from (all free, no key)

| Feature | Provider |
| --- | --- |
| Place search | Photon (OpenStreetMap) |
| Attractions, food, stays, hidden gems | Overpass (OpenStreetMap) + Wikipedia |
| Map tiles | OpenStreetMap via Leaflet |
| Routes and travel times | OSRM (driving, walking, cycling) |
| Weather | Open-Meteo |
| Exchange rates | open.er-api.com, Frankfurter for past dates |

These public servers are meant for light use. For real traffic, host your own or switch to a paid provider.

## What the app will not pretend

- AI chooses from real map places; it never supplies coordinates. Anything it suggests that cannot be matched to a map record is labelled **Unverified** and left off the map.
- Costs are labelled as estimates. Hotel prices, fares, seat availability and opening-hours checks are **not** provided: the app links out to booking sites instead.
- "Lesser-known" is a heuristic (no Wikipedia/Wikidata entry), and is labelled as such.
- A stale weather or exchange-rate copy is shown as stale, never as live.

## Scripts

| Command | Does |
| --- | --- |
| `npm run dev` / `build` / `start` | Next.js dev server, production build, production server |
| `npm run db:migrate` | Apply migrations (`prisma migrate deploy`) |
| `npm run db:studio` | Browse the database |
| `npm run lint` / `typecheck` | ESLint, TypeScript |

## Structure

```
prisma/                 schema and migrations
src/app/(marketing)     landing page
src/app/(auth)          sign in / register
src/app/(dashboard)     trips, wizard, workspace, explore tools, saved places
src/app/share/[token]   public read-only itinerary
src/app/api             all API routes
src/services            places, routes, weather, currency, AI, itinerary, budget, checklist
src/components          UI by feature
src/proxy.ts            redirects signed-out visitors away from /trips and /saved
```

Stack: Next.js 16 (App Router), React 19, TypeScript, Tailwind 4, shadcn/ui, TanStack Query, React Hook Form + Zod, Prisma 7 + PostgreSQL, Auth.js.

## Deploying

Any Node host works. Set the same environment variables, run `npm run build` and `npm run db:migrate`, then `npm start`. Behind a proxy or on a custom domain, also set `AUTH_TRUST_HOST=true`. Rate limiting and caching are in-memory per server instance.
