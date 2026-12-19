import type { Lesson, NodePatch } from '../types'

const echo = (name: string, labels: string, replicas: number, text: string, extra = '') => `apiVersion: apps/v1
kind: Deployment
metadata:
  name: ${name}
spec:
  replicas: ${replicas}${extra}
  selector:
    matchLabels:
${labels.replace(/^/gm, '      ')}
  template:
    metadata:
      labels:
${labels.replace(/^/gm, '        ')}
    spec:
      containers:
      - name: echo
        image: hashicorp/http-echo:1.0
        args: ["-text=${text}"]
        ports:
        - containerPort: 5678
        readinessProbe:
          tcpSocket:
            port: 5678
          periodSeconds: 2
`

const svc = (name: string, selector: string) => `apiVersion: v1
kind: Service
metadata:
  name: ${name}
spec:
  selector:
${selector.replace(/^/gm, '    ')}
  ports:
  - port: 80
    targetPort: 5678
`

const ROLLING_YAML = `${echo('web', 'app: web', 4, 'v1', '\n  strategy:\n    type: RollingUpdate\n    rollingUpdate:\n      maxSurge: 1\n      maxUnavailable: 0')}---
${svc('web', 'app: web')}`

const BLUEGREEN_YAML = `${echo('shop-blue', 'app: shop\nversion: blue', 2, 'blue v1')}---
${echo('shop-green', 'app: shop\nversion: green', 2, 'green v2')}---
${svc('shop', 'app: shop\nversion: blue')}---
${svc('shop-preview', 'app: shop\nversion: green')}`

const CANARY_YAML = `${echo('shop-stable', 'app: shop\ntrack: stable', 3, 'stable v1')}---
${echo('shop-canary', 'app: shop\ntrack: canary', 1, 'canary v2')}---
${svc('shop', 'app: shop')}`

const LOOP = (target: string, n = 20) =>
  `kubectl run tester -q --rm -i --restart=Never --image=curlimages/curl:8.24.0 -- sh -c 'for i in $(seq 1 ${n}); do curl -s ${target}; done' | sort | uniq -c`

const pods = (v: string, n = 4): Record<string, NodePatch> =>
  Object.fromEntries(Array.from({ length: n }, (_, i) => [`p${i + 1}`, { status: 'running' as const, sublabel: v }]))

const lesson: Lesson = {
  id: 'lab-21-deploy-strategies',
  category: 'lab',
  order: 21,
  section: 'Part3. 고급 패턴과 배포 자동화',
  title: '배포 전략',
  subtitle: '롤링 업데이트와 롤백, Service 셀렉터를 바꾸는 블루그린, 레플리카 비율로 나누는 카나리를 내 클러스터에서 해 본다',
  related: ['cicd-deploy-strategies', 'k8s-rolling-update', 'k8s-service', 'k8s-probes'],
  lab: {
    prerequisites: [
      '11장에서 만든 kind 클러스터 lab (kind v0.33.0, Kubernetes v1.37.0, 컨텍스트 kind-lab)',
      '15장의 readinessProbe, 10장의 Service를 알고 있으면 좋다',
      '실습 폴더 ~/k8s-lab/21-deploy-strategies',
    ],
    cleanup: ['kubectl delete -f rolling.yaml -f canary.yaml --ignore-not-found', 'kubectl delete -f bluegreen.yaml --ignore-not-found'],
  },
  intro: {
    problem: '새 버전을 한 번에 모두 바꾸면, 문제가 있을 때 모든 사용자가 동시에 오류를 본다. 반대로 서버를 멈추고 바꾸면 그동안 서비스가 끊긴다.',
    why: [
      '롤링 업데이트는 파드를 조금씩 새 버전으로 바꿔 끊김 없이 배포한다. 쿠버네티스 Deployment의 기본 전략이다. 블루그린은 새 버전을 옆에 다 띄워 두고 트래픽을 한 번에 넘긴다. 카나리는 새 버전에 트래픽 일부만 보내 보고 늘려 간다.',
      '이 장은 별도 도구 없이 Deployment와 Service만으로 세 전략을 해 본다. 카나리를 메트릭으로 자동 승격하거나 1%처럼 정밀하게 나누려면 Argo Rollouts(v1.11.0) 같은 도구나 Part4의 Istio를 쓴다.',
      '이 장은 Kubernetes v1.37.0(kind v0.33.0), hashicorp/http-echo:1.0, curlimages/curl:8.24.0 이미지로 실습한다.',
    ],
    goals: [
      'maxSurge와 maxUnavailable로 파드를 하나씩 바꾸는 롤링 업데이트',
      'rollout undo로 이전 ReplicaSet을 되살리는 롤백',
      'Service 셀렉터 한 줄로 트래픽을 넘기는 블루그린',
      '레플리카 비율로 트래픽을 나누는 카나리와 그 한계',
    ],
  },
  nodes: [
    { id: 'worker', label: '워커 노드', kind: 'node', x: 500, y: 470, w: 960, h: 220, sublabel: 'lab-worker 1·2' },
    { id: 'kubectl', label: 'kubectl', kind: 'client', x: 110, y: 90, sublabel: 'kind-lab' },
    { id: 'apiserver', label: 'API 서버', kind: 'apiserver', x: 370, y: 90, w: 180, sublabel: 'kube-apiserver' },
    { id: 'controller', label: '컨트롤러 매니저', kind: 'controller', x: 630, y: 90, w: 200, sublabel: 'Deployment · RS' },
    { id: 'tester', label: '파드 tester', kind: 'client', x: 880, y: 90, w: 180, sublabel: 'curl 반복', status: 'hidden' },
    { id: 'groupA', label: 'v1 파드 묶음', kind: 'workload', x: 160, y: 250, w: 220, sublabel: 'ReplicaSet · 4개', status: 'hidden' },
    { id: 'groupB', label: 'v2 파드 묶음', kind: 'workload', x: 420, y: 250, w: 220, sublabel: 'ReplicaSet · 0개', status: 'hidden' },
    { id: 'svc', label: 'Service', kind: 'service', x: 720, y: 250, w: 240, sublabel: 'web · app=web', status: 'hidden' },
    { id: 'p1', label: '파드 1', kind: 'pod', x: 150, y: 485, w: 200, status: 'hidden' },
    { id: 'p2', label: '파드 2', kind: 'pod', x: 380, y: 485, w: 200, status: 'hidden' },
    { id: 'p3', label: '파드 3', kind: 'pod', x: 610, y: 485, w: 200, status: 'hidden' },
    { id: 'p4', label: '파드 4', kind: 'pod', x: 840, y: 485, w: 200, status: 'hidden' },
  ],
  edges: [
    { id: 'kubectl-api', from: 'kubectl', to: 'apiserver', label: 'HTTPS' },
    { id: 'ctrl-api', from: 'controller', to: 'apiserver', label: 'watch', dashed: true },
    { id: 'tester-svc', from: 'tester', to: 'svc', hidden: true },
    { id: 'svc-p1', from: 'svc', to: 'p1', hidden: true },
    { id: 'svc-p2', from: 'svc', to: 'p2', hidden: true },
    { id: 'svc-p3', from: 'svc', to: 'p3', hidden: true },
    { id: 'svc-p4', from: 'svc', to: 'p4', hidden: true },
  ],
  steps: [
    {
      id: 'rolling',
      title: '롤링 업데이트',
      detail: [
        'web을 v1 파드 4개로 띄운 뒤 컨테이너 인자를 v2로 바꾼다. 파드 템플릿이 바뀌면 Deployment 컨트롤러가 새 ReplicaSet을 만들고, 두 ReplicaSet의 replicas를 조금씩 옮긴다.',
        'maxSurge: 1은 원하는 수보다 1개까지 더 띄워도 된다는 뜻이고, maxUnavailable: 0은 준비된 파드가 4개 아래로 내려가면 안 된다는 뜻이다. 그래서 새 파드 하나가 readiness를 통과해야 옛 파드 하나가 줄어든다.',
        '바뀌는 동안 요청을 보내면 v1과 v2가 섞여 돌아온다. 롤링 업데이트는 두 버전이 잠시 함께 도는 것을 받아들이는 전략이다.',
      ],
      lab: {
        files: [{ path: 'rolling.yaml', lang: 'yaml', content: ROLLING_YAML }],
        commands: [
          { cmd: 'mkdir -p ~/k8s-lab/21-deploy-strategies && cd ~/k8s-lab/21-deploy-strategies', note: '실습 폴더로 이동한다. 이 장의 파일은 모두 이 폴더에 만든다' },
          { cmd: 'kubectl apply -f rolling.yaml', output: 'deployment.apps/web created\nservice/web created' },
          { cmd: 'kubectl rollout status deployment/web', output: 'deployment "web" successfully rolled out' },
          {
            cmd: 'kubectl patch deployment web --type=json -p=\'[{"op":"replace","path":"/spec/template/spec/containers/0/args","value":["-text=v2"]}]\'',
            note: '컨테이너 인자를 v2로 바꿔 파드 템플릿을 고친다',
            output: 'deployment.apps/web patched',
          },
          {
            cmd: 'kubectl rollout status deployment/web',
            note: '파드가 하나씩 바뀌는 과정을 본다',
            output: 'Waiting for deployment "web" rollout to finish: 1 out of 4 new replicas have been updated...\nWaiting for deployment "web" rollout to finish: 2 out of 4 new replicas have been updated...\nWaiting for deployment "web" rollout to finish: 3 out of 4 new replicas have been updated...\nWaiting for deployment "web" rollout to finish: 1 old replicas are pending termination...\ndeployment "web" successfully rolled out',
          },
          { cmd: LOOP('web'), note: '끝난 뒤에는 v2만 돌아온다. 바뀌는 중에 다른 터미널에서 돌리면 v1과 v2가 섞인다', output: '     20 v2' },
        ],
        check: 'kubectl get rs -l app=web 에서 새 ReplicaSet이 4, 옛 ReplicaSet이 0이면 된다',
      },
      events: [
        {
          id: 'e1',
          time: '0s',
          from: 'kubectl',
          to: 'apiserver',
          kind: 'request',
          label: 'apply v1 ×4',
          description: 'Deployment web(v1, 4개)과 Service web을 만든다',
          apply: { nodes: { ...pods('v1'), groupA: { status: 'idle' }, svc: { status: 'idle' } }, edges: { 'svc-p1': { hidden: false }, 'svc-p2': { hidden: false }, 'svc-p3': { hidden: false }, 'svc-p4': { hidden: false } } },
        },
        { id: 'e2', time: '30s', from: 'kubectl', to: 'apiserver', kind: 'request', label: 'args v2', description: '파드 템플릿의 컨테이너 인자를 v2로 바꾼다' },
        { id: 'e3', time: '30s', from: 'controller', to: 'groupB', kind: 'control', label: '새 RS +1', description: 'Deployment 컨트롤러가 새 ReplicaSet을 1로 만든다. maxSurge 1이라 잠시 5개가 된다', apply: { nodes: { groupB: { status: 'idle', sublabel: 'ReplicaSet · 1개' } } } },
        { id: 'e4', time: '33s', from: 'groupB', to: 'p1', kind: 'control', label: 'v2 Ready', description: '새 파드가 readiness를 통과하자 옛 ReplicaSet이 하나 줄어든다', apply: { nodes: { p1: { sublabel: 'v2' }, groupA: { sublabel: 'ReplicaSet · 3개' } } } },
        {
          id: 'e5',
          time: '42s',
          from: 'controller',
          to: 'groupA',
          kind: 'control',
          label: '반복',
          description: '같은 과정을 세 번 더 되풀이해 v2가 4개, v1이 0개가 된다',
          apply: { nodes: { ...pods('v2'), groupA: { sublabel: 'ReplicaSet · 0개' }, groupB: { sublabel: 'ReplicaSet · 4개' } } },
        },
        { id: 'e6', time: '50s', from: 'tester', to: 'svc', kind: 'request', label: 'curl ×20', description: '끝난 뒤 보낸 요청 20개가 모두 v2를 받는다', apply: { nodes: { tester: { status: 'running' } }, edges: { 'tester-svc': { hidden: false } } } },
      ],
    },
    {
      id: 'undo',
      title: '롤백',
      detail: [
        '롤링 업데이트가 끝나도 옛 ReplicaSet은 replicas 0으로 남는다. 몇 개를 남길지는 revisionHistoryLimit(기본 10)이 정한다.',
        'kubectl rollout undo는 옛 ReplicaSet의 파드 템플릿을 Deployment에 다시 쓴다. 그러면 같은 롤링 업데이트가 반대 방향으로 일어나, 이미 있던 v1 ReplicaSet이 다시 4로 늘어난다.',
      ],
      lab: {
        commands: [
          { cmd: 'kubectl rollout history deployment/web', output: 'deployment.apps/web \nREVISION  CHANGE-CAUSE\n1         <none>\n2         <none>' },
          { cmd: 'kubectl rollout undo deployment/web', output: 'deployment.apps/web rolled back' },
          { cmd: 'kubectl rollout status deployment/web', output: 'deployment "web" successfully rolled out' },
          { cmd: LOOP('web'), output: '     20 v1' },
        ],
        check: 'rollout history의 마지막 REVISION이 3이 되고 응답이 v1으로 돌아오면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'kubectl', to: 'apiserver', kind: 'request', label: 'rollout undo', description: '리비전 1의 파드 템플릿을 Deployment에 다시 쓴다. 새 리비전 3이 된다' },
        { id: 'e2', time: '0s', from: 'controller', to: 'groupA', kind: 'control', label: '옛 RS 재사용', description: '템플릿이 같은 옛 ReplicaSet을 찾아 다시 늘린다. 새 ReplicaSet은 만들지 않는다', apply: { nodes: { groupA: { sublabel: 'ReplicaSet · 1개' }, p1: { sublabel: 'v1' } } } },
        {
          id: 'e3',
          time: '12s',
          from: 'controller',
          to: 'groupB',
          kind: 'control',
          label: 'v2 → 0',
          description: '하나씩 옮겨 v1이 4개, v2가 0개가 된다',
          apply: { nodes: { ...pods('v1'), groupA: { sublabel: 'ReplicaSet · 4개' }, groupB: { sublabel: 'ReplicaSet · 0개' } } },
        },
        { id: 'e4', time: '20s', from: 'tester', to: 'svc', kind: 'request', label: 'curl ×20', description: '모든 응답이 v1로 돌아온다' },
      ],
    },
    {
      id: 'bluegreen',
      title: '블루그린: 셀렉터로 한 번에 넘기기',
      detail: [
        '롤링 실습을 지우고 shop-blue(v1)와 shop-green(v2)을 각각 2개씩 함께 띄운다. 사용자가 부르는 Service shop은 version: blue만 고르고, 확인용 Service shop-preview는 green을 고른다.',
        'green을 shop-preview로 충분히 확인한 뒤 Service shop의 셀렉터를 version: green으로 바꾼다. 엔드포인트가 한 번에 green 파드로 바뀌어 모든 요청이 v2로 간다. 문제가 있으면 셀렉터를 blue로 되돌리면 되므로 롤백이 즉시 끝난다.',
        '대가는 자원이다. 넘기는 동안 두 버전을 모두 띄워 두어야 하므로 파드가 두 배로 든다.',
      ],
      lab: {
        files: [{ path: 'bluegreen.yaml', lang: 'yaml', content: BLUEGREEN_YAML }],
        commands: [
          { cmd: 'kubectl delete -f rolling.yaml', output: 'deployment.apps "web" deleted from default namespace\nservice "web" deleted from default namespace' },
          { cmd: 'kubectl apply -f bluegreen.yaml', output: 'deployment.apps/shop-blue created\ndeployment.apps/shop-green created\nservice/shop created\nservice/shop-preview created' },
          { cmd: LOOP('shop-preview', 4), note: '사용자에게 내보내기 전에 green을 따로 확인한다', output: '      4 green v2' },
          { cmd: LOOP('shop', 4), output: '      4 blue v1' },
          { cmd: 'kubectl patch service shop -p \'{"spec":{"selector":{"app":"shop","version":"green"}}}\'', note: '셀렉터 한 줄로 트래픽을 넘긴다', output: 'service/shop patched' },
          { cmd: LOOP('shop', 4), output: '      4 green v2' },
        ],
        check: '셀렉터를 바꾼 직후부터 shop이 green v2만 돌려주면 된다. 되돌리려면 version을 blue로 다시 patch 한다',
      },
      enter: {
        nodes: {
          groupA: { label: 'v1 파드 묶음', sublabel: 'shop-blue · 2개' },
          groupB: { status: 'idle', sublabel: 'shop-green · 2개' },
          svc: { sublabel: 'shop · version=blue' },
          p1: { sublabel: 'blue v1' },
          p2: { sublabel: 'blue v1' },
          p3: { sublabel: 'green v2' },
          p4: { sublabel: 'green v2' },
        },
        edges: { 'svc-p3': { hidden: true }, 'svc-p4': { hidden: true } },
      },
      events: [
        { id: 'e1', time: '0s', from: 'kubectl', to: 'apiserver', kind: 'request', label: 'apply 블루그린', description: 'blue와 green Deployment, Service shop과 shop-preview를 만든다' },
        { id: 'e2', time: '15s', from: 'tester', to: 'svc', kind: 'request', label: 'GET shop', description: 'shop은 아직 blue만 고르므로 사용자는 v1을 받는다' },
        { id: 'e3', time: '15s', from: 'svc', to: 'p1', kind: 'request', label: 'blue v1', description: '엔드포인트는 blue 파드 둘뿐이다' },
        {
          id: 'e4',
          time: '60s',
          from: 'kubectl',
          to: 'apiserver',
          kind: 'command',
          label: 'selector=green',
          description: 'Service shop의 셀렉터를 version: green으로 바꾼다',
          apply: { nodes: { svc: { sublabel: 'shop · version=green' } }, edges: { 'svc-p1': { hidden: true }, 'svc-p2': { hidden: true }, 'svc-p3': { hidden: false }, 'svc-p4': { hidden: false } } },
        },
        { id: 'e5', time: '61s', from: 'svc', to: 'p3', kind: 'request', label: 'green v2', description: 'EndpointSlice가 green 파드로 바뀌어 모든 요청이 v2로 간다. blue는 되돌릴 때를 위해 그대로 둔다' },
      ],
    },
    {
      id: 'canary',
      title: '카나리: 레플리카 비율로 나누기',
      detail: [
        '블루그린 실습을 지우고 shop-stable(v1) 3개와 shop-canary(v2) 1개를 띄운다. Service shop은 두 Deployment가 함께 가진 라벨 app: shop만 골라, 엔드포인트가 4개가 된다.',
        'kube-proxy는 엔드포인트를 고르게 고르므로 요청의 약 4분의 1이 카나리로 간다. 정확히 25%가 아니라 매번 조금씩 다르다.',
        '이 방식은 비율이 레플리카 수에 묶인다. 5%를 보내려면 파드가 20개 필요하고, 특정 사용자만 카나리로 보낼 수도 없다. 가중치나 헤더로 나누려면 Gateway API의 가중치 라우팅이나 Istio(Part4)를 쓴다.',
      ],
      lab: {
        files: [{ path: 'canary.yaml', lang: 'yaml', content: CANARY_YAML }],
        commands: [
          { cmd: 'kubectl delete -f bluegreen.yaml', output: 'deployment.apps "shop-blue" deleted from default namespace\ndeployment.apps "shop-green" deleted from default namespace\nservice "shop" deleted from default namespace\nservice "shop-preview" deleted from default namespace' },
          { cmd: 'kubectl apply -f canary.yaml', output: 'deployment.apps/shop-stable created\ndeployment.apps/shop-canary created\nservice/shop created' },
          { cmd: LOOP('shop', 40), note: '40번 보내 비율을 본다. 숫자는 실행할 때마다 조금씩 다르다', output: '     11 canary v2\n     29 stable v1' },
        ],
        check: 'canary v2가 전체의 4분의 1 안팎으로 섞여 나오면 된다',
      },
      enter: {
        nodes: {
          groupA: { sublabel: 'shop-stable · 3개' },
          groupB: { sublabel: 'shop-canary · 1개' },
          svc: { sublabel: 'shop · app=shop' },
          p1: { sublabel: 'stable v1' },
          p2: { sublabel: 'stable v1' },
          p3: { sublabel: 'stable v1' },
          p4: { sublabel: 'canary v2' },
        },
        edges: { 'svc-p1': { hidden: false }, 'svc-p2': { hidden: false }, 'svc-p3': { hidden: false }, 'svc-p4': { hidden: false } },
      },
      events: [
        { id: 'e1', time: '0s', from: 'kubectl', to: 'apiserver', kind: 'request', label: 'apply 카나리', description: 'stable 3개와 canary 1개, 둘을 함께 고르는 Service shop을 만든다' },
        { id: 'e2', time: '15s', from: 'tester', to: 'svc', kind: 'request', label: 'curl ×40', description: '요청 40개를 보낸다' },
        { id: 'e3', time: '15s', from: 'svc', to: 'p1', kind: 'request', label: 'stable', description: '대부분은 stable 파드 셋 중 하나로 간다' },
        { id: 'e4', time: '15s', from: 'svc', to: 'p4', kind: 'request', label: 'canary', description: '약 4분의 1은 canary 파드로 간다. 이번에는 40개 중 11개였다' },
      ],
    },
    {
      id: 'promote',
      title: '카나리 승격',
      detail: [
        '카나리에서 오류가 늘지 않으면 비율을 높인다. canary를 2개, stable을 2개로 맞추면 절반이 v2로 간다.',
        '충분히 확인했으면 stable의 이미지나 인자를 v2로 올리고 canary를 0으로 줄인다. 문제가 보이면 반대로 canary만 0으로 줄이면 즉시 v1로 돌아간다.',
        '이 판단(오류율과 지연을 보고 늘리거나 되돌리기)을 사람 대신 메트릭으로 자동화하는 것이 Argo Rollouts나 Flagger 같은 도구다.',
      ],
      note: '레플리카 비율 카나리는 도구 없이 바로 할 수 있지만, 비율의 정밀도가 파드 수에 묶이고 판단은 사람이 한다.',
      lab: {
        commands: [
          { cmd: 'kubectl scale deployment shop-canary --replicas=2 && kubectl scale deployment shop-stable --replicas=2', output: 'deployment.apps/shop-canary scaled\ndeployment.apps/shop-stable scaled' },
          { cmd: LOOP('shop', 40), output: '     21 canary v2\n     19 stable v1' },
          {
            cmd: 'kubectl patch deployment shop-stable --type=json -p=\'[{"op":"replace","path":"/spec/template/spec/containers/0/args","value":["-text=stable v2"]}]\'\nkubectl scale deployment shop-stable --replicas=4\nkubectl scale deployment shop-canary --replicas=0',
            note: 'stable을 v2로 올리고 카나리를 거둔다',
            output: 'deployment.apps/shop-stable patched\ndeployment.apps/shop-stable scaled\ndeployment.apps/shop-canary scaled',
          },
          { cmd: LOOP('shop', 20), output: '     20 stable v2' },
        ],
        check: '마지막 응답이 모두 stable v2면 승격이 끝난 것이다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'kubectl', to: 'apiserver', kind: 'command', label: '2 : 2', description: 'canary를 2개, stable을 2개로 맞춘다', apply: { nodes: { groupA: { sublabel: 'shop-stable · 2개' }, groupB: { sublabel: 'shop-canary · 2개' }, p3: { sublabel: 'canary v2' } } } },
        { id: 'e2', time: '20s', from: 'svc', to: 'p3', kind: 'request', label: '약 50%', description: '엔드포인트의 절반이 canary라 요청의 절반쯤이 v2로 간다' },
        {
          id: 'e3',
          time: '5m',
          from: 'kubectl',
          to: 'apiserver',
          kind: 'command',
          label: 'stable → v2',
          description: 'stable을 v2로 올려 4개로 늘리고, canary를 0으로 줄인다',
          apply: { nodes: { ...pods('stable v2'), groupA: { sublabel: 'shop-stable · 4개' }, groupB: { sublabel: 'shop-canary · 0개' } } },
        },
        { id: 'e4', time: '5m 30s', from: 'tester', to: 'svc', kind: 'request', label: 'curl ×20', description: '모든 요청이 stable v2를 받는다. 승격이 끝났다' },
      ],
    },
  ],
  summary: {
    points: [
      '롤링 업데이트는 Deployment의 기본 전략이다. maxSurge와 maxUnavailable이 한 번에 바꾸는 파드 수를 정한다.',
      'rollout undo는 replicas 0으로 남은 옛 ReplicaSet을 다시 늘려 롤백한다.',
      '블루그린은 두 버전을 함께 띄우고 Service 셀렉터로 트래픽을 한 번에 넘긴다. 롤백은 빠르지만 자원이 두 배 든다.',
      '레플리카 비율 카나리는 도구 없이 가능하지만, 비율이 파드 수에 묶인다. 정밀한 가중치와 자동 판단은 Argo Rollouts나 서비스 메시가 맡는다.',
    ],
    commands: [
      'kubectl rollout status deployment/<name>',
      'kubectl rollout history deployment/<name>',
      'kubectl rollout undo deployment/<name>',
      'kubectl patch service <svc> -p \'{"spec":{"selector":{"version":"green"}}}\'',
    ],
  },
}

export default lesson
