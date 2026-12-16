---
id: 7-3sum
title: "15. 3Sum"
description: "Sort, hold one number still, and solve the pair with two pointers"
sidebar_position: 7
sidebar_class_name: sidebar-medium
---

<span className="badge badge--warning margin-bottom--md">Medium</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Two Pointers</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Opposite Ends</span>

> **Problem Statement:** Return every triplet of values from `nums`, taken from three different positions, that adds up to zero. No triplet of values may appear twice in the answer, and the triplets may come back in any order.

---

### Examples

```text
Input:  nums = [-1,0,1,2,-1,-4]
Output: [[-1,-1,2],[-1,0,1]]

Explanation:
  There are two -1s at different positions, so
  [-1,-1,2] uses both and is allowed. Sorting
  first gives [-4,-1,-1,0,1,2], which is the
  order the walk below works in.
```

```text
Input:  nums = [0,1,1]
Output: []

Explanation:
  No three of these add to zero, so the answer
  is the empty list rather than any kind of
  null or failure.
```

```text
Input:  nums = [0,0,0,0]
Output: [[0,0,0]]

Explanation:
  Four zeros give many ways to pick three
  positions, but they are all the same triplet
  of values, so it is reported once. This is
  the case that catches missing de-duplication.
```

---

### Constraints

```text
3 <= nums.length <= 3000
-10^5 <= nums[i] <= 10^5
```

Three thousand values makes $O(n^2)$ comfortable and $O(n^3)$ hopeless, which points straight at sorting plus a pair walk. Note there is no guarantee the input is sorted or distinct, so both are yours to deal with.

---

### Picture it

Three numbers is one more than you know how to handle, so pin one of them down.

Hold the first number still. Whatever it is, the other two have to add up to exactly the negative of it. That is a pair problem now, and a pair problem on a sorted array is the two-finger walk from Two Sum II.

So: sort the array, then take each value in turn as the fixed one, and walk two fingers through everything to its right looking for the pair that finishes the job.

Sorting costs a little, and it is worth the cost twice over: it makes the two-finger walk possible, and it puts equal values next to each other, which is what makes the duplicates manageable.

---

### How to think about it

The skeleton is a loop inside a loop. The outer loop picks the fixed number, the inner walk is two fingers closing in.

For the inner walk, add all three up and compare against zero. Too small, move the left finger right. Too big, move the right finger left. Zero, record the triplet and move **both** fingers, because with the fixed number decided, neither of the two values just used can appear in another pair.

The hard part of this problem is not finding triplets. It is not finding the same one twice. Duplicates get in at two different points, and both need handling.

**A repeated fixed number.** If the array holds two `-1` values and you anchor on each in turn, the second one re-finds everything the first one found. So skip an anchor that is equal to the one before it. The check has to be against the previous value, not the next one, or you will skip the first of a pair and lose real answers.

**A repeated pair.** After recording a triplet, the next value along might be identical to the one just used, which would record the same triplet again. So after moving both fingers, walk each of them past any repeats of the value it just left.

One early exit is worth having: once the fixed number is positive, every value from there on is positive too, because the array is sorted. Three positive numbers cannot add to zero, so the whole loop can stop.

---

### Walking through the example

Take `nums = [-1, 0, 1, 2, -1, -4]`, which sorts to `[-4, -1, -1, 0, 1, 2]`.

1. **Anchor `-4`.** The pair needs to make `4`. The fingers walk from `-1` and `2` inward without ever reaching `4`, since the largest available pair is `1 + 2 = 3`. Nothing found.
2. **Anchor the first `-1`.** The pair needs to make `1`. The fingers start at `-1` and `2`, which is exactly `1`, so record `[-1, -1, 2]`. Both fingers move in, landing on `0` and `1`, which is also `1`, so record `[-1, 0, 1]`. The fingers meet and the walk ends.
3. **Anchor the second `-1`.** It is the same value as the previous anchor, so skip it entirely. This is what stops `[-1, -1, 2]` appearing twice.
4. **Anchor `0`.** The pair needs to make `0`, but only `1` and `2` are left and they add to `3`. Nothing found.
5. **Anchor `1`.** It is positive, so stop everything.

The answer is `[[-1, -1, 2], [-1, 0, 1]]`.

---

### The code

```python
class Solution:
    def threeSum(self, nums: list[int]) -> list[list[int]]:
        nums.sort()
        out = []

        for i in range(len(nums) - 2):
            # sorted, so from here on everything is positive
            if nums[i] > 0:
                break

            # this anchor would re-find the previous anchor's triplets
            if i > 0 and nums[i] == nums[i - 1]:
                continue

            left, right = i + 1, len(nums) - 1

            while left < right:
                total = nums[i] + nums[left] + nums[right]

                if total < 0:
                    left += 1
                elif total > 0:
                    right -= 1
                else:
                    out.append([nums[i], nums[left], nums[right]])
                    left += 1
                    right -= 1

                    # step over repeats of the two values just used
                    while left < right and nums[left] == nums[left - 1]:
                        left += 1
                    while left < right and nums[right] == nums[right + 1]:
                        right -= 1

        return out
```

---

### Common mistakes

**Skipping a repeated anchor by looking forward.** Writing `if nums[i] == nums[i + 1]: continue` reads naturally and throws away real answers. It skips the **first** of a repeated pair rather than the second, and the first is the one that can see both copies. On `nums = [-1, 0, 1, 2, -1, -4]`, sorted to `[-4, -1, -1, 0, 1, 2]`, the anchor at index `1` is a `-1` and so is index `2`, so the forward check skips index `1`. The anchor at index `2` then runs its walk over `[0, 1, 2]` only, which cannot see the other `-1`. The result is `[[-1, 0, 1]]` and `[-1, -1, 2]` is lost. Compare backwards, with `i > 0 and nums[i] == nums[i - 1]`, which skips the later copy instead.

**Not de-duplicating the pair after a hit.** The anchor skip handles one source of duplicates and there is a second one inside the walk. Take `nums = [-2, 0, 0, 2, 2]`. Anchored on `-2`, the fingers find `0 + 2 = 2` and record `[-2, 0, 2]`. Both move inward and land on the other `0` and the other `2`, which also sum to `2`, so `[-2, 0, 2]` is recorded a second time. The answer comes back as `[[-2,0,2],[-2,0,2]]`. After recording a hit, walk each finger past any repeat of the value it just left.

**Forgetting to sort.** Every part of this depends on order: the two-finger walk, the duplicate skips, and the positive early exit. Run the same code on `[-1, 0, 1, 2, -1, -4]` without sorting it and the walk cannot steer, because a larger sum no longer means move the right finger left. On that input it finds nothing at all and returns `[]`, when there are two valid triplets. Sorting is the first line of the method, not a tidying step.

---

### Time and space complexity

#### Time: $O(n^2)$

Sorting costs $O(n \log n)$. Then every value gets a turn as the anchor, which is `n` turns, and each turn runs a two-finger walk that covers the rest of the array once, which is at most `n` steps. That makes $O(n^2)$, and it swallows the sorting cost entirely.

Testing every possible triplet directly would be $O(n^3)$, so what sorting gets you is a whole factor of `n`.

#### Space: $O(1)$ beyond the answer

Only a handful of indices are kept. The list of triplets is the output rather than working memory. The sort itself may use some stack space depending on the language, which is $O(\log n)$ in Python.

---

### Remember this

Pin one number down and the rest is Two Sum II on a sorted array. Sorting also lines the duplicates up, which is the only reason they can be skipped cheaply. Skip an anchor equal to the previous anchor, and after recording a triplet walk both fingers past repeats of the values they just used. Stop the moment the anchor turns positive. $O(n^2)$ time, $O(1)$ extra space.
