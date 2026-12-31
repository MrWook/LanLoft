# Games and game guides

LanLoft keeps one list of games. The list connects everything else: [who is playing what](./eti), the
[game servers](./game-servers), the [game search](./game-search) and the [tournaments](./tournaments). The game guides
explain a game to the attendees: how to install it, which version, which settings.

## The games list

**Who can do it:** the `content` group (and `admin`). The page is **Organisation → Games**.

LanLoft brings a long list of games already. Each game has up to two IDs:

- a **GameDig ID**, so LanLoft can ask a game server for its players and map;
- an **ETI ID**, so LanLoft knows which game ETI reports.

Usually you don't need to change anything here. Two buttons help when something is missing:

- **Update** (under **Update game data**) loads the newest game lists of GameDig and ETI and adds new games. Existing
  games stay as they are. This needs internet.
- **Merge:** sometimes one game shows up twice, once with only a GameDig ID and once with only an ETI ID. Tick both and
  click **Merge**. **Only games without both ids** finds such pairs. The merged game takes over the tournaments,
  tournament templates, downloads, game searches and follows of the other one.

![The games list](../../e2e/visual/__screenshots__/darwin/pages/admin-games.png)

## Game guides

**Who can do it:** the `content` group (and `admin`). The page is **Play → Game guides**.

1. Click **Add**, pick the **Game** and enter a **Game name**. Only the games with an ETI ID are listed, and the list
   shows the game's box art.
2. Open the new guide and write the text in **Edit guide**, in [Markdown](https://commonmark.org/help/). Images can
   be pasted into the text. The first line `# <name>` is the title of the page, the preview leaves it out. On a phone
   the editor comes before the preview.
3. Save. Leaving the page with unsaved changes asks first.

Like the rules, a guide belongs to one language.

![The game guides](../../e2e/visual/__screenshots__/darwin/pages/game-information.png)

![One game guide](../../e2e/visual/__screenshots__/darwin/pages/game-information-details.png)

## Following a game

**Who can do it:** every attendee. The bell next to a game on **Play → Game guides** and on the page of its guide
follows the game. Attendees get a notification when someone opens a [game search](./game-search) for a followed game,
or when the sign-up of one of its [tournaments](./tournaments) opens. The one who opened the search and anyone who
already joined it or the tournament get nothing. **Profile → Followed games** lists the games someone follows, with a
button to unfollow each one.

A guide has a bell only when its game is picked in the guide (see **Game guides** above) and the games list knows it.
The notifications belong to their own kind, **Followed games**, which each attendee can mute under
**Profile → Notifications**. Archiving a party clears all follows. Taking a tournament back to draft and opening it
again notifies the followers again.
