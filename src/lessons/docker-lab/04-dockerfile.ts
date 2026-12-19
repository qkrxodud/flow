import type { Lesson } from '../types'

const INDEX = `<!doctype html>
<title>docker-lab</title>
<h1>hello from web:1</h1>
`

const DOCKERFILE = `FROM python:3.14-alpine
WORKDIR /app
COPY . .
RUN adduser -D web
USER web
EXPOSE 8000
CMD ["python", "-m", "http.server", "8000", "--directory", "site"]
`

const DOCKERIGNORE = `logs/
.git
*.md
Dockerfile
.dockerignore
`

const lesson: Lesson = {
  id: 'docker-lab-04-dockerfile',
  category: 'docker-lab',
  order: 4,
  section: 'Part2. 이미지 만들기',
  title: 'Dockerfile과 빌드 컨텍스트',
  subtitle: '정적 사이트를 Dockerfile로 이미지로 만들고, 빌드 컨텍스트와 .dockerignore가 이미지 크기를 어떻게 바꾸는지 보는 실습',
  related: ['docker-dockerfile-build', 'docker-image-container'],
  lab: {
    prerequisites: ['01장에서 확인한 Docker Desktop', '맥의 8000 포트가 비어 있을 것'],
    cleanup: ['docker rm -f web 2>/dev/null', 'docker rmi web:1 2>/dev/null', 'rm -rf ~/docker-lab/04-dockerfile/logs'],
  },
  intro: {
    problem: '작은 웹 페이지 하나를 이미지로 만들었는데 300MB 가까이 된다. 빌드도 시작하기 전에 몇 초씩 멈춘다. 로그 파일과 테스트 데이터가 이미지 안에 함께 들어간 줄 모른다.',
    why: [
      'docker build는 Dockerfile과 함께 빌드 컨텍스트, 보통 현재 폴더 전체를 BuildKit에 보낸다. COPY . .은 그 컨텍스트를 통째로 이미지에 넣는다.',
      '.dockerignore에 적은 경로는 컨텍스트에서 빠진다. 보내는 양이 줄어 빌드가 빨라지고, 이미지에 필요 없는 파일과 비밀이 들어가지 않는다.',
      '이 장은 Docker Engine 29.10.2에 들어 있는 BuildKit과 python:3.14-alpine 이미지로 실습한다.',
    ],
    goals: [
      'FROM, WORKDIR, COPY, RUN, USER, EXPOSE, CMD로 Dockerfile을 쓴다',
      '200MB짜리 로그가 컨텍스트와 이미지에 들어가는 것을 본다',
      '.dockerignore로 컨텍스트를 줄여 이미지 크기를 비교한다',
      '만든 이미지로 컨테이너를 띄워 비root 사용자로 도는지 확인한다',
    ],
  },
  nodes: [
    { id: 'folder', label: '04-dockerfile/', kind: 'file', x: 130, y: 130, w: 240, h: 130, sublabel: '빌드 컨텍스트', items: [{ id: 'site', label: 'site/' }, { id: 'df', label: 'Dockerfile' }] },
    { id: 'ignore', label: '.dockerignore', kind: 'file', x: 130, y: 330, w: 240, sublabel: '아직 없음', status: 'removed' },
    { id: 'cli', label: 'docker build', kind: 'client', x: 130, y: 510, w: 240, sublabel: '-t web:1 .' },
    { id: 'buildkit', label: 'BuildKit', kind: 'daemon', x: 470, y: 330, w: 220, sublabel: '엔진 안 빌더' },
    { id: 'base', label: 'python:3.14', kind: 'image', x: 470, y: 120, w: 220, sublabel: 'alpine 베이스' },
    { id: 'image', label: 'web:1', kind: 'image', x: 800, y: 200, w: 260, h: 150, sublabel: '아직 없음', status: 'removed', items: [] },
    { id: 'container', label: 'web', kind: 'container', x: 800, y: 470, w: 260, sublabel: 'USER web · 8000', status: 'removed' },
  ],
  edges: [
    { id: 'folder-cli', from: 'folder', to: 'cli', dashed: true },
    { id: 'ignore-cli', from: 'ignore', to: 'cli', dashed: true },
    { id: 'cli-buildkit', from: 'cli', to: 'buildkit', label: '컨텍스트' },
    { id: 'base-buildkit', from: 'base', to: 'buildkit' },
    { id: 'buildkit-image', from: 'buildkit', to: 'image' },
    { id: 'image-container', from: 'image', to: 'container' },
  ],
  steps: [
    {
      id: 'files',
      title: '사이트와 Dockerfile 쓰기',
      detail: [
        'FROM은 베이스 이미지다. WORKDIR은 이후 명령이 실행될 폴더를 정하고 없으면 만든다. COPY . .은 컨텍스트의 파일을 WORKDIR로 복사한다.',
        'RUN은 빌드 중에 명령을 실행해 그 결과를 레이어로 남긴다. 여기서는 web 사용자를 만든다. USER 이후의 명령과 컨테이너 프로세스는 그 사용자로 돈다.',
        'EXPOSE는 이 컨테이너가 8000을 쓴다는 문서일 뿐 포트를 열지 않는다. CMD는 컨테이너가 시작할 때 실행할 명령이다. 배열 형식으로 쓰면 셸을 거치지 않아 신호가 프로세스에 바로 간다.',
      ],
      lab: {
        files: [
          { path: 'site/index.html', lang: 'text', content: INDEX },
          { path: 'Dockerfile', lang: 'dockerfile', content: DOCKERFILE },
        ],
        commands: [
          { cmd: 'mkdir -p ~/docker-lab/04-dockerfile/site && cd ~/docker-lab/04-dockerfile', note: '이 장의 폴더를 만들고 들어간다. 위 두 파일을 저장한다' },
          { cmd: 'find . -type f | sort', note: '파일 두 개가 제자리에 있는지 본다', output: './Dockerfile\n./site/index.html' },
        ],
        check: 'Dockerfile과 site/index.html이 보이면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'folder', to: 'folder', kind: 'data', label: 'site/ · Dockerfile', description: '컨텍스트가 될 폴더에 사이트와 Dockerfile을 둔다', apply: { nodes: { folder: { status: 'active' } } } },
        { id: 'e2', time: '1s', from: 'folder', to: 'cli', kind: 'data', label: '현재 폴더', description: '다음 단계의 docker build는 이 폴더를 컨텍스트로 쓴다', apply: { nodes: { folder: { status: 'idle' } } } },
      ],
    },
    {
      id: 'big-context',
      title: '큰 파일이 섞인 컨텍스트로 빌드',
      detail: [
        '개발하다 보면 폴더에 로그나 데이터 파일이 쌓인다. 200MB짜리 로그를 만들고 빌드해 본다.',
        'BuildKit 출력의 load build context 줄에 transferring context: 209.77MB가 보인다. CLI가 폴더 전체를 빌더로 보낸 것이다. COPY . .이 그것을 그대로 이미지에 넣어 이미지가 287MB가 된다.',
      ],
      lab: {
        commands: [
          { cmd: 'mkdir -p logs && dd if=/dev/zero of=logs/debug.log bs=1m count=200', note: '200MB짜리 가짜 로그를 만든다', output: '200+0 records in\n200+0 records out\n209715200 bytes transferred in 0.109447 secs (1916134750 bytes/sec)' },
          {
            cmd: 'docker build --progress=plain -t web:1 . 2>&1 | grep -E "transferring context|\\[[0-9]/4\\]"',
            note: '빌드하면서 컨텍스트 크기와 단계만 골라 본다. 시간과 다이제스트는 다르다',
            output: '#3 transferring context: 2B done\n#4 [1/4] FROM docker.io/library/python:3.14-alpine@sha256:9d944bbb…\n#5 [2/4] WORKDIR /app\n#6 transferring context: 209.77MB 2.9s done\n#7 [3/4] COPY . .\n#8 [4/4] RUN adduser -D web',
          },
          { cmd: 'docker image ls web', note: '이미지 크기를 본다', output: 'REPOSITORY   TAG       IMAGE ID       CREATED         SIZE\nweb          1         435c01d62393   9 seconds ago   287MB' },
        ],
        check: 'transferring context가 200MB 넘게, 이미지가 280MB 넘게 나오면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'cli', to: 'buildkit', kind: 'data', label: '209.77MB', description: 'CLI가 폴더 전체를 빌드 컨텍스트로 BuildKit에 보낸다', apply: { nodes: { folder: { items: [{ id: 'site', label: 'site/' }, { id: 'df', label: 'Dockerfile' }, { id: 'logs', label: 'logs/ 200MB', tone: 'warn' }] }, buildkit: { status: 'active' } } } },
        { id: 'e2', time: '0.5s', from: 'base', to: 'buildkit', kind: 'data', label: 'FROM', description: '베이스 이미지 python:3.14-alpine의 레이어를 가져온다' },
        {
          id: 'e3',
          time: '3.5s',
          from: 'buildkit',
          to: 'image',
          kind: 'data',
          label: 'COPY . .',
          description: '컨텍스트 전체가 레이어 하나로 들어가 이미지가 287MB가 된다',
          apply: {
            nodes: {
              buildkit: { status: 'idle' },
              image: { status: 'idle', sublabel: '287MB', items: [{ id: 'copy', label: 'COPY . . 200MB+', tone: 'warn' }, { id: 'run', label: 'RUN adduser' }, { id: 'base', label: 'python:3.14-alpine' }] },
            },
          },
        },
      ],
    },
    {
      id: 'dockerignore',
      title: '.dockerignore로 컨텍스트 줄이기',
      detail: [
        '.dockerignore는 컨텍스트에서 뺄 경로를 .gitignore와 비슷한 패턴으로 적는다. 로그 폴더, .git, 문서, Dockerfile 자신을 뺀다.',
        '다시 빌드하면 보내는 컨텍스트가 바이트 단위로 줄고, 이미지는 베이스와 사이트만 담아 77.3MB가 된다. BuildKit은 지난번에 보낸 파일과 달라진 것만 보내므로 두 번째부터는 숫자가 더 작게 나올 수 있다.',
      ],
      note: '.env나 인증서 같은 비밀 파일도 .dockerignore에 넣어 이미지에 들어가지 않게 한다.',
      lab: {
        files: [{ path: '.dockerignore', lang: 'text', content: DOCKERIGNORE }],
        commands: [
          {
            cmd: 'docker build --progress=plain -t web:1 . 2>&1 | grep "transferring context"',
            note: '.dockerignore를 저장한 뒤 다시 빌드한다',
            output: '#3 transferring context: 81B done\n#5 transferring context: 60B 0.0s done',
          },
          { cmd: 'docker image ls web', note: '크기가 크게 줄었다', output: 'REPOSITORY   TAG       IMAGE ID       CREATED                  SIZE\nweb          1         446a6e504dda   Less than a second ago   77.3MB' },
          {
            cmd: 'docker run --rm web:1 ls /app',
            note: '이미지 안에는 site만 들어 있다',
            output: 'site',
          },
        ],
        check: '이미지가 80MB 아래로 줄고 /app에 site만 있으면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'ignore', to: 'cli', kind: 'data', label: 'logs/ 제외', description: 'CLI가 .dockerignore를 읽고 logs/, Dockerfile 등을 컨텍스트에서 뺀다', apply: { nodes: { ignore: { status: 'idle', sublabel: 'logs/ .git *.md' } } } },
        { id: 'e2', time: '0.1s', from: 'cli', to: 'buildkit', kind: 'data', label: '60B', description: '바뀐 것만 아주 작게 보낸다', apply: { nodes: { buildkit: { status: 'active' } } } },
        {
          id: 'e3',
          time: '1s',
          from: 'buildkit',
          to: 'image',
          kind: 'data',
          label: '77.3MB',
          description: '사이트만 담긴 COPY 레이어로 새 이미지를 만든다',
          apply: { nodes: { buildkit: { status: 'idle' }, image: { sublabel: '77.3MB', items: [{ id: 'copy', label: 'COPY . . (site/)', tone: 'new' }, { id: 'run', label: 'RUN adduser' }, { id: 'base', label: 'python:3.14-alpine' }] } } },
        },
      ],
    },
    {
      id: 'run',
      title: '컨테이너로 띄워 확인',
      detail: [
        'EXPOSE는 포트를 열지 않으므로 -p로 매핑해야 맥에서 닿는다. 브라우저나 curl로 localhost:8000을 열면 index.html이 보인다.',
        'USER web으로 바꿨으므로 컨테이너 프로세스는 root가 아니다. 컨테이너가 뚫려도 할 수 있는 일이 줄어든다. 15장에서 다시 다룬다.',
      ],
      lab: {
        commands: [
          { cmd: 'docker run -d --name web -p 8000:8000 web:1', note: '만든 이미지로 컨테이너를 띄운다' },
          { cmd: 'curl -s localhost:8000', note: '사이트를 연다', output: '<!doctype html>\n<title>docker-lab</title>\n<h1>hello from web:1</h1>' },
          { cmd: 'docker exec web whoami', note: '컨테이너 프로세스의 사용자를 본다', output: 'web' },
          { cmd: 'docker logs web', note: 'http.server의 접근 로그를 본다', output: '192.168.65.1 - - [18/Dec/2026 10:45:05] "GET / HTTP/1.1" 200 -' },
        ],
        check: 'hello from web:1이 보이고 whoami가 web이면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'image', to: 'container', kind: 'command', label: 'run -p 8000', description: 'web:1로 컨테이너를 만들고 CMD의 http.server를 web 사용자로 띄운다', apply: { nodes: { container: { status: 'running' } } } },
        { id: 'e2', time: '1s', from: 'cli', to: 'container', kind: 'request', label: 'GET /', description: '맥의 8000으로 온 요청이 컨테이너의 http.server에 닿는다' },
        { id: 'e3', time: '1s', from: 'container', to: 'cli', kind: 'response', label: '200', description: 'site/index.html을 돌려준다' },
      ],
    },
  ],
  summary: {
    points: [
      'docker build는 Dockerfile과 함께 빌드 컨텍스트(보통 현재 폴더)를 BuildKit에 보낸다.',
      'COPY . .은 컨텍스트 전체를 레이어 하나로 넣는다. 큰 파일이 섞이면 이미지가 그만큼 커진다.',
      '.dockerignore로 로그, .git, 비밀 파일을 컨텍스트에서 뺀다.',
      'EXPOSE는 문서일 뿐이고, 맥에서 닿으려면 docker run -p로 매핑한다.',
      'USER로 비root 사용자를 쓰고, CMD는 배열 형식으로 쓴다.',
    ],
    commands: ['docker build -t web:1 .', 'docker build --progress=plain -t web:1 .', 'docker image ls web', 'docker run -d --name web -p 8000:8000 web:1'],
  },
}

export default lesson
