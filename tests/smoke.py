"""Sortwise end-to-end test: search, refusal, rule switching, log, stats, persistence, offline."""
import functools, http.server, socketserver, threading, time, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORT = 8094

def serve():
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT)
    socketserver.TCPServer.allow_reuse_address = True
    with socketserver.TCPServer(("127.0.0.1", PORT), handler) as httpd:
        httpd.serve_forever()

def main():
    from playwright.sync_api import sync_playwright
    threading.Thread(target=serve, daemon=True).start(); time.sleep(0.8)
    fails, errors = [], []
    with sync_playwright() as p:
        b = p.chromium.launch()
        ctx = b.new_context(viewport={"width": 1280, "height": 880})
        page = ctx.new_page()
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(f"http://127.0.0.1:{PORT}/", wait_until="networkidle")

        # 1. ask a contested item
        page.fill("#q", "greasy pizza box")
        page.wait_for_timeout(300)
        head = page.inner_text(".result-title h2")
        bin_text = page.inner_text(".bin .value")
        print("pizza box ->", head, "|", bin_text)
        if "Pizza" not in head: fails.append(f"pizza box not resolved: {head}")
        if bin_text.strip() not in ("일반", "Trash"):
            fails.append(f"KR greasy pizza box should be general waste, got {bin_text}")

        # 2. same item under another rule profile changes the bin
        page.select_option("#profileSelect", "eu")
        page.wait_for_timeout(300)
        page.fill("#q", "greasy pizza box")
        page.wait_for_timeout(300)
        eu_bin = page.inner_text(".bin .value")
        print("EU pizza box ->", eu_bin)
        if eu_bin.strip() == bin_text.strip(): fails.append("rule profile switch did not change the decision")
        page.select_option("#profileSelect", "kr"); page.wait_for_timeout(200)

        # 3. gibberish is refused rather than guessed
        page.fill("#q", "qwzxv blorf")
        page.wait_for_timeout(300)
        if not page.is_visible(".nomatch"): fails.append("gibberish was answered instead of refused")
        else: print("gibberish -> refused")

        # 4. Korean query resolves
        page.fill("#q", "투명 페트병")
        page.wait_for_timeout(300)
        ko_head = page.inner_text(".result-title h2")
        print("투명 페트병 ->", ko_head)
        if "PET" not in ko_head: fails.append(f"Korean query failed: {ko_head}")

        # 4b. Korean compound written without a space resolves through the bigram index
        page.fill("#q", "테이크아웃 종이컵")
        page.wait_for_timeout(300)
        cup = page.inner_text(".result-title h2")
        cup_bin = page.inner_text(".bin .value")
        print("테이크아웃 종이컵 ->", cup, "|", cup_bin)
        if "coffee" not in cup.lower(): fails.append(f"Korean compound query failed: {cup}")
        if cup_bin.strip() != "재활용": fails.append(f"KR paper cup should be 재활용 (paper), got {cup_bin}")

        # 5. logging + stats
        page.click("[data-log]")
        page.wait_for_timeout(500)
        if "1 items logged" not in page.inner_text("#view-log h1"): fails.append("log did not record the item")
        page.click("#view-log [data-actual] >> nth=0")
        page.wait_for_timeout(400)
        divert = page.inner_text(".stat .n >> nth=0")
        print("after logging, material left as: ", divert)

        # 6. browse filter
        page.click('.navbtn[data-view="browse"]'); page.wait_for_timeout(300)
        n_all = page.eval_on_selector_all("#cards .card", "els => els.length")
        page.fill("#filter", "battery"); page.wait_for_timeout(300)
        n_f = page.eval_on_selector_all("#cards .card", "els => els.length")
        print("browse cards:", n_all, "-> filtered:", n_f)
        if not (n_all > 40 and 0 < n_f < 5): fails.append(f"browse filter wrong: {n_all} -> {n_f}")

        # 7. model page renders the measured accuracy from eval.json
        page.click('.navbtn[data-view="model"]'); page.wait_for_timeout(1300)
        model_text = page.inner_text("#view-model")
        if "paraphrases" not in model_text.lower(): fails.append("model page did not load eval.json")
        else: print("model page shows measured accuracy")

        # 8. persistence + offline
        page.reload(wait_until="networkidle"); page.wait_for_timeout(400)
        page.click('.navbtn[data-view="log"]'); page.wait_for_timeout(300)
        if "1 items logged" not in page.inner_text("#view-log h1"): fails.append("log did not persist")
        page.evaluate("navigator.serviceWorker.ready.then(()=>true)")
        ctx.set_offline(True)
        page.reload(wait_until="domcontentloaded"); page.wait_for_timeout(800)
        if "Sortwise" not in page.content(): fails.append("app did not render offline")
        else: print("offline reload: rendered from cache")
        ctx.set_offline(False)
        b.close()

    if errors: fails.append(f"page errors: {errors}")
    print("\nRESULT:", "PASS" if not fails else "FAIL")
    for f in fails: print(" -", f)
    sys.exit(0 if not fails else 1)

if __name__ == "__main__":
    main()
