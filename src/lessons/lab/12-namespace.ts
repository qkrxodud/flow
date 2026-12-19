import type { Lesson } from '../types'

const WEB_YAML = `apiVersion: apps/v1
kind: Deployment
metadata:
  name: web
spec:
  replicas: 1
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
        env:
        - name: POD_NAMESPACE
          valueFrom:
            fieldRef:
              fieldPath: metadata.namespace
        args: ["-text=hello from $(POD_NAMESPACE)"]
        ports:
        - containerPort: 5678
---
apiVersion: v1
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

const lesson: Lesson = {
  id: 'lab-12-namespace',
  category: 'lab',
  order: 12,
  section: 'Part2. 서비스 관리 패턴',
  title: 'Namespace',
  subtitle: '한 클러스터를 dev와 prod로 나눠 같은 이름의 앱을 따로 띄우고, DNS와 ResourceQuota로 경계를 확인한다',
  related: ['k8s-service', 'k8s-apply-to-pod', 'k8s-deployment-selfheal'],
  lab: {
    prerequisites: [
      '11장에서 만든 kind 클러스터 lab (kind v0.33.0, Kubernetes v1.37.0, 컨텍스트 kind-lab)',
      'kubectl 1.36 이상 (서버 1.37과 버전 차이 ±1 이내)',
      '실습 폴더 ~/k8s-lab/12-namespace',
    ],
    cleanup: ['kubectl delete namespace dev prod --ignore-not-found', 'kubectl config set-context --current --namespace=default'],
  },
  intro: {
    problem: '팀 여럿이 한 클러스터를 쓰면 이름이 겹치고, 누가 무엇을 얼마나 쓰는지 가를 수 없다. 개발용 앱을 지우려다 운영 앱을 지우는 사고도 난다.',
    why: [
      '네임스페이스는 한 클러스터 안의 이름 범위다. Deployment, Service, ConfigMap 같은 오브젝트 이름은 네임스페이스 안에서만 겹치지 않으면 된다. 그래서 dev와 prod에 같은 이름 web을 따로 둘 수 있다.',
      '권한(RBAC), 자원 한도(ResourceQuota), 기본값(LimitRange)을 네임스페이스 단위로 건다. 네임스페이스를 지우면 그 안의 오브젝트가 모두 함께 지워진다.',
      '이 장은 Kubernetes v1.37.0(kind v0.33.0)과 hashicorp/http-echo:1.0 이미지로 실습한다.',
    ],
    goals: [
      '네임스페이스 dev와 prod를 만든다',
      '같은 매니페스트로 두 네임스페이스에 web을 띄운다',
      'web.prod처럼 DNS 이름으로 다른 네임스페이스의 Service를 부른다',
      'ResourceQuota가 파드 생성을 막는 순간을 본다',
      '네임스페이스를 지우면 안의 오브젝트가 함께 사라진다',
    ],
  },
  nodes: [
    { id: 'dev', label: 'ns dev', kind: 'group', x: 270, y: 430, w: 460, h: 300, status: 'hidden' },
    { id: 'prod', label: 'ns prod', kind: 'group', x: 760, y: 430, w: 460, h: 300, status: 'hidden' },
    { id: 'kubectl', label: 'kubectl', kind: 'client', x: 110, y: 90, sublabel: 'kind-lab' },
    { id: 'apiserver', label: 'API 서버', kind: 'apiserver', x: 370, y: 90, w: 180, sublabel: 'kube-apiserver' },
    { id: 'etcd', label: 'etcd', kind: 'etcd', x: 630, y: 90, w: 200, sublabel: '오브젝트 저장', items: [] },
    { id: 'controller', label: '컨트롤러 매니저', kind: 'controller', x: 880, y: 90, w: 180, sublabel: 'RS · namespace' },
    { id: 'svcDev', label: 'Service web', kind: 'service', x: 170, y: 370, w: 180, sublabel: 'web.dev', status: 'hidden' },
    { id: 'podDev', label: '파드 web', kind: 'pod', x: 370, y: 480, w: 200, sublabel: 'dev', status: 'hidden' },
    { id: 'tmp', label: '파드 tmp', kind: 'pod', x: 170, y: 495, w: 180, sublabel: 'curl', status: 'hidden' },
    { id: 'svcProd', label: 'Service web', kind: 'service', x: 660, y: 370, w: 180, sublabel: 'web.prod', status: 'hidden' },
    { id: 'podProd', label: '파드 web', kind: 'pod', x: 860, y: 480, w: 200, sublabel: 'prod', status: 'hidden' },
  ],
  edges: [
    { id: 'kubectl-api', from: 'kubectl', to: 'apiserver', label: 'HTTPS' },
    { id: 'api-etcd', from: 'apiserver', to: 'etcd' },
    { id: 'ctrl-api', from: 'controller', to: 'apiserver', label: 'watch', dashed: true },
    { id: 'svcDev-podDev', from: 'svcDev', to: 'podDev', hidden: true },
    { id: 'svcProd-podProd', from: 'svcProd', to: 'podProd', hidden: true },
    { id: 'tmp-svcDev', from: 'tmp', to: 'svcDev', hidden: true },
    { id: 'tmp-svcProd', from: 'tmp', to: 'svcProd', hidden: true },
  ],
  steps: [
    {
      id: 'create',
      title: '네임스페이스 만들기',
      detail: [
        '먼저 kubectl이 kind 클러스터 lab을 가리키는지 확인한다. 새 클러스터에는 default, kube-system 같은 네임스페이스가 이미 있다. kind는 local-path-storage도 만든다.',
        '네임스페이스도 오브젝트다. kubectl이 API 서버에 Namespace 두 개를 보내면 API 서버가 검증해 etcd에 저장한다. 노드나 파드에는 아무 일도 일어나지 않는다. 이름 범위만 생긴다.',
      ],
      lab: {
        files: [{ path: 'namespaces.yaml', lang: 'yaml', content: 'apiVersion: v1\nkind: Namespace\nmetadata:\n  name: dev\n---\napiVersion: v1\nkind: Namespace\nmetadata:\n  name: prod\n' }],
        commands: [
          { cmd: 'mkdir -p ~/k8s-lab/12-namespace && cd ~/k8s-lab/12-namespace', note: '실습 폴더로 이동한다. 위 파일을 이 폴더에 만든다' },
          { cmd: 'kubectl config current-context', note: '지금 컨텍스트가 kind-lab인지 확인한다', output: 'kind-lab' },
          {
            cmd: 'kubectl get namespaces',
            note: '처음부터 있는 네임스페이스',
            output: 'NAME                 STATUS   AGE\ndefault              Active   2d\nkube-node-lease      Active   2d\nkube-public          Active   2d\nkube-system          Active   2d\nlocal-path-storage   Active   2d',
          },
          { cmd: 'kubectl apply -f namespaces.yaml', output: 'namespace/dev created\nnamespace/prod created' },
        ],
        check: 'kubectl get ns dev prod 의 STATUS가 둘 다 Active면 된다',
      },
      events: [
        { id: 'e1', time: '0.00s', from: 'kubectl', to: 'apiserver', kind: 'request', label: 'POST namespaces', description: 'kubectl이 Namespace dev와 prod를 API 서버에 보낸다' },
        { id: 'e2', time: '0.02s', from: 'apiserver', to: 'etcd', kind: 'data', label: '저장', description: 'API 서버가 검증한 두 Namespace를 etcd에 저장한다', apply: { nodes: { etcd: { items: [{ id: 'nd', label: 'ns/dev', tone: 'new' }, { id: 'np', label: 'ns/prod', tone: 'new' }] } } } },
        { id: 'e3', time: '0.03s', from: 'apiserver', to: 'kubectl', kind: 'response', label: 'created', description: '둘 다 Active 상태로 만들어진다', apply: { nodes: { dev: { status: 'idle' }, prod: { status: 'idle' } } } },
      ],
    },
    {
      id: 'deploy',
      title: '같은 이름의 앱을 두 곳에 띄우기',
      detail: [
        'web.yaml에는 네임스페이스가 적혀 있지 않다. kubectl apply -n으로 넣을 네임스페이스를 고른다. 같은 파일로 dev와 prod에 Deployment web과 Service web이 하나씩 생긴다.',
        'etcd의 키에 네임스페이스가 들어가므로 이름이 같아도 부딪치지 않는다. 컨테이너 인자의 $(POD_NAMESPACE)는 Downward API로 받은 자기 네임스페이스 이름으로 바뀌어, 각 파드가 다른 인사말을 돌려준다.',
      ],
      lab: {
        files: [{ path: 'web.yaml', lang: 'yaml', content: WEB_YAML }],
        commands: [
          { cmd: 'kubectl apply -f web.yaml -n dev', output: 'deployment.apps/web created\nservice/web created' },
          { cmd: 'kubectl apply -f web.yaml -n prod', output: 'deployment.apps/web created\nservice/web created' },
          {
            cmd: 'kubectl get deploy,svc -n dev',
            output: 'NAME                  READY   UP-TO-DATE   AVAILABLE   AGE\ndeployment.apps/web   1/1     1            1           20s\n\nNAME          TYPE        CLUSTER-IP     EXTERNAL-IP   PORT(S)   AGE\nservice/web   ClusterIP   10.96.142.17   <none>        80/TCP    20s',
          },
          { cmd: 'kubectl get pods -A -l app=web', note: '-A는 모든 네임스페이스를 본다', output: 'NAMESPACE   NAME                   READY   STATUS    RESTARTS   AGE\ndev         web-6d9f7c8b5d-4xk2p   1/1     Running   0          25s\nprod        web-6d9f7c8b5d-q8mzt   1/1     Running   0          22s' },
        ],
        check: '두 네임스페이스에 web 파드가 하나씩 Running이면 된다',
      },
      events: [
        { id: 'e1', time: '0.00s', from: 'kubectl', to: 'apiserver', kind: 'request', label: 'apply -n dev', description: 'Deployment web과 Service web을 dev 네임스페이스로 보낸다' },
        { id: 'e2', time: '0.02s', from: 'apiserver', to: 'etcd', kind: 'data', label: '/dev/web', description: '키에 네임스페이스가 들어간 채 저장된다', apply: { nodes: { etcd: { items: [{ id: 'd', label: 'dev/web', tone: 'new' }] } } } },
        { id: 'e3', time: '0.50s', from: 'kubectl', to: 'apiserver', kind: 'request', label: 'apply -n prod', description: '같은 파일을 prod로 보낸다. 이름이 같아도 네임스페이스가 달라 거절되지 않는다', apply: { nodes: { etcd: { items: [{ id: 'd', label: 'dev/web' }, { id: 'p', label: 'prod/web', tone: 'new' }] } } } },
        { id: 'e4', time: '1.0s', from: 'controller', to: 'podDev', kind: 'control', label: '파드 생성', description: 'ReplicaSet 컨트롤러가 dev에 web 파드를 만들고, 스케줄러와 kubelet이 띄운다', apply: { nodes: { svcDev: { status: 'idle' }, podDev: { status: 'running' } }, edges: { 'svcDev-podDev': { hidden: false } } } },
        { id: 'e5', time: '1.2s', from: 'controller', to: 'podProd', kind: 'control', label: '파드 생성', description: 'prod에도 같은 이름의 web 파드가 뜬다', apply: { nodes: { svcProd: { status: 'idle' }, podProd: { status: 'running' } }, edges: { 'svcProd-podProd': { hidden: false } } } },
      ],
    },
    {
      id: 'dns',
      title: 'DNS로 다른 네임스페이스 부르기',
      detail: [
        'dev 안에서 잠깐 쓸 curl 파드 tmp를 띄운다. 같은 네임스페이스의 Service는 짧은 이름 web으로 부른다. 파드의 DNS 검색 목록 첫째가 dev.svc.cluster.local이라 web이 web.dev.svc.cluster.local로 풀린다.',
        '다른 네임스페이스는 web.prod처럼 네임스페이스 이름을 붙이거나 전체 이름 web.prod.svc.cluster.local로 부른다. 네임스페이스는 이름의 경계일 뿐 네트워크 경계가 아니다. 트래픽을 막으려면 NetworkPolicy를 따로 건다.',
      ],
      lab: {
        commands: [
          {
            cmd: "kubectl run tmp -n dev --rm -it --restart=Never --image=curlimages/curl:8.24.0 -- sh -c 'curl -s web; curl -s web.prod; curl -s web.prod.svc.cluster.local'",
            note: '세 번 부르고 끝나면 파드가 지워진다(--rm)',
            output: 'hello from dev\nhello from prod\nhello from prod\npod "tmp" deleted from dev namespace',
          },
        ],
        check: '짧은 이름 web은 dev, web.prod는 prod의 인사말을 돌려주면 된다',
      },
      events: [
        { id: 'e1', time: '0.00s', from: 'tmp', to: 'tmp', kind: 'control', label: 'tmp 시작', description: 'dev 네임스페이스에 curl 파드 tmp가 뜬다', apply: { nodes: { tmp: { status: 'running' } }, edges: { 'tmp-svcDev': { hidden: false }, 'tmp-svcProd': { hidden: false } } } },
        { id: 'e2', time: '2.0s', from: 'tmp', to: 'svcDev', kind: 'request', label: 'GET web', description: '짧은 이름 web이 검색 목록으로 web.dev.svc.cluster.local로 풀린다' },
        { id: 'e3', time: '2.0s', from: 'svcDev', to: 'podDev', kind: 'request', label: ':5678', description: 'Service가 dev의 web 파드로 보낸다. hello from dev가 돌아온다' },
        { id: 'e4', time: '2.1s', from: 'tmp', to: 'svcProd', kind: 'request', label: 'GET web.prod', description: '네임스페이스를 붙인 이름은 prod의 Service로 간다' },
        { id: 'e5', time: '2.1s', from: 'svcProd', to: 'podProd', kind: 'request', label: ':5678', description: 'prod 파드가 hello from prod를 돌려준다. 네임스페이스를 넘는 호출이 막히지 않는다' },
        { id: 'e6', time: '2.3s', from: 'tmp', to: 'tmp', kind: 'control', label: '--rm 삭제', description: '명령이 끝나 tmp 파드가 지워진다', apply: { nodes: { tmp: { status: 'hidden' } }, edges: { 'tmp-svcDev': { hidden: true }, 'tmp-svcProd': { hidden: true } } } },
      ],
    },
    {
      id: 'quota',
      title: 'ResourceQuota로 한도 걸기',
      detail: [
        'ResourceQuota는 네임스페이스 하나가 쓸 수 있는 오브젝트 수와 자원 합계를 정한다. dev에 파드를 최대 2개로 제한해 본다.',
        'web을 3개로 늘리면 ReplicaSet 컨트롤러가 셋째 파드를 만들려 하지만, API 서버의 ResourceQuota 어드미션이 요청을 거절한다. 파드는 2개에서 멈추고, 거절 이유는 ReplicaSet의 이벤트(FailedCreate)에 남는다.',
      ],
      note: 'requests.cpu나 requests.memory를 쿼터에 넣으면, 그 네임스페이스의 파드는 모두 requests를 적어야 만들어진다. 기본값은 LimitRange로 채운다.',
      lab: {
        files: [{ path: 'quota.yaml', lang: 'yaml', content: 'apiVersion: v1\nkind: ResourceQuota\nmetadata:\n  name: dev-quota\n  namespace: dev\nspec:\n  hard:\n    pods: "2"\n' }],
        commands: [
          { cmd: 'kubectl apply -f quota.yaml', output: 'resourcequota/dev-quota created' },
          { cmd: 'kubectl scale deployment web -n dev --replicas=3', output: 'deployment.apps/web scaled' },
          { cmd: 'kubectl get deploy web -n dev', output: 'NAME   READY   UP-TO-DATE   AVAILABLE   AGE\nweb    2/3     2            2           3m' },
          { cmd: 'kubectl get resourcequota dev-quota -n dev', output: 'NAME        REQUEST     LIMIT   AGE\ndev-quota   pods: 2/2           40s' },
          {
            cmd: 'kubectl get events -n dev --field-selector reason=FailedCreate',
            output: 'LAST SEEN   TYPE      REASON         OBJECT                     MESSAGE\n5s          Warning   FailedCreate   replicaset/web-6d9f7c8b5d   Error creating: pods "web-6d9f7c8b5d-r7vbn" is forbidden: exceeded quota: dev-quota, requested: pods=1, used: pods=2, limited: pods=2',
          },
        ],
        check: 'READY가 2/3에서 멈추고 FailedCreate 이벤트에 exceeded quota가 보이면 된다',
      },
      events: [
        { id: 'e1', time: '0.00s', from: 'kubectl', to: 'apiserver', kind: 'request', label: 'ResourceQuota', description: 'dev에 파드 최대 2개 한도를 만든다', apply: { nodes: { etcd: { items: [{ id: 'd', label: 'dev/web' }, { id: 'p', label: 'prod/web' }, { id: 'q', label: 'dev 쿼터 pods 2', tone: 'new' }] } } } },
        { id: 'e2', time: '1.0s', from: 'kubectl', to: 'apiserver', kind: 'request', label: 'replicas 3', description: 'dev의 web을 3개로 늘린다' },
        { id: 'e3', time: '1.1s', from: 'controller', to: 'apiserver', kind: 'request', label: '파드 +2', description: 'ReplicaSet 컨트롤러가 파드 두 개를 더 만들려 한다. 첫째는 쿼터 안이라 만들어진다', apply: { nodes: { podDev: { sublabel: 'dev · 2개' } } } },
        { id: 'e4', time: '1.1s', from: 'apiserver', to: 'controller', kind: 'error', label: 'exceeded quota', description: '셋째 파드는 used 2 = limited 2라 ResourceQuota 어드미션이 거절한다', apply: { nodes: { podDev: { sublabel: 'dev · 2/3 (쿼터)' } } } },
      ],
    },
    {
      id: 'delete',
      title: '기본 네임스페이스 바꾸기와 삭제',
      detail: [
        '매번 -n을 붙이기 번거로우면 현재 컨텍스트의 기본 네임스페이스를 바꾼다. 이 설정은 내 kubeconfig에만 저장되고 클러스터에는 아무 영향이 없다.',
        'Namespace를 지우면 상태가 Terminating이 되고, namespace 컨트롤러가 그 안의 Deployment, Service, 파드를 모두 지운 뒤 Namespace를 없앤다. 운영 네임스페이스에서 실수하면 되돌릴 수 없으니 지금 컨텍스트와 네임스페이스를 늘 확인한다.',
      ],
      lab: {
        commands: [
          { cmd: 'kubectl config set-context --current --namespace=dev', output: 'Context "kind-lab" modified.' },
          { cmd: 'kubectl get pods', note: '-n 없이도 dev의 파드가 보인다', output: 'NAME                   READY   STATUS    RESTARTS   AGE\nweb-6d9f7c8b5d-4xk2p   1/1     Running   0          5m\nweb-6d9f7c8b5d-m2c9w   1/1     Running   0          1m' },
          { cmd: 'kubectl config set-context --current --namespace=default', output: 'Context "kind-lab" modified.' },
          { cmd: 'kubectl delete namespace prod', note: '안의 오브젝트가 모두 지워질 때까지 기다렸다가 끝난다', output: 'namespace "prod" deleted' },
          { cmd: 'kubectl get all -n prod', output: 'No resources found in prod namespace.' },
        ],
        check: 'prod 네임스페이스와 그 안의 web이 모두 사라지면 된다',
      },
      events: [
        { id: 'e1', time: '0.00s', from: 'kubectl', to: 'kubectl', kind: 'control', label: 'namespace=dev', description: 'kubeconfig의 kind-lab 컨텍스트에 기본 네임스페이스 dev를 적는다', apply: { nodes: { kubectl: { sublabel: 'kind-lab · dev' } } } },
        { id: 'e2', time: '1.0s', from: 'kubectl', to: 'kubectl', kind: 'control', label: 'namespace=default', description: '기본 네임스페이스를 default로 되돌린다', apply: { nodes: { kubectl: { sublabel: 'kind-lab' } } } },
        { id: 'e3', time: '2.0s', from: 'kubectl', to: 'apiserver', kind: 'request', label: 'DELETE ns/prod', description: 'prod 삭제를 요청한다. Namespace가 Terminating이 된다', apply: { nodes: { prod: { status: 'removed', sublabel: 'Terminating' } } } },
        { id: 'e4', time: '2.5s', from: 'controller', to: 'podProd', kind: 'control', label: '안의 것 삭제', description: 'namespace 컨트롤러가 prod 안의 Deployment, Service, 파드를 지운다', apply: { nodes: { svcProd: { status: 'removed' }, podProd: { status: 'removed' } }, edges: { 'svcProd-podProd': { hidden: true } } } },
        { id: 'e5', time: '5.0s', from: 'apiserver', to: 'etcd', kind: 'data', label: '삭제', description: '안이 비자 Namespace까지 etcd에서 지워진다', apply: { nodes: { prod: { status: 'hidden' }, svcProd: { status: 'hidden' }, podProd: { status: 'hidden' }, etcd: { items: [{ id: 'd', label: 'dev/web' }, { id: 'q', label: 'dev 쿼터 pods 2' }] } } } },
      ],
    },
  ],
  summary: {
    points: [
      '네임스페이스는 오브젝트 이름의 범위다. 같은 이름 web을 dev와 prod에 따로 둘 수 있다.',
      '네임스페이스가 없는 매니페스트는 kubectl apply -n으로 넣을 곳을 고른다.',
      '다른 네임스페이스의 Service는 web.prod 또는 web.prod.svc.cluster.local로 부른다. 네트워크를 막지는 않는다.',
      'ResourceQuota는 네임스페이스 단위로 오브젝트 수와 자원 합계를 제한하고, 넘치는 생성 요청은 API 서버가 거절한다.',
      '네임스페이스를 지우면 안의 오브젝트가 모두 함께 지워진다.',
    ],
    commands: ['kubectl get ns', 'kubectl get pods -A', 'kubectl config set-context --current --namespace=<ns>', 'kubectl get resourcequota -n <ns>'],
  },
}

export default lesson
