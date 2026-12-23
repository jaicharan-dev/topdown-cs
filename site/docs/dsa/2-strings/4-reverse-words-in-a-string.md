---
id: 4-reverse-words-in-a-string
title: "151. Reverse Words in a String"
description: "Split on whitespace, flip the list, join with single spaces"
sidebar_position: 4
sidebar_class_name: sidebar-medium
---

<span className="badge badge--warning margin-bottom--md">Medium</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Strings</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Two Pointers</span>

> **Problem Statement:** Reverse the order of the words in `s` and return the result. A word is any run of non-space characters. The answer must have exactly one space between words and none at either end, however the input was spaced.

---

### Examples

```text
Input:  s = "the sky is blue"
Output: "blue is sky the"

Explanation:
  Four words, put back in the opposite order.
  The words themselves are not reversed: blue
  is still spelled blue.
```

```text
Input:  s = "  hello world  "
Output: "world hello"

Explanation:
  The spaces at both ends are not part of any
  word, so they are dropped. The answer starts
  and ends with a letter.
```

```text
Input:  s = "a good   example"
Output: "example good a"

Explanation:
  Three spaces sit between good and example in
  the input. However many there are, they are
  one separator, and the answer puts a single
  space between each pair of words.
```

The last two are the ones that catch a careless split, and we come back to them below.

---

### Constraints

```text
1 <= s.length <= 10^4
s contains English letters, digits and spaces.
There is at least one word in s.
```

Only the space character appears, so there are no tabs or newlines to worry about. At least one word means the answer is never empty.

---

### Picture it

The words themselves are untouched. `blue` is still spelled `blue`. Only their order flips, so this is a reversal of a list of words, not a reversal of characters.

The second half of the problem is tidying. The input may arrive with spaces at the front, spaces at the end, and several spaces between words. All of that has to be flattened to a single space between neighbouring words and nothing on either side.

So there are really two jobs: cut the string into words, ignoring however much whitespace sits between them, then put them back together in the opposite order.

---

### How to think about it

Cutting into words is the part worth being careful about, because the obvious way to do it is subtly wrong. Splitting on the single character `" "` turns two spaces in a row into an empty word, and those empty words become stray spaces when you join everything back up.

Python's `split()` with no argument does the right thing on its own: it treats any run of whitespace as one separator and throws the empties away. `"  the   sky  "` becomes exactly `the`, `sky`, with no blanks in the list and nothing from the ends.

After that, reverse the list and join with a single space. The tidying is already done by the way the split worked, so there is no trimming step at the end.

**If an interviewer asks for the in-place version**, meaning working on a character array with no extra storage, the classic approach is two reversals. Reverse the entire string first, which puts the words in the right order but spells each one backwards. Then reverse each word in place, which fixes the spelling and leaves the order alone. It is worth being able to describe that, but it cannot be done on a Python string, because strings cannot be modified once created.

---

### Walking through the example

Take `s = "the sky is blue"`.

1. **Split on whitespace:** `the`, `sky`, `is`, `blue`.
2. **Reverse the list:** `blue`, `is`, `sky`, `the`.
3. **Join with one space:** `"blue is sky the"`.

Now take the messier `s = "  hello   world  "`. The split still gives exactly `hello`, `world`, because leading, trailing and repeated spaces are all absorbed. Reversing and joining gives `"world hello"`, already correctly spaced.

---

### The code

```python
class Solution:
    def reverseWords(self, s: str) -> str:
        # split() with no argument absorbs every run of whitespace
        return " ".join(reversed(s.split()))
```

---

### Common mistakes

**Splitting on the space character.** `s.split(" ")` and `s.split()` look interchangeable and are not. Given an argument, `split` cuts at every single occurrence, so two spaces in a row produce an empty string between them. With no argument it treats any run of whitespace as one separator and discards the empties.

Trace `s = "  hello   world  "` with `s.split(" ")`. The result is `['', '', 'hello', '', '', 'world', '', '']`, eight items where only two are words. Reversing and joining gives `"  world   hello  "`, which has the leading and trailing spaces back and three spaces in the middle. The correct answer is `"world hello"`.

**Stripping first and then splitting on the space.** This fixes the ends and leaves the middle broken, which makes it harder to spot.

Trace `s = "a  b"`. Stripping changes nothing, and splitting on `" "` gives `['a', '', 'b']`. Reversing gives `['b', '', 'a']` and joining puts a space on each side of the empty string, so the answer is `"b  a"` with two spaces. The correct answer is `"b a"`.

**Reversing the characters instead of the words.** The problem reverses a list of words, not a string of characters.

Trace `s = "the sky is blue"` with `s[::-1]`. The result is `"eulb si yks eht"`. Every word is now spelled backwards and the order happens to be right, which is exactly why the two-reversal method works: reversing the whole string is only the first half of it, and each word still has to be reversed back.

---

### Time and space complexity

#### Time: $O(n)$

The split reads the string once. Reversing a list of `w` words is `w` steps, and `w` can never be more than `n`. The join writes each character of the answer once. Every stage is one sweep over the data, so the total is linear in the length of the string.

#### Space: $O(n)$

The list of words holds all the characters of the input, and the joined result is another copy of roughly the same size. Both grow with the input.

That is unavoidable in Python, because strings cannot be changed after they are created, so producing a different string means building a new one. In a language where you are handed a mutable character array, the two-reversal method does the job with $O(1)$ extra space.

---

### Remember this

Split on runs of whitespace, reverse the list, join with a single space. Splitting on the space character instead creates empty words out of repeated spaces, which turn into stray spaces in the answer. For the in-place version on a character array: reverse the whole string, then reverse each word back. $O(n)$ time, $O(n)$ space in Python.
