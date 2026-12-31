import { describe, expect, it, vi } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import DutyShiftsRepository from '../../../db/repository/DutyShifts'
import {
  injectAs,
  routeConfigsOf,
} from '../../../../tests/tournament/routeHarness'
import removeDutyRoute from './remove.route'

describe('DELETE /general/duty/:id', () => {
  it('should need the dutyDelete permission and publish the duty topic', async () => {
    expect(await routeConfigsOf(removeDutyRoute)).toEqual([
      {
        method: 'DELETE',
        config: {
          name: 'dutyDelete',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.DUTY],
        },
      },
    ])
  })

  it('should remove the shift', async () => {
    const removeMock = vi
      .spyOn(DutyShiftsRepository.prototype, 'remove')
      .mockResolvedValue(true)

    const response = await injectAs(removeDutyRoute, {
      method: 'DELETE',
      url: '/tournaments/3',
    })

    expect(response.statusCode).toBe(200)
    expect(removeMock).toHaveBeenCalledWith(3)
  })

  it('should answer 404 for an unknown shift', async () => {
    vi.spyOn(DutyShiftsRepository.prototype, 'remove').mockResolvedValue(false)

    const response = await injectAs(removeDutyRoute, {
      method: 'DELETE',
      url: '/tournaments/99',
    })

    expect(response.statusCode).toBe(404)
  })
})
