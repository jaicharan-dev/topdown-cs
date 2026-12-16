---
id: 2-contains-duplicate
title: "217. Contains Duplicate"
description: "Carry a bag of what you have seen and stop at the first repeat"
sidebar_position: 2
sidebar_class_name: sidebar-easy
---

<span className="badge badge--success margin-bottom--md">Easy</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Arrays & Hashing</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Hash Set</span>

> **Problem Statement:** Return `true` if any value in `nums` appears at least twice, and `false` if every value is distinct.

---

### Examples

```text
Input:  nums = [1,2,3,1]
Output: true

Explanation:
  The 1 appears at index 0 and index 3. How far
  apart they are does not matter, and neither
  does which value repeated.
```

```text
Input:  nums = [1,2,3,4]
Output: false

Explanation:
  Every value is distinct, so the whole array
  has to be read before answering. This is the
  worst case for the running time, and the case
  that catches a check done after the insert.
```

```text
Input:  nums = [1,1,1,3,3,4,3,2,4,2]
Output: true

Explanation:
  The answer arrives on the second element, and
  nothing after it is read. One repeat is
  enough; there is no need to count them.
```

---

### Constraints

```text
1 <= nums.length <= 10^5
-10^9 <= nums[i] <= 10^9
```

A hundred thousand elements is the number that decides the approach. Comparing every pair is about five billion comparisons, and so is a membership test against a list.

The array is never empty, so there is no empty case to reason about.

---

### Picture it

You are reading the numbers one at a time, and you carry a bag. Every number you read goes into the bag. Before each one goes in, you check whether it is already in there.

The first time a number is already in the bag, you have your answer and you can stop reading. You do not care which number repeated, or how many times, or where. One repeat is enough.

---

### How to think about it

Comparing every number with every other number answers the question, but it does far too much work. It keeps re-reading the earlier part of the array for each new element.

Sorting is another way. Once the array is sorted, duplicates sit next to each other, so a single scan comparing neighbours finds them. That is a real solution and it needs almost no extra memory, but sorting costs $O(n \log n)$, which is more than this problem needs.

The bag is the better fit. A set tells you whether something is inside it instantly, however full it is. So one walk through the array is enough: check, then add. The moment a check succeeds, return `true`. If you reach the end without one, every value was different, so return `false`.

---

### Walking through the example

Take `nums = [1, 2, 3, 1]`.

1. **`1`** is not in the bag. Put it in.
2. **`2`** is not in the bag. Put it in.
3. **`3`** is not in the bag. Put it in.
4. **`1`** is already in the bag. Return `true`.

---

### The code

```python
class Solution:
    def containsDuplicate(self, nums: list[int]) -> bool:
        seen = set()

        for num in nums:
            # the check has to come before the insert
            if num in seen:
                return True
            seen.add(num)

        return False
```

---

### Common mistakes

**Inserting before checking.** With the insert first, the very first element is already in the set when it is tested, so the function returns `true` immediately for any non-empty array. On `nums = [1, 2, 3, 4]` it answers `true` when every value is distinct. The test has to ask about the elements seen *before* this one.

**Returning `false` from inside the loop.** The `false` belongs after the loop, once every element has been read without a repeat. Put it in the loop body and the function answers after looking at a single element: on `nums = [1, 2, 3, 1]` it returns `false`, having never reached the repeat at the end. A clue is that the result stops depending on anything but the first element.

**Using a list instead of a set for what has been seen.** `if num in seen` reads identically for both, and that is the problem: on a list it scans every element already stored, turning the walk into $O(n^2)$. The answer is right and the submission times out. Measured on 40,000 distinct values, the set version finished in 0.003 seconds and the list version took 5.3 seconds, around 1,700 times slower, and the real limit is 100,000. A set is a hash table, and membership in it does not get slower as it fills.

---

### Time and space complexity

#### Time: $O(n)$

Each number is looked at once, and the two things done to it, a membership check and an insert, both take constant time in a set.

Returning early helps in practice. An array that starts with two `5`s is finished after two steps. But complexity describes the worst case, and the worst case is an array with no duplicates at all, where every element has to be read. That is $O(n)$.

#### Space: $O(n)$

The bag can end up holding the whole array. If there are no duplicates, every one of the `n` numbers gets inserted, so the extra memory grows with the input.

If memory mattered more than speed, the sorting approach trades it the other way: $O(1)$ extra space, but $O(n \log n)$ time.

---

### Remember this

A set answers "have I seen this before" in constant time, so one pass is enough. Check before inserting, and return at the first repeat. $O(n)$ time and $O(n)$ space, or sort instead to spend $O(n \log n)$ time and save the memory.
