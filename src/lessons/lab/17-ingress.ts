import type { Lesson } from '../types'

const echoApp = (name: string) => `apiVersion: apps/v1
kind: Deployment
metadata:
  name: ${name}
  namespace: ingress-lab
spec:
  replicas: 1
  selector:
    matchLabels:
      app: ${name}
  template:
    metadata:
      labels:
        app: ${name}
    spec:
      containers:
      - name: echo
        image: hashicorp/http-echo:1.0
        args: ["-text=${name}"]
        ports:
        - containerPort: 5678
---
apiVersion: v1
kind: Service
metadata:
  name: ${name}
  namespace: ingress-lab
spec:
  selector:
    app: ${name}
  ports:
  - port: 80
    targetPort: 5678
`

const TRAEFIK_VALUES = `# control-plane(ingress-ready=true)에만 띄운다
nodeSelector:
  ingress-ready: "true"
tolerations:
- key: node-role.kubernetes.io/control-plane
  operator: Exists
  effect: NoSchedule
# 노드의 80/443을 Traefik 컨테이너 포트(8000/8443)로 연결한다
ports:
  web:
    hostPort: 80
  websecure:
    hostPort: 443
# kind에는 LoadBalancer가 없으니 Service는 ClusterIP로 둔다
service:
  spec:
    type: ClusterIP
# hostPort는 노드마다 하나만 쓸 수 있어, 업그레이드 때 옛 파드를 먼저 내린다
updateStrategy:
  rollingUpdate:
    maxUnavailable: 1
    maxSurge: 0
`

const lesson: Lesson = {
  id: 'lab-17-ingress',
  category: 'lab',
  order: 17,
  section: 'Part3. 고급 패턴과 배포 자동화',
  title: 'Ingress와 컨트롤러',
  subtitle: 'Traefik을 control-plane의 80/443에 띄우고, 경로와 호스트 규칙으로 내 맥의 localhost 요청을 두 앱에 나눈다',
  related: ['k8s-ingress', 'k8s-service', 'nginx-reverse-proxy', 'nginx-load-balancing'],
  lab: {
    prerequisites: [
      '11장에서 만든 kind 클러스터 lab: control-plane에 ingress-ready=true 라벨, 80/443 extraPortMappings (kind v0.33.0, Kubernetes v1.37.0, 컨텍스트 kind-lab)',
      'Helm v4.3.3 (brew install helm). Helm 자체는 18장에서 자세히 다룬다',
      '내 맥에서 80, 443 포트를 다른 프로그램이 쓰지 않을 것',
      '실습 폴더 ~/k8s-lab/17-ingress',
    ],
    cleanup: ['kubectl delete namespace ingress-lab', 'helm uninstall traefik -n traefik', 'kubectl delete namespace traefik'],
  },
  intro: {
    problem: 'Service를 밖에 열려면 앱마다 NodePort나 LoadBalancer를 하나씩 써야 한다. 포트와 IP가 앱 수만큼 늘고, 경로나 도메인으로 나누는 일과 TLS는 앱마다 따로 해야 한다.',
    why: [
      'Ingress는 "이 호스트와 경로는 이 Service로" 같은 HTTP 규칙을 적는 오브젝트다. 규칙만으로는 아무 일도 일어나지 않고, Ingress 컨트롤러가 규칙을 watch해 자기 프록시 설정으로 바꿔 실제 트래픽을 나눈다.',
      '오래 쓰이던 ingress-nginx는 Kubernetes 프로젝트가 2025년 11월 은퇴를 발표했고 2026년 3월 유지보수가 끝났다. 저장소는 읽기 전용(archived)이 되었고 마지막 릴리스는 controller-v1.15.1(2026-03-19)이다. 이후 버그 수정과 보안 패치가 없으므로 새로 배우는 실습에는 쓰지 않는다. Ingress API 자체는 GA로 계속 지원되지만 기능은 동결됐고, 새 기능은 Gateway API(v1.7.0)로 간다.',
      '그래서 이 장은 지금도 유지되고 Ingress와 Gateway API를 모두 지원하는 Traefik v3.8.2(Helm 차트 traefik 43.3.1의 기본 이미지)를 쓴다. 2026-12-17에 Traefik v3.8.3이 나왔지만, 이 장은 차트가 고정한 버전을 그대로 쓴다. 11장의 ingress-ready 라벨과 80/443 포트 매핑을 그대로 쓰려고 hostPort로 control-plane에 띄운다. 대안으로 kind 공식 문서는 cloud-provider-kind의 내장 Ingress 지원도 안내한다. 이 장의 실습 환경은 Kubernetes v1.37.0, kind v0.33.0, Helm v4.3.3이다.',
    ],
    goals: [
      'kind의 80/443 포트 매핑이 control-plane 노드로 이어지는 것을 확인한다',
      'Traefik을 hostPort로 control-plane에 띄운다',
      '경로 규칙(/foo, /bar)으로 두 앱에 나눈다',
      '호스트 규칙(Host 헤더)으로 두 앱에 나눈다',
      'Ingress 다음 세대인 Gateway API의 위치를 안다',
    ],
  },
  nodes: [
    { id: 'cp', label: 'control-plane', kind: 'node', x: 250, y: 430, w: 420, h: 300, sublabel: 'ingress-ready=true' },
    { id: 'wk', label: 'lab-worker', kind: 'node', x: 735, y: 430, w: 490, h: 300, sublabel: '앱 파드' },
    { id: 'curl', label: '내 맥 curl', kind: 'client', x: 110, y: 90, sublabel: 'localhost:80' },
    { id: 'kubectl', label: 'helm·kubectl', kind: 'client', x: 330, y: 90, sublabel: 'kind-lab' },
    { id: 'apiserver', label: 'API 서버', kind: 'apiserver', x: 580, y: 90, w: 180, sublabel: 'kube-apiserver' },
    { id: 'ingress', label: 'Ingress demo', kind: 'ingress', x: 840, y: 90, w: 200, sublabel: 'class traefik', status: 'hidden', items: [] },
    { id: 'portmap', label: '포트 매핑', kind: 'network', x: 250, y: 400, w: 220, sublabel: '맥 :80 → 노드 :80' },
    { id: 'traefik', label: 'Traefik', kind: 'proxy', x: 250, y: 518, w: 220, sublabel: 'hostPort 80 → 8000', status: 'hidden' },
    { id: 'svcFoo', label: 'Service foo', kind: 'service', x: 620, y: 400, w: 180, status: 'hidden' },
    { id: 'svcBar', label: 'Service bar', kind: 'service', x: 860, y: 400, w: 180, status: 'hidden' },
    { id: 'podFoo', label: '파드 foo', kind: 'pod', x: 620, y: 518, w: 180, sublabel: 'http-echo', status: 'hidden' },
    { id: 'podBar', label: '파드 bar', kind: 'pod', x: 860, y: 518, w: 180, sublabel: 'http-echo', status: 'hidden' },
  ],
  edges: [
    { id: 'curl-portmap', from: 'curl', to: 'portmap' },
    { id: 'portmap-traefik', from: 'portmap', to: 'traefik', hidden: true },
    { id: 'kubectl-api', from: 'kubectl', to: 'apiserver', label: 'HTTPS' },
    { id: 'api-ingress', from: 'apiserver', to: 'ingress', hidden: true },
    { id: 'traefik-api', from: 'traefik', to: 'apiserver', label: 'watch', dashed: true, hidden: true },
    { id: 'svcFoo-podFoo', from: 'svcFoo', to: 'podFoo', dashed: true, hidden: true },
    { id: 'svcBar-podBar', from: 'svcBar', to: 'podBar', dashed: true, hidden: true },
    { id: 'traefik-podFoo', from: 'traefik', to: 'podFoo', hidden: true },
    { id: 'traefik-podBar', from: 'traefik', to: 'podBar', hidden: true },
  ],
  steps: [
    {
      id: 'portmap',
      title: '포트 매핑과 라벨 확인',
      detail: [
        'kind 노드는 Docker 컨테이너다. 11장 설정의 extraPortMappings가 내 맥의 80, 443을 control-plane 컨테이너의 80, 443으로 이어 둔다. 그 노드에는 ingress-ready=true 라벨도 붙어 있다.',
        '아직 노드의 80번에서 듣는 프로그램이 없으므로 curl http://localhost는 연결되지 않는다. 다음 단계에서 Ingress 컨트롤러를 이 노드의 80번에 붙인다. control-plane에는 일반 파드를 막는 taint가 있다는 점도 확인해 둔다.',
      ],
      lab: {
        commands: [
          { cmd: 'mkdir -p ~/k8s-lab/17-ingress && cd ~/k8s-lab/17-ingress', note: '실습 폴더로 이동한다. 이후 파일은 이 폴더에 만든다' },
          { cmd: 'kubectl get nodes -L ingress-ready', output: 'NAME                STATUS   ROLES           AGE   VERSION   INGRESS-READY\nlab-control-plane   Ready    control-plane   6d    v1.37.0   true\nlab-worker          Ready    <none>          6d    v1.37.0\nlab-worker2         Ready    <none>          6d    v1.37.0' },
          { cmd: 'docker port lab-control-plane', note: '맥의 포트가 노드의 어느 포트로 가는지 본다. 80, 443과 API 서버용 포트가 보인다' },
          { cmd: 'kubectl describe node lab-control-plane | grep Taints', output: 'Taints:             node-role.kubernetes.io/control-plane:NoSchedule' },
          { cmd: 'curl -sS http://localhost/', note: '아직 듣는 프로그램이 없어 연결이 끊긴다. (56) Connection reset by peer가 나오기도 한다', output: 'curl: (52) Empty reply from server' },
        ],
        check: 'INGRESS-READY가 control-plane에만 true이고, docker port에 80과 443이 보이면 된다',
      },
      events: [
        { id: 'e1', time: '0.00s', from: 'kubectl', to: 'apiserver', kind: 'request', label: 'get nodes', description: 'control-plane에만 ingress-ready=true 라벨이 있는지 본다' },
        { id: 'e2', time: '1.0s', from: 'curl', to: 'portmap', kind: 'request', label: 'GET :80', description: '맥의 80번이 control-plane 컨테이너 80번으로 넘어간다' },
        { id: 'e3', time: '1.0s', from: 'portmap', to: 'curl', kind: 'error', label: '연결 끊김', description: '노드의 80번에서 듣는 프로그램이 아직 없다' },
      ],
    },
    {
      id: 'install',
      title: 'Traefik을 control-plane에 띄우기',
      detail: [
        'Traefik Helm 차트를 values 파일과 함께 설치한다. nodeSelector와 toleration으로 ingress-ready 노드(control-plane)에만 놓이게 하고, hostPort로 노드의 80, 443을 Traefik의 8000, 8443 포트에 잇는다. 이렇게 맥 → 노드 → Traefik이 한 줄로 이어진다.',
        '차트는 IngressClass traefik도 만들고 기본 클래스로 표시한다. Traefik은 API 서버를 watch하다가 ingressClassName이 traefik인 Ingress를 보면 라우팅 규칙으로 바꾼다.',
      ],
      lab: {
        files: [{ path: 'traefik-values.yaml', lang: 'yaml', content: TRAEFIK_VALUES }],
        commands: [
          { cmd: 'helm repo add traefik https://traefik.github.io/charts\nhelm repo update', note: 'Traefik 차트 저장소를 추가한다' },
          { cmd: 'helm install traefik traefik/traefik --version 43.3.1 -n traefik --create-namespace -f traefik-values.yaml', note: 'STATUS: deployed가 나오면 설치된 것이다' },
          { cmd: 'kubectl get pods -n traefik -o wide', output: 'NAME                       READY   STATUS    RESTARTS   AGE   IP           NODE                NOMINATED NODE   READINESS GATES\ntraefik-6c8b9d7f4b-2xkqp   1/1     Running   0          40s   10.244.0.5   lab-control-plane   <none>           <none>' },
          { cmd: 'kubectl get ingressclass', output: 'NAME      CONTROLLER                      PARAMETERS   AGE\ntraefik   traefik.io/ingress-controller   <none>       45s' },
          { cmd: 'curl -s http://localhost/', note: '이제 Traefik이 받는다. 아직 규칙이 없어 404다', output: '404 page not found' },
        ],
        check: 'Traefik 파드의 NODE가 lab-control-plane이고, curl이 404 page not found를 돌려주면 된다',
      },
      events: [
        { id: 'e1', time: '0.00s', from: 'kubectl', to: 'apiserver', kind: 'request', label: 'helm install', description: 'Helm이 Traefik의 Deployment, Service, IngressClass, RBAC을 만든다' },
        { id: 'e2', time: '5.0s', from: 'apiserver', to: 'traefik', kind: 'control', label: 'cp에 배치', description: 'nodeSelector와 toleration 때문에 control-plane에만 놓이고 hostPort 80, 443을 연다', apply: { nodes: { traefik: { status: 'running' } }, edges: { 'portmap-traefik': { hidden: false }, 'traefik-api': { hidden: false } } } },
        { id: 'e3', time: '8.0s', from: 'traefik', to: 'apiserver', kind: 'request', label: 'watch Ingress', description: 'Traefik이 Ingress, Service, EndpointSlice를 watch하기 시작한다' },
        { id: 'e4', time: '10s', from: 'curl', to: 'portmap', kind: 'request', label: 'GET :80', description: '맥의 요청이 노드 80번을 거쳐 Traefik에 닿는다' },
        { id: 'e5', time: '10s', from: 'portmap', to: 'traefik', kind: 'request', label: ':8000', description: '맞는 규칙이 없어 Traefik이 404를 돌려준다' },
      ],
    },
    {
      id: 'apps',
      title: '앱 둘 띄우기',
      detail: [
        'http-echo로 foo와 bar 두 앱을 만든다. 각자 Service를 가진다. http-echo는 어떤 경로로 요청이 와도 -text로 받은 글자만 돌려주므로, 응답만 보고 어느 앱에 닿았는지 알 수 있다.',
        'Service는 ClusterIP라 클러스터 밖에서는 바로 부를 수 없다. 다음 단계의 Ingress가 이 Service들을 밖에 연다.',
      ],
      lab: {
        files: [{ path: 'apps.yaml', lang: 'yaml', content: `apiVersion: v1\nkind: Namespace\nmetadata:\n  name: ingress-lab\n---\n${echoApp('foo')}---\n${echoApp('bar')}` }],
        commands: [
          { cmd: 'kubectl apply -f apps.yaml', output: 'namespace/ingress-lab created\ndeployment.apps/foo created\nservice/foo created\ndeployment.apps/bar created\nservice/bar created' },
          { cmd: 'kubectl get pods,svc -n ingress-lab', output: 'NAME                       READY   STATUS    RESTARTS   AGE\npod/bar-5f7c9b8d6c-k2mzx   1/1     Running   0          12s\npod/foo-7d9c6f5b4d-9qwer   1/1     Running   0          12s\n\nNAME          TYPE        CLUSTER-IP      EXTERNAL-IP   PORT(S)   AGE\nservice/bar   ClusterIP   10.96.201.44    <none>        80/TCP    12s\nservice/foo   ClusterIP   10.96.118.230   <none>        80/TCP    12s' },
        ],
        check: '파드 둘이 Running이고 Service 둘이 ClusterIP로 만들어지면 된다',
      },
      events: [
        { id: 'e1', time: '0.00s', from: 'kubectl', to: 'apiserver', kind: 'request', label: 'apply apps', description: 'foo와 bar의 Deployment와 Service를 만든다' },
        { id: 'e2', time: '3.0s', from: 'apiserver', to: 'podFoo', kind: 'control', label: 'foo Running', description: 'foo 파드가 워커에 뜬다', apply: { nodes: { svcFoo: { status: 'idle' }, podFoo: { status: 'running' } }, edges: { 'svcFoo-podFoo': { hidden: false } } } },
        { id: 'e3', time: '3.0s', from: 'apiserver', to: 'podBar', kind: 'control', label: 'bar Running', description: 'bar 파드도 뜬다', apply: { nodes: { svcBar: { status: 'idle' }, podBar: { status: 'running' } }, edges: { 'svcBar-podBar': { hidden: false } } } },
      ],
    },
    {
      id: 'path',
      title: '경로 규칙으로 나누기',
      detail: [
        'Ingress 하나에 규칙 두 개를 적는다. /foo로 시작하는 요청은 Service foo로, /bar는 bar로 보낸다. pathType Prefix는 경로를 / 단위 조각으로 비교한다. /foo와 /foo/abc는 맞지만 /foobar는 맞지 않는다.',
        'Traefik은 규칙의 Service를 찾은 뒤, 그 Service의 EndpointSlice에 있는 파드 IP로 직접 보낸다. 경로는 바꾸지 않고 그대로 넘기지만, http-echo는 경로를 보지 않으니 응답은 foo 또는 bar다. 어느 규칙에도 맞지 않는 /는 404다.',
      ],
      lab: {
        files: [
          {
            path: 'ingress-path.yaml',
            lang: 'yaml',
            content:
              'apiVersion: networking.k8s.io/v1\nkind: Ingress\nmetadata:\n  name: demo\n  namespace: ingress-lab\nspec:\n  ingressClassName: traefik\n  rules:\n  - http:\n      paths:\n      - path: /foo\n        pathType: Prefix\n        backend:\n          service:\n            name: foo\n            port:\n              number: 80\n      - path: /bar\n        pathType: Prefix\n        backend:\n          service:\n            name: bar\n            port:\n              number: 80\n',
          },
        ],
        commands: [
          { cmd: 'kubectl apply -f ingress-path.yaml', output: 'ingress.networking.k8s.io/demo created' },
          { cmd: 'kubectl get ingress -n ingress-lab', output: 'NAME   CLASS     HOSTS   ADDRESS   PORTS   AGE\ndemo   traefik   *                 80      10s' },
          { cmd: 'curl -s http://localhost/foo\ncurl -s http://localhost/bar\ncurl -s http://localhost/foo/abc', output: 'foo\nbar\nfoo' },
          { cmd: 'curl -s http://localhost/foobar', note: '/foo의 Prefix와 맞지 않는다', output: '404 page not found' },
        ],
        check: '/foo와 /foo/abc는 foo, /bar는 bar, /foobar는 404면 된다',
      },
      events: [
        { id: 'e1', time: '0.00s', from: 'kubectl', to: 'apiserver', kind: 'request', label: 'Ingress demo', description: '/foo → foo, /bar → bar 규칙을 만든다', apply: { nodes: { ingress: { status: 'idle', items: [{ id: 'f', label: '/foo → foo', tone: 'new' }, { id: 'b', label: '/bar → bar', tone: 'new' }] } }, edges: { 'api-ingress': { hidden: false } } } },
        { id: 'e2', time: '0.10s', from: 'apiserver', to: 'traefik', kind: 'control', label: '규칙 반영', description: 'watch로 새 Ingress를 받은 Traefik이 라우터를 만든다', apply: { nodes: { traefik: { sublabel: '라우터 2개' } }, edges: { 'traefik-podFoo': { hidden: false }, 'traefik-podBar': { hidden: false } } } },
        { id: 'e3', time: '2.0s', from: 'curl', to: 'traefik', kind: 'request', label: 'GET /foo', description: '맥 :80 → 노드 :80 → Traefik :8000으로 들어온다' },
        { id: 'e4', time: '2.0s', from: 'traefik', to: 'podFoo', kind: 'request', label: '/foo', description: 'Service foo의 엔드포인트인 파드 IP로 바로 보낸다. foo가 돌아온다' },
        { id: 'e5', time: '2.1s', from: 'traefik', to: 'podBar', kind: 'request', label: '/bar', description: '/bar는 bar 파드로 간다' },
        { id: 'e6', time: '2.3s', from: 'traefik', to: 'curl', kind: 'error', label: '/foobar 404', description: '조각 단위로 비교해 /foo와 맞지 않으므로 404를 돌려준다' },
      ],
    },
    {
      id: 'host',
      title: '호스트 규칙으로 나누기',
      detail: [
        '같은 80번 포트로 들어와도 HTTP 요청의 Host 헤더로 갈 곳을 고를 수 있다. foo.lab.local은 foo로, bar.lab.local은 bar로 보내는 Ingress를 하나 더 만든다.',
        '실제 서비스라면 DNS가 두 도메인을 같은 IP로 풀어 준다. 실습에서는 DNS 대신 curl -H로 Host 헤더만 바꿔 보낸다. 브라우저로 보고 싶으면 /etc/hosts에 두 이름을 127.0.0.1로 적는다.',
      ],
      lab: {
        files: [
          {
            path: 'ingress-host.yaml',
            lang: 'yaml',
            content:
              'apiVersion: networking.k8s.io/v1\nkind: Ingress\nmetadata:\n  name: demo-host\n  namespace: ingress-lab\nspec:\n  ingressClassName: traefik\n  rules:\n  - host: foo.lab.local\n    http:\n      paths:\n      - path: /\n        pathType: Prefix\n        backend:\n          service:\n            name: foo\n            port:\n              number: 80\n  - host: bar.lab.local\n    http:\n      paths:\n      - path: /\n        pathType: Prefix\n        backend:\n          service:\n            name: bar\n            port:\n              number: 80\n',
          },
        ],
        commands: [
          { cmd: 'kubectl apply -f ingress-host.yaml', output: 'ingress.networking.k8s.io/demo-host created' },
          { cmd: "curl -s -H 'Host: foo.lab.local' http://localhost/\ncurl -s -H 'Host: bar.lab.local' http://localhost/", output: 'foo\nbar' },
          { cmd: 'kubectl get ingress -n ingress-lab', output: 'NAME        CLASS     HOSTS                         ADDRESS   PORTS   AGE\ndemo        traefik   *                                       80      3m\ndemo-host   traefik   foo.lab.local,bar.lab.local             80      15s' },
        ],
        check: 'Host 헤더만 바꿨는데 foo와 bar가 나뉘어 돌아오면 된다',
      },
      events: [
        { id: 'e1', time: '0.00s', from: 'kubectl', to: 'apiserver', kind: 'request', label: 'Ingress demo-host', description: '호스트 이름으로 나누는 규칙을 더한다', apply: { nodes: { ingress: { items: [{ id: 'f', label: '/foo → foo' }, { id: 'b', label: '/bar → bar' }, { id: 'hf', label: 'foo.lab.local', tone: 'new' }, { id: 'hb', label: 'bar.lab.local', tone: 'new' }] } } } },
        { id: 'e2', time: '0.10s', from: 'apiserver', to: 'traefik', kind: 'control', label: '규칙 반영', description: 'Traefik이 호스트 라우터 두 개를 더한다', apply: { nodes: { traefik: { sublabel: '라우터 4개' } } } },
        { id: 'e3', time: '2.0s', from: 'curl', to: 'traefik', kind: 'request', label: 'Host: foo…', description: '같은 localhost:80이지만 Host 헤더가 foo.lab.local이다' },
        { id: 'e4', time: '2.0s', from: 'traefik', to: 'podFoo', kind: 'request', label: 'foo.lab.local', description: '호스트 규칙에 맞춰 foo로 보낸다' },
        { id: 'e5', time: '2.1s', from: 'traefik', to: 'podBar', kind: 'request', label: 'bar.lab.local', description: 'Host가 bar.lab.local이면 bar로 간다' },
      ],
    },
    {
      id: 'gateway',
      title: 'Ingress 다음: Gateway API',
      detail: [
        'Ingress는 호스트와 경로 정도만 표준으로 정하고, 헤더 매칭이나 가중치 분배 같은 기능은 컨트롤러마다 다른 annotation에 맡겼다. 그래서 컨트롤러를 바꾸면 annotation을 다시 써야 했다.',
        'Gateway API는 이 기능들을 표준 리소스로 정한다. 인프라 담당은 GatewayClass와 Gateway를, 앱 담당은 HTTPRoute를 맡는 식으로 역할도 나눈다. CRD로 따로 설치하며 지금 버전은 v1.7.0이다. Traefik은 values에 providers.kubernetesGateway.enabled: true를 넣으면 Gateway API 구현체로도 동작한다. 이 클러스터에는 아직 Gateway API CRD가 없다.',
      ],
      note: 'Ingress API는 사라지지 않지만 새 기능은 더 들어오지 않는다. 새로 설계하는 서비스라면 Gateway API를 먼저 검토한다.',
      lab: {
        commands: [
          { cmd: 'kubectl get ingress -A', note: '지금 클러스터의 Ingress를 모두 본다' },
          { cmd: 'kubectl api-resources --api-group=gateway.networking.k8s.io', note: 'Gateway API CRD가 설치돼 있으면 Gateway, HTTPRoute 등이 나온다' },
        ],
        check: 'api-resources 결과에 리소스가 하나도 없으면, 이 클러스터에는 Gateway API가 아직 설치되지 않은 것이다',
      },
      events: [
        { id: 'e1', time: '0.00s', from: 'kubectl', to: 'apiserver', kind: 'request', label: 'api-resources', description: 'gateway.networking.k8s.io 그룹의 리소스가 있는지 묻는다' },
        { id: 'e2', time: '0.05s', from: 'apiserver', to: 'kubectl', kind: 'response', label: '없음', description: 'Gateway API CRD가 설치되지 않아 아무것도 돌아오지 않는다' },
      ],
    },
  ],
  summary: {
    points: [
      'Ingress는 HTTP 규칙일 뿐이고, Ingress 컨트롤러가 규칙을 watch해 실제 트래픽을 나눈다.',
      'ingress-nginx는 2026년 3월 유지보수가 끝나 저장소가 archived됐다. 유지되는 컨트롤러나 Gateway API로 옮긴다.',
      'kind에서는 extraPortMappings(맥 → 노드)와 hostPort(노드 → 컨트롤러)를 이어 localhost로 Ingress를 쓴다.',
      'pathType Prefix는 / 단위 조각으로 비교한다. 호스트 규칙은 Host 헤더로 나눈다.',
      'Gateway API(v1.7.0)는 Ingress의 annotation 기능들을 표준 리소스로 정한 다음 세대 API다.',
    ],
    commands: ['kubectl get ingressclass', 'kubectl get ingress -A', "curl -s -H 'Host: <호스트>' http://localhost/<경로>", 'helm list -n traefik'],
  },
}

export default lesson
