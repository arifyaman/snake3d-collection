#!/usr/bin/env python3
"""Combine the three snake variants into a single self-contained index.html.

Each variant lives in variants/<name>/ as a small multi-file app. This script
inlines every variant's CSS and JS into its own complete HTML document, then
embeds all three documents into one hub page. The hub shows the variants as
tabs and renders the selected one in an iframe (via srcdoc), so each game keeps
its own DOM, CSS, and scripts without any collisions.

Usage: python3 build.py   (regenerates ./index.html)
"""

import json
import re
from pathlib import Path

ROOT = Path(__file__).parent
VARIANTS = ["astra", "opus", "qwen"]

LABELS = {
    "astra": "Astra",
    "opus": "Opus",
    "qwen": "Qwen",
}

# qwen is authored as ES modules with relative imports; to inline it we merge
# the module files into one module script in dependency order.
QWEN_MODULE_ORDER = [
    "snake.js",
    "food.js",
    "ai.js",
    "game.js",
    "input.js",
    "scene.js",
    "ui.js",
    "audio.js",
    "main.js",
]

QWEN_MODULE_HEADER = (
    "// Bundled from the variant's ES modules: relative imports are resolved\n"
    "// by concatenation, CDN imports become dynamic imports.\n"
    "const THREE = await import('three');\n"
    "const { RoundedBoxGeometry } = await import("
    "'three/addons/geometries/RoundedBoxGeometry.js');\n"
)

IMPORT_LINE = re.compile(r"^import[\s{*'\"][^;]*?from\s+'[^']+';\s*$|^import\s+'[^']+';\s*$")
EXPORT_PREFIX = re.compile(r"^export\s+(class|const|let|var|function|async)\b")


def bundle_qwen_modules(js_dir: Path) -> str:
    """Merge qwen's ES modules into a single module-script body."""
    parts = [QWEN_MODULE_HEADER]
    for name in QWEN_MODULE_ORDER:
        text = (js_dir / name).read_text(encoding="utf-8")
        lines = []
        for line in text.splitlines():
            if IMPORT_LINE.match(line):
                continue
            lines.append(EXPORT_PREFIX.sub(r"\1", line))
        parts.append(f"\n// ===== {name} =====\n" + "\n".join(lines) + "\n")
    return "\n".join(parts)


def inline_variant(name: str) -> str:
    """Return the variant's index.html with all local CSS/JS inlined."""
    vdir = ROOT / "variants" / name
    html = (vdir / "index.html").read_text(encoding="utf-8")

    # Inline the stylesheet.
    css = (vdir / "css" / "style.css").read_text(encoding="utf-8")
    html, n = re.subn(
        r'<link rel="stylesheet" href="css/style\.css">',
        lambda _: "<style>\n" + css + "\n</style>",
        html,
    )
    assert n == 1, f"{name}: stylesheet link not found"

    if name == "qwen":
        # Single ES-module entry point: replace with the bundled module.
        bundle = bundle_qwen_modules(vdir / "js")
        html, n = re.subn(
            r'<script type="module" src="js/main\.js"></script>',
            lambda _: '<script type="module">\n' + bundle + "\n</script>",
            html,
        )
        assert n == 1, "qwen: module entry script not found"
    else:
        # Classic scripts: inline each one in document order.
        def inline_script(match: re.Match) -> str:
            src = match.group(1)
            code = (vdir / src).read_text(encoding="utf-8")
            return "<script>\n" + code + "\n</script>"

        html, n = re.subn(
            r'<script src="(js/[^"]+)"></script>', inline_script, html
        )
        assert n >= 1, f"{name}: no scripts found"

    # Sanity: no leftover local asset references (CDN and data: URIs are fine).
    leftovers = re.findall(r'(?:src|href)="(?!https?:|data:|#)([^"]+)"', html)
    assert not leftovers, f"{name}: unresolved local refs: {leftovers}"
    return html


def js_string(text: str) -> str:
    r"""Return a JS string literal for `text`.

    json.dumps gives a valid double-quoted JS literal. We then escape every
    "</" as "<\/" so that a "</script>" inside the payload cannot terminate the
    enclosing <script> block early. In a JS string "<\/" is just "</", so the
    runtime value is unchanged, but the HTML parser no longer sees a real
    "</script" sequence in the source.
    """
    return json.dumps(text).replace("</", "<\\/")


def build_hub(pages: dict[str, str]) -> str:
    entries = ",\n".join(
        "    " + js_string(name) + ": " + js_string(html)
        for name, html in pages.items()
    )
    tabs = "\n".join(
        f'      <button class="tab" data-variant="{name}" '
        f'aria-selected="{"true" if i == 0 else "false"}">{LABELS[name]}</button>'
        for i, name in enumerate(pages)
    )
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Snake 3D Collection</title>
<meta name="description" content="Three independent 3D snake game implementations by different AI models, in one page.">
<style>
  :root {{ color-scheme: dark; }}
  * {{ box-sizing: border-box; margin: 0; padding: 0; }}
  html, body {{ height: 100%; }}
  body {{
    display: flex;
    flex-direction: column;
    font-family: system-ui, -apple-system, "Segoe UI", sans-serif;
    background: #0b0f0c;
    color: #e8f0e9;
  }}
  header {{
    display: flex;
    align-items: center;
    gap: 1rem;
    padding: 0.5rem 1rem;
    background: #121a14;
    border-bottom: 1px solid #2c3e31;
    flex-wrap: wrap;
  }}
  h1 {{ font-size: 1.05rem; letter-spacing: 0.04em; white-space: nowrap; }}
  h1 span {{ color: #6fcf7f; }}
  nav {{ display: flex; gap: 0.4rem; }}
  .tab {{
    font: inherit;
    font-size: 0.9rem;
    padding: 0.4rem 1rem;
    border: 1px solid #2c3e31;
    border-radius: 8px;
    background: transparent;
    color: #9db3a2;
    cursor: pointer;
    transition: color 0.15s, border-color 0.15s, background 0.15s;
  }}
  .tab:hover {{ color: #e8f0e9; border-color: #6fcf7f; }}
  .tab[aria-selected="true"] {{
    color: #0b0f0c;
    background: #6fcf7f;
    border-color: #6fcf7f;
    font-weight: 600;
  }}
  .hint {{ margin-left: auto; font-size: 0.78rem; color: #5f7365; }}
  main {{ flex: 1; min-height: 0; }}
  iframe {{ width: 100%; height: 100%; border: 0; display: block; background: #000; }}
</style>
</head>
<body>
  <header>
    <h1>Snake <span>3D</span> Collection</h1>
    <nav role="tablist" aria-label="Game variants">
{tabs}
    </nav>
    <span class="hint">Click the game once so the keyboard reaches it</span>
  </header>
  <main>
    <iframe id="frame" title="Snake 3D game" allow="autoplay; fullscreen"></iframe>
  </main>
<script>
  const PAGES = {{
{entries}
  }};
  const frame = document.getElementById('frame');
  const tabs = Array.from(document.querySelectorAll('.tab'));

  function show(name) {{
    for (const tab of tabs) {{
      tab.setAttribute('aria-selected', String(tab.dataset.variant === name));
    }}
    // Assigning srcdoc reloads the iframe; assigning the same value is a no-op.
    frame.srcdoc = PAGES[name];
    if (location.hash.slice(1) !== name) history.replaceState(null, '', '#' + name);
  }}

  for (const tab of tabs) {{
    tab.addEventListener('click', () => show(tab.dataset.variant));
  }}

  // Once an srcdoc document loads, focus it so keys go to the game.
  frame.addEventListener('load', () => {{
    try {{ frame.contentWindow.focus(); }} catch {{ /* ignore */ }}
  }});

  const initial = location.hash.slice(1);
  show(PAGES[initial] ? initial : tabs[0].dataset.variant);
</script>
</body>
</html>
"""


def main() -> None:
    pages = {name: inline_variant(name) for name in VARIANTS}
    out = ROOT / "index.html"
    out.write_text(build_hub(pages), encoding="utf-8")
    sizes = ", ".join(f"{n}: {len(h) // 1024} KB" for n, h in pages.items())
    print(f"Wrote {out} ({out.stat().st_size // 1024} KB total; {sizes})")


if __name__ == "__main__":
    main()