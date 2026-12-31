import { describe, expect, it } from 'vitest'
import { Readable } from 'node:stream'
import {
  AUDIT_CHANGE_MAX_LENGTH,
  findTargetId,
  isAudited,
  readAnswerId,
  REDACTED,
  summarizeChange,
} from './summarizeChange'

describe('summarizeChange', () => {
  it('redacts secrets at any depth', () => {
    const summary = summarizeChange({
      username: 'a',
      password: 'x',
      currentPassword: 'c',
      newPassword: 'n',
      profile: { newPassword: 'y' },
      subs: [{ keys: { p256dh: 'k', auth: 'z' } }],
    })
    expect(JSON.parse(summary!)).toEqual({
      username: 'a',
      password: REDACTED,
      currentPassword: REDACTED,
      newPassword: REDACTED,
      profile: { newPassword: REDACTED },
      subs: [{ keys: REDACTED }],
    })
    expect(summarizeChange({ auth: 'z', x: { auth: 'z' } })).toBe(
      JSON.stringify({ auth: REDACTED, x: { auth: REDACTED } }),
    )
  })

  it('redacts the keys the route names as secret', () => {
    const summary = summarizeChange(
      { name: 'Discord', url: 'https://discord.com/api/webhooks/1/abcd' },
      { previous: { url: 'https://example.com/old' } },
      ['url'],
    )

    expect(JSON.parse(summary ?? '{}')).toEqual({
      name: 'Discord',
      url: REDACTED,
      previous: { url: REDACTED },
    })
  })

  it('keeps the mustChangePassword flag', () => {
    expect(summarizeChange({ mustChangePassword: true, password: 'x' })).toBe(
      JSON.stringify({ mustChangePassword: true, password: REDACTED }),
    )
  })

  it('keeps a card uid in full', () => {
    expect(summarizeChange({ uid: '04:A2:2B:1C' })).toBe(
      JSON.stringify({ uid: '04:A2:2B:1C' }),
    )
  })

  it('summarizes a multipart body by filename and field values', () => {
    const filePart: Record<string, unknown> = {
      type: 'file',
      fieldname: 'file',
      filename: 'a.png',
      file: Readable.from([]),
    }
    const fieldPart: Record<string, unknown> = { type: 'field', value: 'x' }
    const fields = { file: filePart, name: fieldPart }
    filePart.fields = fields
    fieldPart.fields = fields
    expect(JSON.parse(summarizeChange(fields)!)).toEqual({
      file: 'a.png',
      name: 'x',
    })
  })

  it('lets the explicit change win over the body', () => {
    const summary = summarizeChange(
      { status: 'ready', note: 'n' },
      { status: { from: 'open', to: 'ready' } },
    )
    expect(JSON.parse(summary!)).toEqual({
      status: { from: 'open', to: 'ready' },
      note: 'n',
    })
  })

  it('cuts a long body to 2000 characters ending with …', () => {
    const summary = summarizeChange({ text: 'a'.repeat(5000) })!
    expect(summary).toHaveLength(AUDIT_CHANGE_MAX_LENGTH)
    expect(summary.endsWith('…')).toBe(true)
  })

  it('never cuts the explicit change', () => {
    const bookings = Array.from({ length: 100 }, (_, i) => ({
      userId: i,
      amount: -5,
      balance: { from: 10, to: 5 },
    }))
    const summary = summarizeChange({ text: 'a'.repeat(5000) }, { bookings })!
    expect(summary.length).toBeGreaterThan(AUDIT_CHANGE_MAX_LENGTH)
    const parsed = JSON.parse(summary) as {
      bookings: unknown[]
      body: string
      text?: string
    }
    expect(parsed.bookings).toHaveLength(100)
    expect(parsed.body).toBe('…')
    expect(parsed.text).toBeUndefined()
  })

  it('redacts secrets in the explicit change without cutting it', () => {
    const bookings = Array.from({ length: 30 }, (_, i) => ({ userId: i }))
    const parsed = JSON.parse(
      summarizeChange(
        {},
        { token: 'abc', nested: { newPassword: 'x' }, bookings },
      )!,
    ) as {
      token: string
      nested: { newPassword: string }
      bookings: unknown[]
    }
    expect(parsed.token).toBe(REDACTED)
    expect(parsed.nested.newPassword).toBe(REDACTED)
    expect(parsed.bookings).toHaveLength(30)
  })

  it('shows an invalid date as null instead of throwing', () => {
    const parsed = JSON.parse(
      summarizeChange({ at: new Date('nope'), on: new Date(0) })!,
    ) as unknown
    expect(parsed).toEqual({ at: null, on: '1970-01-01T00:00:00.000Z' })
  })

  it('keeps an array body as a capped array', () => {
    const body = Array.from({ length: 25 }, (_, i) => ({ id: i }))
    const parsed = JSON.parse(summarizeChange(body)!) as unknown[]
    expect(parsed).toHaveLength(21)
    expect(parsed[0]).toEqual({ id: 0 })
    expect(parsed[20]).toBe('…+5')
  })

  it('puts an array body beside the explicit change under body', () => {
    const parsed = JSON.parse(
      summarizeChange([{ id: 1 }], { note: 'n' })!,
    ) as unknown
    expect(parsed).toEqual({ body: [{ id: 1 }], note: 'n' })
  })

  it('caps an array at 20 entries', () => {
    const parsed = JSON.parse(
      summarizeChange({ ids: Array.from({ length: 25 }, (_, i) => i) })!,
    ) as { ids: unknown[] }
    expect(parsed.ids).toHaveLength(21)
    expect(parsed.ids[20]).toBe('…+5')
  })

  it('is null without body and change', () => {
    expect(summarizeChange(undefined)).toBeNull()
    expect(summarizeChange(null)).toBeNull()
    expect(summarizeChange({})).toBeNull()
    expect(summarizeChange({}, {})).toBeNull()
  })

  it('survives a cycle', () => {
    const body: Record<string, unknown> = { a: 1 }
    body.self = body
    expect(typeof summarizeChange(body)).toBe('string')
  })
})

describe('findTargetId', () => {
  it('finds the target in id, then a param ending in Id, then the answer', () => {
    expect(findTargetId({ id: 4, userId: 5 }, 9)).toBe(4)
    expect(findTargetId({ userId: 5 }, 9)).toBe(5)
    expect(findTargetId({ name: 'x' }, 9)).toBe(9)
    expect(findTargetId(undefined, null)).toBeNull()
    expect(findTargetId({}, null)).toBeNull()
  })
})

describe('readAnswerId', () => {
  it('reads the id only from a small JSON answer', () => {
    expect(readAnswerId('{"id":7,"name":"x"}')).toBe(7)
    expect(readAnswerId('not json')).toBeNull()
    expect(readAnswerId(Buffer.from('{"id":7}'))).toBeNull()
    expect(readAnswerId('[{"id":7}]')).toBeNull()
    expect(readAnswerId('{"id":"7"}')).toBeNull()
    expect(
      readAnswerId(`{"id":7,"text":"${'a'.repeat(64 * 1024)}"}`),
    ).toBeNull()
  })
})

describe('isAudited', () => {
  it.each([
    ['PUT', { isPermissionNeeded: true }, true],
    ['GET', { isPermissionNeeded: true }, false],
    ['DELETE', { isPermissionNeeded: true, audit: false }, false],
    ['GET', { isPermissionNeeded: true, audit: true }, true],
    ['POST', { isPermissionNeeded: false }, false],
    ['POST', {}, false],
  ])('%s %j is %s', (method, config, expected) => {
    expect(isAudited(method, config)).toBe(expected)
  })
})
