import type { Lesson, NodeItem } from '../types'

const chip = (id: string, label: string, tone: NodeItem['tone'] = 'default'): NodeItem => ({ id, label, tone })

const COUNT = `for i in $(seq 1 20); do kubectl -n bookinfo exec deploy/ratings-v1 -c ratings -- curl -s reviews:9080/reviews/0 | grep -o 'reviews-v[0-9]'; done | sort | uniq -c`

const vs = (v1: number, v3: number) =>
  `apiVersion: networking.istio.io/v1\nkind: VirtualService\nmetadata:\n  name: reviews\nspec:\n  hosts:\n  - reviews\n  http:\n  - route:\n    - destination:\n        host: reviews\n        subset: v1\n      weight: ${v1}\n    - destination:\n        host: reviews\n        subset: v3\n      weight: ${v3}\n`

const lesson: Lesson = {
  id: 'lab-26-ingress-canary',
  category: 'lab',
  order: 26,
  section: 'Part4. Istio 확장 패턴',
  title: 'Ingress Gateway 외부 노출과 카나리',
  subtitle: 'kind에서 Ingress Gateway를 내 PC 브라우저로 열고, 가중치로 reviews v3을 10% → 50% → 100%로 늘리는 카나리 배포를 한다',
  related: ['k8s-ingress', 'cicd-deploy-strategies', 'k8s-rolling-update', 'nginx-load-balancing'],
  lab: {
    prerequisites: [
      '25장 완료: bookinfo 네임스페이스에 DestinationRule reviews(v1·v2·v3), Gateway bookinfo-gateway, VirtualService bookinfo',
      '새 터미널이면 source ~/k8s-lab/23-istio-manifests/env.sh',
      '터미널 창 2개 (하나는 port-forward를 띄워 둔다)',
    ],
    cleanup: ['# port-forward 터미널은 27–28장에서도 계속 쓰므로 켜 둔다 (28장을 마치면 Ctrl+C로 끈다)', '# 27장에서 이어서 쓴다. 카나리 이전으로 되돌리려면:', 'kubectl -n bookinfo apply -f ~/k8s-lab/25-gateway-virtualservice/virtual-service-reviews-v1.yaml'],
  },
  nodes: [
    { id: 'browser', label: '내 브라우저', kind: 'client', x: 100, y: 110, w: 160, sublabel: 'localhost:8080' },
    { id: 'pf', label: 'port-forward', kind: 'client', x: 100, y: 300, w: 170, sublabel: 'kubectl', status: 'hidden' },
    { id: 'api', label: 'API 서버', kind: 'apiserver', x: 360, y: 110, w: 160 },
    { id: 'svc', label: 'GW Service', kind: 'service', x: 620, y: 110, w: 200, sublabel: 'LoadBalancer · <pending>' },
    { id: 'igw', label: 'Ingress GW', kind: 'proxy', x: 360, y: 300, w: 170, sublabel: 'Envoy :8080' },
    { id: 'pp', label: 'productpage', kind: 'pod', x: 360, y: 480, w: 170, sublabel: '+ Envoy' },
    { id: 'rules', label: 'VS reviews', kind: 'config', x: 880, y: 110, w: 180, sublabel: 'v1 100', items: [chip('w1', 'v1 100')] },
    { id: 'v1', label: 'reviews v1', kind: 'pod', x: 700, y: 330, w: 180, sublabel: '별점 없음' },
    { id: 'v3', label: 'reviews v3', kind: 'pod', x: 700, y: 500, w: 180, sublabel: '빨간 별 · 0%' },
  ],
  edges: [
    { id: 'browser-pf', from: 'browser', to: 'pf', hidden: true },
    { id: 'pf-api', from: 'pf', to: 'api', label: 'tunnel', dashed: true, hidden: true },
    { id: 'api-igw', from: 'api', to: 'igw', dashed: true, hidden: true },
    { id: 'svc-igw', from: 'svc', to: 'igw', dashed: true },
    { id: 'igw-pp', from: 'igw', to: 'pp' },
    { id: 'pp-v1', from: 'pp', to: 'v1' },
    { id: 'pp-v3', from: 'pp', to: 'v3', dashed: true },
  ],
  intro: {
    problem:
      '새 버전을 한 번에 모두 바꾸면 문제가 있을 때 모든 사용자가 영향을 받는다. 쿠버네티스 Deployment의 롤링 업데이트는 파드 수 비율로만 나눌 수 있어서, 파드가 3개면 트래픽 10%처럼 세밀하게 나누기 어렵다.',
    why: [
      'Istio는 트래픽 비율을 파드 수와 떼어 낸다. VirtualService의 weight로 v1 90, v3 10처럼 요청을 나누면 파드 수와 상관없이 Envoy가 그 비율로 보낸다. 문제가 없으면 비율을 올리고, 있으면 0으로 되돌린다.',
      'kind에는 LoadBalancer에 외부 IP를 주는 기능이 없어 Ingress Gateway Service의 EXTERNAL-IP가 <pending>으로 남는다. 11장의 80/443 포트 매핑은 control-plane 노드의 hostPort로 들어오는 길인데, 17장에서는 Traefik이 그 포트를 썼다. 17장 정리로 Traefik을 지웠다면 비어 있지만, Istio 게이트웨이를 거기에 붙이려면 게이트웨이 파드를 control-plane에 hostPort로 고정하도록 설치를 바꿔야 하고 Traefik을 다시 깔면 충돌한다. 그래서 이 장은 설치를 건드리지 않고 어느 상태에서나 되는 kubectl port-forward로 게이트웨이를 내 PC의 8080 포트에 연결한다.',
    ],
    goals: ['kind에서 EXTERNAL-IP가 <pending>인 이유', 'port-forward로 게이트웨이 열기', 'weight 90/10 카나리', '50/50, 100으로 올리기', '롤백은 weight를 되돌리는 것'],
  },
  steps: [
    {
      id: 'svc',
      title: 'kind에서는 외부 IP가 없다',
      detail: [
        'demo 프로필의 Ingress Gateway Service는 LoadBalancer 타입이다. 클라우드라면 로드밸런서가 붙어 EXTERNAL-IP가 생기지만, kind에는 그런 기능이 기본으로 없다.',
        '그래서 EXTERNAL-IP는 <pending>으로 남는다. NodePort는 할당되지만 kind 노드는 Docker 컨테이너라, 11장에서 매핑한 80/443 외의 포트는 내 PC에서 바로 닿지 않는다.',
      ],
      lab: {
        commands: [
          {
            cmd: 'kubectl -n istio-system get service istio-ingressgateway',
            note: 'TYPE과 EXTERNAL-IP를 본다',
            output: 'NAME                   TYPE           CLUSTER-IP     EXTERNAL-IP   PORT(S)                                                                      AGE\nistio-ingressgateway   LoadBalancer   10.96.183.42   <pending>     15021:31862/TCP,80:30481/TCP,443:32176/TCP,31400:30957/TCP,15443:31215/TCP   1h',
          },
        ],
        check: 'TYPE이 LoadBalancer이고 EXTERNAL-IP가 <pending>이면 이 장의 설명대로다. 포트 번호와 IP는 매번 다르다.',
      },
      events: [
        { id: 'e1', time: '0.0s', from: 'browser', to: 'svc', kind: 'error', label: '외부 IP 없음', description: '외부 IP가 <pending>이라 브라우저가 게이트웨이에 닿을 주소가 없다' },
        { id: 'e2', time: '0.1s', from: 'svc', to: 'igw', kind: 'control', label: 'ClusterIP만', description: '클러스터 안에서는 Service가 게이트웨이 파드로 잘 연결된다' },
      ],
    },
    {
      id: 'forward',
      title: 'port-forward로 게이트웨이 열기',
      detail: [
        'kubectl port-forward는 API 서버를 거치는 터널로 내 PC의 8080 포트를 게이트웨이 파드에 잇는다. Service 포트 80은 게이트웨이 컨테이너의 8080 포트로 이어진다.',
        '터널로 들어온 요청은 게이트웨이 Envoy가 받아 25장의 Gateway·VirtualService 규칙대로 productpage로 보낸다. port-forward는 띄워 둔 동안만 동작한다.',
      ],
      lab: {
        commands: [
          {
            cmd: 'kubectl -n istio-system port-forward service/istio-ingressgateway 8080:80',
            note: '첫 번째 터미널: 띄워 둔다',
            output: 'Forwarding from 127.0.0.1:8080 -> 8080\nForwarding from [::1]:8080 -> 8080',
          },
          { cmd: 'curl -s http://localhost:8080/productpage | grep -o "<title>.*</title>"', note: '두 번째 터미널: 게이트웨이를 거쳐 불러 본다', output: '<title>Simple Bookstore App</title>' },
        ],
        check: '브라우저에서 http://localhost:8080/productpage 가 열리고 리뷰에 별점이 없으면(v1) 된다.',
      },
      enter: { nodes: { pf: { status: 'idle' } }, edges: { 'browser-pf': { hidden: false }, 'pf-api': { hidden: false }, 'api-igw': { hidden: false } } },
      events: [
        { id: 'e1', time: '0.0s', from: 'browser', to: 'pf', kind: 'request', label: 'GET /productpage', description: '브라우저가 localhost:8080으로 요청한다', apply: { nodes: { pf: { status: 'active' } } } },
        { id: 'e2', time: '0.01s', from: 'pf', to: 'api', kind: 'request', label: 'tunnel', description: 'kubectl이 API 서버를 거쳐 게이트웨이 파드로 터널을 연다' },
        { id: 'e3', time: '0.02s', from: 'api', to: 'igw', kind: 'request', label: ':8080', description: '게이트웨이 Envoy가 요청을 받는다', apply: { nodes: { igw: { status: 'active' } } } },
        { id: 'e4', time: '0.03s', from: 'igw', to: 'pp', kind: 'request', label: 'VS bookinfo', description: '/productpage 규칙대로 productpage로 보낸다' },
        { id: 'e5', time: '0.05s', from: 'pp', to: 'v1', kind: 'request', label: 'subset v1', description: '25장의 규칙대로 reviews는 v1이 응답한다', apply: { nodes: { pf: { status: 'idle' }, igw: { status: 'idle' } } } },
      ],
    },
    {
      id: 'canary10',
      title: 'v3에 10%만 보내기',
      detail: [
        '같은 VirtualService reviews를 weight가 있는 규칙으로 바꾼다. Envoy는 각 weight를 전체 합으로 나눈 비율로 보내므로 합이 꼭 100일 필요는 없지만, 100으로 맞추면 퍼센트로 바로 읽힌다.',
        'Envoy는 요청마다 이 비율로 subset을 고른다. reviews v3 파드가 몇 개든 상관없이 10%다.',
      ],
      lab: {
        files: [{ path: 'virtual-service-reviews-90-10.yaml', lang: 'yaml', content: vs(90, 10) }],
        commands: [
          { cmd: 'cd ~/k8s-lab/26-ingress-canary', note: '위 파일을 이 폴더에 저장한다' },
          { cmd: 'kubectl -n bookinfo apply -f virtual-service-reviews-90-10.yaml', output: 'virtualservice.networking.istio.io/reviews configured' },
          { cmd: COUNT, note: '20번 불러 비율을 본다', output: '     18 reviews-v1\n      2 reviews-v3' },
        ],
        check: '대부분 v1이고 v3이 1–4번쯤 섞이면 된다. 표본이 작아 정확히 10%가 나오지는 않는다. 브라우저를 여러 번 새로 고치면 가끔 빨간 별이 보인다.',
      },
      events: [
        { id: 'e1', time: '0.0s', from: 'rules', to: 'rules', kind: 'command', label: 'weight 90/10', description: 'VirtualService reviews를 90:10 규칙으로 바꾼다', apply: { nodes: { rules: { sublabel: 'v1 90 · v3 10', items: [chip('w1', 'v1 90'), chip('w3', 'v3 10', 'new')] } } } },
        { id: 'e2', time: '0.1s', from: 'pp', to: 'v1', kind: 'request', label: '90%', description: '대부분의 요청은 v1으로 간다' },
        { id: 'e3', time: '0.2s', from: 'pp', to: 'v3', kind: 'request', label: '10%', description: '열 번에 한 번꼴로 v3이 응답한다', apply: { nodes: { v3: { status: 'active', sublabel: '빨간 별 · 10%' } } } },
      ],
    },
    {
      id: 'canary50',
      title: '50%로 올리고 100%로 끝내기',
      detail: [
        '오류율과 지연을 지켜보다 문제가 없으면 50:50으로 올리고, 마지막에 v3 100으로 바꾼다. 매번 VirtualService 하나만 고치면 되고 파드는 그대로다.',
        '문제가 보이면 같은 방법으로 v1 100으로 되돌린다. 이 단계별 전환을 자동으로 해 주는 도구가 Argo Rollouts나 Flagger다.',
      ],
      lab: {
        files: [
          { path: 'virtual-service-reviews-50-50.yaml', lang: 'yaml', content: vs(50, 50) },
          { path: 'virtual-service-reviews-v3.yaml', lang: 'yaml', content: vs(0, 100) },
        ],
        commands: [
          { cmd: 'kubectl -n bookinfo apply -f virtual-service-reviews-50-50.yaml', output: 'virtualservice.networking.istio.io/reviews configured' },
          { cmd: COUNT, output: '     11 reviews-v1\n      9 reviews-v3' },
          { cmd: 'kubectl -n bookinfo apply -f virtual-service-reviews-v3.yaml', note: '카나리를 마친다', output: 'virtualservice.networking.istio.io/reviews configured' },
          { cmd: COUNT, output: '     20 reviews-v3' },
        ],
        check: '50:50에서는 둘이 비슷하게 섞이고, 마지막에는 20번 모두 reviews-v3이면 된다.',
      },
      events: [
        { id: 'e1', time: '0.0s', from: 'rules', to: 'rules', kind: 'command', label: 'weight 50/50', description: '비율을 반반으로 올린다', apply: { nodes: { rules: { sublabel: 'v1 50 · v3 50', items: [chip('w1', 'v1 50'), chip('w3', 'v3 50', 'new')] }, v3: { sublabel: '빨간 별 · 50%' } } } },
        { id: 'e2', time: '0.1s', from: 'pp', to: 'v3', kind: 'request', label: '50%', description: '절반이 v3으로 간다' },
        {
          id: 'e3',
          time: '5m',
          from: 'rules',
          to: 'rules',
          kind: 'command',
          label: 'v3 100',
          description: '문제가 없어 v3으로 모두 옮긴다',
          apply: { nodes: { rules: { sublabel: 'v3 100', items: [chip('w1', 'v1 0', 'expired'), chip('w3', 'v3 100', 'new')] }, v1: { sublabel: '요청 없음' }, v3: { sublabel: '빨간 별 · 100%' } } },
        },
        { id: 'e4', time: '5m', from: 'pp', to: 'v3', kind: 'request', label: '100%', description: '모든 요청이 v3으로 간다', apply: { nodes: { v3: { status: 'idle' } } } },
      ],
    },
  ],
  summary: {
    points: [
      'kind에는 LoadBalancer 외부 IP가 없어 Ingress Gateway의 EXTERNAL-IP가 <pending>으로 남는다.',
      'kubectl port-forward service/istio-ingressgateway 8080:80으로 내 PC에서 게이트웨이를 거쳐 메시에 들어갈 수 있다.',
      'VirtualService의 weight는 파드 수와 상관없이 요청 비율을 정한다. 90/10 → 50/50 → 100으로 올리는 것이 카나리다.',
      '롤백은 weight를 v1 100으로 되돌리는 것이고, 단계 전환 자동화는 Argo Rollouts나 Flagger가 한다.',
    ],
    commands: ['kubectl -n istio-system get service istio-ingressgateway', 'kubectl -n istio-system port-forward service/istio-ingressgateway 8080:80', 'kubectl -n bookinfo apply -f virtual-service-reviews-90-10.yaml'],
  },
}

export default lesson
