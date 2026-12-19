import type { Lesson, NodeItem } from '../types'

const chip = (id: string, label: string, tone: NodeItem['tone'] = 'default'): NodeItem => ({ id, label, tone })

const COMPOSE = `services:
  nginx:
    image: nginx:1.30.9
    ports:
      - "8088:80"
    volumes:
      - ./conf.d:/etc/nginx/conf.d:ro
`

const SITES = `# Host 헤더가 어떤 server_name과도 맞지 않으면 여기로 온다
server {
    listen 80 default_server;
    server_name _;
    return 444;
}

server {
    listen 80;
    server_name shop.local www.shop.local;
    default_type text/plain;
    return 200 "server: shop (host=$host)\\n";
}

server {
    listen 80;
    server_name *.api.local;
    default_type text/plain;
    return 200 "server: wildcard api (host=$host)\\n";
}

server {
    listen 80;
    server_name ~^(?<tenant>[a-z]+)\\.saas\\.local$;
    default_type text/plain;
    return 200 "server: regex tenant=$tenant\\n";
}
`

const lesson: Lesson = {
  id: 'nginx-lab-03-server-name',
  category: 'nginx-lab',
  order: 3,
  section: 'Part2. 라우팅',
  title: 'listen·server_name 매칭',
  subtitle: '한 포트에 여러 사이트를 두고, Host 헤더로 어느 server 블록이 고르는지 curl -H Host로 확인한다',
  related: ['nginx-server-location', 'nginx-architecture', 'nginx-reverse-proxy'],
  lab: {
    prerequisites: ['Docker Desktop 실행 중, 호스트 포트 8088이 비어 있을 것 (앞 장 실습은 그 장의 정리 명령으로 내린다)'],
    cleanup: ['cd ~/nginx-lab/03-server-name && docker compose down'],
  },
  nodes: [
    { id: 'pc', label: 'curl', kind: 'client', x: 110, y: 290, w: 150, sublabel: '-H "Host: …"' },
    { id: 'listen', label: 'listen 80', kind: 'proxy', x: 380, y: 290, w: 180, sublabel: 'Host로 고르기', items: [] },
    { id: 's1', label: 'shop.local', kind: 'file', x: 740, y: 90, w: 220, sublabel: '정확한 이름' },
    { id: 's2', label: '*.api.local', kind: 'file', x: 740, y: 230, w: 220, sublabel: '와일드카드' },
    { id: 's3', label: '~ saas.local', kind: 'file', x: 740, y: 370, w: 220, sublabel: '정규식' },
    { id: 's0', label: 'default_server', kind: 'file', x: 740, y: 510, w: 220, sublabel: 'server_name _ · 444' },
  ],
  edges: [
    { id: 'pc-listen', from: 'pc', to: 'listen' },
    { id: 'l-s1', from: 'listen', to: 's1', dashed: true },
    { id: 'l-s2', from: 'listen', to: 's2', dashed: true },
    { id: 'l-s3', from: 'listen', to: 's3', dashed: true },
    { id: 'l-s0', from: 'listen', to: 's0', dashed: true },
  ],
  intro: {
    problem:
      '서버 하나, 포트 하나로 여러 도메인을 서비스하려면 요청이 어느 사이트 것인지 가려야 한다. 순서를 잘못 이해하면 엉뚱한 사이트가 응답하거나, 모르는 도메인으로 들어온 요청이 첫 번째 사이트를 그대로 보게 된다.',
    why: [
      'nginx는 먼저 listen(주소·포트)으로 후보 server 블록을 추리고, 그중에서 요청의 Host 헤더를 server_name과 비교한다. 비교는 네 단계로 한다. 1) 정확한 이름. 2) *로 시작하는 와일드카드 중 가장 긴 것. 3) *로 끝나는 와일드카드 중 가장 긴 것. 4) 설정에 적힌 순서대로 처음 맞는 정규식.',
      '아무것도 맞지 않으면 그 포트의 default_server가 받는다. 지정하지 않으면 그 포트의 첫 server 블록이 기본이 된다. 모르는 Host는 444(응답 없이 연결 끊기)로 막는 것이 흔한 방법이다.',
    ],
    goals: ['정확한 이름 매칭', '와일드카드 *.api.local', '정규식과 이름 캡처', 'default_server와 444'],
  },
  steps: [
    {
      id: 'up',
      title: '사이트 네 개 띄우기',
      detail: ['한 파일에 server 블록 네 개를 둔다. 모두 같은 listen 80이고 server_name만 다르다.', '응답 본문에 어느 블록이 골랐는지 적게 해서 바로 구분한다.'],
      lab: {
        files: [
          { path: 'compose.yaml', lang: 'yaml', content: COMPOSE },
          { path: 'conf.d/sites.conf', lang: 'text', content: SITES },
        ],
        commands: [
          { cmd: 'mkdir -p ~/nginx-lab/03-server-name/conf.d && cd ~/nginx-lab/03-server-name', note: '위 두 파일을 저장한다' },
          { cmd: 'docker compose up -d', output: '[+] Running 2/2\n ✔ Network 03-server-name_default    Created\n ✔ Container 03-server-name-nginx-1  Started' },
          { cmd: 'docker compose exec nginx nginx -t', output: 'nginx: the configuration file /etc/nginx/nginx.conf syntax is ok\nnginx: configuration file /etc/nginx/nginx.conf test is successful' },
          {
            cmd: 'docker compose exec nginx nginx -T 2>/dev/null | grep server_name',
            note: '적용된 server_name만 모아 본다',
            output: '    server_name _;\n    server_name shop.local www.shop.local;\n    server_name *.api.local;\n    server_name ~^(?<tenant>[a-z]+)\\.saas\\.local$;',
          },
        ],
        check: 'test is successful이 나오고 server_name 네 줄이 보이면 된다.',
      },
      events: [
        { id: 'e1', time: '0s', from: 'pc', to: 'listen', kind: 'command', label: 'compose up', description: '같은 포트에 server 블록 네 개가 올라간다', apply: { nodes: { listen: { items: [chip('a', 'shop'), chip('b', '*.api'), chip('c', '~saas'), chip('d', 'default')] } } } },
        { id: 'e2', time: '0.1s', from: 'listen', to: 's0', kind: 'control', label: 'default_server', description: 'default_server로 표시한 블록이 이 포트의 기본이 된다', apply: { nodes: { s0: { status: 'running' } } } },
        { id: 'e3', time: '0.2s', from: 'listen', to: 'pc', kind: 'response', label: 'server_name ×4', description: 'nginx -T로 네 블록의 server_name을 확인한다', apply: { nodes: { s0: { status: 'idle' } } } },
      ],
    },
    {
      id: 'exact',
      title: '정확한 이름과 와일드카드',
      detail: [
        'curl -H "Host: …"로 Host 헤더만 바꿔 같은 주소로 보낸다. DNS나 /etc/hosts를 고치지 않고도 이름 매칭을 시험할 수 있다.',
        'server_name에는 이름을 여러 개 쓸 수 있고, 비교할 때 대소문자는 가리지 않는다. *.api.local은 v1.api.local처럼 앞부분이 무엇이든 맞는다.',
      ],
      lab: {
        commands: [
          { cmd: 'curl -s -H "Host: shop.local" http://localhost:8088/', output: 'server: shop (host=shop.local)' },
          { cmd: 'curl -s -H "Host: www.SHOP.local" http://localhost:8088/', note: '대소문자는 가리지 않는다', output: 'server: shop (host=www.shop.local)' },
          { cmd: 'curl -s -H "Host: v1.api.local" http://localhost:8088/', output: 'server: wildcard api (host=v1.api.local)' },
        ],
        check: '각 Host가 shop, shop, wildcard api 블록으로 가면 된다. $host는 소문자로 바뀌어 찍힌다.',
      },
      events: [
        { id: 'e1', time: '0s', from: 'pc', to: 'listen', kind: 'request', label: 'Host: shop.local', description: 'Host 헤더를 server_name과 비교한다' },
        { id: 'e2', time: '0.01s', from: 'listen', to: 's1', kind: 'request', label: '정확히 일치', description: '정확한 이름이 가장 먼저 맞는다', apply: { nodes: { s1: { status: 'active' } } } },
        { id: 'e3', time: '0.3s', from: 'pc', to: 'listen', kind: 'request', label: 'Host: www.SHOP.local', description: '대문자가 섞인 Host를 보낸다' },
        { id: 'e4', time: '0.31s', from: 'listen', to: 's1', kind: 'request', label: '소문자로 비교', description: '대소문자를 가리지 않아 www.shop.local과 정확히 맞는다' },
        { id: 'e5', time: '0.6s', from: 'pc', to: 'listen', kind: 'request', label: 'Host: v1.api.local', description: '정확히 맞는 이름이 없는 Host' },
        { id: 'e6', time: '0.61s', from: 'listen', to: 's2', kind: 'request', label: '*.api.local', description: '정확한 이름이 없으니 와일드카드가 맞는다', apply: { nodes: { s1: { status: 'idle' }, s2: { status: 'active' } } } },
      ],
    },
    {
      id: 'regex',
      title: '정규식과 이름 캡처',
      detail: [
        '~로 시작하는 server_name은 정규식이다. (?<tenant>…)처럼 이름을 붙여 캡처하면 그 값을 $tenant 변수로 쓸 수 있다. 테넌트마다 다른 백엔드로 보낼 때 쓴다.',
        '정규식은 정확한 이름과 와일드카드가 모두 맞지 않을 때만, 설정에 적힌 순서대로 검사한다.',
      ],
      lab: {
        commands: [{ cmd: 'curl -s -H "Host: acme.saas.local" http://localhost:8088/', output: 'server: regex tenant=acme' }],
        check: 'tenant=acme가 나오면 된다.',
      },
      events: [
        { id: 'e1', time: '0s', from: 'pc', to: 'listen', kind: 'request', label: 'acme.saas.local', description: 'Host를 server_name과 비교하기 시작한다', apply: { nodes: { s2: { status: 'idle' } } } },
        { id: 'e2', time: '0.01s', from: 'listen', to: 's1', kind: 'error', label: '정확한 이름 ✗', description: 'acme.saas.local과 같은 이름이 없다' },
        { id: 'e3', time: '0.02s', from: 'listen', to: 's2', kind: 'error', label: '와일드카드 ✗', description: '*.api.local에도 맞지 않는다' },
        { id: 'e4', time: '0.03s', from: 'listen', to: 's3', kind: 'request', label: 'tenant=acme', description: '정규식이 맞고 이름 캡처로 tenant를 뽑는다', apply: { nodes: { s2: { status: 'idle' }, s3: { status: 'active' } } } },
      ],
    },
    {
      id: 'default',
      title: '모르는 Host는 default_server로',
      detail: [
        '어떤 이름과도 맞지 않는 요청, 또는 Host 없이 IP로 들어온 요청은 default_server가 받는다. 여기서는 444를 돌려준다. 444는 nginx만의 특수 코드로, 응답을 보내지 않고 연결을 닫는다.',
        'default_server를 따로 두지 않으면 그 포트의 첫 server 블록이 기본이 되어, 모르는 도메인으로도 첫 사이트가 보인다.',
      ],
      lab: {
        commands: [
          { cmd: 'curl -sS -H "Host: unknown.local" http://localhost:8088/', output: 'curl: (52) Empty reply from server' },
          { cmd: 'curl -sS http://localhost:8088/', note: 'Host가 localhost인 요청도 맞는 이름이 없다', output: 'curl: (52) Empty reply from server' },
        ],
        check: '두 요청 모두 Empty reply from server면 된다.',
      },
      events: [
        { id: 'e1', time: '0s', from: 'pc', to: 'listen', kind: 'request', label: 'unknown.local', description: '맞는 server_name이 하나도 없다' },
        { id: 'e2', time: '0.01s', from: 'listen', to: 's0', kind: 'control', label: 'default_server', description: '그 포트의 default_server가 받는다', apply: { nodes: { s3: { status: 'idle' }, s0: { status: 'active' } } } },
        { id: 'e3', time: '0.02s', from: 's0', to: 'pc', kind: 'error', label: '444 끊기', description: '응답 없이 연결을 닫는다', apply: { nodes: { s0: { status: 'idle' } } } },
      ],
    },
  ],
  summary: {
    points: [
      'nginx는 listen으로 후보를 추린 뒤 Host 헤더를 server_name과 비교한다.',
      '순서는 정확한 이름 → 앞 와일드카드(*.example) → 뒤 와일드카드(example.*) → 적힌 순서의 첫 정규식이다.',
      '아무것도 맞지 않으면 default_server(없으면 첫 server 블록)가 받는다. 444로 모르는 Host를 막는다.',
      'curl -H "Host: …"로 DNS를 고치지 않고 이름 매칭을 시험한다.',
    ],
    commands: ['curl -s -H "Host: shop.local" http://localhost:8088/', 'docker compose exec nginx nginx -T 2>/dev/null | grep server_name'],
  },
}

export default lesson
