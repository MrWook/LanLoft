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

    // The list of the played games only changes with another game or player name; a repeated report of the same
    // game, or a changed ip, isn't shown.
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

  // one machine, where remove takes every player of the game; ETI reports only the start and the end of a game, so
  // a machine that crashed or was switched off during one stays listed until then
  public async removeMachine(hash: string) {
    await this.playingRepository.removeByHash(hash)

    this.event.emit(PlayingServiceEvent.UPDATED)
  }

  onUpdate(callback: () => Promise<void>) {
    // eslint-disable-next-line @typescript-eslint/no-misused-promises
    this.event.on(PlayingServiceEvent.UPDATED, callback)
  }
}

export default PlayingService
