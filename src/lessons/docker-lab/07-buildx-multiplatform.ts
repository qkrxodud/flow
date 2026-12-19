import type { Lesson } from '../types'

const DOCKERFILE = `# syntax=docker/dockerfile:1
FROM alpine:3.25
ARG TARGETPLATFORM
ARG BUILDPLATFORM
RUN echo "built on $BUILDPLATFORM for $TARGETPLATFORM" > /build-info
CMD ["sh", "-c", "cat /build-info; uname -m"]
`

const lesson: Lesson = {
  id: 'docker-lab-07-buildx-multiplatform',
  category: 'docker-lab',
  order: 7,
  section: 'Part2. 이미지 만들기',
  title: 'buildx와 멀티 플랫폼',
  subtitle: 'Apple Silicon 맥에서 linux/arm64와 linux/amd64 이미지를 한 번에 빌드하고, 이미지 인덱스와 플랫폼별 실행을 확인하는 실습',
  related: ['docker-dockerfile-build', 'docker-image-container', 'docker-registry'],
  lab: {
    prerequisites: ['Docker Desktop 4.103.0 실행 중 (01장)', 'containerd 이미지 저장소 사용 (01장의 docker info에서 driver-type io.containerd.snapshotter.v1)'],
    cleanup: ['docker rmi mp:1.0'],
  },
  intro: {
    problem: '맥(arm64)에서 빌드한 이미지를 x86 서버(amd64)에서 돌리면 exec format error로 바로 죽는다. 그렇다고 플랫폼마다 따로 빌드하고 태그를 나눠 관리하면 사용하는 쪽이 어떤 태그를 써야 할지 헷갈린다.',
    why: [
      'docker buildx는 BuildKit으로 여러 플랫폼을 한 번에 빌드한다. 맥과 다른 아키텍처는 Docker Desktop에 들어 있는 QEMU 에뮬레이션으로 빌드한다. 결과는 플랫폼별 이미지 여러 개를 묶은 이미지 인덱스 하나다.',
      '같은 태그를 pull해도 Docker가 내 플랫폼에 맞는 이미지를 고른다. 이 장은 Docker Desktop 4.103.0(Docker Engine 29.10.2, Buildx v0.39.0)과 containerd 이미지 저장소를 쓴다. containerd 저장소는 멀티 플랫폼 이미지를 로컬에 그대로 둘 수 있다.',
    ],
    goals: [
      'buildx 빌더와 지원 플랫폼을 확인한다',
      '--platform으로 arm64와 amd64를 한 번에 빌드한다',
      '이미지 인덱스 안의 플랫폼별 이미지를 본다',
      '--platform linux/amd64로 에뮬레이션 실행을 해 본다',
      '레지스트리에 있는 인덱스를 imagetools로 읽는다',
    ],
  },
  nodes: [
    { id: 'file', label: 'Dockerfile', kind: 'file', x: 120, y: 100, w: 200, sublabel: 'TARGETPLATFORM' },
    { id: 'cli', label: 'docker buildx', kind: 'client', x: 120, y: 320, w: 200, sublabel: 'v0.39.0' },
    { id: 'builder', label: 'BuildKit', kind: 'daemon', x: 420, y: 320, w: 240, sublabel: 'desktop-linux 빌더' },
    { id: 'qemu', label: 'QEMU', kind: 'host', x: 420, y: 520, w: 240, sublabel: 'amd64 에뮬레이션' },
    { id: 'arm64', label: 'linux/arm64', kind: 'image', x: 760, y: 100, w: 240, sublabel: '맥과 같은 플랫폼', status: 'removed' },
    { id: 'amd64', label: 'linux/amd64', kind: 'image', x: 760, y: 300, w: 240, sublabel: '에뮬레이션 빌드', status: 'removed' },
    { id: 'index', label: 'mp:1.0', kind: 'image', x: 760, y: 500, w: 240, h: 110, sublabel: '이미지 인덱스', status: 'removed', items: [] },
  ],
  edges: [
    { id: 'file-cli', from: 'file', to: 'cli', dashed: true },
    { id: 'cli-builder', from: 'cli', to: 'builder' },
    { id: 'builder-qemu', from: 'builder', to: 'qemu', dashed: true },
    { id: 'builder-arm', from: 'builder', to: 'arm64' },
    { id: 'builder-amd', from: 'builder', to: 'amd64' },
    { id: 'amd-index', from: 'amd64', to: 'index' },
    { id: 'arm-index', from: 'arm64', to: 'index', dashed: true },
  ],
  steps: [
    {
      id: 'builders',
      title: '빌더와 플랫폼 확인',
      detail: [
        'buildx는 빌드를 맡을 빌더를 고른다. Docker Desktop에는 docker 드라이버를 쓰는 desktop-linux 빌더가 기본으로 있다. 별표(*)가 지금 쓰는 빌더다.',
        'PLATFORMS 열에 linux/arm64 말고도 linux/amd64 등이 보인다. 맥에서 직접 돌지 않는 플랫폼은 QEMU 에뮬레이션으로 빌드할 수 있다는 뜻이다.',
      ],
      lab: {
        commands: [
          { cmd: 'mkdir -p ~/docker-lab/07-buildx-multiplatform && cd ~/docker-lab/07-buildx-multiplatform', note: '이 장의 폴더를 만들고 들어간다' },
          {
            cmd: 'docker buildx ls',
            note: '빌더 목록과 지원 플랫폼을 본다. BUILDKIT 버전은 설치에 따라 다르다',
            output:
              'NAME/NODE           DRIVER/ENDPOINT     STATUS    BUILDKIT   PLATFORMS\ndefault             docker                                   \n \\_ default          \\_ default         running   v0.23.1    linux/amd64 (+2), linux/arm64, linux/ppc64le, linux/s390x, (2 more)\ndesktop-linux*      docker                                   \n \\_ desktop-linux    \\_ desktop-linux   running   v0.23.1    linux/amd64 (+2), linux/arm64, linux/ppc64le, linux/s390x, (2 more)',
          },
        ],
        check: 'desktop-linux*가 running이고 PLATFORMS에 linux/amd64와 linux/arm64가 보이면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'cli', to: 'builder', kind: 'request', label: 'buildx ls', description: '현재 빌더와 지원 플랫폼을 묻는다', apply: { nodes: { builder: { status: 'active' } } } },
        { id: 'e2', time: '0s', from: 'builder', to: 'qemu', kind: 'control', label: 'binfmt', description: 'amd64 등은 QEMU 에뮬레이터로 실행할 수 있게 등록돼 있다', apply: { nodes: { builder: { status: 'idle' } } } },
      ],
    },
    {
      id: 'build',
      title: '두 플랫폼을 한 번에 빌드',
      detail: [
        '--platform에 플랫폼을 쉼표로 나열한다. BuildKit은 플랫폼마다 따로 빌드한다. Dockerfile 안에서는 자동으로 채워지는 TARGETPLATFORM과 BUILDPLATFORM 인자로 어느 플랫폼을 빌드 중인지 알 수 있다.',
        'amd64 쪽의 RUN은 QEMU로 에뮬레이션되므로 느리다. 무거운 컴파일은 BUILDPLATFORM에서 크로스 컴파일하는 편이 빠르다.',
        '--load는 결과를 로컬 이미지 저장소에 넣는다. containerd 저장소라서 두 플랫폼이 인덱스 하나로 그대로 들어간다.',
      ],
      lab: {
        files: [{ path: 'Dockerfile', lang: 'dockerfile', content: DOCKERFILE }],
        commands: [
          {
            cmd: 'docker buildx build --platform linux/amd64,linux/arm64 -t mp:1.0 --load .',
            note: '두 플랫폼을 빌드해 로컬에 넣는다. 로그 앞의 [linux/…]가 플랫폼이다',
            output:
              '#7 [linux/arm64 1/2] FROM docker.io/library/alpine:3.25@sha256:deacde40...\n#8 [linux/arm64 2/2] RUN echo "built on linux/arm64 for linux/arm64" > /build-info\n#9 [linux/amd64 1/2] FROM docker.io/library/alpine:3.25@sha256:deacde40...\n#10 [linux/amd64 2/2] RUN echo "built on linux/arm64 for linux/amd64" > /build-info\n#11 naming to docker.io/library/mp:1.0 done\n#11 unpacking to docker.io/library/mp:1.0 0.0s done',
          },
        ],
        check: '로그에 [linux/arm64 …]와 [linux/amd64 …] 단계가 모두 보이면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'cli', to: 'builder', kind: 'command', label: '--platform ×2', description: 'BuildKit이 플랫폼별 빌드 두 개를 동시에 시작한다', apply: { nodes: { builder: { status: 'active' } } } },
        { id: 'e2', time: '1s', from: 'builder', to: 'arm64', kind: 'data', label: 'arm64', description: '맥과 같은 플랫폼은 그대로 실행해 빌드한다', apply: { nodes: { arm64: { status: 'idle' } } } },
        { id: 'e3', time: '1s', from: 'builder', to: 'qemu', kind: 'command', label: 'RUN (amd64)', description: 'amd64용 RUN은 QEMU가 명령어를 번역해 실행한다', apply: { nodes: { qemu: { status: 'active' } } } },
        { id: 'e4', time: '2s', from: 'qemu', to: 'amd64', kind: 'data', label: 'amd64', description: 'amd64 이미지가 만들어진다', apply: { nodes: { qemu: { status: 'idle' }, amd64: { status: 'idle' } } } },
        {
          id: 'e5',
          time: '2s',
          from: 'amd64',
          to: 'index',
          kind: 'data',
          label: '--load',
          description: '두 이미지가 인덱스 하나로 묶여 mp:1.0으로 저장된다',
          apply: {
            nodes: {
              builder: { status: 'idle' },
              index: { status: 'idle', items: [{ id: 'a', label: 'linux/amd64', tone: 'new' }, { id: 'b', label: 'linux/arm64', tone: 'new' }] },
            },
          },
        },
      ],
    },
    {
      id: 'index',
      title: '인덱스 안을 들여다보기',
      detail: [
        '이미지 인덱스는 플랫폼별 매니페스트의 목록이다. docker image ls --tree로 보면 mp:1.0 아래에 플랫폼마다 이미지가 따로 달려 있다.',
        'docker image inspect는 기본으로 내 플랫폼 이미지를 보여 준다. --platform을 주면 다른 플랫폼 이미지를 본다.',
      ],
      lab: {
        commands: [
          {
            cmd: 'docker image ls --tree mp',
            note: '인덱스와 플랫폼별 이미지를 트리로 본다. ID는 매번 다르다',
            output: 'IMAGE                ID             DISK USAGE   CONTENT SIZE   EXTRA\nmp:1.0               024eae64c60c       26.6MB         8.09MB        \n├─ linux/amd64       c20123205bb6         13MB         3.88MB        \n└─ linux/arm64       9a4ea2f802e2       13.5MB         4.21MB',
          },
          { cmd: "docker image inspect mp:1.0 --format '{{.Os}}/{{.Architecture}}'", note: '기본은 내 플랫폼', output: 'linux/arm64' },
          { cmd: "docker image inspect --platform linux/amd64 mp:1.0 --format '{{.Os}}/{{.Architecture}}'", note: '다른 플랫폼 이미지를 지정해 본다', output: 'linux/amd64' },
        ],
        check: '트리에 linux/amd64와 linux/arm64가 함께 보이면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'cli', to: 'index', kind: 'request', label: 'ls --tree', description: '인덱스 아래의 플랫폼별 매니페스트를 읽는다', apply: { nodes: { index: { status: 'active' } } } },
        { id: 'e2', time: '0s', from: 'index', to: 'arm64', kind: 'data', label: '기본 선택', description: 'inspect는 내 플랫폼인 arm64 이미지를 고른다', apply: { nodes: { index: { status: 'idle' } } } },
      ],
    },
    {
      id: 'run',
      title: '플랫폼별로 실행',
      detail: [
        '그냥 docker run을 하면 인덱스에서 arm64 이미지를 골라 네이티브로 실행한다. uname -m이 aarch64다.',
        '--platform linux/amd64를 주면 amd64 이미지를 QEMU 에뮬레이션으로 실행한다. 같은 태그인데 uname -m이 x86_64로 나온다. 에뮬레이션은 느리므로 확인용으로만 쓴다.',
      ],
      lab: {
        commands: [
          { cmd: 'docker run --rm mp:1.0', note: '내 플랫폼 이미지로 실행한다', output: 'built on linux/arm64 for linux/arm64\naarch64' },
          { cmd: 'docker run --rm --platform linux/amd64 mp:1.0', note: 'amd64 이미지를 에뮬레이션으로 실행한다', output: 'built on linux/arm64 for linux/amd64\nx86_64' },
        ],
        check: '두 번째 실행에서 x86_64가 나오면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'index', to: 'arm64', kind: 'command', label: 'run', description: 'arm64 이미지를 네이티브로 실행해 aarch64가 나온다', apply: { nodes: { arm64: { status: 'running' } } } },
        { id: 'e2', time: '1s', from: 'index', to: 'amd64', kind: 'command', label: '--platform amd64', description: 'amd64 이미지를 고른다', apply: { nodes: { arm64: { status: 'idle' }, amd64: { status: 'running' } } } },
        { id: 'e3', time: '1s', from: 'amd64', to: 'qemu', kind: 'control', label: 'x86_64', description: 'QEMU가 x86 명령을 번역해 실행한다', apply: { nodes: { amd64: { status: 'idle' } } } },
      ],
    },
    {
      id: 'imagetools',
      title: '레지스트리의 인덱스 읽기',
      detail: [
        'docker buildx imagetools inspect는 레지스트리에 있는 인덱스를 읽는다. 공식 이미지 alpine:3.25도 플랫폼별 매니페스트를 묶은 인덱스다. Platform: unknown/unknown 항목은 빌드 출처를 담은 attestation이다.',
        'imagetools는 레지스트리를 읽으므로 로컬에만 있는 mp:1.0은 볼 수 없다. 레지스트리에 올린 뒤에는 같은 명령으로 인덱스를 볼 수 있다. 13장의 로컬 레지스트리도 HTTP로 읽힌다.',
      ],
      lab: {
        commands: [
          {
            cmd: 'docker buildx imagetools inspect alpine:3.25 | head -n 8',
            note: 'Docker Hub의 alpine 인덱스 앞부분을 본다. 다이제스트는 이미지가 갱신되면 바뀐다',
            output:
              'Name:      docker.io/library/alpine:3.25\nMediaType: application/vnd.oci.image.index.v1+json\nDigest:    sha256:deacde40308b959536d03736c06b3d40e090189155a25fe244ec5c606cf9dc2e\n           \nManifests: \n  Name:        docker.io/library/alpine:3.25@sha256:4982316723c1242097cdb63f1362899011d8f95168da8a619a774453b7d9e1c1\n  MediaType:   application/vnd.oci.image.manifest.v1+json\n  Platform:    linux/amd64',
          },
        ],
        check: 'MediaType가 image.index이고 Platform 줄이 보이면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'cli', to: 'builder', kind: 'request', label: 'imagetools', description: '레지스트리에서 alpine:3.25의 인덱스를 받아 온다', apply: { nodes: { builder: { status: 'active' } } } },
        { id: 'e2', time: '1s', from: 'builder', to: 'cli', kind: 'response', label: 'Manifests', description: '플랫폼별 매니페스트 목록이 돌아온다', apply: { nodes: { builder: { status: 'idle' } } } },
      ],
    },
  ],
  summary: {
    points: [
      'buildx는 BuildKit으로 여러 플랫폼을 한 번에 빌드하고, 결과를 이미지 인덱스 하나로 묶는다.',
      '맥과 다른 아키텍처는 QEMU 에뮬레이션으로 빌드하고 실행한다. 느리므로 무거운 빌드는 크로스 컴파일을 쓴다.',
      'TARGETPLATFORM과 BUILDPLATFORM 인자로 Dockerfile 안에서 플랫폼을 안다.',
      'containerd 이미지 저장소에서는 --load로 멀티 플랫폼 인덱스를 로컬에 둘 수 있다.',
      'docker run --platform으로 다른 플랫폼 이미지를 골라 실행한다.',
    ],
    commands: [
      'docker buildx ls',
      'docker buildx build --platform linux/amd64,linux/arm64 -t mp:1.0 --load .',
      'docker image ls --tree mp',
      'docker run --rm --platform linux/amd64 mp:1.0',
      'docker buildx imagetools inspect alpine:3.25',
    ],
  },
}

export default lesson
