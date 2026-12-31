import { GameDig, QueryOptions } from 'gamedig'
import { GameServersTable } from '../db/schema/gameServers'
import { GameServersInfoTable } from '../db/schema/gameServersInfo'
import GameServersRepository from '../db/repository/GameServers'
import ensureError from './ensureError'

export default class GamedigGameServerPoll {
  private isPolling = false

  private intervalId: NodeJS.Timeout | null = null

  private intervalPromise?: Promise<void>

  constructor(
    private gameServersRepository: GameServersRepository,
    // called once the info of every server is stored
    private onPolled?: () => void,
  ) {}

  private fetchServersToPoll() {
    return this.gameServersRepository.findAllWithInfo()
  }

  private async fetchGameServerData(gameServer: GameServersTable) {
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
      } catch (unknownError) {
        const error = ensureError(unknownError)
        console.info(error)
      }
    }

    return info
  }

  public async handlePolling() {
    if (!this.isPolling) {
      this.isPolling = true
      try {
        const gameServers = await this.fetchServersToPoll()
        const promises = gameServers.map(async (gameServer) => {
          const info = await this.fetchGameServerData(gameServer.gameServers)
          await this.gameServersRepository.updateGameServerInfos(
            gameServer.gameServers.id,
            info,
          )
        })
        await Promise.all(promises)
        this.onPolled?.()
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
      this.intervalPromise = this.handlePolling().catch(
        (unknownError: unknown) => {
          console.error(ensureError(unknownError))
        },
      )
    }, 300000)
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
