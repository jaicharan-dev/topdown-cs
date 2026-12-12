---
id: 1-valid-palindrome
title: "125. Valid Palindrome"
description: "Compare from both ends, stepping over anything that is not a letter or digit"
sidebar_position: 1
sidebar_class_name: sidebar-easy
---

<span className="badge badge--success margin-bottom--md">Easy</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Two Pointers</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Opposite Ends</span>

> **Problem Statement:** You are given a string `s`. Decide whether it reads the same forwards and backwards. Ignore capital letters, and ignore every character that is not a letter or a digit.

---

### Examples

```text
Input:  s = "A man, a plan, a canal: Panama"
Output: true

Explanation: Keep only the letters and digits, and make them lowercase.
             That gives "amanaplanacanalpanama". Read it backwards and
             you get exactly the same string.
```

```text
Input:  s = "race a car"
Output: false

Explanation: Cleaning this one gives "raceacar". Backwards it reads
             "racaecar", which is different, so it is not a palindrome.
```

```text
Input:  s = " "
Output: true

Explanation: There are no letters or digits here, so cleaning it leaves
             an empty string. An empty string reads the same in both
             directions. This case is easy to forget, and it is the one
             that crashes a careless solution.
```

```text
Input:  s = "0P"
Output: false

Explanation: Digits have to be compared too, not skipped. "0" and "P"
             are not the same character, so the answer is false.
```

Watch that last one. It is the test case that catches the most common mistake on this problem, and we come back to it below.

---

### Constraints

```text
1 <= s.length <= 2 * 10^5
s consists only of printable ASCII characters.
```

The string can be long, so we want a single pass and not a solution that checks every pair.

---

### Picture it

Imagine the string written out on a long strip of paper.

Put your left finger on the first character and your right finger on the last one. Compare the two characters. If they are the same, move both fingers one step towards the middle. Keep doing this until your fingers meet.

If every comparison matched, the string is a palindrome.

The punctuation is the only extra thing to deal with. Spaces, commas and colons do not take part in the reading. So when a finger lands on one of them, it does not compare anything and it does not wait for the other finger. It just keeps moving in its own direction until it finds a letter or a digit.

---

### How to think about it

The first idea most people have is to clean the string before comparing anything.

Go through `s`, keep only the letters and digits, make them lowercase, and build a new string from them. Then compare that new string with its own reverse. If they match, the answer is `true`.

This works, it is short, and it is worth saying out loud in an interview as your first answer:

```python
cleaned = [c.lower() for c in s if c.isalnum()]
return cleaned == cleaned[::-1]
```

But look at what it costs. We had to build a new string to hold the cleaned characters, and then a second one to hold the reverse. Both are about as long as the input, so this uses $O(n)$ extra memory.

So here is the question to ask yourself before reading on. **Is there a way to get the same answer without building anything new? Can we check the original string exactly as it is, without changing it?**

Yes, and the idea is simple. Instead of removing the punctuation first, we ignore it while we compare. We only ever look at two characters at a time, so we never need the whole cleaned string in memory at once.

That is what two pointers do here. We keep two numbers, `left` and `right`. `left` starts at index 0 and `right` starts at the last index. Each turn of the loop does three things:

- **Move `left` forward** while it is sitting on something that is not a letter or a digit.
- **Move `right` backward** in the same way.
- **Compare** the two characters, in lowercase. If they are different, the answer is `false` straight away. If they are the same, move both pointers one step inward.

If the pointers meet without ever finding a mismatch, the answer is `true`.

One detail matters. The two skip loops need the same `left < right` check that the outer loop has. Without it, a string made only of punctuation will push a pointer straight past the end of the string. We will look at exactly why in a moment.

---

### Walking through the example

Take `s = "A man, a plan, a canal: Panama"`. The string is 30 characters long, so `left` starts at 0 and `right` starts at 29.

1. `left` is on `A` and `right` is on `a`. Both are letters. In lowercase they are both `a`, so they match. Move both inward.
2. `left` is now on a space, so it skips forward to `m`. `right` is on `m`. They match. Move both inward.
3. `a` and `a` match. Then `n` and `n` match.
4. `left` is now on the comma after `man`. It skips the comma, then skips the space after it, and lands on `a`. `right` is already on `a`. They match.
5. `left` skips another space and lands on `p`. `right` is on `P`. In lowercase both are `p`, so they match.
6. Now the right side has the skipping to do. `left` is on `l`. `right` is on a space, so it moves back, finds a colon, moves back again, and lands on `l`. They match.
7. The next few comparisons match: `a` with `a`, `n` with `n`, `a` with `a`.
8. `left` skips the last space. At this point both pointers are sitting on the same character, the `c` in the middle of `canal`. The code compares `c` with itself, which of course matches, and then the pointers cross and the loop ends.

Nothing ever mismatched, so the answer is `true`.

Step 8 is worth noticing. When a string has an odd number of letters, the middle character can end up being compared against itself. That is harmless, because a character always equals itself, and it costs us one extra comparison.

---

### The code

```python
class Solution:
    def isPalindrome(self, s: str) -> bool:
        left, right = 0, len(s) - 1

        while left < right:
            # step over anything that is not a letter or a digit
            while left < right and not s[left].isalnum():
                left += 1
            while left < right and not s[right].isalnum():
                right -= 1

            if s[left].lower() != s[right].lower():
                return False

            left += 1
            right -= 1

        return True
```

---

### Common mistakes

**Using `isalpha()` instead of `isalnum()`.** This is the big one, and it is why `"0P"` is in the examples above. `isalpha()` is true only for letters, so a digit looks like punctuation to it and gets skipped.

Trace `"0P"` with `isalpha()`. `left` is 0 and `right` is 1. The skip loop sees that `0` is not a letter, so it moves `left` to 1. Now `left` and `right` are both 1, so the skip loop stops. The code compares `P` with itself, which matches, and returns `true`. The correct answer is `false`. Use `isalnum()`, which is true for letters **and** digits.

**Leaving `left < right` out of the skip loops.** Try `s = ",,,"`. `left` is 0 and `right` is 2, so the outer loop runs. The left skip loop now walks forward over all three commas, reaches index 3, and reads past the end of the string. In Python that is an `IndexError`. The guard stops the pointer the moment it reaches `right`.

**Forgetting to lowercase.** `A` and `a` are different characters. The very first comparison in the main example fails without `.lower()`.

**Assuming an empty result is invalid.** After cleaning, `" "` has nothing left in it. That is still a palindrome and the answer is `true`. The code gets this right on its own, because `left < right` is false immediately and it returns `true` without comparing anything.

---

### Time and space complexity

#### Time: $O(n)$

There are two loops inside the main loop, which makes this look slower than it is. It is still linear, and here is why.

`left` only ever moves forward. `right` only ever moves backward. Neither one goes back on itself, and they stop as soon as they meet. So every index in the string is visited at most once across the entire run, no matter which loop does the visiting. A character skipped by an inner loop is a character that no pointer will ever look at again.

Add it all up and you get at most $n$ steps.

#### Space: $O(1)$

We store two integers, `left` and `right`, and nothing else. Calling `.lower()` on a single character does not copy the input string.

Compare that with the cleaning approach from earlier, which needs $O(n)$ memory for the cleaned string and its reverse. Same answer, same running time, less memory.

---

### Remember this

Walk one pointer in from each end. Step over anything that is not a letter or a digit, compare the characters in lowercase where they land, and stop the moment two of them disagree.

Use `isalnum()` and not `isalpha()`, or `"0P"` will return the wrong answer. Put the same `left < right` guard inside the skip loops as the outer loop has, or a string of pure punctuation will run off the end.

$O(n)$ time and $O(1)$ space, where cleaning the string first would cost $O(n)$ memory.
