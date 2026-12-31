import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AttendeeEntry } from '@repo/shared/src/api/general/attendees/listAttendees.schema'
import useApiCall from '~/composables/utils/useApiCall'
import grantPermissions from '~~/tests/utils/grantPermissions'
import useAttendees from './useAttendees'

vi.mock('~/composables/utils/useApiCall')

const attendee = (overrides: Partial<AttendeeEntry>): AttendeeEntry => ({
  id: 1,
  displayName: 'gordon',
  username: 'gordon',
  clanTag: null,
  steam: null,
  discord: null,
  battleNet: null,
  epic: null,
  seat: null,
  playing: [],
  tournaments: [],
  ...overrides,
})

const gordon = attendee({
  id: 1,
  displayName: 'Gordon',
  username: 'gfreeman',
  clanTag: 'HL',
  discord: 'Gordon#1234',
  seat: { id: 7, label: 'B12' },
})
const alyx = attendee({
  id: 2,
  displayName: 'alyx',
  username: 'alyx',
  steam: 'vance_alyx',
  playing: ['Counter-Strike 2'],
})

describe('useAttendees', () => {
  beforeEach(() => {
    vi.mocked(useApiCall).mockReset()
    vi.mocked(useApiCall).mockResolvedValue({ attendees: [gordon, alyx] })
  })

  it('should load the attendees', async () => {
    const $attendees = useAttendees()
    await $attendees.load()

    expect(useApiCall).toHaveBeenCalledWith('/general/attendees', {})
    expect($attendees.attendees.value).toEqual([gordon, alyx])
    expect($attendees.isLoaded.value).toBe(true)
    expect($attendees.filtered.value).toEqual([gordon, alyx])
  })

  it('should tell a first load that failed from a reload that failed', async () => {
    vi.mocked(useApiCall).mockResolvedValue(null)
    const $attendees = useAttendees()
    expect($attendees.isLoadFailed.value).toBe(false)

    await $attendees.load()
    expect($attendees.isLoadFailed.value).toBe(true)
    expect($attendees.isLoaded.value).toBe(false)

    vi.mocked(useApiCall).mockResolvedValue({ attendees: [gordon] })
    await $attendees.load()
    expect($attendees.isLoadFailed.value).toBe(false)

    vi.mocked(useApiCall).mockResolvedValue(null)
    await $attendees.load()
    expect($attendees.isLoadFailed.value).toBe(false)
  })

  it('should drop an older answer that arrives after a newer one', async () => {
    let answerFirst: (value: unknown) => void = vi.fn()
    vi.mocked(useApiCall).mockReturnValueOnce(
      new Promise((resolve) => {
        answerFirst = resolve
      }),
    )
    vi.mocked(useApiCall).mockResolvedValue({ attendees: [alyx] })
    const $attendees = useAttendees()

    const first = $attendees.load()
    await $attendees.load()
    answerFirst({ attendees: [gordon, alyx] })
    await first

    expect($attendees.attendees.value).toEqual([alyx])
  })

  it('should not claim to be loaded when the first load fails', async () => {
    vi.mocked(useApiCall).mockResolvedValue(null)
    const $attendees = useAttendees()
    await $attendees.load()

    expect($attendees.isLoaded.value).toBe(false)
  })

  it('should keep the list when a reload fails', async () => {
    const $attendees = useAttendees()
    await $attendees.load()
    vi.mocked(useApiCall).mockResolvedValue(null)
    await $attendees.load()

    expect($attendees.attendees.value).toEqual([gordon, alyx])
  })

  it.each([
    ['the display name', 'GORD', gordon],
    ['the username', 'gfree', gordon],
    ['the clan tag', 'hl', gordon],
    ['the Discord handle', 'gordon#12', gordon],
    ['the Steam handle', 'vance', alyx],
    ['the seat', 'b12', gordon],
    ['a game played right now', 'counter', alyx],
  ])('should find by %s', async (_, term, expected) => {
    const $attendees = useAttendees()
    await $attendees.load()

    $attendees.search.value = term

    expect($attendees.filtered.value).toEqual([expected])
  })

  it('should find nobody for an unknown term', async () => {
    const $attendees = useAttendees()
    await $attendees.load()

    $attendees.search.value = 'nobody'

    expect($attendees.filtered.value).toEqual([])
  })

  it('should list everyone when the search is cleared to null', async () => {
    const $attendees = useAttendees()
    await $attendees.load()
    $attendees.search.value = 'nobody'

    $attendees.search.value = null

    expect($attendees.filtered.value).toEqual($attendees.attendees.value)
    expect($attendees.filtered.value).not.toEqual([])
  })

  it('should tell whether the user may list the attendees', () => {
    expect(useAttendees().isAllowedToList.value).toBe(false)

    grantPermissions('attendeesList')

    expect(useAttendees().isAllowedToList.value).toBe(true)
  })
})
