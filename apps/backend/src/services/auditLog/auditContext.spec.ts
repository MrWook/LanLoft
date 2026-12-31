import { describe, expect, it } from 'vitest'
import type { FastifyRequest } from 'fastify'
import { auditRequest, readAudit, setAnswerId } from './auditContext'

const makeRequest = () => ({}) as FastifyRequest

describe('auditContext', () => {
  it('reads nothing from an untouched request', () => {
    expect(readAudit(makeRequest())).toBeUndefined()
  })

  it('auditRequest merges and marks the request as forced', () => {
    const request = makeRequest()
    auditRequest(request, { targetId: 3, change: { a: 1 } })
    auditRequest(request, { scope: 'staff', change: { b: 2 } })
    expect(readAudit(request)).toEqual({
      targetId: 3,
      scope: 'staff',
      change: { a: 1, b: 2 },
      isForced: true,
      answerId: null,
    })
  })

  it('forces a row without any detail', () => {
    const request = makeRequest()
    auditRequest(request)
    expect(readAudit(request)?.isForced).toBe(true)
  })

  it('keeps the answer id without forcing the request', () => {
    const request = makeRequest()
    setAnswerId(request, 12)
    expect(readAudit(request)).toMatchObject({
      isForced: false,
      answerId: 12,
    })
  })

  it('keeps the requests apart', () => {
    const a = makeRequest()
    auditRequest(a, { targetId: 1 })
    expect(readAudit(makeRequest())).toBeUndefined()
  })
})
