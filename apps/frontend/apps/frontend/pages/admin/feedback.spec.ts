// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { screen, within } from '@testing-library/vue'
import { type ListFeedbackPayloadSchema } from '@repo/shared/src/api/admin/feedback/listFeedback.schema'
import { renderAsyncComponent } from '~~/tests/utils/renderComponent'
import { flushPromises } from '@vue/test-utils'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { publishLiveUpdate } from '~~/tests/utils/liveUpdates'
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

// The cards for a phone repeat every row, so a query of a row looks into the table.
const table = () => within(screen.getByTestId('data-table'))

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

  it.each([
    ['without pagination when it fits on one page', feedback, false],
    [
      'with pagination when it needs more pages',
      Array.from({ length: 11 }, (_, index) => ({
        ...feedback[0],
        id: index + 1,
      })),
      true,
    ],
  ])('should show the feedback %s', async (_, list, hasPagination) => {
    vi.mocked(useApiCall).mockResolvedValue(list)

    await renderAsyncComponent(Feedback)

    expect(document.querySelector('.v-data-table-footer') !== null).toBe(
      hasPagination,
    )
  })

  it('should label the columns, with the message last', async () => {
    vi.mocked(useApiCall).mockResolvedValue(feedback)

    await renderAsyncComponent(Feedback)

    expect(
      screen
        .getAllByRole('columnheader')
        .map((header) => header.textContent.trim()),
    ).toEqual([
      'pages.feedback.table.createdAt',
      'pages.feedback.table.username',
      'pages.feedback.table.ip',
      'pages.feedback.table.feedback',
    ])
  })

  it('should show the feedback in a table, newest first', async () => {
    vi.mocked(useApiCall).mockResolvedValue(feedback)

    await renderAsyncComponent(Feedback)

    const rows = screen.getAllByRole<HTMLTableRowElement>('row').slice(1)
    expect(
      rows.map((row) =>
        Array.from(row.cells).map((cell) => cell.textContent.trim()),
      ),
    ).toEqual([
      [
        'dateDayTime 2026-10-14T19:00:00.000Z',
        'Alyx',
        '10.0.0.6',
        'Louder music',
      ],
      [
        'dateDayTime 2026-10-14T18:00:00.000Z',
        'Gordon',
        '10.0.0.5',
        'More pizza please',
      ],
    ])
  })

  it('should give the message column the remaining width', async () => {
    vi.mocked(useApiCall).mockResolvedValue(feedback)

    await renderAsyncComponent(Feedback)

    const widths = screen
      .getAllByRole('columnheader')
      .map((header) => header.style.width)
    expect(widths.slice(0, -1).every(Boolean)).toBe(true)
    expect(widths.at(-1)).toBe('')
  })

  it('should show an empty table without feedback', async () => {
    vi.mocked(useApiCall).mockResolvedValue([])

    await renderAsyncComponent(Feedback)

    expect(screen.getByText('pages.feedback.header')).toBeInTheDocument()
    expect(screen.getAllByRole('columnheader')).toHaveLength(4)
    expect(screen.queryByText('Gordon')).not.toBeInTheDocument()
  })

  it('should reload the feedback every poll interval while the live updates are down', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    vi.mocked(useApiCall).mockResolvedValue(feedback)
    await renderAsyncComponent(Feedback)
    vi.mocked(useApiCall).mockResolvedValue([feedback[1]])

    await vi.advanceTimersByTimeAsync(pollInterval)

    expect(useApiCall).toHaveBeenCalledTimes(2)
    expect(screen.queryByText('More pizza please')).not.toBeInTheDocument()
    expect(table().getByText('Louder music')).toBeInTheDocument()
  })

  it('should reload the feedback on a live update', async () => {
    vi.mocked(useApiCall).mockResolvedValue(feedback)
    await renderAsyncComponent(Feedback)
    vi.mocked(useApiCall).mockResolvedValue([feedback[1]])

    publishLiveUpdate(LiveUpdateTopic.FEEDBACK)
    await flushPromises()

    expect(useApiCall).toHaveBeenCalledTimes(2)
    expect(screen.queryByText('More pizza please')).not.toBeInTheDocument()
    expect(table().getByText('Louder music')).toBeInTheDocument()
  })
})
