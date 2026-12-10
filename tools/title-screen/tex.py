from PIL import Image
import sys
out = sys.argv[1]
def hexc(h, a=255):
    h = h.lstrip('#'); return (int(h[0:2],16), int(h[2:4],16), int(h[4:6],16), a)
W, H, B = 40, 20, 4  # taille, biseau
def inside(x, y):
    # coins biseautés en haut à droite et en bas à gauche
    if x + (H - 1 - y) < B: return False          # bas gauche
    if (W - 1 - x) + y < B: return False          # haut droite
    return True
def edge(x, y):
    if not inside(x, y): return False
    for dx, dy in ((1,0),(-1,0),(0,1),(0,-1)):
        nx, ny = x+dx, y+dy
        if nx < 0 or ny < 0 or nx >= W or ny >= H or not inside(nx, ny): return True
    return False
def plate(fill_top, fill_bot, line, name, top_hi=None, bot_lo=None, accent=None):
    im = Image.new('RGBA', (W, H), (0,0,0,0))
    for y in range(H):
        t = y / (H - 1)
        f = tuple(round(fill_top[i] + (fill_bot[i]-fill_top[i])*t) for i in range(4))
        for x in range(W):
            if not inside(x, y): continue
            c = f
            if top_hi and y == 1: c = top_hi
            if bot_lo and y == H - 2: c = bot_lo
            if edge(x, y): c = line
            im.putpixel((x, y), c)
    if accent:  # petit repère orange en bas à droite (style étiquette)
        for x in range(W-9, W-3): im.putpixel((x, H-3), accent)
    im.save(f'{out}/{name}.png')
plate(hexc('#141A27',215), hexc('#0E121B',215), hexc('#2C3A52'), 'btn')
plate(hexc('#1E2738',235), hexc('#151B28',235), hexc('#FF6B1A'), 'btn_hover', accent=hexc('#FF6B1A'))
plate(hexc('#11151E',150), hexc('#0E121B',150), hexc('#1E2738'), 'btn_inactive')
plate(hexc('#FF8A3D'), hexc('#E2560C'), hexc('#B8470A'), 'btn_primary', top_hi=hexc('#FFB27A'), bot_lo=hexc('#C24A08'))
plate(hexc('#FFA060'), hexc('#FF6B1A'), hexc('#FFD2B0'), 'btn_primary_hover', top_hi=hexc('#FFE1C9'), bot_lo=hexc('#E2560C'))
# coins OSD cyan (12x12)
S = 12
cy = hexc('#22D3EE', 220)
base = Image.new('RGBA', (S, S), (0,0,0,0))
for i in range(S):
    base.putpixel((i, 0), cy); base.putpixel((0, i), cy)
base.save(f'{out}/osd_tl.png')
base.transpose(Image.FLIP_LEFT_RIGHT).save(f'{out}/osd_tr.png')
base.transpose(Image.FLIP_TOP_BOTTOM).save(f'{out}/osd_bl.png')
base.transpose(Image.ROTATE_180).save(f'{out}/osd_br.png')
# fine ligne de séparation cyan (1 px) pour le panneau
line = Image.new('RGBA', (1, 64), (0,0,0,0))
for y in range(64): line.putpixel((0, y), hexc('#22D3EE', round(170 * (1 - abs(y-31.5)/32))))
line.save(f'{out}/osd_line.png')
print('ok')
