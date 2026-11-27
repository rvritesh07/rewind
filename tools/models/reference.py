# Reference corners from the DocAligner Python package, to check the browser port gives the same answer.
import json, sys, glob, os
import cv2, numpy as np
from docaligner import DocAligner
out = {}
for cfg in ["lcnet100", "fastvit_t8"]:
    m = DocAligner(model_cfg=cfg)
    for f in sorted(glob.glob("tools/models/test/*.jpg")):
        img = cv2.imread(f)
        pts = m(img, do_center_crop=False)
        out[f"{cfg}:{os.path.basename(f)}"] = np.asarray(pts).tolist()
json.dump(out, open(sys.argv[1], "w"), indent=1)
print(json.dumps(out))
