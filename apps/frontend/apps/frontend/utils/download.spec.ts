// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import download from './download'

describe('download', () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
    document.body.replaceChildren()
  })

  it('should click a download link for the file', async () => {
    const createObjectURLMock = vi
      .spyOn(URL, 'createObjectURL')
      .mockReturnValue('blob:http://localhost/dump')
    const clicked: {
      href: string
      download: string | null
      parent: unknown
    }[] = []
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      clicked.push({
        href: this.href,
        download: this.getAttribute('download'),
        parent: this.parentElement,
      })
    })

    download(new Blob(['SELECT 1;']), 'dump.sql')

    expect(clicked).toEqual([
      {
        href: 'blob:http://localhost/dump',
        download: 'dump.sql',
        parent: document.body,
      },
    ])
    const [blob] = createObjectURLMock.mock.calls[0]
    expect(blob).toBeInstanceOf(Blob)
    expect(await (blob as Blob).text()).toBe('SELECT 1;')
  })

  it('should clean up the link and the object url afterwards', () => {
    vi.useFakeTimers()
    vi.spyOn(URL, 'createObjectURL').mockReturnValue(
      'blob:http://localhost/dump',
    )
    const revokeObjectURLMock = vi
      .spyOn(URL, 'revokeObjectURL')
      .mockReturnValue(undefined)
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockReturnValue(undefined)

    download(new Blob(['SELECT 1;']), 'dump.sql')

    expect(document.querySelector('a')).toBeNull()
    expect(revokeObjectURLMock).not.toHaveBeenCalled()

    vi.runAllTimers()

    expect(revokeObjectURLMock).toHaveBeenCalledExactlyOnceWith(
      'blob:http://localhost/dump',
    )
  })
})
