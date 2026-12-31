# Help desk and feedback

The help desk is where attendees ask the orga for help: a broken network cable, an empty toilet roll, a PC that won't
start. Your team sees the requests in a queue and takes them one by one. Feedback is a short message for after the
party: what was good, what was not.

**Who can do it:** every attendee asks, and someone who forgot their password asks from the login dialog. The `orga` group (and `admin`) works the queue and reads the feedback.

## Asking for help

Attendees open **Party → Help desk**, fill in **Ask the orga for help**: pick a category (Hardware, Network, Supplies or
Other), describe the problem and click **Send request**. The category is required. While they type, LanLoft suggests matching
[FAQ](./rules-faq#faq) questions.

A picture helps, say of a dark monitor or a tangled cable. Attendees pick one (PNG, JPEG or WebP, up to 8 MiB) under
**Picture**, on a phone from the camera or the gallery, and remove it again before sending. Only the attendee and your
team can open it: it is stored privately, never under the public files, and deleted with the request when the party is
archived, or when the attendee's account is deleted.

## Working the queue

1. Open **Party → Help desk** and look at **Open requests**. Each one shows the attendee's seat and, if there is one,
   the picture as a small thumbnail. Click it to see it in full size.
2. Click **Take it**, so the others know you're on it. **Hand back** if you can't solve it. Handing back or closing a
   request someone else took asks first and names them, and so does **Close and add to FAQ**.
   A request shows the seat its attendee has now. If they moved since they asked, it says "Asked at C12, now at D3".
   **Show on the plan** opens the seating plan on that seat.
3. Click **Close** when it's solved. The dialog has a field **Answer to the asker (optional)**: type a few words, or pick a
   [saved answer](#saved-answers) above it and change it before you close. Without an answer the request just closes.
   The attendee reads the answer on the request under **My requests**. Withdrawing an own request needs no answer.

If the answer helps others too, click **Close and add to FAQ** instead. Write the question and the answer: they go to
the end of the FAQ. The dialog has the same list of saved answers, and what you write is also the answer of the closed
request.

## Forgotten passwords

Someone who can't log in has no way to open the help desk, so the login dialog has **Forgot password?** while the
**Help desk** page is switched on in the menu. They type their username or nickname and, if they like, where to find
them (a seat or a room), and click **Ask for help**. LanLoft always answers "Someone of the orga will come to you", whether
the name belongs to an account or not, so nobody can find out which names exist. Three requests from one address in 15
minutes are the limit, and at most 20 of these requests wait in the queue at once: beyond that, LanLoft answers that
too many requests are open and asks the person to come to the help desk in person.

The request shows in the queue as **Forgotten password** with the typed name and the place. If the name matches exactly
one active account, the request shows it ("Account found") together with that account's seat. Otherwise it says that no
account was found, and you ask the person who they are. Take the request, go to the person and make sure it is really
them. Then click **Generate new password**: LanLoft shows a new 12-character password once, large, with a **Copy**
button. Tell it to them in person. The request closes, the person's open sessions end, and they choose their own
password at the next login. The new password works at once, even when ten wrong ones had locked their login.

As anyone can type any name, the account found may belong to someone who didn't ask. Its holder is therefore told only
that someone asked for a new password for their account and who of the orga takes care of it, and, when you close the
request without a new password, that their password stays as it was. An answer you type when closing it doesn't reach
them.

Only the orga member who took the request can generate the password, and only for an account whose permissions their own
group also holds: an `orga` member can't reset the password of an `admin`. The reset is in the
[audit log](./audit-log), without the password.

## Reminders

A request nobody takes doesn't stay forgotten. After the delay set in the [settings](./settings#notifications) (10 minutes
by default) LanLoft reminds the people on [duty](./duty) once; after twice the delay it reminds the `orga` group once.
Then it stays quiet. A request someone took or closed gets no reminder, and when someone hands a request back, the wait
starts again. The reminder follows the usual [push notification](./announcements-screen#push-notifications) rules: quiet hours and muted areas hold the push back. Set the
delay to 0 to switch the reminders off. While the help desk's menu entry is switched off, no reminder goes out
either; the requests still open remind again once it is on.

The asker never gets a reminder about their own request, even when they are on duty or in the `orga` group. The
second reminder counts from the moment the request entered the queue, not from the first reminder: a request that is
already overdue when the first one goes out (the delay was just switched on or lowered, or LanLoft was down) reminds
the orga a minute after the duty. This also holds for a request whose taker was deleted, which keeps its old waiting
time. With nobody on duty the first reminder reaches no one but still counts, so only the `orga` reminder follows.

## Saved answers

Answers you give again and again, such as "Please check that the cable is plugged in", can be saved once. Click
**Saved answers** at the top of this page and add a title and a text per answer. There is a list per language, and the
close dialog offers the list of the party's language. The arrows next to an answer move it up or down; the order is the
one of the select. The button shows for `orga` and `admin`, since they hold the permission to manage saved
answers. Changing a saved answer doesn't change the requests that were closed with it.

![The help desk](../../e2e/visual/__screenshots__/darwin/pages/help-desk.png)

## Requests on the seating plan

Those who take requests also see them on the [seating plan](./seating#help-requests-on-the-plan): a red ring marks the
seat of a request nobody has taken, a yellow ring one that is being handled. The ring follows the attendee if they move
to another seat. A request of someone without a seat shows in the queue only.

## Feedback

Attendees send feedback with **Submit feedback**, even without logging in. They rate the party with one to five stars on
four scales: food, network, organisation and overall. Every scale is optional, and a second tap on the chosen star takes
the rating back. A message, a rating or both are enough; an empty form cannot be sent. Read it under **Organisation →
Feedback**: the card on top shows the average and the number of ratings per scale, and each entry shows the stars it
gave next to its message. **Mark as handled** hides an entry; **Show handled** shows them again.

Only your team sees the ratings. The recap of an [archived party](./after-the-party) keeps their averages for those who
may read the feedback; the Hall of Fame shows them to nobody else.

![The feedback](../../e2e/visual/__screenshots__/darwin/pages/admin-feedback.png)
