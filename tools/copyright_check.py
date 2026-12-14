"""比对教材与站点内容的连续重合（照搬检测），支持 OCR 文本或原生文本 PDF。

用法：
  python plagiarism_check.py <教材.txt|教材.pdf> [n]

输入支持：
  - ocr_book_parallel.py 产出的 book-ocr.txt（含 <<<PAGE n>>> 分页标记）→ 报告会给出教材页码；
  - 带文字层的 PDF（pdfminer 抽取）；
  - 任意纯文本。

判定参考：
  < 15 字     术语/公式/定义的公共表述，正常
  15–30 字    疑似沿用句式，建议改写
  ≥ 30 字     实质性相似，必须改写或明确引用
"""

import re
import sys
from pathlib import Path

ROOT = Path(r"C:\Users\LEGION\Downloads\chemlab-explorer")
DATA = ROOT / "src" / "data"
CJK = re.compile(r"[\u4e00-\u9fffA-Za-z0-9]")


def normalize(text: str) -> str:
    return "".join(CJK.findall(text))


def load_book(path: Path) -> tuple[str, list[int]]:
    """返回 (规范化文本, 每个字符对应的教材页码)。"""
    if path.suffix.lower() == ".pdf":
        from pdfminer.high_level import extract_text

        raw = extract_text(str(path))
        pages = [(i, p) for i, p in enumerate(raw.split("\f"))]
    else:
        raw = path.read_text(encoding="utf-8", errors="ignore")
        pages = []
        cur = 0
        buf = []
        for line in raw.splitlines():
            m = re.match(r"<<<PAGE (\d+)>>>", line.strip())
            if m:
                pages.append((cur, "\n".join(buf)))
                cur = int(m.group(1))
                buf = []
            else:
                buf.append(line)
        pages.append((cur, "\n".join(buf)))

    text_parts: list[str] = []
    page_map: list[int] = []
    for idx, body in pages:
        norm = normalize(body)
        text_parts.append(norm)
        page_map.extend([idx] * len(norm))
    return "".join(text_parts), page_map


def app_strings() -> list[tuple[str, str]]:
    out = []
    files = [DATA / "merged-content.js", *sorted(DATA.glob("bank-*.js"))]
    for f in files:
        if not f.exists():
            continue
        src = f.read_text(encoding="utf-8", errors="ignore")
        for m in re.finditer(r"'((?:[^'\\]|\\.){12,})'|\"((?:[^\"\\]|\\.){12,})\"|`((?:[^`\\]|\\.){12,})`", src):
            s = m.group(1) or m.group(2) or m.group(3)
            if s and len(CJK.findall(s)) >= 12:
                out.append((f.name, s))
    return out


def longest_common(book: str, s: str, n: int) -> tuple[int, str, int]:
    norm = normalize(s)
    best_len, best, best_pos = 0, "", -1
    i, L = 0, len(norm)
    while i + n <= L:
        win = norm[i : i + n]
        pos = book.find(win)
        if pos == -1:
            i += 1
            continue
        k = n
        while i + k < L and pos + k < len(book) and norm[i + k] == book[pos + k]:
            k += 1
        if k > best_len:
            best_len, best, best_pos = k, norm[i : i + k], pos
        i += max(1, k - n + 1)
    return best_len, best, best_pos


def main() -> None:
    if len(sys.argv) < 2:
        print(__doc__)
        sys.exit(1)
    src = Path(sys.argv[1])
    n = int(sys.argv[2]) if len(sys.argv) > 2 else 15
    if not src.exists():
        print(f"找不到文件：{src}")
        sys.exit(2)

    book, page_map = load_book(src)
    print(f"教材来源：{src.name}")
    print(f"规范化后长度：{len(book):,} 字，可定位页数：{len(set(page_map)):,}")
    if len(book) < 5000:
        print("！文字过少，OCR 可能失败。")

    items = app_strings()
    print(f"站点文本常量：{len(items)} 条\n")

    hits = []
    for name, s in items:
        ln, frag, pos = longest_common(book, s, n)
        if ln >= n:
            page = page_map[pos] if 0 <= pos < len(page_map) else -1
            hits.append((ln, name, frag, s, page))

    hits.sort(key=lambda x: -x[0])
    print(f"命中 {len(hits)} 条（连续重合 ≥ {n} 字）\n")
    for ln, name, frag, s, page in hits[:50]:
        print(f"[{ln} 字 | 教材 p.{page}] {name}")
        print(f"  重合：{frag}")
        print(f"  站点：{s[:140]}")
        print()

    if not hits:
        print(f"未发现 ≥ {n} 字的连续重合。")


if __name__ == "__main__":
    main()
