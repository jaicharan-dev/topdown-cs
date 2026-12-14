---
id: 10-inverted-indexes-and-search
title: "Inverted Indexes and Search"
description: "Why LIKE '%term%' cannot be indexed, the posting lists that make search fast, and why the hard part of a search engine is ranking rather than finding"

sidebar_position: 10
sidebar_class_name: sidebar-medium
---

<span className="badge badge--warning margin-bottom--md">Medium</span>

> **Interview Question:** "Your product has fifty million documents and a search box. Somebody has implemented it as `WHERE body LIKE '%query%'` and it takes nine seconds. Explain why no database index can save that query, then design what should be there instead."

---

### Picture it

A textbook with no index at the back.

Somebody asks you to find every page that mentions "deadlock". You have one option: start at page one and read. A thousand pages later you have your answer and it took an afternoon. Ask a second question and it takes another afternoon, because you learned nothing reusable.

Now the version with an index. You turn to the back, find "deadlock", and read the line:

> deadlock, 142, 188, 190-194, 377

Four seconds. The difference is not that you read faster. The difference is that somebody already did the reading once, and wrote down, **for each word, the list of pages it appears on.**

That list is an inverted index. The name means what it says: an ordinary index maps a document to its words, which is what a document is. An inverted one maps a word to its documents, which is the direction questions are actually asked in.

The afternoon of reading still happens. It happens once, when the book is printed, instead of once per question.

---

### The proper terms

#### Why `LIKE '%term%'` cannot use an index

A B-tree index is sorted by the value, so it can find things by **prefix**. `LIKE 'dead%'` can use an index, because every row starting with "dead" sits in one contiguous range of the tree.

`LIKE '%deadlock%'` has no prefix. The match may begin at any character of any row. The tree's ordering tells you nothing about which rows those are, so the only correct plan is to examine every row.

This is not a tuning problem, and no index you add will change it. Fifty million rows times the cost of scanning a text field is nine seconds, and the right response in an interview is to say the query shape is wrong rather than offering to optimise it.

#### Building the index

Four steps, and every one of them is a place to get the behaviour wrong.

**Tokenise.** Split text into terms. Harder than it looks: `don't`, `C++`, `covid-19`, and languages that do not put spaces between words.

**Normalise.** Lowercase, strip punctuation, fold accents, so `Café` and `cafe` match.

**Remove stopwords, or decide not to.** Dropping "the" and "of" saves a lot of space, and it also breaks the phrase search `"to be or not to be"`, which is made entirely of stopwords. Modern engines usually keep them and handle the cost differently.

**Stem or lemmatise.** Reduce `running`, `ran` and `runs` to one term, so a search for one finds the others.

What you store is a **posting list** per term: the documents containing it, in sorted order, usually with the positions within each document.

```
"deadlock" -> [ (doc 7, [12, 90]),
                (doc 42, [3]),
                (doc 51, [88, 91, 140]) ]
```

The positions are what make phrase search possible. `"database deadlock"` as a phrase is answered by finding documents containing both terms and then checking whether any position of the second is exactly one greater than a position of the first.

#### Answering a query

A multi-word query intersects posting lists. Because the lists are sorted by document ID, intersection is a merge, which is linear in the length of the lists rather than their product.

Two optimisations are worth naming because they come up as follow-ups.

**Start with the rarest term.** The result of an AND cannot be larger than its smallest input, so processing `the AND deadlock` by starting with `deadlock` means you never walk the enormous list for `the`.

**Skip pointers.** Posting lists carry occasional forward jumps, so a merge can skip over large runs that cannot match instead of stepping through them one by one.

Posting lists are also heavily compressed. Store the **gaps** between document IDs rather than the IDs themselves, because gaps are small numbers, and encode them with a variable-length scheme. A list of fifty million IDs compresses by an order of magnitude, which matters because the thing that decides search latency is usually how much of the index fits in memory.

#### Ranking is the actual problem

Finding the documents is the part with a clean algorithm. Deciding which ten of the eleven thousand matches to show is the part that decides whether the feature is any good, and it is where most of the work goes.

**TF-IDF** is the idea underneath everything. A term matters more in a document if it appears often there, **term frequency**, and it matters more overall if it is rare across the corpus, **inverse document frequency**. A document mentioning "deadlock" eight times is probably about deadlocks. A document mentioning "the" eight times is a document.

**BM25** is TF-IDF with two corrections, and it is the default in every serious engine:

$$\text{score} = \text{IDF}(q) \cdot \frac{f(q,d) \cdot (k_1+1)}{f(q,d) + k_1 \cdot \left(1 - b + b \cdot \frac{|d|}{\text{avgdl}}\right)}$$

Those two corrections are why it beats TF-IDF. Term frequency **saturates**, so the twentieth occurrence adds almost nothing and keyword stuffing stops working. And it is normalised by document **length**, so a short document matching twice is not beaten by a long one matching three times.

Then signals that have nothing to do with text: recency, popularity, the user's language, whether they clicked this result last time, and whether the match was in a title or a footnote. In a real product these often matter more than the text score, and saying so is a sign you have shipped search rather than read about it.

#### Index and query are one decision

Everything the index does, the query must do identically.

If documents are lowercased and stemmed at index time, the query must be lowercased and stemmed with the same analyser. If they disagree, searching for "Running" finds nothing while the index happily holds `run`, and the bug is invisible because nothing errors. **Mismatched analysers is the most common search bug there is**, and it is worth one sentence in an interview.

#### Keeping it fresh

Inverted indexes are built for reading, which makes writing awkward. Inserting one document into a term's posting list means rewriting it.

The standard answer is **segments**. The index is a set of immutable segments plus a small in-memory buffer. New documents go to the buffer, which is flushed periodically into a new small segment. A query searches every segment and merges the results. Background merging combines small segments into larger ones.

Deletes do not remove anything. They set a bit in a deleted-documents list, and the document is filtered out of results until a merge physically drops it. Updates are a delete plus an insert.

The consequence to state plainly: **search is near real time, not real time.** A document is searchable after the next flush, typically about a second. If your product needs a write to be searchable immediately, that is a requirement to raise early, because it changes the design.

#### Scaling

Two ways to split, and the choice is the interesting part.

**By document.** Each shard holds a subset of documents and the full index for them. A query goes to every shard, each returns its top $k$, and a coordinator merges. This is what everyone uses. It scales with corpus size and adding a shard is simple. The cost is that every query touches every shard, so tail latency is the slowest shard, not the average one.

**By term.** Each shard holds all postings for a subset of terms. A query only touches the shards holding its terms. It sounds better and is rarely used: multi-term queries need huge posting lists shipped between shards, and one shard holding a common term becomes a hotspot.

Document partitioning wins because the thing you want to limit is data movement, not shards contacted.

---

### In code

A small inverted index with phrase support, which is enough to show the shape.

```python
import re
from collections import defaultdict

def analyse(text):
    # The one rule: index and query call this same
    # function. Two analysers that disagree produce a
    # search that silently finds nothing.
    words = re.findall(r"[a-z0-9]+", text.lower())
    return [stem(w) for w in words]


class Index:
    def __init__(self):
        self.postings = defaultdict(dict)  # term -> doc -> [pos]
        self.lengths = {}

    def add(self, doc_id, text):
        terms = analyse(text)
        self.lengths[doc_id] = len(terms)
        for position, term in enumerate(terms):
            self.postings[term].setdefault(
                doc_id, []).append(position)

    def search(self, query):
        terms = analyse(query)
        if not terms:
            return []

        # Rarest first: an AND cannot be bigger than its
        # smallest input, so this never walks the huge list.
        terms.sort(key=lambda t: len(self.postings.get(t, {})))

        docs = set(self.postings.get(terms[0], {}))
        for term in terms[1:]:
            docs &= set(self.postings.get(term, {}))
            if not docs:
                return []
        return docs

    def phrase(self, query):
        terms = analyse(query)
        out = []
        for doc in self.search(query):
            # Positions of the first term, then check each
            # later term sits exactly one further along.
            for start in self.postings[terms[0]][doc]:
                if all(start + i in self.postings[t][doc]
                       for i, t in enumerate(terms)):
                    out.append(doc)
                    break
        return out
```

Two lines carry the lesson. `analyse` being called by both `add` and `search` is the invariant the whole index rests on. And sorting terms by posting list length before intersecting is why a query containing a common word is still fast.

---

### What they ask next

**"Should you build this or use Elasticsearch?"**
Use one. The algorithms are well understood and the operational work is not: sharding, replication, segment merging, analysers per language, and ranking tuning are years of work. An interviewer asking you to design search wants the concepts, not a claim that you would write Lucene. Say which part you would own, which is usually the ranking signals and the ingestion pipeline.

**"How do you keep the search index in sync with your database?"**
Not with dual writes, which drift the first time one of the two fails. Stream changes out of the database's replication log with change data capture, into a queue, into the indexer. The index becomes a derived view with a bounded lag, and it can be rebuilt from the source at any time, which is the property that makes it safe.

**"How would you do typeahead?"**
Differently, because the constraints are not the same. Suggestions must return in tens of milliseconds, the query is a prefix, and the corpus is short strings rather than documents. A trie or a finite state transducer over popular queries, held in memory, usually ranked by past frequency. Running full search on every keystroke is the wrong shape and costs far too much.

**"What about typos?"**
Edit distance over the term dictionary, usually bounded at one or two edits and only attempted when the original query returns too few results. Doing it eagerly makes every query slower and introduces wrong matches for correctly spelled rare words.

**"How does vector search change this?"**
It answers a different question: similar meaning rather than matching words, which finds a document about "car" when you searched "automobile". It is weaker at exact matches, names and codes, which is why production systems increasingly run both and blend the rankings. Being able to say where each one wins is a better answer than claiming either has replaced the other.

**The common wrong answer** is adding a database index to the `LIKE` query, or reaching for full text search in the primary database without noticing that it puts an expensive, bursty workload on the machine serving your transactions.

---

### Say this in the interview

*"No index can help that query, and it is worth being clear about why. A B-tree is sorted by value, so it can answer prefix matches, but a leading wildcard means the match can start anywhere in the text, and the tree's ordering says nothing about that. The only correct plan is a full scan, so this is a wrong query shape rather than a tuning problem.*

*What I want is an inverted index. Instead of mapping each document to its words, I map each word to the documents containing it, with the positions inside each one. Building it means tokenising, normalising, optionally stemming, and writing a posting list per term. The positions are what make phrase search possible, by checking that the second term sits exactly one position after the first.*

*A query intersects posting lists, which is a merge because they are sorted by document id. I would start with the rarest term, since an AND cannot be larger than its smallest input, and the lists are gap-encoded and compressed because whether the index fits in memory is what decides latency.*

*The part I would spend most time on is ranking, because finding eleven thousand matches is easy and choosing ten is the product. BM25 is the default: term frequency with saturation, so stuffing a word twenty times stops helping, and normalisation by document length, so a short precise document is not beaten by a long vague one. Then non-text signals, recency, popularity, field weighting so a title match beats a footnote, and in most real products those matter more than the text score.*

*Two operational things. The index is immutable segments plus a small buffer, with deletes as tombstones and background merges, which means search is near real time rather than real time, usually about a second behind. And I would keep it in sync with the database through change data capture rather than dual writes, so it is a derived view with bounded lag that I can rebuild from source.*

*I would shard by document rather than by term, so each shard holds the full index for a subset of documents and a coordinator merges the top k from each. Term sharding touches fewer shards per query but ships enormous posting lists between them and makes common terms hotspots.*

*And I would use Elasticsearch or something like it rather than building this, and spend my own effort on the ingestion pipeline and the ranking signals, which are the parts specific to the product."*
