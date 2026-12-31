import { describe, expect, it } from 'vitest'
import { BoardPostKind } from '@repo/shared/src/api/general/board/boardFields.schema'
import { BOARD_KIND_LIST, BOARD_KINDS } from './boardKinds'

describe('boardKinds', () => {
  it('should list every kind of post in the order of the enum', () => {
    expect(BOARD_KIND_LIST).toEqual([
      BoardPostKind.LOST,
      BoardPostKind.FOUND,
      BoardPostKind.OFFER,
      BoardPostKind.WANTED,
      BoardPostKind.LEND,
    ])
  })

  it('should give every kind its own icon and colour', () => {
    const looks = BOARD_KIND_LIST.map((kind) => BOARD_KINDS[kind])

    expect(new Set(looks.map((look) => look.icon)).size).toBe(looks.length)
    expect(new Set(looks.map((look) => look.color)).size).toBe(looks.length)
  })
})
