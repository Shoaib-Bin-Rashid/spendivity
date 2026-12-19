"""Read-only Android capture. Use synthetic data and hide notifications first."""
import argparse
from datetime import datetime
from pathlib import Path
import re
import subprocess


PACKAGES = {'preview': 'com.shoaib.spendly.preview',
            'development': 'com.shoaib.spendly.development', 'go': 'host.exp.exponent'}

def capture(serial=None, variant='preview'):
    package = PACKAGES[variant]
    device = ['-s', serial] if serial else []

    def adb(*args):
        return subprocess.check_output(['adb', *device, *args], timeout=15)

    def check_focus():
        windows = adb('shell', 'dumpsys', 'window', 'windows').decode(errors='replace')
        focus = [line for line in windows.splitlines() if 'mCurrentFocus=' in line]
        if len(focus) != 1 or not re.search(r'\b' + re.escape(package) + '/', focus[0]):
            raise SystemExit('Open Spendly in the selected app on the unlocked test phone.')

    check_focus()
    if variant == 'go':
        # Expo Go hosts unrelated projects. Never write the accessibility tree to disk.
        raw = adb('exec-out', 'uiautomator', 'dump', '/dev/tty')
        start, end = raw.find(b'<hierarchy'), raw.find(b'</hierarchy>')
        if start < 0 or end <= start:
            raise SystemExit('Could not verify Expo Go screen.')
        labels = set()
        for node in re.findall(r'<node\s[^>]*>', raw[start:end].decode(errors='replace')):
            if ' package="' + package + '"' in node:
                labels.update(re.findall(r' (?:content-desc|text)="([^"]*)"', node))
        if not {'Wallets', 'History', 'Insights', 'More', 'Clear all'} <= labels:
            raise SystemExit('Open the Spendly calculator in Expo Go.')
        check_focus()
    data = adb('exec-out', 'screencap', '-p')
    check_focus()
    if not data.startswith(b'\x89PNG\r\n\x1a\n') or not data.endswith(b'IEND\xaeB`\x82'):
        raise SystemExit('Incomplete PNG')
    folder = Path('dist/phone')
    folder.mkdir(parents=True, exist_ok=True)
    path = folder / (variant + datetime.now().strftime('-%Y%m%d-%H%M%S-%f.png'))
    path.write_bytes(data)
    print(path)

if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--serial')
    parser.add_argument('--app', choices=PACKAGES, default='preview')
    options = parser.parse_args()
    capture(options.serial, options.app)
