import os
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from atlas_retention import candidates, rotate, sha

class Rotation(unittest.TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name).resolve()
        live = self.root/'history-voronezh'
        live.mkdir()
        (live/'index.html').write_text('v3')
        self.rows = []
        current = live
        for num in (2,1,0):
            d = self.root/('.atlas-%07d'%num)
            prev = d/'previous'
            prev.mkdir(parents=True)
            (d/'verified').write_text(sha(current/'index.html'))
            (prev/'index.html').write_text('v'+str(num))
            (prev/'voronezh.gz').write_text('fixture')
            os.utime(d,(1,1))
            self.rows.append(d)
            current = prev

    def test_keep_live_and_rollback(self):
        rotate(self.root,False)
        self.assertTrue(all(d.exists() for d in self.rows))
        rotate(self.root,True)
        self.assertTrue(self.rows[0].exists())
        self.assertFalse(any(d.exists() for d in self.rows[1:]))
        self.assertEqual((self.root/'history-voronezh/index.html').read_text(),'v3')

    def test_new_and_disconnected(self):
        os.utime(self.rows[1])
        (self.rows[2]/'verified').write_text('unrelated')
        self.assertEqual(candidates(self.root, 900000),[])

    def test_unique_and_links(self):
        (self.rows[2]/'previous/notes.db').touch()
        rotate(self.root,True)
        self.assertTrue(all(d.exists() for d in self.rows))
        (self.rows[2]/'previous/notes.db').unlink()
        (self.rows[2]/'previous/other.html').symlink_to(self.rows[0]/'verified')
        rotate(self.root,True)
        self.assertTrue(all(d.exists() for d in self.rows))

    def test_ambiguous(self):
        (self.rows[1]/'verified').write_text((self.rows[0]/'verified').read_text())
        self.assertEqual(candidates(self.root,900000),[])
