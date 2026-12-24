"""Run after npm run build from the repository root with Python Playwright."""
import os
import threading
import tempfile
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from playwright.sync_api import sync_playwright, expect
from fixtures import glb, pmx_zip


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def exercise(browser, origin, mobile):
    width, height = (390, 844) if mobile else (1120, 750)
    page = browser.new_page(viewport=dict(width=width, height=height), has_touch=mobile,
                            is_mobile=mobile, reduced_motion="reduce")
    page.set_default_timeout(18000)
    errors, external = [], []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append(m.text) if m.type == 'error' else None)
    page.on("request", lambda req: external.append(req.url)
            if not req.url.startswith((origin + '/nte_viewer/', 'blob:', 'data:')) or req.method != 'GET' else None)
    page.goto(origin + "/nte_viewer/")
    ui = page.locator
    def tap(selector):
        target = ui(selector)
        target.tap() if mobile else target.click()

    def shot(label):
        page.wait_for_timeout(220)
        image = page.screenshot()
        if os.getenv('VIEWER_SHOTS'):
            Path(os.environ['VIEWER_SHOTS'], f"{label}-{mobile}.png").write_bytes(image)
        return image

    def upload(name, data):
        ui('#input').set_input_files(dict(name=name, mimeType='application/octet-stream', buffer=data))

    def check_status():
        text = ui('#message').inner_text()
        if text:
            print(text, flush=True)
        assert not text, text

    try:
        expect(ui('#clipName')).to_have_text('Idle')
        expect(ui('#character')).to_have_text('Mint')
        print('preview', mobile, flush=True)
        first = shot("studio")
        assert ui('#identity').evaluate('el => el.scrollWidth <= el.clientWidth')
        if mobile:
            cdp = page.context.new_cdp_session(page)
            previous = 0
            for points in [[(130, 320)], [(180, 340)], [], [(150, 345), (240, 400)],
                           [(115, 315), (272, 410)], []]:
                event = 'touchStart' if points and len(points) != previous else 'touchMove' if points else 'touchEnd'
                cdp.send("Input.dispatchTouchEvent", dict(type=event,
                         touchPoints=[dict(x=x, y=y, id=i) for i, (x, y) in enumerate(points)]))
                previous = len(points)
        else:
            page.mouse.move(450, 310)
            page.mouse.down()
            page.mouse.move(580, 345, steps=3)
            page.mouse.up()
            page.mouse.wheel(0, -60)
        assert shot("orbit") != first
        tap('#reset')
        tap('#lock')
        expect(ui('#lock')).to_have_attribute('aria-pressed', 'true')
        tap('#lock')
        tap('nav [data-pane=motion]')
        tap('#clips button:has-text("Wave")')
        expect(ui('#play')).to_have_attribute('aria-label', 'Pause')
        expect(ui('#time')).not_to_have_value('0')
        tap('#play')
        ui('#speed').select_option('1.5')
        tap('#loop')
        tap('#close')
        bar = ui('#time').bounding_box()
        x, y = bar['x'] + bar['width'] * .65, bar['y'] + bar['height'] / 2
        page.touchscreen.tap(x, y) if mobile else page.mouse.click(x, y)
        assert 1.7 < float(ui('#time').input_value()) < 2.2
        tap('nav [data-pane=face]')
        tap('[data-frame=face]')
        ui('#morphs input').first.press('End')
        expect(ui('#morphs input').first).to_have_value('100')
        shot('face')
        tap('#clearFace')
        tap('[data-frame=full]')
        tap('nav [data-pane=outfit]')
        tap('#wardrobe button:has-text("Orbit")')
        tap('nav [data-pane=lights]')
        tap('[data-rig=Dusk]')
        ui('#lightSliders input').first.press('End')
        tap('#shadow')
        tap('nav [data-pane=scene]')
        tap('#bones')
        ui('#shading').select_option('Toon')
        shot('toon')
        ui('#shading').select_option('Original')
        tap('#bones')
        tap('#close')
        tap('#hide')
        tap('#show')
        tap('#theme')
        with page.expect_download() as download:
            tap('#shot')
        assert download.value.path().read_bytes()[:8] == b'\x89PNG\r\n\x1a\n'
        tap('#theme')
        print('controls passed', mobile, flush=True)
        tap('#open')
        upload('rig.glb', glb())
        expect(ui('#identity')).to_have_text('rig.glb')
        check_status()
        expect(ui('#clipName')).to_have_text('Slide')
        before = shot('rig')
        page.keyboard.press('s')
        page.keyboard.press('.')
        assert float(ui('#time').input_value()) > 0
        tap('nav [data-pane=face]')
        expect(ui('#morphs')).to_contain_text('Joy')
        ui('#morphs input').first.press('End')
        tap('nav [data-pane=outfit]')
        tap('#wardrobe button:has-text("Suit")')
        tap('#close')
        assert shot('changed') != before
        upload('extra.motion.glb', glb())
        expect(ui('#clips button')).to_have_count(2)
        upload('external.glb', glb(remote=True))
        expect(ui('#message')).to_contain_text('embedded')
        expect(ui('#identity')).to_have_text('rig.glb')
        print('GLB passed', mobile, flush=True)
        upload('model.zip', pmx_zip())
        expect(ui('#identity')).to_have_text('model.pmx')
        check_status()
        expect(ui('#clipName')).to_have_text('test.vmd')
        tap('nav [data-pane=face]')
        expect(ui('#morphs')).to_contain_text('Blink')
        ui('#morphs input').first.press('End')
        tap('#close')
        shot('pmx')
        tap('#open')
        tap('#save')
        expect(ui('#forget')).to_be_visible()
        page.reload()
        expect(ui('#identity')).to_have_text('model.pmx', timeout=15000)
        expect(ui('#clipName')).to_have_text('test.vmd')
        tap('#open')
        expect(ui('[data-character=mint]')).to_have_attribute('aria-pressed','true')
        expect(ui('#release')).to_have_attribute('href', 'https://www.aplaybox.com/details/model/jlThXlKZdLwM')
        tap('[data-character=nitsa]')
        expect(ui('#identity')).to_contain_text('Preview bot')
        expect(ui('#character')).to_have_text('Nitsa')
        expect(ui('#release')).to_have_attribute('href', 'https://www.aplaybox.com/details/model/5ovELNiyg7Dy')
        expect(ui('#forget')).to_be_hidden()
        shot('characters')
        if mobile:
            upload('second.glb', glb())
        else:
            # Remove the source after import. Subsequent slot changes and
            # browser saves should use the imported bytes.
            with tempfile.TemporaryDirectory() as folder:
                Path(folder, 'second.glb').write_bytes(glb())
                ui('#directory').set_input_files(folder)
                expect(ui('#identity')).to_have_text('second.glb')
        expect(ui('#identity')).to_have_text('second.glb')
        expect(ui('#clipName')).to_have_text('Slide')
        tap('#open')
        tap('[data-character=mint]')
        expect(ui('#identity')).to_have_text('model.pmx')
        expect(ui('#clipName')).to_have_text('test.vmd')
        expect(ui('#forget')).to_be_visible()
        tap('[data-character=nitsa]')
        expect(ui('#identity')).to_have_text('second.glb')
        expect(ui('#clips button')).to_have_count(1)
        expect(ui('#forget')).to_be_hidden()
        tap('#save')
        expect(ui('#forget')).to_be_visible()
        page.reload()
        expect(ui('#identity')).to_have_text('second.glb', timeout=15000)
        expect(ui('#character')).to_have_text('Nitsa')
        tap('#open')
        tap('#forget')
        expect(ui('#forget')).to_be_hidden()
        tap('[data-character=mint]')
        expect(ui('#identity')).to_have_text('model.pmx')
        expect(ui('#forget')).to_be_visible()
        tap('#forget')
        expect(ui('#forget')).to_be_hidden()
        tap('#unload')
        expect(ui('#identity')).to_contain_text('Preview bot')
        if mobile:
            page.set_viewport_size(dict(width=844, height=390))
            tap('nav [data-pane=scene]')
            shot('landscape')
            tap('#close')
        assert not errors, errors
        assert not external, external
        print('PMX, VMD and network passed', mobile, flush=True)
    except Exception:
        print(errors, external, page.locator('body').inner_text()[:750], flush=True)
        shot('failure')
        raise
    finally:
        page.close()


if __name__ == '__main__':
    with ThreadingHTTPServer(('127.0.0.1', 0), partial(QuietHandler, directory='dist')) as server, sync_playwright() as pw:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        chromium = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),
            args=['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--disable-dev-shm-usage'])
        origin = 'http://127.0.0.1:' + str(server.server_port)
        for phone in (False, True):
            exercise(chromium, origin, phone)
        chromium.close()
        server.shutdown()
