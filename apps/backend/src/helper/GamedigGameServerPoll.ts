import type { FastifyBaseLogger } from 'fastify'
import { GameDig, QueryOptions } from 'gamedig'
import { GameServersTable } from '../db/schema/gameServers'
import { GameServersInfoTable } from '../db/schema/gameServersInfo'
import GameServersRepository from '../db/repository/GameServers'
import type GameServerStatusEventsRepository from '../db/repository/GameServerStatusEvents'

// A server that was just started shows up within this time. A query of an unreachable server gives up after
// GameDig's attempt timeout of 10 s, and a poll that still runs skips the next one
export const GAME_SERVER_POLL_INTERVAL_MS = 30_000

const isSameInfo = (
  info: GameServersInfoTable,
  previous: GameServersInfoTable | null,
) =>
  previous !== null &&
  info.name === previous.name &&
  info.map === previous.map &&
  info.maxPlayers === previous.maxPlayers &&
  info.players === previous.players &&
  info.bots === previous.bots

// A single lost reply must not wake the orga, so an outage is told only after this many down polls in a row
const DOWN_POLLS_TO_NOTIFY = 2

export interface GamedigGameServerPollOptions {
  log: Pick<FastifyBaseLogger, 'info' | 'debug' | 'error'>
  // called once the info of every server is stored, when the info of one of them changed
  onPolled?: () => void
  // the log of the status changes; without it the poll keeps no history
  statusEvents?: Pick<GameServerStatusEventsRepository, 'findLast' | 'insert'>
  // called once per outage, when the server did not answer two polls in a row
  onDown?: (server: { id: number; name: string }) => Promise<void>
}

export default class GamedigGameServerPoll {
  private isPolling = false

  // The stored state comes from the last event, so a restart does not log an unchanged state again. These two are
  // memory only and serve the notification: the down polls in a row, and the outages this process logged that still
  // wait to be told. An outage that began before a restart is therefore never told a second time.
  private downStreak = new Map<number, number>()

  private pendingNotification = new Set<number>()

  private intervalId: NodeJS.Timeout | null = null

  private intervalPromise?: Promise<void>

  constructor(
    private gameServersRepository: GameServersRepository,
    private options: GamedigGameServerPollOptions,
  ) {}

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
      const last = await statusEvents.findLast(gameServer.id)
      // no event yet reads as a change too, as undefined never equals a state
      if (last?.online !== online) {
        await statusEvents.insert(gameServer.id, online, new Date())
        // only a server that was up can go down, one that never answered is not an outage worth a push
        if (!online && last?.online === true) {
          this.pendingNotification.add(gameServer.id)
        }
      }

      if (online) {
        this.downStreak.delete(gameServer.id)
        this.pendingNotification.delete(gameServer.id)
        return
      }
      const streak = (this.downStreak.get(gameServer.id) ?? 0) + 1
      this.downStreak.set(gameServer.id, streak)
      if (
        streak >= DOWN_POLLS_TO_NOTIFY &&
        this.pendingNotification.delete(gameServer.id)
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

  private fetchServersToPoll() {
    return this.gameServersRepository.findAllWithInfo()
  }

  private async fetchGameServerData(
    gameServer: GameServersTable,
    previousInfo: GameServersInfoTable | null,
  ) {
    let info: GameServersInfoTable = {
      serverId: gameServer.id,
      name: '',
      map: '',
      maxPlayers: 0,
      players: '[]',
      bots: '[]',
    }
    if (!gameServer.customServer) {
      const queryOptions: QueryOptions = {
        type: gameServer.gamedigId,
        host: gameServer.ip,
        port: parseInt(gameServer.port, 10),
      }
      try {
        const result = await GameDig.query(queryOptions)
        if (result.name) {
          info = {
            serverId: gameServer.id,
            name: result.name,
            map: result.map,
            maxPlayers: result.maxplayers,
            players: JSON.stringify(result.players),
            bots: JSON.stringify(result.bots),
          }
        }
      } catch (error) {
        // a server that isn't started is no news every round, only one that stopped answering is
        const level = previousInfo?.name ? 'info' : 'debug'
        this.options.log[level](
          {
            err: error,
            serverId: gameServer.id,
            host: gameServer.ip,
            port: gameServer.port,
          },
          'The game server does not answer',
        )
      }
    }

    return info
  }

  public async handlePolling() {
    if (!this.isPolling) {
      this.isPolling = true
      try {
        const gameServers = await this.fetchServersToPoll()
        const changed = await Promise.all(
          gameServers.map(async (gameServer) => {
            const info = await this.fetchGameServerData(
              gameServer.gameServers,
              gameServer.gameServerInfo,
            )
            await this.gameServersRepository.updateGameServerInfos(
              gameServer.gameServers.id,
              info,
            )
            // a custom server is not queried, so it has no status
            if (!gameServer.gameServers.customServer) {
              await this.recordStatus(
                {
                  id: gameServer.gameServers.id,
                  name: `${gameServer.games.name} (${gameServer.gameServers.ip}:${gameServer.gameServers.port})`,
                },
                Boolean(info.name),
              )
            }
            return !isSameInfo(info, gameServer.gameServerInfo)
          }),
        )
        if (changed.includes(true)) {
          this.options.onPolled?.()
        }
      } finally {
        // a failed poll must not block all following ones
        this.isPolling = false
      }
    }
  }

  public async startPoll() {
    if (this.intervalId !== null) {
      return
    }
    this.intervalId = setInterval(() => {
      this.intervalPromise = this.handlePolling().catch((error: unknown) => {
        this.options.log.error(
          { err: error },
          'Polling the game servers failed',
        )
      })
    }, GAME_SERVER_POLL_INTERVAL_MS)
  }

  public async stopPoll() {
    if (this.intervalId) {
      if (this.intervalPromise) {
        await this.intervalPromise
      }
      clearInterval(this.intervalId)
      this.intervalId = null
    }
  }
}
