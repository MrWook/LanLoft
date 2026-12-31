import { describe, expect, it } from 'vitest'
import { BoardPostKind } from '@repo/shared/src/api/general/board/boardFields.schema'
import { boardMove } from './board'

describe('boardMove', () => {
  const lendFree = { kind: BoardPostKind.LEND, borrower: null }
  const lendOut = {
    kind: BoardPostKind.LEND,
    borrower: { id: 1, displayName: 'x' },
  }
  const lost = { kind: BoardPostKind.LOST, borrower: null }

  it('posts when nothing is open', () => {
    expect(boardMove(0, 0, undefined)).toBe('post')
  })

  it('never posts at the cap', () => {
    expect(boardMove(8, 0.999, lost)).toBe('resolve')
  })

  it('resolves with the chance open / cap', () => {
    expect(boardMove(4, 0.49, lost)).toBe('resolve')
    expect(boardMove(4, 0.5, lost)).toBe('post')
  })

  it('borrows a free lend post, returns a lent one', () => {
    expect(boardMove(8, 0, lendFree)).toBe('borrow')
    expect(boardMove(8, 0, lendOut)).toBe('return')
  })
})
