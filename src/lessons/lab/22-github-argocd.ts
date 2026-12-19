import type { Lesson, NodeItem, NodePatch } from '../types'

const REPO = 'https://github.com/<your-github-id>/k8s-lab-gitops.git'

const deployment = (replicas: number, text: string) => `apiVersion: apps/v1
kind: Deployment
metadata:
  name: web
spec:
  replicas: ${replicas}
  selector:
    matchLabels:
      app: web
  template:
    metadata:
      labels:
        app: web
    spec:
      containers:
      - name: echo
        image: hashicorp/http-echo:1.0
        args: ["-text=${text}"]
        ports:
        - containerPort: 5678
`

const SERVICE_YAML = `apiVersion: v1
kind: Service
metadata:
  name: web
spec:
  selector:
    app: web
  ports:
  - port: 80
    targetPort: 5678
`

const APP_YAML = `apiVersion: argoproj.io/v1alpha1
kind: Application
metadata:
  name: web
  namespace: argocd
spec:
  project: default
  source:
    repoURL: ${REPO}
    targetRevision: main
    path: apps/web
  destination:
    server: https://kubernetes.default.svc
    namespace: web-gitops
  syncPolicy:
    automated:
      prune: true
      selfHeal: true
    syncOptions:
    - CreateNamespace=true
`

const status = (sync: string, health: string, tone?: NodeItem['tone']): NodeItem[] => [
  { id: 's', label: sync, tone },
  { id: 'h', label: health },
]
const pods = (n: number, text: string): Record<string, NodePatch> =>
  Object.fromEntries([1, 2, 3, 4, 5].map((i) => [`p${i}`, i <= n ? { status: 'running' as const, sublabel: text } : { status: 'hidden' as const }]))

const CURL = "kubectl run tester -n web-gitops -q --rm -i --restart=Never --image=curlimages/curl:8.24.0 -- curl -s web"

const lesson: Lesson = {
  id: 'lab-22-github-argocd',
  category: 'lab',
  order: 22,
  section: 'Part3. 고급 패턴과 배포 자동화',
  title: 'GitHub 저장소로 Argo CD 배포',
  subtitle: '내 GitHub 공개 저장소를 원하는 상태로 삼아, git push 한 번으로 배포하고 git revert로 되돌린다',
  related: ['cicd-gitops', 'cicd-argocd-sync', 'cicd-argocd-selfheal-rollback', 'cicd-end-to-end'],
  lab: {
    prerequisites: [
      '11장에서 만든 kind 클러스터 lab (kind v0.33.0, Kubernetes v1.37.0, 컨텍스트 kind-lab)',
      '20장에서 설치한 Argo CD v3.6.7 (argocd 네임스페이스)',
      'GitHub 계정과 git. push 인증은 gh auth login(GitHub CLI) 또는 개인 액세스 토큰으로 한다',
      '실습 폴더 ~/k8s-lab/22-github-argocd',
    ],
    cleanup: [
      'kubectl delete application web -n argocd',
      'kubectl delete namespace web-gitops --ignore-not-found',
      '# GitHub 저장소 k8s-lab-gitops는 GitHub 웹의 Settings에서 직접 지운다',
    ],
  },
  intro: {
    problem: '20장은 남이 만든 예제 저장소를 배포했다. 실제로는 내 앱의 매니페스트를 내 저장소에 두고, 바꾸고 싶을 때 kubectl이 아니라 git으로 바꿔야 누가 언제 무엇을 바꿨는지 남는다.',
    why: [
      'GitOps에서는 Git 저장소가 클러스터의 원하는 상태다. 배포는 매니페스트를 고친 커밋을 push하는 것이고, 롤백은 그 커밋을 되돌리는 것이다. Argo CD가 저장소를 주기적으로 읽어 클러스터를 그 상태로 맞춘다.',
      '공개 저장소는 Argo CD에 자격 증명을 등록하지 않아도 읽힌다. 이 장의 명령과 파일에 있는 <your-github-id>는 자리표시다. 내 GitHub 아이디로 바꿔서 쓴다.',
      '이 장은 Argo CD v3.6.7, Kubernetes v1.37.0(kind v0.33.0), hashicorp/http-echo:1.0 이미지로 실습한다.',
    ],
    goals: [
      '매니페스트를 내 GitHub 공개 저장소에 올린다',
      'Application이 그 저장소의 apps/web을 클러스터에 맞춘다',
      'git push만으로 새 버전이 배포된다',
      'kubectl로 바꾼 것은 selfHeal이 되돌린다',
      'git revert로 롤백한다',
    ],
  },
  nodes: [
    { id: 'worker', label: '워커 노드', kind: 'node', x: 500, y: 450, w: 960, h: 260, sublabel: 'ns web-gitops' },
    { id: 'mac', label: '내 맥', kind: 'client', x: 110, y: 90, sublabel: 'git · kubectl' },
    { id: 'github', label: 'GitHub 저장소', kind: 'git', x: 370, y: 90, w: 220, sublabel: 'k8s-lab-gitops', items: [] },
    { id: 'argocd', label: 'Argo CD', kind: 'controller', x: 640, y: 90, w: 220, sublabel: 'app controller', items: [] },
    { id: 'apiserver', label: 'API 서버', kind: 'apiserver', x: 880, y: 90, w: 180, sublabel: 'kube-apiserver' },
    { id: 'svc', label: 'Service web', kind: 'service', x: 170, y: 455, w: 180, status: 'hidden' },
    { id: 'p1', label: '파드 1', kind: 'pod', x: 420, y: 400, w: 190, status: 'hidden' },
    { id: 'p2', label: '파드 2', kind: 'pod', x: 640, y: 400, w: 190, status: 'hidden' },
    { id: 'p3', label: '파드 3', kind: 'pod', x: 860, y: 400, w: 190, status: 'hidden' },
    { id: 'p4', label: '파드 4', kind: 'pod', x: 420, y: 510, w: 190, status: 'hidden' },
    { id: 'p5', label: '파드 5', kind: 'pod', x: 640, y: 510, w: 190, status: 'hidden' },
  ],
  edges: [
    { id: 'mac-github', from: 'mac', to: 'github', label: 'git push' },
    { id: 'argocd-github', from: 'argocd', to: 'github', label: 'poll', dashed: true },
    { id: 'argocd-api', from: 'argocd', to: 'apiserver', label: 'apply' },
    { id: 'mac-api', from: 'mac', to: 'apiserver', dashed: true, hidden: true },
    { id: 'svc-p1', from: 'svc', to: 'p1', hidden: true },
    { id: 'svc-p2', from: 'svc', to: 'p2', hidden: true },
    { id: 'svc-p3', from: 'svc', to: 'p3', hidden: true },
  ],
  steps: [
    {
      id: 'repo',
      title: '내 저장소에 매니페스트 올리기',
      detail: [
        'GitHub에 공개 저장소 k8s-lab-gitops를 만들고, apps/web 폴더에 Deployment와 Service를 올린다. 저장소 이름은 달라도 되지만, 그러면 뒤의 repoURL도 같이 바꾼다.',
        '저장소는 GitHub 웹에서 만들어도 되고 GitHub CLI(gh)로 만들어도 된다. 아래 명령의 <your-github-id>는 내 아이디로 바꾼다.',
      ],
      lab: {
        files: [
          { path: 'apps/web/deployment.yaml', lang: 'yaml', content: deployment(2, 'v1') },
          { path: 'apps/web/service.yaml', lang: 'yaml', content: SERVICE_YAML },
        ],
        commands: [
          { cmd: 'mkdir -p ~/k8s-lab/22-github-argocd/apps/web && cd ~/k8s-lab/22-github-argocd', note: '실습 폴더를 만들고, 위 두 파일을 apps/web 아래에 만든다' },
          { cmd: 'gh repo create k8s-lab-gitops --public', note: 'gh를 쓰지 않으면 GitHub 웹에서 빈 공개 저장소를 만든다', output: '✓ Created repository <your-github-id>/k8s-lab-gitops on github.com\n  https://github.com/<your-github-id>/k8s-lab-gitops' },
          {
            cmd: `git init -b main\ngit add apps\ngit commit -m "web v1"\ngit remote add origin ${REPO}\ngit push -u origin main`,
            note: '<your-github-id>를 내 아이디로 바꾼 뒤 실행한다',
          },
        ],
        check: '브라우저에서 https://github.com/<your-github-id>/k8s-lab-gitops 에 apps/web의 두 파일이 보이면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'mac', to: 'mac', kind: 'command', label: 'git commit', description: '매니페스트 두 개를 커밋한다' },
        { id: 'e2', time: '5s', from: 'mac', to: 'github', kind: 'data', label: 'git push', description: '공개 저장소의 main 브랜치에 올린다', apply: { nodes: { github: { items: [{ id: 'c1', label: 'web v1', tone: 'new' }] } } } },
      ],
    },
    {
      id: 'app',
      title: 'Application으로 저장소 연결',
      detail: [
        'Application은 "이 저장소의 이 경로를 이 클러스터의 이 네임스페이스에 맞춰라"라는 선언이다. 공개 저장소라 저장소 자격 증명을 등록하지 않아도 Argo CD의 repo-server가 읽을 수 있다.',
        'syncPolicy.automated를 켜면 차이를 발견하는 즉시 맞춘다. prune: true는 Git에서 지운 오브젝트를 클러스터에서도 지우고, selfHeal: true는 클러스터를 손으로 바꾼 것을 Git 상태로 되돌린다. CreateNamespace=true로 web-gitops 네임스페이스도 Argo CD가 만든다.',
      ],
      lab: {
        files: [{ path: 'application.yaml', lang: 'yaml', content: APP_YAML }],
        commands: [
          { cmd: 'kubectl apply -f application.yaml', note: 'repoURL의 <your-github-id>를 바꿨는지 먼저 확인한다', output: 'application.argoproj.io/web created' },
          { cmd: 'kubectl get applications -n argocd', output: 'NAME   SYNC STATUS   HEALTH STATUS\nweb    Synced        Healthy' },
          { cmd: 'kubectl get deploy,svc -n web-gitops', output: 'NAME                  READY   UP-TO-DATE   AVAILABLE   AGE\ndeployment.apps/web   2/2     2            2           40s\n\nNAME          TYPE        CLUSTER-IP     EXTERNAL-IP   PORT(S)   AGE\nservice/web   ClusterIP   10.96.88.140   <none>        80/TCP    40s' },
          { cmd: CURL, output: 'v1' },
        ],
        check: 'SYNC STATUS가 Synced, HEALTH STATUS가 Healthy면 된다. Unknown이나 ComparisonError면 repoURL의 아이디를 확인한다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'mac', to: 'apiserver', kind: 'request', label: 'Application', description: 'kubectl이 Application web을 argocd 네임스페이스에 만든다', apply: { edges: { 'mac-api': { hidden: false } } } },
        { id: 'e2', time: '1s', from: 'argocd', to: 'github', kind: 'request', label: 'git fetch', description: 'Argo CD가 저장소의 main에서 apps/web을 읽는다', apply: { nodes: { argocd: { items: status('OutOfSync', 'Missing', 'warn') } } } },
        {
          id: 'e3',
          time: '2s',
          from: 'argocd',
          to: 'apiserver',
          kind: 'command',
          label: 'sync',
          description: '네임스페이스 web-gitops를 만들고 Deployment와 Service를 적용한다',
          apply: { nodes: { ...pods(2, 'v1'), svc: { status: 'idle' } }, edges: { 'svc-p1': { hidden: false }, 'svc-p2': { hidden: false } } },
        },
        { id: 'e4', time: '20s', from: 'argocd', to: 'argocd', kind: 'control', label: 'Synced', description: '클러스터가 Git과 같아지고 파드가 Ready라 Synced·Healthy가 된다', apply: { nodes: { argocd: { items: status('Synced', 'Healthy', 'committed') } } } },
      ],
    },
    {
      id: 'push',
      title: 'git push로 배포',
      detail: [
        'deployment.yaml의 텍스트를 v2로, replicas를 3으로 바꿔 push한다. kubectl은 쓰지 않는다.',
        'Argo CD는 기본으로 120초마다, 여기에 최대 60초의 지터를 더해 저장소를 다시 읽는다. 그래서 push 뒤 길게는 3분쯤 기다릴 수 있다. 바로 반영하려면 refresh 어노테이션을 붙이거나 UI의 Refresh를 누른다. 운영에서는 GitHub 웹훅을 걸어 push 즉시 알린다.',
      ],
      lab: {
        files: [{ path: 'apps/web/deployment.yaml', lang: 'yaml', content: deployment(3, 'v2') }],
        commands: [
          { cmd: 'git commit -am "web v2, replicas 3"\ngit push', note: '위 내용으로 deployment.yaml을 고친 뒤 실행한다' },
          { cmd: 'kubectl annotate application web -n argocd argocd.argoproj.io/refresh=normal --overwrite', note: '기다리지 않고 바로 다시 읽게 한다(선택)', output: 'application.argoproj.io/web annotated' },
          { cmd: 'kubectl get deploy web -n web-gitops', output: 'NAME   READY   UP-TO-DATE   AVAILABLE   AGE\nweb    3/3     3            3           5m' },
          { cmd: CURL, output: 'v2' },
        ],
        check: 'READY가 3/3이고 응답이 v2면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'mac', to: 'github', kind: 'data', label: 'git push', description: 'v2, replicas 3 커밋을 올린다', apply: { nodes: { github: { items: [{ id: 'c1', label: 'web v1' }, { id: 'c2', label: 'web v2 ×3', tone: 'new' }] } } } },
        { id: 'e2', time: '2m 40s', from: 'argocd', to: 'github', kind: 'request', label: 'poll', description: '다음 주기에 새 커밋을 발견한다. refresh 어노테이션을 붙였다면 곧바로 읽는다', apply: { nodes: { argocd: { items: status('OutOfSync', 'Healthy', 'warn') } } } },
        { id: 'e3', time: '2m 41s', from: 'argocd', to: 'apiserver', kind: 'command', label: 'auto sync', description: '자동 동기화가 바뀐 Deployment를 적용한다. 롤링 업데이트로 파드가 v2 3개로 바뀐다', apply: { nodes: pods(3, 'v2'), edges: { 'svc-p3': { hidden: false } } } },
        { id: 'e4', time: '3m 10s', from: 'argocd', to: 'argocd', kind: 'control', label: 'Synced', description: '다시 Git과 같아진다', apply: { nodes: { argocd: { items: status('Synced', 'Healthy', 'committed') } } } },
      ],
    },
    {
      id: 'selfheal',
      title: '손으로 바꾸면 되돌아온다',
      detail: [
        'kubectl로 replicas를 5로 바꿔 본다. 클러스터가 Git과 달라지는 것을 드리프트라고 한다.',
        'selfHeal이 켜져 있으면 Argo CD가 차이를 보고 곧바로 Git의 replicas 3으로 되돌린다. 급할 때 손으로 고친 것도 Git에 커밋하지 않으면 사라진다는 뜻이다. 바꾸고 싶으면 Git을 바꾼다.',
      ],
      note: 'HPA처럼 다른 컨트롤러가 replicas를 바꾸는 경우에는 매니페스트에서 replicas를 빼거나 ignoreDifferences를 설정해 둘이 다투지 않게 한다.',
      lab: {
        commands: [
          { cmd: 'kubectl scale deployment web -n web-gitops --replicas=5', output: 'deployment.apps/web scaled' },
          { cmd: 'kubectl get deploy web -n web-gitops -w', note: '5로 늘었다가 곧 3으로 돌아온다. Ctrl+C로 멈춘다', output: 'NAME   READY   UP-TO-DATE   AVAILABLE   AGE\nweb    3/5     5            3           8m\nweb    3/3     3            3           8m' },
        ],
        check: '잠시 뒤 READY가 3/3으로 돌아오면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'mac', to: 'apiserver', kind: 'command', label: 'scale 5', description: 'kubectl로 replicas를 5로 바꾼다', apply: { nodes: pods(5, 'v2') } },
        { id: 'e2', time: '1s', from: 'argocd', to: 'argocd', kind: 'control', label: 'OutOfSync', description: '라이브 상태가 Git의 replicas 3과 달라진 것을 감지한다', apply: { nodes: { argocd: { items: status('OutOfSync', 'Healthy', 'warn') } } } },
        { id: 'e3', time: '6s', from: 'argocd', to: 'apiserver', kind: 'command', label: 'self-heal', description: 'Git 상태로 다시 적용해 replicas를 3으로 되돌린다', apply: { nodes: { ...pods(3, 'v2'), argocd: { items: status('Synced', 'Healthy', 'committed') } } } },
      ],
    },
    {
      id: 'revert',
      title: 'git revert로 롤백',
      detail: [
        'v2에 문제가 있다고 하자. GitOps의 롤백은 클러스터를 직접 만지지 않고, 문제 커밋을 되돌리는 새 커밋을 push하는 것이다. 이력이 그대로 남아 누가 언제 왜 되돌렸는지 보인다.',
        'Argo CD가 되돌린 커밋을 동기화하면 Deployment가 v1, replicas 2로 돌아간다. 옛 ReplicaSet이 남아 있으므로 같은 템플릿이면 그것을 다시 늘린다.',
      ],
      lab: {
        commands: [
          { cmd: 'git revert --no-edit HEAD\ngit push', note: '바로 앞 커밋(web v2, replicas 3)을 되돌린다' },
          { cmd: 'kubectl annotate application web -n argocd argocd.argoproj.io/refresh=normal --overwrite', output: 'application.argoproj.io/web annotated' },
          { cmd: CURL, output: 'v1' },
          { cmd: 'git log --oneline', output: 'c3d4e5f (HEAD -> main, origin/main) Revert "web v2, replicas 3"\nb2c3d4e web v2, replicas 3\na1b2c3d web v1' },
        ],
        check: '응답이 v1이고 kubectl get deploy web -n web-gitops 의 READY가 2/2면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'mac', to: 'github', kind: 'data', label: 'git revert', description: '되돌리는 커밋을 push한다. 이전 커밋은 지워지지 않고 남는다', apply: { nodes: { github: { items: [{ id: 'c1', label: 'web v1' }, { id: 'c2', label: 'web v2 ×3' }, { id: 'c3', label: 'Revert', tone: 'new' }] } } } },
        { id: 'e2', time: '5s', from: 'argocd', to: 'github', kind: 'request', label: 'refresh', description: 'refresh 어노테이션으로 바로 다시 읽어 OutOfSync를 판정한다', apply: { nodes: { argocd: { items: status('OutOfSync', 'Healthy', 'warn') } } } },
        { id: 'e3', time: '6s', from: 'argocd', to: 'apiserver', kind: 'command', label: 'auto sync', description: 'v1, replicas 2를 적용한다. 옛 ReplicaSet을 다시 늘리고 v2를 줄인다', apply: { nodes: pods(2, 'v1'), edges: { 'svc-p3': { hidden: true } } } },
        { id: 'e4', time: '30s', from: 'argocd', to: 'argocd', kind: 'control', label: 'Synced', description: 'Git의 최신 커밋(Revert)과 클러스터가 같아진다', apply: { nodes: { argocd: { items: status('Synced', 'Healthy', 'committed') } } } },
      ],
    },
  ],
  summary: {
    points: [
      'GitOps에서는 Git 저장소가 원하는 상태다. 배포는 커밋 push, 롤백은 git revert다.',
      '공개 저장소는 자격 증명 없이 Application의 repoURL만으로 연결된다. 비공개 저장소는 저장소 자격 증명을 등록해야 한다.',
      'Argo CD는 기본으로 약 2–3분마다 저장소를 읽는다(120초 + 지터 최대 60초). 바로 반영하려면 refresh하거나 웹훅을 건다.',
      'automated의 selfHeal은 손으로 바꾼 것을 되돌리고, prune은 Git에서 지운 오브젝트를 클러스터에서도 지운다.',
    ],
    commands: [
      'kubectl get applications -n argocd',
      'kubectl annotate application <app> -n argocd argocd.argoproj.io/refresh=normal --overwrite',
      'git revert --no-edit HEAD && git push',
    ],
  },
}

export default lesson
