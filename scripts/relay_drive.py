"""Copia al sitio el último pronóstico que la tarea programada dejó en la carpeta pública de Google Drive."""
# Se ejecuta cada 15 minutos desde .github/workflows/relay.yml
import json, re, sys, urllib.request

FOLDER = "1MwJjmFw4buJMQqXQ--noE-7xZXDBsoMX"
UA = {"User-Agent": "altura-del-rio-relay"}

def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=30) as r:
        return r.read().decode("utf-8")

html = get(f"https://drive.google.com/embeddedfolderview?id={FOLDER}#list")
files = re.findall(r'id="entry-([\w-]+)".*?class="flip-entry-title">([^<]+)<', html, re.S)
files = [(name.strip(), fid) for fid, name in files if re.fullmatch(r"pronostico-\d{8}T\d{6}\.json", name.strip())]
if not files:
    sys.exit("No encontré archivos de pronóstico en la carpeta de Drive")
name, fid = max(files)
data = json.loads(get(f"https://drive.google.com/uc?export=download&id={fid}"))
if not data.get("checkedAt") or "json" not in data:
    sys.exit(f"{name}: no tiene el formato esperado")
if data.get("json"):
    j = json.loads(data["json"])
    assert j.get("desde") and j.get("hasta") and isinstance(j.get("zonas"), list)
new = json.dumps(data, ensure_ascii=False)
try:
    old = open("forecast.json", encoding="utf-8").read()
except FileNotFoundError:
    old = ""
try:
    old_ck = json.loads(old).get("checkedAt", "") if old.strip() else ""
except ValueError:
    old_ck = ""
if old_ck and data.get("checkedAt", "") <= old_ck:
    print(f"Sin cambios: lo publicado ({old_ck}) es igual o más nuevo que {name}")
elif old.strip() != new:
    open("forecast.json", "w", encoding="utf-8").write(new)
    print(f"Actualizado desde {name}")
else:
    print(f"Sin cambios ({name})")
