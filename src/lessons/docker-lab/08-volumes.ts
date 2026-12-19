import type { Lesson } from '../types'

const lesson: Lesson = {
  id: 'docker-lab-08-volumes',
  category: 'docker-lab',
  order: 8,
  section: 'Part3. 데이터와 네트워크',
  title: '볼륨과 바인드 마운트',
  subtitle: '이름 있는 볼륨으로 컨테이너가 지워져도 데이터를 남기고, 맥 폴더를 바인드 마운트해 고친 파일을 바로 보여 주는 실습',
  related: ['docker-volume', 'docker-image-container', 'docker-compose'],
  lab: {
    prerequisites: ['Docker Desktop 4.103.0 실행 중 (01장)', '02장의 docker run, exec, rm', '맥의 8080 포트가 비어 있을 것 (쓰이고 있으면 -p 18080:80처럼 바꾼다)'],
    cleanup: ['docker rm -f web', 'docker volume rm notes'],
  },
  intro: {
    problem: '컨테이너 안에 쓴 파일은 컨테이너의 쓰기 레이어에 있다. 컨테이너를 지우면 함께 사라진다. 이미지를 새 버전으로 바꿀 때마다 컨테이너를 지우고 다시 만드니 DB 데이터나 업로드 파일을 컨테이너 안에 두면 안 된다.',
    why: [
      '볼륨은 컨테이너 바깥에 데이터를 두는 방법이다. 이름 있는 볼륨은 Docker가 관리하는 저장소이고, 바인드 마운트는 내 맥의 폴더를 그대로 컨테이너에 연결한다. tmpfs는 디스크에 쓰지 않고 메모리에만 둔다.',
      '이 장은 Docker Desktop 4.103.0(Docker Engine 29.10.2)에서 busybox:1.38과 nginx:1.30-alpine으로 실습한다. Docker Desktop은 리눅스 가상 머신 안에서 엔진을 돌리므로, 이름 있는 볼륨의 실제 위치는 맥이 아니라 그 가상 머신 안이다.',
    ],
    goals: [
      '이름 있는 볼륨을 만들고 실제 위치를 본다',
      '컨테이너를 지워도 볼륨의 데이터가 남는 것을 본다',
      '맥 폴더를 바인드 마운트해 고친 파일을 바로 서비스한다',
      ':ro로 컨테이너가 파일을 고치지 못하게 막는다',
      'tmpfs로 메모리에만 쓰는 공간을 만든다',
    ],
  },
  nodes: [
    { id: 'mac', label: '내 맥 site/', kind: 'file', x: 140, y: 110, w: 220, sublabel: 'index.html' },
    { id: 'vm', label: 'Docker VM', kind: 'host', x: 140, y: 330, w: 220, sublabel: '/var/lib/docker' },
    { id: 'volume', label: 'notes 볼륨', kind: 'volume', x: 500, y: 330, w: 240, h: 100, sublabel: '이름 있는 볼륨', status: 'removed', items: [] },
    { id: 'tmpfs', label: 'tmpfs', kind: 'volume', x: 500, y: 520, w: 240, sublabel: '메모리 16MB', status: 'removed' },
    { id: 'web', label: 'web (nginx)', kind: 'container', x: 850, y: 110, w: 220, sublabel: ':ro 바인드', status: 'removed' },
    { id: 'box', label: 'busybox', kind: 'container', x: 850, y: 330, w: 220, sublabel: '--rm 일회용', status: 'removed' },
    { id: 'tmp', label: 'tmp 컨테이너', kind: 'container', x: 850, y: 520, w: 220, sublabel: '--mount tmpfs', status: 'removed' },
  ],
  edges: [
    { id: 'mac-web', from: 'mac', to: 'web', label: '바인드 마운트' },
    { id: 'vm-volume', from: 'vm', to: 'volume', dashed: true },
    { id: 'volume-box', from: 'volume', to: 'box' },
    { id: 'tmpfs-tmp', from: 'tmpfs', to: 'tmp' },
  ],
  steps: [
    {
      id: 'create',
      title: '이름 있는 볼륨 만들기',
      detail: [
        'docker volume create로 볼륨을 만든다. 드라이버는 local이고, 데이터는 엔진이 도는 리눅스의 /var/lib/docker/volumes/이름/_data에 쌓인다.',
        'Docker Desktop에서는 이 경로가 가상 머신 안에 있다. 맥의 Finder로는 보이지 않고, 컨테이너에 마운트해서 다룬다.',
      ],
      lab: {
        commands: [
          { cmd: 'mkdir -p ~/docker-lab/08-volumes && cd ~/docker-lab/08-volumes', note: '이 장의 폴더를 만들고 들어간다' },
          { cmd: 'docker volume create notes', note: '볼륨 notes를 만든다', output: 'notes' },
          {
            cmd: 'docker volume inspect notes',
            note: '드라이버와 실제 위치(Mountpoint)를 본다. 시각은 매번 다르다',
            output:
              '[\n    {\n        "CreatedAt": "2026-12-18T10:45:21Z",\n        "Driver": "local",\n        "Labels": null,\n        "Mountpoint": "/var/lib/docker/volumes/notes/_data",\n        "Name": "notes",\n        "Options": null,\n        "Scope": "local"\n    }\n]',
          },
        ],
        check: 'Mountpoint가 /var/lib/docker/volumes/notes/_data면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'vm', to: 'volume', kind: 'command', label: 'volume create', description: 'VM 안 /var/lib/docker/volumes/notes/_data에 저장소를 만든다', apply: { nodes: { volume: { status: 'idle' } } } },
        { id: 'e2', time: '0s', from: 'volume', to: 'vm', kind: 'response', label: 'Mountpoint', description: 'inspect가 드라이버 local과 위치를 알려 준다' },
      ],
    },
    {
      id: 'persist',
      title: '컨테이너가 지워져도 남는다',
      detail: [
        '-v 볼륨이름:경로로 볼륨을 컨테이너에 마운트한다. --rm을 붙인 컨테이너는 끝나자마자 지워진다.',
        '첫 컨테이너가 쓴 파일을 두 번째 컨테이너가 그대로 읽는다. 데이터는 컨테이너가 아니라 볼륨에 있기 때문이다.',
      ],
      lab: {
        commands: [
          {
            cmd: 'docker run --rm -v notes:/data busybox:1.38 sh -c \'echo "first note" > /data/note.txt && ls -l /data\'',
            note: '볼륨에 파일을 쓰고 컨테이너는 바로 지워진다',
            output: 'total 4\n-rw-r--r--    1 root     root            11 Dec 18 10:45 note.txt',
          },
          { cmd: 'docker run --rm -v notes:/data busybox:1.38 cat /data/note.txt', note: '새 컨테이너에서 같은 볼륨을 읽는다', output: 'first note' },
        ],
        check: '두 번째 컨테이너가 first note를 출력하면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'box', to: 'volume', kind: 'data', label: 'note.txt', description: '첫 컨테이너가 /data/note.txt를 쓴다', apply: { nodes: { box: { status: 'running' }, volume: { items: [{ id: 'n', label: 'note.txt', tone: 'new' }] } } } },
        { id: 'e2', time: '1s', from: 'box', to: 'box', kind: 'control', label: '--rm', description: '컨테이너가 끝나며 지워진다', apply: { nodes: { box: { status: 'removed' } } } },
        { id: 'e3', time: '2s', from: 'volume', to: 'box', kind: 'data', label: 'cat', description: '새 컨테이너가 같은 볼륨에서 파일을 읽는다', apply: { nodes: { box: { status: 'running' }, volume: { items: [{ id: 'n', label: 'note.txt' }] } } } },
      ],
    },
    {
      id: 'bind',
      title: '맥 폴더를 바인드 마운트',
      detail: [
        '바인드 마운트는 -v에 절대 경로를 준다. "$PWD/site"처럼 쓰면 지금 폴더의 site가 컨테이너의 /usr/share/nginx/html에 그대로 보인다.',
        '끝에 :ro를 붙이면 읽기 전용이다. nginx는 파일을 읽기만 하면 되므로 읽기 전용으로 두는 편이 안전하다.',
      ],
      lab: {
        files: [{ path: 'site/index.html', lang: 'text', content: '<h1>v1 from my mac</h1>\n' }],
        commands: [
          {
            cmd: 'docker run -d --name web -p 8080:80 -v "$PWD/site":/usr/share/nginx/html:ro nginx:1.30-alpine',
            note: 'site 폴더를 nginx 문서 폴더로 연결한다',
          },
          { cmd: 'curl -s localhost:8080', note: '맥에 있는 파일이 서비스된다', output: '<h1>v1 from my mac</h1>' },
        ],
        check: 'curl이 v1 from my mac을 돌려주면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'mac', to: 'web', kind: 'data', label: '-v site:ro', description: '맥의 site 폴더가 컨테이너 안 문서 폴더로 보인다', apply: { nodes: { box: { status: 'removed' }, web: { status: 'running' } } } },
        { id: 'e2', time: '1s', from: 'web', to: 'mac', kind: 'response', label: 'v1', description: 'nginx가 맥의 index.html을 그대로 보낸다' },
      ],
    },
    {
      id: 'edit',
      title: '고치면 바로 보이고, :ro는 못 고친다',
      detail: [
        '맥에서 파일을 고치면 컨테이너를 다시 만들지 않아도 바뀐 내용이 나간다. 같은 파일을 보고 있기 때문이다. Docker Desktop의 파일 공유를 거치므로 반영에 잠깐 걸릴 수 있다.',
        '컨테이너 안에서 쓰려고 하면 Read-only file system으로 실패한다. inspect의 Mounts에서 RW가 false인 것으로도 확인할 수 있다.',
      ],
      lab: {
        commands: [
          { cmd: "echo '<h1>v2 edited on mac</h1>' > site/index.html\nsleep 1\ncurl -s localhost:8080", note: '맥에서 파일을 고치고 다시 요청한다', output: '<h1>v2 edited on mac</h1>' },
          {
            cmd: "docker exec web sh -c 'echo hack > /usr/share/nginx/html/index.html'",
            note: '컨테이너 안에서 고치려고 해 본다',
            output: "sh: can't create /usr/share/nginx/html/index.html: Read-only file system",
          },
          {
            cmd: "docker inspect web --format '{{range .Mounts}}{{.Type}} {{.Destination}} RW={{.RW}}{{end}}'",
            note: '마운트 종류와 쓰기 가능 여부를 본다',
            output: 'bind /usr/share/nginx/html RW=false',
          },
        ],
        check: 'v2가 보이고 컨테이너 안 쓰기는 Read-only file system으로 실패하면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'mac', to: 'mac', kind: 'data', label: 'v2 저장', description: '맥에서 index.html을 고친다', apply: { nodes: { mac: { status: 'active', sublabel: 'index.html (v2)' } } } },
        { id: 'e2', time: '1s', from: 'mac', to: 'web', kind: 'data', label: '파일 공유', description: '같은 파일이므로 nginx가 바로 v2를 보낸다', apply: { nodes: { mac: { status: 'idle' } } } },
        { id: 'e3', time: '2s', from: 'web', to: 'mac', kind: 'error', label: 'Read-only', description: ':ro라서 컨테이너 쪽 쓰기는 거절된다' },
      ],
    },
    {
      id: 'tmpfs',
      title: 'tmpfs: 메모리에만 쓰기',
      detail: [
        'tmpfs 마운트는 디스크가 아니라 메모리에 파일을 둔다. 컨테이너가 멈추면 내용이 사라진다. 비밀 토큰이나 잠깐 쓰는 캐시처럼 디스크에 남기면 안 되는 데이터에 쓴다.',
        '--mount type=tmpfs에 tmpfs-size로 크기를 제한한다. --mount는 -v보다 길지만 옵션 이름이 드러나 읽기 쉽다.',
      ],
      lab: {
        commands: [
          {
            cmd: "docker run --rm --mount type=tmpfs,destination=/scratch,tmpfs-size=16m busybox:1.38 sh -c 'df -h /scratch; echo temp > /scratch/a; ls /scratch'",
            note: '16MB짜리 메모리 파일 시스템을 붙이고 파일을 써 본다',
            output: 'Filesystem                Size      Used Available Use% Mounted on\ntmpfs                    16.0M         0     16.0M   0% /scratch\na',
          },
        ],
        check: 'Filesystem이 tmpfs이고 Size가 16.0M이면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'tmpfs', to: 'tmp', kind: 'data', label: 'type=tmpfs', description: '메모리 16MB를 /scratch로 붙인다', apply: { nodes: { tmpfs: { status: 'idle' }, tmp: { status: 'running' } } } },
        { id: 'e2', time: '1s', from: 'tmp', to: 'tmp', kind: 'control', label: '사라짐', description: '컨테이너가 끝나면 /scratch의 내용도 사라진다', apply: { nodes: { tmpfs: { status: 'removed' }, tmp: { status: 'removed' } } } },
      ],
    },
    {
      id: 'remove',
      title: '볼륨 정리',
      detail: [
        '볼륨은 컨테이너를 지워도 남으므로 직접 지워야 한다. docker volume ls로 목록을 보고 docker volume rm으로 지운다.',
        '쓰는 컨테이너가 있는 볼륨은 지워지지 않는다. 바인드 마운트한 맥 폴더는 Docker가 관리하지 않으므로 컨테이너를 지워도 그대로 있다.',
      ],
      lab: {
        commands: [
          { cmd: 'docker rm -f web', note: 'nginx 컨테이너를 지운다. site 폴더는 맥에 그대로 남는다', output: 'web' },
          { cmd: 'docker volume ls --filter name=notes', note: '볼륨이 아직 있는지 본다', output: 'DRIVER    VOLUME NAME\nlocal     notes' },
          { cmd: 'docker volume rm notes', note: '볼륨을 지운다. 안의 note.txt도 함께 지워진다', output: 'notes' },
        ],
        check: 'docker volume ls --filter name=notes에 제목 줄만 남으면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'web', to: 'web', kind: 'command', label: 'rm -f', description: '컨테이너를 지워도 맥의 site 폴더는 남는다', apply: { nodes: { web: { status: 'removed' } } } },
        { id: 'e2', time: '1s', from: 'vm', to: 'volume', kind: 'command', label: 'volume rm', description: 'VM 안의 볼륨 데이터를 지운다', apply: { nodes: { volume: { status: 'removed', items: [] } } } },
      ],
    },
  ],
  summary: {
    points: [
      '컨테이너의 쓰기 레이어는 컨테이너와 함께 사라지므로, 남길 데이터는 볼륨에 둔다.',
      '이름 있는 볼륨은 Docker가 관리하고, Docker Desktop에서는 VM 안 /var/lib/docker/volumes에 있다.',
      '바인드 마운트는 맥 폴더를 그대로 연결해, 맥에서 고친 파일이 컨테이너에 바로 보인다.',
      ':ro는 읽기 전용, tmpfs는 메모리에만 쓰는 마운트다.',
      '볼륨은 docker volume rm으로 직접 지운다.',
    ],
    commands: [
      'docker volume create notes',
      'docker run -v notes:/data busybox:1.38 ...',
      'docker run -v "$PWD/site":/usr/share/nginx/html:ro nginx:1.30-alpine',
      'docker run --mount type=tmpfs,destination=/scratch,tmpfs-size=16m ...',
      'docker volume rm notes',
    ],
  },
}

export default lesson
