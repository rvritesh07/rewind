# finds the site's address and its advert anywhere on a page (margins were done by marg.py)
import pymupdf as fitz,subprocess,json,os,re,sys
os.environ['OMP_THREAD_LIMIT']='1'; Z=110/72
AD=re.compile(r'(bseb\W?st|sebstud|ebstudy|bstudy|hartopp|topper|iharp?aper|ukboard|https?|www\.|\.com\b|whats\W?app|93009|send your|old paper|paytm|google pay|\bg\W?pay)',re.I)
def one(n):
    f=f'full/{n}.json'
    if os.path.exists(f): return
    d=fitz.open(f'pdf/{n}.pdf'); out=[]
    for i,p in enumerate(d):
        q=f'/tmp/f_{os.getpid()}.png'; p.get_pixmap(matrix=fitz.Matrix(Z,Z),colorspace=fitz.csGRAY).save(q)
        r=subprocess.run(['tesseract',q,'-','-l','eng','--psm','11','tsv'],capture_output=True,text=True).stdout; ln={}
        for l in r.splitlines()[1:]:
            c=l.split('\t')
            if len(c)<12 or not c[11].strip(): continue
            x,y,w,h=map(int,c[6:10]); ln.setdefault((c[2],c[3],c[4]),[]).append((c[11],x,y,x+w,y+h))
        for ws in ln.values():
            t=' '.join(w[0] for w in ws)
            if AD.search(t): out.append([i,t[:120],[[w[0]]+[round(v/Z,1) for v in w[1:]] for w in ws]])
    json.dump(out,open(f,'w'))
if __name__=='__main__':
    os.makedirs('full',exist_ok=True); from concurrent.futures import ProcessPoolExecutor
    with ProcessPoolExecutor(2) as x: list(x.map(one,json.load(open('keep.json')) if len(sys.argv)<2 else sys.argv[1:]))
    if len(sys.argv)<2: open('fulldone','w').write('x')
