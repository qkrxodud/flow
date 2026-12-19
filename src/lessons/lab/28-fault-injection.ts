import type { Lesson, NodeItem } from '../types'

const chip = (id: string, label: string, tone: NodeItem['tone'] = 'default'): NodeItem => ({ id, label, tone })

const ratingsVs = (fault: string, match = true) =>
  `apiVersion: networking.istio.io/v1\nkind: VirtualService\nmetadata:\n  name: ratings\nspec:\n  hosts:\n  - ratings\n  http:\n  - fault:\n${fault}${match ? '    match:\n    - headers:\n        end-user:\n          exact: jason\n' : ''}    route:\n    - destination:\n        host: ratings\n        subset: v1\n${match ? '  - route:\n    - destination:\n        host: ratings\n        subset: v1\n' : ''}`

const lesson: Lesson = {
  id: 'lab-28-fault-injection',
  category: 'lab',
  order: 28,
  section: 'Part4. Istio 확장 패턴',
  title: '카오스 엔지니어링: 장애 주입',
  subtitle: 'Envoy가 일부러 지연과 HTTP 500을 끼워 넣게 해, 서비스가 느린 의존성과 실패한 의존성을 어떻게 견디는지 확인한다',
  related: ['k8s-probes', 'k8s-deployment-selfheal', 'kafka-delivery-semantics'],
  lab: {
    prerequisites: [
      '27장 완료: VirtualService reviews(jason → v2, 나머지 → v1)와 DestinationRule reviews',
      '26장의 port-forward를 띄워 둔 터미널 (localhost:8080). 꺼져 있으면 kubectl -n istio-system port-forward service/istio-ingressgateway 8080:80 을 다시 띄운다',
      '새 터미널이면 source ~/k8s-lab/23-istio-manifests/env.sh',
    ],
    cleanup: ['kubectl -n bookinfo delete virtualservice ratings', '# port-forward 터미널은 이제 Ctrl+C로 꺼도 된다', '# fortio는 29장에서도 쓴다'],
  },
  nodes: [
    { id: 'jason', label: 'jason 브라우저', kind: 'client', x: 110, y: 100, w: 170, sublabel: 'localhost:8080' },
    { id: 'pp', label: 'productpage', kind: 'pod', x: 360, y: 100, w: 190, sublabel: 'reviews 타임아웃 3s×2' },
    { id: 'rv', label: 'reviews v2', kind: 'pod', x: 640, y: 100, w: 190, sublabel: 'ratings 타임아웃 10s' },
    { id: 'rvEnvoy', label: 'Envoy', kind: 'proxy', x: 640, y: 290, w: 190, sublabel: 'reviews 사이드카' },
    { id: 'rt', label: 'ratings v1', kind: 'pod', x: 880, y: 450, w: 180, sublabel: '정상' },
    { id: 'istiod', label: 'istiod', kind: 'controller', x: 360, y: 290, w: 170 },
    { id: 'rules', label: 'VS ratings', kind: 'config', x: 120, y: 300, w: 180, h: 120, sublabel: '장애 규칙', items: [] },
    { id: 'fortio', label: 'fortio', kind: 'client', x: 360, y: 480, w: 170, sublabel: '부하 도구', status: 'hidden' },
    { id: 'ftEnvoy', label: 'Envoy', kind: 'proxy', x: 620, y: 480, w: 170, sublabel: 'fortio 사이드카', status: 'hidden' },
  ],
  edges: [
    { id: 'jason-pp', from: 'jason', to: 'pp' },
    { id: 'pp-rv', from: 'pp', to: 'rv' },
    { id: 'rv-env', from: 'rv', to: 'rvEnvoy' },
    { id: 'env-rt', from: 'rvEnvoy', to: 'rt' },
    { id: 'istiod-env', from: 'istiod', to: 'rvEnvoy', label: 'xDS', dashed: true },
    { id: 'rules-istiod', from: 'rules', to: 'istiod', dashed: true },
    { id: 'fortio-env', from: 'fortio', to: 'ftEnvoy', hidden: true },
    { id: 'ftenv-rt', from: 'ftEnvoy', to: 'rt', hidden: true },
  ],
  intro: {
    problem:
      '서비스는 의존하는 서비스가 느려지거나 실패할 때 무너지기 쉽다. 그런데 그런 상황은 평소에 잘 일어나지 않아서, 타임아웃이나 재시도 설정이 잘못돼 있어도 진짜 장애가 날 때까지 모른다.',
    why: [
      '카오스 엔지니어링은 장애를 일부러 일으켜 시스템이 견디는지 미리 확인하는 방법이다. Istio는 앱 코드나 인프라를 건드리지 않고, VirtualService의 fault로 Envoy가 응답을 늦추거나(delay) 오류를 돌려주게(abort) 할 수 있다.',
      '조건(match)과 비율(percentage)을 함께 쓰면 특정 사용자나 일부 요청에만 장애를 주입할 수 있다. 이 장은 jason에게만 ratings 지연과 500을 주입하고, 마지막에는 fortio로 50% 오류를 만들어 본다.',
    ],
    goals: ['ratings에 7초 지연 주입', '예상과 다른 결과: 숨은 타임아웃 버그', 'HTTP 500 주입과 화면의 대응', 'percentage로 일부 요청만 실패시키기'],
  },
  steps: [
    {
      id: 'prepare',
      title: 'ratings의 subset 준비',
      detail: [
        '장애 규칙은 ratings로 가는 요청에 건다. 규칙이 subset v1을 가리키므로 먼저 DestinationRule ratings를 만든다.',
        '27장의 규칙 덕분에 jason의 요청은 reviews v2로 가고, v2는 ratings를 부른다. 장애는 이 reviews → ratings 구간에서 일어난다.',
      ],
      lab: {
        files: [
          {
            path: 'destination-rule-ratings.yaml',
            lang: 'yaml',
            content: 'apiVersion: networking.istio.io/v1\nkind: DestinationRule\nmetadata:\n  name: ratings\nspec:\n  host: ratings\n  subsets:\n  - name: v1\n    labels:\n      version: v1\n',
          },
        ],
        commands: [
          { cmd: 'cd ~/k8s-lab/28-fault-injection', note: '위 파일을 이 폴더에 저장한다' },
          { cmd: 'kubectl -n bookinfo apply -f destination-rule-ratings.yaml', output: 'destinationrule.networking.istio.io/ratings created' },
          { cmd: 'kubectl -n bookinfo get virtualservice reviews -o jsonpath=\'{.spec.http[0].match[0].headers}\'; echo', note: '27장의 jason 규칙이 남아 있는지 본다', output: '{"end-user":{"exact":"jason"}}' },
        ],
        check: 'destinationrule ratings가 만들어지고, reviews에 end-user jason 조건이 보이면 된다.',
      },
      events: [
        { id: 'e1', time: '0.0s', from: 'jason', to: 'pp', kind: 'request', label: '/productpage', description: 'jason으로 로그인한 요청이 productpage에 온다' },
        { id: 'e2', time: '0.01s', from: 'pp', to: 'rv', kind: 'request', label: 'end-user: jason', description: '27장 규칙대로 reviews v2로 간다' },
        { id: 'e3', time: '0.02s', from: 'rvEnvoy', to: 'rt', kind: 'request', label: 'subset v1', description: 'reviews v2가 ratings를 부른다. 아직은 정상이다' },
      ],
    },
    {
      id: 'delay',
      title: 'jason에게 7초 지연 주입',
      detail: [
        'fault.delay는 Envoy가 요청을 대상에 넘기기 전에 정해진 시간만큼 붙잡아 둔다. percentage 100이면 조건에 맞는 모든 요청이 늦어진다.',
        'reviews가 ratings를 부를 때의 타임아웃은 10초로 코드에 고정돼 있다. 그래서 reviews를 직접 부르면 7초 뒤에 정상 응답이 온다.',
      ],
      lab: {
        files: [{ path: 'virtual-service-ratings-delay.yaml', lang: 'yaml', content: ratingsVs('      delay:\n        fixedDelay: 7s\n        percentage:\n          value: 100\n') }],
        commands: [
          { cmd: 'kubectl -n bookinfo apply -f virtual-service-ratings-delay.yaml', output: 'virtualservice.networking.istio.io/ratings created' },
          {
            cmd: 'kubectl -n bookinfo exec deploy/ratings-v1 -c ratings -- curl -s -o /dev/null -w "%{http_code} %{time_total}s\\n" -H "end-user: jason" reviews:9080/reviews/0',
            note: 'jason 헤더로 reviews를 직접 부르고 걸린 시간을 잰다',
            output: '200 7.041882s',
          },
        ],
        check: '응답 코드 200, 시간이 7초 남짓이면 된다.',
      },
      events: [
        { id: 'e1', time: '0.0s', from: 'rules', to: 'istiod', kind: 'command', label: 'delay 7s', description: 'jason 조건의 7초 지연 규칙을 적용한다', apply: { nodes: { rules: { items: [chip('d', 'jason · delay 7s', 'warn')] } } } },
        { id: 'e2', time: '0.1s', from: 'istiod', to: 'rvEnvoy', kind: 'data', label: 'RDS', description: 'reviews 사이드카에 지연 규칙이 내려간다' },
        { id: 'e3', time: '1s', from: 'rv', to: 'rvEnvoy', kind: 'request', label: 'ratings 호출', description: 'reviews v2가 ratings를 부른다', apply: { nodes: { rvEnvoy: { status: 'active', sublabel: '7초 붙잡는 중' } } } },
        { id: 'e4', time: '8s', from: 'rvEnvoy', to: 'rt', kind: 'request', label: '7초 뒤', description: '7초가 지나서야 ratings로 넘긴다. 10초 타임아웃 안이라 성공한다', apply: { nodes: { rvEnvoy: { status: 'idle', sublabel: 'reviews 사이드카' } } } },
      ],
    },
    {
      id: 'bug',
      title: '브라우저에서는 오류가 난다',
      detail: [
        '같은 상황을 브라우저에서 jason으로 열면 7초 뒤 정상 화면이 아니라, 약 6초 뒤 "Sorry, product reviews are currently unavailable for this book."이 나온다.',
        'productpage가 reviews를 부를 때 타임아웃이 3초이고 한 번 재시도해 모두 6초다. reviews → ratings는 10초를 기다리는데 그 앞 단계가 6초에 포기하는 것이다. 장애 주입으로 서비스 사이 타임아웃이 서로 맞지 않는 버그를 찾았다.',
      ],
      note: '안쪽 호출의 타임아웃은 바깥쪽 호출의 타임아웃보다 짧아야 한다. 그렇지 않으면 안쪽은 성공해도 바깥쪽이 먼저 실패한다.',
      lab: {
        commands: [{ cmd: 'open http://localhost:8080/productpage', note: 'jason으로 로그인한 상태에서 연다 (Linux는 xdg-open)' }],
        check: '약 6초 뒤 리뷰 자리에 "Sorry, product reviews are currently unavailable for this book."이 보이면 이 단계의 설명대로다. 로그아웃하면 바로 정상 화면이 나온다.',
      },
      events: [
        { id: 'e1', time: '0.0s', from: 'jason', to: 'pp', kind: 'request', label: '/productpage', description: 'jason이 페이지를 연다' },
        { id: 'e2', time: '0.01s', from: 'pp', to: 'rv', kind: 'request', label: '3초 타임아웃', description: 'productpage가 reviews를 부른다', apply: { nodes: { rvEnvoy: { status: 'active', sublabel: '7초 붙잡는 중' } } } },
        { id: 'e3', time: '3s', from: 'pp', to: 'rv', kind: 'error', label: '재시도', description: '3초 안에 답이 없어 한 번 더 부른다' },
        { id: 'e4', time: '6s', from: 'pp', to: 'jason', kind: 'error', label: 'reviews 없음', description: '6초에 포기하고 리뷰 없이 페이지를 그린다', apply: { nodes: { pp: { status: 'error' }, rvEnvoy: { status: 'idle', sublabel: 'reviews 사이드카' } } } },
      ],
    },
    {
      id: 'abort',
      title: 'jason에게 HTTP 500 주입',
      detail: [
        'fault.abort는 대상에 요청을 넘기지 않고 Envoy가 바로 지정한 상태 코드로 응답한다. 의존 서비스가 다운된 상황을 흉내 낸다.',
        '이번에는 기다림 없이 바로 페이지가 뜨고, 리뷰 자리에 "Ratings service is currently unavailable"이 나온다. reviews가 ratings 실패를 처리해 일부 기능만 빼고 보여 주는 것이다.',
      ],
      lab: {
        files: [{ path: 'virtual-service-ratings-abort.yaml', lang: 'yaml', content: ratingsVs('      abort:\n        httpStatus: 500\n        percentage:\n          value: 100\n') }],
        commands: [
          { cmd: 'kubectl -n bookinfo apply -f virtual-service-ratings-abort.yaml', output: 'virtualservice.networking.istio.io/ratings configured' },
          { cmd: 'open http://localhost:8080/productpage', note: 'jason으로 로그인한 상태에서 새로 고친다' },
        ],
        check: '페이지가 바로 뜨고 리뷰마다 "Ratings service is currently unavailable"이 보이면 된다.',
      },
      enter: { nodes: { pp: { status: 'idle' } } },
      events: [
        { id: 'e1', time: '0.0s', from: 'rules', to: 'istiod', kind: 'command', label: 'abort 500', description: 'jason 조건의 500 규칙으로 바꾼다', apply: { nodes: { rules: { items: [chip('a', 'jason · abort 500', 'warn')] } } } },
        { id: 'e2', time: '1s', from: 'rv', to: 'rvEnvoy', kind: 'request', label: 'ratings 호출', description: 'reviews v2가 ratings를 부른다' },
        { id: 'e3', time: '1.001s', from: 'rvEnvoy', to: 'rv', kind: 'error', label: '500', description: 'Envoy가 ratings에 넘기지 않고 바로 500을 돌려준다', apply: { nodes: { rt: { sublabel: '요청 받지 않음' } } } },
        { id: 'e4', time: '1.01s', from: 'pp', to: 'jason', kind: 'response', label: '별점 빼고 표시', description: '리뷰는 보이고 별점 자리에만 오류 문구가 나온다' },
      ],
    },
    {
      id: 'percent',
      title: '모든 요청의 절반만 실패시키기',
      detail: [
        'match를 빼고 percentage를 50으로 주면, 사용자와 상관없이 ratings로 가는 요청의 절반이 500을 받는다. 재시도 설정이나 서킷 브레이커가 부분 장애를 어떻게 다루는지 볼 때 쓴다.',
        'fortio는 Istio 예제에 들어 있는 부하 도구다. 29장에서도 쓰므로 여기서 배포해 둔다.',
      ],
      lab: {
        files: [{ path: 'virtual-service-ratings-abort-50.yaml', lang: 'yaml', content: ratingsVs('      abort:\n        httpStatus: 500\n        percentage:\n          value: 50\n', false) }],
        commands: [
          {
            cmd: 'kubectl -n bookinfo apply -f $ISTIO_HOME/samples/httpbin/sample-client/fortio-deploy.yaml',
            note: 'fortio를 배포한다 (사이드카가 자동으로 붙는다)',
            output: 'service/fortio created\ndeployment.apps/fortio-deploy created',
          },
          { cmd: 'export FORTIO_POD=$(kubectl -n bookinfo get pods -l app=fortio -o \'jsonpath={.items[0].metadata.name}\')', note: 'fortio 파드 이름을 변수에 담는다' },
          { cmd: 'kubectl -n bookinfo apply -f virtual-service-ratings-abort-50.yaml', output: 'virtualservice.networking.istio.io/ratings configured' },
          {
            cmd: 'kubectl -n bookinfo exec "$FORTIO_POD" -c fortio -- /usr/bin/fortio load -c 1 -qps 0 -n 20 -loglevel Warning http://ratings:9080/ratings/0',
            note: 'ratings에 20번 요청한다',
            output: '...\nCode 200 : 11 (55.0 %)\nCode 500 : 9 (45.0 %)\n...',
          },
        ],
        check: 'Code 200과 Code 500이 대략 반반이면 된다. 20번이라 정확히 50%는 아니다.',
      },
      enter: { nodes: { fortio: { status: 'idle' }, ftEnvoy: { status: 'idle' } }, edges: { 'fortio-env': { hidden: false }, 'ftenv-rt': { hidden: false } } },
      events: [
        { id: 'e1', time: '0.0s', from: 'rules', to: 'istiod', kind: 'command', label: 'abort 50%', description: '조건 없이 절반의 요청에 500을 주입한다', apply: { nodes: { rules: { items: [chip('a', '모두 · abort 50%', 'warn')] } } } },
        { id: 'e2', time: '1s', from: 'fortio', to: 'ftEnvoy', kind: 'request', label: '20회', description: 'fortio가 ratings를 연달아 부른다', apply: { nodes: { ftEnvoy: { status: 'active' } } } },
        { id: 'e3', time: '1.01s', from: 'ftEnvoy', to: 'rt', kind: 'request', label: '약 50%', description: '절반쯤은 ratings까지 가서 200을 받는다', apply: { nodes: { rt: { sublabel: '절반만 받음' } } } },
        { id: 'e4', time: '1.02s', from: 'ftEnvoy', to: 'fortio', kind: 'error', label: '500 · 약 50%', description: '나머지는 Envoy가 바로 500을 돌려준다', apply: { nodes: { ftEnvoy: { status: 'idle' } } } },
      ],
    },
  ],
  summary: {
    points: [
      'VirtualService의 fault.delay는 응답을 늦추고, fault.abort는 대상에 넘기지 않고 지정한 오류 코드를 돌려준다.',
      'match로 특정 사용자에게만, percentage로 일부 요청에만 장애를 주입할 수 있어 운영 환경에서도 범위를 좁혀 실험할 수 있다.',
      '7초 지연 실험은 productpage(3초×2)와 reviews(10초)의 타임아웃이 맞지 않는 숨은 버그를 드러냈다.',
      '앱 코드나 인프라를 바꾸지 않고 Envoy 규칙만으로 장애를 만들고 지운다.',
    ],
    commands: ['kubectl -n bookinfo apply -f virtual-service-ratings-delay.yaml', 'kubectl -n bookinfo apply -f virtual-service-ratings-abort.yaml', 'kubectl -n bookinfo delete virtualservice ratings'],
  },
}

export default lesson
