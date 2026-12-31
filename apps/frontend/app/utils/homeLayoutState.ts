import type { HomeLayout } from '@repo/shared/src/homeSections/resolveHomeSections'

export const defaultHomeLayout = (): HomeLayout => ({
  order: null,
  hiddenSections: [],
})

// The layout the page shows and the user it was loaded for, so a viewer never sees the layout of the previous one.
export const useHomeLayoutState = () => ({
  layout: useState<HomeLayout>('homeLayout', defaultHomeLayout),
  loadedFor: useState<number | null>('homeLayout:loadedFor', () => null),
})

// Takes the refs of useHomeLayoutState, which a caller captures in its setup: useState needs the Nuxt context, which
// is gone on the server after the first await.
export const resetHomeLayoutState = ({
  layout,
  loadedFor,
}: ReturnType<typeof useHomeLayoutState>) => {
  layout.value = defaultHomeLayout()
  loadedFor.value = null
}
