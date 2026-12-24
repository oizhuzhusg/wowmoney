"""Exercise the Linux preview launcher without touching real markets or port 3000."""
import os
from pathlib import Path
import shutil
import signal
import subprocess
import tempfile
import time
import unittest


@unittest.skipUnless(shutil.which('flock'), 'requires Linux flock')
class PreviewTest(unittest.TestCase):
    def test_restart_and_exclusive_lock(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root/'deploy').mkdir()
            script = Path(__file__).parent/'deploy/preview.sh'
            shutil.copy(script, root/'deploy')
            (root/'server.py').write_text("""
import os, time
from pathlib import Path
assert 'BLIZZARD_CLIENT_SECRET' not in os.environ
if not Path('first').exists():
    Path('first').touch()
    raise SystemExit(1)
Path('recovered').touch()
time.sleep(30)
""")
            args = ['bash', 'deploy/preview.sh', 'site']
            env = dict(os.environ, BLIZZARD_CLIENT_SECRET='dummy')
            worker = subprocess.Popen(args, cwd=root, start_new_session=True, env=env)
            try:
                deadline = time.monotonic() + 8
                while not (root/'recovered').exists() and time.monotonic() < deadline:
                    time.sleep(.1)
                self.assertTrue((root/'recovered').exists())
                subprocess.run(args, cwd=root, check=True, timeout=2, env=env)
                self.assertEqual(int((root/'cache/site.pid').read_text()), worker.pid)
            finally:
                if worker.poll() is None:
                    os.killpg(worker.pid, signal.SIGTERM)
                worker.wait(timeout=3)
