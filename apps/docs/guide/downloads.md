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
4. Save.

![The downloads page](../../e2e/visual/__screenshots__/darwin/pages/downloads.png)

::: details Which links work
A link starts with `http://`, `https://`, `ftp://`, `smb://` or `steam://`, or is a network path like
`\\server\share\game.zip`, and has at most 2048 characters. The browser opens `http(s)://` and `steam://` links; the
others get a copy button (**Copy path** for a network path, **Copy link** for the rest), since browsers don't open
them.

For a link you may type the size and the SHA-256 checksum yourself. Both are optional. With a checksum, attendees can
check that a big download arrived intact.
:::

## Download counts

Each download counts how often it was fetched. Whoever may edit downloads sees the count as a chip on the card;
attendees see none. An upload and a link that the browser opens (`http(s)://`, `steam://`) are counted when someone
clicks them, a link with a copy button is not. A download manager that fetches a file in several parts counts once.
The recap keeps the ten most fetched downloads, and the counts start at 0 for the next party.

## Tips

- Upload large files at home, before the party. Uploading 8 GiB over the hall's Wi-Fi takes a while.
- Add the [ETI client](./eti) here, so attendees find it.
