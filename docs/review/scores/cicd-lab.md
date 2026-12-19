# cicd-lab 채점 (회차 2, 2026-12-19)
트랙 평균: 97.7 / 90점 미만: 0장

| 장 | A/25 | B/20 | C/20 | D/15 | E/10 | F/10 | 합계 |
|---|---|---|---|---|---|---|---|
| 01-sample-app | 25 | 20 | 19 | 15 | 10 | 10 | 99 |
| 02-first-workflow | 25 | 20 | 20 | 14 | 10 | 9 | 98 |
| 03-cache-matrix-artifact | 24 | 20 | 20 | 14 | 10 | 9 | 97 |
| 04-ghcr-push | 24 | 20 | 17 | 14 | 7 | 9 | 91 |
| 05-nexus-setup | 25 | 20 | 20 | 14 | 10 | 9 | 98 |
| 06-nexus-repositories | 25 | 20 | 20 | 15 | 10 | 9 | 99 |
| 07-nexus-docker | 25 | 20 | 20 | 15 | 9 | 9 | 98 |
| 08-nexus-cleanup | 25 | 20 | 20 | 14 | 9 | 10 | 98 |
| 09-manifests-repo | 25 | 19 | 20 | 14 | 10 | 10 | 98 |
| 10-argocd-sync | 25 | 20 | 20 | 14 | 9 | 10 | 98 |
| 11-ci-updates-tag | 25 | 20 | 20 | 14 | 9 | 10 | 98 |
| 12-selfheal-rollback | 25 | 20 | 20 | 15 | 10 | 9 | 99 |
| 13-end-to-end | 25 | 20 | 19 | 15 | 10 | 10 | 99 |

## 깎은 이유 (장별)

### 01-sample-app (99)
- [C-1] 01-sample-app.ts:329 — "셸도 패키지 관리자도 없고, nonroot 사용자(UID 65532)로 실행된다. 그래서 이미지가 15MB 남짓이다"는 nonroot 실행이 작은 크기의 원인인 것처럼 읽힌다. 크기가 작은 이유는 베이스에 셸과 패키지가 없고 실행 파일 하나만 얹기 때문이다 → nonroot 문장을 따로 떼어 보안 설명으로 옮기고, "그래서"는 '셸·패키지 없음 + 실행 파일 하나'에만 걸리게 고친다.

### 02-first-workflow (98)
- [D-1] 02-first-workflow.ts:100-112, 196-199 — workflow 단계와 result 단계의 이벤트가 2개뿐이고, result 단계는 gh → API → 로그 반환만 있어 `--log`와 `grep`이 하는 일(run ID 조회 → 로그 다운로드 → 필터)이 보이지 않는다 → `gh run list --json`으로 ID를 얻는 이벤트와 로그를 받는 이벤트를 나눠 넣는다.
- [F-1] 02-first-workflow.ts:223 — note 한 칸에 생각이 다섯 개(ID 얻기, 오류 줄 순서, map 순서, 줄 앞 생략 등) 들어 있다 → 두세 문장으로 줄이고, map 순서 이야기는 detail로 옮긴다.

### 03-cache-matrix-artifact (97)
- [A-1] 03-cache-matrix-artifact.ts:152-155 — 빈 커밋을 push한 바로 뒤에 `gh run list --limit 2`로 NEW와 OLD를 잡는다. 새 실행이 아직 만들어지지 않았으면 `.[0]`이 이전 실행이 되어 NEW와 OLD가 한 칸씩 밀린다 → `sleep 5`를 넣거나, `--commit $(git rev-parse HEAD)`로 NEW를 고르게 바꾼다.
- [D-1] 03-cache-matrix-artifact.ts:118-140 — matrix 단계 이벤트가 잡 배정에서 끝나서, 두 잡이 동시에 돌다 끝나는 상태 변화가 이 단계에는 없다(needs 단계로 미뤄짐) → 두 러너가 running에서 끝나는 이벤트를 하나 더하거나 fail-fast 설명과 맞는 이벤트를 넣는다.
- [F-1] 03-cache-matrix-artifact.ts:155 — note가 변수 설명, 대기 이유, grep 주의까지 한 문단에 섞여 있다 → 둘로 나누고 grep 주의는 detail로 옮긴다.
- [확인 필요] 03-cache-matrix-artifact.ts:97 — setup-go가 러너에서 GOTOOLCHAIN을 local로 고정하는지에 따라 "낮은 Go가 1.27 툴체인을 자동으로 받는다"는 설명이 CI에서는 다르게 동작할 수 있다. setup-go v7 문서로 확인한다.
- [확인 필요] 03-cache-matrix-artifact.ts:113 — `gh run watch`가 끝난 뒤 요약에 ARTIFACTS 칸이 나오는지 확인한다(`gh run view`에는 나온다).

### 04-ghcr-push (91)
- [C-3] 04-ghcr-push.ts:290 — "태그 실행에서는 만들지 않는 latest는 이전 버전에 남는다"는 틀렸다. metadata-action의 flavor `latest=auto`(기본값)는 `type=semver,pattern=...`이 있으면 태그 push 때 latest를 자동으로 만든다(README의 Latest tag 절). 그래서 v0.1.0 실행에서도 latest가 새 버전으로 옮겨 간다. 105행과 345행의 "v1.2.3 태그 push마다 1.2.3과 1.2가 붙는다"도 latest가 빠졌다 → 설명을 "태그 push에서도 latest가 붙는다(flavor latest=auto)"로 고치고, latest를 막고 싶으면 `flavor: latest=false`나 `type=raw,value=latest,enable={{is_default_branch}}`와 함께 `flavor: latest=false`를 쓰라고 덧붙인다.
- [D-1] 04-ghcr-push.ts:326-336 — semver 단계 e3에서 latest가 옛 칩으로 남아 있어, 위와 같은 이유로 실제 동작과 다르다 → latest도 새 버전 쪽으로 옮겨 보이게 고친다.
- [E-2] 04-ghcr-push.ts:301 — 예상 출력 `["0.1","0.1.0","sha-5c9a7e0"]`에 latest가 빠졌다. 300행 note의 "다이제스트가 같으면 latest도 함께 보인다"도 원인을 잘못 짚었다 → 출력에 "latest"를 넣고 note를 고친다.
- [E-1] 04-ghcr-push.ts:158-160, 271-273 — `docker run -d`는 컨테이너 ID를 먼저 찍고, 271행은 이미지가 로컬에 없어서 pull 진행 줄도 찍는다. 그런데 예상 출력에는 JSON만 있다. 195행 `gh run watch`에는 출력이 없다 → 출력에 ID 줄과 "Unable to find image … Pulling" 줄을 넣거나, note에 "ID 줄과 pull 줄은 생략"이라고 적는다. watch에는 02장처럼 요약 출력을 붙인다.
- [A-1] 04-ghcr-push.ts:271 — `sha-5c9a7e0`이 그대로 박혀 있는데, 이 명령의 note(272행)에는 자기 커밋 해시로 바꾸라는 안내가 없다(267행에만 있다) → 272행 note에도 "sha- 뒤는 내 커밋 7자리로 바꾼다"를 넣는다.
- [F-1] 04-ghcr-push.ts:149 — note 한 칸에 containerd 저장소 설명, 오류 문구, 설정 경로, 출력 생략 안내가 다 들어 있다 → 오류 대처는 별도 문장이나 step note로 뺀다.

### 05-nexus-setup (98)
- [D-1] 05-nexus-setup.ts:85-88 — wait 단계의 초기화 이벤트에서 admin.password 파일이 생기는 일이 보이지 않고, password 단계(105행)에서 칩이 갑자기 나타난다 → e1에서 vol에 admin.password 칩을 더한다.
- [F-1] 05-nexus-setup.ts:27 — 한 문단에 버전, 출시일, Java 버전, arm64, 에디션 한도까지 다섯 가지 사실이 이어진다 → 버전 문장과 한도 문장을 나눈다.
- [확인 필요] 05-nexus-setup.ts:55 — "3.91.0부터 기본 이미지는 Alpine 기반" 문구는 릴리스 노트로 확인한다.

### 06-nexus-repositories (99)
- [F-1] 06-nexus-repositories.ts:50 — 준비물 한 줄에 용도, 설치 경로, 대처 명령이 괄호로 이어져 길다 → "python3 (Xcode Command Line Tools에 들어 있다. 없으면 xcode-select --install)" 정도로 줄인다.
- [확인 필요] 06-nexus-repositories.ts:188 — allow_once 저장소에 다시 올릴 때 Nexus 3.99가 409를 돌려주는지 400을 돌려주는지 확인한다(예전 버전은 400 "Repository does not allow updating assets"였다).

### 07-nexus-docker (98)
- [E-1] 07-nexus-docker.ts:128 — `docker image rm` 뒤 `docker pull`에 예상 출력이 없어서, "로컬에 없는 레이어만 받는다"를 확인할 근거가 없다 → `Untagged: …`와 pull 결과(`Status: Downloaded newer image …` 또는 레이어마다 `Already exists`) 출력을 넣는다.
- [F-1] 07-nexus-docker.ts:58-59 — Realm 필요 조건을 두 문단에 걸쳐 조건문으로 설명해서 결론(지금 켜 둔다)이 늦게 나온다 → 첫 문장에 결론을 두고 이유를 뒤에 붙인다.

### 08-nexus-cleanup (98)
- [D-1] 08-nexus-cleanup.ts:89-91 — policy 단계 이벤트가 1개뿐이라 흐름이 없다 → 정책 저장 → 아직 저장소와 연결 안 됨(점선 숨김) 상태를 보여 주는 이벤트를 하나 더한다.
- [E-1] 08-nexus-cleanup.ts:127-128 — Docker GC 작업이 끝났는지 확인하는 방법 없이 바로 compact를 실행하라고 한다. 앞 작업이 덜 끝났으면 compact가 지울 것이 없어 du가 줄지 않는다 → `/service/rest/v1/tasks/$ID`의 `currentState`가 WAITING이고 `lastRunResult`가 OK인지 보는 명령과 출력을 사이에 넣는다.

### 09-manifests-repo (98)
- [B-1] 09-manifests-repo.ts:206 — 준비물에 컨텍스트 kind-lab이 있지만, 이 장에는 컨텍스트를 바꾸는 명령이 없다. 쿠버네티스 실습 05장의 docker-desktop 컨텍스트가 현재값이면 엉뚱한 클러스터에 적용된다 → 10장처럼 `kubectl config use-context kind-lab &&`를 앞에 붙인다.
- [D-1] 09-manifests-repo.ts:149-152, 234-237 — base, push 단계의 두 번째 이벤트가 repo 노드의 제자리 펄스라서 누가 누구에게 무엇을 하는지가 약하다. push 단계는 로컬 저장소에서 GitHub로 가는 이동이 보이지 않는다 → push 단계에 pc → GitHub(원격) 이동이 보이도록 노드를 나누거나 라벨을 바꾼다.

### 10-argocd-sync (98)
- [D-1] 10-argocd-sync.ts:83-95 — install 단계 이벤트가 파드 목록 조회뿐이라, 설치하는 경우(install.yaml 적용 → CRD·Deployment 생성)의 흐름이 없다 → 설치 경로용 이벤트를 하나 더한다.
- [E-1] 10-argocd-sync.ts:150-157 — auto 단계 check가 spec 값만 본다. 자동 동기화가 실제로 도는지는 확인하지 않는다 → `status.operationState.operation.initiatedBy.automated`가 true인지 보는 명령을 넣거나, 12장에서 확인한다고 check에 밝힌다.

### 11-ci-updates-tag (98)
- [D-1] 11-ci-updates-tag.ts:130-132 — job 단계 이벤트가 1개뿐이다 → needs: image로 잡 순서가 이어지는 모습(image → update-manifests)을 이벤트로 더한다.
- [E-1] 11-ci-updates-tag.ts:144 — CI 진행을 브라우저로만 보게 해서 성공·실패를 터미널 출력으로 가를 수 없다. 143행 출력의 "24 insertions(+)"는 덧붙이는 조각(22줄)과 맞지 않는다 → 02–04장처럼 `gh run watch`와 세 잡 요약 출력을 넣고, insertions 수를 22로 맞춘다.

### 12-selfheal-rollback (99)
- [F-1] 12-selfheal-rollback.ts:74 — "Argo CD는 리소스를 골라 한 Sync를 이력에 적지 않으므로"는 뜻이 바로 들어오지 않는다 → "Argo CD는 일부 리소스만 Sync한 작업은 이력에 남기지 않는다"로 고친다.

### 13-end-to-end (99)
- [C-1] 13-end-to-end.ts:71, 195 — "Argo CD 이력이 모두 같은 7자리로 이어진다"는 정확하지 않다. Argo CD 이력에는 매니페스트 저장소의 커밋(f2b6d81 같은 값)이 남고, 앱 커밋 7자리는 그 커밋의 메시지와 newTag에만 들어 있다 → "Argo CD 이력의 리비전은 앱 7자리가 적힌 매니페스트 커밋을 가리킨다"로 고친다.
