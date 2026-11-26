"""Turn PDF / HTML / Markdown files into clean text plus page offsets.

Every loader returns a LoadedDoc whose `text` is the exact string that gets chunked.
Character offsets into that string are stored on each chunk, which is what lets the
evaluation label relevance by *evidence span* instead of by chunk id (so labels stay
valid when chunk size changes).
"""
from __future__ import annotations

import hashlib
import re
from dataclasses import dataclass, field
from pathlib import Path

SUPPORTED = {".pdf": "pdf", ".html": "html", ".htm": "html", ".md": "md", ".markdown": "md"}


@dataclass
class LoadedDoc:
    doc_id: str
    path: str
    doc_type: str                     # pdf | html | md
    title: str
    text: str
    page_starts: list[int] = field(default_factory=list)   # char offset where each PDF page begins
    meta: dict = field(default_factory=dict)

    @property
    def content_hash(self) -> str:
        return hashlib.sha256(self.text.encode("utf-8")).hexdigest()

    def page_of(self, char_pos: int) -> int | None:
        """1-based page number for a char offset (PDF only)."""
        if not self.page_starts:
            return None
        page = 1
        for i, start in enumerate(self.page_starts):
            if char_pos >= start:
                page = i + 1
            else:
                break
        return page


def _normalise_ws(text: str) -> str:
    text = text.replace("\r\n", "\n").replace("\r", "\n").replace(" ", " ")
    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r" *\n *", "\n", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


def load_markdown(path: Path) -> tuple[str, str]:
    raw = path.read_text(encoding="utf-8", errors="replace")
    md = re.sub(r"<!--.*?-->", "", raw, flags=re.S)                 # HTML comments
    md = re.sub(r"!\[[^\]]*\]\([^)]*\)", "", md)                     # images / badges
    md = re.sub(r"<img[^>]*>", "", md, flags=re.I)
    md = re.sub(r"</?(p|div|a|br|picture|source|h\d|sup|sub|span|b|i|em|strong|details|summary)[^>]*>",
                " ", md, flags=re.I)                                  # inline HTML wrappers
    md = re.sub(r"\[\s*\]\([^)]*\)", "", md)                          # empty links left by badges
    md = re.sub(r"\[\]\[[^\]]*\]", "", md)                            # empty reference-style links
    md = re.sub(r"\[([^\]]+)\]\([^)]*\)", r"\1", md)                 # [text](url) -> text
    title_m = re.search(r"^#\s+(.+)$", md, flags=re.M)
    title = title_m.group(1).strip() if title_m else path.stem
    return title, _normalise_ws(md)


def load_html(path: Path) -> tuple[str, str]:
    from bs4 import BeautifulSoup

    soup = BeautifulSoup(path.read_bytes(), "html.parser")
    for tag in soup(["script", "style", "noscript", "svg", "nav", "footer", "header",
                     "d-footnote-list", "d-citation-list", "d-appendix", "figure", "math"]):
        tag.decompose()
    title = (soup.title.get_text(strip=True) if soup.title else "") or path.stem
    blocks = []
    for el in soup.find_all(["h1", "h2", "h3", "h4", "p", "li", "blockquote", "pre", "td"]):
        txt = el.get_text(" ", strip=True)
        if txt and not el.find_parent(["p", "li", "blockquote", "td"]):
            blocks.append(txt)
    return title, _normalise_ws("\n\n".join(blocks))


def load_pdf(path: Path) -> tuple[str, str, list[int]]:
    from pypdf import PdfReader

    reader = PdfReader(str(path))
    parts, starts, pos = [], [], 0
    for page in reader.pages:
        txt = _normalise_ws(page.extract_text() or "")
        # re-join words hyphenated across line breaks: "reason-\ning" -> "reasoning"
        txt = re.sub(r"(\w)-\n(\w)", r"\1\2", txt)
        starts.append(pos)
        parts.append(txt)
        pos += len(txt) + 2                     # + "\n\n" separator
    title = (reader.metadata.title if reader.metadata and reader.metadata.title else "") or path.stem
    return title, "\n\n".join(parts), starts


def load_file(path: Path, doc_id: str | None = None, meta: dict | None = None) -> LoadedDoc:
    ext = path.suffix.lower()
    if ext not in SUPPORTED:
        raise ValueError(f"unsupported file type: {path}")
    doc_type = SUPPORTED[ext]
    page_starts: list[int] = []
    if doc_type == "pdf":
        title, text, page_starts = load_pdf(path)
    elif doc_type == "html":
        title, text = load_html(path)
    else:
        title, text = load_markdown(path)
    meta = dict(meta or {})
    title = meta.pop("title", None) or title
    return LoadedDoc(doc_id=doc_id or path.stem, path=str(path), doc_type=doc_type, title=title,
                     text=text, page_starts=page_starts, meta=meta)


def iter_corpus(corpus_dir: str | Path, manifest: dict[str, dict] | None = None) -> list[LoadedDoc]:
    """Load every supported file under corpus_dir. Manifest (by doc id) adds title/topic/url."""
    docs = []
    for path in sorted(Path(corpus_dir).rglob("*")):
        if path.is_file() and path.suffix.lower() in SUPPORTED:
            doc_id = path.stem
            m = (manifest or {}).get(doc_id, {})
            meta = {"topic": m.get("topic", "unknown"), "title": m.get("title"),
                    "source_url": (f"https://github.com/{m['repo']}/blob/{m['sha']}/{m['path']}"
                                   if m.get("repo") else "")}
            docs.append(load_file(path, doc_id=doc_id, meta=meta))
    return docs
