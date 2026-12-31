import { describe, expect, it } from 'vitest'
import { SIMULATION_ACTION_NAMES } from '@repo/shared/src/api/admin/simulation/simulation.schema'
import { SIMULATION_ACTIONS } from './index'

describe('SIMULATION_ACTIONS', () => {
  // The settings page labels the actions by the shared names, and a spec of the simulation card checks a label of each.
  it('should run exactly the actions the shared names list', () => {
    expect(SIMULATION_ACTIONS.map((action) => action.name)).toEqual(
      SIMULATION_ACTION_NAMES,
    )
  })
})
