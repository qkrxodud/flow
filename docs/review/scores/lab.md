# lab 채점 (회차 1, 2026-12-19)
트랙 평균: 97.6 / 90점 미만: 0장

| 장 | A/25 | B/20 | C/20 | D/15 | E/10 | F/10 | 합계 |
|---|---|---|---|---|---|---|---|
| 01-intro | 25 | 19 | 20 | 12 | 9 | 10 | 95 |
| 02-source-code | 25 | 18 | 20 | 12 | 8 | 10 | 93 |
| 03-kubectl-basics | 23 | 17 | 20 | 14 | 9 | 10 | 93 |
| 04-env-check | 25 | 20 | 19 | 13 | 9 | 10 | 96 |
| 05-docker-desktop-k8s | 25 | 20 | 20 | 13 | 10 | 10 | 98 |
| 06-why-k8s | 25 | 20 | 20 | 13 | 10 | 10 | 98 |
| 07-yaml-basics | 25 | 20 | 18 | 14 | 10 | 10 | 97 |
| 08-pod | 25 | 19 | 20 | 15 | 9 | 10 | 98 |
| 09-deployment | 25 | 20 | 20 | 14 | 9 | 10 | 98 |
| 10-service | 25 | 20 | 20 | 14 | 10 | 10 | 99 |
| 11-kind-multinode | 24 | 20 | 20 | 14 | 10 | 10 | 98 |
| 12-namespace | 25 | 20 | 20 | 15 | 9 | 10 | 99 |
| 13-configmap-secret | 25 | 20 | 20 | 15 | 10 | 10 | 100 |
| 14-pv-pvc | 25 | 20 | 20 | 14 | 9 | 10 | 98 |
| 15-probe | 25 | 19 | 19 | 15 | 9 | 10 | 97 |
| 16-resources | 25 | 20 | 20 | 15 | 9 | 10 | 99 |
| 17-ingress | 25 | 20 | 20 | 14 | 8 | 9 | 96 |
| 18-helm | 25 | 20 | 20 | 13 | 9 | 10 | 97 |
| 19-prometheus-grafana | 24 | 20 | 20 | 15 | 8 | 10 | 97 |
| 20-argocd | 25 | 20 | 20 | 15 | 8 | 10 | 98 |
| 21-deploy-strategies | 25 | 19 | 20 | 15 | 10 | 10 | 99 |
| 22-github-argocd | 25 | 20 | 20 | 15 | 9 | 10 | 99 |
| 23-istio-manifests | 25 | 19 | 19 | 14 | 9 | 10 | 96 |
| 24-sidecar-injection | 25 | 20 | 20 | 15 | 9 | 10 | 99 |
| 25-gateway-virtualservice | 25 | 20 | 20 | 15 | 10 | 10 | 100 |
| 26-ingress-canary | 25 | 19 | 20 | 14 | 10 | 9 | 97 |
| 27-header-routing | 25 | 20 | 20 | 13 | 10 | 10 | 98 |
| 28-fault-injection | 25 | 20 | 20 | 14 | 10 | 10 | 99 |
| 29-circuit-breaker | 25 | 20 | 20 | 15 | 10 | 10 | 100 |

## 깎은 이유 (장별)

### 01-intro (95)
- [B-1] 01-intro.ts:106 — "Helm은 18장에서 설치한다"고 했는데 17장 준비물이 이미 Helm(brew install helm)을 요구한다 → "Helm은 17장에서" 또는 "17–18장에서"로 맞춘다.
- [D-3] 01-intro.ts:69-75, 97-98, 140-141 — journey 단계의 이벤트가 장 번호를 잇는 목차일 뿐 명령(mkdir)이 일으키는 일이 아니다. mac·resources 단계는 이벤트가 2개이고 제자리 펄스뿐이다 → mkdir/uname/docker info 같은 카드 명령이 누구에게 무엇을 묻는지(예: docker CLI → Docker Desktop VM 엔진 → NCPU/MemTotal 응답) 이벤트로 그린다.
- [E-1] 01-intro.ts:111 — `brew install --cask docker-desktop`에 예상 출력이 없다 → 마지막 줄(`🍺  docker-desktop was successfully installed!`) 정도의 출력을 단다.
- [확인 필요] 01-intro.ts:19 — Docker Desktop 4.103.0, kind v0.33.0, Kubernetes 1.37.0, Homebrew 7.0.21 같은 버전 숫자는 공식 릴리스 노트로 확인하지 못했다.

### 02-source-code (93)
- [B-2] 02-source-code.ts:203-217 — 클러스터가 없는 02장에 `kubectl apply -f .`·`delete -f .`가 실습 카드로 들어 있어, 순서대로 따라 하면 오류가 난다(노트는 있다) → 이 단계를 "5장 이후 다시 와서 실행" 박스로 분리하거나, 명령에 예상 오류(`The connection to the server localhost:8080 was refused`)를 함께 보여 준다.
- [D-3] 02-source-code.ts:132, 168-169, 191-192 — folders·files·labels 단계 이벤트가 chapter → chapter 제자리 펄스 2개뿐이다 → 파일이 폴더에 생기고 kubectl이 이름 순서로 읽는 흐름처럼, 노드 사이 이동이 보이게 바꾼다.
- [E-2] 02-source-code.ts:215 — `kubectl get all` 출력에 replicaset.apps/web-7c9d8b6f5d가 빠졌다. ReplicaSet은 파드 템플릿 라벨(part-of 포함)을 물려받으므로 -l 결과에 나온다 → `NAME DESIRED CURRENT READY AGE` 블록을 더한다.

### 03-kubectl-basics (93)
- [A-2] 03-kubectl-basics.ts:378-379 — 기본 macOS zsh에는 compinit이 없다. 그래서 `source <(kubectl completion zsh)`가 `command not found: compdef`를 낸다 → `echo 'autoload -Uz compinit && compinit' >> ~/.zshrc`를 completion 줄 앞에 넣는다.
- [B-3] 03-kubectl-basics.ts:27 — 3장이 5장의 결과(docker-desktop 클러스터)를 전제해서 장 순서대로 따라 할 수 없다 → 이 장을 5장 뒤로 옮기거나, 앞 단계(explain을 뺀 부분)를 5장 이후 실습으로 표시한다. 최소한 1장 여정에 "3장은 5장을 마친 뒤 실습"을 적는다.
- [E-1] 03-kubectl-basics.ts:222-224 — `kubectl get events --sort-by=...`에 예상 출력이 없다 → LAST SEEN TYPE REASON OBJECT MESSAGE 형식의 몇 줄을 단다.

### 04-env-check (96)
- [C-1] 04-env-check.ts:163 — "쿠버네티스를 켤 때 /usr/local/bin/kubectl을 깔고, 클러스터를 멈추면 지운다"는 1장(01-intro.ts:105, "Docker Desktop이 kubectl을 넣어 준다")과 어긋난다. Docker Desktop은 설치 때 심볼릭 링크를 만든다 → 1장과 같은 설명으로 통일한다. [확인 필요: 최신 Docker Desktop 동작]
- [D-2] 04-env-check.ts:66-76, 176-178 — version 단계는 이벤트 2개, kubectl 단계는 kubectl → kubectl 제자리 펄스다 → version 단계에 dockerd → containerd 버전 조회를 더하고, kubectl 단계에 kubeconfig 노드를 둬 읽는 흐름을 그린다.
- [E-1] 04-env-check.ts:169 — 1장 계획상 brew kubectl은 11장에서 설치하는데, which -a 예상 출력에 /opt/homebrew/bin/kubectl이 이미 있다 → 지금 시점의 출력(/usr/local/bin/kubectl 한 줄)으로 바꾸고, 두 줄이 나오는 경우는 노트로 돌린다.

### 05-docker-desktop-k8s (98)
- [D-2] 05-docker-desktop-k8s.ts:73-75, 149-158 — enable 단계의 카드 명령(docker version --format)은 이벤트(kubeadm init → static 파드)와 맞물리지 않고, context 단계는 kubectl 제자리 펄스 2개다 → enable 카드에 `kubectl get pods -n kube-system -w` 같은 관찰 명령을 두고, context 단계에는 kubeconfig 노드로 가는 이벤트를 그린다.

### 06-why-k8s (98)
- [D-2] 06-why-k8s.ts:73-83, 101-111 — docker-run, docker-gone 단계 이벤트가 2개뿐이다. dockerd → containerd → 컨테이너, 그리고 "재시작 정책이 있어도 지운 것은 안 살린다"는 흐름이 안 보인다 → containerd를 거치는 이벤트와 port 8080 연결 이벤트를 더한다.

### 07-yaml-basics (97)
- [C-2] 07-yaml-basics.ts:65, 328 — "모든 오브젝트에는 네 키가 있다. … spec"이라 했는데, 바로 이 장의 ConfigMap에는 spec이 없고 data가 있다 → "대부분의 오브젝트는 spec을 쓰고, ConfigMap·Secret은 data를 쓴다"로 고친다.
- [D-1] 07-yaml-basics.ts:81-91 — skeleton 단계가 kubectl 제자리 펄스와 파일 쓰기 2개뿐이다 → 큰 문제는 아니다. API 서버로 가지 않는다는 점을 끊긴 엣지 같은 상태 변화로 보여 주면 좋다.

### 08-pod (98)
- [B-1] 08-pod.ts:32 — cleanup의 `rm -rf ~/k8s-lab/08-pod`는 "장 폴더에 파일을 모아 둔다"는 02장 규칙(02-source-code.ts:74, 330)과 어긋난다 → 리소스만 지우고 폴더는 남긴다(09·10장 cleanup도 같다).
- [E-1] 08-pod.ts:111 — 같은 nginx:1.30 이미지인데 Image size가 03장(59775392)과 다르다(72395241) → 한 값으로 맞춘다.

### 09-deployment (98)
- [D-1] 09-deployment.ts:270-271 — rollout e3에서 옛 RS를 `1/1`로 표시하면서 노드에는 옛 파드 3개(만료 2개 포함)가 보여 숫자가 어긋난다 → 옛 RS 2/2, 파드는 옛 2 + 새 2로 맞춘다.
- [E-1] 09-deployment.ts:135 — `get pods -w` 예상 출력에 처음 찍히는 머리글과 현재 목록이 빠졌다 → NAME 머리글과 3줄을 앞에 넣는다.

### 10-service (99)
- [D-1] 10-service.ts:82-83, 165-166 — deploy·endpoints 단계 이벤트가 2개라 스케줄러·kubelet이나 EndpointSlice 조회 흐름이 얇다 → endpoints 단계에 epc가 EndpointSlice를 갱신하는 이벤트를 하나 더한다.

### 11-kind-multinode (98)
- [A-1] 11-kind-multinode.ts:102 — Intel 맥에서 `brew install kubectl`은 /usr/local/bin/kubectl에 링크하려다 Docker Desktop의 링크와 부딪친다(01장 준비물에 Intel 맥이 있다) → "Intel 맥은 `brew link --overwrite kubectl`" 안내를 노트에 더한다.
- [D-1] 11-kind-multinode.ts:128 — install 이벤트 라벨이 `kubectl 1.37`인데 카드 출력은 v1.38.0이다 → 라벨을 `kubectl 1.38`로 맞춘다.
- [확인 필요] 11-kind-multinode.ts:3 — kindest/node:v1.37.0 digest는 kind v0.33.0 릴리스 노트로 확인하지 못했다.

### 12-namespace (99)
- [E-1] 12-namespace.ts:190 — `kubectl get resourcequota` 기본 열 순서는 NAME, AGE, REQUEST, LIMIT다 → `NAME        AGE   REQUEST     LIMIT\ndev-quota   40s   pods: 2/2` 형식으로 고친다.
- [확인 필요] 12-namespace.ts:160 — curlimages/curl:8.24.0 태그가 있는지 확인하지 못했다(21·22장도 같다).

### 13-configmap-secret (100)
- 깎을 곳을 찾지 못했다.

### 14-pv-pvc (98)
- [D-1] 14-pv-pvc.ts:98-100, 120-121 — sc·pvc 단계 이벤트가 2–3개로 짧고, pvc 단계에는 persistentvolume-controller가 WaitForFirstConsumer 이벤트를 남기는 흐름이 없다 → 그 이벤트를 하나 더한다.
- [E-1] 14-pv-pvc.ts:205 — 이 단계 확인의 핵심인 `describe pod writer | grep FailedScheduling`에 예상 출력이 없다 → `Warning  FailedScheduling … 0/3 nodes are available: 1 node(s) had untolerated taint …, 1 node(s) had volume node affinity conflict, 1 node(s) were unschedulable …`을 단다.

### 15-probe (97)
- [B-1] 15-probe.ts:106 — cleanup의 `kubectl delete -f web.yaml`은 상대 경로라 다른 폴더에서는 실패한다 → `~/k8s-lab/15-probe/web.yaml`로 쓴다.
- [C-1] 15-probe.ts:243 — slow 파드의 PID 1은 `sh -c "sleep 30; …"`의 sh다. PID 1은 SIGTERM을 무시하므로 liveness 실패 뒤 kubelet이 terminationGracePeriodSeconds(30초)를 다 기다린 다음 SIGKILL한다. "15초 만에 죽인다"는 설명과 실제 주기가 다르다 → `terminationGracePeriodSeconds: 5`를 넣거나 `exec sleep 30`이 아니라 `trap 'exit' TERM`을 쓰고, 그 이유를 한 줄 적는다.
- [E-1] 15-probe.ts:249 — 위 이유로 60초 시점 RESTARTS가 3이 되기 어렵다(1–2) → 값을 고치거나 "환경에 따라 1–3"으로 둔다. 252행 describe 명령에도 예상 출력이 없다.

### 16-resources (99)
- [E-1] 16-resources.ts:104 — big 파드의 `describe … | grep -A 4 Events`에 예상 출력이 없다 → `0/3 nodes are available: 1 node(s) had untolerated taint {node-role.kubernetes.io/control-plane: }, 2 Insufficient cpu.` 줄을 단다.

### 17-ingress (96)
- [D-1] 17-ingress.ts:269-272 — gateway 단계 이벤트가 2개뿐이고 카드의 `get ingress -A`와 맞물리지 않는다 → Ingress 목록 응답 이벤트를 더한다.
- [E-2] 17-ingress.ts:131, 154, 264-265 — `docker port`, `helm install`, `get ingress -A`, `api-resources`에 예상 출력이 없다. 특히 helm install은 이 장의 핵심 명령이다 → `NAME: traefik … STATUS: deployed`와 `80/tcp -> 0.0.0.0:80` 같은 출력을 단다.
- [F-1] 17-ingress.ts:83-84 — intro 문단 하나에 은퇴 일정, 마지막 릴리스, Gateway API 버전, Traefik 차트 버전, 대안까지 들어 있어 문장이 길고 생각이 많다 → 두세 문단으로 나누고, 버전은 한 줄 목록으로 뺀다.
- [확인 필요] 17-ingress.ts:83-84 — ingress-nginx controller-v1.15.1(2026-03-19), Traefik v3.8.2 / 차트 43.3.1, Gateway API v1.7.0 날짜와 버전은 확인하지 못했다.

### 18-helm (97)
- [D-2] 18-helm.ts:79 — create 단계 이벤트가 1개뿐이다 → Chart.yaml, values.yaml, templates/가 생기는 것을 칩으로 나눠 두세 박자로 보인다.
- [E-1] 18-helm.ts:67, 169 — `helm version --short`와 `helm list -A`에 예상 출력이 없다 → `v4.3.3+g<해시>`와 머리글 줄을 단다.

### 19-prometheus-grafana (97)
- [A-1] 19-prometheus-grafana.ts:151-152 — PromQL(`up`, `sum by …`)이 셸 명령 칸에 들어 있어 그대로 터미널에 붙이면 `command not found`가 난다(노트는 있다) → 브라우저 입력은 detail이나 note로 옮기거나, `curl -s 'localhost:9090/api/v1/query?query=up'`처럼 셸에서 도는 명령으로 바꾼다.
- [E-2] 19-prometheus-grafana.ts:71, 123, 129, 173 — metrics-server·kps의 helm install, servicemonitors 조회, Grafana 비밀번호 읽기에 예상 출력이 없다 → `STATUS: deployed`, ServiceMonitor 목록 몇 줄, 비밀번호 형식 예시를 단다.

### 20-argocd (98)
- [E-2] 20-argocd.ts:87-89, 155-156, 187 — install.yaml 적용, `kubectl wait`, `get pods -n argocd`, `argocd login`, `argocd app sync`, `-w`에 예상 출력이 없다 → 적어도 get pods(argocd-application-controller-0 포함 7개 파드)와 `'admin:login' logged in successfully`를 단다.

### 21-deploy-strategies (99)
- [B-1] 21-deploy-strategies.ts:73 — cleanup이 상대 경로(rolling.yaml 등)라 장 폴더 밖에서는 실패한다 → `~/k8s-lab/21-deploy-strategies/` 경로를 붙인다.
- [확인 필요] 21-deploy-strategies.ts:137 등 — macOS(BSD) `uniq -c`는 개수를 4칸 폭(`  20 v2`)으로 찍는다. 예상 출력은 GNU 형식(7칸)이다. 25–27장의 uniq -c 출력도 같다.

### 22-github-argocd (99)
- [E-1] 22-github-argocd.ts:145-146, 199, 243 — git push 명령들에 예상 출력이 없다 → `main -> main` 한 줄 정도를 단다.

### 23-istio-manifests (96)
- [B-1] 23-istio-manifests.ts:14-18 — Istio demo 프로필과 Bookinfo를 올리는 Part4 준비물에 Docker Desktop 메모리 권장이 없다(01장은 12GB 이상을 권한다) → 준비물에 "Docker Desktop 메모리 12GB 이상, 19장 kps는 지워 둔다"를 더한다.
- [C-1] 23-istio-manifests.ts:46 — goals의 "설치 프로필(demo)이 무엇을 까는지"를 다루는 단계가 없다 → goals에서 빼거나 `istioctl profile dump demo` 단계를 더한다.
- [D-1] 23-istio-manifests.ts:69-70 — context 단계 이벤트가 2개다 → 컨텍스트 전환(kubeconfig) 이벤트를 하나 더한다.
- [E-1] 23-istio-manifests.ts:64 — `kubectl version`의 Client Version v1.37.0이 11장의 brew kubectl v1.38.0과 다르다 → v1.38.0과 Kustomize v5.8.1로 맞춘다.

### 24-sidecar-injection (99)
- [E-1] 24-sidecar-injection.ts:156 — `istioctl proxy-status`에 예상 출력이 없다 → NAME, CLUSTER, CDS, LDS, EDS, RDS, ISTIOD 열이 SYNCED인 몇 줄을 단다.
- [확인 필요] 24-sidecar-injection.ts:105 — "Istio 1.27부터 네이티브 사이드카가 기본"이라는 시점은 확인하지 못했다.

### 25-gateway-virtualservice (100)
- 깎을 곳을 찾지 못했다.

### 26-ingress-canary (97)
- [B-1] 26-ingress-canary.ts:88 — 20장에서 Argo CD port-forward(8080)를 "열어 둔다"고 했으므로 그 터미널이 살아 있으면 포트가 겹친다 → 준비물에 "20장의 8080 port-forward는 Ctrl+C로 끈다"를 더하거나 다른 포트를 쓴다.
- [D-1] 26-ingress-canary.ts:74-75 — svc 단계 이벤트가 2개다 → kubectl get service 요청·응답과 EXTERNAL-IP pending 상태 변화를 더한다.
- [F-1] 26-ingress-canary.ts:51 — intro 둘째 문단이 한 문단에 hostPort, Traefik, 정리 여부, 충돌, port-forward 선택 이유를 모두 담아 길다 → 문장을 나누고, Traefik 관련은 노트로 뺀다.

### 27-header-routing (98)
- [D-2] 27-header-routing.ts:70-72, 118-121 — all-v1·compare 단계 이벤트는 jason/guest → Ingress 게이트웨이 → productpage 흐름이다. 그런데 카드 명령은 ratings 파드에서 reviews를 바로 부른다 → 이벤트를 "ratings 파드 Envoy → reviews subset" 흐름으로 바꾸거나, 카드 명령을 localhost:8080 경유로 바꾼다.

### 28-fault-injection (99)
- [D-1] 28-fault-injection.ts:78-80 — prepare 단계 카드는 DestinationRule 적용인데, 이벤트는 jason의 productpage 요청 흐름이다 → DR이 istiod를 거쳐 reviews Envoy에 CDS로 내려가는 이벤트를 먼저 둔다.

### 29-circuit-breaker (100)
- 깎을 곳을 찾지 못했다.
