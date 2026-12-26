"""Run with python tests/test_photo_evidence.py (Pillow required)."""
import importlib.util
import io
import tempfile
import unittest
from pathlib import Path
from PIL import Image


def module(file):
    root = Path(__file__).resolve().parents[1]
    spec = importlib.util.spec_from_file_location('photo_module', root / file)
    obj = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(obj)
    return obj


photo = module('verify-domophoto.py')
archive = module('archive-photo-evidence.py')


class PhotoEvidence(unittest.TestCase):
    def test_domophoto_archive_keeps_collection_name(self):
        from unittest.mock import patch
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            vault = archive.Vault(root / 'vault')
            entry = {
                'source': 'https://domophoto.ru/photo/70454/',
                'building': 'https://domophoto.ru/building/1/',
                'url': 'https://domophoto.ru/photo/00/70/45/70454.jpg',
                'sha256': vault.put(b'original'),
                'localSha256': archive.sha(b'copy'),
                'photoPageSha256': vault.put('Дата: 18 ноября 2016 г. Лицензия: CC-BY-SA 4.0'.encode()),
                'buildingPageSha256': vault.put(b'building'),
                'license': 'CC BY-SA 4.0',
            }
            with patch.object(archive, 'verify_domo', return_value=b'copy'):
                saved = archive.save_domo(vault, 'domophoto', '70454', entry, root)
                self.assertEqual(saved['group'], 'domophoto')
                self.assertEqual(saved['dateLabel'], '18 ноября 2016')

    def test_domophoto_capture_year(self):
        page = 'Дата: <b>18 ноября 2016 г.</b> Опубликовано 02.01.2017'
        photo.check_capture_year(page, '2016')
        photo.check_capture_year('Дата: <b>Июнь 2019 г.</b>', '2019')
        for invalid in [page, 'Опубликовано 02.01.2017', 'Дата: <b>2016–2017 г.</b>']:
            with self.assertRaisesRegex(ValueError, 'capture year'):
                photo.check_capture_year(invalid, '2017')

    def test_selective_author_metadata(self):
        image = Image.new('RGB', (32, 24))
        image.getexif()[315] = 'Test photographer'
        image.getexif()[33432] = 'Copyright test'
        image.getexif()[34853] = {1: 'N'}
        image.info['xmp'] = b'''<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"
            xmlns:dc="http://purl.org/dc/elements/1.1/"><rdf:Description>
            <dc:creator><rdf:Seq><rdf:li>Test photographer</rdf:li></rdf:Seq></dc:creator>
            <dc:rights><rdf:Alt><rdf:li xml:lang="x-default">Copyright test</rdf:li></rdf:Alt></dc:rights>
            <dc:description>private location</dc:description></rdf:Description></rdf:RDF>'''
        meta = photo.credit_metadata(image)
        self.assertNotIn(b'private location', meta['xmp'])
        out = io.BytesIO()
        image.save(out, format='JPEG', **meta)
        with Image.open(io.BytesIO(out.getvalue())) as result:
            self.assertEqual(photo.credit_metadata(result), meta)
            self.assertEqual(result.getexif()[315], 'Test photographer')
            self.assertEqual(result.getexif()[33432], 'Copyright test')
            self.assertNotIn(34853, result.getexif())

    def test_gps_removal_without_reencoding(self):
        out = io.BytesIO()
        tags = Image.Exif()
        tags[315], tags[34853] = 'Author', {1: 'N'}
        Image.new('RGB', (7, 11), color='orange').save(out, format='JPEG', exif=tags)
        before = out.getvalue()
        with Image.open(io.BytesIO(before)) as im:
            self.assertIn(34853, im.getexif())
            after = photo.strip_gps(before, im)
            self.assertEqual(before.split(b'\xff\xda', 1)[1], after.split(b'\xff\xda', 1)[1])
        with Image.open(io.BytesIO(after)) as result:
            self.assertNotIn(34853, result.getexif())
            self.assertEqual(result.getexif()[315], 'Author')

    def test_article_date_is_not_photo_date(self):
        with tempfile.TemporaryDirectory() as directory:
            vault = archive.Vault(Path(directory))
            key = vault.put(b'<meta property="article:published_time" content="2025-01-03">'
                            b'{"datePublished": "2025-01-02"}')
            url = 'https://www.mos.ru/news/item/123/'
            result = archive.source_dates(vault, {'source': url}, {url: key})
            self.assertNotIn('dateLabel', result)
            self.assertEqual(result['articlePublished'], '2025-01-03')
            self.assertEqual(result['articlePublishedJsonLd'], '2025-01-02')

    def test_vault_rejects_modified_file_and_public_path(self):
        with self.assertRaises(ValueError):
            archive.Vault(archive.HERE / 'dist/web/rights')
        with tempfile.TemporaryDirectory() as directory:
            vault = archive.Vault(Path(directory))
            key = vault.put(b'proof')
            self.assertEqual(vault.put(b'proof'), key)
            with self.assertRaises(ValueError):
                vault.put(b'other', key)
            (vault.objects / key[:2] / key).write_bytes(b'changed')
            with self.assertRaises(ValueError):
                vault.put(b'proof')


if __name__ == '__main__':
    unittest.main()
