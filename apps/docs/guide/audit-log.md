# Audit log

The audit log records who changed what: a deleted rule, a top-up at the counter, a changed permission group. Look here
when something changed and nobody knows who did it.

**Who can do it:** the `admin`.

1. Open **System → Audit log**.
2. Filter by **Who** (Staff, Attendees or Everyone), **User**, **Action** or **Target ID**.
3. **Load more** shows older entries, **Reload** the newest.

![The audit log](../../e2e/visual/__screenshots__/darwin/pages/admin-audit-log.png)

::: details What it keeps
Passwords and tokens are never stored. Entries are deleted after a year. When an attendee deletes their account, their
own entries lose the name; what staff did stays.
:::
