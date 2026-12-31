import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ref, type Ref } from 'vue'
import useApiCall from './useApiCall'
import usePasteFile from './usePasteFile'

vi.mock('./useApiCall')

interface TextField {
  selectionStart: number
  selectionEnd: number
}

const createPasteEvent = (files: File[], target: TextField | null) => ({
  clipboardData: {
    files,
    getData: () => 'clipboard text',
  },
  target,
  preventDefault: vi.fn(),
  stopPropagation: vi.fn(),
})

const paste = (
  event: ReturnType<typeof createPasteEvent>,
  model: Ref<string>,
) => usePasteFile()(event as unknown as ClipboardEvent, model)

describe('usePasteFile', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('should upload a pasted file and insert its markdown at the cursor', async () => {
    vi.mocked(useApiCall).mockResolvedValue({ filename: 'screenshot.png' })
    const model = ref('Look: ! Nice')
    const textField = { selectionStart: 6, selectionEnd: 7 }
    const file = new File(['png'], 'image.png')
    const event = createPasteEvent([file], textField)

    await paste(event, model)

    const [url, options] = vi.mocked(useApiCall).mock.calls[0]
    expect(url).toBe('/markup/file')
    expect(options.method).toBe('post')
    expect((options.body as FormData).get('file')).toBe(file)
    const markdown = '![screenshot.png](/public/images/screenshot.png)'
    expect(model.value).toBe(`Look: ${markdown} Nice`)
    expect(event.preventDefault).toHaveBeenCalled()
    expect(event.stopPropagation).toHaveBeenCalled()

    vi.runAllTimers()

    expect(textField).toEqual({
      selectionStart: 6 + markdown.length,
      selectionEnd: 6 + markdown.length,
    })
  })

  it('should upload and insert every pasted file', async () => {
    vi.mocked(useApiCall)
      .mockResolvedValueOnce({ filename: 'first.png' })
      .mockResolvedValueOnce({ filename: 'second.png' })
    const model = ref('')
    const event = createPasteEvent(
      [new File(['1'], 'first.png'), new File(['2'], 'second.png')],
      { selectionStart: 0, selectionEnd: 0 },
    )

    await paste(event, model)

    expect(useApiCall).toHaveBeenCalledTimes(2)
    expect(model.value).toContain('![first.png](/public/images/first.png)')
    expect(model.value).toContain('![second.png](/public/images/second.png)')
  })

  it('should upload every file after the browser emptied the clipboard data', async () => {
    vi.mocked(useApiCall)
      .mockResolvedValueOnce({ filename: 'first.png' })
      .mockResolvedValueOnce({ filename: 'second.png' })
    const model = ref('')
    const files = [new File(['1'], 'first.png'), new File(['2'], 'second.png')]
    const event = createPasteEvent(files, {
      selectionStart: 0,
      selectionEnd: 0,
    })

    const pasting = paste(event, model)
    // the browser's protected mode once the paste event is over
    queueMicrotask(() => files.splice(0))
    await pasting

    expect(useApiCall).toHaveBeenCalledTimes(2)
    expect(model.value).toContain('![first.png](/public/images/first.png)')
    expect(model.value).toContain('![second.png](/public/images/second.png)')
  })

  it('should keep the text when the upload failed', async () => {
    vi.mocked(useApiCall).mockResolvedValue(null)
    const model = ref('unchanged')
    const event = createPasteEvent([new File(['png'], 'image.png')], {
      selectionStart: 0,
      selectionEnd: 0,
    })

    await paste(event, model)

    expect(model.value).toBe('unchanged')
  })

  it('should leave pasting text to the browser', async () => {
    const model = ref('unchanged')
    const event = createPasteEvent([], { selectionStart: 0, selectionEnd: 0 })

    await paste(event, model)

    expect(useApiCall).not.toHaveBeenCalled()
    expect(event.preventDefault).not.toHaveBeenCalled()
    expect(model.value).toBe('unchanged')
  })
})
