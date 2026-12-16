---
id: 4-group-anagrams
title: "49. Group Anagrams"
description: "Give every word a label that ignores letter order, then bucket by it"
sidebar_position: 4
sidebar_class_name: sidebar-medium
---

<span className="badge badge--warning margin-bottom--md">Medium</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Arrays & Hashing</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Hash Map</span>

> **Problem Statement:** Group the words in `strs` so that each group holds exactly those words that are rearrangements of one another. Return the groups in any order, and the words inside each group in any order.

---

### Examples

```text
Input:  strs = ["eat","tea","tan","ate","nat","bat"]
Output: [["bat"],["nat","tan"],["ate","eat","tea"]]

Explanation:
  Three groups. A word with no anagram, like
  bat, still forms a group of its own rather
  than being left out.
```

```text
Input:  strs = [""]
Output: [[""]]

Explanation:
  The empty string is a word like any other and
  comes back in a group by itself. Its label is
  the empty string, which is a valid key.
```

```text
Input:  strs = ["aab","abb"]
Output: [["aab"],["abb"]]

Explanation:
  Same letters, different quantities, so these
  are not anagrams. A label built from the set
  of distinct letters would wrongly merge them.
```

---

### Constraints

```text
1 <= strs.length <= 10^4
0 <= strs[i].length <= 100
strs[i] consists of lowercase English letters.
```

A word may be empty, which the `0` lower bound allows.

Words are at most 100 characters, so sorting one is cheap and the `k log k` per word never grows large. Lowercase only, which is what makes a 26 slot letter count a workable alternative label.

---

### Picture it

Anagrams are the same letters in a different order. `eat`, `tea` and `ate` are three arrangements of one bag of letters: one `a`, one `e`, one `t`.

So give each word a label that throws the order away and keeps only the letters. Any two anagrams will get exactly the same label, and any two words that are not anagrams will get different ones.

Once every word has a label, the grouping does itself. Put each word in the pile named by its label, and the piles are the answer.

---

### How to think about it

Comparing every word against every other word to test for anagram-ness is slow and awkward, and it gets worse as the list grows.

The label is the whole idea, and there are two natural ones:

- **Sort the letters.** `eat`, `tea` and `ate` all sort to `aet`. Simple to write and easy to remember.
- **Count the letters.** Record how many of each letter the word has, and use that count as the label. This avoids sorting, which matters when the words are long.

The sorted label is the one to reach for first, because it is one line and hard to get wrong. Use a dictionary that maps a label to the list of words carrying it. Walk the words once, append each to its list, and return the lists at the end.

A plain dictionary needs you to create the empty list the first time a label appears. `defaultdict(list)` does that for you, which keeps the loop to two lines.

---

### Walking through the example

Take `strs = ["eat", "tea", "tan", "ate", "nat", "bat"]`. The label is the word with its letters sorted.

1. **`eat`** has the label `aet`. No pile yet, so start one: `eat`.
2. **`tea`** has the label `aet`. That pile exists, so join it: `eat`, `tea`.
3. **`tan`** has the label `ant`. Start a new pile: `tan`.
4. **`ate`** has the label `aet`. Join the first pile: `eat`, `tea`, `ate`.
5. **`nat`** has the label `ant`. Join the second pile: `tan`, `nat`.
6. **`bat`** has the label `abt`. Start a third pile: `bat`.

Three piles, which is the answer.

---

### The code

```python
from collections import defaultdict

class Solution:
    def groupAnagrams(self, strs: list[str]) -> list[list[str]]:
        groups = defaultdict(list)

        for word in strs:
            # same letters give the same label, whatever the order
            label = "".join(sorted(word))
            groups[label].append(word)

        return list(groups.values())
```

---

### Common mistakes

**Using `sorted(word)` directly as the dictionary key.** `sorted` returns a list, and a list cannot be a dictionary key, so this raises `TypeError: unhashable type: 'list'` on the first word. Join it into a string with `"".join(sorted(word))`, or use `tuple(sorted(word))`. The fix is small; the point is that the error arrives before any logic is tested.

**Building the label from the set of distinct letters.** A set discards how many of each letter there are, so it cannot separate `aab` from `abb`. Running `["aab", "abb", "ab"]` through a set-based label puts all three in one group, when the correct answer is three groups of one. Anagrams are about quantities, so the label has to preserve them.

**Adding up the character codes as the label.** It is fast and it collides. `abc` is `97 + 98 + 99 = 294`, and `aad` is `97 + 97 + 100 = 294` as well, so the two are grouped together despite sharing no arrangement. Any label that maps different letter multisets to the same value will do this; sorting the letters or counting them does not.

---

### Time and space complexity

Two sizes matter here, so give them both names: `n` is how many words there are, and `k` is the length of the longest word.

#### Time: $O(n k \log k)$

Each word is handled once, and the expensive part of handling it is sorting its letters, which costs $k \log k$ for a word of length `k`. Do that `n` times and you get $O(n k \log k)$.

The dictionary work is free by comparison: looking up a label and appending to a list are both constant time.

If the words are long enough for that `log k` to hurt, swap the sorted label for a letter count, which builds the label in $O(k)$ and brings the total to $O(n k)$.

#### Space: $O(n k)$

Every word ends up stored in some pile, and the labels are about the same size as the words again. So the memory grows with the total amount of text handed in, not with anything smaller.

---

### Remember this

Anagrams differ only in order, so build a label that order cannot affect: the sorted letters, or a count of each letter. Bucket the words into a dictionary keyed by that label and return the buckets. $O(n k \log k)$ time with the sorted label, $O(n k)$ space.
