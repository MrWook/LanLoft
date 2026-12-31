import {
  HOME_SECTIONS,
  isHomeSection,
  type HomeSection,
} from '../api/admin/settings/settingsTypes'

export interface HomeLayout {
  // null follows the party's default order
  order: HomeSection[] | null
  hiddenSections: HomeSection[]
}

// Puts each section of the reference that the order lacks after the last section of the order that precedes it in the
// reference, or first when none does, so a section added later lands next to its neighbour.
export const completeOrder = (
  order: readonly HomeSection[],
  reference: readonly HomeSection[],
): HomeSection[] => {
  const result = [...order]
  reference.forEach((section, index) => {
    if (result.includes(section)) {
      return
    }
    const preceding = reference
      .slice(0, index)
      .filter((candidate) => result.includes(candidate))
      .at(-1)
    const position = preceding === undefined ? 0 : result.indexOf(preceding) + 1
    result.splice(position, 0, section)
  })
  return result
}

// The setting holds the ids comma separated; a name that is unknown or doubled is dropped and a missing one added.
export const parseHomeSections = (value: string | undefined): HomeSection[] => {
  const names = (value ?? '')
    .split(',')
    .map((name) => name.trim())
    .filter(isHomeSection)
  return completeOrder([...new Set(names)], HOME_SECTIONS)
}

export const resolveHomeSections = (
  defaultOrder: readonly HomeSection[],
  layout: HomeLayout,
): HomeSection[] =>
  completeOrder(layout.order ?? defaultOrder, defaultOrder).filter(
    (section) => !layout.hiddenSections.includes(section),
  )
