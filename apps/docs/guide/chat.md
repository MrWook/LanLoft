# Chat

**Party → Chat** is the place where attendees talk to each other during the party: in chat rooms that everybody reads,
in chat groups they make themselves, and in direct messages between two attendees.

**Who can do it:** every attendee reads and writes. The `orga` group creates the chat rooms and may delete any chat
message of a chat room.

The chat works without internet: the emoji picker and everything else ship with the app, so a party on a LAN without a
connection to the outside still chats.
If the emoji picker shows only a short list of emojis, see [Troubleshooting](./troubleshooting#the-emoji-picker-shows-only-a-short-list).

## Chat rooms

A fresh installation has one chat room, **general** (**Allgemein** in German). Everybody who may open the chat reads
and writes in every chat room.

**Organisation → Chat rooms** creates, renames, reorders and deletes them. Deleting a chat room deletes its chat messages.
The chat rooms stay for the next party, empty.

### Read-only rooms

Switch on **Read-only room** in the dialog of a chat room and only the orga (everybody who may delete its chat messages)
writes there. Everyone else still reads and reacts to chat messages, the composer gives way to the line "Only the orga
writes here", and **Reply** is left out. A read-only room shows a megaphone in front of its name in the list and a
**Read-only** chip on the page **Organisation → Chat rooms**. An attendee who wrote in the room before it became
read-only may still edit and delete their own older chat messages.

One read-only room can be the **announcement room**: see [Announcements](./announcements-screen#announcement-room).

## Chat groups and direct messages

- An attendee starts a **direct message** with another attendee, or makes a **chat group** and picks its members. The
  one who made a chat group renames it and changes its members, and every member can leave it.
- Only the members see a chat group or a direct message. Nobody else, the organizers included, can read them.

## Chat groups of teams and searches

With **Chat groups for teams and game searches** switched on in [the settings](./settings#chat), every team of a
tournament and every game search gets a chat group of its own, as soon as it has a second member. It is named
`<team name> · <tournament name>` or `<game name> · search of <name of who searched>`, in English whatever the language
of the party, and cut to the length a chat group's name may have.

- The members are the team's or the search's: joining adds, leaving the team or the search removes. Blocks don't keep
  anyone out of it.
- Nobody edits the members or the name of such a chat group by hand. A member can leave it, which doesn't take them out
  of the team or the search, and they aren't added again afterwards.
- Tournaments of single players (1 player per team) have no teams and so no chat group.
- Switching the setting on creates the chat groups of the teams and searches that exist already only at their next
  change (someone joins or leaves, the team is renamed …).
- A removed team, a finished tournament and a closed search keep their chat group as it is. It goes with the
  [archive](./after-the-party), like every chat group.
- While the chat or this setting is switched off, no chat group is created and nobody is added; the members join on the
  next change of their team or search after it is on again. Someone who leaves the team or the search or is removed
  from it is still taken out of its chat group.
- Renaming the tournament, merging games or changing the nickname of who searched doesn't rename the chat group of the
  teams or searches concerned; it follows at their next change.

## Pinned messages

A chat message can be pinned, so that it stays at the top of its conversation: the schedule of the evening, the
password of the game server, the rule everybody forgets. The pinned messages show in a bar above the chat messages, the
newest first; it expands to all of them, and a click on one jumps to it in the conversation, however far back it is.

- Who may pin: in a chat room the organizers (everybody who may delete its chat messages), in a chat group the one
  who made it, in a direct message either person. Whoever may pin may also unpin, with the pin button of the chat message.
- A conversation holds at most 5 pinned messages; unpin one to pin another.
- Deleting a pinned chat message unpins it. A chat message that is already deleted can't be pinned.
- The pins go with the conversation: the [archive](./after-the-party) empties them with the chat messages.
- A chat group that a team or a game search owns has no owner, so nobody pins there.

## Search

The field above the list of conversations searches the whole chat. From 3 characters on it shows, as you type, the
attendees (a click opens a direct message with them), the chat groups you are a member of and the chat messages. A
chat message hit opens its conversation at that chat message and marks it for a moment; **Show more** loads the older
hits, 20 at a time.

- It finds the chat messages of every chat room and of your own chat groups and direct messages, never those of
  anyone else's. Deleted chat messages, the chat messages of attendees you blocked and the blocked attendees themselves
  are left out.
- It finds parts of words too (a search for `lan` finds `Clan`) and doesn't care about upper and lower case. It searches the stored text of a chat message, so a mention is found by the
  form it is stored in and not by the nickname of the one mentioned.
- Everybody who may read the chat may search; searching works while the **Chat** entry is switched off, as reading does.
  Ten searches per 10 seconds are allowed, so a script can't load the database.

## Blocking

An attendee blocks another one from the menu of one of their chat messages. In place of the blocked attendee's chat
messages they then see only "Chat message of a blocked user", with **Show** to read one anyway. The blocked attendee in
turn can neither write them a direct message nor add them to a chat group. The blocked
attendee isn't told about it. **Profile → Chat** lists the blocks and lifts them again.

## Moderation

A member of the `orga` group deletes any chat message of a chat room, and everybody deletes their own. Direct messages
and chat groups can't be moderated, as nobody but the members reads them. If somebody misbehaves, set their account to
blocked under **System → Users**.

## Notifications

While a tab of the app is open, a new chat message in a chat group or a direct message plays a short sound, also in a
tab in the background or a window without the focus, unless the attendee is looking at that conversation. Several tabs
play it once, and after a sound the next messages stay silent for 5 seconds, so a flood of messages rings only once.
In a chat room only a mention or a reply that pings the attendee does, so a busy chat room stays quiet. A
browser plays sounds only after the attendee clicked or typed in the tab once. The **Chat** entry of the menu counts the
unread chat messages (**10+** above 10), and so does the icon of the browser tab. An
attendee who is mentioned with `@nickname` gets a separate notification. While no tab of the app is open the notification arrives as a push, see [Settings](./settings). Every attendee turns
the sound and the **Chat** area off in their profile, and the quiet hours apply.

## Who is around

A small dot beside a name tells whether the attendee is around. It shows on the attendees page, the seating plan, the
chat, the game searches and the tournament teams, and everyone who may read the chat sees it. The status is public like
the seat: blocks don't hide it and it can't be switched off.

- **Green, online:** a tab of the app is open and was used in the last 5 minutes.
- **Yellow, away:** the app is open, but every tab is in the background or unused for 5 minutes. A device that goes to
  sleep drops off after a short while.
- **Blue, playing:** ETI reports a game of theirs and no tab is in use, so a player whose browser sleeps is still shown
  as being in the hall.
- **Red, offline:** no tab is open (for 30 seconds already) and no game is running.

Hovering the dot, or a screen reader, says the status in words. A **do not disturb** attendee carries a small minus on
the dot. They set it from the minus button in the top bar or under **Profile → Notifications**: **for 1 hour**, **until
10:00** (the next 10:00 in the time of their browser, so the same morning when picked after midnight), **until I switch it off**, or **off**. While it holds, their
notifications are treated like the quiet hours: stored and shown, but without a push or a sound. Only the groups that
hold the `doNotDisturb` right see the menu, which the `user` group does out of the box.

## Switching it off

**System → Settings**, tab **Menu**, switches the **Chat** entry off. Meanwhile nobody can send, edit, react to or pin chat
messages or start a conversation, and no notification goes out. Attendees can still delete their own chat messages.

::: warning After the party
The [archive](./after-the-party) deletes every chat message, chat group and direct message. The chat rooms stay, empty.
Chat messages are no record of the party and aren't in the audit log either. A chat that is open during the archive empties itself; nobody has to reload.
:::
