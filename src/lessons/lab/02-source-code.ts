import type { Lesson } from '../types'

const NAMESPACE = `apiVersion: v1
kind: Namespace
metadata:
  name: demo
  labels:
    app.kubernetes.io/part-of: k8s-lab
`

const DEPLOYMENT = `apiVersion: apps/v1
kind: Deployment
metadata:
  name: web
  namespace: demo
  labels:
    app.kubernetes.io/name: web
    app.kubernetes.io/part-of: k8s-lab
spec:
  replicas: 2
  selector:
    matchLabels:
      app.kubernetes.io/name: web
  template:
    metadata:
      labels:
        app.kubernetes.io/name: web
        app.kubernetes.io/part-of: k8s-lab
    spec:
      containers:
        - name: nginx
          image: nginx:1.30
          ports:
            - containerPort: 80
`

const SERVICE = `apiVersion: v1
kind: Service
metadata:
  name: web
  namespace: demo
  labels:
    app.kubernetes.io/name: web
    app.kubernetes.io/part-of: k8s-lab
spec:
  selector:
    app.kubernetes.io/name: web
  ports:
    - port: 80
      targetPort: 80
`

const files = [
  { id: 'ns', label: '00-namespace.yaml' },
  { id: 'deploy', label: '10-deployment.yaml' },
  { id: 'svc', label: '20-service.yaml' },
]

const lesson: Lesson = {
  id: 'lab-02-source-code',
  category: 'lab',
  order: 2,
  section: '강의 소개',
  title: '소스 코드',
  subtitle: '장마다 ~/k8s-lab/NN-이름 폴더를 두고, 매니페스트를 리소스별 파일로 나눠 폴더째 적용하는 정리 방식',
  related: ['k8s-apply-to-pod', 'cicd-gitops'],
  lab: {
    prerequisites: ['01장에서 만든 ~/k8s-lab 폴더'],
    cleanup: ['kubectl delete -f ~/k8s-lab/02-source-code   # 5장 이후 적용해 봤다면'],
  },
  intro: {
    problem: '실습을 따라 하다 보면 YAML 파일이 홈 폴더 곳곳에 흩어진다. 어느 장의 파일인지, 어떤 순서로 적용해야 하는지 모르게 되고, 지울 때도 무엇을 만들었는지 기억나지 않는다.',
    why: [
      '이 과정은 장마다 ~/k8s-lab/NN-이름 폴더 하나를 쓴다. 그 장에서 만드는 파일은 모두 그 폴더에 둔다. 실습 카드의 파일 경로도 이 폴더를 기준으로 적는다.',
      '매니페스트는 리소스 하나에 파일 하나로 나누고, 적용 순서가 필요하면 파일 이름 앞에 번호를 붙인다. kubectl apply -f로 폴더를 통째로 적용하면 파일 이름 순서로 처리되기 때문이다.',
      '22장에서는 그 장 폴더 하나를 git 저장소로 만들어 GitHub에 올리고 Argo CD에 연결한다. 그래서 바깥의 ~/k8s-lab은 평범한 폴더로 둔다.',
    ],
    goals: [
      '장마다 하나씩 쓰는 실습 폴더 규칙을 익힌다',
      '리소스별 파일과 번호 붙인 파일 이름으로 적용 순서를 정한다',
      '모든 리소스에 같은 라벨을 붙여 한 번에 찾는다',
      'kubectl apply -f .가 폴더의 파일을 API 서버로 보내는 흐름을 본다',
      '22장의 GitOps 저장소가 어디에 생기는지 안다',
    ],
  },
  nodes: [
    { id: 'root', label: '~/k8s-lab', kind: 'file', x: 120, y: 90, w: 220, sublabel: '장마다 폴더 하나' },
    { id: 'chapter', label: '02-source-code', kind: 'file', x: 130, y: 300, w: 240, h: 150, sublabel: '이 장의 폴더', items: [] },
    { id: 'git', label: 'GitHub 저장소', kind: 'git', x: 120, y: 510, w: 220, sublabel: '22장에서 만든다' },
    { id: 'kubectl', label: 'kubectl', kind: 'client', x: 440, y: 300, w: 200, sublabel: 'apply -f .' },
    { id: 'apiserver', label: 'kube-apiserver', kind: 'apiserver', x: 720, y: 300, w: 220 },
    { id: 'etcd', label: 'etcd', kind: 'etcd', x: 720, y: 500, w: 220, sublabel: '원하는 상태 저장' },
    { id: 'objects', label: 'Namespace demo', kind: 'workload', x: 720, y: 100, w: 260, h: 110, sublabel: '만들어진 오브젝트', items: [] },
  ],
  edges: [
    { id: 'root-chapter', from: 'root', to: 'chapter' },
    { id: 'chapter-git', from: 'chapter', to: 'git', dashed: true },
    { id: 'chapter-kubectl', from: 'chapter', to: 'kubectl' },
    { id: 'kubectl-api', from: 'kubectl', to: 'apiserver' },
    { id: 'api-etcd', from: 'apiserver', to: 'etcd' },
    { id: 'api-objects', from: 'apiserver', to: 'objects', dashed: true },
  ],
  steps: [
    {
      id: 'folders',
      title: '장마다 폴더 하나',
      detail: [
        '폴더 이름은 장 번호 두 자리와 짧은 영문 이름이다. 08-pod, 09-deployment, 11-kind-multinode처럼 쓴다. 번호가 있으니 ls만 해도 장 순서대로 보인다.',
        '실습 카드의 파일 경로는 이 장 폴더 기준이다. 카드에 kind-lab.yaml이라고 적혀 있으면 ~/k8s-lab/11-kind-multinode/kind-lab.yaml을 뜻한다.',
      ],
      lab: {
        commands: [
          {
            cmd: 'mkdir -p ~/k8s-lab/02-source-code && cd ~/k8s-lab/02-source-code',
            note: '이 장의 폴더를 만들고 들어간다. 장을 시작할 때마다 이렇게 한다',
          },
          { cmd: 'ls ~/k8s-lab', note: '실습 폴더 아래 장 폴더를 본다', output: '02-source-code' },
        ],
        check: 'ls에 02-source-code가 보이면 된다',
      },
      events: [
        {
          id: 'e1',
          time: '0s',
          from: 'root',
          to: 'chapter',
          kind: 'command',
          label: 'mkdir',
          description: '~/k8s-lab 아래에 이 장의 폴더 02-source-code를 만든다',
          apply: { nodes: { chapter: { status: 'active' } } },
        },
        { id: 'e2', time: '1s', from: 'chapter', to: 'chapter', kind: 'control', label: 'cd', description: '이 장의 명령은 모두 이 폴더 안에서 실행한다', apply: { nodes: { chapter: { status: 'idle' } } } },
      ],
    },
    {
      id: 'files',
      title: '리소스 하나에 파일 하나',
      detail: [
        '매니페스트는 리소스 하나를 파일 하나에 담는다. 어느 파일을 고치면 무엇이 바뀌는지 바로 보이고, diff도 짧아진다.',
        '적용 순서가 중요하면 파일 이름 앞에 번호를 붙인다. Namespace가 먼저 있어야 그 안에 Deployment를 만들 수 있으므로 00-namespace.yaml이 맨 앞이다. 번호를 10 단위로 띄우면 나중에 사이에 끼워 넣기 쉽다.',
        '한 파일에 --- 로 여러 리소스를 넣을 수도 있다. 이 과정에서는 서로 떼어 쓸 일이 없는 작은 묶음에만 그렇게 한다.',
      ],
      lab: {
        files: [
          { path: '00-namespace.yaml', lang: 'yaml', content: NAMESPACE },
          { path: '10-deployment.yaml', lang: 'yaml', content: DEPLOYMENT },
          { path: '20-service.yaml', lang: 'yaml', content: SERVICE },
        ],
        commands: [
          {
            cmd: 'ls',
            note: '세 파일을 이 장 폴더에 저장한 뒤 이름 순서를 본다',
            output: '00-namespace.yaml\t10-deployment.yaml\t20-service.yaml',
          },
        ],
        check: '파일 세 개가 번호 순서로 보이면 된다',
      },
      events: [
        {
          id: 'e1',
          time: '0s',
          from: 'chapter',
          to: 'chapter',
          kind: 'data',
          label: '파일 3개',
          description: 'Namespace, Deployment, Service를 파일 하나씩에 담는다',
          apply: { nodes: { chapter: { status: 'active', items: files.map((f) => ({ ...f, tone: 'new' as const })) } } },
        },
        { id: 'e2', time: '1s', from: 'chapter', to: 'chapter', kind: 'control', label: '이름 순서', description: '00, 10, 20 번호가 적용 순서가 된다', apply: { nodes: { chapter: { status: 'idle', items: files } } } },
      ],
    },
    {
      id: 'labels',
      title: '같은 라벨로 묶기',
      detail: [
        '쿠버네티스가 권장하는 공통 라벨은 app.kubernetes.io/로 시작한다. name은 앱 이름, part-of는 상위 묶음이다.',
        '모든 리소스에 app.kubernetes.io/part-of: k8s-lab을 붙여 두면 -l 옵션으로 이 과정에서 만든 것만 골라 보거나 지울 수 있다. Deployment의 selector와 파드 템플릿 라벨은 반드시 같아야 한다.',
      ],
      lab: {
        commands: [
          {
            cmd: 'grep -n "app.kubernetes.io" *.yaml',
            note: '세 파일에 공통 라벨이 들어갔는지 본다',
            output:
              '00-namespace.yaml:6:    app.kubernetes.io/part-of: k8s-lab\n10-deployment.yaml:7:    app.kubernetes.io/name: web\n10-deployment.yaml:8:    app.kubernetes.io/part-of: k8s-lab\n10-deployment.yaml:13:      app.kubernetes.io/name: web\n10-deployment.yaml:17:        app.kubernetes.io/name: web\n10-deployment.yaml:18:        app.kubernetes.io/part-of: k8s-lab\n20-service.yaml:7:    app.kubernetes.io/name: web\n20-service.yaml:8:    app.kubernetes.io/part-of: k8s-lab\n20-service.yaml:11:    app.kubernetes.io/name: web',
          },
        ],
        check: '세 파일 모두에 part-of: k8s-lab이 보이면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'chapter', to: 'chapter', kind: 'data', label: '공통 라벨', description: '모든 리소스에 app.kubernetes.io/part-of: k8s-lab을 붙인다', apply: { nodes: { chapter: { status: 'active' } } } },
        { id: 'e2', time: '1s', from: 'chapter', to: 'chapter', kind: 'control', label: 'selector', description: 'Deployment의 selector와 파드 템플릿 라벨을 맞춘다', apply: { nodes: { chapter: { status: 'idle' } } } },
      ],
    },
    {
      id: 'apply',
      title: '폴더째 적용하기',
      detail: [
        'kubectl apply -f에 폴더를 주면 그 안의 .yaml, .yml, .json 파일을 파일 이름 순서로 읽어 API 서버에 보낸다. 하위 폴더까지 읽으려면 -R을 붙인다.',
        'API 서버는 오브젝트를 검증해 etcd에 저장한다. 그 뒤로는 컨트롤러와 스케줄러가 저장된 원하는 상태를 보고 파드를 만든다.',
        '지울 때도 kubectl delete -f .로 같은 파일 목록을 그대로 쓴다. 무엇을 만들었는지 기억하지 않아도 된다.',
      ],
      note: '아직 클러스터가 없다. 이 명령은 5장에서 Docker Desktop의 쿠버네티스를 켠 뒤 실행해 볼 수 있다.',
      lab: {
        commands: [
          {
            cmd: 'kubectl apply -f .',
            note: '이 폴더의 파일을 이름 순서로 적용한다 (5장 이후)',
            output: 'namespace/demo created\ndeployment.apps/web created\nservice/web created',
          },
          {
            cmd: 'kubectl get all -n demo -l app.kubernetes.io/part-of=k8s-lab',
            note: '공통 라벨로 이 장에서 만든 것만 본다. 파드는 라벨이 템플릿에서 오므로 함께 보인다',
            output:
              'NAME                       READY   STATUS    RESTARTS   AGE\npod/web-7c9d8b6f5d-4kq2x   1/1     Running   0          15s\npod/web-7c9d8b6f5d-p8z7m   1/1     Running   0          15s\n\nNAME          TYPE        CLUSTER-IP      EXTERNAL-IP   PORT(S)   AGE\nservice/web   ClusterIP   10.96.142.17    <none>        80/TCP    15s\n\nNAME                  READY   UP-TO-DATE   AVAILABLE   AGE\ndeployment.apps/web   2/2     2            2           15s',
          },
          { cmd: 'kubectl delete -f .', note: '같은 파일 목록으로 지운다', output: 'namespace "demo" deleted\ndeployment.apps "web" deleted from demo namespace\nservice "web" deleted from demo namespace' },
        ],
        check: 'created 세 줄이 번호 순서대로 나오면 된다',
      },
      events: [
        {
          id: 'e1',
          time: '0s',
          from: 'chapter',
          to: 'kubectl',
          kind: 'data',
          label: '파일 3개',
          description: 'kubectl이 폴더의 파일을 이름 순서로 읽는다',
          apply: { nodes: { kubectl: { status: 'active' } } },
        },
        {
          id: 'e2',
          time: '0.1s',
          from: 'kubectl',
          to: 'apiserver',
          kind: 'request',
          label: 'Namespace',
          description: '00-namespace.yaml을 먼저 보내 demo 네임스페이스를 만든다',
          apply: { nodes: { apiserver: { status: 'active' } } },
        },
        {
          id: 'e3',
          time: '0.1s',
          from: 'apiserver',
          to: 'etcd',
          kind: 'data',
          label: '저장',
          description: '검증을 통과한 오브젝트를 etcd에 저장한다',
          apply: { nodes: { objects: { items: [{ id: 'ns', label: 'namespace/demo', tone: 'new' }] } } },
        },
        {
          id: 'e4',
          time: '0.2s',
          from: 'kubectl',
          to: 'apiserver',
          kind: 'request',
          label: 'Deploy·Service',
          description: '이어서 Deployment와 Service를 demo 네임스페이스에 만든다',
          apply: {
            nodes: {
              kubectl: { status: 'idle' },
              apiserver: { status: 'idle' },
              objects: {
                items: [
                  { id: 'ns', label: 'namespace/demo' },
                  { id: 'deploy', label: 'deployment/web', tone: 'new' },
                  { id: 'svc', label: 'service/web', tone: 'new' },
                ],
              },
            },
          },
        },
      ],
    },
    {
      id: 'git',
      title: '22장의 GitOps 저장소와의 관계',
      detail: [
        '~/k8s-lab 자체는 git 저장소로 만들지 않는다. 22장에서 ~/k8s-lab/22-github-argocd 폴더를 따로 git 저장소로 만들어 GitHub에 올리는데, 바깥 폴더가 이미 저장소면 저장소 안에 저장소가 생겨 헷갈린다.',
        '대신 지금처럼 장 폴더마다 파일을 모아 두면, 22장에서는 그 장 폴더의 apps 아래에 매니페스트를 두고 그 폴더만 저장소로 올린다. Argo CD는 그 저장소의 경로를 바라보고 클러스터를 맞춘다.',
      ],
      note: '실습 파일을 따로 백업하고 싶으면 ~/k8s-lab을 통째로 복사해 두면 된다.',
      lab: {
        commands: [
          {
            cmd: 'find ~/k8s-lab -name "*.yaml" | sort',
            note: '지금까지 만든 매니페스트를 장 순서대로 본다',
            output: '/Users/me/k8s-lab/02-source-code/00-namespace.yaml\n/Users/me/k8s-lab/02-source-code/10-deployment.yaml\n/Users/me/k8s-lab/02-source-code/20-service.yaml',
          },
          {
            cmd: 'git -C ~/k8s-lab rev-parse --is-inside-work-tree',
            note: '~/k8s-lab이 git 저장소가 아닌지 확인한다. 저장소가 아니면 오류가 나는 것이 맞다',
            output: 'fatal: not a git repository (or any of the parent directories): .git',
          },
        ],
        check: 'yaml 파일 세 개가 보이고 git 명령이 not a git repository로 끝나면 된다',
      },
      events: [
        {
          id: 'e1',
          time: '02장',
          from: 'root',
          to: 'chapter',
          kind: 'data',
          label: '장 폴더',
          description: '실습 파일은 장 폴더에만 쌓고 바깥 폴더는 저장소로 만들지 않는다',
          apply: { nodes: { chapter: { status: 'active' } } },
        },
        {
          id: 'e2',
          time: '22장',
          from: 'chapter',
          to: 'git',
          kind: 'data',
          label: 'git push',
          description: '22장에서 그 장 폴더만 저장소로 만들어 GitHub에 올린다',
          apply: { nodes: { chapter: { status: 'idle' }, git: { status: 'active', sublabel: '22-github-argocd' } } },
        },
      ],
    },
  ],
  summary: {
    points: [
      '장마다 ~/k8s-lab/NN-이름 폴더 하나를 쓰고, 실습 카드의 파일 경로는 그 폴더 기준이다.',
      '매니페스트는 리소스 하나에 파일 하나로 나누고, 순서가 필요하면 00-, 10-처럼 번호를 붙인다.',
      'kubectl apply -f 폴더는 파일 이름 순서로 적용하고, -R은 하위 폴더까지 읽는다.',
      'app.kubernetes.io/part-of 같은 공통 라벨로 이 과정의 리소스만 골라 볼 수 있다.',
      '~/k8s-lab은 git 저장소로 만들지 않는다. 22장이 그 장 폴더만 따로 저장소로 만든다.',
    ],
    commands: ['mkdir -p ~/k8s-lab/NN-이름 && cd ~/k8s-lab/NN-이름', 'kubectl apply -f .', 'kubectl delete -f .', 'kubectl get all -l app.kubernetes.io/part-of=k8s-lab -A'],
  },
}

export default lesson
