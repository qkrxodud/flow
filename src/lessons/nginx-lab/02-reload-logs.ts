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
        add_header X-Lab "reloaded" always;
    }
}
`

const lesson: Lesson = {
  id: 'nginx-lab-02-reload-logs',
  category: 'nginx-lab',
  order: 2,
  section: 'Part1. 시작',
  title: 'reload·시그널·로그',
  subtitle: '설정을 검사한 뒤 끊김 없이 적용하고, 접근·에러 로그를 읽는다',
  related: ['nginx-architecture', 'docker-restart-healthcheck', 'nginx-why'],
  lab: {
    prerequisites: ['Docker Desktop 실행 중', '호스트 포트 8088이 비어 있을 것. 1장 실습을 띄워 두었다면 1장 정리 명령으로 내린다', '1장에서 본 conf.d·html 폴더 마운트 방식'],
    cleanup: ['cd ~/nginx-lab/02-reload-logs && docker compose down'],
  },
  nodes: [
    { id: 'pc', label: '내 터미널', kind: 'client', x: 110, y: 100, w: 150, sublabel: 'nginx -t · -s reload' },
    { id: 'conf', label: 'conf.d', kind: 'file', x: 110, y: 330, w: 170, sublabel: 'default.conf', items: [chip('v', 'v1')] },
    { id: 'master', label: 'master', kind: 'proxy', x: 420, y: 200, w: 180, sublabel: 'PID 1' },
    { id: 'oldw', label: 'worker (옛)', kind: 'proxy', x: 700, y: 120, w: 190, sublabel: '옛 설정' },
    { id: 'neww', label: 'worker (새)', kind: 'proxy', x: 700, y: 300, w: 190, sublabel: '새 설정', status: 'hidden' },
    { id: 'logs', label: 'docker logs', kind: 'monitor', x: 420, y: 480, w: 200, sublabel: 'stdout · stderr', items: [] },
  ],
  edges: [
    { id: 'pc-master', from: 'pc', to: 'master', label: 'signal' },
    { id: 'master-conf', from: 'master', to: 'conf', label: 'read' },
    { id: 'master-old', from: 'master', to: 'oldw' },
    { id: 'master-new', from: 'master', to: 'neww', hidden: true },
    { id: 'old-logs', from: 'oldw', to: 'logs', dashed: true },
    { id: 'master-logs', from: 'master', to: 'logs', dashed: true },
  ],
  intro: {
    problem:
      '설정을 바꿀 때마다 컨테이너를 재시작하면 그동안 들어오던 요청이 끊긴다. 더 나쁘게는, 문법이 틀린 설정으로 재시작하면 nginx가 아예 뜨지 않아 서비스가 멈춘다.',
    why: [
      'nginx는 설정을 바꾸는 표준 절차를 갖고 있다. 먼저 nginx -t로 새 설정을 검사하고, 통과하면 master에 reload(SIGHUP) 시그널을 보낸다. master는 새 설정으로 새 worker를 띄우고, 옛 worker는 처리 중이던 요청을 마친 뒤 조용히 끝낸다.',
      '새 설정이 틀리면 reload는 거부되고 옛 worker가 계속 일한다. 공식 이미지는 접근 로그와 에러 로그를 stdout·stderr로 연결해 두었기 때문에 docker logs로 바로 읽는다.',
    ],
    goals: ['nginx -t로 틀린 설정 잡기', 'nginx -s reload와 SIGHUP', '옛 worker가 끝나고 새 worker가 뜨는 과정', 'docker logs로 접근·에러 로그 읽기'],
  },
  steps: [
    {
      id: 'up',
      title: '실습 컨테이너 띄우기',
      detail: ['1장과 같은 구조로 이 장의 폴더를 만든다. 아직 add_header X-Lab 줄이 없는 상태로 시작한다.', '요청을 두 번 보내 접근 로그를 남겨 둔다.'],
      lab: {
        files: [
          { path: 'compose.yaml', lang: 'yaml', content: COMPOSE },
          { path: 'conf.d/default.conf', lang: 'text', content: CONF.replace('        add_header X-Lab "reloaded" always;\n', '') },
          { path: 'html/index.html', lang: 'text', content: '<h1>hello nginx-lab</h1>\n' },
        ],
        commands: [
          { cmd: 'mkdir -p ~/nginx-lab/02-reload-logs/{conf.d,html} && cd ~/nginx-lab/02-reload-logs', note: '위 파일 세 개를 저장한다' },
          { cmd: 'docker compose up -d', output: '[+] Running 2/2\n ✔ Network 02-reload-logs_default    Created\n ✔ Container 02-reload-logs-nginx-1  Started' },
          { cmd: 'curl -s -o /dev/null -w "%{http_code}\\n" http://localhost:8088/ && curl -s -o /dev/null -w "%{http_code}\\n" http://localhost:8088/nope', note: '로그에 남길 요청 두 개', output: '200\n404' },
        ],
        check: '200과 404가 차례로 나오면 된다. 연결이 거부되면 docker compose ps로 컨테이너가 떠 있는지 본다.',
      },
      events: [
        { id: 'e1', time: '0s', from: 'pc', to: 'master', kind: 'command', label: 'compose up', description: '컨테이너가 뜨고 master가 시작된다', apply: { nodes: { master: { status: 'active' } } } },
        { id: 'e2', time: '0.1s', from: 'master', to: 'conf', kind: 'request', label: 'v1 읽기', description: 'master가 설정 v1을 읽는다' },
        { id: 'e3', time: '0.2s', from: 'master', to: 'oldw', kind: 'control', label: 'fork', description: 'worker들이 v1 설정으로 일한다', apply: { nodes: { master: { status: 'idle' }, oldw: { status: 'running', sublabel: 'v1 설정' } } } },
        { id: 'e4', time: '1s', from: 'pc', to: 'oldw', kind: 'request', label: 'GET / · /nope', description: 'worker가 요청 두 개를 200, 404로 처리한다' },
      ],
    },
    {
      id: 'logs',
      title: '접근 로그와 에러 로그',
      detail: [
        '공식 이미지에서 /var/log/nginx/access.log는 /dev/stdout, error.log는 /dev/stderr를 가리키는 심볼릭 링크다. 그래서 파일이 쌓이지 않고 docker logs로 모인다.',
        '기본 로그 형식 main은 클라이언트 IP, 시간, 요청 줄, 상태 코드, 바이트 수, Referer, User-Agent 순서다.',
      ],
      lab: {
        commands: [
          {
            cmd: 'docker compose exec nginx ls -l /var/log/nginx',
            output: 'total 0\nlrwxrwxrwx 1 root root 11 Dec  9 21:24 access.log -> /dev/stdout\nlrwxrwxrwx 1 root root 11 Dec  9 21:24 error.log -> /dev/stderr',
          },
          {
            cmd: 'docker compose logs --no-log-prefix nginx | tail -2',
            output: '192.168.65.1 - - [18/Dec/2026:10:41:14 +0000] "GET / HTTP/1.1" 200 25 "-" "curl/8.7.1" "-"\n192.168.65.1 - - [18/Dec/2026:10:41:14 +0000] "GET /nope HTTP/1.1" 404 153 "-" "curl/8.7.1" "-"',
          },
        ],
        check: '200과 404 두 줄이 보이면 된다. 클라이언트 IP는 Docker Desktop 환경에 따라 다르다.',
      },
      events: [
        { id: 'e1', time: '0s', from: 'oldw', to: 'logs', kind: 'data', label: 'access → stdout', description: '요청마다 한 줄이 stdout으로 나간다', apply: { nodes: { logs: { items: [chip('a', 'GET / 200'), chip('b', 'GET /nope 404', 'warn')] } } } },
        { id: 'e2', time: '0.1s', from: 'pc', to: 'logs', kind: 'request', label: 'docker logs', description: 'docker logs로 그 줄들을 읽는다' },
      ],
    },
    {
      id: 'test',
      title: 'nginx -t로 틀린 설정 잡기',
      detail: [
        '세미콜론 하나를 빼면 어떻게 되는지 본다. nginx -t는 어느 파일 몇 번째 줄이 틀렸는지 알려 주고 종료 코드 1로 끝난다.',
        'docker compose exec nginx nginx -t는 돌고 있는 master에 묻는 명령이 아니다. 컨테이너 안에 nginx 프로세스를 하나 새로 띄우고, 그 프로세스가 설정 파일만 읽어 검사한 뒤 끝난다.',
        '검사만 했으므로 돌고 있는 master와 worker는 그대로다. 요청은 여전히 200으로 처리된다.',
      ],
      lab: {
        commands: [
          { cmd: "sed -i.bak 's/index index.html;/index index.html/' conf.d/default.conf", note: '일부러 세미콜론을 뺀다 (macOS와 Linux 모두에서 되도록 .bak을 남긴다)' },
          {
            cmd: 'docker compose exec nginx nginx -t; echo "exit=$?"',
            output:
              '2026/12/18 10:48:58 [emerg] 53#53: directive "index" is not terminated by ";" in /etc/nginx/conf.d/default.conf:8\nnginx: [emerg] directive "index" is not terminated by ";" in /etc/nginx/conf.d/default.conf:8\nnginx: configuration file /etc/nginx/nginx.conf test failed\nexit=1',
          },
          { cmd: 'curl -sI http://localhost:8088/ | head -1', note: '돌고 있는 nginx는 영향이 없다', output: 'HTTP/1.1 200 OK' },
          { cmd: 'mv conf.d/default.conf.bak conf.d/default.conf', note: '원래대로 돌린다' },
        ],
        check: 'test failed와 exit=1이 나오고, 그래도 curl은 200이면 된다.',
      },
      events: [
        { id: 'e1', time: '0s', from: 'pc', to: 'conf', kind: 'command', label: '; 빼기', description: '설정 파일에 문법 오류를 넣는다', apply: { nodes: { conf: { items: [chip('v', 'v1 + 오류', 'warn')] } } } },
        { id: 'e2', time: '1s', from: 'pc', to: 'conf', kind: 'request', label: 'nginx -t', description: 'exec로 띄운 새 nginx 프로세스가 설정 파일만 읽는다. master는 관여하지 않는다' },
        { id: 'e3', time: '1.1s', from: 'conf', to: 'pc', kind: 'error', label: 'test failed', description: '파일과 줄 번호를 알려 주고 exit=1로 끝난다' },
        { id: 'e4', time: '2s', from: 'pc', to: 'oldw', kind: 'request', label: 'HEAD / → 200', description: '돌고 있는 worker는 v1 설정 그대로 200을 돌려준다' },
        { id: 'e5', time: '3s', from: 'pc', to: 'conf', kind: 'command', label: 'mv .bak', description: '파일을 원래대로 돌린다', apply: { nodes: { conf: { items: [chip('v', 'v1')] } } } },
      ],
    },
    {
      id: 'reload',
      title: 'reload로 끊김 없이 적용하기',
      detail: [
        '응답 헤더 X-Lab을 더하는 줄을 넣고 검사 → reload 순서로 적용한다. nginx -s reload는 master에 SIGHUP을 보내는 것과 같다.',
        'master는 새 설정을 읽고 새 worker를 띄운 뒤 옛 worker에 끝내라고 알린다. 옛 worker는 진행 중이던 요청을 마치고 exited with code 0으로 끝난다. 컨테이너는 재시작되지 않는다.',
      ],
      lab: {
        files: [{ path: 'conf.d/default.conf', lang: 'text', content: CONF }],
        commands: [
          { cmd: 'docker compose exec nginx nginx -t', note: '위처럼 add_header 줄을 넣고 저장한 뒤 검사한다', output: 'nginx: the configuration file /etc/nginx/nginx.conf syntax is ok\nnginx: configuration file /etc/nginx/nginx.conf test is successful' },
          { cmd: 'docker compose exec nginx nginx -s reload', output: '2026/12/18 10:49:12 [notice] 37#37: signal process started' },
          { cmd: 'curl -sI http://localhost:8088/ | grep -i x-lab', output: 'X-Lab: reloaded' },
          {
            cmd: 'docker compose logs --no-log-prefix nginx | grep -E "signal|exited|start worker" | tail -5',
            output:
              '2026/12/18 10:49:12 [notice] 1#1: signal 1 (SIGHUP) received from 37, reconfiguring\n2026/12/18 10:49:12 [notice] 1#1: reconfiguring\n2026/12/18 10:49:12 [notice] 1#1: start worker process 38\n...\n2026/12/18 10:49:12 [notice] 1#1: worker process 24 exited with code 0',
          },
          { cmd: 'docker compose kill -s HUP nginx', note: '같은 일을 시그널로 직접 할 수도 있다' },
        ],
        check: 'X-Lab: reloaded가 보이고, 로그에 SIGHUP과 worker process … exited with code 0이 있으면 된다. 프로세스 번호는 매번 다르다.',
      },
      enter: { nodes: { neww: { status: 'hidden' } }, edges: { 'master-new': { hidden: true } } },
      events: [
        { id: 'e1', time: '0s', from: 'pc', to: 'conf', kind: 'command', label: 'add_header', description: '설정을 v2로 고친다', apply: { nodes: { conf: { items: [chip('v', 'v2', 'new')] } } } },
        { id: 'e2', time: '1s', from: 'pc', to: 'master', kind: 'control', label: 'SIGHUP', description: 'nginx -s reload가 master에 SIGHUP을 보낸다', apply: { nodes: { master: { status: 'active' } } } },
        { id: 'e3', time: '1.1s', from: 'master', to: 'conf', kind: 'request', label: 'v2 읽기', description: '새 설정을 읽고 검사한다' },
        { id: 'e4', time: '1.2s', from: 'master', to: 'neww', kind: 'control', label: '새 worker', description: 'v2로 새 worker를 띄운다', apply: { nodes: { neww: { status: 'idle' } }, edges: { 'master-new': { hidden: false } } } },
        { id: 'e5', time: '1.3s', from: 'master', to: 'oldw', kind: 'control', label: '끝내라', description: '옛 worker는 진행 중 요청을 마치고 code 0으로 끝난다', apply: { nodes: { oldw: { status: 'removed' }, master: { status: 'idle' } } } },
      ],
    },
  ],
  summary: {
    points: [
      '설정을 바꾸면 nginx -t로 먼저 검사한다. 틀리면 파일과 줄 번호를 알려 주고, 돌고 있는 nginx는 영향이 없다.',
      'nginx -s reload(= SIGHUP)는 새 설정으로 새 worker를 띄우고 옛 worker를 우아하게 끝낸다. 컨테이너 재시작이 필요 없다.',
      '공식 이미지는 접근·에러 로그를 stdout·stderr로 보내므로 docker logs로 읽는다.',
    ],
    commands: ['docker compose exec nginx nginx -t', 'docker compose exec nginx nginx -s reload', 'docker compose logs --no-log-prefix nginx'],
  },
}

export default lesson
