import type { FastifyRequest } from 'fastify'
import isCountedRange from './isCountedRange'

// The limit only keeps bots from inflating the count, so it is generous: at a LAN party every attendee of an online
// LanLoft reaches it from the address of one NAT, and the whole hall must fit into one window.
const DOWNLOAD_RATE_LIMIT = { max: 300, timeWindow: '1 minute' } as const

// A HEAD request and a range that starts later count nothing, so they do not spend the budget either: a resumed or
// segmented download sends many of them and must never get a 429 half way.
export const fileRateLimit = {
  ...DOWNLOAD_RATE_LIMIT,
  allowList: (request: FastifyRequest) =>
    request.method === 'HEAD' || !isCountedRange(request.headers.range),
}

// A link has no range, so only HEAD is spared.
export const goRateLimit = {
  ...DOWNLOAD_RATE_LIMIT,
  allowList: (request: FastifyRequest) => request.method === 'HEAD',
}
