import os, json
from PIL import Image
import numpy as np
P='/tmp/claude-0/-home-claude/a661f567-00c2-524c-974e-945408fdff86/scratchpad/'
SRC=P+'ph/all/'; OUT=P+'work/zhanna/assets/'
os.makedirs(OUT+'c2',exist_ok=True)
BG={
 'door':'1_1-02','door_wide':'1_1-01',
 'yana':'1_1-06','yana_door':'8-06','yana_drawer':'8-02','journal':'6_1-03',
 'corr_2f':'7-01','stairs':'1_1-13','hub':'2-01',
 'guard_door':'3-06','guard_room':'3-08','cam_street':'4-11','guard_alarm':'4-09',
 'cheng':'3-11','medpoint':'3-12','gym':'3-15','wc':'3-17','wc_hold':'4-17',
 'yard':'7-06','bike_jump':'5-08','bike_land':'6_1-16','arch':'7-07',
 'magnolia_front':'7-11','magnolia':'7-13','magnolia_helmet':'5-12','magnolia_game':'5-14',
 'magnolia_cook':'5-16','magnolia_night':'7-16','backroom_door':'7-17','backroom':'9-07',
 'forest':'3-20','forest_rain':'3-21','fight':'2-14','forest_sit':'9-01',
 'mall_front':'1_1-16','mall_foodcourt':'1_1-18','mall_list':'4-04','mall_sad':'1_1-19',
}
BG.update({'door_gap': '1_1-03', 'yana_b': '1_1-07', 'yana_c': '1_1-08', 'corr_b': '7-02', 'corr_c': '1_1-11', 'corr_d': '1_1-12', 'stairs_b': '1_1-14', 'stairs_c': '7-03', 'hub_b': '2-02', 'hub_c': '2-03', 'hub_d': '2-04', 'hub_e': '2-05', 'guard_pc': '3-09', 'guard_solar': '3-10', 'med_b': '3-13', 'med_c': '3-14', 'gym_b': '3-16', 'wc_b': '3-19', 'wc_c': '3-18', 'yard_b': '7-08', 'yard_c': '7-09', 'yard_d': '7-10', 'forest_b': '3-22', 'forest_c': '3-23', 'forest_oak': '3-24', 'mag_b': '7-12', 'mag_c': '7-14', 'mall_window': '1_1-20', 'cheng_b': '3-25', 'keypad_close': '3-07', 'kp_lyosha': '4-08', 'mug_chars': '4-12', 'cheng_chars': '4-13', 'med_liza': '4-14', 'gym_chars': '4-15', 'wc_chars': '4-16', 'mon_chars': '4-10', 'run_corr': '5-04', 'gate_chain': '5-07', 'gate_chars': '5-06', 'bike_arrive': '5-09', 'helmet_lyosha': '6_1-17', 'pov_street': '5-02', 'helmet_close': '5-10', 'shelf_move': '9-05', 'lyosha_scared': '9-08', 'radio_close': '2-12', 'die_smile': '9-02', 'die_hand': '9-03', 'die_face': '9-04', 'city_street': '4-19', 'columns_house': '4-20', 'fog_road': '4-21', 'city_roof': '4-18', 'mall_far': '4-22', 'mall_kitchen': '4-02', 'mall_mik': '4-06', 'mall_note': '4-07', 'mall_zina': '4-05'})
ITEMS={'it_whistle': '6_1-02', 'it_cables': '6_1-05', 'it_bandage': '6_1-07', 'it_meds': '6_1-08', 'it_radio': '6_1-09', 'it_c4': '6_1-11', 'it_can': '6_1-14', 'it_flash': '6_1-10', 'it_polaroid': '6_1-13', 'it_cutters': '6_1-06'}
for k,s in ITEMS.items():
    Image.open(SRC+s+'.jpg').convert('RGB').resize((640,360)).save(OUT+f'c2/{k}.jpg',quality=82,optimize=True)
BG.update(ITEMS)
for k,s in [(k,s) for k,s in BG.items() if k not in ITEMS]:
    Image.open(SRC+s+'.jpg').convert('RGB').save(OUT+f'c2/{k}.jpg',quality=84,optimize=True,progressive=True)
json.dump(sorted(BG),open(P+'work/ch2img.json','w'))

def key(im):
    a=np.asarray(im.convert('RGB')).astype(np.float32)
    r,g,b=a[...,0],a[...,1],a[...,2]
    d=g-np.maximum(r,b)
    alpha=np.clip((120-d)/60,0,1)
    # despill
    g2=np.minimum(g,np.maximum(r,b)+8)
    a[...,1]=np.where(alpha<1,g2,g)
    from PIL import ImageFilter
    al=Image.fromarray((alpha*255).astype(np.uint8)).filter(ImageFilter.MinFilter(3))
    out=Image.fromarray(a.astype(np.uint8)).convert('RGBA'); out.putalpha(al); return out
def sprite(src,dst,H=960,maxw=950):
    im=key(Image.open(SRC+src+'.jpg'))
    bb=im.getchannel('A').point(lambda v:255 if v>20 else 0).getbbox()
    im=im.crop(bb); w,h=im.size
    s=min(H/h,maxw/w); im=im.resize((max(1,int(w*s)),max(1,int(h*s))),Image.LANCZOS)
    can=Image.new('RGBA',(1100,1060),(0,0,0,0))
    can.paste(im,((1100-im.width)//2,1060-im.height),im)
    can.save(OUT+'characters/'+dst+'.png',optimize=True)
SP={'artem_norm':('2-10',960),'artem_scared':('2-06',960),'artem_tools':('2-07',960),'artem_helmet':('2-09',960),
 'artem_bike':('2-08',760),'mikhalych_norm':('2-17',1000),'mikhalych_mug':('2-21',1000),
 'zina_norm':('2-18',900),'zina_ladle':('2-19',900),'rita_norm':('2-20',930),
 'alexey_back':('3-02',985),'zombie_doctor':('3-01',960),'zombie_suit':('3-03',960),'zombie_girl':('3-04',940),'zombie_guard':('3-05',960)}
for d,(s,h) in SP.items(): sprite(s,d,h)
print('ok',len(BG),len(SP))
