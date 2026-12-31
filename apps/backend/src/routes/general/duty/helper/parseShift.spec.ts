import { describe, expect, it, vi } from 'vitest'
import type { CreateDutyShiftBodySchema } from '@repo/shared/src/api/general/duty/createDutyShift.schema'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import UsersRepository from '../../../../db/repository/Users'
import setupFastify from '../../../../../tests/setup/setupFastify'
import { storedUser } from '../../../../../tests/tournament/routeHarness'
import parseShift from './parseShift'

const bodyOf = (
  overrides: Partial<CreateDutyShiftBodySchema> = {},
): CreateDutyShiftBodySchema => ({
  title: '  Entrance desk  ',
  userId: 5,
  start: '2026-11-21T10:00:00.000Z',
  end: '2026-11-21T12:00:00.000Z',
  note: '  Bring the cash box  ',
  ...overrides,
})

const parse = async (
  body: CreateDutyShiftBodySchema,
  keptUserId: number | null = null,
) => {
  const fastify = await setupFastify()
  return await parseShift(fastify, body, 'dutyCreate', keptUserId)
}

describe('parseShift', () => {
  it('should turn the body into the fields of a shift', async () => {
    const findByIdMock = vi
      .spyOn(UsersRepository.prototype, 'findById')
      .mockResolvedValue(storedUser({ id: 5 }))

    await expect(parse(bodyOf())).resolves.toEqual({
      title: 'Entrance desk',
      userId: 5,
      start: new Date('2026-11-21T10:00:00.000Z'),
      end: new Date('2026-11-21T12:00:00.000Z'),
      note: 'Bring the cash box',
    })
    expect(findByIdMock).toHaveBeenCalledWith(5)
  })

  it('should keep a shift nobody is assigned to without looking up a user', async () => {
    const findByIdMock = vi.spyOn(UsersRepository.prototype, 'findById')

    await expect(parse(bodyOf({ userId: null, note: ' ' }))).resolves.toEqual(
      expect.objectContaining({ userId: null, note: null }),
    )
    expect(findByIdMock).not.toHaveBeenCalled()
  })

  it.each([
    ['ends before it starts', '2026-11-21T09:00:00.000Z'],
    ['has no length', '2026-11-21T10:00:00.000Z'],
  ])('should refuse a shift that %s', async (_name, end) => {
    await expect(parse(bodyOf({ end }))).rejects.toMatchObject({
      statusCode: 400,
      code: 'dutyShiftInvalid',
    })
  })

  it('should refuse a user who does not exist', async () => {
    vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue(null)

    await expect(parse(bodyOf())).rejects.toMatchObject({
      statusCode: 400,
      code: 'userNotFound',
    })
  })

  it.each([UserStatus.REGISTERED, UserStatus.BLOCKED, UserStatus.DELETED])(
    'should refuse a user who is %s',
    async (status) => {
      vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue(
        storedUser({ id: 5, status }),
      )

      await expect(parse(bodyOf())).rejects.toMatchObject({
        statusCode: 400,
        code: 'userNotFound',
      })
    },
  )

  it('should keep the holder an edit loaded without looking them up', async () => {
    const findByIdMock = vi.spyOn(UsersRepository.prototype, 'findById')

    await expect(parse(bodyOf(), 5)).resolves.toMatchObject({ userId: 5 })
    expect(findByIdMock).not.toHaveBeenCalled()
  })

  it('should refuse a new holder who is blocked on an edit', async () => {
    vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue(
      storedUser({ id: 5, status: UserStatus.BLOCKED }),
    )

    await expect(parse(bodyOf(), 7)).rejects.toMatchObject({
      code: 'userNotFound',
    })
  })
})
