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
any PC in the LAN asks them instead and reports to LanLoft.

1. Open **System → Settings** and click **Generate token** next to **Token of the poll agent**. Save, then **Copy
   token**.
2. On a PC in the LAN with [Node.js 24](https://nodejs.org/), download `lanloft-poll-agent.mjs` from the
   [release](https://github.com/MrWook/LanLoft/releases) of your LanLoft version.
3. Start it:

   ```sh
   node lanloft-poll-agent.mjs --url https://<address of the LanLoft> --token <agent token>
   ```

Keep it running for the whole party. It logs how many servers answer.

While no agent reports, the servers page says "The poll agent does not report". **Clear token** in the settings stops
the agent and lets LanLoft ask the servers itself again.

::: details Environment variables instead of flags
`LANLOFT_URL` and `LANLOFT_AGENT_TOKEN` work instead of `--url` and `--token`. A refused token is logged, and the agent
keeps trying.
:::
