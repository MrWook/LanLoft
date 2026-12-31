import type { FastifyBaseLogger } from 'fastify'
import {
  GAME_SERVER_POLL_INTERVAL_MS,
  offlineResult,
  queryGameServer,
} from '@repo/shared/src/gameServers/queryGameServer'
import { GameServersTable } from '../db/schema/gameServers'
import { GameServersInfoTable } from '../db/schema/gameServersInfo'
import GameServersRepository from '../db/repository/GameServers'
import type GameServerStatusEventsRepository from '../db/repository/GameServerStatusEvents'

const isSameInfo = (
  info: GameServersInfoTable,
  previous: GameServersInfoTable | null,
) =>
  previous !== null &&
  info.online === previous.online &&
  info.name === previous.name &&
  info.map === previous.map &&
  info.maxPlayers === previous.maxPlayers &&
  info.players === previous.players &&
  info.bots === previous.bots

// The address a server is queried at; a server edited to another one is a new server to the poll.
export const isSameAddress = (
  a: Pick<GameServersTable, 'gamedigId' | 'ip' | 'port'>,
  b: Pick<GameServersTable, 'gamedigId' | 'ip' | 'port'>,
) => a.gamedigId === b.gamedigId && a.ip === b.ip && a.port === b.port

// A single lost reply must not wake the orga, so an outage is told on the second down poll in a row: the first one
// logs the event with the push owed, the next one that still finds the server down sends it.
// A push still owed after this long is dropped instead, as a restart after a long stop would tell an old outage.
export const DOWN_NOTIFICATION_MAX_AGE_MS = 10 * 60_000

// The poll that pollNow runs right after another one is no second look yet: one lost reply would fail both, so the
// second down poll counts only once most of an interval passed since the first
export const DOWN_CONFIRMATION_MIN_AGE_MS =
  (GAME_SERVER_POLL_INTERVAL_MS * 2) / 3

export interface GamedigGameServerPollOptions {
  log: Pick<FastifyBaseLogger, 'info' | 'debug' | 'error'>
  // called once the info of every server is stored, when the info of one of them changed
  onPolled?: () => void
  // the log of the status changes; without it the poll keeps no history
  statusEvents?: Pick<
    GameServerStatusEventsRepository,
    'findLast' | 'insert' | 'claimNotification'
  >
  // called once per outage, when the server did not answer two polls in a row
  onDown?: (server: { id: number; name: string }) => Promise<void>
  // the token of the poll agent; while one is set, the agent queries the servers and the poll only watches its reports
  readAgentToken?: () => Promise<string>
  // called once per offline period of the agent
  onAgentOffline?: () => Promise<void>
}

// Four missed rounds of the agent, so a single lost report or a slow round doesn't tell the orga it is gone.
export const AGENT_OFFLINE_AFTER_MS = 2 * 60_000

export type ServerWithInfo = Awaited<
  ReturnType<GameServersRepository['findAllWithInfo']>
>[number]

export interface ServerResult {
  server: ServerWithInfo
  info: GameServersInfoTable
}

export default class GamedigGameServerPoll {
  // the running poll, whoever started it, so the shutdown can wait for it
  private polling?: Promise<void>

  // The own poll and the agent's report both read the last status event of a server before they log one, so two that
  // store at once would both log the change. They store one after the other instead, and the shutdown waits for the
  // last one, a report included.
  private storing: Promise<void> = Promise.resolve()

  private isPollRequested = false

  // Raised whenever the admin saves another agent token, so a poll learns that the token may have changed while it
  // queried without reading it from the database once more every round.
  private agentTokenVersion = 0

  private intervalId: NodeJS.Timeout | null = null

  // The time of the agent's last report, kept in memory only, so a restart forgets it.
  private heartbeat: number | null = null

  // The first tick that saw the token while no report came yet, so an agent that never reports after a restart
  // still shows as offline instead of the info it stored before.
  private waitingSince: number | null = null

  private agentOffline = false

  constructor(
    private gameServersRepository: GameServersRepository,
    private options: GamedigGameServerPollOptions,
  ) {}

  public get isAgentOffline() {
    return this.agentOffline
  }

  // A failing log must not stop the info of the servers from being stored, so a failure is only logged.
  private async recordStatus(
    gameServer: { id: number; name: string },
    online: boolean,
  ) {
    const { statusEvents, onDown } = this.options
    if (!statusEvents) {
      return
    }
    try {
      // The stored state comes from the last event, so a restart neither logs an unchanged state again nor forgets
      // an outage whose push is still owed.
      const last = await statusEvents.findLast(gameServer.id)
      // no event yet reads as a change too, as undefined never equals a state
      if (last?.online !== online) {
        // only a server that was up can go down, one that never answered is not an outage worth a push
        await statusEvents.insert(
          gameServer.id,
          online,
          new Date(),
          !online && last?.online === true,
        )
        return
      }
      if (
        !online &&
        Date.now() - last.at.getTime() < DOWN_CONFIRMATION_MIN_AGE_MS
      ) {
        return
      }
      const isClaimed =
        !online &&
        last.notifyPending &&
        (await statusEvents.claimNotification(last.id))
      if (
        isClaimed &&
        Date.now() - last.at.getTime() <= DOWN_NOTIFICATION_MAX_AGE_MS
      ) {
        await onDown?.(gameServer)
      }
    } catch (error) {
      this.options.log.error(
        { err: error, serverId: gameServer.id },
        'Logging the status of the game server failed',
      )
    }
  }

  // A simulated server is fed by the simulation, so the poll never queries it.
  private async fetchServersToPoll() {
    const servers = await this.gameServersRepository.findAllWithInfo()
    return servers.filter((entry) => !entry.gameServers.isSimulated)
  }

  private async fetchGameServerData(
    gameServer: GameServersTable,
    previousInfo: GameServersInfoTable | null,
  ): Promise<GameServersInfoTable> {
    // a custom server is not queried, so it is stored as offline
    const result = await (gameServer.customServer
      ? offlineResult(gameServer.id)
      : queryGameServer(gameServer, (error) => {
          // a server that isn't started is no news every round, only one that stopped answering is
          const level = previousInfo?.online ? 'info' : 'debug'
          this.options.log[level](
            {
              err: error,
              serverId: gameServer.id,
              host: gameServer.ip,
              port: gameServer.port,
            },
            'The game server does not answer',
          )
        }))
    return {
      ...result,
      players: JSON.stringify(result.players),
      bots: JSON.stringify(result.bots),
    }
  }

  private readAgentToken() {
    return this.options.readAgentToken?.() ?? Promise.resolve('')
  }

  // Answers whether the info of a server changed, so the caller decides whether that is news.
  private async storeInfos(results: ServerResult[]) {
    const changed = await Promise.all(
      results.map(async ({ server: gameServer, info }) => {
        // one server whose info can't be stored must not cost the others their round, nor itself its status
        let isStored = true
        try {
          await this.gameServersRepository.updateGameServerInfos(
            gameServer.gameServers.id,
            info,
          )
        } catch (error) {
          isStored = false
          this.options.log.error(
            { err: error, serverId: gameServer.gameServers.id },
            'Storing the info of the game server failed',
          )
        }
        // a custom server is not queried, so it has no status
        if (!gameServer.gameServers.customServer) {
          await this.recordStatus(
            {
              id: gameServer.gameServers.id,
              name: `${gameServer.games.name} (${gameServer.gameServers.ip}:${gameServer.gameServers.port})`,
            },
            info.online,
          )
        }
        return isStored && !isSameInfo(info, gameServer.gameServerInfo)
      }),
    )
    return changed.includes(true)
  }

  // A failed store must not block the following ones, so the chain goes on after it while the caller gets the failure.
  private storeSerially(work: () => Promise<void>) {
    const run = this.storing.then(work)
    this.storing = run.catch(() => undefined)
    return run
  }

  // The own poll and the agent's report store their results the same way, so the status events, SERVER_DOWN and the
  // live update work alike for both. Only call it inside storeSerially.
  // The rows were read before the servers were queried or the report waited for its turn, so a store before this one
  // may have changed the info, and an admin may have deleted or moved the server. The rows are read again here, and
  // a result is dropped when its server is gone, became custom, was made simulated or real or points at another
  // address now.
  private async storeResults(results: ServerResult[], isNews: boolean) {
    const rows = await this.gameServersRepository.findAllWithInfo()
    const rowsById = new Map(rows.map((row) => [row.gameServers.id, row]))
    const current = results.flatMap(({ server, info }) => {
      const row = rowsById.get(server.gameServers.id)
      if (
        row?.gameServers.customServer !== server.gameServers.customServer ||
        row.gameServers.isSimulated !== server.gameServers.isSimulated ||
        !isSameAddress(row.gameServers, server.gameServers)
      ) {
        return []
      }
      return [{ server: row, info }]
    })
    const isChanged = await this.storeInfos(current)
    if (isChanged || isNews) {
      this.options.onPolled?.()
    }
  }

  // A report checked against the token before the admin cleared or replaced it must not be stored after the own poll
  // took over, so the token is compared again in its turn. Answers whether the report was stored.
  public async receiveReport(results: ServerResult[], token: string) {
    let isStored = false
    await this.storeSerially(async () => {
      const currentToken = await this.readAgentToken()
      if (currentToken === '' || currentToken !== token) {
        return
      }
      isStored = true
      const wasOffline = this.agentOffline
      this.heartbeat = Date.now()
      this.waitingSince = null
      this.agentOffline = false
      // the end of an offline period is news to the page, which drops its hint, even when no info changed
      await this.storeResults(results, wasOffline)
    })
    return isStored
  }

  // The downloads report of the agent is a sign of life too, for an agent that has only that role and sends no server
  // results. The token is compared again in its turn, like a report's. Answers whether the token still is the current one.
  public async touchAgent(token: string) {
    let isTouched = false
    await this.storeSerially(async () => {
      const currentToken = await this.readAgentToken()
      if (currentToken === '' || currentToken !== token) {
        return
      }
      isTouched = true
      const wasOffline = this.agentOffline
      this.heartbeat = Date.now()
      this.waitingSince = null
      this.agentOffline = false
      // the end of an offline period is news to the page, which drops its hint
      if (wasOffline) {
        this.options.onPolled?.()
      }
    })
    return isTouched
  }

  // Whether the agent reported lately, for the downloads page to know that a LAN copy can be fetched.
  public isAgentOnline() {
    return this.heartbeat !== null && !this.agentOffline
  }

  // The party simulation feeds its servers here, never the real ones: the rows are read again in the server's turn and
  // a result of a server that is not simulated is dropped, so the simulation can't write a real server's status. It
  // touches neither the agent's heartbeat nor the own poll.
  public async receiveSimulated(results: readonly ServerResult[]) {
    await this.storeSerially(async () => {
      const rows = await this.gameServersRepository.findAllWithInfo()
      const simulatedIds = new Set(
        rows
          .filter((row) => row.gameServers.isSimulated)
          .map((row) => row.gameServers.id),
      )
      const kept = results.filter(
        ({ server }) =>
          server.gameServers.isSimulated &&
          simulatedIds.has(server.gameServers.id),
      )
      await this.storeResults(kept, false)
    })
  }

  private async checkHeartbeat() {
    const now = Date.now()
    if (this.heartbeat === null && this.waitingSince === null) {
      this.waitingSince = now
    }
    const lastSign = this.heartbeat ?? this.waitingSince ?? now
    if (this.agentOffline || now - lastSign <= AGENT_OFFLINE_AFTER_MS) {
      return
    }
    this.agentOffline = true
    // Only an agent that reported is one the orga set up and lost, so only that one is worth a push; one that never
    // reported since the start is shown as offline on the page alone.
    if (this.heartbeat !== null) {
      // a failed push must not keep the page from showing the agent as offline
      try {
        await this.options.onAgentOffline?.()
      } catch (error) {
        this.options.log.error(
          { err: error },
          'Telling that the poll agent is offline failed',
        )
      }
    }
    this.options.onPolled?.()
  }

  private async pollServers() {
    const tokenVersion = this.agentTokenVersion
    const gameServers = await this.fetchServersToPoll()
    const results = await Promise.all(
      gameServers.map(async (server) => {
        const info = await this.fetchGameServerData(
          server.gameServers,
          server.gameServerInfo,
        )
        return { server, info }
      }),
    )
    await this.storeSerially(async () => {
      // A token saved while the servers were queried hands them to the agent, whose report may already be stored, so
      // these older results would overwrite it.
      if (tokenVersion !== this.agentTokenVersion) {
        const token = await this.readAgentToken()
        if (token) {
          return
        }
      }
      await this.storeResults(results, false)
    })
  }

  // The token is read on every tick, so setting or clearing it takes effect without a restart. A poll asked for while
  // one ran reads it again too, as the ask may come from a token saved meanwhile, which hands the servers to the agent.
  private async tick() {
    do {
      this.isPollRequested = false
      const token = await this.readAgentToken()
      if (token) {
        await this.checkHeartbeat()
        return
      }
      const wasOffline = this.agentOffline
      // a token set again later counts the time without a report from its first tick
      this.heartbeat = null
      this.waitingSince = null
      this.agentOffline = false
      if (wasOffline) {
        this.options.onPolled?.()
      }
      await this.pollServers()
      // pollNow sets it again while the poll runs, which TypeScript doesn't see across the awaits
      // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
    } while (this.isPollRequested)
  }

  // A poll that still runs skips this one, so only its starter gets its failure and logs it.
  public async handlePolling() {
    if (this.polling) {
      return
    }
    // a failed poll must not block all following ones
    this.polling = this.tick().finally(() => {
      this.polling = undefined
    })
    await this.polling
  }

  // Asked for by a server that was just created or edited. A running poll may have read the servers before the
  // change, so it polls once more when done; the asks in the meantime share that one poll, so clicks never stack.
  // While an agent token is set, the tick queries nothing, as the agent picks the change up in its next round; the
  // token is read inside the tick, so the shutdown waits for that read too.
  public async pollNow() {
    if (this.polling) {
      this.isPollRequested = true
      return
    }
    await this.handlePolling()
  }

  // Called by the settings once another token is saved, so a running poll does not store over the agent's reports and
  // a cleared token polls the servers right away instead of keeping them unknown until the next interval.
  public agentTokenChanged() {
    this.agentTokenVersion += 1
    return this.pollNow()
  }

  public async startPoll() {
    if (this.intervalId !== null) {
      return
    }
    this.intervalId = setInterval(() => {
      this.handlePolling().catch((error: unknown) => {
        this.options.log.error(
          { err: error },
          'Polling the game servers failed',
        )
      })
    }, GAME_SERVER_POLL_INTERVAL_MS)
  }

  // The interval goes first, so no tick starts a poll while the running one is awaited. That one may come from the
  // first poll or pollNow too, and its starter logs a failure, so it is only waited for here.
  public async stopPoll() {
    if (this.intervalId !== null) {
      clearInterval(this.intervalId)
      this.intervalId = null
    }
    await this.polling?.catch(() => undefined)
    await this.storing
  }
}
