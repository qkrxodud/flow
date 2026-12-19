import type { Lesson, NodeItem } from '../types'

const chip = (id: string, label: string, tone: NodeItem['tone'] = 'default'): NodeItem => ({ id, label, tone })

const lesson: Lesson = {
  id: 'lab-24-sidecar-injection',
  category: 'lab',
  order: 24,
  section: 'Part4. Istio 확장 패턴',
  title: '서비스 메시와 사이드카 자동 주입',
  subtitle: 'istioctl로 Istio를 설치하고, 네임스페이스 라벨 하나로 모든 파드에 Envoy 사이드카가 붙는 과정을 본다',
  related: ['k8s-apply-to-pod', 'k8s-service', 'docker-network'],
  lab: {
    prerequisites: ['23장 완료: istioctl 1.32.2와 env.sh (새 터미널이면 source ~/k8s-lab/23-istio-manifests/env.sh)', 'kind 클러스터 lab에 Istio가 아직 설치되지 않은 상태'],
    cleanup: ['# 25장에서 그대로 이어서 쓴다. 처음부터 다시 하려면:', 'kubectl delete namespace bookinfo', 'istioctl uninstall -y --purge', 'kubectl delete namespace istio-system'],
  },
  nodes: [
    { id: 'pc', label: '내 터미널', kind: 'client', x: 100, y: 90, w: 150, sublabel: 'kubectl · istioctl' },
    { id: 'api', label: 'API 서버', kind: 'apiserver', x: 360, y: 90, w: 170 },
    { id: 'istiod', label: 'istiod', kind: 'controller', x: 640, y: 90, w: 190, sublabel: 'xDS · 인젝션 웹훅', status: 'hidden' },
    { id: 'igw', label: 'Ingress GW', kind: 'proxy', x: 880, y: 250, w: 170, sublabel: 'istio-system', status: 'hidden' },
    { id: 'ns', label: 'bookinfo', kind: 'network', x: 100, y: 260, w: 150, sublabel: '네임스페이스', status: 'hidden', items: [] },
    { id: 'pp', label: 'productpage', kind: 'pod', x: 360, y: 300, w: 180, sublabel: 'v1', status: 'hidden', items: [] },
    { id: 'ppEnvoy', label: 'Envoy', kind: 'proxy', x: 360, y: 450, w: 180, sublabel: 'productpage 사이드카', status: 'hidden' },
    { id: 'rv', label: 'reviews', kind: 'pod', x: 640, y: 300, w: 180, sublabel: 'v1 · v2 · v3', status: 'hidden', items: [] },
    { id: 'rvEnvoy', label: 'Envoy', kind: 'proxy', x: 640, y: 450, w: 180, sublabel: 'reviews 사이드카', status: 'hidden' },
    { id: 'rt', label: 'ratings', kind: 'pod', x: 880, y: 450, w: 170, sublabel: 'v1', status: 'hidden' },
  ],
  edges: [
    { id: 'pc-api', from: 'pc', to: 'api' },
    { id: 'api-istiod', from: 'api', to: 'istiod', label: 'webhook', dashed: true },
    { id: 'istiod-igw', from: 'istiod', to: 'igw', label: 'xDS', dashed: true },
    { id: 'istiod-pp', from: 'istiod', to: 'ppEnvoy', label: 'xDS', dashed: true, hidden: true },
    { id: 'istiod-rv', from: 'istiod', to: 'rvEnvoy', label: 'xDS', dashed: true, hidden: true },
    { id: 'pp-env', from: 'pp', to: 'ppEnvoy' },
    { id: 'rv-env', from: 'rv', to: 'rvEnvoy' },
    { id: 'pp-rv', from: 'ppEnvoy', to: 'rvEnvoy', label: 'mTLS', hidden: true },
    { id: 'rv-rt', from: 'rvEnvoy', to: 'rt', hidden: true },
  ],
  intro: {
    problem:
      '서비스가 많아지면 재시도, 타임아웃, 암호화, 트래픽 나누기를 서비스마다 코드로 넣어야 한다. 언어가 다르면 같은 기능을 여러 번 만들고, 바꿀 때마다 모든 서비스를 다시 배포한다.',
    why: [
      '서비스 메시는 이 일을 앱 밖으로 뺀다. Istio는 파드마다 Envoy 프록시(사이드카)를 붙여 들어오고 나가는 트래픽을 모두 가로채고, istiod가 라우팅 규칙을 xDS 프로토콜로 Envoy들에 내려보낸다.',
      `사이드카는 손으로 넣지 않는다. 네임스페이스에 istio-injection=enabled 라벨을 붙이면 파드가 만들어질 때 istiod의 변경(mutating) 웹훅이 파드 명세에 istio-proxy 컨테이너를 끼워 넣는다. 이 장은 Istio 1.32.2를 demo 프로필로 설치한다.`,
    ],
    goals: ['istioctl install이 만드는 istiod와 게이트웨이', '네임스페이스 라벨과 인젝션 웹훅', 'READY 2/2가 뜻하는 것', 'istiod가 xDS로 설정을 밀어 주는 흐름', 'Envoy를 거친 서비스 간 호출'],
  },
  steps: [
    {
      id: 'install',
      title: 'istioctl로 Istio 설치',
      detail: [
        'demo 프로필은 기능을 두루 써 보기 위한 프로필로, istiod와 함께 Ingress·Egress 게이트웨이를 설치한다. 운영 환경에는 default 프로필이 권장된다.',
        'istioctl install은 Istio CRD를 등록하고 istio-system 네임스페이스에 istiod를 띄운 뒤, 사이드카 인젝션과 설정 검증에 쓸 웹훅을 등록한다.',
      ],
      lab: {
        commands: [
          {
            cmd: 'istioctl install --set profile=demo -y',
            note: 'demo 프로필로 설치한다 (1–2분)',
            output: '✔ Istio core installed\n✔ Istiod installed\n✔ Egress gateways installed\n✔ Ingress gateways installed\n✔ Installation complete\nMade this installation the default for injection and validation.',
          },
          {
            cmd: 'kubectl -n istio-system get pods',
            note: 'istiod와 게이트웨이가 Running인지 본다',
            output: 'NAME                                    READY   STATUS    RESTARTS   AGE\nistio-egressgateway-6f9b8f5d7c-x2k4p    1/1     Running   0          60s\nistio-ingressgateway-7c8d9b6b54-qm7lz   1/1     Running   0          60s\nistiod-5d8c7b9f6d-8hvkz                 1/1     Running   0          75s',
          },
        ],
        check: 'istiod, istio-ingressgateway, istio-egressgateway 파드가 모두 1/1 Running이면 된다.',
      },
      events: [
        { id: 'e1', time: '0.0s', from: 'pc', to: 'api', kind: 'command', label: 'istioctl install', description: 'Istio CRD와 istio-system 리소스를 API 서버에 적용한다', apply: { nodes: { api: { status: 'active' } } } },
        { id: 'e2', time: '20s', from: 'api', to: 'istiod', kind: 'control', label: 'istiod 시작', description: 'istiod가 뜨고 인젝션·검증 웹훅이 등록된다', apply: { nodes: { istiod: { status: 'active' }, api: { status: 'idle' } } } },
        { id: 'e3', time: '50s', from: 'istiod', to: 'igw', kind: 'data', label: 'xDS', description: 'Ingress 게이트웨이(Envoy)가 istiod에 접속해 설정을 받는다', apply: { nodes: { igw: { status: 'idle' }, istiod: { status: 'idle' } } } },
      ],
    },
    {
      id: 'label',
      title: '네임스페이스에 인젝션 라벨 붙이기',
      detail: [
        '실습은 bookinfo 네임스페이스에서 한다. 라벨 istio-injection=enabled가 붙은 네임스페이스에서 만들어지는 파드만 사이드카를 받는다.',
        '라벨은 이미 떠 있는 파드를 바꾸지 않는다. 라벨을 붙인 뒤에 만든 파드, 또는 다시 만든 파드부터 적용된다.',
      ],
      lab: {
        commands: [
          { cmd: 'kubectl create namespace bookinfo', output: 'namespace/bookinfo created' },
          { cmd: 'kubectl label namespace bookinfo istio-injection=enabled', note: '자동 주입을 켠다', output: 'namespace/bookinfo labeled' },
          { cmd: 'kubectl get namespace bookinfo -L istio-injection', output: 'NAME       STATUS   AGE   ISTIO-INJECTION\nbookinfo   Active   10s   enabled' },
        ],
        check: 'ISTIO-INJECTION 열이 enabled면 된다.',
      },
      enter: { nodes: { ns: { status: 'idle' } } },
      events: [
        { id: 'e1', time: '0.0s', from: 'pc', to: 'api', kind: 'command', label: 'label ns', description: 'bookinfo 네임스페이스에 istio-injection=enabled를 붙인다' },
        { id: 'e2', time: '0.1s', from: 'api', to: 'ns', kind: 'control', label: 'injection=enabled', description: '이제 이 네임스페이스의 새 파드는 웹훅을 거친다', apply: { nodes: { ns: { status: 'active', items: [chip('l', 'istio-injection=enabled', 'new')] } } } },
      ],
    },
    {
      id: 'deploy',
      title: 'Bookinfo 배포와 자동 주입',
      detail: [
        'Bookinfo는 productpage, details, reviews(v1·v2·v3), ratings로 이루어진 예제 앱이다. 앱 매니페스트에는 Istio 관련 내용이 전혀 없다.',
        'API 서버가 파드를 저장하기 전에 변경 웹훅으로 istiod에 묻고, istiod가 istio-proxy 컨테이너를 넣은 명세를 돌려준다. 그래서 파드마다 컨테이너가 2개(앱 + 사이드카)가 되어 READY가 2/2로 보인다.',
        'Istio 1.27부터 네이티브 사이드카가 기본이라 Kubernetes 1.37에서는 istio-proxy가 restartPolicy: Always인 init 컨테이너로 들어가고, 트래픽 가로채기 규칙을 설정하는 istio-init도 함께 들어간다. READY는 2/2로 같지만 kubectl get pod -o yaml로 보면 istio-proxy가 containers가 아니라 initContainers 아래에 있다.',
      ],
      lab: {
        commands: [
          {
            cmd: 'kubectl -n bookinfo apply -f $ISTIO_HOME/samples/bookinfo/platform/kube/bookinfo.yaml',
            note: '예제 앱을 배포한다',
            output: 'service/details created\nserviceaccount/bookinfo-details created\ndeployment.apps/details-v1 created\nservice/ratings created\n...\ndeployment.apps/reviews-v3 created\nservice/productpage created\nserviceaccount/bookinfo-productpage created\ndeployment.apps/productpage-v1 created',
          },
          {
            cmd: 'kubectl -n bookinfo get pods',
            note: '모두 2/2가 될 때까지 기다린다',
            output: 'NAME                              READY   STATUS    RESTARTS   AGE\ndetails-v1-558b8b4b76-2llld       2/2     Running   0          2m41s\nproductpage-v1-6987489c74-lpkgl   2/2     Running   0          2m40s\nratings-v1-7dc98c7588-vzftc       2/2     Running   0          2m41s\nreviews-v1-7f99cc4496-gdxfn       2/2     Running   0          2m41s\nreviews-v2-7d79d5bd5d-8zzqd       2/2     Running   0          2m41s\nreviews-v3-7dbcdcbc56-m8dph       2/2     Running   0          2m41s',
          },
        ],
        check: '파드 6개가 모두 READY 2/2, STATUS Running이면 된다. 1/1이면 라벨을 붙이기 전에 만든 파드이니 kubectl -n bookinfo rollout restart deployment로 다시 만든다.',
      },
      enter: { nodes: { pp: { status: 'idle' }, rv: { status: 'idle' }, rt: { status: 'idle' } } },
      events: [
        { id: 'e1', time: '0.0s', from: 'pc', to: 'api', kind: 'command', label: 'apply bookinfo', description: 'Deployment와 Service를 만든다. 파드 명세에는 앱 컨테이너 하나뿐이다', apply: { nodes: { api: { status: 'active' } } } },
        { id: 'e2', time: '0.2s', from: 'api', to: 'istiod', kind: 'request', label: 'mutate 요청', description: '파드를 저장하기 전에 변경 웹훅으로 istiod에 묻는다', apply: { nodes: { istiod: { status: 'active' } } } },
        {
          id: 'e3',
          time: '0.3s',
          from: 'istiod',
          to: 'api',
          kind: 'response',
          label: '+ istio-proxy',
          description: 'istio-proxy 컨테이너를 끼워 넣은 파드 명세를 돌려준다',
          apply: { nodes: { istiod: { status: 'idle' }, api: { status: 'idle' }, ppEnvoy: { status: 'idle' }, rvEnvoy: { status: 'idle' } } },
        },
        {
          id: 'e4',
          time: '60s',
          from: 'pp',
          to: 'pp',
          kind: 'control',
          label: 'READY 2/2',
          description: '앱과 사이드카 컨테이너가 모두 준비돼 2/2가 된다',
          apply: { nodes: { pp: { items: [chip('c1', 'productpage'), chip('c2', 'istio-proxy', 'new')] }, rv: { items: [chip('c1', 'reviews'), chip('c2', 'istio-proxy', 'new')] } } },
        },
      ],
    },
    {
      id: 'xds',
      title: 'istiod가 설정을 밀어 준다',
      detail: [
        '사이드카 Envoy는 시작하면서 istiod에 접속해 xDS(LDS·RDS·CDS·EDS)로 리스너, 라우트, 클러스터, 엔드포인트 정보를 받는다. 서비스나 파드가 바뀌면 istiod가 바뀐 부분을 다시 밀어 준다.',
        'istioctl proxy-status는 각 Envoy가 istiod와 같은 설정을 갖고 있는지(SYNCED) 보여 준다.',
      ],
      lab: {
        commands: [{ cmd: 'istioctl proxy-status', note: '사이드카와 게이트웨이가 istiod에 연결돼 있는지 본다' }],
        check: 'bookinfo 파드 6개와 istio-ingressgateway, istio-egressgateway가 목록에 있고, 상태 열이 SYNCED면 된다. 열 구성은 istioctl 버전에 따라 조금 다르다.',
      },
      enter: { edges: { 'istiod-pp': { hidden: false }, 'istiod-rv': { hidden: false } } },
      events: [
        { id: 'e1', time: '0.0s', from: 'ppEnvoy', to: 'istiod', kind: 'request', label: 'xDS 구독', description: 'productpage의 Envoy가 istiod에 설정을 요청한다', apply: { nodes: { istiod: { status: 'active' } } } },
        { id: 'e2', time: '0.1s', from: 'istiod', to: 'ppEnvoy', kind: 'data', label: 'LDS·RDS·CDS·EDS', description: '리스너, 라우트, 서비스별 클러스터, 파드 엔드포인트를 내려 준다' },
        { id: 'e3', time: '0.2s', from: 'istiod', to: 'rvEnvoy', kind: 'data', label: 'xDS push', description: 'reviews의 Envoy에도 같은 방식으로 설정이 간다', apply: { nodes: { istiod: { status: 'idle' } } } },
      ],
    },
    {
      id: 'call',
      title: 'Envoy를 거쳐 서비스 호출',
      detail: [
        '앱은 평소처럼 reviews:9080으로 요청하지만, 파드의 트래픽은 사이드카가 가로챈다. 나가는 쪽 Envoy가 대상 Envoy를 고르고, 두 Envoy 사이는 자동 mTLS로 암호화된다.',
        'ratings 파드에서 productpage를 불러 제목이 나오면, 사이드카를 거친 서비스 간 호출이 제대로 되는 것이다.',
      ],
      lab: {
        commands: [
          {
            cmd: 'kubectl -n bookinfo exec "$(kubectl -n bookinfo get pod -l app=ratings -o jsonpath=\'{.items[0].metadata.name}\')" -c ratings -- curl -sS productpage:9080/productpage | grep -o "<title>.*</title>"',
            note: 'ratings 파드 안에서 productpage를 부른다',
            output: '<title>Simple Bookstore App</title>',
          },
        ],
        check: '<title>Simple Bookstore App</title>이 나오면 된다.',
      },
      enter: { edges: { 'pp-rv': { hidden: false }, 'rv-rt': { hidden: false } } },
      events: [
        { id: 'e1', time: '0.0s', from: 'pp', to: 'ppEnvoy', kind: 'request', label: 'reviews:9080', description: 'productpage가 reviews를 부르면 같은 파드의 Envoy가 가로챈다', apply: { nodes: { ppEnvoy: { status: 'active' } } } },
        { id: 'e2', time: '0.01s', from: 'ppEnvoy', to: 'rvEnvoy', kind: 'request', label: 'mTLS', description: 'Envoy끼리 상호 TLS로 연결해 요청을 넘긴다', apply: { nodes: { rvEnvoy: { status: 'active' } } } },
        { id: 'e3', time: '0.02s', from: 'rvEnvoy', to: 'rv', kind: 'request', label: 'localhost', description: '받는 쪽 Envoy가 앱 컨테이너로 넘긴다' },
        { id: 'e4', time: '0.05s', from: 'rvEnvoy', to: 'ppEnvoy', kind: 'response', label: '200', description: '응답이 같은 길로 돌아온다', apply: { nodes: { ppEnvoy: { status: 'idle' }, rvEnvoy: { status: 'idle' } } } },
      ],
    },
  ],
  summary: {
    points: [
      'istioctl install --set profile=demo -y는 istiod와 Ingress·Egress 게이트웨이를 설치하고 인젝션 웹훅을 등록한다.',
      'istio-injection=enabled 라벨이 붙은 네임스페이스의 새 파드에는 istiod 웹훅이 istio-proxy 사이드카를 넣는다. READY 2/2가 그 표시다.',
      '사이드카 Envoy는 istiod에서 xDS로 라우트, 클러스터, 엔드포인트를 받고, 바뀌면 다시 받는다.',
      '앱 코드는 그대로이고 서비스 간 트래픽은 Envoy끼리 mTLS로 오간다.',
    ],
    commands: ['istioctl install --set profile=demo -y', 'kubectl label namespace bookinfo istio-injection=enabled', 'kubectl -n bookinfo apply -f $ISTIO_HOME/samples/bookinfo/platform/kube/bookinfo.yaml', 'istioctl proxy-status'],
  },
}

export default lesson
