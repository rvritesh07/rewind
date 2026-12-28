# Bihar Board scans: covers the source site's address and advert with white (boxes.json: {file: {page: [[kind, box, ""]]}}, in points),
# takes out pages scanned twice (drops.json) and the file's own title/author. python clean.py <in dir> <out dir> <names...>
import json, os, sys
import pymupdf as fitz
HERE = os.path.dirname(os.path.abspath(__file__))
def clean(src, pages, drop=()):
    d = fitz.open(src)
    for i, rs in pages.items():
        sh = d[int(i)].new_shape()
        for _, b, _ in rs: sh.draw_rect(fitz.Rect(*b))
        sh.finish(color=None, fill=(1, 1, 1)); sh.commit()
    if drop: d.delete_pages([p - 1 for p in drop])
    for p in d:
        for l in p.get_links(): p.delete_link(l)
    d.set_metadata({}); d.del_xml_metadata()
    return d.tobytes(garbage=3, deflate=True)
if __name__ == '__main__':
    B, D = (json.load(open(f'{HERE}/{f}.json')) for f in ('boxes', 'drops'))
    for n in sys.argv[3:]:
        with open(f'{sys.argv[2]}/{n}.pdf', 'wb') as f: f.write(clean(f'{sys.argv[1]}/{n}.pdf', B[n], D.get(n, ())))
