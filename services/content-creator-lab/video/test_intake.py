import unittest
from pathlib import Path
from intake import youtube,captions
class Intake(unittest.TestCase):
    def test_batch(self):
        import tempfile
        from batch import batch
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            clip = root / "clip.mp4"
            clip.touch()
            out = root / "evidence"
            result = batch([root / "missing", clip], out, None, 10,
                           lambda *_: [dict(at=0, kind="ocr", text="test")])
            self.assertEqual(result[1]["status"], "ready")
            self.assertFalse((out / "track-01.json").exists())
            self.assertTrue((out / "track-02.json").is_file())
            with self.assertRaises(FileExistsError):
                batch([clip], out, None, 10)

    def test_captions(self):
        def run(args,timeout):
            self.assertIn('--skip-download',args)
            self.assertIn('--no-playlist',args)
            self.assertEqual(args[-1],'https://www.youtube.com/watch?v=Jzps8q2es7c')
            Path(args[-2].replace('%(ext)s','en.vtt')).write_text('WEBVTT')
        self.assertEqual(captions('https://youtu.be/Jzps8q2es7c?si=test','en',run),'WEBVTT')
    def test_foreign_origin(self):
        for raw in ['https://youtube.com.fake.tld/watch?v=Jzps8q2es7c','https://youtu.be/abc','file:///tmp/a']:
            with self.assertRaises(ValueError):
                youtube(raw)
if __name__=='__main__':
    unittest.main()
