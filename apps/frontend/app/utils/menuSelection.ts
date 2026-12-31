import type { MenuRoutes } from '~/composables/useSettings'

const isString = (value: string | false): value is string => value !== false

// The keys of the active leaves, which is what the tree preselects.
export const activeMenuKeys = (routes: readonly MenuRoutes[]): string[] =>
  routes
    .flatMap((route): (string | false)[] => {
      if (route.children) {
        return activeMenuKeys(route.children)
      }
      return route.isActive ? [route.key] : [false]
    })
    .filter(isString)

// The ids of every stored active entry, parents included, as they are stored. A save that keeps the menu sends them,
// so a parent stored active without an active child stays active.
export const activeMenuIds = (routes: readonly MenuRoutes[]): number[] =>
  routes.flatMap((route) => [
    ...(route.isActive ? [route.id] : []),
    ...activeMenuIds(route.children ?? []),
  ])

// The selection differs from the stored menu, whatever the order of its keys.
export const isMenuSelectionChanged = (
  selectedKeys: readonly string[],
  routes: readonly MenuRoutes[],
): boolean => {
  const stored = new Set(activeMenuKeys(routes))
  const selected = new Set(selectedKeys)
  return (
    stored.size !== selected.size ||
    [...selected].some((key) => !stored.has(key))
  )
}

const hasSelectedChild = (
  selectedKeys: readonly string[],
  routes: readonly MenuRoutes[],
): boolean =>
  routes.some((entry) => {
    if (entry.children) {
      return (
        hasSelectedChild(selectedKeys, entry.children) ||
        selectedKeys.includes(entry.key)
      )
    }
    return selectedKeys.includes(entry.key)
  })

// The ids the edit route expects: the selected leaves, plus each parent with a selected child.
export const menuIdsToSave = (
  selectedKeys: readonly string[],
  routes: readonly MenuRoutes[],
): number[] => {
  const ids: number[] = []
  routes.forEach((entry) => {
    const isSelected = selectedKeys.includes(entry.key)

    if (!entry.children) {
      if (isSelected) {
        ids.push(entry.id)
      }
      return
    }

    if (!isSelected && hasSelectedChild(selectedKeys, entry.children)) {
      ids.push(entry.id)
    }
    ids.push(...menuIdsToSave(selectedKeys, entry.children))
  })

  return ids
}
