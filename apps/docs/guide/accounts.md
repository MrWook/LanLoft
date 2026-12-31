# Accounts and staff groups

Every attendee and every helper needs an account. A **permission group** decides what an account may do: an attendee
orders and votes, a helper at the entrance checks people in, an admin may do everything.

**Who can do it:** the `admin` group.

## The groups LanLoft brings

| Group         | For                | May do                                                                                    |
| ------------- | ------------------ | ----------------------------------------------------------------------------------------- |
| `admin`       | the organizers     | everything, including the settings, the users and the groups                              |
| `user`        | the attendees      | what attendees do; every other group may do this too                                      |
| `orga`        | the crew           | timetable, duty rota, announcements, sponsors, polls, feedback, board, seating, help desk |
| `content`     | whoever writes     | rules, FAQ and texts, downloads, game guides, games                                       |
| `tournaments` | tournament admins  | creating and running tournaments                                                          |
| `orders`      | the counter        | orders, the shop's catalog, balances, food runs                                           |
| `entrance`    | the check-in desk  | checking people in, marking them paid, approving sign-ups, assigning seats                |
| `servers`     | the network people | the game servers                                                                          |

A helper who does two jobs needs a group of their own: each account has exactly one group.

## Create an account

1. Open **System → Users** and click **Add**.
2. Enter a **Username** and a **Password**, and pick a **Permission group**.
3. Set the **Status** to **Active**.
4. Tick **Has to choose a new password at the next login**, so the person picks their own.
5. Save.

**Super user** gives an account every permission, whatever its group. Keep that for yourself.

![The users page](../../e2e/visual/__screenshots__/darwin/pages/admin-users.png)

## Let attendees sign up

Instead of creating every account yourself, let attendees sign up next to the login:

1. Open **System → Settings**.
2. Switch on **Self registration**.
3. Switch on **Approve new accounts** too, if strangers could reach the page. A new account then waits until someone
   approves it.

Waiting accounts show up at the top of **System → Users** and on the **Check-in** page. **Approve** or **Reject** them one
by one, or tick several and use **Approve selected**. Rejecting deletes the account.

With self registration on, the QR code of the big screen leads straight to the sign-up.

## Make your own group

1. Open **System → Permission groups** and click **Add**.
2. Give it a name and tick the permissions. **All permissions of …** ticks a whole area at once.
3. Save, then put the helpers into it under **System → Users**.

The predefined groups keep their name. When an update of LanLoft brings a new permission, it goes to the predefined
groups that need it.

![The permission groups](../../e2e/visual/__screenshots__/darwin/pages/admin-permission-groups.png)

## See the app as a group

To check what a group sees, view the app as that group: open **System → Permission groups** and click the eye icon of
a group, or use the eye icon in the header. A bar at the top of every page says **Viewing as** and the group; **Exit**
ends the view. You get what the group holds, but never more than your own account holds, and what you change is
saved under your own name. The view has no time limit and stays until you exit it. The `admin` group can't be viewed.

Starting a view takes you to the home page when the group can't open the page you are on, and the page you stay on
loads its data again. To look at another group, pick it with the eye icon while the view runs, you don't have to exit
first. Changing your own password in a view keeps the view, and logging out ends it.

**Who can do it:** the `admin`, who holds the permission **View as a group**.

## During the party

- **Forgotten password:** the person can ask for help themselves: the login dialog has **Forgot password?** while the
  [help desk](./help-desk#forgotten-passwords) page is on. Or edit the user, type a new password and tick **Has to
  choose a new password at the next login**.
- **Somebody misbehaves:** set their **Status** to **Blocked**. They can't log in until you set it back to **Active**.
- **Delete an account:** not possible while the person still has money on their [balance](./orders#balances-and-cards).
  Pay it out first.

::: details What attendees can do with their own account
Their **Profile** page has a tab per topic. Under **Profile** attendees set a nickname, a clan tag and their Steam,
Discord, Battle.net and Epic names; under **Account** they change their password, download their data and delete their
account; under **Notifications** they choose which notifications they get; under **Home page** they order and hide the
sections of the home page; and under **Chat** they lift the blocks they set. When their own order can't be loaded,
the home page says so above the default order and keeps a change from being saved until it loads.
:::
