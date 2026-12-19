import type { Lesson } from '../types'

const IMAGE = 'kindest/node:v1.37.0@sha256:a1ed56cfb0e7b93589bdf97c8cd566405a265939e3620fc4f5de89adff580ae5'

const KIND_CONFIG = `kind: Cluster
apiVersion: kind.x-k8s.io/v1alpha4
name: lab
nodes:
  - role: control-plane
    image: ${IMAGE}
    labels:
      ingress-ready: "true"
    extraPortMappings:
      - containerPort: 80
        hostPort: 80
        protocol: TCP
      - containerPort: 443
        hostPort: 443
        protocol: TCP
  - role: worker
    image: ${IMAGE}
  - role: worker
    image: ${IMAGE}
`

const lesson: Lesson = {
  id: 'lab-11-kind-multinode',
  category: 'lab',
  order: 11,
  section: 'Part1. 핵심 오브젝트',
  title: 'kind로 운영처럼 멀티노드 구성',
  subtitle: 'kind로 control-plane 1대와 worker 2대인 클러스터 lab을 만들고, 12장부터 쓸 kind-lab 컨텍스트로 옮기는 실습',
  related: ['k8s-scheduling', 'k8s-why', 'k8s-apply-to-pod', 'docker-network'],
  lab: {
    prerequisites: [
      'Docker Desktop 실행 중 (Settings > Resources에서 메모리 8GB 이상 권장)',
      'Homebrew',
      '호스트의 80, 443 포트를 다른 프로그램이 쓰고 있지 않을 것',
      '10장까지 docker-desktop 컨텍스트에서 만든 리소스 정리',
    ],
  },
  intro: {
    problem: 'Docker Desktop의 쿠버네티스는 노드가 1대다. 파드가 어느 노드에 배치되는지, 노드가 여러 대일 때 Service와 스케줄링이 어떻게 움직이는지 볼 수 없다.',
    why: [
      'kind(Kubernetes IN Docker)는 도커 컨테이너 하나를 노드 하나로 쓴다. 컨테이너 안에서 kubelet과 containerd가 돌고, kubeadm으로 진짜 클러스터를 묶는다. 맥 한 대에서 control-plane 1대와 worker 2대를 30초 남짓에 만든다.',
      '이 장에서 만드는 클러스터 lab과 설정 파일 kind-lab.yaml은 12장부터 마지막 장까지 그대로 쓴다. control-plane에 붙이는 ingress-ready=true 라벨과 80/443 포트 매핑은 17장의 Ingress 컨트롤러가 쓴다.',
      '쓰는 버전은 kind v0.33.0, 노드 이미지 kindest/node:v1.37.0(Kubernetes 1.37.0)이다. kind 릴리스 노트에 적힌 digest까지 고정해 누가 따라 해도 같은 이미지를 받는다.',
    ],
    goals: [
      'brew로 kind를 설치하고 kubectl을 서버 버전에 맞춘다',
      'kind-lab.yaml로 노드 3대 클러스터 lab을 만든다',
      'kind가 도커 컨테이너를 노드로 띄우고 kubeadm으로 묶는 과정을 본다',
      '파드가 worker 2대에 나뉘어 배치되는 것을 확인한다',
      '컨텍스트를 kind-lab으로 옮기고 노드 목록을 확인한다',
    ],
  },
  nodes: [
    { id: 'file', label: 'kind-lab.yaml', kind: 'file', x: 120, y: 90, w: 200, sublabel: '노드 3대 정의' },
    { id: 'kind', label: 'kind CLI', kind: 'client', x: 120, y: 280, w: 200, sublabel: 'v0.33.0' },
    { id: 'kubectl', label: 'kubectl', kind: 'client', x: 120, y: 470, w: 200, sublabel: 'context 없음' },
    { id: 'docker', label: 'Docker Desktop', kind: 'daemon', x: 400, y: 90, w: 220, sublabel: '노드 = 컨테이너' },
    { id: 'kubeconfig', label: '~/.kube/config', kind: 'file', x: 400, y: 280, w: 220, sublabel: 'docker-desktop' },
    { id: 'host', label: '맥 localhost', kind: 'host', x: 400, y: 470, w: 220, sublabel: ':80 · :443' },
    {
      id: 'cp',
      label: 'control-plane',
      kind: 'node',
      x: 800,
      y: 110,
      w: 320,
      h: 170,
      sublabel: 'lab-control-plane',
      status: 'removed',
      items: [],
    },
    { id: 'w1', label: 'worker 1', kind: 'node', x: 800, y: 320, w: 320, h: 110, sublabel: 'lab-worker', status: 'removed', items: [] },
    { id: 'w2', label: 'worker 2', kind: 'node', x: 800, y: 490, w: 320, h: 110, sublabel: 'lab-worker2', status: 'removed', items: [] },
  ],
  edges: [
    { id: 'file-kind', from: 'file', to: 'kind', dashed: true },
    { id: 'kind-docker', from: 'kind', to: 'docker' },
    { id: 'kind-kubeconfig', from: 'kind', to: 'kubeconfig' },
    { id: 'kubeconfig-kubectl', from: 'kubeconfig', to: 'kubectl', dashed: true },
    { id: 'docker-cp', from: 'docker', to: 'cp' },
    { id: 'docker-w1', from: 'docker', to: 'w1' },
    { id: 'docker-w2', from: 'docker', to: 'w2' },
    { id: 'kubectl-cp', from: 'kubectl', to: 'cp', hidden: true, label: '6443' },
    { id: 'host-cp', from: 'host', to: 'cp', dashed: true, hidden: true, label: '80/443' },
  ],
  steps: [
    {
      id: 'install',
      title: 'kind 설치와 kubectl 버전 맞추기',
      detail: [
        'kind는 Go로 만든 실행 파일 하나다. 맥에서는 Homebrew로 설치한다.',
        'kubectl은 API 서버와 마이너 버전이 하나 이내로 차이 나야 한다. 이 장의 서버는 1.37이므로 kubectl은 1.36에서 1.38 사이여야 한다. Docker Desktop이 넣어 준 kubectl이나 오래된 kubectl이 먼저 잡히면 brew로 새로 설치하고 which -a로 어느 것이 먼저인지 확인한다.',
      ],
      lab: {
        commands: [
          { cmd: 'brew install kind', note: 'kind 실행 파일을 설치한다' },
          { cmd: 'kind version', note: '설치된 kind 버전을 본다. go 버전과 아키텍처는 환경마다 다르다', output: 'kind v0.33.0 go1.25.0 darwin/arm64' },
          { cmd: 'brew install kubectl', note: 'kubectl을 최신으로 설치한다. 이미 있으면 brew upgrade kubectl' },
          {
            cmd: 'which -a kubectl\nkubectl version --client',
            note: 'PATH에서 먼저 잡히는 kubectl과 그 버전을 본다. brew의 1.38은 서버 1.37과 차이가 하나라 괜찮다',
            output: '/opt/homebrew/bin/kubectl\n/usr/local/bin/kubectl\nClient Version: v1.38.0\nKustomize Version: v5.8.1',
          },
        ],
        check: 'kind v0.33.0이 나오고, 첫 줄의 kubectl이 v1.36 이상이면 된다',
      },
      events: [
        {
          id: 'e1',
          time: '0s',
          from: 'kind',
          to: 'kind',
          kind: 'command',
          label: 'brew install kind',
          description: 'Homebrew가 kind v0.33.0 실행 파일을 설치한다',
          apply: { nodes: { kind: { status: 'active' } } },
        },
        {
          id: 'e2',
          time: '20s',
          from: 'kubectl',
          to: 'kubectl',
          kind: 'command',
          label: 'kubectl 1.37',
          description: '서버 1.37과 버전 차이가 하나 이내인 kubectl을 맞춘다',
          apply: { nodes: { kind: { status: 'idle' } } },
        },
      ],
    },
    {
      id: 'config',
      title: '클러스터 설정 파일 kind-lab.yaml',
      detail: [
        'kind는 설정 파일 하나로 클러스터 모양을 정한다. name은 클러스터 이름이고, 컨텍스트 이름은 앞에 kind-를 붙인 kind-lab이 된다.',
        'nodes에 노드마다 역할을 적는다. control-plane 1대와 worker 2대다. image는 kind v0.33.0 릴리스 노트의 기본 이미지를 digest까지 적어 세 노드 모두 같은 이미지로 고정한다.',
        'labels는 노드에 붙일 쿠버네티스 라벨이다. ingress-ready: "true"는 17장에서 Ingress 컨트롤러를 이 노드에 두려고 붙인다. 값은 문자열이어야 하므로 따옴표로 감싼다.',
        'extraPortMappings는 맥의 80, 443 포트를 control-plane 노드 컨테이너의 80, 443으로 잇는다. 노드가 컨테이너라서 이 매핑이 없으면 맥에서 노드의 포트에 닿을 수 없다. 포트 매핑은 클러스터를 만들 때만 정할 수 있다.',
      ],
      note: '이 파일은 12장 이후 모든 장이 그대로 쓴다. 바꾸지 말고 그대로 둔다.',
      lab: {
        files: [{ path: 'kind-lab.yaml', lang: 'yaml', content: KIND_CONFIG }],
        commands: [
          {
            cmd: 'mkdir -p ~/k8s-lab/11-kind-multinode && cd ~/k8s-lab/11-kind-multinode',
            note: '이 장의 실습 폴더를 만들고 들어간다. 위 파일을 여기에 kind-lab.yaml로 저장한다',
          },
          {
            cmd: 'grep -E "role|ingress-ready|hostPort" kind-lab.yaml',
            note: '역할 3개, 라벨, 포트 매핑이 들어갔는지 본다',
            output: '  - role: control-plane\n      ingress-ready: "true"\n        hostPort: 80\n        hostPort: 443\n  - role: worker\n  - role: worker',
          },
        ],
        check: 'role이 3줄, ingress-ready와 hostPort 80, 443이 보이면 된다',
      },
      events: [
        {
          id: 'e1',
          time: '0s',
          from: 'file',
          to: 'file',
          kind: 'data',
          label: 'nodes 3개',
          description: 'control-plane 1대, worker 2대와 라벨, 포트 매핑을 적는다',
          apply: { nodes: { file: { status: 'active' } } },
        },
        {
          id: 'e2',
          time: '1s',
          from: 'file',
          to: 'kind',
          kind: 'data',
          label: '--config',
          description: '다음 단계에서 kind가 이 파일을 읽어 클러스터를 만든다',
          apply: { nodes: { file: { status: 'idle' } } },
        },
      ],
    },
    {
      id: 'create',
      title: 'kind create cluster',
      detail: [
        'kind는 노드 이미지를 받고, 노드마다 도커 컨테이너를 하나씩 띄운다. 컨테이너 이름이 곧 노드 이름이다. lab-control-plane, lab-worker, lab-worker2다.',
        'control-plane 컨테이너 안에서 kubeadm init이 돌아 kube-apiserver, etcd, 스케줄러, 컨트롤러 매니저를 정적 파드로 띄운다. 이어서 CNI(kindnet)와 기본 StorageClass를 설치한다.',
        'worker 컨테이너에서는 kubeadm join이 돌아 클러스터에 합류한다. 마지막으로 kind가 ~/.kube/config에 kind-lab 컨텍스트를 추가하고 현재 컨텍스트로 바꾼다.',
      ],
      lab: {
        commands: [
          {
            cmd: 'kind create cluster --config kind-lab.yaml',
            note: '설정 파일대로 클러스터 lab을 만든다. 처음에는 노드 이미지를 받느라 1–2분 걸린다',
            output:
              'Creating cluster "lab" ...\n ✓ Ensuring node image (kindest/node:v1.37.0) 🖼\n ✓ Preparing nodes 📦 📦 📦\n ✓ Writing configuration 📜\n ✓ Starting control-plane 🕹️\n ✓ Installing CNI 🔌\n ✓ Installing StorageClass 💾\n ✓ Joining worker nodes 🚜\nSet kubectl context to "kind-lab"\nYou can now use your cluster with:\n\nkubectl cluster-info --context kind-lab\n\nHave a nice day! 👋',
          },
          {
            cmd: "docker ps --format 'table {{.Names}}\\t{{.Ports}}'",
            note: '노드가 도커 컨테이너로 떠 있는지, 포트가 매핑됐는지 본다. 6443의 호스트 포트 번호는 매번 다르다',
            output:
              'NAMES               PORTS\nlab-worker2\nlab-worker\nlab-control-plane   0.0.0.0:80->80/tcp, 0.0.0.0:443->443/tcp, 127.0.0.1:53817->6443/tcp',
          },
        ],
        check: 'Set kubectl context to "kind-lab"가 나오고, docker ps에 lab- 컨테이너 3개가 보이면 된다',
      },
      events: [
        {
          id: 'e1',
          time: '0s',
          from: 'kind',
          to: 'docker',
          kind: 'command',
          label: '이미지 받기',
          description: 'kindest/node:v1.37.0 이미지를 digest로 받는다',
          apply: { nodes: { kind: { status: 'active' }, docker: { status: 'active' } } },
        },
        {
          id: 'e2',
          time: '40s',
          from: 'docker',
          to: 'cp',
          kind: 'command',
          label: '노드 컨테이너',
          description: 'control-plane과 worker 2대를 도커 컨테이너로 띄운다',
          apply: {
            nodes: {
              cp: { status: 'running', items: [{ id: 'kubelet', label: 'kubelet' }, { id: 'containerd', label: 'containerd' }] },
              w1: { status: 'running', items: [{ id: 'kubelet', label: 'kubelet' }, { id: 'containerd', label: 'containerd' }] },
              w2: { status: 'running', items: [{ id: 'kubelet', label: 'kubelet' }, { id: 'containerd', label: 'containerd' }] },
            },
            edges: { 'host-cp': { hidden: false } },
          },
        },
        {
          id: 'e3',
          time: '55s',
          from: 'cp',
          to: 'cp',
          kind: 'control',
          label: 'kubeadm init',
          description: 'control-plane 안에서 API 서버, etcd, 스케줄러, 컨트롤러 매니저가 정적 파드로 뜬다',
          apply: {
            nodes: {
              cp: {
                status: 'active',
                items: [
                  { id: 'api', label: 'kube-apiserver', tone: 'new' },
                  { id: 'etcd', label: 'etcd', tone: 'new' },
                  { id: 'sched', label: 'kube-scheduler', tone: 'new' },
                  { id: 'cm', label: 'controller-manager', tone: 'new' },
                  { id: 'kubelet', label: 'kubelet' },
                ],
              },
            },
          },
        },
        {
          id: 'e4',
          time: '70s',
          from: 'w1',
          to: 'cp',
          kind: 'request',
          label: 'kubeadm join',
          description: 'worker 2대가 토큰으로 API 서버에 합류하고 kindnet이 파드 네트워크를 잇는다',
          apply: {
            nodes: {
              w1: { status: 'active', items: [{ id: 'kubelet', label: 'kubelet' }, { id: 'proxy', label: 'kube-proxy' }, { id: 'cni', label: 'kindnet' }] },
              w2: { status: 'active', items: [{ id: 'kubelet', label: 'kubelet' }, { id: 'proxy', label: 'kube-proxy' }, { id: 'cni', label: 'kindnet' }] },
            },
          },
        },
        {
          id: 'e5',
          time: '75s',
          from: 'kind',
          to: 'kubeconfig',
          kind: 'data',
          label: 'kind-lab',
          description: 'kubeconfig에 kind-lab 컨텍스트를 추가하고 현재 컨텍스트로 바꾼다',
          apply: {
            nodes: {
              kind: { status: 'idle' },
              docker: { status: 'idle' },
              cp: { status: 'running' },
              w1: { status: 'running' },
              w2: { status: 'running' },
              kubeconfig: { sublabel: 'kind-lab (현재)' },
              kubectl: { sublabel: 'context kind-lab' },
            },
            edges: { 'kubectl-cp': { hidden: false } },
          },
        },
      ],
    },
    {
      id: 'nodes',
      title: '노드와 라벨 확인',
      detail: [
        'kubectl은 kind-lab 컨텍스트의 주소, 즉 127.0.0.1의 매핑된 포트로 control-plane의 API 서버(6443)에 접속한다.',
        '노드 3대가 모두 Ready인지 본다. ROLES가 <none>인 두 대가 worker다. -L 옵션으로 라벨을 열로 보면 ingress-ready=true가 control-plane에만 붙어 있다.',
        'kind는 노드가 여러 대면 control-plane에 node-role.kubernetes.io/control-plane:NoSchedule taint를 그대로 둔다. 그래서 일반 파드는 worker에만 배치된다.',
      ],
      lab: {
        commands: [
          {
            cmd: 'kubectl cluster-info --context kind-lab',
            note: 'API 서버 주소를 본다. 포트 번호는 docker ps의 6443 매핑과 같다',
            output:
              'Kubernetes control plane is running at https://127.0.0.1:53817\nCoreDNS is running at https://127.0.0.1:53817/api/v1/namespaces/kube-system/services/kube-dns:dns/proxy\n\nTo further debug and diagnose cluster problems, use \'kubectl cluster-info dump\'.',
          },
          {
            cmd: 'kubectl get nodes -L ingress-ready',
            note: '노드 상태와 ingress-ready 라벨을 함께 본다',
            output:
              'NAME                STATUS   ROLES           AGE   VERSION   INGRESS-READY\nlab-control-plane   Ready    control-plane   95s   v1.37.0   true\nlab-worker          Ready    <none>          80s   v1.37.0\nlab-worker2         Ready    <none>          80s   v1.37.0',
          },
          {
            cmd: 'kubectl describe node lab-control-plane | grep Taints',
            note: 'control-plane에 붙은 taint를 본다',
            output: 'Taints:             node-role.kubernetes.io/control-plane:NoSchedule',
          },
        ],
        check: '세 노드가 Ready이고 lab-control-plane에만 INGRESS-READY true가 보이면 된다',
      },
      events: [
        {
          id: 'e1',
          time: '0s',
          from: 'kubectl',
          to: 'cp',
          kind: 'request',
          label: 'GET nodes',
          description: 'kubectl이 127.0.0.1:53817을 거쳐 API 서버에 노드 목록을 묻는다',
          apply: { nodes: { kubectl: { status: 'active' } } },
        },
        { id: 'e2', time: '0s', from: 'cp', to: 'kubectl', kind: 'response', label: 'Ready ×3', description: 'etcd에 저장된 노드 3개가 모두 Ready로 돌아온다' },
        {
          id: 'e3',
          time: '1s',
          from: 'cp',
          to: 'cp',
          kind: 'control',
          label: 'NoSchedule',
          description: 'control-plane에는 taint가 있어 일반 파드를 받지 않는다',
          apply: { nodes: { kubectl: { status: 'idle' }, cp: { sublabel: '라벨 · NoSchedule' } } },
        },
      ],
    },
    {
      id: 'spread',
      title: '파드가 worker에 나뉘어 뜬다',
      detail: [
        'Deployment를 만들어 파드 4개를 띄운다. 스케줄러는 taint가 붙은 control-plane을 빼고, 남은 worker 2대에 파드를 고르게 나눈다.',
        '-o wide로 보면 NODE 열에 lab-worker와 lab-worker2가 섞여 나온다. 노드가 1대뿐인 Docker Desktop에서는 볼 수 없던 모습이다.',
      ],
      lab: {
        commands: [
          {
            cmd: 'kubectl create deployment web --image=nginx:1.30 --replicas=4',
            note: 'nginx 파드 4개를 띄운다',
            output: 'deployment.apps/web created',
          },
          {
            cmd: 'kubectl get pods -o wide',
            note: '파드가 어느 노드에 배치됐는지 본다. 이름과 IP는 매번 다르다',
            output:
              'NAME                  READY   STATUS    RESTARTS   AGE   IP           NODE          NOMINATED NODE   READINESS GATES\nweb-6b8c9f7d54-2xkqp   1/1     Running   0          20s   10.244.1.2   lab-worker    <none>           <none>\nweb-6b8c9f7d54-7hvzn   1/1     Running   0          20s   10.244.2.2   lab-worker2   <none>           <none>\nweb-6b8c9f7d54-k9w4d   1/1     Running   0          20s   10.244.1.3   lab-worker    <none>           <none>\nweb-6b8c9f7d54-r5tmc   1/1     Running   0          20s   10.244.2.3   lab-worker2   <none>           <none>',
          },
          { cmd: 'kubectl delete deployment web', note: '확인이 끝나면 지운다', output: 'deployment.apps "web" deleted from default namespace' },
        ],
        check: 'NODE 열에 lab-worker와 lab-worker2가 둘 다 보이고 lab-control-plane은 없으면 된다',
      },
      events: [
        {
          id: 'e1',
          time: '0s',
          from: 'kubectl',
          to: 'cp',
          kind: 'request',
          label: 'create deploy',
          description: 'API 서버가 Deployment를 etcd에 저장하고, 컨트롤러가 파드 4개를 만든다',
          apply: { nodes: { kubectl: { status: 'active' } } },
        },
        { id: 'e2', time: '1s', from: 'cp', to: 'cp', kind: 'control', label: '스케줄링', description: '스케줄러가 taint가 있는 control-plane을 빼고 worker 2대에 나눈다' },
        {
          id: 'e3',
          time: '2s',
          from: 'cp',
          to: 'w1',
          kind: 'command',
          label: '파드 2개',
          description: 'lab-worker의 kubelet이 nginx 파드 2개를 띄운다',
          apply: {
            nodes: {
              w1: {
                items: [
                  { id: 'kubelet', label: 'kubelet' },
                  { id: 'p1', label: 'web-…2xkqp', tone: 'new' },
                  { id: 'p2', label: 'web-…k9w4d', tone: 'new' },
                ],
              },
            },
          },
        },
        {
          id: 'e4',
          time: '2s',
          from: 'cp',
          to: 'w2',
          kind: 'command',
          label: '파드 2개',
          description: 'lab-worker2의 kubelet이 나머지 2개를 띄운다',
          apply: {
            nodes: {
              kubectl: { status: 'idle' },
              w2: {
                items: [
                  { id: 'kubelet', label: 'kubelet' },
                  { id: 'p3', label: 'web-…7hvzn', tone: 'new' },
                  { id: 'p4', label: 'web-…r5tmc', tone: 'new' },
                ],
              },
            },
          },
        },
        {
          id: 'e5',
          time: '30s',
          from: 'kubectl',
          to: 'cp',
          kind: 'command',
          label: 'delete deploy',
          description: 'Deployment를 지우면 파드 4개도 함께 지워진다',
          apply: {
            nodes: {
              w1: { items: [{ id: 'kubelet', label: 'kubelet' }, { id: 'proxy', label: 'kube-proxy' }, { id: 'cni', label: 'kindnet' }] },
              w2: { items: [{ id: 'kubelet', label: 'kubelet' }, { id: 'proxy', label: 'kube-proxy' }, { id: 'cni', label: 'kindnet' }] },
            },
          },
        },
      ],
    },
    {
      id: 'context',
      title: '컨텍스트 kind-lab으로 정리',
      detail: [
        'kubeconfig에는 이제 docker-desktop과 kind-lab 두 컨텍스트가 있다. 별표가 붙은 것이 현재 컨텍스트다. 12장부터는 모든 명령을 kind-lab에서 실행한다.',
        'Docker Desktop의 쿠버네티스는 더 쓰지 않는다. 메모리를 아끼려면 Settings > Kubernetes에서 꺼도 된다. 꺼도 kind 클러스터에는 영향이 없다.',
        '클러스터 lab은 지우지 않고 둔다. 과정을 모두 마친 뒤 kind delete cluster --name lab으로 지운다.',
      ],
      note: '새 터미널을 열거나 다른 실습을 하다 컨텍스트가 바뀌면 kubectl config use-context kind-lab으로 돌아온다.',
      lab: {
        commands: [
          {
            cmd: 'kubectl config get-contexts',
            note: '등록된 컨텍스트와 현재 컨텍스트(*)를 본다',
            output:
              'CURRENT   NAME             CLUSTER          AUTHINFO         NAMESPACE\n          docker-desktop   docker-desktop   docker-desktop\n*         kind-lab         kind-lab         kind-lab',
          },
          { cmd: 'kubectl config use-context kind-lab', note: '현재 컨텍스트를 kind-lab으로 확정한다', output: 'Switched to context "kind-lab".' },
          { cmd: 'kind get clusters', note: 'kind가 관리하는 클러스터 목록을 본다', output: 'lab' },
          {
            cmd: 'kubectl get nodes',
            note: '12장을 시작할 때의 상태다',
            output:
              'NAME                STATUS   ROLES           AGE    VERSION\nlab-control-plane   Ready    control-plane   4m2s   v1.37.0\nlab-worker          Ready    <none>          3m47s  v1.37.0\nlab-worker2         Ready    <none>          3m47s  v1.37.0',
          },
        ],
        check: '현재 컨텍스트가 kind-lab이고 노드 3대가 Ready면 11장을 마친 것이다',
      },
      events: [
        {
          id: 'e1',
          time: '0s',
          from: 'kubectl',
          to: 'kubeconfig',
          kind: 'command',
          label: 'use-context',
          description: 'kubeconfig의 current-context를 kind-lab으로 적는다',
          apply: { nodes: { kubeconfig: { status: 'active', sublabel: 'kind-lab (현재)' } } },
        },
        {
          id: 'e2',
          time: '1s',
          from: 'kubectl',
          to: 'cp',
          kind: 'request',
          label: 'get nodes',
          description: '이제 모든 kubectl 명령은 lab 클러스터의 API 서버로 간다',
          apply: { nodes: { kubeconfig: { status: 'idle' }, kubectl: { status: 'active' } } },
        },
        {
          id: 'e3',
          time: '1s',
          from: 'cp',
          to: 'kubectl',
          kind: 'response',
          label: '노드 3대',
          description: 'lab-control-plane, lab-worker, lab-worker2가 모두 Ready다',
          apply: { nodes: { kubectl: { status: 'idle' } } },
        },
      ],
    },
  ],
  summary: {
    points: [
      'kind는 도커 컨테이너 하나를 노드 하나로 쓰고, 그 안에서 kubeadm으로 진짜 클러스터를 만든다.',
      '클러스터 lab은 control-plane 1대와 worker 2대이고, kind v0.33.0과 kindest/node:v1.37.0을 digest로 고정했다.',
      'control-plane의 ingress-ready=true 라벨과 80/443 포트 매핑은 17장의 Ingress 컨트롤러가 쓴다. 포트 매핑은 만들 때만 정할 수 있다.',
      '노드가 여러 대면 control-plane에 NoSchedule taint가 남아 일반 파드는 worker에 배치된다.',
      '12장부터는 kind-lab 컨텍스트를 쓴다. kubectl은 서버와 마이너 버전 차이가 하나 이내여야 한다.',
    ],
    commands: [
      'kind create cluster --config kind-lab.yaml',
      'kubectl get nodes -L ingress-ready',
      'kubectl config use-context kind-lab',
      'kind get clusters',
      'kind delete cluster --name lab   # 과정을 모두 마친 뒤',
    ],
  },
}

export default lesson
