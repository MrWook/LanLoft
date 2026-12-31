import { describe, expect, it, vi } from 'vitest'
import useApiCall from '~/composables/utils/useApiCall'
import grantPermissions from '~~/tests/utils/grantPermissions'
import usePolls from './usePolls'

vi.mock('~/composables/utils/useApiCall')

type Polls = ReturnType<typeof usePolls>

const createBody = {
  title: 'Next game?',
  description: '',
  expires: '2019-11-22T15:00:00.000Z',
  multiSelect: false,
  items: ['CS2', 'Quake'],
}

const editBody = {
  ...createBody,
  items: [{ id: 1, name: 'CS2' }, { name: 'Unreal Tournament' }],
}

describe('usePolls', () => {
  it('should list the polls', async () => {
    const payload = { serverTime: '2019-11-22T13:00:00.000Z', polls: [] }
    vi.mocked(useApiCall).mockResolvedValue(payload)

    expect(await usePolls().apiList()).toEqual(payload)
    expect(useApiCall).toHaveBeenCalledWith('/general/poll', {})
  })

  it('should list nothing when the request failed', async () => {
    vi.mocked(useApiCall).mockResolvedValue(null)

    expect(await usePolls().apiList()).toBeNull()
  })

  it.each([
    [
      'create',
      (polls: Polls) => polls.apiCreate(createBody),
      ['/general/poll', { method: 'post', body: createBody }],
    ],
    [
      'edit',
      (polls: Polls) => polls.apiUpdate(3, editBody),
      ['/general/poll/3', { method: 'put', body: editBody }],
    ],
    [
      'delete',
      (polls: Polls) => polls.apiDelete(3),
      ['/general/poll/3', { method: 'delete' }],
    ],
    [
      'close',
      (polls: Polls) => polls.apiClose(3),
      ['/general/poll/3/close', { method: 'put' }, 'pages.poll.closeMessage'],
    ],
    [
      'vote in',
      (polls: Polls) => polls.apiVote(3, { itemIds: [1, 2] }),
      [
        '/general/poll/3/vote',
        { method: 'post', body: { itemIds: [1, 2] } },
        'pages.poll.voteMessage',
      ],
    ],
  ])('should %s a poll', async (_, request, args) => {
    vi.mocked(useApiCall).mockResolvedValue({ id: 3 })

    expect(await request(usePolls())).toEqual({ id: 3 })
    expect(useApiCall).toHaveBeenCalledWith(...args)
  })

  it.each([
    ['isAllowedToAdd', 'pollCreate'],
    ['isAllowedToUpdate', 'pollEdit'],
    ['isAllowedToDelete', 'pollDelete'],
    ['isAllowedToClose', 'pollClose'],
    ['isAllowedToVote', 'pollVote'],
  ] as const)('should grant %s with %s', (permission, routeName) => {
    const polls = usePolls()

    expect(polls[permission].value).toBe(false)

    grantPermissions(routeName)

    expect(polls[permission].value).toBe(true)
  })
})
