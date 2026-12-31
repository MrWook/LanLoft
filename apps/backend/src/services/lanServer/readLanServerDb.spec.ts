import { statSync } from 'node:fs'
import { afterEach, describe, expect, it } from 'vitest'
import createLanServerDb from '~/tests/lanServer/createLanServerDb'
import readLanServerDb, { LanServerSchemaError } from './readLanServerDb'

describe('readLanServerDb', () => {
  const removers: (() => void)[] = []
  function create(options: Parameters<typeof createLanServerDb>[0] = {}) {
    const fixture = createLanServerDb(options)
    removers.push(fixture.remove)
    return fixture.path
  }

  afterEach(() => {
    while (removers.length > 0) removers.pop()?.()
  })

  const sessions = [1, 2, 3, 4].map((id) => ({
    id,
    endedAt: id === 1 ? null : '2026-11-26 09:00:00.5 +0000 UTC m=+1.0',
    durationSeconds: id * 10,
  }))

  it('should read players and sessions after the given id', () => {
    const path = create({ players: [{ uid: 'a', nickname: null }], sessions })

    const result = readLanServerDb(path, {
      afterSessionId: 2,
      openSessionIds: [],
      skippedSessionIds: [],
    })

    expect(result.players).toEqual([
      {
        uid: 'a',
        nickname: '',
        hostname: 'PC-1',
        ipAddress: '10.0.0.1',
        macAddress: 'aa:bb',
        cpu: 'cpu',
        gpu: 'gpu',
        ramGb: 16,
        mainboard: 'board',
        osEdition: 'Windows 11',
        firstSeen: new Date('2026-11-26T08:00:00Z'),
        lastSeen: new Date('2026-11-26T09:00:00Z'),
      },
    ])
    expect(result.sessions.map((session) => session.id)).toEqual([3, 4])
    expect(result.sessions[0]).toEqual({
      id: 3,
      uid: 'uid-1',
      gameId: 'CSGO',
      startedAt: new Date('2026-11-26T08:26:21.634Z'),
      endedAt: new Date('2026-11-26T09:00:00.500Z'),
      durationSeconds: 30,
      nextStartedAt: null,
    })
    expect(result.skippedRows).toBe(0)
  })

  it('should also read the given open session ids below it', () => {
    const path = create({ sessions })

    const result = readLanServerDb(path, {
      afterSessionId: 3,
      openSessionIds: [1],
      skippedSessionIds: [],
    })

    expect(result.sessions.map((session) => session.id)).toEqual([1, 4])
    expect(result.sessions[0].endedAt).toBeNull()
  })

  it("should give an open session the start of the player's next session", () => {
    const path = create({
      sessions: [
        { id: 1, uid: 'a', startedAt: '2026-11-26 08:00:00' },
        { id: 2, uid: 'b', startedAt: '2026-11-26 08:10:00' },
        {
          id: 3,
          uid: 'a',
          startedAt: '2026-11-26 08:20:00',
          endedAt: '2026-11-26 08:30:00',
        },
        {
          id: 4,
          uid: 'a',
          startedAt: '2026-11-26 08:40:00',
          endedAt: '2026-11-26 08:50:00',
        },
      ],
    })

    const result = readLanServerDb(path, {
      afterSessionId: 0,
      openSessionIds: [],
      skippedSessionIds: [],
    })

    expect(result.sessions.map((session) => session.nextStartedAt)).toEqual([
      new Date('2026-11-26T08:20:00Z'),
      null,
      null,
      null,
    ])
  })

  it('should give an open session the start of the session that follows it in time, whatever the id order', () => {
    const path = create({
      sessions: [
        { id: 1, uid: 'a', startedAt: '2026-11-26 08:00:00' },
        {
          id: 2,
          uid: 'a',
          startedAt: '2026-11-26 08:40:00',
          endedAt: '2026-11-26 08:50:00',
        },
        {
          id: 3,
          uid: 'a',
          startedAt: '2026-11-26 08:20:00',
          endedAt: '2026-11-26 08:30:00',
        },
        {
          id: 4,
          uid: 'b',
          startedAt: '2026-11-26 09:30:00',
          endedAt: '2026-11-26 09:40:00',
        },
        { id: 5, uid: 'b', startedAt: '2026-11-26 09:00:00' },
        { id: 6, uid: 'c', startedAt: '2026-11-26 10:00:00' },
        {
          id: 7,
          uid: 'c',
          startedAt: '2026-11-26 09:50:00',
          endedAt: '2026-11-26 09:55:00',
        },
      ],
    })

    const result = readLanServerDb(path, {
      afterSessionId: 0,
      openSessionIds: [],
      skippedSessionIds: [],
    })

    const nextOf = (id: number) =>
      result.sessions.find((session) => session.id === id)?.nextStartedAt
    expect(nextOf(1)).toEqual(new Date('2026-11-26T08:20:00Z'))
    expect(nextOf(5)).toEqual(new Date('2026-11-26T09:30:00Z'))
    expect(nextOf(6)).toBeNull()
  })

  it('should give an open session a next session with the same start only when its id is higher', () => {
    const path = create({
      sessions: [
        {
          id: 1,
          uid: 'a',
          startedAt: '2026-11-26 08:00:00',
          endedAt: '2026-11-26 08:10:00',
        },
        { id: 2, uid: 'a', startedAt: '2026-11-26 08:00:00' },
        { id: 3, uid: 'b', startedAt: '2026-11-26 09:00:00' },
        {
          id: 4,
          uid: 'b',
          startedAt: '2026-11-26 09:00:00',
          endedAt: '2026-11-26 09:10:00',
        },
      ],
    })

    const result = readLanServerDb(path, {
      afterSessionId: 0,
      openSessionIds: [],
      skippedSessionIds: [],
    })

    const nextOf = (id: number) =>
      result.sessions.find((session) => session.id === id)?.nextStartedAt
    expect(nextOf(2)).toBeNull()
    expect(nextOf(3)).toEqual(new Date('2026-11-26T09:00:00Z'))
  })

  it('should report the highest session id', () => {
    const path = create({ sessions })

    const result = readLanServerDb(path, {
      afterSessionId: 10,
      openSessionIds: [],
      skippedSessionIds: [],
    })

    expect(result.sessions).toEqual([])
    expect(result.maxSessionId).toBe(4)
  })

  it('should report 0 as highest session id for an empty table', () => {
    const path = create()

    const result = readLanServerDb(path, {
      afterSessionId: 0,
      openSessionIds: [],
      skippedSessionIds: [],
    })

    expect(result.maxSessionId).toBe(0)
  })

  it('should skip and count a session with an unparseable time', () => {
    const path = create({
      players: [{ uid: 'bad', lastSeen: 'nope' }, { uid: 'ok' }],
      sessions: [
        { id: 1, startedAt: 'garbage' },
        { id: 2, endedAt: 'garbage' },
        { id: 3, startedAt: null },
        { id: 4 },
      ],
    })

    const result = readLanServerDb(path, {
      afterSessionId: 0,
      openSessionIds: [],
      skippedSessionIds: [],
    })

    expect(result.sessions.map((session) => session.id)).toEqual([4])
    expect(result.players.map((player) => player.uid)).toEqual(['ok'])
    expect(result.skippedRows).toBe(4)
    expect(result.maxSessionId).toBe(4)
  })

  it('should read the skipped sessions again by their ids and name the ones still unreadable', () => {
    const path = create({
      sessions: [
        { id: 1, startedAt: 'garbage' },
        { id: 2 },
        { id: 3, startedAt: 'garbage' },
        { id: 4 },
      ],
    })

    const result = readLanServerDb(path, {
      afterSessionId: 4,
      openSessionIds: [],
      skippedSessionIds: [1, 2],
    })

    expect(result.sessions.map((session) => session.id)).toEqual([2])
    expect(result.skippedSessionIds).toEqual([1])
  })

  it('should throw LanServerSchemaError for a missing game_sessions table', () => {
    const path = create({ omitTable: 'game_sessions' })

    expect(() =>
      readLanServerDb(path, {
        afterSessionId: 0,
        openSessionIds: [],
        skippedSessionIds: [],
      }),
    ).toThrow(LanServerSchemaError)
  })

  it('should throw LanServerSchemaError for a missing column', () => {
    const path = create({
      omitColumn: { table: 'game_sessions', column: 'duration_s' },
    })

    expect(() =>
      readLanServerDb(path, {
        afterSessionId: 0,
        openSessionIds: [],
        skippedSessionIds: [],
      }),
    ).toThrow(LanServerSchemaError)
  })

  it('should not require the unread clan_tag column', () => {
    const path = create({
      omitColumn: { table: 'players', column: 'clan_tag' },
    })

    expect(() =>
      readLanServerDb(path, {
        afterSessionId: 0,
        openSessionIds: [],
        skippedSessionIds: [],
      }),
    ).not.toThrow()
  })

  it('should not change the file', () => {
    const path = create({ players: [{}], sessions })
    const before = statSync(path)

    readLanServerDb(path, {
      afterSessionId: 0,
      openSessionIds: [1],
      skippedSessionIds: [],
    })

    const after = statSync(path)
    expect(after.mtimeMs).toBe(before.mtimeMs)
    expect(after.size).toBe(before.size)
  })
})
