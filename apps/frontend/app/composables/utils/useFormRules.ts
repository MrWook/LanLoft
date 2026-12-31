import { useI18n } from 'vue-i18n'
import { USERNAME_PATTERN } from '@repo/shared/src/api/admin/users/createUser.schema'
import useTimeZone from '~/composables/useTimeZone'
import { fromDateTimeField } from '~/utils/wallClock'

const usernamePattern = new RegExp(USERNAME_PATTERN, 'u')

// The rules of the form fields, in the language of the app. A rule runs when Vuetify validates, outside of setup, so
// the composable takes the translation function in setup and the rules use it later.
export default function useFormRules() {
  const $i18n = useI18n()
  const { timeZone } = useTimeZone()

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

  // The backend refuses a username with a character that doesn't show (a control or format character, a line break),
  // which this rule names before the request instead of a generic error after it. An empty value is left to ruleFilled.
  const ruleUsername = (value: string) => {
    if (!value || usernamePattern.test(value)) {
      return true
    }
    return $i18n.t('form.validation.username')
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

  // The value comes from a datetime-local input, which knows no zone: it is a wall clock of the party's zone, like
  // every date the app shows, whatever zone the device is set to.
  const ruleMinDate = (minDate: Date) => {
    return (value: string) => {
      const date = fromDateTimeField(value, timeZone.value).getTime()
      if (date >= minDate.getTime()) {
        return true
      }
      return $i18n.t('form.validation.minDate', {
        date: $i18n.d(minDate, 'dateDayTime'),
      })
    }
  }

  return {
    ruleRequire,
    ruleFilled,
    ruleUsername,
    ruleMinLength,
    ruleMaxLength,
    ruleMinDate,
  }
}
