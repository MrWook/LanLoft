// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import useOverlayOptions from './useOverlayOptions'

const withQuery = (query: Record<string, string | string[]>) => {
  Object.assign(useRoute().query, query)
  return useOverlayOptions()
}

describe('useOverlayOptions', () => {
  it('defaults to the dark theme, the normal size and no accent', () => {
    const { scale, theme, accent } = withQuery({})

    expect(scale.value).toBe(1)
    expect(theme.value).toBe('dark')
    expect(accent.value).toBeNull()
  })

  it('reads the scale, the theme and the accent from the address', () => {
    const { scale, theme, accent } = withQuery({
      scale: '1.5',
      theme: 'light',
      accent: 'ff8800',
    })

    expect(scale.value).toBe(1.5)
    expect(theme.value).toBe('light')
    expect(accent.value).toBe('#ff8800')
  })

  it('falls back on an invalid accent and scale', () => {
    const { scale, theme, accent } = withQuery({
      scale: 'big',
      theme: 'purple',
      accent: 'red',
    })

    expect(scale.value).toBe(1)
    expect(theme.value).toBe('dark')
    expect(accent.value).toBeNull()
  })

  it.each([
    ['accent', '#ff8800'],
    ['accent', 'ff88'],
    ['accent', 'ff8800aa'],
    ['accent', 'gg8800'],
  ])('refuses the accent %s=%s', (key, value) => {
    expect(withQuery({ [key]: value }).accent.value).toBeNull()
  })

  it.each([
    ['0.1', 0.5],
    ['9', 3],
    ['-2', 0.5],
    ['', 1],
    ['Infinity', 1],
  ])('keeps the scale %s within its limits', (value, expected) => {
    expect(withQuery({ scale: value }).scale.value).toBe(expected)
  })

  it('takes the first of a repeated parameter and follows the address', () => {
    const { scale, accent } = withQuery({ scale: ['2', '3'] })
    expect(scale.value).toBe(2)

    useRoute().query.accent = '00ff00'

    expect(accent.value).toBe('#00ff00')
  })
})
