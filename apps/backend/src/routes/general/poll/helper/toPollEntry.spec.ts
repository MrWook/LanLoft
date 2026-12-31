import { describe, expect, it } from 'vitest'
import type { PollWithResults } from '../../../../db/repository/Poll'
import toPollEntry from './toPollEntry'

const poll: PollWithResults = {
  id: 3,
  title: 'Next game',
  description: 'Pick one',
  expires: new Date('2019-11-22T14:00:00.000Z'),
  createdAt: new Date('2019-11-22T12:00:00.000Z'),
  multiSelect: false,
  items: [
    { id: 7, name: 'Quake', votes: 2 },
    { id: 8, name: 'Unreal', votes: 0 },
  ],
  voters: 2,
  ownVotes: [],
}

const beforeEnd = new Date('2019-11-22T13:00:00.000Z')

describe('toPollEntry', () => {
  it('should hide the results of an open poll from a user who did not vote', () => {
    expect(toPollEntry(poll, beforeEnd)).toEqual({
      id: 3,
      title: 'Next game',
      description: 'Pick one',
      expires: '2019-11-22T14:00:00.000Z',
      createdAt: '2019-11-22T12:00:00.000Z',
      multiSelect: false,
      items: [
        { id: 7, name: 'Quake', votes: null },
        { id: 8, name: 'Unreal', votes: null },
      ],
      voters: 2,
      ownVotes: [],
    })
  })

  it('should show the results of an open poll to a user who voted', () => {
    const entry = toPollEntry({ ...poll, ownVotes: [7] }, beforeEnd)

    expect(entry.items).toEqual([
      { id: 7, name: 'Quake', votes: 2 },
      { id: 8, name: 'Unreal', votes: 0 },
    ])
    expect(entry.ownVotes).toEqual([7])
  })

  it('should show the results to everyone from the moment the poll expires', () => {
    const entry = toPollEntry(poll, new Date('2019-11-22T14:00:00.000Z'))

    expect(entry.items.map((item) => item.votes)).toEqual([2, 0])
  })
})
