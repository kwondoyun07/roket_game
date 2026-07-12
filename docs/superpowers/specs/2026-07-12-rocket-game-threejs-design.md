# Flying Thing → WebGL/three.js 재작성 설계

날짜: 2026-07-12
원본: `C:\Users\blueh\Downloads\Compressed\UnnamedMissilePlaytest2` (Unity 6000.0.62f1, URP, Mono)
대상: Vite + three.js 정적 웹앱 (Vercel 배포 예정)

## 1. 목표

Unity로 빌드된 로켓 조종 게임 "Flying thing"을 원본과 동일한 조작감·게임플레이·외형으로
three.js 스택에서 재현한다. 원본 실행 파일의 `Assembly-CSharp.dll` 디컴파일 결과와
`level0` 씬에서 추출한 Inspector 튜닝 값을 1차 소스로 사용한다.

- 전체 기능 재현 (콤보, 적 미사일, 설정 UI, 레트로 필터 포함)
- 원본 3D 메시·오디오·텍스처를 에셋 추출 파이프라인으로 변환해 사용
- Vercel에 바로 배포 가능한 Vite 프로젝트

## 2. 원본 게임 요약 (디컴파일 분석 결과)

- **시작**: 로켓이 미사일 발사대 위에 거치된 상태. 마우스로 조준(yaw 제한 없음, pitch -60..10),
  Space로 발사(임펄스 30). 발사 전 카메라는 발사대 고정(-70° 오프셋).
- **비행**: Space 추진(force 25), WASD로 카메라 기준 기수 회전(초당 220°),
  Shift 슈퍼부스트(차지 1.8s → 가속 200, 1.0s 지속, 쿨다운 2s, FOV 펀치 16, 쇼크웨이크 0.8).
  중력 -9.81. 항공역학: 속도가 기수 방향으로 휘어짐(liftStrength 0.003, speed², 상한 50),
  측면 드래그 0.1. 지면 근접 부스트: 꼬리 아래 4유닛 내 지면 감지 시 추력 ×1.6(거리 램프 1.5제곱).
  충돌 상대속도 10 이상이면 폭발(파티클+씬 전체 이벤트).
- **조향 옵션**(설정 패널·전부 재현): alignHeadingToCamera(ON), alignAllAxes(ON),
  mouseFreeLook(ON, LMB), cameraFreeByDefault(OFF), chainLatchSteering(ON), perAxisLatch(OFF),
  cameraRelativeYaw(ON), tipThroughCenter(ON), latchYawAxisWhileHeld(ON), latchTurnAxis(ON),
  invertPitch/Yaw(OFF), 추력 15-50 슬라이더, 회전 속도 100-300 슬라이더.
- **카메라**: 마우스 궤도(yaw/pitch 0.1°/px, pitch -50..89), 휠 줌 4..25(기본 6, localStorage 저장),
  위치 SmoothDamp 0.01s, lookOffset (0,1,0). C로 follow-heading 모드(피치 40° 고정, yaw 스무딩 0.3s).
  RMB 슬로모(timeScale 0.25, 램프인 0.12s/아웃 0.2s). 트라우마 기반 셰이크(최대 이동 0.35,
  회전 6°, 주파수 30, 감쇠 3.5, 지수 1.6, 속도 럼블 20→300에서 0.048).
  SpeedFOV: 기본 60 → 속도 150에서 70(curve 0.7), 부스트 럼블 진폭 0.5/속도 34.
- **게임플레이**: 체크포인트 링 5개(반경 3, 디스크 통과 판정: 이전→현재 위치 선분이 원판과 교차).
  전부 통과 + RX-7 자동차 파괴(폭발이 반경 6 내) 시 타이머 정지. 타이머는 최초 Space에 시작.
  R = 씬 재시작. 개발자 기록 17.43초.
- **적 미사일**: 발사대(RX-7 위) 2기가 5초마다 스폰(수직 임펄스 25 → 1.0s 후 점화 →
  유도 turnSpeed 90°/s, 속도 30, 타겟 4유닛 이내에서 유도 중단, 충돌 시 폭발).
- **콤보**: 360° 회전마다 FLIP(x축)/SPIN(z축)/ROLL(y축) 100/100/120점.
  근접 통과(반경 1.0, 최소 속도 10): 빠져나갈 때 최근접 거리 기반 50~250점
  (0.5 초과 CLOSE CALL, 0.8 초과 INSANE FLYBY). 트릭마다 배수 +1, 점수 = 기본×배수.
  2.5초 무트릭 시 뱅크(합산). 충돌 시 베일(팬딩 점수 소멸). 배수 5의 배수마다 히트스톱(0.1s, 0.1×).
- **연료**: 추진 5/s + 부스트 15/s 소모량 카운터 (표시용).
- **연출**: 480×240 렌더타깃(NearestFilter) 풀스크린 표시 = 픽셀 레트로 룩.
  스피드라인(시작 32→최대 85, 부스트 +0.35, 프로시저럴 방사형 텍스처).
  에어번(속도 100→300 파티클, 흰→노랑→빨강). 바람 소리(속도 10→150, 볼륨 0.2→6, 피치 0.8→2),
  부스터 소리(피치 1.6→3.0 at 150). 폭발 시 ImpactJuice(트라우마 1.0, 거리 감쇠 20..120).
- **레벨**: 대형 바닥 박스(522×1415×700, 윗면 y≈-2.5, 다크그레이 그리드),
  기둥 100개(1×131.5×1, 검정 그리드, x 62..173 / z -222..-98 슬라럼 지역),
  ProBuilder 구조물(이미시브 머티리얼 다수), RX-7 자동차 2대(타겟), 체크포인트 링 5개.
  Directional Light(강도 2), 배경 단색(0, 0.123, 0.185).

## 3. 아키텍처

```
roket_game/
├─ index.html
├─ package.json            # three, three-mesh-bvh, vite
├─ vite.config.js
├─ public/assets/          # models/*.glb, audio/*.wav, textures/*.png, level.json
├─ tools/                  # (파이썬) Unity 에셋 추출 스크립트, 산출물 재생성용
└─ src/
   ├─ main.js              # 부트스트랩, 고정 50Hz 물리 + 가변 렌더 루프, timeScale
   ├─ data/tuning.js       # 추출한 모든 튜닝 상수 (씬 값 그대로)
   ├─ core/                # input(키보드/마우스/포인터락), time(slow-mo/hitstop), events, prefs
   ├─ physics/             # rigidbody(적분), collision(구 vs AABB + BVH 메시), raycast
   ├─ rocket/              # controller(조향 전체 옵션), aerodynamics, groundBoost, explosion, skins
   ├─ camera/              # rigController(궤도/추적/발사대), shake, speedFov
   ├─ game/                # launcher(조준·발사), checkpoints, comboTracker, timer, fuel,
   │                       # enemyMissile, missileSpawner, target, gameManager(R 재시작)
   ├─ fx/                  # particles(경량 시스템), thrust/boost/charge/airburn/explosion 프리셋,
   │                       # speedLines, retroPass(480×240)
   ├─ ui/                  # hud(타이머/연료/점수), comboHud(팝업), checkpointIndicator,
   │                       # settingsPanel(Tab), tutorial
   └─ audio/               # WebAudio 매니저, 속도 연동 피치/볼륨
```

- **물리**: Unity PhysX를 흉내내는 자체 경량 구현. 고정 스텝 0.02s(50Hz), 로켓 회전은
  키네마틱(`MoveRotation` 대응), 속도는 힘 적분. 원본 스크립트의 FixedUpdate 로직을 1:1 이식.
- **충돌**: 로켓 = 구(캡슐 근사), 기둥/바닥/차량 = AABB, 지형 구조물 = three-mesh-bvh 셰이프캐스트.
  지면 근접 부스트·서프 부스트·근접 오디오용 레이/근접 질의도 BVH + AABB로 처리.
- **레트로 패스**: 씬을 480×240 WebGLRenderTarget에 렌더 → NearestFilter 풀스크린 쿼드.
- **UI**: DOM 오버레이(픽셀 폰트). PlayerPrefs 대응은 localStorage, 원본과 같은 키 체계 사용.
- **timeScale**: 렌더는 실시간, 물리 누적기를 timeScale로 스케일. unscaled 시간이 필요한
  연출(셰이크, FOV, 팝업)은 실시간 dt 사용 — 원본과 동일한 구분.

## 4. 에셋 파이프라인 (tools/, 1회 실행, 산출물은 public/assets/에 커밋)

1. **메시 → GLB**: UnityPy로 로켓(default/Pointy Rocket/bread/fins), RX-7, 발사대(pCube10,
   Barrel, polySurface5), ProBuilder 구조물([generated-render-mesh]) 추출.
   서브메시별 머티리얼(이미시브 색 포함)을 매핑해 trimesh로 GLB 조립.
2. **오디오 → WAV**: 부스터, 차지, 부스트, 폭발, 바람, 발사음, 체크포인트 패스 등 AudioClip 추출.
3. **텍스처 → PNG**: 기둥(Black_Prototype)/바닥(Dark_Gray_Prototype) 그리드 텍스처.
4. **level.json**: scene_dump.json에서 기둥 100개 트랜스폼, 체크포인트 5개(위치·회전·반경),
   스포너 2기, 타겟 2대, 발사대, 로켓 시작 트랜스폼, 조명 방향을 정제해 기록.

실패 폴백: GLB 조립이 어긋나는 메시는 버텍스 JSON으로 덤프하고 런타임 BufferGeometry로 구성.

## 5. 에러 처리

- 에셋 로드 실패 시 프리미티브 폴백(박스/원뿔)으로라도 게임이 뜨게 한다.
- 포인터락 거부/이탈 시 일시정지 상태로 안전 처리(설정 패널 열림과 동일 경로).
- WebAudio는 첫 사용자 입력 시 resume (브라우저 자동재생 정책).

## 6. 테스트/검증

- 물리·판정 코어(적분, 디스크 통과, 콤보 회전 누적, 유도 미사일 조향)는 순수 함수로 분리해
  vitest 단위 테스트.
- 각 마일스톤마다 dev 서버 실행 + 스크린샷 확인 (run/verify 스킬).
- 최종: `npm run build` 프로덕션 번들 검증 (Vercel 배포 형태).

## 7. 구현 순서

1. 에셋 추출 파이프라인 → public/assets 산출
2. Vite 스캐폴딩 + 고정 스텝 루프 + 레벨 로드(기둥/바닥/구조물) + 레트로 패스
3. 로켓 물리+조향 전체 옵션 + 카메라(궤도/셰이크/FOV/슬로모)
4. 발사대 시퀀스 → 체크포인트/타겟/타이머/재시작
5. 적 미사일 + 폭발 이벤트 체계 + ImpactJuice
6. 콤보 시스템 + HUD/팝업/인디케이터 + 설정 패널
7. 파티클/스피드라인/오디오 폴리시
8. 테스트·빌드 검증 + 리뷰
