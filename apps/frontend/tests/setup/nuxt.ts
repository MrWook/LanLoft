import {
  computed,
  onBeforeUnmount,
  onMounted,
  onServerPrefetch,
  reactive,
  readonly,
  ref,
  shallowRef,
  toRefs,
  useSlots,
  useTemplateRef,
  watch,
  type Ref,
} from 'vue'
import { afterEach, beforeEach, vi } from 'vitest'
import {
  useDocumentVisibility,
  useElementSize,
  useEventListener,
  useIntervalFn,
  useNow,
  useTimeoutPoll,
} from '@vueuse/core'
import { createFakeLiveUpdates } from '../utils/liveUpdates'

// The specs import the files directly instead of running Nuxt, so everything
// Nuxt auto-imports has to exist as a global.

// Needed while importing (e.g. the module state of useToast or the default
// export of a middleware), so these stay for the whole run.
Object.assign(globalThis, {
  computed,
  onBeforeUnmount,
  onMounted,
  onServerPrefetch,
  reactive,
  readonly,
  ref,
  shallowRef,
  toRefs,
  useSlots,
  useTemplateRef,
  watch,
  // auto-imported by @vueuse/nuxt
  useDocumentVisibility,
  useElementSize,
  useEventListener,
  useIntervalFn,
  useNow,
  useTimeoutPoll,
  defineNuxtPlugin: <Plugin>(plugin: Plugin) => plugin,
  defineNitroPlugin: <Plugin>(plugin: Plugin) => plugin,
  defineNuxtRouteMiddleware: <Middleware>(middleware: Middleware) => middleware,
})

// A few components import useI18n from vue-i18n instead of the auto-import
vi.mock('vue-i18n', () => ({
  useI18n: () => useI18n(),
}))

// Fresh fakes for every test. Change them through the globals inside a test,
// e.g. vi.mocked(useRequestHeaders).mockReturnValue(...),
// vi.spyOn(useNuxtApp().$i18n, 'te').mockReturnValue(true) or
// useRuntimeConfig().public.apiUrl = '...' or useRoute().params.slug = '...'.
beforeEach(() => {
  const states = new Map<string, Ref>()
  // Returns the key, so specs assert on the translation keys, and the format
  // and the value for n and d, like the $n and $d of renderComponent
  const i18n = {
    t: vi.fn((key: string) => key),
    n: vi.fn((value: number, format: string) => `${format} ${value}`),
    d: vi.fn((date: Date, format: string) => `${format} ${date.toISOString()}`),
    te: vi.fn((_key: string) => false),
    locale: ref('de'),
  }
  const runtimeConfig = {
    apiUrl: 'http://backend:3000',
    public: {
      apiUrl: 'http://localhost:3000',
      publicUrl: 'http://localhost:3000/public',
      imageUrl: 'http://localhost:3000/public/images',
      imageNotFound: '/image-not-found.png',
    },
  }
  const nuxtApp = {
    $i18n: i18n,
    // disconnected, change it with tests/utils/liveUpdates.ts
    $liveUpdates: createFakeLiveUpdates(),
    runWithContext: <Result>(callback: () => Result) => callback(),
  }
  const route = reactive({
    path: '/',
    fullPath: '/',
    params: {},
    query: {},
    hash: '',
  })

  vi.stubGlobal('useState', (key: string, init?: () => unknown) => {
    if (!states.has(key)) {
      states.set(key, ref(init?.()))
    }
    return states.get(key)
  })
  vi.stubGlobal(
    'useCookie',
    (key: string, options?: { default?: () => unknown }) => {
      const stateKey = `cookie:${key}`
      if (!states.has(stateKey)) {
        states.set(stateKey, ref(options?.default?.()))
      }
      return states.get(stateKey)
    },
  )
  vi.stubGlobal('useRuntimeConfig', () => runtimeConfig)
  vi.stubGlobal('useNuxtApp', () => nuxtApp)
  vi.stubGlobal('useI18n', () => i18n)
  vi.stubGlobal(
    'useRequestHeaders',
    vi.fn(() => ({})),
  )
  // undefined like in the browser, a spec of the server returns an event
  vi.stubGlobal(
    'useRequestEvent',
    vi.fn(() => undefined),
  )
  vi.stubGlobal('$fetch', vi.fn())
  // Runs the handler right away, mock the api composable the handler calls. Like Nuxt's, the result is a promise that
  // carries its refs at once, so a composable can register its refreshes before it awaits the first load.
  vi.stubGlobal(
    'useAsyncData',
    vi.fn((_key: string, handler: () => Promise<unknown>) => {
      const data = ref<unknown>(undefined)
      const asyncData = {
        data,
        status: ref('success'),
        refresh: vi.fn(async () => {
          data.value = await handler()
        }),
      }
      const loaded = handler().then((response) => {
        data.value = response
        return asyncData
      })
      return Object.assign(loaded, asyncData)
    }),
  )
  vi.stubGlobal('useHead', vi.fn())
  // a compiler macro in Nuxt, which the layout of a page is read from
  vi.stubGlobal('definePageMeta', vi.fn())
  vi.stubGlobal('useRoute', () => route)
  // the same route, so a spec sets it once through useRoute()
  vi.stubGlobal('useRouter', () => ({ currentRoute: computed(() => route) }))
  vi.stubGlobal('navigateTo', vi.fn())
  // a spec runs the guard it registered: vi.mocked(onBeforeRouteLeave).mock.calls
  vi.stubGlobal('onBeforeRouteLeave', vi.fn())
  vi.stubGlobal('abortNavigation', vi.fn())
  // the error the error page shows, none while a page shows
  const shownError = ref<Error | undefined>()
  vi.stubGlobal('useError', () => shownError)
  vi.stubGlobal(
    'clearError',
    vi.fn(() => {
      shownError.value = undefined
      return Promise.resolve()
    }),
  )
  vi.stubGlobal('reloadNuxtApp', vi.fn())
  // a spec runs the callback it registered: vi.mocked(onNuxtReady).mock.calls
  vi.stubGlobal('onNuxtReady', vi.fn())
  vi.stubGlobal('refreshNuxtData', vi.fn())
  vi.stubGlobal(
    'createError',
    vi.fn((input: { statusCode: number; statusMessage?: string }) =>
      Object.assign(new Error(input.statusMessage), input),
    ),
  )
})

afterEach(() => {
  vi.unstubAllGlobals()
})
