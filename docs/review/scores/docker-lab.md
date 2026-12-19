# docker-lab 채점 (회차 1, 2026-12-19)
트랙 평균: 97.1 / 90점 미만: 0장

| 장 | A/25 | B/20 | C/20 | D/15 | E/10 | F/10 | 합계 |
|---|---|---|---|---|---|---|---|
| 01-setup | 25 | 20 | 18 | 13 | 10 | 9 | 95 |
| 02-first-container | 25 | 20 | 20 | 13 | 10 | 10 | 98 |
| 03-images-layers | 25 | 19 | 20 | 13 | 7 | 10 | 94 |
| 04-dockerfile | 25 | 20 | 20 | 14 | 7 | 10 | 96 |
| 05-layer-cache | 25 | 19 | 20 | 14 | 10 | 10 | 98 |
| 06-multistage | 25 | 20 | 20 | 12 | 10 | 10 | 97 |
| 07-buildx-multiplatform | 25 | 20 | 20 | 14 | 9 | 10 | 98 |
| 08-volumes | 25 | 20 | 20 | 13 | 10 | 9 | 97 |
| 09-networking | 25 | 20 | 20 | 13 | 10 | 10 | 98 |
| 10-compose | 25 | 20 | 20 | 14 | 9 | 10 | 98 |
| 11-restart-healthcheck | 25 | 20 | 20 | 14 | 10 | 10 | 99 |
| 12-resource-limits | 25 | 20 | 20 | 14 | 10 | 10 | 99 |
| 13-local-registry | 25 | 20 | 20 | 13 | 10 | 10 | 98 |
| 14-isolation | 25 | 20 | 18 | 15 | 10 | 9 | 97 |
| 15-security | 25 | 18 | 18 | 14 | 10 | 10 | 95 |

기준 확인: Docker Desktop 4.103.0(2026-12-15)이 Engine 29.10.2를 담는 것, Engine 29.10.2가 containerd v2.4.3과 BuildKit v0.35.2를 담는 것을 공식 릴리스 노트에서 확인했다. docker/cli v29의 `shouldUseTree`를 보면 `docker image ls`는 `--format`, `--digests`, `--no-trunc`, `-q`가 없을 때 새 트리 형식(IMAGE / ID / DISK USAGE / CONTENT SIZE / EXTRA)으로 출력한다. 필터를 줘도 마찬가지다.

## 깎은 이유 (장별)

### 01-setup (95)
- [C-2] 01-setup.ts:20 — "4.100부터 새로 설치하면 containerd 이미지 저장소를 쓴다"가 틀렸다. 새 설치는 4.34부터 이미 containerd 저장소가 기본이었다. 4.100.0은 한 번도 설정하지 않은 기존 설치를 containerd 저장소로 옮긴 릴리스다(공식 릴리스 노트) → "새 설치는 4.34부터 기본이고, 4.100부터는 기존 설치도 업데이트하면 containerd 저장소로 바뀐다"로 고친다.
- [D-2] 01-setup.ts:174 — Settings > Resources는 GUI 조작인데 이벤트가 `cli → vm`이라 CLI가 VM 자원을 바꾸는 것처럼 보인다. 같은 단계의 e2 `system df`도 응답 이벤트가 없다 → GUI 조작은 vm 제자리 펄스로 바꾸고, `dockerd → cli` 응답 이벤트를 더한다.
- [F-1] 01-setup.ts:18, 32, 53 — 같은 대상을 "리눅스 가상 머신", "Docker VM", "가상 머신"으로 섞어 부른다 → 처음 한 번만 "리눅스 가상 머신(Docker VM)"으로 쓰고 이후는 하나로 통일한다(08, 14장도 같다).

### 02-first-container (98)
- [D-2] 02-first-container.ts:165-167 — stop 단계 e1이 `docker stop web` 명령 이벤트 없이 바로 `dockerd → web` SIGQUIT으로 시작한다. sleeper는 노드가 없어서 SIGKILL이 dockerd 제자리 펄스로만 보인다 → e1 앞에 `cli → dockerd` stop 명령을 넣는다. sleeper 노드를 두거나 web 노드 sublabel을 바꿔 137 종료를 보여 준다.

### 03-images-layers (94)
- [E-3] 03-images-layers.ts:90-92, 192 — Engine 29의 `docker image ls`는 필터를 줘도 새 트리 형식(IMAGE / ID / DISK USAGE / CONTENT SIZE / EXTRA)으로 출력한다. 예상 출력은 옛 형식(REPOSITORY / TAG / IMAGE ID / CREATED / SIZE)이라 실제와 다르다. 84줄 본문의 "IMAGE ID" 열 이름도 맞지 않는다 → 출력을 새 형식으로 바꾼다. 아니면 `--format 'table {{.Repository}}\t{{.Tag}}\t{{.ID}}\t{{.Size}}'`를 붙여 옛 표 형식을 강제한다(07장 133줄은 새 형식을 이미 쓰고 있다).
- [B-1] 03-images-layers.ts:12 — 준비물에 "02장에서 받은 nginx:1.30 이미지 (없으면 이 장에서 받는다)"라고 적었지만, 이 장에는 nginx를 받는 명령이 없다. 이미지가 없으면 112줄 `docker history nginx:1.30`이 No such image로 실패한다 → history 단계 첫 명령으로 `docker pull nginx:1.30`을 넣는다.
- [D-2] 03-images-layers.ts:198-199 — digest 단계 e1이 `cli → hub`로 곧장 가서 엔진을 건너뛴다. tag·inspect 단계도 요청/응답 2개뿐이다 → `cli → dockerd → hub` 순서로 바꾸고, `hub → dockerd` 매니페스트 응답을 더한다.

### 04-dockerfile (96)
- [E-3] 04-dockerfile.ts:107, 147 — `docker image ls web` 예상 출력이 옛 형식이다. Engine 29에서는 `IMAGE  ID  DISK USAGE  CONTENT SIZE  EXTRA` 형식으로 나온다 → 출력을 새 형식으로 바꾸거나 `--format`으로 SIZE 열을 지정한다. 154줄 check의 "80MB 아래"는 새 형식에서 DISK USAGE 열을 보라고 적는다.
- [D-1] 04-dockerfile.ts:189-190 — run 단계의 요청 노드가 `cli`(docker build)다. curl 요청을 보내는 쪽이 docker build처럼 보인다 → 맥/curl 노드를 따로 두거나 cli 노드 label을 상황에 맞게 바꾼다.

### 05-layer-cache (98)
- [B-1] 05-layer-cache.ts:54, 258 — 마지막 단계가 `-p 8000:8000`으로 컨테이너를 띄우는데, 준비물에 8000 포트를 비워 두라는 안내가 없다 → 준비물에 "맥의 8000 포트가 비어 있을 것 (04장 web 컨테이너를 지웠는지 확인)"을 더한다.
- [D-1] 05-layer-cache.ts:129 — 첫 빌드(캐시 없음)인데 이미지 칩에서 FROM·WORKDIR을 cached 톤으로 그려, "처음이라 캐시가 없다"는 설명(118줄)과 어긋난다 → 첫 빌드는 new 톤으로 그린다.

### 06-multistage (97)
- [D-3] 06-multistage.ts:196-198, 222, 256-257 — compare 단계의 이벤트 세 개가 모두 제자리 펄스다. target 단계 e2와 run 단계 e2·e3도 그렇다. 누가 누구에게 무엇을 하는지 흐름이 안 보인다 → compare는 `cli → single`, `cli → multi` 요청과 응답으로 그린다. run은 curl/exec를 보내는 client 노드를 두고 `client → container` 요청과 `container → client` 응답·오류로 그린다.
- [확인 필요] 06-multistage.ts:106 — containerd 저장소에서 golang:1.27-alpine 위의 한 스테이지 이미지가 498MB(DISK USAGE 기준)로 나오는지 실측이 필요하다.

### 07-buildx-multiplatform (98)
- [E-1] 07-buildx-multiplatform.ts:70 — `docker buildx ls` 예상 출력의 BUILDKIT이 v0.23.1이다. Engine 29.10.2에 든 BuildKit은 v0.35.2라서 레슨이 밝힌 버전과 안 맞는다 → v0.35.2로 고친다.
- [확인 필요] 07-buildx-multiplatform.ts:26, 151 — Apple silicon의 Docker Desktop은 "Use Rosetta for x86_64/amd64 emulation" 설정이 켜져 있으면 amd64 실행·빌드를 QEMU가 아니라 Rosetta로 처리한다. 4.103.0의 기본값을 확인하고 필요하면 "QEMU 또는 Rosetta"로 적는다.

### 08-volumes (97)
- [D-2] 08-volumes.ts:66, 143, 184 — create 단계가 `vm → volume`으로만 그려져 `docker volume create`를 보낸 CLI가 빠졌다. edit 단계 e3은 `web → mac` error라서 맥 파일이 쓰기를 거절하는 것처럼 보인다. 실제로는 컨테이너 안의 읽기 전용 마운트가 거절한다 → CLI 노드를 더해 `cli → vm` 명령으로 시작한다. e3은 web 제자리 error 펄스로 바꾼다.
- [F-1] 08-volumes.ts:19, 31, 50 — "리눅스 가상 머신", "가상 머신", "VM", "Docker VM"이 섞인다 → 하나로 통일한다.
- [확인 필요] 08-volumes.ts:13 — remove 단계에서 web과 notes를 이미 지웠으므로 cleanup의 `docker rm -f web`, `docker volume rm notes`는 No such 오류를 낸다. 다른 장처럼 `2>/dev/null`을 붙이면 깔끔하다(점수 영향 없음).

### 09-networking (98)
- [D-2] 09-networking.ts:161 — disconnect 이벤트가 web 노드를 `stopped`로 바꾼다. 컨테이너는 계속 실행 중이라 상태 표시가 틀렸다. 67줄 e3도 `a(box1) → probe` error라서 box1이 거절하는 것처럼 보인다. 실제로는 probe 안에서 이름 찾기가 실패한다 → web은 running으로 두고 sublabel만 "네트워크 없음"으로 바꾼다. e3은 probe 제자리 error로 바꾼다.
- [확인 필요] 09-networking.ts:105-107 — busybox 1.38의 nslookup은 A와 AAAA를 모두 물어서 끝에 `*** Can't find web: No answer` 같은 줄이 붙을 수 있다. 그러면 `tail -n 3`의 결과가 예시와 다르다. 실측해서 `nslookup -type=a web` 등으로 맞춘다.

### 10-compose (98)
- [E-1] 10-compose.ts:143 — 맥의 BSD `ls`는 대문자를 먼저 정렬하므로 `Dockerfile  app.py  requirements.txt` 순서로 나온다 → 출력 순서를 고친다.
- [D-1] 10-compose.ts:170 — config 단계 e2가 cli 제자리 펄스뿐이라 db → app 순서가 다이어그램에 안 보인다 → db·app 노드에 순서 표시(sublabel "1", "2")를 주는 patch를 더한다.
- [확인 필요] 10-compose.ts:164 — `docker compose config --services`가 의존 순서(db, app)로 찍는지, 이름순(app, db)으로 찍는지 Compose v5.8.1에서 실측이 필요하다. 이름순이면 check의 "db, app 순서"가 틀린다.

### 11-restart-healthcheck (99)
- [D-1] 11-restart-healthcheck.ts:132-134 — always 단계에서 exit 1 뒤 다시 시작하는 이벤트(`dockerd → containerd` 재시작)가 없어 "계속 다시 뜬다"는 흐름이 안 보인다 → e2 뒤에 재시작 이벤트를 하나 더한다.
- [확인 필요] 11-restart-healthcheck.ts:193 — 새 맥의 `python3`는 Xcode Command Line Tools 설치 창을 띄우는 스텁이다. Homebrew를 썼다면 이미 있다. 준비물에 적거나, `--format '{{json .State.Health}}'`만 쓰고 정렬 출력은 선택으로 돌린다.

### 12-resource-limits (99)
- [D-1] 12-resource-limits.ts:116 — cgroup-files 단계 e1이 `cli → app`이라 `docker exec`가 dockerd를 거친다는 점이 빠졌다(다른 단계는 dockerd를 거친다) → `cli → dockerd → app`으로 맞춘다.
- [확인 필요] 12-resource-limits.ts:197 — busybox ash의 fork 실패 메시지에 `line 0:`이 붙는지 실측이 필요하다(`sh: can't fork: ...`일 수 있다).
- [확인 필요] 12-resource-limits.ts:139 — LinuxKit 커널이 CONFIG_SCHED_CORE를 켰다면 cpu.stat 네 번째 줄이 `core_sched.force_idle_usec`라서 `head -6`에서 nr_throttled가 잘릴 수 있다. `grep -E 'nr_|throttled'`가 더 안전하다.

### 13-local-registry (98)
- [D-2] 13-local-registry.ts:123 — push 이벤트 라벨이 "레이어 ×4"인데, 노트(109줄)와 예상 출력은 레이어 8개를 올린다 → "레이어 ×8"로 맞춘다.
- [확인 필요] 13-local-registry.ts:102 — Engine 29.10.0부터 loopback 레지스트리는 "insecure-registries를 생략했을 때만" 기본으로 HTTP를 허용한다. daemon.json에 `"insecure-registries": [...]`를 직접 적으면 localhost가 빠진다. 이 조건을 한 줄 덧붙이면 정확하다.

### 14-isolation (97)
- [C-2] 14-isolation.ts:157 — "그래서 dockerd나 containerd를 재시작해도 컨테이너는 살아 있다"가 틀렸다. shim 덕분에 containerd 재시작은 견디지만, dockerd는 `live-restore`를 켜지 않으면(기본값 false) 재시작할 때 컨테이너를 멈춘다 → "containerd를 재시작해도 살아 있다. dockerd 재시작까지 견디려면 daemon.json에 live-restore를 켠다"로 고친다.
- [F-1] 14-isolation.ts:37, 157, 173 — 리눅스 커널 기능은 "namespace", containerd의 이름 공간(moby)은 "네임스페이스"로 쓴다. 다른 개념인데 구분한다는 설명이 없어 같은 것처럼 읽힌다 → "containerd 네임스페이스(리눅스 namespace와 다른, containerd의 이름 묶음)"처럼 한 번 짚는다.
- [확인 필요] 14-isolation.ts:180, 186 — Docker Desktop은 dockerd를 LinuxKit 서비스 컨테이너 안에서 돌린다. 그래서 VM init의 마운트 namespace에서 본 cgroup 경로가 `/sys/fs/cgroup/docker/<ID>`인지, 위에 경로가 더 붙는지 실측이 필요하다. 82줄의 UID 101 = statd도 같이 확인한다.

### 15-security (95)
- [C-2] 15-security.ts:62, 110 — "1024 아래 포트를 열려면 따로 capability가 필요하므로"가 Docker 컨테이너에서는 틀렸다. Docker(20.10+)는 컨테이너마다 `net.ipv4.ip_unprivileged_port_start=0`을 걸어 두어, non-root도 80 포트를 열 수 있다(host 네트워크는 예외) → "리눅스 일반 규칙은 그렇지만 Docker는 이 sysctl을 0으로 두어 컨테이너 안에서는 필요 없다. host 네트워크나 쿠버네티스에서는 NET_BIND_SERVICE가 필요할 수 있다"로 고친다.
- [B-2] 15-security.ts:188 — distroless 이미지는 06장에서 BuildKit이 FROM으로만 받았다. 그래서 로컬 이미지 목록에 없을 가능성이 크다. Trivy는 로컬에 없으면 레지스트리에서 직접 읽으므로 이미지를 남기지 않는다. 그러면 `docker images gcr.io/distroless/static-debian13 ...`이 빈 결과를 낸다 → 이 명령 앞에 `docker pull gcr.io/distroless/static-debian13:nonroot`를 넣는다.
- [D-1] 15-security.ts:123 — caps 단계 e1 설명은 "NET_BIND_SERVICE만 남긴다"인데, 이어지는 e3은 `--cap-drop ALL`만 준 chown 실패를 보여 준다. 명령 순서(chown 실패 → cap-add)와 이벤트 순서가 어긋난다 → 이벤트를 명령 순서대로 drop ALL → chown 거절 → cap-add 0x400 → NoNewPrivs로 나눈다.
