# Hobby Fluid Active CPU — ops checklist

Stay under Hobby’s ~4 Active CPU-hours / month. Code optimizations help; this checklist is the rest.

## One-time (Phase 0)

- [ ] Only **one** production project: `harshvardhan-kales-projects/rotaractweb`. Pause or delete other copies of this app on the same Hobby team.
- [ ] Vercel → Project → **Firewall** → enable **Attack Challenge Mode** (bot challenge). *(Required — agent cannot toggle this without that team’s Vercel login.)*
- [ ] Production env: `AUTH_URL` and `NEXT_PUBLIC_APP_URL` = `https://www.rotaractdistrict3131.org` (no trailing slash).
- [ ] Usage → note baseline Active CPU; Observability → Functions → note top routes by CPU.
- [ ] Deploy the Fluid-survival code changes (middleware skip, caches, export limits). API default duration is Hobby’s ~10s; reporting exports / citations assignments keep `maxDuration = 60`.

## Weekly (Phase 6)

1. Open team **Usage** → Active CPU. Target average ≤ ~1 CPU-hour / week.
2. If past ~50% of the monthly allowance mid-cycle:
   - Keep Attack Challenge Mode on.
   - Pause unused preview deployments.
   - Avoid nonessential council score resyncs / heavy exports.
3. Peak STAR / citation days: one heavy PPTX/Excel export at a time; do not loop “export everything.”
4. Never run two production projects on the same Hobby team.

## After each deploy

Confirm public pages (`/`, `/clubs`, `/calendar`, `/events`) load; `/login` and one dashboard page still work.
