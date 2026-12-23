"""Smoke test against a temporary cgroup fixture."""
import json
from pathlib import Path
import subprocess
import tempfile
import time
from urllib.request import urlopen

with tempfile.TemporaryDirectory() as tmp:
    root = Path(tmp) / 'container'
    proc = subprocess.Popen(['./waywatch', '--port', '28131', '--interval', '1',
                             '--history', '2', '--cgroup', str(root)])
    try:
        def check(state):
            time.sleep(1.1)
            assert proc.poll() is None
            with urlopen('http://127.0.0.1:28131/api', timeout=2) as response:
                rows = json.load(response)['samples']
            assert len(rows) <= 3
            assert rows[-1]['state'] == state, rows
            return rows[-1]

        check('offline')
        root.mkdir()
        (root / 'memory.current').write_text('bad')
        assert check('unknown')['mem'] is None
        (root / 'cgroup.events').write_text('populated 1\nfrozen 1\n')
        (root / 'memory.current').write_text('1024\n')
        (root / 'io.stat').write_text('7:0 rbytes=3 wbytes=8\n7:1 rbytes=4 wbytes=0')
        s = check('frozen')
        assert s['mem'] == 1024 and s['read'] == 7 and s['cpu'] is None
        (root / 'cgroup.events').write_text('populated 1\nfrozen 0\n')
        check('running')
        root.rename(root.with_name('old'))
        check('offline')
        print('OK')
    finally:
        proc.terminate()
        proc.wait()
