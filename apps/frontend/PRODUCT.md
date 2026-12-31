# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Purpose

LanLoft is the companion web app of one LAN party, self-hosted on a machine in the party's LAN (Docker, works offline).
It gathers everything the attendees and the organisers need over the weekend: announcements, timetable ("now & next"),
game information, who is playing what (ETI), game servers, tournaments with brackets, game/teammate search, seating
plan, polls, orders (food/drinks), downloads, a livestream, and an admin area for all of it.

## Users and scene

- **Attendees at their seat**: glance at it on a second monitor or phone between matches, in a dim hall, gaming
  setups around them.
- **The hall's big screen**: the app also runs on a projector or TV in the hall (timetable, now & next, tournaments,
  announcements), so key information must read from across the room.
- **Organisers ("Orga")**: run the party through the admin pages (users, settings, orders counter, seating editor,
  games, announcements, permissions).

## Constraints

- Dark UI only; light mode is not wanted.
- Built on Nuxt 4 + Vuetify 4; the redesign layers on top of Vuetify rather than replacing it.
- Must work without internet at the party: no hosted fonts or CDN assets at runtime, everything ships with the app.
- German by default, English available; German labels run long.
- Party name, dates, rules and content are set per party by the organisers; the app has no fixed brand beyond the
  name LanLoft and the logo in `apps/public/logo.png` (a rock-hand on a cable forming "WF").
- Every page and dialog is covered by visual-regression baselines (`apps/e2e/visual`), which are re-shot after
  intended UI changes.

## Accessibility

Readable from a distance on the big screen; usable on phones; keyboard and screen-reader semantics of the Vuetify
components must be kept.
