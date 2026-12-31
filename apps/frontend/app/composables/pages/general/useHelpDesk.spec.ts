import { beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import {
  HelpDeskCategory,
  HelpDeskStatus,
  type HelpDeskTicketEntry,
} from '@repo/shared/src/api/general/helpDesk/helpDeskFields.schema'
import useApiCall from '~/composables/utils/useApiCall'
import grantPermissions from '~~/tests/utils/grantPermissions'
import useHelpDesk from './useHelpDesk'

vi.mock('~/composables/utils/useApiCall')

const ticket = (id: number): HelpDeskTicketEntry => ({
  id,
  category: HelpDeskCategory.NETWORK,
  text: 'No link',
  seat: 'A1',
  status: HelpDeskStatus.OPEN,
  createdAt: '2019-11-22T10:00:00.000Z',
  claimedAt: null,
  closedAt: null,
  answer: null,
  userId: 1,
  claimedName: null,
  asker: { id: 1, displayName: 'Gordon' },
  claimer: null,
  imageUrl: null,
  currentSeat: null,
})

// The first request answers only when the test says so, every later one at once.
const holdFirstAnswer = () => {
  let answer: (value: unknown) => void = vi.fn()
  vi.mocked(useApiCall).mockReturnValueOnce(
    new Promise((resolve) => {
      answer = resolve
    }),
  )
  return (value: unknown) => {
    answer(value)
  }
}

describe('useHelpDesk', () => {
  beforeEach(() => {
    vi.mocked(useApiCall).mockReset()
    grantPermissions('helpDeskCreate', 'helpDeskMine')
  })

  it('creates and reloads mine', async () => {
    vi.mocked(useApiCall).mockImplementation(async (_url, options) =>
      options.method === 'post' ? { id: 5 } : { tickets: [ticket(5)] },
    )
    const $helpDesk = useHelpDesk()

    expect(
      await $helpDesk.create({
        category: HelpDeskCategory.NETWORK,
        text: 'No link',
      }),
    ).toBe(true)
    await nextTick()

    const postCall = vi
      .mocked(useApiCall)
      .mock.calls.find(([, options]) => options.method === 'post')
    const body = postCall?.[1].body
    if (!(body instanceof FormData)) {
      throw new Error('The ticket did not go up as multipart.')
    }
    expect(body.get('category')).toBe(HelpDeskCategory.NETWORK)
    expect(body.get('text')).toBe('No link')
    expect(body.has('image')).toBe(false)
    expect($helpDesk.mine.value).toEqual([ticket(5)])
  })

  it('does not load mine without helpDeskMine', async () => {
    grantPermissions('helpDeskCreate')
    vi.mocked(useApiCall).mockResolvedValue({ tickets: [] })
    const $helpDesk = useHelpDesk()

    await $helpDesk.loadMine()

    expect(useApiCall).not.toHaveBeenCalled()
  })

  it('does not load the queue without helpDeskQueue', async () => {
    vi.mocked(useApiCall).mockResolvedValue({ tickets: [] })
    const $helpDesk = useHelpDesk()

    await $helpDesk.loadQueue()

    expect(useApiCall).not.toHaveBeenCalled()
  })

  it('loads the queue with helpDeskQueue', async () => {
    grantPermissions('helpDeskQueue')
    vi.mocked(useApiCall).mockResolvedValue({ tickets: [ticket(2)] })
    const $helpDesk = useHelpDesk()

    await $helpDesk.loadQueue()
    await nextTick()

    expect(useApiCall).toHaveBeenCalledWith('/general/help-desk', {})
    expect($helpDesk.queue.value).toEqual([ticket(2)])
  })

  it('keeps the shown list when a reload fails', async () => {
    vi.mocked(useApiCall).mockResolvedValueOnce({ tickets: [ticket(1)] })
    const $helpDesk = useHelpDesk()
    await $helpDesk.loadMine()
    await nextTick()

    vi.mocked(useApiCall).mockResolvedValueOnce(null)
    await $helpDesk.loadMine()
    await nextTick()

    expect($helpDesk.mine.value).toEqual([ticket(1)])
  })

  it('drops an older answer that arrives after a newer one', async () => {
    const answerFirst = holdFirstAnswer()
    vi.mocked(useApiCall).mockResolvedValue({ tickets: [ticket(2)] })
    const $helpDesk = useHelpDesk()

    const first = $helpDesk.loadMine()
    await $helpDesk.loadMine()
    answerFirst({ tickets: [ticket(1)] })
    await first
    await nextTick()

    expect($helpDesk.mine.value).toEqual([ticket(2)])
  })

  it('does not reload when a claim fails', async () => {
    grantPermissions('helpDeskQueue', 'helpDeskClaim')
    vi.mocked(useApiCall).mockResolvedValue(null)
    const $helpDesk = useHelpDesk()

    expect(await $helpDesk.claim(3)).toBe(false)

    expect(useApiCall).toHaveBeenCalledTimes(1)
  })

  it('hands a ticket back, reloads and shows the release toast', async () => {
    grantPermissions('helpDeskQueue', 'helpDeskClaim')
    vi.mocked(useApiCall).mockImplementation(async (_url, options) =>
      options.method === 'post' ? { ok: true } : { tickets: [ticket(3)] },
    )
    const $helpDesk = useHelpDesk()

    expect(await $helpDesk.release(3)).toBe(true)
    await nextTick()

    expect(useApiCall).toHaveBeenCalledWith(
      '/general/help-desk/3/release',
      { method: 'post' },
      'pages.helpDesk.messages.release',
    )
    expect($helpDesk.queue.value).toEqual([ticket(3)])
  })

  it('does not reload when a release fails', async () => {
    grantPermissions('helpDeskQueue', 'helpDeskClaim')
    vi.mocked(useApiCall).mockResolvedValue(null)
    const $helpDesk = useHelpDesk()

    expect(await $helpDesk.release(3)).toBe(false)

    expect(useApiCall).toHaveBeenCalledTimes(1)
  })

  describe('closing', () => {
    beforeEach(() => {
      vi.mocked(useApiCall).mockImplementation(async (_url, options) =>
        options.method === 'post' ? { ok: true } : { tickets: [] },
      )
    })

    it('closes with the answer', async () => {
      const $helpDesk = useHelpDesk()

      expect(await $helpDesk.close(3, 'Check the cable.')).toBe(true)

      expect(vi.mocked(useApiCall).mock.calls[0]).toEqual([
        '/general/help-desk/3/close',
        { method: 'post', body: { answer: 'Check the cable.' } },
        'pages.helpDesk.messages.close',
      ])
    })

    it('closes without a body when there is no answer', async () => {
      const $helpDesk = useHelpDesk()

      await $helpDesk.close(3)

      expect(vi.mocked(useApiCall).mock.calls[0][1]).toEqual({
        method: 'post',
      })
    })
  })

  describe('closing into the FAQ', () => {
    const question = 'No link?'
    const answer = 'Check the cable.'

    it('appends the question in the language of the party, then closes', async () => {
      vi.mocked(useApiCall).mockImplementation(async (_url, options) =>
        options.method === 'post' ? { ok: true } : { tickets: [] },
      )
      const $helpDesk = useHelpDesk()

      expect(await $helpDesk.closeToFaq(3, question, answer)).toBe('closed')

      const { calls } = vi.mocked(useApiCall).mock
      expect(calls[0]).toEqual([
        '/markup/faq/questions',
        { method: 'post', body: { language: 'de', question, answer } },
        'pages.helpDesk.messages.closeToFaq',
      ])
      expect(calls[1][0]).toBe('/general/help-desk/3/close')
    })

    it('closes to the FAQ with the answer', async () => {
      vi.mocked(useApiCall).mockImplementation(async (_url, options) =>
        options.method === 'post' ? { ok: true } : { tickets: [] },
      )
      const $helpDesk = useHelpDesk()

      await $helpDesk.closeToFaq(3, question, answer)

      expect(vi.mocked(useApiCall).mock.calls[1][1]).toEqual({
        method: 'post',
        body: { answer },
      })
    })

    it('does not close and returns notAdded when the append fails', async () => {
      vi.mocked(useApiCall).mockResolvedValue(null)
      const $helpDesk = useHelpDesk()

      expect(await $helpDesk.closeToFaq(3, question, answer)).toBe('notAdded')

      expect(useApiCall).toHaveBeenCalledTimes(1)
    })

    it('returns addedNotClosed when only the close fails, the question stays', async () => {
      vi.mocked(useApiCall).mockResolvedValueOnce({ ok: true })
      vi.mocked(useApiCall).mockResolvedValueOnce(null)
      const $helpDesk = useHelpDesk()

      expect(await $helpDesk.closeToFaq(3, question, answer)).toBe(
        'addedNotClosed',
      )

      expect(useApiCall).toHaveBeenCalledTimes(2)
    })

    it('knows whether the user may add to the FAQ', () => {
      expect(useHelpDesk().isAllowedToAddFaq.value).toBe(false)
      grantPermissions('faqQuestionAdd')
      expect(useHelpDesk().isAllowedToAddFaq.value).toBe(true)
    })
  })
})
