// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import useCopy from './useCopy'
import useToast, { ToastType } from '~/composables/utils/useToast'

describe('useCopy', () => {
  beforeEach(() => {
    useToast().dismiss()
  })

  afterEach(() => {
    Reflect.deleteProperty(navigator, 'clipboard')
    Reflect.deleteProperty(document, 'execCommand')
  })

  it('should copy with the clipboard api and confirm with a toast', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    })

    expect(await useCopy().copy('abc')).toBe(true)

    expect(writeText).toHaveBeenCalledWith('abc')
    expect(useToast().type.value).toBe(ToastType.SUCCESS)
    expect(useToast().message.value).toBe('copiedToClipboard')
  })

  it('should copy with execCommand on a LAN served over http', async () => {
    const copied: string[] = []
    Object.defineProperty(document, 'execCommand', {
      value: () => {
        copied.push(document.querySelector('textarea')!.value)
        return true
      },
      configurable: true,
    })

    expect(await useCopy().copy('\\\\host\\share')).toBe(true)

    expect(copied).toEqual(['\\\\host\\share'])
  })

  it('falls back without clipboard', async () => {
    expect(await useCopy().copy('abc')).toBe(false)

    expect(useToast().type.value).toBe(ToastType.INFO)
    expect(useToast().message.value).toBe('copyFailed')
  })
})
