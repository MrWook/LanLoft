import type { FastifyBaseLogger } from 'fastify'
import { GameDig, QueryOptions } from 'gamedig'
import { GameServersTable } from '../db/schema/gameServers'
import { GameServersInfoTable } from '../db/schema/gameServersInfo'
import GameServersRepository from '../db/repository/GameServers'
import type GameServerStatusEventsRepository from '../db/repository/GameServerStatusEvents'

// A server that was just started shows up within this time. A query of an unreachable server gives up after
// GameDig's attempt timeout of 10 s, and a poll that still runs skips the next one
export const GAME_SERVER_POLL_INTERVAL_MS = 30_000

// the length of the columns gameServerInfo.name and map; a server's name can be longer (colour codes, a MOTD), and the
// column counts characters, so a pair of surrogates stays together
const INFO_TEXT_MAX_LENGTH = 191
const toColumnLength = (value: string) =>
  Array.from(value).slice(0, INFO_TEXT_MAX_LENGTH).join('')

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
}

export default class GamedigGameServerPoll {
  // the running poll, whoever started it, so the shutdown can wait for it
  private polling?: Promise<void>

  private isPollRequested = false

  private intervalId: NodeJS.Timeout | null = null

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

  private fetchServersToPoll() {
    return this.gameServersRepository.findAllWithInfo()
  }

  private async fetchGameServerData(
    gameServer: GameServersTable,
    previousInfo: GameServersInfoTable | null,
  ) {
    let info: GameServersInfoTable = {
      serverId: gameServer.id,
      online: false,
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
        // without a port GameDig queries the default port of the game
        port: gameServer.port ? parseInt(gameServer.port, 10) : undefined,
      }
      try {
        const result = await GameDig.query(queryOptions)
        // every answer means the server is up, a server without a name set answers with an empty one
        info = {
          serverId: gameServer.id,
          online: true,
          name: toColumnLength(result.name),
          map: toColumnLength(result.map),
          maxPlayers: result.maxplayers,
          players: JSON.stringify(result.players),
          bots: JSON.stringify(result.bots),
        }
      } catch (error) {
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
      }
    }

    return info
  }

  private async pollServers() {
    const gameServers = await this.fetchServersToPoll()
    const changed = await Promise.all(
      gameServers.map(async (gameServer) => {
        const info = await this.fetchGameServerData(
          gameServer.gameServers,
          gameServer.gameServerInfo,
        )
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
    if (changed.includes(true)) {
      this.options.onPolled?.()
    }
  }

  private async pollUntilDone() {
    do {
      this.isPollRequested = false
      await this.pollServers()
    } while (this.isPollRequested)
  }

  // A poll that still runs skips this one, so only its starter gets its failure and logs it.
  public async handlePolling() {
    if (this.polling) {
      return
    }
    // a failed poll must not block all following ones
    this.polling = this.pollUntilDone().finally(() => {
      this.polling = undefined
    })
    await this.polling
  }

  // Asked for by a server that was just created or edited. A running poll may have read the servers before the
  // change, so it polls once more when done; the asks in the meantime share that one poll, so clicks never stack.
  public async pollNow() {
    if (this.polling) {
      this.isPollRequested = true
      return
    }
    await this.handlePolling()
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
  }
}
