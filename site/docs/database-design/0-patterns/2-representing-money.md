---
id: 2-representing-money
title: "Representing Money"
description: "Money is not a number, it is an amount in a currency, and the two mistakes that follow from forgetting that are storing it as a float and splitting a bill into thirds"

sidebar_position: 2
sidebar_class_name: sidebar-medium
---

<span className="badge badge--warning margin-bottom--md">Medium</span>
<span className="badge badge--secondary margin-left--sm margin-bottom--md">Schema Patterns</span>

> **Interview Question:** "What column type would you use for a money amount, and why not a float? How do you split 100 rupees three ways? Where does the currency live?"

---

### Picture it

Three people split a 100 rupee bill. Each owes 33.333... rupees. You round to 33.33 and store three rows.

The three rows sum to 99.99.

A rupee has gone missing. Not lost in the sense of a bug somewhere else: the arithmetic itself cannot be done. One hundred does not divide into three equal amounts of whole paise, and no amount of care with data types will make it.

This is the heart of the money problem. Two separate things go wrong, and people usually only know about the first.

The first is **representation**: a float cannot hold 0.1 exactly, so amounts drift. That one has a clean fix.

The second is **allocation**: some amounts genuinely cannot be divided evenly, so you have to decide who gets the extra paisa and write that decision down. That one has no clean fix, only an explicit choice.

### The proper terms

#### Never a float

`FLOAT` and `DOUBLE` are binary floating point. They store a number as a binary fraction, and 0.1 in binary is a repeating expansion, in the same way 1/3 in decimal is. So 0.1 is stored as the nearest representable value, which is slightly off.

```sql
-- In most engines, with a double column:
SELECT 0.1 + 0.2 = 0.3;   -- false
```

Add a few thousand of those together and the error is visible in the total. Worse, it is not reproducible across different orders of addition, so two correct-looking reports disagree and nobody can say which is right.

#### Two acceptable representations

**`DECIMAL` / `NUMERIC`.** Exact decimal arithmetic with a declared precision and scale. `DECIMAL(19, 4)` holds 19 significant digits with 4 after the point. The database refuses to silently lose precision.

```sql
amount DECIMAL(19, 4) NOT NULL
```

**Integer minor units.** Store the number of paise, or cents, as a `BIGINT`. 100 rupees is `10000`. All arithmetic is integer arithmetic, which is exact, fast, and impossible to get subtly wrong.

```sql
amount_minor BIGINT NOT NULL   -- paise
```

Both are correct. Integers are the usual pick in ledgers and payment systems, because the type system then makes it hard to write a fractional amount at all. `DECIMAL` is friendlier when amounts get multiplied by rates and percentages, since you are not rescaling by hand constantly.

What you must not do is mix them, or store the same concept as `DECIMAL` in one table and `BIGINT` paise in another. Someone will eventually join the two.

#### Not every currency has two decimal places

The assumption that one unit is a hundred minor units is wrong often enough to matter. The Japanese yen has no minor unit at all. The Kuwaiti dinar has three decimal places, so one dinar is a thousand fils. A few currencies historically used non-decimal subdivisions.

So "store paise" is really "store minor units, and know the exponent for this currency". If you only ever handle rupees, the distinction costs nothing to ignore and costs a migration to add later.

#### The currency travels with the amount

An amount without a currency is not money, it is a number. Two columns, always together:

```sql
amount_minor  BIGINT NOT NULL,
currency      CHAR(3) NOT NULL   -- ISO 4217: INR, USD, JPY
```

The constraint people forget is that you cannot add two amounts in different currencies, and SQL will happily let you. `SUM(amount_minor)` across a mixed-currency table returns a number that means nothing. Either partition the query by currency, or forbid mixed currencies in the table with a check, or convert first and record what rate you used.

#### Exchange rates are facts about a moment

If you convert, the rate is not a property of the currency pair, it is a property of the currency pair at a time. Store it on the row:

```sql
amount_minor      BIGINT NOT NULL,
currency          CHAR(3) NOT NULL,
base_amount_minor BIGINT NOT NULL,   -- converted, for reporting
base_currency     CHAR(3) NOT NULL,
fx_rate           DECIMAL(18, 8) NOT NULL,
fx_rate_at        TIMESTAMPTZ NOT NULL
```

Now a report from last March can be reproduced, because the rate it used is sitting in the row rather than in whatever the rates table says today.

#### Allocation, and the stray paisa

Back to 100 rupees between three people. You have 10000 paise and three shares.

```
10000 / 3 = 3333 paise each, remainder 1
```

The remainder must go somewhere, and the only wrong answer is to drop it. The common policies:

- **Largest remainder.** Give the extra unit to whoever was rounded down the most. Fairest when shares are unequal.
- **First n participants.** Deterministic and simple: the first one in some stable order gets the extra paisa.
- **House absorbs it.** The platform takes the difference, which keeps every user's number round.

Whichever you pick, the test is the same and it is non-negotiable: **the parts must sum to the whole**.

```python
def allocate(total_minor: int, weights: list[int]) -> list[int]:
    """Split total across weights so the parts always sum to total."""
    total_weight = sum(weights)
    # Floor share for everyone, then hand out what is left.
    shares = [total_minor * w // total_weight for w in weights]
    remainder = total_minor - sum(shares)

    # Largest remainder first: who lost the most to flooring.
    losses = sorted(
        range(len(weights)),
        key=lambda i: (total_minor * weights[i]) % total_weight,
        reverse=True,
    )
    for i in losses[:remainder]:
        shares[i] += 1

    assert sum(shares) == total_minor
    return shares
```

That `assert` is the whole discipline. Any split function in a money system should be unable to return something that does not add up.

#### Rounding has a direction, and it should be written down

`ROUND(x, 2)` is not one operation. Half-up, half-even (banker's rounding), half-down and truncation all disagree on 0.005, and they disagree systematically rather than randomly. Half-even is the usual choice in finance precisely because half-up is biased upward across many operations.

If rounding happens in your application and also in your database, check they agree, because by default they often do not.

### In code

A line item that cannot be stored wrong:

```sql
CREATE TABLE expense_shares (
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  expense_id    BIGINT NOT NULL REFERENCES expenses(id),
  user_id       BIGINT NOT NULL REFERENCES users(id),
  -- Minor units. Signed, because a share can be a credit.
  amount_minor  BIGINT NOT NULL,
  currency      CHAR(3) NOT NULL,
  UNIQUE (expense_id, user_id)
);

-- The invariant, as a query you can run in a test or a nightly job.
SELECT e.id, e.amount_minor, SUM(s.amount_minor) AS parts
FROM expenses e
JOIN expense_shares s ON s.expense_id = e.id
GROUP BY e.id, e.amount_minor
HAVING SUM(s.amount_minor) <> e.amount_minor;
-- Any row returned is a bug. Expect zero rows, forever.
```

Mixed-currency addition, made impossible rather than discouraged:

```sql
-- Not this, which silently adds yen to rupees:
SELECT SUM(amount_minor) FROM payments;

-- This, which cannot:
SELECT currency, SUM(amount_minor)
FROM payments
GROUP BY currency;
```

### What they ask next

**"Why not store the formatted string?"** Because you cannot do arithmetic on it, sorting is wrong, and you have moved the representation problem into parsing, where it is harder to see.

**"`DECIMAL` is slower than integer arithmetic, does that matter?"** Rarely. It is software arithmetic rather than a single CPU instruction, so it is slower in a tight loop over millions of values. In a transactional system the cost is lost in the round trip. Choose on correctness and clarity.

**"How do you handle a 5 percent fee?"** Multiply before you divide, and round once at the end. `amount * 5 / 100` in integers keeps more precision than `amount * 0.05`, and doing the rounding in one place means you can say what the policy was.

**"Should the balance be a column?"** That is the ledger question, and the answer is usually no. See the ledger page: a balance is something you derive from entries, and if you cache it you need a way to prove the cache is right.

### Say this in the interview

*"Two columns, always: an amount and a currency. The amount is either `DECIMAL` with a declared scale or an integer count of minor units, and I lean towards the integer in a payments system because then a fractional amount is not representable at all. Never a float, because 0.1 is not exact in binary and the error accumulates differently depending on the order you add things in, so two reports disagree and neither is obviously wrong.*

*"The part people miss is allocation. If three people split a hundred rupees, there is no correct answer in whole paise, so I pick a policy, usually largest remainder, and I write the invariant as a test: the shares must sum to the total. That assertion is what stops a rounding bug becoming a slow leak nobody notices for a year. And if I am converting currencies, the rate and the time of the rate go on the row, so an old report can be reproduced."*
