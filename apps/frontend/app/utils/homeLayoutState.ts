import type { HomeLayout } from '@repo/shared/src/homeSections/resolveHomeSections'

export const defaultHomeLayout = (): HomeLayout => ({
  order: null,
  hiddenSections: [],
})

// The layout the page shows and the user it was loaded for, so a viewer never sees the layout of the previous one.
export const useHomeLayoutState = () => ({
  layout: useState<HomeLayout>('homeLayout', defaultHomeLayout),
  loadedFor: useState<number | null>('homeLayout:loadedFor', () => null),
  // The user whose layout is being requested, so the callers on one page (the home page and its First steps) that
  // load at the same time, or after the same login, request it once.
  loadingFor: useState<number | null>('homeLayout:loadingFor', () => null),
  // The user whose layout could not be loaded. The page then shows the default order, which must not be saved over the
  // stored layout, so a change waits for a load that succeeds.
  loadFailedFor: useState<number | null>(
    'homeLayout:loadFailedFor',
    () => null,
  ),
})

// Takes the refs of useHomeLayoutState, which a caller captures in its setup: useState needs the Nuxt context, which
// is gone on the server after the first await.
export const resetHomeLayoutState = ({
  layout,
  loadedFor,
  loadingFor,
  loadFailedFor,
}: ReturnType<typeof useHomeLayoutState>) => {
  layout.value = defaultHomeLayout()
  loadedFor.value = null
  loadingFor.value = null
  loadFailedFor.value = null
}
