import type { Lesson } from '../types'

const lesson: Lesson = {
  id: 'docker-lab-01-setup',
  category: 'docker-lab',
  order: 1,
  section: 'Part1. 시작',
  title: '설치와 환경 확인',
  subtitle: 'Docker Desktop을 설치하고 docker version, docker info, docker context로 CLI와 엔진이 어떻게 이어져 있는지 확인하는 첫 장',
  related: ['docker-why', 'docker-image-container'],
  lab: {
    prerequisites: ['Apple silicon 맥 (macOS)', 'Homebrew 또는 docker.com에서 받은 Docker Desktop 설치 파일', '인터넷 연결'],
    cleanup: ['docker rmi hello-world'],
  },
  intro: {
    problem: 'docker 명령을 쳤는데 Cannot connect to the Docker daemon이 나오거나, 다른 사람과 같은 명령인데 결과가 다르다. CLI와 엔진이 어디서 돌고 어떻게 이어져 있는지 모르면 원인을 찾을 곳이 없다.',
    why: [
      'docker 명령은 CLI일 뿐이다. 실제 일은 Docker Desktop이 맥 안에 띄운 리눅스 가상 머신 속 도커 엔진(dockerd)이 한다. CLI는 컨텍스트가 가리키는 소켓으로 엔진 API를 부른다.',
      '엔진은 containerd에 컨테이너를 맡기고, containerd는 runc로 리눅스 프로세스를 띄운다. 이 장은 그 연결을 하나씩 확인한다.',
      '기준 버전은 Docker Desktop 4.103.0(2026-12-15)이다. 들어 있는 엔진은 Docker Engine 29.10.2(API 1.57), containerd v2.4.3, runc 1.5.3이다. 4.100부터 새로 설치하면 containerd 이미지 저장소를 쓴다.',
    ],
    goals: [
      'Docker Desktop을 설치하고 CLI와 엔진 버전을 확인한다',
      'docker info로 스토리지 드라이버, cgroup, 자원을 본다',
      'docker context로 CLI가 어느 엔진에 붙는지 본다',
      'hello-world로 이미지 받기부터 컨테이너 실행까지 한 번 돌려 본다',
    ],
  },
  nodes: [
    { id: 'context', label: 'docker context', kind: 'file', x: 130, y: 90, w: 220, sublabel: 'desktop-linux *' },
    { id: 'cli', label: 'docker CLI', kind: 'client', x: 130, y: 300, w: 220, sublabel: 'v29.10.2' },
    { id: 'vm', label: 'Docker VM', kind: 'host', x: 440, y: 90, w: 220, sublabel: 'linux/arm64' },
    { id: 'dockerd', label: 'dockerd', kind: 'daemon', x: 440, y: 300, w: 220, sublabel: 'Engine 29.10.2' },
    { id: 'containerd', label: 'containerd', kind: 'daemon', x: 440, y: 500, w: 220, sublabel: 'v2.4.3 · runc 1.5.3' },
    { id: 'hub', label: 'Docker Hub', kind: 'registry', x: 770, y: 90, w: 220, sublabel: 'docker.io' },
    { id: 'image', label: 'hello-world', kind: 'image', x: 770, y: 300, w: 220, sublabel: '이미지', status: 'removed' },
    { id: 'container', label: '컨테이너', kind: 'container', x: 770, y: 500, w: 220, sublabel: 'hello-world', status: 'removed' },
  ],
  edges: [
    { id: 'context-cli', from: 'context', to: 'cli', dashed: true },
    { id: 'cli-dockerd', from: 'cli', to: 'dockerd', label: 'API' },
    { id: 'vm-dockerd', from: 'vm', to: 'dockerd', dashed: true },
    { id: 'dockerd-containerd', from: 'dockerd', to: 'containerd' },
    { id: 'hub-image', from: 'hub', to: 'image' },
    { id: 'dockerd-image', from: 'dockerd', to: 'image', dashed: true },
    { id: 'containerd-container', from: 'containerd', to: 'container' },
  ],
  steps: [
    {
      id: 'install',
      title: '설치하고 버전 확인',
      detail: [
        'Docker Desktop은 Homebrew cask로 설치하거나 docker.com에서 받아 설치한다. 처음 실행하면 약관에 동의하고 맥 안에 리눅스 가상 머신을 띄운다. 메뉴 막대의 고래 아이콘이 멈춰 있으면 엔진이 준비된 것이다.',
        'docker version은 CLI(Client)와 엔진(Server)의 버전을 함께 보여 준다. 엔진이 안 떠 있으면 Client만 나오고 Server 쪽에 연결 오류가 뜬다.',
      ],
      lab: {
        commands: [
          { cmd: 'brew install --cask docker-desktop', note: 'Docker Desktop을 설치한다. 이미 있으면 건너뛴다' },
          { cmd: 'open -a Docker', note: 'Docker Desktop을 실행한다. 고래 아이콘이 멈출 때까지 기다린다' },
          {
            cmd: "docker version --format '{{.Client.Version}} / {{.Server.Version}} (API {{.Server.APIVersion}})'",
            note: 'CLI 버전과 엔진 버전, 엔진 API 버전을 한 줄로 본다',
            output: '29.10.2 / 29.10.2 (API 1.57)',
          },
        ],
        check: '슬래시 양쪽에 버전이 모두 나오면 CLI가 엔진에 닿은 것이다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'vm', to: 'vm', kind: 'control', label: 'VM 부팅', description: 'Docker Desktop이 맥 안에 리눅스 가상 머신을 띄운다', apply: { nodes: { vm: { status: 'running' } } } },
        { id: 'e2', time: '10s', from: 'vm', to: 'dockerd', kind: 'control', label: '엔진 시작', description: '가상 머신 안에서 dockerd와 containerd가 뜬다', apply: { nodes: { dockerd: { status: 'running' }, containerd: { status: 'running' } } } },
        { id: 'e3', time: '15s', from: 'cli', to: 'dockerd', kind: 'request', label: 'GET /version', description: 'docker version이 엔진 API에 버전을 묻는다', apply: { nodes: { cli: { status: 'active' } } } },
        { id: 'e4', time: '15s', from: 'dockerd', to: 'cli', kind: 'response', label: '29.10.2', description: '엔진이 자기 버전과 API 버전 1.57을 돌려준다', apply: { nodes: { cli: { status: 'idle' } } } },
      ],
    },
    {
      id: 'info',
      title: 'docker info로 엔진 들여다보기',
      detail: [
        'docker info는 엔진의 설정과 상태를 보여 준다. Operating System이 Docker Desktop이고 Architecture가 aarch64이면 Apple silicon의 리눅스 가상 머신에서 도는 엔진이다.',
        'Storage Driver가 overlayfs이고 driver-type이 io.containerd.snapshotter.v1이면 containerd 이미지 저장소를 쓰는 것이다. 이미지 레이어를 containerd의 스냅샷터가 관리한다.',
        'Cgroup Version 2는 컨테이너의 CPU와 메모리를 제한할 때 쓰는 커널 기능의 버전이다. 12장에서 다시 본다.',
      ],
      lab: {
        commands: [
          {
            cmd: 'docker info | grep -E "Server Version|Storage Driver|driver-type|Cgroup Version|Operating System|Architecture|CPUs|Total Memory|Docker Root Dir"',
            note: '주요 항목만 골라 본다. CPU와 메모리는 Settings > Resources 설정에 따라 다르다',
            output:
              ' Server Version: 29.10.2\n Storage Driver: overlayfs\n  driver-type: io.containerd.snapshotter.v1\n Cgroup Version: 2\n Operating System: Docker Desktop\n Architecture: aarch64\n CPUs: 10\n Total Memory: 15.6GiB\n Docker Root Dir: /var/lib/docker',
          },
        ],
        check: 'driver-type이 io.containerd.snapshotter.v1이고 Cgroup Version이 2면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'cli', to: 'dockerd', kind: 'request', label: 'GET /info', description: 'CLI가 엔진에 설정과 상태를 묻는다', apply: { nodes: { cli: { status: 'active' }, dockerd: { status: 'active' } } } },
        { id: 'e2', time: '0s', from: 'dockerd', to: 'containerd', kind: 'request', label: '스냅샷터', description: '엔진이 containerd의 이미지 저장소와 스냅샷터 정보를 모은다' },
        { id: 'e3', time: '0.1s', from: 'dockerd', to: 'cli', kind: 'response', label: 'overlayfs · cgroup v2', description: '스토리지 드라이버, cgroup 버전, CPU와 메모리를 돌려준다', apply: { nodes: { cli: { status: 'idle' }, dockerd: { status: 'running' }, vm: { sublabel: '10 CPU · 15.6GiB' } } } },
      ],
    },
    {
      id: 'context',
      title: 'docker context로 연결 대상 보기',
      detail: [
        '컨텍스트는 CLI가 어느 엔진에 붙을지 적어 둔 설정이다. Docker Desktop은 desktop-linux 컨텍스트를 만들고, 그 엔드포인트는 홈 폴더 아래 ~/.docker/run/docker.sock이다.',
        'default 컨텍스트는 DOCKER_HOST 환경 변수나 /var/run/docker.sock을 쓴다. 별표(*)가 붙은 것이 지금 쓰는 컨텍스트다. 원격 서버의 엔진을 쓸 때도 컨텍스트를 추가해 바꾼다.',
      ],
      lab: {
        commands: [
          {
            cmd: 'docker context ls',
            note: '등록된 컨텍스트와 현재 컨텍스트(*)를 본다. 경로의 사용자 이름은 사람마다 다르다',
            output:
              'NAME              DESCRIPTION                               DOCKER ENDPOINT                             ERROR\ndefault           Current DOCKER_HOST based configuration   unix:///var/run/docker.sock\ndesktop-linux *   Docker Desktop                            unix:///Users/me/.docker/run/docker.sock',
          },
          { cmd: 'docker context show', note: '현재 컨텍스트 이름만 본다', output: 'desktop-linux' },
        ],
        check: 'desktop-linux에 별표가 붙어 있으면 된다. 아니면 docker context use desktop-linux',
      },
      events: [
        { id: 'e1', time: '0s', from: 'context', to: 'cli', kind: 'data', label: 'desktop-linux', description: 'CLI가 현재 컨텍스트의 엔드포인트 소켓 경로를 읽는다', apply: { nodes: { context: { status: 'active' } } } },
        { id: 'e2', time: '0s', from: 'cli', to: 'dockerd', kind: 'request', label: 'docker.sock', description: '그 소켓을 통해 가상 머신 속 엔진 API에 닿는다', apply: { nodes: { context: { status: 'idle' } } } },
      ],
    },
    {
      id: 'hello',
      title: 'hello-world 실행',
      detail: [
        'docker run hello-world 한 줄에 이미지 받기, 컨테이너 만들기, 실행, 출력 전달이 모두 들어 있다. 로컬에 이미지가 없으므로 엔진이 Docker Hub에서 arm64용 이미지를 받는다.',
        '엔진은 containerd에 컨테이너 생성을 맡기고, containerd는 runc로 프로세스를 띄운다. 프로그램이 메시지를 찍고 끝나면 컨테이너도 끝난다. --rm은 끝난 컨테이너를 바로 지운다.',
      ],
      lab: {
        commands: [
          {
            cmd: 'docker run --rm hello-world',
            note: '이미지를 받아 실행하고, 끝나면 컨테이너를 지운다. Digest 값은 받는 시점에 따라 다르다',
            output:
              "Unable to find image 'hello-world:latest' locally\nlatest: Pulling from library/hello-world\n58dee6a49ef1: Pull complete\nDigest: sha256:8c1bdbe92e92a6c632bd8ece95b3547a40c7607df1e44fd91f649a030a4abdd1\nStatus: Downloaded newer image for hello-world:latest\n\nHello from Docker!\nThis message shows that your installation appears to be working correctly.\n...",
          },
        ],
        check: 'Hello from Docker!가 보이면 설치가 끝난 것이다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'cli', to: 'dockerd', kind: 'request', label: 'run hello-world', description: 'CLI가 컨테이너 생성을 요청하고, 엔진은 로컬에 이미지가 없음을 안다', apply: { nodes: { cli: { status: 'active' } } } },
        { id: 'e2', time: '0.5s', from: 'hub', to: 'image', kind: 'data', label: 'pull arm64', description: 'Docker Hub에서 linux/arm64용 레이어를 받아 저장한다', apply: { nodes: { image: { status: 'idle' } } } },
        { id: 'e3', time: '1.5s', from: 'dockerd', to: 'containerd', kind: 'command', label: 'create·start', description: '엔진이 containerd에 컨테이너 생성과 시작을 맡긴다' },
        { id: 'e4', time: '1.6s', from: 'containerd', to: 'container', kind: 'command', label: 'runc', description: 'runc가 격리된 프로세스로 /hello를 실행한다', apply: { nodes: { container: { status: 'running' } } } },
        { id: 'e5', time: '1.7s', from: 'container', to: 'cli', kind: 'response', label: 'Hello', description: '출력이 엔진을 거쳐 터미널에 찍히고, 프로세스가 끝나 컨테이너가 지워진다', apply: { nodes: { cli: { status: 'idle' }, container: { status: 'removed' } } } },
      ],
    },
    {
      id: 'resources',
      title: '자원 설정 확인',
      detail: [
        '컨테이너는 가상 머신이 받은 CPU와 메모리 안에서 돈다. Settings > Resources > Advanced에서 CPU limit과 Memory limit을 정하고 Apply를 누른다.',
        '이 과정은 컨테이너 여러 개와 DB를 함께 띄운다. 메모리는 4GB 이상이면 충분하다. 디스크 사용량은 docker system df로 본다.',
      ],
      lab: {
        commands: [
          {
            cmd: "docker info --format '{{.NCPU}} CPUs, {{.MemTotal}} bytes'",
            note: '가상 머신이 받은 CPU 수와 메모리 바이트 수를 본다',
            output: '10 CPUs, 16749006848 bytes',
          },
          {
            cmd: 'docker system df',
            note: '이미지, 컨테이너, 볼륨, 빌드 캐시가 쓰는 디스크를 본다. 숫자는 환경마다 다르다',
            output:
              'TYPE            TOTAL     ACTIVE    SIZE      RECLAIMABLE\nImages          1         0         17.1kB    17.1kB (100%)\nContainers      0         0         0B        0B\nLocal Volumes   0         0         0B        0B\nBuild Cache     0         0         0B        0B',
          },
        ],
        check: '메모리가 4000000000(약 4GB) 이상이면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'cli', to: 'vm', kind: 'control', label: 'Resources', description: 'Settings > Resources에서 가상 머신의 CPU와 메모리를 정한다', apply: { nodes: { vm: { status: 'active' } } } },
        { id: 'e2', time: '1s', from: 'cli', to: 'dockerd', kind: 'request', label: 'system df', description: '엔진이 이미지와 볼륨, 빌드 캐시의 디스크 사용량을 센다', apply: { nodes: { vm: { status: 'running' } } } },
      ],
    },
  ],
  summary: {
    points: [
      'docker는 CLI이고, 실제 일은 Docker Desktop 가상 머신 속 dockerd가 한다.',
      'dockerd는 containerd에, containerd는 runc에 일을 넘겨 컨테이너 프로세스를 띄운다.',
      'containerd 이미지 저장소에서는 docker info에 driver-type io.containerd.snapshotter.v1이 보인다.',
      'docker context가 CLI가 붙을 엔진 소켓을 정한다. Docker Desktop은 desktop-linux다.',
      '기준 버전은 Docker Desktop 4.103.0, Engine 29.10.2, containerd v2.4.3이다.',
    ],
    commands: ['docker version', 'docker info', 'docker context ls', 'docker run --rm hello-world', 'docker system df'],
  },
}

export default lesson
