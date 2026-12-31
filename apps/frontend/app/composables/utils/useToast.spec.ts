import { beforeEach, describe, expect, it } from 'vitest'
import useToast, { ToastType } from './useToast'

describe('useToast', () => {
  beforeEach(() => {
    useToast().dismiss()
  })

  it.each([
    ['success', ToastType.SUCCESS],
    ['error', ToastType.ERROR],
    ['info', ToastType.INFO],
    ['warning', ToastType.WARNING],
  ] as const)('should show a %s toast', (method, type) => {
    const toast = useToast()

    toast[method]('Saved the thing')

    expect(toast.active.value).toBe(true)
    expect(toast.type.value).toBe(type)
    expect(toast.message.value).toBe('Saved the thing')
  })

  it('should share the toast between every caller', () => {
    useToast().show({ type: ToastType.INFO, message: 'Hello' })

    expect(useToast().message.value).toBe('Hello')
  })

  it('should reset the toast on dismiss', () => {
    const toast = useToast()
    toast.error('Broken')

    toast.dismiss()

    expect(toast.active.value).toBe(false)
    expect(toast.type.value).toBeNull()
    expect(toast.message.value).toBeNull()
  })
})
