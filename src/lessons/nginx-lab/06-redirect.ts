import type { Lesson } from '../types'

const COMPOSE = `services:
  nginx:
    image: nginx:1.30.9
    ports:
      - "8088:80"
    volumes:
      - ./conf.d:/etc/nginx/conf.d:ro
`

const CONF = `server {
    listen 80;
    default_type text/plain;
    # 포트 매핑(8088→80) 뒤에서는 절대 주소 리다이렉트가 :8088을 잃는다. 상대 주소로 보낸다
    absolute_redirect off;

    # 1) 주소가 통째로 바뀌었을 때: return이 가장 빠르고 분명하다
    location = /old-home {
        return 301 /;
    }

    # 2) 패턴으로 옮길 때: rewrite + 캡처 그룹. {}가 든 정규식은 따옴표로 감싼다
    rewrite "^/blog/(\\d{4})/(.+)$" /posts/$2?year=$1 permanent;

    # 3) 브라우저에는 보이지 않게 내부에서만 바꿀 때: last
    location /v1/ {
        rewrite ^/v1/(.*)$ /api/$1 last;
    }

    location /api/ {
        return 200 "api handled uri=$uri args=$args\\n";
    }

    location /posts/ {
        return 200 "post uri=$uri year=$arg_year\\n";
    }

    location / {
        return 200 "home\\n";
    }
}
`

const lesson: Lesson = {
  id: 'nginx-lab-06-redirect',
  category: 'nginx-lab',
  order: 6,
  section: 'Part2. 라우팅',
  title: 'return·rewrite 리다이렉트',
  subtitle: 'return과 rewrite로 주소를 옮기고, 포트 매핑 뒤의 리다이렉트 함정을 피한다',
  related: ['nginx-server-location', 'nginx-reverse-proxy', 'nginx-tls'],
  lab: {
    prerequisites: ['Docker Desktop 실행 중, 호스트 포트 8088이 비어 있을 것 (앞 장 실습은 그 장의 정리 명령으로 내린다)'],
    cleanup: ['cd ~/nginx-lab/06-redirect && docker compose down'],
  },
  nodes: [
    { id: 'browser', label: '브라우저', kind: 'client', x: 110, y: 120, w: 150, sublabel: 'localhost:8088' },
    { id: 'nginx', label: 'nginx', kind: 'proxy', x: 420, y: 120, w: 170, sublabel: '컨테이너 :80' },
    { id: 'ret', label: 'return 301', kind: 'file', x: 760, y: 90, w: 200, sublabel: '/old-home → /' },
    { id: 'rw', label: 'rewrite permanent', kind: 'file', x: 760, y: 240, w: 200, sublabel: '/blog/… → /posts/…' },
    { id: 'last', label: 'rewrite last', kind: 'file', x: 760, y: 390, w: 200, sublabel: '/v1/ → /api/ (내부)' },
    { id: 'api', label: 'location /api/', kind: 'file', x: 420, y: 420, w: 200, sublabel: '처리' },
  ],
  edges: [
    { id: 'b-n', from: 'browser', to: 'nginx' },
    { id: 'n-ret', from: 'nginx', to: 'ret', dashed: true },
    { id: 'n-rw', from: 'nginx', to: 'rw', dashed: true },
    { id: 'n-last', from: 'nginx', to: 'last', dashed: true },
    { id: 'last-api', from: 'last', to: 'api' },
  ],
  intro: {
    problem:
      '주소 체계를 바꾸면 예전 링크와 검색 결과가 404가 된다. 리다이렉트를 잘못 걸면 무한 루프가 생기거나, 포트 매핑 뒤에서 포트가 빠진 주소로 보내 브라우저가 엉뚱한 곳으로 간다.',
    why: [
      'return은 정해진 상태 코드와 주소를 바로 돌려준다. 가장 단순하고 빠르니 가능하면 return을 쓴다. 정규식으로 경로 일부를 옮겨야 하면 rewrite를 쓰고, permanent(301)나 redirect(302)를 붙이면 브라우저에 새 주소를 알려 준다.',
      'rewrite … last는 브라우저에 알리지 않고 URI를 바꾼 뒤 location을 다시 고른다. 바깥 주소는 그대로 두고 안쪽 구조만 바꿀 때 쓴다. nginx는 기본적으로 Location에 자기 포트(컨테이너 80)를 넣은 절대 주소를 쓰는데, 8088→80 매핑 뒤에서는 포트가 빠져 버린다. absolute_redirect off로 상대 주소를 보내면 이 문제가 없다.',
    ],
    goals: ['return 301로 통째로 옮기기', 'rewrite permanent와 캡처 그룹', 'rewrite last로 내부 이동', 'absolute_redirect off가 필요한 이유'],
  },
  steps: [
    {
      id: 'trap',
      title: '포트가 사라지는 리다이렉트',
      detail: [
        '먼저 absolute_redirect off 줄 없이 띄워 본다. /old-home의 Location이 http://localhost/가 된다. 컨테이너 안의 nginx는 자기가 80에서 듣는다고 알 뿐, 바깥 포트가 8088인 줄 모르기 때문이다.',
        '브라우저는 localhost:80으로 가서 아무것도 없거나, kind 클러스터 같은 다른 서비스를 보게 된다.',
      ],
      lab: {
        files: [
          { path: 'compose.yaml', lang: 'yaml', content: COMPOSE },
          { path: 'conf.d/default.conf', lang: 'text', content: CONF.replace('    # 포트 매핑(8088→80) 뒤에서는 절대 주소 리다이렉트가 :8088을 잃는다. 상대 주소로 보낸다\n    absolute_redirect off;\n', '') },
        ],
        commands: [
          { cmd: 'mkdir -p ~/nginx-lab/06-redirect/conf.d && cd ~/nginx-lab/06-redirect', note: '위 두 파일을 저장한다 (absolute_redirect 줄이 없는 상태)' },
          { cmd: 'docker compose up -d', output: '[+] Running 2/2\n ✔ Network 06-redirect_default    Created\n ✔ Container 06-redirect-nginx-1  Started' },
          { cmd: "curl -sI localhost:8088/old-home | grep -Ei '^(HTTP|location)'", output: 'HTTP/1.1 301 Moved Permanently\nLocation: http://localhost/' },
        ],
        check: 'Location에 :8088이 없는 것을 확인하면 된다.',
      },
      events: [
        { id: 'e1', time: '0s', from: 'browser', to: 'nginx', kind: 'request', label: '/old-home', description: '예전 주소로 들어온다' },
        { id: 'e2', time: '0.01s', from: 'nginx', to: 'ret', kind: 'control', label: 'return 301 /', description: '절대 주소를 만들면서 자기 포트(80)를 쓴다', apply: { nodes: { ret: { status: 'active' } } } },
        { id: 'e3', time: '0.02s', from: 'ret', to: 'browser', kind: 'error', label: 'localhost/', description: ':8088이 빠진 주소로 보낸다', apply: { nodes: { ret: { status: 'idle' } } } },
      ],
    },
    {
      id: 'fix',
      title: 'absolute_redirect off와 return',
      detail: ['absolute_redirect off를 넣으면 Location이 /처럼 상대 주소가 된다. 브라우저는 지금 주소(localhost:8088)를 기준으로 따라간다.', 'return 301은 location = /old-home에서 정규식 없이 바로 끝나므로 가장 가볍다.'],
      lab: {
        files: [{ path: 'conf.d/default.conf', lang: 'text', content: CONF }],
        commands: [
          {
            cmd: 'docker compose exec nginx nginx -t && docker compose exec nginx nginx -s reload',
            note: 'absolute_redirect off 줄을 넣고 저장한 뒤',
            output: 'nginx: the configuration file /etc/nginx/nginx.conf syntax is ok\nnginx: configuration file /etc/nginx/nginx.conf test is successful\n2026/12/18 10:50:31 [notice] 30#30: signal process started',
          },
          { cmd: "curl -sI localhost:8088/old-home | grep -Ei '^(HTTP|location)'", output: 'HTTP/1.1 301 Moved Permanently\nLocation: /' },
        ],
        check: 'Location: /면 된다.',
      },
      events: [
        { id: 'e1', time: '0s', from: 'browser', to: 'nginx', kind: 'request', label: '/old-home', description: '같은 요청을 다시 보낸다' },
        { id: 'e2', time: '0.01s', from: 'nginx', to: 'ret', kind: 'control', label: 'return 301 /', description: 'absolute_redirect off라 호스트와 포트를 붙이지 않고 /만 쓴다', apply: { nodes: { nginx: { sublabel: 'absolute_redirect off' }, ret: { status: 'active' } } } },
        { id: 'e3', time: '0.02s', from: 'ret', to: 'browser', kind: 'response', label: 'Location: /', description: '상대 주소라 브라우저가 8088 그대로 따라간다', apply: { nodes: { ret: { status: 'idle' } } } },
      ],
    },
    {
      id: 'rewrite',
      title: 'rewrite permanent와 캡처 그룹',
      detail: [
        '/blog/2026/hello-nginx를 /posts/hello-nginx?year=2026으로 옮긴다. 정규식의 (\\d{4})와 (.+)가 $1, $2로 들어간다.',
        '정규식에 {나 }가 있으면 nginx가 블록으로 착각하므로 정규식 전체를 따옴표로 감싸야 한다.',
        '바꾼 주소에 새 쿼리(?year=)가 있어도 원래 쿼리는 버려지지 않고 &로 뒤에 붙는다. 붙이지 않으려면 바꾼 주소 끝에 ?를 하나 더 둔다(/posts/$2?year=$1?).',
        '이 rewrite는 location 밖, server 수준에 있다. server 수준 rewrite는 location을 고르기 전에 돌기 때문에 /blog/로 시작하는 모든 요청에 먼저 적용된다.',
      ],
      lab: {
        commands: [
          { cmd: "curl -sI localhost:8088/blog/2026/hello-nginx | grep -Ei '^(HTTP|location)'", output: 'HTTP/1.1 301 Moved Permanently\nLocation: /posts/hello-nginx?year=2026' },
          { cmd: 'curl -sL localhost:8088/blog/2026/hello-nginx', note: '-L로 따라가 본다', output: 'post uri=/posts/hello-nginx year=2026' },
          { cmd: "curl -sI 'localhost:8088/blog/2026/x?ref=a' | grep -Ei '^(HTTP|location)'", note: '원래 쿼리가 있으면', output: 'HTTP/1.1 301 Moved Permanently\nLocation: /posts/x?year=2026&ref=a' },
        ],
        check: '301과 /posts/hello-nginx?year=2026, 따라간 결과 year=2026이 나오고, 원래 쿼리는 &ref=a로 뒤에 붙으면 된다.',
      },
      events: [
        { id: 'e1', time: '0s', from: 'browser', to: 'nginx', kind: 'request', label: '/blog/2026/…', description: '예전 블로그 주소로 들어온다' },
        { id: 'e2', time: '0.01s', from: 'nginx', to: 'rw', kind: 'control', label: '$1=2026 $2=…', description: '정규식 캡처로 새 주소를 만든다', apply: { nodes: { rw: { status: 'active' } } } },
        { id: 'e3', time: '0.02s', from: 'rw', to: 'browser', kind: 'response', label: '301', description: '브라우저 주소창이 새 주소로 바뀐다', apply: { nodes: { rw: { status: 'idle' } } } },
      ],
    },
    {
      id: 'last',
      title: 'rewrite last로 내부에서만 바꾸기',
      detail: [
        '/v1/orders는 브라우저에 리다이렉트를 보내지 않고 URI만 /api/orders로 바꾼 뒤 location을 다시 고른다. 응답은 200이고 주소창은 그대로다.',
        'last는 바꾼 URI로 location을 다시 찾고, break는 지금 location 안에서 처리를 계속한다. 같은 location으로 다시 들어오게 rewrite last를 걸면 nginx가 10번 반복 뒤 500으로 끊는다.',
      ],
      lab: {
        commands: [
          { cmd: "curl -sI 'localhost:8088/v1/orders?id=7' | head -1", output: 'HTTP/1.1 200 OK' },
          { cmd: "curl -s 'localhost:8088/v1/orders?id=7'", note: '쿼리는 그대로 따라간다', output: 'api handled uri=/api/orders args=id=7' },
        ],
        check: '리다이렉트 없이 200이고, uri=/api/orders, args=id=7이면 된다.',
      },
      events: [
        { id: 'e1', time: '0s', from: 'browser', to: 'nginx', kind: 'request', label: '/v1/orders', description: '옛 API 주소로 들어온다' },
        { id: 'e2', time: '0.01s', from: 'nginx', to: 'last', kind: 'control', label: 'rewrite last', description: 'URI를 /api/orders로 바꾸고 location을 다시 고른다', apply: { nodes: { last: { status: 'active' } } } },
        { id: 'e3', time: '0.02s', from: 'last', to: 'api', kind: 'request', label: '/api/orders', description: '/api/ location이 처리한다. 브라우저는 모른다', apply: { nodes: { last: { status: 'idle' }, api: { status: 'active' } } } },
        { id: 'e4', time: '0.03s', from: 'api', to: 'browser', kind: 'response', label: '200', description: '주소창은 /v1/orders 그대로 200을 받는다', apply: { nodes: { api: { status: 'idle' } } } },
      ],
    },
  ],
  summary: {
    points: [
      '주소를 통째로 옮길 때는 return 301이 가장 단순하고 빠르다.',
      '패턴으로 옮길 때는 rewrite … permanent와 캡처 그룹을 쓰고, {}가 든 정규식은 따옴표로 감싼다.',
      'rewrite … last는 브라우저에 알리지 않고 URI를 바꿔 location을 다시 고른다.',
      '포트 매핑 뒤에서는 absolute_redirect off로 상대 주소 리다이렉트를 보내야 포트가 빠지지 않는다.',
    ],
    commands: ["curl -sI localhost:8088/old-home", 'curl -sL localhost:8088/blog/2026/hello-nginx'],
  },
}

export default lesson
