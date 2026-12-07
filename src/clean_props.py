from PIL import Image
import numpy as np, cv2, json, os
A='/home/claude/build/dist/assets/'; os.makedirs('clean',exist_ok=True)
meta=json.load(open('meta.json'))
PROP={'01m':'m2','02m':'m1','03m':'m5','04m':'m3','05m':'m4','01f':'f2','02f':'f5','03f':'f3','04f':'f1','05f':'f4'}
OUT={'01m':[(56,250,104,340)],'01f':[(205,250,256,356)],'02f':[(206,228,236,352)],'03f':[(208,250,244,344)],'04f':[(186,186,234,308)],
 '02m':[(36,170,66,320)],'04m':[(36,172,100,348)],'05m':[(26,182,92,300)],'05f':[(206,126,284,204),(218,216,274,290)]}
R={
 '01m':{'rect':[(70,248,160,336)],'line':[(200,192,140,272,24)]},
 '02m':{'rect':[(40,172,214,312)],'line':[]},
 '03m':{'rect':[(114,214,196,282)],'line':[(112,186,124,236,14),(188,186,180,236,14)]},
 '04m':{'rect':[(40,176,98,344)],'line':[]},
 '05m':{'rect':[(30,186,90,296)],'line':[]},
 '01f':{'rect':[(150,256,252,352)],'line':[]},
 '02f':{'rect':[(160,230,230,348)],'line':[(134,208,186,282,18)]},
 '03f':{'rect':[(142,256,240,340)],'line':[(114,190,166,278,18)]},
 '04f':{'rect':[(170,190,230,304)],'line':[(94,200,84,292,24),(170,200,176,292,24)]},
 '05f':{'rect':[(210,130,280,200),(220,220,270,286)],'line':[]},
}
def lab(x): return cv2.cvtColor(x.astype(np.uint8).reshape(-1,1,3),cv2.COLOR_RGB2LAB).reshape(-1,3).astype(float)
def anchors(pid,k=6):
    p=np.array(Image.open(f'props/prop-{pid}.png')); px=p[p[:,:,3]>200][:,:3].astype(np.float32)
    _,_,cen=cv2.kmeans(px,k,None,(cv2.TERM_CRITERIA_EPS+cv2.TERM_CRITERIA_MAX_ITER,30,1),3,cv2.KMEANS_PP_CENTERS)
    return lab(cen)
def skin(rgb):
    r,g,b=[rgb[...,i].astype(int) for i in range(3)]
    return (r>215)&(r-g>=22)&(r-g<=62)&(g-b>=20)&(g>150)
for k,cfg in R.items():
    im=Image.open(A+'fig'+k+'.webp').convert('RGBA'); a=np.array(im); h,w=a.shape[:2]; off=int(150-meta[k]['cx'])
    reg=np.zeros((h,w),np.uint8)
    for x0,y0,x1,y1 in cfg['rect']: cv2.rectangle(reg,(x0-off,y0),(x1-off,y1),1,-1)
    for x0,y0,x1,y1,t in cfg['line']: cv2.line(reg,(x0-off,y0),(x1-off,y1),1,t)
    an=anchors(PROP[k]); L=lab(a[:,:,:3]).reshape(h,w,3)
    dmin=np.min(np.linalg.norm(L[:,:,None,:]-an[None,None,:,:],axis=3),axis=2)
    alpha=a[:,:,3]>20
    rm=(reg==1)&alpha&~skin(a[:,:,:3])&(dmin<(32 if k=='01f' else 26))
    # 去小雜點、補邊
    n,lab_,st,_=cv2.connectedComponentsWithStats(rm.astype(np.uint8))
    rm2=np.zeros_like(rm)
    for i in range(1,n):
        if st[i][4]>25: rm2[lab_==i]=True
    rm=cv2.dilate(rm2.astype(np.uint8),np.ones((5,5),np.uint8)).astype(bool)&alpha&(reg==1)&~skin(a[:,:,:3])
    outm=np.zeros((h,w),bool)
    for x0,y0,x1,y1 in OUT.get(k,[]): outm[y0:y1+1, max(0,x0-off):max(0,x1-off+1)]=True
    rm=rm|(outm&alpha&~skin(a[:,:,:3]))
    if k=='01f':
        yy=np.arange(h)[:,None].repeat(w,1); rm=rm|((reg==1)&alpha&(yy>=276))
    if k in ('01f','02f'):
        rr,gg,bb=[a[...,i].astype(int) for i in range(3)]
        tight=skin(a[:,:,:3])&(rr-gg>=34)
        rm=rm|((reg==1)&alpha&~tight)
    keep=alpha&~rm
    interior=np.zeros_like(rm)
    for y in range(h):
        xs=np.where(rm[y])[0]
        if not len(xs): continue
        kx=np.where(keep[y])[0]
        for x in xs:
            l=kx[kx<x]; r=kx[kx>x]
            mx=int(round(2*meta[k]['cx']-x))
            if 0<=mx<w and alpha[y,mx]: interior[y,x]=True
    for x0,y0,x1,y1 in OUT.get(k,[]): interior[y0:y1+1, max(0,x0-off):max(0,x1-off+1)]=False
    solid=keep&(a[:,:,3]>240)
    base=a[:,:,:3].astype(np.float32); wgt=solid.astype(np.float32)
    num=cv2.GaussianBlur(base*wgt[...,None],(0,0),6); den=cv2.GaussianBlur(wgt,(0,0),6)[...,None]+1e-4
    fill=num/den
    base=np.where(solid[...,None],base,fill).astype(np.uint8)
    rgb=cv2.inpaint(base,(rm|(alpha&~solid)).astype(np.uint8)*255,9,cv2.INPAINT_TELEA)
    # 優先用左右對稱位置的像素補（衣服、裙褶較自然），沒有才用 inpaint
    ys,xs=np.where(rm)
    for y,x in zip(ys,xs):
        mx=int(round(2*meta[k]['cx']-x))
        if 0<=mx<w and solid[y,mx]: rgb[y,x]=a[y,mx,:3]
    rgb=np.where(rm[...,None],cv2.GaussianBlur(rgb,(3,3),0),rgb)
    out=a.copy(); out[:,:,:3]=np.where(rm[...,None],rgb,a[:,:,:3]); out[:,:,3]=np.where(rm&~interior,0,a[:,:,3])
    al2=(out[:,:,3]>20).astype(np.uint8); n,lb,st,_=cv2.connectedComponentsWithStats(al2)
    if n>2:
        big=np.argmax(st[1:,4])+1
        for i in range(1,n):
            if i!=big and st[i][4]<400: out[:,:,3][lb==i]=0
    Image.fromarray(out).save(f'clean/fig{k}.png')
print('ok')
