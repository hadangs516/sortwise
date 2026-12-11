"""Measure the resolver on held-out phrasings and write js/eval.json.

The queries below are deliberately *not* the strings in the rule table: they are
how a person would describe the thing at the bin. The script writes the number
the app displays, so the page cannot claim a score the code did not earn.

Run: python3 tests/eval.py
"""
import functools, http.server, socketserver, threading, time, os, json

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORT = 8095

CASES = [
    ("a pizza box with grease on the bottom", "pizza-box"),
    ("clear plastic drinks bottle", "pet-bottle"),
    ("the black tray from a microwave meal", "black-plastic"),
    ("supermarket carrier bag", "plastic-bag"),
    ("takeaway coffee cup with the lid", "coffee-cup"),
    ("peels from vegetables", "food-waste"),
    ("eggshells from breakfast", "egg-shell"),
    ("used aa batteries", "battery"),
    ("empty deodorant spray can", "aerosol"),
    ("glass jam jar with lid", "glass-jar"),
    ("wine glass that shattered", "drinking-glass"),
    ("crinkled kitchen foil", "pizza-foil"),
    ("soy milk carton", "tetrapak"),
    ("leftover coffee grounds", "coffee-grounds"),
    ("tea sachet after steeping", "tea-bag"),
    ("white foam box from a delivery", "styrofoam"),
    ("packing bubbles from amazon", "bubble-wrap"),
    ("till receipt from the shop", "receipt"),
    ("broken charging cable", "cable"),
    ("long fluorescent tube light", "bulb-cfl"),
    ("old antibiotics in the cupboard", "medicine"),
    ("oil left in the fryer", "cooking-oil"),
    ("torn t-shirt", "clothes"),
    ("chair with a broken leg", "furniture"),
    ("baby diaper", "nappy"),
    ("used coffee capsules", "coffee-pod"),
    ("shredded bank letters", "shredded"),
    ("coffee mug that broke", "ceramic"),
    ("empty green soju bottle", "soju-bottle"),
    ("instant noodle wrapper", "ramen-pack"),
    # Korean phrasings, written the way a person describes the thing at the bin
    ("기름 묻은 피자 박스", "pizza-box"),
    ("다 마신 투명 페트병", "pet-bottle"),
    ("전자레인지에 돌린 검은 용기", "black-plastic"),
    ("커피 내리고 남은 찌꺼기", "coffee-grounds"),
    ("테이크아웃 종이컵", "coffee-cup"),
    ("다 쓴 건전지", "battery"),
    ("손잡이 떨어진 프라이팬", "pots-pans"),
    ("택배 상자에 있던 뽁뽁이", "bubble-wrap"),
    ("라면 끓인 봉지", "ramen-pack"),
    ("깨진 유리컵", "drinking-glass"),
]

GIBBERISH = ["qwzxv blorf", "purple elephant parade", "the sound of rain", "xyzzy plugh",
             "asdfgh jkl", "my neighbour's dog", "lorem ipsum dolor", "blue", "42 42 42"]

def serve():
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT)
    socketserver.TCPServer.allow_reuse_address = True
    with socketserver.TCPServer(("127.0.0.1", PORT), handler) as httpd:
        httpd.serve_forever()

def main():
    from playwright.sync_api import sync_playwright
    threading.Thread(target=serve, daemon=True).start(); time.sleep(0.8)
    with sync_playwright() as p:
        b = p.chromium.launch()
        page = b.new_page()
        page.goto(f"http://127.0.0.1:{PORT}/index.html", wait_until="networkidle")
        result = page.evaluate("""([cases, gib]) => {
            let right = 0, answered = 0;
            const misses = [];
            for (const [q, want] of cases) {
                const r = MODEL.resolve(q);
                if (r.accepted) answered++;
                if (r.accepted && r.item.id === want) right++;
                else misses.push({q, want, got: r.accepted ? r.item.id : null, score: r.neighbours[0] ? +r.neighbours[0].score.toFixed(3) : null});
            }
            let refused = 0;
            for (const q of gib) if (!MODEL.resolve(q).accepted) refused++;
            return {n: cases.length, right, answered, refused, gib: gib.length, misses,
                    accuracy: right / cases.length, refusal: refused / gib.length};
        }""", [CASES, GIBBERISH])
        b.close()

    out = {k: result[k] for k in ("n", "right", "answered", "gib", "refused", "accuracy", "refusal")}
    out["accuracy"] = round(out["accuracy"], 3)
    out["refusal"] = round(out["refusal"], 3)
    out["misses"] = result["misses"]
    json.dump(out, open(os.path.join(ROOT, "js/eval.json"), "w"), indent=1)
    print(f"top-1 accuracy: {out['right']}/{out['n']} = {out['accuracy']:.3f}")
    print(f"refused gibberish: {out['refused']}/{out['gib']} = {out['refusal']:.3f}")
    for m in result["misses"]:
        print("  miss:", m)

if __name__ == "__main__":
    main()
