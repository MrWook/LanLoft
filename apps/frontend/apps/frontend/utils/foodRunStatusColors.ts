import { FoodRunStatus } from '@repo/shared/src/api/general/foodRuns/foodRunTypes'

// The list and the page of a run show the status in the same colors.
const foodRunStatusColors: Record<FoodRunStatus, string> = {
  [FoodRunStatus.OPEN]: 'primary',
  [FoodRunStatus.ORDERED]: 'warning',
  [FoodRunStatus.DELIVERED]: 'success',
  [FoodRunStatus.CANCELED]: 'grey',
}

export default foodRunStatusColors
