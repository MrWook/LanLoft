/* eslint-disable vue/one-component-per-file -- test stubs and wrappers */
import { defineComponent, h, Suspense } from 'vue'
import { vi } from 'vitest'
import { render, type RenderOptions } from '@testing-library/vue'
import { flushPromises } from '@vue/test-utils'
import { createVuetify, type VuetifyOptions } from 'vuetify'
import icons from '~~/config/vuetifyIcons'
import LayoutWidget from '~/components/layout/Widget/LayoutWidget.vue'
import LayoutWidgetForm from '~/components/layout/Widget/LayoutWidgetForm.vue'
import LayoutWidgetPageHeader from '~/components/layout/Widget/LayoutWidgetPageHeader.vue'

// Nuxt's components, without the router or the client/server split
const nuxtStubs = {
  NuxtLink: defineComponent({
    props: { to: { type: String, default: '' } },
    setup:
      (props, { slots }) =>
      () =>
        h('a', { href: props.to }, slots),
  }),
  ClientOnly: defineComponent({
    setup:
      (_, { slots }) =>
      () =>
        slots.default?.(),
  }),
}

// Renders with Vuetify installed (without the app's `ssr: true`, pass `vuetify: { ssr: true }` where that matters,
// e.g. for useDisplay().ssr), $t returning the translation key, $d the
// format and the date in UTC, $n the format and the number, and the components
// Nuxt auto-imports that the components use without importing
export default function renderComponent<Component>(
  component: Component,
  options: RenderOptions<Component> & { vuetify?: VuetifyOptions } = {},
) {
  const { vuetify, ...renderOptions } = options
  return render(component, {
    ...renderOptions,
    global: {
      ...options.global,
      plugins: [
        createVuetify({ icons, ...vuetify }),
        ...(options.global?.plugins ?? []),
      ],
      components: {
        LayoutWidget,
        LayoutWidgetForm,
        LayoutWidgetPageHeader,
        ...options.global?.components,
      },
      mocks: {
        $t: (key: string) => key,
        $d: (date: Date, format: string) => `${format} ${date.toISOString()}`,
        // $n(250 / 100, 'currency') is 'currency 2.5'
        $n: (value: number, format: string) => `${format} ${value}`,
        ...options.global?.mocks,
      },
      stubs: {
        ...nuxtStubs,
        // the specs only pass stubs as an object
        // eslint-disable-next-line @typescript-eslint/no-misused-spread
        ...options.global?.stubs,
      },
    },
  })
}

// For components with an async setup (e.g. `await useAsyncData(...)`) or async
// children, which only render inside <Suspense>. Props and listeners are passed through, so
// check emits with `onEventName: vi.fn()` props instead of `emitted()`.
export async function renderAsyncComponent<Component>(
  component: Component,
  options: RenderOptions<Component> = {},
) {
  const SuspenseWrapper = defineComponent({
    inheritAttrs: false,
    setup:
      (_, { attrs, slots }) =>
      () =>
        // Suspense inserts the resolved component into the element it was
        // mounted in, and Testing Library swaps the mount element right after
        // mounting, so it needs an element of its own
        h('div', [
          h(Suspense, null, {
            default: () => h(component as never, attrs, slots),
          }),
        ]),
  })
  const result = renderComponent(
    SuspenseWrapper,
    options as RenderOptions<typeof SuspenseWrapper>,
  )
  await flushPromises()
  // async children (defineAsyncComponent) keep the Suspense pending until their import resolved
  await vi.dynamicImportSettled()
  await flushPromises()
  return result
}
