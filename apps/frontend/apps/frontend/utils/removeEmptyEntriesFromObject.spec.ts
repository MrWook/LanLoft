import { describe, expect, it } from 'vitest'
import removeEmptyEntriesFromObject from './removeEmptyEntriesFromObject'

describe('removeEmptyEntriesFromObject', () => {
  it('should remove null and empty string entries by default', () => {
    const nested = { inner: null }

    const result = removeEmptyEntriesFromObject({
      name: 'LanLoft',
      description: '',
      image: null,
      count: 0,
      isActive: false,
      nested,
    })

    expect(result).toStrictEqual({
      name: 'LanLoft',
      count: 0,
      isActive: false,
      nested,
    })
  })

  it('should keep only the entries matching a custom predicate', () => {
    const result = removeEmptyEntriesFromObject(
      { id: 1, name: 'LanLoft', port: 27015 },
      (value) => typeof value === 'number',
    )

    expect(result).toStrictEqual({ id: 1, port: 27015 })
  })

  it('should not change the given object', () => {
    const input = { name: 'LanLoft', description: '' }

    removeEmptyEntriesFromObject(input)

    expect(input).toStrictEqual({ name: 'LanLoft', description: '' })
  })
})
