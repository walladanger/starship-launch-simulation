"""Shows whether smoke or flame in a recording jumps or loops: a still cannot.
  python3 tools/framechange.py <picture.jpg> <folder of f*.jpg> [more folders]
Prints how much each frame differs from the last, and draws, per folder, four frames
over two slices through time (one row and one column of the picture, time running
down). Smooth streaks are good; a repeating pattern is a loop, a break is a jump."""
import sys,glob,numpy as np
from PIL import Image
# each arg: dir ; stack: contact of 6 frames, then a space-time slice (rows=time) of a horizontal line, then of a vertical line
out=sys.argv[1]; ims=[]
for d in sys.argv[2:]:
    F=[np.asarray(Image.open(f).convert('RGB')) for f in sorted(glob.glob(d+'/f*.jpg'))]
    A=np.stack(F); n,h,w,_=A.shape
    dif=np.abs(np.diff(A.astype(float).mean(3),axis=0)).mean((1,2)); print(d,n,'frame change',np.round(dif,2).tolist())
    idx=np.linspace(0,n-1,4).astype(int)
    top=np.concatenate([A[i] for i in idx],1)
    k=max(1,240//n)
    kh=np.repeat(A[:,int(h*.62)],k,0); kv=np.repeat(A[:,:,int(w*.25)],k,0)
    W=top.shape[1]
    r=np.concatenate([np.asarray(Image.fromarray(kh).resize((W//2,k*n))),np.asarray(Image.fromarray(kv).resize((W//2,k*n)))],1)
    ims+= [top,r]
Image.fromarray(np.concatenate(ims,0)).save(out,quality=90)
