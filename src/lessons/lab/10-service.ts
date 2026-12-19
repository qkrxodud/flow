import type { Lesson, NodeItem } from '../types'

// whoami Pod 칩. 이름 끝 5글자와 Pod IP를 같이 보여 준다.
const pods = (...list: [string, string, 'new'?][]): NodeItem[] => list.map(([n, ip, tone]) => ({ id: n, label: `${n} ${ip}`, tone }))
const three = pods(['2kq7x', '10.1.0.20'], ['8mdzc', '10.1.0.21'], ['r5wfb', '10.1.0.22'])

const lesson: Lesson = {
  id: 'lab-10-service',
  category: 'lab',
  order: 10,
  section: 'Part1. 핵심 오브젝트',
  title: 'Service',
  subtitle: '바뀌는 Pod IP 대신 고정된 이름과 IP로 Pod 묶음을 부르고, 맥에서도 접속해 본다',
  related: ['k8s-service', 'k8s-deployment-selfheal', 'k8s-ingress'],
  intro: {
    problem: 'Deployment의 Pod는 지워지고 다시 생길 때마다 IP가 바뀐다. 다른 앱이 Pod IP를 적어 두고 부르면 Pod가 바뀌는 순간 연결이 끊긴다.',
    why: [
      'Service는 라벨 셀렉터로 Pod 묶음을 고르고, 바뀌지 않는 이름과 ClusterIP를 준다. EndpointSlice 컨트롤러가 준비된 Pod IP 목록을 계속 갱신하고, 각 노드의 kube-proxy가 ClusterIP로 온 연결을 그중 하나로 보낸다.',
      'NodePort 타입은 노드 포트를 열어 클러스터 밖에서 들어오게 한다. Docker Desktop은 NodePort를 맥의 localhost로 이어 준다.',
      '이 장은 Docker Desktop 4.103.0의 내장 쿠버네티스, traefik/whoami:v1.12.0(응답에 Pod 이름을 찍는 작은 웹 서버), busybox:1.38을 쓴다.',
    ],
    goals: [
      'Service를 만들면 ClusterIP와 EndpointSlice가 생긴다',
      'CoreDNS가 Service 이름을 ClusterIP로 풀어 준다',
      '같은 주소로 부를 때마다 다른 Pod가 응답한다',
      'Pod 수가 바뀌면 엔드포인트가 따라 바뀐다',
      'NodePort와 port-forward로 맥에서 접속한다',
    ],
  },
  lab: {
    prerequisites: ['5장: Docker Desktop에서 Kubernetes 켜기', 'kubectl config use-context docker-desktop', '맥의 30080 포트가 비어 있을 것'],
    cleanup: ['kubectl delete -f ~/k8s-lab/10-service/ --ignore-not-found', 'kubectl delete pod tmp --ignore-not-found', 'rm -rf ~/k8s-lab/10-service'],
  },
  nodes: [
    { id: 'mac', label: '내 맥', kind: 'client', x: 110, y: 110, w: 180, sublabel: 'kubectl · curl' },
    { id: 'apiserver', label: 'kube-apiserver', kind: 'apiserver', x: 360, y: 110, w: 200 },
    { id: 'epc', label: 'EndpointSlice', kind: 'controller', x: 640, y: 110, w: 220, sublabel: '컨트롤러 매니저' },
    { id: 'tmp', label: 'tmp Pod', kind: 'pod', x: 110, y: 300, w: 180, sublabel: 'busybox:1.38', status: 'hidden' },
    { id: 'svc', label: 'Service whoami', kind: 'service', x: 380, y: 300, w: 220, sublabel: '아직 없음', status: 'hidden', items: [] },
    { id: 'dns', label: 'CoreDNS', kind: 'pod', x: 110, y: 490, w: 180, sublabel: '10.96.0.10' },
    { id: 'kproxy', label: 'kube-proxy', kind: 'proxy', x: 380, y: 490, w: 220, sublabel: 'iptables 규칙' },
    { id: 'pods', label: 'whoami Pod', kind: 'node', x: 790, y: 400, w: 300, h: 200, sublabel: 'app=whoami', items: [] },
  ],
  edges: [
    { id: 'mac-api', from: 'mac', to: 'apiserver' },
    { id: 'api-epc', from: 'apiserver', to: 'epc' },
    { id: 'tmp-dns', from: 'tmp', to: 'dns', dashed: true },
    { id: 'tmp-svc', from: 'tmp', to: 'svc' },
    { id: 'svc-kproxy', from: 'svc', to: 'kproxy', dashed: true },
    { id: 'kproxy-pods', from: 'kproxy', to: 'pods' },
    { id: 'svc-pods', from: 'svc', to: 'pods', dashed: true },
  ],
  steps: [
    {
      id: 'deploy',
      title: 'whoami Pod 3개 띄우기',
      detail: [
        'whoami는 요청을 받으면 자기 Hostname(Pod 이름)과 IP를 응답에 찍는다. 어느 Pod가 응답했는지 바로 보인다.',
        'Pod IP를 적어 둔다. 다음 단계부터 이 IP를 직접 쓰지 않고 Service로 부른다.',
      ],
      lab: {
        files: [
          {
            path: 'deployment.yaml',
            lang: 'yaml',
            content:
              'apiVersion: apps/v1\nkind: Deployment\nmetadata:\n  name: whoami\nspec:\n  replicas: 3\n  selector:\n    matchLabels:\n      app: whoami\n  template:\n    metadata:\n      labels:\n        app: whoami\n    spec:\n      containers:\n        - name: whoami\n          image: traefik/whoami:v1.12.0\n          ports:\n            - containerPort: 80\n',
          },
        ],
        commands: [
          { cmd: 'mkdir -p ~/k8s-lab/10-service && cd ~/k8s-lab/10-service', note: '위 deployment.yaml을 이 폴더에 저장한다' },
          { cmd: 'kubectl apply -f deployment.yaml', output: 'deployment.apps/whoami created' },
          {
            cmd: 'kubectl get pods -l app=whoami -o wide',
            output:
              'NAME                      READY   STATUS    RESTARTS   AGE   IP          NODE             NOMINATED NODE   READINESS GATES\nwhoami-6d9c7b8f5c-2kq7x   1/1     Running   0          15s   10.1.0.20   docker-desktop   <none>           <none>\nwhoami-6d9c7b8f5c-8mdzc   1/1     Running   0          15s   10.1.0.21   docker-desktop   <none>           <none>\nwhoami-6d9c7b8f5c-r5wfb   1/1     Running   0          15s   10.1.0.22   docker-desktop   <none>           <none>',
          },
        ],
        check: 'Pod 3개가 Running이고 IP가 서로 다르면 성공',
      },
      events: [
        { id: 'e1', time: '0s', from: 'mac', to: 'apiserver', kind: 'command', label: 'apply', description: 'whoami Deployment를 만든다' },
        { id: 'e2', time: '6s', from: 'apiserver', to: 'pods', kind: 'data', label: 'Pod 3개', description: '9장과 같은 흐름으로 Pod 3개가 뜬다', apply: { nodes: { pods: { items: three } } } },
      ],
    },
    {
      id: 'service',
      title: 'Service를 만든다',
      detail: [
        'selector app: whoami가 Service가 고를 Pod다. port는 Service가 받을 포트, targetPort는 Pod의 컨테이너 포트다.',
        'Service를 저장하면 API 서버가 서비스 대역(10.96.0.0/12)에서 ClusterIP를 하나 준다. EndpointSlice 컨트롤러는 셀렉터에 맞는 준비된 Pod IP로 EndpointSlice를 만든다.',
        '노드의 kube-proxy는 Service와 EndpointSlice를 watch해 iptables 규칙을 만든다. ClusterIP는 실제 장치에 붙은 주소가 아니라 이 규칙이 가로채는 가상 주소다.',
      ],
      lab: {
        files: [
          {
            path: 'service.yaml',
            lang: 'yaml',
            content: 'apiVersion: v1\nkind: Service\nmetadata:\n  name: whoami\nspec:\n  selector:\n    app: whoami\n  ports:\n    - port: 80\n      targetPort: 80\n',
          },
        ],
        commands: [
          { cmd: 'kubectl apply -f service.yaml', output: 'service/whoami created' },
          {
            cmd: 'kubectl get service',
            note: 'kubernetes는 API 서버용 기본 Service다',
            output: 'NAME         TYPE        CLUSTER-IP      EXTERNAL-IP   PORT(S)   AGE\nkubernetes   ClusterIP   10.96.0.1       <none>        443/TCP   2d\nwhoami       ClusterIP   10.108.27.135   <none>        80/TCP    5s',
          },
        ],
        check: 'whoami의 TYPE이 ClusterIP이고 CLUSTER-IP가 있으면 성공. IP 값은 다를 수 있다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'mac', to: 'apiserver', kind: 'command', label: 'apply', description: 'Service whoami를 저장한다' },
        {
          id: 'e2',
          time: '0s',
          from: 'apiserver',
          to: 'svc',
          kind: 'data',
          label: 'ClusterIP 할당',
          description: '서비스 대역에서 10.108.27.135를 준다',
          apply: { nodes: { svc: { status: 'idle', sublabel: '10.108.27.135:80' } } },
        },
        { id: 'e3', time: '0s', from: 'apiserver', to: 'epc', kind: 'data', label: '새 Service', description: 'EndpointSlice 컨트롤러가 watch로 받는다' },
        {
          id: 'e4',
          time: '1s',
          from: 'epc',
          to: 'svc',
          kind: 'data',
          label: 'EndpointSlice',
          description: 'app=whoami이고 준비된 Pod 3개의 IP를 담는다',
          apply: { nodes: { svc: { items: [{ id: 'ep', label: '엔드포인트 3개', tone: 'new' }] } } },
        },
        {
          id: 'e5',
          time: '1s',
          from: 'svc',
          to: 'kproxy',
          kind: 'control',
          label: '규칙 생성',
          description: 'kube-proxy가 10.108.27.135:80을 Pod 3개로 나누는 iptables 규칙을 만든다',
          apply: { nodes: { kproxy: { status: 'active' } } },
        },
      ],
    },
    {
      id: 'endpoints',
      title: 'EndpointSlice 확인',
      detail: [
        'EndpointSlice는 Service 이름을 라벨 kubernetes.io/service-name으로 달고 있다. ENDPOINTS 열이 앞 단계에서 본 Pod IP와 같다.',
        'readiness가 실패한 Pod는 목록에 남지만 ready=false가 되어 트래픽을 받지 않는다.',
      ],
      lab: {
        commands: [
          {
            cmd: 'kubectl get endpointslices -l kubernetes.io/service-name=whoami',
            output: 'NAME           ADDRESSTYPE   PORTS   ENDPOINTS                         AGE\nwhoami-8kz2d   IPv4          80      10.1.0.20,10.1.0.21,10.1.0.22   30s',
          },
          { cmd: 'kubectl describe service whoami | grep -E "IP:|Endpoints"', output: 'IP:                       10.108.27.135\nEndpoints:                10.1.0.20:80,10.1.0.21:80,10.1.0.22:80' },
        ],
        check: 'ENDPOINTS에 Pod IP 3개가 보이면 성공',
      },
      events: [
        { id: 'e1', time: '0s', from: 'mac', to: 'apiserver', kind: 'request', label: 'get eps', description: 'EndpointSlice를 조회한다' },
        { id: 'e2', time: '0s', from: 'svc', to: 'pods', kind: 'data', label: 'IP 3개', description: '엔드포인트가 Pod 3개의 IP와 포트 80을 가리킨다', apply: { nodes: { kproxy: { status: 'idle' } } } },
      ],
    },
    {
      id: 'call',
      title: '클러스터 안에서 이름으로 부르기',
      detail: [
        'busybox Pod tmp를 띄워 클러스터 안에서 요청을 보낸다. Pod의 /etc/resolv.conf는 CoreDNS(10.96.0.10)를 가리키고 검색 도메인에 default.svc.cluster.local이 있다. 그래서 whoami만 써도 풀린다.',
        'CoreDNS가 whoami.default.svc.cluster.local을 ClusterIP로 답한다. tmp가 ClusterIP로 연결하면 노드의 iptables 규칙이 목적지를 Pod IP 하나로 바꾼다(DNAT). 연결마다 무작위로 고르므로 응답하는 Pod가 바뀐다.',
      ],
      lab: {
        commands: [
          { cmd: 'kubectl run tmp --image=busybox:1.38 --restart=Never -- sleep 3600', note: '요청을 보낼 Pod를 하나 띄운다', output: 'pod/tmp created' },
          {
            cmd: 'kubectl exec tmp -- nslookup whoami.default.svc.cluster.local',
            output: 'Server:\t\t10.96.0.10\nAddress:\t10.96.0.10:53\n\nName:\twhoami.default.svc.cluster.local\nAddress: 10.108.27.135',
          },
          { cmd: 'for i in 1 2 3 4 5 6; do kubectl exec tmp -- wget -qO- http://whoami | grep Hostname; done', note: '여섯 번 불러 Hostname만 본다', output: 'Hostname: whoami-6d9c7b8f5c-8mdzc\nHostname: whoami-6d9c7b8f5c-2kq7x\nHostname: whoami-6d9c7b8f5c-2kq7x\nHostname: whoami-6d9c7b8f5c-r5wfb\nHostname: whoami-6d9c7b8f5c-8mdzc\nHostname: whoami-6d9c7b8f5c-r5wfb' },
        ],
        check: 'Hostname이 두 가지 이상 섞여 나오면 성공. 순서는 매번 다르다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'mac', to: 'apiserver', kind: 'command', label: 'run tmp', description: 'busybox Pod tmp를 띄운다', apply: { nodes: { tmp: { status: 'running' } } } },
        { id: 'e2', time: '5s', from: 'tmp', to: 'dns', kind: 'request', label: 'whoami?', description: '검색 도메인을 붙여 whoami.default.svc.cluster.local을 묻는다' },
        { id: 'e3', time: '5s', from: 'dns', to: 'tmp', kind: 'response', label: '10.108.27.135', description: 'CoreDNS가 ClusterIP를 답한다' },
        { id: 'e4', time: '5s', from: 'tmp', to: 'svc', kind: 'request', label: 'GET :80', description: 'ClusterIP 10.108.27.135:80으로 연결한다' },
        {
          id: 'e5',
          time: '5s',
          from: 'kproxy',
          to: 'pods',
          kind: 'request',
          label: 'DNAT → 8mdzc',
          description: 'iptables 규칙이 목적지를 10.1.0.21:80으로 바꾼다',
          apply: { nodes: { pods: { items: pods(['2kq7x', '10.1.0.20'], ['8mdzc', '10.1.0.21', 'new'], ['r5wfb', '10.1.0.22']) } } },
        },
        { id: 'e6', time: '5s', from: 'pods', to: 'tmp', kind: 'response', label: 'Hostname', description: 'whoami-6d9c7b8f5c-8mdzc가 응답한다. 다음 연결은 다른 Pod로 갈 수 있다', apply: { nodes: { pods: { items: three } } } },
      ],
    },
    {
      id: 'scale',
      title: 'Pod 수가 바뀌면 엔드포인트도 바뀐다',
      detail: [
        'Pod를 4개로 늘리면 새 Pod가 준비되는 순간 EndpointSlice 컨트롤러가 IP를 추가한다. kube-proxy가 규칙을 고치고, Service 주소는 그대로다.',
        '호출하는 쪽은 아무것도 바꾸지 않는다. 이것이 Service를 두는 이유다.',
      ],
      lab: {
        commands: [
          { cmd: 'kubectl scale deployment whoami --replicas=4', output: 'deployment.apps/whoami scaled' },
          {
            cmd: 'kubectl get endpointslices -l kubernetes.io/service-name=whoami',
            note: '목록이 길면 끝이 + 1 more...로 줄어든다',
            output: 'NAME           ADDRESSTYPE   PORTS   ENDPOINTS                                   AGE\nwhoami-8kz2d   IPv4          80      10.1.0.20,10.1.0.21,10.1.0.22 + 1 more...   3m',
          },
        ],
        check: '엔드포인트가 4개(3개 + 1 more)로 늘면 성공',
      },
      events: [
        { id: 'e1', time: '0s', from: 'mac', to: 'apiserver', kind: 'command', label: 'replicas=4', description: 'Deployment를 4개로 늘린다' },
        {
          id: 'e2',
          time: '3s',
          from: 'apiserver',
          to: 'pods',
          kind: 'data',
          label: 'Pod 추가',
          description: '새 Pod hx4tn이 10.1.0.23으로 뜬다',
          apply: { nodes: { pods: { items: [...three, ...pods(['hx4tn', '10.1.0.23', 'new'])] } } },
        },
        { id: 'e3', time: '3s', from: 'epc', to: 'svc', kind: 'data', label: '+1 엔드포인트', description: '준비된 새 Pod의 IP를 EndpointSlice에 넣는다', apply: { nodes: { svc: { items: [{ id: 'ep', label: '엔드포인트 4개', tone: 'new' }] } } } },
        { id: 'e4', time: '3s', from: 'svc', to: 'kproxy', kind: 'control', label: '규칙 갱신', description: 'kube-proxy가 4개로 나누도록 규칙을 고친다' },
      ],
    },
    {
      id: 'outside',
      title: '맥에서 접속하기: NodePort와 port-forward',
      detail: [
        'ClusterIP는 클러스터 안에서만 쓴다. type을 NodePort로 바꾸면 노드의 30000–32767 중 한 포트가 열린다. 여기서는 30080을 고른다.',
        'Docker Desktop은 노드 포트를 맥의 localhost로 이어 준다. kind 같은 다른 환경에서는 노드 IP나 포트 매핑이 따로 필요하다(11장).',
        'port-forward svc/whoami는 Service가 가리키는 Pod 하나로 터널을 연다. 터널이 붙은 Pod는 하나라서 부하가 나뉘지 않는다.',
      ],
      lab: {
        files: [
          {
            path: 'service-nodeport.yaml',
            lang: 'yaml',
            content: 'apiVersion: v1\nkind: Service\nmetadata:\n  name: whoami\nspec:\n  type: NodePort\n  selector:\n    app: whoami\n  ports:\n    - port: 80\n      targetPort: 80\n      nodePort: 30080\n',
          },
        ],
        commands: [
          { cmd: 'kubectl apply -f service-nodeport.yaml', note: '같은 이름이라 기존 Service의 type이 바뀐다', output: 'service/whoami configured' },
          { cmd: 'kubectl get service whoami', output: 'NAME     TYPE       CLUSTER-IP      EXTERNAL-IP   PORT(S)        AGE\nwhoami   NodePort   10.108.27.135   <none>        80:30080/TCP   6m' },
          { cmd: 'curl -s localhost:30080 | grep Hostname', output: 'Hostname: whoami-6d9c7b8f5c-r5wfb' },
          { cmd: 'kubectl port-forward svc/whoami 8080:80', note: '다른 방법. 이 터미널은 열어 두고 새 터미널에서 curl localhost:8080', output: 'Forwarding from 127.0.0.1:8080 -> 80\nForwarding from [::1]:8080 -> 80' },
        ],
        check: 'curl localhost:30080이 Hostname을 돌려주면 성공',
      },
      events: [
        {
          id: 'e1',
          time: '0s',
          from: 'mac',
          to: 'apiserver',
          kind: 'command',
          label: 'type: NodePort',
          description: 'Service를 NodePort로 바꾼다. ClusterIP는 그대로다',
          apply: { nodes: { svc: { sublabel: 'NodePort 30080' } } },
        },
        { id: 'e2', time: '1s', from: 'svc', to: 'kproxy', kind: 'control', label: ':30080 규칙', description: 'kube-proxy가 노드 포트 30080도 Pod로 보내는 규칙을 더한다' },
        { id: 'e3', time: '5s', from: 'mac', to: 'kproxy', kind: 'request', label: 'localhost:30080', description: 'Docker Desktop이 맥의 30080을 노드로 넘긴다' },
        { id: 'e4', time: '5s', from: 'kproxy', to: 'pods', kind: 'request', label: 'DNAT', description: '규칙이 Pod 하나를 골라 보낸다' },
        { id: 'e5', time: '5s', from: 'pods', to: 'mac', kind: 'response', label: 'Hostname', description: '고른 Pod가 응답한다' },
      ],
    },
  ],
  summary: {
    points: [
      'Service는 라벨 셀렉터로 Pod를 고르고 바뀌지 않는 이름과 ClusterIP를 준다.',
      'EndpointSlice 컨트롤러가 준비된 Pod IP 목록을 갱신하고, kube-proxy가 ClusterIP를 그중 하나로 보내는 규칙을 만든다.',
      '클러스터 안에서는 CoreDNS 덕분에 whoami 또는 whoami.default.svc.cluster.local로 부른다.',
      'Pod가 늘거나 바뀌어도 Service 주소는 그대로다.',
      'NodePort는 30000–32767 포트를 열고, Docker Desktop에서는 localhost로 닿는다.',
    ],
    commands: [
      'kubectl apply -f service.yaml',
      'kubectl get service',
      'kubectl get endpointslices -l kubernetes.io/service-name=whoami',
      'kubectl exec tmp -- wget -qO- http://whoami',
      'kubectl port-forward svc/whoami 8080:80',
    ],
  },
}

export default lesson
