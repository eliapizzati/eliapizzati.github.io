#!/usr/bin/env python3
"""Serve ``_preview/`` compressed, and checked for changes at every request.

The stock ``python -m http.server`` sends Last-Modified and no cache policy,
and browsers then reuse cached ES modules and stylesheets across reloads --
so you edit a file, refresh, and see the old page with no indication that
anything is stale. "no-cache" makes the browser ask every time, and an unchanged
file costs a 304 instead of a download. Text is sent gzipped, as GitHub Pages does:
over a forwarded port the old no-store, uncompressed server made the site feel
much slower than it is (2026-12-15).

    python3 tools/serve.py [port]
"""

import functools
import gzip
import http.server
import io
import os
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent / "_preview"


class NoCacheHandler(http.server.SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.1"             # one connection for many files: fewer round trips

    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        if getattr(self, "_range", None) is None:
            self.send_header("Accept-Ranges", "bytes")
        super().end_headers()

    # Byte ranges. The stock handler ignores the Range header, and then Safari
    # refuses to play a <video> at all and Chrome cannot seek in one. GitHub
    # Pages serves ranges, so without this the preview is worse than the site.
    def send_head(self):
        self._range = None
        rng = self.headers.get("Range", "")
        m = re.fullmatch(r"bytes=(\d*)-(\d*)", rng.strip())
        path = self.translate_path(self.path)
        if not m or not os.path.isfile(path) or (m.group(1) == "" and m.group(2) == ""):
            return self.send_gzip(path) or super().send_head()
        size = os.path.getsize(path)
        if m.group(1) == "":                              # "bytes=-N": the last N bytes
            start, end = max(0, size - int(m.group(2))), size - 1
        else:
            start = int(m.group(1))
            end = min(int(m.group(2)), size - 1) if m.group(2) else size - 1
        if start >= size or start > end:
            self.send_response(416)
            self.send_header("Content-Range", f"bytes */{size}")
            self.send_header("Content-Length", "0")
            self.end_headers()
            return None
        f = open(path, "rb")
        f.seek(start)
        self._range = end - start + 1
        self.send_response(206)
        self.send_header("Content-Type", self.guess_type(path))
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Content-Range", f"bytes {start}-{end}/{size}")
        self.send_header("Content-Length", str(self._range))
        self.end_headers()
        return f

    def send_gzip(self, path):
        """The gzipped file for a browser that accepts it, or None (the stock handler then answers)."""
        if os.path.isdir(path):
            path = os.path.join(path, "index.html")
        if (not path.endswith((".html", ".css", ".js", ".json", ".svg")) or not os.path.isfile(path)
                or "gzip" not in self.headers.get("Accept-Encoding", "")):
            return None
        stamp = self.date_time_string(os.path.getmtime(path))
        if self.headers.get("If-Modified-Since") == stamp:
            return None                                   # the stock handler sends the 304
        with open(path, "rb") as f:
            data = gzip.compress(f.read(), 6)
        self.send_response(200)
        self.send_header("Content-Type", self.guess_type(path))
        self.send_header("Content-Encoding", "gzip")
        self.send_header("Vary", "Accept-Encoding")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Last-Modified", stamp)
        self.end_headers()
        return io.BytesIO(data)

    def copyfile(self, source, outputfile):
        left = getattr(self, "_range", None)
        if left is None:
            return super().copyfile(source, outputfile)
        while left > 0:
            chunk = source.read(min(65536, left))
            if not chunk:
                break
            outputfile.write(chunk)
            left -= len(chunk)

    def log_message(self, fmt, *args):        # keep the terminal readable
        if not str(args[1] if len(args) > 1 else "").startswith("2"):
            super().log_message(fmt, *args)


def main() -> int:
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8731
    if not ROOT.is_dir():
        print(f"{ROOT} does not exist -- run tools/preview.py first")
        return 1
    handler = functools.partial(NoCacheHandler, directory=str(ROOT))
    with http.server.ThreadingHTTPServer(("127.0.0.1", port), handler) as httpd:
        print(f"serving {ROOT} at http://localhost:{port}/  (gzip, revalidated)")
        httpd.serve_forever()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
