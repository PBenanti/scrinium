# Scrinium — Copyright © 2026 Paolo Benanti. Licenza PolyForm Noncommercial 1.0.0: uso commerciale vietato. Vedi LICENSE.md e NOTICE.md.
# Rigenera le schermate della guida (docs/img/*.webp) a partire dal vault dimostrativo, con dati inventati.
# Richiede Python 3 con playwright e Pillow, Node e un Chrome o Chromium.
# Uso, dalla radice del repository:  python3 scripts/schermate.py [percorso di chrome]
import asyncio, functools, http.server, io, os, subprocess, sys, tempfile, threading
from PIL import Image
from playwright.async_api import async_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'docs', 'img')
CHROME = sys.argv[1] if len(sys.argv) > 1 else '/usr/bin/google-chrome'
W, SIDE = 1320, 244

def serve():
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    h = functools.partial(Quiet, directory=ROOT)
    s = http.server.ThreadingHTTPServer(('127.0.0.1', 0), h)
    threading.Thread(target=s.serve_forever, daemon=True).start()
    return s

SIZES = {}
def save(png, name, width=1100):
    im = Image.open(io.BytesIO(png)).convert('RGB')
    if im.width > width: im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
    im.save(os.path.join(OUT, name + '.webp'), 'WEBP', quality=82, method=6)
    SIZES[name + '.webp'] = [im.width, im.height]
    print('  ' + name + '.webp', im.size)

async def main():
    tmp = os.path.join(tempfile.gettempdir(), 'scrinium-vault-dimostrativo.json')
    subprocess.run(['node', os.path.join(ROOT, 'scripts', 'vault-dimostrativo.js'), tmp], check=True)
    vault = open(tmp).read()
    inj = open(os.path.join(ROOT, 'scripts', 'vault-in-memoria.js')).read()
    os.makedirs(OUT, exist_ok=True)
    srv = serve(); base = 'http://127.0.0.1:%d/' % srv.server_address[1]
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--no-proxy-server'])
        ctx = await b.new_context(viewport={'width': W, 'height': 860}, device_scale_factor=1)
        page = await ctx.new_page()
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.on('dialog', lambda d: asyncio.ensure_future(d.accept()))
        async def route(r):
            resp = await r.fetch(); await r.fulfill(response=resp, body=(await resp.text()) + inj)
        await page.route('**/store.js', route)
        await page.route('**/__vault.json', lambda r: asyncio.ensure_future(r.fulfill(status=200, content_type='application/json', body=vault)))
        await page.add_init_script("try{localStorage.setItem('scrinium.tema','chiaro')}catch(e){}")
        await page.goto(base + '#quadro'); await page.wait_for_timeout(1500)

        async def go(view):
            await page.evaluate("window.Scrinium.show('%s')" % view); await page.wait_for_timeout(900)

        async def shot(name, view=None, max_h=980, full=False):
            if view: await go(view)
            h = await page.evaluate("Math.ceil(document.querySelector('#view-' + window.Scrinium.S.view).getBoundingClientRect().height)")
            h = max(520, min(max_h, h + 8))
            await page.set_viewport_size({'width': W, 'height': h}); await page.wait_for_timeout(250)
            clip = {'x': 0 if full else SIDE, 'y': 0, 'width': W if full else W - SIDE, 'height': h}
            save(await page.screenshot(clip=clip), name, 1320 if full else 1076)
            await page.set_viewport_size({'width': W, 'height': 860})

        await go('quadro'); await page.set_viewport_size({'width': W, 'height': 860}); await page.wait_for_timeout(300)
        save(await page.screenshot(), 'insieme', 1320)
        await shot('quadro', 'quadro', 900)
        await shot('raccolta', 'raccolta', 1000)
        await shot('ripristino', 'ripristino', 1000)
        await shot('importa', 'importa', 560)
        await go('cerca'); await page.fill('#view-cerca input.search', 'capitolo'); await page.wait_for_timeout(1500)
        await page.locator('#view-cerca .item').first.click(); await page.wait_for_timeout(400)
        await shot('cerca', None, 760)
        await go('conversazioni'); await page.locator('#view-conversazioni .item').nth(4).click(); await page.wait_for_timeout(500)
        await shot('conversazioni', None, 760)
        await go('cronologia'); await page.select_option('#view-cronologia select', 'Saggio sulla città e le macchine'); await page.wait_for_timeout(400)
        await shot('cronologia', None, 900)
        await shot('progetti', 'progetti', 560)
        await page.locator('#view-progetti .pcard', has_text='Corso di etica').click(); await page.wait_for_timeout(700)
        await shot('progetto-ricrea', None, 980)
        await go('skill'); await page.locator('#view-skill tr', has_text='revisione-stilistica').locator('button').first.click(); await page.wait_for_timeout(700)
        await shot('skill', None, 900)
        await shot('artifact', 'artifact', 560)
        await go('memoria'); await page.locator('#view-memoria .item', has_text='profile.md').click(); await page.wait_for_timeout(400)
        await shot('memoria', None, 640)
        await go('officina'); await page.select_option('#view-officina select', 'skill:revisione-stilistica'); await page.wait_for_timeout(800)
        ed = page.locator('#view-officina textarea.code')
        txt = await ed.input_value()
        await ed.fill(txt.replace('Mantieni il periodo lungo quando regge.', 'Mantieni il periodo lungo quando regge; spezzalo solo se il soggetto si perde.') + '\n## Profili\n\nop-ed, saggistica, narrativa.\n')
        await page.wait_for_timeout(600)
        await page.locator('#view-officina .card button', has_text='Confronta').click(); await page.wait_for_timeout(600)
        await page.evaluate("document.querySelector('#view-officina textarea.code').style.minHeight='300px'")
        await shot('officina', None, 1500)
        await go('banco')
        await page.locator('#view-banco select').nth(1).select_option('skill:revisione-stilistica'); await page.wait_for_timeout(800)
        await shot('banco', None, 1300)
        await go('libreria'); await page.locator('#view-libreria .item').first.click(); await page.wait_for_timeout(400)
        await shot('libreria', None, 640)
        await shot('ponte', 'ponte', 760)
        await shot('uscita', 'uscita', 1300)
        await shot('esclusioni', 'esclusioni', 640)
        await shot('impostazioni', 'impostazioni', 1000)
        await go('guida'); await page.wait_for_timeout(500)
        save(await page.screenshot(clip={'x': SIDE, 'y': 0, 'width': W - SIDE, 'height': 640}), 'guida', 1076)
        await b.close()
    srv.shutdown()
    # le dimensioni servono alla guida per riservare lo spazio delle figure prima che si carichino
    import json
    with open(os.path.join(OUT, 'dimensioni.txt'), 'w') as f:
        f.write('\n'.join('%s %d %d' % (k, v[0], v[1]) for k, v in sorted(SIZES.items())) + '\n')
    if errors: print('Errori nella pagina:', errors); sys.exit(1)

asyncio.run(main())
