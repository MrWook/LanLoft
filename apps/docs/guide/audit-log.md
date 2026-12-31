# Audit log

The audit log records who changed what: a deleted rule, a top-up at the counter, a changed permission group. Look here
when something changed and nobody knows who did it.

**Who can do it:** the `admin`.

1. Open **System → Audit log**.
2. Filter by **Who** (Staff, Attendees or Everyone), **User**, **Action** or **Target ID**, the number of the entry
   the action changed, e.g. of the user or the tournament.
3. **Until** jumps to a time, in the time zone of the party: the log shows the entries up to it, e.g. those of Saturday
   night.
4. **Load more** shows older entries, **Reload** the newest.

![The audit log](../../e2e/visual/__screenshots__/darwin/pages/admin-audit-log.png)

::: details What it keeps
An entry an admin made while viewing the app as a group shows "as" and the group. Starting and ending a view are
entries too, also when the logout ends it, and a switch from one group to another is logged as a start of the new one.
Passwords and tokens are never stored. Entries are deleted after a year. When an attendee deletes their account, their
own entries lose the name; what staff did stays.
:::
