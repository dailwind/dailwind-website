"""Line Trimmer: real files in a real browser.
Usage: python3 publishing/tests/test_line_trimmer.py http://127.0.0.1:8765/
Checks the cutting rule (blank lines, tidy edges, short-file protection), that line endings, BOM and the
final newline survive, that non-TXT files are skipped, and that a 1,000-file folder comes back as a ZIP
with the same folder structure."""
import io, os, sys, tempfile, zipfile
from pathlib import Path
from playwright.sync_api import sync_playwright

BASE = (sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8765/').rstrip('/') + '/line-trimmer/'
fails = []
def check(cond, msg):
    if not cond: fails.append(msg); print('FAIL', msg)

def wait_text(pg, sel, test, timeout=60):
    # Polls from Python: the page's Content-Security-Policy blocks Playwright's string-based waits.
    import time
    end = time.time() + timeout
    while time.time() < end:
        t = pg.text_content(sel) or ''
        if test(t): return t
        pg.wait_for_timeout(200)
    raise AssertionError('timed out waiting for ' + sel)

def set_cut(pg, top, bottom):
    pg.fill('#lt-top-n', str(top)); pg.dispatch_event('#lt-top-n', 'input')
    pg.fill('#lt-bottom-n', str(bottom)); pg.dispatch_event('#lt-bottom-n', 'input')

def run_rule(pg, text, top, bottom, skip=True, tidy=True, protect=True, eol='\n', bom=False):
    return pg.evaluate('''([text,top,bottom,skip,tidy,protect,eol,bom])=>{const T=DailwindLineTrimmer;
      const doc={text,eol,endsNl:/(\\r\\n|\\n|\\r)$/.test(text),bom};
      const o={top,bottom,skipBlank:skip,tidy,protect};return T.output(doc,T.plan(doc,o));}''',
      [text, top, bottom, skip, tidy, protect, eol, bom])

with tempfile.TemporaryDirectory() as tmp, sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = b.new_page(accept_downloads=True); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(BASE, wait_until='networkidle')

    news = 'Source: BBC\nPublished: today\n\nURL: x\n\nTitle\n\nBody one.\nBody two.\n\n(c) BBC\nShare\n'
    check(run_rule(pg, news, 3, 2) == 'Title\n\nBody one.\nBody two.\n', 'top 3 / bottom 2 with blank lines not counted')
    check(run_rule(pg, news, 3, 2, skip=False, tidy=False) == 'URL: x\n\nTitle\n\nBody one.\nBody two.\n\n', 'blank lines counted, no tidy')
    check(run_rule(pg, news, 0, 0) == news, 'zero cuts leave the file byte-identical')
    crlf = 'h1\r\nh2\r\nkeep A\r\nkeep B\r\nfoot\r\n'
    check(run_rule(pg, crlf, 2, 1, eol='\r\n') == 'keep A\r\nkeep B\r\n', 'Windows line endings kept')
    check(run_rule(pg, 'h\nbody\nf', 1, 1) == 'body', 'no final newline stays without one')
    check(run_rule(pg, 'h\nbody\n', 1, 0, bom=True) == '﻿body\n', 'BOM kept')
    check(run_rule(pg, 'a\nb\n', 3, 0) == 'a\nb\n', 'short file protected')
    check(run_rule(pg, 'a\nb\n', 3, 0, protect=False) == '', 'short file emptied when protection is off')

    # Mixed pick: TXT files are used, other types are skipped.
    d = Path(tmp, 'mix'); d.mkdir()
    (d/'a.txt').write_text('head\nkeep\n'); (d/'b.docx').write_bytes(b'PK'); (d/'c.TXT').write_text('head\nkeep 2\n')
    pg.set_input_files('#lt-files', [str(d/'a.txt'), str(d/'b.docx'), str(d/'c.TXT')])
    wait_text(pg, '#lt-summary', lambda t: '2 TXT' in t)
    check('1 non-TXT' in pg.text_content('#lt-status'), 'non-TXT file reported as skipped')
    pg.click('#lt-clear')

    # A folder of 1,000 news files in two sub-folders.
    root = Path(tmp, 'corpus')
    for i in range(1000):
        sub = root / ('bbc' if i % 2 else 'dawn'); sub.mkdir(parents=True, exist_ok=True)
        (sub / f'article-{i:04}.txt').write_text(f'Source: news {i}\nDate: 2026\nBy: desk\n\nStory {i} line one.\nStory {i} line two.\n\nCopyright\n')
    try:
        pg.set_input_files('#lt-folder', str(root)); folder = True
    except Exception:
        pg.set_input_files('#lt-files', [str(x) for x in sorted(root.rglob('*.txt'))]); folder = False
    wait_text(pg, '#lt-summary', lambda t: t.startswith('1,000 TXT'))
    set_cut(pg, 3, 1)
    pg.wait_for_timeout(600)
    m = pg.text_content('#lt-metrics').replace(',', '')
    # 3 text lines + the blank after them at the top, the footer + the blank before it at the bottom: 6 per file.
    check('1000files changed' in m and '6000lines removed' in m, 'metrics: 6,000 lines removed across 1,000 files (' + m + ')')
    with pg.expect_download(timeout=60000) as dl: pg.click('#lt-zip')
    data = Path(dl.value.path()).read_bytes()
    z = zipfile.ZipFile(io.BytesIO(data)); names = z.namelist()
    check(len(names) == 1000, f'ZIP holds 1,000 files (got {len(names)})')
    pick = [n for n in names if n.endswith('article-0007.txt')]
    check(bool(pick) and z.read(pick[0]).decode() == 'Story 7 line one.\nStory 7 line two.\n', 'trimmed text inside the ZIP')
    if folder: check(any(n.startswith('corpus/bbc/') for n in names) and any(n.startswith('corpus/dawn/') for n in names), 'folder structure kept in the ZIP')
    check(not errs, 'no page errors: ' + '; '.join(errs))
    b.close()

print('line trimmer ' + ('ok' if not fails else 'FAILED: ' + str(len(fails))))
sys.exit(1 if fails else 0)
