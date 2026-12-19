import type { Lesson } from '../types'

const ISTIO = '1.32.2'

const lesson: Lesson = {
  id: 'lab-23-istio-manifests',
  category: 'lab',
  order: 23,
  section: 'Part4. Istio 확장 패턴',
  title: 'Istio 실습 매니페스트 정리',
  subtitle: 'istioctl을 내려받고, 클러스터가 Istio를 받을 수 있는지 점검하고, Part4에서 쓸 매니페스트 폴더를 정리한다',
  related: ['k8s-service', 'k8s-ingress', 'nginx-reverse-proxy'],
  lab: {
    prerequisites: [
      '11장에서 만든 kind 클러스터 lab (kubectl 컨텍스트 kind-lab, 노드 3개)',
      'kind 클러스터의 Kubernetes 버전이 1.33–1.37 (Istio 1.32 지원 범위)',
      'curl, tar가 있는 터미널 (macOS, Linux, WSL)',
    ],
  },
  nodes: [
    { id: 'pc', label: '내 터미널', kind: 'client', x: 110, y: 110, w: 160, sublabel: '~/k8s-lab' },
    { id: 'dl', label: 'istio.io', kind: 'registry', x: 380, y: 110, w: 170, sublabel: 'downloadIstio' },
    { id: 'pkg', label: `istio-${ISTIO}`, kind: 'file', x: 380, y: 300, w: 200, h: 130, sublabel: 'bin · samples · manifests', status: 'hidden', items: [] },
    { id: 'mf', label: '매니페스트 폴더', kind: 'file', x: 110, y: 470, w: 190, h: 130, sublabel: '23-istio-manifests', status: 'hidden', items: [] },
    { id: 'api', label: 'API 서버', kind: 'apiserver', x: 700, y: 110, w: 170, sublabel: 'kind-lab' },
    { id: 'cp', label: 'control-plane', kind: 'node', x: 700, y: 300, w: 200, sublabel: 'lab-control-plane' },
    { id: 'w1', label: 'worker', kind: 'node', x: 600, y: 480, w: 160, sublabel: 'lab-worker' },
    { id: 'w2', label: 'worker2', kind: 'node', x: 820, y: 480, w: 160, sublabel: 'lab-worker2' },
  ],
  edges: [
    { id: 'pc-dl', from: 'pc', to: 'dl', label: 'curl' },
    { id: 'dl-pkg', from: 'dl', to: 'pkg', dashed: true },
    { id: 'pc-api', from: 'pc', to: 'api', label: 'kubectl · istioctl' },
    { id: 'api-cp', from: 'api', to: 'cp', dashed: true },
    { id: 'api-w1', from: 'api', to: 'w1', dashed: true },
    { id: 'api-w2', from: 'api', to: 'w2', dashed: true },
    { id: 'pc-mf', from: 'pc', to: 'mf', dashed: true, hidden: true },
  ],
  intro: {
    problem:
      'Istio 실습은 설치 도구, 예제 앱, 라우팅 규칙 YAML이 여러 장에 걸쳐 쌓인다. 버전이 섞이거나 파일이 흩어지면 어느 규칙이 지금 적용돼 있는지 알 수 없고, 앞 장의 규칙이 다음 장 결과를 바꿔 놓는다.',
    why: [
      `이 장에서는 Istio ${ISTIO}(2026-12-17 패치, 1.32.0은 2026-11-09 출시)를 한 폴더에 내려받고 istioctl로 클러스터를 점검한다. Istio 1.32는 Kubernetes 1.33–1.37을 지원한다.`,
      '설치는 Part4 내내 istioctl 한 가지로 한다. 예제 앱은 내려받은 패키지의 samples를 쓰고, 라우팅 규칙은 장마다 직접 YAML로 써서 무엇을 바꾸는지 눈으로 보게 한다. 라우팅 API는 Istio의 Gateway·VirtualService·DestinationRule(networking.istio.io/v1)을 쓴다. 공식 Getting Started는 이제 Kubernetes Gateway API(demo-profile-no-gateways, bookinfo-gateway)를 쓰지만, 이 실습은 Gateway API 없이 Istio API로 가는 경로다.',
    ],
    goals: ['istioctl 내려받기와 버전 확인', 'istioctl x precheck가 API 서버에 묻는 것', 'Part4 매니페스트 폴더 구조', '설치 프로필(demo)이 무엇을 까는지'],
  },
  steps: [
    {
      id: 'context',
      title: '실습 클러스터 확인',
      detail: [
        '먼저 kubectl이 kind 클러스터 lab을 가리키는지 확인한다. Docker Desktop 클러스터에 실수로 설치하지 않기 위해서다.',
        'API 서버가 알려 주는 서버 버전이 1.33–1.37 안에 있어야 Istio 1.32가 공식 지원된다.',
      ],
      lab: {
        commands: [
          { cmd: 'kubectl config use-context kind-lab', note: '컨텍스트를 kind-lab으로 바꾼다', output: 'Switched to context "kind-lab".' },
          {
            cmd: 'kubectl get nodes',
            note: '노드 3개가 Ready인지 본다',
            output: 'NAME                STATUS   ROLES           AGE   VERSION\nlab-control-plane   Ready    control-plane   2d    v1.37.0\nlab-worker          Ready    <none>          2d    v1.37.0\nlab-worker2         Ready    <none>          2d    v1.37.0',
          },
          { cmd: 'kubectl version', note: 'Server Version이 1.33–1.37인지 본다', output: 'Client Version: v1.37.0\nKustomize Version: v5.7.1\nServer Version: v1.37.0' },
        ],
        check: '노드 3개가 모두 Ready이고 Server Version이 v1.33 이상 v1.37 이하면 된다. 버전 숫자는 11장에서 고른 kind 노드 이미지에 따라 다르다.',
      },
      events: [
        { id: 'e1', time: '0.0s', from: 'pc', to: 'api', kind: 'request', label: 'GET /api/v1/nodes', description: 'kubectl이 kind-lab의 API 서버에 노드 목록을 묻는다', apply: { nodes: { api: { status: 'active' } } } },
        { id: 'e2', time: '0.1s', from: 'api', to: 'pc', kind: 'response', label: '노드 3 · Ready', description: 'control-plane 1개와 worker 2개가 Ready로 돌아온다', apply: { nodes: { api: { status: 'idle' } } } },
      ],
    },
    {
      id: 'download',
      title: `istioctl ${ISTIO} 내려받기`,
      detail: [
        'downloadIstio 스크립트는 운영체제와 CPU를 보고 맞는 패키지를 받아 istio-버전 폴더에 푼다. ISTIO_VERSION을 주면 그 버전으로 고정된다.',
        '패키지의 bin에는 istioctl, samples에는 Bookinfo·httpbin 같은 예제 앱, manifests에는 설치 차트가 들어 있다.',
      ],
      lab: {
        commands: [
          { cmd: 'mkdir -p ~/k8s-lab/23-istio-manifests && cd ~/k8s-lab/23-istio-manifests', note: '이 장의 실습 폴더를 만들고 들어간다' },
          {
            cmd: `curl -L https://istio.io/downloadIstio | ISTIO_VERSION=${ISTIO} sh -`,
            note: '버전을 고정해 내려받는다',
            output: `Downloading istio-${ISTIO} from https://github.com/istio/istio/releases/download/${ISTIO}/istio-${ISTIO}-osx-arm64.tar.gz ...\nIstio ${ISTIO} download complete!`,
          },
          { cmd: `export PATH=$HOME/k8s-lab/23-istio-manifests/istio-${ISTIO}/bin:$PATH`, note: '이 터미널에서 istioctl을 쓸 수 있게 한다' },
          { cmd: 'istioctl version --remote=false', note: '클러스터에 묻지 않고 클라이언트 버전만 본다', output: `client version: ${ISTIO}` },
        ],
        check: `client version이 ${ISTIO}이면 된다. 내려받은 파일 이름의 osx-arm64 부분은 내 PC에 따라 linux-amd64 등으로 다르다.`,
      },
      events: [
        { id: 'e1', time: '0.0s', from: 'pc', to: 'dl', kind: 'request', label: `ISTIO_VERSION=${ISTIO}`, description: 'downloadIstio 스크립트가 운영체제에 맞는 패키지를 고른다' },
        {
          id: 'e2',
          time: '5s',
          from: 'dl',
          to: 'pkg',
          kind: 'data',
          label: 'tar.gz',
          description: '패키지를 받아 istio-1.32.2 폴더에 푼다',
          apply: { nodes: { pkg: { status: 'idle', items: [{ id: 'bin', label: 'bin/istioctl', tone: 'new' }, { id: 's', label: 'samples/', tone: 'new' }, { id: 'm', label: 'manifests/', tone: 'new' }] } } },
        },
        { id: 'e3', time: '6s', from: 'pkg', to: 'pc', kind: 'response', label: 'client 1.32.2', description: 'PATH에 넣은 istioctl이 클라이언트 버전을 알려 준다' },
      ],
    },
    {
      id: 'precheck',
      title: '설치 전 점검',
      detail: [
        'istioctl x precheck는 클러스터에 아무것도 설치하지 않고 API 서버에 물어서, Kubernetes 버전과 권한, 이미 있는 Istio 설치와 충돌하는지 본다.',
        '문제가 없으면 한 줄로 안전하다고 알려 준다. 문제가 있으면 무엇을 고쳐야 하는지 항목별로 나온다.',
      ],
      lab: {
        commands: [
          {
            cmd: 'istioctl x precheck',
            note: '설치 가능 여부를 점검한다',
            output: '✔ No issues found when checking the cluster. Istio is safe to install or upgrade!\n  To get started, check out https://istio.io/latest/docs/setup/getting-started/.',
          },
        ],
        check: 'No issues found가 나오면 된다.',
      },
      events: [
        { id: 'e1', time: '0.0s', from: 'pc', to: 'api', kind: 'request', label: 'precheck', description: 'istioctl이 서버 버전, 권한, 기존 Istio 리소스를 묻는다', apply: { nodes: { api: { status: 'active' } } } },
        { id: 'e2', time: '0.3s', from: 'api', to: 'api', kind: 'control', label: 'CRD · RBAC 확인', description: '설치에 필요한 리소스를 만들 권한이 있는지, 이전 설치가 남아 있는지 본다' },
        { id: 'e3', time: '0.5s', from: 'api', to: 'pc', kind: 'response', label: 'No issues', description: '설치해도 안전하다는 결과가 돌아온다', apply: { nodes: { api: { status: 'idle' } } } },
      ],
    },
    {
      id: 'layout',
      title: 'Part4 매니페스트 폴더 정리',
      detail: [
        '다음 장부터는 장마다 ~/k8s-lab/NN-slug 폴더에 그 장의 라우팅 규칙 YAML을 둔다. 예제 앱은 이 장에서 내려받은 samples를 가리키도록 ISTIO_HOME 변수를 쓴다.',
        '새 터미널을 열 때마다 env.sh를 source하면 istioctl과 ISTIO_HOME이 다시 잡힌다. 실습은 모두 bookinfo 네임스페이스에서 하므로 다른 장의 리소스와 섞이지 않는다.',
      ],
      lab: {
        files: [
          {
            path: 'env.sh',
            lang: 'bash',
            content: `# Part4(Istio) 실습 공통 환경. 새 터미널마다: source ~/k8s-lab/23-istio-manifests/env.sh\nexport ISTIO_HOME=$HOME/k8s-lab/23-istio-manifests/istio-${ISTIO}\nexport PATH=$ISTIO_HOME/bin:$PATH\nkubectl config use-context kind-lab >/dev/null\n`,
          },
        ],
        commands: [
          { cmd: 'cd ~/k8s-lab/23-istio-manifests', note: '위 env.sh를 이 폴더에 저장한 뒤 실행한다' },
          { cmd: 'source env.sh && echo $ISTIO_HOME', note: '환경을 불러오고 경로를 확인한다', output: `/Users/me/k8s-lab/23-istio-manifests/istio-${ISTIO}` },
          {
            cmd: 'ls $ISTIO_HOME/samples/bookinfo/platform/kube/bookinfo.yaml $ISTIO_HOME/samples/httpbin',
            note: '이후 장에서 쓸 예제 앱 파일이 있는지 본다',
            output: `/Users/me/k8s-lab/23-istio-manifests/istio-${ISTIO}/samples/bookinfo/platform/kube/bookinfo.yaml\n\n/Users/me/k8s-lab/23-istio-manifests/istio-${ISTIO}/samples/httpbin:\nREADME.md\nhttpbin.yaml\nsample-client\n...`,
          },
          { cmd: 'mkdir -p ~/k8s-lab/{24-sidecar-injection,25-gateway-virtualservice,26-ingress-canary,27-header-routing,28-fault-injection,29-circuit-breaker}', note: '24–29장 폴더를 미리 만든다' },
        ],
        check: 'echo $ISTIO_HOME이 istio-1.32.2 폴더를 가리키고, bookinfo.yaml이 보이면 된다. 홈 경로(/Users/me)는 내 PC에 따라 다르다.',
      },
      enter: { nodes: { mf: { status: 'idle' } }, edges: { 'pc-mf': { hidden: false } } },
      events: [
        {
          id: 'e1',
          time: '0.0s',
          from: 'pc',
          to: 'mf',
          kind: 'data',
          label: 'env.sh',
          description: 'ISTIO_HOME과 PATH를 잡는 env.sh를 만든다',
          apply: { nodes: { mf: { items: [{ id: 'env', label: 'env.sh', tone: 'new' }] } } },
        },
        { id: 'e2', time: '1s', from: 'mf', to: 'pkg', kind: 'request', label: 'ISTIO_HOME', description: '예제 앱은 내려받은 패키지의 samples를 가리킨다' },
        {
          id: 'e3',
          time: '2s',
          from: 'pc',
          to: 'mf',
          kind: 'data',
          label: '24–29 폴더',
          description: '장마다 라우팅 규칙을 둘 폴더를 만든다',
          apply: { nodes: { mf: { items: [{ id: 'env', label: 'env.sh' }, { id: 'dirs', label: '24 … 29 폴더', tone: 'new' }] } } },
        },
      ],
    },
  ],
  summary: {
    points: [
      `Part4는 Istio ${ISTIO}을 istioctl 한 가지로 설치하고, Kubernetes 1.33–1.37 kind 클러스터 lab에서 실습한다.`,
      'istioctl x precheck는 아무것도 설치하지 않고 API 서버에 물어 설치 가능 여부를 알려 준다.',
      '예제 앱은 패키지의 samples를 ISTIO_HOME으로 가리키고, 라우팅 규칙은 장마다 직접 쓴 YAML로 관리한다.',
      '새 터미널에서는 source env.sh로 istioctl과 컨텍스트를 다시 잡는다.',
    ],
    commands: [`curl -L https://istio.io/downloadIstio | ISTIO_VERSION=${ISTIO} sh -`, 'istioctl version --remote=false', 'istioctl x precheck', 'source ~/k8s-lab/23-istio-manifests/env.sh'],
  },
}

export default lesson
