import type {
  TournamentDetails,
  TournamentDetailsMatch,
} from './tournamentDetails.schema'
import { TournamentMatchStatus } from './tournamentTypes'

// The match the stream overlay shows: the marked one, else the one being played (the ready or reported match of the
// highest round, the lowest position first), else the last one that finished
export const pickStreamMatch = (
  details: Pick<TournamentDetails, 'matches' | 'streamMatchId'>,
): TournamentDetailsMatch | null => {
  const { matches, streamMatchId } = details

  const marked = matches.find((match) => match.id === streamMatchId)
  if (marked) {
    return marked
  }

  const running = matches
    .filter(
      (match) =>
        match.status === TournamentMatchStatus.READY ||
        match.status === TournamentMatchStatus.REPORTED,
    )
    .sort((a, b) => b.round - a.round || a.position - b.position)
    .at(0)
  if (running) {
    return running
  }

  const lastDone = matches
    .filter((match) => match.status === TournamentMatchStatus.DONE)
    .sort(
      (a, b) =>
        (b.finishedAt ?? '').localeCompare(a.finishedAt ?? '') ||
        b.round - a.round ||
        b.position - a.position,
    )
    .at(0)
  return lastDone ?? null
}
