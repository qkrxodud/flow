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
    root /usr/share/nginx/html;
    index index.html;

    # 해시가 붙은 정적 파일: 내용이 바뀌면 이름이 바뀌므로 오래 캐시한다
    location /assets/ {
        add_header Cache-Control "public, max-age=31536000, immutable";
        try_files $uri =404;
    }

    # SPA: 없는 경로는 index.html로. index.html 자체는 늘 다시 확인하게 한다
    location / {
        add_header Cache-Control "no-cache";
        try_files $uri $uri/ /index.html;
    }
}
`

const INDEX = `<!doctype html>
<title>SPA</title>
<div id="app">SPA shell</div>
<script src="/assets/app.3f9a1c.js"></script>
`

const lesson: Lesson = {
  id: 'nginx-lab-05-static',
  category: 'nginx-lab',
  order: 5,
  section: 'Part2. 라우팅',
  title: '정적 파일·try_files·캐시 헤더',
  subtitle: 'try_files로 SPA 경로를 처리하고, 파일마다 다른 캐시 헤더를 준다',
  related: ['nginx-static-cache', 'nginx-server-location', 'nginx-proxy-cache'],
  lab: {
    prerequisites: ['Docker Desktop 실행 중, 호스트 포트 8088이 비어 있을 것 (앞 장 실습은 그 장의 정리 명령으로 내린다)'],
    cleanup: ['cd ~/nginx-lab/05-static && docker compose down'],
  },
  nodes: [
    { id: 'browser', label: '브라우저', kind: 'client', x: 110, y: 110, w: 150, sublabel: '캐시 있음', items: [] },
    { id: 'nginx', label: 'nginx', kind: 'proxy', x: 400, y: 110, w: 170, sublabel: ':8088' },
    { id: 'assets', label: 'location /assets/', kind: 'file', x: 400, y: 320, w: 210, sublabel: '1년 · immutable' },
    { id: 'spa', label: 'location /', kind: 'file', x: 760, y: 320, w: 200, sublabel: 'no-cache · try_files' },
    { id: 'disk', label: 'html/', kind: 'volume', x: 580, y: 510, w: 230, sublabel: 'index.html · assets/', items: [chip('i', 'index.html'), chip('a', 'app.3f9a1c.js')] },
  ],
  edges: [
    { id: 'b-n', from: 'browser', to: 'nginx' },
    { id: 'n-a', from: 'nginx', to: 'assets' },
    { id: 'n-s', from: 'nginx', to: 'spa' },
    { id: 'a-d', from: 'assets', to: 'disk', dashed: true },
    { id: 's-d', from: 'spa', to: 'disk', dashed: true },
  ],
  intro: {
    problem:
      'SPA는 /orders/42 같은 주소를 브라우저가 직접 열면 그런 파일이 없어 404가 난다. 캐시도 어렵다. JS를 오래 캐시하면 배포가 반영되지 않고, 캐시를 끄면 매번 다시 받는다.',
    why: [
      'try_files는 적힌 순서대로 파일이 있는지 보고, 마지막 항목으로 넘긴다. try_files $uri $uri/ /index.html이면 없는 경로는 index.html을 돌려주고 라우팅은 앱이 한다.',
      '캐시는 파일 성격에 따라 나눈다. 빌드 도구가 이름에 해시를 붙인 파일은 내용이 바뀌면 이름이 바뀌니 1년(immutable) 캐시해도 안전하다. 그 파일들을 가리키는 index.html은 no-cache로 매번 ETag로 확인하게 한다. 바뀌지 않았으면 304로 본문 없이 끝난다.',
    ],
    goals: ['root와 index', 'try_files로 SPA 경로 처리', '해시 파일에 1년 immutable 캐시', 'index.html에 no-cache', 'ETag와 304'],
  },
  steps: [
    {
      id: 'up',
      title: 'SPA 파일과 설정',
      detail: ['index.html은 /assets/app.3f9a1c.js를 불러오는 SPA 껍데기다. 파일 이름의 3f9a1c가 빌드 해시 역할을 한다.', '두 location에 서로 다른 Cache-Control을 붙인다.'],
      lab: {
        files: [
          { path: 'compose.yaml', lang: 'yaml', content: COMPOSE },
          { path: 'conf.d/default.conf', lang: 'text', content: CONF },
          { path: 'html/index.html', lang: 'text', content: INDEX },
          { path: 'html/assets/app.3f9a1c.js', lang: 'text', content: 'console.log("app")\n' },
        ],
        commands: [
          { cmd: 'mkdir -p ~/nginx-lab/05-static/{conf.d,html/assets} && cd ~/nginx-lab/05-static', note: '위 파일 네 개를 저장한다' },
          { cmd: 'docker compose up -d', output: '[+] Running 2/2\n ✔ Network 05-static_default    Created\n ✔ Container 05-static-nginx-1  Started' },
          { cmd: 'curl -s localhost:8088/ | head -1', note: 'index.html이 나오는지 본다', output: '<!doctype html>' },
        ],
        check: 'curl 첫 줄이 <!doctype html>이면 된다. 403이나 404 페이지가 나오면 html/index.html 경로를 확인한다.',
      },
      events: [
        { id: 'e1', time: '0s', from: 'nginx', to: 'nginx', kind: 'command', label: 'compose up', description: 'nginx가 html/을 root로 마운트해 뜬다', apply: { nodes: { nginx: { status: 'running' } } } },
        { id: 'e2', time: '1s', from: 'browser', to: 'nginx', kind: 'request', label: 'GET /', description: '첫 화면을 확인한다' },
        { id: 'e3', time: '1.01s', from: 'nginx', to: 'disk', kind: 'data', label: 'index index.html', description: '디렉터리 요청이라 index 지시어로 index.html을 찾는다' },
        { id: 'e4', time: '1.02s', from: 'nginx', to: 'browser', kind: 'response', label: '<!doctype html>', description: 'SPA 껍데기가 돌아온다' },
      ],
    },
    {
      id: 'tryfiles',
      title: 'try_files로 SPA 경로 처리',
      detail: [
        '/orders/42라는 파일도 디렉터리도 없으니 try_files의 마지막 항목 /index.html로 내부 이동한다. 주소는 그대로이고 본문은 SPA 껍데기다.',
        '/assets/ 아래는 try_files $uri =404라서 없는 파일은 index.html이 아니라 404가 난다. 없는 JS 요청에 HTML이 돌아가 앱이 이상하게 깨지는 것을 막는다.',
      ],
      lab: {
        commands: [
          { cmd: 'curl -s localhost:8088/orders/42 | head -2', output: '<!doctype html>\n<title>SPA</title>' },
          { cmd: 'curl -s -o /dev/null -w "%{http_code}\\n" localhost:8088/assets/nope.js', output: '404' },
        ],
        check: '/orders/42는 SPA HTML, 없는 JS는 404면 된다.',
      },
      events: [
        { id: 'e1', time: '0s', from: 'browser', to: 'nginx', kind: 'request', label: '/orders/42', description: '그런 파일이 없는 경로를 연다' },
        { id: 'e2', time: '0.01s', from: 'nginx', to: 'spa', kind: 'request', label: 'try_files', description: '$uri, $uri/ 모두 없어 /index.html로 내부 이동한다', apply: { nodes: { spa: { status: 'active' } } } },
        { id: 'e3', time: '0.02s', from: 'spa', to: 'disk', kind: 'data', label: 'index.html', description: 'SPA 껍데기를 돌려준다. 라우팅은 앱이 한다', apply: { nodes: { spa: { status: 'idle' } } } },
      ],
    },
    {
      id: 'cache',
      title: '파일마다 다른 Cache-Control',
      detail: [
        '해시 파일은 public, max-age=31536000(1년), immutable이다. 브라우저는 1년 동안 서버에 묻지도 않는다. 새로 배포하면 이름이 app.<새 해시>.js로 바뀌므로 문제가 없다.',
        'expires 1y와 add_header Cache-Control을 함께 쓰면 Cache-Control 헤더가 두 줄 나가니, 한쪽만 쓴다. 여기서는 add_header 한 줄에 모두 적었다.',
      ],
      lab: {
        commands: [
          {
            cmd: "curl -sI localhost:8088/assets/app.3f9a1c.js | grep -Ei '^(HTTP|content-type|cache-control|etag|last-modified)'",
            output: 'HTTP/1.1 200 OK\nContent-Type: application/javascript\nLast-Modified: Fri, 18 Dec 2026 10:49:58 GMT\nETag: "6b250fd6-13"\nCache-Control: public, max-age=31536000, immutable',
          },
          { cmd: "curl -sI localhost:8088/orders/42 | grep -Ei '^(HTTP|cache-control)'", output: 'HTTP/1.1 200 OK\nCache-Control: no-cache' },
        ],
        check: 'JS는 max-age=31536000, immutable, HTML은 no-cache면 된다.',
      },
      events: [
        { id: 'e1', time: '0s', from: 'nginx', to: 'assets', kind: 'request', label: 'app.3f9a1c.js', description: '해시 파일은 /assets/ location이 받는다', apply: { nodes: { assets: { status: 'active' } } } },
        { id: 'e2', time: '0.01s', from: 'assets', to: 'browser', kind: 'response', label: '1년 캐시', description: '브라우저는 1년 동안 다시 묻지 않는다', apply: { nodes: { assets: { status: 'idle' }, browser: { items: [chip('c', 'app.3f9a1c.js · 1년', 'cached')] } } } },
      ],
    },
    {
      id: 'etag',
      title: 'ETag와 304',
      detail: [
        'no-cache는 "캐시하지 마라"가 아니라 "쓰기 전에 매번 확인하라"는 뜻이다. 그래서 이 확인은 no-cache를 붙인 index.html에서 일어난다. 1년 immutable인 JS는 그동안 묻지도 않는다.',
        '브라우저는 받아 둔 ETag를 If-None-Match에 담아 묻고, 파일이 그대로면 nginx는 본문 없이 304를 돌려준다.',
        'nginx의 ETag는 파일 수정 시각과 크기(16진수)로 만든다. "6b250fd6-6f"의 6f는 111바이트다. 파일을 고치면 ETag가 바뀌어 200으로 새 내용을 받는다.',
      ],
      lab: {
        commands: [
          { cmd: "ETAG=$(curl -sI localhost:8088/index.html | awk -F': ' 'tolower($1)==\"etag\"{print $2}' | tr -d '\\r'); echo $ETAG", output: '"6b250fd6-6f"' },
          { cmd: "curl -sI -H \"If-None-Match: $ETAG\" localhost:8088/index.html | grep -Ei '^(HTTP|etag|cache-control)'", output: 'HTTP/1.1 304 Not Modified\nETag: "6b250fd6-6f"\nCache-Control: no-cache' },
        ],
        check: 'HTTP/1.1 304 Not Modified가 나오면 된다. 200이 나오면 ETAG 변수가 비었는지 echo로 확인한다. ETag 값은 환경마다 다르다.',
      },
      events: [
        { id: 'e1', time: '0s', from: 'browser', to: 'nginx', kind: 'request', label: 'index.html · If-None-Match', description: 'no-cache라 쓰기 전에 받아 둔 ETag로 바뀌었는지 묻는다' },
        { id: 'e2', time: '0.01s', from: 'nginx', to: 'spa', kind: 'request', label: 'location /', description: 'index.html은 location /이 받는다', apply: { nodes: { spa: { status: 'active' } } } },
        { id: 'e3', time: '0.02s', from: 'spa', to: 'disk', kind: 'control', label: 'ETag 비교', description: '수정 시각과 크기로 만든 ETag가 같다', apply: { nodes: { spa: { status: 'idle' } } } },
        { id: 'e4', time: '0.03s', from: 'nginx', to: 'browser', kind: 'response', label: '304', description: '본문 없이 304로 끝나 받아 둔 index.html을 그대로 쓴다', apply: { nodes: { browser: { items: [chip('c', 'app.3f9a1c.js · 1년', 'cached'), chip('i', 'index.html · 확인됨', 'committed')] } } } },
      ],
    },
  ],
  summary: {
    points: [
      'try_files $uri $uri/ /index.html은 없는 경로를 SPA의 index.html로 보낸다. 정적 파일 경로는 =404로 끝내 HTML이 섞이지 않게 한다.',
      '해시가 붙은 파일은 public, max-age=31536000, immutable로 오래 캐시한다.',
      'index.html은 no-cache로 매번 확인하게 하고, 바뀌지 않았으면 ETag 비교로 304가 난다.',
      'expires와 add_header Cache-Control을 함께 쓰면 헤더가 두 번 나가니 한쪽만 쓴다.',
    ],
    commands: ['curl -sI localhost:8088/assets/app.3f9a1c.js', 'curl -sI -H "If-None-Match: $ETAG" localhost:8088/index.html'],
  },
}

export default lesson
