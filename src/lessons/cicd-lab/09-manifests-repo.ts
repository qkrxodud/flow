import type { Lesson, NodeItem } from '../types'

const chip = (id: string, label: string, tone: NodeItem['tone'] = 'default'): NodeItem => ({ id, label, tone })

const IMAGE = 'ghcr.io/<your-github-id>/hello-api'

const DEPLOYMENT = `apiVersion: apps/v1
kind: Deployment
metadata:
  name: hello-api
spec:
  replicas: 1
  selector:
    matchLabels:
      app: hello-api
  template:
    metadata:
      labels:
        app: hello-api
    spec:
      securityContext:
        runAsNonRoot: true
        runAsUser: 65532
      containers:
      - name: hello-api
        image: ${IMAGE}:latest
        ports:
        - containerPort: 8080
        env:
        - name: PORT
          value: "8080"
        readinessProbe:
          httpGet:
            path: /healthz
            port: 8080
        livenessProbe:
          httpGet:
            path: /healthz
            port: 8080
        resources:
          requests:
            cpu: 50m
            memory: 32Mi
          limits:
            memory: 64Mi
`

const SERVICE = `apiVersion: v1
kind: Service
metadata:
  name: hello-api
spec:
  selector:
    app: hello-api
  ports:
  - port: 80
    targetPort: 8080
`

const BASE_K = `apiVersion: kustomize.config.k8s.io/v1beta1
kind: Kustomization
resources:
- deployment.yaml
- service.yaml
`

const DEV_K = `apiVersion: kustomize.config.k8s.io/v1beta1
kind: Kustomization
namespace: hello-dev
resources:
- ../../base
images:
- name: ${IMAGE}
  newTag: sha-5c9a7e0
`

const PROD_K = `apiVersion: kustomize.config.k8s.io/v1beta1
kind: Kustomization
namespace: hello-prod
resources:
- ../../base
replicas:
- name: hello-api
  count: 2
images:
- name: ${IMAGE}
  newTag: sha-5c9a7e0
`

const lesson: Lesson = {
  id: 'cicd-lab-09-manifests-repo',
  category: 'cicd-lab',
  order: 9,
  section: 'Part3. CD와 GitOps',
  title: '매니페스트 저장소(kustomize overlay)',
  subtitle: 'hello-api를 배포할 쿠버네티스 매니페스트를 앱 저장소와 분리된 hello-manifests 저장소에 두고, base와 dev·prod overlay로 환경 차이만 적는다',
  related: ['cicd-gitops', 'k8s-deployment-selfheal', 'k8s-configmap-secret', 'k8s-probes'],
  lab: {
    prerequisites: [
      'CI/CD 실습 04장 완료: ghcr.io/<your-github-id>/hello-api 이미지가 sha-<7자리> 태그로 올라가 있고, GHCR 패키지가 public',
      '쿠버네티스 실습 11장의 kind 클러스터 lab (kubectl 컨텍스트 kind-lab)',
      'GitHub 계정과 git (이 장에서 새 public 저장소 hello-manifests를 만든다)',
    ],
    cleanup: ['# 10장에서 Argo CD가 이 저장소를 그대로 쓴다. 이 장에서 손으로 올린 것만 지운다:', 'kubectl delete -k ~/cicd-lab/hello-manifests/overlays/dev --ignore-not-found   # apply 단계에서 이미 지웠다면 아무것도 지우지 않고 끝난다'],
  },
  nodes: [
    { id: 'pc', label: '내 터미널', kind: 'client', x: 110, y: 100, w: 150, sublabel: 'git · kubectl' },
    { id: 'app', label: 'hello-api', kind: 'git', x: 380, y: 100, w: 190, sublabel: '앱 저장소 · 코드' },
    { id: 'repo', label: 'hello-manifests', kind: 'git', x: 380, y: 300, w: 220, h: 170, sublabel: '매니페스트 저장소', items: [] },
    { id: 'render', label: 'kustomize', kind: 'pipeline', x: 700, y: 300, w: 190, sublabel: 'base + overlay', status: 'hidden', items: [] },
    { id: 'api', label: 'API 서버', kind: 'apiserver', x: 700, y: 100, w: 170, sublabel: 'kind-lab' },
    { id: 'ns', label: 'hello-dev', kind: 'pod', x: 700, y: 500, w: 200, sublabel: 'hello-api × 1', status: 'hidden' },
  ],
  edges: [
    { id: 'pc-repo', from: 'pc', to: 'repo', label: 'git push' },
    { id: 'repo-render', from: 'repo', to: 'render', hidden: true },
    { id: 'render-api', from: 'render', to: 'api', label: 'apply -k', hidden: true },
    { id: 'api-ns', from: 'api', to: 'ns', hidden: true },
    { id: 'app-repo', from: 'app', to: 'repo', label: '태그만 전달', dashed: true },
  ],
  intro: {
    problem:
      '배포 매니페스트를 앱 코드와 같은 저장소에 두면 설정 한 줄을 바꿔도 CI가 다시 빌드하고, 환경마다 비슷한 YAML을 복사해 두면 한쪽만 고쳐져 dev와 prod가 슬그머니 달라진다.',
    why: [
      'GitOps에서는 클러스터에 원하는 상태를 매니페스트 저장소에 따로 둔다. 앱 저장소는 이미지를 만들고, 매니페스트 저장소는 어떤 이미지를 어디에 몇 개 띄울지 적는다. 배포 이력은 이 저장소의 커밋 이력이 된다.',
      'kustomize는 공통 매니페스트(base)에 환경별 차이(overlay)만 덧씌운다. dev와 prod는 네임스페이스, replicas, 이미지 태그만 다르다. kubectl에 kustomize가 들어 있어 kubectl kustomize로 결과를 보고 kubectl apply -k로 적용한다.',
    ],
    goals: ['앱 저장소와 매니페스트 저장소를 나누는 이유', 'base: Deployment와 Service', 'overlay: 네임스페이스·replicas·이미지 태그', 'kubectl kustomize로 렌더링 확인', 'GitHub에 hello-manifests push'],
  },
  steps: [
    {
      id: 'base',
      title: 'base 매니페스트',
      detail: [
        'base에는 환경과 상관없는 부분을 둔다. hello-api는 8080 포트에서 듣고 /healthz로 상태를 알려 주므로 readiness·liveness 프로브를 건다.',
        '최종 이미지가 distroless nonroot(UID 65532)라 runAsNonRoot와 runAsUser 65532를 쓸 수 있다. 이미지 태그는 base에서 latest로 두고 overlay가 실제 태그로 바꾼다.',
      ],
      lab: {
        files: [
          { path: 'base/deployment.yaml', lang: 'yaml', content: DEPLOYMENT },
          { path: 'base/service.yaml', lang: 'yaml', content: SERVICE },
          { path: 'base/kustomization.yaml', lang: 'yaml', content: BASE_K },
        ],
        commands: [
          { cmd: 'mkdir -p ~/cicd-lab/hello-manifests/base ~/cicd-lab/hello-manifests/overlays/{dev,prod}\ncd ~/cicd-lab/hello-manifests && git init -b main', note: '위 파일 세 개를 base/에 저장한다. <your-github-id>는 내 GitHub 아이디로 바꾼다', output: 'Initialized empty Git repository in /Users/me/cicd-lab/hello-manifests/.git/' },
        ],
        check: 'base/에 파일 세 개가 있으면 된다.',
      },
      events: [
        { id: 'e1', time: '0s', from: 'pc', to: 'repo', kind: 'data', label: 'base/', description: '공통 Deployment와 Service를 만든다', apply: { nodes: { repo: { items: [chip('b', 'base/ deployment · service', 'new')] } } } },
        { id: 'e2', time: '0.1s', from: 'repo', to: 'repo', kind: 'control', label: 'git init', description: '앱 저장소와 따로, 배포 설정만 담을 새 git 저장소를 만든다', apply: { nodes: { repo: { sublabel: '매니페스트 저장소 · main' } } } },
      ],
    },
    {
      id: 'overlays',
      title: 'dev와 prod overlay',
      detail: [
        'overlay는 resources로 base를 가리키고 차이만 적는다. namespace는 모든 리소스의 네임스페이스를 바꾸고, images는 이미지 이름이 맞는 컨테이너의 태그를 바꾼다. prod는 replicas로 2개를 띄운다.',
        '태그는 04장 규칙대로 sha-<커밋 7자리>를 쓴다. 지금은 내 GHCR에 실제로 있는 태그로 바꿔 적는다. 11장부터는 CI가 dev overlay의 newTag를 자동으로 고친다.',
      ],
      lab: {
        files: [
          { path: 'overlays/dev/kustomization.yaml', lang: 'yaml', content: DEV_K },
          { path: 'overlays/prod/kustomization.yaml', lang: 'yaml', content: PROD_K },
        ],
        commands: [
          { cmd: 'git ls-remote https://github.com/<your-github-id>/hello-api.git refs/heads/main | cut -c1-7', note: '앱 저장소 main의 최신 커밋 7자리. sha-뒤에 이 값을 넣는다', output: '5c9a7e0' },
        ],
        check: 'overlays/dev와 overlays/prod에 kustomization.yaml이 있고 newTag가 sha-<내 커밋 7자리>면 된다.',
      },
      events: [
        { id: 'e0', time: '0s', from: 'pc', to: 'app', kind: 'request', label: 'git ls-remote', description: '앱 저장소 main이 가리키는 최신 커밋을 묻는다' },
        { id: 'e0b', time: '0.5s', from: 'app', to: 'pc', kind: 'response', label: '5c9a7e0', description: '커밋 해시가 돌아온다. 앞 7자리가 GHCR 이미지 태그 sha-5c9a7e0이 된다' },
        { id: 'e1', time: '1s', from: 'pc', to: 'repo', kind: 'data', label: 'overlays/', description: '환경별 차이만 적은 overlay를 만든다', apply: { nodes: { repo: { items: [chip('b', 'base/ deployment · service'), chip('d', 'overlays/dev · sha-5c9a7e0', 'new'), chip('p', 'overlays/prod · ×2', 'new')] } } } },
      ],
    },
    {
      id: 'render',
      title: 'kubectl kustomize로 결과 보기',
      detail: [
        '클러스터에 올리기 전에 렌더링 결과를 본다. dev는 네임스페이스 hello-dev, 이미지 태그 sha-5c9a7e0가 들어갔고, prod는 hello-prod와 replicas 2가 들어갔다.',
        'Argo CD의 repo-server도 이 overlay를 kustomize로 렌더링하므로 결과는 대체로 같다. 다만 repo-server는 자기 이미지에 들어 있는 kustomize 버전을 쓰므로, kubectl에 들어 있는 버전과 달라 드물게 결과가 다를 수 있다.',
      ],
      lab: {
        commands: [
          { cmd: 'kubectl kustomize overlays/dev | grep -E "namespace:|replicas:|image:"', output: '  namespace: hello-dev\n  namespace: hello-dev\n  replicas: 1\n        image: ghcr.io/<your-github-id>/hello-api:sha-5c9a7e0' },
          { cmd: 'kubectl kustomize overlays/prod | grep -E "namespace:|replicas:|image:"', output: '  namespace: hello-prod\n  namespace: hello-prod\n  replicas: 2\n        image: ghcr.io/<your-github-id>/hello-api:sha-5c9a7e0' },
        ],
        check: 'dev는 hello-dev·1개, prod는 hello-prod·2개이고 이미지에 sha- 태그가 붙으면 된다.',
      },
      enter: { nodes: { render: { status: 'idle' } }, edges: { 'repo-render': { hidden: false } } },
      events: [
        { id: 'e1', time: '0s', from: 'repo', to: 'render', kind: 'data', label: 'base + dev', description: 'base에 dev overlay를 덧씌운다' },
        { id: 'e2', time: '0.1s', from: 'render', to: 'render', kind: 'control', label: 'namespace · tag', description: '네임스페이스와 이미지 태그가 바뀐 최종 YAML이 나온다', apply: { nodes: { render: { items: [chip('o', 'hello-dev · sha-5c9a7e0', 'new')] } } } },
      ],
    },
    {
      id: 'apply',
      title: '손으로 한 번 적용해 보기',
      detail: [
        'Argo CD에 맡기기 전에 kubectl apply -k로 kind 클러스터에 직접 올려 이미지가 받아지고 파드가 Ready가 되는지 본다. GHCR 패키지가 private이면 여기서 ImagePullBackOff가 난다.',
        '확인이 끝나면 지운다. 10장부터는 클러스터를 손으로 바꾸지 않고 Argo CD가 이 저장소를 보고 맞춘다.',
      ],
      lab: {
        commands: [
          { cmd: 'kubectl create namespace hello-dev && kubectl apply -k overlays/dev', output: 'namespace/hello-dev created\nservice/hello-api created\ndeployment.apps/hello-api created' },
          { cmd: 'kubectl -n hello-dev rollout status deployment/hello-api', output: 'deployment "hello-api" successfully rolled out' },
          { cmd: 'kubectl -n hello-dev port-forward service/hello-api 8090:80 >/dev/null & sleep 2\ncurl -s "localhost:8090/hello?name=lab"; echo\nkill %1', note: '잠깐 열어 응답을 보고 닫는다', output: '{"message":"hello, lab","version":"5c9a7e0"}' },
          { cmd: 'kubectl delete -k overlays/dev', note: '확인했으면 지운다 (네임스페이스는 Argo CD가 다시 만든다)', output: 'service "hello-api" deleted from hello-dev namespace\ndeployment.apps "hello-api" deleted from hello-dev namespace' },
        ],
        check: 'rollout이 성공하고 응답의 version이 overlay에 적은 커밋 7자리와 같으면 된다.',
      },
      enter: { nodes: { ns: { status: 'idle' } }, edges: { 'render-api': { hidden: false }, 'api-ns': { hidden: false } } },
      events: [
        { id: 'e1', time: '0s', from: 'render', to: 'api', kind: 'request', label: 'apply -k', description: '렌더링한 결과를 API 서버에 적용한다' },
        { id: 'e2', time: '5s', from: 'api', to: 'ns', kind: 'control', label: 'pull sha-5c9a7e0', description: 'kind 노드가 GHCR에서 이미지를 받아 파드를 띄운다', apply: { nodes: { ns: { status: 'active' } } } },
        { id: 'e3', time: '10s', from: 'ns', to: 'pc', kind: 'response', label: 'version 5c9a7e0', description: '응답의 version으로 어떤 이미지가 떴는지 안다', apply: { nodes: { ns: { status: 'idle' } } } },
      ],
    },
    {
      id: 'push',
      title: 'GitHub에 push',
      detail: [
        'GitHub에서 public 저장소 hello-manifests를 만들고(README 없이) push한다. public이면 Argo CD가 인증 정보 없이 읽을 수 있다. private으로 두려면 10장에서 Argo CD에 저장소 자격 증명을 등록해야 한다.',
        '이제 이 저장소의 main이 hello-api 배포의 단일 진실 공급원이다.',
      ],
      lab: {
        commands: [
          { cmd: 'git add . && git commit -m "hello-api base와 dev·prod overlay"', output: '[main (root-commit) 8b1e0d2] hello-api base와 dev·prod overlay\n 5 files changed, 82 insertions(+)\n create mode 100644 base/deployment.yaml\n ...' },
          { cmd: 'git remote add origin https://github.com/<your-github-id>/hello-manifests.git\ngit push -u origin main', note: 'GitHub 웹에서 빈 public 저장소를 먼저 만든다', output: "...\nTo https://github.com/<your-github-id>/hello-manifests.git\n * [new branch]      main -> main\nbranch 'main' set up to track 'origin/main'." },
        ],
        check: 'GitHub의 hello-manifests 저장소에 base/와 overlays/가 보이면 된다.',
      },
      events: [
        { id: 'e1', time: '0s', from: 'pc', to: 'repo', kind: 'command', label: 'git push', description: '매니페스트 저장소를 GitHub에 올린다', apply: { nodes: { repo: { status: 'active', sublabel: 'github · main' } } } },
        { id: 'e2', time: '1s', from: 'repo', to: 'repo', kind: 'control', label: '단일 진실 공급원', description: '이제 이 저장소의 main이 원하는 상태다', apply: { nodes: { repo: { status: 'idle' } } } },
      ],
    },
  ],
  summary: {
    points: [
      '앱 저장소는 이미지를 만들고, 매니페스트 저장소(hello-manifests)는 어떤 이미지를 어디에 띄울지 적는다.',
      'kustomize base에 공통 매니페스트를, overlay에 네임스페이스·replicas·이미지 태그 같은 환경 차이만 둔다.',
      'kubectl kustomize로 렌더링 결과를 확인하고 kubectl apply -k로 적용한다. Argo CD도 같은 결과를 적용한다.',
      '이미지 태그는 sha-<커밋 7자리>라서 응답의 version과 매니페스트의 태그로 배포된 코드를 추적한다.',
    ],
    commands: ['kubectl kustomize overlays/dev', 'kubectl apply -k overlays/dev', 'git push -u origin main'],
  },
}

export default lesson
