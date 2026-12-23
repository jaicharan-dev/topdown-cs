---
id: 12-best-time-to-buy-and-sell-stock-with-cooldown
title: "309. Best Time to Buy and Sell Stock with Cooldown"
description: "Three states each day: holding, resting after a sale, or free to buy"
sidebar_position: 12
sidebar_class_name: sidebar-medium
---

<span className="badge badge--warning margin-bottom--md">Medium</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">1D Dynamic Programming</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">State Machine DP</span>

> **Problem Statement:** You are given daily stock prices and may trade as often as you like, holding at most one share, except that the day after a sale you may not buy. Return the largest profit.

---

### Examples

```text
Input:  prices = [1,2,3,0,2]
Output: 3

Explanation:
  Buy at 1, sell at 2, rest, buy at 0, sell at 2.
  The rest day after the sale is compulsory.
```

```text
Input:  prices = [1]
Output: 0

Explanation:
  Nothing to sell into, so no profit.
```

```text
Input:  prices = [6,1,3,2,4,7]
Output: 6

Explanation:
  Buy at 1, sell at 3, rest, buy at 2, sell at 7.
```

Three states suffice: holding a share, having just sold, and free to buy.

---

### Constraints

```text
1 <= prices.length <= 5000
0 <= prices[i] <= 1000
```


### Picture it

Without the cooldown, this was the problem where you simply add up every price rise. The cooldown breaks that, because selling now costs you tomorrow's opportunity, so the decision is no longer local.

What fixes it is realising that at the end of each day you are in exactly one of **three** situations:

```text
holding   you own a share
resting   you sold today, so tomorrow you cannot buy
free      you own nothing and may buy tomorrow
```

Track the best possible profit for each situation, day by day. Then each day's values come from the previous day's, and the whole cooldown rule is expressed by which arrows exist between the states.

---

### How to think about it

Three running numbers, each the best profit achievable while ending a day in that situation.

**Holding** means either you were already holding, or you were free and bought today, paying the price.

**Resting** means you were holding and sold today, gaining the price. Nothing else leads here.

**Free** means you were already free and did nothing, or you were resting yesterday and the cooldown has now expired.

That last line is where the cooldown lives: the only route out of resting is into free, which takes a day. There is deliberately no arrow from resting to holding, and that missing arrow is the entire rule.

Start holding at negative infinity, since you cannot own anything before the first day, and the other two at zero.

The answer is the better of resting and free on the last day. Holding is excluded because ending while still owning a share is never worth more than having sold it.

As always, compute all three from the previous day's values before assigning any of them.

---

### Walking through the example

Take `prices = [1, 2, 3, 0, 2]`. Holding starts at negative infinity, resting and free at `0`.

1. **Price `1`.** Buying from free gives holding `0 - 1 = -1`. Resting is impossible, since nothing was held. Free stays `0`.
2. **Price `2`.** Holding stays `-1`, as buying today would be worse. Selling gives resting `-1 + 2 = 1`. Free stays `0`.
3. **Price `3`.** Selling gives resting `-1 + 3 = 2`. Free becomes `1`, inheriting the previous day's rest. Holding stays `-1`.
4. **Price `0`.** Free becomes `2`, inheriting the rest from the sale at `3`. Holding becomes `1 - 0 = 1`, buying from the **previous** day's free value of `1`.
5. **Price `2`.** Selling from holding gives resting `1 + 2 = 3`. Free stays `2`.

The answer is the better of resting and free on the last day: `3`.

Step 4 is the one to watch. Holding buys from the free value as it stood at the **end of the previous day**, not the one computed moments earlier on the same day. Using the fresh value would let a share be bought on the very day the cooldown was still being served.

---

### The code

```python
class Solution:
    def maxProfit(self, prices: list[int]) -> int:
        holding = float("-inf")   # cannot own anything before day one
        resting = 0               # sold today, so no buying tomorrow
        free = 0                  # own nothing and may buy

        for price in prices:
            prev_holding, prev_resting, prev_free = holding, resting, free

            holding = max(prev_holding, prev_free - price)
            resting = prev_holding + price
            free = max(prev_free, prev_resting)   # the cooldown expiring

        return max(resting, free)
```

---

### Common mistakes

**Reading the live values instead of the previous round.** Each day's three states depend on yesterday's three, so they have to be read before any is written.

Trace `prices = [1,2,3,0,2]`. Without the `prev_` copies the answer is `4`. The correct answer is `3`. On `[6,1,3,2,4,7]` it gives `7` against a correct `6`. A buy and a sell end up happening on the same day, which the cooldown is supposed to prevent, and the extra profit is the clue.

**Returning `free` alone.** The best final position may be having sold on the last day.

Trace `prices = [1,2,3,0,2]`. Returning `free` gives `2`. The correct answer is `3`. On `[1,5]` it gives `0` where the answer is `4`, which is the plainest case: the only profitable move is to sell on the final day, and that leaves the state as `resting`, not `free`. Both end states have to be compared.

**Starting `holding` at zero.** That claims a share was owned for nothing before trading began.

Trace `prices = [1]`. With `holding = 0` the answer is `1`, a profit from a single day with nothing bought. The correct answer is `0`. On `[2,1]` it gives `2`, and on `[6,1,3,2,4,7]` it gives `11` against a correct `6`. Negative infinity is what marks the state as impossible on day zero, so the first real value of `holding` can only come from an actual purchase.

---

### Time and space complexity

#### Time: $O(n)$

One pass with a constant amount of work per day.

#### Space: $O(1)$

Three numbers, plus three copies. The table version keeps three arrays of length `n`, which is $O(n)$ and the natural first draft.

---

### Remember this

When a rule makes a decision depend on what happened yesterday, name the situations you can be in and track the best profit for each. Three states here: holding, resting after a sale, and free. The cooldown is expressed by the **missing** arrow from resting straight to holding, forcing a day in free first. Compute all three from the previous day's values before assigning any. $O(n)$ time, $O(1)$ space.
