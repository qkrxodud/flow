import type { Lesson, NodeItem } from '../types'

const chip = (id: string, label: string, tone: NodeItem['tone'] = 'default'): NodeItem => ({ id, label, tone })

const ARGO = 'v3.6.7'

const app = (auto: boolean) => `apiVersion: argoproj.io/v1alpha1
kind: Application
metadata:
  name: hello-dev
  namespace: argocd
spec:
  project: default
  source:
    repoURL: https://github.com/<your-github-id>/hello-manifests.git
    targetRevision: main
    path: overlays/dev
  destination:
    server: https://kubernetes.default.svc
    namespace: hello-dev
  syncPolicy:
${auto ? '    automated:\n      prune: true\n      selfHeal: true\n' : ''}    syncOptions:
    - CreateNamespace=true
`

const lesson: Lesson = {
  id: 'cicd-lab-10-argocd-sync',
  category: 'cicd-lab',
  order: 10,
  section: 'Part3. CD와 GitOps',
  title: 'Argo CD 동기화',
  subtitle: 'kind 클러스터의 Argo CD에 hello-dev Application을 만들어 hello-manifests의 dev overlay를 동기화하고, 수동 Sync에서 자동 동기화로 넘어간다',
  related: ['cicd-argocd-sync', 'cicd-gitops', 'cicd-argocd-selfheal-rollback'],
  lab: {
    prerequisites: [
      '09장 완료: GitHub public 저장소 <your-github-id>/hello-manifests (base, overlays/dev, overlays/prod)',
      `쿠버네티스 실습 20장과 같은 Argo CD ${ARGO}이 kind-lab의 argocd 네임스페이스에 설치되어 있으면 1단계를 건너뛴다`,
    ],
    cleanup: ['# 11–13장에서 이 Application을 그대로 쓴다. 이 장만 되돌리려면:', 'kubectl -n argocd delete application hello-dev', 'kubectl delete namespace hello-dev'],
  },
  nodes: [
    { id: 'pc', label: '내 터미널', kind: 'client', x: 100, y: 100, w: 150, sublabel: 'kubectl' },
    { id: 'github', label: 'hello-manifests', kind: 'git', x: 380, y: 100, w: 210, sublabel: 'overlays/dev · main' },
    { id: 'repo', label: 'repo-server', kind: 'pipeline', x: 380, y: 300, w: 190, sublabel: 'kustomize build', status: 'hidden' },
    { id: 'ctrl', label: 'app-controller', kind: 'controller', x: 680, y: 300, w: 210, sublabel: '비교 · Sync', status: 'hidden', items: [] },
    { id: 'appcr', label: 'Application', kind: 'config', x: 680, y: 100, w: 200, sublabel: 'hello-dev', status: 'hidden' },
    { id: 'ns', label: 'hello-dev', kind: 'pod', x: 680, y: 500, w: 200, sublabel: 'hello-api', status: 'hidden' },
    { id: 'api', label: 'API 서버', kind: 'apiserver', x: 110, y: 330, w: 160, sublabel: 'kind-lab' },
  ],
  edges: [
    { id: 'pc-api', from: 'pc', to: 'api', label: 'kubectl', dashed: true },
    { id: 'pc-appcr', from: 'pc', to: 'appcr', label: 'apply', hidden: true },
    { id: 'appcr-ctrl', from: 'appcr', to: 'ctrl', dashed: true, hidden: true },
    { id: 'ctrl-repo', from: 'ctrl', to: 'repo', hidden: true },
    { id: 'repo-github', from: 'repo', to: 'github', label: 'git fetch', dashed: true, hidden: true },
    { id: 'ctrl-ns', from: 'ctrl', to: 'ns', label: 'apply', hidden: true },
  ],
  intro: {
    problem:
      '매니페스트 저장소를 만들어도 누군가 kubectl apply를 해야 클러스터가 바뀐다. 사람이 하면 빠뜨리거나 다른 커밋을 적용하고, CI가 하면 클러스터 자격 증명을 CI에 맡겨야 한다.',
    why: [
      `Argo CD는 클러스터 안에서 돌며 Git을 읽어 와 클러스터를 맞춘다. 이 장은 쿠버네티스 실습 20장과 같은 버전(Argo CD ${ARGO})과 같은 설치 방식(공식 install.yaml을 server-side apply)을 쓴다.`,
      'Application 리소스에 저장소, 경로(overlays/dev), 리비전(main), 대상 네임스페이스를 적으면 repo-server가 kustomize로 렌더링하고 application-controller가 클러스터와 비교해 OutOfSync를 판정한다. 처음엔 수동 Sync로 동작을 보고, 다음에 automated로 바꾼다.',
    ],
    goals: [`Argo CD ${ARGO} 설치 확인`, 'Application으로 overlays/dev 연결', 'OutOfSync → Sync → Synced·Healthy', 'automated(prune, selfHeal)로 바꾸기', '새로 고침 주기(기본 약 3분)와 즉시 새로 고침'],
  },
  steps: [
    {
      id: 'install',
      title: `Argo CD ${ARGO} 준비`,
      detail: [
        '쿠버네티스 실습 20장에서 이미 설치했다면 파드가 Running인지만 보고 넘어간다. 없다면 20장과 같은 명령으로 설치한다.',
        'install.yaml은 CRD가 커서 server-side apply로 적용한다. 버전 태그를 고정했으므로 다시 실행해도 같은 버전이 설치된다.',
      ],
      lab: {
        commands: [
          { cmd: 'kubectl config use-context kind-lab && kubectl -n argocd get pods', note: '설치돼 있는지 먼저 본다', output: 'NAME                                                READY   STATUS    RESTARTS   AGE\nargocd-application-controller-0                     1/1     Running   0          2d\nargocd-applicationset-controller-6c6f8b7c9d-7k2lm   1/1     Running   0          2d\nargocd-dex-server-5b9c6d8f7d-q8w2x                  1/1     Running   0          2d\nargocd-notifications-controller-7d8f9c6b5-m4n7p     1/1     Running   0          2d\nargocd-redis-6f7b8c9d5f-x9z2k                       1/1     Running   0          2d\nargocd-repo-server-7c8d9e6f5b-j3k8l                 1/1     Running   0          2d\nargocd-server-5d6e7f8c9b-p2q4r                      1/1     Running   0          2d' },
          { cmd: `kubectl create namespace argocd\nkubectl apply -n argocd --server-side --force-conflicts -f https://raw.githubusercontent.com/argoproj/argo-cd/${ARGO}/manifests/install.yaml\nkubectl wait -n argocd --for=condition=Available deployment --all --timeout=300s`, note: '없을 때만 실행한다 (쿠버네티스 실습 20장과 같다). 끝의 몇 줄만 보였다. 모든 Deployment가 condition met이면 설치가 끝난 것이다', output: 'namespace/argocd created\n…\nservice/argocd-server serverside-applied\n…\ndeployment.apps/argocd-applicationset-controller condition met\ndeployment.apps/argocd-dex-server condition met\ndeployment.apps/argocd-notifications-controller condition met\ndeployment.apps/argocd-redis condition met\ndeployment.apps/argocd-repo-server condition met\ndeployment.apps/argocd-server condition met' },
        ],
        check: 'argocd 네임스페이스의 파드가 모두 Running이고 argocd-application-controller-0이 보이면 된다.',
      },
      enter: { nodes: { repo: { status: 'idle' }, ctrl: { status: 'idle' } } },
      events: [
        { id: 'e1', time: '0s', from: 'pc', to: 'api', kind: 'request', label: 'get pods', description: 'kubectl이 API 서버에 argocd 네임스페이스의 파드 목록을 묻는다', apply: { nodes: { api: { status: 'active' } } } },
        {
          id: 'e2',
          time: '0.1s',
          from: 'api',
          to: 'pc',
          kind: 'response',
          label: 'Running ×7',
          description: '파드 7개가 Running이다. repo-server와 application-controller가 준비돼 있다',
          apply: { nodes: { api: { status: 'idle' }, repo: { status: 'running' }, ctrl: { status: 'running' } } },
        },
      ],
    },
    {
      id: 'app',
      title: 'Application 만들기 (수동 Sync)',
      detail: [
        'syncPolicy에 automated 없이 CreateNamespace=true만 두고 만든다. Argo CD는 저장소를 렌더링해 클러스터와 비교하지만 아직 적용하지 않는다.',
        'hello-dev 네임스페이스에 아무것도 없으니 STATUS는 OutOfSync, HEALTH는 Missing이다.',
      ],
      lab: {
        files: [{ path: 'argocd/hello-dev.yaml', lang: 'yaml', content: app(false) }],
        commands: [
          { cmd: 'mkdir -p ~/cicd-lab/argocd && cd ~/cicd-lab/argocd', note: '위 파일을 hello-dev.yaml로 저장한다 (경로는 ~/cicd-lab/argocd/hello-dev.yaml)' },
          { cmd: 'kubectl apply -f hello-dev.yaml', output: 'application.argoproj.io/hello-dev created' },
          { cmd: 'kubectl -n argocd get application hello-dev', note: '몇 초 뒤', output: 'NAME        SYNC STATUS   HEALTH STATUS\nhello-dev   OutOfSync     Missing' },
        ],
        check: 'OutOfSync, Missing이면 된다. Unknown이면 저장소 주소나 public 여부를 확인한다.',
      },
      enter: { nodes: { appcr: { status: 'idle' } }, edges: { 'pc-appcr': { hidden: false }, 'appcr-ctrl': { hidden: false }, 'ctrl-repo': { hidden: false }, 'repo-github': { hidden: false } } },
      events: [
        { id: 'e1', time: '0s', from: 'pc', to: 'appcr', kind: 'command', label: 'apply', description: 'Application hello-dev를 만든다' },
        { id: 'e2', time: '0.1s', from: 'appcr', to: 'ctrl', kind: 'data', label: 'watch', description: '컨트롤러가 새 Application을 받는다' },
        { id: 'e3', time: '0.2s', from: 'repo', to: 'github', kind: 'request', label: 'git fetch', description: 'repo-server가 main의 overlays/dev를 받아 kustomize로 렌더링한다' },
        { id: 'e4', time: '1s', from: 'ctrl', to: 'ctrl', kind: 'control', label: 'OutOfSync', description: '클러스터에 없으니 OutOfSync · Missing으로 판정한다', apply: { nodes: { ctrl: { items: [chip('s', 'OutOfSync · Missing', 'warn')] } } } },
      ],
    },
    {
      id: 'sync',
      title: 'Sync로 적용하기',
      detail: [
        'Sync는 Application의 operation 필드에 동기화 작업을 기록하는 것이다. UI의 SYNC 버튼이나 argocd app sync도 같은 일을 한다. 여기서는 CLI 없이 kubectl patch로 요청한다.',
        '컨트롤러가 렌더링한 매니페스트를 적용하고, 네임스페이스 hello-dev는 CreateNamespace=true로 함께 만든다. 파드가 Ready가 되면 Synced · Healthy다.',
      ],
      lab: {
        commands: [
          { cmd: `kubectl -n argocd patch application hello-dev --type merge -p '{"operation":{"initiatedBy":{"username":"lab"},"sync":{"revision":"main"}}}'`, note: 'Sync를 요청한다 (argocd CLI가 있으면 argocd app sync hello-dev)', output: 'application.argoproj.io/hello-dev patched' },
          { cmd: 'kubectl -n argocd get application hello-dev', note: '30초쯤 뒤', output: 'NAME        SYNC STATUS   HEALTH STATUS\nhello-dev   Synced        Healthy' },
          { cmd: 'kubectl -n hello-dev get deploy,svc', output: 'NAME                        READY   UP-TO-DATE   AVAILABLE   AGE\ndeployment.apps/hello-api   1/1     1            1           30s\n\nNAME                TYPE        CLUSTER-IP     EXTERNAL-IP   PORT(S)   AGE\nservice/hello-api   ClusterIP   10.96.88.214   <none>        80/TCP    30s' },
        ],
        check: 'Synced, Healthy이고 hello-dev에 Deployment와 Service가 생기면 된다.',
      },
      enter: { nodes: { ns: { status: 'idle' } }, edges: { 'ctrl-ns': { hidden: false } } },
      events: [
        { id: 'e1', time: '0s', from: 'pc', to: 'appcr', kind: 'command', label: 'operation.sync', description: 'Application에 Sync 작업을 기록한다' },
        { id: 'e2', time: '0.1s', from: 'ctrl', to: 'ns', kind: 'request', label: 'apply', description: '렌더링한 매니페스트를 적용하고 네임스페이스도 만든다', apply: { nodes: { ns: { status: 'active' }, ctrl: { items: [chip('s', 'Synced · Progressing')] } } } },
        { id: 'e3', time: '20s', from: 'ns', to: 'ctrl', kind: 'response', label: 'Ready', description: '파드가 Ready가 되어 Healthy가 된다', apply: { nodes: { ns: { status: 'idle' }, ctrl: { items: [chip('s', 'Synced · Healthy', 'committed')] } } } },
      ],
    },
    {
      id: 'auto',
      title: '자동 동기화로 바꾸기',
      detail: [
        'syncPolicy.automated를 넣으면 Git과 클러스터가 다를 때 Argo CD가 알아서 Sync한다. prune은 Git에서 지운 리소스를 클러스터에서도 지우고, selfHeal은 손으로 바꾼 것을 Git 상태로 되돌린다(12장).',
        'Argo CD는 기본적으로 약 3분마다 저장소를 다시 읽는다. 기본 주기는 timeout.reconciliation 120초에 최대 60초의 지터를 더한 값이다. GitHub 웹훅은 로컬 kind 클러스터까지 닿지 않으니, 기다리기 싫으면 refresh 애너테이션으로 즉시 새로 고친다.',
      ],
      lab: {
        files: [{ path: 'argocd/hello-dev.yaml', lang: 'yaml', content: app(true) }],
        commands: [
          { cmd: 'kubectl apply -f hello-dev.yaml', note: 'automated를 넣고 저장한 뒤', output: 'application.argoproj.io/hello-dev configured' },
          { cmd: 'kubectl -n argocd get application hello-dev -o jsonpath=\'{.spec.syncPolicy.automated}\'; echo', output: '{"prune":true,"selfHeal":true}' },
          { cmd: 'kubectl -n argocd annotate application hello-dev argocd.argoproj.io/refresh=normal --overwrite', note: '저장소를 지금 다시 읽게 한다 (11·13장에서 자주 쓴다)', output: 'application.argoproj.io/hello-dev annotated' },
        ],
        check: 'automated에 prune과 selfHeal이 true로 보이면 된다.',
      },
      events: [
        { id: 'e1', time: '0s', from: 'pc', to: 'appcr', kind: 'command', label: 'automated', description: 'prune과 selfHeal이 켜진 자동 동기화로 바꾼다', apply: { nodes: { appcr: { sublabel: 'hello-dev · auto' } } } },
        { id: 'e2', time: '3m', from: 'repo', to: 'github', kind: 'request', label: '약 3분마다', description: '주기적으로 저장소를 다시 읽고, 바뀌면 자동으로 Sync한다' },
        { id: 'e3', time: '3m', from: 'pc', to: 'appcr', kind: 'control', label: 'refresh', description: '애너테이션으로 기다리지 않고 바로 새로 고칠 수 있다' },
      ],
    },
  ],
  summary: {
    points: [
      `Argo CD ${ARGO}을 쿠버네티스 실습 20장과 같은 방식으로 kind-lab에 두고, Application으로 hello-manifests의 overlays/dev를 연결한다.`,
      'repo-server가 kustomize로 렌더링하고 application-controller가 비교해 OutOfSync를 판정한다. Sync하면 Synced · Healthy가 된다.',
      'automated(prune, selfHeal)를 켜면 Git이 바뀔 때 자동으로 맞춘다.',
      '로컬 클러스터에는 웹훅이 닿지 않으니 약 3분 주기를 기다리거나 refresh 애너테이션으로 즉시 새로 고친다.',
    ],
    commands: ['kubectl apply -f ~/cicd-lab/argocd/hello-dev.yaml', 'kubectl -n argocd get application hello-dev', 'kubectl -n argocd annotate application hello-dev argocd.argoproj.io/refresh=normal --overwrite'],
  },
}

export default lesson
