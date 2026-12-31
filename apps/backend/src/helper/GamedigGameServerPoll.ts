import { GameDig, QueryOptions } from 'gamedig'
import { GameServersTable } from '@repo/shared/src/db/schema/gameServers'
import { GameServersInfoTable } from '@repo/shared/src/db/schema/gameServersInfo'
import GameServersRepository from '../db/repository/GameServers'
import ensureError from './ensureError'

export default class GamedigGameServerPoll {
  private isPolling = false

  private intervalId: NodeJS.Timeout | null = null

  private intervalPromise?: Promise<void>

  constructor(private gameServersRepository: GameServersRepository) {}

  private fetchServersToPoll() {
    return this.gameServersRepository.findAllWithInfo()
  }

  // eslint-disable-next-line class-methods-use-this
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
        console.info('test', error)
      }
    }

    return info
  }

  public async handlePolling() {
    if (!this.isPolling) {
      this.isPolling = true
      const gameServers = await this.fetchServersToPoll()
      const promises = gameServers.map(async (gameServer) => {
        const info = await this.fetchGameServerData(gameServer.gameServers)
        await this.gameServersRepository.updateGameServerInfos(
          gameServer.gameServers.id,
          info,
        )
      })
      await Promise.all(promises)
      this.isPolling = false
    }
  }

  public async startPoll() {
    if (this.intervalId !== null) {
      return
    }
    setInterval(() => {
      this.intervalPromise = this.handlePolling()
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
