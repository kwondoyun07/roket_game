# -*- coding: utf-8 -*-
"""Unity 빌드(UnnamedMissilePlaytest2)에서 three.js용 에셋을 추출한다.

산출물 (public/assets/):
  models/meshes.glb   — 모든 메시 조각(서브메시 단위)이 루트에 identity로 나열된 GLB
  audio/*.wav         — 모든 AudioClip
  textures/*.png      — 프로토타입 그리드 등 베이스맵 텍스처
  level.json          — 노드 트리(로켓/발사대/RX-7/구조물), 기둥/체크포인트/스포너/타겟 배치,
                        머티리얼, 오디오 배선, 조명

좌표 변환 (Unity 왼손 Y-up → three.js 오른손 Y-up): X 반전.
  위치 (x,y,z) → (-x,y,z) / 쿼터니언 (x,y,z,w) → (x,-y,-z,w) / 스케일 유지
  버텍스 x 반전 + 삼각형 와인딩 반전, 노멀 x 반전
"""
import json
import os
import struct
import sys

import numpy as np
import UnityPy
from UnityPy.helpers.MeshHelper import MeshHandler

GAME_DATA = r"C:\Users\blueh\Downloads\Compressed\UnnamedMissilePlaytest2\Flying thing_Data"
REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ASSETS = os.path.join(REPO, "public", "assets")

env = UnityPy.load(GAME_DATA)
try:
    from UnityPy.helpers.TypeTreeGenerator import TypeTreeGenerator
    gen = TypeTreeGenerator("6000.0.62f1")
    managed = os.path.join(GAME_DATA, "Managed")
    for fn in os.listdir(managed):
        if fn.endswith(".dll"):
            try:
                with open(os.path.join(managed, fn), "rb") as f:
                    gen.load_dll(f.read())
            except Exception:
                pass
    env.typetree_generator = gen
except Exception as e:
    print("typetree generator 실패:", e)


def norm_file(name):
    return os.path.basename(str(name)).lower()


# ---------- 인덱싱 ----------
by_key = {}
for obj in env.objects:
    by_key[(norm_file(getattr(obj.assets_file, "name", "")), obj.path_id)] = obj


def resolve(owner, pptr):
    pid = getattr(pptr, "path_id", None)
    fid = getattr(pptr, "file_id", None)
    if pid is None and isinstance(pptr, dict):
        pid, fid = pptr.get("m_PathID"), pptr.get("m_FileID", 0)
    if not pid:
        return None
    sf = owner.assets_file
    if fid == 0:
        return (norm_file(getattr(sf, "name", "")), pid)
    try:
        ext = sf.externals[fid - 1]
        return (norm_file(ext.path), pid)
    except Exception:
        return None


def deref(owner, pptr):
    k = resolve(owner, pptr)
    return by_key.get(k) if k else None


# level0 계층
transforms = {}   # path_id -> dict
gos = {}          # path_id -> dict
comp_owner = {}   # component path_id -> go path_id

for obj in env.objects:
    if norm_file(getattr(obj.assets_file, "name", "")) != "level0":
        continue
    t = obj.type.name
    if t == "GameObject":
        go = obj.read()
        comps = []
        for c in getattr(go, "m_Component", []):
            comp = c.component if hasattr(c, "component") else c
            r = resolve(obj, comp)
            if r:
                comps.append(r[1])
                comp_owner[r[1]] = obj.path_id
        gos[obj.path_id] = {"name": go.m_Name, "active": bool(go.m_IsActive), "comps": comps}
    elif t == "Transform":
        tr = obj.read()
        transforms[obj.path_id] = {
            "obj": obj,
            "go": resolve(obj, tr.m_GameObject)[1],
            "pos": (tr.m_LocalPosition.x, tr.m_LocalPosition.y, tr.m_LocalPosition.z),
            "rot": (tr.m_LocalRotation.x, tr.m_LocalRotation.y, tr.m_LocalRotation.z, tr.m_LocalRotation.w),
            "scale": (tr.m_LocalScale.x, tr.m_LocalScale.y, tr.m_LocalScale.z),
            "parent": (resolve(obj, tr.m_Father) or (None, None))[1],
            "children": [r[1] for c in tr.m_Children if (r := resolve(obj, c))],
        }

go_to_tid = {t["go"]: tid for tid, t in transforms.items()}


def go_name(gid):
    return gos[gid]["name"] if gid in gos else "?"


def node_path(tid):
    parts = []
    cur = tid
    while cur is not None:
        tr = transforms.get(cur)
        if tr is None:
            break
        parts.append(go_name(tr["go"]))
        cur = tr["parent"]
    return "/".join(reversed(parts))


path_to_tid = {node_path(tid): tid for tid in transforms}

# ---------- 좌표 변환 ----------

def cpos(p):
    return [-p[0], p[1], p[2]]


def cquat(q):
    return [q[0], -q[1], -q[2], q[3]]


def trs_matrix(pos, quat, scale):
    x, y, z, w = quat
    R = np.array([
        [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
        [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
        [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)],
    ])
    M = np.eye(4)
    M[:3, :3] = R @ np.diag(scale)
    M[:3, 3] = pos
    return M


def world_matrix(tid, converted=True):
    """converted=True면 three.js 좌표계 행렬"""
    M = np.eye(4)
    cur = tid
    while cur is not None:
        tr = transforms[cur]
        pos = cpos(tr["pos"]) if converted else list(tr["pos"])
        quat = cquat(tr["rot"]) if converted else list(tr["rot"])
        M = trs_matrix(pos, quat, tr["scale"]) @ M
        cur = tr["parent"]
    return M


def decompose_trs(M):
    pos = M[:3, 3].tolist()
    R = M[:3, :3]
    sx, sy, sz = (np.linalg.norm(R[:, i]) for i in range(3))
    R = R / [sx, sy, sz]
    tr = R[0, 0] + R[1, 1] + R[2, 2]
    if tr > 0:
        s = 0.5 / np.sqrt(tr + 1)
        w = 0.25 / s
        x, y, z = (R[2, 1] - R[1, 2]) * s, (R[0, 2] - R[2, 0]) * s, (R[1, 0] - R[0, 1]) * s
    else:
        i = int(np.argmax([R[0, 0], R[1, 1], R[2, 2]]))
        j, k = (i + 1) % 3, (i + 2) % 3
        s = np.sqrt(max(R[i, i] - R[j, j] - R[k, k] + 1, 1e-12)) * 2
        q = [0.0, 0.0, 0.0, 0.0]
        q[i] = 0.25 * s
        q[3] = (R[k, j] - R[j, k]) / s
        q[j] = (R[j, i] + R[i, j]) / s
        q[k] = (R[k, i] + R[i, k]) / s
        x, y, z, w = q
    return [round(v, 6) for v in pos], [round(v, 6) for v in (x, y, z, w)], [round(float(v), 6) for v in (sx, sy, sz)]


# ---------- 컴포넌트 헬퍼 ----------

def comps_of(gid, type_name):
    out = []
    for cid in gos[gid]["comps"]:
        o = by_key.get(("level0", cid))
        if o is not None and o.type.name == type_name:
            out.append(o)
    return out


def material_info(mat_obj):
    d = mat_obj.read_typetree()
    name = d.get("m_Name")
    props = d.get("m_SavedProperties", {})
    def getcol(key):
        for e in props.get("m_Colors", []):
            k, v = e if isinstance(e, (list, tuple)) else (e.get("first"), e.get("second"))
            if k == key:
                return [round(v["r"], 4), round(v["g"], 4), round(v["b"], 4), round(v["a"], 4)]
        return None
    def getflt(key):
        for e in props.get("m_Floats", []):
            k, v = e if isinstance(e, (list, tuple)) else (e.get("first"), e.get("second"))
            if k == key:
                return round(v, 4)
        return None
    tex_name, tex_scale = None, None
    for e in props.get("m_TexEnvs", []):
        k, v = e if isinstance(e, (list, tuple)) else (e.get("first"), e.get("second"))
        if k in ("_BaseMap", "_MainTex"):
            texptr = v.get("m_Texture") if isinstance(v, dict) else None
            if texptr and texptr.get("m_PathID"):
                texo = deref(mat_obj, texptr)
                if texo is not None:
                    try:
                        tex = texo.read()
                        tex_name = tex.m_Name
                        sc = v.get("m_Scale", {})
                        tex_scale = [sc.get("x", 1), sc.get("y", 1)]
                        exported_textures[tex_name] = texo
                    except Exception:
                        pass
            if tex_name:
                break
    return {
        "name": name,
        "color": getcol("_BaseColor") or getcol("_Color") or [1, 1, 1, 1],
        "emissive": getcol("_EmissionColor") or [0, 0, 0, 1],
        "smoothness": getflt("_Smoothness") or 0.5,
        "metallic": getflt("_Metallic") or 0.0,
        "map": tex_name,
        "mapScale": tex_scale,
    }


exported_textures = {}

# ---------- 메시 추출 ----------
mesh_geoms = {}  # geom_id -> dict(vertices, normals, uvs, indices, material)


def extract_mesh_pieces(gid, owner_obj):
    """GameObject의 MeshFilter+Renderer → 조각 리스트 [{geom, material}]"""
    mf = comps_of(gid, "MeshFilter")
    mr = comps_of(gid, "MeshRenderer")
    if not mf or not mr:
        return []
    mesh_obj = deref(mf[0], mf[0].read().m_Mesh)
    if mesh_obj is None:
        return []
    mesh = mesh_obj.read()
    mesh_name = mesh.m_Name
    handler = MeshHandler(mesh)
    handler.process()

    def to_nx(data, ncomp, nrows=None):
        if data is None or len(data) == 0:
            return None
        a = np.asarray(data, dtype=np.float64)
        if a.ndim == 1:
            if nrows and a.size % nrows == 0:
                a = a.reshape(nrows, -1)
            else:
                for c in (ncomp, ncomp + 1, ncomp + 2):
                    if a.size % c == 0:
                        a = a.reshape(-1, c)
                        break
        return a[:, :ncomp]

    verts = to_nx(handler.m_Vertices, 3)
    nrows = len(verts)
    norms = to_nx(handler.m_Normals, 3, nrows)
    uvs = to_nx(handler.m_UV0, 2, nrows)
    tri_sets = handler.get_triangles()  # 서브메시별 삼각형 리스트
    mats = [deref(mr[0], p) for p in mr[0].read().m_Materials]
    pieces = []
    for si, tris in enumerate(tri_sets):
        idx = np.array(tris, dtype=np.uint32).reshape(-1, 3)
        mat = material_info(mats[si]) if si < len(mats) and mats[si] is not None else material_info(mats[0]) if mats and mats[0] else None
        geom_id = f"{mesh_name}__{mesh_obj.path_id}__{si}"
        if geom_id not in mesh_geoms:
            # x 반전 + 와인딩 반전
            v = verts.copy()
            v[:, 0] *= -1
            n = None
            if norms is not None and len(norms) == len(verts):
                n = norms.copy()
                n[:, 0] *= -1
            mesh_geoms[geom_id] = {
                "vertices": v, "normals": n,
                "uvs": uvs if uvs is not None and len(uvs) == len(verts) else None,
                "indices": idx[:, ::-1].copy(),  # 와인딩 반전
                "material": mat,
            }
        pieces.append({"geom": geom_id, "material": mat})
    return pieces


def build_node_tree(tid, stop_names=None, include_inactive=False):
    """Transform 서브트리 → level.json 노드 (메시 조각 포함, 파티클 노드는 마커만)"""
    tr = transforms[tid]
    gid = tr["go"]
    g = gos[gid]
    if not include_inactive and not g["active"]:
        return None
    if stop_names and g["name"] in stop_names:
        return None
    node = {
        "name": g["name"],
        "pos": [round(v, 6) for v in cpos(tr["pos"])],
        "quat": [round(v, 6) for v in cquat(tr["rot"])],
        "scale": [round(v, 6) for v in tr["scale"]],
    }
    pieces = extract_mesh_pieces(gid, tr["obj"])
    if pieces:
        node["meshes"] = [{"geom": p["geom"]} for p in pieces]
    if comps_of(gid, "ParticleSystem"):
        node["particle"] = True
    kids = []
    for ch in tr["children"]:
        k = build_node_tree(ch, stop_names, include_inactive)
        if k is not None:
            kids.append(k)
    if kids:
        node["children"] = kids
    return node


# ---------- 대상 루트 ----------
os.makedirs(os.path.join(ASSETS, "models"), exist_ok=True)
os.makedirs(os.path.join(ASSETS, "audio"), exist_ok=True)
os.makedirs(os.path.join(ASSETS, "textures"), exist_ok=True)

level = {"roots": {}, "pillars": [], "checkpoints": [], "targets": [], "enemySpawners": [],
         "audioSources": [], "materials": {}, "misc": {}}

ROOTS = {
    "rocket": "Rocket",
    "launcher": "MissileLauncher",
    "rx7": "LPRX7",
    "structure": "Model",
}
for key, path in ROOTS.items():
    tid = path_to_tid.get(path)
    if tid is None:
        print("!! 루트 없음:", path)
        continue
    # 루트 자체의 로컬은 씬 월드 배치로 기록하고, 트리는 루트-로컬
    tree = build_node_tree(tid, include_inactive=False)
    tree["pos"], tree["quat"], tree["scale"] = decompose_trs(world_matrix(tid))
    level["roots"][key] = tree

# rx7는 2대: 두 번째 인스턴스 월드 배치만 기록 (모델 공유)
lp2 = path_to_tid.get("LPRX7 (1)")
if lp2 is not None:
    p, q, s = decompose_trs(world_matrix(lp2))
    level["misc"]["rx7_second"] = {"pos": p, "quat": q, "scale": s}

# 기둥/바닥
for path, tid in path_to_tid.items():
    tr = transforms[tid]
    g = gos[tr["go"]]
    if g["name"].startswith("Cube") and tr["parent"] is None:
        p, q, s = decompose_trs(world_matrix(tid))
        entry = {"pos": p, "scale": s}
        if g["name"] == "Cube (1)":
            level["misc"]["ground"] = entry
        else:
            level["pillars"].append(p)
            level["misc"].setdefault("pillarScale", s)

# 체크포인트 (월드) — Checkpoint 스크립트(hitRadius+passParticlePrefab)를 가진 노드만
for path, tid in path_to_tid.items():
    if "Checkpoints/Checkpoint" not in path:
        continue
    radius = None
    for mb in comps_of(transforms[tid]["go"], "MonoBehaviour"):
        try:
            d = mb.read_typetree()
            if "hitRadius" in d and "passParticlePrefab" in d:
                radius = d["hitRadius"]
        except Exception:
            pass
    if radius is None:
        continue
    p, q, s = decompose_trs(world_matrix(tid))
    level["checkpoints"].append({"pos": p, "quat": q, "radius": radius})

# 타겟 (Target 스크립트 보유 = hitRadius+stopTimerOnHit 필드)
for path in ("LPRX7", "LPRX7 (1)"):
    tid = path_to_tid.get(path)
    if tid is None:
        continue
    p, q, s = decompose_trs(world_matrix(tid))
    level["targets"].append({"pos": p, "quat": q, "hitRadius": 6.0, "primary": path == "LPRX7"})

# 적 미사일 스포너 (MissileSpawner 노드 월드 트랜스폼)
for path, tid in path_to_tid.items():
    if path.endswith("Barrel/MissileSpawner"):
        p, q, s = decompose_trs(world_matrix(tid))
        level["enemySpawners"].append({"pos": p, "quat": q})

# 발사대 조준 파트 이름 기록 (JS에서 노드 탐색)
level["misc"]["launcherParts"] = {"yaw": "pCube10", "pitch": "Pitch", "muzzle": "Muzzle", "camMount": "CamMount"}

# 조명
tid = path_to_tid.get("Directional Light")
if tid is not None:
    p, q, s = decompose_trs(world_matrix(tid))
    level["misc"]["light"] = {"quat": q, "intensity": 2.0}

# 오디오 소스 배선 (level0의 모든 AudioSource: 소유 노드 경로 + 클립 이름 + 파라미터)
clip_names = {}
for obj in env.objects:
    if obj.type.name == "AudioClip":
        c = obj.read()
        clip_names[(norm_file(getattr(obj.assets_file, "name", "")), obj.path_id)] = c.m_Name
for obj in env.objects:
    if norm_file(getattr(obj.assets_file, "name", "")) != "level0" or obj.type.name != "AudioSource":
        continue
    try:
        d = obj.read_typetree()
    except Exception:
        continue
    res = d.get("m_Resource") or d.get("m_audioClip")
    key = None
    if res and res.get("m_PathID"):
        sf = obj.assets_file
        fid = res.get("m_FileID", 0)
        if fid == 0:
            key = (norm_file(getattr(sf, "name", "")), res["m_PathID"])
        else:
            try:
                key = (norm_file(sf.externals[fid - 1].path), res["m_PathID"])
            except Exception:
                key = None
    gid = comp_owner.get(obj.path_id)
    tid = go_to_tid.get(gid)
    level["audioSources"].append({
        "path_id": obj.path_id,
        "node": node_path(tid) if tid else "?",
        "clip": clip_names.get(key),
        "loop": bool(d.get("Loop")),
        "volume": round(d.get("m_Volume", 1.0), 4),
        "pitch": round(d.get("m_Pitch", 1.0), 4),
        "playOnAwake": bool(d.get("m_PlayOnAwake")),
        "enabled": bool(d.get("m_Enabled", 1)),
    })

# ---------- 오디오 파일 저장 ----------
seen = set()
for obj in env.objects:
    if obj.type.name != "AudioClip":
        continue
    c = obj.read()
    if c.m_Name in seen:
        continue
    seen.add(c.m_Name)
    try:
        for fn, data in c.samples.items():
            safe = "".join(ch if ch.isalnum() or ch in "-_ ()" else "_" for ch in c.m_Name)
            with open(os.path.join(ASSETS, "audio", safe + ".wav"), "wb") as f:
                f.write(data)
            break
    except Exception as e:
        print("오디오 실패:", c.m_Name, e)

# ---------- 텍스처 저장 ----------
# 프로토타입 머티리얼(기둥/바닥) 텍스처를 명시적으로 수집
proto = {}
for obj in env.objects:
    if obj.type.name == "Material":
        try:
            d = obj.read_typetree()
            if d.get("m_Name") in ("Black_Prototype", "Dark_Gray_Prototype"):
                proto[d["m_Name"]] = material_info(obj)
        except Exception:
            pass
level["materials"]["pillar"] = proto.get("Black_Prototype")
level["materials"]["ground"] = proto.get("Dark_Gray_Prototype")

for name, texo in exported_textures.items():
    try:
        img = texo.read().image
        safe = "".join(ch if ch.isalnum() or ch in "-_ ()" else "_" for ch in name)
        img.save(os.path.join(ASSETS, "textures", safe + ".png"))
    except Exception as e:
        print("텍스처 실패:", name, e)

# ---------- GLB 조립 (모든 geom을 루트 노드로) ----------
import trimesh
from trimesh.visual.material import PBRMaterial
from trimesh.visual import TextureVisuals

scene = trimesh.Scene()
for geom_id, g in mesh_geoms.items():
    mat = g["material"] or {}
    col = mat.get("color") or [1, 1, 1, 1]
    emis = mat.get("emissive") or [0, 0, 0, 1]
    pbr = PBRMaterial(
        name=mat.get("name") or geom_id,
        baseColorFactor=[min(1, col[0]), min(1, col[1]), min(1, col[2]), 1.0],
        emissiveFactor=[min(1.0, emis[0]), min(1.0, emis[1]), min(1.0, emis[2])],
        metallicFactor=float(mat.get("metallic") or 0),
        roughnessFactor=float(max(0.0, 1.0 - (mat.get("smoothness") or 0.5))),
    )
    tm = trimesh.Trimesh(
        vertices=g["vertices"], faces=g["indices"],
        vertex_normals=g["normals"] if g["normals"] is not None else None,
        process=False,
    )
    if g["uvs"] is not None:
        tm.visual = TextureVisuals(uv=g["uvs"], material=pbr)
    else:
        tm.visual = TextureVisuals(material=pbr)
    scene.add_geometry(tm, node_name=geom_id, geom_name=geom_id)

glb_path = os.path.join(ASSETS, "models", "meshes.glb")
scene.export(glb_path)
print("GLB:", os.path.getsize(glb_path), "bytes,", len(mesh_geoms), "geoms")

with open(os.path.join(ASSETS, "level.json"), "w", encoding="utf-8") as f:
    json.dump(level, f, ensure_ascii=False, indent=1)
print("level.json 저장:", len(level["pillars"]), "pillars,",
      len(level["checkpoints"]), "checkpoints,", len(level["enemySpawners"]), "spawners")
print("audio:", len(seen), "clips / textures:", list(exported_textures))
