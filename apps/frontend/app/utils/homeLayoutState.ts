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

export const resetHomeLayoutState = () => {
  const { layout, loadedFor } = useHomeLayoutState()
  layout.value = defaultHomeLayout()
  loadedFor.value = null
}
