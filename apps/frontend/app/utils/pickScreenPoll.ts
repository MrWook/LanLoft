import type { PollEntry } from '@repo/shared/src/api/general/poll/listPolls.schema'

// how long the result of a closed poll stays on the big screen
export const RECENT_POLL_MS = 60 * 60 * 1000

// The open poll that closes first, else the poll that closed last, if that was within the last hour. It takes the time
// as a parameter so the screen's clock turns a shown result empty at the hour without a reload.
const pickScreenPoll = (
  polls: PollEntry[],
  now: Date,
): { poll: PollEntry; isClosed: boolean } | null => {
  const nowMs = now.getTime()
  const expiresOf = (poll: PollEntry) => new Date(poll.expires).getTime()

  const open = polls
    .filter((poll) => expiresOf(poll) > nowMs)
    .sort((pollA, pollB) => expiresOf(pollA) - expiresOf(pollB))
    .at(0)
  if (open) {
    return { poll: open, isClosed: false }
  }

  const closed = polls
    .filter((poll) => nowMs - expiresOf(poll) <= RECENT_POLL_MS)
    .sort((pollA, pollB) => expiresOf(pollB) - expiresOf(pollA))
    .at(0)
  return closed ? { poll: closed, isClosed: true } : null
}

export default pickScreenPoll
