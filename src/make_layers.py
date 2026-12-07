from PIL import Image
import numpy as np, json, cv2, os, sys
A='/home/claude/build/dist/assets/'; os.makedirs('layers',exist_ok=True)
W,H=300,420
meta={}
ids=[f'0{i}{g}' for g in 'mf' for i in range(1,6)]
def comps(alpha, keepfn):
    m=(alpha>20).astype(np.uint8); n,lab,st,_=cv2.connectedComponentsWithStats(m)
    keep=np.zeros_like(m)
    if n<=1: return keep
    big=max(st[i][4] for i in range(1,n))
    for i in range(1,n):
        if keepfn(st[i],big): keep[lab==i]=1
    return keep
for k in ids:
    im=Image.open('/home/claude/comp/clean/fig'+k+'.png').convert('RGBA'); a=np.array(im); al=a[:,:,3]>40; h,w=al.shape
    cs=[(np.where(al[y])[0].min()+np.where(al[y])[0].max())/2 for y in range(int(.1*h),int(.3*h)) if al[y].any()]; cx=float(np.median(cs))
    def runw(y):
        row=al[y]; x=int(cx)
        if not row[x]: return 999
        l=x; r=x
        while l>0 and row[l-1]: l-=1
        while r<w-1 and row[r+1]: r+=1
        return r-l
    neck=min(range(int(.36*h),int(.5*h)),key=runw)
    waist=int(.70*h); low=int(.80*h); ankle=int(.895*h)
    # pants column from rows 0.80-0.86, components near centre and big
    sub=np.zeros_like(a[:,:,3]); sub[int(.80*h):int(.86*h)]=a[int(.80*h):int(.86*h),:,3]
    Ls=[];Rs=[]
    for y in range(int(.80*h),int(.86*h)):
        row=al[y].astype(np.int8); d=np.diff(np.concatenate([[0],row,[0]])); st_=np.where(d==1)[0]; en=np.where(d==-1)[0]
        runs=[(x0,x1) for x0,x1 in zip(st_,en) if x1-x0>10 and x1>cx-70 and x0<cx+70]
        if runs: Ls.append(min(r[0] for r in runs)); Rs.append(max(r[1] for r in runs))
    colL,colR=int(np.median(Ls)),int(np.median(Rs))
    if k=='04m': colL=58
    meta[k]={'cx':cx,'neck':neck,'colL':colL,'colR':colR}
    off=int(W/2-cx)
    def out(name,band):
        L=Image.new('RGBA',(W,H),(0,0,0,0)); L.alpha_composite(Image.fromarray(band),(off,0)); L.save(f'layers/{name}-{k}.webp',quality=88,method=6)
    # head
    b=np.zeros_like(a); b[:neck+4]=a[:neck+4]
    b[:,:,3]*=comps(b[:,:,3],lambda s,big: s[4]>big*0.12).astype(np.uint8); out('head',b)
    # torso: neck..waist full; waist..low only outside pants column (arms, hands, bag)
    b=np.zeros_like(a); b[neck-2:waist+6]=a[neck-2:waist+6]
    ext=a[waist+6:low].copy(); ext[:,colL-1:colR+2,3]=0; b[waist+6:low]=ext
    b[:,:,3]*=comps(b[:,:,3],lambda s,big: s[4]>big*0.02).astype(np.uint8); out('torso',b)
    # legs: waist..ankle, only within column
    b=np.zeros_like(a); b[waist-4:ankle+4]=a[waist-4:ankle+4]; b[:, :max(0,colL-3),3]=0; b[:, colR+4:,3]=0
    b[:,:,3]*=comps(b[:,:,3],lambda s,big: s[4]>big*0.15 and s[2]>14).astype(np.uint8); out('legs',b)
    # feet
    b=np.zeros_like(a); b[ankle-3:]=a[ankle-3:]; b[:, :max(0,colL-12),3]=0; b[:, colR+12:,3]=0
    b[:,:,3]*=comps(b[:,:,3],lambda s,big: s[0]<cx+45 and s[0]+s[2]>cx-45 and s[4]>big*0.2 and s[2]>14).astype(np.uint8); out('feet',b)
json.dump(meta,open('meta.json','w'))

# 道具圖層：放在 300x420 畫布的固定位置
from PIL import Image as _I
PL={ # id:(cx,cy,height,rotate,back)
 'm1':(112,252,104,0,True),'f1':(118,250,92,0,True),
 'm2':(204,292,58,0,False),'f3':(206,292,56,0,False),'f2':(212,300,64,0,False),'f5':(206,286,66,0,False),
 'm3':(84,318,172,32,False),'m4':(226,168,118,0,True),'f4':(222,170,110,0,True),'m5':(150,250,50,0,False)}
for pid,(px,py,ph,rot,back) in PL.items():
    p=_I.open(f'props/prop-{pid}.png').convert('RGBA'); p=p.crop(p.getbbox())
    if rot: p=p.rotate(rot,expand=True,resample=_I.BICUBIC); p=p.crop(p.getbbox())
    sc=ph/p.height; p=p.resize((max(1,int(p.width*sc)),ph),_I.LANCZOS)
    L=_I.new('RGBA',(W,H),(0,0,0,0)); L.alpha_composite(p,(int(px-p.width/2),int(py-ph/2)))
    L.save(f'layers/prop-{pid}.webp',quality=88,method=6)
json.dump({k:v[4] for k,v in PL.items()},open('propback.json','w'))
def comp(head,torso,legs,feet,prop=None):
    C=_I.new('RGBA',(W,H),(0,0,0,0))
    back=json.load(open('propback.json'))
    if prop and back[prop]: C.alpha_composite(_I.open(f'layers/prop-{prop}.webp'))
    for n,k in (('feet',feet),('legs',legs),('torso',torso)): C.alpha_composite(_I.open(f'layers/{n}-{k}.webp'))
    if prop and not back[prop]: C.alpha_composite(_I.open(f'layers/prop-{prop}.webp'))
    C.alpha_composite(_I.open(f'layers/head-{head}.webp'))
    return C
combos=[('01m','01m','01m','01m','m1'),('02m','03m','02m','04m','m2'),('03m','02m','05m','01m','m3'),('04m','05m','01m','02m','m4'),('05m','04m','03m','05m','m5'),
 ('01f','04f','02f','03f','f1'),('02f','05f','04f','01f','f2'),('03f','01f','05f','02f','f3'),('04f','03f','01f','04f','f4'),('05f','02f','03f','05f','f5')]
S=_I.new('RGB',(W*len(combos),H),(200,225,240))
for i,c in enumerate(combos):
    im=comp(*c); S.paste(im,(i*W,0),im)
S.save('comp4.jpg')
