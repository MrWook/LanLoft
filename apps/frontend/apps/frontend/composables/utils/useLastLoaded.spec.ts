import { describe, expect, it } from 'vitest'
import { nextTick, ref } from 'vue'
import useLastLoaded from './useLastLoaded'

describe('useLastLoaded', () => {
  it('should start with the data the server delivered', () => {
    const data = ref<string[] | null | undefined>(['from the server'])

    expect(useLastLoaded(data, []).value).toEqual(['from the server'])
  })

  it.each([null, undefined])(
    'should start with the initial value while the data is %s',
    (response) => {
      const data = ref<string[] | null | undefined>(response)

      expect(useLastLoaded(data, ['initial']).value).toEqual(['initial'])
    },
  )

  it('should follow every load', async () => {
    const data = ref<string[] | null | undefined>(undefined)
    const lastLoaded = useLastLoaded(data, [])

    data.value = ['first']
    await nextTick()
    expect(lastLoaded.value).toEqual(['first'])

    data.value = ['second']
    await nextTick()
    expect(lastLoaded.value).toEqual(['second'])
  })

  it('should keep the last load when a reload fails', async () => {
    const data = ref<string[] | null | undefined>(['loaded'])
    const lastLoaded = useLastLoaded(data, [])

    data.value = null
    await nextTick()

    expect(lastLoaded.value).toEqual(['loaded'])
  })

  it('should take a list that came back empty', async () => {
    const data = ref<string[] | null | undefined>(['loaded'])
    const lastLoaded = useLastLoaded(data, [])

    data.value = []
    await nextTick()

    expect(lastLoaded.value).toEqual([])
  })

  it('should let the caller change what is shown until the next load', async () => {
    const data = ref<string[] | null | undefined>(['loaded'])
    const lastLoaded = useLastLoaded(data, [])

    lastLoaded.value = []
    data.value = null
    await nextTick()
    expect(lastLoaded.value).toEqual([])

    data.value = ['reloaded']
    await nextTick()
    expect(lastLoaded.value).toEqual(['reloaded'])
  })
})
