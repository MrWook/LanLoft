# Game servers

The page **Play → Game servers** lists the game servers of the LAN with their address. For most games LanLoft asks the
server for its map and its players, so attendees see where a game is running.

**Who can do it:** the `servers` group (and `admin`).

## Add a server

1. Open **Play → Game servers** and click **Add**.
2. Pick the **Game**.
3. Enter the **IP address or hostname** and the **Port**.
4. Save. The **Server preview** shows whether LanLoft reaches it.

For a game LanLoft can't ask, switch on **Custom server**. The server then only shows its address.

Each server shows how it did over the last 24 hours. When a server goes down, the `servers` group and the `admin` get a
notification.

![The game servers page](../../e2e/visual/__screenshots__/darwin/pages/server.png)

::: details "Not checked yet"
LanLoft asks every server every 30 seconds. A server that was just added shows "Not checked yet" until the next round.
While the poll agent of a LanLoft hosted online doesn't report, every server shows "Not checked yet" too, and the page
says that the agent is missing.
:::

## A LanLoft hosted online

If LanLoft runs on a server on the internet instead of in the hall, it can't reach the game servers. A small agent on
any PC in the LAN asks them instead and reports to LanLoft. The same agent can also serve the
[downloads](./downloads#a-lanloft-hosted-online) in the LAN, so it is called the **LAN agent**; the game servers are its
poll role.

1. Open **System → Settings** and click **Generate token** next to **LAN agent token**. Save, then **Copy token**.
2. On a PC in the LAN with [Node.js 24](https://nodejs.org/), download `lanloft-agent.mjs` from the
   [release](https://github.com/MrWook/LanLoft/releases) of your LanLoft version. The old name `lanloft-poll-agent.mjs`
   stays attached to the release for now, so an old link still works.
3. Start it:

   ```sh
   node lanloft-agent.mjs --url https://<address of the LanLoft> --token <agent token>
   ```

Keep it running for the whole party. It logs how many servers answer. The agent follows no redirect of the LanLoft:
when the `--url` redirects (`http://` to `https://`, say), it logs "The LanLoft redirects to …, start the agent with
that URL"; start it again with that address.

While no agent reports, the servers page says "The poll agent does not report". **Clear token** in the settings stops
the agent and lets LanLoft ask the servers itself again.

::: details The roles of the agent
The agent has two roles. `--poll` (the game servers) is on by default, so the command above keeps working;
`--no-poll` switches it off. `--downloads` (the downloads of the LAN) is off by default. An agent started with
`--no-poll --downloads` serves the downloads only: its reports still count as the heartbeat, but no game server
results come, so the servers page shows every server as "Not checked yet" and says that the agent is missing. Run a
second agent with the poll role, or none on a LanLoft that polls itself.
:::

::: details Environment variables instead of flags
`LANLOFT_URL` and `LANLOFT_AGENT_TOKEN` work instead of `--url` and `--token`, `LANLOFT_POLL` and `LANLOFT_DOWNLOADS`
(`true` or `false`) instead of `--poll` and `--downloads`. A refused token is logged, and the agent keeps trying.
:::
