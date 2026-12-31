// @vitest-environment jsdom
import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { ref } from 'vue'
import { fireEvent, screen, waitFor } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { useClipboard } from '@vueuse/core'
import { mdiCheck, mdiContentCopy } from '@mdi/js'
import renderComponent from '~~/tests/utils/renderComponent'
import useToast, { ToastType } from '~/composables/utils/useToast'
import CopyToClipboard from './CopyToClipboard.vue'

// jsdom has no clipboard api
vi.mock('@vueuse/core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@vueuse/core')>()),
  useClipboard: vi.fn(),
}))

// copied turns true on copy, like useClipboard does for a while
const mockClipboard = () => {
  const copied = ref(false)
  const copy = vi.fn(() => {
    copied.value = true
  })
  vi.mocked(useClipboard).mockReturnValue({
    copy,
    copied,
    isSupported: ref(true),
  } as unknown as ReturnType<typeof useClipboard>)
  return copy
}

// the real useClipboard, which copies with execCommand when the clipboard api is missing or not allowed
const useLegacyClipboard = async () => {
  const { useClipboard: realUseClipboard } =
    await vi.importActual<typeof import('@vueuse/core')>('@vueuse/core')
  vi.mocked(useClipboard).mockImplementation(realUseClipboard)
  const copied: string[] = []
  Object.defineProperty(document, 'execCommand', {
    value: () => {
      copied.push(document.querySelector('textarea')!.value)
      return true
    },
    configurable: true,
  })
  onTestFinished(() => {
    Reflect.deleteProperty(document, 'execCommand')
  })
  return copied
}

describe('CopyToClipboard', () => {
  beforeEach(() => {
    vi.mocked(useClipboard).mockReset()
    useToast().dismiss()
  })

  it('should copy the value on click', async () => {
    const copy = mockClipboard()
    renderComponent(CopyToClipboard, { props: { modelValue: '10.0.0.1' } })

    await userEvent.click(screen.getByTestId('copy-to-clipboard'))

    expect(copy).toHaveBeenCalledWith('10.0.0.1')
  })

  it('should copy the current value after it changed', async () => {
    const copy = mockClipboard()
    const view = renderComponent(CopyToClipboard, {
      props: { modelValue: '10.0.0.1' },
    })

    await view.rerender({ modelValue: '10.0.0.2' })
    await userEvent.click(screen.getByTestId('copy-to-clipboard'))

    expect(copy).toHaveBeenCalledWith('10.0.0.2')
  })

  it('should copy a number as text', async () => {
    const copied = await useLegacyClipboard()
    // jsdom has no ClipboardItem, so useClipboard falls back to execCommand
    Object.defineProperty(navigator, 'clipboard', {
      value: {},
      configurable: true,
    })
    onTestFinished(() => {
      Reflect.deleteProperty(navigator, 'clipboard')
    })
    renderComponent(CopyToClipboard, { props: { modelValue: 27015 } })

    // userEvent would replace navigator.clipboard with its own stub
    await fireEvent.click(screen.getByTestId('copy-to-clipboard'))

    await waitFor(() => {
      expect(copied).toEqual(['27015'])
    })
  })

  it('should copy without the clipboard api, e.g. on a LAN served over http', async () => {
    const copied = await useLegacyClipboard()
    renderComponent(CopyToClipboard, { props: { modelValue: '10.0.0.1' } })

    await fireEvent.click(screen.getByTestId('copy-to-clipboard'))

    await waitFor(() => {
      expect(copied).toEqual(['10.0.0.1'])
    })
  })

  it('should show a copy icon', () => {
    mockClipboard()
    renderComponent(CopyToClipboard, { props: { modelValue: '10.0.0.1' } })

    expect(
      screen
        .getByTestId('copy-to-clipboard')
        .querySelector(`path[d="${mdiContentCopy}"]`),
    ).not.toBeNull()
  })

  it('should be named for screen readers', () => {
    mockClipboard()
    renderComponent(CopyToClipboard, { props: { modelValue: '10.0.0.1' } })

    expect(
      screen.getByRole('button', { name: 'copyToClipboard' }),
    ).toBeInTheDocument()
  })

  it('should be named after what it copies, when given', () => {
    mockClipboard()
    renderComponent(CopyToClipboard, {
      props: { modelValue: 'Name#1234', label: 'Copy the Discord handle' },
    })

    expect(
      screen.getByRole('button', { name: 'Copy the Discord handle' }),
    ).toBeInTheDocument()
  })

  it('should show a check after copying', async () => {
    mockClipboard()
    renderComponent(CopyToClipboard, { props: { modelValue: '10.0.0.1' } })

    await userEvent.click(screen.getByTestId('copy-to-clipboard'))

    const button = screen.getByTestId('copy-to-clipboard')
    expect(button.querySelector(`path[d="${mdiCheck}"]`)).not.toBeNull()
    expect(button.querySelector(`path[d="${mdiContentCopy}"]`)).toBeNull()
    expect(button).toHaveClass('text-success')
  })

  it('should confirm the copy with a toast', async () => {
    mockClipboard()
    renderComponent(CopyToClipboard, { props: { modelValue: '10.0.0.1' } })

    await userEvent.click(screen.getByTestId('copy-to-clipboard'))

    expect(useToast().type.value).toBe(ToastType.SUCCESS)
    expect(useToast().message.value).toBe('copiedToClipboard')
  })

  it('should show the given toast after copying', async () => {
    mockClipboard()
    renderComponent(CopyToClipboard, {
      props: { modelValue: '10.0.0.1', copiedMessage: 'IP address copied' },
    })

    await userEvent.click(screen.getByTestId('copy-to-clipboard'))

    expect(useToast().message.value).toBe('IP address copied')
  })
})
