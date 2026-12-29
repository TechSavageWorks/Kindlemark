#!/usr/bin/env python3
"""A stand-in for GitHub's release feed, for tests of KHost.update. It listens on 127.0.0.1 only.

    python update-server.py <port> <Kindlemark.exe> <version> <log file> [<another signed program>]

Each path is one situation:
  /latest         a good release; answers 304 when If-None-Match matches its ETag
  /moved          301 to /latest
  /last           a good release that used up the hour's allowance (X-RateLimit-Remaining: 0)
  /limited        403, X-RateLimit-Remaining: 0, reset in 30 minutes
  /retry          429, Retry-After: 120
  /broken         500
  /garbage        200 with text that is not a release
  /none           404 (no release published)
  /nodigest       a release whose Kindlemark.exe has no checksum
  /away           a release whose file is on a host Kindlemark does not download from
  /hop            a release whose file redirects to such a host
  /hop-ok         a release whose file redirects to the real file on this server
  /slow           a release whose file arrives slowly (progress, cancel)
  /badsum         a release with the wrong checksum
  /badsize        a release that says the file is one byte longer than it is
  /wrongversion   a release that claims a version the file does not have
  /other          a release whose "Kindlemark.exe" is another program (argument 5)
  /asset/...      the files themselves
Every request is appended to the log file as one JSON line.
"""
import hashlib, http.server, json, sys, threading, time

port, exe_path, version, log_path = int(sys.argv[1]), sys.argv[2], sys.argv[3], sys.argv[4]
other_path = sys.argv[5] if len(sys.argv) > 5 else None
EXE = open(exe_path, "rb").read()
OTHER = open(other_path, "rb").read() if other_path else b""
ETAG = '"kindlemark-test-1"'
lock = threading.Lock()
base = f"http://127.0.0.1:{port}"


def release(url, data=EXE, tag=None, digest=True, size=None, sha=None):
    asset = {"name": "Kindlemark.exe", "size": len(data) if size is None else size, "browser_download_url": url}
    if digest:
        asset["digest"] = "sha256:" + (sha or hashlib.sha256(data).hexdigest())
    return {
        "tag_name": "v" + (tag or version),
        "html_url": f"https://github.com/TechSavageWorks/Kindlemark/releases/tag/v{tag or version}",
        "published_at": "2026-12-29T10:00:00Z",
        "body": "## What changed\n\n- A test release.\n- Nothing else.",
        "draft": False,
        "prerelease": False,
        "assets": [{"name": "SHA256SUMS", "size": 80, "browser_download_url": base + "/asset/SHA256SUMS"}, asset],
    }


class Handler(http.server.BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, *args):
        pass

    def send(self, status, body=b"", headers=None, kind="application/json"):
        self.send_response(status)
        for k, v in (headers or {}).items():
            self.send_header(k, v)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Connection", "close")
        self.end_headers()
        self.wfile.write(body)

    def json(self, obj, headers=None):
        self.send(200, json.dumps(obj).encode(), headers)

    def do_GET(self):
        path = self.path.split("?")[0]
        with lock, open(log_path, "a", encoding="utf-8") as f:
            f.write(json.dumps({"path": path, "agent": self.headers.get("User-Agent", ""), "match": self.headers.get("If-None-Match", ""), "accept": self.headers.get("Accept", "")}) + "\n")
        asset = base + "/asset/Kindlemark.exe"
        if path == "/latest":
            if self.headers.get("If-None-Match") == ETAG:
                return self.send(304, b"", {"ETag": ETAG, "X-RateLimit-Remaining": "55", "X-RateLimit-Reset": str(int(time.time()) + 1800)})
            return self.json(release(asset), {"ETag": ETAG, "X-RateLimit-Remaining": "56", "X-RateLimit-Reset": str(int(time.time()) + 1800)})
        if path == "/last":
            return self.json(release(asset), {"ETag": ETAG, "X-RateLimit-Remaining": "0", "X-RateLimit-Reset": str(int(time.time()) + 1800)})
        if path == "/moved":
            return self.send(301, b"", {"Location": "/latest"})
        if path == "/limited":
            return self.send(403, b'{"message":"API rate limit exceeded"}', {"X-RateLimit-Remaining": "0", "X-RateLimit-Reset": str(int(time.time()) + 1800)})
        if path == "/retry":
            return self.send(429, b"{}", {"Retry-After": "120"})
        if path == "/broken":
            return self.send(500, b"{}")
        if path == "/garbage":
            return self.send(200, b"<html>not a release</html>", kind="text/html")
        if path == "/none":
            return self.send(404, b'{"message":"Not Found"}')
        if path == "/nodigest":
            return self.json(release(asset, digest=False))
        if path == "/away":
            return self.json(release("https://downloads.example.com/Kindlemark.exe"))
        if path == "/hop":
            return self.json(release(base + "/asset/hop"))
        if path == "/hop-ok":
            return self.json(release(base + "/asset/hop-ok"))
        if path == "/slow":
            return self.json(release(base + "/asset/slow"))
        if path == "/badsum":
            return self.json(release(asset, sha="0" * 64))
        if path == "/badsize":
            return self.json(release(asset, size=len(EXE) + 1))
        if path == "/wrongversion":
            return self.json(release(asset, tag="9.9.9"))
        if path == "/other":
            return self.json(release(base + "/asset/other", data=OTHER))
        if path == "/asset/Kindlemark.exe":
            return self.send(200, EXE, kind="application/octet-stream")
        if path == "/asset/other":
            return self.send(200, OTHER, kind="application/octet-stream")
        if path == "/asset/hop":
            return self.send(302, b"", {"Location": "https://downloads.example.com/Kindlemark.exe"})
        if path == "/asset/hop-ok":
            return self.send(302, b"", {"Location": "/asset/Kindlemark.exe"})
        if path == "/asset/slow":
            self.send_response(200)
            self.send_header("Content-Type", "application/octet-stream")
            self.send_header("Content-Length", str(len(EXE)))
            self.send_header("Connection", "close")
            self.end_headers()
            try:
                step = max(1, len(EXE) // 400)
                for i in range(0, len(EXE), step):
                    self.wfile.write(EXE[i:i + step])
                    time.sleep(0.01)
            except OSError:
                pass  # the app canceled
            return
        self.send(404, b"{}")


server = http.server.ThreadingHTTPServer(("127.0.0.1", port), Handler)
print(f"listening on {base}", flush=True)
server.serve_forever()
