import type { Lesson, NodeItem } from '../types'

const chip = (id: string, label: string, tone: NodeItem['tone'] = 'default'): NodeItem => ({ id, label, tone })

const COMPOSE = `services:
  nginx:
    image: nginx:1.30.9
    ports:
      - "8088:80"
    volumes:
      - ./conf.d:/etc/nginx/conf.d:ro
      - ./html:/usr/share/nginx/html:ro
`

const CONF = `server {
    listen 80;
    server_name localhost;

    root /usr/share/nginx/html;
    index index.html;

    location / {
        try_files $uri $uri/ =404;
    }
}
`

const lesson: Lesson = {
  id: 'nginx-lab-01-nginx-basics',
  category: 'nginx-lab',
  order: 1,
  section: 'Part1. 시작',
  title: 'nginx 컨테이너와 설정 구조',
  subtitle: '공식 nginx 이미지를 띄워 설정 구조를 보고, 내 설정과 HTML을 마운트한다',
  related: ['nginx-why', 'nginx-architecture', 'docker-image-container', 'docker-volume'],
  lab: {
    prerequisites: ['Docker Desktop 4.x 실행 중 (docker version이 Server까지 나와야 한다)', '호스트 포트 8088이 비어 있을 것 (kind 클러스터가 80/443을 쓰고 있어도 상관없다)', 'curl이 있는 터미널'],
    cleanup: ['cd ~/nginx-lab/01-nginx-basics && docker compose down', 'docker rm -f web 2>/dev/null || true'],
  },
  nodes: [
    { id: 'pc', label: '내 터미널', kind: 'client', x: 110, y: 100, w: 150, sublabel: 'curl · docker' },
    { id: 'hub', label: 'Docker Hub', kind: 'registry', x: 380, y: 100, w: 170, sublabel: 'nginx:1.30.9' },
    { id: 'master', label: 'master 프로세스', kind: 'proxy', x: 380, y: 300, w: 190, sublabel: '설정 읽기 · 워커 관리', status: 'hidden' },
    { id: 'worker', label: 'worker 프로세스', kind: 'proxy', x: 380, y: 480, w: 190, sublabel: 'CPU 수만큼', status: 'hidden' },
    { id: 'conf', label: '/etc/nginx', kind: 'file', x: 720, y: 280, w: 220, h: 170, sublabel: '설정 트리', status: 'hidden', items: [] },
    { id: 'mount', label: '내 폴더', kind: 'volume', x: 720, y: 490, w: 220, sublabel: 'conf.d · html', status: 'hidden', items: [] },
  ],
  edges: [
    { id: 'pc-hub', from: 'pc', to: 'hub', label: 'pull', dashed: true },
    { id: 'pc-worker', from: 'pc', to: 'worker', label: ':8088 → :80' },
    { id: 'master-worker', from: 'master', to: 'worker' },
    { id: 'master-conf', from: 'master', to: 'conf', label: 'include' },
    { id: 'mount-conf', from: 'mount', to: 'conf', label: 'bind', dashed: true, hidden: true },
  ],
  intro: {
    problem:
      '웹 서버를 직접 설치하면 버전과 설정 위치가 운영체제마다 다르고, 실습이 끝나도 흔적이 남는다. 설정 파일이 어떻게 이어져 있는지 모르면 어디를 고쳐야 할지도 모른다.',
    why: [
      '이 트랙은 Docker Desktop에서 공식 nginx 이미지 nginx:1.30.9(2026-12-09 stable)를 쓴다. arm64 이미지가 있어 Apple Silicon 맥에서 그대로 돈다. 설정과 콘텐츠는 내 폴더를 컨테이너에 바인드 마운트해서, 파일을 고치고 reload하는 방식으로 실습한다.',
      'nginx는 master 프로세스가 설정을 읽고 worker 프로세스들이 요청을 처리한다. 설정은 /etc/nginx/nginx.conf에서 시작해 include로 conf.d/*.conf를 읽어 들이므로, 우리가 고칠 곳은 conf.d다. 호스트 포트는 8088을 쓴다. 80/443은 쿠버네티스 실습의 kind 클러스터가 쓰고 있을 수 있기 때문이다.',
    ],
    goals: ['docker run으로 nginx 띄우기', 'master와 worker 프로세스', 'nginx -T로 본 설정 트리', 'conf.d와 html을 폴더째 바인드 마운트'],
  },
  steps: [
    {
      id: 'run',
      title: '공식 이미지로 nginx 띄우기',
      detail: [
        '버전 태그를 고정해 nginx:1.30.9를 띄운다. latest를 쓰면 다른 날 따라 할 때 다른 버전이 받아질 수 있다.',
        '-p 8088:80은 내 PC의 8088 포트를 컨테이너의 80 포트에 잇는다. 응답 헤더의 Server에 버전이 보인다.',
      ],
      lab: {
        commands: [
          { cmd: 'mkdir -p ~/nginx-lab/01-nginx-basics && cd ~/nginx-lab/01-nginx-basics', note: '이 장의 실습 폴더' },
          { cmd: 'docker run -d --name web -p 8088:80 nginx:1.30.9', note: '처음이면 이미지를 받는다', output: "Unable to find image 'nginx:1.30.9' locally\n1.30.9: Pulling from library/nginx\n...\nStatus: Downloaded newer image for nginx:1.30.9\nbf245e8c7f0f2939a00919ab91df3c363dec2491db43550a82facceb795ee934" },
          {
            cmd: 'curl -sI http://localhost:8088',
            note: '응답 헤더만 본다',
            output: 'HTTP/1.1 200 OK\nServer: nginx/1.30.9\nDate: Fri, 18 Dec 2026 10:40:44 GMT\nContent-Type: text/html\nContent-Length: 896\nLast-Modified: Thu, 03 Dec 2026 15:17:00 GMT\nConnection: keep-alive\nETag: "6b1187ec-380"\nAccept-Ranges: bytes',
          },
        ],
        check: 'HTTP/1.1 200 OK와 Server: nginx/1.30.9가 보이면 된다.',
      },
      events: [
        { id: 'e1', time: '0s', from: 'pc', to: 'hub', kind: 'request', label: 'pull 1.30.9', description: 'arm64용 nginx 이미지를 받는다' },
        { id: 'e2', time: '4s', from: 'hub', to: 'pc', kind: 'data', label: '이미지 레이어', description: 'Docker Hub가 이미지를 내 PC로 보낸다' },
        { id: 'e3', time: '5s', from: 'pc', to: 'master', kind: 'command', label: '컨테이너 시작', description: '받은 이미지로 컨테이너를 시작하고 master 프로세스가 뜬다', apply: { nodes: { master: { status: 'active' } } } },
        { id: 'e4', time: '5.1s', from: 'master', to: 'worker', kind: 'control', label: 'fork', description: 'master가 worker 프로세스들을 띄운다', apply: { nodes: { master: { status: 'idle' }, worker: { status: 'idle' } } } },
        { id: 'e5', time: '6s', from: 'pc', to: 'worker', kind: 'request', label: 'HEAD /', description: '8088로 들어온 요청을 worker가 처리해 기본 페이지 헤더를 돌려준다' },
      ],
    },
    {
      id: 'processes',
      title: 'master와 worker 프로세스',
      detail: [
        'master는 root로 돌며 설정을 읽고 포트를 연 뒤 worker를 관리한다. 80처럼 1024보다 작은 포트는 root만 열 수 있어서 master가 연다.',
        'worker는 master가 fork로 만든 자식이라, master가 열어 둔 듣기 소켓을 그대로 물려받는다. 그래서 worker는 포트를 직접 열 권한이 없어도 그 소켓으로 연결을 받는다.',
        '실제 요청은 nginx 사용자로 도는 worker가 처리한다. 요청을 다루는 코드에 허점이 있어 뚫리더라도 공격자가 얻는 권한은 root가 아니라 nginx 사용자다.',
        '기본 설정의 worker_processes auto는 CPU 코어 수만큼 worker를 띄운다. Docker Desktop VM에 준 CPU 수에 따라 개수가 다르다.',
      ],
      lab: {
        commands: [
          {
            cmd: 'docker top web -o pid,args',
            note: '컨테이너 안 프로세스를 본다',
            output: 'PID                 COMMAND\n60036               nginx: master process nginx -g daemon off;\n60079               nginx: worker process\n60080               nginx: worker process\n...',
          },
          { cmd: 'docker exec web nginx -v', output: 'nginx version: nginx/1.30.9' },
        ],
        check: 'master process 한 줄과 worker process 여러 줄이 보이면 된다.',
      },
      events: [
        { id: 'e1', time: '0s', from: 'pc', to: 'master', kind: 'request', label: 'docker top', description: '컨테이너 안의 프로세스 목록을 본다', apply: { nodes: { master: { status: 'active', sublabel: 'root · :80 소켓 보유' } } } },
        { id: 'e2', time: '0.1s', from: 'master', to: 'worker', kind: 'control', label: '소켓 상속', description: 'fork로 만든 worker는 master가 연 :80 소켓을 물려받는다', apply: { nodes: { master: { status: 'idle' }, worker: { sublabel: 'nginx 사용자' } } } },
        { id: 'e3', time: '0.2s', from: 'worker', to: 'worker', kind: 'control', label: 'auto = CPU 수', description: 'worker는 CPU 코어 수만큼 있다', apply: { nodes: { worker: { items: [chip('w1', 'worker 1'), chip('w2', 'worker 2'), chip('wn', '… CPU 수만큼')] } } } },
        { id: 'e4', time: '0.3s', from: 'worker', to: 'pc', kind: 'response', label: 'master 1 · worker N', description: 'docker top에 master 한 줄과 worker 여러 줄이 찍힌다' },
      ],
    },
    {
      id: 'tree',
      title: 'nginx -T로 설정 트리 보기',
      detail: [
        'nginx -t는 설정 문법을 검사하고, nginx -T는 검사한 뒤 include로 읽어 들인 모든 파일을 이어서 출력한다. 지금 실제로 적용될 설정 전체를 한눈에 보는 가장 확실한 방법이다.',
        '최상위 nginx.conf에는 events와 http 블록이 있고, http 블록 끝의 include /etc/nginx/conf.d/*.conf가 사이트 설정(server 블록)을 읽는다.',
      ],
      lab: {
        commands: [
          {
            cmd: 'docker exec web nginx -T 2>&1 | grep -n "configuration file"',
            note: '어떤 파일들이 합쳐지는지 본다',
            output: '1:nginx: the configuration file /etc/nginx/nginx.conf syntax is ok\n2:# configuration file /etc/nginx/nginx.conf:\n36:# configuration file /etc/nginx/mime.types:\n137:# configuration file /etc/nginx/conf.d/default.conf:\n150:nginx: configuration file /etc/nginx/nginx.conf test is successful',
          },
          {
            cmd: 'docker exec web cat /etc/nginx/nginx.conf',
            note: '최상위 설정',
            output:
              "user  nginx;\nworker_processes  auto;\n\nerror_log  /var/log/nginx/error.log notice;\npid        /run/nginx.pid;\n\n\nevents {\n    worker_connections  1024;\n}\n\n\nhttp {\n    include       /etc/nginx/mime.types;\n    default_type  application/octet-stream;\n    ...\n    keepalive_timeout  65;\n\n    #gzip  on;\n\n    include /etc/nginx/conf.d/*.conf;\n}",
          },
          { cmd: 'docker exec web ls /etc/nginx/conf.d', output: 'default.conf' },
        ],
        check: 'nginx.conf, mime.types, conf.d/default.conf 세 파일이 합쳐지는 것이 보이면 된다.',
      },
      enter: { nodes: { conf: { status: 'idle' } } },
      events: [
        { id: 'e1', time: '0s', from: 'pc', to: 'master', kind: 'request', label: 'nginx -T', description: '설정을 검사하고 전체를 출력하게 한다' },
        {
          id: 'e2',
          time: '0.1s',
          from: 'master',
          to: 'conf',
          kind: 'data',
          label: 'include',
          description: 'nginx.conf에서 시작해 include로 이어진 파일을 차례로 읽는다',
          apply: { nodes: { conf: { items: [chip('a', 'nginx.conf (events · http)'), chip('b', 'mime.types'), chip('c', 'conf.d/default.conf', 'new')] } } },
        },
        { id: 'e3', time: '0.2s', from: 'conf', to: 'pc', kind: 'response', label: 'syntax is ok', description: '문법이 맞으면 test is successful로 끝난다' },
      ],
    },
    {
      id: 'mount',
      title: '내 설정과 HTML을 마운트하기',
      detail: [
        '이제 docker run 컨테이너를 지우고 compose로 띄운다. conf.d 폴더와 html 폴더를 컨테이너에 읽기 전용(:ro)으로 마운트한다.',
        '파일 하나(default.conf)만 마운트하지 않고 폴더째 마운트하는 데는 이유가 있다. 많은 편집기와 sed -i는 파일을 새로 써서 바꾸는데, 파일 하나만 마운트하면 컨테이너는 바뀌기 전 파일을 계속 붙잡고 있어 고친 내용이 반영되지 않는다.',
      ],
      lab: {
        files: [
          { path: 'compose.yaml', lang: 'yaml', content: COMPOSE },
          { path: 'conf.d/default.conf', lang: 'text', content: CONF },
          { path: 'html/index.html', lang: 'text', content: '<h1>hello nginx-lab</h1>\n' },
        ],
        commands: [
          { cmd: 'docker rm -f web', note: '앞 단계의 컨테이너를 지운다', output: 'web' },
          { cmd: 'mkdir -p conf.d html', note: '위 파일 세 개를 이 폴더 구조대로 저장한다' },
          { cmd: 'docker compose up -d', output: '[+] Running 2/2\n ✔ Network 01-nginx-basics_default    Created\n ✔ Container 01-nginx-basics-nginx-1  Started' },
          { cmd: 'curl -s http://localhost:8088/', output: '<h1>hello nginx-lab</h1>' },
          { cmd: 'curl -s -o /dev/null -w "%{http_code}\\n" http://localhost:8088/nope', note: '없는 파일은 try_files의 =404', output: '404' },
        ],
        check: '내가 쓴 hello nginx-lab이 나오고 /nope는 404면 된다.',
      },
      note: 'docker compose logs에 "can not modify /etc/nginx/conf.d/default.conf (read-only file system?)"가 보여도 정상이다. 읽기 전용으로 마운트해서 이미지가 기본 설정을 고치지 못했다는 안내일 뿐이다. 다음 장부터는 장마다 자기 폴더에 compose.yaml과 conf.d를 두고 같은 방식으로 띄운다.',
      enter: { nodes: { mount: { status: 'idle', items: [chip('c', 'conf.d/'), chip('h', 'html/')] } }, edges: { 'mount-conf': { hidden: false } } },
      events: [
        { id: 'e1', time: '0s', from: 'pc', to: 'mount', kind: 'command', label: 'compose up', description: 'conf.d와 html을 읽기 전용으로 마운트해 띄운다' },
        {
          id: 'e2',
          time: '1s',
          from: 'mount',
          to: 'conf',
          kind: 'data',
          label: 'conf.d/ 덮어씀',
          description: '컨테이너의 /etc/nginx/conf.d가 내 폴더로 바뀐다',
          apply: { nodes: { conf: { items: [chip('a', 'nginx.conf (events · http)'), chip('b', 'mime.types'), chip('c', 'conf.d/default.conf (내 파일)', 'new')] } } },
        },
        { id: 'e3', time: '2s', from: 'pc', to: 'worker', kind: 'request', label: 'GET /', description: 'worker가 내 html/index.html을 돌려준다' },
      ],
    },
  ],
  summary: {
    points: [
      '이 트랙은 nginx:1.30.9 공식 이미지와 호스트 포트 8088을 쓴다.',
      'master 프로세스가 설정을 읽고 worker 프로세스들이 요청을 처리한다. worker 수는 worker_processes auto로 CPU 수만큼이다.',
      'nginx -T는 include로 이어진 모든 설정을 합쳐 보여 준다. 사이트 설정은 conf.d/*.conf에 둔다.',
      '설정은 파일 하나가 아니라 conf.d 폴더째 마운트해야 편집이 컨테이너에 반영된다.',
    ],
    commands: ['docker run -d --name web -p 8088:80 nginx:1.30.9', 'docker exec web nginx -T', 'docker compose up -d'],
  },
}

export default lesson
