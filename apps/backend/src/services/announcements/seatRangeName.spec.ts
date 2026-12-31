import { describe, expect, it } from 'vitest'
import { elementTargetName, seatRangeName } from './seatRangeName'

describe('seatRangeName', () => {
  it('should join the lowest and the highest label in natural order', () => {
    expect(seatRangeName(['C10', 'C2', 'C1'])).toBe('C1–C10')
  })

  it('should give a single label alone', () => {
    expect(seatRangeName(['A1'])).toBe('A1')
  })

  it('should give nothing for no seats', () => {
    expect(seatRangeName([])).toBe('')
  })
})

describe('elementTargetName', () => {
  it('should prefer the label, then the seats, then the id', () => {
    expect(elementTargetName({ id: 4, label: 'Front' }, ['A1', 'A2'])).toBe(
      'Front',
    )
    expect(elementTargetName({ id: 4, label: '' }, ['A2', 'A1'])).toBe('A1–A2')
    expect(elementTargetName({ id: 4, label: '' }, [])).toBe('#4')
  })
})
