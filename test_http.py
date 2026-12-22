import http.client
import unittest
from http.server import HTTPServer
from threading import Thread
from unittest.mock import patch

from server import Handler


class HttpTest(unittest.TestCase):
    def test_response_survives_broken_log_pipe(self):
        with HTTPServer(('127.0.0.1', 0), Handler) as server:
            with patch('sys.stderr') as log, patch('server.page', return_value='首頁'):
                log.write.side_effect = BrokenPipeError()
                worker = Thread(target=server.handle_request, daemon=True)
                worker.start()
                client = http.client.HTTPConnection(*server.server_address, timeout=5)
                try:
                    client.request('GET', '/')
                    response = client.getresponse()
                    self.assertEqual(response.status, 200)
                    self.assertEqual(response.read().decode(), '首頁')
                finally:
                    client.close()
                    worker.join(5)
