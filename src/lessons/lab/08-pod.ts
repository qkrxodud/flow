import type { Lesson } from '../types'

const lesson: Lesson = {
  id: 'lab-08-pod',
  category: 'lab',
  order: 8,
  section: 'Part1. 핵심 오브젝트',
  title: 'Pod',
  subtitle: 'pod.yaml 하나를 apply해서 컨테이너가 뜨기까지 클러스터 안에서 일어나는 일을 직접 본다',
  related: ['k8s-apply-to-pod', 'k8s-scheduling', 'docker-image-container'],
  intro: {
    problem: 'docker run은 컨테이너를 바로 띄운다. 쿠버네티스에서는 무엇을 띄울지 YAML로 적어 API 서버에 넘길 뿐인데, 그 뒤 누가 어디에 컨테이너를 띄우는지 보이지 않는다.',
    why: [
      'Pod는 쿠버네티스가 배치하는 가장 작은 단위다. 컨테이너 하나 이상과 그들이 함께 쓰는 네트워크, 볼륨을 묶는다.',
      'kubectl apply는 Pod를 API 서버에 저장할 뿐이다. 스케줄러가 노드를 고르고, 그 노드의 kubelet이 containerd에 컨테이너를 띄우라고 시킨다.',
      '이 장은 Docker Desktop 4.103.0의 내장 쿠버네티스(Kubeadm, 노드 docker-desktop 1대)와 nginx:1.30, busybox:1.38 이미지를 쓴다. 쿠버네티스 버전은 Docker Desktop이 정한다.',
    ],
    goals: [
      'pod.yaml을 apply하면 API 서버가 etcd에 Pod를 저장한다',
      '스케줄러가 노드를 정하고 kubelet이 컨테이너를 띄운다',
      'logs, exec, port-forward로 Pod 안을 들여다본다',
      '컨테이너 두 개가 한 Pod에서 localhost를 함께 쓴다',
      '지운 Pod는 다시 생기지 않는다',
    ],
  },
  lab: {
    prerequisites: [
      '5장: Docker Desktop에서 Kubernetes 켜기(Kubeadm)',
      'kubectl config use-context docker-desktop',
      '터미널에서 kubectl get nodes가 docker-desktop Ready를 보여 줄 것',
    ],
    cleanup: ['kubectl delete pod web web-sidecar --ignore-not-found', 'rm -rf ~/k8s-lab/08-pod'],
  },
  nodes: [
    { id: 'kubectl', label: 'kubectl', kind: 'client', x: 110, y: 300, w: 180, sublabel: '내 맥 터미널' },
    { id: 'etcd', label: 'etcd', kind: 'etcd', x: 360, y: 110, w: 200, sublabel: '클러스터 상태 저장' },
    { id: 'apiserver', label: 'kube-apiserver', kind: 'apiserver', x: 360, y: 300, w: 200 },
    { id: 'scheduler', label: '스케줄러', kind: 'scheduler', x: 620, y: 110, w: 200, sublabel: 'default-scheduler' },
    { id: 'kubelet', label: 'kubelet', kind: 'kubelet', x: 620, y: 300, w: 200, sublabel: 'docker-desktop 노드' },
    { id: 'runtime', label: 'containerd', kind: 'daemon', x: 620, y: 490, w: 200, sublabel: 'CRI 런타임' },
    { id: 'pod', label: 'Pod web', kind: 'pod', x: 870, y: 300, w: 200, h: 120, sublabel: '10.1.0.12', status: 'hidden', items: [{ id: 'c1', label: 'web nginx:1.30' }] },
  ],
  edges: [
    { id: 'kubectl-api', from: 'kubectl', to: 'apiserver' },
    { id: 'api-etcd', from: 'apiserver', to: 'etcd' },
    { id: 'api-sched', from: 'apiserver', to: 'scheduler' },
    { id: 'api-kubelet', from: 'apiserver', to: 'kubelet' },
    { id: 'kubelet-runtime', from: 'kubelet', to: 'runtime' },
    { id: 'runtime-pod', from: 'runtime', to: 'pod' },
  ],
  steps: [
    {
      id: 'apply',
      title: 'pod.yaml을 apply한다',
      detail: [
        '실습 폴더를 만들고 pod.yaml을 쓴다. apiVersion v1, kind Pod, 이름 web, 컨테이너 nginx:1.30 하나다.',
        'kubectl apply는 YAML을 API 서버에 보낸다. API 서버는 형식과 권한을 검사한 뒤 Pod를 etcd에 저장한다. 이 순간 Pod는 노드가 정해지지 않은 Pending이다.',
      ],
      lab: {
        files: [
          {
            path: 'pod.yaml',
            lang: 'yaml',
            content: 'apiVersion: v1\nkind: Pod\nmetadata:\n  name: web\n  labels:\n    app: web\nspec:\n  containers:\n    - name: web\n      image: nginx:1.30\n      ports:\n        - containerPort: 80\n',
          },
        ],
        commands: [
          { cmd: 'mkdir -p ~/k8s-lab/08-pod && cd ~/k8s-lab/08-pod', note: '실습 폴더를 만들고 들어간다. 위 pod.yaml을 이 폴더에 저장한다' },
          { cmd: 'kubectl apply -f pod.yaml', note: 'Pod를 API 서버에 보낸다', output: 'pod/web created' },
          {
            cmd: 'kubectl get pods',
            note: '바로 조회하면 아직 이미지를 받는 중일 수 있다',
            output: 'NAME   READY   STATUS              RESTARTS   AGE\nweb    0/1     ContainerCreating   0          3s',
          },
        ],
        check: 'pod/web created가 나오면 API 서버가 Pod를 받은 것이다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'kubectl', to: 'apiserver', kind: 'command', label: 'POST pod', description: 'kubectl이 pod.yaml을 API 서버에 보낸다' },
        { id: 'e2', time: '0s', from: 'apiserver', to: 'apiserver', kind: 'control', label: '검증', description: '인증, 권한, 스키마를 검사한다' },
        {
          id: 'e3',
          time: '0s',
          from: 'apiserver',
          to: 'etcd',
          kind: 'data',
          label: 'Pod 저장',
          description: 'nodeName이 빈 Pending Pod가 etcd에 저장된다',
          apply: { nodes: { etcd: { status: 'active' } } },
        },
        { id: 'e4', time: '0s', from: 'apiserver', to: 'kubectl', kind: 'response', label: 'created', description: '저장이 끝나면 pod/web created를 돌려준다', apply: { nodes: { etcd: { status: 'idle' } } } },
      ],
    },
    {
      id: 'schedule',
      title: '스케줄러와 kubelet',
      detail: [
        '스케줄러는 nodeName이 빈 Pod를 watch로 받는다. 노드가 docker-desktop 하나뿐이라 그 노드에 Pod를 묶는다(bind).',
        '노드의 kubelet은 자기 노드에 묶인 Pod를 보고 containerd에 이미지를 받아 컨테이너를 띄우라고 시킨다. 이 과정이 describe의 Events에 순서대로 남는다.',
      ],
      lab: {
        commands: [
          {
            cmd: 'kubectl get pods -o wide',
            note: 'Pod IP와 배치된 노드를 본다',
            output: 'NAME   READY   STATUS    RESTARTS   AGE   IP          NODE             NOMINATED NODE   READINESS GATES\nweb    1/1     Running   0          40s   10.1.0.12   docker-desktop   <none>           <none>',
          },
          {
            cmd: 'kubectl describe pod web',
            note: '맨 아래 Events가 스케줄링부터 시작까지의 기록이다',
            output: '...\nEvents:\n  Type    Reason     Age   From               Message\n  ----    ------     ----  ----               -------\n  Normal  Scheduled  45s   default-scheduler  Successfully assigned default/web to docker-desktop\n  Normal  Pulling    44s   kubelet            Pulling image "nginx:1.30"\n  Normal  Pulled     38s   kubelet            Successfully pulled image "nginx:1.30" in 6.2s (6.2s including waiting). Image size: 72395241 bytes.\n  Normal  Created    38s   kubelet            Container created\n  Normal  Started    38s   kubelet            Container started',
          },
        ],
        check: 'STATUS가 Running이고 Events에 Scheduled, Pulled, Started가 보이면 성공',
      },
      events: [
        { id: 'e1', time: '0s', from: 'apiserver', to: 'scheduler', kind: 'data', label: 'Pending Pod', description: '스케줄러가 watch로 노드 없는 Pod를 받는다' },
        {
          id: 'e2',
          time: '0s',
          from: 'scheduler',
          to: 'apiserver',
          kind: 'request',
          label: 'bind',
          description: 'web을 docker-desktop 노드에 묶는다',
          apply: { nodes: { scheduler: { status: 'active' } } },
        },
        {
          id: 'e3',
          time: '1s',
          from: 'apiserver',
          to: 'kubelet',
          kind: 'data',
          label: '내 노드의 Pod',
          description: 'kubelet이 자기 노드에 묶인 Pod를 watch로 받는다',
          apply: { nodes: { scheduler: { status: 'idle' }, kubelet: { status: 'active' } } },
        },
        { id: 'e4', time: '1s', from: 'kubelet', to: 'runtime', kind: 'command', label: 'pull nginx:1.30', description: 'CRI로 containerd에 이미지 받기를 시킨다' },
        {
          id: 'e5',
          time: '7s',
          from: 'runtime',
          to: 'pod',
          kind: 'command',
          label: '컨테이너 시작',
          description: 'Pod 샌드박스와 web 컨테이너를 띄운다',
          apply: { nodes: { pod: { status: 'running' } } },
        },
        { id: 'e6', time: '8s', from: 'kubelet', to: 'apiserver', kind: 'response', label: 'Running', description: 'kubelet이 Pod 상태를 Running으로 보고한다', apply: { nodes: { kubelet: { status: 'idle' } } } },
      ],
    },
    {
      id: 'inside',
      title: 'logs와 exec로 들여다보기',
      detail: [
        'kubectl logs는 컨테이너의 표준 출력을 보여 준다. 요청은 API 서버를 거쳐 그 노드의 kubelet으로 가고, kubelet이 로그 파일을 읽어 돌려준다.',
        'kubectl exec는 실행 중인 컨테이너 안에서 명령을 돌린다. docker exec와 같은 일을 kubelet과 containerd가 대신 한다.',
      ],
      lab: {
        commands: [
          {
            cmd: 'kubectl logs web',
            note: 'nginx 시작 로그를 본다',
            output: '/docker-entrypoint.sh: /docker-entrypoint.d/ is not empty, will attempt to perform configuration\n...\n/docker-entrypoint.sh: Configuration complete; ready for start up',
          },
          {
            cmd: 'kubectl exec web -- nginx -v',
            note: '컨테이너 안에서 명령 하나를 실행한다',
            output: 'nginx version: nginx/1.30.9',
          },
          { cmd: 'kubectl exec -it web -- sh', note: '컨테이너 셸에 들어간다. exit로 나온다' },
        ],
        check: 'nginx -v가 1.30.x를 출력하면 성공. 패치 번호는 받은 이미지에 따라 다르다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'kubectl', to: 'apiserver', kind: 'request', label: 'logs', description: 'kubectl logs 요청이 API 서버로 간다' },
        { id: 'e2', time: '0s', from: 'apiserver', to: 'kubelet', kind: 'request', label: '로그 요청', description: 'API 서버가 그 노드의 kubelet에 로그를 묻는다' },
        { id: 'e3', time: '0s', from: 'kubelet', to: 'kubectl', kind: 'response', label: '로그', description: 'kubelet이 컨테이너 로그를 API 서버를 거쳐 돌려준다' },
        { id: 'e4', time: '5s', from: 'kubelet', to: 'runtime', kind: 'command', label: 'exec', description: 'exec 요청은 kubelet이 containerd에 넘겨 컨테이너 안에서 실행한다' },
      ],
    },
    {
      id: 'portforward',
      title: 'port-forward로 접속하기',
      detail: [
        'Pod IP 10.1.0.12는 클러스터 안의 주소라서 맥에서 바로 열리지 않는다.',
        'kubectl port-forward는 맥의 8080 포트를 API 서버와 kubelet을 거쳐 Pod의 80 포트로 잇는다. 디버깅용 터널이며, 터미널을 닫으면 끊긴다.',
      ],
      lab: {
        commands: [
          {
            cmd: 'kubectl port-forward pod/web 8080:80',
            note: '이 터미널은 열어 둔다. Ctrl+C로 끝낸다',
            output: 'Forwarding from 127.0.0.1:8080 -> 80\nForwarding from [::1]:8080 -> 80\nHandling connection for 8080',
          },
          { cmd: 'curl -s localhost:8080 | grep title', note: '새 터미널에서 실행한다', output: '<title>Welcome to nginx!</title>' },
        ],
        check: 'Welcome to nginx!가 나오면 맥에서 Pod까지 닿은 것이다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'kubectl', to: 'apiserver', kind: 'request', label: 'portforward', description: '맥의 8080을 열고 API 서버에 터널을 요청한다' },
        { id: 'e2', time: '0s', from: 'apiserver', to: 'kubelet', kind: 'request', label: '터널', description: 'API 서버가 kubelet까지 스트림을 잇는다' },
        { id: 'e3', time: '3s', from: 'kubelet', to: 'pod', kind: 'request', label: 'GET / :80', description: 'curl 요청이 Pod의 80 포트에 닿는다' },
        { id: 'e4', time: '3s', from: 'pod', to: 'kubectl', kind: 'response', label: '200', description: 'nginx 환영 페이지가 같은 터널로 돌아온다' },
      ],
    },
    {
      id: 'sidecar',
      title: '컨테이너 두 개인 Pod',
      detail: [
        '한 Pod의 컨테이너들은 같은 네트워크 네임스페이스를 쓴다. 그래서 서로를 localhost로 부른다.',
        'web-sidecar Pod는 nginx와 busybox를 함께 띄운다. busybox가 5초마다 localhost:80에 요청을 보내 결과를 로그로 남긴다. 컨테이너가 여럿이면 logs에 -c로 컨테이너를 고른다.',
      ],
      lab: {
        files: [
          {
            path: 'sidecar.yaml',
            lang: 'yaml',
            content:
              'apiVersion: v1\nkind: Pod\nmetadata:\n  name: web-sidecar\nspec:\n  containers:\n    - name: web\n      image: nginx:1.30\n    - name: checker\n      image: busybox:1.38\n      command: ["sh", "-c"]\n      args:\n        - while true; do wget -qO- localhost:80 > /dev/null && echo ok; sleep 5; done\n',
          },
        ],
        commands: [
          { cmd: 'kubectl apply -f sidecar.yaml', output: 'pod/web-sidecar created' },
          { cmd: 'kubectl get pod web-sidecar', note: 'READY가 2/2다', output: 'NAME          READY   STATUS    RESTARTS   AGE\nweb-sidecar   2/2     Running   0          15s' },
          { cmd: 'kubectl logs web-sidecar -c checker', note: 'checker 컨테이너의 로그만 본다', output: 'ok\nok\nok' },
        ],
        check: 'READY 2/2이고 checker 로그에 ok가 쌓이면 성공',
      },
      events: [
        { id: 'e1', time: '0s', from: 'kubectl', to: 'apiserver', kind: 'command', label: 'apply', description: '컨테이너 두 개짜리 Pod를 만든다' },
        { id: 'e2', time: '1s', from: 'kubelet', to: 'runtime', kind: 'command', label: '컨테이너 2개', description: '한 샌드박스 안에 web과 checker를 띄운다' },
        {
          id: 'e3',
          time: '3s',
          from: 'runtime',
          to: 'pod',
          kind: 'command',
          label: 'web + checker',
          description: '두 컨테이너가 같은 IP와 localhost를 쓴다',
          apply: { nodes: { pod: { label: 'web-sidecar', sublabel: '10.1.0.13', items: [{ id: 'c1', label: 'web nginx:1.30' }, { id: 'c2', label: 'checker busybox', tone: 'new' }] } } },
        },
        { id: 'e4', time: '8s', from: 'pod', to: 'pod', kind: 'request', label: 'localhost:80', description: 'checker가 같은 Pod의 nginx를 localhost로 부른다' },
      ],
    },
    {
      id: 'delete',
      title: 'Pod를 지우면 끝이다',
      detail: [
        'Pod를 지우면 kubelet이 컨테이너를 멈추고 API 서버에서 Pod가 사라진다. 아무도 다시 만들지 않는다.',
        '노드가 죽어도 마찬가지다. 그래서 실제로는 Pod를 직접 만들지 않고, 개수를 지켜 주는 Deployment로 만든다. 다음 장에서 본다.',
      ],
      lab: {
        commands: [
          { cmd: 'kubectl delete pod web', note: '기본 30초 유예 안에 nginx가 정상 종료된다', output: 'pod "web" deleted from default namespace' },
          { cmd: 'kubectl get pods', note: 'web은 다시 생기지 않는다', output: 'NAME          READY   STATUS    RESTARTS   AGE\nweb-sidecar   2/2     Running   0          2m' },
        ],
        check: '목록에 web이 없으면 확인 끝. 9장에서 Deployment가 이것을 어떻게 바꾸는지 본다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'kubectl', to: 'apiserver', kind: 'command', label: 'DELETE pod', description: 'Pod에 삭제 표시를 한다' },
        { id: 'e2', time: '0s', from: 'apiserver', to: 'kubelet', kind: 'data', label: '삭제 요청', description: 'kubelet이 삭제 표시가 붙은 Pod를 본다' },
        {
          id: 'e3',
          time: '1s',
          from: 'kubelet',
          to: 'pod',
          kind: 'control',
          label: 'SIGTERM',
          description: '컨테이너에 SIGTERM을 보내 정상 종료를 기다린다',
          apply: { nodes: { pod: { status: 'removed' } } },
        },
        { id: 'e4', time: '2s', from: 'apiserver', to: 'etcd', kind: 'data', label: 'Pod 삭제', description: 'etcd에서 Pod가 지워진다. 다시 만드는 주체는 없다' },
      ],
    },
  ],
  summary: {
    points: [
      'Pod는 컨테이너와 그들이 함께 쓰는 네트워크·볼륨을 묶은 배치 단위다.',
      'apply는 API 서버에 저장까지만 한다. 스케줄러가 노드를 고르고 kubelet이 containerd로 컨테이너를 띄운다.',
      'describe의 Events에 Scheduled, Pulling, Pulled, Created, Started가 순서대로 남는다.',
      'logs, exec, port-forward는 API 서버를 거쳐 노드의 kubelet까지 간다.',
      '한 Pod의 컨테이너는 localhost를 함께 쓴다.',
      '직접 만든 Pod는 지워지거나 노드가 죽으면 다시 생기지 않는다.',
    ],
    commands: ['kubectl apply -f pod.yaml', 'kubectl get pods -o wide', 'kubectl describe pod web', 'kubectl logs web -c web', 'kubectl exec -it web -- sh', 'kubectl port-forward pod/web 8080:80'],
  },
}

export default lesson
