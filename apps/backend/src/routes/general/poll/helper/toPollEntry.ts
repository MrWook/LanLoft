import type { PollEntry } from '@repo/shared/src/api/general/poll/listPolls.schema'
import type { PollWithResults } from '../../../../db/repository/Poll'

// The results of an open poll show only to the users who voted on it, so the others vote without knowing them
const toPollEntry = (poll: PollWithResults, now: Date): PollEntry => {
  const showResults = poll.expires <= now || poll.ownVotes.length > 0

  return {
    id: poll.id,
    title: poll.title,
    description: poll.description,
    expires: poll.expires.toISOString(),
    createdAt: poll.createdAt.toISOString(),
    multiSelect: poll.multiSelect,
    items: poll.items.map((item) => ({
      id: item.id,
      name: item.name,
      votes: showResults ? item.votes : null,
    })),
    voters: poll.voters,
    ownVotes: poll.ownVotes,
  }
}

export default toPollEntry
