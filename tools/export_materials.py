# -*- coding: utf-8 -*-
"""모든 머티리얼의 베이스 albedo 텍스처(로우폴리 색상 LUT 포함)를 추출하고
   머티리얼 이름 → {텍스처 파일, 베이스색, 이미시브색} 매핑을 materials.json으로 저장.
   GLB에는 이미 UV가 들어 있으므로, 런타임(level.js)에서 이 매핑으로 텍스처만 입히면
   원본 로우폴리 색이 복원된다."""
import io
import json
import os
import sys

sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8")
import UnityPy

GAME = r"C:\Users\blueh\Downloads\Compressed\UnnamedMissilePlaytest2\Flying thing_Data"
REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ASSETS = os.path.join(REPO, "public", "assets")
TEXDIR = os.path.join(ASSETS, "textures")
os.makedirs(TEXDIR, exist_ok=True)

env = UnityPy.load(GAME)
try:
    from UnityPy.helpers.TypeTreeGenerator import TypeTreeGenerator
    gen = TypeTreeGenerator("6000.0.62f1")
    for fn in os.listdir(os.path.join(GAME, "Managed")):
        if fn.endswith(".dll"):
            try:
                with open(os.path.join(GAME, "Managed", fn), "rb") as f:
                    gen.load_dll(f.read())
            except Exception:
                pass
    env.typetree_generator = gen
except Exception as e:
    print("gen fail", e)

def fname(o):
    return os.path.basename(str(getattr(o.assets_file, "name", ""))).lower()

# Texture2D (파일, path_id) → object 인덱스  (파일 간 path_id 충돌 방지)
tex_by_key = {}
for o in env.objects:
    if o.type.name == "Texture2D":
        tex_by_key[(fname(o), o.path_id)] = o

def resolve_tex(matobj, pptr):
    """머티리얼의 텍스처 PPtr을 파일 ID까지 고려해 정확히 해석."""
    pid = pptr.get("m_PathID", 0)
    fid = pptr.get("m_FileID", 0)
    if not pid:
        return None
    if fid == 0:
        return tex_by_key.get((fname(matobj), pid))
    try:
        ext = matobj.assets_file.externals[fid - 1]
        base = os.path.basename(str(ext.path)).lower()
        # 외부 파일명과 매칭
        for (fn, tpid), obj in tex_by_key.items():
            if tpid == pid and (fn == base or base in fn or fn in base):
                return obj
    except Exception:
        pass
    return None

def safe(name):
    return "".join(ch if ch.isalnum() or ch in "-_ ()" else "_" for ch in str(name))

def col(props, key):
    for e in props.get("m_Colors", []):
        k, v = e if isinstance(e, (list, tuple)) else (e.get("first"), e.get("second"))
        if k == key:
            return [round(v["r"], 4), round(v["g"], 4), round(v["b"], 4)]
    return None

mapping = {}
saved_tex = set()

for o in env.objects:
    if o.type.name != "Material":
        continue
    try:
        d = o.read_typetree()
    except Exception:
        continue
    name = d.get("m_Name")
    if not name:
        continue
    props = d.get("m_SavedProperties", {})
    base = col(props, "_BaseColor") or col(props, "_Color") or [1, 1, 1]
    emis = col(props, "_EmissionColor") or [0, 0, 0]

    tex_file = None
    tex_w = None
    # _BaseMap 우선, 없으면 _MainTex
    envs = {}
    for e in props.get("m_TexEnvs", []):
        k, v = e if isinstance(e, (list, tuple)) else (e.get("first"), e.get("second"))
        envs[k] = v
    for k in ("_BaseMap", "_MainTex"):
        v = envs.get(k)
        if not isinstance(v, dict):
            continue
        tex = v.get("m_Texture", {})
        if not tex.get("m_PathID"):
            continue
        texo = resolve_tex(o, tex)
        if texo is None:
            continue
        try:
            t = texo.read()
            # m_Name이 유니티 자동명이라 충돌 → path_id로 유일화
            fn = f"mat_{safe(t.m_Name)}__{texo.path_id}.png"
            if fn not in saved_tex:
                t.image.save(os.path.join(TEXDIR, fn))
                saved_tex.add(fn)
            tex_file = fn
            tex_w = t.m_Width
            break
        except Exception:
            pass

    # 이름 충돌 시 마지막 것으로 덮어씀 (동일 이름 머티리얼은 색도 동일한 경우가 대부분)
    entry = {"map": tex_file, "base": base, "emis": emis}
    if tex_w is not None and tex_w <= 64:
        entry["nearest"] = True  # 색상 LUT 계열 → point 샘플링
    mapping[name] = entry

with open(os.path.join(ASSETS, "materials.json"), "w", encoding="utf-8") as f:
    json.dump(mapping, f, ensure_ascii=False, indent=0)

textured = [k for k, v in mapping.items() if v["map"]]
print(f"머티리얼 {len(mapping)}개, 텍스처 보유 {len(textured)}개, PNG {len(saved_tex)}개 저장")
print("로켓 default:", mapping.get("m_53b5d64a-45ea-a93b-5338-6e6c8713ae1b"))
