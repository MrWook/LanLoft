// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { flushPromises } from '@vue/test-utils'
import renderComponent from '~~/tests/utils/renderComponent'
import type { SearchPayload } from '@repo/shared/src/api/search/search.schema'
import useApiCall from '~/composables/utils/useApiCall'
import { SEARCH_DEBOUNCE_MS } from '~/composables/useGlobalSearch'
import HeaderSearch from './HeaderSearch.vue'

vi.mock('~/composables/utils/useApiCall')

const payload: SearchPayload = {
  groups: [
    {
      kind: 'faq',
      hits: [
        {
          kind: 'faq',
          id: '1',
          title: 'Wi-Fi password',
          excerpt: 'Ask the desk',
          path: '/general/faq?highlight=1',
        },
      ],
    },
    {
      kind: 'rule',
      hits: [
        {
          kind: 'rule',
          id: '2',
          title: 'Wi-Fi rules',
          excerpt: null,
          path: '/general/rules?highlight=2',
        },
      ],
    },
  ],
}

const search = async (text: string) => {
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
  const field = screen.getByRole('searchbox')
  await user.type(field, text)
  await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS)
  await flushPromises()
  return user
}

describe('HeaderSearch', () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    vi.mocked(useApiCall).mockReset()
  })

  it('should show the hits under their kind and open the one picked with the keys', async () => {
    vi.mocked(useApiCall).mockResolvedValue(payload)
    renderComponent(HeaderSearch)

    const user = await search('wifi')

    expect(screen.getByText('layout.search.kinds.faq')).toBeVisible()
    expect(screen.getByText('layout.search.kinds.rule')).toBeVisible()
    expect(screen.getByText('Ask the desk')).toBeVisible()

    await user.keyboard('{ArrowDown}{ArrowDown}{Enter}')

    expect(navigateTo).toHaveBeenCalledWith('/general/rules?highlight=2')
    expect(screen.queryByText('Wi-Fi password')).not.toBeVisible()
  })

  it('should open the first hit with one ArrowDown and Enter', async () => {
    vi.mocked(useApiCall).mockResolvedValue(payload)
    renderComponent(HeaderSearch)

    const user = await search('wifi')
    await user.keyboard('{ArrowDown}{Enter}')

    expect(navigateTo).toHaveBeenCalledWith('/general/faq?highlight=1')
  })

  it('should close the list with Escape', async () => {
    vi.mocked(useApiCall).mockResolvedValue(payload)
    renderComponent(HeaderSearch)

    const user = await search('wifi')
    await user.keyboard('{Escape}')

    expect(screen.queryByText('Wi-Fi password')).not.toBeVisible()
  })

  it('should say that nothing was found for no groups', async () => {
    vi.mocked(useApiCall).mockResolvedValue({ groups: [] })
    renderComponent(HeaderSearch)

    await search('zzzz')

    expect(screen.getByText('layout.search.nothingFound')).toBeVisible()
  })

  it('should show nothing for a single character', async () => {
    renderComponent(HeaderSearch)

    await search('w')

    expect(useApiCall).not.toHaveBeenCalled()
    expect(screen.queryByText('layout.search.nothingFound')).toBeNull()
  })
})
