# OrderSystem

## frontend

- Push notification when food is ready; it must be checked during the order whether it is desired.
- Push notification when a new order is placed; it will be asked during login if the browser has not already asked, otherwise in the user profile.
- The order page works similarly to other TemplateCard pages, similar to the old merchandise page.
  - Card with title, image, price, availability if needed.
  - availability should be able to connect multiple items for example a steak with fries and fries. The fries are in both possible orders so it should take the same pool of availability
  - On the cards, there are input fields for how many you want, and in the top right next to the title, there's a "order now" button.
  - When clicking on order, a modal window is opened to ensure that the order is correct and that it must be paid for in cash.
  - If availability is set, you cannot select an item anymore.
  - Admins can set up and edit goods on the page.
  - If needed, you can add a description field for extra wishes => example: if pizza is being made => optionally, this can also be applied to multiple goods.
- Orders can be viewed on an admin table page and are sorted by order date.
  - Each order has different actions: Set to ready for pickup, edit, reject, set to picked up, escalation button.
  - There is a filter to filter by different statuses.
  - With rejection, you can reject individual parts of the order.
  - Escalation button if the order is not picked up => Discord bot that pings the user, beamer notification page.
  - lockOrders => if locked it can not be edited
- On the settings page, you can set whether the orders are open.
- Write to the user what table number they have and whether they have notifications on.

## Database

Order

- id
- userId
- totalPrice
- status => ordered, ready, done, rejected
- isLocked

orderItem

- id
- description
- orderId
- itemId
- quantity
- price

itemGroup

- id
- name
- image
- price

item

- id
- name
- image
- price
- available
- itemGroup => optional
