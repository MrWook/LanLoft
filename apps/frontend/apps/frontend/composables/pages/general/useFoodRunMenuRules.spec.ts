import { describe, expect, it } from 'vitest'
import useFoodRunMenuRules from './useFoodRunMenuRules'

describe('useFoodRunMenuRules', () => {
  it('should refuse a name of only spaces', () => {
    const { ruleRequireText } = useFoodRunMenuRules()

    expect(ruleRequireText('  ')).toBe('form.validation.required')
    expect(ruleRequireText(' Salami ')).toBe(true)
  })

  it('should take a price typed with a comma and refuse anything else', () => {
    const { rulePrice } = useFoodRunMenuRules()

    expect(rulePrice('9,50')).toBe(true)
    expect(rulePrice('9,505')).toBe('pages.foodRuns.dialog.priceInvalid')
  })
})
