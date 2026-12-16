# Writing style for TopDown CS

The reader is preparing for interviews. Many are not native English
speakers. They are reading a hard idea for the first time, often late, often
tired. Every rule below comes from that one fact.

Run `npm run style:check` in `site/` before committing content.

## The one rule

**Say the thing plainly. Do not be clever.**

If a sentence would make a tired reader stop and work out what you meant,
it has failed, however well it reads aloud.

## Sentences

- Short. One idea each. Break a long sentence rather than adding a comma.
- No more than one metaphor at a time, and explain it before you lean on it.
- Never stack idioms. This is the sentence that started this document:

  > Two fingers do the same job with no copy at all, by cleaning on the fly
  > instead of up front.

  Three idioms in nineteen words. What it should have said:

  > Instead of removing the punctuation first, we ignore it while we
  > compare. We only ever look at two characters at a time, so we never need
  > the whole cleaned string in memory.

- Ask the reader the question before you answer it. This is the single most
  useful device on the site:

  > We had to build a new string to do it. Is there a way to get the same
  > answer without building anything new?

- Prefer "we" and "you" to the passive voice.

## Phrases to avoid

These are counted across the existing pages, so the list is what we actually
overuse, not a guess. The checker flags them.

| Instead of | Write |
| --- | --- |
| on the fly | as we go / while we compare |
| up front | first / before we start |
| under the hood | inside / what actually happens |
| for free | without any extra work / at no extra cost |
| buys you / earns its / pays for itself | what you get for it is... |
| falls out of | is a direct result of |
| at a stroke | in one step |
| does the same job | gets the same answer |
| the whole reason / is the whole point | why we do this is... |
| the trick is | the key idea is |
| the catch | the cost / the problem with this |

The point is not that these are bad English. It is that each one asks the
reader to translate, and a reader who is translating is not learning.

## Page structure

A DSA question page has these sections, in this order, as `###`.

**Required on every page:**

1. `### Picture it`, the mental image, before any code or notation.
2. `### How to think about it`. The naive idea first, then the question
   that motivates the better one, then the better one.
3. `### Walking through the example`, numbered steps on real input.
4. `### The code`, one block, commented sparingly.
5. `### Time and space complexity`, with `#### Time: $O(n)$` and
   `#### Space: $O(1)$` beneath it, each with the *reason*, not just the
   bound.
6. `### Remember this`, what to recall under pressure, in three sentences.

**Required on converted pages**, and the thing to add when converting one:

7. `### Examples`, right after the problem statement.
8. `### Constraints`, immediately after Examples.
9. `### Common mistakes`, after The code and before complexity.

A page counts as converted once it has any of 7 to 9, and the checker then
requires all three. `site/docs/dsa/4-two-pointers/1-valid-palindrome.md` is
the reference.

## Problem statements

One blockquote, opening `**Problem Statement:**`, before the examples.

**Lead with the task, not with the setup.** "You are given an array `nums`
and a `target`" spends a clause before any information arrives, and every
page was starting the same way. Name the thing to do first, and let the
inputs appear inside it.

| instead of | write |
| --- | --- |
| You are given an array `nums` and a number `target`. Find the two numbers that add up to `target` and return their positions. | Exactly one pair of numbers in `nums` adds up to `target`. Return the indices of those two numbers. |
| You are given a matrix. Read its values in a spiral. | Return every element of an `m x n` matrix in spiral order. |

**Say exactly what comes back.** Not "return their positions" when the
answer is indices, not "work out how much water" when the answer is a
single integer. If the order of the answer is free, say so. If the
indices count from one rather than zero, say so, because that is a wrong
submission rather than a wrong idea.

**Give the binding requirement its own clause, last.** In place, $O(n)$
time, constant extra memory, no division. These are what pick the
solution, so they should not be buried mid-sentence. Where a limit rules
an approach out, say which: "Run in $O(n)$ time, which rules out
sorting."

**Name the shape.** `n x n` when the matrix must be square, `m x n` when
it need not be. That one detail is the difference between a solution that
handles the real input and one that only handles the examples.

Three sentences is usually enough, and two is often better. Everything
that is a precise bound rather than a part of the task belongs in
Constraints, not here.

## Examples

Input, output and explanation go in **one** block. Split across a block and
a paragraph they read as two separate things.

**Keep every line under 56 characters.** A code fence does not wrap, so a
longer line disappears behind a horizontal scrollbar. This is why the
explanation starts on its own line with a two space indent instead of
hanging off `Explanation:`, which cost thirteen columns and pushed every
example off the edge of the page. The checker enforces the width.

```text
Input:  s = "race a car"
Output: false

Explanation:
  Cleaning this one gives "raceacar". Backwards that
  reads "racaecar", which is different, so it is
  not a palindrome.
```

Include the case that catches the common mistake, even when the official
problem does not list it. For 125 that is `"0P"`.

## Common mistakes

This section is the main reason to convert a page. It is worth more than any
amount of rewording, because it is the only part that says what will
actually go wrong.

Each entry names the mistake in bold, then traces a concrete input through
the wrong code to the wrong answer. Not "remember to handle empty input",
but what happens, step by step, and what it returns instead.

**Verify every claim by running it.** If the page says `"0P"` returns `True`
under `isalpha()`, run `isalpha()` on `"0P"`. A walkthrough that is subtly
wrong is worse than no walkthrough.

## Copying from LeetCode

LeetCode's terms describe their problem statements as copyrighted, and this
site carries ads, which makes a verbatim mirror of 169 of them a worse bet
than it would be for a personal repository. So:

- **Problem statement:** paraphrase in our own words. Never paste.
- **Example inputs and outputs:** fine to use the same values. They are
  short, and many predate LeetCode.
- **Example explanations:** write our own. This is the part that is really
  theirs, and ours teach better anyway.
- **Constraints:** quote as they are. There is one sensible way to write a
  constraint.
- **Always link** to the problem. The header does this from the manifest.

## Mechanics

- **No em dashes.** Anywhere. Use a comma, a full stop, or a colon.
- Maths in `$...$`: `$O(n)$`, not `O(n)` and not a code span.
- Difficulty and topic badges at the top, then the problem statement as a
  blockquote beginning `**Problem Statement:**`.
- `---` between sections.
- Frontmatter needs `id`, `title`, `description`, `sidebar_position` and
  `sidebar_class_name`. The manifest generator fails the build without them.
- DSA pages use no admonitions. `:::decision` and `:::broke` belong to the
  design walkthroughs.

## Converting the rest

One batch at a time, smallest topic first, with the batch read before the
next one starts. The checker reports how many pages are still unconverted.
