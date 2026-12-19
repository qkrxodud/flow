import type { Lesson, NodeItem } from '../types'

// docker-desktop 노드 위의 Pod 칩. 이름은 web-<pod-template-hash>-<접미사>를 줄여 쓴다.
const pods = (...names: [string, ('new' | 'expired')?][]): NodeItem[] => names.map(([n, tone]) => ({ id: n, label: `web-…-${n}`, tone }))

const lesson: Lesson = {
  id: 'lab-09-deployment',
  category: 'lab',
  order: 9,
  section: 'Part1. 핵심 오브젝트',
  title: 'Deployment와 자가 치유',
  subtitle: 'Deployment로 Pod 3개를 띄우고, 지워도 다시 생기는 것과 이미지 교체·되돌리기를 직접 본다',
  related: ['k8s-deployment-selfheal', 'k8s-rolling-update', 'k8s-apply-to-pod'],
  intro: {
    problem: '8장에서 직접 만든 Pod는 지우면 그대로 사라졌다. 서버가 죽거나 실수로 지워도 원하는 개수가 유지되어야 하고, 새 버전으로 바꿀 때 서비스가 끊기면 안 된다.',
    why: [
      'Deployment는 "이 템플릿으로 Pod 3개"라는 원하는 상태를 적는 오브젝트다. Deployment 컨트롤러가 ReplicaSet을 만들고, ReplicaSet 컨트롤러가 Pod 개수를 지킨다.',
      '이미지를 바꾸면 Deployment가 새 ReplicaSet을 만들어 Pod를 조금씩 옮긴다. 옛 ReplicaSet은 남겨 두므로 한 줄로 되돌릴 수 있다.',
      '이 장은 Docker Desktop 4.103.0의 내장 쿠버네티스와 nginx:1.30, nginx:1.30-alpine 이미지를 쓴다.',
    ],
    goals: [
      'Deployment가 ReplicaSet을, ReplicaSet이 Pod 3개를 만든다',
      'Pod 하나를 지우면 ReplicaSet이 곧바로 새로 만든다',
      'scale로 개수를 바꾼다',
      'set image로 롤링 업데이트를 하고 undo로 되돌린다',
    ],
  },
  lab: {
    prerequisites: ['5장: Docker Desktop에서 Kubernetes 켜기', 'kubectl config use-context docker-desktop', '8장에서 만든 Pod web은 지워 둘 것(kubectl delete pod web --ignore-not-found)'],
    cleanup: ['kubectl delete -f ~/k8s-lab/09-deployment/deployment.yaml', 'rm -rf ~/k8s-lab/09-deployment'],
  },
  nodes: [
    { id: 'scheduler', label: '스케줄러', kind: 'scheduler', x: 110, y: 110, w: 180 },
    { id: 'ctrl', label: '컨트롤러 매니저', kind: 'controller', x: 360, y: 110, w: 200, sublabel: 'Deployment·RS 컨트롤러' },
    { id: 'deploy', label: 'Deployment web', kind: 'workload', x: 660, y: 110, w: 260, sublabel: '3개 · nginx:1.30' },
    { id: 'kubectl', label: 'kubectl', kind: 'client', x: 110, y: 300, w: 180, sublabel: '내 맥 터미널' },
    { id: 'apiserver', label: 'kube-apiserver', kind: 'apiserver', x: 360, y: 300, w: 200 },
    { id: 'rs', label: 'ReplicaSet', kind: 'workload', x: 660, y: 300, w: 260, h: 110, items: [] },
    { id: 'kubelet', label: 'kubelet', kind: 'kubelet', x: 360, y: 490, w: 200, sublabel: 'containerd로 실행' },
    { id: 'node', label: 'docker-desktop', kind: 'node', x: 780, y: 490, w: 360, h: 160, sublabel: '노드', items: [] },
  ],
  edges: [
    { id: 'kubectl-api', from: 'kubectl', to: 'apiserver' },
    { id: 'ctrl-api', from: 'ctrl', to: 'apiserver' },
    { id: 'sched-api', from: 'scheduler', to: 'apiserver' },
    { id: 'deploy-rs', from: 'deploy', to: 'rs' },
    { id: 'rs-node', from: 'rs', to: 'node', dashed: true },
    { id: 'api-kubelet', from: 'apiserver', to: 'kubelet' },
    { id: 'kubelet-node', from: 'kubelet', to: 'node' },
  ],
  steps: [
    {
      id: 'apply',
      title: 'Deployment를 만든다',
      detail: [
        'deployment.yaml에는 replicas, selector, template 세 가지가 핵심이다. selector.matchLabels가 template의 labels와 같아야 한다.',
        'apply하면 Deployment가 저장되고, Deployment 컨트롤러가 ReplicaSet을, ReplicaSet 컨트롤러가 Pod 3개를 만든다. 스케줄러와 kubelet이 하는 일은 8장과 같다.',
      ],
      lab: {
        files: [
          {
            path: 'deployment.yaml',
            lang: 'yaml',
            content:
              'apiVersion: apps/v1\nkind: Deployment\nmetadata:\n  name: web\nspec:\n  replicas: 3\n  selector:\n    matchLabels:\n      app: web\n  template:\n    metadata:\n      labels:\n        app: web\n    spec:\n      containers:\n        - name: nginx\n          image: nginx:1.30\n          ports:\n            - containerPort: 80\n',
          },
        ],
        commands: [
          { cmd: 'mkdir -p ~/k8s-lab/09-deployment && cd ~/k8s-lab/09-deployment', note: '위 deployment.yaml을 이 폴더에 저장한다' },
          { cmd: 'kubectl apply -f deployment.yaml', output: 'deployment.apps/web created' },
          { cmd: 'kubectl get deployment web', output: 'NAME   READY   UP-TO-DATE   AVAILABLE   AGE\nweb    3/3     3            3           20s' },
        ],
        check: 'READY가 3/3이면 성공',
      },
      events: [
        { id: 'e1', time: '0s', from: 'kubectl', to: 'apiserver', kind: 'command', label: 'apply', description: 'Deployment web을 저장한다' },
        { id: 'e2', time: '0s', from: 'apiserver', to: 'ctrl', kind: 'data', label: '새 Deployment', description: 'Deployment 컨트롤러가 watch로 받는다' },
        {
          id: 'e3',
          time: '0s',
          from: 'deploy',
          to: 'rs',
          kind: 'control',
          label: 'RS 생성',
          description: '템플릿 해시를 붙인 ReplicaSet web-5d8f7c9b6d를 만든다',
          apply: { nodes: { deploy: { status: 'active' }, rs: { sublabel: 'web-5d8f7c9b6d', items: [{ id: 'old', label: 'web-5d8f7c9b6d 0/3', tone: 'new' }] } } },
        },
        { id: 'e4', time: '1s', from: 'ctrl', to: 'apiserver', kind: 'request', label: 'Pod 3개', description: 'ReplicaSet 컨트롤러가 Pod 3개를 만든다' },
        { id: 'e5', time: '1s', from: 'scheduler', to: 'apiserver', kind: 'request', label: 'bind ×3', description: '스케줄러가 세 Pod를 docker-desktop에 묶는다' },
        {
          id: 'e6',
          time: '8s',
          from: 'kubelet',
          to: 'node',
          kind: 'command',
          label: '컨테이너 3개',
          description: 'kubelet이 세 Pod의 컨테이너를 띄운다',
          apply: { nodes: { deploy: { status: 'idle' }, rs: { items: [{ id: 'old', label: 'web-5d8f7c9b6d 3/3' }] }, node: { items: pods(['x7k2p', 'new'], ['m4q9z', 'new'], ['t2v8w', 'new']) } } },
        },
      ],
    },
    {
      id: 'tree',
      title: 'Deployment, ReplicaSet, Pod의 관계',
      detail: [
        'Pod 이름은 web-<템플릿 해시>-<무작위 5글자>다. 가운데 해시가 ReplicaSet 이름과 같다. 어느 ReplicaSet이 만든 Pod인지 이름으로 안다.',
        '-l app=web은 라벨 셀렉터다. ReplicaSet도 이 라벨로 자기 Pod를 센다.',
      ],
      lab: {
        commands: [
          { cmd: 'kubectl get replicaset', output: 'NAME             DESIRED   CURRENT   READY   AGE\nweb-5d8f7c9b6d   3         3         3       1m' },
          {
            cmd: 'kubectl get pods -l app=web',
            output: 'NAME                   READY   STATUS    RESTARTS   AGE\nweb-5d8f7c9b6d-m4q9z   1/1     Running   0          1m\nweb-5d8f7c9b6d-t2v8w   1/1     Running   0          1m\nweb-5d8f7c9b6d-x7k2p   1/1     Running   0          1m',
          },
        ],
        check: 'Pod 이름 가운데 해시가 ReplicaSet 이름의 해시와 같으면 맞다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'kubectl', to: 'apiserver', kind: 'request', label: 'get rs', description: 'ReplicaSet 목록을 조회한다' },
        { id: 'e2', time: '0s', from: 'rs', to: 'node', kind: 'data', label: 'app=web 3개', description: 'ReplicaSet은 라벨 app=web인 Pod를 세어 3개임을 확인한다' },
      ],
    },
    {
      id: 'selfheal',
      title: 'Pod를 지워도 다시 생긴다',
      detail: [
        '터미널 하나에서 kubectl get pods -w로 변화를 지켜본다. 다른 터미널에서 Pod 하나를 지운다.',
        'ReplicaSet 컨트롤러는 Pod가 2개로 줄어든 것을 보고 곧바로 새 Pod를 만든다. 원하는 상태(3개)와 실제 상태를 맞추는 것, 이것이 자가 치유다.',
      ],
      lab: {
        commands: [
          {
            cmd: 'kubectl get pods -l app=web -w',
            note: '이 터미널은 열어 둔다. 아래 delete를 하면 지운 Pod가 Terminating으로 가는 사이 새 Pod가 생긴다. Ctrl+C로 끝낸다',
            output: 'web-5d8f7c9b6d-x7k2p   1/1     Terminating         0          3m\nweb-5d8f7c9b6d-h5n6r   0/1     Pending             0          0s\nweb-5d8f7c9b6d-h5n6r   0/1     ContainerCreating   0          0s\nweb-5d8f7c9b6d-h5n6r   1/1     Running             0          2s',
          },
          { cmd: 'kubectl delete pod web-5d8f7c9b6d-x7k2p', note: '새 터미널에서, 자기 목록에 있는 Pod 이름으로 바꿔 실행한다', output: 'pod "web-5d8f7c9b6d-x7k2p" deleted from default namespace' },
        ],
        check: '지운 것과 다른 이름의 Pod가 Running이 되어 다시 3개면 성공',
      },
      events: [
        {
          id: 'e1',
          time: '0s',
          from: 'kubectl',
          to: 'apiserver',
          kind: 'command',
          label: 'delete pod',
          description: 'Pod x7k2p를 지운다',
          apply: { nodes: { node: { items: pods(['x7k2p', 'expired'], ['m4q9z'], ['t2v8w']) } } },
        },
        {
          id: 'e2',
          time: '0s',
          from: 'apiserver',
          to: 'ctrl',
          kind: 'data',
          label: '2/3',
          description: 'ReplicaSet 컨트롤러가 활성 Pod가 2개뿐인 것을 본다',
          apply: { nodes: { rs: { status: 'active', items: [{ id: 'old', label: 'web-5d8f7c9b6d 2/3', tone: 'warn' }] } } },
        },
        { id: 'e3', time: '0s', from: 'ctrl', to: 'apiserver', kind: 'request', label: 'Pod 생성', description: '부족한 1개를 새로 만든다' },
        {
          id: 'e4',
          time: '2s',
          from: 'kubelet',
          to: 'node',
          kind: 'command',
          label: 'h5n6r 시작',
          description: '이미지가 이미 있어 2초 만에 Running이 된다',
          apply: { nodes: { rs: { status: 'idle', items: [{ id: 'old', label: 'web-5d8f7c9b6d 3/3' }] }, node: { items: pods(['m4q9z'], ['t2v8w'], ['h5n6r', 'new']) } } },
        },
      ],
    },
    {
      id: 'scale',
      title: 'scale로 개수 바꾸기',
      detail: [
        'kubectl scale은 Deployment의 replicas 값만 바꾼다. 그 뒤는 같은 컨트롤러 흐름이 Pod를 늘린다.',
        '명령으로 바꾼 값은 deployment.yaml과 달라진다. 다시 apply하면 파일의 3으로 돌아가므로, 오래 쓸 값은 파일을 고쳐 apply한다.',
      ],
      lab: {
        commands: [
          { cmd: 'kubectl scale deployment web --replicas=5', output: 'deployment.apps/web scaled' },
          { cmd: 'kubectl get deployment web', output: 'NAME   READY   UP-TO-DATE   AVAILABLE   AGE\nweb    5/5     5            5           6m' },
          { cmd: 'kubectl scale deployment web --replicas=3', note: '다음 단계를 위해 3개로 돌린다', output: 'deployment.apps/web scaled' },
        ],
        check: 'READY 5/5를 본 뒤 다시 3/3이 되면 성공',
      },
      events: [
        { id: 'e1', time: '0s', from: 'kubectl', to: 'apiserver', kind: 'command', label: 'replicas=5', description: 'Deployment의 replicas를 5로 바꾼다' },
        { id: 'e2', time: '0s', from: 'deploy', to: 'rs', kind: 'control', label: '5개로', description: 'Deployment 컨트롤러가 ReplicaSet의 replicas도 5로 바꾼다' },
        {
          id: 'e3',
          time: '2s',
          from: 'kubelet',
          to: 'node',
          kind: 'command',
          label: 'Pod 2개 추가',
          description: '늘어난 2개가 뜬다',
          apply: { nodes: { rs: { items: [{ id: 'old', label: 'web-5d8f7c9b6d 5/5' }] }, node: { items: pods(['m4q9z'], ['t2v8w'], ['h5n6r'], ['b8d2k', 'new'], ['q6w4z', 'new']) } } },
        },
        {
          id: 'e4',
          time: '30s',
          from: 'kubectl',
          to: 'apiserver',
          kind: 'command',
          label: 'replicas=3',
          description: '다시 3개로 줄이면 ReplicaSet이 2개를 지운다',
          apply: { nodes: { rs: { items: [{ id: 'old', label: 'web-5d8f7c9b6d 3/3' }] }, node: { items: pods(['m4q9z'], ['t2v8w'], ['h5n6r']) } } },
        },
      ],
    },
    {
      id: 'rollout',
      title: '이미지 교체와 롤링 업데이트',
      detail: [
        'set image로 템플릿의 이미지를 바꾸면 템플릿 해시가 바뀐다. Deployment는 새 ReplicaSet을 만들고, 새 쪽을 늘리며 옛 쪽을 줄인다.',
        '기본 전략은 RollingUpdate이고 maxSurge, maxUnavailable이 모두 25%다. Pod 3개면 한 번에 1개씩 더 띄우고, 사용 가능한 Pod가 3개 아래로 내려가지 않게 옮긴다.',
      ],
      lab: {
        commands: [
          { cmd: 'kubectl set image deployment/web nginx=nginx:1.30-alpine', note: 'nginx는 컨테이너 이름이다', output: 'deployment.apps/web image updated' },
          {
            cmd: 'kubectl rollout status deployment/web',
            output: 'Waiting for deployment "web" rollout to finish: 1 out of 3 new replicas have been updated...\nWaiting for deployment "web" rollout to finish: 2 out of 3 new replicas have been updated...\nWaiting for deployment "web" rollout to finish: 1 old replicas are pending termination...\ndeployment "web" successfully rolled out',
          },
          { cmd: 'kubectl get replicaset', note: '옛 ReplicaSet은 0개로 남는다', output: 'NAME             DESIRED   CURRENT   READY   AGE\nweb-5d8f7c9b6d   0         0         0       9m\nweb-7b9c6d5f48   3         3         3       40s' },
        ],
        check: 'successfully rolled out이 나오고 새 ReplicaSet이 3/3이면 성공',
      },
      events: [
        {
          id: 'e1',
          time: '0s',
          from: 'kubectl',
          to: 'apiserver',
          kind: 'command',
          label: 'set image',
          description: '템플릿 이미지를 nginx:1.30-alpine으로 바꾼다',
          apply: { nodes: { deploy: { status: 'active', sublabel: 'nginx:1.30-alpine' } } },
        },
        {
          id: 'e2',
          time: '0s',
          from: 'deploy',
          to: 'rs',
          kind: 'control',
          label: '새 RS',
          description: '새 ReplicaSet web-7b9c6d5f48을 만들어 1개부터 띄운다',
          apply: {
            nodes: {
              rs: { sublabel: '옛 RS → 새 RS', items: [{ id: 'old', label: 'web-5d8f7c9b6d 3/3' }, { id: 'new', label: 'web-7b9c6d5f48 1/3', tone: 'new' }] },
              node: { items: pods(['m4q9z'], ['t2v8w'], ['h5n6r'], ['k9s4d', 'new']) },
            },
          },
        },
        {
          id: 'e3',
          time: '4s',
          from: 'deploy',
          to: 'rs',
          kind: 'control',
          label: '하나씩 교체',
          description: '새 Pod가 준비되면 옛 Pod를 하나 줄이고 새 Pod를 하나 더 띄운다',
          apply: {
            nodes: {
              rs: { items: [{ id: 'old', label: 'web-5d8f7c9b6d 1/1' }, { id: 'new', label: 'web-7b9c6d5f48 2/3', tone: 'new' }] },
              node: { items: pods(['m4q9z', 'expired'], ['t2v8w', 'expired'], ['h5n6r'], ['k9s4d'], ['p2n7c', 'new']) },
            },
          },
        },
        {
          id: 'e4',
          time: '9s',
          from: 'rs',
          to: 'node',
          kind: 'control',
          label: '교체 끝',
          description: '새 ReplicaSet이 3개, 옛 ReplicaSet이 0개가 된다',
          apply: {
            nodes: {
              deploy: { status: 'idle' },
              rs: { items: [{ id: 'old', label: 'web-5d8f7c9b6d 0/0' }, { id: 'new', label: 'web-7b9c6d5f48 3/3' }] },
              node: { items: pods(['k9s4d'], ['p2n7c'], ['f5j8m', 'new']) },
            },
          },
        },
      ],
    },
    {
      id: 'undo',
      title: 'rollout history와 undo',
      detail: [
        'Deployment는 템플릿이 바뀔 때마다 리비전 번호를 붙인다. 옛 ReplicaSet이 남아 있으므로 되돌리기는 옛 ReplicaSet을 다시 늘리는 일이다.',
        'CHANGE-CAUSE는 kubernetes.io/change-cause annotation을 직접 달아야 채워진다. 비어 있어도 되돌리기에는 문제없다.',
      ],
      lab: {
        commands: [
          { cmd: 'kubectl rollout history deployment/web', output: 'deployment.apps/web\nREVISION  CHANGE-CAUSE\n1         <none>\n2         <none>' },
          { cmd: 'kubectl rollout undo deployment/web', note: '바로 앞 리비전으로 되돌린다', output: 'deployment.apps/web rolled back' },
          { cmd: "kubectl get deployment web -o jsonpath='{.spec.template.spec.containers[0].image}{\"\\n\"}'", output: 'nginx:1.30' },
        ],
        check: '이미지가 nginx:1.30으로 돌아오면 성공',
      },
      events: [
        { id: 'e1', time: '0s', from: 'kubectl', to: 'apiserver', kind: 'command', label: 'undo', description: '템플릿을 리비전 1로 되돌린다' },
        {
          id: 'e2',
          time: '0s',
          from: 'deploy',
          to: 'rs',
          kind: 'control',
          label: '옛 RS 재사용',
          description: '같은 템플릿 해시의 옛 ReplicaSet을 다시 늘리고 새 쪽을 줄인다',
          apply: { nodes: { deploy: { status: 'active', sublabel: 'nginx:1.30 · rev 3' } } },
        },
        {
          id: 'e3',
          time: '9s',
          from: 'rs',
          to: 'node',
          kind: 'control',
          label: '되돌림 끝',
          description: 'web-5d8f7c9b6d가 다시 3개가 된다',
          apply: {
            nodes: {
              deploy: { status: 'idle' },
              rs: { items: [{ id: 'old', label: 'web-5d8f7c9b6d 3/3', tone: 'new' }, { id: 'new', label: 'web-7b9c6d5f48 0/0' }] },
              node: { items: pods(['r4t7v', 'new'], ['z8c2l', 'new'], ['w6g9x', 'new']) },
            },
          },
        },
      ],
    },
  ],
  summary: {
    points: [
      'Deployment는 원하는 상태를 적고, Deployment 컨트롤러가 ReplicaSet을, ReplicaSet 컨트롤러가 Pod 개수를 지킨다.',
      'Pod 이름 가운데의 해시는 그 Pod를 만든 ReplicaSet의 템플릿 해시다.',
      'Pod가 사라지면 ReplicaSet이 곧바로 새로 만든다. 이것이 자가 치유다.',
      '이미지를 바꾸면 새 ReplicaSet으로 롤링 업데이트하고, 옛 ReplicaSet을 남겨 undo로 되돌린다.',
      'scale이나 set image로 바꾼 값은 파일과 달라지므로, 오래 쓸 값은 파일을 고쳐 apply한다.',
    ],
    commands: [
      'kubectl apply -f deployment.yaml',
      'kubectl get deploy,rs,pods -l app=web',
      'kubectl scale deployment web --replicas=5',
      'kubectl set image deployment/web nginx=nginx:1.30-alpine',
      'kubectl rollout status deployment/web',
      'kubectl rollout undo deployment/web',
    ],
  },
}

export default lesson
