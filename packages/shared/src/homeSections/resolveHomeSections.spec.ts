import { describe, expect, it } from 'vitest'
import {
  HOME_SECTIONS,
  type HomeSection,
} from '../api/admin/settings/settingsTypes'
import {
  completeOrder,
  parseHomeSections,
  resolveHomeSections,
} from './resolveHomeSections'

describe('parseHomeSections', () => {
  it.each([undefined, ''])('gives the default order for %j', (value) => {
    expect(parseHomeSections(value)).toEqual([...HOME_SECTIONS])
  })

  it('drops unknown names and doubles and completes the rest', () => {
    const result = parseHomeSections('rules,nowNext,bogus,rules')

    expect(result.slice(0, 2)).toEqual(['rules', 'nowNext'])
    expect(result).not.toContain('bogus')
    expect(result.filter((section) => section === 'rules')).toHaveLength(1)
    expect([...result].sort()).toEqual([...HOME_SECTIONS].sort())
  })
})

describe('completeOrder', () => {
  it('puts a missing section after its nearest preceding neighbour', () => {
    const result = completeOrder(['rules', 'nowNext'], HOME_SECTIONS)

    expect(result.indexOf('weekend')).toBe(result.indexOf('nowNext') + 1)
  })

  it('puts a section with no preceding one in the order first', () => {
    const result = completeOrder(['weekend', 'rules'], HOME_SECTIONS)

    expect(result.at(0)).toBe('nowNext')
  })
})

describe('resolveHomeSections', () => {
  it('gives the default for no own order and nothing hidden', () => {
    expect(
      resolveHomeSections(HOME_SECTIONS, { order: null, hiddenSections: [] }),
    ).toEqual([...HOME_SECTIONS])
  })

  it('follows a changed default order without an own order', () => {
    const defaultOrder: HomeSection[] = [...HOME_SECTIONS].reverse()

    expect(
      resolveHomeSections(defaultOrder, { order: null, hiddenSections: [] }),
    ).toEqual(defaultOrder)
  })

  it('places a section the own order lacks after its default neighbour', () => {
    const order = HOME_SECTIONS.filter(
      (section) => section !== 'gameInformation',
    )

    const result = resolveHomeSections(HOME_SECTIONS, {
      order,
      hiddenSections: [],
    })

    expect(result.indexOf('gameInformation')).toBe(result.indexOf('server') + 1)
  })

  it('removes the hidden sections', () => {
    const result = resolveHomeSections(HOME_SECTIONS, {
      order: null,
      hiddenSections: ['faq', 'firstSteps'],
    })

    expect(result).not.toContain('faq')
    expect(result).not.toContain('firstSteps')
    expect(result).toHaveLength(HOME_SECTIONS.length - 2)
  })

  it('gives nothing when all are hidden', () => {
    expect(
      resolveHomeSections(HOME_SECTIONS, {
        order: null,
        hiddenSections: [...HOME_SECTIONS],
      }),
    ).toEqual([])
  })
})
