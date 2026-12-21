import shutil
import sqlite3
import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import server


class DeploymentTest(unittest.TestCase):
    def test_first_run(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory)/'test.sqlite'
            self.assertIsNone(server.house(path)['checked'])
            with sqlite3.connect(path) as db:
                db.execute('CREATE TABLE checks(checked,kind)')
            self.assertEqual(server.house(path)['prices'], {})

    def test_private_bind(self):
        import runpy
        with patch('sys.argv',['server.py','--local']), patch('http.server.ThreadingHTTPServer') as http:
            runpy.run_module('server', run_name='__main__')
            self.assertEqual(http.call_args.args[0], ('127.0.0.1',3000))

    @unittest.skipUnless(shutil.which('systemd-analyze'), 'systemd tools unavailable')
    def test_schedule(self):
        unit=(server.ROOT/'deploy/wowmoney-collect.timer').read_text()
        expr=next(line.split('=',1)[1] for line in unit.splitlines() if line.startswith('OnCalendar='))
        subprocess.run(['systemd-analyze','calendar',expr],check=True,capture_output=True)
        self.assertEqual(expr, '*-*-* *:02,17,32,47:00')
