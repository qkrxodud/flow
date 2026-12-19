import type { Lesson, NodeItem } from '../types'

const chip = (id: string, label: string, tone: NodeItem['tone'] = 'default'): NodeItem => ({ id, label, tone })

const call = (header: string) =>
  `for i in $(seq 1 5); do kubectl -n bookinfo exec deploy/ratings-v1 -c ratings -- curl -s ${header}reviews:9080/reviews/0 | grep -o 'reviews-v[0-9]'; done | sort | uniq -c`

const lesson: Lesson = {
  id: 'lab-27-header-routing',
  category: 'lab',
  order: 27,
  section: 'Part4. Istio 확장 패턴',
  title: '헤더 기반 라우팅',
  subtitle: '요청 헤더(end-user: jason)를 보고 특정 사용자만 reviews v2로 보내, 운영 트래픽에 섞어 새 버전을 시험한다',
  related: ['nginx-server-location', 'k8s-service', 'cicd-deploy-strategies'],
  lab: {
    prerequisites: [
      '25장 완료: DestinationRule reviews(v1·v2·v3)와 Gateway bookinfo-gateway',
      '26장의 port-forward를 띄워 둔 터미널. 꺼져 있으면 kubectl -n istio-system port-forward service/istio-ingressgateway 8080:80 을 다시 띄운다',
      '새 터미널이면 source ~/k8s-lab/23-istio-manifests/env.sh',
    ],
    cleanup: ['# 28장에서 jason 규칙과 port-forward를 그대로 이어서 쓴다. 이 장 이전으로 되돌리려면:', 'kubectl -n bookinfo apply -f ~/k8s-lab/25-gateway-virtualservice/virtual-service-reviews-v1.yaml'],
  },
  nodes: [
    { id: 'jason', label: 'jason', kind: 'client', x: 110, y: 110, w: 150, sublabel: 'end-user: jason' },
    { id: 'guest', label: '다른 사용자', kind: 'client', x: 110, y: 300, w: 150, sublabel: '헤더 없음' },
    { id: 'igw', label: 'Ingress GW', kind: 'proxy', x: 330, y: 200, w: 160, sublabel: ':8080' },
    { id: 'pp', label: 'productpage', kind: 'pod', x: 330, y: 420, w: 170, sublabel: '로그인 → 헤더' },
    { id: 'envoy', label: 'Envoy', kind: 'proxy', x: 580, y: 420, w: 170, sublabel: 'productpage 사이드카' },
    { id: 'istiod', label: 'istiod', kind: 'controller', x: 580, y: 110, w: 170 },
    { id: 'rules', label: 'VS reviews', kind: 'config', x: 830, y: 110, w: 190, h: 130, sublabel: '규칙', items: [chip('r1', '모두 → v1')] },
    { id: 'v1', label: 'reviews v1', kind: 'pod', x: 830, y: 360, w: 170, sublabel: '별점 없음' },
    { id: 'v2', label: 'reviews v2', kind: 'pod', x: 830, y: 510, w: 170, sublabel: '검은 별' },
  ],
  edges: [
    { id: 'jason-igw', from: 'jason', to: 'igw' },
    { id: 'guest-igw', from: 'guest', to: 'igw' },
    { id: 'igw-pp', from: 'igw', to: 'pp' },
    { id: 'pp-envoy', from: 'pp', to: 'envoy' },
    { id: 'istiod-envoy', from: 'istiod', to: 'envoy', label: 'RDS', dashed: true },
    { id: 'istiod-rules', from: 'istiod', to: 'rules', label: 'watch', dashed: true },
    { id: 'envoy-v1', from: 'envoy', to: 'v1' },
    { id: 'envoy-v2', from: 'envoy', to: 'v2' },
  ],
  intro: {
    problem:
      '새 버전을 운영 환경에서 시험해 보고 싶지만 비율로 나누면 아무 사용자나 걸린다. 내부 테스터나 특정 고객만 새 버전을 보게 하려면 요청마다 누구인지 보고 갈라야 한다.',
    why: [
      'VirtualService의 match는 경로뿐 아니라 요청 헤더, 쿼리, 메서드로도 조건을 건다. 조건에 맞는 규칙은 위에서부터 차례로 검사하고, 처음 맞는 규칙이 적용된다. 맨 아래 조건 없는 route가 기본값이다.',
      'Bookinfo의 productpage는 로그인한 사용자 이름을 end-user 헤더에 담아 reviews로 보낸다. 그래서 end-user: jason인 요청만 v2로 보내는 규칙을 걸 수 있다. 헤더 기반 라우팅은 호출 체인의 각 서비스가 헤더를 다음 호출로 넘겨 줄 때만 동작한다.',
    ],
    goals: ['모든 사용자를 v1으로 고정', 'headers.end-user.exact 조건', '규칙 순서와 기본 route', '헤더를 넣고 뺀 호출 비교', '브라우저에서 jason으로 로그인'],
  },
  steps: [
    {
      id: 'all-v1',
      title: '먼저 모두 v1으로',
      detail: [
        '26장에서 v3 100으로 끝났다면 먼저 모두 v1으로 되돌린다. 비교의 기준점을 만든다.',
        '헤더를 넣든 빼든 v1만 응답해야 한다.',
      ],
      lab: {
        commands: [
          { cmd: 'kubectl -n bookinfo apply -f ~/k8s-lab/25-gateway-virtualservice/virtual-service-reviews-v1.yaml', output: 'virtualservice.networking.istio.io/reviews configured' },
          { cmd: call('-H "end-user: jason" '), note: 'jason 헤더를 넣어 5번 부른다', output: '      5 reviews-v1' },
        ],
        check: '헤더가 있어도 5번 모두 reviews-v1이면 된다.',
      },
      events: [
        { id: 'e1', time: '0.0s', from: 'jason', to: 'igw', kind: 'request', label: 'end-user: jason', description: 'jason의 요청도 아직은 구분되지 않는다' },
        { id: 'e2', time: '0.01s', from: 'igw', to: 'pp', kind: 'request', label: '/productpage', description: '게이트웨이가 productpage로 보낸다' },
        { id: 'e3', time: '0.02s', from: 'envoy', to: 'v1', kind: 'request', label: '→ v1', description: '규칙이 "모두 v1"이라 v1이 응답한다' },
      ],
    },
    {
      id: 'rule',
      title: 'jason만 v2로 보내는 규칙',
      detail: [
        'http 아래 첫 규칙은 end-user 헤더가 정확히 jason일 때 v2로 보낸다. 두 번째 규칙에는 match가 없으므로 첫 규칙에 걸리지 않은 나머지 요청이 모두 v1으로 간다.',
        '헤더 비교는 exact 외에 prefix와 regex도 쓸 수 있다. 헤더 이름은 소문자로 쓴다.',
      ],
      lab: {
        files: [
          {
            path: 'virtual-service-reviews-jason-v2.yaml',
            lang: 'yaml',
            content:
              'apiVersion: networking.istio.io/v1\nkind: VirtualService\nmetadata:\n  name: reviews\nspec:\n  hosts:\n  - reviews\n  http:\n  - match:\n    - headers:\n        end-user:\n          exact: jason\n    route:\n    - destination:\n        host: reviews\n        subset: v2\n  - route:\n    - destination:\n        host: reviews\n        subset: v1\n',
          },
        ],
        commands: [
          { cmd: 'cd ~/k8s-lab/27-header-routing', note: '위 파일을 이 폴더에 저장한다' },
          { cmd: 'kubectl -n bookinfo apply -f virtual-service-reviews-jason-v2.yaml', output: 'virtualservice.networking.istio.io/reviews configured' },
        ],
        check: 'configured가 나오면 된다. 다음 단계에서 결과를 비교한다.',
      },
      events: [
        { id: 'e1', time: '0.0s', from: 'istiod', to: 'rules', kind: 'data', label: 'watch', description: 'istiod가 바뀐 VirtualService를 받는다', apply: { nodes: { rules: { items: [chip('r0', 'end-user=jason → v2', 'new'), chip('r1', '나머지 → v1')] } } } },
        { id: 'e2', time: '0.1s', from: 'istiod', to: 'envoy', kind: 'data', label: 'RDS', description: '헤더 조건이 들어간 라우트를 Envoy에 밀어 준다', apply: { nodes: { envoy: { status: 'active' } } } },
        { id: 'e3', time: '0.2s', from: 'envoy', to: 'envoy', kind: 'control', label: '규칙 순서', description: '위에서부터 검사해 처음 맞는 규칙을 쓴다', apply: { nodes: { envoy: { status: 'idle' } } } },
      ],
    },
    {
      id: 'compare',
      title: '헤더를 넣고 빼서 비교',
      detail: [
        '같은 호출을 헤더 없이, 그리고 end-user: jason을 넣어 해 본다. 호출하는 쪽 Envoy가 헤더를 보고 subset을 고른다.',
        '헤더 값이 Jason처럼 대소문자가 다르면 exact에 걸리지 않아 v1으로 간다.',
      ],
      lab: {
        commands: [
          { cmd: call(''), note: '헤더 없이', output: '      5 reviews-v1' },
          { cmd: call('-H "end-user: jason" '), note: 'jason 헤더를 넣어', output: '      5 reviews-v2' },
        ],
        check: '헤더 없이는 모두 v1, jason 헤더가 있으면 모두 v2면 된다.',
      },
      events: [
        { id: 'e1', time: '0.0s', from: 'guest', to: 'igw', kind: 'request', label: '헤더 없음', description: '다른 사용자의 요청이 들어온다' },
        { id: 'e2', time: '0.02s', from: 'envoy', to: 'v1', kind: 'request', label: '기본 route', description: '첫 규칙에 맞지 않아 v1으로 간다' },
        { id: 'e3', time: '0.5s', from: 'jason', to: 'igw', kind: 'request', label: 'end-user: jason', description: 'jason의 요청이 들어온다' },
        { id: 'e4', time: '0.52s', from: 'envoy', to: 'v2', kind: 'request', label: 'match → v2', description: '헤더 조건에 맞아 v2로 간다', apply: { nodes: { v2: { status: 'active' } } } },
      ],
    },
    {
      id: 'browser',
      title: '브라우저에서 jason으로 로그인',
      detail: [
        'productpage 오른쪽 위 Sign in에서 사용자 이름 jason으로 로그인한다(비밀번호는 비워 둬도 된다). productpage는 로그인한 사용자를 end-user 헤더로 reviews 호출에 실어 보낸다.',
        'jason으로 보면 검은 별(v2)이 보이고, 로그아웃하면 별점 없는 v1으로 돌아간다. 같은 페이지를 사용자에 따라 다른 버전으로 보여 주는 것이다.',
      ],
      lab: {
        commands: [{ cmd: 'open http://localhost:8080/productpage', note: 'macOS. Linux는 xdg-open, 아니면 브라우저 주소창에 직접 입력' }],
        check: 'jason으로 로그인하면 리뷰에 검은 별이 보이고, Sign out하면 별이 사라지면 된다.',
      },
      events: [
        { id: 'e1', time: '0.0s', from: 'jason', to: 'igw', kind: 'request', label: 'POST /login', description: 'jason으로 로그인하면 productpage가 세션에 사용자 이름을 담는다' },
        { id: 'e2', time: '1s', from: 'igw', to: 'pp', kind: 'request', label: '/productpage', description: '로그인한 상태로 페이지를 연다' },
        { id: 'e3', time: '1.01s', from: 'pp', to: 'envoy', kind: 'request', label: '+ end-user: jason', description: 'productpage가 reviews 호출에 end-user 헤더를 붙인다' },
        { id: 'e4', time: '1.02s', from: 'envoy', to: 'v2', kind: 'request', label: '→ v2', description: '검은 별이 있는 v2가 응답한다', apply: { nodes: { v2: { status: 'idle' } } } },
      ],
    },
  ],
  summary: {
    points: [
      'VirtualService의 match.headers로 요청 헤더를 보고 subset을 고를 수 있다.',
      'http 규칙은 위에서부터 검사하고 처음 맞는 것이 적용된다. 맨 아래 조건 없는 route가 기본값이다.',
      '헤더 기반 라우팅은 앞 서비스가 헤더를 다음 호출로 넘겨 줄 때만 동작한다. Bookinfo는 로그인 사용자를 end-user로 넘긴다.',
      '특정 사용자만 새 버전을 보게 해 운영 환경에서 안전하게 시험할 수 있다.',
    ],
    commands: ['kubectl -n bookinfo apply -f virtual-service-reviews-jason-v2.yaml', 'kubectl -n bookinfo exec deploy/ratings-v1 -c ratings -- curl -s -H "end-user: jason" reviews:9080/reviews/0'],
  },
}

export default lesson
