"""Check the gateway's static files without opening a public tunnel or using project data."""
import http.client
import sys
import threading
import unittest
from pathlib import Path
from types import SimpleNamespace

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from bridge import GateServer, Phone


class AppearanceGateway(unittest.TestCase):
    def setUp(self):
        self.server = GateServer(('127.0.0.1', 0), Phone)
        self.server.bridge = SimpleNamespace(active=lambda s: s)
        self.server.session = True
        threading.Thread(target=self.server.serve_forever, daemon=True).start()

    def tearDown(self):
        self.server.shutdown()
        self.server.server_close()

    def get(self, path):
        conn = http.client.HTTPConnection('127.0.0.1', self.server.server_port, timeout=3)
        try:
            conn.request('GET', path)
            r = conn.getresponse()
            return r.status, r.getheader('Content-Type'), r.read()
        finally:
            conn.close()

    def test_mobile_views_and_assets(self):
        for path in ['/', '/boss/']:
            status, _, body = self.get(path)
            self.assertEqual(status, 200)
            self.assertIn(b'<t05-appearance>', body)
            self.assertIn(b'/appearance.js', body)
            self.assertIn(b'/appearance.css', body)
        for ext, mime in [('css', 'text/css'), ('js', 'text/javascript')]:
            name = 'appearance.' + ext
            status, kind, body = self.get('/' + name)
            self.assertEqual(status, 200)
            self.assertTrue(kind.startswith(mime))
            self.assertEqual(body, (ROOT / 'web' / name).read_bytes())

    def test_no_admin_files_and_inactive_session(self):
        for path in ['/studio/desk.js', '/app.js', '/state', '/appearance.js/../app.js']:
            self.assertEqual(self.get(path)[0], 404)
        self.server.session = False
        self.assertEqual(self.get('/appearance.css')[0], 403)
        self.assertEqual(self.get('/appearance.js')[0], 403)
