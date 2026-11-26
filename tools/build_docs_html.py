"""将 docs/ 下的 Markdown 文档渲染为带样式的 HTML，输出到 docs/html/。"""
from pathlib import Path

import markdown

ROOT = Path(__file__).resolve().parent.parent
DOCS = ROOT / "docs"
OUT = DOCS / "html"

CSS = """
:root { --ink:#1f2329; --sub:#5b6470; --line:#e5e8ee; --brand:#0f4c81; --brand2:#12805c; }
* { box-sizing:border-box; }
body { margin:0; color:var(--ink); background:#f4f6f9;
  font-family:"PingFang SC","Microsoft YaHei","Noto Sans SC",system-ui,sans-serif;
  line-height:1.75; font-size:15.5px; }
.page { max-width:960px; margin:0 auto; padding:32px 20px 80px; }
.hero { background:linear-gradient(135deg,#0f4c81,#12805c); color:#fff;
  border-radius:14px; padding:28px 32px; margin-bottom:28px;
  box-shadow:0 6px 24px rgba(15,76,129,.18); }
.hero h1 { margin:0; font-size:26px; letter-spacing:.5px; }
.hero .meta { opacity:.85; font-size:13px; margin-top:6px; }
.doc { background:#fff; border:1px solid var(--line); border-radius:14px;
  padding:36px 44px; box-shadow:0 2px 10px rgba(0,0,0,.03); }
.doc h1 { font-size:22px; border-bottom:2px solid var(--brand); padding-bottom:10px; }
.doc h2 { font-size:19px; margin-top:2em; padding-left:10px;
  border-left:4px solid var(--brand); }
.doc h3 { font-size:16.5px; margin-top:1.6em; color:var(--brand); }
.doc a { color:var(--brand); }
.doc blockquote { margin:1em 0; padding:10px 16px; color:var(--sub);
  background:#f7f9fb; border-left:4px solid #c9d4e0; border-radius:0 8px 8px 0; }
.doc table { border-collapse:collapse; width:100%; margin:1.2em 0; font-size:14.5px;
  display:block; overflow-x:auto; }
.doc th, .doc td { border:1px solid var(--line); padding:8px 12px; text-align:left; }
.doc th { background:#eef3f8; color:#27405c; white-space:nowrap; }
.doc tr:nth-child(even) td { background:#fafbfd; }
.doc code { background:#eef1f5; padding:2px 6px; border-radius:5px;
  font-family:"JetBrains Mono",Consolas,monospace; font-size:13.5px; color:#b03a5b; }
.doc pre { background:#22272e; color:#d7dde4; padding:16px 18px; border-radius:10px;
  overflow-x:auto; line-height:1.55; }
.doc pre code { background:none; color:inherit; padding:0; font-size:13px; }
.doc hr { border:none; border-top:1px solid var(--line); margin:2em 0; }
.doc ul, .doc ol { padding-left:1.5em; }
.nav { margin-bottom:16px; font-size:14px; }
.nav a { color:var(--brand); text-decoration:none; }
.cards { display:grid; gap:16px; margin-top:20px; }
.card { display:block; background:#fff; border:1px solid var(--line); border-radius:12px;
  padding:20px 24px; text-decoration:none; color:inherit; transition:.15s; }
.card:hover { border-color:var(--brand); box-shadow:0 4px 16px rgba(15,76,129,.12); }
.card b { color:var(--brand); font-size:17px; }
.card p { margin:6px 0 0; color:var(--sub); font-size:14px; }
"""

PAGE = """<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title} · 透 TOU</title>
<style>{css}</style>
</head>
<body><div class="page">
<div class="hero"><h1>{title}</h1><div class="meta">透 TOU · 电子名片 × NFC 透卡 · {subtitle}</div></div>
{body}
</div></body></html>
"""

NAV = '<div class="nav"><a href="index.html">← 返回文档目录</a></div>'


def render(md_path: Path) -> Path:
    text = md_path.read_text(encoding="utf-8")
    body = markdown.markdown(
        text, extensions=["tables", "fenced_code", "sane_lists"]
    )
    title = text.splitlines()[0].lstrip("# ").strip()
    html = PAGE.format(
        title=title,
        subtitle=md_path.name,
        css=CSS,
        body=NAV + f'<div class="doc">{body}</div>',
    )
    out = OUT / (md_path.stem + ".html")
    out.write_text(html, encoding="utf-8")
    return out


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    pages = []
    for md_file in sorted(DOCS.glob("*.md")):
        out = render(md_file)
        title = md_file.read_text(encoding="utf-8").splitlines()[0].lstrip("# ").strip()
        pages.append((out.name, title))
        print("generated:", out)

    cards = "\n".join(
        f'<a class="card" href="{name}"><b>{title}</b><p>{name}</p></a>'
        for name, title in pages
    )
    index = PAGE.format(
        title="透 TOU 项目文档",
        subtitle="文档目录",
        css=CSS,
        body=f'<div class="cards">{cards}</div>',
    )
    (OUT / "index.html").write_text(index, encoding="utf-8")
    print("generated:", OUT / "index.html")


if __name__ == "__main__":
    main()
