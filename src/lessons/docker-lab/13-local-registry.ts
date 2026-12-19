import type { Lesson } from '../types'

const lesson: Lesson = {
  id: 'docker-lab-13-local-registry',
  category: 'docker-lab',
  order: 13,
  section: 'Part4. 운영',
  title: '로컬 레지스트리 push·pull',
  subtitle: 'registry:3 컨테이너로 내 맥에 레지스트리를 띄우고, 이미지에 레지스트리 주소를 붙여 push하고 다시 pull하는 실습',
  related: ['docker-registry', 'docker-image-container'],
  lab: {
    prerequisites: ['Docker Desktop 실행 중 (01장)', 'nginx:1.30-alpine 이미지 (없으면 push 단계에서 받는다)', '맥의 5001 포트가 비어 있을 것'],
    cleanup: ['docker rm -f registry', 'docker volume rm registry-data', 'docker image rm localhost:5001/web:1'],
  },
  intro: {
    problem: '내 맥에서 만든 이미지를 다른 곳에서 쓰려면 어딘가에 올려야 한다. Docker Hub는 공개 저장소가 기본이고 횟수 제한도 있다. 사내 이미지나 실습 이미지를 둘 곳이 필요하다.',
    why: [
      '레지스트리는 이미지를 저장하고 내려주는 HTTP 서버다. 공식 registry:3 이미지(Distribution 3.1.4)를 컨테이너로 띄우면 내 맥에 바로 레지스트리가 생긴다.',
      '이미지 이름 앞부분이 레지스트리 주소다. localhost:5001/web:1이라는 이름을 붙이면 docker push가 Docker Hub가 아니라 localhost:5001로 간다.',
      '이 장은 Docker Desktop 4.103.0(Docker Engine 29.10.2, containerd 이미지 저장소)과 registry:3, nginx:1.30-alpine으로 실습한다.',
    ],
    goals: [
      'registry:3을 5001 포트에 띄운다',
      '이미지에 레지스트리 주소를 붙여 push한다',
      '레지스트리 API로 저장된 저장소와 태그를 본다',
      '로컬 이미지를 지우고 레지스트리에서 다시 pull한다',
      '다이제스트로 같은 이미지임을 확인한다',
    ],
  },
  nodes: [
    { id: 'cli', label: 'docker CLI', kind: 'client', x: 120, y: 120, w: 180, sublabel: 'push · pull' },
    { id: 'store', label: '로컬 이미지', kind: 'image', x: 120, y: 360, w: 220, h: 120, sublabel: 'containerd 저장소', items: [{ id: 'n', label: 'nginx:1.30-alpine' }] },
    { id: 'dockerd', label: 'dockerd', kind: 'daemon', x: 420, y: 120, w: 220, sublabel: '레이어 업로드' },
    { id: 'port', label: 'localhost:5001', kind: 'host', x: 420, y: 360, w: 220, sublabel: '맥 → 컨테이너 5000' },
    { id: 'registry', label: 'registry:3', kind: 'registry', x: 780, y: 240, w: 260, h: 140, sublabel: 'Distribution 3.1.4', status: 'removed', items: [] },
    { id: 'volume', label: 'registry-data', kind: 'volume', x: 780, y: 490, w: 260, sublabel: '/var/lib/registry' },
  ],
  edges: [
    { id: 'cli-dockerd', from: 'cli', to: 'dockerd' },
    { id: 'store-dockerd', from: 'store', to: 'dockerd', dashed: true },
    { id: 'dockerd-port', from: 'dockerd', to: 'port' },
    { id: 'port-registry', from: 'port', to: 'registry' },
    { id: 'registry-volume', from: 'registry', to: 'volume' },
  ],
  steps: [
    {
      id: 'run-registry',
      title: '레지스트리 띄우기',
      detail: [
        'registry:3은 컨테이너 안 5000 포트에서 레지스트리 API를 연다. 맥의 5000 포트는 macOS의 AirPlay 수신 모드(ControlCenter)가 자주 쓰고 있으므로 5001로 잇는다.',
        '받은 이미지는 컨테이너 안 /var/lib/registry에 쌓인다. 볼륨을 붙여 두면 레지스트리 컨테이너를 지워도 이미지가 남는다.',
      ],
      lab: {
        commands: [
          { cmd: 'mkdir -p ~/docker-lab/13-local-registry && cd ~/docker-lab/13-local-registry', note: '이 장의 실습 폴더를 만든다' },
          {
            cmd: 'lsof -iTCP:5000 -sTCP:LISTEN',
            note: '5000 포트를 누가 쓰는지 본다. ControlCenter가 보이면 AirPlay 수신 모드다',
            output: 'COMMAND   PID     USER   FD   TYPE             DEVICE SIZE/OFF NODE NAME\nControlCe 671 me       12u  IPv4 0x729292b49a786745      0t0  TCP *:commplex-main (LISTEN)\nControlCe 671 me       13u  IPv6 0x4f1c0a2e7b9d3c81      0t0  TCP *:commplex-main (LISTEN)',
          },
          { cmd: 'docker run -d --name registry -p 5001:5000 -v registry-data:/var/lib/registry --restart unless-stopped registry:3', note: '레지스트리를 5001 포트에 띄운다' },
          { cmd: 'curl -s localhost:5001/v2/_catalog', note: '레지스트리 API로 저장소 목록을 본다. 아직 비어 있다', output: '{"repositories":[]}' },
        ],
        check: '{"repositories":[]}가 나오면 레지스트리가 동작한다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'cli', to: 'dockerd', kind: 'command', label: 'run registry:3', description: '레지스트리 컨테이너를 5001:5000으로 띄운다', apply: { nodes: { dockerd: { status: 'active' } } } },
        { id: 'e2', time: '1s', from: 'dockerd', to: 'registry', kind: 'command', label: '시작', description: '레지스트리가 컨테이너 안 5000 포트에서 듣는다', apply: { nodes: { dockerd: { status: 'idle' }, registry: { status: 'running' } } } },
        { id: 'e3', time: '2s', from: 'cli', to: 'port', kind: 'request', label: 'GET /v2/_catalog', description: '맥의 5001 포트로 들어온 요청이 레지스트리로 간다' },
        { id: 'e4', time: '2s', from: 'registry', to: 'cli', kind: 'response', label: '[]', description: '아직 저장소가 없다' },
      ],
    },
    {
      id: 'tag',
      title: '레지스트리 주소를 붙인 태그',
      detail: [
        '이미지 이름은 [레지스트리 주소/]저장소[:태그]다. 주소를 생략하면 docker.io(Docker Hub)로 본다. 그래서 nginx:1.30-alpine은 docker.io/library/nginx:1.30-alpine이다.',
        'docker tag는 이미지를 복사하지 않는다. 같은 이미지에 이름을 하나 더 붙일 뿐이라 IMAGE ID가 같다.',
      ],
      lab: {
        commands: [
          { cmd: 'docker pull nginx:1.30-alpine', note: '올릴 이미지를 받아 둔다' },
          { cmd: 'docker tag nginx:1.30-alpine localhost:5001/web:1', note: '로컬 레지스트리 주소를 붙인 이름을 하나 더 단다' },
          {
            cmd: "docker images --format 'table {{.Repository}}\\t{{.Tag}}\\t{{.ID}}' | grep -E 'web|nginx'",
            note: '두 이름이 같은 이미지를 가리킨다',
            output: 'nginx                1.30-alpine   83cc137be609\nlocalhost:5001/web   1             83cc137be609',
          },
        ],
        check: '두 줄의 IMAGE ID가 같으면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'cli', to: 'store', kind: 'command', label: 'docker tag', description: '같은 이미지에 localhost:5001/web:1 이름을 붙인다', apply: { nodes: { store: { items: [{ id: 'n', label: 'nginx:1.30-alpine' }, { id: 'w', label: 'localhost:5001/web:1', tone: 'new' }] } } } },
        { id: 'e2', time: '0s', from: 'store', to: 'store', kind: 'control', label: '같은 ID', description: '레이어는 복사되지 않고 이름만 늘어난다' },
      ],
    },
    {
      id: 'push',
      title: 'push: 레이어를 올린다',
      detail: [
        'docker push는 이름의 앞부분을 보고 localhost:5001로 간다. 레지스트리에 없는 레이어만 올리고, 마지막에 매니페스트를 올려 태그 1에 연결한다.',
        'localhost 레지스트리는 HTTPS가 아니어도 된다. Docker는 localhost와 127.0.0.1을 insecure-registries 설정 없이 HTTP로 허용한다. 다른 주소의 레지스트리는 HTTPS가 필요하다.',
        'containerd 이미지 저장소는 멀티 플랫폼 이미지를 받아도 내 플랫폼(arm64) 것만 내려받는다. 그래서 push할 때 그 플랫폼 이미지만 올렸다는 안내가 나온다.',
      ],
      lab: {
        commands: [
          {
            cmd: 'docker push localhost:5001/web:1',
            note: '레이어 8개와 매니페스트를 올린다. 진행 중에는 Unavailable·Waiting 줄이 잠깐 보였다가 Pushed로 바뀐다. 레이어 ID와 다이제스트는 받은 이미지에 따라 다르다',
            output:
              'The push refers to repository [localhost:5001/web]\n733e3d14007f: Pushed\nbcebba4e813d: Pushed\n5d9331617dc5: Pushed\n1535ce22ad1d: Pushed\n704053a9fb4f: Pushed\nb90627b8f429: Pushed\n18d3ad9bbc5d: Pushed\na8748e061174: Pushed\n1: digest: sha256:5cb308c346c6d2bea51b7d4b71c2a60833d97925e5460a9eb18d656016aa9559 size: 2495\n\n Info -> Not all multiplatform-content is present and only the available single-platform image was pushed\n         sha256:83cc137be6094da4a311e2882a048eb15d463ff06250f4c05dd611d27468bdce -> sha256:5cb308c346c6d2bea51b7d4b71c2a60833d97925e5460a9eb18d656016aa9559',
          },
          {
            cmd: 'curl -s localhost:5001/v2/_catalog\ncurl -s localhost:5001/v2/web/tags/list',
            note: '저장소와 태그가 생겼는지 레지스트리 API로 본다',
            output: '{"repositories":["web"]}\n{"name":"web","tags":["1"]}',
          },
        ],
        check: '_catalog에 web, tags/list에 1이 보이면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'cli', to: 'dockerd', kind: 'command', label: 'docker push', description: '이름 앞부분 localhost:5001을 레지스트리 주소로 읽는다', apply: { nodes: { dockerd: { status: 'active' } } } },
        { id: 'e2', time: '0.2s', from: 'dockerd', to: 'registry', kind: 'data', label: '레이어 ×4', description: '레지스트리에 없는 레이어를 차례로 올린다', apply: { nodes: { registry: { status: 'active' } } } },
        { id: 'e3', time: '1s', from: 'registry', to: 'volume', kind: 'data', label: 'blob 저장', description: '레이어가 볼륨의 /var/lib/registry에 쌓인다' },
        {
          id: 'e4',
          time: '1.1s',
          from: 'dockerd',
          to: 'registry',
          kind: 'data',
          label: '매니페스트',
          description: '레이어 목록인 매니페스트를 올려 태그 1에 연결한다',
          apply: { nodes: { dockerd: { status: 'idle' }, registry: { status: 'running', items: [{ id: 'w', label: 'web:1 sha256:5cb3…', tone: 'new' }] } } },
        },
      ],
    },
    {
      id: 'pull',
      title: '지우고 다시 pull',
      detail: [
        '로컬에서 localhost:5001/web:1 이름을 지운 뒤 pull하면 레지스트리에서 받아 온다. 다른 맥이나 CI도 같은 이름으로 같은 이미지를 받는다.',
        '다이제스트(sha256:…)는 매니페스트 내용의 해시다. push할 때 본 다이제스트와 pull한 이미지의 다이제스트가 같으면 한 바이트도 다르지 않은 같은 이미지다. 태그는 옮겨 붙일 수 있지만 다이제스트는 바뀌지 않는다.',
      ],
      lab: {
        commands: [
          { cmd: 'docker image rm localhost:5001/web:1', note: '로컬의 이름표를 뗀다', output: 'Untagged: localhost:5001/web:1' },
          {
            cmd: 'docker pull localhost:5001/web:1',
            note: '레지스트리에서 다시 받는다',
            output: '1: Pulling from web\nDigest: sha256:5cb308c346c6d2bea51b7d4b71c2a60833d97925e5460a9eb18d656016aa9559\nStatus: Downloaded newer image for localhost:5001/web:1\nlocalhost:5001/web:1',
          },
          {
            cmd: 'docker images --digests localhost:5001/web',
            note: '다이제스트가 push 때와 같은지 본다. CREATED는 nginx 이미지가 만들어진 시각이다',
            output:
              'REPOSITORY           TAG       DIGEST                                                                    IMAGE ID       CREATED      SIZE\nlocalhost:5001/web   1         sha256:5cb308c346c6d2bea51b7d4b71c2a60833d97925e5460a9eb18d656016aa9559   5cb308c346c6   8 days ago   101MB',
          },
        ],
        check: 'pull의 Digest가 push 때 본 digest와 같으면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'cli', to: 'store', kind: 'command', label: 'image rm', description: '로컬에서 localhost:5001/web:1 이름을 뗀다', apply: { nodes: { store: { items: [{ id: 'n', label: 'nginx:1.30-alpine' }] } } } },
        { id: 'e2', time: '1s', from: 'dockerd', to: 'registry', kind: 'request', label: 'GET manifest', description: '태그 1의 매니페스트와 다이제스트를 묻는다', apply: { nodes: { dockerd: { status: 'active' } } } },
        { id: 'e3', time: '1.1s', from: 'registry', to: 'dockerd', kind: 'response', label: 'sha256:5cb3…', description: '같은 다이제스트의 매니페스트가 돌아온다' },
        {
          id: 'e4',
          time: '1.2s',
          from: 'dockerd',
          to: 'store',
          kind: 'data',
          label: '저장',
          description: '레이어는 이미 있으니 이름과 매니페스트만 다시 연결된다',
          apply: { nodes: { dockerd: { status: 'idle' }, store: { items: [{ id: 'n', label: 'nginx:1.30-alpine' }, { id: 'w', label: 'localhost:5001/web:1', tone: 'new' }] } } },
        },
      ],
    },
  ],
  summary: {
    points: [
      'registry:3을 컨테이너로 띄우면 내 맥에 레지스트리가 생긴다. 맥의 5000 포트는 AirPlay가 쓰는 경우가 많아 5001로 잇는다.',
      '이미지 이름의 앞부분이 레지스트리 주소다. 생략하면 docker.io다.',
      'docker tag는 이름만 늘리고, push는 없는 레이어와 매니페스트를 올린다.',
      'localhost 레지스트리는 설정 없이 HTTP로 쓸 수 있다.',
      '다이제스트가 같으면 같은 이미지다. 태그는 바뀔 수 있어도 다이제스트는 바뀌지 않는다.',
    ],
    commands: [
      'docker run -d --name registry -p 5001:5000 -v registry-data:/var/lib/registry registry:3',
      'docker tag IMAGE localhost:5001/NAME:TAG',
      'docker push localhost:5001/NAME:TAG',
      'curl -s localhost:5001/v2/_catalog',
      'docker images --digests',
    ],
  },
}

export default lesson
