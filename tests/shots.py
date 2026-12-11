"""Capture stills of every Sortwise view for QA and the demo video."""
import functools, http.server, socketserver, threading, time, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.environ.get("OUT", "/workspace/work/p289-shots")
PORT = 8091

def serve():
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT)
    socketserver.TCPServer.allow_reuse_address = True
    with socketserver.TCPServer(("127.0.0.1", PORT), handler) as httpd:
        httpd.serve_forever()

def main():
    from playwright.sync_api import sync_playwright
    os.makedirs(OUT, exist_ok=True)
    threading.Thread(target=serve, daemon=True).start(); time.sleep(0.8)
    with sync_playwright() as p:
        b = p.chromium.launch()
        for label, w, h, dsf in [("desk", 1360, 900, 1), ("phone", 400, 860, 2)]:
            page = b.new_page(viewport={"width": w, "height": h}, device_scale_factor=dsf)
            page.goto(f"http://127.0.0.1:{PORT}/", wait_until="networkidle")
            page.fill("#q", "greasy pizza box"); page.wait_for_timeout(400)
            page.screenshot(path=f"{OUT}/{label}-ask.png", full_page=(label == "desk"))
            for view in ["browse", "log", "model", "about"]:
                page.click(f'.navbtn[data-view="{view}"]'); page.wait_for_timeout(700)
                page.screenshot(path=f"{OUT}/{label}-{view}.png", full_page=(label == "desk"))
            page.close()
        b.close()
    print("saved to", OUT)

if __name__ == "__main__":
    main()
