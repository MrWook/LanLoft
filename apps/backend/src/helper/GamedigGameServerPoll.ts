import type { FastifyBaseLogger } from 'fastify'
import { GameDig, QueryOptions } from 'gamedig'
import { GameServersTable } from '../db/schema/gameServers'
import { GameServersInfoTable } from '../db/schema/gameServersInfo'
import GameServersRepository from '../db/repository/GameServers'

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

export default class GamedigGameServerPoll {
  private isPolling = false

  private intervalId: NodeJS.Timeout | null = null

  private intervalPromise?: Promise<void>

  constructor(
    private gameServersRepository: GameServersRepository,
    private options: {
      log: Pick<FastifyBaseLogger, 'info' | 'debug' | 'error'>
      // called once the info of every server is stored, when the info of one of them changed
      onPolled?: () => void
    },
  ) {}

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
