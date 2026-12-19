import type { Lesson } from '../types'

const lesson: Lesson = {
  id: 'lab-04-env-check',
  category: 'lab',
  order: 4,
  section: 'Part1. 개요와 Docker 호환성',
  title: '환경 검증과 Docker·k8s 관계',
  subtitle: 'docker와 kubectl이 제대로 깔렸는지 확인하고, 둘이 containerd를 어떻게 함께 쓰는지 보는 과정',
  related: ['docker-why', 'docker-image-container', 'k8s-why', 'k8s-apply-to-pod'],
  lab: {
    prerequisites: ['macOS에 Docker Desktop 4.103.0 설치(다른 4.x도 된다)', '터미널 하나'],
    cleanup: ['docker image rm busybox:1.38'],
  },
  intro: {
    problem: '실습 도중 명령이 안 되면 도구가 없는지, 버전이 안 맞는지, 클러스터가 꺼졌는지 가리기 어렵다. 시작 전에 도구부터 하나씩 확인해 둔다.',
    why: [
      '이 장은 Docker Desktop 4.103.0(2026-12-15)과 Docker Engine 29.10.2, kubectl 1.36 기준으로 쓴다. 숫자는 설치한 버전에 따라 다르게 보여도 된다.',
      '쿠버네티스는 컨테이너를 직접 띄우지 않는다. kubelet이 CRI라는 표준 인터페이스로 containerd 같은 런타임에 맡긴다. Docker도 안에서 containerd를 쓰므로, Docker로 만든 이미지는 쿠버네티스에서도 그대로 돈다.',
    ],
    goals: [
      'docker version으로 클라이언트와 엔진이 모두 응답하는지 본다',
      'docker info로 containerd 이미지 저장소를 쓰는지 본다',
      'docker run이 dockerd → containerd → runc로 내려가는 길을 본다',
      'kubectl이 어디 깔렸고 어느 버전인지 확인한다',
      'kubelet도 같은 containerd를 CRI로 부른다는 점을 본다',
    ],
  },
  nodes: [
    { id: 'cli', label: 'docker CLI', kind: 'client', x: 120, y: 130, w: 180, sublabel: 'docker 29.10.2' },
    { id: 'dockerd', label: 'dockerd', kind: 'daemon', x: 380, y: 130, w: 200, sublabel: 'Docker Engine' },
    { id: 'containerd', label: 'containerd', kind: 'daemon', x: 640, y: 130, w: 220, sublabel: '이미지 · 컨테이너' },
    { id: 'container', label: '컨테이너', kind: 'container', x: 880, y: 280, w: 180, h: 100, sublabel: 'runc가 만든 프로세스' },
    { id: 'kubectl', label: 'kubectl', kind: 'client', x: 120, y: 430, w: 180, sublabel: '/usr/local/bin' },
    { id: 'apiserver', label: 'kube-apiserver', kind: 'apiserver', x: 380, y: 430, w: 200, sublabel: '05장에서 켠다', status: 'stopped' },
    { id: 'kubelet', label: 'kubelet', kind: 'kubelet', x: 640, y: 430, w: 220, sublabel: 'CRI로 런타임 호출', status: 'stopped' },
  ],
  edges: [
    { id: 'cli-dockerd', from: 'cli', to: 'dockerd', label: 'REST API' },
    { id: 'dockerd-containerd', from: 'dockerd', to: 'containerd', label: 'gRPC' },
    { id: 'containerd-container', from: 'containerd', to: 'container' },
    { id: 'kubectl-api', from: 'kubectl', to: 'apiserver', dashed: true },
    { id: 'api-kubelet', from: 'apiserver', to: 'kubelet', dashed: true },
    { id: 'kubelet-containerd', from: 'kubelet', to: 'containerd', label: 'CRI', dashed: true },
  ],
  steps: [
    {
      id: 'version',
      title: 'docker version으로 양쪽 확인',
      detail: [
        'docker 명령은 클라이언트다. 실제 일은 Docker Desktop의 리눅스 VM 안에서 도는 엔진(dockerd)이 한다.',
        'docker version은 둘 다에 묻는다. Client와 Server가 모두 나오면 CLI가 엔진에 닿은 것이다. Server 부분에 containerd와 runc 버전도 함께 나온다.',
      ],
      lab: {
        commands: [
          {
            cmd: 'docker version',
            note: '클라이언트와 엔진 버전을 함께 본다',
            output:
              'Client:\n Version:           29.10.2\n API version:       1.57\n Go version:        go1.27.5\n OS/Arch:           darwin/arm64\n Context:           desktop-linux\n\nServer: Docker Desktop 4.103.0 (249122)\n Engine:\n  Version:          29.10.2\n  API version:      1.57 (minimum version 1.40)\n  OS/Arch:          linux/arm64\n containerd:\n  Version:          v2.4.3\n runc:\n  Version:          1.5.3\n docker-init:\n  Version:          0.19.0',
          },
        ],
        check: 'Client와 Server가 모두 나오면 성공. "Cannot connect to the Docker daemon"이 나오면 Docker Desktop을 먼저 실행한다.',
      },
      events: [
        { id: 'e1', time: '0ms', from: 'cli', to: 'dockerd', kind: 'request', label: 'GET /version', description: 'CLI가 엔진의 REST API에 버전을 묻는다' },
        {
          id: 'e2',
          time: '5ms',
          from: 'dockerd',
          to: 'cli',
          kind: 'response',
          label: 'Engine 29.10.2',
          description: '엔진이 자기 버전과 containerd, runc 버전을 돌려준다',
          apply: { nodes: { dockerd: { status: 'running' } } },
        },
      ],
    },
    {
      id: 'info',
      title: 'docker info로 이미지 저장소 확인',
      detail: [
        'Docker Desktop은 새로 설치하면 containerd 이미지 저장소를 쓴다. 이미지를 dockerd가 따로 두지 않고 containerd에 맡긴다는 뜻이다.',
        'docker info의 driver-type이 io.containerd.snapshotter.v1이면 containerd 이미지 저장소다. Settings > General의 "Use containerd for pulling and storing images"로 바꿀 수 있다.',
      ],
      lab: {
        commands: [
          {
            cmd: "docker info --format '{{.Driver}} {{.DriverStatus}}'",
            note: '스토리지 드라이버와 이미지 저장소 종류를 본다',
            output: 'overlayfs [[driver-type io.containerd.snapshotter.v1]]',
          },
          {
            cmd: "docker info --format '{{.OperatingSystem}} {{.NCPU}} CPU {{.MemTotal}} bytes'",
            note: 'Docker Desktop VM에 준 CPU와 메모리를 본다',
            output: 'Docker Desktop 8 CPU 8217481216 bytes',
          },
        ],
        check: 'driver-type이 io.containerd.snapshotter.v1이면 containerd 이미지 저장소다. 메모리는 4GB 이상을 권한다.',
      },
      events: [
        { id: 'e1', time: '0ms', from: 'cli', to: 'dockerd', kind: 'request', label: 'GET /info', description: 'CLI가 엔진의 시스템 정보를 묻는다' },
        { id: 'e2', time: '2ms', from: 'dockerd', to: 'containerd', kind: 'request', label: 'snapshotter?', description: '엔진이 containerd의 스냅숏 드라이버 정보를 가져온다' },
        {
          id: 'e3',
          time: '6ms',
          from: 'dockerd',
          to: 'cli',
          kind: 'response',
          label: 'containerd 저장소',
          description: '이미지를 containerd가 저장한다는 정보가 돌아온다',
          apply: { nodes: { containerd: { status: 'running' } } },
        },
      ],
    },
    {
      id: 'run',
      title: 'docker run이 내려가는 길',
      detail: [
        'docker run을 하면 dockerd가 containerd에 컨테이너를 만들어 달라고 한다. containerd는 이미지를 풀고 runc를 불러 리눅스 네임스페이스와 cgroup으로 격리된 프로세스를 띄운다.',
        '여기서 실제로 컨테이너를 만드는 것은 containerd와 runc다. dockerd는 빌드, 네트워크, 볼륨 같은 Docker 기능을 얹은 층이다.',
      ],
      lab: {
        commands: [
          {
            cmd: 'docker run --rm busybox:1.38 echo hello from busybox',
            note: '이미지를 받아 컨테이너를 띄우고, 명령이 끝나면 지운다',
            output:
              "Unable to find image 'busybox:1.38' locally\n1.38: Pulling from library/busybox\nDigest: sha256:...\nStatus: Downloaded newer image for busybox:1.38\nhello from busybox",
          },
        ],
        check: 'hello from busybox가 찍히면 성공',
      },
      events: [
        { id: 'e1', time: '0ms', from: 'cli', to: 'dockerd', kind: 'command', label: 'docker run', description: 'CLI가 컨테이너 생성과 시작을 요청한다' },
        { id: 'e2', time: '10ms', from: 'dockerd', to: 'containerd', kind: 'request', label: 'pull · create', description: 'dockerd가 containerd에 이미지 pull과 컨테이너 생성을 맡긴다' },
        {
          id: 'e3',
          time: '1.2s',
          from: 'containerd',
          to: 'container',
          kind: 'command',
          label: 'runc create',
          description: 'containerd가 runc로 격리된 프로세스를 띄운다',
          apply: { nodes: { container: { status: 'running' } } },
        },
        {
          id: 'e4',
          time: '1.3s',
          from: 'container',
          to: 'cli',
          kind: 'response',
          label: 'hello',
          description: 'echo가 출력을 남기고 끝나면 --rm으로 컨테이너가 지워진다',
          apply: { nodes: { container: { status: 'removed' } } },
        },
      ],
    },
    {
      id: 'kubectl',
      title: 'kubectl 위치와 버전',
      detail: [
        'kubectl은 쿠버네티스 API 서버와 이야기하는 클라이언트다. 맥에서는 Docker Desktop이 쿠버네티스를 켤 때 /usr/local/bin/kubectl을 깔고, 클러스터를 멈추면 지운다. Homebrew로 따로 깔았다면 /opt/homebrew/bin/kubectl도 있다.',
        '둘 다 있으면 PATH에서 먼저 나오는 것이 쓰인다. kubectl은 API 서버와 마이너 버전이 ±1 안이어야 한다. 서버가 1.36이면 kubectl은 1.35–1.37이어야 한다.',
        '아직 클러스터가 없으므로 --client로 클라이언트 버전만 본다. 컨텍스트 목록도 비어 있는 것이 정상이다.',
      ],
      lab: {
        commands: [
          { cmd: 'which -a kubectl', note: 'PATH에 있는 kubectl을 모두 보여 준다', output: '/usr/local/bin/kubectl\n/opt/homebrew/bin/kubectl' },
          { cmd: 'kubectl version --client', note: '서버에 묻지 않고 클라이언트 버전만 본다', output: 'Client Version: v1.36.1\nKustomize Version: v5.7.1' },
          { cmd: 'kubectl config get-contexts', note: '아직 클러스터를 켜지 않았다면 머리글만 나온다', output: 'CURRENT   NAME   CLUSTER   AUTHINFO   NAMESPACE' },
        ],
        check: 'Client Version이 나오면 된다. which가 아무것도 찍지 않으면 05장에서 쿠버네티스를 켜거나 brew install kubectl로 깐다.',
      },
      events: [
        { id: 'e1', time: '0ms', from: 'kubectl', to: 'kubectl', kind: 'control', label: '--client', description: 'kubectl이 자기 버전만 찍고 서버에는 묻지 않는다' },
        { id: 'e2', time: '1ms', from: 'kubectl', to: 'kubectl', kind: 'data', label: '~/.kube/config', description: 'kubeconfig를 읽어 보니 등록된 컨텍스트가 없다' },
        { id: 'e3', time: '2ms', from: 'kubectl', to: 'apiserver', kind: 'error', label: '서버 없음', description: 'API 서버는 아직 꺼져 있다. 05장에서 켠다' },
      ],
    },
    {
      id: 'cri',
      title: 'kubelet도 같은 containerd를 쓴다',
      detail: [
        '쿠버네티스 노드의 kubelet은 파드를 띄울 때 CRI(Container Runtime Interface)로 런타임을 부른다. containerd는 CRI를 직접 구현한다.',
        '예전에는 kubelet이 dockershim을 거쳐 Docker를 불렀다. dockershim은 쿠버네티스 1.24에서 제거됐다. 그래도 Docker가 만드는 이미지는 OCI 표준 이미지이므로 containerd에서 그대로 돈다.',
        'Docker Desktop의 쿠버네티스도 이 구조다. docker build로 만든 이미지를 클러스터가 같은 이미지 저장소에서 바로 쓸 수 있다.',
      ],
      note: 'Docker를 빼도 쿠버네티스는 돈다. 빠진 것은 Docker 엔진이지 Docker 이미지가 아니다.',
      lab: {
        commands: [
          {
            cmd: "docker image inspect busybox:1.38 --format '{{.Os}}/{{.Architecture}}'",
            note: '받은 이미지가 어떤 플랫폼용 OCI 이미지인지 본다',
            output: 'linux/arm64',
          },
        ],
        check: 'linux/arm64(애플 실리콘) 또는 linux/amd64가 나오면 된다. 이 이미지를 쿠버네티스도 그대로 쓴다.',
      },
      events: [
        { id: 'e1', time: '0ms', from: 'apiserver', to: 'kubelet', kind: 'data', label: '파드 배정', description: '클러스터가 켜지면 API 서버가 노드의 kubelet에 파드를 알려 준다' },
        { id: 'e2', time: '5ms', from: 'kubelet', to: 'containerd', kind: 'request', label: 'RunPodSandbox', description: 'kubelet이 CRI로 containerd에 파드 샌드박스와 컨테이너를 요청한다' },
        { id: 'e3', time: '1s', from: 'containerd', to: 'container', kind: 'command', label: 'runc create', description: 'docker run 때와 같은 containerd와 runc가 컨테이너를 만든다' },
      ],
    },
  ],
  summary: {
    points: [
      'docker는 클라이언트이고, 실제 일은 Docker Desktop VM 안의 dockerd와 containerd가 한다.',
      'Docker Desktop은 containerd 이미지 저장소를 쓴다(driver-type io.containerd.snapshotter.v1).',
      'docker run은 dockerd → containerd → runc 순으로 내려가 컨테이너를 만든다.',
      'kubectl은 API 서버와 마이너 버전 ±1 안이어야 한다. which -a로 어느 kubectl이 쓰이는지 확인한다.',
      'kubelet은 CRI로 containerd를 부른다. dockershim은 1.24에서 빠졌지만 Docker 이미지는 OCI 이미지라 그대로 돈다.',
    ],
    commands: ['docker version', "docker info --format '{{.DriverStatus}}'", 'which -a kubectl', 'kubectl version --client', 'kubectl config get-contexts'],
  },
}

export default lesson
