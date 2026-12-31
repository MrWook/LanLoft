import { beforeEach, describe, expect, it, vi } from 'vitest'
import useSettings from '~/composables/useSettings'
import useApiCall from '~/composables/utils/useApiCall'
import { Language } from '~/types'
import grantPermissions from '~~/tests/utils/grantPermissions'
import useRules from './useRules'

vi.mock('~/composables/utils/useApiCall')

type Rules = ReturnType<typeof useRules>

const body = { language: 'en' as const, text: 'Be nice' }

describe('useRules', () => {
  beforeEach(() => {
    useSettings().settings.value.config.language = Language.EN
  })

  it('should list the rules in the language of the settings', async () => {
    vi.mocked(useApiCall).mockResolvedValue([{ id: 1, ...body }])

    expect(await useRules().apiList()).toEqual([{ id: 1, ...body }])
    expect(useApiCall).toHaveBeenCalledWith('/general/rules?language=en', {})
  })

  it('should follow the language of the settings', () => {
    const rules = useRules()
    expect(rules.language.value).toBe('en')

    useSettings().settings.value.config.language = Language.DE

    expect(rules.language.value).toBe('de')
  })

  it('should resolve null when the request failed', async () => {
    vi.mocked(useApiCall).mockResolvedValue(null)

    expect(await useRules().apiList()).toBeNull()
  })

  it.each([
    [
      'create',
      (rules: Rules) => rules.apiCreate(body),
      '/general/rules',
      { method: 'post', body },
    ],
    [
      'update',
      (rules: Rules) => rules.apiUpdate(3, body),
      '/general/rules/3',
      { method: 'put', body },
    ],
    [
      'reorder',
      (rules: Rules) => rules.apiOrder([3, 1, 2]),
      '/general/rules/order',
      { method: 'put', body: { language: 'en', ids: [3, 1, 2] } },
    ],
    [
      'delete',
      (rules: Rules) => rules.apiDelete(3),
      '/general/rules/3',
      { method: 'delete' },
    ],
  ])('should %s a rule', async (_, request, url, options) => {
    vi.mocked(useApiCall).mockResolvedValue({ id: 3 })

    expect(await request(useRules())).toEqual({ id: 3 })
    expect(useApiCall).toHaveBeenCalledWith(url, options)
  })

  it.each([
    ['isAllowedToAdd', 'rulesCreate'],
    ['isAllowedToUpdate', 'rulesEdit'],
    ['isAllowedToDelete', 'rulesDelete'],
  ] as const)('should grant %s with %s', (permission, routeName) => {
    const rules = useRules()

    expect(rules[permission].value).toBe(false)

    grantPermissions(routeName)

    expect(rules[permission].value).toBe(true)
  })
})
