import type { Lesson } from '../types'

const APP_YAML = `apiVersion: argoproj.io/v1alpha1
kind: Application
metadata:
  name: guestbook
  namespace: argocd
spec:
  project: default
  source:
    repoURL: https://github.com/argoproj/argocd-example-apps.git
    targetRevision: HEAD
    path: guestbook
  destination:
    server: https://kubernetes.default.svc
    namespace: guestbook
  syncPolicy:
    syncOptions:
    - CreateNamespace=true
`

const lesson: Lesson = {
  id: 'lab-20-argocd',
  category: 'lab',
  order: 20,
  section: 'Part3. 고급 패턴과 배포 자동화',
  title: 'GitOps와 Argo CD',
  subtitle: 'Argo CD를 설치하고 공개 예제 저장소의 guestbook을 Application으로 등록해 Sync, 드리프트, 자가 치유를 직접 본다',
  related: ['cicd-gitops', 'cicd-argocd-sync', 'cicd-argocd-selfheal-rollback'],
  lab: {
    prerequisites: [
      '11장에서 만든 kind 클러스터 lab (kind v0.33.0, Kubernetes v1.37.0, 컨텍스트 kind-lab)',
      '인터넷 연결 (Argo CD가 GitHub 저장소를 읽는다)',
      '선택: Argo CD CLI (brew install argocd)',
      '실습 폴더 ~/k8s-lab/20-argocd',
    ],
    cleanup: ['kubectl delete application guestbook -n argocd', 'kubectl delete namespace guestbook'],
  },
  intro: {
    problem: 'CI가 kubectl apply로 클러스터에 직접 배포하면, 클러스터 자격 증명이 CI 밖에 퍼지고, 누군가 손으로 바꾼 설정이 Git과 달라져도 아무도 모른다.',
    why: [
      'GitOps는 Git 저장소의 매니페스트를 원하는 상태의 유일한 기준으로 삼는다. 클러스터 안의 에이전트가 Git을 읽어 와서 클러스터를 그 상태로 맞춘다(pull 방식).',
      'Argo CD는 Application 리소스 하나에 "어느 저장소의 어느 경로를, 어느 클러스터의 어느 네임스페이스에" 적는다. application-controller가 Git의 매니페스트와 실제 리소스를 비교해 Synced/OutOfSync를 판정하고, Sync하면 그대로 적용한다.',
      '이 장의 버전: Argo CD v3.6.7, Kubernetes v1.37.0. 예제 저장소는 Argo CD 프로젝트의 공개 저장소 argoproj/argocd-example-apps를 쓴다. 내 GitHub 저장소를 연결하는 일은 22장에서 한다.',
    ],
    goals: [
      'Argo CD를 server-side apply로 설치한다',
      '초기 admin 비밀번호로 웹 UI에 로그인한다',
      'Application을 만들면 OutOfSync · Missing으로 시작한다',
      'Sync하면 Git의 매니페스트가 클러스터에 적용된다',
      '손으로 바꾼 드리프트를 selfHeal이 되돌린다',
    ],
  },
  nodes: [
    { id: 'argons', label: 'ns argocd', kind: 'group', x: 300, y: 430, w: 520, h: 300, status: 'hidden' },
    { id: 'guestns', label: 'ns guestbook', kind: 'group', x: 790, y: 430, w: 380, h: 300, status: 'hidden' },
    { id: 'kubectl', label: 'kubectl', kind: 'client', x: 110, y: 90, sublabel: 'kind-lab' },
    { id: 'apiserver', label: 'API 서버', kind: 'apiserver', x: 370, y: 90, w: 180, sublabel: 'kube-apiserver' },
    { id: 'github', label: 'GitHub', kind: 'git', x: 630, y: 90, w: 200, sublabel: 'argocd-example-apps' },
    { id: 'browser', label: '브라우저', kind: 'client', x: 880, y: 90, w: 180, sublabel: 'localhost:8080' },
    { id: 'server', label: 'argocd-server', kind: 'apiserver', x: 170, y: 380, w: 180, sublabel: 'UI · API', status: 'hidden' },
    { id: 'repo', label: 'repo-server', kind: 'git', x: 430, y: 380, w: 180, sublabel: '매니페스트 렌더', status: 'hidden' },
    { id: 'appctl', label: 'app-controller', kind: 'controller', x: 300, y: 500, w: 220, sublabel: '비교 · Sync', status: 'hidden', items: [] },
    { id: 'pod', label: 'guestbook-ui', kind: 'pod', x: 790, y: 460, w: 200, sublabel: 'Deployment · Service', status: 'hidden', items: [] },
  ],
  edges: [
    { id: 'kubectl-api', from: 'kubectl', to: 'apiserver', label: 'HTTPS' },
    { id: 'browser-server', from: 'browser', to: 'server', label: 'port-forward', hidden: true },
    { id: 'repo-github', from: 'repo', to: 'github', label: 'git fetch', dashed: true, hidden: true },
    { id: 'appctl-repo', from: 'appctl', to: 'repo', hidden: true },
    { id: 'appctl-api', from: 'appctl', to: 'apiserver', label: 'watch · apply', hidden: true },
    { id: 'appctl-pod', from: 'appctl', to: 'pod', dashed: true, hidden: true },
  ],
  steps: [
    {
      id: 'install',
      title: 'Argo CD 설치',
      detail: [
        'Argo CD는 공식 설치 매니페스트 하나로 argocd 네임스페이스에 올린다. 버전 태그 v3.6.7의 install.yaml을 쓰면 다시 실행해도 같은 버전이 설치된다.',
        '--server-side가 꼭 필요하다. ApplicationSet 같은 일부 CRD가 커서, 클라이언트 쪽 apply가 남기는 last-applied-configuration 어노테이션의 크기 제한(262KB)을 넘기 때문이다. --force-conflicts는 다른 도구가 관리하던 필드의 소유권을 가져온다. 새로 설치할 때는 안전하고 업그레이드할 때 필요하다.',
        '설치되면 argocd-server(UI·API), argocd-repo-server(Git에서 매니페스트를 받아 렌더링), argocd-application-controller(비교와 Sync), redis, dex 등이 뜬다.',
      ],
      lab: {
        commands: [
          { cmd: 'mkdir -p ~/k8s-lab/20-argocd && cd ~/k8s-lab/20-argocd', note: '실습 폴더로 이동한다' },
          { cmd: 'kubectl create namespace argocd', output: 'namespace/argocd created' },
          { cmd: 'kubectl apply -n argocd --server-side --force-conflicts -f https://raw.githubusercontent.com/argoproj/argo-cd/v3.6.7/manifests/install.yaml', note: 'CRD, RBAC, Deployment, StatefulSet 등이 한꺼번에 만들어진다' },
          { cmd: 'kubectl wait -n argocd --for=condition=Available deployment --all --timeout=300s', note: '모든 Deployment가 준비될 때까지 기다린다' },
          { cmd: 'kubectl get pods -n argocd', note: 'application-controller는 StatefulSet이라 이름이 -0으로 끝난다' },
        ],
        check: 'argocd 네임스페이스의 파드가 모두 Running이고 argocd-application-controller-0이 보이면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'kubectl', to: 'apiserver', kind: 'request', label: 'apply --server-side', description: 'install.yaml의 CRD, RBAC, Deployment, StatefulSet을 server-side apply로 만든다', apply: { nodes: { argons: { status: 'idle' } } } },
        { id: 'e2', time: '40s', from: 'apiserver', to: 'server', kind: 'control', label: '파드 시작', description: 'argocd-server가 뜬다', apply: { nodes: { server: { status: 'running' } } } },
        { id: 'e3', time: '45s', from: 'apiserver', to: 'repo', kind: 'control', label: '파드 시작', description: 'repo-server가 뜬다', apply: { nodes: { repo: { status: 'running' } } } },
        { id: 'e4', time: '50s', from: 'apiserver', to: 'appctl', kind: 'control', label: '파드 시작', description: 'application-controller StatefulSet이 뜨고 API 서버를 watch하기 시작한다', apply: { nodes: { appctl: { status: 'running' } }, edges: { 'appctl-api': { hidden: false }, 'appctl-repo': { hidden: false } } } },
      ],
    },
    {
      id: 'login',
      title: '초기 비밀번호로 로그인',
      detail: [
        'Argo CD는 설치할 때 admin 계정의 무작위 비밀번호를 만들어 Secret argocd-initial-admin-secret의 password 필드에 넣는다.',
        'argocd-server Service는 ClusterIP라 클러스터 밖에서 바로 못 들어온다. kubectl port-forward로 내 PC의 8080 포트를 Service의 443 포트에 잇는다. 인증서가 자체 서명이라 브라우저가 경고를 띄우면 계속 진행한다.',
      ],
      note: '로그인 뒤 비밀번호를 바꾸고 argocd-initial-admin-secret은 지우는 것이 권장된다. Argo CD는 이 Secret을 다시 쓰지 않는다.',
      lab: {
        commands: [
          { cmd: 'kubectl -n argocd get secret argocd-initial-admin-secret -o jsonpath="{.data.password}" | base64 -d; echo', note: 'admin 비밀번호를 읽는다. CLI가 있으면 argocd admin initial-password -n argocd 로도 된다' },
          { cmd: 'kubectl port-forward svc/argocd-server -n argocd 8080:443', note: '이 터미널은 열어 둔다. 브라우저로 https://localhost:8080 을 열고 admin과 위 비밀번호로 로그인한다', output: 'Forwarding from 127.0.0.1:8080 -> 8080\nForwarding from [::1]:8080 -> 8080' },
        ],
        check: '로그인하면 빈 Applications 화면이 보이면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'kubectl', to: 'apiserver', kind: 'request', label: 'get secret', description: 'argocd-initial-admin-secret의 password를 읽어 base64를 푼다' },
        { id: 'e2', time: '10s', from: 'browser', to: 'server', kind: 'request', label: 'localhost:8080', description: 'port-forward로 argocd-server에 HTTPS로 접속한다', apply: { edges: { 'browser-server': { hidden: false } } } },
        { id: 'e3', time: '15s', from: 'server', to: 'browser', kind: 'response', label: '로그인', description: 'admin으로 로그인하면 빈 Applications 목록이 보인다' },
      ],
    },
    {
      id: 'application',
      title: 'Application 등록',
      detail: [
        'Application은 Argo CD의 CRD다. source에 저장소 주소·경로·리비전을, destination에 대상 클러스터와 네임스페이스를 적는다. https://kubernetes.default.svc는 Argo CD가 설치된 바로 그 클러스터다.',
        'Application을 만들면 application-controller가 repo-server에 매니페스트를 요청하고, repo-server가 GitHub에서 guestbook 경로를 받아 렌더링한다. 클러스터에는 아직 그 리소스가 없으므로 SYNC STATUS는 OutOfSync, HEALTH STATUS는 Missing이다.',
        'syncPolicy에 automated가 없으므로 Argo CD는 차이를 보고만 하고 적용하지 않는다. CreateNamespace=true는 Sync할 때 guestbook 네임스페이스가 없으면 만든다.',
      ],
      lab: {
        files: [{ path: 'application.yaml', lang: 'yaml', content: APP_YAML }],
        commands: [
          { cmd: 'kubectl apply -f application.yaml', output: 'application.argoproj.io/guestbook created' },
          { cmd: 'kubectl get applications -n argocd', output: 'NAME        SYNC STATUS   HEALTH STATUS\nguestbook   OutOfSync     Missing' },
        ],
        check: 'SYNC STATUS가 OutOfSync, HEALTH STATUS가 Missing이면 된다. UI에도 노란 OutOfSync 카드가 생긴다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'kubectl', to: 'apiserver', kind: 'request', label: 'Application', description: 'Application guestbook을 argocd 네임스페이스에 만든다' },
        { id: 'e2', time: '1s', from: 'apiserver', to: 'appctl', kind: 'control', label: 'watch', description: 'application-controller가 새 Application을 감지한다' },
        { id: 'e3', time: '1s', from: 'appctl', to: 'repo', kind: 'request', label: '매니페스트 요청', description: 'repo-server에 저장소·경로·리비전의 매니페스트를 요청한다' },
        { id: 'e4', time: '2s', from: 'repo', to: 'github', kind: 'request', label: 'git fetch', description: 'repo-server가 GitHub에서 HEAD를 받아 guestbook 경로의 YAML 두 개를 읽는다', apply: { edges: { 'repo-github': { hidden: false } } } },
        { id: 'e5', time: '3s', from: 'repo', to: 'appctl', kind: 'response', label: 'Deployment · Service', description: '렌더링한 매니페스트를 돌려준다' },
        { id: 'e6', time: '3s', from: 'appctl', to: 'appctl', kind: 'control', label: 'OutOfSync', description: '클러스터에 해당 리소스가 없어 OutOfSync · Missing으로 판정한다', apply: { nodes: { appctl: { items: [{ id: 's', label: 'OutOfSync', tone: 'warn' }, { id: 'h', label: 'Missing', tone: 'warn' }] } } } },
      ],
    },
    {
      id: 'sync',
      title: 'Sync로 적용하기',
      detail: [
        'Sync는 Git에서 렌더링한 매니페스트를 대상 클러스터에 적용하는 동작이다. UI의 guestbook 카드에서 SYNC → SYNCHRONIZE를 누르거나, CLI로 argocd app sync를 실행한다.',
        'application-controller가 API 서버에 Deployment와 Service를 적용하고, 파드가 Ready가 되면 HEALTH STATUS가 Healthy가 된다. 이제 SYNC STATUS도 Synced다.',
      ],
      lab: {
        commands: [
          { cmd: 'argocd login localhost:8080 --username admin --password "$(kubectl -n argocd get secret argocd-initial-admin-secret -o jsonpath="{.data.password}" | base64 -d)" --insecure', note: 'CLI를 쓰는 경우만. port-forward가 열려 있어야 한다. UI의 SYNC 버튼으로 대신해도 된다' },
          { cmd: 'argocd app sync guestbook', note: 'UI에서 SYNC → SYNCHRONIZE를 누른 것과 같다' },
          { cmd: 'kubectl get applications -n argocd', output: 'NAME        SYNC STATUS   HEALTH STATUS\nguestbook   Synced        Healthy' },
          { cmd: 'kubectl get deploy,svc -n guestbook', output: 'NAME                           READY   UP-TO-DATE   AVAILABLE   AGE\ndeployment.apps/guestbook-ui   1/1     1            1           40s\n\nNAME                   TYPE        CLUSTER-IP     EXTERNAL-IP   PORT(S)   AGE\nservice/guestbook-ui   ClusterIP   10.96.88.140   <none>        80/TCP    40s' },
        ],
        check: 'Synced · Healthy이고 guestbook 네임스페이스에 guestbook-ui Deployment가 1/1이면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'browser', to: 'server', kind: 'command', label: 'SYNC', description: 'UI의 SYNC 버튼(또는 argocd app sync)으로 Sync를 요청한다' },
        { id: 'e2', time: '0s', from: 'server', to: 'appctl', kind: 'control', label: 'operation', description: 'argocd-server가 Application에 Sync 작업을 기록하고 application-controller가 수행한다' },
        { id: 'e3', time: '1s', from: 'appctl', to: 'apiserver', kind: 'request', label: 'apply', description: 'guestbook 네임스페이스를 만들고 Deployment와 Service를 적용한다', apply: { nodes: { guestns: { status: 'idle' }, pod: { status: 'active', items: [{ id: 'r', label: 'replicas 1' }] } }, edges: { 'appctl-pod': { hidden: false } } } },
        { id: 'e4', time: '30s', from: 'pod', to: 'appctl', kind: 'response', label: 'Ready', description: '파드가 Ready가 되어 Healthy로 바뀐다', apply: { nodes: { pod: { status: 'running' }, appctl: { items: [{ id: 's', label: 'Synced', tone: 'committed' }, { id: 'h', label: 'Healthy', tone: 'committed' }] } } } },
      ],
    },
    {
      id: 'selfheal',
      title: '드리프트와 자가 치유',
      detail: [
        '누군가 kubectl로 replicas를 3으로 바꾸면 클러스터가 Git(replicas 1)과 달라진다. application-controller는 리소스를 watch하고 있어 곧바로 OutOfSync로 표시한다. automated가 없으면 표시만 한다.',
        'syncPolicy.automated를 켜고 selfHeal: true를 주면 클러스터가 Git과 달라질 때 Argo CD가 다시 Sync해 replicas를 1로 되돌린다. prune: true는 Git에서 지운 리소스를 클러스터에서도 지운다.',
        'Git의 새 커밋은 기본 120초(timeout.reconciliation)에 최대 60초 지터를 더한 주기로 확인한다. 웹훅을 걸면 바로 반영된다. 내 저장소에 커밋해 배포하는 흐름은 22장에서 한다.',
      ],
      note: 'GitOps에서 클러스터를 바꾸는 길은 Git 커밋 하나뿐이다. 손으로 고친 것은 selfHeal이 되돌린다. Argo CD는 22장에서 다시 쓰니 지우지 않는다.',
      lab: {
        commands: [
          { cmd: 'kubectl scale deployment guestbook-ui -n guestbook --replicas=3', note: 'Git과 다르게 손으로 바꾼다', output: 'deployment.apps/guestbook-ui scaled' },
          { cmd: 'kubectl get applications -n argocd', output: 'NAME        SYNC STATUS   HEALTH STATUS\nguestbook   OutOfSync     Healthy' },
          {
            cmd: 'kubectl patch application guestbook -n argocd --type merge -p \'{"spec":{"syncPolicy":{"automated":{"prune":true,"selfHeal":true}}}}\'',
            note: '자동 동기화와 자가 치유를 켠다',
            output: 'application.argoproj.io/guestbook patched',
          },
          { cmd: 'kubectl get deploy guestbook-ui -n guestbook -w', note: 'replicas가 1로 돌아오는 것을 본다. Ctrl+C로 멈춘다' },
        ],
        check: 'guestbook-ui가 다시 1/1이 되고 Application이 Synced로 돌아오면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'kubectl', to: 'apiserver', kind: 'command', label: 'replicas 3', description: '손으로 replicas를 3으로 바꾼다', apply: { nodes: { pod: { items: [{ id: 'r', label: 'replicas 3', tone: 'warn' }] } } } },
        { id: 'e2', time: '1s', from: 'apiserver', to: 'appctl', kind: 'control', label: 'watch', description: 'application-controller가 바뀐 Deployment를 보고 Git과 비교한다' },
        { id: 'e3', time: '1s', from: 'appctl', to: 'appctl', kind: 'control', label: 'OutOfSync', description: 'Git은 replicas 1이라 OutOfSync가 된다. 아직 자동 동기화가 없어 표시만 한다', apply: { nodes: { appctl: { items: [{ id: 's', label: 'OutOfSync', tone: 'warn' }, { id: 'h', label: 'Healthy' }] } } } },
        { id: 'e4', time: '20s', from: 'kubectl', to: 'apiserver', kind: 'command', label: 'selfHeal 켜기', description: 'Application에 automated(prune, selfHeal)를 넣는다', apply: { nodes: { appctl: { sublabel: 'automated · selfHeal' } } } },
        { id: 'e5', time: '25s', from: 'appctl', to: 'pod', kind: 'control', label: 'replicas 1', description: 'Argo CD가 다시 Sync해 Git대로 replicas 1로 되돌린다', apply: { nodes: { pod: { items: [{ id: 'r', label: 'replicas 1', tone: 'committed' }] } } } },
        { id: 'e6', time: '26s', from: 'appctl', to: 'appctl', kind: 'control', label: 'Synced', description: '클러스터가 다시 Git과 같아져 Synced · Healthy가 된다', apply: { nodes: { appctl: { items: [{ id: 's', label: 'Synced', tone: 'committed' }, { id: 'h', label: 'Healthy', tone: 'committed' }] } } } },
      ],
    },
  ],
  summary: {
    points: [
      'Argo CD는 v3.6.7 태그의 install.yaml을 --server-side --force-conflicts로 설치한다. CRD가 커서 server-side apply가 필요하다.',
      '초기 admin 비밀번호는 Secret argocd-initial-admin-secret에 있고, UI는 port-forward로 연다.',
      'Application은 저장소·경로·리비전과 대상 클러스터·네임스페이스를 잇는다. 처음에는 OutOfSync · Missing이다.',
      'Sync는 Git의 매니페스트를 적용한다. automated와 selfHeal을 켜면 Git과 다른 변경을 되돌린다.',
      'Git 변경은 기본 120초(+최대 60초 지터) 주기로 감지하고, 웹훅을 걸면 바로 반영된다.',
    ],
    commands: [
      'kubectl get applications -n argocd',
      'kubectl port-forward svc/argocd-server -n argocd 8080:443',
      'argocd app get guestbook',
      'argocd app sync guestbook',
    ],
  },
}

export default lesson
