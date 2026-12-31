import EventEmitter from 'events'
import { PlayingTableNew } from '../db/schema/independent/playing'
import PlayingRepository from '../db/repository/Playing'

// ETI reports need no login and a machine is whatever hash the caller's fields give, so the list is bounded: far more
// machines than any LAN party brings, and a new machine past it is not stored. Reports of new machines at once can all
// pass the count, so the list may hold a few more; acceptable, since the cap only guards against spam.
export const MAX_PLAYING_MACHINES = 1000

export enum PlayingServiceEvent {
  UPDATED = 'updated',
}

class PlayingService {
  public event = new EventEmitter()

  constructor(private playingRepository: PlayingRepository) {}

  // false when the machine is new and the list is full
  public async add(data: PlayingTableNew): Promise<boolean> {
    const [previous] = await this.playingRepository.findByHash(data.hash)
    if (!previous) {
      const machineCount = await this.playingRepository.count()
      if (machineCount >= MAX_PLAYING_MACHINES) {
        return false
      }
    }
    await this.playingRepository.add(data)

    // The list of the played games only changes with another game or player name; a repeated report of the same
    // game, or a changed ip, isn't shown.
    if (
      previous?.etiGameId !== data.etiGameId ||
      previous.player !== data.player
    ) {
      this.event.emit(PlayingServiceEvent.UPDATED)
    }
    return true
  }

  // false when no machine played the game
  public async remove(etiGameId: string): Promise<boolean> {
    const isRemoved = await this.playingRepository.remove(etiGameId)
    if (isRemoved) {
      this.event.emit(PlayingServiceEvent.UPDATED)
    }
    return isRemoved
  }

  // one machine, where remove takes every player of the game; ETI reports only the start and the end of a game, so
  // a machine that crashed or was switched off during one stays listed until then
  public async removeMachine(hash: string): Promise<boolean> {
    const isRemoved = await this.playingRepository.removeByHash(hash)
    if (isRemoved) {
      this.event.emit(PlayingServiceEvent.UPDATED)
    }
    return isRemoved
  }

  onUpdate(callback: () => void) {
    this.event.on(PlayingServiceEvent.UPDATED, callback)
  }
}

export default PlayingService
