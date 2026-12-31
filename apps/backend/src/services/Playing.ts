import EventEmitter from 'events'
import { PlayingTableNew } from '../db/schema/independent/playing'
import PlayingRepository from '../db/repository/Playing'

export enum PlayingServiceEvent {
  UPDATED = 'updated',
}

// A machine whose ETI client didn't report for this long was switched off, crashed or closed the client, so it is no
// longer listed as playing. A few report intervals, so a report that is late doesn't take it off the list
export const PLAYING_STALE_MS = 480 * 60_000

// the reports since then are listed
export const playingSeenSince = (now: Date) =>
  new Date(now.getTime() - PLAYING_STALE_MS)

class PlayingService {
  public event = new EventEmitter()

  constructor(
    private playingRepository: PlayingRepository,
    private now: () => Date = () => new Date(),
  ) {}

  public async add(data: Omit<PlayingTableNew, 'lastSeenAt'>) {
    const now = this.now()
    const [previous] = await this.playingRepository.findByHash(data.hash)
    await this.playingRepository.add({ ...data, lastSeenAt: now })

    // The ETI clients report again and again, mostly the same game. The list of the played games only changes
    // with another game or player name, or a machine that wasn't listed anymore; a changed ip isn't shown.
    if (
      previous?.etiGameId !== data.etiGameId ||
      previous.player !== data.player ||
      previous.lastSeenAt < playingSeenSince(now)
    ) {
      this.event.emit(PlayingServiceEvent.UPDATED)
    }
  }

  public async remove(etiGameId: string) {
    await this.playingRepository.remove(etiGameId)

    this.event.emit(PlayingServiceEvent.UPDATED)
  }

  // one machine, where remove takes every player of the game
  public async removeMachine(hash: string) {
    await this.playingRepository.removeByHash(hash)

    this.event.emit(PlayingServiceEvent.UPDATED)
  }

  // the machines that stopped reporting, the list is only published when there was one
  public async removeStale(): Promise<number> {
    const removed = await this.playingRepository.removeStale(
      playingSeenSince(this.now()),
    )
    if (removed > 0) {
      this.event.emit(PlayingServiceEvent.UPDATED)
    }
    return removed
  }

  onUpdate(callback: () => Promise<void>) {
    // eslint-disable-next-line @typescript-eslint/no-misused-promises
    this.event.on(PlayingServiceEvent.UPDATED, callback)
  }
}

export default PlayingService
