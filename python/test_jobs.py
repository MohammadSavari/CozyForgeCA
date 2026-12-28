"""Checks of the laser files. Run: python python/test_jobs.py (needs Inkscape)."""
import json, os, re, sys, tempfile, unittest
from pathlib import Path
import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import laser, run

LINE = '<rect x="5" y="5" width="90" height="50" fill="none" stroke="#ff0000" stroke-width="0.0254"/>'


def drawing(body, size='width="100mm" height="60mm" viewBox="0 0 100 60"'):
    return f'<svg xmlns="http://www.w3.org/2000/svg" {size}>{body}</svg>'


def make(svg):
    with tempfile.TemporaryDirectory() as folder:
        laser.make(svg, folder, '#8fd3ff', '#14110d', False)
        read = lambda f: Path(folder, f).read_bytes()
        with Image.open(os.path.join(folder, 'preview.png')) as im:
            return read('design.svg').decode(), read('design.pdf'), np.asarray(im.convert('L')).astype(int)


class Files(unittest.TestCase):
    def test_file_and_picture(self):
        svg, pdf, im = make(drawing(LINE + '<text x="10" y="50" font-family="Lato" font-size="8" fill="#0000ff">Zoë &amp; Max</text>'
                                    '<path d="M60 50H90" fill="none" stroke="#00ff00" stroke-width="1"/>'
                                    '<circle cx="30" cy="25" r="10" fill="#00ff00"/><circle cx="33" cy="25" r="5" fill="#ffffff"/>'))
        self.assertNotIn('<text', svg)
        self.assertEqual(len(re.findall('#ff0000', svg)), 1)
        self.assertNotIn(b'/Type /Font', pdf)
        px = im.shape[1] / 100
        at = lambda x, y: im[int(y * px), int(x * px)]
        self.assertGreater(at(22, 25), 180)       # engraved: lit
        self.assertLess(at(33, 25), 120)          # white on top of it: stays clear
        self.assertGreater(at(75, 50), 180)       # a line became a shape
        self.assertLess(at(50, 25), 60)

    def test_refused(self):
        for body in ('<image href="x"/>', '<text font-family="Arial">a</text>', '<text font-family="Pacifico">漢</text>', '<g onclick="x"/>'):
            with self.assertRaises(laser.Problem, msg=body):
                laser.check_input(drawing(body))
        for size in ('width="100" height="60" viewBox="0 0 100 60"', 'width="100mm" height="60mm" viewBox="0 0 200 120"', 'width="900mm" height="60mm" viewBox="0 0 900 60"'):
            with self.assertRaises(laser.Problem, msg=size):
                laser.size_mm(laser.check_input(drawing('', size)))
        for shape in ('<path d="M0 0H9V9Z"/>', '<path fill="#ff0000" d="M0 0H9V9Z"/>', '<path fill="none" stroke="#ff0000" stroke-width="1" d="M0 0H9"/>'):
            with self.assertRaises(RuntimeError, msg=shape):
                laser.check_output(drawing(shape), 0)

    def test_links(self):
        for url in ('http://maps.app.goo.gl/x', 'https://example.com/', 'https://google.com.example.com/', 'https://maps.app.goo.gl:81/x', 'file:///etc/passwd'):
            self.assertIn('problem', run.maplink({'url': url}), url)

    def test_stars(self):
        lamp = {'name': 'Emma', 'font': 'Pacifico', 'width': '180', 'seed': '3', 'nameWidth': 0.5, 'nameHeight': 0.3, 'stars': 4, 'mid': 8, 'small': 12, 'dots': 14,
                'sky': '', 'moon': True, 'tab': True, 'tabw': '70', 'tabh': '16', 'mirror': False}
        kinds = lambda made: [sum(s[0] == k for s in made['stars']) for k in range(4)]
        first = run.lamp(lamp)
        self.assertEqual(kinds(first), [4, 8, 12, 14])
        again = run.lamp({**lamp, 'sky': json.dumps(first['stars'])})             # placed by hand: nothing moves
        self.assertEqual((again['stars'], again['touching']), (first['stars'], False))
        more = run.lamp({**lamp, 'sky': json.dumps(first['stars']), 'mid': 10, 'dots': 1})
        self.assertEqual(kinds(more), [4, 10, 12, 1])
        self.assertTrue(all(s in more['stars'] for s in first['stars'] if s[0] < 3))
        one = {**lamp, 'stars': 1, 'mid': 0, 'small': 0, 'dots': 0}
        self.assertTrue(run.lamp({**one, 'sky': '[[0, 86, 62, 4, 0]]'})['touching'])   # on the name
        self.assertFalse(run.lamp({**one, 'sky': '[[0, 75, 25, 4, 0]]'})['touching'])
        for bad in ('[[0, 3, 3, 4, 0]]', '[[0, 75, 95, 4, 0]]', '[[7, 75, 25, 4, 0]]', '[[0, "1", 25, 4, 0]]', '{"a": 1}'):
            self.assertIn('problem', run.lamp({**one, 'sky': bad}), bad)

    def test_fonts_exist(self):
        for name, file in laser.font_files().items():
            self.assertTrue(os.path.isfile(file), name)


if __name__ == '__main__':
    unittest.main()
