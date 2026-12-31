# Livestream

**Play → Livestream** shows a video stream in the browser, e.g. of the tournament final on the stage. Attendees
watch it at their seat, and the big screen can show it too.

**Who can do it:** the `admin`.

LanLoft only plays the stream; it doesn't make one. You need a streaming server in the LAN that offers the stream as
FLV over HTTP, and a program like OBS that sends to it.

## Set it up

1. Set up the streaming server and send your stream to it.
2. Open **System → Settings** and enter the address of the stream as **Livestream URL**, e.g.
   `http://stream.lan/live/lanloft.flv`.
3. Save.

When your LanLoft runs over HTTPS, the stream has to come over `https://` (or `wss://`) too: the browser blocks an
`http://` or `ws://` stream on an HTTPS page, and the page then only says the stream is not available. The settings
show a warning under the field when that happens.

Without a URL, the page says "There is no livestream yet", and shows whoever may edit the settings a button that leads
there. When the stream stops, it says it's not available and offers **Try again**.

![The livestream page](../../e2e/visual/__screenshots__/darwin/pages/livestream.png)

## Overlays for OBS

LanLoft has pages made to be laid over the picture of your stream. They have no menu, no header and a transparent
background, and they need no login. Each one is a **Browser** source in OBS:

1. Add a **Browser** source to the scene.
2. Enter the address of the overlay, with the LanLoft address in front (see the table).
3. Set the width to **1920** and the height to **1080**.
4. Switch on **Refresh browser when scene becomes active**, so the overlay shows the latest state when you switch to
   the scene.

| Overlay | Address | Shows |
| --- | --- | --- |
| Match | `/overlay/tournaments/<id>` | The tournament's match on stream with the teams and the score. |
| Bracket | `/overlay/tournaments/<id>?view=bracket` | The bracket, with the grand final or the match for third place next to it. A bracket of more than 16 teams shows its last three rounds. |
| Standings | `/overlay/tournaments/<id>?view=standings` | The table or the places of the tournament. |
| Now and next | `/overlay/now-next` | What runs on the timetable and what comes next. |
| Ticker | `/overlay/announcements` | The public announcements of the last 6 hours, newest first, scrolling in a loop. |

The `<id>` is the number at the end of the tournament's address. The overlays follow changes by themselves, so you
never reload them. A tournament that is still a draft, or that doesn't exist, shows nothing; one in registration or check-in shows
the waiting line of the match view, and nothing in the bracket and standings views. The ticker shows nothing
without an announcement, and leaves out those that go to chosen attendees only. Now and next and the ticker go by the
server's time, so a stream PC whose clock is off still shows what runs.

Add these to the address to change the look:

- `scale=1.5` makes everything larger or smaller, from `0.5` to `3`.
- `theme=light` for dark text on a light background. The default is the dark theme of the app.
- `accent=ff8800` is the accent colour as six hex digits, without the `#`.
- `view=match`, `bracket` or `standings` picks the view of a tournament. The match is the default.

For example `/overlay/tournaments/3?view=bracket&scale=0.8&accent=ff8800`.

### The match on stream

The match overlay shows the match you mark: in the dialog of a match, press **Show on stream**. Only one match is on
stream at a time, and **Take off stream** clears it. Without a mark, the overlay shows the match that is running, else
the last one that was played. Marking a match is allowed to the `tournaments` group and the `admin`.
