export default defineI18nConfig(() => {
  return {
    legacy: false,
    globalInjection: true,
    lazy: false,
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
    datetimeFormats: {
      de: {
        weekDay: {
          weekday: 'long',
        },
        weekDayShort: {
          weekday: 'short',
        },
        dayHeading: {
          weekday: 'long',
          day: 'numeric',
          month: 'long',
        },
        dateDay: {
          year: 'numeric',
          month: 'numeric',
          day: 'numeric',
        },
        time: {
          hour: 'numeric',
          minute: 'numeric',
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
        weekDayShort: {
          weekday: 'short',
        },
        dayHeading: {
          weekday: 'long',
          day: 'numeric',
          month: 'long',
        },
        dateDay: {
          year: 'numeric',
          month: 'numeric',
          day: 'numeric',
        },
        time: {
          hour: 'numeric',
          minute: 'numeric',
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
})
