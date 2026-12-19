import type { Lesson } from '../types'

const lesson: Lesson = {
  id: 'lab-05-docker-desktop-k8s',
  category: 'lab',
  order: 5,
  section: 'Part1. 개요와 Docker 호환성',
  title: 'Docker Desktop으로 k8s 켜기',
  subtitle: '설정 화면에서 쿠버네티스를 켜고, 컨텍스트와 노드, 컨트롤 플레인 파드를 확인하는 과정',
  related: ['k8s-why', 'k8s-apply-to-pod'],
  lab: {
    prerequisites: ['04장 환경 검증 완료(docker version에 Server가 나온다)', 'Docker Desktop 4.103.0, VM 메모리 4GB 이상'],
    cleanup: ['쿠버네티스를 끄려면 Settings > Kubernetes에서 Enable Kubernetes를 끄고 Apply. 11장까지는 켜 둔다'],
  },
  intro: {
    problem: '쿠버네티스를 직접 설치하려면 etcd, API 서버, 스케줄러, kubelet을 하나씩 깔고 인증서까지 맞춰야 한다. 실습을 시작하기도 전에 지친다.',
    why: [
      'Docker Desktop 4.103.0은 설정 하나로 로컬 쿠버네티스를 띄운다. 프로비저닝 방식은 Kubeadm(단일 노드, 버전은 Docker Desktop이 정함)과 kind(멀티 노드, 버전과 노드 수 선택, containerd 이미지 저장소 필요) 두 가지다.',
      '5–10장은 Kubeadm 방식으로 만든 docker-desktop 클러스터를 쓴다. 멀티 노드는 11장에서 kind CLI로 설정 파일까지 직접 정해 따로 만든다.',
    ],
    goals: [
      'Settings > Kubernetes에서 Kubeadm 방식으로 클러스터를 켠다',
      'kubeadm이 컨트롤 플레인을 static 파드로 띄우는 과정을 본다',
      'docker-desktop 컨텍스트로 전환한다',
      '노드 하나와 kube-system 파드들을 확인한다',
      'kubectl 요청이 API 서버와 etcd를 거쳐 돌아오는 길을 본다',
    ],
  },
  nodes: [
    { id: 'kubectl', label: 'kubectl', kind: 'client', x: 110, y: 100, w: 180, sublabel: 'docker-desktop' },
    { id: 'apiserver', label: 'kube-apiserver', kind: 'apiserver', x: 360, y: 100, w: 200, sublabel: ':6443', status: 'stopped' },
    { id: 'etcd', label: 'etcd', kind: 'etcd', x: 610, y: 100, w: 200, sublabel: '클러스터 상태 저장', status: 'stopped' },
    { id: 'scheduler', label: 'kube-scheduler', kind: 'scheduler', x: 860, y: 100, w: 200, status: 'stopped' },
    { id: 'controller', label: '컨트롤러 매니저', kind: 'controller', x: 360, y: 290, w: 200, sublabel: 'controller-manager', status: 'stopped' },
    { id: 'kubelet', label: 'kubelet', kind: 'kubelet', x: 610, y: 290, w: 200, sublabel: 'docker-desktop 노드', status: 'stopped' },
    { id: 'containerd', label: 'containerd', kind: 'daemon', x: 860, y: 290, w: 200, sublabel: 'CRI 런타임' },
    { id: 'desktop', label: 'Docker Desktop', kind: 'host', x: 130, y: 480, w: 220, sublabel: 'Kubernetes 설정' },
    {
      id: 'pods',
      label: 'kube-system 파드',
      kind: 'pod',
      x: 640,
      y: 490,
      w: 520,
      h: 190,
      sublabel: '아직 없음',
      items: [],
    },
  ],
  edges: [
    { id: 'kubectl-api', from: 'kubectl', to: 'apiserver' },
    { id: 'api-etcd', from: 'apiserver', to: 'etcd' },
    { id: 'api-sched', from: 'apiserver', to: 'scheduler', dashed: true },
    { id: 'api-ctrl', from: 'apiserver', to: 'controller', dashed: true },
    { id: 'api-kubelet', from: 'apiserver', to: 'kubelet', dashed: true },
    { id: 'kubelet-containerd', from: 'kubelet', to: 'containerd', label: 'CRI' },
    { id: 'desktop-kubelet', from: 'desktop', to: 'kubelet', dashed: true },
    { id: 'containerd-pods', from: 'containerd', to: 'pods' },
  ],
  steps: [
    {
      id: 'enable',
      title: '설정에서 쿠버네티스 켜기',
      detail: [
        'Docker Desktop의 Settings > Kubernetes에서 Enable Kubernetes를 고른다. 프로비저닝 방식은 Kubeadm을 고르고 Apply를 누른다. 1분쯤 걸린다.',
        'Kubeadm 방식은 VM 안에서 kubeadm으로 노드 하나짜리 클러스터를 만든다. kubelet이 먼저 뜨고, 컨트롤 플레인 구성 요소(etcd, API 서버, 스케줄러, 컨트롤러 매니저)를 static 파드로 띄운다.',
        'Show system containers (advanced)를 켜면 이 컨테이너들이 Containers 화면에도 보인다. 끝나면 대시보드 아래에 Kubernetes가 실행 중으로 표시된다.',
      ],
      note: 'kind 방식은 containerd 이미지 저장소에서만 되고 노드 수와 버전을 고를 수 있다. 이 강의는 11장에서 kind CLI로 따로 만든다.',
      lab: {
        commands: [
          {
            cmd: "docker version --format '{{.Server.Platform.Name}}'",
            note: 'Docker Desktop 버전을 확인한다. 화면의 Settings > Kubernetes에서 Enable Kubernetes, Kubeadm, Apply 순으로 누른다',
            output: 'Docker Desktop 4.103.0 (249122)',
          },
        ],
        check: 'Docker Desktop 창 아래쪽 상태 표시줄에 Kubernetes가 running으로 나오면 성공',
      },
      events: [
        { id: 'e1', time: '0s', from: 'desktop', to: 'desktop', kind: 'command', label: 'Apply', description: 'Kubeadm 방식으로 Enable Kubernetes를 적용한다' },
        {
          id: 'e2',
          time: '5s',
          from: 'desktop',
          to: 'kubelet',
          kind: 'command',
          label: 'kubeadm init',
          description: 'VM 안에서 kubeadm이 인증서를 만들고 kubelet을 띄운다',
          apply: { nodes: { kubelet: { status: 'running' } } },
        },
        {
          id: 'e3',
          time: '15s',
          from: 'kubelet',
          to: 'containerd',
          kind: 'request',
          label: 'static 파드',
          description: 'kubelet이 매니페스트 폴더의 컨트롤 플레인 파드를 containerd로 띄운다',
          apply: { nodes: { etcd: { status: 'running' }, apiserver: { status: 'running' } } },
        },
        {
          id: 'e4',
          time: '25s',
          from: 'containerd',
          to: 'pods',
          kind: 'command',
          label: '컨트롤 플레인',
          description: '스케줄러와 컨트롤러 매니저도 뜨고 CoreDNS 같은 애드온이 뒤따른다',
          apply: {
            nodes: {
              scheduler: { status: 'running' },
              controller: { status: 'running' },
              pods: {
                status: 'running',
                sublabel: '노드 docker-desktop',
                items: [
                  { id: 'etcd', label: 'etcd-docker-desktop', tone: 'new' },
                  { id: 'api', label: 'kube-apiserver-docker-desktop', tone: 'new' },
                  { id: 'sched', label: 'kube-scheduler-docker-desktop', tone: 'new' },
                  { id: 'cm', label: 'kube-controller-manager-…', tone: 'new' },
                ],
              },
            },
          },
        },
      ],
    },
    {
      id: 'context',
      title: '컨텍스트 확인과 전환',
      detail: [
        'Docker Desktop은 ~/.kube/config에 docker-desktop이라는 컨텍스트를 추가한다. 컨텍스트는 클러스터 주소, 사용자 인증서, 기본 네임스페이스를 묶은 이름이다.',
        '다른 클러스터를 쓴 적이 있다면 현재 컨텍스트가 그쪽일 수 있다. use-context로 docker-desktop을 고른다. 이 선택은 kubeconfig 파일에 저장된다.',
      ],
      lab: {
        commands: [
          {
            cmd: 'kubectl config get-contexts',
            note: '등록된 컨텍스트를 보여 준다. *가 현재 컨텍스트다',
            output: 'CURRENT   NAME             CLUSTER          AUTHINFO         NAMESPACE\n*         docker-desktop   docker-desktop   docker-desktop',
          },
          { cmd: 'kubectl config use-context docker-desktop', note: 'docker-desktop을 현재 컨텍스트로 고른다', output: 'Switched to context "docker-desktop".' },
          { cmd: 'kubectl config current-context', output: 'docker-desktop' },
        ],
        check: 'current-context가 docker-desktop이면 성공',
      },
      events: [
        { id: 'e1', time: '0ms', from: 'kubectl', to: 'kubectl', kind: 'data', label: '~/.kube/config', description: 'kubeconfig에서 컨텍스트 목록을 읽는다' },
        {
          id: 'e2',
          time: '1ms',
          from: 'kubectl',
          to: 'kubectl',
          kind: 'control',
          label: 'use-context',
          description: 'current-context를 docker-desktop으로 바꿔 저장한다',
        },
      ],
    },
    {
      id: 'nodes',
      title: '노드 확인',
      detail: [
        'kubectl get nodes는 API 서버에 노드 목록을 묻는다. API 서버는 etcd에 저장된 Node 오브젝트를 읽어 돌려준다. kubectl은 클러스터에 직접 손대지 않고 늘 API 서버를 거친다.',
        'Kubeadm 방식은 노드가 docker-desktop 하나다. 이 노드가 컨트롤 플레인이면서 일반 파드도 받는다. VERSION은 Docker Desktop이 정한 쿠버네티스 버전이라 설치 버전에 따라 다르다.',
      ],
      lab: {
        commands: [
          {
            cmd: 'kubectl get nodes',
            note: '노드 이름, 상태, 역할, 쿠버네티스 버전을 본다',
            output: 'NAME             STATUS   ROLES           AGE   VERSION\ndocker-desktop   Ready    control-plane   2m    v1.36.1',
          },
          {
            cmd: 'kubectl get nodes -o wide',
            note: '노드 IP와 OS, 컨테이너 런타임까지 본다',
            output:
              'NAME             STATUS   ROLES           AGE   VERSION   INTERNAL-IP    EXTERNAL-IP   OS-IMAGE         KERNEL-VERSION     CONTAINER-RUNTIME\ndocker-desktop   Ready    control-plane   2m    v1.36.1   192.168.65.3   <none>        Docker Desktop   6.10.14-linuxkit   containerd://2.4.3',
          },
        ],
        check: 'STATUS가 Ready면 성공. CONTAINER-RUNTIME이 containerd인 것도 확인한다',
      },
      events: [
        { id: 'e1', time: '0ms', from: 'kubectl', to: 'apiserver', kind: 'request', label: 'GET /api/v1/nodes', description: 'kubeconfig의 인증서로 API 서버에 노드 목록을 묻는다' },
        { id: 'e2', time: '2ms', from: 'apiserver', to: 'etcd', kind: 'request', label: 'range /nodes', description: 'API 서버가 etcd에서 Node 오브젝트를 읽는다' },
        { id: 'e3', time: '4ms', from: 'etcd', to: 'apiserver', kind: 'response', label: 'docker-desktop', description: '노드 하나의 상태가 돌아온다. kubelet이 주기적으로 갱신한 값이다' },
        { id: 'e4', time: '5ms', from: 'apiserver', to: 'kubectl', kind: 'response', label: 'Ready', description: 'kubectl이 표로 바꿔 보여 준다' },
      ],
    },
    {
      id: 'system-pods',
      title: 'kube-system 파드 살펴보기',
      detail: [
        '쿠버네티스 자신의 구성 요소는 kube-system 네임스페이스의 파드로 돈다. 이름 끝에 -docker-desktop이 붙은 것이 kubelet이 직접 띄운 static 파드다.',
        'coredns는 클러스터 안 DNS, kube-proxy는 Service 규칙을 노드에 까는 구성 요소다. storage-provisioner와 vpnkit-controller는 Docker Desktop이 더한 것으로, 각각 PVC용 볼륨을 만들고 LoadBalancer Service를 맥의 localhost에 연결한다. 이 두 파드는 Docker Desktop 버전에 따라 이름이 다르거나 보이지 않을 수 있다.',
      ],
      lab: {
        commands: [
          {
            cmd: 'kubectl get pods -n kube-system',
            note: '컨트롤 플레인과 애드온 파드를 본다',
            output:
              'NAME                                     READY   STATUS    RESTARTS   AGE\ncoredns-7c65d6cfc9-4xk8p                 1/1     Running   0          3m\ncoredns-7c65d6cfc9-m2qzt                 1/1     Running   0          3m\netcd-docker-desktop                      1/1     Running   0          3m\nkube-apiserver-docker-desktop            1/1     Running   0          3m\nkube-controller-manager-docker-desktop   1/1     Running   0          3m\nkube-proxy-8hd2l                         1/1     Running   0          3m\nkube-scheduler-docker-desktop            1/1     Running   0          3m\nstorage-provisioner                      1/1     Running   0          3m\nvpnkit-controller                        1/1     Running   0          3m',
          },
        ],
        check: '모든 파드의 STATUS가 Running이고 READY가 1/1이면 성공',
      },
      events: [
        { id: 'e1', time: '0ms', from: 'kubectl', to: 'apiserver', kind: 'request', label: 'GET pods', description: 'kube-system 네임스페이스의 파드 목록을 묻는다' },
        { id: 'e2', time: '2ms', from: 'apiserver', to: 'etcd', kind: 'request', label: 'range /pods', description: 'etcd에서 Pod 오브젝트를 읽는다' },
        {
          id: 'e3',
          time: '5ms',
          from: 'apiserver',
          to: 'kubectl',
          kind: 'response',
          label: '파드 9개',
          description: 'static 파드 4개와 애드온 파드 5개가 돌아온다',
          apply: {
            nodes: {
              pods: {
                items: [
                  { id: 'etcd', label: 'etcd-docker-desktop' },
                  { id: 'api', label: 'kube-apiserver-docker-desktop' },
                  { id: 'sched', label: 'kube-scheduler-docker-desktop' },
                  { id: 'cm', label: 'kube-controller-manager-…' },
                  { id: 'dns', label: 'coredns ×2', tone: 'new' },
                  { id: 'proxy', label: 'kube-proxy', tone: 'new' },
                  { id: 'sp', label: 'storage-provisioner', tone: 'new' },
                  { id: 'vpn', label: 'vpnkit-controller', tone: 'new' },
                ],
              },
            },
          },
        },
      ],
    },
    {
      id: 'cluster-info',
      title: 'cluster-info로 API 주소 확인',
      detail: [
        'cluster-info는 API 서버 주소와 클러스터 안 주요 서비스 주소를 보여 준다. Docker Desktop은 kubernetes.docker.internal이라는 이름을 호스트의 6443 포트로 연결해 둔다.',
        '스케줄러와 컨트롤러 매니저는 API 서버를 watch하며 일한다. 다음 장부터 오브젝트를 만들면 이 둘이 움직이는 것을 보게 된다.',
      ],
      lab: {
        commands: [
          {
            cmd: 'kubectl cluster-info',
            output:
              'Kubernetes control plane is running at https://kubernetes.docker.internal:6443\nCoreDNS is running at https://kubernetes.docker.internal:6443/api/v1/namespaces/kube-system/services/kube-dns:dns/proxy\n\nTo further debug and diagnose cluster problems, use \'kubectl cluster-info dump\'.',
          },
          { cmd: 'kubectl get --raw /readyz', note: 'API 서버의 준비 상태를 직접 묻는다', output: 'ok' },
        ],
        check: 'control plane is running이 나오고 /readyz가 ok면 성공',
      },
      events: [
        { id: 'e1', time: '0ms', from: 'kubectl', to: 'apiserver', kind: 'request', label: 'GET /readyz', description: 'API 서버에 준비 상태를 묻는다' },
        { id: 'e2', time: '1ms', from: 'apiserver', to: 'etcd', kind: 'request', label: '헬스 체크', description: 'API 서버가 etcd 연결이 살아 있는지 확인한다' },
        { id: 'e3', time: '3ms', from: 'apiserver', to: 'kubectl', kind: 'response', label: 'ok', description: '모든 검사를 통과해 ok를 돌려준다' },
        { id: 'e4', time: '3ms', from: 'scheduler', to: 'apiserver', kind: 'control', label: 'watch', description: '스케줄러와 컨트롤러 매니저는 API 서버를 watch하며 일을 기다린다' },
      ],
    },
  ],
  summary: {
    points: [
      'Settings > Kubernetes에서 Enable Kubernetes, Kubeadm, Apply로 단일 노드 클러스터를 켠다.',
      'Kubeadm 방식은 kubelet이 컨트롤 플레인을 static 파드로 띄운다. 이름 끝이 -docker-desktop인 파드다.',
      '컨텍스트 이름과 노드 이름은 모두 docker-desktop이다.',
      'kubectl은 늘 API 서버에 묻고, API 서버는 etcd에 저장된 상태를 돌려준다.',
      '쿠버네티스 버전은 Docker Desktop이 정한다. 버전과 노드 수를 고르려면 kind를 쓴다.',
    ],
    commands: ['kubectl config get-contexts', 'kubectl config use-context docker-desktop', 'kubectl get nodes -o wide', 'kubectl get pods -n kube-system', 'kubectl cluster-info'],
  },
}

export default lesson
