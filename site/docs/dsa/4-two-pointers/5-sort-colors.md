---
id: 5-sort-colors
title: "75. Sort Colors"
description: "Three boundaries, one sweep, and a value swapped back from the end that still needs checking"
sidebar_position: 5
sidebar_class_name: sidebar-medium
---

<span className="badge badge--warning margin-bottom--md">Medium</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Two Pointers</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Dutch National Flag</span>

> **Problem Statement:** You are given an array holding only the values `0`, `1` and `2`. Sort it in place so all the `0`s come first, then the `1`s, then the `2`s. Do it in a single pass, without calling a sorting function.

---

### Examples

```text
Input:  nums = [2,0,2,1,1,0]
Output: [0,0,1,1,2,2]

Explanation:
  Two of each value, so the finished array is
  three blocks of two.
```

```text
Input:  nums = [2,0,1]
Output: [0,1,2]

Explanation:
  The 2 at the front swaps to the back on the
  very first step, and the value it brings
  forward has never been looked at. The scanner
  has to examine it rather than step past it.
```

```text
Input:  nums = [1,0]
Output: [0,1]

Explanation:
  Only two values, and the 0 is the last one.
  A loop that stops before the final position
  never reaches it and returns [1,0]. This is
  the case that catches that off by one.
```

---

### Constraints

```text
n == nums.length
1 <= n <= 300
nums[i] is either 0, 1, or 2.
```

Three hundred values is nothing, so speed is not the real test here. The follow up is, and it asks for one pass and constant space, which is what rules out the obvious counting answer.

---

### Picture it

With only three possible values, the finished array is three blocks: zeros, then ones, then twos.

So the array can be thought of as four regions while the work is going on:

```text
[ sorted 0s | sorted 1s | unexamined | sorted 2s ]
```

Three markers hold those regions apart. `low` is the first slot after the zeros. `high` is the last slot before the twos. `i` is the scanner, walking through the unexamined middle.

Every value the scanner meets gets sent to one of the three blocks, and the unexamined middle shrinks from both sides. When it disappears, the array is sorted.

---

### How to think about it

The scanner looks at `nums[i]` and does one of three things.

- **It is a `0`.** It belongs at the front, so swap it with whatever is at `low`, then move `low` and `i` both forward.
- **It is a `1`.** It is already in the middle block where it belongs, so just move `i` forward.
- **It is a `2`.** It belongs at the back, so swap it with whatever is at `high` and move `high` backwards.

Look carefully at that last case. **`i` does not move.** The value that just arrived from the back has never been examined, so the scanner has to look at it next. Advancing past it is the single most common way to get this wrong, and it silently leaves stray values in the middle.

The zero case is different, and it is fair to ask why `i` can safely move there. Everything to the left of `i` has already been examined, so the value swapped up from `low` is something the scanner has seen before, and it can only be a `1`. Moving over it loses nothing.

The loop runs while `i` has not passed `high`. Once it does, there is no unexamined region left.

---

### Walking through the example

Take `nums = [2, 0, 2, 1, 1, 0]`, with `low = 0`, `i = 0`, `high = 5`.

1. **`nums[0]` is `2`.** Swap with position `5`: `[0, 0, 2, 1, 1, 2]`. Now `high = 4`, and `i` stays at `0`.
2. **`nums[0]` is `0`.** Swap with position `0`, which changes nothing. Now `low = 1`, `i = 1`.
3. **`nums[1]` is `0`.** Again a self-swap. Now `low = 2`, `i = 2`.
4. **`nums[2]` is `2`.** Swap with position `4`: `[0, 0, 1, 1, 2, 2]`. Now `high = 3`, and `i` stays at `2`.
5. **`nums[2]` is `1`.** Leave it, `i = 3`.
6. **`nums[3]` is `1`.** Leave it, `i = 4`. That is past `high`, so the sweep ends.

The array is `[0, 0, 1, 1, 2, 2]`.

---

### The code

```python
class Solution:
    def sortColors(self, nums: list[int]) -> None:
        low, i, high = 0, 0, len(nums) - 1

        while i <= high:
            if nums[i] == 0:
                nums[low], nums[i] = nums[i], nums[low]
                low += 1
                i += 1
            elif nums[i] == 2:
                nums[high], nums[i] = nums[i], nums[high]
                high -= 1
                # i stays put: the value from the back has not been examined
            else:
                i += 1
```

---

### Common mistakes

**Advancing `i` after swapping a `2`.** The value that comes back from `high` has never been examined, and stepping over it means it is never checked. Take `nums = [1, 2, 0]`. The `1` is left alone and `i` moves to `1`. The `2` there swaps with position `2`, giving `[1, 0, 2]`, and `high` drops to `1`. If `i` also advances it becomes `2`, which is past `high`, so the loop ends and the answer is `[1, 0, 2]`. The `0` that was just swapped into the middle was never looked at. Leave `i` where it is and the next pass sees that `0`, sends it to the front, and produces `[0, 1, 2]`.

**Writing `while i < high` instead of `while i <= high`.** The two markers can land on the same slot, and that slot still holds an unexamined value. On `nums = [1, 0]`, `i` and `high` both start able to move: the `1` at position `0` is left alone and `i` becomes `1`. Now `i < high` is `1 < 1`, which is false, so the loop stops without ever looking at the `0` at position `1`. The answer comes back as `[1, 0]`. With `<=` that last slot is examined, the `0` is swapped down, and the result is `[0, 1]`.

**Moving `low` without moving `i` on a `0`.** It is tempting to treat the `0` case like the `2` case and leave the scanner alone. It is not symmetric, and it does not terminate. On `nums = [0, 0]`, `i` stays at `0` while `low` climbs: `0`, then `1`, then `2`. At that point the swap reads `nums[2]` on a two element array and raises an `IndexError`. The `2` case leaves `i` still because the incoming value is unknown; the `0` case advances it because the incoming value has already been seen and can only be a `1`.

---

### Time and space complexity

#### Time: $O(n)$

Each pass of the loop either moves `i` forward or moves `high` backward, so the gap between them shrinks every single time. It starts at `n` and the loop ends when it closes, which caps the number of passes at `n`.

That is what "single pass" means here, even though `i` sometimes stands still.

#### Space: $O(1)$

Three indices, and every move is a swap inside the array.

Counting the three values and then rewriting the array from those counts is the other classic answer. It is simple and also $O(n)$, but it reads the array twice, which this problem explicitly rules out.

---

### Remember this

Three markers: zeros settle below `low`, twos settle above `high`, and `i` scans the middle. Swap a `0` down and advance both, leave a `1` alone, swap a `2` up and **do not advance `i`**, because the value that came back from the end has not been looked at yet. $O(n)$ time, $O(1)$ space, one pass.
