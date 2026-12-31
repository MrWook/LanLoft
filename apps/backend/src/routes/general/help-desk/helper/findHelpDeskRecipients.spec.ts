import { describe, expect, it, vi } from 'vitest'
import type { MySql2Database } from 'drizzle-orm/mysql2'
import DutyShiftsRepository from '../../../../db/repository/DutyShifts'
import { dutyShiftRow } from '../../../../../tests/duty/fixtures'
import findHelpDeskRecipients from './findHelpDeskRecipients'

const NOW = new Date('2026-11-21T11:00:00.000Z')
const db = {} as MySql2Database

const running = (...userIds: (number | null)[]) =>
  vi
    .spyOn(DutyShiftsRepository.prototype, 'findRunningAndNext')
    .mockResolvedValue({
      running: userIds.map((userId, index) =>
        dutyShiftRow({ id: index, userId }),
      ),
      next: null,
    })

describe('findHelpDeskRecipients', () => {
  it('notifies the users on duty', async () => {
    running(7, 8, null)
    expect(await findHelpDeskRecipients(db, NOW, 5)).toEqual([7, 8])
  })

  it('does not notify an asker who is on duty', async () => {
    running(7, 8)

    expect(await findHelpDeskRecipients(db, NOW, 7)).toEqual([8])
  })

  it.each([
    ['no shift is running', []],
    ['only an unassigned shift is running', [null]],
    ['only the asker is on duty', [5]],
  ])('notifies nobody when %s', async (_name, userIds) => {
    running(...userIds)

    expect(await findHelpDeskRecipients(db, NOW, 5)).toEqual([])
  })
})
