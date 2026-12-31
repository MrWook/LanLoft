import EventEmitter from 'events'
import EtiPlayersRepository from '../db/repository/EtiPlayers'
import EtiGameSessionsRepository from '../db/repository/EtiGameSessions'
import {
  EtiPlayerNew,
  EtiPlayerSource,
} from '../db/schema/independent/etiPlayers'

// ETI reports need no login and a machine is whatever hash the caller's fields give, so the eti players are bounded:
// far more machines than any LAN party brings, and a new machine past it is not stored. Reports of new machines at
// once can all pass the count, so there may be a few more; acceptable, since the cap only guards against spam.
export const MAX_PLAYING_MACHINES = 1000

export enum PlayingServiceEvent {
  UPDATED = 'updated',
}

export interface EtiReport {
  hash: string
  ip: string
  name: string
  // an empty id means the machine plays nothing
  etiGameId: string
  hardware: Pick<
    EtiPlayerNew,
    | 'hostname'
    | 'macAddress'
    | 'cpu'
    | 'mainboard'
    | 'osEdition'
    | 'systemProductName'
    | 'biosRelease'
  >
}

class PlayingService {
  public event = new EventEmitter()

  constructor(
    private playersRepository: EtiPlayersRepository,
    private sessionsRepository: EtiGameSessionsRepository,
    private now: () => Date = () => new Date(),
  ) {}

  // false when the machine is new and the eti players are full
  public async report(report: EtiReport): Promise<boolean> {
    const now = this.now()

    // One transaction per player that locks its row first, so two reports of one machine at once run one after the
    // other and the second one sees the session the first opened.
    const result = await this.playersRepository.transaction(async (tx) => {
      const players = new EtiPlayersRepository(tx)
      const sessions = new EtiGameSessionsRepository(tx)

      const previous = await players.lockBySourceKey(
        EtiPlayerSource.ETI,
        report.hash,
      )
      if (!previous) {
        const playerCount = await players.countBySource(EtiPlayerSource.ETI)
        if (playerCount >= MAX_PLAYING_MACHINES) {
          return { isStored: false, isChanged: false }
        }
      }

      const playerId = await players.upsert({
        ...report.hardware,
        source: EtiPlayerSource.ETI,
        sourceKey: report.hash,
        name: report.name,
        ip: report.ip,
        firstSeenAt: now,
        lastSeenAt: now,
      })

      const openSession = await sessions.findOpenByPlayer(playerId)
      // The page lists only the open sessions, so a repeated report of the same game, which ETI sends on every poll,
      // changes nothing but a renamed player.
      if (openSession?.etiGameId === report.etiGameId) {
        return {
          isStored: true,
          isChanged: previous !== undefined && previous.name !== report.name,
        }
      }

      if (openSession) {
        await sessions.endOpenByPlayer(playerId, now)
      }
      if (report.etiGameId !== '') {
        await sessions.open(playerId, report.etiGameId, now)
      }
      return {
        isStored: true,
        isChanged: openSession !== undefined || report.etiGameId !== '',
      }
    })

    if (result.isChanged) {
      this.event.emit(PlayingServiceEvent.UPDATED)
    }
    return result.isStored
  }

  // false when no machine played the game
  public async endGame(etiGameId: string): Promise<boolean> {
    const isEnded = await this.sessionsRepository.endOpenByGame(
      etiGameId,
      this.now(),
    )
    if (isEnded) {
      this.event.emit(PlayingServiceEvent.UPDATED)
    }
    return isEnded
  }

  // one machine, where endGame takes every player of the game; ETI reports only the start and the end of a game, so
  // a machine that crashed or was switched off during one stays listed until then
  public async endPlayer(playerId: number): Promise<boolean> {
    const isEnded = await this.sessionsRepository.endOpenByPlayer(
      playerId,
      this.now(),
    )
    if (isEnded) {
      this.event.emit(PlayingServiceEvent.UPDATED)
    }
    return isEnded
  }

  // Kept until the remove routes take endGame and endPlayer.
  public async remove(etiGameId: string): Promise<boolean> {
    return await this.endGame(etiGameId)
  }

  public async removeMachine(hash: string): Promise<boolean> {
    const player = await this.playersRepository.findBySourceKey(
      EtiPlayerSource.ETI,
      hash,
    )
    if (!player) {
      return false
    }
    return await this.endPlayer(player.id)
  }

  onUpdate(callback: () => void) {
    this.event.on(PlayingServiceEvent.UPDATED, callback)
  }
}

export default PlayingService
