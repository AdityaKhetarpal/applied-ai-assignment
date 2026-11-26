"""Sentence-aware, token-budgeted chunking with overlap.

Algorithm
  1. Split the document into *units*: paragraphs; a paragraph longer than the budget
     is split into sentences; a sentence longer than the budget is split by tokens.
     Every unit keeps its (start, end) character offsets in the document text.
  2. Greedily pack consecutive units into a chunk until adding the next unit would
     exceed `chunk_size` tokens (counted with the embedding model's own tokenizer,
     so a chunk never silently gets truncated at embed time).
  3. The next chunk starts with the trailing units of the previous chunk whose
     total size is <= `chunk_overlap` tokens (overlap in whole sentences, never
     mid-word).
  4. Chunk text = doc.text[start:end] -> exact, contiguous, traceable to the source.
"""
from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Callable

_SENT = re.compile(r"(?<=[.!?])\s+(?=[A-Z0-9\"'(\[])")


@dataclass
class Chunk:
    index: int
    start: int
    end: int
    text: str
    n_tokens: int


def _units(text: str, budget: int, count: Callable[[str], int]) -> list[tuple[int, int, int]]:
    """Return [(start, end, n_tokens)] covering the text in order."""
    units: list[tuple[int, int, int]] = []
    for para in re.finditer(r"[^\n]+(?:\n(?!\n)[^\n]+)*", text):       # paragraphs = blank-line separated
        p_start, p_text = para.start(), para.group(0)
        n = count(p_text)
        if n <= budget:
            units.append((p_start, para.end(), n))
            continue
        # paragraph too long -> sentences
        last = 0
        pieces = []
        for m in _SENT.finditer(p_text):
            pieces.append((last, m.start()))
            last = m.end()
        pieces.append((last, len(p_text)))
        for s, e in pieces:
            seg = p_text[s:e]
            if not seg.strip():
                continue
            n = count(seg)
            if n <= budget:
                units.append((p_start + s, p_start + e, n))
            else:
                units.extend(_split_by_words(seg, p_start + s, budget, count))
    return units


def _split_by_words(seg: str, offset: int, budget: int, count: Callable[[str], int]) -> list[tuple[int, int, int]]:
    """Last resort for giant 'sentences' (tables, code): cut on whitespace near the budget."""
    out, words = [], list(re.finditer(r"\S+", seg))
    i = 0
    while i < len(words):
        j = i
        lo_start = words[i].start()
        while j < len(words) and count(seg[lo_start:words[j].end()]) <= budget:
            j += 1
        j = max(j, i + 1)
        s, e = words[i].start(), words[j - 1].end()
        out.append((offset + s, offset + e, count(seg[s:e])))
        i = j
    return out


def chunk_text(text: str, chunk_size: int, chunk_overlap: int, count: Callable[[str], int]) -> list[Chunk]:
    if chunk_overlap >= chunk_size:
        raise ValueError("chunk_overlap must be smaller than chunk_size")
    units = _units(text, chunk_size, count)
    chunks: list[Chunk] = []
    i = 0
    while i < len(units):
        total, j = 0, i
        while j < len(units) and (total + units[j][2] <= chunk_size or j == i):
            total += units[j][2]
            j += 1
        start, end = units[i][0], units[j - 1][1]
        chunks.append(Chunk(index=len(chunks), start=start, end=end, text=text[start:end],
                            n_tokens=count(text[start:end])))
        if j >= len(units):
            break
        # step back over trailing units that fit in the overlap budget
        back, k = 0, j
        while k - 1 > i and back + units[k - 1][2] <= chunk_overlap:
            back += units[k - 1][2]
            k -= 1
        i = k
    return chunks
