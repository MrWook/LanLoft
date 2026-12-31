import useFormRules from '~/composables/utils/useFormRules'
import { parseTypedPrice } from '~/utils/orderPrice'

// The rules of a dish's fields, which the host's dialog and the dish dialog of the participants share. Like
// `useFormRules`, it takes the translation function in setup for the rules that run later.
export default function useFoodRunMenuRules() {
  const $i18n = useI18n()
  const { ruleRequire } = useFormRules()

  // The server refuses names of only spaces as well.
  const ruleRequireText = (value: string) => ruleRequire(value.trim())
  const rulePrice = (value: string) =>
    parseTypedPrice(value) !== null ||
    $i18n.t('pages.foodRuns.dialog.priceInvalid')

  return { ruleRequireText, rulePrice }
}
