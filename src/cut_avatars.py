from PIL import Image
import numpy as np, cv2, sys
ids=sys.argv[1:] or ([f'M{i:02d}' for i in range(1,13)]+[f'F{i:02d}' for i in range(1,13)])
for k in ids:
    a=np.array(Image.open(k+'.png').convert('RGB')); h,w=a.shape[:2]
    s=0.5; sm=cv2.resize(a,(int(w*s),int(h*s)),interpolation=cv2.INTER_AREA); ai=sm.astype(int)
    d=np.abs(ai-255).sum(2)
    mask=np.full(sm.shape[:2],cv2.GC_PR_FGD,np.uint8)
    mask[d<10]=cv2.GC_PR_BGD
    near=(d<36).astype(np.uint8); n,lab,st,_=cv2.connectedComponentsWithStats(near,connectivity=4)
    edge=set(np.unique(np.concatenate([lab[0],lab[-1],lab[:,0],lab[:,-1]])))-{0}
    mask[np.isin(lab,list(edge))]=cv2.GC_PR_BGD
    mask[d>110]=cv2.GC_FGD
    mask[:6]=mask[-6:]=cv2.GC_BGD; mask[:,:6]=mask[:,-6:]=cv2.GC_BGD
    bgd=np.zeros((1,65)); fgd=np.zeros((1,65))
    cv2.grabCut(sm,mask,None,bgd,fgd,6,cv2.GC_INIT_WITH_MASK)
    fg=((mask==cv2.GC_FGD)|(mask==cv2.GC_PR_FGD)).astype(np.uint8)
    n3,l3,s3,_=cv2.connectedComponentsWithStats(fg); big=np.argmax(s3[1:,4])+1
    keep=np.zeros_like(fg)
    for i in range(1,n3):
        if i==big or s3[i][4]>400: keep[l3==i]=1
    # 填洞
    inv=(1-keep).astype(np.uint8); n4,l4,s4,_=cv2.connectedComponentsWithStats(inv,connectivity=4)
    e4=set(np.unique(np.concatenate([l4[0],l4[-1],l4[:,0],l4[:,-1]])))
    for i in range(1,n4):
        if i not in e4 and s4[i][4]<800: keep[l4==i]=1
    al=cv2.resize(keep*255,(w,h),interpolation=cv2.INTER_LINEAR)
    al=cv2.GaussianBlur(al,(5,5),0); al=np.clip((al.astype(int)-60)*255//135,0,255).astype(np.uint8)
    Image.fromarray(np.dstack([a,al])).save(f'cut_{k}.png')
    print(k,end=' ',flush=True)
