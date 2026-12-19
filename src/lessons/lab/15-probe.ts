import type { Lesson } from '../types'

const START = `["sh", "-c", "echo ok > /usr/share/nginx/html/ready.html && echo ok > /usr/share/nginx/html/live.html && exec nginx -g 'daemon off;'"]`

const WEB_YAML = `apiVersion: apps/v1
kind: Deployment
metadata:
  name: web
spec:
  replicas: 2
  selector:
    matchLabels:
      app: web
  template:
    metadata:
      labels:
        app: web
    spec:
      containers:
      - name: web
        image: nginx:1.30-alpine
        command: ${START}
        ports:
        - containerPort: 80
        readinessProbe:
          httpGet:
            path: /ready.html
            port: 80
          periodSeconds: 5
          failureThreshold: 3
        livenessProbe:
          httpGet:
            path: /live.html
            port: 80
          periodSeconds: 5
          failureThreshold: 3
---
apiVersion: v1
kind: Service
metadata:
  name: web
spec:
  selector:
    app: web
  ports:
  - port: 80
`

const SLOW_YAML = `apiVersion: v1
kind: Pod
metadata:
  name: slow
spec:
  containers:
  - name: slow
    image: nginx:1.30-alpine
    # 시작에 30초 걸리는 앱을 흉내 낸다
    command: ["sh", "-c", "sleep 30; echo ok > /usr/share/nginx/html/live.html && exec nginx -g 'daemon off;'"]
    livenessProbe:
      httpGet:
        path: /live.html
        port: 80
      periodSeconds: 5
      failureThreshold: 3
`

const SLOW_STARTUP_YAML = `apiVersion: v1
kind: Pod
metadata:
  name: slow
spec:
  containers:
  - name: slow
    image: nginx:1.30-alpine
    command: ["sh", "-c", "sleep 30; echo ok > /usr/share/nginx/html/live.html && exec nginx -g 'daemon off;'"]
    startupProbe:
      httpGet:
        path: /live.html
        port: 80
      periodSeconds: 5
      failureThreshold: 12   # 5초 × 12 = 최대 60초까지 기다린다
    livenessProbe:
      httpGet:
        path: /live.html
        port: 80
      periodSeconds: 5
      failureThreshold: 3
`

const EPS = `kubectl get endpointslices -l kubernetes.io/service-name=web -o jsonpath='{range .items[*].endpoints[*]}{.addresses[0]} ready={.conditions.ready}{"\\n"}{end}'`

const lesson: Lesson = {
  id: 'lab-15-probe',
  category: 'lab',
  order: 15,
  section: 'Part2. 서비스 관리 패턴',
  title: 'Probe',
  subtitle: 'readiness 실패로 엔드포인트에서 빠지고, liveness 실패로 재시작되고, startupProbe가 느린 앱을 지키는 과정을 직접 일으킨다',
  related: ['k8s-probes', 'k8s-service', 'k8s-deployment-selfheal'],
  lab: {
    prerequisites: [
      '11장에서 만든 kind 클러스터 lab (kind v0.33.0, Kubernetes v1.37.0, 컨텍스트 kind-lab)',
      'kubectl 1.36 이상',
      '실습 폴더 ~/k8s-lab/15-probe',
    ],
    cleanup: ['kubectl delete -f web.yaml --ignore-not-found', 'kubectl delete pod slow --ignore-not-found'],
  },
  intro: {
    problem: '프로세스가 떠 있다고 앱이 요청을 받을 수 있는 것은 아니다. 아직 준비 중인 파드에 요청이 가면 오류가 나고, 교착에 빠져 응답하지 않는 프로세스는 쿠버네티스가 살아 있다고 여겨 그대로 둔다.',
    why: [
      'kubelet은 컨테이너마다 프로브를 주기적으로 실행한다. readinessProbe가 실패하면 파드를 Service 엔드포인트에서 빼고, livenessProbe가 실패하면 컨테이너를 다시 시작한다. 둘은 결과에 따른 행동이 다르다.',
      'startupProbe는 시작이 느린 앱을 위한 것이다. 성공할 때까지 liveness와 readiness 검사를 미뤄, 시작 중인 컨테이너가 liveness 실패로 죽는 일을 막는다.',
      '이 장은 Kubernetes v1.37.0(kind v0.33.0)과 nginx:1.30-alpine 이미지로 실습한다. 실패는 nginx가 내주는 파일을 지워서 일으킨다.',
    ],
    goals: [
      'readiness가 실패하면 EndpointSlice에서 ready=false가 된다',
      '다시 성공하면 엔드포인트로 돌아온다',
      'liveness가 실패하면 컨테이너가 재시작되고 RESTARTS가 는다',
      '느린 앱은 liveness만 있으면 계속 재시작된다',
      'startupProbe를 넣으면 시작을 기다려 준다',
    ],
  },
  nodes: [
    { id: 'worker', label: '워커 노드', kind: 'node', x: 630, y: 430, w: 660, h: 300, sublabel: 'lab-worker' },
    { id: 'kubectl', label: 'kubectl', kind: 'client', x: 110, y: 90, sublabel: 'kind-lab' },
    { id: 'apiserver', label: 'API 서버', kind: 'apiserver', x: 350, y: 90, w: 180, sublabel: 'kube-apiserver' },
    { id: 'ctrl', label: '컨트롤러 매니저', kind: 'controller', x: 610, y: 90, w: 200, sublabel: 'EndpointSlice' },
    { id: 'eps', label: 'EndpointSlice', kind: 'service', x: 870, y: 90, w: 220, sublabel: 'web-xxxxx', items: [] },
    { id: 'svc', label: 'Service web', kind: 'service', x: 150, y: 330, w: 200, sublabel: 'ClusterIP :80', status: 'hidden' },
    { id: 'kubelet', label: 'kubelet', kind: 'kubelet', x: 440, y: 405, w: 180, sublabel: '프로브 실행' },
    { id: 'p1', label: 'web-1', kind: 'pod', x: 760, y: 398, w: 240, sublabel: 'nginx:1.30-alpine', status: 'hidden', items: [] },
    { id: 'p2', label: 'web-2', kind: 'pod', x: 760, y: 522, w: 240, sublabel: 'nginx:1.30-alpine', status: 'hidden', items: [] },
    { id: 'slow', label: '파드 slow', kind: 'pod', x: 440, y: 528, w: 190, sublabel: 'sleep 30 중', status: 'hidden', items: [] },
  ],
  edges: [
    { id: 'kubectl-api', from: 'kubectl', to: 'apiserver', label: 'HTTPS' },
    { id: 'ctrl-api', from: 'ctrl', to: 'apiserver', label: 'watch', dashed: true },
    { id: 'ctrl-eps', from: 'ctrl', to: 'eps' },
    { id: 'kubelet-api', from: 'kubelet', to: 'apiserver', label: '상태 보고', dashed: true },
    { id: 'kubelet-p1', from: 'kubelet', to: 'p1', label: 'probe', dashed: true, hidden: true },
    { id: 'kubelet-p2', from: 'kubelet', to: 'p2', label: 'probe', dashed: true, hidden: true },
    { id: 'kubelet-slow', from: 'kubelet', to: 'slow', label: 'probe', dashed: true, hidden: true },
    { id: 'svc-p1', from: 'svc', to: 'p1', hidden: true },
    { id: 'svc-p2', from: 'svc', to: 'p2', hidden: true },
  ],
  steps: [
    {
      id: 'setup',
      title: '프로브가 있는 앱 띄우기',
      detail: [
        'web 파드는 시작할 때 ready.html과 live.html을 만들고 nginx를 띄운다. readinessProbe는 /ready.html을, livenessProbe는 /live.html을 5초마다 요청하고, 3번 연속 실패하면 실패로 본다.',
        'HTTP 프로브는 응답 코드가 200 이상 400 미만이면 성공이다. kubelet은 결과를 파드 상태의 Ready 조건으로 API 서버에 보고하고, EndpointSlice 컨트롤러는 그 조건을 엔드포인트의 ready 값으로 옮긴다.',
      ],
      lab: {
        files: [{ path: 'web.yaml', lang: 'yaml', content: WEB_YAML }],
        commands: [
          { cmd: 'mkdir -p ~/k8s-lab/15-probe && cd ~/k8s-lab/15-probe', note: '실습 폴더로 이동하고 web.yaml을 만든다' },
          { cmd: 'kubectl apply -f web.yaml && kubectl rollout status deployment/web', output: 'deployment.apps/web created\nservice/web created\ndeployment "web" successfully rolled out' },
          { cmd: 'kubectl get pods -l app=web', output: 'NAME                   READY   STATUS    RESTARTS   AGE\nweb-7b9c6d5f8b-2xkqj   1/1     Running   0          20s\nweb-7b9c6d5f8b-v4n7m   1/1     Running   0          20s' },
          { cmd: EPS, note: 'EndpointSlice의 엔드포인트마다 ready 값을 본다', output: '10.244.1.7 ready=true\n10.244.2.4 ready=true' },
        ],
        check: '두 파드가 1/1 Running이고 두 엔드포인트가 ready=true면 된다',
      },
      events: [
        { id: 'e1', time: '0.00s', from: 'kubectl', to: 'apiserver', kind: 'request', label: 'apply web', description: '프로브가 있는 Deployment와 Service를 만든다', apply: { nodes: { svc: { status: 'idle' }, p1: { status: 'active' }, p2: { status: 'active' } } } },
        { id: 'e2', time: '3.0s', from: 'kubelet', to: 'p1', kind: 'request', label: 'GET /ready.html', description: 'kubelet이 readiness 프로브를 보낸다. 200이 돌아온다', apply: { edges: { 'kubelet-p1': { hidden: false }, 'kubelet-p2': { hidden: false } } } },
        { id: 'e3', time: '3.1s', from: 'kubelet', to: 'apiserver', kind: 'control', label: 'Ready=True', description: '두 파드의 Ready 조건을 True로 보고한다', apply: { nodes: { p1: { status: 'running', items: [{ id: 'r', label: 'ready', tone: 'committed' }] }, p2: { status: 'running', items: [{ id: 'r', label: 'ready', tone: 'committed' }] } } } },
        {
          id: 'e4',
          time: '3.2s',
          from: 'ctrl',
          to: 'eps',
          kind: 'data',
          label: 'ready=true',
          description: 'EndpointSlice 컨트롤러가 두 파드를 ready 엔드포인트로 적는다',
          apply: { nodes: { eps: { items: [{ id: 'a', label: '10.244.1.7 ✓' }, { id: 'b', label: '10.244.2.4 ✓' }] } }, edges: { 'svc-p1': { hidden: false }, 'svc-p2': { hidden: false } } },
        },
      ],
    },
    {
      id: 'readiness',
      title: 'readiness 실패: 엔드포인트에서 빠진다',
      detail: [
        '첫째 파드에서 ready.html을 지우면 readiness 프로브가 404를 받는다. 3번 연속(약 15초) 실패하면 kubelet이 Ready를 False로 보고하고, 엔드포인트가 ready=false가 된다. kube-proxy는 ready가 아닌 엔드포인트로 요청을 보내지 않는다.',
        '컨테이너는 재시작되지 않는다. RESTARTS는 그대로 0이다. 파일을 다시 만들면 프로브가 성공해 엔드포인트로 돌아온다. 일시적인 과부하나 의존 서비스 장애 때 트래픽만 잠시 빼는 용도다.',
      ],
      lab: {
        commands: [
          { cmd: "POD=$(kubectl get pod -l app=web -o jsonpath='{.items[0].metadata.name}') && echo $POD", note: '첫째 파드 이름을 셸 변수에 담는다', output: 'web-7b9c6d5f8b-2xkqj' },
          { cmd: 'kubectl exec $POD -- rm /usr/share/nginx/html/ready.html && sleep 20 && kubectl get pods -l app=web', output: 'NAME                   READY   STATUS    RESTARTS   AGE\nweb-7b9c6d5f8b-2xkqj   0/1     Running   0          2m\nweb-7b9c6d5f8b-v4n7m   1/1     Running   0          2m' },
          { cmd: EPS, output: '10.244.1.7 ready=false\n10.244.2.4 ready=true' },
          { cmd: "kubectl exec $POD -- sh -c 'echo ok > /usr/share/nginx/html/ready.html' && sleep 10 && kubectl get pods -l app=web", note: '파일을 되살리면 돌아온다', output: 'NAME                   READY   STATUS    RESTARTS   AGE\nweb-7b9c6d5f8b-2xkqj   1/1     Running   0          3m\nweb-7b9c6d5f8b-v4n7m   1/1     Running   0          3m' },
        ],
        check: '지운 뒤 READY 0/1, ready=false가 되고 RESTARTS는 0으로 남으면 된다',
      },
      events: [
        { id: 'e1', time: '0.00s', from: 'kubectl', to: 'p1', kind: 'command', label: 'rm ready.html', description: 'kubectl exec로 첫째 파드의 ready.html을 지운다' },
        { id: 'e2', time: '5s', from: 'kubelet', to: 'p1', kind: 'error', label: '404 ×3', description: 'readiness 프로브가 404를 받는다. 5초 간격으로 3번 연속 실패한다', apply: { nodes: { p1: { items: [{ id: 'r', label: 'readiness 실패', tone: 'warn' }] } } } },
        { id: 'e3', time: '15s', from: 'kubelet', to: 'apiserver', kind: 'control', label: 'Ready=False', description: '파드 Ready 조건을 False로 보고한다. 컨테이너는 그대로 돈다', apply: { nodes: { p1: { sublabel: 'READY 0/1 · 재시작 0' } } } },
        { id: 'e4', time: '15s', from: 'ctrl', to: 'eps', kind: 'data', label: 'ready=false', description: '엔드포인트가 ready=false가 되어 Service 트래픽이 web-2로만 간다', apply: { nodes: { eps: { items: [{ id: 'a', label: '10.244.1.7 ✗', tone: 'warn' }, { id: 'b', label: '10.244.2.4 ✓' }] } }, edges: { 'svc-p1': { hidden: true } } } },
        {
          id: 'e5',
          time: '60s',
          from: 'kubelet',
          to: 'p1',
          kind: 'response',
          label: '200',
          description: '파일을 되살리자 프로브가 성공하고 엔드포인트로 돌아온다',
          apply: { nodes: { p1: { sublabel: 'nginx:1.30-alpine', items: [{ id: 'r', label: 'ready', tone: 'committed' }] }, eps: { items: [{ id: 'a', label: '10.244.1.7 ✓' }, { id: 'b', label: '10.244.2.4 ✓' }] } }, edges: { 'svc-p1': { hidden: false } } },
        },
      ],
    },
    {
      id: 'liveness',
      title: 'liveness 실패: 컨테이너를 다시 시작한다',
      detail: [
        '이번에는 live.html을 지운다. liveness 프로브가 3번 연속 실패하면 kubelet이 컨테이너를 죽이고 다시 시작한다. 파드는 그대로이고 컨테이너만 새로 뜬다.',
        '새 컨테이너는 이미지에서 다시 시작하므로 시작 명령이 live.html을 다시 만들고 프로브가 성공한다. 이벤트에 Unhealthy와 Killing이 남고 RESTARTS가 1이 된다. 같은 실패가 반복되면 재시작 간격이 점점 늘어난다(CrashLoopBackOff).',
      ],
      note: 'liveness에 DB 연결처럼 외부 의존성을 넣으면 DB 장애 때 모든 파드가 함께 재시작된다. liveness는 프로세스 자체가 멈췄는지만 본다.',
      lab: {
        commands: [
          { cmd: 'kubectl exec $POD -- rm /usr/share/nginx/html/live.html && sleep 25 && kubectl get pods -l app=web', output: 'NAME                   READY   STATUS    RESTARTS      AGE\nweb-7b9c6d5f8b-2xkqj   1/1     Running   1 (8s ago)    4m\nweb-7b9c6d5f8b-v4n7m   1/1     Running   0             4m' },
          {
            cmd: 'kubectl describe pod $POD | grep -E "Unhealthy|Killing"',
            output: '  Warning  Unhealthy  30s (x3 over 40s)  kubelet  Liveness probe failed: HTTP probe failed with statuscode: 404\n  Normal   Killing    30s                kubelet  Container web failed liveness probe, will be restarted',
          },
        ],
        check: 'RESTARTS가 1이 되고 Killing 이벤트가 보이면 된다',
      },
      events: [
        { id: 'e1', time: '0.00s', from: 'kubectl', to: 'p1', kind: 'command', label: 'rm live.html', description: '첫째 파드의 live.html을 지운다' },
        { id: 'e2', time: '15s', from: 'kubelet', to: 'p1', kind: 'error', label: '404 ×3', description: 'liveness 프로브가 3번 연속 실패한다', apply: { nodes: { p1: { status: 'error', items: [{ id: 'r', label: 'liveness 실패', tone: 'warn' }] } } } },
        { id: 'e3', time: '15s', from: 'kubelet', to: 'p1', kind: 'control', label: 'Killing', description: 'kubelet이 컨테이너를 종료하고 같은 파드 안에서 새 컨테이너를 띄운다', apply: { nodes: { p1: { status: 'active', sublabel: '재시작 1' } } } },
        { id: 'e4', time: '20s', from: 'kubelet', to: 'p1', kind: 'response', label: '200', description: '새 컨테이너가 live.html을 다시 만들어 프로브가 성공한다', apply: { nodes: { p1: { status: 'running', items: [{ id: 'r', label: 'ready', tone: 'committed' }] } } } },
        { id: 'e5', time: '20s', from: 'kubelet', to: 'apiserver', kind: 'control', label: 'restartCount 1', description: '재시작 횟수와 이벤트를 API 서버에 보고한다' },
      ],
    },
    {
      id: 'slow',
      title: '느린 앱은 liveness에 죽는다',
      detail: [
        'slow 파드는 시작에 30초가 걸린다. liveness만 있으면 시작 직후부터 5초마다 검사해 15초 만에 실패로 보고 컨테이너를 죽인다. 다시 시작해도 또 30초가 걸리니 영원히 준비되지 못한다.',
        'initialDelaySeconds를 크게 잡는 방법도 있지만, 시작 시간이 들쭉날쭉하면 맞추기 어렵고 그만큼 장애 감지도 늦어진다.',
      ],
      lab: {
        files: [{ path: 'slow.yaml', lang: 'yaml', content: SLOW_YAML }],
        commands: [
          { cmd: 'kubectl apply -f slow.yaml && sleep 60 && kubectl get pod slow', note: '1분 뒤 본다', output: 'NAME   READY   STATUS    RESTARTS      AGE\nslow   0/1     Running   3 (5s ago)    60s' },
          { cmd: 'kubectl describe pod slow | grep -E "Unhealthy|Killing" | tail -2', note: '연결 거부(connection refused)로 liveness가 실패한다' },
        ],
        check: 'RESTARTS가 계속 늘어나고 READY가 1/1이 되지 못하면 된다. 시간이 지나면 STATUS가 CrashLoopBackOff로 바뀐다',
      },
      events: [
        { id: 'e1', time: '0.00s', from: 'kubectl', to: 'apiserver', kind: 'request', label: 'Pod slow', description: '시작에 30초 걸리는 파드를 liveness만으로 띄운다', apply: { nodes: { slow: { status: 'active', sublabel: 'sleep 30 중', items: [] } }, edges: { 'kubelet-slow': { hidden: false } } } },
        { id: 'e2', time: '5s', from: 'kubelet', to: 'slow', kind: 'error', label: 'refused', description: 'nginx가 아직 안 떠서 liveness가 연결 거부로 실패한다' },
        { id: 'e3', time: '15s', from: 'kubelet', to: 'slow', kind: 'control', label: 'Killing', description: '3번 연속 실패해 30초가 되기 전에 컨테이너를 죽인다', apply: { nodes: { slow: { status: 'error', sublabel: '재시작 반복', items: [{ id: 'r', label: '재시작 3', tone: 'warn' }] } } } },
        { id: 'e4', time: '60s', from: 'kubelet', to: 'apiserver', kind: 'error', label: 'BackOff', description: '같은 일이 반복되어 재시작 간격이 늘어난다' },
      ],
    },
    {
      id: 'startup',
      title: 'startupProbe로 시작을 기다린다',
      detail: [
        'startupProbe가 있으면 그것이 성공할 때까지 liveness와 readiness 프로브를 실행하지 않는다. periodSeconds 5 × failureThreshold 12로 최대 60초까지 시작을 기다린다.',
        '30초 뒤 nginx가 뜨면 startupProbe가 성공하고, 그때부터 liveness가 평소처럼 5초마다 검사한다. 시작은 넉넉히 기다리면서 시작 뒤의 장애는 빨리 잡는다.',
      ],
      lab: {
        files: [{ path: 'slow-startup.yaml', lang: 'yaml', content: SLOW_STARTUP_YAML }],
        commands: [
          { cmd: 'kubectl delete pod slow && kubectl apply -f slow-startup.yaml', note: '프로브는 바꿀 수 없는 필드라 파드를 지우고 다시 만든다', output: 'pod "slow" deleted from default namespace\npod/slow created' },
          { cmd: 'kubectl get pod slow --watch', note: '약 35초 뒤 1/1이 되면 Ctrl+C로 멈춘다', output: 'NAME   READY   STATUS    RESTARTS   AGE\nslow   0/1     Running   0          2s\nslow   1/1     Running   0          35s' },
        ],
        check: 'RESTARTS 0으로 READY 1/1이 되면 된다',
      },
      events: [
        { id: 'e1', time: '0.00s', from: 'kubectl', to: 'apiserver', kind: 'request', label: 'startupProbe', description: 'startupProbe를 넣은 slow 파드를 다시 만든다', apply: { nodes: { slow: { status: 'active', sublabel: 'sleep 30 중', items: [{ id: 'r', label: 'startup 대기', tone: 'cached' }] } } } },
        { id: 'e2', time: '5s', from: 'kubelet', to: 'slow', kind: 'request', label: 'startup 1/12', description: 'startupProbe가 실패해도 12번까지는 기다린다. liveness는 아직 돌지 않는다' },
        { id: 'e3', time: '35s', from: 'kubelet', to: 'slow', kind: 'response', label: 'startup ✓', description: '30초 뒤 nginx가 떠서 startupProbe가 성공한다', apply: { nodes: { slow: { status: 'running', sublabel: '재시작 0', items: [{ id: 'r', label: 'started', tone: 'committed' }] } } } },
        { id: 'e4', time: '40s', from: 'kubelet', to: 'slow', kind: 'request', label: 'liveness', description: '이제부터 liveness가 5초마다 검사한다' },
      ],
    },
  ],
  summary: {
    points: [
      'readinessProbe가 실패하면 파드는 엔드포인트에서 ready=false가 되어 트래픽을 받지 않는다. 컨테이너는 재시작되지 않는다.',
      'livenessProbe가 실패하면 kubelet이 컨테이너를 다시 시작하고 RESTARTS가 는다.',
      'liveness에는 외부 의존성을 넣지 않는다. 의존 서비스 장애가 전체 재시작으로 번진다.',
      'startupProbe는 성공할 때까지 다른 프로브를 미뤄 느린 앱이 시작 중에 죽지 않게 한다.',
      'HTTP 프로브는 200 이상 400 미만을 성공으로 보고, failureThreshold × periodSeconds가 감지 시간이다.',
    ],
    commands: ['kubectl get pods -l app=<label>', 'kubectl describe pod <pod> | grep -E "Unhealthy|Killing"', 'kubectl get endpointslices -l kubernetes.io/service-name=<svc>'],
  },
}

export default lesson
