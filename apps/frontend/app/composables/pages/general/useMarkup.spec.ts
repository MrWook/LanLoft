import { beforeEach, describe, expect, it, vi } from 'vitest'
import useSettings from '~/composables/useSettings'
import useApiCall from '~/composables/utils/useApiCall'
import { Language } from '~/types'
import grantPermissions from '~~/tests/utils/grantPermissions'
import useMarkup from './useMarkup'

vi.mock('~/composables/utils/useApiCall')

type Markup = ReturnType<typeof useMarkup>

const body = { name: 'faq', language: 'en' as const, content: '# FAQ' }
const editBody = { ...body, version: 2 }

describe('useMarkup', () => {
  beforeEach(() => {
    useSettings().settings.value.config.language = Language.EN
  })

  it('should load a markup in the language of the settings', async () => {
    vi.mocked(useApiCall).mockResolvedValue({ id: 1, ...body })

    expect(await useMarkup().apiDetail('faq')).toEqual({ id: 1, ...body })
    expect(useApiCall).toHaveBeenCalledWith(
      '/markup?language=en&name=faq',
      {},
      undefined,
      undefined,
    )
  })

  it('should load a markup silently, so a missing one shows no error', async () => {
    vi.mocked(useApiCall).mockResolvedValue(null)

    expect(await useMarkup().apiDetail('faq', true)).toBeNull()

    const onError = vi.mocked(useApiCall).mock.calls[0][3]
    expect(onError?.('notFound')).toBe(true)
  })

  it('should load no markup when the request failed', async () => {
    vi.mocked(useApiCall).mockResolvedValue(null)

    expect(await useMarkup().apiDetail('faq')).toBeNull()
  })

  it.each([
    [
      'create',
      (markup: Markup) => markup.apiCreate(body),
      '/markup',
      { method: 'post', body },
    ],
    [
      'update',
      (markup: Markup) => markup.apiUpdate(3, editBody),
      '/markup/3',
      { method: 'put', body: editBody },
    ],
    [
      'delete',
      (markup: Markup) => markup.apiDelete(3),
      '/markup/3',
      { method: 'delete' },
    ],
  ])('should %s a markup', async (_, request, url, options) => {
    vi.mocked(useApiCall).mockResolvedValue({ id: 3 })

    expect(await request(useMarkup())).toEqual({ id: 3 })
    expect(useApiCall).toHaveBeenCalledWith(url, options)
  })

  it.each([
    ['isAllowedToAdd', 'markupCreate'],
    ['isAllowedToUpdate', 'markupEdit'],
    ['isAllowedToDelete', 'markupDelete'],
  ] as const)('should grant %s with %s', (permission, routeName) => {
    const markup = useMarkup()

    expect(markup[permission].value).toBe(false)

    grantPermissions(routeName)

    expect(markup[permission].value).toBe(true)
  })
})
