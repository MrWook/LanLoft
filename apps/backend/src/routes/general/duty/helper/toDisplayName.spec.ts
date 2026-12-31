import { describe, expect, it } from 'vitest'
import { dutyShiftRow } from '../../../../../tests/duty/fixtures'
import toDisplayName from './toDisplayName'

describe('toDisplayName', () => {
  it('should prefer the nickname', () => {
    expect(toDisplayName(dutyShiftRow({ userNickname: 'Wook' }))).toBe('Wook')
  })

  it('should fall back to the username', () => {
    expect(toDisplayName(dutyShiftRow())).toBe('user1')
  })

  it('should be null for a shift nobody is assigned to', () => {
    expect(
      toDisplayName(
        dutyShiftRow({ userId: null, userUsername: null, userNickname: null }),
      ),
    ).toBeNull()
  })
})
