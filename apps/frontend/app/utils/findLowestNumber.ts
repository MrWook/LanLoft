export default function findLowestNumber(numbers: number[]) {
  if (numbers.length === 0) {
    return undefined
  }
  return Math.min(...numbers)
}
