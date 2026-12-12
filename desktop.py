"""Serve only the exported Body app on a stable loopback origin."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import sys
import webbrowser

ROOT = Path(__file__).resolve().parent / "web-build"
HOST, PORT = "127.0.0.1", 18080


class LocalHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()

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
