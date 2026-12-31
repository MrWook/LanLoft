import { describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import useSettings from '~/composables/useSettings'
import { Language } from '~/types'
import language from './language'

const runPlugin = async () => {
  const setLocale = vi.fn((_locale: string) => Promise.resolve())
  await language(Object.assign(useNuxtApp(), { $i18n: { setLocale } }))
  return setLocale
}

describe('language plugin', () => {
  it('should switch the app to the language of the party', async () => {
    useSettings().settings.value.config.language = Language.EN

    const setLocale = await runPlugin()

    expect(setLocale).toHaveBeenCalledWith('en')
  })

  it('should follow a change of the setting', async () => {
    useSettings().settings.value.config.language = Language.DE
    const setLocale = await runPlugin()
    expect(setLocale).toHaveBeenCalledWith('de')

    useSettings().settings.value.config.language = Language.EN
    await nextTick()

    expect(setLocale).toHaveBeenLastCalledWith('en')
  })
})
