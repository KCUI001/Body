"""Serve only the exported Body app on a stable loopback origin."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import re
import sys
import webbrowser

ROOT = Path(__file__).resolve().parent / "web-build"
HOST, PORT = "127.0.0.1", 18080


class LocalHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def end_headers(self):
        path = self.path.partition("?")[0]
        if path.endswith(".js"):
            self.send_header("Vary", "Accept-Encoding")
        hashed = re.search(r"[.-][0-9a-f]{32}\.\w+$", path)
        self.send_header("Cache-Control", "public, max-age=31536000, immutable" if hashed else "no-cache")
        super().end_headers()

    def send_head(self):
        source = Path(self.translate_path(self.path))
        if source.suffix == ".js" and source.is_file():
            gz = source.with_suffix(".js.gz")
            accepted = self.headers.get("Accept-Encoding", "").lower().split(",")
            if (
                "gzip" in (s.strip() for s in accepted)
                and gz.is_file()
                and gz.stat().st_mtime_ns >= source.stat().st_mtime_ns
            ):
                self.send_response(200)
                self.send_header("Content-Type", "application/javascript")
                self.send_header("Content-Encoding", "gzip")
                self.send_header("Content-Length", str(gz.stat().st_size))
                self.end_headers()
                return gz.open("rb")
        return super().send_head()

    def list_directory(self, path):
        self.send_error(404)


def main():
    if not (ROOT / "index.html").is_file():
        sys.exit("请先运行 setup.bat。")
    handler = partial(LocalHandler, directory=str(ROOT))
    try:
        server = ThreadingHTTPServer((HOST, PORT), handler)
    except OSError:
        sys.exit(f"端口 {PORT} 已被占用。请检查 Body 是否已启动。")
    url = f"http://{HOST}:{PORT}"
    print(f"Body  {url}   Press Ctrl+C to stop.", flush=True)
    with server:
        if "--no-browser" not in sys.argv:
            webbrowser.open(url)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
