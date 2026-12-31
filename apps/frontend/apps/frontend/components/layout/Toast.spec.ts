// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { mdiAlert, mdiAlertOctagon, mdiCheck, mdiInformation } from '@mdi/js'
import renderComponent from '~~/tests/utils/renderComponent'
import useToast from '~/composables/utils/useToast'
import Toast from './Toast.vue'

describe('Toast', () => {
  beforeEach(() => {
    useToast().dismiss()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('should show nothing while no toast is active', () => {
    renderComponent(Toast)

    expect(screen.queryByTestId('toast')).not.toBeInTheDocument()
  })

  it.each([
    ['success', mdiCheck],
    ['error', mdiAlertOctagon],
    ['info', mdiInformation],
    ['warning', mdiAlert],
  ] as const)('should show a %s toast', async (type, icon) => {
    renderComponent(Toast)

    useToast()[type]('Saved the thing')

    const toast = await screen.findByTestId('toast')
    expect(toast).toHaveTextContent('Saved the thing')
    expect(toast.querySelector(`path[d="${icon}"]`)).not.toBeNull()
  })

  it('should dismiss the toast on click', async () => {
    renderComponent(Toast)
    useToast().success('Saved the thing')

    await userEvent.click(await screen.findByText('Saved the thing'))

    expect(useToast().active.value).toBe(false)
  })

  it('should dismiss the toast once it timed out', async () => {
    vi.useFakeTimers()
    renderComponent(Toast)
    useToast().success('Saved the thing')

    await vi.advanceTimersByTimeAsync(5900)
    expect(useToast().active.value).toBe(true)
    await vi.advanceTimersByTimeAsync(200)

    expect(useToast().active.value).toBe(false)
  })
})
