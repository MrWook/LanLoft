import { beforeEach, describe, expect, it, vi } from 'vitest'
import useApiCall from '~/composables/utils/useApiCall'
import grantPermissions from '~~/tests/utils/grantPermissions'
import useHelpDeskReplies from './useHelpDeskReplies'

vi.mock('~/composables/utils/useApiCall')

describe('useHelpDeskReplies', () => {
  beforeEach(() => {
    vi.mocked(useApiCall).mockReset()
  })

  it('lists the saved answers of a language', async () => {
    await useHelpDeskReplies().apiList('en')

    expect(useApiCall).toHaveBeenCalledWith(
      '/admin/help-desk-replies?language=en',
      {},
    )
  })

  it('creates, updates and removes a saved answer', async () => {
    const $replies = useHelpDeskReplies()

    await $replies.apiCreate({ language: 'de', title: 'Kabel', text: 'Text' })
    await $replies.apiUpdate(4, { title: 'Kabel 2', text: 'Text 2' })
    await $replies.apiRemove(4)

    expect(vi.mocked(useApiCall).mock.calls).toEqual([
      [
        '/admin/help-desk-replies',
        {
          method: 'post',
          body: { language: 'de', title: 'Kabel', text: 'Text' },
        },
      ],
      [
        '/admin/help-desk-replies/4',
        { method: 'put', body: { title: 'Kabel 2', text: 'Text 2' } },
      ],
      ['/admin/help-desk-replies/4', { method: 'delete' }],
    ])
  })

  it('sends the order of a language', async () => {
    await useHelpDeskReplies().apiOrder('de', [2, 1])

    expect(useApiCall).toHaveBeenCalledWith('/admin/help-desk-replies/order', {
      method: 'put',
      body: { language: 'de', ids: [2, 1] },
    })
  })

  it('reads with helpDeskClaim and manages with helpDeskRepliesManage', () => {
    expect(useHelpDeskReplies().isAllowedToRead.value).toBe(false)
    expect(useHelpDeskReplies().isAllowedToManage.value).toBe(false)

    grantPermissions('helpDeskClaim')
    expect(useHelpDeskReplies().isAllowedToRead.value).toBe(true)
    expect(useHelpDeskReplies().isAllowedToManage.value).toBe(false)

    grantPermissions('helpDeskRepliesManage')
    expect(useHelpDeskReplies().isAllowedToManage.value).toBe(true)
  })
})
