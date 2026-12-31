---
name: LanLoft
description: The companion app of one LAN party, read on the hall's big screen and on the attendees' own devices.
colors:
  housing-black: "#0B0D12"
  panel: "#151922"
  panel-bright: "#1D2230"
  seam: "#262C38"
  lamp-white: "#E9EDF5"
  dim: "#8A93A6"
  cool-grey: "#C9D1E0"
  signal-amber: "#FFB21E"
  live-red: "#FF4D3D"
  ready-green: "#3DDC84"
  caution-yellow: "#FFD84D"
  info-cyan: "#5CC8FF"
  event-upcoming: "#2B3345"
  event-past: "#232835"
typography:
  numerals-clock:
    fontFamily: "Doto Variable, Barlow, monospace"
    fontSize: "2.25rem"
    fontWeight: 800
    lineHeight: 1
    letterSpacing: "0.02em"
    fontFeature: "tnum"
    fontVariation: "'ROND' 30"
  numerals-time:
    fontFamily: "Doto Variable, Barlow, monospace"
    fontSize: "2rem"
    fontWeight: 800
    lineHeight: 1.1
    letterSpacing: "0.02em"
    fontFeature: "tnum"
    fontVariation: "'ROND' 30"
  numerals-score:
    fontFamily: "Doto Variable, Barlow, monospace"
    fontSize: "1.5rem"
    fontWeight: 800
    lineHeight: 1
    letterSpacing: "0.02em"
    fontFeature: "tnum"
    fontVariation: "'ROND' 30"
  headline:
    fontFamily: "Barlow Condensed, Barlow, system-ui, sans-serif"
    fontSize: "clamp(1.5rem, 1rem + 2.5vw, 2rem)"
    fontWeight: 700
    lineHeight: 1.15
    letterSpacing: "0.03em"
  announcement:
    fontFamily: "Barlow Condensed, Barlow, system-ui, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 700
    lineHeight: 1.25
  title:
    fontFamily: "Barlow Condensed, Barlow, system-ui, sans-serif"
    fontSize: "1.1875rem"
    fontWeight: 600
    letterSpacing: "0.02em"
  body:
    fontFamily: "Barlow, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    fontFeature: "tnum"
  label:
    fontFamily: "Barlow, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 700
    letterSpacing: "0.06em"
  table-head:
    fontFamily: "Barlow Condensed, Barlow, system-ui, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 600
    letterSpacing: "0.08em"
rounded:
  label: "2px"
  panel: "4px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
components:
  button-primary:
    backgroundColor: "{colors.signal-amber}"
    textColor: "{colors.housing-black}"
    rounded: "{rounded.panel}"
  button-text:
    textColor: "{colors.lamp-white}"
    rounded: "{rounded.panel}"
  chip-status:
    textColor: "{colors.ready-green}"
    typography: "{typography.label}"
    rounded: "{rounded.label}"
  card:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.lamp-white}"
    rounded: "{rounded.panel}"
  app-bar:
    backgroundColor: "{colors.housing-black}"
    textColor: "{colors.lamp-white}"
    height: "64px"
  nav-drawer:
    backgroundColor: "{colors.housing-black}"
    textColor: "{colors.lamp-white}"
    width: "256px"
  announcement-strip:
    backgroundColor: "{colors.signal-amber}"
    textColor: "{colors.housing-black}"
    padding: "8px 8px 8px 24px"
  match-card:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.lamp-white}"
    rounded: "{rounded.panel}"
    width: "220px"
  timetable-event-running:
    backgroundColor: "{colors.live-red}"
    textColor: "{colors.housing-black}"
---

# Design System: LanLoft

## Overview

**Creative North Star: "Arena Scoreboard"**

LanLoft looks like the hall's scoreboard: a black housing, flat panels set into it and joined by 1px seams, and a few lit colours that each carry exactly one meaning. It is dark only and built for Operate mode: projected on a big screen across a dim hall and glanced at on a second monitor or phone between matches. Everything that matters at a distance (the clock, start times, scores, page titles, announcements) is large, condensed or lit; everything else stays quiet in Barlow on the panels.

The system layers on top of Vuetify instead of replacing it: the theme in `plugins/vuetify.ts` sets the colours and flat defaults, and an unlayered `assets/styles/arena.scss` draws the seams, square labels, table heads and the numerals. Depth comes from the housing showing between panels, not from shadows.

**Key Characteristics:**
- Black housing, flat panels, 1px seams; no shadows except on floating overlays.
- Lit colours with one job each: amber = time, announcements, calls to action, own team; red = live, running, wrong; green = ready, won.
- Dot-matrix numerals only for numbers big enough to read their dots.
- Condensed uppercase titles so long German labels fit and read from the back of the hall.
- States are outlined, square, uppercase labels, never filled pills.

## Colors

A near-black, cool-tinted housing with lamp-white text and saturated signal colours that light up only to say something.

### Primary
- **Signal Amber** (`signal-amber`): the time (header clock, running start times, the active-page pixel in the sidebar), the announcement strip, filled call-to-action buttons, focus outlines, selection, and the attendee's own team (a 16% tint).

### Secondary
- **Live Red** (`live-red`, Vuetify `error`): what is live or running (the running timetable event, the "running" tournament label) and what is wrong (disputed matches, offline servers, errors, destructive text buttons). Text on it is housing black, 5.9:1.
- **Ready Green** (`ready-green`, Vuetify `success`): ready, checked in, online, and the winner's score.

### Tertiary
- **Caution Yellow** (`caution-yellow`, Vuetify `warning`): pending-attention states such as check-in and a reported result awaiting confirmation.
- **Info Cyan** (`info-cyan`, Vuetify `info`): Vuetify's informational alerts and toasts.

### Neutral
- **Housing Black** (`housing-black`): the page background, app bar and navigation drawer; also the text colour on lit red and amber.
- **Panel** (`panel`): cards, tables, match cards; the boards set into the housing.
- **Panel Bright** (`panel-bright`): raised Vuetify surfaces such as hover and menu items.
- **Seam** (`seam`): every 1px joint between panels, dividers, table rules, the scrollbar thumb.
- **Lamp White** (`lamp-white`): primary text and icons.
- **Dim** (`dim`): secondary text, table heads, nav group labels, past start times; 6.1:1 on the panels.
- **Cool Grey** (`cool-grey`): Vuetify `secondary` and `surface-variant` (tooltips).
- **Event Upcoming / Event Past** (`event-upcoming`, `event-past`): unlit and darkened timetable event panels.

### Named Rules
**The One Job Rule.** Each lit colour has one meaning. Amber never signals an error, red never decorates, green never marks anything but ready or won. A new state picks the colour of its meaning or stays unlit.

**The Unlit By Default Rule.** A neutral or finished state (draft, done, pending, registered, upcoming) gets no colour at all. Only states that need attention light up.

## Typography

**Display Font:** Doto Variable (with Barlow, monospace), dot-matrix numerals only
**Headline Font:** Barlow Condensed 600/700 (with Barlow, system-ui)
**Body Font:** Barlow 400–700 (with system-ui)

**Character:** A sturdy, slightly technical grotesque for reading, its condensed cut for every heading, and a lit dot-matrix face for the few numbers the hall reads from afar. All fonts ship with the app through fontsource, since the party runs offline.

### Hierarchy
- **Numerals** (Doto 800, `ROND` 30, tabular): header clock (2.25rem, amber), timetable start times (2rem; amber while running, white when next, dim once past), match scores (1.5rem; green for the winner).
- **Headline** (Barlow Condensed 700, clamp 1.5–2rem, uppercase, 0.03em): the page title, set straight on the housing, not in a card.
- **App title** (Barlow Condensed 700, 1.375rem, uppercase, 0.08em): the party name in the app bar.
- **Announcement** (Barlow Condensed 700, 1.5rem, 1.25): the message on the announcement strip.
- **Title** (Barlow Condensed 600, 1.1875rem, 0.02em): card headers; agenda entry titles use Barlow 600 at 1.125rem.
- **Body** (Barlow 400, 1rem; 0.875rem for secondary): all running text; tabular figures app-wide so times, seats and ports line up.
- **Label** (Barlow 700, 0.75rem, 0.06em, uppercase): status chips.
- **Table head / nav group** (Barlow Condensed 600 0.8125rem 0.08em, or Barlow 600 0.75rem 0.14em in the drawer; uppercase, dim).

### Named Rules
**The Readable Dots Rule.** Doto is for big numbers only (1.5rem and up): the clock, start times, scores. Below that the dots fall apart on a projector; use Barlow's tabular figures. Never use Doto for words.

**The Twelve Pixel Floor Rule.** No text below 0.75rem (12px). Vuetify's 10px small chips and calendar hour labels are raised to 12px.

## Layout

Vuetify's app layout: a 64px app bar, a 256px navigation drawer that is permanent from 1145px (Vuetify `lg`) and temporary below, and a fluid `VContainer` for content. Pages open with a page header (title row at least 48px high, actions on the right, optional lead paragraph) followed by sections of `LayoutWidget` cards (minimum 300px wide) in `LayoutWidgetGrid`. Spacing steps are 4, 8, 12, 16 and 24px; rows use Vuetify's comfortable density. The header clock hides below `sm`, where the phone shows its own time. The announcement strip overlays the content under the app bar (fixed, z-index 1005) so the page does not jump when it appears.

## Elevation & Depth

Flat. Cards render with elevation 0 and a 1px seam border; the app bar and drawer are housing black with a seam edge. Depth is the housing showing between panels plus tonal steps (housing, panel, panel bright).

### Shadow Vocabulary
- **Overlay** (`box-shadow: 0 16px 48px rgb(0 0 0 / 55%)`): dialogs and menus only, the one place something floats above the page.
- **Own-team bar** (`box-shadow: inset 3px 0 0` amber): a start-edge bar in tables and the match dialog that marks the own team without relying on the tint alone. A marker, not elevation.

### Named Rules
**The Seams Not Shadows Rule.** Separate panels with a 1px seam (`seam`), never with a drop shadow. Only an overlay casts one.

## Shapes

Small, nearly square corners: panels, cards, buttons and match cards at 4px; status labels and the announcement counter at 2px, square like scoreboard labels. Round shapes are reserved for lamps: the server status dot and the timetable's current-time marker (50%). A bye in the bracket is a dashed, transparent panel.

## Components

### Buttons
- **Shape:** Vuetify default, 4px.
- **Primary:** filled Signal Amber with housing-black text, for the one call to action of a card (e.g. "join").
- **Text:** header and card-header actions are text buttons in lamp white; destructive text buttons in Live Red.
- **Focus:** amber focus outline.

### Chips
- **Style:** a lit label, outlined 1px in its state colour with transparent fill, Barlow 700 0.75rem uppercase 0.06em, 2px corners. Vuetify's tonal chip is restyled to this. Chips inside a field keep the user's case.
- **State:** colour by meaning (see Colors); unlit states have no colour. Colour changes fade in over 400ms.
- **Timetable exception:** timetable status labels (agenda entries and the calendar legend) are filled in the event panel colours, because they name the colour of the panels on the calendar.

### Cards / Containers
- **Corner Style:** 4px.
- **Background:** Panel.
- **Shadow Strategy:** none (see Elevation & Depth).
- **Border:** 1px seam; seam dividers between header, content and actions.
- **Internal Padding:** Vuetify card defaults; header in a comfortable toolbar with the condensed title.

### Inputs / Fields
- **Style:** Vuetify underlined variant for text fields, selects, comboboxes and autocompletes.
- **Focus:** amber caret and accent colour.

### Tables
- Seam rules instead of grey shading; heads in condensed uppercase dim type. The own team's row gets the amber tint and start bar.

### Navigation
- **Drawer:** housing black, seam edge, group labels in dim uppercase. The active page is amber text on an 8% amber overlay plus a 6px square amber "lit pixel" at the right edge.
- **App bar:** housing black, seam bottom edge, uppercase condensed party name, amber dot-matrix clock, icon buttons with tooltips.

### Announcement Strip
A full-width amber ribbon under the app bar with housing-black text: a megaphone icon, a small uppercase label with the time, the message in condensed 1.5rem, a waiting count in a 2px outlined box, a close button, and a 3px darkening progress bar along its bottom edge. It lights up once (450ms fade and 8px drop) when motion is allowed.

### Match Card
A 220px panel button with one row per team, seam rules between them, a score in dot-matrix numerals on the right (green for the winner, whose name is bold), and a footer with status label and server. The own team's row is tinted amber at 16%. Hover turns the border amber; focus draws a 2px amber outline offset 2px.

### Timetable Events
Calendar events are panels in their status colour: upcoming unlit (`event-upcoming`), running lit red with housing-black text, past darkened (`event-past`).

## Do's and Don'ts

### Do:
- **Do** separate panels with the 1px seam and keep cards at elevation 0.
- **Do** give each lit colour its one job: amber for time, announcements, calls to action and the own team; red for live and wrong; green for ready and won.
- **Do** show states as outlined, square, uppercase labels at 0.75rem or larger.
- **Do** set big numbers (clock, start times, scores) in Doto at 1.5rem or more, and other numbers in Barlow's tabular figures.
- **Do** set headings in Barlow Condensed so long German titles fit.
- **Do** wrap motion in `prefers-reduced-motion: no-preference`, easing `cubic-bezier(0.16, 1, 0.3, 1)`.
- **Do** put housing-black text on lit red and amber.

### Don't:
- **Don't** add drop shadows to panels; only dialogs and menus cast one.
- **Don't** fill status chips with their colour or round them into pills (the timetable's panel-colour labels are the only filled ones).
- **Don't** use Doto for words or for numbers under 1.5rem.
- **Don't** set any text below 12px.
- **Don't** add a light theme.
- **Don't** load fonts or assets from a host at runtime; the party runs offline.
