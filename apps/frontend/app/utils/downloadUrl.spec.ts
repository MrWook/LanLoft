// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import downloadUrl from './downloadUrl'

describe('downloadUrl', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    document.body.replaceChildren()
  })

  it('should click a download link to the url and remove it again', () => {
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

    downloadUrl('http://localhost:3000/api/admin/settings/backup')

    expect(clicked).toEqual([
      {
        href: 'http://localhost:3000/api/admin/settings/backup',
        download: '',
        parent: document.body,
      },
    ])
    expect(document.querySelector('a')).toBeNull()
  })
})
