---
id: 2-merge-sorted-array
title: "88. Merge Sorted Array"
description: "Fill from the back, where the space is already empty"
sidebar_position: 2
sidebar_class_name: sidebar-easy
---

<span className="badge badge--success margin-bottom--md">Easy</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Two Pointers</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Reverse Three Pointers</span>

> **Problem Statement:** Merge the sorted array `nums2` into the sorted array `nums1` so that `nums1` ends up sorted. `nums1` holds its `m` real values followed by exactly `n` spare slots, one for each value of `nums2`. Do it in place, writing into those slots.

---

### Examples

```text
Input:  nums1 = [1,2,3,0,0,0], m = 3
        nums2 = [2,5,6], n = 3
Output: [1,2,2,3,5,6]

Explanation:
  The first three slots of nums1 hold its real
  values and the last three are spare room. All
  six values end up sorted in nums1 itself.
```

```text
Input:  nums1 = [1], m = 1
        nums2 = [], n = 0
Output: [1]

Explanation:
  nums2 is empty, so there is nothing to merge.
  A loop that runs while nums2 still has values
  does nothing at all here, which is correct.
```

```text
Input:  nums1 = [0], m = 0
        nums2 = [1], n = 1
Output: [1]

Explanation:
  m is 0, so the single slot in nums1 is spare
  room rather than a value. The 0 sitting there
  is padding, and treating it as data is the
  mistake this case catches.
```

That last one is worth keeping in mind. `m` and `n` are counts of real values, not sizes of the arrays, and `m` is allowed to be `0`.

---

### Constraints

```text
nums1.length == m + n
nums2.length == n
0 <= m, n <= 200
1 <= m + n <= 200
-10^9 <= nums1[i], nums2[j] <= 10^9
```

The arrays are tiny, so almost anything passes. The reason to care is the follow up, which asks for $O(m + n)$ time, and that rules out sorting the whole thing after a naive copy.

---

### Picture it

Merging two sorted piles is familiar: look at the top card of each, take the smaller one, repeat.

The trouble here is where to put the card you take. The answer has to go into `nums1`, and `nums1` is already holding its own values at the front. Writing the first merged value into position `0` would destroy the `1` living there before it has been merged.

But look at the shape of `nums1`. The front is occupied and the **back is empty**. So fill from the back.

The largest value of the whole merge belongs in the very last slot, which is spare room. The next largest belongs in the second to last, also spare. By the time the writing position catches up with the values still waiting to be read, every one of those has already been copied somewhere safer.

---

### How to think about it

Three positions, all moving backwards:

- **`i`** reads the last unmerged value of `nums1`, starting at `m - 1`.
- **`j`** reads the last unmerged value of `nums2`, starting at `n - 1`.
- **`write`** is where the next value goes, starting at the final slot, `m + n - 1`.

Each pass compares what `i` and `j` point at, writes the larger one to `write`, and steps that reader back along with the writer.

The loop only needs to run **while `j` still has values**. If `nums2` empties first, everything left in `nums1` is already sitting in the right place, so there is nothing to do. If `nums1` empties first, the rest of `nums2` still has to be copied over, and the loop handles that because `i` falling below zero makes the comparison fall to the `nums2` side every time.

Writing can never clobber an unread value. At any moment the writer has placed exactly as many values as the two readers have consumed, so it is always at least as far right as either of them.

---

### Walking through the example

Take `nums1 = [1, 2, 3, 0, 0, 0]` with `m = 3`, and `nums2 = [2, 5, 6]` with `n = 3`.

1. **`3` against `6`.** Six wins, so it goes into the last slot: `[1, 2, 3, 0, 0, 6]`.
2. **`3` against `5`.** Five wins: `[1, 2, 3, 0, 5, 6]`.
3. **`3` against `2`.** Three wins: `[1, 2, 3, 3, 5, 6]`. Note the `3` has now been copied rightward, and its old slot is free.
4. **`2` against `2`.** Neither is larger, so the one from `nums2` is taken: `[1, 2, 2, 3, 5, 6]`.
5. **`nums2` is empty**, so the loop stops. The `1` and `2` still at the front were never moved, and they are exactly where they belong.

---

### The code

```python
class Solution:
    def merge(self, nums1: list[int], m: int, nums2: list[int], n: int) -> None:
        i, j, write = m - 1, n - 1, m + n - 1

        while j >= 0:
            # i running out means the rest of nums2 goes straight in
            if i >= 0 and nums1[i] > nums2[j]:
                nums1[write] = nums1[i]
                i -= 1
            else:
                nums1[write] = nums2[j]
                j -= 1

            write -= 1
```

---

### Common mistakes

**Merging from the front.** This is the instinct, and it destroys data. Take `nums1 = [4, 5, 6, 0, 0, 0]` with `m = 3` and `nums2 = [1, 2, 3]`. The first comparison is `4` against `1`, so `1` is written to position `0` and the `4` that lived there is gone. Nothing else holds a copy of it. The second comparison reads position `0` again, which now says `1`, so `1` looks like the smallest remaining value a second time. The run finishes with `[1, 1, 1, 1, 2, 3]`. Start at the back, where every slot you write into is spare room.

**Running the loop while `i >= 0` instead of `j >= 0`.** The two are not interchangeable. Same input: the back-to-front merge writes `6`, then `5`, then `4`, and now `i` is `-1`. The loop sees that and stops, leaving `1`, `2` and `3` in `nums2` and never copying them. The result is `[4, 5, 6, 4, 5, 6]`. Values left over in `nums1` are already in place, so `nums1` emptying is harmless; values left over in `nums2` still have to be moved, so `nums2` is the one to wait for.

**Starting `i` at `m` rather than `m - 1`.** `m` is a count, and the last real value sits at `m - 1`. Starting at `m` reads the first slot of padding. With `nums1 = [1, 2, 3, 0, 0, 0]`, `m = 3` and `nums2 = [2, 5, 6]`, the reader begins on that padding `0`, which loses every comparison, so all of `nums2` is written first and the merge ends at `[1, 2, 3, 2, 5, 6]`. That is not even sorted, and the `3` never moved.

---

### Time and space complexity

#### Time: $O(m + n)$

Every pass of the loop places exactly one value and never revisits it. There are `m + n` values in total, so that is the number of passes.

#### Space: $O(1)$

Three indices. The merge happens inside the array you were given, using the spare room it already came with.

Merging forwards into a temporary array and copying back would also be $O(m + n)$ time, but it would cost $O(m + n)$ extra memory, which is exactly what the back-to-front approach avoids.

---

### Remember this

Filling from the front overwrites values that have not been merged yet. Filling from the back writes into the spare room first, and the writer can never catch up with either reader. Run the loop while `nums2` still has values, since anything left in `nums1` is already in place. $O(m + n)$ time, $O(1)$ space.
