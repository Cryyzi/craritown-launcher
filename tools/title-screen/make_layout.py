"""Génère le layout FancyMenu de l'écran titre CrariTown."""
import sys, time
SERVER = "craritown.hosterfy.eu:25565"
A = "[source:local]/config/fancymenu/assets/craritown/"
COL_X, COL_W = 24, 150

def common(eid, etype, anchor, x, y, w, h, **extra):
    p = {
        "element_type": etype, "instance_identifier": eid, "anchor_point": anchor,
        "x": x, "y": y, "width": w, "height": h, "stay_on_screen": "false",
        "appearance_delay": "no_delay", "fade_in_v2": "no_fading", "fade_out": "no_fading",
    }
    p.update(extra)
    return p

def image(eid, src, anchor, x, y, w, h, **extra):
    return ("element", common(eid, "image", anchor, x, y, w, h, source=A + src, **extra))

def btn_style(primary=False):
    if primary:
        return {"backgroundnormal": A + "btn_primary.png", "backgroundhovered": A + "btn_primary_hover.png",
                "label_base_color": "#1A0D05", "label_hover_color": "#0B0E13", "label_shadow": "false"}
    return {"backgroundnormal": A + "btn.png", "backgroundhovered": A + "btn_hover.png",
            "background_texture_inactive": A + "btn_inactive.png",
            "label_base_color": "#E8ECF2", "label_hover_color": "#FFB27A", "label_shadow": "true"}

def nine(**extra):
    d = {"nine_slice_custom_background": "true", "nine_slice_border_x": "6", "nine_slice_border_y": "6"}
    d.update(extra); return d

def vanilla(eid, x, y, w, h, label=None, hidden=False):
    p = common(eid, "vanilla_button", "mid-left", x, y, w, h, is_hidden=str(hidden).lower())
    if not hidden:
        p.update(btn_style()); p.update(nine())
        if label: p["label"] = label
    return ("vanilla_button", p)

def hidden(eid):
    return ("vanilla_button", common(eid, "vanilla_button", "vanilla", 0, 0, 0, 0, is_hidden="true"))

def text(eid, src, anchor, x, y, w, h):
    return ("element", common(eid, "text_v2", anchor, x, y, w, h, source=src, source_mode="direct",
                              interactable="false", auto_line_wrapping="false", remove_html_breaks="true",
                              grabber_color_normal="#00000000", grabber_color_hover="#00000000"))

ph = lambda name, **v: '{"placeholder":"%s","values":{%s}}' % (name, ",".join('"%s":"%s"' % kv for kv in v.items()))

els = []
# Calques animés au-dessus du fond : drones (parallaxe), voile sombre côté menu
els.append(image("craritown_drones", "bg_drones.png", "top-left", 0, 0, "%guiwidth%", "%guiheight%",
                 enable_parallax="true", parallax_intensity_x="0.035", parallax_intensity_y="0.025", invert_parallax="true"))
els.append(image("craritown_shade", "bg_shade.png", "top-left", 0, 0, "%guiwidth%", "%guiheight%"))
# Habillage OSD (lunettes FPV)
els.append(image("craritown_osd_tl", "osd_tl.png", "top-left", 8, 8, 12, 12))
els.append(image("craritown_osd_tr", "osd_tr.png", "top-right", -20, 8, 12, 12))
els.append(image("craritown_osd_bl", "osd_bl.png", "bottom-left", 8, -32, 12, 12))
els.append(image("craritown_osd_br", "osd_br.png", "bottom-right", -20, -32, 12, 12))
els.append(image("craritown_osd_telemetry", "osd_telemetry.png", "top-right", -26 - 98, 11, 98, 4))
# Logo
els.append(image("craritown_logo", "logo.png", "top-left", COL_X - 2, 20, 160, 38))
# Bouton principal : rejoindre le serveur
primary = common("craritown_join_button", "custom_button", "mid-left", COL_X, -34, COL_W, 24,
                 label="REJOINDRE CRARITOWN", navigatable="true",
                 description="Connexion directe à %s" % SERVER.split(":")[0])
primary.update(btn_style(True)); primary.update(nine())
primary["[executable_action_instance:craritown_join_action][action_type:joinserver]"] = SERVER
els.append(("element", primary))
# Boutons vanilla repositionnés et habillés
y = -4
els.append(vanilla("mc_titlescreen_singleplayer_button", COL_X, y, COL_W, 18)); y += 21
els.append(vanilla("mc_titlescreen_multiplayer_button", COL_X, y, COL_W, 18)); y += 21
mods = common("craritown_mods_button", "custom_button", "mid-left", COL_X, y, COL_W, 18, label="Mods", navigatable="true")
mods.update(btn_style()); mods.update(nine())
mods["[executable_action_instance:craritown_mods_action][action_type:mimicbutton]"] = "title_screen:titlescreen_mods_button"
els.append(("element", mods)); y += 21
half = (COL_W - 3) // 2
els.append(vanilla("mc_titlescreen_options_button", COL_X, y, half, 18))
els.append(vanilla("mc_titlescreen_quit_button", COL_X + COL_W - half, y, half, 18))
# Éléments vanilla masqués
for e in ("titlescreen_mods_button", "mc_titlescreen_realms_button", "mc_titlescreen_language_button", "mc_titlescreen_accessibility_button",
          "mc_titlescreen_playdemo_button", "minecraft_logo_widget", "minecraft_splash_widget",
          "minecraft_realms_notification_icons_widget", "minecraft_branding_widget",
          "478370"):  # 478370 = bouton Amis (têtes), identifiant positionnel FancyMenu
    els.append(hidden(e))
# Statut du serveur en direct (deux variantes selon que le serveur répond ou non)
HOST = SERVER.split(":")[0]
req = lambda mode: {"[loading_requirement:fancymenu_loading_requirement_is_server_online][requirement_mode:%s][req_id:craritown_req_%s]" % (mode, mode): SERVER}
els.append(text("craritown_server_host", "§7" + HOST, "bottom-left", COL_X, -56, 300, 22))
on = text("craritown_server_online", "§b■ §fEN LIGNE §8· §f%s §7joueurs §8· §f%s §7ms" % (ph("serverplayercount", ip=SERVER), ph("serverping", ip=SERVER)), "bottom-left", COL_X, -44, 300, 22)
on[1].update(req("if")); els.append(on)
off = text("craritown_server_offline", "§c■ §fSERVEUR HORS LIGNE", "bottom-left", COL_X, -44, 300, 22)
off[1].update(req("if_not")); els.append(off)

meta = {
    "identifier": "title_screen", "render_custom_elements_behind_vanilla": "true",
    "last_edited_time": str(int(time.time() * 1000)), "is_enabled": "true", "widget_identifier_revision": "2",
    "randommode": "false", "randomgroup": "1", "randomonlyfirsttime": "false", "layout_index": "0",
}
bg = {"background_type": "image", "instance_identifier": "craritown_background", "image_path": A + "bg_base.jpg",
      "slide": "false", "repeat_texture": "false", "parallax": "true", "parallax_intensity_x": "0.012",
      "parallax_intensity_y": "0.012", "invert_parallax": "false", "show_background": "true"}

def block(t, props):
    return t + " {\n" + "".join("  %s = %s\n" % (k, v) for k, v in props.items()) + "}\n"

out = "type = fancymenu_layout\n\n" + block("layout-meta", meta) + "\n"
out += block("customization", {"action": "backgroundoptions", "keepaspectratio": "false"}) + "\n"
out += block("menu_background", bg) + "\n"
for t, p in els:
    out += block(t, p) + "\n"
open(sys.argv[1], "w", encoding="utf-8").write(out)
print("layout écrit :", sys.argv[1], len(els), "éléments")
