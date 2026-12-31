// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/vue'
import { flushPromises } from '@vue/test-utils'
import renderComponent from '~~/tests/utils/renderComponent'
import ChatEmojiPicker from './ChatEmojiPicker.vue'

const ready = vi.fn<() => Promise<void>>()
// the locale of every picker built
const { pickerLocales } = vi.hoisted(() => ({
  pickerLocales: vi.fn<(locale: string) => void>(),
}))

// The database stands in for the picker's own, which loads the same data and fails the same way, e.g. without
// crypto.subtle when the server sends no ETag.
vi.mock('emoji-picker-element/database', () => ({
  default: class {
    ready = ready
  },
}))

vi.mock('emoji-picker-element/picker', () => {
  class Picker extends HTMLElement {
    constructor(options: { locale: string }) {
      super()
      pickerLocales(options.locale)
    }
  }
  customElements.define('emoji-picker', Picker)
  return { default: Picker }
})

vi.mock('emoji-picker-element/i18n/en', () => ({ default: {} }))
vi.mock('emoji-picker-element/i18n/de', () => ({ default: {} }))
vi.mock('emoji-picker-element-data/en/emojibase/data.json?url', () => ({
  default: '/data-en.json',
}))
vi.mock('emoji-picker-element-data/de/cldr-native/data.json?url', () => ({
  default: '/data-de.json',
}))

describe('ChatEmojiPicker', () => {
  beforeEach(() => {
    ready.mockReset()
    pickerLocales.mockReset()
  })

  it('shows the short list when the emoji data fails to load', async () => {
    ready.mockRejectedValue(new Error('crypto.subtle is undefined'))
    renderComponent(ChatEmojiPicker)

    expect(await screen.findByRole('button', { name: '👍' })).toBeTruthy()
  })

  it('shows no short list while the emoji data loads', async () => {
    ready.mockResolvedValue()
    const { container } = renderComponent(ChatEmojiPicker)
    // The dynamic imports take a few turns of the loop, so the test waits for the mounted picker.
    await vi.waitFor(() => {
      expect(container.querySelector('emoji-picker')).not.toBeNull()
    })
    await flushPromises()

    expect(screen.queryByRole('button', { name: '👍' })).toBeNull()
  })

  it('builds the picker again in the language switched to', async () => {
    ready.mockResolvedValue()
    const { container } = renderComponent(ChatEmojiPicker)
    await vi.waitFor(() => {
      expect(pickerLocales).toHaveBeenCalledWith('de')
    })

    useI18n().locale.value = 'en'

    await vi.waitFor(() => {
      expect(pickerLocales).toHaveBeenLastCalledWith('en')
    })
    // the picker of the language before is gone
    expect(container.querySelectorAll('emoji-picker')).toHaveLength(1)
  })
})
