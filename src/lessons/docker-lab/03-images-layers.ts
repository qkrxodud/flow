import type { Lesson } from '../types'

const lesson: Lesson = {
  id: 'docker-lab-03-images-layers',
  category: 'docker-lab',
  order: 3,
  section: 'Part1. 시작',
  title: '이미지와 레이어',
  subtitle: 'pull, tag, history, inspect로 이미지가 레이어 묶음이고 태그는 이름표일 뿐이라는 것을 확인하는 실습',
  related: ['docker-image-container', 'docker-dockerfile-build', 'docker-registry'],
  lab: {
    prerequisites: ['01장에서 확인한 Docker Desktop', '02장에서 받은 nginx:1.30 이미지 (없으면 이 장에서 받는다)'],
    cleanup: ['docker rmi myalpine:1.0 2>/dev/null'],
  },
  intro: {
    problem: '같은 nginx:1.30을 받았는데 어제와 오늘 내용이 다를 수 있다. 이미지가 왜 이렇게 큰지, 태그를 붙이면 복사본이 생기는지도 헷갈린다.',
    why: [
      '이미지는 읽기 전용 레이어를 쌓은 것과 그 순서를 적은 설정이다. 레이어는 내용의 해시로 이름이 붙어 같은 레이어는 한 번만 저장된다.',
      '태그는 이미지를 가리키는 이름표다. 태그는 다른 이미지로 옮겨 갈 수 있지만, 다이제스트(sha256)는 내용이 같을 때만 같다. 그래서 정확히 같은 이미지를 원하면 다이제스트로 고정한다.',
      '이 장은 Docker Engine 29.10.2의 containerd 이미지 저장소에서 alpine:3.25와 nginx:1.30으로 실습한다. 이미지는 여러 플랫폼을 담은 인덱스이고, 맥에서는 linux/arm64 쪽을 받는다.',
    ],
    goals: [
      'docker pull이 레지스트리에서 레이어를 받는 과정을 본다',
      'docker tag가 같은 이미지에 이름표를 하나 더 붙인다는 것을 확인한다',
      'docker history로 Dockerfile 명령마다 생긴 레이어를 본다',
      'inspect로 레이어 목록과 플랫폼, 다이제스트를 본다',
      '다이제스트로 이미지를 고정하고, 이름 없는 이미지를 정리한다',
    ],
  },
  nodes: [
    { id: 'cli', label: 'docker CLI', kind: 'client', x: 130, y: 110, w: 220 },
    { id: 'hub', label: 'Docker Hub', kind: 'registry', x: 130, y: 330, w: 220, sublabel: 'library/alpine' },
    { id: 'index', label: '이미지 인덱스', kind: 'file', x: 130, y: 520, w: 220, sublabel: 'amd64 · arm64 · …' },
    { id: 'dockerd', label: 'dockerd', kind: 'daemon', x: 450, y: 110, w: 220, sublabel: 'containerd 저장소' },
    { id: 'alpine', label: 'alpine:3.25', kind: 'image', x: 450, y: 330, w: 240, h: 110, sublabel: 'sha256:deacde40…', status: 'removed', items: [] },
    { id: 'tag', label: 'myalpine:1.0', kind: 'image', x: 450, y: 520, w: 240, sublabel: '같은 이미지', status: 'removed' },
    { id: 'nginx', label: 'nginx:1.30', kind: 'image', x: 800, y: 300, w: 280, h: 300, sublabel: '레이어 7개', items: [] },
  ],
  edges: [
    { id: 'cli-dockerd', from: 'cli', to: 'dockerd', label: 'API' },
    { id: 'hub-alpine', from: 'hub', to: 'alpine' },
    { id: 'index-hub', from: 'index', to: 'hub', dashed: true },
    { id: 'tag-alpine', from: 'tag', to: 'alpine', dashed: true },
    { id: 'dockerd-nginx', from: 'dockerd', to: 'nginx', dashed: true },
  ],
  steps: [
    {
      id: 'pull',
      title: 'docker pull',
      detail: [
        'docker pull은 레지스트리에서 이미지를 받는다. 이름에 레지스트리가 없으면 docker.io, 사용자가 없으면 library가 붙는다. alpine:3.25는 docker.io/library/alpine:3.25다.',
        '레지스트리는 먼저 이미지 인덱스를 준다. 인덱스에는 플랫폼마다 다른 매니페스트가 들어 있고, 엔진은 맥에 맞는 linux/arm64를 골라 그 레이어만 받는다. 이미 있는 레이어는 다시 받지 않는다.',
      ],
      lab: {
        commands: [
          {
            cmd: 'docker pull alpine:3.25',
            note: '이미지를 받는다. Digest는 그 태그가 지금 가리키는 내용의 해시다',
            output: '3.25: Pulling from library/alpine\n…: Pull complete\nDigest: sha256:deacde40308b959536d03736c06b3d40e090189155a25fe244ec5c606cf9dc2e\nStatus: Downloaded newer image for alpine:3.25\ndocker.io/library/alpine:3.25',
          },
        ],
        check: '마지막 줄에 docker.io/library/alpine:3.25가 나오면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'cli', to: 'dockerd', kind: 'command', label: 'pull', description: 'CLI가 엔진에 alpine:3.25를 받으라고 요청한다', apply: { nodes: { dockerd: { status: 'active' } } } },
        { id: 'e2', time: '0.3s', from: 'index', to: 'hub', kind: 'data', label: '인덱스', description: '레지스트리가 플랫폼별 매니페스트 목록을 준다. 엔진은 linux/arm64를 고른다' },
        {
          id: 'e3',
          time: '1s',
          from: 'hub',
          to: 'alpine',
          kind: 'data',
          label: '레이어 1개',
          description: 'arm64 매니페스트가 가리키는 레이어를 받아 containerd 저장소에 둔다',
          apply: { nodes: { dockerd: { status: 'idle' }, alpine: { status: 'idle', items: [{ id: 'l1', label: 'sha256:9a47fce9…', tone: 'new' }] } } },
        },
      ],
    },
    {
      id: 'tag',
      title: 'docker tag는 이름표다',
      detail: [
        'docker tag는 기존 이미지에 새 이름을 하나 더 붙인다. 내용을 복사하지 않으므로 IMAGE ID가 같고, 디스크도 더 쓰지 않는다.',
        'containerd 이미지 저장소에서 IMAGE ID는 인덱스 다이제스트의 앞 12자리다. 그래서 pull에서 본 Digest와 앞자리가 같다.',
      ],
      lab: {
        commands: [
          { cmd: 'docker tag alpine:3.25 myalpine:1.0', note: '같은 이미지에 이름표를 하나 더 붙인다' },
          {
            cmd: "docker image ls --filter reference='alpine:3.25' --filter reference='myalpine'",
            note: '두 이름의 IMAGE ID가 같다',
            output: 'REPOSITORY   TAG       IMAGE ID       CREATED      SIZE\nalpine       3.25      deacde40308b   2 days ago   13.5MB\nmyalpine     1.0       deacde40308b   2 days ago   13.5MB',
          },
        ],
        check: '두 줄의 IMAGE ID가 같으면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'cli', to: 'dockerd', kind: 'command', label: 'tag', description: '엔진의 이미지 저장소에 이름 하나만 추가한다', apply: { nodes: { dockerd: { status: 'active' } } } },
        { id: 'e2', time: '0.1s', from: 'tag', to: 'alpine', kind: 'data', label: '같은 다이제스트', description: 'myalpine:1.0은 alpine:3.25와 같은 내용을 가리킨다', apply: { nodes: { dockerd: { status: 'idle' }, tag: { status: 'idle' } } } },
      ],
    },
    {
      id: 'history',
      title: 'docker history로 레이어 보기',
      detail: [
        'docker history는 이미지를 만든 Dockerfile 명령을 위에서부터 최신순으로 보여 준다. RUN, COPY, ADD는 파일을 바꾸므로 크기가 있는 레이어를 남기고, ENV, EXPOSE, CMD는 설정만 바꿔 0B다.',
        '맨 아래가 베이스 이미지인 Debian 13이다. 그 위 RUN 한 줄이 nginx 패키지 설치로 94MB를 차지한다. <missing>은 다른 곳에서 빌드된 레이어라 로컬에 중간 이미지 ID가 없다는 뜻이다.',
      ],
      lab: {
        commands: [
          {
            cmd: 'docker history nginx:1.30',
            note: '레이어와 그 레이어를 만든 명령을 본다. 날짜와 크기는 받은 시점에 따라 다르다. 아래 예시는 ENV·LABEL 몇 줄을 줄였다',
            output:
              'IMAGE          CREATED       CREATED BY                                      SIZE      COMMENT\n2ece2c0e9b7e   8 days ago    CMD ["nginx" "-g" "daemon off;"]                0B        buildkit.dockerfile.v0\n<missing>      8 days ago    STOPSIGNAL SIGQUIT                              0B        buildkit.dockerfile.v0\n<missing>      8 days ago    EXPOSE map[80/tcp:{}]                           0B        buildkit.dockerfile.v0\n<missing>      8 days ago    ENTRYPOINT ["/docker-entrypoint.sh"]            0B        buildkit.dockerfile.v0\n<missing>      8 days ago    COPY 30-tune-worker-processes.sh /docker-ent…   16.4kB    buildkit.dockerfile.v0\n…\n<missing>      8 days ago    RUN /bin/sh -c set -x     && groupadd --syst…   94.1MB    buildkit.dockerfile.v0\n<missing>      8 days ago    ENV NGINX_VERSION=1.30.9                        0B        buildkit.dockerfile.v0\n<missing>      3 weeks ago   # debian.sh --arch \'arm64\' out/ \'trixie\' \'@1…   110MB     debuerreotype 0.17',
          },
        ],
        check: 'RUN 줄이 94MB 안팎, 맨 아래 베이스가 110MB 안팎이면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'cli', to: 'dockerd', kind: 'request', label: 'history', description: '이미지 설정에 기록된 빌드 이력을 읽는다', apply: { nodes: { nginx: { status: 'active' } } } },
        {
          id: 'e2',
          time: '0.1s',
          from: 'dockerd',
          to: 'nginx',
          kind: 'data',
          label: '레이어 7개',
          description: '파일을 바꾼 명령만 레이어를 남긴다. 베이스 1개, RUN 1개, COPY 5개다',
          apply: {
            nodes: {
              nginx: {
                status: 'idle',
                items: [
                  { id: 'c5', label: 'COPY 30-tune… 16.4kB' },
                  { id: 'c4', label: 'COPY 20-envsubst… 12.3kB' },
                  { id: 'c3', label: 'COPY 15-local… 12.3kB' },
                  { id: 'c2', label: 'COPY 10-listen… 12.3kB' },
                  { id: 'c1', label: 'COPY entrypoint 8.19kB' },
                  { id: 'run', label: 'RUN 설치 94.1MB', tone: 'new' },
                  { id: 'base', label: 'debian trixie 110MB', tone: 'cached' },
                ],
              },
            },
          },
        },
      ],
    },
    {
      id: 'inspect',
      title: 'inspect로 레이어와 플랫폼 보기',
      detail: [
        'docker image inspect는 이미지 설정 전체를 JSON으로 보여 준다. --format으로 필요한 값만 꺼낸다. RootFS.Layers는 레이어 내용의 해시 목록이다.',
        'Os와 Architecture는 이 이미지가 어느 플랫폼용인지 알려 준다. 맥에서 받은 이미지는 linux/arm64다. RepoDigests는 레지스트리 기준의 다이제스트다.',
      ],
      lab: {
        commands: [
          {
            cmd: "docker image inspect alpine:3.25 --format '{{.Os}}/{{.Architecture}} {{json .RootFS.Layers}}'",
            note: '플랫폼과 레이어 해시를 본다',
            output: 'linux/arm64 ["sha256:9a47fce9f53680ba207d0536d94f1ed4c16d65db13dc6cea7af8daed9fd072b0"]',
          },
          { cmd: "docker image inspect nginx:1.30 --format '{{len .RootFS.Layers}} layers'", note: 'nginx의 레이어 수를 센다', output: '7 layers' },
          {
            cmd: 'docker images --digests alpine:3.25',
            note: '태그와 다이제스트를 함께 본다',
            output:
              'REPOSITORY   TAG       DIGEST                                                                    IMAGE ID       CREATED      SIZE\nalpine       3.25      sha256:deacde40308b959536d03736c06b3d40e090189155a25fe244ec5c606cf9dc2e   deacde40308b   2 days ago   13.5MB',
          },
        ],
        check: 'linux/arm64가 나오고 nginx가 7 layers면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'cli', to: 'dockerd', kind: 'request', label: 'inspect', description: '이미지 설정과 매니페스트 정보를 읽는다', apply: { nodes: { alpine: { status: 'active' } } } },
        { id: 'e2', time: '0.1s', from: 'alpine', to: 'cli', kind: 'response', label: 'linux/arm64', description: '플랫폼과 레이어 해시, 다이제스트가 돌아온다', apply: { nodes: { alpine: { status: 'idle' } } } },
      ],
    },
    {
      id: 'digest',
      title: '다이제스트로 고정하고 정리하기',
      detail: [
        '태그는 움직인다. alpine:3.25는 보안 패치가 나오면 새 내용을 가리킨다. 이미지@sha256:… 형식으로 받으면 언제 받아도 같은 내용이 온다. 운영 환경의 Dockerfile과 매니페스트는 다이제스트로 고정하기도 한다.',
        '태그가 다른 이미지로 옮겨 가면 예전 이미지는 이름 없이 <none>으로 남는다. 이것이 dangling 이미지다. docker rmi는 이름표를 떼고, 마지막 이름표가 떨어지면 이미지도 지운다.',
      ],
      lab: {
        commands: [
          {
            cmd: 'docker pull alpine@sha256:deacde40308b959536d03736c06b3d40e090189155a25fe244ec5c606cf9dc2e',
            note: '다이제스트로 받는다. 이미 있으므로 최신이라고만 알려 준다',
            output: 'docker.io/library/alpine@sha256:deacde40308b959536d03736c06b3d40e090189155a25fe244ec5c606cf9dc2e: Pulling from library/alpine\nDigest: sha256:deacde40308b959536d03736c06b3d40e090189155a25fe244ec5c606cf9dc2e\nStatus: Image is up to date for alpine@sha256:deacde40308b959536d03736c06b3d40e090189155a25fe244ec5c606cf9dc2e\ndocker.io/library/alpine@sha256:deacde40308b959536d03736c06b3d40e090189155a25fe244ec5c606cf9dc2e',
          },
          { cmd: 'docker image ls --filter dangling=true', note: '이름 없는 이미지를 본다. 없으면 제목 줄만 나온다', output: 'REPOSITORY   TAG       IMAGE ID   CREATED   SIZE' },
          { cmd: 'docker rmi myalpine:1.0', note: '이름표만 뗀다. alpine:3.25가 남아 있으므로 내용은 지워지지 않는다', output: 'Untagged: myalpine:1.0' },
        ],
        check: 'Untagged만 나오고 docker image ls alpine에 3.25가 남아 있으면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'cli', to: 'hub', kind: 'request', label: '@sha256', description: '다이제스트로 요청하면 레지스트리는 그 내용만 돌려준다', apply: { nodes: { cli: { status: 'active' } } } },
        { id: 'e2', time: '0.2s', from: 'dockerd', to: 'alpine', kind: 'control', label: 'up to date', description: '같은 다이제스트가 이미 있어 받지 않는다', apply: { nodes: { cli: { status: 'idle' } } } },
        { id: 'e3', time: '1s', from: 'cli', to: 'tag', kind: 'command', label: 'rmi', description: 'myalpine:1.0 이름표만 떨어지고 내용은 alpine:3.25로 남는다', apply: { nodes: { tag: { status: 'removed' } } } },
      ],
    },
  ],
  summary: {
    points: [
      '이미지는 읽기 전용 레이어와 그 순서를 적은 설정이다. 같은 레이어는 한 번만 저장된다.',
      '레지스트리는 플랫폼별 매니페스트를 담은 인덱스를 주고, 맥은 linux/arm64를 받는다.',
      'docker tag는 이름표를 더 붙일 뿐이라 IMAGE ID가 같다.',
      'history는 명령별 레이어를, inspect는 레이어 해시와 플랫폼, 다이제스트를 보여 준다.',
      '태그는 움직이고 다이제스트는 고정된다. 이름 없는 이미지는 dangling이다.',
    ],
    commands: ['docker pull alpine:3.25', 'docker tag alpine:3.25 myalpine:1.0', 'docker history nginx:1.30', "docker image inspect alpine:3.25 --format '{{json .RootFS.Layers}}'", 'docker images --digests', 'docker rmi myalpine:1.0'],
  },
}

export default lesson
