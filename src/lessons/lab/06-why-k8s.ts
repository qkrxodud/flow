import type { Lesson, NodeItem } from '../types'

// Deployment web이 만든 파드 칩
const pods = (names: string[], fresh?: string): NodeItem[] =>
  names.map((n) => ({ id: n, label: `web-5d8f7c9b6d-${n}`, tone: n === fresh ? ('new' as const) : undefined }))

const lesson: Lesson = {
  id: 'lab-06-why-k8s',
  category: 'lab',
  order: 6,
  section: 'Part1. 개요와 Docker 호환성',
  title: 'k8s는 왜 필요한가',
  subtitle: 'docker run으로 띄운 컨테이너와 Deployment로 띄운 파드가 지워졌을 때 무엇이 다른지 직접 보는 과정',
  related: ['k8s-why', 'docker-why', 'k8s-deployment-selfheal', 'docker-restart-healthcheck'],
  lab: {
    prerequisites: ['05장에서 켠 docker-desktop 클러스터', 'kubectl config current-context가 docker-desktop'],
    cleanup: ['docker rm -f web web-1 web-2 web-3', 'kubectl delete deployment web'],
  },
  intro: {
    problem: 'docker run은 컨테이너 하나를 띄우라는 명령이다. 그 컨테이너가 지워지거나 서버가 죽으면 다시 띄우는 것은 사람 몫이다. 서버가 여러 대면 어디에 몇 개 떠 있는지 기억하는 것도 사람 몫이다.',
    why: [
      '쿠버네티스는 "web 파드가 3개 있어야 한다"는 원하는 상태를 저장하고, 컨트롤러가 실제 상태를 계속 그 상태로 맞춘다. 명령이 아니라 선언이다.',
      '이 장은 Docker Desktop 4.103.0의 Docker Engine과 docker-desktop 클러스터(Kubeadm 방식)에서 같은 nginx:1.30 이미지로 두 방식을 비교한다.',
    ],
    goals: [
      'docker run으로 띄운 컨테이너를 지우면 그대로 사라진다',
      '여러 개를 띄우려면 이름을 바꿔 가며 직접 실행해야 한다',
      'kubectl create deployment로 원하는 개수를 선언한다',
      '파드를 지우면 컨트롤러가 곧바로 새 파드를 만든다',
    ],
  },
  nodes: [
    { id: 'dockercli', label: 'docker CLI', kind: 'client', x: 150, y: 100, w: 200 },
    { id: 'dockerd', label: 'dockerd', kind: 'daemon', x: 150, y: 280, w: 200, sublabel: '명령대로만 한다' },
    { id: 'dcont', label: '컨테이너 web', kind: 'container', x: 150, y: 470, w: 200, h: 100, sublabel: 'nginx:1.30', status: 'hidden' },
    { id: 'kubectl', label: 'kubectl', kind: 'client', x: 450, y: 100, w: 180 },
    { id: 'apiserver', label: 'kube-apiserver', kind: 'apiserver', x: 720, y: 100, w: 220, sublabel: '원하는 상태 저장' },
    { id: 'deploy', label: 'Deployment web', kind: 'workload', x: 450, y: 280, w: 200, sublabel: '아직 없음' },
    { id: 'controller', label: '컨트롤러 매니저', kind: 'controller', x: 720, y: 280, w: 220, sublabel: 'ReplicaSet 컨트롤러' },
    { id: 'pods', label: 'web 파드', kind: 'pod', x: 600, y: 470, w: 440, h: 130, sublabel: '노드 docker-desktop', items: [] },
  ],
  edges: [
    { id: 'cli-dockerd', from: 'dockercli', to: 'dockerd' },
    { id: 'dockerd-cont', from: 'dockerd', to: 'dcont' },
    { id: 'kubectl-api', from: 'kubectl', to: 'apiserver' },
    { id: 'api-ctrl', from: 'apiserver', to: 'controller', dashed: true },
    { id: 'api-deploy', from: 'apiserver', to: 'deploy', dashed: true },
    { id: 'ctrl-pods', from: 'controller', to: 'pods' },
  ],
  steps: [
    {
      id: 'docker-run',
      title: 'docker run으로 하나 띄우기',
      detail: [
        'docker run은 지금 이 컨테이너를 하나 만들어 실행하라는 명령이다. dockerd는 명령을 받은 순간 그대로 실행하고 끝낸다.',
        '-p 8080:80은 맥의 8080 포트를 컨테이너의 80 포트로 잇는다. 브라우저에서 localhost:8080을 열면 nginx 기본 페이지가 보인다.',
      ],
      lab: {
        commands: [
          {
            cmd: 'mkdir -p ~/k8s-lab/06-why-k8s && cd ~/k8s-lab/06-why-k8s',
            note: '이 장의 실습 폴더를 만든다',
          },
          { cmd: 'docker run -d --name web -p 8080:80 nginx:1.30', note: '백그라운드로 nginx 컨테이너 하나를 띄운다', output: 'Unable to find image \'nginx:1.30\' locally\n1.30: Pulling from library/nginx\n...\nStatus: Downloaded newer image for nginx:1.30\n3f9a1c2b7d4e8f0a6b5c9d2e1f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a' },
          {
            cmd: "docker ps --filter name=web --format 'table {{.Names}}\\t{{.Image}}\\t{{.Status}}'",
            output: 'NAMES     IMAGE        STATUS\nweb       nginx:1.30   Up 5 seconds',
          },
        ],
        check: 'STATUS가 Up이고 localhost:8080에서 Welcome to nginx!가 보이면 성공',
      },
      events: [
        { id: 'e1', time: '0s', from: 'dockercli', to: 'dockerd', kind: 'command', label: 'docker run', description: 'CLI가 컨테이너 하나의 생성과 시작을 요청한다' },
        {
          id: 'e2',
          time: '2s',
          from: 'dockerd',
          to: 'dcont',
          kind: 'command',
          label: 'start',
          description: 'dockerd가 이미지를 받아 컨테이너를 띄운다. 할 일은 여기서 끝난다',
          apply: { nodes: { dcont: { status: 'running' } } },
        },
      ],
    },
    {
      id: 'docker-gone',
      title: '지우면 그대로 사라진다',
      detail: [
        '컨테이너를 지우면 dockerd는 지운다. 누구도 다시 만들지 않는다. 몇 개가 떠 있어야 하는지 dockerd는 모르기 때문이다.',
        '--restart always 같은 재시작 정책은 같은 호스트에서 멈춘 그 컨테이너를 다시 시작할 뿐이다. 지운 컨테이너를 새로 만들거나 다른 서버로 옮기지는 않는다.',
      ],
      lab: {
        commands: [
          { cmd: 'docker rm -f web', note: '실수로 지웠다고 치고 컨테이너를 강제로 지운다', output: 'web' },
          { cmd: 'docker ps -a --filter name=web', note: '멈춘 것까지 모두 찾아본다', output: 'CONTAINER ID   IMAGE     COMMAND   CREATED   STATUS    PORTS     NAMES' },
        ],
        check: '머리글만 나오면 컨테이너가 사라진 것이다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'dockercli', to: 'dockerd', kind: 'command', label: 'docker rm -f', description: 'CLI가 컨테이너 삭제를 요청한다' },
        {
          id: 'e2',
          time: '0.3s',
          from: 'dockerd',
          to: 'dcont',
          kind: 'error',
          label: '삭제',
          description: '컨테이너가 지워지고, 다시 만들 주체가 없다',
          apply: { nodes: { dcont: { status: 'removed', sublabel: '사라짐' } } },
        },
      ],
    },
    {
      id: 'docker-many',
      title: '여러 개는 직접 세어 가며',
      detail: [
        '같은 컨테이너를 3개 띄우려면 이름을 바꿔 세 번 실행한다. 하나가 죽었는지 확인하고 다시 띄우는 일도 스크립트나 사람이 해야 한다.',
        '서버가 여러 대면 어느 서버에 무엇을 띄웠는지, 서버 하나가 죽으면 어디로 옮길지도 따로 관리해야 한다. 이 일을 대신하는 것이 쿠버네티스다.',
      ],
      lab: {
        commands: [
          { cmd: 'for i in 1 2 3; do docker run -d --name web-$i nginx:1.30; done', note: '이름을 바꿔 가며 세 번 실행한다' },
          { cmd: "docker ps --filter name=web- --format '{{.Names}}'", output: 'web-3\nweb-2\nweb-1' },
          { cmd: 'docker rm -f web-1 web-2 web-3', note: '비교가 끝났으니 지운다', output: 'web-1\nweb-2\nweb-3' },
        ],
        check: 'web-1, web-2, web-3이 보였다가 지워지면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'dockercli', to: 'dockerd', kind: 'command', label: 'run ×3', description: '명령 세 번으로 컨테이너 세 개를 하나씩 만든다' },
        {
          id: 'e2',
          time: '3s',
          from: 'dockerd',
          to: 'dcont',
          kind: 'command',
          label: 'web-1, 2, 3',
          description: '세 개가 뜨지만, 몇 개가 있어야 하는지는 어디에도 기록되지 않는다',
          apply: { nodes: { dcont: { status: 'running', label: '컨테이너 ×3', sublabel: 'web-1, web-2, web-3' } } },
        },
        {
          id: 'e3',
          time: '10s',
          from: 'dockercli',
          to: 'dockerd',
          kind: 'command',
          label: 'docker rm -f',
          description: '정리하며 세 개를 지운다',
          apply: { nodes: { dcont: { status: 'removed', sublabel: '정리함' } } },
        },
      ],
    },
    {
      id: 'deployment',
      title: 'Deployment로 3개를 선언',
      detail: [
        'kubectl create deployment는 컨테이너를 띄우라는 명령이 아니다. "nginx:1.30 파드가 3개 있어야 한다"는 Deployment 오브젝트를 API 서버에 저장하는 일이다.',
        '컨트롤러 매니저의 Deployment 컨트롤러가 ReplicaSet을 만들고, ReplicaSet 컨트롤러가 파드 3개를 만든다. 스케줄러가 노드를 정하면 kubelet이 containerd로 컨테이너를 띄운다.',
      ],
      lab: {
        commands: [
          { cmd: 'kubectl create deployment web --image=nginx:1.30 --replicas=3', output: 'deployment.apps/web created' },
          {
            cmd: 'kubectl get deployment web',
            output: 'NAME   READY   UP-TO-DATE   AVAILABLE   AGE\nweb    3/3     3            3            20s',
          },
          {
            cmd: 'kubectl get pods -l app=web',
            note: 'create deployment는 파드에 app=web 라벨을 붙인다',
            output:
              'NAME                   READY   STATUS    RESTARTS   AGE\nweb-5d8f7c9b6d-2xkqp   1/1     Running   0          20s\nweb-5d8f7c9b6d-h7wzn   1/1     Running   0          20s\nweb-5d8f7c9b6d-q9tlm   1/1     Running   0          20s',
          },
        ],
        check: 'READY가 3/3이면 성공',
      },
      events: [
        { id: 'e1', time: '0s', from: 'kubectl', to: 'apiserver', kind: 'request', label: 'POST Deployment', description: 'replicas: 3인 Deployment를 API 서버에 저장한다' },
        {
          id: 'e2',
          time: '0.1s',
          from: 'apiserver',
          to: 'deploy',
          kind: 'data',
          label: 'replicas: 3',
          description: '원하는 상태가 etcd에 기록된다',
          apply: { nodes: { deploy: { sublabel: 'replicas: 3' } } },
        },
        { id: 'e3', time: '0.2s', from: 'apiserver', to: 'controller', kind: 'control', label: 'watch 알림', description: '컨트롤러가 새 Deployment를 보고 ReplicaSet과 파드 3개를 만든다' },
        {
          id: 'e4',
          time: '4s',
          from: 'controller',
          to: 'pods',
          kind: 'command',
          label: '파드 3개',
          description: '스케줄러와 kubelet을 거쳐 파드 3개가 Running이 된다',
          apply: { nodes: { pods: { status: 'running', items: pods(['2xkqp', 'h7wzn', 'q9tlm']) } } },
        },
      ],
    },
    {
      id: 'self-heal',
      title: '파드를 지우면 다시 생긴다',
      detail: [
        '이번에는 파드 하나를 지운다. ReplicaSet 컨트롤러는 실제 파드가 2개로 줄어든 것을 보고 곧바로 새 파드를 만든다. 원하는 상태는 여전히 3개이기 때문이다.',
        '새 파드는 이름 끝이 다르다. 지운 파드를 되살린 것이 아니라 같은 템플릿으로 새로 만든 것이다. 노드가 여러 대라면 남은 노드에 다시 배치된다(11장).',
      ],
      note: '쿠버네티스에서는 무엇을 하라고 시키지 않는다. 무엇이 있어야 하는지 적어 두면 컨트롤러가 맞춘다.',
      lab: {
        commands: [
          {
            cmd: 'kubectl delete pod $(kubectl get pods -l app=web -o name | head -n 1 | cut -d/ -f2)',
            note: '첫 번째 web 파드를 지운다',
            output: 'pod "web-5d8f7c9b6d-2xkqp" deleted from default namespace',
          },
          {
            cmd: 'kubectl get pods -l app=web',
            output:
              'NAME                   READY   STATUS    RESTARTS   AGE\nweb-5d8f7c9b6d-h7wzn   1/1     Running   0          2m\nweb-5d8f7c9b6d-q9tlm   1/1     Running   0          2m\nweb-5d8f7c9b6d-x4brd   1/1     Running   0          6s',
          },
        ],
        check: '파드가 다시 3개이고 AGE가 짧은 새 파드가 하나 있으면 성공',
      },
      events: [
        { id: 'e1', time: '0s', from: 'kubectl', to: 'apiserver', kind: 'request', label: 'DELETE pod', description: '파드 web-…-2xkqp를 지운다' },
        {
          id: 'e2',
          time: '0.1s',
          from: 'apiserver',
          to: 'pods',
          kind: 'error',
          label: '파드 삭제',
          description: '파드가 지워져 실제 개수가 2개가 된다',
          apply: { nodes: { pods: { items: pods(['h7wzn', 'q9tlm']) } } },
        },
        { id: 'e3', time: '0.2s', from: 'apiserver', to: 'controller', kind: 'control', label: '2/3', description: 'ReplicaSet 컨트롤러가 원하는 3개보다 1개 적은 것을 본다' },
        {
          id: 'e4',
          time: '3s',
          from: 'controller',
          to: 'pods',
          kind: 'command',
          label: '새 파드',
          description: '같은 템플릿으로 새 파드 x4brd를 만든다',
          apply: { nodes: { pods: { items: pods(['h7wzn', 'q9tlm', 'x4brd'], 'x4brd') } } },
        },
      ],
    },
  ],
  summary: {
    points: [
      'docker run은 지금 하나를 띄우는 명령이다. 지워지면 다시 만드는 주체가 없다.',
      '재시작 정책은 같은 호스트의 같은 컨테이너만 다시 시작한다.',
      'Deployment는 원하는 상태(이미지, 개수)를 API 서버에 저장하는 선언이다.',
      '컨트롤러가 실제 상태를 원하는 상태로 계속 맞추므로, 지운 파드는 새 파드로 채워진다.',
    ],
    commands: ['docker run -d --name web -p 8080:80 nginx:1.30', 'kubectl create deployment web --image=nginx:1.30 --replicas=3', 'kubectl get pods -l app=web', 'kubectl delete deployment web'],
  },
}

export default lesson
