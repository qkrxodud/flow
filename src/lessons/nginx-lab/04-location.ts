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

    location = / {
        return 200 "1 exact: = /\\n";
    }
    location ^~ /static/ {
        return 200 "2 prefix-stop: ^~ /static/\\n";
    }
    location ~* \\.(png|jpg)$ {
        return 200 "3 regex: ~* (png or jpg)\\n";
    }
    location /static/img/ {
        return 200 "4 longer prefix: /static/img/\\n";
    }
    location /api/ {
        return 200 "5 prefix: /api/\\n";
    }
    location / {
        return 200 "6 prefix: / (fallback)\\n";
    }
}
`

const lesson: Lesson = {
  id: 'nginx-lab-04-location',
  category: 'nginx-lab',
  order: 4,
  section: 'Part2. 라우팅',
  title: 'location 우선순위',
  subtitle: '=, ^~, 정규식, 일반 접두사가 섞여 있을 때 어느 location이 고르는지 경로를 바꿔 가며 확인한다',
  related: ['nginx-server-location', 'nginx-static-cache'],
  lab: {
    prerequisites: ['Docker Desktop 실행 중, 호스트 포트 8088이 비어 있을 것 (앞 장 실습은 그 장의 정리 명령으로 내린다)'],
    cleanup: ['cd ~/nginx-lab/04-location && docker compose down'],
  },
  nodes: [
    { id: 'pc', label: 'curl', kind: 'client', x: 100, y: 300, w: 140, sublabel: '경로 바꾸기' },
    { id: 'srv', label: 'server', kind: 'proxy', x: 320, y: 300, w: 160, sublabel: 'URI 비교' },
    { id: 'l1', label: '= /', kind: 'file', x: 620, y: 70, w: 200, sublabel: '1 정확히 일치' },
    { id: 'l2', label: '^~ /static/', kind: 'file', x: 620, y: 165, w: 200, sublabel: '2 접두사 · 정규식 생략' },
    { id: 'l3', label: '~* png · jpg', kind: 'file', x: 620, y: 260, w: 200, sublabel: '3 정규식' },
    { id: 'l4', label: '/static/img/', kind: 'file', x: 620, y: 355, w: 200, sublabel: '4 긴 접두사' },
    { id: 'l5', label: '/api/', kind: 'file', x: 620, y: 450, w: 200, sublabel: '5 접두사' },
    { id: 'l6', label: '/', kind: 'file', x: 620, y: 545, w: 200, sublabel: '6 기본' },
    { id: 'rule', label: '고르는 순서', kind: 'config', x: 880, y: 300, w: 160, h: 200, items: [] },
  ],
  edges: [
    { id: 'pc-srv', from: 'pc', to: 'srv' },
    { id: 's1', from: 'srv', to: 'l1', dashed: true },
    { id: 's2', from: 'srv', to: 'l2', dashed: true },
    { id: 's3', from: 'srv', to: 'l3', dashed: true },
    { id: 's4', from: 'srv', to: 'l4', dashed: true },
    { id: 's5', from: 'srv', to: 'l5', dashed: true },
    { id: 's6', from: 'srv', to: 'l6', dashed: true },
  ],
  intro: {
    problem:
      'location이 몇 개만 넘어가도 어느 블록이 요청을 받는지 헷갈린다. 위에서부터 차례로 맞춰 본다고 생각하면 틀린다. nginx는 location 종류마다 다른 규칙으로 고르기 때문이다.',
    why: [
      'nginx의 순서는 이렇다. 먼저 = 정확히 일치를 찾고, 있으면 바로 끝난다. 다음으로 접두사 location 중 가장 긴 것을 기억한다. 그 가장 긴 접두사에 ^~가 붙어 있으면 정규식을 보지 않고 그것을 쓴다.',
      '아니면 정규식 location(~ 대소문자 구분, ~* 무시)을 설정에 적힌 순서대로 검사해 처음 맞는 것을 쓰고, 맞는 정규식이 없을 때만 기억해 둔 가장 긴 접두사를 쓴다. 설정 파일 안에서 location을 적은 순서는 정규식끼리의 순서에만 영향을 준다.',
    ],
    goals: ['= 정확히 일치가 가장 먼저', '가장 긴 접두사 기억하기', '^~가 정규식을 건너뛰게 하는 경우', '정규식이 접두사를 이기는 경우', '예상과 다른 /static/img/logo.png'],
  },
  steps: [
    {
      id: 'up',
      title: 'location 여섯 개 띄우기',
      detail: ['응답 본문에 번호와 종류를 적은 location 여섯 개를 둔다.', '경로만 바꿔 curl을 보내 어느 번호가 응답하는지 본다.'],
      lab: {
        files: [
          { path: 'compose.yaml', lang: 'yaml', content: COMPOSE },
          { path: 'conf.d/default.conf', lang: 'text', content: CONF },
        ],
        commands: [
          { cmd: 'mkdir -p ~/nginx-lab/04-location/conf.d && cd ~/nginx-lab/04-location', note: '위 두 파일을 저장한다' },
          { cmd: 'docker compose up -d && docker compose exec nginx nginx -t', output: '[+] Running 2/2\n ✔ Network 04-location_default    Created\n ✔ Container 04-location-nginx-1  Started\nnginx: the configuration file /etc/nginx/nginx.conf syntax is ok\nnginx: configuration file /etc/nginx/nginx.conf test is successful' },
        ],
        check: 'test is successful이 나오면 된다.',
      },
      note: 'return 문자열 안에 $를 쓰면 변수로 읽혀 invalid variable name 오류가 난다. 그래서 이 장의 응답 본문에는 $를 쓰지 않았다.',
      events: [
        { id: 'e1', time: '0s', from: 'pc', to: 'srv', kind: 'command', label: 'compose up', description: 'location 여섯 개가 올라간다', apply: { nodes: { srv: { status: 'running' } } } },
        { id: 'e2', time: '0.5s', from: 'srv', to: 'srv', kind: 'control', label: 'nginx -t', description: 'location 여섯 개의 문법을 검사한다. test is successful이면 준비가 끝난다' },
      ],
    },
    {
      id: 'exact',
      title: '= 와 일반 접두사',
      detail: [
        '/는 = / 와 정확히 같아서 1번이 바로 고른다. /index.html은 = / 와 다르므로 접두사 중 가장 긴 / (6번)가 받는다.',
        '/api/orders는 /api/와 / 두 접두사에 맞고, 더 긴 /api/(5번)가 이긴다. 맞는 정규식이 없으니 그대로 쓴다.',
      ],
      lab: {
        commands: [
          { cmd: 'for p in / /index.html /api/orders; do printf "%-14s -> " $p; curl -s localhost:8088$p; done', output: '/              -> 1 exact: = /\n/index.html    -> 6 prefix: / (fallback)\n/api/orders    -> 5 prefix: /api/' },
        ],
        check: '1, 6, 5번이 차례로 나오면 된다.',
      },
      events: [
        { id: 'e1', time: '0s', from: 'srv', to: 'l1', kind: 'request', label: '/ → 1', description: '정확히 일치가 있으면 바로 끝난다', apply: { nodes: { l1: { status: 'active' }, rule: { items: [{ id: 'r1', label: '① = 정확히', tone: 'new' }] } } } },
        { id: 'e1b', time: '0.25s', from: 'srv', to: 'l6', kind: 'request', label: '/index.html → 6', description: '= / 와 다르고, 맞는 접두사는 / 하나뿐이라 6번이 받는다', apply: { nodes: { l1: { status: 'idle' }, l6: { status: 'active' } } } },
        { id: 'e2', time: '0.5s', from: 'srv', to: 'l5', kind: 'request', label: '/api/orders → 5', description: '접두사 중 가장 긴 /api/가 이긴다', apply: { nodes: { l6: { status: 'idle' }, l5: { status: 'active' }, rule: { items: [{ id: 'r1', label: '① = 정확히' }, { id: 'r2', label: '② 가장 긴 접두사', tone: 'new' }] } } } },
      ],
    },
    {
      id: 'stop',
      title: '^~는 정규식을 건너뛴다',
      detail: [
        '/static/app.js의 가장 긴 접두사는 ^~ /static/이다. ^~ 덕분에 정규식 검사를 하지 않고 2번이 바로 고른다.',
        '/images/logo.PNG는 가장 긴 접두사가 /(^~ 없음)라서 정규식을 검사한다. ~*는 대소문자를 무시하므로 3번이 고른다.',
      ],
      lab: {
        commands: [
          { cmd: 'for p in /static/app.js /images/logo.PNG; do printf "%-18s -> " $p; curl -s localhost:8088$p; done', output: '/static/app.js     -> 2 prefix-stop: ^~ /static/\n/images/logo.PNG   -> 3 regex: ~* (png or jpg)' },
        ],
        check: '2번과 3번이 나오면 된다.',
      },
      events: [
        { id: 'e1', time: '0s', from: 'srv', to: 'l2', kind: 'request', label: '/static/app.js', description: '가장 긴 접두사가 ^~라 정규식을 보지 않는다', apply: { nodes: { l5: { status: 'idle' }, l2: { status: 'active' }, rule: { items: [{ id: 'r1', label: '① = 정확히' }, { id: 'r2', label: '② 가장 긴 접두사' }, { id: 'r3', label: '③ 그게 ^~면 끝', tone: 'new' }] } } } },
        { id: 'e2', time: '0.5s', from: 'srv', to: 'l3', kind: 'request', label: 'logo.PNG', description: '^~가 아니니 정규식을 적힌 순서대로 본다', apply: { nodes: { l2: { status: 'idle' }, l3: { status: 'active' }, rule: { items: [{ id: 'r1', label: '① = 정확히' }, { id: 'r2', label: '② 가장 긴 접두사' }, { id: 'r3', label: '③ 그게 ^~면 끝' }, { id: 'r4', label: '④ 정규식 순서대로', tone: 'new' }] } } } },
      ],
    },
    {
      id: 'surprise',
      title: '예상과 다른 /static/img/logo.png',
      detail: [
        '/static/img/logo.png는 ^~ /static/ 아래에 있으니 2번이 고를 것 같지만 실제로는 3번(정규식)이 고른다.',
        '이유는 가장 긴 접두사가 ^~ /static/이 아니라 /static/img/(4번)이기 때문이다. 4번에는 ^~가 없으니 정규식을 검사하고, 맞는 정규식이 있어 3번이 이긴다. 4번은 맞는 정규식이 없을 때만 쓰인다. 이미지 경로를 정규식보다 앞세우려면 4번에도 ^~를 붙인다.',
      ],
      note: '^~는 그 location이 "가장 긴 접두사"로 뽑혔을 때만 효과가 있다.',
      lab: {
        commands: [
          { cmd: 'for p in /static/img/logo.png /api/v1/logo.png; do printf "%-22s -> " $p; curl -s localhost:8088$p; done', output: '/static/img/logo.png   -> 3 regex: ~* (png or jpg)\n/api/v1/logo.png       -> 3 regex: ~* (png or jpg)' },
          { cmd: "sed -i.bak 's|location /static/img/ {|location ^~ /static/img/ {|' conf.d/default.conf && docker compose exec nginx nginx -s reload", note: '4번에 ^~를 붙여 본다' },
          { cmd: 'curl -s localhost:8088/static/img/logo.png', output: '4 longer prefix: /static/img/' },
        ],
        check: '처음에는 3번, ^~를 붙인 뒤에는 4번이 나오면 된다.',
      },
      events: [
        { id: 'e1', time: '0s', from: 'srv', to: 'l4', kind: 'control', label: '가장 긴 = 4', description: '/static/img/가 /static/보다 길어 가장 긴 접두사가 된다', apply: { nodes: { l3: { status: 'idle' }, l4: { status: 'active' } } } },
        { id: 'e2', time: '0.1s', from: 'srv', to: 'l3', kind: 'request', label: '정규식 승', description: '4번엔 ^~가 없어 정규식을 보고, 3번이 이긴다', apply: { nodes: { l4: { status: 'idle' }, l3: { status: 'active' }, rule: { items: [{ id: 'r1', label: '① = 정확히' }, { id: 'r2', label: '② 가장 긴 접두사' }, { id: 'r3', label: '③ 그게 ^~면 끝' }, { id: 'r4', label: '④ 정규식 순서대로' }, { id: 'r5', label: '⑤ 없으면 ②', tone: 'new' }] } } } },
        { id: 'e3', time: '1s', from: 'srv', to: 'l4', kind: 'request', label: '^~ 붙이면 4', description: '4번에 ^~를 붙이면 정규식을 건너뛰고 4번이 고른다', apply: { nodes: { l3: { status: 'idle' }, l4: { status: 'idle', sublabel: '4 ^~ 긴 접두사' } } } },
      ],
    },
  ],
  summary: {
    points: [
      '= 정확히 일치가 있으면 바로 그것을 쓴다.',
      '아니면 가장 긴 접두사를 기억하고, 그것이 ^~면 정규식을 건너뛰고 쓴다.',
      '그렇지 않으면 정규식(~, ~*)을 적힌 순서대로 검사해 처음 맞는 것을 쓰고, 없을 때만 기억한 접두사를 쓴다.',
      '^~는 가장 긴 접두사로 뽑혔을 때만 효과가 있다. 더 긴 일반 접두사가 있으면 정규식이 이길 수 있다.',
    ],
    commands: ['curl -s localhost:8088/static/img/logo.png', 'docker compose exec nginx nginx -T | grep location'],
  },
}

export default lesson
