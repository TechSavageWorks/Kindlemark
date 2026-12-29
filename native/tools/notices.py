#!/usr/bin/env python3
"""Writes native/THIRD-PARTY-NOTICES.txt: the licenses of everything Kindlemark.exe is built from.

    python native/tools/notices.py            write the file
    python native/tools/notices.py --check    exit 1 when the file is out of date

The Rust crates come from `cargo metadata` (only what is linked into the Windows program: no build tools,
no test-only crates). Their license files are read from cargo's own copy of each crate, so run a build or
`cargo fetch --locked` first. The libraries inside V8 and Skia, which are not crates, are listed by hand
below with their license texts in tools/licenses/.
"""
import hashlib, json, os, re, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
NATIVE = os.path.dirname(HERE)
OUT = os.path.join(NATIVE, "THIRD-PARTY-NOTICES.txt")
RULE = "=" * 78
THIN = "-" * 78

# (name, what it is, where it comes from, license name, text file in tools/licenses or None for "see Apache 2.0")
PARTS = [
    ("V8", "the JavaScript engine that runs the game", "https://v8.dev", "BSD-3-Clause", "v8.txt"),
    ("fdlibm (V8's copy)", "math functions inside V8", "https://v8.dev", "fdlibm license", "v8-fdlibm.txt"),
    ("Skia", "the drawing library", "https://skia.org", "BSD-3-Clause", "skia.txt"),
    ("ICU (International Components for Unicode)", "language and text data inside V8", "https://icu.unicode.org", "Unicode-3.0 and others", "icu.txt"),
    ("Abseil", "C++ helpers inside V8\nCopyright 2017 The Abseil Authors.", "https://abseil.io", "Apache-2.0", None),
    ("Highway", "fast number routines inside V8\nCopyright 2019 Google LLC", "https://github.com/google/highway", "Apache-2.0", None),
    ("Wuffs", "image decoding inside Skia\nCopyright 2017 The Wuffs Authors.", "https://github.com/google/wuffs", "Apache-2.0", None),
    ("PartitionAlloc and other Chromium code", "memory handling inside V8", "https://chromium.googlesource.com/chromium/src", "BSD-3-Clause", "chromium.txt"),
    ("libc++, libc++abi and LLVM libc", "the C++ standard library V8 is built with", "https://llvm.org", "Apache-2.0 WITH LLVM-exception", "llvm.txt"),
    ("simdutf", "text conversion inside V8", "https://github.com/simdutf/simdutf", "MIT", "simdutf.txt"),
    ("fast_float", "number reading inside V8", "https://github.com/fastfloat/fast_float", "MIT", "fast_float.txt"),
    ("FP16", "number conversion inside V8", "https://github.com/Maratyszcza/FP16", "MIT", "fp16.txt"),
    ("Dragonbox", "number printing inside V8", "https://github.com/jk-jeon/dragonbox", "Apache-2.0 WITH LLVM-exception", "dragonbox.txt"),
    ("zlib", "compression inside V8 and Skia", "https://zlib.net", "Zlib", "zlib.txt"),
    ("libpng", "PNG pictures inside Skia", "http://www.libpng.org", "libpng-2.0", "libpng.txt"),
    ("libjpeg-turbo", "JPEG pictures inside Skia", "https://libjpeg-turbo.org", "IJG AND BSD-3-Clause AND Zlib", "libjpeg-turbo.txt"),
    ("The Rust standard library", "part of every Rust program\nCopyright (c) The Rust Project Contributors", "https://www.rust-lang.org", "MIT OR Apache-2.0", None),
]
FONTS = [
    ("Alegreya Sans", "the font of the game's text", "AlegreyaSans-OFL.txt"),
    ("Grenze Gotisch", "the font of the game's titles", "GrenzeGotisch-OFL.txt"),
]

MIT = """Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
"""


def read(path):
    with open(path, encoding="utf-8", errors="replace") as f:
        text = f.read().replace("\r\n", "\n").replace("\ufeff", "")
    return "\n".join(line.rstrip() for line in text.strip("\n").split("\n")) + "\n"


def linked_crates():
    """Every crate that ends up inside Kindlemark.exe, as cargo metadata packages."""
    meta = json.loads(subprocess.check_output(
        ["cargo", "metadata", "--format-version", "1", "--locked", "--filter-platform", "x86_64-pc-windows-msvc"],
        cwd=NATIVE))
    packages = {p["id"]: p for p in meta["packages"]}
    nodes = {n["id"]: n for n in meta["resolve"]["nodes"]}
    root = meta["resolve"]["root"]
    def is_macro(pid):
        return any("proc-macro" in t["kind"] for t in packages[pid]["targets"])

    seen, todo = set(), [root]
    while todo:
        pid = todo.pop()
        if pid in seen or is_macro(pid):
            continue  # macros, and what they are built from, run at build time only
        seen.add(pid)
        for dep in nodes[pid]["deps"]:
            # normal dependencies only: build scripts and their tools are not part of the program
            if any(k["kind"] is None for k in dep["dep_kinds"]):
                todo.append(dep["pkg"])
    seen.discard(root)
    return sorted((packages[pid] for pid in seen), key=lambda p: (p["name"].lower(), p["version"]))


LICENSE_FILE = re.compile(r"^(licen[sc]e|copying|notice|unlicense)", re.I)
COPYRIGHT = re.compile(r"^\s*(?:[/*#;-]+\s*)?((?:copyright|\(c\)|©).{4,160})$", re.I)


def crate_files(p):
    folder = os.path.dirname(p["manifest_path"])
    names = sorted(n for n in os.listdir(folder) if LICENSE_FILE.match(n) and os.path.isfile(os.path.join(folder, n)))
    return [(n, read(os.path.join(folder, n))) for n in names]


def copyrights(files):
    found = []
    for _, text in files:
        for line in text.split("\n"):
            m = COPYRIGHT.match(line)
            if not m:
                continue
            c = re.sub(r"\s+or$", "", m.group(1).strip().rstrip("*/ ").strip())
            # the Apache text's own boilerplate is not a copyright notice
            low = c.lower()
            if low.startswith("(c) you") or "[yyyy]" in low or "{yyyy}" in low or low.startswith(("copyright license", "copyright owner", "copyright notice", "copyright holder", "copyright statement", "copyright and ", "copyright, ", "copyright law")) or " shall mean " in low:
                continue
            if c not in found:
                found.append(c)
    return found[:12]


def is_standard(text):
    """True for a plain copy of the MIT or Apache 2.0 text, which the file prints once at the end."""
    low = " ".join(text.lower().split())
    return ("apache license version 2.0, january 2004" in low and len(text) < 13000) or \
           ("permission is hereby granted, free of charge" in low and "the software is provided \"as is\"" in low and len(text) < 1600)


def build():
    out = []
    w = out.append
    w("Kindlemark: third-party notices")
    w(RULE)
    w("")
    w("Kindlemark for Windows is one program file. It is built from the software and fonts")
    w("listed here, each under its own license. Kindlemark's own license is not part of this")
    w("file. This file is generated by native/tools/notices.py; do not edit it by hand.")
    w("")
    w("Contents")
    w("  1. Libraries built into the program")
    w("  2. Fonts")
    w("  3. Rust crates")
    w("  4. License texts used by more than one entry (Apache 2.0, MIT)")
    w("")
    w("")
    w("1. LIBRARIES BUILT INTO THE PROGRAM")
    w(RULE)
    for name, what, url, lic, file in PARTS:
        w("")
        w(name)
        for line in what.split("\n"):
            w("  " + line)
        w("  " + url)
        w("  License: " + lic + ("" if file else " (text in section 4)"))
        if file:
            w(THIN)
            w(read(os.path.join(HERE, "licenses", file)).rstrip("\n"))
            w(THIN)
    w("")
    w("")
    w("2. FONTS")
    w(RULE)
    for name, what, file in FONTS:
        w("")
        w(name)
        w("  " + what)
        w("  License: SIL Open Font License 1.1")
        w(THIN)
        w(read(os.path.join(NATIVE, "fonts", file)).rstrip("\n"))
        w(THIN)
    w("")
    w("")
    w("3. RUST CRATES")
    w(RULE)
    w("")
    w("Where a crate offers a choice of licenses (\"MIT OR Apache-2.0\"), Kindlemark uses it under")
    w("the MIT license when that is one of the choices, and otherwise under the first one named.")
    w("A license text that is not plain MIT or Apache 2.0 is printed in full under its crate.")
    crates = linked_crates()
    printed = {}
    for p in crates:
        files = crate_files(p)
        w("")
        w(f"{p['name']} {p['version']}")
        w("  License: " + (p.get("license") or "see the text below"))
        if p.get("repository"):
            w("  " + p["repository"])
        notes = copyrights(files)
        if not notes and p.get("authors"):
            notes = ["Copyright (c) " + ", ".join(re.sub(r"\s*<[^>]*>", "", a) for a in p["authors"])]
        for c in notes:
            w("  " + c)
        for fname, text in files:
            if is_standard(text):
                continue
            key = hashlib.sha256(" ".join(text.split()).encode()).hexdigest()
            if key in printed:
                w(f"  {fname}: the same text as printed under {printed[key]}")
                continue
            printed[key] = f"{p['name']} {p['version']}"
            w(THIN)
            w(text.rstrip("\n"))
            w(THIN)
    w("")
    w("")
    w("4. LICENSE TEXTS USED BY MORE THAN ONE ENTRY")
    w(RULE)
    w("")
    w("Apache License 2.0")
    w(THIN)
    w(read(os.path.join(HERE, "licenses", "apache-2.0.txt")).rstrip("\n"))
    w(THIN)
    w("")
    w("MIT License")
    w("  (each entry above that names MIT gives its own copyright line)")
    w(THIN)
    w(MIT.rstrip("\n"))
    w(THIN)
    return "\n".join(out) + "\n", len(crates)


def main():
    text, n = build()
    if "--check" in sys.argv:
        try:
            same = read(OUT) == read_text(text)
        except OSError:
            same = False
        if not same:
            print("THIRD-PARTY-NOTICES.txt is out of date. Run: python native/tools/notices.py")
            sys.exit(1)
        print(f"THIRD-PARTY-NOTICES.txt is up to date ({n} crates).")
        return
    with open(OUT, "w", encoding="utf-8", newline="\n") as f:
        f.write(text)
    print(f"Wrote {OUT}: {len(text)} characters, {n} crates.")


def read_text(text):
    return "\n".join(line.rstrip() for line in text.strip("\n").split("\n")) + "\n"


if __name__ == "__main__":
    main()
