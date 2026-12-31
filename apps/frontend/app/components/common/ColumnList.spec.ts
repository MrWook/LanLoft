// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { screen, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { useClipboard } from '@vueuse/core'
import renderComponent from '~~/tests/utils/renderComponent'
import ColumnList, { type ListData } from './ColumnList.vue'

// jsdom has no clipboard api
vi.mock('@vueuse/core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@vueuse/core')>()),
  useClipboard: vi.fn(),
}))

describe('ColumnList', () => {
  let copy: ReturnType<typeof vi.fn>

  beforeEach(() => {
    copy = vi.fn()
    vi.mocked(useClipboard).mockReturnValue({
      copy,
      isSupported: ref(true),
    } as unknown as ReturnType<typeof useClipboard>)
  })

  it('should show the label and value of each entry', () => {
    const data: ListData[] = [
      { key: 'name', label: 'Name', value: 'Counter-Strike 2' },
      { key: 'slots', label: 'Slots', value: 16 },
    ]
    renderComponent(ColumnList, { props: { data } })

    expect(screen.getByText('Name:')).toBeInTheDocument()
    expect(screen.getByText('Counter-Strike 2')).toBeInTheDocument()
    expect(screen.getByText('Slots:')).toBeInTheDocument()
    expect(screen.getByText('16')).toBeInTheDocument()
  })

  it('should show only the label of full size entries', () => {
    const data: ListData[] = [
      {
        key: 'note',
        label: 'Bring your own headset',
        value: 'ignored',
        fullSize: true,
      },
    ]
    renderComponent(ColumnList, { props: { data } })

    expect(screen.getByText('Bring your own headset')).toBeInTheDocument()
    expect(screen.queryByText('Bring your own headset:')).toBeNull()
    expect(screen.queryByText('ignored')).toBeNull()
  })

  it.each([undefined, ''])('should hide entries with the value %j', (value) => {
    const data: ListData[] = [
      { key: 'password', label: 'Password', value },
      { key: 'name', label: 'Name', value: 'Counter-Strike 2' },
    ]
    renderComponent(ColumnList, { props: { data } })

    expect(screen.queryByText('Password:')).toBeNull()
    expect(screen.getByText('Name:')).toBeInTheDocument()
  })

  it('should only offer copying for entries that can be copied', () => {
    const data: ListData[] = [
      { key: 'ip', label: 'IP', value: '10.0.0.1', canBeCopied: true },
      { key: 'name', label: 'Name', value: 'Counter-Strike 2' },
    ]
    renderComponent(ColumnList, { props: { data } })

    expect(screen.getAllByTestId('copy-to-clipboard')).toHaveLength(1)
    expect(
      within(screen.getByText('10.0.0.1')).getByTestId('copy-to-clipboard'),
    ).toBeInTheDocument()
  })

  it('should copy the value of the entry', async () => {
    const data: ListData[] = [
      { key: 'ip', label: 'IP', value: '10.0.0.1', canBeCopied: true },
    ]
    renderComponent(ColumnList, { props: { data } })

    await userEvent.click(screen.getByTestId('copy-to-clipboard'))

    expect(copy).toHaveBeenCalledWith('10.0.0.1')
  })
})
