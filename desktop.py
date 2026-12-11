# -*- coding: utf-8 -*-
"""
Body App 桌面启动器
双击 start.bat → 启动本地服务器 → 弹出窗口
"""
import http.server
import socketserver
import threading
import webbrowser
import os
import sys
import time
import socket

# 配置
PORT = 18080
BUILD_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "web-build")
INDEX_HTML = os.path.join(BUILD_DIR, "index.html")

# 全局 server 对象，用于关闭
_httpd = None


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    """安静的 HTTP handler，不打印每次请求"""
    def log_message(self, format, *args):
        pass


def find_free_port():
    """找一个空闲端口"""
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(('', 0))
        return s.getsockname()[1]


def kill_占用端口(port):
    """尝试杀掉占用该端口的进程"""
    try:
        import subprocess
        result = subprocess.run(
            ['netstat', '-ano'], capture_output=True, text=True, encoding='gbk'
        )
        for line in result.stdout.split('\n'):
            if f':{port}' in line and 'LISTENING' in line:
                parts = line.split()
                pid = parts[-1]
                if pid.isdigit():
                    subprocess.run(['taskkill', '/PID', pid, '/F'],
                                   capture_output=True, creationflags=0x08000000)
                    time.sleep(0.5)
                    return True
    except Exception:
        pass
    return False


def start_server():
    """启动 HTTP 服务器（后台线程）"""
    global _httpd

    if not os.path.exists(INDEX_HTML):
        print(f"❌ 找不到 web-build/index.html")
        print(f"   路径: {INDEX_HTML}")
        print(f"\n请先在项目根目录运行:")
        print(f"   npx expo export --platform web --output-dir web-build")
        input("\n按回车键退出...")
        sys.exit(1)

    # 检查并清理端口
    kill_占用端口(PORT)

    # 切换工作目录到 web-build
    os.chdir(BUILD_DIR)

    # 启动服务器
    try:
        _httpd = socketserver.TCPServer(("127.0.0.1", PORT), QuietHandler)
    except OSError:
        print(f"❌ 端口 {PORT} 被占用")
        input("按回车键退出...")
        sys.exit(1)

    thread = threading.Thread(target=_httpd.serve_forever, daemon=True)
    thread.start()
    return f"http://127.0.0.1:{PORT}"


def main():
    print("=" * 50)
    print("  Body App - 启动中...")
    print("=" * 50)

    url = start_server()

    # 等服务器就绪
    time.sleep(1.5)

    # 打开浏览器
    print(f"\n✅ 服务器已启动: {url}")
    print(f"✅ 正在打开浏览器...")

    webbrowser.open(url)

    print(f"\n💡 关闭此窗口会停止服务器")
    print(f"💡 下次双击 start.bat 即可再次打开")
    print("=" * 50)

    # 保持主线程
    try:
        while True:
            time.sleep(1)
    except KeyboardInterrupt:
        pass
    finally:
        if _httpd:
            _httpd.shutdown()
        print("\n👋 服务器已停止")


if __name__ == "__main__":
    main()
