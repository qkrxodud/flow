import type { Lesson } from '../types'

const lesson: Lesson = {
  id: 'lab-01-intro',
  category: 'lab',
  order: 1,
  section: '강의 소개',
  title: '소개',
  subtitle: '29장의 실습 여정과 내 맥에 갖출 환경을 한눈에 보고, 실습 폴더를 만드는 첫 장',
  related: ['k8s-why', 'docker-why', 'cicd-why'],
  lab: {
    prerequisites: ['Apple silicon 또는 Intel 맥 (macOS)', '터미널 앱', '인터넷 연결 (이미지와 도구를 받는다)'],
  },
  intro: {
    problem: '쿠버네티스를 개념으로만 읽으면 명령 하나가 클러스터 안에서 무엇을 일으키는지 손에 잡히지 않는다. 그렇다고 클라우드 클러스터를 빌리면 비용과 준비가 부담이다.',
    why: [
      '이 과정은 내 맥 한 대에서 끝까지 따라 한다. 5–10장은 Docker Desktop에 들어 있는 단일 노드 쿠버네티스로, 11장부터는 kind로 만든 노드 3대짜리 클러스터 lab으로 실습한다.',
      '각 단계는 실습 카드와 애니메이션이 짝을 이룬다. 카드의 명령을 내 터미널에서 실행하고, 다이어그램으로 그 명령이 API 서버, etcd, 스케줄러, kubelet을 거쳐 일으키는 일을 본다.',
      '기준 버전은 Docker Desktop 4.103.0(2026-12-15), kind v0.33.0, Kubernetes 1.37.0이다. Helm, Argo CD, Istio 같은 도구의 버전은 그 장의 소개에 적는다.',
    ],
    goals: [
      '01장부터 29장까지의 실습 여정을 순서대로 본다',
      '내 맥의 CPU와 메모리가 실습에 충분한지 확인한다',
      '필요한 도구와 설치 시점을 정리한다',
      '모든 실습 파일을 둘 ~/k8s-lab 폴더를 만든다',
    ],
  },
  nodes: [
    { id: 'mac', label: '내 맥', kind: 'host', x: 120, y: 100, w: 200, sublabel: '01 소개' },
    { id: 'folder', label: '~/k8s-lab', kind: 'file', x: 370, y: 100, w: 200, sublabel: '02 소스 코드' },
    { id: 'kubectl', label: 'kubectl', kind: 'client', x: 630, y: 100, w: 220, sublabel: '03 자주 쓰는 명령' },
    { id: 'dd', label: 'Docker Desktop', kind: 'daemon', x: 870, y: 100, w: 200, sublabel: '04–06 단일 노드' },
    { id: 'core', label: '핵심 오브젝트', kind: 'workload', x: 870, y: 300, w: 200, sublabel: '07–10 Pod·Service' },
    { id: 'kind', label: 'kind 클러스터', kind: 'node', x: 630, y: 300, w: 220, sublabel: '11 노드 3대 lab' },
    { id: 'part2', label: '서비스 관리', kind: 'config', x: 370, y: 300, w: 200, sublabel: '12–16 설정·저장소' },
    { id: 'part3', label: '배포 자동화', kind: 'pipeline', x: 120, y: 300, w: 200, sublabel: '17–22 Helm·Argo CD' },
    { id: 'part4', label: 'Istio', kind: 'proxy', x: 120, y: 500, w: 200, sublabel: '23–29 서비스 메시' },
  ],
  edges: [
    { id: 'mac-folder', from: 'mac', to: 'folder' },
    { id: 'folder-kubectl', from: 'folder', to: 'kubectl' },
    { id: 'kubectl-dd', from: 'kubectl', to: 'dd' },
    { id: 'dd-core', from: 'dd', to: 'core' },
    { id: 'core-kind', from: 'core', to: 'kind' },
    { id: 'kind-part2', from: 'kind', to: 'part2' },
    { id: 'part2-part3', from: 'part2', to: 'part3' },
    { id: 'part3-part4', from: 'part3', to: 'part4' },
  ],
  steps: [
    {
      id: 'journey',
      title: '29장의 여정',
      detail: [
        '강의 소개(01–03)에서 실습 폴더와 kubectl 사용법을 익힌다. Part1(04–11)에서 Docker와 쿠버네티스의 관계를 보고 Pod, Deployment, Service를 직접 만든 뒤, kind로 멀티노드 클러스터를 꾸린다.',
        'Part2(12–16)는 Namespace, ConfigMap과 Secret, 볼륨, Probe, 리소스 제한처럼 서비스를 운영하는 데 필요한 패턴이다. Part3(17–22)는 Ingress, Helm, 모니터링, Argo CD로 배포를 자동화한다. Part4(23–29)는 Istio로 트래픽을 다룬다.',
        '뒤 장은 앞 장의 결과를 쓴다. 특히 11장에서 만든 클러스터 lab은 마지막 장까지 그대로 쓴다.',
      ],
      lab: {
        commands: [
          {
            cmd: 'mkdir -p ~/k8s-lab && cd ~/k8s-lab && pwd',
            note: '모든 실습 파일을 둘 폴더를 만들고 들어간다. 사용자 이름은 사람마다 다르다',
            output: '/Users/me/k8s-lab',
          },
        ],
        check: 'pwd가 홈 폴더 아래 k8s-lab을 가리키면 된다',
      },
      events: [
        { id: 'e1', time: '01', from: 'mac', to: 'folder', kind: 'data', label: '실습 폴더', description: '내 맥에 ~/k8s-lab을 만들고 장마다 하위 폴더를 둔다', apply: { nodes: { mac: { status: 'active' } } } },
        { id: 'e2', time: '03', from: 'folder', to: 'kubectl', kind: 'command', label: 'kubectl', description: '자주 쓰는 kubectl 명령을 익힌다', apply: { nodes: { mac: { status: 'idle' }, folder: { status: 'active' } } } },
        { id: 'e3', time: '05', from: 'kubectl', to: 'dd', kind: 'request', label: 'docker-desktop', description: 'Docker Desktop의 단일 노드 쿠버네티스에 명령을 보낸다', apply: { nodes: { folder: { status: 'idle' }, dd: { status: 'active' } } } },
        { id: 'e4', time: '08', from: 'dd', to: 'core', kind: 'command', label: 'Pod·Service', description: 'Pod, Deployment, Service를 직접 만들고 지운다', apply: { nodes: { dd: { status: 'idle' }, core: { status: 'active' } } } },
        { id: 'e5', time: '11', from: 'core', to: 'kind', kind: 'command', label: 'kind-lab', description: 'kind로 노드 3대 클러스터 lab을 만들고 컨텍스트를 옮긴다', apply: { nodes: { core: { status: 'idle' }, kind: { status: 'active' } } } },
        { id: 'e6', time: '12–29', from: 'kind', to: 'part2', kind: 'command', label: 'Part2–4', description: 'lab 클러스터 위에서 운영 패턴, 배포 자동화, Istio까지 이어 간다', apply: { nodes: { kind: { status: 'idle' }, part2: { status: 'active' } } } },
      ],
    },
    {
      id: 'mac',
      title: '내 맥 사양 확인',
      detail: [
        '11장부터는 노드 컨테이너 3대가 함께 돈다. Part3의 모니터링과 Part4의 Istio까지 올리면 메모리를 꽤 쓴다.',
        'CPU 4코어, 메모리 16GB 이상인 맥이면 무리 없다. 8GB 맥이면 장마다 앞 장의 리소스를 지우며 진행한다.',
      ],
      lab: {
        commands: [
          { cmd: 'uname -m', note: 'CPU 아키텍처를 본다. Apple silicon은 arm64, Intel은 x86_64다', output: 'arm64' },
          { cmd: 'sw_vers -productVersion', note: 'macOS 버전을 본다', output: '26.4.1' },
          {
            cmd: 'sysctl -n hw.ncpu hw.memsize',
            note: 'CPU 코어 수와 메모리 바이트 수를 본다. 34359738368바이트는 32GB다',
            output: '10\n34359738368',
          },
        ],
        check: '코어가 4개 이상이고 메모리가 16GB(17179869184) 이상이면 넉넉하다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'mac', to: 'mac', kind: 'command', label: 'uname -m', description: 'arm64인지 x86_64인지 본다. 이 과정의 이미지는 둘 다 지원한다', apply: { nodes: { part2: { status: 'idle' }, mac: { status: 'active' } } } },
        { id: 'e2', time: '1s', from: 'mac', to: 'mac', kind: 'command', label: 'hw.memsize', description: '메모리가 실습을 감당할 만한지 본다', apply: { nodes: { mac: { status: 'idle' } } } },
      ],
    },
    {
      id: 'tools',
      title: '도구와 설치 시점',
      detail: [
        '처음에 필요한 것은 Homebrew와 Docker Desktop이다. Docker Desktop은 맥에서 kubectl도 /usr/local/bin/kubectl에 넣어 준다.',
        'kind와 최신 kubectl은 11장에서, Helm은 18장에서, Argo CD CLI와 istioctl은 그 장에서 설치한다. 필요한 순간에 설치해야 무엇을 위한 도구인지 분명하다.',
      ],
      lab: {
        commands: [
          { cmd: 'brew --version', note: 'Homebrew가 있는지 본다. 없으면 brew.sh의 설치 명령을 먼저 실행한다', output: 'Homebrew 7.0.21' },
          { cmd: 'brew install --cask docker-desktop', note: 'Docker Desktop이 없을 때만 설치한다. docker.com에서 받아 설치해도 된다' },
          { cmd: 'docker --version', note: 'Docker Desktop을 한 번 실행한 뒤 CLI가 잡히는지 본다. 버전과 빌드 해시는 설치에 따라 다르다', output: 'Docker version 29.10.2, build 8f3c1d7' },
        ],
        check: 'brew와 docker 명령이 모두 버전을 출력하면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'mac', to: 'dd', kind: 'command', label: 'Docker Desktop', description: 'Docker Desktop을 설치하면 docker CLI와 kubectl이 함께 들어온다', apply: { nodes: { dd: { status: 'active' } } } },
        { id: 'e2', time: '11장', from: 'mac', to: 'kind', kind: 'command', label: 'kind', description: 'kind와 최신 kubectl은 11장에서 설치한다', apply: { nodes: { dd: { status: 'idle' }, kind: { status: 'active' } } } },
        { id: 'e3', time: '18장~', from: 'mac', to: 'part3', kind: 'command', label: 'helm·argocd', description: 'Helm, Argo CD CLI, istioctl은 각 장에서 설치한다', apply: { nodes: { kind: { status: 'idle' } } } },
      ],
    },
    {
      id: 'resources',
      title: 'Docker Desktop 자원 나누기',
      detail: [
        'Docker Desktop은 맥 안의 가상 머신에서 도커 엔진을 돌린다. 쿠버네티스 노드도 이 가상 머신 안에서 돈다. 그래서 가상 머신에 준 CPU와 메모리가 곧 클러스터의 크기다.',
        'Settings > Resources > Advanced에서 CPU limit과 Memory limit을 정한다. 메모리 8GB 이상, Istio까지 갈 때는 12GB 이상을 권한다. 바꾼 뒤 Apply로 적용한다.',
      ],
      lab: {
        commands: [
          {
            cmd: "docker info --format '{{.NCPU}} CPUs {{.MemTotal}}'",
            note: '도커 엔진 가상 머신이 받은 CPU 수와 메모리 바이트 수를 본다',
            output: '10 CPUs 16749006848',
          },
        ],
        check: '메모리가 8000000000(약 8GB) 이상이면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'mac', to: 'dd', kind: 'control', label: 'CPU·메모리', description: 'Settings > Resources에서 가상 머신의 CPU와 메모리를 정한다', apply: { nodes: { dd: { status: 'active', sublabel: 'VM 10 CPU · 16GB' } } } },
        { id: 'e2', time: '1s', from: 'dd', to: 'kind', kind: 'data', label: '노드 3대', description: '11장의 노드 컨테이너 3대도 이 자원 안에서 나눠 쓴다', apply: { nodes: { dd: { status: 'idle' } } } },
      ],
    },
    {
      id: 'contexts',
      title: '두 클러스터와 컨텍스트',
      detail: [
        'kubectl은 ~/.kube/config의 컨텍스트로 어느 클러스터에 명령을 보낼지 정한다. 지금은 클러스터가 없으므로 목록이 비어 있다.',
        '5장에서 docker-desktop 컨텍스트가 생기고 10장까지 쓴다. 11장에서 kind-lab이 생기고 그 뒤로는 kind-lab만 쓴다. 명령이 엉뚱한 클러스터로 가면 먼저 현재 컨텍스트를 본다.',
      ],
      note: '실습 카드는 파일, 명령, 예상 출력, 확인 순서다. 파일은 장 폴더 ~/k8s-lab/NN-이름 안에 만든다.',
      lab: {
        commands: [
          {
            cmd: 'kubectl config get-contexts',
            note: '등록된 컨텍스트를 본다. 아직 클러스터가 없으면 제목 줄만 나온다',
            output: 'CURRENT   NAME   CLUSTER   AUTHINFO   NAMESPACE',
          },
        ],
        check: '명령이 오류 없이 제목 줄을 출력하면 kubectl이 준비된 것이다',
      },
      events: [
        { id: 'e1', time: '05–10', from: 'kubectl', to: 'dd', kind: 'request', label: 'docker-desktop', description: '5–10장의 명령은 Docker Desktop 클러스터로 간다', apply: { nodes: { kubectl: { status: 'active' }, dd: { status: 'active' } } } },
        { id: 'e2', time: '11–29', from: 'kubectl', to: 'kind', kind: 'request', label: 'kind-lab', description: '11장부터의 명령은 kind 클러스터 lab으로 간다', apply: { nodes: { dd: { status: 'idle' }, kind: { status: 'active' } } } },
        { id: 'e3', time: '11–29', from: 'kind', to: 'part4', kind: 'data', label: '끝까지', description: 'lab 클러스터 위에서 Part4 Istio까지 이어 간다', apply: { nodes: { kubectl: { status: 'idle' }, kind: { status: 'idle' }, part4: { status: 'active' } } } },
      ],
    },
  ],
  summary: {
    points: [
      '실습은 내 맥 한 대에서 한다. 5–10장은 Docker Desktop의 단일 노드, 11장부터는 kind 클러스터 lab이다.',
      '기준 버전은 Docker Desktop 4.103.0, kind v0.33.0, Kubernetes 1.37.0이다.',
      'Docker Desktop 가상 머신에 준 CPU와 메모리가 클러스터의 크기다. 메모리 8GB 이상을 권한다.',
      '모든 실습 파일은 ~/k8s-lab/NN-이름 폴더에 둔다.',
      'kubectl의 현재 컨텍스트가 명령이 갈 클러스터를 정한다.',
    ],
    commands: ['mkdir -p ~/k8s-lab', 'sysctl -n hw.ncpu hw.memsize', "docker info --format '{{.NCPU}} CPUs {{.MemTotal}}'", 'kubectl config get-contexts'],
  },
}

export default lesson
