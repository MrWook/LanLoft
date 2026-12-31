interface Dish {
  name: string
  price: number
}

// Dishes carry no id across a restaurant and a run, so they pair by name.
const key = (name: string) => name.trim().toLowerCase()

// What a save back changes in the restaurant's menu: the n-th dish of a name in the run pairs with the n-th of the same
// name in the restaurant, so a name twice on one side and once on the other leaves one dish added or removed.
export default function restaurantMenuDiff(
  restaurantMenu: Dish[],
  runMenu: Dish[],
) {
  const remaining = new Map<string, Dish[]>()
  restaurantMenu.forEach((dish) => {
    const name = key(dish.name)
    remaining.set(name, [...(remaining.get(name) ?? []), dish])
  })

  const added: string[] = []
  const changed: { name: string; from: number; to: number }[] = []
  runMenu.forEach((dish) => {
    const paired = remaining.get(key(dish.name))?.shift()
    if (!paired) {
      added.push(dish.name.trim())
    } else if (paired.price !== dish.price) {
      changed.push({
        name: paired.name.trim(),
        from: paired.price,
        to: dish.price,
      })
    }
  })

  const removed = [...remaining.values()].flatMap((dishes) =>
    dishes.map((dish) => dish.name.trim()),
  )
  return { added, changed, removed }
}
