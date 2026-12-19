import type { Lesson, NodeItem } from '../types'

const chip = (id: string, label: string, tone: NodeItem['tone'] = 'default'): NodeItem => ({ id, label, tone })

const load = (c: number, n: number) => `kubectl -n bookinfo exec "$FORTIO_POD" -c fortio -- /usr/bin/fortio load -c ${c} -qps 0 -n ${n} -loglevel Warning http://httpbin:8000/get`

const lesson: Lesson = {
  id: 'lab-29-circuit-breaker',
  category: 'lab',
  order: 29,
  section: 'Part4. Istio 확장 패턴',
  title: '서킷 브레이커',
  subtitle: 'DestinationRule의 연결 풀 한도와 이상 감지로, 넘치는 요청을 Envoy가 즉시 503으로 끊어 뒤의 서비스를 보호하는 과정을 본다',
  related: ['k8s-hpa', 'docker-resource-limits', 'nginx-rate-limit', 'kafka-consumer-lag'],
  lab: {
    prerequisites: [
      '24장 완료: bookinfo 네임스페이스에 사이드카 자동 주입이 켜진 상태',
      '28장에서 배포한 fortio (없으면 이 장 1단계에서 함께 배포한다)',
      '새 터미널이면 source ~/k8s-lab/23-istio-manifests/env.sh',
    ],
    cleanup: [
      'kubectl -n bookinfo delete destinationrule httpbin',
      'kubectl -n bookinfo delete -f $ISTIO_HOME/samples/httpbin/sample-client/fortio-deploy.yaml',
      'kubectl -n bookinfo delete -f $ISTIO_HOME/samples/httpbin/httpbin.yaml',
      '# Part4를 모두 끝냈다면 Istio와 실습 앱을 지운다',
      'kubectl delete namespace bookinfo',
      'istioctl uninstall -y --purge',
      'kubectl delete namespace istio-system',
    ],
  },
  nodes: [
    { id: 'fortio', label: 'fortio', kind: 'client', x: 110, y: 120, w: 160, sublabel: '동시 연결 2–3' },
    { id: 'ftEnvoy', label: 'Envoy', kind: 'proxy', x: 380, y: 120, w: 200, sublabel: 'fortio 사이드카', items: [] },
    { id: 'istiod', label: 'istiod', kind: 'controller', x: 380, y: 330, w: 170 },
    { id: 'dr', label: 'DR httpbin', kind: 'config', x: 120, y: 330, w: 190, h: 140, sublabel: '서킷 브레이커', status: 'hidden', items: [] },
    { id: 'hbEnvoy', label: 'Envoy', kind: 'proxy', x: 680, y: 120, w: 180, sublabel: 'httpbin 사이드카' },
    { id: 'httpbin', label: 'httpbin', kind: 'pod', x: 880, y: 300, w: 180, sublabel: ':8000' },
    { id: 'stats', label: 'Envoy 통계', kind: 'monitor', x: 680, y: 480, w: 210, sublabel: 'pilot-agent stats', status: 'hidden', items: [] },
  ],
  edges: [
    { id: 'fortio-env', from: 'fortio', to: 'ftEnvoy' },
    { id: 'env-env', from: 'ftEnvoy', to: 'hbEnvoy', label: 'mTLS' },
    { id: 'hb-env', from: 'hbEnvoy', to: 'httpbin' },
    { id: 'istiod-env', from: 'istiod', to: 'ftEnvoy', label: 'CDS', dashed: true },
    { id: 'dr-istiod', from: 'dr', to: 'istiod', dashed: true, hidden: true },
    { id: 'env-stats', from: 'ftEnvoy', to: 'stats', dashed: true, hidden: true },
  ],
  intro: {
    problem:
      '뒤의 서비스가 느려지면 앞 서비스는 응답을 기다리는 요청을 계속 쌓는다. 연결과 스레드가 바닥나면 앞 서비스까지 멈추고, 장애가 호출 체인을 따라 번진다.',
    why: [
      '서킷 브레이커는 한도를 넘는 요청을 기다리게 두지 않고 즉시 실패시켜, 느린 서비스를 더 누르지 않고 호출하는 쪽도 지킨다. Istio에서는 DestinationRule의 trafficPolicy로 설정하고, 호출하는 쪽 Envoy가 이를 지킨다.',
      'connectionPool은 동시 연결 수와 대기 요청 수의 한도를 정하고, 넘치면 503을 돌려준다. outlierDetection은 연달아 5xx를 낸 엔드포인트를 일정 시간 부하 분산에서 빼낸다. 이 장은 Istio 공식 예제의 httpbin과 fortio로 실습하고, 마지막에 Part4 전체를 정리한다.',
    ],
    goals: ['httpbin과 fortio 배포', '연결 1, 대기 1로 좁힌 DestinationRule', '동시 요청을 늘리면 503이 늘어나는 모습', 'upstream_rq_pending_overflow 통계', 'outlierDetection의 역할'],
  },
  steps: [
    {
      id: 'deploy',
      title: 'httpbin과 fortio 준비',
      detail: [
        'httpbin은 받은 요청을 그대로 돌려주는 간단한 HTTP 서버다. fortio로 동시에 여러 요청을 보내 한도를 넘겨 본다.',
        '두 파드 모두 bookinfo 네임스페이스에서 사이드카를 받는다. 서킷 브레이커는 호출하는 쪽인 fortio의 Envoy가 지킨다.',
      ],
      lab: {
        commands: [
          { cmd: 'kubectl -n bookinfo apply -f $ISTIO_HOME/samples/httpbin/httpbin.yaml', output: 'serviceaccount/httpbin created\nservice/httpbin created\ndeployment.apps/httpbin created' },
          { cmd: 'kubectl -n bookinfo apply -f $ISTIO_HOME/samples/httpbin/sample-client/fortio-deploy.yaml', note: '28장에서 배포했다면 unchanged로 나온다', output: 'service/fortio unchanged\ndeployment.apps/fortio-deploy unchanged' },
          { cmd: 'export FORTIO_POD=$(kubectl -n bookinfo get pods -l app=fortio -o \'jsonpath={.items[0].metadata.name}\')' },
          { cmd: 'kubectl -n bookinfo exec "$FORTIO_POD" -c fortio -- /usr/bin/fortio curl -quiet http://httpbin:8000/get', note: '한 번 불러 본다', output: 'HTTP/1.1 200 OK\nserver: envoy\ncontent-type: application/json\n...' },
        ],
        check: 'HTTP/1.1 200 OK가 나오면 된다. server: envoy는 응답이 사이드카를 거쳤다는 뜻이다.',
      },
      events: [
        { id: 'e1', time: '0.0s', from: 'fortio', to: 'ftEnvoy', kind: 'request', label: 'GET /get', description: 'fortio가 httpbin을 부르고 자기 사이드카가 가로챈다' },
        { id: 'e2', time: '0.01s', from: 'ftEnvoy', to: 'hbEnvoy', kind: 'request', label: 'mTLS', description: 'Envoy끼리 연결해 요청을 넘긴다' },
        { id: 'e3', time: '0.02s', from: 'hbEnvoy', to: 'httpbin', kind: 'request', label: ':8000', description: 'httpbin 컨테이너가 받는다' },
        { id: 'e4', time: '0.03s', from: 'hbEnvoy', to: 'ftEnvoy', kind: 'response', label: '200', description: '200 응답이 돌아온다' },
      ],
    },
    {
      id: 'dr',
      title: '서킷 브레이커 규칙',
      detail: [
        'connectionPool.tcp.maxConnections 1은 httpbin으로 가는 동시 연결을 1개로, http.http1MaxPendingRequests 1은 연결을 기다리는 요청을 1개로 제한한다. maxRequestsPerConnection 1은 연결마다 요청 하나만 보내게 한다.',
        'outlierDetection은 5xx를 1번 낸 엔드포인트를 1초마다 검사해 3분 동안 부하 분산에서 빼낸다. 실습을 위해 일부러 아주 좁게 잡은 값이다.',
      ],
      lab: {
        files: [
          {
            path: 'destination-rule-httpbin.yaml',
            lang: 'yaml',
            content:
              'apiVersion: networking.istio.io/v1\nkind: DestinationRule\nmetadata:\n  name: httpbin\nspec:\n  host: httpbin\n  trafficPolicy:\n    connectionPool:\n      tcp:\n        maxConnections: 1\n      http:\n        http1MaxPendingRequests: 1\n        maxRequestsPerConnection: 1\n    outlierDetection:\n      consecutive5xxErrors: 1\n      interval: 1s\n      baseEjectionTime: 3m\n      maxEjectionPercent: 100\n',
          },
        ],
        commands: [
          { cmd: 'cd ~/k8s-lab/29-circuit-breaker', note: '위 파일을 이 폴더에 저장한다' },
          { cmd: 'kubectl -n bookinfo apply -f destination-rule-httpbin.yaml', output: 'destinationrule.networking.istio.io/httpbin created' },
        ],
        check: 'created가 나오면 된다.',
      },
      enter: { nodes: { dr: { status: 'idle' } }, edges: { 'dr-istiod': { hidden: false } } },
      events: [
        {
          id: 'e1',
          time: '0.0s',
          from: 'dr',
          to: 'istiod',
          kind: 'command',
          label: 'apply DR',
          description: '연결 풀 한도와 이상 감지 규칙을 적용한다',
          apply: { nodes: { dr: { items: [chip('c', 'maxConnections 1', 'new'), chip('p', 'pending 1', 'new'), chip('o', '5xx 1회 → 3분 제외', 'new')] } } },
        },
        { id: 'e2', time: '0.1s', from: 'istiod', to: 'ftEnvoy', kind: 'data', label: 'CDS', description: 'fortio 사이드카의 httpbin 클러스터에 한도가 설정된다', apply: { nodes: { ftEnvoy: { items: [chip('l', '연결 1 · 대기 1')] } } } },
      ],
    },
    {
      id: 'trip',
      title: '동시 요청을 늘려 차단시키기',
      detail: [
        '동시 연결 2개로 20번 보내면 대부분은 통과하지만 일부는 한도를 넘어 503을 받는다. Envoy가 약간의 여유를 두기 때문에 모두 막히지는 않는다.',
        '동시 연결을 3개로 늘리면 넘치는 요청이 더 많아져 503 비율이 크게 오른다. 503은 httpbin이 아니라 fortio 쪽 Envoy가 바로 돌려준 것이다. istio-proxy 접근 로그에는 응답 플래그 UO(upstream overflow)가 함께 찍혀, 앱이 낸 503과 구분할 수 있다.',
      ],
      lab: {
        commands: [
          { cmd: load(2, 20), note: '동시 2, 20회', output: '...\nCode 200 : 17 (85.0 %)\nCode 503 : 3 (15.0 %)\n...' },
          { cmd: load(3, 30), note: '동시 3, 30회', output: '...\nCode 200 : 11 (36.7 %)\nCode 503 : 19 (63.3 %)\n...' },
        ],
        check: '동시 연결을 늘릴수록 Code 503 비율이 커지면 된다. 정확한 숫자는 매번 다르다.',
      },
      events: [
        { id: 'e1', time: '0.0s', from: 'fortio', to: 'ftEnvoy', kind: 'request', label: '동시 3', description: 'fortio가 요청 3개를 한꺼번에 보낸다', apply: { nodes: { ftEnvoy: { status: 'active' } } } },
        { id: 'e2', time: '0.01s', from: 'ftEnvoy', to: 'hbEnvoy', kind: 'request', label: '연결 1', description: '한도 안의 요청 하나는 httpbin으로 간다' },
        { id: 'e3', time: '0.01s', from: 'ftEnvoy', to: 'ftEnvoy', kind: 'control', label: '대기 1', description: '하나는 연결이 빌 때까지 기다린다' },
        { id: 'e4', time: '0.01s', from: 'ftEnvoy', to: 'fortio', kind: 'error', label: '503', description: '대기열까지 넘친 요청은 즉시 503으로 끊는다', apply: { nodes: { ftEnvoy: { status: 'error', items: [chip('l', '연결 1 · 대기 1'), chip('x', 'overflow → 503', 'warn')] } } } },
      ],
    },
    {
      id: 'stats',
      title: 'Envoy 통계로 확인',
      detail: [
        'Envoy는 클러스터마다 통계를 쌓는다. upstream_rq_pending_overflow는 대기열이 넘쳐 서킷 브레이커가 끊은 요청 수다.',
        '앱 로그를 보지 않아도 사이드카 통계로 어느 대상에서 몇 번 차단됐는지 알 수 있다. 운영에서는 이 지표를 Prometheus로 모아 경보를 건다.',
      ],
      lab: {
        commands: [
          {
            cmd: 'kubectl -n bookinfo exec "$FORTIO_POD" -c istio-proxy -- pilot-agent request GET stats 2>/dev/null | grep httpbin | grep pending',
            note: 'fortio 사이드카의 httpbin 관련 대기열 통계를 본다',
            output:
              'cluster.outbound|8000||httpbin.bookinfo.svc.cluster.local;.circuit_breakers.default.remaining_pending: 1\ncluster.outbound|8000||httpbin.bookinfo.svc.cluster.local;.circuit_breakers.default.rq_pending_open: 0\n...\ncluster.outbound|8000||httpbin.bookinfo.svc.cluster.local;.upstream_rq_pending_overflow: 21\ncluster.outbound|8000||httpbin.bookinfo.svc.cluster.local;.upstream_rq_pending_total: 29',
          },
        ],
        check: 'upstream_rq_pending_overflow가 0보다 크면 된다. 앞 단계의 503 개수를 합친 값과 비슷하다.',
      },
      enter: { nodes: { stats: { status: 'idle' }, ftEnvoy: { status: 'idle' } }, edges: { 'env-stats': { hidden: false } } },
      events: [
        { id: 'e1', time: '0.0s', from: 'stats', to: 'ftEnvoy', kind: 'request', label: 'GET stats', description: 'pilot-agent로 사이드카 Envoy의 통계를 읽는다' },
        { id: 'e2', time: '0.1s', from: 'ftEnvoy', to: 'stats', kind: 'response', label: 'overflow 21', description: '대기열이 넘쳐 끊긴 요청 수가 나온다', apply: { nodes: { stats: { items: [chip('o', 'pending_overflow 21', 'warn'), chip('t', 'pending_total 29')] } } } },
      ],
    },
    {
      id: 'outlier',
      title: '이상 감지와 Part4 정리',
      detail: [
        'outlierDetection은 연결 한도와 달리 엔드포인트의 건강을 본다. 파드가 여러 개일 때 5xx를 연달아 내는 파드만 일정 시간 빼서, 나머지 건강한 파드로 요청을 보낸다. baseEjectionTime은 제외될 때마다 길어진다. 이 실습의 httpbin은 파드가 1개지만 maxEjectionPercent: 100이라 그 하나도 빠질 수 있고, 그동안은 보낼 곳이 없어 503이 난다.',
        'Part4에서 사이드카 주입, Gateway·VirtualService·DestinationRule, 카나리, 헤더 라우팅, 장애 주입, 서킷 브레이커를 모두 Envoy 규칙만으로 해 봤다. 다 끝났으면 요약의 정리 명령으로 실습 앱과 Istio를 지운다.',
      ],
      lab: {
        commands: [
          { cmd: 'kubectl -n bookinfo get destinationrule httpbin -o jsonpath=\'{.spec.trafficPolicy.outlierDetection}\'; echo', note: '적용된 이상 감지 설정을 다시 본다', output: '{"baseEjectionTime":"3m","consecutive5xxErrors":1,"interval":"1s","maxEjectionPercent":100}' },
          { cmd: 'istioctl analyze -n bookinfo', note: '남은 규칙에 문제가 없는지 마지막으로 본다', output: '✔ No validation issues found when analyzing namespace: bookinfo.' },
        ],
        check: 'outlierDetection 값이 보이고 analyze에 문제가 없으면 된다. 실습을 마치려면 요약 화면의 정리 명령을 실행한다.',
      },
      events: [
        { id: 'e1', time: '0.0s', from: 'hbEnvoy', to: 'ftEnvoy', kind: 'error', label: '5xx', description: '엔드포인트가 5xx를 돌려주면' },
        { id: 'e2', time: '1s', from: 'ftEnvoy', to: 'ftEnvoy', kind: 'control', label: '3분 제외', description: '다음 검사에서 그 엔드포인트를 부하 분산에서 뺀다', apply: { nodes: { hbEnvoy: { status: 'removed' } } } },
        { id: 'e3', time: '3m', from: 'ftEnvoy', to: 'hbEnvoy', kind: 'control', label: '복귀', description: '제외 시간이 지나면 다시 넣어 본다', apply: { nodes: { hbEnvoy: { status: 'idle' } } } },
      ],
    },
  ],
  summary: {
    points: [
      'DestinationRule의 connectionPool은 동시 연결과 대기 요청의 한도를 정하고, 넘치면 호출하는 쪽 Envoy가 즉시 503을 돌려준다.',
      'outlierDetection은 5xx를 연달아 내는 엔드포인트를 일정 시간 부하 분산에서 빼낸다.',
      '차단 횟수는 사이드카 통계의 upstream_rq_pending_overflow로 확인한다.',
      '서킷 브레이커는 느린 서비스를 더 누르지 않고, 장애가 호출 체인을 따라 번지는 것을 막는다.',
    ],
    commands: [load(3, 30), 'kubectl -n bookinfo exec "$FORTIO_POD" -c istio-proxy -- pilot-agent request GET stats 2>/dev/null | grep httpbin | grep pending'],
  },
}

export default lesson
