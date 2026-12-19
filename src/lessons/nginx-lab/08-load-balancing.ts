import type { Lesson } from '../types'

const COMPOSE = `services:
  nginx:
    image: nginx:1.30.9
    ports:
      - "8088:80"
    volumes:
      - ./conf.d:/etc/nginx/conf.d:ro
    depends_on:
      - app1
      - app2
      - app3
  app1:
    image: traefik/whoami:v1.12.0
    hostname: app-1
  app2:
    image: traefik/whoami:v1.12.0
    hostname: app-2
  app3:
    image: traefik/whoami:v1.12.0
    hostname: app-3
`

const conf = (zone: boolean, weight = false) => `upstream app {
${zone ? '    zone app 64k;\n' : ''}    server app1:80${weight ? ' weight=4' : ''} max_fails=2 fail_timeout=10s;
    server app2:80 max_fails=2 fail_timeout=10s;
    server app3:80 max_fails=2 fail_timeout=10s;
}

server {
    listen 80;

    location / {
        proxy_pass http://app;
        proxy_set_header Host $host;
        proxy_connect_timeout 1s;
        proxy_next_upstream error timeout http_502 http_503;
    }
}
`

const COUNT = 'for i in $(seq 1 6); do curl -s localhost:8088/ | grep Hostname; done | sort | uniq -c'

const lesson: Lesson = {
  id: 'nginx-lab-08-load-balancing',
  category: 'nginx-lab',
  order: 8,
  section: 'Part3. 프록시',
  title: '로드 밸런싱과 장애 넘김',
  subtitle: '백엔드 세 개에 요청을 나누고, 하나가 죽으면 다른 서버로 넘기는 과정을 본다',
  related: ['nginx-load-balancing', 'nginx-reverse-proxy', 'k8s-service'],
  lab: {
    prerequisites: ['Docker Desktop 실행 중, 호스트 포트 8088이 비어 있을 것 (앞 장 실습은 그 장의 정리 명령으로 내린다)', '7장의 리버스 프록시 설정을 이해한 상태'],
    cleanup: ['cd ~/nginx-lab/08-load-balancing && docker compose down'],
  },
  nodes: [
    { id: 'pc', label: 'curl', kind: 'client', x: 110, y: 300, w: 150, sublabel: '6번 요청' },
    { id: 'w1', label: 'worker A', kind: 'proxy', x: 370, y: 200, w: 170, sublabel: 'upstream 상태' },
    { id: 'w2', label: 'worker B', kind: 'proxy', x: 370, y: 400, w: 170, sublabel: 'upstream 상태' },
    { id: 'zone', label: 'zone app', kind: 'cache', x: 370, y: 540, w: 170, sublabel: '공유 메모리', status: 'hidden' },
    { id: 'a1', label: 'app-1', kind: 'container', x: 790, y: 150, w: 180, sublabel: 'whoami' },
    { id: 'a2', label: 'app-2', kind: 'container', x: 790, y: 300, w: 180, sublabel: 'whoami' },
    { id: 'a3', label: 'app-3', kind: 'container', x: 790, y: 450, w: 180, sublabel: 'whoami' },
  ],
  edges: [
    { id: 'pc-w1', from: 'pc', to: 'w1' },
    { id: 'pc-w2', from: 'pc', to: 'w2' },
    { id: 'w1-a1', from: 'w1', to: 'a1' },
    { id: 'w1-a2', from: 'w1', to: 'a2', dashed: true },
    { id: 'w1-a3', from: 'w1', to: 'a3', dashed: true },
    { id: 'w2-a1', from: 'w2', to: 'a1' },
    { id: 'w1-zone', from: 'w1', to: 'zone', dashed: true, hidden: true },
    { id: 'w2-zone', from: 'w2', to: 'zone', dashed: true, hidden: true },
  ],
  intro: {
    problem:
      '백엔드 하나로는 늘어나는 요청을 감당할 수 없고, 그 하나가 죽으면 서비스가 멈춘다. 여러 대로 늘려도 요청을 고르게 나누고 죽은 서버를 피해 가는 장치가 없으면 소용이 없다.',
    why: [
      'nginx의 upstream 블록에 백엔드를 나열하면 기본적으로 라운드로빈으로 나눈다. weight로 비율을 바꾸고, least_conn이나 ip_hash로 방식을 바꿀 수 있다.',
      '서버가 fail_timeout 안에 max_fails번 실패하면 nginx는 그 서버를 fail_timeout 동안 빼고, proxy_next_upstream에 적은 실패(연결 오류, 시간 초과, 502 등)가 나면 같은 요청을 다음 서버로 다시 보낸다. 다만 upstream 상태는 worker마다 따로라서, zone으로 공유 메모리를 주지 않으면 결과가 예상과 다르게 보인다. 이 장에서 직접 확인한다.',
    ],
    goals: ['zone 없이 본 라운드로빈의 착시', 'zone으로 worker 간 상태 공유', 'weight로 비율 바꾸기', '백엔드 하나를 멈췄을 때의 장애 넘김', 'fail_timeout 뒤 복귀'],
  },
  steps: [
    {
      id: 'surprise',
      title: '라운드로빈인데 app-1만 나온다',
      detail: [
        '먼저 zone 없이 띄워 6번 요청한다. 고르게 나뉠 것 같지만 띄운 직후 첫 6번은 app-1만 나오기 쉽다. 같은 명령을 몇 번 더 돌리면 worker마다 순서가 진행돼 점점 섞인다.',
        'curl은 요청마다 새 연결을 맺고, 연결은 여러 worker 중 하나가 받는다. upstream의 라운드로빈 위치는 worker마다 따로 기억하므로, 처음 요청을 받은 worker들은 모두 첫 서버 app-1부터 시작한다.',
      ],
      lab: {
        files: [
          { path: 'compose.yaml', lang: 'yaml', content: COMPOSE },
          { path: 'conf.d/default.conf', lang: 'text', content: conf(false) },
        ],
        commands: [
          { cmd: 'mkdir -p ~/nginx-lab/08-load-balancing/conf.d && cd ~/nginx-lab/08-load-balancing', note: '위 두 파일을 저장한다 (zone 줄 없음)' },
          { cmd: 'docker compose up -d', output: '[+] Running 5/5\n ✔ Network 08-load-balancing_default    Created\n ✔ Container 08-load-balancing-app1-1   Started\n ✔ Container 08-load-balancing-app2-1   Started\n ✔ Container 08-load-balancing-app3-1   Started\n ✔ Container 08-load-balancing-nginx-1  Started' },
          { cmd: COUNT, output: '      6 Hostname: app-1' },
        ],
        check: '띄운 직후 첫 실행에서 app-1에 몰리면 이 단계의 설명대로다. 다시 돌리면 4/1/1, 2/2/2처럼 섞인다. 어느 worker가 연결을 받는지는 커널이 정해서 매번 같지는 않다.',
      },
      events: [
        { id: 'e1', time: '0s', from: 'pc', to: 'w1', kind: 'request', label: '1번째', description: '새 연결을 worker A가 받는다' },
        { id: 'e2', time: '0.01s', from: 'w1', to: 'a1', kind: 'request', label: 'A의 첫 순서', description: 'worker A는 자기 순서대로 app-1부터 보낸다' },
        { id: 'e3', time: '0.5s', from: 'pc', to: 'w2', kind: 'request', label: '2번째', description: '다음 연결은 worker B가 받는다' },
        { id: 'e4', time: '0.51s', from: 'w2', to: 'a1', kind: 'request', label: 'B의 첫 순서', description: 'worker B도 자기 순서는 처음이라 다시 app-1로 간다', apply: { nodes: { a1: { status: 'active' } } } },
      ],
    },
    {
      id: 'zone',
      title: 'zone으로 상태 공유하기',
      detail: [
        'upstream에 zone app 64k;를 넣으면 라운드로빈 위치와 실패 횟수가 worker들이 함께 쓰는 공유 메모리에 저장된다. 이제 어느 worker가 받든 순서가 이어진다.',
        'zone은 장애 판정(max_fails)도 공유하게 해 주므로, 백엔드가 여럿이면 넣어 두는 편이 좋다.',
        '1.29.7부터 nginx는 백엔드 연결을 keepalive로 재사용하는 것이 기본이다. 연결이 재사용돼도 분배는 요청 단위다. 요청마다 라운드로빈으로 서버를 고른 뒤, 그 서버로 열려 있는 연결이 있으면 쓴다.',
      ],
      lab: {
        files: [{ path: 'conf.d/default.conf', lang: 'text', content: conf(true) }],
        commands: [
          { cmd: 'docker compose exec nginx nginx -t && docker compose exec nginx nginx -s reload', note: 'zone 줄을 넣고 저장한 뒤' },
          { cmd: COUNT, output: '      2 Hostname: app-1\n      2 Hostname: app-2\n      2 Hostname: app-3' },
        ],
        check: '세 서버가 2번씩 나오면 된다.',
      },
      enter: { nodes: { zone: { status: 'idle' }, a1: { status: 'idle' } }, edges: { 'w1-zone': { hidden: false }, 'w2-zone': { hidden: false } } },
      events: [
        { id: 'e0', time: '0s', from: 'w1', to: 'a1', kind: 'request', label: 'app-1', description: 'worker A가 첫 요청을 app-1로 보낸다', apply: { nodes: { a1: { status: 'active' } } } },
        { id: 'e1', time: '0.01s', from: 'w1', to: 'zone', kind: 'data', label: '다음 = app-2', description: 'worker A가 공유 메모리의 순서를 app-2로 넘긴다', apply: { nodes: { a1: { status: 'idle' }, zone: { sublabel: '다음: app-2' } } } },
        { id: 'e2', time: '0.5s', from: 'w2', to: 'zone', kind: 'request', label: '순서 읽기', description: 'worker B는 공유된 순서를 읽는다' },
        { id: 'e3', time: '0.51s', from: 'w2', to: 'a2', kind: 'request', label: 'app-2', description: '이어서 app-2로 보낸다. 6번이면 2번씩 나뉜다', apply: { nodes: { a2: { status: 'active' } } } },
      ],
    },
    {
      id: 'weight',
      title: 'weight로 비율 바꾸기',
      detail: ['app1에 weight=4를 주면 4:1:1 비율이 된다. 사양이 다른 서버를 섞을 때 쓴다.', '12번 요청하면 app-1이 8번쯤, 나머지가 2번씩 나온다.'],
      lab: {
        files: [{ path: 'conf.d/default.conf', lang: 'text', content: conf(true, true) }],
        commands: [
          {
            cmd: 'docker compose exec nginx nginx -t && docker compose exec nginx nginx -s reload',
            note: 'weight=4를 넣고 저장한 뒤',
            output: 'nginx: the configuration file /etc/nginx/nginx.conf syntax is ok\nnginx: configuration file /etc/nginx/nginx.conf test is successful\n2026/12/18 10:51:40 [notice] 58#58: signal process started',
          },
          { cmd: 'for i in $(seq 1 12); do curl -s localhost:8088/ | grep Hostname; done | sort | uniq -c', output: '      8 Hostname: app-1\n      2 Hostname: app-2\n      2 Hostname: app-3' },
        ],
        check: 'app-1이 8번, 나머지가 2번씩이면 된다.',
      },
      enter: { nodes: { a2: { status: 'idle' } } },
      events: [
        { id: 'e1', time: '0s', from: 'w1', to: 'zone', kind: 'control', label: 'weight 4:1:1', description: 'reload로 새 비율이 공유 메모리에 올라간다', apply: { nodes: { zone: { sublabel: '4 : 1 : 1' } } } },
        { id: 'e2', time: '0.1s', from: 'w1', to: 'a1', kind: 'request', label: 'weight 4', description: '12번 중 8번은 app-1로 간다', apply: { nodes: { a1: { sublabel: 'weight 4 · 8/12' } } } },
        { id: 'e3', time: '0.2s', from: 'w2', to: 'a2', kind: 'request', label: 'weight 1', description: 'app-2는 2번', apply: { nodes: { a2: { sublabel: 'weight 1 · 2/12' } } } },
        { id: 'e4', time: '0.3s', from: 'w1', to: 'a3', kind: 'request', label: 'weight 1', description: 'app-3도 2번', apply: { nodes: { a3: { sublabel: 'weight 1 · 2/12' } } } },
      ],
    },
    {
      id: 'failover',
      title: '백엔드 하나를 멈추면',
      detail: [
        'app2를 멈추면 nginx가 시작할 때 풀어 둔 app2의 IP로 연결을 시도하다 1초(proxy_connect_timeout) 뒤 실패한다. proxy_next_upstream에 timeout이 있으므로 같은 요청을 다음 서버로 다시 보내 사용자는 200을 받는다. 대신 그 요청은 1초 늦다.',
        '10초(fail_timeout) 안에 2번(max_fails) 실패하면 app2를 10초 동안 아예 빼서 더는 늦어지지 않는다. 시간이 지나면 다시 시도해 보고, 살아 있으면 돌려 넣는다.',
      ],
      lab: {
        files: [{ path: 'conf.d/default.conf', lang: 'text', content: conf(true) }],
        commands: [
          {
            cmd: 'docker compose exec nginx nginx -t && docker compose exec nginx nginx -s reload',
            note: 'weight=4를 지워 zone 단계 설정으로 되돌리고 저장한 뒤',
            output: 'nginx: the configuration file /etc/nginx/nginx.conf syntax is ok\nnginx: configuration file /etc/nginx/nginx.conf test is successful\n2026/12/18 10:51:48 [notice] 80#80: signal process started',
          },
          { cmd: 'docker compose stop app2', output: '[+] Stopping 1/1\n ✔ Container 08-load-balancing-app2-1  Stopped' },
          { cmd: 'for i in $(seq 1 9); do curl -s -o /dev/null -w "%{http_code} %{time_total}\\n" localhost:8088/; done', note: '모두 200이지만 두 번은 1초쯤 걸린다', output: '200 0.002291\n200 1.005079\n200 0.002111\n200 0.002514\n200 1.007844\n200 0.005889\n200 0.006345\n200 0.003741\n200 0.003372' },
          {
            cmd: 'docker compose logs --no-log-prefix nginx | grep -E "\\[(warn|error)\\]" | tail -2',
            output:
              '2026/12/18 10:51:51 [warn] 105#105: *104 upstream server temporarily disabled while connecting to upstream, client: 192.168.65.1, server: , request: "GET / HTTP/1.1", upstream: "http://172.24.0.2:80/", host: "localhost:8088"\n2026/12/18 10:51:51 [error] 105#105: *104 upstream timed out (110: Connection timed out) while connecting to upstream, client: 192.168.65.1, server: , request: "GET / HTTP/1.1", upstream: "http://172.24.0.2:80/", host: "localhost:8088"',
          },
          { cmd: 'docker compose start app2 && sleep 11 && ' + COUNT, note: 'fail_timeout이 지나면 돌아온다', output: '      2 Hostname: app-1\n      2 Hostname: app-2\n      2 Hostname: app-3' },
        ],
        check: '멈춘 동안에도 모두 200이고, 로그에 temporarily disabled가 있으며, 다시 켜고 10초 뒤 app-2가 돌아오면 된다.',
      },
      enter: { nodes: { a1: { sublabel: 'whoami' }, a2: { sublabel: 'whoami' }, a3: { sublabel: 'whoami' }, zone: { sublabel: '공유 메모리' } } },
      events: [
        { id: 'e1', time: '0s', from: 'a2', to: 'a2', kind: 'command', label: 'stop app2', description: 'app2 컨테이너를 멈춘다', apply: { nodes: { a2: { status: 'stopped' } } } },
        { id: 'e2', time: '1s', from: 'w1', to: 'a2', kind: 'error', label: '1초 timeout', description: '옛 IP로 연결하다 시간 초과가 난다' },
        { id: 'e3', time: '1.01s', from: 'w1', to: 'a3', kind: 'request', label: 'next_upstream', description: '같은 요청을 app-3으로 다시 보내 200을 돌려준다', apply: { nodes: { a3: { status: 'active' } } } },
        { id: 'e4', time: '2s', from: 'zone', to: 'w2', kind: 'control', label: '10초 제외', description: '2번 실패해 app2를 10초 동안 뺀다. worker B도 공유 메모리로 안다', apply: { nodes: { a2: { status: 'removed' }, a3: { status: 'idle' } } } },
        { id: 'e5', time: '12s', from: 'w1', to: 'a2', kind: 'request', label: '복귀', description: '다시 켜진 app2가 fail_timeout 뒤 순서에 돌아온다', apply: { nodes: { a2: { status: 'idle' } } } },
      ],
    },
  ],
  summary: {
    points: [
      'upstream의 기본 분배는 라운드로빈이고, weight로 비율을 바꾼다.',
      'upstream 상태는 worker마다 따로라서 zone으로 공유 메모리를 줘야 순서와 실패 횟수가 이어진다.',
      'max_fails와 fail_timeout으로 실패한 서버를 잠시 빼고, proxy_next_upstream으로 실패한 요청을 다음 서버로 다시 보낸다.',
      '빼기 전까지는 연결 시간 초과만큼 늦어지므로 proxy_connect_timeout을 짧게 둔다.',
    ],
    commands: [COUNT, 'docker compose stop app2', 'docker compose logs --no-log-prefix nginx | grep "temporarily disabled"'],
  },
}

export default lesson
