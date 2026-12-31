# Downloads

The downloads page offers the files attendees need: the ETI client, patches, maps, mods, game installers. It saves you
from walking around with a USB stick.

**Who can do it:** the `content` group (and `admin`).

## Add a download

1. Open **Info → Downloads** and click **Add**.
2. Enter a **Name** and, if you like, a **Description** and an **Image** (PNG, JPEG or WebP).
3. Pick the **Source**:
   - **Upload:** pick the file. Up to 8 GiB. LanLoft works out its size and checksum itself. Keep the page open
     while it uploads: the dialog closes once the file is in.
   - **Link:** paste the address. Use this for a game on a network share or a Steam link.
4. If you like, pick a **Category**, a **Game** and the **Must-have** switch (see below).
5. Save.

![The downloads page](../../e2e/visual/__screenshots__/darwin/pages/downloads.png)

::: details Which links work
A link starts with `http://`, `https://`, `ftp://`, `smb://` or `steam://`, or is a network path like
`\\server\share\game.zip`, and has at most 2048 characters. The browser opens `http(s)://` and `steam://` links; the
others get a copy button (**Copy path** for a network path, **Copy link** for the rest), since browsers don't open
them.

For a link you may type the size and the SHA-256 checksum yourself. Both are optional. With a checksum, attendees can
check that a big download arrived intact.
:::

## Categories, games and must-haves

The downloads page shows its downloads in sections, one per **category**, for example "Games", "Patches" and "Tools".
A section can be folded; all of them start open. Downloads without a category come last, under **Without category**, and an
empty section is not shown.

- **Categories:** **Categories** at the top of the page opens the list. Add one, rename it, remove it, and move it up
  or down: the sections follow that order. Removing a category keeps its downloads, they move to **Without category**, the section that is always last.
- **Game:** a download can belong to a game of the games list. The card shows the game as a chip. Pick it in the form;
  an organizer who may not see the games list keeps the game a download already has but cannot pick another.
- **Must-have:** switch it on for what everyone needs before the party, such as the ETI client. A must-have is listed
  first in its section, carries a badge, and is named in the notification and the dialog after a sign-up, with a link to
  this page.
- **Search:** the field above the sections finds a download by its title, description, game or category, whatever the
  case or accents. Opening the page as `/general/downloads?game=Quake` starts with the search for that game; the guide of a game links there as **Downloads** whenever the game is in the games list.

Only whoever may edit downloads sees the **Categories** button.

## Download counts

Each download counts how often it was fetched. Whoever may edit downloads sees the count as a chip on the card;
attendees see none. An upload and a link that the browser opens (`http(s)://`, `steam://`) are counted when someone
clicks them, a link with a copy button is not. A download manager that fetches a file in several parts counts once.
The recap keeps the ten most fetched downloads, and the counts start at 0 for the next party.

## A LanLoft hosted online

If LanLoft runs on a server on the internet, every attendee would fetch each file over the hall's uplink. The
**LAN agent** on a PC in the hall fetches each file once and serves it to the LAN. Set it up as described under
[Game servers](./game-servers#a-lanloft-hosted-online), but start it with the downloads role and the address the
attendees reach it at:

```sh
node lanloft-agent.mjs --url https://<address of the LanLoft> --token <agent token> \
  --downloads --public-url http://<address of this PC>:8080
```

- `--folder` is where the agent keeps the files (default `downloads`), `--port` the port it serves them on (default
  `8080`). `LANLOFT_DOWNLOADS=true`, `LANLOFT_FOLDER`, `LANLOFT_PORT` and `LANLOFT_PUBLIC_URL` work instead.
- Every 30 seconds the agent fetches the uploads and the `http(s)` links of the downloads, one file at a time. It
  resumes an interrupted fetch, checks the checksum and keeps a file only when it is complete. A file that would leave
  less than 1 GiB of the disk free is not fetched. A download you delete is deleted from the folder too; a folder you made in it yourself stays, even one named
  with a number. When a download gets the number of such a folder, the agent leaves the folder alone and does not
  fetch that download: move the folder away and it fetches the download in its next round.
- A card shows **In the LAN** once the agent has the file, **Being fetched 43 %** while it fetches, and **No space on
  the agent** when the disk is too full. The button then leads to the copy in the LAN and opens it in a new tab. Fetches
  of that copy are not counted, and the card's button falls back to the online file while the agent is offline or has
  not reported its files for 2 minutes. After you replace a download's file or link, the card leads to the online file
  until the agent fetched the new one, and a new agent token forgets the files of the old agent.
- Whoever may edit downloads sees the **LAN agent** card with its free space, the downloads it did not fetch and the
  files in its folder.

::: details Publish a file that only the agent has
A file you put into the agent's folder by hand (a game installer you copied from a USB stick) shows in the card under
**In the agent's folder**. **Publish** opens the form with that file, so you only add a name and an image. Such a
download exists in the LAN only: attendees outside the hall get no button, and the agent has to run. It has no
checksum.
:::

::: warning The browser may warn
The agent serves plain `http` and its files are open to anyone in the LAN. A LanLoft on `https` that links to an `http`
address makes the browser warn before the download ("insecure download"); the link opens in a new tab so that the
browser lets you keep it. Attendees confirm the warning once per file.
:::

::: tip Games from Steam and other stores
The agent is for your own files. To save the hall's uplink on games from Steam, Epic or Battle.net, run a cache like
[LanCache](https://lancache.net/) in the LAN.
:::

## Tips

- Upload large files at home, before the party. Uploading 8 GiB over the hall's Wi-Fi takes a while.
- Add the [ETI client](./eti) here, so attendees find it.
