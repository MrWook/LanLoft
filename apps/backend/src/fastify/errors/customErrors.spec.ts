import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { ErrorCodes, errors } from './customErrors'

const readLocale = (locale: string): { fetch: { errors: object } } =>
  JSON.parse(
    readFileSync(
      path.join(__dirname, `../../../../frontend/i18n/locales/${locale}.json`),
      'utf8',
    ),
  ) as { fetch: { errors: object } }

describe('customErrors', () => {
  it('should define exactly one error per error code', () => {
    expect(Object.keys(errors).sort()).toEqual(Object.values(ErrorCodes).sort())
  })

  it('should define the not found error as 404', () => {
    expect(errors[ErrorCodes.notFound]).toEqual({
      message: 'Page not found',
      httpCode: 404,
    })
  })

  // the frontend shows fetch.errors.<code> and falls back to a generic message without it
  it.each(['de', 'en'])(
    'should have a %s translation for every error code',
    (locale) => {
      const translated = Object.keys(readLocale(locale).fetch.errors)

      expect(
        Object.values(ErrorCodes).filter((code) => !translated.includes(code)),
      ).toEqual([])
    },
  )
})
