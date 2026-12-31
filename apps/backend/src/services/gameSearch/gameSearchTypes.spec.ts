import { describe, expect, it } from 'vitest'
import {
  GameSearchStatus,
  isGameSearchStatusChangeAllowed,
} from '@repo/shared/src/api/gaming/gameSearch/gameSearchTypes'

describe('isGameSearchStatusChangeAllowed', () => {
  it.each([
    [GameSearchStatus.OPEN, GameSearchStatus.RUNNING, true],
    [GameSearchStatus.OPEN, GameSearchStatus.DONE, true],
    [GameSearchStatus.RUNNING, GameSearchStatus.OPEN, true],
    [GameSearchStatus.RUNNING, GameSearchStatus.DONE, true],
    [GameSearchStatus.OPEN, GameSearchStatus.OPEN, false],
    [GameSearchStatus.RUNNING, GameSearchStatus.RUNNING, false],
    [GameSearchStatus.DONE, GameSearchStatus.OPEN, false],
    [GameSearchStatus.DONE, GameSearchStatus.RUNNING, false],
    [GameSearchStatus.DONE, GameSearchStatus.DONE, false],
  ])('%s -> %s is %s', (from, to, allowed) => {
    expect(isGameSearchStatusChangeAllowed(from, to)).toBe(allowed)
  })
})
