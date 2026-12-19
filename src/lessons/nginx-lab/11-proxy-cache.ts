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

const CONF = `# 디스크 캐시: 키 메타데이터는 10MB 공유 메모리, 파일은 최대 100MB, 10분 안 쓰면 지운다
proxy_cache_path /var/cache/nginx/app levels=1:2 keys_zone=appcache:10m max_size=100m inactive=10m use_temp_path=off;

server {
    listen 80;

    location /api/ {
        proxy_pass http://app:80/;
        proxy_connect_timeout 2s;
        proxy_cache appcache;
        proxy_cache_valid 200 10s;
        proxy_cache_use_stale error timeout updating http_502 http_503;
        proxy_cache_lock on;
        add_header X-Cache-Status $upstream_cache_status always;
    }
}
`

const REQ = `curl -s -o /dev/null -D - "localhost:8088/api/slow?wait=1s" -w "time=%{time_total}\\n" | grep -Ei '^HTTP|x-cache|time='`

const lesson: Lesson = {
  id: 'nginx-lab-11-proxy-cache',
  category: 'nginx-lab',
  order: 11,
  section: 'Part3. 프록시',
  title: '프록시 캐시(X-Cache-Status)',
  subtitle: '느린 백엔드 응답을 캐시해 MISS → HIT를 보고, 백엔드가 죽으면 STALE로 버틴다',
  related: ['nginx-proxy-cache', 'nginx-static-cache', 'nginx-reverse-proxy'],
  lab: {
    prerequisites: ['Docker Desktop 실행 중, 호스트 포트 8088이 비어 있을 것 (앞 장 실습은 그 장의 정리 명령으로 내린다)', '7장의 리버스 프록시 설정을 이해한 상태'],
    cleanup: ['cd ~/nginx-lab/11-proxy-cache && docker compose down', '# 캐시 파일은 컨테이너 안(/var/cache/nginx)에만 있어 함께 지워진다'],
  },
  nodes: [
    { id: 'pc', label: 'curl', kind: 'client', x: 110, y: 130, w: 150, sublabel: '같은 URL 반복' },
    { id: 'nginx', label: 'nginx', kind: 'proxy', x: 420, y: 130, w: 190, sublabel: 'proxy_cache appcache' },
    { id: 'cache', label: '캐시', kind: 'cache', x: 420, y: 380, w: 220, h: 140, sublabel: '/var/cache/nginx/app', items: [] },
    { id: 'app', label: 'app', kind: 'container', x: 780, y: 130, w: 190, sublabel: 'whoami · ?wait=1s' },
  ],
  edges: [
    { id: 'pc-nginx', from: 'pc', to: 'nginx' },
    { id: 'nginx-cache', from: 'nginx', to: 'cache', label: '키 = URL' },
    { id: 'nginx-app', from: 'nginx', to: 'app' },
  ],
  intro: {
    problem:
      '같은 결과를 돌려주는 느린 API를 요청마다 백엔드가 다시 계산하면 응답이 느리고 백엔드가 과부하된다. 백엔드가 잠깐 죽으면 그동안 모든 요청이 실패한다.',
    why: [
      'proxy_cache는 백엔드 응답을 nginx 디스크에 저장하고, 같은 키(기본은 스킴+호스트+URI+쿼리)의 요청을 백엔드 없이 돌려준다. 응답 헤더 X-Cache-Status에 $upstream_cache_status를 실으면 MISS, HIT, EXPIRED, STALE 같은 상태가 보인다.',
      '백엔드(whoami)는 캐시 헤더를 주지 않으므로 proxy_cache_valid로 200 응답을 10초 캐시하게 정한다. proxy_cache_use_stale은 백엔드가 실패할 때 만료된 사본이라도 돌려주게 하고, proxy_cache_lock은 같은 키에 요청이 몰릴 때 하나만 백엔드로 보낸다.',
    ],
    goals: ['MISS 뒤 HIT', '쿼리가 다르면 다른 키', '백엔드가 죽어도 HIT', '만료 뒤 STALE로 버티기', '디스크의 캐시 파일'],
  },
  steps: [
    {
      id: 'hit',
      title: 'MISS 다음 HIT',
      detail: [
        'whoami는 ?wait=1s를 주면 1초 기다렸다 응답한다. 첫 요청은 캐시에 없어 MISS이고 1초 걸린다. 그 응답이 저장되어 다음 요청부터는 HIT, 몇 밀리초로 끝난다.',
        'add_header … always로 X-Cache-Status를 붙였다. always가 없으면 200·301 같은 일부 상태 코드에만 붙는다.',
      ],
      lab: {
        files: [
          { path: 'compose.yaml', lang: 'yaml', content: COMPOSE },
          { path: 'conf.d/default.conf', lang: 'text', content: CONF },
        ],
        commands: [
          { cmd: 'mkdir -p ~/nginx-lab/11-proxy-cache/conf.d && cd ~/nginx-lab/11-proxy-cache', note: '위 두 파일을 저장한다' },
          { cmd: 'docker compose up -d', output: '[+] Running 3/3\n ✔ Network 11-proxy-cache_default    Created\n ✔ Container 11-proxy-cache-app-1    Started\n ✔ Container 11-proxy-cache-nginx-1  Started' },
          { cmd: `for i in 1 2 3; do ${REQ}; done`, output: 'HTTP/1.1 200 OK\nX-Cache-Status: MISS\ntime=1.006665\nHTTP/1.1 200 OK\nX-Cache-Status: HIT\ntime=0.001632\nHTTP/1.1 200 OK\nX-Cache-Status: HIT\ntime=0.001095' },
        ],
        check: '첫 번째는 MISS로 1초, 나머지는 HIT으로 수 밀리초면 된다.',
      },
      events: [
        { id: 'e1', time: '0s', from: 'pc', to: 'nginx', kind: 'request', label: '/api/slow?wait=1s', description: '첫 요청이 들어온다' },
        { id: 'e2', time: '0.01s', from: 'nginx', to: 'cache', kind: 'request', label: 'MISS', description: '캐시에 없다' },
        { id: 'e3', time: '0.02s', from: 'nginx', to: 'app', kind: 'request', label: 'GET /slow?wait=1s', description: '백엔드에 요청을 넘긴다' },
        { id: 'e4', time: '1s', from: 'app', to: 'nginx', kind: 'response', label: '200 · 1초', description: '1초 뒤 백엔드가 응답한다' },
        { id: 'e5', time: '1s', from: 'nginx', to: 'cache', kind: 'data', label: '저장 10s', description: '클라이언트에 보내면서 디스크에 저장한다. proxy_cache_valid 200 10s', apply: { nodes: { cache: { items: [chip('k1', 'slow?wait=1s · 10s', 'new')] } } } },
        { id: 'e6', time: '2s', from: 'cache', to: 'pc', kind: 'response', label: 'HIT 1ms', description: '다음 요청은 백엔드 없이 캐시에서 돌려준다' },
      ],
    },
    {
      id: 'key',
      title: '쿼리가 다르면 다른 키',
      detail: [
        '기본 캐시 키 proxy_cache_key는 $scheme$proxy_host$request_uri다. 쿼리가 하나라도 다르면 다른 키라서 다시 MISS다.',
        '쿼리에 추적용 값(utm_* 등)이 붙어 캐시가 쪼개지면 proxy_cache_key를 직접 정해 필요한 값만 넣는다.',
      ],
      lab: {
        commands: [{ cmd: `curl -s -o /dev/null -D - "localhost:8088/api/slow?wait=1s&v=2" -w "time=%{time_total}\\n" | grep -Ei 'x-cache|time='`, output: 'X-Cache-Status: MISS\ntime=1.004338' }],
        check: '쿼리를 바꾸면 다시 MISS로 1초 걸리면 된다.',
      },
      events: [
        { id: 'e1', time: '0s', from: 'pc', to: 'nginx', kind: 'request', label: '&v=2', description: '쿼리가 다른 요청' },
        { id: 'e2', time: '0.01s', from: 'nginx', to: 'cache', kind: 'request', label: '새 키 MISS', description: '키가 달라 캐시에 없다' },
        { id: 'e3', time: '0.02s', from: 'nginx', to: 'app', kind: 'request', label: '/slow?wait=1s&v=2', description: '다시 백엔드로 가서 1초를 기다린다' },
        { id: 'e4', time: '1s', from: 'nginx', to: 'cache', kind: 'data', label: '두 번째 파일', description: '같은 경로라도 별도 항목으로 저장한다', apply: { nodes: { cache: { items: [chip('k1', 'slow?wait=1s · 10s'), chip('k2', 'slow?…&v=2 · 10s', 'new')] } } } },
      ],
    },
    {
      id: 'stale',
      title: '백엔드가 죽어도 버틴다',
      detail: [
        '백엔드를 멈춰도 10초 안에는 HIT으로 그대로 응답한다. 10초가 지나 만료된 뒤에는 백엔드에 다시 물어야 하지만, 연결이 실패하면 proxy_cache_use_stale error timeout 덕분에 만료된 사본을 STALE로 돌려준다.',
        'proxy_connect_timeout을 2초로 줄였기 때문에 STALE 응답은 2초쯤 걸린다. 기본값(60초)이면 사용자는 그만큼 기다린다.',
      ],
      lab: {
        commands: [
          { cmd: `${REQ} && docker compose stop app`, note: '캐시를 채우고 백엔드를 멈춘다' },
          { cmd: REQ, note: '10초 안: 여전히 HIT', output: 'HTTP/1.1 200 OK\nX-Cache-Status: HIT\ntime=0.001687' },
          { cmd: `sleep 11 && ${REQ}`, note: '만료 뒤: 백엔드가 없어 STALE', output: 'HTTP/1.1 200 OK\nX-Cache-Status: STALE\ntime=2.005534' },
          { cmd: `docker compose start app && sleep 1 && ${REQ}`, note: '백엔드를 되살리면 새로 받는다', output: 'HTTP/1.1 200 OK\nX-Cache-Status: EXPIRED\ntime=1.014531' },
        ],
        check: 'HIT → STALE(약 2초) → EXPIRED(약 1초, 새로 받음) 순서로 나오면 된다.',
      },
      events: [
        { id: 'e1', time: '0s', from: 'pc', to: 'app', kind: 'command', label: 'stop app', description: '백엔드를 멈춘다', apply: { nodes: { app: { status: 'stopped' } } } },
        { id: 'e2', time: '11s', from: 'nginx', to: 'app', kind: 'error', label: '2초 실패', description: '만료돼 백엔드에 물었지만 연결이 실패한다' },
        { id: 'e3', time: '13s', from: 'cache', to: 'pc', kind: 'response', label: 'STALE', description: '만료된 사본이라도 200으로 돌려준다', apply: { nodes: { cache: { items: [chip('k1', 'slow?wait=1s · 만료', 'expired'), chip('k2', 'slow?…&v=2 · 만료', 'expired')] } } } },
        { id: 'e4', time: '20s', from: 'nginx', to: 'app', kind: 'request', label: 'EXPIRED', description: '백엔드가 돌아오면 새로 받아 캐시를 갱신한다', apply: { nodes: { app: { status: 'idle' }, cache: { items: [chip('k1', 'slow?wait=1s · 10s', 'new'), chip('k2', 'slow?…&v=2 · 만료', 'expired')] } } } },
      ],
    },
    {
      id: 'disk',
      title: '디스크의 캐시 파일',
      detail: [
        '캐시 파일 이름은 캐시 키의 MD5다. levels=1:2는 해시 끝 글자 1개와 그 앞 2개로 폴더를 나눠 한 폴더에 파일이 몰리지 않게 한다.',
        '파일 안 KEY는 http://app/slow?wait=1s다. proxy_cache_key를 따로 정하지 않으면 nginx는 백엔드에 실제로 보낸 주소로 키를 만든다. 그래서 /api가 떨어진 /slow가 들어가고, $proxy_host는 기본 포트 :80을 빼고 app으로 적힌다.',
        '키와 응답 헤더, 본문이 한 파일에 들어 있다. inactive=10m이 지나도록 안 쓰인 파일과 max_size를 넘는 파일은 cache manager 프로세스가 지운다.',
      ],
      lab: {
        commands: [
          { cmd: "docker compose exec nginx sh -c 'find /var/cache/nginx/app -type f'", output: '/var/cache/nginx/app/b/8d/a787d6990638a6543ff3ec5b65d848db\n/var/cache/nginx/app/6/6b/70679b4f2a8d1bbdcd4e14580d30d6b6' },
          { cmd: "docker compose exec nginx sh -c 'grep -a \"^KEY\" -r /var/cache/nginx/app'", note: '파일 안에 키가 적혀 있다', output: '/var/cache/nginx/app/b/8d/a787d6990638a6543ff3ec5b65d848db:KEY: http://app/slow?wait=1s\n/var/cache/nginx/app/6/6b/70679b4f2a8d1bbdcd4e14580d30d6b6:KEY: http://app/slow?wait=1s&v=2' },
        ],
        check: '해시 이름의 파일 두 개가 levels=1:2 폴더 구조로 보이고, KEY 줄이 쿼리별로 두 줄 나오면 된다. 키가 같으면 해시도 같다.',
      },
      enter: { nodes: { app: { status: 'idle' } } },
      events: [
        { id: 'e1', time: '0s', from: 'nginx', to: 'nginx', kind: 'control', label: 'KEY', description: '백엔드에 보낸 주소로 키 http://app/slow?wait=1s를 만든다' },
        { id: 'e2', time: '0.05s', from: 'nginx', to: 'cache', kind: 'data', label: 'md5(key)', description: '키의 MD5가 파일 이름, 끝 글자 b와 그 앞 8d로 폴더를 나눈다', apply: { nodes: { cache: { items: [chip('f1', 'b/8d/a787…48db', 'cached'), chip('f2', '6/6b/7067…d6b6', 'cached')] } } } },
        { id: 'e3', time: '0.1s', from: 'pc', to: 'cache', kind: 'request', label: 'find · grep KEY', description: '내 터미널에서 파일 목록과 파일 안의 KEY 줄을 확인한다' },
        { id: 'e4', time: '0.2s', from: 'cache', to: 'cache', kind: 'control', label: 'inactive 10m', description: '오래 안 쓴 파일은 cache manager가 지운다' },
      ],
    },
  ],
  summary: {
    points: [
      'proxy_cache_path로 디스크 캐시를 정의하고 proxy_cache로 켠다. 캐시 헤더가 없는 응답은 proxy_cache_valid로 캐시 시간을 정한다.',
      'X-Cache-Status($upstream_cache_status)로 MISS, HIT, EXPIRED, STALE을 확인한다.',
      '기본 키에는 쿼리가 들어가므로 쿼리가 다르면 다른 키다.',
      'proxy_cache_use_stale과 짧은 proxy_connect_timeout으로 백엔드 장애 때도 만료된 사본으로 버틴다.',
    ],
    commands: [REQ, "docker compose exec nginx sh -c 'find /var/cache/nginx/app -type f'"],
  },
}

export default lesson
