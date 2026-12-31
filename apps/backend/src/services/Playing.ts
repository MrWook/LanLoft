import EventEmitter from 'events'
import { PlayingTableNew } from '../db/schema/independent/playing'
import PlayingRepository from '../db/repository/Playing'

export enum PlayingServiceEvent {
  UPDATED = 'updated',
}

class PlayingService {
  public event = new EventEmitter()

  constructor(private playingRepository: PlayingRepository) {}

  public async add(data: PlayingTableNew) {
    const [previous] = await this.playingRepository.findByHash(data.hash)
    await this.playingRepository.add(data)

    // The ETI clients report again and again, mostly the same game. The list of the played games only changes
    // with another game or player name, a changed ip isn't shown.
    if (
      previous?.etiGameId !== data.etiGameId ||
      previous.player !== data.player
    ) {
      this.event.emit(PlayingServiceEvent.UPDATED)
    }
  }

  public async remove(etiGameId: string) {
    await this.playingRepository.remove(etiGameId)

    this.event.emit(PlayingServiceEvent.UPDATED)
  }

  onUpdate(callback: () => Promise<void>) {
    // eslint-disable-next-line @typescript-eslint/no-misused-promises
    this.event.on(PlayingServiceEvent.UPDATED, callback)
  }
}

export default PlayingService
