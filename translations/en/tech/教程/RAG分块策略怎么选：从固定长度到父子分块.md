---
slug: "rag-document-chunking"
title: "Choosing a RAG chunking strategy"
description: "Compare fixed-length, structural, semantic and parent-child chunks. Keep documents easy to retrieve while preserving enough context to answer."
---

A common first pass at retrieval-augmented generation (RAG) starts with an embedding model, a vector database and a batch of documents.

Once the system is running, an easily overlooked step often limits how well it works. **Chunking** determines which pieces of a document retrieval can find. A poor split affects retrieval, reranking and generation together.

So where should a document be cut?

## Why chunk size matters

RAG retrieves evidence before it generates an answer. Whether the retrieved material fits the question depends heavily on the size and boundaries of each chunk.

Large chunks can mix unrelated topics. Retrieval may find the right document and still send a noisy, expensive context to the model.

Small chunks can leave a sentence incomplete, separate a fact from an essential qualification or make it impossible to tell which section a passage belongs to.

A useful split makes the relevant passage easy to find and gives the model enough context to understand it.

## Four common strategies

### 1. Fixed-length chunks

Start with a chunk of 300 to 500 tokens and a little overlap between neighbors. This is inexpensive to implement and makes a useful baseline.

A token count knows nothing about document structure. It can cut through a sentence, table, list or code block. I'd use this to get a first version running and measure where it falls short.

### 2. Structural chunks

This is the approach I'd use most often. Follow the boundaries the author already supplied.

- Headings and subsections
- Paragraphs
- FAQ entries
- Tables
- Code blocks

For an API reference, for example, it helps to keep the endpoint path, parameter descriptions and sample response in one chunk. A character limit alone could put them in three different places.

### 3. Semantic chunks

Semantic chunking looks for changes in topic. It can work well for narrative material such as training manuals, explanations of policy and long knowledge base articles.

The chunks often preserve meaning more completely. The trade-off is a more complicated implementation that may need an additional model or rules and takes more effort to debug. I rarely make this the primary approach for a team's first RAG release.

### 4. Parent-child chunks

One of my favorite approaches uses a small chunk for retrieval and a larger one for context.

Split a long document into small child passages for indexing. When retrieval finds a match, send the enclosing parent passage to the model as well. The child narrows the match and the parent preserves the surrounding explanation.

This works particularly well for long documents, internal policies and complex technical instructions.

## My default approach

**Start with structure and use a token limit as a fallback.**

1. Clean the document.
2. Split along heading levels, paragraphs, lists and other structural boundaries.
3. Subdivide any chunks that still exceed the token limit.

This preserves the author's organization and keeps any single chunk from growing too large.

## Clean up the source first

Real business documents often contain headers and footers, tables of contents, watermarks, repeated paragraphs and optical character recognition (OCR) errors.

All of these can hurt retrieval even when the chunk boundaries are excellent. My usual pipeline looks like this.

```text
Source → Clean up → Parse structure → Split → Add metadata → Embed
```

Cleaning the source and adding metadata can do more for the result than switching embedding models.

## Keep the metadata

Sometimes retrieval finds the right passage and the application has no idea where it came from. I try to keep these fields with every chunk.

- Document title
- Section hierarchy
- Page number
- Source URL
- Document type

They help explain search results, give a reranker structural clues, support citations in the final answer and make debugging easier. I rarely build a knowledge base that stores only raw text.

## Match the split to the document

### FAQs

Keep one question and its answer together. Each pair is a natural chunk.

### API references

Group by endpoint. Keep the path, parameters and return value together.

### Contracts, policies and standards

Split by clause and preserve chapter and article numbers.

### Tables

Keep the header with the rows it describes. When a table must be split, repeat the header or convert each row to structured text.

### Code and technical guides

Use a function, class or module description as the unit. Separating a signature from its explanation often makes answers noticeably worse.

## Common mistakes

### 1. Cutting at a hard character count

This is easy to implement and just as easy to get wrong. A strict offset frequently splits a unit of meaning.

### 2. Making the overlap too large

Generous overlap may seem like insurance against losing information. It also creates duplicates, crowds the reranked results and raises storage and retrieval costs. Use enough overlap to preserve the boundary and measure the result.

### 3. Dropping the heading hierarchy

Consider the sentence “Incremental sync is supported.” Without its place in the data synchronization chapter, the reader has little idea which operation or mode it applies to.

### 4. Leaving OCR errors untouched

Recognition errors affect both retrieval and generation, especially with scanned documents, PDFs and screenshots.

## How to tell whether a change helped

Compare the strategies on the same questions and track these metrics.

- Recall@K and Hit@K
- Final answer accuracy
- Hallucination rate
- Average context length
- Token cost

Better boundaries, more complete metadata and a reranker can yield substantial improvements even with the same language model.

## Where to start

1. Keep the first algorithm simple.
2. Spend time on cleanup, structural boundaries and metadata.
3. Use fixed-length chunks as a baseline for comparison.

A good chunk lets the retriever locate a fact and gives the reader enough of the original document to understand it. That's the first step toward a dependable RAG system.
