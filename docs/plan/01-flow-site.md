# plan 01 — 도커·카프카 흐름 학습 사이트

spec: `docs/spec/01-flow-site.md`. 데이터 계약: `src/lessons/types.ts` (오케스트레이터 소유, 고칠 필요가 있으면 flow-01에 먼저 말한다).

## 명령

- 설치: `npm install`
- 개발 서버: `npm run dev`
- 빌드: `npm run build`
- 레슨 데이터 검증: `npm run validate`

## 담당과 파일 소유

같은 작업 디렉터리를 공유한다. 자기 소유가 아닌 파일은 고치지 않는다. git 커밋은 하지 않는다.

| 세션 | 역할 | 소유 경로 |
|---|---|---|
| flow-01 | 오케스트레이터, 통합, ego-lite 화면 테스트 | `src/lessons/types.ts`, `index.ts`, `validate.ts`, `docs/`, `README.md` |
| flow-a5 | 셸·플레이어·디자인, 실습 23–29 | `vite.config.ts`, `src/lessons/index.ts`(지연 로딩, 2026-12-13 이관), `src/App.tsx`, `src/main.tsx`, `src/index.css`, `src/engine/`, `src/components/`, `src/styles/`, `index.html`, `public/` |
| flow-0b | 도커 레슨, 쿠버네티스 01–04, 실습 01–11 | `src/lessons/docker/`, `src/lessons/k8s/01–04`, `src/lessons/lab/01–11` |
| flow-91 | 카프카 레슨, 쿠버네티스 05–09, 실습 12–22 | `src/lessons/kafka/`, `src/lessons/k8s/05–09`, `src/lessons/lab/12–22` |

## 작업

| 번호 | 작업 | 담당 | 검증할 내용 |
|---|---|---|---|
| 0 | Vite 골격, 데이터 계약, 참조 레슨, 검증 스크립트 | flow-01 | AC-2.3, AC-2.4 (완료) |
| 1 | 플레이어 엔진: 단계·이벤트 진행, 패치 누적 적용, 속도, 키보드 | flow-a5 | AC-1.6, AC-1.7, AC-1.13 |
| 2 | 다이어그램 렌더러: 노드 종류별 모양, 상태, 칩, 엣지, 패킷 이동 | flow-a5 | AC-1.3, AC-1.12 |
| 3 | 레이아웃: 목차, STEP DETAILS, 이벤트 표, 요약 화면, 반응형 | flow-a5 | AC-1.1, AC-1.2, AC-1.4, AC-1.5, AC-1.8, AC-1.11 |
| 4 | 도커 레슨 6개 | flow-0b | AC-1.9, AC-1.10, AC-2.1, AC-2.3 |
| 5 | 카프카 레슨 6개 | flow-91 | AC-1.9, AC-1.10, AC-2.1, AC-2.3 |
| 6 | 통합, ego-lite로 재생·단계 이동 테스트, 데스크톱·모바일 스크린샷 검토와 수정 요청 | flow-01 | AC-1.* 전체, AC-2.2 |
| 7 | README 실행 방법, 최종 빌드 | flow-01 | AC-2.4 |
| 8 | 계약 확장: k8s 카테고리, k8s 노드 kind, controller kind | flow-01 | AC-1.2 (완료) |
| 9 | 새 kind 아이콘·라벨, 3개 카테고리 목차(29개 레슨 스크롤), ego-lite 수정 요청 반영 | flow-a5 | AC-1.2, AC-1.11 |
| 10 | 도커 07–10, 쿠버네티스 01–04 | flow-0b | AC-1.9, AC-1.14, AC-2.3 |
| 11 | 카프카 07–10, 쿠버네티스 05–09 | flow-91 | AC-1.9, AC-1.14, AC-2.3 |
| 12 | 2차 통합 테스트 (ego-lite) | flow-01 | AC-1.* 전체 |
| 13 | 계약 확장: nginx·cicd 카테고리, kind 5개, 레슨 폴더 자동 수집 | flow-01 | AC-1.2 (완료) |
| 14 | Nginx 00–08 | flow-0b | AC-1.17, AC-1.14, AC-1.15, AC-2.3 |
| 15 | CI/CD 00–05 (CI, Nexus) | flow-91 | AC-1.17, AC-1.14, AC-1.15, AC-2.3 |
| 16 | 새 kind 아이콘, CI/CD 06–09 (GitOps, Argo CD, 전체 파이프라인) | flow-a5 | AC-1.17, AC-2.3 |
| 17 | 4차 통합 테스트 (ego-lite) | flow-01 | AC-1.* 전체 |
| 18 | 전체 지도 페이지: 데이터 파일, 영역·노드·흐름 3개, 노드 설명과 레슨 링크, 목차 진입점, 반응형, 검증 | flow-a5 | AC-3.1–3.7 |
| 19 | 전체 지도 내용 검토(사실관계, 레슨 연결) | flow-91 | AC-3.5, AC-3.7 |
| 20 | 5차 통합 테스트 (ego-lite) | flow-01 | AC-3.* |
| 21 | 계약: flows 카테고리, Lesson.related, Lesson.overviewFlow, validate 교차 참조 | flow-01 | AC-3.12 (완료) |
| 22 | 흐름 상세: 요청, 장애와 자가 복구, 설정 변경 | flow-0b | AC-3.9, AC-3.11 |
| 23 | 흐름 상세: 이벤트, 스케일 아웃 | flow-91 | AC-3.9, AC-3.11 |
| 24 | 흐름 상세: 배포, 롤백 + 지도 흐름 4개 추가, 지도→상세 링크, 요약의 "더 깊이 보기", 목차 위치 | flow-a5 | AC-3.8, AC-3.10, AC-3.11 |
| 25 | 6차 통합 테스트 (ego-lite) | flow-01 | AC-3.* |

## 쿠버네티스 실습 트랙 (2026-12-18, AC-4.*)

결정: 명령어 카드 + 애니메이션 방식(가상 터미널 없음). 실제 실행은 사용자 PC 터미널. 환경은 Docker Desktop(5–10장) + kind 멀티노드(11장부터). 기존 k8s 개념 레슨은 그대로 두고 별도 `lab` 카테고리로 만들어 related로 잇는다. 목차 구성은 사용자가 준 강의 목차를 따르되 내용은 직접 쓴다.

계약(완료, flow-01): `Category`에 `lab`, `NodeKind`에 `monitor`, `Step.lab`(files, commands{cmd,note,output}, check), `Lesson.section`, `Lesson.lab`(prerequisites, cleanup), `LessonMeta`에 section. validate는 lab 레슨의 prerequisites·section·실습 카드 누락과 `$ ` 프롬프트를 오류로 본다.

### 공통 규칙

- 파일: `src/lessons/lab/NN-slug.ts`, id `lab-NN-slug`, order = 장 번호(1–29), category `lab`.
- 실습 폴더: `~/k8s-lab/NN-slug/`. 파일 경로(LabFile.path)는 이 폴더 기준.
- 5–10장 컨텍스트 `docker-desktop`. 11장에서 kind 클러스터 `lab`(control-plane 1 + worker 2, control-plane에 `ingress-ready=true` 라벨과 80/443 extraPortMappings)을 만들고 12장부터는 `kind-lab` 컨텍스트를 쓴다. 이 kind 설정 파일은 11장이 정의하고 17장(Ingress)이 그대로 쓴다.
- 장마다 소개에 쓴 도구 버전을 밝힌다(Kubernetes, kind, Helm, Argo CD, Istio 등). 작성 시점 공식 문서로 확인한다. 은퇴·지원 종료된 도구는 소개에 사실대로 적고 대안을 말한다.
- 명령은 붙여 넣어 바로 되는 형태로 쓴다. `$` 프롬프트 금지. 앞 장 결과에 기대면 prerequisites에 적는다.
- related에는 관련 k8s 개념 레슨 id를 적는다(있으면).

### 섹션과 장

| 섹션(section 값) | 장 | 담당 |
|---|---|---|
| 강의 소개 | 01 소개(전체 로드맵·환경 개요), 02 소스 코드(실습 폴더 구조와 매니페스트 정리 방식), 03 자주 쓰는 kubectl 명령 | flow-0b |
| Part1. 개요와 Docker 호환성 | 04 환경 검증과 Docker 기본·k8s 관계, 05 Docker Desktop으로 k8s 켜기, 06 k8s는 무엇이고 왜 Docker만으로는 부족한가 | flow-0b |
| Part1. 핵심 오브젝트 | 07 YAML 기본 문법, 08 Pod, 09 Deployment와 자가 치유, 10 Service, 11 kind로 운영처럼 멀티노드 구성 | flow-0b |
| Part2. 서비스 관리 패턴 | 12 Namespace, 13 ConfigMap(+Secret), 14 PV·PVC, 15 Probe, 16 Resource requests·limits | flow-91 |
| Part3. 고급 패턴과 배포 자동화 | 17 Ingress와 컨트롤러, 18 Helm, 19 Prometheus·Grafana, 20 GitOps와 Argo CD, 21 배포 전략(롤링·블루그린·카나리), 22 GitHub 공개 저장소로 Argo CD 배포 | flow-91 |
| Part4. Istio 확장 패턴 | 23 Istio 실습 매니페스트 정리, 24 서비스 메시와 사이드카 자동 주입, 25 Gateway·VirtualService·DestinationRule, 26 Ingress Gateway 외부 노출과 카나리, 27 헤더 기반 라우팅, 28 카오스 엔지니어링(fault injection), 29 서킷 브레이커 | flow-a5 |

### 작업

| 번호 | 작업 | 담당 | 검증할 내용 |
|---|---|---|---|
| 26 | 계약 확장과 validate | flow-01 | AC-4.9 (완료) |
| 27 | 실습 카드 UI(파일 탭·명령 복사·예상 출력 접기·확인), 소개의 준비물, 요약의 정리 명령, 목차 섹션 소제목, lab 카테고리 라벨·monitor 아이콘, 메타 플러그인 section, 모바일 | flow-a5 | AC-4.1, AC-4.3, AC-4.5, AC-1.11 |
| 28 | 실습 01–11 | flow-0b | AC-4.2, AC-4.4, AC-4.6, AC-4.8 |
| 29 | 실습 12–22 | flow-91 | AC-4.2, AC-4.4, AC-4.6, AC-4.8 |
| 30 | 실습 23–29, 전체 지도 클러스터 노드에 실습 레슨 연결 | flow-a5 | AC-4.2, AC-4.7, AC-4.8 |
| 31 | 교차 사실 검토: flow-91→01–11, flow-0b→12–22, flow-01→23–29 | 각자 | AC-4.8 |
| 32 | 7차 통합 테스트 (ego-lite) | flow-01 | AC-4.* |

## 나머지 실습 트랙 (2026-12-18, AC-5.*)

결정: 사용자가 "전 과정"을 쿠버네티스 실습과 같은 방식으로 요청. 목차는 flow-01이 짠다. 카테고리 `docker-lab`, `kafka-lab`, `nginx-lab`, `cicd-lab`(쿠버네티스 실습 `lab`은 그대로). 계약·validate 완료(flow-01): `isLabCategory`.

### 공통 규칙

- 파일 `src/lessons/<트랙>/NN-slug.ts`, id `<트랙>-NN-slug`(예: `docker-lab-04-dockerfile`), order = 장 번호, section 필수.
- 실습 폴더 `~/<트랙>/NN-slug/` (예: `~/docker-lab/04-dockerfile/`).
- 쿠버네티스 실습 공통 규칙(버전 명시, `$` 금지, prerequisites, cleanup이 다음 장 전제를 깨지 않기, related)을 그대로 따른다.
- 맥(Apple Silicon) 기준. 이미지는 arm64 지원을 확인한다.

### 트랙별 환경과 목차

**도커 실습 `docker-lab`** — Docker Desktop 하나. 담당 flow-0b.

| section | 장 |
|---|---|
| Part1. 시작 | 01 설치와 환경 확인(docker info, context), 02 첫 컨테이너(run·ps·logs·exec·stop·rm), 03 이미지와 레이어(pull·tag·history·inspect) |
| Part2. 이미지 만들기 | 04 Dockerfile과 빌드 컨텍스트(.dockerignore), 05 레이어 캐시와 명령 순서, 06 멀티스테이지 빌드, 07 buildx와 멀티 플랫폼 |
| Part3. 데이터와 네트워크 | 08 볼륨과 바인드 마운트, 09 브리지 네트워크·DNS·포트 매핑, 10 Compose로 앱+DB(healthcheck, depends_on) |
| Part4. 운영 | 11 재시작 정책과 헬스체크, 12 리소스 제한과 docker stats(OOM), 13 로컬 레지스트리 push·pull, 14 격리 원리(namespace·cgroup 들여다보기), 15 보안 기본(non-root, read-only, 이미지 스캔) |

**카프카 실습 `kafka-lab`** — docker compose + 공식 `apache/kafka` 이미지, KRaft. 01장 단일 브로커 → 02장부터 3브로커 클러스터(compose 파일은 02장이 정의, 이후 장이 그대로 씀). 담당 flow-91.

| section | 장 |
|---|---|
| Part1. 클러스터 띄우기 | 01 KRaft 단일 브로커, 02 3브로커 클러스터와 메타데이터 쿼럼 |
| Part2. 토픽과 메시지 | 03 토픽 생성과 describe, 04 콘솔 프로듀서·컨슈머와 키·파티션, 05 오프셋과 처음부터 읽기, 06 컨슈머 그룹과 리밸런싱, 07 컨슈머 랙과 오프셋 리셋 |
| Part3. 신뢰성 | 08 복제·ISR과 브로커 장애, 09 acks와 min.insync.replicas, 10 리텐션과 컴팩션(로그 세그먼트 들여다보기), 11 멱등 프로듀서와 트랜잭션 |
| Part4. 성능과 운영 | 12 배치·압축 성능 테스트(perf-test), 13 모니터링(UI 도구·JMX 지표) |

**Nginx 실습 `nginx-lab`** — Docker Desktop에서 공식 nginx 이미지 + 설정 파일 바인드 마운트, 백엔드는 compose. 담당 flow-a5.

| section | 장 |
|---|---|
| Part1. 시작 | 01 nginx 컨테이너와 설정 구조(nginx -T), 02 reload·시그널·로그 |
| Part2. 라우팅 | 03 listen·server_name 매칭(curl -H Host), 04 location 우선순위, 05 정적 파일·try_files·캐시 헤더, 06 return·rewrite 리다이렉트 |
| Part3. 프록시 | 07 리버스 프록시와 헤더, 08 로드 밸런싱과 장애 넘김(max_fails), 09 TLS와 HTTP/2(자체 서명), 10 요청 제한(limit_req), 11 프록시 캐시(X-Cache-Status), 12 압축·keepalive·로그 분석 |

**CI/CD 실습 `cicd-lab`** — 샘플 앱 `hello-api`(작은 HTTP 서버 + 테스트 + Dockerfile, 언어는 01장 작성자가 정하고 이후 장이 따름), GitHub 저장소 `<your-github-id>/hello-api`와 매니페스트 저장소 `<your-github-id>/hello-manifests`, Nexus는 Docker 컨테이너, 배포 대상은 쿠버네티스 실습 11장의 kind `lab` 클러스터.

| section | 장 | 담당 |
|---|---|---|
| Part1. CI | 01 샘플 앱과 로컬 빌드·테스트, 02 GitHub Actions 첫 워크플로, 03 캐시·매트릭스·아티팩트, 04 이미지 빌드와 GHCR 푸시 | flow-0b |
| Part2. Nexus | 05 Nexus 띄우기와 초기 설정, 06 hosted·proxy·group 저장소, 07 Nexus Docker 레지스트리, 08 정리 정책 | flow-91 |
| Part3. CD와 GitOps | 09 매니페스트 저장소(kustomize overlay), 10 Argo CD 동기화, 11 CI가 이미지 태그를 매니페스트에 반영, 12 자가 치유와 롤백, 13 전체 파이프라인 끝까지 | flow-a5 |

### 작업

| 번호 | 작업 | 담당 | 검증할 내용 |
|---|---|---|---|
| 33 | 계약·validate 확장 | flow-01 | AC-5.3 (완료) |
| 34 | 새 카테고리 4개 목차 배치·라벨, OverviewPage PREFERRED, 전체 지도 연결(트랙 완료 후) | flow-a5 | AC-5.1, AC-5.5 |
| 35 | 도커 실습 01–15, CI/CD 실습 01–04 | flow-0b | AC-5.2–5.4 |
| 36 | 카프카 실습 01–13, CI/CD 실습 05–08 | flow-91 | AC-5.2–5.4 |
| 37 | Nginx 실습 01–12, CI/CD 실습 09–13 | flow-a5 | AC-5.2–5.4 |
| 38 | 교차 사실 검토: flow-0b→카프카·CI/CD 05–08, flow-91→Nginx·CI/CD 09–13, flow-a5→도커·CI/CD 01–04 | 각자 | AC-4.8 |
| 39 | 8차 통합 테스트 (ego-lite) | flow-01 | AC-5.* |
