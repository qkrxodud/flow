# flow — 도커·카프카 흐름 학습

도커와 카프카의 동작을 단계별 애니메이션으로 배우는 한국어 인터랙티브 학습 사이트다. 노드 사이로 패킷·메시지가 이동하고, 오른쪽 STEP DETAILS와 하단 이벤트 흐름 표가 재생에 맞춰 따라간다.

## 실행

Node.js 22.6 이상이 필요하다 (`npm run validate`가 TypeScript를 Node로 바로 실행한다).

```bash
npm install
npm run dev        # 개발 서버 (http://localhost:5173)
npm run build      # 타입 검사 + 프로덕션 빌드 (dist/)
npm run preview    # 빌드 결과 미리 보기 (http://localhost:4173)
npm run validate   # 레슨 데이터의 노드·엣지 참조 검사
```

레슨은 URL 해시로 바로 열 수 있다. 예: `http://localhost:5173/#/kafka-acks`

## 실습 트랙

목차의 "도커 실습"(15장), "카프카 실습"(13장), "쿠버네티스 실습"(29장), "Nginx 실습"(12장), "CI/CD 실습"(13장)은 따라 하기 과정이다. 단계마다 실습 카드(만들 파일, 실행할 명령, 예상 출력, 확인 방법)가 있고, 다이어그램은 그 명령이 클러스터 안에서 일으키는 일을 보여 준다. 명령은 자기 터미널에 복사해 실행한다.

- 5–10장: Docker Desktop 내장 쿠버네티스 (`docker-desktop` 컨텍스트)
- 11장부터: kind 멀티노드 클러스터 `lab` (`kind-lab` 컨텍스트, `brew install kind kubectl helm`)
- 도커·Nginx: Docker Desktop. 카프카: docker compose + `apache/kafka:4.4.0` 3브로커(KRaft). CI/CD: 샘플 앱 `hello-api`(Go) + GitHub Actions + Nexus 컨테이너 + kind `lab` 위 Argo CD
- 실습 폴더: `~/<트랙>/NN-장이름/` (쿠버네티스는 `~/k8s-lab/`, CI/CD는 저장소 하나 `~/cicd-lab/hello-api`를 이어 씀)
- 기준 버전(2026-12): kind v0.33.0, Kubernetes v1.37.0, Helm v4.3.3, Traefik v3.8.2, Argo CD v3.6.7, Istio 1.32.2. 예상 출력의 해시·시간은 형식 예시다.

## 조작

| 조작 | 키 |
|---|---|
| 재생 / 일시정지 | Space |
| 이전 / 다음 단계 | ← / → |
| 이벤트 하나씩 이동 | 진행 바에 포커스한 뒤 ← / → |
| 재생 속도 | 0.5x / 1x / 1.5x / 2x 버튼 |

## 레슨 추가

화면 코드는 고치지 않는다. 파일 하나만 더한다.

1. `src/lessons/docker/` 또는 `src/lessons/kafka/`에 `NN-이름.ts`를 만들고 `Lesson`을 `export default` 한다. 형식은 `src/lessons/types.ts`, 예시는 `src/lessons/docker/01-image-container.ts`를 본다.
2. `npm run validate`로 참조 오류가 없는지 확인한다.

## 구조

| 경로 | 내용 |
|---|---|
| `src/lessons/` | 레슨 데이터와 계약(`types.ts`), 자동 등록(`index.ts`), 검증(`validate.ts`) |
| `src/engine/` | 재생 위치 → 다이어그램 상태 계산, 재생 루프, 해시 라우팅 |
| `src/components/` | 다이어그램, 컨트롤, STEP DETAILS, 이벤트 표, 요약, 목차 |
| `docs/` | SDD 문서 (spec, plan, 일지). 작업 규칙은 `CLAUDE.md` |

이 저장소는 [init-setting-project](https://github.com/qkrxodud/init-setting-project) 하네스에서 시작했다. 하네스 개선은 `git fetch upstream && git merge upstream/main`으로 받는다.
