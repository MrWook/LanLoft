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

Without a URL, the page says "There is no livestream yet", and shows whoever may edit the settings a button that leads
there. When the stream stops, it says it's not available and offers **Try again**.

![The livestream page](../../e2e/visual/__screenshots__/darwin/pages/livestream.png)
