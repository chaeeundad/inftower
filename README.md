# 하늘 공사장

안전모 쓴 아이가 고층 공사장을 끝없이 올라가는 모바일 3D 점프 게임. 층은 할 때마다 랜덤으로 생깁니다.

플레이: https://chaeeundad.github.io/inftower/

## 조작

| | 모바일 | PC |
|---|---|---|
| 이동 | 왼쪽 스틱 | WASD / 방향키 |
| 점프 | 오른쪽 버튼 | Space |
| 카메라 | 화면 오른쪽 밀기 | 마우스 드래그 |

## 모드

- 편하게 오르기: 떨어지면 마지막 층에서 다시
- 3분 도전: 황금 너트를 먹으면 5초 추가
- 지옥 모드: 체크포인트 없음

최고 기록은 안전모 색깔별로 그 기기의 브라우저에만 저장됩니다.

## 구조

빌드 과정 없이 정적 파일로만 동작합니다.

- `index.html`: 화면, 조작, 물리, 타워 생성, 소리
- `gfx.js`: Three.js 렌더러 (재질, 하늘, 안개, 후처리, 캐릭터 애니메이션)
- `kid.json`: 캐릭터 메시와 스킨 가중치
- `*_c.jpg`, `*_n.jpg`, `*_r.jpg`: 재질별 색, normal, AO/roughness/metalness
- `tools/`: 재질, 구름, 캐릭터를 만든 Python 스크립트 (참고용, 경로는 수정 필요)

로컬 실행: `python3 -m http.server` 후 http://localhost:8000

## 소재 출처

- 하늘: Poly Haven, Evening Road 01 (Pure Sky)
- 지면: Poly Haven, Dirt Aerial 02 / Rocky Trail
- 엔진: Three.js r160 (MIT), jsDelivr CDN에서 불러옴
- 글꼴: Black Han Sans, Gothic A1 (Google Fonts)
- 나머지 재질과 캐릭터는 직접 제작
