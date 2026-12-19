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

const conf = (opts: string) => `# 클라이언트 IP마다 초당 5개. 상태는 10MB 공유 메모리에 둔다
limit_req_zone $binary_remote_addr zone=perip:10m rate=5r/s;

server {
    listen 80;
    limit_req_status 429;
    limit_req_log_level warn;

    location /api/ {
        limit_req zone=perip${opts};
        proxy_pass http://app:80/;
    }
}
`

const TEN = 'for i in $(seq 1 10); do curl -s -o /dev/null -w "%{http_code} " localhost:8088/api/; done; echo'
const TEN_T = 'for i in $(seq 1 10); do curl -s -o /dev/null -w "%{http_code}:%{time_total} " localhost:8088/api/; done; echo'

const lesson: Lesson = {
  id: 'nginx-lab-10-rate-limit',
  category: 'nginx-lab',
  order: 10,
  section: 'Part3. 프록시',
  title: '요청 제한(limit_req)',
  subtitle: 'IP마다 요청 속도를 제한하고, burst와 nodelay의 차이를 연속 요청으로 본다',
  related: ['nginx-rate-limit', 'nginx-reverse-proxy', 'kafka-consumer-lag'],
  lab: {
    prerequisites: ['Docker Desktop 실행 중, 호스트 포트 8088이 비어 있을 것 (앞 장 실습은 그 장의 정리 명령으로 내린다)'],
    cleanup: ['cd ~/nginx-lab/10-rate-limit && docker compose down'],
  },
  nodes: [
    { id: 'pc', label: 'curl × 10', kind: 'client', x: 110, y: 290, w: 160, sublabel: '연달아 요청' },
    { id: 'zone', label: 'zone perip', kind: 'cache', x: 420, y: 110, w: 190, sublabel: '5r/s · 10MB', items: [] },
    { id: 'nginx', label: 'limit_req', kind: 'proxy', x: 420, y: 290, w: 190, sublabel: '리키 버킷', items: [] },
    { id: 'app', label: 'app', kind: 'container', x: 780, y: 290, w: 180, sublabel: 'whoami' },
    { id: 'log', label: 'error.log', kind: 'monitor', x: 420, y: 490, w: 220, sublabel: 'limit_req_log_level warn', items: [] },
  ],
  edges: [
    { id: 'pc-nginx', from: 'pc', to: 'nginx' },
    { id: 'nginx-zone', from: 'nginx', to: 'zone', dashed: true },
    { id: 'nginx-app', from: 'nginx', to: 'app' },
    { id: 'nginx-log', from: 'nginx', to: 'log', dashed: true },
  ],
  intro: {
    problem:
      '로그인이나 검색 API에 한 클라이언트가 초당 수백 번 요청하면 백엔드가 버티지 못하고 다른 사용자까지 느려진다. 크롤러나 무차별 대입 공격도 막아야 한다.',
    why: [
      'limit_req는 키(여기서는 클라이언트 IP)마다 요청 속도를 잰다. nginx 문서는 이 방식을 리키 버킷(leaky bucket)이라고 부른다. 바닥에 구멍 난 양동이처럼, 요청이 얼마나 몰려 들어오든 일정한 속도로만 빠져나간다. rate=5r/s는 0.2초에 하나씩 통과시킨다는 뜻이다. 상태는 limit_req_zone의 공유 메모리에 두어 모든 worker가 같이 센다. 10MB면 IP 약 16만 개를 기억한다.',
      '정해진 속도를 넘은 요청은 거부(기본 503, 여기서는 429)된다. burst는 넘친 요청을 몇 개까지 줄 세워 기다리게 할지, nodelay는 줄 선 요청을 기다리지 않고 바로 처리할지를 정한다.',
    ],
    goals: ['rate=5r/s만 두면 생기는 일', 'burst로 줄 세우기', 'nodelay로 기다림 없이 처리', '거부 로그 읽기'],
  },
  steps: [
    {
      id: 'strict',
      title: 'burst 없이 5r/s',
      detail: [
        '연달아 10번 보내면 첫 요청만 통과하고 나머지는 429다. 5r/s는 "1초에 5개까지 몰아서"가 아니라 "0.2초에 하나"라서, 사이가 0.2초보다 짧은 요청은 모두 넘친 것이 된다.',
        '그래서 burst 없이 쓰면 정상 사용자도 쉽게 막힌다.',
      ],
      lab: {
        files: [
          { path: 'compose.yaml', lang: 'yaml', content: COMPOSE },
          { path: 'conf.d/default.conf', lang: 'text', content: conf('') },
        ],
        commands: [
          { cmd: 'mkdir -p ~/nginx-lab/10-rate-limit/conf.d && cd ~/nginx-lab/10-rate-limit', note: '위 두 파일을 저장한다' },
          { cmd: 'docker compose up -d', output: '[+] Running 3/3\n ✔ Network 10-rate-limit_default    Created\n ✔ Container 10-rate-limit-app-1    Started\n ✔ Container 10-rate-limit-nginx-1  Started' },
          { cmd: TEN, output: '200 429 429 429 429 429 429 429 429 429' },
        ],
        check: '첫 번째만 200이고 나머지가 429면 된다.',
      },
      events: [
        { id: 'e1', time: '0s', from: 'pc', to: 'nginx', kind: 'request', label: '1번째', description: '첫 요청은 통과한다', apply: { nodes: { zone: { items: [chip('ip', '192.168.65.1 · 사용')] } } } },
        { id: 'e2', time: '0.01s', from: 'nginx', to: 'app', kind: 'request', label: '200', description: '백엔드로 넘긴다' },
        { id: 'e3', time: '0.02s', from: 'pc', to: 'nginx', kind: 'request', label: '2–10번째', description: '0.2초가 지나기 전에 연달아 온다' },
        { id: 'e4', time: '0.03s', from: 'nginx', to: 'pc', kind: 'error', label: '429 × 9', description: '넘친 요청은 백엔드에 보내지 않고 바로 429로 돌려준다', apply: { nodes: { pc: { items: [chip('ok', '200 × 1'), chip('no', '429 × 9', 'warn')] } } } },
      ],
    },
    {
      id: 'burst',
      title: 'burst=5로 줄 세우기',
      detail: [
        'burst=5면 넘친 요청을 5개까지 줄 세워 두고 0.2초 간격으로 내보낸다. 연달아 보내는 curl은 앞 요청이 끝나야 다음을 보내므로, 각 요청이 0.2초씩 기다렸다가 모두 200을 받는다.',
        '사용자는 실패 대신 지연을 겪는다. 줄이 5개를 넘을 만큼 한꺼번에 몰리면 그때는 429가 난다.',
      ],
      lab: {
        files: [{ path: 'conf.d/default.conf', lang: 'text', content: conf(' burst=5') }],
        commands: [
          { cmd: 'docker compose exec nginx nginx -s reload', note: 'burst=5를 넣고 저장한 뒤' },
          { cmd: TEN_T, output: '200:0.004546 200:0.189405 200:0.191698 200:0.184153 200:0.186372 200:0.188781 200:0.188478 200:0.188889 200:0.190730 200:0.173619' },
        ],
        check: '모두 200이고, 두 번째부터 0.2초 가까이 걸리면 된다.',
      },
      events: [
        { id: 'e1', time: '0s', from: 'pc', to: 'nginx', kind: 'request', label: '1번째', description: '버킷이 비어 있어 바로 통과한다', apply: { nodes: { pc: { items: [] } } } },
        { id: 'e2', time: '0.004s', from: 'nginx', to: 'app', kind: 'request', label: '200 · 0.004초', description: '첫 요청은 기다리지 않는다' },
        { id: 'e3', time: '0.01s', from: 'pc', to: 'nginx', kind: 'request', label: '2번째', description: '0.2초가 지나기 전에 와서 줄(burst)에 선다', apply: { nodes: { nginx: { items: [chip('q', '대기 1 / 5', 'warn')] } } } },
        { id: 'e4', time: '0.2s', from: 'nginx', to: 'nginx', kind: 'control', label: '0.2초 대기', description: '버킷이 0.2초에 하나씩 비워질 때까지 기다린다' },
        { id: 'e5', time: '0.2s', from: 'nginx', to: 'app', kind: 'request', label: '200 · 0.19초', description: '자리가 나면 줄에서 꺼내 백엔드로 보낸다', apply: { nodes: { nginx: { items: [] } } } },
        { id: 'e6', time: '1.8s', from: 'nginx', to: 'pc', kind: 'response', label: '200 × 10', description: '3–10번째도 같은 식으로 0.2초씩 기다려 모두 200을 받는다', apply: { nodes: { pc: { items: [chip('ok', '200 × 10')] } } } },
      ],
    },
    {
      id: 'nodelay',
      title: 'nodelay로 기다림 없이',
      detail: [
        'burst=5 nodelay는 줄에 설 수 있는 6개(1 + burst 5)를 기다리지 않고 바로 처리한다. 그다음부터는 줄 자리가 0.2초에 하나씩 비므로 그 전에 온 요청은 429다.',
        '짧게 몰리는 정상 트래픽은 지연 없이 받고, 계속 몰아치는 요청만 막는다. API 제한에 흔히 쓰는 조합이다.',
      ],
      lab: {
        files: [{ path: 'conf.d/default.conf', lang: 'text', content: conf(' burst=5 nodelay') }],
        commands: [
          { cmd: 'sleep 2 && docker compose exec nginx nginx -s reload', note: 'nodelay를 넣고 저장한 뒤, 버킷이 빌 때까지 잠깐 기다린다' },
          { cmd: TEN_T, output: '200:0.003264 200:0.002493 200:0.002042 200:0.002241 200:0.003498 200:0.002014 429:0.001315 429:0.001213 429:0.001866 429:0.001263' },
        ],
        check: '앞의 6개가 지연 없이 200, 나머지가 429면 된다.',
      },
      events: [
        { id: 'e1', time: '0s', from: 'pc', to: 'nginx', kind: 'request', label: '1–6번째', description: '버스트 자리만큼은 바로 통과한다', apply: { nodes: { nginx: { items: [chip('q', 'burst 5 · nodelay')] } } } },
        { id: 'e2', time: '0.01s', from: 'nginx', to: 'app', kind: 'request', label: '200 × 6', description: '기다림 없이 백엔드로 간다' },
        { id: 'e3', time: '0.02s', from: 'nginx', to: 'pc', kind: 'error', label: '429 × 4', description: '자리가 다 차 나머지는 거부한다', apply: { nodes: { pc: { items: [chip('ok', '200 × 6'), chip('no', '429 × 4', 'warn')] } } } },
      ],
    },
    {
      id: 'logs',
      title: '거부 로그 읽기',
      detail: [
        '거부될 때마다 에러 로그에 limiting requests 줄이 남는다. excess는 그 순간 버킷이 넘친 정도, zone은 어느 제한에 걸렸는지다.',
        '거부 줄은 기본으로 error 수준으로 남는다. limit_req_log_level warn을 주면 거부 줄은 [warn], 진짜 오류는 [error]로 남는다. 그래서 grep "\\[error\\]"로 실제 오류만 가려낼 수 있다.',
        '줄이 너무 많으면 limit_req_dry_run on으로 먼저 걸릴 요청만 기록해 보고 값을 정한다.',
      ],
      lab: {
        commands: [
          {
            cmd: 'docker compose logs --no-log-prefix nginx | grep "limiting requests" | tail -1',
            output: '2026/12/18 10:53:06 [warn] 55#55: *47 limiting requests, excess: 5.355 by zone "perip", client: 192.168.65.1, server: , request: "GET /api/ HTTP/1.1", host: "localhost:8088"',
          },
        ],
        check: 'limiting requests, excess … by zone "perip" 줄이 있으면 된다.',
      },
      events: [
        { id: 'e1', time: '0s', from: 'zone', to: 'nginx', kind: 'data', label: 'excess 5.355', description: '공유 메모리의 기록으로 버킷이 얼마나 넘쳤는지 계산한다' },
        { id: 'e2', time: '0.05s', from: 'nginx', to: 'log', kind: 'error', label: '[warn] limiting requests', description: '거부할 때마다 excess와 zone 이름을 warn 수준으로 남긴다', apply: { nodes: { log: { items: [chip('w', '[warn] limiting requests', 'warn'), chip('z', 'zone "perip"')] } } } },
        { id: 'e3', time: '0.1s', from: 'log', to: 'pc', kind: 'response', label: 'docker compose logs', description: 'grep으로 limiting requests 줄을 찾아 읽는다' },
      ],
    },
  ],
  summary: {
    points: [
      'limit_req_zone은 키(IP)마다 속도를 공유 메모리에서 센다. rate=5r/s는 0.2초에 하나다.',
      'burst 없이 쓰면 연달아 오는 정상 요청도 거부된다.',
      'burst는 넘친 요청을 줄 세워 지연시키고, nodelay는 줄 자리만큼 바로 처리한 뒤 나머지를 거부한다.',
      'limit_req_status 429로 상태 코드를, 에러 로그의 limiting requests로 거부를 확인한다.',
    ],
    commands: [TEN_T, 'docker compose logs --no-log-prefix nginx | grep "limiting requests"'],
  },
}

export default lesson
