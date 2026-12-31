// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/vue'
import { type ListFeedbackPayloadSchema } from '@repo/shared/src/api/admin/feedback/listFeedback.schema'
import { renderAsyncComponent } from '~~/tests/utils/renderComponent'
import useApiCall from '~/composables/utils/useApiCall'
import pollInterval from '~/utils/pollInterval'
import Feedback from './feedback.vue'

vi.mock('~/composables/utils/useApiCall')

const feedback: ListFeedbackPayloadSchema = [
  {
    id: 1,
    ip: '10.0.0.5',
    username: 'Gordon',
    feedback: 'More pizza please',
    createdAt: '2026-10-14T18:00:00.000Z',
  },
  {
    id: 2,
    ip: '10.0.0.6',
    username: 'Alyx',
    feedback: 'Louder music',
    createdAt: '2026-10-14T19:00:00.000Z',
  },
]

describe('feedback page', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('should set the page title', async () => {
    vi.mocked(useApiCall).mockResolvedValue(feedback)

    await renderAsyncComponent(Feedback)

    expect(useHead).toHaveBeenCalledWith({ title: 'menu.admin.feedback' })
  })

  it('should load the feedback from the api', async () => {
    vi.mocked(useApiCall).mockResolvedValue(feedback)

    await renderAsyncComponent(Feedback)

    expect(useApiCall).toHaveBeenCalledExactlyOnceWith('/admin/feedback', {
      method: 'get',
    })
  })

  it('should show every field of every feedback', async () => {
    vi.mocked(useApiCall).mockResolvedValue(feedback)

    await renderAsyncComponent(Feedback)

    const entry = screen.getByText('More pizza please').closest('.entry')!
    expect(
      Array.from(entry.children).map((column) => column.textContent.trim()),
    ).toEqual([
      '1',
      '10.0.0.5',
      'Gordon',
      'More pizza please',
      'dateDayTime 2026-10-14T18:00:00.000Z',
    ])
    expect(screen.getByText('Louder music')).toBeInTheDocument()
  })

  it('should show only the header without feedback', async () => {
    vi.mocked(useApiCall).mockResolvedValue([])

    const view = await renderAsyncComponent(Feedback)

    expect(screen.getByText('Feedback')).toBeInTheDocument()
    expect(view.container.querySelector('.entry')).toBeNull()
  })

  it('should reload the feedback every poll interval', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    vi.mocked(useApiCall).mockResolvedValue(feedback)
    await renderAsyncComponent(Feedback)
    vi.mocked(useApiCall).mockResolvedValue([feedback[1]])

    await vi.advanceTimersByTimeAsync(pollInterval)

    expect(useApiCall).toHaveBeenCalledTimes(2)
    expect(screen.queryByText('More pizza please')).not.toBeInTheDocument()
    expect(screen.getByText('Louder music')).toBeInTheDocument()
  })
})
