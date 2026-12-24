"""Turns raw frames into WebP/WebM, small stills, icons, the expression sheet, manifest and zip."""
import json,subprocess,sys,zipfile
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from PIL import Image,ImageDraw,ImageFont
H=Path(__file__).parent;K=H.parent/'setu-mascot-kit'
CL=dict(idle=4,wave=2.4,listening=3,thinking=3.2,talking=2.4,celebrate=1.6,proud=2.4,sorry=3,sleeping=4,point=2.4,hop=.8)
def clip(c):
    fr=str(H/f'.build/frames/{c}/%03d.png');n=len(list((H/f'.build/frames/{c}').glob('*.png')));assert n==round(CL[c]*25),(c,n)
    for d in('webp','webm'):(K/'motion'/d).mkdir(parents=True,exist_ok=True)
    loop='1' if c=='wave' else '0';ff=['ffmpeg','-y','-loglevel','error','-framerate','25','-i',fr]
    subprocess.run(ff+['-vf','scale=400:400:flags=lanczos','-c:v','libwebp_anim','-pix_fmt','bgra','-quality','80','-compression_level','4','-loop',loop,str(K/f'motion/webp/setu-{c}.webp')],check=True)
    subprocess.run(ff+['-c:v','libvpx-vp9','-pix_fmt','yuva420p','-crf','28','-b:v','0','-threads','2','-auto-alt-ref','0',str(K/f'motion/webm/setu-{c}.webm')],check=True)
# python package.py            encodes every clip
# python package.py celebrate  encodes only the named clips
# python package.py zip        encodes none
if 'zip' not in sys.argv:
    with ThreadPoolExecutor(3) as ex:list(ex.map(clip,sys.argv[1:] or CL))
def webp(src,dst,s):dst.parent.mkdir(parents=True,exist_ok=True);Image.open(src).resize((s,s),Image.LANCZOS).save(dst,quality=88,method=6)
E=[p.stem[5:] for p in sorted((K/'expressions/png').glob('*.png'))]
for e in E:webp(K/f'expressions/png/setu-{e}.png',K/f'expressions/webp/setu-{e}.webp',512)
# round app icons: head on the brand's sand
for e in('neutral','happy','listening','thinking','sorry'):
    im=Image.open(K/f'avatars/setu-head-{e}.png').convert('RGBA');S=2048;bg=Image.new('RGBA',(S,S));ImageDraw.Draw(bg).ellipse((0,0,S-1,S-1),fill='#F3D9A4');bg=bg.resize((1024,1024),Image.LANCZOS);m=bg.split()[3];bg.alpha_composite(im);bg.putalpha(m)
    bg.resize((512,512),Image.LANCZOS).save(K/f'avatars/setu-round-{e}.png')
f=lambda s:ImageFont.truetype('C:/Windows/Fonts/segoeuib.ttf',s)
order=['neutral','happy','excited','love','wink','proud','talking','listening','thinking','confused','surprised','determined','sorry','sleepy'];assert set(order)==set(E)
sh=Image.new('RGB',(2500,1660),'#FBF7F2');d=ImageDraw.Draw(sh);d.text((60,40),'Setu expressions',font=f(56),fill='#2A1611')
for i,e in enumerate(order):
    n=5;x,y=i%n*490+25,i//n*510+130;im=Image.open(K/f'expressions/png/setu-{e}.png').resize((470,470),Image.LANCZOS);sh.paste(im,(x,y),im);d.text((x+235,y+478),e,font=f(28),fill='#5A1E14',anchor='mm')
sh.save(K/'setu-expression-sheet.png')
T=['front','three-quarter-left','side','back','three-quarter-right'];sh=Image.new('RGB',(2500,640),'#FBF7F2');d=ImageDraw.Draw(sh)
for i,t in enumerate(T):im=Image.open(K/f'turnaround/setu-{t}.png').resize((500,500),Image.LANCZOS);sh.paste(im,(i*500,40),im);d.text((i*500+250,580),t.replace('-',' '),font=f(28),fill='#5A1E14',anchor='mm')
sh.save(K/'setu-turnaround-sheet.png')
(K/'mascot.json').write_text(json.dumps({'name':'Setu','model':'3d/setu.glb','fps':{'glb':30,'loops':25},'motions':{c:{'seconds':s,'loop':c!='wave','webp':f'motion/webp/setu-{c}.webp','webm':f'motion/webm/setu-{c}.webm'} for c,s in CL.items()},'faces':{e:{'clip':'face_'+e,'png':f'expressions/png/setu-{e}.png','webp':f'expressions/webp/setu-{e}.webp'} for e in order}},indent=2))
z=K.parent/'setu-mascot-kit.zip'
with zipfile.ZipFile(z,'w',zipfile.ZIP_DEFLATED) as o:
    for p in K.rglob('*'):
        if p.is_file():o.write(p,Path('setu-mascot-kit')/p.relative_to(K))
    for p in H.rglob('*'):
        r=p.relative_to(H)
        if p.is_file() and r.parts[0] not in('node_modules','.build') and p.name not in('sheet.py','motion.py','test.mjs'):o.write(p,Path('source')/r)
print('zip',round(z.stat().st_size/1e6,1),'MB');[print(p.name,p.stat().st_size//1024,'KB') for p in sorted((K/'motion').rglob('*.*'))]
