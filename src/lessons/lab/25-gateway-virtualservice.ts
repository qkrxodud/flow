import type { Lesson, NodeItem } from '../types'

const chip = (id: string, label: string, tone: NodeItem['tone'] = 'default'): NodeItem => ({ id, label, tone })

const REVIEWS_CHECK = `for i in $(seq 1 6); do kubectl -n bookinfo exec deploy/ratings-v1 -c ratings -- curl -s reviews:9080/reviews/0 | grep -o 'reviews-v[0-9]'; done | sort | uniq -c`

const lesson: Lesson = {
  id: 'lab-25-gateway-virtualservice',
  category: 'lab',
  order: 25,
  section: 'Part4. Istio 확장 패턴',
  title: 'Gateway·VirtualService·DestinationRule',
  subtitle: '버전 묶음(subset)을 정하는 DestinationRule, 어디로 보낼지 정하는 VirtualService, 메시 입구를 여는 Gateway를 직접 써 본다',
  related: ['k8s-service', 'k8s-ingress', 'nginx-server-location', 'k8s-rolling-update'],
  lab: {
    prerequisites: ['24장 완료: bookinfo 네임스페이스에 사이드카가 붙은 Bookinfo (파드 6개 2/2)', '새 터미널이면 source ~/k8s-lab/23-istio-manifests/env.sh'],
    cleanup: ['# 26장에서 이어서 쓴다. 이 장의 규칙만 지우려면:', 'kubectl -n bookinfo delete -f ~/k8s-lab/25-gateway-virtualservice/'],
  },
  nodes: [
    { id: 'pc', label: '내 터미널', kind: 'client', x: 100, y: 90, w: 150, sublabel: 'kubectl apply' },
    { id: 'api', label: 'API 서버', kind: 'apiserver', x: 340, y: 90, w: 160 },
    { id: 'istiod', label: 'istiod', kind: 'controller', x: 600, y: 90, w: 180, sublabel: '규칙 → Envoy 설정' },
    { id: 'rules', label: 'Istio 리소스', kind: 'config', x: 880, y: 110, w: 190, h: 150, sublabel: 'bookinfo', items: [] },
    { id: 'igw', label: 'Ingress GW', kind: 'proxy', x: 120, y: 330, w: 170, sublabel: 'istio-system' },
    { id: 'client', label: 'ratings', kind: 'pod', x: 120, y: 500, w: 160, sublabel: '호출하는 쪽' },
    { id: 'envoy', label: 'Envoy', kind: 'proxy', x: 380, y: 420, w: 180, sublabel: '나가는 쪽 사이드카' },
    { id: 'pp', label: 'productpage', kind: 'pod', x: 380, y: 260, w: 170 },
    { id: 'v1', label: 'reviews v1', kind: 'pod', x: 700, y: 330, w: 170, sublabel: 'version=v1' },
    { id: 'v2', label: 'reviews v2', kind: 'pod', x: 700, y: 440, w: 170, sublabel: 'version=v2' },
    { id: 'v3', label: 'reviews v3', kind: 'pod', x: 700, y: 550, w: 170, sublabel: 'version=v3' },
  ],
  edges: [
    { id: 'pc-api', from: 'pc', to: 'api' },
    { id: 'api-istiod', from: 'api', to: 'istiod', label: 'watch', dashed: true },
    { id: 'istiod-envoy', from: 'istiod', to: 'envoy', label: 'xDS', dashed: true },
    { id: 'istiod-igw', from: 'istiod', to: 'igw', label: 'xDS', dashed: true },
    { id: 'client-envoy', from: 'client', to: 'envoy' },
    { id: 'envoy-v1', from: 'envoy', to: 'v1' },
    { id: 'envoy-v2', from: 'envoy', to: 'v2' },
    { id: 'envoy-v3', from: 'envoy', to: 'v3' },
    { id: 'igw-pp', from: 'igw', to: 'pp', hidden: true },
  ],
  intro: {
    problem:
      'Kubernetes Service는 라벨이 맞는 파드에 요청을 고르게 나눌 뿐이다. reviews v1·v2·v3이 같은 Service 뒤에 있으면 어떤 버전이 응답할지 정할 수 없고, 클러스터 밖에서 들어오는 입구도 따로 필요하다.',
    why: [
      'Istio는 세 가지 리소스로 이것을 나눈다. DestinationRule은 한 서비스의 파드를 라벨로 묶어 subset(v1, v2, v3)이라는 이름을 붙이고 연결 정책을 정한다. VirtualService는 요청을 어느 subset으로 보낼지 규칙을 적는다. Gateway는 Ingress 게이트웨이 Envoy가 어떤 포트와 호스트를 받을지 연다.',
      'istiod는 이 리소스들을 watch하고 Envoy 설정으로 번역해 xDS로 밀어 준다. 실제로 요청을 고르는 것은 호출하는 쪽의 Envoy다. 이 장의 API 버전은 networking.istio.io/v1이다.',
    ],
    goals: ['규칙이 없을 때 v1·v2·v3이 섞이는 모습', 'DestinationRule의 subset', 'VirtualService로 v1에 고정하기', 'Gateway와 입구용 VirtualService', 'istioctl analyze로 설정 검증'],
  },
  steps: [
    {
      id: 'baseline',
      title: '규칙이 없으면 버전이 섞인다',
      detail: [
        'reviews Service는 app=reviews 라벨만 보므로 v1·v2·v3 파드가 모두 엔드포인트다. 규칙이 없으면 Envoy는 이들 사이에 고르게 나눈다.',
        'reviews의 응답에는 응답한 파드 이름(podname)이 들어 있다. 몇 번 불러서 어떤 버전이 응답하는지 센다.',
      ],
      lab: {
        commands: [{ cmd: REVIEWS_CHECK, note: 'reviews를 6번 불러 응답한 버전을 센다', output: '      2 reviews-v1\n      2 reviews-v2\n      2 reviews-v3' }],
        check: '세 버전이 모두 섞여 나오면 된다. 숫자는 매번 조금씩 다르다.',
      },
      events: [
        { id: 'e1', time: '0.0s', from: 'client', to: 'envoy', kind: 'request', label: 'reviews:9080', description: 'ratings 파드가 reviews를 부르고 사이드카가 가로챈다', apply: { nodes: { envoy: { status: 'active' } } } },
        { id: 'e2', time: '0.01s', from: 'envoy', to: 'v1', kind: 'request', label: '1번째', description: '규칙이 없어 엔드포인트 중 하나를 고른다' },
        { id: 'e3', time: '0.2s', from: 'envoy', to: 'v2', kind: 'request', label: '2번째', description: '다음 요청은 다른 버전으로 갈 수 있다' },
        { id: 'e4', time: '0.4s', from: 'envoy', to: 'v3', kind: 'request', label: '3번째', description: 'v3도 섞여 응답한다', apply: { nodes: { envoy: { status: 'idle' } } } },
      ],
    },
    {
      id: 'dr',
      title: 'DestinationRule로 subset 정의',
      detail: [
        'subset은 같은 서비스 안에서 파드를 라벨로 나눈 묶음이다. Bookinfo의 reviews 파드는 version 라벨로 v1·v2·v3을 구분한다.',
        'DestinationRule만으로는 라우팅이 바뀌지 않는다. VirtualService가 subset 이름을 가리킬 때 비로소 쓰인다.',
      ],
      lab: {
        files: [
          {
            path: 'destination-rule-reviews.yaml',
            lang: 'yaml',
            content:
              'apiVersion: networking.istio.io/v1\nkind: DestinationRule\nmetadata:\n  name: reviews\nspec:\n  host: reviews\n  subsets:\n  - name: v1\n    labels:\n      version: v1\n  - name: v2\n    labels:\n      version: v2\n  - name: v3\n    labels:\n      version: v3\n',
          },
        ],
        commands: [
          { cmd: 'cd ~/k8s-lab/25-gateway-virtualservice', note: '위 파일을 이 폴더에 저장한다' },
          { cmd: 'kubectl -n bookinfo apply -f destination-rule-reviews.yaml', output: 'destinationrule.networking.istio.io/reviews created' },
          { cmd: 'kubectl -n bookinfo get destinationrule', output: 'NAME      HOST      AGE\nreviews   reviews   5s' },
        ],
        check: 'destinationrule reviews가 HOST reviews로 보이면 된다.',
      },
      events: [
        { id: 'e1', time: '0.0s', from: 'pc', to: 'api', kind: 'command', label: 'apply DR', description: 'DestinationRule reviews를 만든다', apply: { nodes: { rules: { items: [chip('dr', 'DR reviews: v1 v2 v3', 'new')] } } } },
        { id: 'e2', time: '0.1s', from: 'api', to: 'istiod', kind: 'data', label: 'watch', description: 'istiod가 새 DestinationRule을 받는다', apply: { nodes: { istiod: { status: 'active' } } } },
        { id: 'e3', time: '0.2s', from: 'istiod', to: 'envoy', kind: 'data', label: 'CDS', description: 'subset마다 Envoy 클러스터(outbound|9080|v1|reviews…)를 만들어 내려 준다', apply: { nodes: { istiod: { status: 'idle' } } } },
      ],
    },
    {
      id: 'vs',
      title: 'VirtualService로 v1에 고정',
      detail: [
        'VirtualService의 hosts는 이 규칙을 적용할 호출 대상이고, http 아래 route가 보낼 곳이다. 여기서는 reviews로 가는 모든 요청을 subset v1으로 보낸다.',
        '규칙은 호출하는 쪽 Envoy에 적용된다. 그래서 ratings 파드에서 불러도, productpage에서 불러도 v1만 응답한다.',
      ],
      lab: {
        files: [
          {
            path: 'virtual-service-reviews-v1.yaml',
            lang: 'yaml',
            content: 'apiVersion: networking.istio.io/v1\nkind: VirtualService\nmetadata:\n  name: reviews\nspec:\n  hosts:\n  - reviews\n  http:\n  - route:\n    - destination:\n        host: reviews\n        subset: v1\n',
          },
        ],
        commands: [
          { cmd: 'kubectl -n bookinfo apply -f virtual-service-reviews-v1.yaml', output: 'virtualservice.networking.istio.io/reviews created' },
          { cmd: REVIEWS_CHECK, note: '다시 6번 불러 본다', output: '      6 reviews-v1' },
        ],
        check: '6번 모두 reviews-v1이면 된다. 적용 직후 한두 번은 섞일 수 있으니 몇 초 뒤 다시 해 본다.',
      },
      events: [
        { id: 'e1', time: '0.0s', from: 'pc', to: 'api', kind: 'command', label: 'apply VS', description: 'VirtualService reviews를 만든다', apply: { nodes: { rules: { items: [chip('dr', 'DR reviews: v1 v2 v3'), chip('vs', 'VS reviews → v1', 'new')] } } } },
        { id: 'e2', time: '0.1s', from: 'istiod', to: 'envoy', kind: 'data', label: 'RDS', description: 'reviews 라우트가 v1 클러스터만 가리키도록 바뀐 설정이 내려간다' },
        { id: 'e3', time: '1s', from: 'client', to: 'envoy', kind: 'request', label: 'reviews:9080', description: '같은 호출을 다시 한다', apply: { nodes: { envoy: { status: 'active' } } } },
        { id: 'e4', time: '1.01s', from: 'envoy', to: 'v1', kind: 'request', label: 'subset v1', description: '이제 늘 v1로만 간다', apply: { nodes: { envoy: { status: 'idle' }, v2: { sublabel: '요청 없음' }, v3: { sublabel: '요청 없음' } } } },
      ],
    },
    {
      id: 'gateway',
      title: 'Gateway로 메시 입구 열기',
      detail: [
        '이 실습은 Kubernetes Gateway API(gateway.networking.k8s.io의 Gateway·HTTPRoute) 없이 Istio의 Gateway를 쓴다. 이 Gateway는 selector로 고른 게이트웨이 Envoy(istio: ingressgateway)에 "80번 포트에서 HTTP를 받는다"는 리스너를 연다. 받은 요청을 어디로 보낼지는 gateways 필드로 이 Gateway에 묶인 VirtualService가 정한다.',
        '여기서는 /productpage와 정적 파일 경로를 productpage 서비스로 보낸다. 실제 외부 접속은 26장에서 kind에 맞는 방법으로 연다.',
        'istioctl analyze는 존재하지 않는 subset을 가리키거나 Gateway와 VirtualService가 맞지 않는 실수를 적용 전후에 찾아 준다.',
      ],
      lab: {
        files: [
          {
            path: 'gateway.yaml',
            lang: 'yaml',
            content:
              'apiVersion: networking.istio.io/v1\nkind: Gateway\nmetadata:\n  name: bookinfo-gateway\nspec:\n  selector:\n    istio: ingressgateway\n  servers:\n  - port:\n      number: 80\n      name: http\n      protocol: HTTP\n    hosts:\n    - "*"\n---\napiVersion: networking.istio.io/v1\nkind: VirtualService\nmetadata:\n  name: bookinfo\nspec:\n  hosts:\n  - "*"\n  gateways:\n  - bookinfo-gateway\n  http:\n  - match:\n    - uri:\n        exact: /productpage\n    - uri:\n        prefix: /static\n    - uri:\n        exact: /login\n    - uri:\n        exact: /logout\n    - uri:\n        prefix: /api/v1/products\n    route:\n    - destination:\n        host: productpage\n        port:\n          number: 9080\n',
          },
        ],
        commands: [
          { cmd: 'kubectl -n bookinfo apply -f gateway.yaml', output: 'gateway.networking.istio.io/bookinfo-gateway created\nvirtualservice.networking.istio.io/bookinfo created' },
          { cmd: 'istioctl analyze -n bookinfo', note: '설정 실수가 없는지 검증한다', output: '✔ No validation issues found when analyzing namespace: bookinfo.' },
        ],
        check: 'No validation issues found가 나오면 된다.',
      },
      enter: { edges: { 'igw-pp': { hidden: false } } },
      events: [
        {
          id: 'e1',
          time: '0.0s',
          from: 'pc',
          to: 'api',
          kind: 'command',
          label: 'apply gateway',
          description: 'Gateway와 입구용 VirtualService를 만든다',
          apply: { nodes: { rules: { items: [chip('dr', 'DR reviews: v1 v2 v3'), chip('vs', 'VS reviews → v1'), chip('gw', 'GW bookinfo :80', 'new'), chip('vs2', 'VS bookinfo → productpage', 'new')] } } },
        },
        { id: 'e2', time: '0.1s', from: 'istiod', to: 'igw', kind: 'data', label: 'LDS · RDS', description: '게이트웨이 Envoy에 80번 리스너와 /productpage 라우트를 내려 준다', apply: { nodes: { igw: { status: 'active' } } } },
        { id: 'e3', time: '0.2s', from: 'igw', to: 'pp', kind: 'request', label: '/productpage', description: '이제 게이트웨이로 들어온 요청이 productpage로 갈 수 있다', apply: { nodes: { igw: { status: 'idle' } } } },
      ],
    },
  ],
  summary: {
    points: [
      'DestinationRule은 한 서비스의 파드를 라벨로 묶어 subset을 정의하고, 혼자서는 라우팅을 바꾸지 않는다.',
      'VirtualService는 hosts로 대상을, http.route로 보낼 subset을 정한다. 규칙은 호출하는 쪽 Envoy에 적용된다.',
      'Gateway는 게이트웨이 Envoy에 포트·호스트를 열고, gateways로 묶인 VirtualService가 들어온 요청의 행선지를 정한다.',
      'istiod가 이 리소스들을 Envoy 설정(CDS·RDS·LDS)으로 번역해 밀어 주고, istioctl analyze로 실수를 검증한다.',
    ],
    commands: ['kubectl -n bookinfo apply -f destination-rule-reviews.yaml', 'kubectl -n bookinfo apply -f virtual-service-reviews-v1.yaml', 'kubectl -n bookinfo apply -f gateway.yaml', 'istioctl analyze -n bookinfo'],
  },
}

export default lesson
