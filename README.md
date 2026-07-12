# Flying Thing (three.js 재작성)

Unity로 만들어진 로켓 조종 게임 **"Flying thing" (UnnamedMissilePlaytest2)** 을
WebGL/three.js 스택으로 재작성한 프로젝트입니다. 원본 빌드의 디컴파일 코드와
씬 데이터에서 추출한 튜닝 값·3D 모델·오디오를 사용해 원본의 조작감과 게임플레이를 재현했습니다.

## 조작법

| 키 | 동작 |
|---|---|
| 마우스 | 발사 전: 발사대 조준 / 발사 후: 카메라 궤도 |
| Space | 발사 · 추진 (첫 Space에 타이머 시작) |
| WASD | 기수 회전 (카메라 기준) |
| Left Shift | 슈퍼부스트 (1.8초 차지 후 1초 분사) |
| 우클릭 (유지) | 슬로모션 (0.25×) |
| 좌클릭 (유지) | 프리룩 (로켓 회전 없이 카메라만) |
| 휠 | 카메라 줌 |
| C | 카메라 추적 모드 전환 |
| R | 재시작 |
| Tab | 설정 + 튜토리얼 패널 |

**목표**: 체크포인트 링 5개를 모두 통과한 뒤 맵 반대편의 RX-7을 폭발로 파괴하면
타이머가 멈춥니다. 개발자 기록 17.43초. 적 미사일 발사대 2기가 5초마다 유도 미사일을 쏩니다.
장애물 근접 통과(FLYBY)와 공중 회전(FLIP/SPIN/ROLL)으로 콤보 점수를 쌓을 수 있습니다.

## 개발

```bash
npm install
npm run dev        # 개발 서버
npm test           # 단위 테스트 (vitest)
npm run build      # 프로덕션 빌드 → dist/
npm run preview    # 빌드 미리보기
```

## Vercel 배포

저장소를 GitHub에 푸시한 뒤 Vercel에서 Import 하면 Vite 프로젝트로 자동 감지됩니다
(Build: `vite build`, Output: `dist`). 또는 CLI로:

```bash
npx vercel
```

## 구조

```
public/assets/     # 원본에서 추출한 에셋 (GLB 모델, WAV 오디오, 텍스처, level.json)
tools/             # 에셋 추출 파이프라인 (Python + UnityPy) 및 브라우저 스모크 테스트
src/
  data/tuning.js   # 원본 씬에서 추출한 모든 튜닝 상수
  core/            # 입력, 시간(슬로모/히트스톱), 이벤트 버스, 저장, 수학 헬퍼
  physics/         # 고정 50Hz 적분 + 충돌(AABB + three-mesh-bvh)
  rocket/          # 조향(래치 시스템 전체), 항공역학, 지면 근접 부스트
  camera/          # 궤도/추적/발사대 카메라, 트라우마 셰이크, 속도 FOV
  game/            # 발사대, 체크포인트, 콤보, 타이머, 적 미사일, 타겟
  fx/              # 파티클, 스피드라인, 480×240 레트로 픽셀 패스
  ui/              # HUD, 콤보 팝업, 체크포인트 인디케이터, 설정 패널
  audio/           # WebAudio (속도 연동 부스터/바람 루프)
```

## 재현 노트

- 좌표계: Unity(왼손) → three.js(오른손)를 X축 미러로 일관 변환.
- 물리: 고정 0.02s 스텝, 중력 -9.81, 원본 스크립트 로직 1:1 이식.
- 레트로 룩: 원본과 동일하게 480×240 렌더타깃(NearestFilter)을 풀스크린 확대.
- 설정: 원본 PlayerPrefs 키 체계를 localStorage로 대응.
- 에셋 재생성: `python tools/export_assets.py` (UnityPy, trimesh 필요 — 원본 게임 폴더 경로는 스크립트 상단에서 수정)
