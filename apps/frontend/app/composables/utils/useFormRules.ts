import { useI18n } from 'vue-i18n'

// The rules of the form fields, in the language of the app. A rule runs when Vuetify validates, outside of setup, so
// the composable takes the translation function in setup and the rules use it later.
export default function useFormRules() {
  const $i18n = useI18n()

  const ruleRequire = (value: unknown) => {
    if (value || value === 0) {
      return true
    }
    return $i18n.t('form.validation.required')
  }

  // For a text field, where spaces and line breaks alone are no entry.
  const ruleFilled = (value: string) => {
    if (value.trim().length > 0) {
      return true
    }
    return $i18n.t('form.validation.required')
  }

  // an empty value is left to ruleRequire, so the rule fits an optional field as well
  const ruleMinLength = (minLength: number) => {
    return (value: string) => {
      if (!value || value.length >= minLength) {
        return true
      }
      return $i18n.t('form.validation.minLength', { minLength })
    }
  }

  // the backend refuses a longer value, as its column holds no more
  const ruleMaxLength = (maxLength: number) => {
    return (value: string) => {
      if (value.length <= maxLength) {
        return true
      }
      return $i18n.t('form.validation.maxLength', { maxLength })
    }
  }

  // The value comes from a datetime-local input, which is in the device's zone, so the date it names is as well.
  const ruleMinDate = (minDate: Date) => {
    return (value: string) => {
      const date = new Date(value).getTime()
      if (date >= minDate.getTime()) {
        return true
      }
      return $i18n.t('form.validation.minDate', {
        date: $i18n.d(minDate, 'dateDayTime'),
      })
    }
  }

  return { ruleRequire, ruleFilled, ruleMinLength, ruleMaxLength, ruleMinDate }
}
