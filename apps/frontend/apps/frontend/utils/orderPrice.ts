// The admin types a price in euros, the catalog keeps whole cents

// Cents for euros with at most two decimals, e.g. "2.5" is 250; null for anything else. A number field always hands over
// a dot as the decimal separator, whatever the language of the browser.
export function parsePriceInput(value: string): number | null {
  const text = value.trim()
  return /^\d+(\.\d{1,2})?$/.test(text) ? Math.round(Number(text) * 100) : null
}

// The euros of a price in cents for the field, e.g. 250 is "2.50"
export function formatPriceInput(cents: number): string {
  return (cents / 100).toFixed(2)
}
