import type { Lesson, NodeItem } from '../types'

const chip = (id: string, label: string, tone: NodeItem['tone'] = 'default'): NodeItem => ({ id, label, tone })

const COMPOSE = `services:
  nginx:
    image: nginx:1.30.9
    ports:
      - "8088:80"
    volumes:
      - ./conf.d:/etc/nginx/conf.d:ro
    depends_on:
      - app
  app:
    image: traefik/whoami:v1.12.0
    hostname: app-1
`

const CONF = `server {
    listen 80;

    location /api/ {
        proxy_pass http://app:80/;
        proxy_set_header Host              $host;
        proxy_set_header X-Real-IP         $remote_addr;
        proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    location /raw/ {
        proxy_pass http://app:80;
    }
}
`

const lesson: Lesson = {
  id: 'nginx-lab-07-reverse-proxy',
  category: 'nginx-lab',
  order: 7,
  section: 'Part3. 프록시',
  title: '리버스 프록시와 헤더',
  subtitle: '백엔드 앞에 nginx를 두고, 백엔드가 받는 경로와 헤더를 확인한다',
  related: ['nginx-reverse-proxy', 'nginx-architecture', 'docker-network', 'docker-compose'],
  lab: {
    prerequisites: ['Docker Desktop 실행 중, 호스트 포트 8088이 비어 있을 것 (앞 장 실습은 그 장의 정리 명령으로 내린다)'],
    cleanup: ['cd ~/nginx-lab/07-reverse-proxy && docker compose down'],
  },
  nodes: [
    { id: 'pc', label: 'curl', kind: 'client', x: 140, y: 330, w: 150, sublabel: 'localhost:8088' },
    { id: 'net', label: 'compose 네트워크', kind: 'network', x: 650, y: 330, w: 600, h: 300, sublabel: '서비스 이름 = DNS' },
    { id: 'nginx', label: 'nginx', kind: 'proxy', x: 480, y: 330, w: 200, sublabel: '리버스 프록시 · app:80으로 접속', items: [] },
    { id: 'app', label: 'app', kind: 'container', x: 810, y: 330, w: 200, sublabel: 'whoami · app-1', items: [] },
  ],
  edges: [
    { id: 'pc-nginx', from: 'pc', to: 'nginx', label: ':8088' },
    { id: 'nginx-app', from: 'nginx', to: 'app', label: 'proxy_pass' },
  ],
  intro: {
    problem:
      '앱 서버를 인터넷에 직접 내놓으면 TLS, 정적 파일, 접속 제한을 앱마다 처리해야 한다. 그렇다고 앞에 프록시를 두면 앱은 모든 요청이 프록시에서 온 것처럼 보여, 진짜 클라이언트 IP와 원래 Host를 잃는다.',
    why: [
      '리버스 프록시는 클라이언트 대신 백엔드에 요청을 다시 보낸다. compose에서는 서비스 이름(app)이 같은 네트워크의 DNS 이름이 되므로 proxy_pass http://app:80으로 바로 닿는다. 백엔드는 받은 요청을 그대로 보여 주는 traefik/whoami:v1.12.0(arm64 지원)을 쓴다.',
      '프록시가 새로 연결하면 백엔드가 보는 출발지는 nginx 컨테이너다. 그래서 X-Real-IP, X-Forwarded-For, X-Forwarded-Proto 헤더로 원래 정보를 넘긴다. proxy_pass 주소 끝에 /가 있으면 location 접두사를 떼고 넘기고, 없으면 URI를 그대로 넘긴다.',
    ],
    goals: ['compose 서비스 이름으로 프록시하기', 'proxy_pass 끝 슬래시의 차이', 'Host와 X-Forwarded-* 헤더', '백엔드 포트를 밖에 열지 않기'],
  },
  steps: [
    {
      id: 'up',
      title: 'nginx와 백엔드 띄우기',
      detail: ['compose 파일에 nginx와 app 두 서비스를 둔다. app은 ports가 없어 내 PC에서는 직접 닿지 않고, 같은 네트워크의 nginx만 접속할 수 있다.', 'hostname: app-1은 whoami 응답에 찍힐 이름이다.'],
      lab: {
        files: [
          { path: 'compose.yaml', lang: 'yaml', content: COMPOSE },
          { path: 'conf.d/default.conf', lang: 'text', content: CONF },
        ],
        commands: [
          { cmd: 'mkdir -p ~/nginx-lab/07-reverse-proxy/conf.d && cd ~/nginx-lab/07-reverse-proxy', note: '위 두 파일을 저장한다' },
          { cmd: 'docker compose up -d', output: '[+] Running 3/3\n ✔ Network 07-reverse-proxy_default    Created\n ✔ Container 07-reverse-proxy-app-1    Started\n ✔ Container 07-reverse-proxy-nginx-1  Started' },
          { cmd: "docker compose ps --format '{{.Service}} {{.Ports}}'", note: 'app은 호스트 포트가 없다', output: 'app 80/tcp\nnginx 0.0.0.0:8088->80/tcp, [::]:8088->80/tcp' },
        ],
        check: 'nginx만 8088로 열려 있고 app은 80/tcp(내부)만 보이면 된다.',
      },
      events: [
        { id: 'e1', time: '0s', from: 'net', to: 'net', kind: 'command', label: 'compose up', description: 'compose가 네트워크를 만들고 app부터 띄운다', apply: { nodes: { app: { status: 'running' } } } },
        { id: 'e2', time: '0.5s', from: 'nginx', to: 'nginx', kind: 'control', label: ':8088 → :80', description: 'nginx가 뜨고 호스트 8088만 nginx의 80으로 연결된다', apply: { nodes: { nginx: { status: 'running' } } } },
        { id: 'e3', time: '1s', from: 'nginx', to: 'app', kind: 'control', label: 'DNS: app', description: '서비스 이름 app이 app 컨테이너 IP로 풀린다' },
      ],
    },
    {
      id: 'headers',
      title: '백엔드가 보는 요청',
      detail: [
        'whoami는 받은 요청 줄과 헤더를 그대로 돌려준다. RemoteAddr는 nginx 컨테이너의 주소다. 원래 클라이언트 IP는 X-Real-Ip와 X-Forwarded-For에 들어 있다.',
        '설정에는 X-Real-IP라고 썼는데 출력에는 X-Real-Ip로 보인다. whoami는 Go로 만들어졌고, Go가 헤더 이름을 단어 첫 글자만 대문자로 정규화해 찍기 때문이다. HTTP 헤더 이름은 대소문자를 가리지 않으니 같은 헤더다.',
        'proxy_set_header Host $host가 없으면 nginx는 proxy_pass에 적은 이름(app)을 Host로 보낸다. 백엔드가 Host로 사이트를 가르거나 주소를 만든다면 원래 Host를 넘겨야 한다.',
        '출력의 요청 줄이 HTTP/1.1이다. nginx 1.29.7부터 업스트림에 HTTP/1.1로 요청하고, Connection 헤더를 보내지 않으며, 연결을 재사용(keepalive)하는 것이 기본이다.',
        '1.29.6 이하에서는 HTTP/1.0과 Connection: close가 기본이라 요청마다 연결을 끊었다. 그때는 proxy_http_version 1.1과 proxy_set_header Connection ""를 직접 넣어야 했다. 재사용은 12장에서 확인한다.',
      ],
      lab: {
        commands: [
          {
            cmd: 'curl -s localhost:8088/api/orders',
            output: 'Hostname: app-1\nIP: 127.0.0.1\nIP: ::1\nIP: 172.24.0.2\nRemoteAddr: 172.24.0.3:49942\nGET /orders HTTP/1.1\nHost: localhost\nUser-Agent: curl/8.7.1\nAccept: */*\nX-Forwarded-For: 192.168.65.1\nX-Forwarded-Proto: http\nX-Real-Ip: 192.168.65.1',
          },
        ],
        check: 'GET /orders(접두사 /api가 빠짐), Host: localhost, X-Forwarded-For와 X-Real-Ip가 보이면 된다. IP 주소는 환경마다 다르다.',
      },
      events: [
        { id: 'e1', time: '0s', from: 'pc', to: 'nginx', kind: 'request', label: 'GET /api/orders', description: '클라이언트가 nginx에 요청한다' },
        {
          id: 'e2',
          time: '0.01s',
          from: 'nginx',
          to: 'app',
          kind: 'request',
          label: 'GET /orders',
          description: '/api/를 떼고, 원래 Host와 클라이언트 IP를 헤더에 담아 새로 요청한다',
          apply: { nodes: { app: { items: [chip('h', 'Host: localhost'), chip('x', 'X-Forwarded-For', 'new'), chip('p', 'X-Forwarded-Proto', 'new')] } } },
        },
        { id: 'e3', time: '0.02s', from: 'app', to: 'nginx', kind: 'response', label: '200', description: 'whoami가 받은 요청 줄과 헤더를 본문에 담아 응답한다' },
        { id: 'e4', time: '0.03s', from: 'nginx', to: 'pc', kind: 'response', label: '200', description: 'nginx가 응답을 클라이언트에 그대로 넘긴다' },
      ],
    },
    {
      id: 'slash',
      title: 'proxy_pass 끝 슬래시',
      detail: [
        'proxy_pass http://app:80/처럼 주소 뒤에 URI(/)가 있으면, location에 맞은 부분(/api/)을 그 URI로 바꿔 넘긴다. 그래서 /api/orders가 /orders가 된다.',
        'proxy_pass http://app:80처럼 URI가 없으면 원래 URI를 그대로 넘긴다. /raw/ location은 헤더 설정도 없어서 Host가 app으로 바뀐다.',
      ],
      lab: {
        commands: [{ cmd: "curl -s localhost:8088/raw/orders | grep -E '^(GET|Host|X-)'", output: 'GET /raw/orders HTTP/1.1\nHost: app' }],
        check: 'GET /raw/orders(접두사 유지), Host: app, X-* 헤더 없음이면 된다.',
      },
      events: [
        { id: 'e1', time: '0s', from: 'pc', to: 'nginx', kind: 'request', label: 'GET /raw/orders', description: '/raw/ location으로 들어온다' },
        { id: 'e2', time: '0.01s', from: 'nginx', to: 'nginx', kind: 'control', label: 'URI 없음', description: 'proxy_pass http://app:80에 URI가 없어 경로를 바꾸지 않는다. proxy_set_header도 없다' },
        { id: 'e3', time: '0.02s', from: 'nginx', to: 'app', kind: 'request', label: 'GET /raw/orders', description: '/raw/orders를 그대로, Host는 기본값인 app으로 보낸다', apply: { nodes: { app: { items: [chip('h', 'Host: app', 'warn')] } } } },
        { id: 'e4', time: '0.03s', from: 'app', to: 'pc', kind: 'response', label: '200', description: '출력에 접두사가 남은 경로와 Host: app이 보이고 X-* 헤더는 없다' },
      ],
    },
    {
      id: 'logs',
      title: '프록시 오류 읽기',
      detail: [
        '백엔드가 죽으면 nginx는 502 Bad Gateway를 돌려주고 에러 로그에 이유를 남긴다. connect() failed나 host not found 같은 문구로 네트워크 문제인지 이름 문제인지 가린다.',
        'nginx는 시작할 때 app 이름을 IP로 풀어 둔다. 백엔드 컨테이너가 새 IP로 다시 뜨면 nginx를 reload해야 새 IP를 쓴다.',
      ],
      lab: {
        commands: [
          { cmd: 'docker compose stop app', output: '[+] Stopping 1/1\n ✔ Container 07-reverse-proxy-app-1  Stopped' },
          { cmd: 'curl -s -o /dev/null -w "%{http_code}\\n" localhost:8088/api/', note: '연결을 기다리느라 10초 남짓 걸릴 수 있다', output: '502' },
          { cmd: 'docker compose logs --no-log-prefix nginx | grep -E "\\[error\\]" | tail -1', note: '이유를 본다', output: '2026/12/18 11:01:57 [error] 22#22: *1 connect() failed (113: No route to host) while connecting to upstream, client: 192.168.65.1, server: , request: "GET /api/ HTTP/1.1", upstream: "http://172.24.0.2:80/", host: "localhost:8088"' },
          { cmd: 'docker compose start app && docker compose exec nginx nginx -s reload', note: '되살리고 reload한다', output: '[+] Running 1/1\n ✔ Container 07-reverse-proxy-app-1  Started\n2026/12/18 11:02:10 [notice] 30#30: signal process started' },
        ],
        check: '502가 나오고 에러 로그에 connect() failed … while connecting to upstream 줄이 있으면 된다. 환경에 따라 upstream timed out(504)으로 나올 수도 있다.',
      },
      events: [
        { id: 'e1', time: '0s', from: 'app', to: 'app', kind: 'command', label: 'stop app', description: 'docker compose stop으로 백엔드를 멈춘다', apply: { nodes: { app: { status: 'stopped', items: [] } } } },
        { id: 'e2', time: '1s', from: 'pc', to: 'nginx', kind: 'request', label: 'GET /api/', description: '클라이언트가 평소처럼 요청한다' },
        { id: 'e3', time: '1.1s', from: 'nginx', to: 'app', kind: 'error', label: 'connect() 실패', description: 'nginx가 풀어 둔 IP로 접속하지만 닿지 못한다' },
        { id: 'e4', time: '14s', from: 'nginx', to: 'pc', kind: 'error', label: '502', description: '클라이언트는 502를 받고 에러 로그에 이유가 남는다', apply: { nodes: { nginx: { items: [chip('e', '[error] connect() failed', 'warn')] } } } },
        { id: 'e5', time: '20s', from: 'app', to: 'app', kind: 'control', label: 'start + reload', description: 'app을 다시 띄우고 nginx를 reload해 새 IP를 쓰게 한다', apply: { nodes: { app: { status: 'running' }, nginx: { items: [] } } } },
      ],
    },
  ],
  summary: {
    points: [
      'compose에서는 서비스 이름이 DNS 이름이라 proxy_pass http://app:80으로 백엔드에 닿는다. 백엔드 포트는 밖에 열지 않는다.',
      'proxy_pass 주소에 URI(/)가 있으면 location 접두사를 그 URI로 바꾸고, 없으면 원래 URI를 그대로 넘긴다.',
      'Host, X-Real-IP, X-Forwarded-For, X-Forwarded-Proto로 원래 요청 정보를 백엔드에 넘긴다. whoami 출력에서는 Go가 이름을 정규화해 X-Real-Ip로 보인다.',
      '백엔드가 죽으면 502, 이유는 에러 로그에 남는다.',
    ],
    commands: ['curl -s localhost:8088/api/orders', "docker compose logs --no-log-prefix nginx | grep error"],
  },
}

export default lesson
