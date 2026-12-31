// @vitest-environment jsdom
import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { ref } from 'vue'
import { fireEvent, screen, waitFor } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { useClipboard } from '@vueuse/core'
import { mdiContentCopy } from '@mdi/js'
import renderComponent from '~~/tests/utils/renderComponent'
import CopyToClipboard from './CopyToClipboard.vue'

// jsdom has no clipboard api
vi.mock('@vueuse/core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@vueuse/core')>()),
  useClipboard: vi.fn(),
}))

const mockClipboard = (isSupported: boolean) => {
  const copy = vi.fn()
  vi.mocked(useClipboard).mockReturnValue({
    copy,
    isSupported: ref(isSupported),
  } as unknown as ReturnType<typeof useClipboard>)
  return copy
}

describe('CopyToClipboard', () => {
  beforeEach(() => {
    vi.mocked(useClipboard).mockReset()
  })

  it('should copy the value on click', async () => {
    const copy = mockClipboard(true)
    renderComponent(CopyToClipboard, { props: { modelValue: '10.0.0.1' } })

    await userEvent.click(screen.getByTestId('copy-to-clipboard'))

    expect(copy).toHaveBeenCalledWith('10.0.0.1')
  })

  it('should copy the current value after it changed', async () => {
    const copy = mockClipboard(true)
    const view = renderComponent(CopyToClipboard, {
      props: { modelValue: '10.0.0.1' },
    })

    await view.rerender({ modelValue: '10.0.0.2' })
    await userEvent.click(screen.getByTestId('copy-to-clipboard'))

    expect(copy).toHaveBeenCalledWith('10.0.0.2')
  })

  it('should copy a number as text', async () => {
    const { useClipboard: realUseClipboard } =
      await vi.importActual<typeof import('@vueuse/core')>('@vueuse/core')
    vi.mocked(useClipboard).mockImplementation(realUseClipboard)
    // jsdom has no ClipboardItem, so useClipboard falls back to copying the
    // text of a temporary textarea with execCommand
    const copied: string[] = []
    Object.defineProperty(navigator, 'clipboard', {
      value: {},
      configurable: true,
    })
    Object.defineProperty(document, 'execCommand', {
      value: () => {
        copied.push(document.querySelector('textarea')!.value)
        return true
      },
      configurable: true,
    })
    onTestFinished(() => {
      Reflect.deleteProperty(navigator, 'clipboard')
      Reflect.deleteProperty(document, 'execCommand')
    })
    renderComponent(CopyToClipboard, { props: { modelValue: 27015 } })

    // userEvent would replace navigator.clipboard with its own stub
    await fireEvent.click(screen.getByTestId('copy-to-clipboard'))

    await waitFor(() => {
      expect(copied).toEqual(['27015'])
    })
  })

  it('should show a copy icon', () => {
    mockClipboard(true)
    renderComponent(CopyToClipboard, { props: { modelValue: '10.0.0.1' } })

    expect(
      screen
        .getByTestId('copy-to-clipboard')
        .querySelector(`path[d="${mdiContentCopy}"]`),
    ).not.toBeNull()
  })

  it('should be named for screen readers', () => {
    mockClipboard(true)
    renderComponent(CopyToClipboard, { props: { modelValue: '10.0.0.1' } })

    expect(
      screen.getByRole('button', { name: 'copyToClipboard' }),
    ).toBeInTheDocument()
  })

  it('should hide the button when the browser cannot copy', () => {
    mockClipboard(false)
    renderComponent(CopyToClipboard, { props: { modelValue: '10.0.0.1' } })

    expect(screen.queryByTestId('copy-to-clipboard')).not.toBeInTheDocument()
  })
})
