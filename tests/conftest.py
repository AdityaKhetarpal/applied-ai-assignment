import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
# make `common`, `p1_rag.*`, `p2_judge.*` and the packages' own absolute imports (`rag`, `judge`) importable
for p in (ROOT, ROOT / "p1_rag", ROOT / "p2_judge"):
    sys.path.insert(0, str(p))
