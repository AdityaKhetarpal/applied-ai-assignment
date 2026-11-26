"""Download the pinned evaluation corpus listed in corpus/manifest.yaml.

Each document is fetched from raw.githubusercontent.com at a fixed commit SHA,
saved as  corpus/files/<id>.<ext>, and its sha256 is checked against
corpus/checksums.json (written on first download) so the corpus cannot drift.

Usage:
    python p1_rag/scripts/fetch_corpus.py            # download / verify
    python p1_rag/scripts/fetch_corpus.py --force    # re-download everything
"""
from __future__ import annotations

import argparse
import hashlib
import json
import sys
from pathlib import Path

import httpx
import yaml

ROOT = Path(__file__).resolve().parents[1]          # p1_rag/
CORPUS = ROOT / "corpus"
FILES = CORPUS / "files"
RAW = "https://raw.githubusercontent.com/{repo}/{sha}/{path}"


def sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--force", action="store_true", help="re-download even if present")
    args = ap.parse_args()

    manifest = yaml.safe_load((CORPUS / "manifest.yaml").read_text())["documents"]
    sums_path = CORPUS / "checksums.json"
    sums = json.loads(sums_path.read_text()) if sums_path.exists() else {}
    FILES.mkdir(parents=True, exist_ok=True)

    ok = True
    with httpx.Client(timeout=60, follow_redirects=True) as client:
        for doc in manifest:
            ext = Path(doc["path"]).suffix.lower()          # .pdf / .html / .md
            out = FILES / f"{doc['id']}{ext}"
            if out.exists() and not args.force:
                data = out.read_bytes()
                status = "cached"
            else:
                url = RAW.format(**doc)
                resp = client.get(url)
                resp.raise_for_status()
                data = resp.content
                out.write_bytes(data)
                status = "downloaded"
            digest = sha256(data)
            expected = sums.get(doc["id"])
            if expected is None:
                sums[doc["id"]] = digest                      # first run pins the hash
            elif expected != digest:
                print(f"  CHECKSUM MISMATCH {doc['id']}: {digest} != {expected}")
                ok = False
            print(f"{status:10s} {doc['id']:32s} {len(data):>9,d} bytes")

    sums_path.write_text(json.dumps(sums, indent=2) + "\n")
    print(f"\n{len(manifest)} documents in {FILES}")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
