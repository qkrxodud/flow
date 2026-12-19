import type { Lesson } from '../types'

const APP = `from flask import Flask

app = Flask(__name__)


@app.get("/")
def index():
    return "hello v1\\n"
`

const SLOW = `FROM python:3.14-alpine
WORKDIR /app
COPY . .
RUN pip install --no-cache-dir -r requirements.txt
CMD ["flask", "--app", "app", "run", "--host", "0.0.0.0", "--port", "8000"]
`

const FAST = `FROM python:3.14-alpine
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
CMD ["flask", "--app", "app", "run", "--host", "0.0.0.0", "--port", "8000"]
`

const CACHE_MOUNT = `# syntax=docker/dockerfile:1
FROM python:3.14-alpine
WORKDIR /app
COPY requirements.txt .
RUN --mount=type=cache,target=/root/.cache/pip pip install -r requirements.txt
COPY . .
CMD ["flask", "--app", "app", "run", "--host", "0.0.0.0", "--port", "8000"]
`

const steps5 = (copyReq: 'new' | 'cached', pip: 'new' | 'cached', copyAll: 'new' | 'cached') => [
  { id: 'from', label: 'FROM python', tone: 'cached' as const },
  { id: 'workdir', label: 'WORKDIR /app', tone: 'cached' as const },
  { id: 'req', label: 'COPY requirements', tone: copyReq },
  { id: 'pip', label: 'RUN pip install', tone: pip },
  { id: 'copy', label: 'COPY . .', tone: copyAll },
]

const lesson: Lesson = {
  id: 'docker-lab-05-layer-cache',
  category: 'docker-lab',
  order: 5,
  section: 'Part2. 이미지 만들기',
  title: '레이어 캐시와 명령 순서',
  subtitle: '코드 한 줄을 고쳤을 뿐인데 의존성 설치가 다시 도는 이유와, 명령 순서를 바꿔 캐시를 살리는 방법을 BuildKit 출력으로 확인하는 실습',
  related: ['docker-dockerfile-build', 'docker-multistage-build'],
  lab: {
    prerequisites: ['01장에서 확인한 Docker Desktop', '04장에서 익힌 docker build와 .dockerignore'],
    cleanup: ['docker rm -f app 2>/dev/null', 'docker rmi app:slow app:fast app:cache 2>/dev/null'],
  },
  intro: {
    problem: 'app.py에 글자 하나를 고치고 빌드했는데 pip install이 처음부터 다시 돈다. 의존성이 많은 프로젝트에서는 빌드 한 번에 몇 분씩 날아간다.',
    why: [
      'BuildKit은 Dockerfile 명령마다 결과를 캐시해 둔다. 명령과 그 입력이 지난번과 같으면 다시 실행하지 않고 CACHED로 넘어간다. COPY의 입력은 복사할 파일의 내용이다.',
      '한 단계의 캐시가 깨지면 그 뒤 단계는 모두 다시 실행된다. 그래서 자주 바뀌지 않는 것(의존성 목록)을 먼저, 자주 바뀌는 것(소스 코드)을 나중에 복사한다.',
      '이 장은 Docker Engine 29.10.2의 BuildKit, python:3.14-alpine, Flask 3.1.3으로 실습한다.',
    ],
    goals: [
      'BuildKit 출력에서 CACHED와 다시 실행된 단계를 구분한다',
      'COPY . .을 먼저 하면 코드만 바꿔도 pip install이 다시 도는 것을 본다',
      'requirements.txt를 먼저 복사해 캐시를 살린다',
      '--no-cache와 캐시 마운트의 쓰임을 안다',
    ],
  },
  nodes: [
    { id: 'src', label: '소스 폴더', kind: 'file', x: 130, y: 110, w: 240, h: 110, sublabel: '05-layer-cache/', items: [{ id: 'req', label: 'requirements.txt' }, { id: 'app', label: 'app.py v1' }] },
    { id: 'dockerfile', label: 'Dockerfile', kind: 'file', x: 130, y: 330, w: 240, sublabel: 'COPY . . 먼저' },
    { id: 'cli', label: 'docker build', kind: 'client', x: 130, y: 520, w: 240 },
    { id: 'buildkit', label: 'BuildKit', kind: 'daemon', x: 460, y: 330, w: 220, sublabel: '단계마다 캐시 확인' },
    { id: 'cache', label: '빌드 캐시', kind: 'cache', x: 460, y: 110, w: 220, sublabel: '단계별 결과' },
    { id: 'image', label: 'app 이미지', kind: 'image', x: 800, y: 300, w: 280, h: 230, sublabel: '아직 없음', status: 'removed', items: [] },
  ],
  edges: [
    { id: 'src-cli', from: 'src', to: 'cli', dashed: true },
    { id: 'dockerfile-cli', from: 'dockerfile', to: 'cli', dashed: true },
    { id: 'cli-buildkit', from: 'cli', to: 'buildkit' },
    { id: 'cache-buildkit', from: 'cache', to: 'buildkit', dashed: true },
    { id: 'buildkit-image', from: 'buildkit', to: 'image' },
  ],
  steps: [
    {
      id: 'slow-first',
      title: 'COPY . .을 먼저 둔 Dockerfile',
      detail: [
        '흔히 처음 쓰는 모양이다. 소스 전체를 복사한 뒤 pip install을 한다. 첫 빌드는 캐시가 없으니 모든 단계가 실행된다.',
        '--progress=plain을 주면 단계마다 CACHED인지, 몇 초 걸렸는지 한 줄씩 보인다. 같은 명령으로 한 번 더 빌드하면 모든 단계가 CACHED다.',
      ],
      lab: {
        files: [
          { path: 'requirements.txt', lang: 'text', content: 'flask==3.1.3\n' },
          { path: 'app.py', lang: 'text', content: APP },
          { path: 'Dockerfile.slow', lang: 'dockerfile', content: SLOW },
          { path: '.dockerignore', lang: 'text', content: 'Dockerfile*\n.dockerignore\n' },
        ],
        commands: [
          { cmd: 'mkdir -p ~/docker-lab/05-layer-cache && cd ~/docker-lab/05-layer-cache', note: '이 장의 폴더를 만들고 위 네 파일을 저장한다' },
          {
            cmd: 'docker build --progress=plain -f Dockerfile.slow -t app:slow . 2>&1 | grep -E "^#[0-9]+ (\\[[0-9]/4\\]|CACHED|DONE)"',
            note: '첫 빌드다. pip install이 몇 초 걸린다. 시간은 다르다. 실제로는 #1–#4 준비 단계와 내보내기의 DONE 줄도 함께 잡히는데 예시에서는 줄였다',
            output: '#4 [1/4] FROM docker.io/library/python:3.14-alpine@sha256:9d944bbb…\n#6 [2/4] WORKDIR /app\n#7 [3/4] COPY . .\n#7 DONE 0.0s\n#8 [4/4] RUN pip install --no-cache-dir -r requirements.txt\n#8 DONE 3.3s',
          },
          {
            cmd: 'docker build --progress=plain -f Dockerfile.slow -t app:slow . 2>&1 | grep -E "^#[0-9]+ (\\[[0-9]/4\\]|CACHED)"',
            note: '아무것도 바꾸지 않고 다시 빌드한다',
            output: '#4 [1/4] FROM docker.io/library/python:3.14-alpine@sha256:9d944bbb…\n#6 [3/4] COPY . .\n#6 CACHED\n#7 [2/4] WORKDIR /app\n#7 CACHED\n#8 [4/4] RUN pip install --no-cache-dir -r requirements.txt\n#8 CACHED',
          },
        ],
        check: '두 번째 빌드에서 COPY와 RUN pip install이 모두 CACHED면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'cli', to: 'buildkit', kind: 'command', label: 'build', description: 'Dockerfile.slow와 컨텍스트를 BuildKit에 보낸다', apply: { nodes: { buildkit: { status: 'active' } } } },
        { id: 'e2', time: '0.1s', from: 'buildkit', to: 'cache', kind: 'request', label: '캐시 확인', description: '처음이라 캐시가 없어 모든 단계를 실행한다' },
        {
          id: 'e3',
          time: '3.5s',
          from: 'buildkit',
          to: 'image',
          kind: 'data',
          label: '4단계 실행',
          description: 'COPY . .과 pip install까지 모두 새로 만든다',
          apply: {
            nodes: {
              image: { status: 'idle', sublabel: 'app:slow', items: [{ id: 'from', label: 'FROM python', tone: 'cached' }, { id: 'workdir', label: 'WORKDIR /app', tone: 'cached' }, { id: 'copy', label: 'COPY . .', tone: 'new' }, { id: 'pip', label: 'RUN pip install', tone: 'new' }] },
              cache: { sublabel: '4단계 저장됨' },
            },
          },
        },
        { id: 'e4', time: '10s', from: 'cache', to: 'buildkit', kind: 'data', label: '모두 CACHED', description: '두 번째 빌드는 입력이 같아 모든 단계를 캐시에서 꺼낸다', apply: { nodes: { buildkit: { status: 'idle' } } } },
      ],
    },
    {
      id: 'slow-change',
      title: '코드만 바꿨는데 pip install이 다시 돈다',
      detail: [
        'app.py의 글자 하나를 고친다. COPY . .의 입력인 파일 내용이 바뀌었으므로 그 단계의 캐시가 깨진다.',
        '캐시는 위에서부터 순서대로 맞춰 본다. 한 단계가 깨지면 뒤 단계는 입력이 같아도 다시 실행한다. 그래서 requirements.txt는 그대로인데 pip install이 다시 돈다.',
      ],
      lab: {
        commands: [
          { cmd: "sed -i '' 's/hello v1/hello v2/' app.py", note: '소스 한 줄만 바꾼다' },
          {
            cmd: 'docker build --progress=plain -f Dockerfile.slow -t app:slow . 2>&1 | grep -E "^#[0-9]+ (\\[[0-9]/4\\]|CACHED|DONE)"',
            note: 'COPY 뒤로 모두 다시 실행된다',
            output: '#4 [1/4] FROM docker.io/library/python:3.14-alpine@sha256:9d944bbb…\n#6 [2/4] WORKDIR /app\n#6 CACHED\n#7 [3/4] COPY . .\n#7 DONE 0.1s\n#8 [4/4] RUN pip install --no-cache-dir -r requirements.txt\n#8 DONE 2.5s',
          },
        ],
        check: 'COPY . .과 RUN pip install에 CACHED가 없고 DONE 시간이 찍히면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'src', to: 'cli', kind: 'data', label: 'app.py v2', description: '소스 한 줄이 바뀐 컨텍스트가 간다', apply: { nodes: { src: { items: [{ id: 'req', label: 'requirements.txt' }, { id: 'app', label: 'app.py v2', tone: 'new' }] } } } },
        { id: 'e2', time: '0.1s', from: 'buildkit', to: 'cache', kind: 'request', label: 'COPY . . 불일치', description: '복사할 파일 내용이 달라 COPY 단계의 캐시가 깨진다', apply: { nodes: { buildkit: { status: 'active' } } } },
        {
          id: 'e3',
          time: '2.7s',
          from: 'buildkit',
          to: 'image',
          kind: 'data',
          label: 'pip 다시',
          description: '뒤 단계인 pip install도 의존성이 그대로인데 다시 실행된다',
          apply: { nodes: { buildkit: { status: 'idle' }, image: { items: [{ id: 'from', label: 'FROM python', tone: 'cached' }, { id: 'workdir', label: 'WORKDIR /app', tone: 'cached' }, { id: 'copy', label: 'COPY . .', tone: 'new' }, { id: 'pip', label: 'RUN pip install', tone: 'warn' }] } } },
        },
      ],
    },
    {
      id: 'fast',
      title: '의존성 목록을 먼저 복사한다',
      detail: [
        'requirements.txt만 먼저 복사하고 pip install을 한 뒤, 나머지 소스를 복사한다. pip install의 입력은 requirements.txt뿐이 된다.',
        '이제 app.py를 고쳐도 마지막 COPY . .만 다시 실행된다. 의존성 목록을 바꿀 때만 pip install이 돈다.',
      ],
      lab: {
        files: [{ path: 'Dockerfile', lang: 'dockerfile', content: FAST }],
        commands: [
          { cmd: 'docker build -t app:fast .', note: '순서를 바꾼 Dockerfile로 한 번 빌드해 캐시를 채운다' },
          { cmd: "sed -i '' 's/hello v2/hello v3/' app.py", note: '소스를 다시 고친다' },
          {
            cmd: 'docker build --progress=plain -t app:fast . 2>&1 | grep -E "^#[0-9]+ (\\[[0-9]/5\\]|CACHED|DONE)"',
            note: 'pip install은 CACHED, 마지막 COPY만 다시 실행된다',
            output: '#5 [1/5] FROM docker.io/library/python:3.14-alpine@sha256:9d944bbb…\n#6 [3/5] COPY requirements.txt .\n#6 CACHED\n#7 [2/5] WORKDIR /app\n#7 CACHED\n#8 [4/5] RUN pip install --no-cache-dir -r requirements.txt\n#8 CACHED\n#9 [5/5] COPY . .\n#9 DONE 0.1s',
          },
        ],
        check: 'RUN pip install이 CACHED이고 [5/5] COPY . .만 DONE이면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'dockerfile', to: 'cli', kind: 'data', label: '순서 변경', description: 'requirements.txt를 먼저, 소스를 나중에 복사하는 Dockerfile을 쓴다', apply: { nodes: { dockerfile: { sublabel: '의존성 먼저' }, src: { items: [{ id: 'req', label: 'requirements.txt' }, { id: 'app', label: 'app.py v3', tone: 'new' }] } } } },
        { id: 'e2', time: '0.1s', from: 'cache', to: 'buildkit', kind: 'data', label: 'pip CACHED', description: 'requirements.txt가 같으므로 pip install까지 캐시에서 꺼낸다', apply: { nodes: { buildkit: { status: 'active' } } } },
        {
          id: 'e3',
          time: '0.3s',
          from: 'buildkit',
          to: 'image',
          kind: 'data',
          label: 'COPY . .만',
          description: '바뀐 소스를 복사하는 마지막 단계만 다시 실행한다',
          apply: { nodes: { buildkit: { status: 'idle' }, image: { sublabel: 'app:fast', items: steps5('cached', 'cached', 'new') } } },
        },
      ],
    },
    {
      id: 'no-cache',
      title: '--no-cache로 처음부터',
      detail: [
        '--no-cache는 캐시를 쓰지 않고 모든 단계를 다시 실행한다. 베이스 이미지의 패키지를 새로 받거나, 캐시 때문에 의심스러운 결과가 나올 때 쓴다.',
        '실제로 돌려 보면 WORKDIR 단계는 --no-cache여도 CACHED로 찍힐 수 있다. 중요한 것은 COPY와 RUN이 모두 다시 실행된다는 점이다.',
      ],
      lab: {
        commands: [
          {
            cmd: 'docker build --no-cache --progress=plain -t app:fast . 2>&1 | grep -E "^#[0-9]+ (\\[[0-9]/5\\]|CACHED|DONE)"',
            note: '캐시 없이 다시 빌드한다. 준비 단계와 내보내기 DONE 줄은 예시에서 줄였다',
            output: '#5 [1/5] FROM docker.io/library/python:3.14-alpine@sha256:9d944bbb…\n#6 [2/5] WORKDIR /app\n#6 CACHED\n#7 [3/5] COPY requirements.txt .\n#7 DONE 0.0s\n#8 [4/5] RUN pip install --no-cache-dir -r requirements.txt\n#8 DONE 3.1s\n#9 [5/5] COPY . .\n#9 DONE 0.1s',
          },
          {
            cmd: "docker history app:fast --format 'table {{.CreatedBy}}\\t{{.Size}}' | head -n 5",
            note: '단계마다 생긴 레이어 크기를 본다',
            output: 'CREATED BY                                      SIZE\nCMD ["flask" "--app" "app" "run" "--host" "0…   0B\nCOPY . . # buildkit                             12.3kB\nRUN /bin/sh -c pip install --no-cache-dir -r…   17.4MB\nCOPY requirements.txt . # buildkit              12.3kB',
          },
        ],
        check: 'pip install이 다시 DONE으로 실행되고, 그 레이어가 17MB 안팎이면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'cli', to: 'buildkit', kind: 'command', label: '--no-cache', description: '캐시를 보지 않고 모든 단계를 실행하라고 한다', apply: { nodes: { buildkit: { status: 'active' } } } },
        {
          id: 'e2',
          time: '3.3s',
          from: 'buildkit',
          to: 'image',
          kind: 'data',
          label: '모두 새로',
          description: 'COPY와 RUN을 모두 다시 실행해 레이어를 새로 만든다',
          apply: { nodes: { buildkit: { status: 'idle' }, image: { items: steps5('new', 'new', 'new') } } },
        },
      ],
    },
    {
      id: 'cache-mount',
      title: '캐시 마운트로 다운로드 줄이기',
      detail: [
        '의존성 목록이 바뀌면 pip install은 다시 돌 수밖에 없다. 이때 RUN --mount=type=cache를 쓰면 pip의 다운로드 캐시 폴더를 빌드 사이에 유지한다. 레이어에는 들어가지 않아 이미지 크기는 그대로다.',
        'requirements.txt에 주석 한 줄만 더해 단계를 다시 돌려 보면, pip가 패키지를 다시 받지 않고 Using cached로 가져온다.',
      ],
      lab: {
        files: [{ path: 'Dockerfile.cache', lang: 'dockerfile', content: CACHE_MOUNT }],
        commands: [
          { cmd: 'docker build -f Dockerfile.cache -t app:cache .', note: '첫 빌드에서 pip 캐시 폴더가 채워진다' },
          { cmd: "echo '# 의존성 목록' >> requirements.txt", note: 'requirements.txt를 바꿔 pip 단계의 캐시를 깬다' },
          {
            cmd: 'docker build --progress=plain -f Dockerfile.cache -t app:cache . 2>&1 | grep "Using cached" | head -n 3',
            note: '다시 받지 않고 캐시 마운트에서 꺼낸다',
            output: '#10 2.024   Using cached flask-3.1.3-py3-none-any.whl.metadata (3.2 kB)\n#10 2.034   Using cached blinker-1.9.0-py3-none-any.whl.metadata (1.6 kB)\n#10 2.040   Using cached click-8.5.1-py3-none-any.whl.metadata (2.6 kB)',
          },
          { cmd: 'docker run -d --name app -p 8000:8000 app:cache && sleep 2 && curl -s localhost:8000', note: '만든 이미지가 잘 도는지 본다', output: '…컨테이너 ID…\nhello v3' },
        ],
        check: 'Using cached 줄이 보이고 curl이 hello v3을 돌려주면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'src', to: 'cli', kind: 'data', label: 'requirements 변경', description: '의존성 목록이 바뀌어 pip install 단계를 다시 실행해야 한다', apply: { nodes: { src: { items: [{ id: 'req', label: 'requirements.txt', tone: 'new' }, { id: 'app', label: 'app.py v3' }] } } } },
        { id: 'e2', time: '0.5s', from: 'cache', to: 'buildkit', kind: 'data', label: 'pip 캐시', description: '캐시 마운트로 /root/.cache/pip를 붙여 받아 둔 패키지를 다시 쓴다', apply: { nodes: { buildkit: { status: 'active' }, cache: { sublabel: '+ pip 캐시 마운트' } } } },
        {
          id: 'e3',
          time: '2.5s',
          from: 'buildkit',
          to: 'image',
          kind: 'data',
          label: '레이어엔 없음',
          description: '설치 결과만 레이어에 남고 다운로드 캐시는 이미지에 들어가지 않는다',
          apply: { nodes: { buildkit: { status: 'idle' }, image: { sublabel: 'app:cache', items: steps5('new', 'new', 'cached') } } },
        },
      ],
    },
  ],
  summary: {
    points: [
      'BuildKit은 명령과 입력이 같으면 CACHED로 넘어간다. COPY의 입력은 복사할 파일 내용이다.',
      '한 단계의 캐시가 깨지면 그 뒤 단계는 모두 다시 실행된다.',
      '자주 안 바뀌는 의존성 목록을 먼저 복사해 설치하고, 소스는 나중에 복사한다.',
      '--no-cache는 캐시를 무시하고 처음부터 빌드한다.',
      'RUN --mount=type=cache는 패키지 다운로드 캐시를 빌드 사이에 유지하되 이미지에는 넣지 않는다.',
    ],
    commands: ['docker build --progress=plain -t app:fast .', 'docker build --no-cache -t app:fast .', 'docker history app:fast', 'RUN --mount=type=cache,target=/root/.cache/pip pip install -r requirements.txt'],
  },
}

export default lesson
