---
id: 1-two-sum
title: "1. Two Sum"
description: "For each number, ask whether the partner it needs has already been seen"
sidebar_position: 1
sidebar_class_name: sidebar-easy
---

<span className="badge badge--success margin-bottom--md">Easy</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Arrays & Hashing</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Hash Map</span>

> **Problem Statement:** Exactly one pair of numbers in `nums` adds up to `target`. Return the indices of those two numbers, in any order. You may not use the same index twice.

---

### Examples

```text
Input:  nums = [2,7,11,15], target = 9
Output: [0,1]

Explanation:
  2 + 7 = 9, and they sit at index 0 and 1.
  Returning [1,0] would be accepted too.
```

```text
Input:  nums = [3,2,4], target = 6
Output: [1,2]

Explanation:
  2 + 4 = 6. The first element is not part of
  the answer, so code that assumes index 0 is
  always involved fails here.
```

```text
Input:  nums = [3,3], target = 6
Output: [0,1]

Explanation:
  The two 3s are different elements, so using
  both is fine. Using index 0 twice is not.
  This is the case that catches a lookup done
  in the wrong order.
```

---

### Constraints

```text
2 <= nums.length <= 10^4
-10^9 <= nums[i] <= 10^9
-10^9 <= target <= 10^9
Only one valid answer exists.
```

At least two elements always, so there is no empty or single-element case to guard.

Values can be negative and can repeat. Neither troubles the dictionary approach, because it keys on the value and stores the index.

---

### Picture it

You are looking for a pair. The thing to notice is that once you fix one number, the other one is no longer a choice. If the target is `9` and you are standing on `2`, the only number that can finish the job is `7`.

So the question changes shape. Instead of "which two numbers add up to the target", it becomes "for this number, have I already walked past the partner it needs?"

---

### How to think about it

The obvious approach is to take every number and test it against every other number. That works, but on a long array it is far too slow, because the number of pairs grows with the square of the length.

The fix is to remember what you have already seen. Walk the array once, carrying a notebook. For each number, work out the partner it needs:

```text
partner = target - current number
```

Then ask the notebook whether that partner has turned up earlier. If it has, you have both halves of the answer and you are done. If it has not, write the current number into the notebook along with its position, and move on.

A dictionary is the right notebook because looking something up in it is instant, no matter how much is already written down. That is what keeps the whole thing to a single pass.

One detail matters. Ask the notebook **before** you write the current number into it. If you write first, a number whose partner is itself would find its own entry and return the same position twice, which the problem forbids.

---

### Walking through the example

Take `nums = [2, 7, 11, 15]` with `target = 9`.

1. **The number is `2`.** It needs `7`. The notebook is empty, so there is no match. Write down that `2` sits at index `0`.
2. **The number is `7`.** It needs `2`. The notebook has `2`, at index `0`. That is the pair, so return `[0, 1]`.

The array is never finished, because the answer appeared on the second step.

---

### The code

```python
class Solution:
    def twoSum(self, nums: list[int], target: int) -> list[int]:
        seen = {}  # number -> the index it was found at

        for i, num in enumerate(nums):
            partner = target - num

            # ask before writing, so a number cannot pair with itself
            if partner in seen:
                return [seen[partner], i]

            seen[num] = i

        return []
```

---

### Common mistakes

**Writing into the dictionary before looking in it.** The order of those two lines is the whole correctness argument. On `nums = [3, 3]` with `target = 6`, writing first records `3 -> 0`, then the lookup for the partner `3` finds that entry and the function returns `[0, 0]`, which uses one element twice. The expected answer is `[0, 1]`. The headline example `[2, 7, 11, 15]` returns `[0, 1]` either way, so this ships easily. Ask the dictionary about the partner first; only an element seen on an *earlier* step can be a legitimate partner.

**Letting the brute-force inner loop start at `i`.** If you fall back to the nested-loop version, the inner index has to begin at `i + 1`. Starting it at `i` tests each element against itself: on `nums = [3, 2, 4]` with `target = 6`, the first test is `3 + 3 = 6` and the function returns `[0, 0]`. The correct answer is `[1, 2]`.

**Returning the values instead of the indices.** The problem asks where the numbers are, not what they are. On `nums = [2, 7, 11, 15]` with `target = 9` that means `[2, 7]` where `[0, 1]` was expected. The algorithm is right and the submission is wrong, which is the most frustrating way to fail.

---

### Time and space complexity

#### Time: $O(n)$

The loop runs once per element and never goes back. Everything inside it is cheap: one subtraction, one dictionary lookup, one dictionary write. Dictionary operations do not get slower as the dictionary fills up, so the work per element stays flat.

That means the total work tracks the length of the array. Ten thousand numbers, ten thousand steps. Compare it with testing every pair, which on ten thousand numbers is about fifty million checks.

#### Space: $O(n)$

The notebook is the cost. In the worst case the answer is the last pair, so by then almost every number has been written down. The dictionary grows with the input, which is $O(n)$ extra memory.

This is the trade being made: spend memory on the notebook to avoid rescanning the array for every element.

---

### Remember this

For each number, the partner it needs is fixed at `target - num`, so the only question is whether you have seen that partner already. A dictionary answers that instantly, which turns a pairwise search into one pass. Check the dictionary before inserting, or an element will match itself. $O(n)$ time, $O(n)$ space.
