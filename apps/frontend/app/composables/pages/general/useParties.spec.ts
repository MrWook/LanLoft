import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { PartyRecap } from '@repo/shared/src/api/general/parties/partyRecap.schema'
import useApiCall from '~/composables/utils/useApiCall'
import useParties from './useParties'

vi.mock('~/composables/utils/useApiCall')

const recap: PartyRecap = {
  version: 1,
  topGames: [],
  tournaments: [],
  polls: [],
  orders: { count: 0, topItems: [] },
  attendees: { registered: 0, checkedIn: null },
}

const entry = { id: 1, name: 'LanLoft 2025', start: '', end: '' }

const mockLoaded = () => {
  vi.mocked(useApiCall).mockImplementation(async (url: string) =>
    url === '/general/parties/live' ? { recap } : { parties: [entry] },
  )
}

describe('useParties', () => {
  beforeEach(() => {
    vi.mocked(useApiCall).mockReset()
  })

  it('should load the recap of the running party and the archived parties', async () => {
    vi.mocked(useApiCall).mockImplementation(async (url: string) =>
      url === '/general/parties/live' ? { recap } : { parties: [entry] },
    )
    const $parties = useParties()
    await $parties.load()

    expect(useApiCall).toHaveBeenCalledWith('/general/parties/live', {})
    expect(useApiCall).toHaveBeenCalledWith('/general/parties', {})
    expect($parties.live.value).toEqual(recap)
    expect($parties.parties.value).toEqual([entry])
  })

  it('should keep what is shown when a reload fails', async () => {
    vi.mocked(useApiCall).mockImplementation(async (url: string) =>
      url === '/general/parties/live' ? { recap } : { parties: [entry] },
    )
    const $parties = useParties()
    await $parties.load()
    vi.mocked(useApiCall).mockResolvedValue(null)
    await $parties.load()

    expect($parties.live.value).toEqual(recap)
    expect($parties.parties.value).toEqual([entry])
  })

  it('should drop the older answers that arrive after newer ones', async () => {
    const answers: ((value: unknown) => void)[] = []
    // the live recap and the list of the first load
    for (let index = 0; index < 2; index++) {
      vi.mocked(useApiCall).mockReturnValueOnce(
        new Promise((resolve) => {
          answers.push(resolve)
        }),
      )
    }
    const newerEntry = { ...entry, id: 2 }
    vi.mocked(useApiCall).mockImplementation(async (url: string) =>
      url === '/general/parties/live' ? { recap } : { parties: [newerEntry] },
    )
    const $parties = useParties()

    const first = $parties.load()
    await $parties.load()
    answers[0]({ recap: { ...recap, version: 0 } })
    answers[1]({ parties: [entry] })
    await first

    expect($parties.live.value).toEqual(recap)
    expect($parties.parties.value).toEqual([newerEntry])
  })

  it('should load one archived party', async () => {
    const party = { id: 3, name: 'X', start: '', end: '', createdAt: '', recap }
    vi.mocked(useApiCall).mockResolvedValue(party)
    const $parties = useParties()

    expect(await $parties.apiDetail(3)).toEqual({ status: 'found', party })
    expect(useApiCall).toHaveBeenCalledWith(
      '/general/parties/3',
      {},
      undefined,
      expect.any(Function),
    )
  })

  // The page shows that the party does not exist, any other failure still toasts.
  it('should leave out the toast of a party that does not exist', async () => {
    vi.mocked(useApiCall).mockResolvedValue(null)
    await useParties().apiDetail(3)
    const onError = vi.mocked(useApiCall).mock.lastCall![3]!

    expect(onError('notFound')).toBe(true)
    expect(onError('internalServerError')).toBe(false)
  })

  it('should tell a party that does not exist from a request that failed', async () => {
    vi.mocked(useApiCall).mockImplementation(
      async (_url, _options, _messagePath, onError) => {
        onError?.('notFound')
        return null
      },
    )
    expect(await useParties().apiDetail(3)).toEqual({ status: 'notFound' })

    vi.mocked(useApiCall).mockImplementation(
      async (_url, _options, _messagePath, onError) => {
        onError?.('internalServerError')
        return null
      },
    )
    expect(await useParties().apiDetail(3)).toEqual({ status: 'failed' })
  })

  it('should tell a first load of the list that failed from a reload that failed', async () => {
    vi.mocked(useApiCall).mockResolvedValue(null)
    const $parties = useParties()
    expect($parties.isListLoadFailed.value).toBe(false)
    await $parties.load()
    expect($parties.isListLoadFailed.value).toBe(true)

    mockLoaded()
    await $parties.load()
    expect($parties.isListLoadFailed.value).toBe(false)

    vi.mocked(useApiCall).mockResolvedValue(null)
    await $parties.load()
    expect($parties.isListLoadFailed.value).toBe(false)
  })

  it('should tell an empty list from one that has not arrived', async () => {
    vi.mocked(useApiCall).mockResolvedValue(null)
    const $parties = useParties()
    await $parties.load()
    expect($parties.isListLoaded.value).toBe(false)

    vi.mocked(useApiCall).mockImplementation(async (url: string) =>
      url === '/general/parties/live' ? { recap } : { parties: [] },
    )
    await $parties.load()

    expect($parties.isListLoaded.value).toBe(true)
  })
})
