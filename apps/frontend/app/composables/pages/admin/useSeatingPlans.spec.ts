import { describe, expect, it, vi } from 'vitest'
import { SeatingElementKind } from '@repo/shared/src/api/general/seating/seatingTypes'
import useApiCall from '~/composables/utils/useApiCall'
import grantPermissions from '~~/tests/utils/grantPermissions'
import useSeatingPlans from './useSeatingPlans'

vi.mock('~/composables/utils/useApiCall')

type SeatingPlans = ReturnType<typeof useSeatingPlans>

const editBody = {
  name: 'Halle',
  widthCm: 1200,
  depthCm: 1960,
  version: 2,
  elements: [
    {
      kind: SeatingElementKind.AREA,
      label: 'Bühne',
      x: 0,
      y: 0,
      widthCm: 1200,
      depthCm: 150,
      seats: [],
    },
  ],
  confirmedRemovals: [],
}

describe('useSeatingPlans', () => {
  it('should list the plans', async () => {
    const payload = [
      {
        id: 1,
        name: 'Halle',
        widthCm: 1200,
        depthCm: 1960,
        isActive: true,
        seatCount: 54,
        occupiedCount: 12,
      },
    ]
    vi.mocked(useApiCall).mockResolvedValue(payload)

    expect(await useSeatingPlans().apiList()).toEqual(payload)
    expect(useApiCall).toHaveBeenCalledWith('/admin/seating', {})
  })

  it('should resolve null when the request failed', async () => {
    vi.mocked(useApiCall).mockResolvedValue(null)

    expect(await useSeatingPlans().apiList()).toBeNull()
  })

  it('should load a plan', async () => {
    vi.mocked(useApiCall).mockResolvedValue({ id: 3 })

    const onError = vi.fn()
    expect(await useSeatingPlans().apiGet(3, onError)).toEqual({ id: 3 })
    expect(useApiCall).toHaveBeenCalledWith(
      '/admin/seating/3',
      {},
      undefined,
      onError,
    )
  })

  it.each([
    [
      'create a plan',
      (plans: SeatingPlans) =>
        plans.apiCreate({ name: 'Halle', widthCm: 1200, depthCm: 1960 }),
      [
        '/admin/seating',
        {
          method: 'post',
          body: { name: 'Halle', widthCm: 1200, depthCm: 1960 },
        },
      ],
    ],
    [
      'save a plan',
      (plans: SeatingPlans) => plans.apiEdit(3, editBody),
      [
        '/admin/seating/3',
        { method: 'put', body: editBody },
        undefined,
        undefined,
      ],
    ],
    [
      'delete a plan',
      (plans: SeatingPlans) => plans.apiDelete(3),
      ['/admin/seating/3', { method: 'delete' }],
    ],
    [
      'activate a plan',
      (plans: SeatingPlans) => plans.apiActivate(3),
      [
        '/admin/seating/3/activate',
        { method: 'post' },
        'pages.seatingAdmin.messages.activate',
      ],
    ],
    [
      'clear every seat',
      (plans: SeatingPlans) => plans.apiClear(),
      [
        '/admin/seating/clear',
        { method: 'post' },
        'pages.seatingAdmin.messages.clear',
      ],
    ],
  ])('should %s', async (_, request, args) => {
    vi.mocked(useApiCall).mockResolvedValue(true)

    expect(await request(useSeatingPlans())).toBe(true)
    expect(useApiCall).toHaveBeenCalledWith(...args)
  })

  it.each([
    ['isAllowedToList', 'seatingPlansList'],
    ['isAllowedToGet', 'seatingPlanGet'],
    ['isAllowedToAdd', 'seatingPlanCreate'],
    ['isAllowedToEdit', 'seatingPlanEdit'],
    ['isAllowedToDelete', 'seatingPlanDelete'],
    ['isAllowedToActivate', 'seatingPlanActivate'],
    ['isAllowedToClear', 'seatingClear'],
  ] as const)('should grant %s with %s', (permission, routeName) => {
    const plans = useSeatingPlans()

    expect(plans[permission].value).toBe(false)

    grantPermissions(routeName)

    expect(plans[permission].value).toBe(true)
  })
})
