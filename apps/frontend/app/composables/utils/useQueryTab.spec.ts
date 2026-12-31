// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { nextTick } from 'vue'
import useQueryTab from './useQueryTab'

const tabNames = ['a', 'b', 'c'] as const

describe('useQueryTab', () => {
  it('should open the tab of the address', () => {
    useRoute().query.tab = 'b'

    const { activeTab } = useQueryTab(tabNames, () => true)

    expect(activeTab.value).toBe('b')
  })

  it('should open the first allowed tab without a tab in the address', () => {
    const { activeTab } = useQueryTab(tabNames, () => true)

    expect(activeTab.value).toBe('a')
  })

  it('should fall back when the tab of the address is not allowed', () => {
    useRoute().query.tab = 'b'

    const { activeTab, tabs } = useQueryTab(tabNames, (tab) => tab !== 'b')

    expect(activeTab.value).toBe('a')
    expect(tabs.value).toEqual(['a', 'c'])
  })

  it('should take the first value of a repeated tab', () => {
    useRoute().query.tab = ['b', 'c']

    const { activeTab } = useQueryTab(tabNames, () => true)

    expect(activeTab.value).toBe('b')
  })

  it('should ignore an unknown tab', () => {
    useRoute().query.tab = 'x'

    const { activeTab, selectTab } = useQueryTab(tabNames, () => true)
    selectTab('x')

    expect(activeTab.value).toBe('a')
    expect(navigateTo).not.toHaveBeenCalled()
  })

  it('should replace the address on a click', () => {
    const { activeTab, selectTab } = useQueryTab(tabNames, () => true)

    selectTab('b')

    expect(activeTab.value).toBe('b')
    expect(navigateTo).toHaveBeenCalledExactlyOnceWith(
      { query: { tab: 'b' } },
      { replace: true },
    )
  })

  it('should follow a change of the address', async () => {
    const { activeTab } = useQueryTab(tabNames, () => true)

    useRoute().query.tab = 'c'
    await nextTick()

    expect(activeTab.value).toBe('c')
  })
})
