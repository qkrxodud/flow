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
    depends_on:
      - app
  app:
    image: traefik/whoami:v1.12.0
    hostname: app-1
`

const CONF = `# 응답 시간까지 남기는 로그 형식
log_format timed '$remote_addr [$time_local] "$request" $status $body_bytes_sent '
                 'rt=$request_time urt=$upstream_response_time gz=$gzip_ratio';

upstream app {
    server app:80;
    keepalive 16;   # worker마다 놀고 있는 백엔드 연결을 최대 16개 보관한다 (기본 32)
}

server {
    listen 80;
    access_log /var/log/nginx/access.log timed;

    gzip on;
    gzip_types application/json text/css application/javascript;
    gzip_min_length 1024;
    gzip_vary on;

    root /usr/share/nginx/html;

    location /api/ {
        proxy_pass http://app/;
        # 1.29.6 이하라면 아래 두 줄도 있어야 연결을 재사용한다
        # proxy_http_version 1.1;
        # proxy_set_header Connection "";
    }
}
`

const MAKE_JSON = `python3 -c 'import json; print(json.dumps([{"id": i, "name": f"item-{i}", "desc": "nginx lab sample record for gzip compression test"} for i in range(300)]))' > html/items.json`

const lesson: Lesson = {
  id: 'nginx-lab-12-tuning-logs',
  category: 'nginx-lab',
  order: 12,
  section: 'Part3. 프록시',
  title: '압축·keepalive·로그 분석',
  subtitle: '압축과 업스트림 연결 재사용을 확인하고, 응답 시간 로그로 느린 요청을 찾는다',
  related: ['nginx-architecture', 'nginx-reverse-proxy', 'nginx-static-cache', 'kafka-batching-compression'],
  lab: {
    prerequisites: ['Docker Desktop 실행 중, 호스트 포트 8088이 비어 있을 것 (앞 장 실습은 그 장의 정리 명령으로 내린다)', 'python3 (테스트용 JSON 파일을 만든다. macOS 기본 포함)'],
    cleanup: ['cd ~/nginx-lab/12-tuning-logs && docker compose down', '# Nginx 실습을 모두 마쳤다면: docker image rm nginx:1.30.9 traefik/whoami:v1.12.0'],
  },
  nodes: [
    { id: 'pc', label: 'curl', kind: 'client', x: 110, y: 130, w: 150, sublabel: 'Accept-Encoding' },
    { id: 'nginx', label: 'nginx', kind: 'proxy', x: 420, y: 130, w: 190, sublabel: 'gzip · keepalive', items: [] },
    { id: 'pool', label: '연결 풀', kind: 'cache', x: 780, y: 300, w: 190, sublabel: 'keepalive 16', status: 'hidden', items: [] },
    { id: 'app', label: 'app', kind: 'container', x: 780, y: 130, w: 180, sublabel: 'whoami' },
    { id: 'html', label: 'items.json', kind: 'file', x: 420, y: 330, w: 190, sublabel: '27,981 bytes' },
    { id: 'log', label: 'access.log', kind: 'monitor', x: 420, y: 510, w: 220, sublabel: 'rt · urt · gz', items: [] },
  ],
  edges: [
    { id: 'pc-nginx', from: 'pc', to: 'nginx' },
    { id: 'nginx-app', from: 'nginx', to: 'app' },
    { id: 'nginx-pool', from: 'nginx', to: 'pool', dashed: true, hidden: true },
    { id: 'nginx-html', from: 'nginx', to: 'html' },
    { id: 'nginx-log', from: 'nginx', to: 'log', dashed: true },
  ],
  intro: {
    problem:
      '같은 JSON을 압축 없이 보내면 모바일 사용자는 몇 배 더 오래 기다린다. 프록시가 요청마다 백엔드에 새 연결을 맺으면 TCP 연결 비용이 쌓이고, 로그에 응답 시간이 없으면 무엇이 느린지 알 수 없다.',
    why: [
      'gzip은 텍스트 응답을 압축해 보낸다. gzip_types로 대상을 고르고 gzip_min_length로 작은 응답은 건너뛴다. gzip_vary on은 Vary: Accept-Encoding을 붙여 중간 캐시가 압축본과 원본을 섞지 않게 한다.',
      '예전 nginx는 업스트림에 HTTP/1.0과 Connection: close로 요청해 매번 연결을 끊었다. 1.29.7부터는 HTTP/1.1이 기본이고 upstream keepalive도 기본으로 켜져(worker당 32개) 연결을 재사용한다. 이 장의 nginx 1.30.9도 그렇다. upstream의 keepalive는 보관 개수를 조정하거나 0으로 끄는 데 쓴다.',
      '마지막으로 $request_time(전체)과 $upstream_response_time(백엔드)을 로그에 남겨 awk로 집계한다.',
    ],
    goals: ['gzip으로 28KB → 1.6KB', 'Vary: Accept-Encoding', '업스트림 연결 재사용 확인', '응답 시간이 담긴 log_format', 'awk로 상태 코드·느린 요청 집계'],
  },
  steps: [
    {
      id: 'up',
      title: '테스트 파일과 설정',
      detail: [
        '300개 항목의 JSON(약 28KB)을 만든다. 같은 문자열이 반복되어 압축이 잘 되는 전형적인 API 응답이다.',
        '설정에는 gzip, keepalive 16, 새 로그 형식이 모두 들어 있다. proxy_http_version과 Connection 두 줄은 1.29.7부터 기본값이라 주석으로 남겼다.',
      ],
      lab: {
        files: [
          { path: 'compose.yaml', lang: 'yaml', content: COMPOSE },
          { path: 'conf.d/default.conf', lang: 'text', content: CONF },
        ],
        commands: [
          { cmd: 'mkdir -p ~/nginx-lab/12-tuning-logs/{conf.d,html} && cd ~/nginx-lab/12-tuning-logs', note: '위 두 파일을 저장한다' },
          { cmd: MAKE_JSON, note: '테스트용 JSON을 만든다' },
          { cmd: 'docker compose up -d', output: '[+] Running 3/3\n ✔ Network 12-tuning-logs_default    Created\n ✔ Container 12-tuning-logs-app-1    Started\n ✔ Container 12-tuning-logs-nginx-1  Started' },
          { cmd: 'ls -l html/items.json', note: '파일 크기를 본다', output: '-rw-r--r--  1 me  staff  27981 Dec 18 10:54 html/items.json' },
        ],
        check: 'items.json이 27981바이트이고 컨테이너 두 개가 Started면 된다. 크기가 0이면 python3 명령을 다시 확인한다.',
      },
      events: [
        { id: 'e1', time: '0s', from: 'html', to: 'html', kind: 'data', label: '27,981 B', description: 'python3가 300개 항목의 JSON 파일을 html/에 만든다' },
        { id: 'e2', time: '1s', from: 'pc', to: 'nginx', kind: 'command', label: 'compose up', description: 'gzip, keepalive 16, timed 로그 형식으로 nginx가 뜬다', apply: { nodes: { nginx: { status: 'running' } } } },
        { id: 'e3', time: '1s', from: 'app', to: 'app', kind: 'control', label: 'whoami', description: '백엔드 app도 같은 네트워크에 뜬다', apply: { nodes: { app: { status: 'running' } } } },
      ],
    },
    {
      id: 'gzip',
      title: 'gzip으로 줄이기',
      detail: [
        '클라이언트가 Accept-Encoding: gzip을 보낼 때만 압축한다. 같은 파일이 27,981바이트에서 1,649바이트로 줄었다.',
        'Content-Length 대신 청크 전송으로 바뀌고, Vary: Accept-Encoding이 붙는다. 이미 압축된 이미지나 zip은 gzip_types에 넣지 않는다. 다시 압축해도 줄지 않고 CPU만 쓴다.',
      ],
      lab: {
        commands: [
          { cmd: 'curl -s -o /dev/null -w "size=%{size_download}\\n" localhost:8088/items.json', note: '압축 없이', output: 'size=27981' },
          { cmd: 'curl -s -H "Accept-Encoding: gzip" -o /dev/null -D - -w "size=%{size_download}\\n" localhost:8088/items.json | grep -Ei "content-encoding|vary|size="', output: 'Vary: Accept-Encoding\nContent-Encoding: gzip\nsize=1649' },
        ],
        check: 'gzip을 요청하면 Content-Encoding: gzip, Vary: Accept-Encoding이 붙고 크기가 크게 줄면 된다.',
      },
      events: [
        { id: 'e1', time: '0s', from: 'pc', to: 'nginx', kind: 'request', label: 'Accept-Encoding: gzip', description: '압축을 받을 수 있다고 알린다' },
        { id: 'e2', time: '0.01s', from: 'nginx', to: 'html', kind: 'data', label: '27,981 B', description: '원본을 읽는다', apply: { nodes: { nginx: { items: [chip('g', 'gzip ×17', 'new')] } } } },
        { id: 'e3', time: '0.02s', from: 'nginx', to: 'pc', kind: 'response', label: '1,649 B', description: '압축해 보낸다. 약 17분의 1이다' },
      ],
    },
    {
      id: 'keepalive',
      title: '업스트림 연결 재사용',
      detail: [
        '1.29.7부터 nginx는 업스트림에 HTTP/1.1로 요청하고 Connection 헤더를 보내지 않는다. upstream keepalive도 기본으로 켜져 있다(worker당 32개). 그래서 설정을 따로 하지 않아도 응답이 끝난 연결을 끊지 않고 풀에 넣었다가 다음 요청에 다시 쓴다.',
        'keepalive 16은 worker마다 놀고 있는 연결을 최대 16개 보관하라는 조정이다. 0을 주면 재사용을 끈다. 1.29.6 이하에서는 keepalive, proxy_http_version 1.1, proxy_set_header Connection "" 세 줄이 모두 있어야 재사용됐다.',
        'whoami의 RemoteAddr는 nginx 쪽 포트까지 보여 준다. 같은 포트가 여러 번 나오면 같은 TCP 연결을 다시 쓴 것이다. worker마다 풀이 따로라서 포트가 몇 개로 나뉠 수 있다.',
        '연결을 맺는 시간이 줄어 짧은 API일수록 효과가 크다. 백엔드에도 keepalive 타임아웃이 있으니 nginx 쪽보다 길게 두는 것이 좋다.',
      ],
      lab: {
        commands: [
          { cmd: 'for i in $(seq 1 5); do curl -s -o /dev/null "localhost:8088/api/?wait=200ms"; done', note: '백엔드에 200ms 걸리는 요청 5개 (다음 단계 로그에 쓴다)' },
          {
            cmd: 'for i in $(seq 1 10); do curl -s localhost:8088/api/ | grep RemoteAddr; done | sort | uniq -c',
            note: '요청 10개가 쓴 연결(nginx 쪽 포트)을 센다',
            output: '   1 RemoteAddr: 172.24.0.3:34020\n   1 RemoteAddr: 172.24.0.3:34032\n   1 RemoteAddr: 172.24.0.3:34038\n   7 RemoteAddr: 172.24.0.3:34050',
          },
          {
            cmd: "perl -pi -e 's/keepalive 16;/keepalive 0;/' conf.d/default.conf && docker compose exec nginx nginx -t && docker compose exec nginx nginx -s reload",
            note: '대조: 재사용을 끈다',
            output: 'nginx: the configuration file /etc/nginx/nginx.conf syntax is ok\nnginx: configuration file /etc/nginx/nginx.conf test is successful\n2026/12/18 10:55:05 [notice] 36#36: signal process started',
          },
          {
            cmd: 'for i in $(seq 1 10); do curl -s localhost:8088/api/ | grep RemoteAddr; done | sort | uniq -c',
            note: '같은 측정을 다시 한다',
            output: '   1 RemoteAddr: 172.24.0.3:38504\n   1 RemoteAddr: 172.24.0.3:38514\n   1 RemoteAddr: 172.24.0.3:38520\n   1 RemoteAddr: 172.24.0.3:38524\n   1 RemoteAddr: 172.24.0.3:38536\n   1 RemoteAddr: 172.24.0.3:38538\n   1 RemoteAddr: 172.24.0.3:38548\n   1 RemoteAddr: 172.24.0.3:38564\n   1 RemoteAddr: 172.24.0.3:38568\n   1 RemoteAddr: 172.24.0.3:38582',
          },
          {
            cmd: "perl -pi -e 's/keepalive 0;/keepalive 16;/' conf.d/default.conf && docker compose exec nginx nginx -s reload",
            note: '설정을 되돌린다',
            output: '2026/12/18 10:55:07 [notice] 52#52: signal process started',
          },
        ],
        check: 'keepalive 16일 때는 앞 숫자가 2 이상인 포트가 있고(재사용), keepalive 0일 때는 10개 포트가 모두 1이면 된다. 포트 번호는 환경마다 다르다.',
      },
      enter: { nodes: { pool: { status: 'idle' } }, edges: { 'nginx-pool': { hidden: false } } },
      events: [
        { id: 'e1', time: '0s', from: 'nginx', to: 'app', kind: 'request', label: 'HTTP/1.1 :34050', description: '첫 요청은 연결을 새로 맺는다. Connection 헤더는 보내지 않는다' },
        { id: 'e2', time: '0.01s', from: 'app', to: 'nginx', kind: 'response', label: '200', description: '백엔드가 연결을 열어 둔 채 응답한다' },
        { id: 'e3', time: '0.02s', from: 'nginx', to: 'pool', kind: 'data', label: '연결 보관', description: '응답이 끝난 연결을 끊지 않고 풀에 넣는다', apply: { nodes: { pool: { items: [chip('c', ':34050 연결', 'cached')] } } } },
        { id: 'e4', time: '0.1s', from: 'pool', to: 'app', kind: 'request', label: '재사용 :34050', description: '다음 요청은 열린 연결로 바로 보낸다. RemoteAddr 포트가 같다', apply: { nodes: { pool: { items: [chip('c', ':34050 연결 ×7', 'cached')] } } } },
        { id: 'e5', time: '1s', from: 'nginx', to: 'nginx', kind: 'control', label: 'keepalive 0', description: 'reload로 재사용을 끄면 풀이 비워진다', apply: { nodes: { pool: { sublabel: 'keepalive 0', items: [] } } } },
        { id: 'e6', time: '1.1s', from: 'nginx', to: 'app', kind: 'request', label: '새 연결 ×10', description: '요청마다 새 연결을 맺고 끊어 포트가 매번 다르다' },
        { id: 'e7', time: '2s', from: 'nginx', to: 'nginx', kind: 'control', label: 'keepalive 16', description: '설정을 되돌리고 reload한다', apply: { nodes: { pool: { sublabel: 'keepalive 16' } } } },
      ],
    },
    {
      id: 'logs',
      title: '응답 시간 로그 집계',
      detail: [
        'rt는 요청을 받아 응답을 다 보낼 때까지, urt는 백엔드가 응답하는 데 걸린 시간이다. 정적 파일은 백엔드가 없어 urt가 -다. gz는 압축률이다.',
        '로그 한 줄의 필드는 공백으로 나뉜다. $time_local 안에 공백이 하나 있어서 상태 코드는 7번째, rt는 9번째 필드다. awk로 상태 코드별 개수와 가장 느린 요청을 뽑는다.',
      ],
      lab: {
        commands: [
          { cmd: 'curl -s -o /dev/null localhost:8088/nope; curl -s -o /dev/null -H "Accept-Encoding: gzip" localhost:8088/items.json', note: '404와 압축 요청도 하나씩 남긴다' },
          {
            cmd: "docker compose logs --no-log-prefix nginx | grep 'rt=' | tail -3",
            output: '192.168.65.1 [18/Dec/2026:10:55:09 +0000] "GET /api/ HTTP/1.1" 200 148 rt=0.000 urt=0.001 gz=-\n192.168.65.1 [18/Dec/2026:10:55:09 +0000] "GET /nope HTTP/1.1" 404 153 rt=0.000 urt=- gz=-\n192.168.65.1 [18/Dec/2026:10:55:09 +0000] "GET /items.json HTTP/1.1" 200 1661 rt=0.000 urt=- gz=16.97',
          },
          { cmd: "docker compose logs --no-log-prefix nginx | grep 'rt=' | awk '{print $7}' | sort | uniq -c", note: '상태 코드별 개수', output: '  28 200\n   1 404' },
          { cmd: "docker compose logs --no-log-prefix nginx | grep 'rt=' | awk '{print $9, $4, $5}' | sort -t= -k2 -rn | head -3", note: '가장 느린 요청 3개', output: 'rt=0.204 "GET /api/?wait=200ms\nrt=0.203 "GET /api/?wait=200ms\nrt=0.202 "GET /api/?wait=200ms' },
        ],
        check: '200이 28개(items.json 3 + api 25), 404가 1개이고, 가장 느린 요청이 rt=0.2 안팎의 wait=200ms 요청이면 된다. 단계를 건너뛰었거나 더 보냈다면 개수가 다르다.',
      },
      events: [
        { id: 'e1', time: '0s', from: 'nginx', to: 'log', kind: 'data', label: 'rt · urt · gz', description: '요청마다 응답 시간과 압축률을 남긴다', apply: { nodes: { log: { items: [chip('a', '200 rt=0.203 urt=0.203'), chip('b', '404 rt=0.000', 'warn'), chip('c', '200 gz=16.97')] } } } },
        { id: 'e2', time: '0.1s', from: 'pc', to: 'log', kind: 'request', label: 'awk 집계', description: '7번째 필드(상태 코드)와 9번째 필드(rt)로 집계한다' },
        { id: 'e3', time: '0.2s', from: 'log', to: 'pc', kind: 'response', label: '200 ×28 · 404 ×1', description: '상태 코드별 개수와 rt가 가장 큰 요청 3개가 나온다', apply: { nodes: { pc: { items: [chip('s', '200 ×28'), chip('n', '404 ×1', 'warn'), chip('t', 'rt=0.203 wait=200ms', 'new')] } } } },
      ],
    },
  ],
  summary: {
    points: [
      'gzip on과 gzip_types로 텍스트 응답을 압축하고, gzip_vary on으로 Vary: Accept-Encoding을 붙인다.',
      '1.29.7부터 업스트림 연결 재사용이 기본이다. upstream의 keepalive는 worker당 보관 수를 조정하고, 0이면 끈다. 1.29.6 이하에서는 proxy_http_version 1.1과 proxy_set_header Connection ""도 필요했다.',
      'log_format에 $request_time과 $upstream_response_time을 넣으면 nginx 탓인지 백엔드 탓인지 가릴 수 있다.',
      '로그는 awk로 상태 코드별 개수와 느린 요청을 바로 집계할 수 있다.',
    ],
    commands: ['curl -s -H "Accept-Encoding: gzip" -o /dev/null -D - localhost:8088/items.json', "docker compose logs --no-log-prefix nginx | grep 'rt=' | awk '{print $7}' | sort | uniq -c"],
  },
}

export default lesson
