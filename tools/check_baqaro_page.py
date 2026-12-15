#!/usr/bin/env python3
"""Check baqaro.html in a headless Firefox, driven over the Marionette socket (no selenium).

    python3 tools/preview.py && python3 tools/serve.py 8733 &
    python3 tools/check_baqaro_page.py http://127.0.0.1:8733/baqaro.html 1280 900 /tmp/shots

Prints PASS / FAIL for: the opening plays on load, every stage starts when scrolled into
view and stops when out of it, the quasar tabs, the time slider, click-to-enlarge. Then it
writes one screenshot per screenful (tour_NN.png) with every stage on its last frame.
Firefox's window cannot be narrower than 450 px. On a phone-width window the opening figure
starts below the fold, so "hero autoplay" reads FAIL there by design.
"""
import base64
import json
import os
import socket
import subprocess
import sys
import tempfile
import time

url, W, H, outdir = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4]
os.makedirs(outdir, exist_ok=True)
prof = tempfile.mkdtemp(prefix="ffprofile_")
open(f"{prof}/user.js", "w").write(
    'user_pref("media.autoplay.default", 0);\n'
    'user_pref("media.autoplay.blocking_policy", 0);\n'
    'user_pref("browser.cache.disk.enable", false);\n')
ff = subprocess.Popen(["firefox", "--headless", "--marionette", "--profile", prof,
                       f"--width={W}", f"--height={H}"],
                      stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
try:
    s = None
    for _ in range(60):
        try:
            s = socket.create_connection(("127.0.0.1", 2828), timeout=120)
            break
        except OSError:
            time.sleep(0.5)
    buf = b""

    def recv():
        global buf
        while b":" not in buf:
            buf += s.recv(65536)
        n, rest = buf.split(b":", 1)
        n = int(n)
        while len(rest) < n:
            rest += s.recv(1 << 20)
        buf = rest[n:]
        return json.loads(rest[:n])

    recv()  # hello
    mid = [0]

    def cmd(name, params=None):
        mid[0] += 1
        m = json.dumps([0, mid[0], name, params or {}]).encode()
        s.sendall(str(len(m)).encode() + b":" + m)
        r = recv()
        if r[2]:
            raise RuntimeError(f"{name}: {r[2]}")
        return r[3]

    def js(script, args=()):
        return cmd("WebDriver:ExecuteScript", {"script": script, "args": list(args)})["value"]

    def shot(name):
        d = cmd("WebDriver:TakeScreenshot", {"full": False})["value"]
        open(f"{outdir}/{name}.png", "wb").write(base64.b64decode(d))

    cmd("WebDriver:NewSession", {"capabilities": {"alwaysMatch": {"acceptInsecureCerts": True}}})
    cmd("WebDriver:SetWindowRect", {"width": W, "height": H})
    cmd("WebDriver:Navigate", {"url": url})
    time.sleep(3.5)
    Wv, Hv, Htot = js("return [innerWidth, innerHeight, document.documentElement.scrollHeight]")
    print("viewport", Wv, Hv, Htot)
    print("overflow-x", js("return document.documentElement.scrollWidth - innerWidth"))
    print("stages", js("return Object.keys(window.__baqaroStages||{})"), "failed", js("return document.querySelectorAll('.stage-failed').length"))
    js("document.documentElement.style.scrollBehavior='auto'")
    # 1. hero autoplay on load
    p0 = js("return window.__baqaroStages.life.p"); time.sleep(1.5); p1 = js("return window.__baqaroStages.life.p")
    print("hero autoplay", round(p0, 3), "->", round(p1, 3), "PASS" if p1 > p0 else "FAIL")
    shot("tour_00_top")
    # 2. each stage starts when scrolled into view, and pauses when out
    for key in ["analogs", "density", "tree", "bhmf", "hosts"]:
        before = js("return window.__baqaroStages[arguments[0]].p", [key])
        js("document.querySelector(`figure.stage[data-story=${arguments[0]}] .stage-body`).scrollIntoView({block:'center'})", [key])
        time.sleep(1.8)
        a = js("return window.__baqaroStages[arguments[0]].p", [key])
        on = js("return document.querySelector('.chapter-nav a.on')?.getAttribute('href')")
        print(key, "p before", round(before, 3), "after 1.8 s in view", round(a, 3), "PASS" if a > before else "FAIL", "| chapter", on)
    js("scrollTo(0,0)"); time.sleep(0.8)
    a = js("return window.__baqaroStages.bhmf.p"); time.sleep(1.0); b2 = js("return window.__baqaroStages.bhmf.p")
    print("bhmf pauses out of view", "PASS" if abs(a - b2) < 1e-6 else "FAIL")
    # 3. controls: tabs, another black hole, scrubber, play button
    js("document.querySelector('figure.stage[data-story=analogs] .stage-body').scrollIntoView({block:'center'})"); time.sleep(0.5)
    n = js("const b=[...document.querySelectorAll('figure.stage[data-story=analogs] .stage-tabs button')]; b[2].click(); return b.map(x=>x.getAttribute('aria-pressed')).join(',')")
    print("tabs after clicking the third:", n)
    time.sleep(2.5); shot("ctl_analogs_tab3")
    js("document.querySelector('figure.stage[data-story=life] .stage-body').scrollIntoView({block:'center'})"); time.sleep(0.4)
    js("[...document.querySelectorAll('figure.stage[data-story=life] button')].find(b=>/Another/.test(b.textContent)).click()")
    time.sleep(0.3); js("const s=window.__baqaroStages.life; s.userPaused=true; s.pause(); s.p=1; s.render()"); time.sleep(0.3); shot("ctl_life_other")
    r = js("const s=window.__baqaroStages.life; const i=document.querySelector('figure.stage[data-story=life] input[type=range]'); i.value=i.max*0.3; i.dispatchEvent(new Event('input',{bubbles:true})); return [s.p, i.max]")
    print("scrubber sets p:", r)
    # 4. lightbox on the corner plot
    ok = js("const im=document.querySelector('img[data-zoom]'); if(!im) return 'no img'; im.scrollIntoView({block:'center'}); im.click(); const d=document.querySelector('dialog.lightbox'); const o=d&&d.open; if(d) d.close(); return o")
    print("lightbox opens:", ok)
    # 5. scroll tour
    js("for (const s of Object.values(window.__baqaroStages)) { s.userPaused=true; s.pause(); s.p=1; s.render(); }")
    y, k = 0, 0
    step = int(Hv * 0.9)
    maxshots = int(os.environ.get("MAXSHOTS", "30"))
    while y < Htot and k < maxshots:
        js("scrollTo(0, arguments[0])", [y]); time.sleep(0.35)
        shot(f"tour_{k+1:02d}")
        y += step; k += 1
    print("tour shots", k)
    cmd("Marionette:Quit", {"flags": ["eForceQuit"]})
except Exception as e:
    print("FAILED", repr(e))
finally:
    time.sleep(1)
    if ff.poll() is None:
        ff.terminate()
