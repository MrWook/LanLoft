import { Value } from 'typebox/value'
import { describe, expect, it } from 'vitest'
import {
  agentReportBodySchema,
  type AgentReportBody,
} from './agentReport.schema'

const result: AgentReportBody['results'][number] = {
  serverId: 1,
  gamedigId: 'counterstrike2',
  ip: '10.0.0.1',
  port: '27015',
  online: true,
  name: 'LAN',
  map: 'de_dust2',
  maxPlayers: 10,
  players: [{ name: 'P' }],
  bots: [],
}

const check = (changes: Partial<AgentReportBody['results'][number]>) =>
  Value.Check(agentReportBodySchema, { results: [{ ...result, ...changes }] })

describe('agentReportBodySchema', () => {
  it('takes a long name and map, which the route cuts to the column', () => {
    expect(check({ name: 'n'.repeat(300), map: 'm'.repeat(300) })).toBe(true)
  })

  it('takes a result within the limits', () => {
    expect(check({})).toBe(true)
    expect(check({ port: '' })).toBe(true)
    expect(
      check({
        gamedigId: 'g'.repeat(191),
        ip: 'i'.repeat(191),
        players: Array.from({ length: 256 }, () => ({ name: 'P' })),
      }),
    ).toBe(true)
  })

  it.each([
    ['players', { players: Array.from({ length: 257 }, () => ({})) }],
    ['bots', { bots: Array.from({ length: 257 }, () => ({})) }],
    ['a gamedigId', { gamedigId: 'g'.repeat(192) }],
    ['an ip', { ip: 'i'.repeat(192) }],
    ['a port', { port: '1'.repeat(200) }],
  ])('refuses too many or too long %s', (_field, changes) => {
    expect(check(changes)).toBe(false)
  })
})
