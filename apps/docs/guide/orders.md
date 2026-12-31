# Shop and counter

The shop lets attendees order drinks and snacks from their seat. They pick up at the counter when their order is
ready. Your counter team sees every order in a queue and can also sell directly.

**Who can do it:** the `orders` group (and `admin`) runs the counter and the catalog. Every attendee orders.

## Set it up

All of this is under **Organisation → Orders**.

1. **Payment methods:** add at least one. There are two kinds:
   - **Cash or whatever the counter takes:** attendees pay when they pick up.
   - **Balance, charged when ordering:** attendees pay from a prepaid balance (see below).
2. **Items:** add what you sell, with **Name**, **Price** (in euros, `2,50` or `2.50`), an **Image** and the **Stock**.
   An empty stock means unlimited, 0 means sold out. Switch off **On offer** to hide an item. The table marks an item
   on offer without stock as **Sold out**.
   Choose **Tags** for what an item is or holds: **Diet** (vegetarian, vegan), **Contains** (caffeine, alcohol) and
   the **Allergens**. The shop shows them on the offer. Tag every item: an untagged item counts as free of every
   allergen and content in the shop filter.
3. **Bundles** (optional): combine items into one offer, e.g. "Pizza + drink". A bundle shows as **Sold out** once
   one of its items has less stock than the bundle needs.

::: tip Minimum stock
Give an item a **Minimum stock**. When it drops below it, the `orders` group gets a notification and the item shows up
on the **Shopping list** with how many to buy.
:::

![The items of the shop](../../e2e/visual/__screenshots__/darwin/pages/admin-orders-items.png)

## How attendees order

On **Party → Order**, attendees **Add to cart** and go to the **Checkout**. While the cart is out of view, e.g. on a
phone further down the offer, a bar at the bottom shows how much is in it and leads back with **View cart**. The
checkout lists what they order with the prices, and they pick a **Payment method**, add a **Note** if needed and
**Place order**. When their balance doesn't cover the order, the checkout says how much is missing and picks a method
paid at the counter instead. When an item sells out while they are at the checkout, it marks the line and holds the
order back until they fix the cart.

Their open orders show under **My open orders**, right below the cart, where they follow them and can **Cancel
order** until the counter locks it. The handed out, rejected and canceled ones move to **Past orders** below the
offer.

Above the offer attendees filter by **Diet** and leave out what they avoid under **Without**, e.g. milk or alcohol.
The filter only lives on the page and starts empty again on a reload.

A bundle has no tags of its own, they follow from its items: it is vegetarian or vegan only when every item is, and it
carries an allergen, caffeine or alcohol as soon as one item does.

While the shop is closed, a banner on the page says why and when it opens again, and **Checkout** is disabled; the cart
keeps its lines. The banner appears and disappears by itself, also when a window of the opening hours starts, without
a reload. An order that gets through to the server while the shop is closed is refused and shows the banner as well.

![The shop](../../e2e/visual/__screenshots__/darwin/pages/orders.png)

## At the counter

The **Queue** tab holds the orders.

1. Prepare an order and click **Ready for pickup**. The attendee gets a notification.
2. When they pick it up, click **Handed out**. Cash orders are marked paid here.
3. **Reject** an order you can't serve: the stock and any balance charge go back. If it was handed out already, the
   confirmation says when and how much goes back. A rejected cash order that was marked paid shows a message with the
   cash to hand back to the attendee, which stays until you close it.
4. The bin next to it deletes an order for good, e.g. a test order. An open order gives the stock and any balance
   charge back; a handed out one keeps its payment, as its items were eaten, and the confirmation says so. Deleting an
   open or canceled cash order that is marked paid shows the same message with the cash to hand back as a rejection.
5. An attendee who cancels a cash order they paid already gets the cash back at the counter: the canceled order stays
   marked paid and says so under the queue's **History**, and the attendee's order tells them to collect it. Hand the
   cash back, then switch off **Paid**. To take back
   a sale made by mistake, use **Undo** after the sale (see [Balances and cards](#balances-and-cards)).

**Lock open orders** stops attendees from cancelling, e.g. once you start preparing a batch. Search the queue by number,
name or note.

## Closing the shop

The **Shop closed** switch at the top of the **Counter** tab closes the shop for orders, e.g. while you cash up or
restock. It asks for a **Reason**, which the attendees read, and optionally a time under **Opens again at**. At that
time the shop opens by itself and everyone who may order gets a notification. Switching it off opens the shop at once.
A time that has passed is refused. Sales over the counter and the queue work while the shop is closed.

The **Shop** group of the [settings](./settings#shop) holds the **opening hours**: outside of them the shop is closed.

![The order queue](../../e2e/visual/__screenshots__/darwin/pages/admin-orders.png)

## Balances and cards

With a balance payment method, attendees pay in advance and order without cash. Each attendee gets a card, e.g. an NFC
card or wristband, read with a USB reader at the counter. A reader that types the card's ID works; so does typing it.

In the **Counter** tab:

- **Tap a card or enter its id**. A new card gets **Link**ed to an attendee.
- **Top up** adds money the attendee hands you, **Pay out** gives it back. Both show the balance now and afterwards;
  a pay out starts empty, and the button with the whole balance fills it in.
- **Sale** sells over the counter: tap the items, then **Sell** with the payment method and the total on the button.
  For a balance method it says whether a card is scanned and whether its balance covers the sale.
- **Undo** in the message after a sale takes it back, e.g. a wrong item or the wrong customer: the stock and any
  balance charge go back. It needs the permission to delete orders.
- **Replace card** and **Unlink card** handle a lost card. The old card stops paying as soon as the new one is linked.

The account shows the balance and its bookings, newest first. **Show older bookings** below the list loads the next
50; attendees see the same list of their own on the **Orders** page.

The counter tab stays as it was while you look at the queue, so a sale you started is still there when you come back.

![The counter](../../e2e/visual/__screenshots__/darwin/pages/admin-orders-counter.png)

::: warning Pay out before the end
An account with money left can't be deleted, and the [archive](./after-the-party) asks before it deletes open
balances. Pay everyone out at the end of the party.
:::

## Discounts

The **Discounts** tab lowers prices for everyone for a while, e.g. a happy hour on drinks or a pizza night. Add a
discount with a **Name**, which attendees read, and a **Type**:

- **Percent off** takes a share off the price, e.g. 20 %.
- **Fixed price** sets the price, e.g. a bundle for 6,50 €.

It runs from **Starts** to **Ends**. Fill in **Daily from** and **Daily until** as well to limit it to the same
hours every day, e.g. 22:00 to 23:00; a window past midnight works too, and the same time in both means all day.
Under **Items**, **Bundles** and **Tags** choose what it applies to, e.g. the tag caffeine for every energy drink. A
tag lowers the price of the items that carry it, never of a bundle, even one that holds such an item: add the bundle
under **Bundles** to discount it too. Switch off **Active** to pause it. When two discounts apply to an item at once,
the lower price wins.

In the shop, in the cart and at the counter a discounted item shows its usual price struck out and the discount's
name. The prices change by themselves when a discount starts or ends, without a reload. When the price changed after
an attendee loaded the page, the order is refused: the shop loads the prices again, keeps the cart, and the attendee
checks the total and orders again.

**Announce** (the megaphone) next to a discount opens a new
[announcement](./announcements-screen#send-an-announcement) with the text filled in, e.g. "Happy hour: Cola −20 % until
23:00". Change it if you like and choose who gets it.

## The report

The **Report** tab shows what sold, the revenue and the balances: what attendees still have and what is still owed.
The **Discount given** column says how much the discounts took off per payment method, and a section per discount
lists how many units sold at a lower price and how much that gave away.

![The report](../../e2e/visual/__screenshots__/darwin/pages/admin-orders-report.png)
