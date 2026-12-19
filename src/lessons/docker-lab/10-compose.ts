import type { Lesson } from '../types'

const APP_PY = `import os
from http.server import BaseHTTPRequestHandler, HTTPServer

import psycopg

DSN = os.environ["DATABASE_URL"]

with psycopg.connect(DSN) as conn:
    conn.execute("CREATE TABLE IF NOT EXISTS visits (id serial PRIMARY KEY, at timestamptz DEFAULT now())")


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        with psycopg.connect(DSN) as conn:
            conn.execute("INSERT INTO visits DEFAULT VALUES")
            count = conn.execute("SELECT count(*) FROM visits").fetchone()[0]
        body = f"visits: {count}\\n".encode()
        self.send_response(200)
        self.send_header("Content-Type", "text/plain")
        self.end_headers()
        self.wfile.write(body)


print("app listening on :8000", flush=True)
HTTPServer(("", 8000), Handler).serve_forever()
`

const APP_DOCKERFILE = `FROM python:3.14-alpine
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY app.py .
CMD ["python", "app.py"]
`

const COMPOSE = `name: counter

services:
  db:
    image: postgres:18-alpine
    environment:
      POSTGRES_USER: app
      POSTGRES_PASSWORD: secret
      POSTGRES_DB: counter
    volumes:
      - db-data:/var/lib/postgresql
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U app -d counter"]
      interval: 2s
      timeout: 3s
      retries: 10

  app:
    build: ./app
    environment:
      DATABASE_URL: postgresql://app:secret@db:5432/counter
    ports:
      - "8000:8000"
    depends_on:
      db:
        condition: service_healthy

volumes:
  db-data:
`

const DOWN = (withVolume: boolean) =>
  [
    ' Container counter-app-1  Stopping',
    ' Container counter-app-1  Stopped',
    ' Container counter-app-1  Removing',
    ' Container counter-app-1  Removed',
    ' Container counter-db-1  Stopping',
    ' Container counter-db-1  Stopped',
    ' Container counter-db-1  Removing',
    ' Container counter-db-1  Removed',
    ' Network counter_default  Removing',
    ...(withVolume ? [' Volume counter_db-data  Removing', ' Volume counter_db-data  Removed'] : []),
    ' Network counter_default  Removed',
  ].join('\n')

const lesson: Lesson = {
  id: 'docker-lab-10-compose',
  category: 'docker-lab',
  order: 10,
  section: 'Part3. 데이터와 네트워크',
  title: 'Compose로 앱+DB',
  subtitle: '방문 수를 PostgreSQL에 저장하는 파이썬 앱을 compose.yaml 하나로 띄우고, healthcheck와 depends_on으로 시작 순서를 맞추는 실습',
  related: ['docker-compose', 'docker-volume', 'docker-network', 'docker-restart-healthcheck'],
  lab: {
    prerequisites: ['Docker Desktop 4.103.0 실행 중 (01장)', '08장의 볼륨, 09장의 사용자 정의 네트워크와 DNS', '호스트의 8000 포트가 비어 있을 것'],
    cleanup: ['cd ~/docker-lab/10-compose && docker compose down -v', 'docker rmi counter-app'],
  },
  intro: {
    problem: '앱과 DB를 docker run으로 띄우려면 네트워크를 만들고, 볼륨을 만들고, 환경 변수와 포트를 붙인 긴 명령을 순서대로 쳐야 한다. 앱이 DB보다 먼저 뜨면 접속에 실패하고 죽는다.',
    why: [
      'Docker Compose는 서비스, 네트워크, 볼륨을 compose.yaml 한 파일에 적고 docker compose up 한 번으로 띄운다. 서비스마다 프로젝트 기본 네트워크에 붙으므로 서비스 이름(db)으로 서로를 찾는다.',
      'depends_on에 condition: service_healthy를 주면, DB의 healthcheck가 성공한 뒤에 앱을 시작한다. 이 장은 Docker Desktop 4.103.0(Docker Engine 29.10.2, Compose v5.8.1), postgres:18-alpine, python:3.14-alpine과 psycopg 3.3.10으로 실습한다.',
    ],
    goals: [
      'DB에 방문 수를 쌓는 작은 앱과 Dockerfile을 만든다',
      'compose.yaml에 db와 app, 볼륨, healthcheck를 적는다',
      'up이 DB가 healthy가 될 때까지 앱을 기다리는 것을 본다',
      'ps, logs, exec로 서비스를 들여다본다',
      'down은 볼륨을 남기고 down -v는 지우는 것을 확인한다',
    ],
  },
  nodes: [
    { id: 'file', label: 'compose.yaml', kind: 'file', x: 120, y: 100, w: 200, sublabel: 'db · app' },
    { id: 'cli', label: 'docker compose', kind: 'client', x: 120, y: 310, w: 200, sublabel: 'v5.8.1' },
    { id: 'net', label: '기본 네트워크', kind: 'network', x: 480, y: 100, w: 260, sublabel: 'counter_default', status: 'removed' },
    { id: 'db', label: 'db', kind: 'container', x: 480, y: 310, w: 260, h: 100, sublabel: 'postgres:18-alpine', status: 'removed', items: [] },
    { id: 'app', label: 'app', kind: 'container', x: 830, y: 310, w: 220, sublabel: 'python:3.14 · :8000', status: 'removed' },
    { id: 'volume', label: 'db-data', kind: 'volume', x: 480, y: 510, w: 260, sublabel: '/var/lib/postgresql', status: 'removed' },
    { id: 'mac', label: '내 맥', kind: 'host', x: 830, y: 510, w: 220, sublabel: 'localhost:8000' },
  ],
  edges: [
    { id: 'file-cli', from: 'file', to: 'cli', dashed: true },
    { id: 'cli-net', from: 'cli', to: 'net' },
    { id: 'cli-db', from: 'cli', to: 'db' },
    { id: 'db-app', from: 'db', to: 'app', label: 'db:5432' },
    { id: 'db-volume', from: 'db', to: 'volume' },
    { id: 'mac-app', from: 'mac', to: 'app', label: '8000' },
  ],
  steps: [
    {
      id: 'app',
      title: '방문 수를 세는 앱',
      detail: [
        '앱은 요청이 올 때마다 visits 테이블에 한 줄을 넣고 전체 개수를 돌려준다. 접속 정보는 환경 변수 DATABASE_URL로 받는다. 호스트 이름 자리의 db가 Compose의 서비스 이름이다.',
        'PostgreSQL 드라이버 psycopg는 pip로 설치한다. psycopg[binary]는 libpq를 포함한 바이너리 휠이라 alpine에서도 컴파일 없이 설치된다.',
      ],
      lab: {
        files: [
          { path: 'app/app.py', lang: 'text', content: APP_PY },
          { path: 'app/requirements.txt', lang: 'text', content: 'psycopg[binary]==3.3.10\n' },
          { path: 'app/Dockerfile', lang: 'dockerfile', content: APP_DOCKERFILE },
        ],
        commands: [
          { cmd: 'mkdir -p ~/docker-lab/10-compose/app && cd ~/docker-lab/10-compose', note: '폴더를 만들고 위 세 파일을 app 아래에 저장한다' },
          { cmd: 'ls app', note: '파일이 제자리에 있는지 본다', output: 'app.py\t\tDockerfile\t\trequirements.txt' },
        ],
        check: 'app 폴더에 파일 세 개가 보이면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'file', to: 'file', kind: 'data', label: 'app/', description: '앱 소스와 Dockerfile을 app 폴더에 둔다', apply: { nodes: { file: { status: 'active' } } } },
        { id: 'e2', time: '1s', from: 'file', to: 'cli', kind: 'data', label: 'build: ./app', description: 'compose.yaml이 이 폴더를 빌드 컨텍스트로 쓴다', apply: { nodes: { file: { status: 'idle' } } } },
      ],
    },
    {
      id: 'compose',
      title: 'compose.yaml 쓰기',
      detail: [
        'name은 프로젝트 이름이다. 컨테이너, 네트워크, 볼륨 이름 앞에 붙는다. 없으면 폴더 이름을 쓴다.',
        'db는 postgres:18-alpine이다. PostgreSQL 18 이미지부터는 데이터 볼륨을 /var/lib/postgresql에 붙인다. healthcheck는 pg_isready가 성공해야 healthy로 본다.',
        'app은 ./app을 빌드한다. depends_on의 condition: service_healthy가 db가 healthy가 될 때까지 app 시작을 미룬다.',
      ],
      lab: {
        files: [{ path: 'compose.yaml', lang: 'yaml', content: COMPOSE }],
        commands: [
          { cmd: 'docker compose config --quiet && echo ok', note: '문법과 들여쓰기를 검사한다. 문제가 없으면 ok만 나온다', output: 'ok' },
          { cmd: 'docker compose config --services', note: '서비스 목록을 시작 순서대로 본다', output: 'db\napp' },
        ],
        check: 'ok가 나오고 서비스가 db, app 순서로 보이면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'file', to: 'cli', kind: 'data', label: 'config', description: 'Compose가 파일을 읽어 서비스와 볼륨을 해석한다', apply: { nodes: { cli: { status: 'active' } } } },
        { id: 'e2', time: '0s', from: 'cli', to: 'cli', kind: 'control', label: 'db → app', description: 'depends_on으로 db를 먼저 시작해야 함을 안다', apply: { nodes: { cli: { status: 'idle' } } } },
      ],
    },
    {
      id: 'up',
      title: 'up: healthy를 기다린다',
      detail: [
        'up -d --build는 앱 이미지를 빌드하고, 네트워크와 볼륨을 만들고, db를 띄운다. 그다음 db가 Waiting에서 Healthy가 될 때까지 기다렸다가 app을 띄운다.',
        'healthcheck가 없다면 Compose는 db 컨테이너가 시작만 하면 app을 띄운다. PostgreSQL이 접속을 받기 전에 app이 붙으려다 죽을 수 있다.',
      ],
      lab: {
        commands: [
          {
            cmd: 'docker compose up -d --build',
            note: '빌드와 시작을 한 번에 한다. 빌드 로그 뒤에 아래 줄들이 나온다',
            output:
              ' app  Built\n Network counter_default  Creating\n Network counter_default  Created\n Volume "counter_db-data"  Creating\n Volume "counter_db-data"  Created\n Container counter-db-1  Creating\n Container counter-db-1  Created\n Container counter-app-1  Creating\n Container counter-app-1  Created\n Container counter-db-1  Starting\n Container counter-db-1  Started\n Container counter-db-1  Waiting\n Container counter-db-1  Healthy\n Container counter-app-1  Starting\n Container counter-app-1  Started',
          },
        ],
        check: 'counter-db-1 Healthy 다음에 counter-app-1 Started가 나오면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'cli', to: 'net', kind: 'command', label: 'network', description: '프로젝트 네트워크 counter_default를 만든다', apply: { nodes: { net: { status: 'idle' } } } },
        { id: 'e2', time: '0s', from: 'cli', to: 'volume', kind: 'command', label: 'volume', description: '볼륨 counter_db-data를 만든다', apply: { nodes: { volume: { status: 'idle' } } } },
        { id: 'e3', time: '1s', from: 'cli', to: 'db', kind: 'command', label: 'start db', description: 'db를 띄우고 healthcheck를 2초마다 돌린다', apply: { nodes: { db: { status: 'running', items: [{ id: 'h', label: 'health: starting', tone: 'warn' }] } } } },
        { id: 'e4', time: '3s', from: 'db', to: 'db', kind: 'control', label: 'pg_isready', description: 'pg_isready가 성공해 healthy가 된다', apply: { nodes: { db: { items: [{ id: 'h', label: 'healthy', tone: 'new' }] } } } },
        { id: 'e5', time: '3s', from: 'db', to: 'app', kind: 'control', label: 'service_healthy', description: '조건이 채워져 app을 시작한다', apply: { nodes: { app: { status: 'running' } } } },
      ],
    },
    {
      id: 'inspect',
      title: 'ps, 요청, logs',
      detail: [
        'docker compose ps는 이 프로젝트의 컨테이너만 보여 준다. db의 STATUS에 (healthy)가 붙고, app의 PORTS에 8000 매핑이 보인다.',
        '요청할 때마다 방문 수가 늘어난다. app은 db라는 이름으로 PostgreSQL에 접속했다. logs는 서비스별로 앞에 이름을 붙여 보여 준다.',
      ],
      lab: {
        commands: [
          {
            cmd: 'docker compose ps',
            note: '프로젝트의 컨테이너 상태를 본다',
            output:
              'NAME            IMAGE                COMMAND                  SERVICE   CREATED          STATUS                    PORTS\ncounter-app-1   counter-app          "python app.py"          app       11 seconds ago   Up 8 seconds              0.0.0.0:8000->8000/tcp, [::]:8000->8000/tcp\ncounter-db-1    postgres:18-alpine   "docker-entrypoint.s…"   db        11 seconds ago   Up 10 seconds (healthy)   5432/tcp',
          },
          { cmd: 'curl -s localhost:8000\ncurl -s localhost:8000', note: '두 번 요청한다', output: 'visits: 1\nvisits: 2' },
          {
            cmd: 'docker compose logs app',
            note: 'app 서비스의 로그를 본다. 접속 주소와 시각은 환경마다 다르다',
            output: 'app-1  | app listening on :8000\napp-1  | 192.168.65.1 - - [18/Dec/2026 10:46:57] "GET / HTTP/1.1" 200 -\napp-1  | 192.168.65.1 - - [18/Dec/2026 10:46:57] "GET / HTTP/1.1" 200 -',
          },
        ],
        check: 'db가 (healthy)이고 curl 결과의 숫자가 늘어나면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'mac', to: 'app', kind: 'request', label: 'GET :8000', description: '맥에서 포트 8000으로 app에 요청한다', apply: { nodes: { app: { status: 'active' } } } },
        { id: 'e2', time: '0s', from: 'app', to: 'db', kind: 'request', label: 'INSERT', description: 'app이 서비스 이름 db로 접속해 한 줄을 넣는다', apply: { nodes: { db: { status: 'active' } } } },
        { id: 'e3', time: '0s', from: 'db', to: 'volume', kind: 'data', label: '저장', description: 'PostgreSQL이 볼륨에 데이터를 쓴다' },
        { id: 'e4', time: '0.1s', from: 'app', to: 'mac', kind: 'response', label: 'visits: 2', description: '전체 방문 수를 돌려준다', apply: { nodes: { app: { status: 'running' }, db: { status: 'running' } } } },
      ],
    },
    {
      id: 'exec',
      title: 'exec로 DB 안 보기',
      detail: [
        'docker compose exec 서비스 명령은 실행 중인 서비스 컨테이너 안에서 명령을 실행한다. 컨테이너 이름 대신 서비스 이름을 쓴다.',
        'psql로 visits 테이블을 직접 세어 보면 curl로 본 숫자와 같다.',
      ],
      lab: {
        commands: [
          {
            cmd: "docker compose exec db psql -U app -d counter -c 'SELECT count(*) FROM visits;'",
            note: 'db 컨테이너 안에서 psql을 실행한다',
            output: ' count \n-------\n     2\n(1 row)',
          },
        ],
        check: 'count가 지금까지 요청한 횟수와 같으면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'cli', to: 'db', kind: 'command', label: 'exec psql', description: 'db 컨테이너 안에서 psql이 실행된다', apply: { nodes: { db: { status: 'active' } } } },
        { id: 'e2', time: '0.1s', from: 'db', to: 'cli', kind: 'response', label: 'count 2', description: '테이블의 행 수가 돌아온다', apply: { nodes: { db: { status: 'running' } } } },
      ],
    },
    {
      id: 'down',
      title: 'down과 down -v',
      detail: [
        'docker compose down은 컨테이너와 네트워크를 지운다. 볼륨은 남는다. 다시 up하면 같은 볼륨을 붙이므로 방문 수가 이어진다.',
        'down -v는 compose.yaml에 적은 볼륨까지 지운다. DB 데이터가 모두 사라지므로 처음부터 다시 시작할 때만 쓴다.',
      ],
      lab: {
        commands: [
          { cmd: 'docker compose down', note: '컨테이너와 네트워크만 지운다', output: DOWN(false) },
          { cmd: 'docker volume ls --filter name=counter', note: '볼륨이 남았는지 본다', output: 'DRIVER    VOLUME NAME\nlocal     counter_db-data' },
          { cmd: 'docker compose up -d\nsleep 2\ncurl -s localhost:8000', note: '다시 띄우면 숫자가 이어진다', output: 'visits: 3' },
          { cmd: 'docker compose down -v', note: '볼륨까지 지운다', output: DOWN(true) },
        ],
        check: 'down 뒤에도 visits가 이어지고, down -v 뒤에는 볼륨이 없으면 된다',
      },
      events: [
        {
          id: 'e1',
          time: '0s',
          from: 'cli',
          to: 'app',
          kind: 'command',
          label: 'down',
          description: '컨테이너와 네트워크를 지우고 볼륨은 남긴다',
          apply: { nodes: { app: { status: 'removed' }, db: { status: 'removed', items: [] }, net: { status: 'removed' } } },
        },
        {
          id: 'e2',
          time: '5s',
          from: 'cli',
          to: 'db',
          kind: 'command',
          label: 'up',
          description: '같은 볼륨을 붙여 다시 띄우니 데이터가 이어진다',
          apply: { nodes: { net: { status: 'idle' }, db: { status: 'running', items: [{ id: 'h', label: 'healthy' }] }, app: { status: 'running' } } },
        },
        {
          id: 'e3',
          time: '10s',
          from: 'cli',
          to: 'volume',
          kind: 'command',
          label: 'down -v',
          description: '볼륨까지 지워 데이터가 사라진다',
          apply: { nodes: { app: { status: 'removed' }, db: { status: 'removed', items: [] }, net: { status: 'removed' }, volume: { status: 'removed' } } },
        },
      ],
    },
  ],
  summary: {
    points: [
      'Compose는 서비스, 네트워크, 볼륨을 compose.yaml 한 파일로 정의하고 up 한 번으로 띄운다.',
      '서비스는 프로젝트 기본 네트워크에 붙어 서비스 이름으로 서로를 찾는다.',
      'healthcheck와 depends_on의 condition: service_healthy로 DB가 준비된 뒤 앱을 시작한다.',
      'PostgreSQL 18 이미지는 데이터 볼륨을 /var/lib/postgresql에 붙인다.',
      'down은 볼륨을 남기고, down -v는 볼륨까지 지운다.',
    ],
    commands: ['docker compose up -d --build', 'docker compose ps', 'docker compose logs app', 'docker compose exec db psql -U app -d counter', 'docker compose down -v'],
  },
}

export default lesson
