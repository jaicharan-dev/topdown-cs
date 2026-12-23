---
id: 8-koko-eating-bananas
title: "875. Koko Eating Bananas"
description: "Binary search the speed itself, because faster never hurts"
sidebar_position: 8
sidebar_class_name: sidebar-medium
---

<span className="badge badge--warning margin-bottom--md">Medium</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Binary Search</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Answer Space</span>

> **Problem Statement:** Koko has `h` hours and several piles of bananas. She picks one eating speed in bananas per hour, and each hour she eats from a single pile, stopping early if that pile runs out. Return the smallest speed that clears every pile within `h` hours.

---

### Examples

```text
Input:  piles = [3,6,7,11], h = 8
Output: 4

Explanation:
  At speed 4 the piles cost 1, 2, 2 and 3 hours,
  which is 8. At speed 3 they cost 1, 2, 3 and 4,
  which is 10 and too slow. So 4 is the smallest
  speed that fits.
```

```text
Input:  piles = [30,11,23,4,20], h = 5
Output: 30

Explanation:
  Five piles and five hours, so each pile must
  be cleared in one hour. The speed therefore
  has to match the largest pile.
```

```text
Input:  piles = [30,11,23,4,20], h = 6
Output: 23

Explanation:
  One spare hour, so the 30 can be split across
  two hours and the speed drops to the next
  largest pile. One extra hour is worth a lot
  here, which is why the answer is not smooth.
```

Note that `h` is at least the number of piles, so an answer always exists. The speed can never usefully exceed the largest pile, and the search range below rests on that.

---

### Constraints

```text
1 <= piles.length <= 10^4
piles.length <= h <= 10^9
1 <= piles[i] <= 10^9
```


### Picture it

There is no array to search here. The array of piles is just data, and the thing you are looking for is a **speed**, which does not appear in the input at all.

But think about what speeds look like laid out in a row:

```text
speed:   1   2   3   4   5   6   ...
works?   no  no  no  yes yes yes ...
```

Every speed is either fast enough or it is not, and once a speed works, every faster speed works too. Eating faster can never make her slower. So that row of yes and no answers has exactly one boundary in it, and the answer is the first `yes`.

Finding a boundary in a row that goes no, no, no, yes, yes is precisely what binary search does. The search space is the range of possible speeds rather than the input.

---

### How to think about it

Two pieces are needed.

**A test.** Given a speed, how many hours does it take? For each pile, she needs the pile size divided by the speed, rounded **up**, because a leftover of one banana still occupies a whole hour. Add those up and compare with `h`.

**A range.** The slowest sensible speed is `1`. The fastest worth considering is the largest pile, because at that speed every pile already takes exactly one hour and going faster changes nothing.

Then binary search between them for the first speed that passes the test. The shape is the lower-bound search: when a speed works, keep it as a candidate with `high = mid`; when it does not, rule it out with `low = mid + 1`. The markers meet on the answer.

Use integer arithmetic for the rounding up. Writing `(pile + speed - 1) // speed` keeps everything in integers, whereas dividing with floats and rounding can give a wrong answer when the pile sizes are large enough to lose precision.

---

### Walking through the example

Take `piles = [3, 6, 7, 11]` and `h = 8`. The range of speeds runs from `1` to `11`.

1. **Try speed 6.** The hours are `1 + 1 + 2 + 2 = 6`, which is within `8`. It works, so keep it as a candidate and look for something slower. The range becomes `1` to `6`.
2. **Try speed 3.** The hours are `1 + 2 + 3 + 4 = 10`, which is over `8`. Too slow, so rule it out. The range becomes `4` to `6`.
3. **Try speed 5.** The hours are `1 + 2 + 2 + 3 = 8`, exactly `8`. It works. The range becomes `4` to `5`.
4. **Try speed 4.** The hours are `1 + 2 + 2 + 3 = 8`, also exactly `8`. It works. The range becomes `4` to `4`.

The markers meet at `4`, which is the answer. Speed `3` was already shown to take ten hours.

---

### The code

```python
class Solution:
    def minEatingSpeed(self, piles: list[int], h: int) -> int:
        def hours_needed(speed: int) -> int:
            # round up without floats: a leftover banana still costs an hour
            return sum((pile + speed - 1) // speed for pile in piles)

        low, high = 1, max(piles)

        while low < high:
            mid = (low + high) // 2

            if hours_needed(mid) <= h:
                high = mid      # fast enough, so this might be the answer
            else:
                low = mid + 1   # too slow, rule it out

        return low
```

---

### Common mistakes

**Starting `low` at `0`.** Zero is not a speed, and the hour count divides by it.

Trace `piles = [1]`, `h = 1`. With `low = 0` and `high = 1` the midpoint is `0`, and computing the hours needed raises `ZeroDivisionError: integer division or modulo by zero`. The correct answer is `1`. On larger inputs this hides: with `piles = [3, 6, 7, 11]` the midpoint never reaches `0` and the function returns the right answer, so the crash only appears when the largest pile is small. The lowest possible speed is `1`.

**Rounding the hours down.** A pile of `7` at speed `3` takes three hours, not two: the last hour is spent on a single banana and still costs a full hour.

Trace `piles = [3, 6, 7, 11]`, `h = 8`. Writing the cost as `pile // speed` makes speed `3` cost `1 + 2 + 2 + 3 = 8` hours, which looks like it fits, so the function returns `3`. The real cost at speed `3` is `1 + 2 + 3 + 4 = 10` hours. The correct answer is `4`. Round up with `(pile + speed - 1) // speed`, which stays in whole numbers.

**Setting `high` to `sum(piles)`.** This one is worth being precise about, because it is not wrong.

Any speed above the largest pile clears every pile in one hour each, so nothing above `max(piles)` can ever be the smallest answer. Starting from the total still finds it, just over a wider range: on 10,000 piles of a billion bananas each, the sum is 10,000 times the maximum, and the search took **43 rounds** against **29**, returning the same answer. Fourteen extra rounds costs almost nothing, so this is a tidiness point rather than a bug. Knowing *why* `max(piles)` is enough is the part that matters.

---

### Time and space complexity

#### Time: $O(n \log m)$

Here `n` is the number of piles and `m` is the largest pile. The binary search runs about $\log m$ times, and each test walks all the piles once, which is `n` work.

With piles up to a billion that is about thirty tests, each one a single sweep of the piles.

#### Space: $O(1)$

A few numbers. The generator inside the sum does not build a list.

---

### Remember this

When the answer is a number rather than an element, search the range of possible answers. It works whenever the property is one-way: here, if a speed is fast enough then every faster speed is too, so the yes and no answers form a single boundary. Test each candidate speed by totalling the hours with rounding up, and keep the first speed that passes. $O(n \log m)$ time, $O(1)$ space.
