import translationsDe from '~~/apps/i18n/locales/de.json'

export default {
  globalInjection: true,
  locales: [
    {
      code: 'de',
      iso: 'de-DE',
    },
    {
      code: 'en',
      iso: 'en-US',
    },
  ],
  locale: 'de',
  fallbackLocale: 'de',
  messages: {
    de: translationsDe,
  },
  datetimeFormats: {
    de: {
      weekDay: {
        weekday: 'long',
      },
      dateDay: {
        year: 'numeric',
        month: 'numeric',
        day: 'numeric',
      },
      dateDayTime: {
        year: 'numeric',
        month: 'numeric',
        day: 'numeric',
        hour: 'numeric',
        minute: 'numeric',
      },
    },
    en: {
      weekDay: {
        weekday: 'long',
      },
      dateDay: {
        year: 'numeric',
        month: 'numeric',
        day: 'numeric',
      },
      dateDayTime: {
        year: 'numeric',
        month: 'numeric',
        day: 'numeric',
        hour: 'numeric',
        minute: 'numeric',
      },
    },
  },
  numberFormats: {
    de: {
      currency: {
        style: 'currency',
        currency: 'EUR',
        currencyDisplay: 'symbol',
      },
    },
    en: {
      currency: {
        style: 'currency',
        currency: 'EUR',
        currencyDisplay: 'symbol',
      },
    },
  },
}
