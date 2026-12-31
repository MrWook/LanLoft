import { describe, expect, it } from 'vitest'
import type { PollEntry } from '@repo/shared/src/api/general/poll/listPolls.schema'
import pickScreenPoll from './pickScreenPoll'

const now = new Date('2019-11-22T13:00:00.000Z')

const poll = (id: number, expires: string): PollEntry => ({
  id,
  title: `Poll ${id}`,
  description: '',
  expires,
  createdAt: '2019-11-22T09:00:00.000Z',
  multiSelect: false,
  items: [],
  voters: 0,
  ownVotes: [],
})

const minutesAgo = (minutes: number) =>
  new Date(now.getTime() - minutes * 60_000).toISOString()
const minutesAhead = (minutes: number) =>
  new Date(now.getTime() + minutes * 60_000).toISOString()

describe('pickScreenPoll', () => {
  it('should pick the open poll that closes first', () => {
    const picked = pickScreenPoll(
      [poll(1, minutesAhead(90)), poll(2, minutesAhead(10))],
      now,
    )

    expect(picked).toEqual({
      poll: expect.objectContaining({ id: 2 }) as unknown,
      isClosed: false,
    })
  })

  it('should prefer an open poll to a recently closed one', () => {
    const picked = pickScreenPoll(
      [poll(1, minutesAgo(5)), poll(2, minutesAhead(600))],
      now,
    )

    expect(picked).toEqual({
      poll: expect.objectContaining({ id: 2 }) as unknown,
      isClosed: false,
    })
  })

  it('should pick the poll closed last when it closed within the hour', () => {
    const picked = pickScreenPoll(
      [poll(1, minutesAgo(59)), poll(2, minutesAgo(30))],
      now,
    )

    expect(picked).toEqual({
      poll: expect.objectContaining({ id: 2 }) as unknown,
      isClosed: true,
    })
  })

  it('should still show a poll that closed 59 minutes ago', () => {
    const picked = pickScreenPoll([poll(1, minutesAgo(59))], now)

    expect(picked).toEqual({
      poll: expect.objectContaining({ id: 1 }) as unknown,
      isClosed: true,
    })
  })

  it('should pick nothing once the poll closed 61 minutes ago', () => {
    expect(pickScreenPoll([poll(1, minutesAgo(61))], now)).toBeNull()
  })

  it('should pick nothing without polls', () => {
    expect(pickScreenPoll([], now)).toBeNull()
  })

  it('should count a poll that closes right now as closed', () => {
    const picked = pickScreenPoll([poll(1, now.toISOString())], now)

    expect(picked).toEqual({
      poll: expect.objectContaining({ id: 1 }) as unknown,
      isClosed: true,
    })
  })
})
