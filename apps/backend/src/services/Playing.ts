import EventEmitter from 'events'
import { PlayingTableNew } from '@repo/shared/src/db/schema/independent/playing'
import PlayingRepository from '../db/repository/Playing'

export enum PlayingServiceEvent {
  UPDATED = 'updated',
}

class PlayingService {
  public event = new EventEmitter()

  constructor(private playingRepository: PlayingRepository) {}

  public async add(data: PlayingTableNew) {
    await this.playingRepository.add(data)

    this.event.emit(PlayingServiceEvent.UPDATED)
  }

  public async remove(gameDigId: string) {
    await this.playingRepository.remove(gameDigId)

    this.event.emit(PlayingServiceEvent.UPDATED)
  }

  onUpdate(callback: () => Promise<void>) {
    // eslint-disable-next-line @typescript-eslint/no-misused-promises
    this.event.on(PlayingServiceEvent.UPDATED, callback)
  }
}

export default PlayingService
