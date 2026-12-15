#!/usr/bin/env python3
"""Package an already-built Liara app, never the working directory or a database."""
import base64
import csv
import hashlib
import json
from pathlib import Path
import re
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'releases'


def require(ok, reason):
    if not ok:
        raise SystemExit(reason)


def read_json(name):
    return json.loads((ROOT / name).read_text(encoding='utf-8'))


def offline_panel_page(template):
    # A standalone local file, never served from the deployed Express dist/ folder.
    page = template.read_text(encoding='utf-8')
    library = ROOT / 'node_modules' / 'scrypt-js'
    sources = {
        '../node_modules/scrypt-js/scrypt.js': library / 'scrypt.js',
        'panel-pin.js': ROOT / 'scripts' / 'panel-pin.js',
    }
    hashes = []
    for src, path in sources.items():
        require(path.is_file() and path.resolve().is_relative_to(ROOT), 'Missing setup input: run npm ci')
        script = path.read_text(encoding='utf-8')
        if path.parent == library:
            script = '/*\n' + (library / 'LICENSE.txt').read_text(encoding='utf-8') + '*/\n' + script
        tag = f'<script src="{src}"></script>'
        require(page.count(tag) == 1 and '</script' not in script.lower(), 'Check offline setup scripts')
        page = page.replace(tag, f'<script>{script}</script>')
        digest = base64.b64encode(hashlib.sha256(script.encode('utf-8')).digest()).decode('ascii')
        hashes.append(f"'sha256-{digest}'")
    page = page.replace("script-src 'self'", 'script-src ' + ' '.join(hashes))
    require("script-src 'sha256-" in page and ' src=' not in page, 'Setup tool must work offline')
    return page.encode('utf-8')


def inputs():
    version = read_json('package.json')['version']
    package = read_json('package-prod.json')
    lock = read_json('package-prod-lock.json')
    require(re.fullmatch(r'\d+\.\d+\.\d+', version), 'Invalid version')
    require(version == package['version'] == lock['version'], 'Version mismatch')
    require(package['dependencies'] == lock['packages']['']['dependencies'] == read_json('package.json')['dependencies'],
            'Production dependencies differ from lock or source')
    require(package['scripts'] == {'start': 'node server.js'} and 'devDependencies' not in package, 'Unexpected runtime')
    for name, entry in lock['packages'].items():
        if name:
            require(entry['resolved'].startswith('https://registry.npmjs.org/') and entry['integrity'], 'Unknown registry')

    seed = read_json('backend/defaults.json')
    private = ['users','orders','requests','garage','payments','gatewayIntents','messages','technicians','reviews']
    require(not any(seed.get(k) for k in private), 'Nonempty customer or staff records in defaults')
    with (OUT / 'emdad-liara-12-prices-toman.csv').open(encoding='utf-8-sig', newline='') as source:
        prices = [(x['id'], x['brand'], int(x['capacity']), int(x['price_toman'])) for x in csv.DictReader(source)]
    actual = [(b['id'], b['brand'], b['capacity'], b['price']) for b in seed['batteries']]
    require(len(prices) == 12 and prices == actual and sum(row[3] for row in actual) == 101500000,
            'Approved prices do not match')
    require(not any(b.get('oldPrice') or b.get('discount') for b in seed['batteries']), 'Discount present')
    require(seed['settings'].get('missionSms') is False, 'Mission templates must be approved before opt-in')
    names = ['server.js', 'liara.json', 'liara_nginx.conf', 'backend/defaults.json', 'backend/quick.html',
             'shared/dispatch.mjs', 'shared/mission.mjs']
    names.extend('backend/' + name + '.js' for name in [
        'actions', 'alerts', 'common', 'deposits', 'gateway', 'hash-password', 'legacy', 'offline-credit',
        'missions', 'providers', 'quick', 'records', 'reviews', 'sessions', 'setup', 'storage', 'visibility'
    ])
    dist = ROOT / 'dist'
    public = ['index.html','sw.js','registerSW.js','manifest.webmanifest','48183196.txt']
    require(all((dist / name).is_file() for name in public), 'Missing application shell: run npm run build')
    index = (dist / 'index.html').read_text(encoding='utf-8')
    require('/assets/index-' in index and '/src/' not in index, 'Not a compiled build')
    require('StaffPages-' not in index and '/assets/map-' not in index, 'Do not preload staff or map chunks')
    for chunk in ['StaffPages', 'RealChabaharMap', 'map']:
        require(len(list((dist/'assets').glob(chunk+'-*.js'))) == 1, 'Missing or stale dynamic chunk: ' + chunk)
    manifest = read_json('dist/manifest.webmanifest')
    require(manifest['start_url'] == '/app/' and manifest['display'] == 'standalone', 'Check customer launch path')
    for icon in manifest['icons']:
        png = (dist / icon['src'].lstrip('/')).read_bytes()
        size = 'x'.join(str(int.from_bytes(png[i:i+4], 'big')) for i in [16,20])
        require(png[:4] == b'\x89PNG' and icon['sizes'] == size, 'Check manifest icon dimensions')
    for name in re.findall(r'(?:href|src)="/([^"?]+)',index):
        require((dist / name).is_file(), 'Missing build asset ' + name)
    images = {str(p.relative_to(dist)) for p in (dist/'assets/images').glob('bat-*.webp')}
    require(images == {b['image'].lstrip('/') for b in seed['batteries']}, 'Check battery images')
    for device in ['desktop', 'mobile']:
        sign = Path(f'assets/images/hero-sign-{device}.webp')
        require((dist / sign).is_file() and (dist / sign).read_bytes() == (ROOT / 'public' / sign).read_bytes(),
                'Missing or stale home page sign: ' + device)
    require((dist / 'assets/images/hero-main-sign.webp').read_bytes() ==
            (dist / 'assets/images/hero-sign-desktop.webp').read_bytes(), 'Legacy sign must show the current number')
    for p in dist.rglob('*'):
        require(not p.is_symlink(), 'Symlink in output')
        if not p.is_file():
            continue
        name = p.relative_to(dist).as_posix()
        require(name in public or re.fullmatch(r'assets/(?:images/[\w-]+\.(?:webp|png)|Vazirmatn_wght_-[\w-]+\.woff2|(?:index|map|vendor|StaffPages|RealChabaharMap)-[\w-]+\.(?:js|css))', name),
                'Unexpected file in dist: ' + name)
        if name.endswith('.js'):
            code = p.read_text(encoding='utf-8')
            for marker in ['/api/db','/api/sms','api.kavenegar.com','ZIBAL_MERCHANT','KAVENEGAR_API_KEY',
                           'ADMIN_PASSWORD_HASH','OWNER_PASSWORD_HASH','EMDAD_SETUP','adminPassword','chb#']:
                require(marker not in code, 'Legacy API or server setting in the browser build: ' + marker)
        names.append('dist/' + name)
    files = {name: ROOT / name for name in names}
    files['panel-pin.html'] = ROOT / 'scripts' / 'panel-pin.html'
    files['package.json'] = ROOT / 'package-prod.json'
    files['package-lock.json'] = ROOT / 'package-prod-lock.json'
    return version, files


def main():
    version, files = inputs()
    dest = OUT / f'emdad-liara-v{version}.zip'
    tmp = dest.with_suffix('.zip.tmp')
    try:
        with ZipFile(tmp, 'w', compression=ZIP_DEFLATED, compresslevel=9) as z:
            for name, path in sorted(files.items()):
                require(path.is_file() and not path.is_symlink() and path.resolve().is_relative_to(ROOT), 'Invalid input ' + name)
                info = ZipInfo(name, date_time=(1980, 1, 1, 0, 0, 0))
                info.create_system = 3
                info.external_attr = 0o100644 << 16
                payload = offline_panel_page(path) if name == 'panel-pin.html' else path.read_bytes()
                require(not re.search(rb'(?:s1|[pd]1\.(?:admin|owner))\.[\w-]{43}\.[\w-]{86}', payload),
                        'Credential digest found in ' + name)
                require(not re.search(rb'e[12]\.[\w-]{180,}', payload), 'Private setup code found in ' + name)
                z.writestr(info, payload, compress_type=ZIP_DEFLATED, compresslevel=9)
        with ZipFile(tmp) as z:
            require(z.testzip() is None and z.namelist() == sorted(files), 'ZIP validation failed')
            # The same blank form is also downloadable without unpacking or editing the ZIP.
            (OUT / f'panel-pin-v{version}.html').write_bytes(z.read('panel-pin.html'))
        tmp.replace(dest)
    finally:
        tmp.unlink(missing_ok=True)
    digest = hashlib.sha256(dest.read_bytes()).hexdigest()
    dest.with_suffix('.zip.sha256').write_text(f'{digest}  {dest.name}\n',encoding='ascii')
    print(f'{dest.name}: {len(files)} files; {dest.stat().st_size} bytes; SHA-256 {digest}')


if __name__ == '__main__':
    main()
