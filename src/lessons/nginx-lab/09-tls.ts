import type { Lesson, NodeItem } from '../types'

const chip = (id: string, label: string, tone: NodeItem['tone'] = 'default'): NodeItem => ({ id, label, tone })

const COMPOSE = `services:
  nginx:
    image: nginx:1.30.9
    ports:
      - "8088:80"
      - "8443:443"
    volumes:
      - ./conf.d:/etc/nginx/conf.d:ro
      - ./certs:/etc/nginx/certs:ro
      - ./html:/usr/share/nginx/html:ro
`

const CONF = `# HTTP로 오면 HTTPS로 보낸다 (호스트 포트 8443으로)
server {
    listen 80;
    return 301 https://$host:8443$request_uri;
}

server {
    listen 443 ssl;
    http2 on;
    server_name localhost;

    ssl_certificate     /etc/nginx/certs/localhost.crt;
    ssl_certificate_key /etc/nginx/certs/localhost.key;
    ssl_protocols       TLSv1.2 TLSv1.3;

    add_header Strict-Transport-Security "max-age=300" always;

    root /usr/share/nginx/html;
}
`

const lesson: Lesson = {
  id: 'nginx-lab-09-tls',
  category: 'nginx-lab',
  order: 9,
  section: 'Part3. 프록시',
  title: 'TLS와 HTTP/2',
  subtitle: '자체 서명 인증서를 만들어 nginx에서 TLS를 종료하고, HTTP/2와 HTTP→HTTPS 리다이렉트, HSTS를 확인한다',
  related: ['nginx-tls', 'nginx-reverse-proxy', 'nginx-architecture'],
  lab: {
    prerequisites: ['Docker Desktop 실행 중, 호스트 포트 8088과 8443이 비어 있을 것 (앞 장 실습은 그 장의 정리 명령으로 내린다)', 'openssl (macOS 기본 LibreSSL이나 Homebrew OpenSSL 모두 된다)'],
    cleanup: ['cd ~/nginx-lab/09-tls && docker compose down'],
  },
  nodes: [
    { id: 'curl', label: '내 터미널', kind: 'client', x: 110, y: 130, w: 150, sublabel: 'openssl · curl (ALPN h2)' },
    { id: 'http', label: 'listen 80', kind: 'proxy', x: 420, y: 90, w: 180, sublabel: '→ 301 https' },
    { id: 'tls', label: 'listen 443 ssl', kind: 'proxy', x: 420, y: 280, w: 200, sublabel: 'TLS 종료 · http2 on', items: [] },
    { id: 'cert', label: 'certs/', kind: 'file', x: 120, y: 420, w: 190, sublabel: 'localhost.crt · .key', status: 'hidden', items: [] },
    { id: 'html', label: 'html/', kind: 'volume', x: 760, y: 280, w: 180, sublabel: 'index.html' },
  ],
  edges: [
    { id: 'c-http', from: 'curl', to: 'http', label: ':8088' },
    { id: 'c-tls', from: 'curl', to: 'tls', label: ':8443' },
    { id: 'cert-tls', from: 'cert', to: 'tls', dashed: true, hidden: true },
    { id: 'tls-html', from: 'tls', to: 'html' },
  ],
  intro: {
    problem:
      '평문 HTTP는 중간에서 내용을 보거나 바꿀 수 있다. 앱마다 TLS를 직접 설정하면 인증서 갱신과 암호 설정이 흩어지고, 오래된 프로토콜이 남기 쉽다.',
    why: [
      'nginx가 TLS를 종료하면 인증서와 프로토콜 설정을 한곳에서 관리하고, 뒤의 앱은 평문으로 받는다. 이 장은 실습용 자체 서명 인증서를 만들어 쓴다. 실제 서비스에서는 Let\'s Encrypt 같은 CA가 서명한 인증서를 쓴다.',
      'nginx 1.25.1부터 HTTP/2는 listen의 http2 매개변수 대신 http2 on; 지시어로 켠다. 브라우저와 curl은 TLS 핸드셰이크의 ALPN으로 h2를 고른다. Strict-Transport-Security(HSTS)는 브라우저가 이후 그 사이트를 HTTPS로만 열게 한다.',
    ],
    goals: ['openssl로 자체 서명 인증서와 SAN 만들기', 'listen 443 ssl과 http2 on', 'curl -k와 --cacert의 차이', 'ALPN으로 고른 HTTP/2', 'HTTP→HTTPS 리다이렉트와 HSTS'],
  },
  steps: [
    {
      id: 'cert',
      title: '자체 서명 인증서 만들기',
      detail: [
        '요즘 클라이언트는 인증서의 CN이 아니라 SAN(Subject Alternative Name)을 보고 이름을 확인한다. 그래서 -addext로 DNS:localhost와 IP:127.0.0.1을 넣는다.',
        '-nodes는 개인 키를 암호 없이 저장한다. nginx가 시작할 때 암호를 물을 수 없기 때문이다. 키 파일은 저장소에 커밋하지 않는다.',
        '인증서는 이 폴더(certs/)에만 두고 시스템 키체인에 등록하지 않는다. 그래서 장을 마칠 때 따로 지울 것이 없다.',
      ],
      lab: {
        commands: [
          { cmd: 'mkdir -p ~/nginx-lab/09-tls/{conf.d,certs,html} && cd ~/nginx-lab/09-tls' },
          {
            cmd: 'openssl req -x509 -newkey rsa:2048 -nodes -days 30 \\\n  -keyout certs/localhost.key -out certs/localhost.crt \\\n  -subj "/CN=localhost" \\\n  -addext "subjectAltName=DNS:localhost,IP:127.0.0.1"',
            note: '30일짜리 인증서와 키를 만든다',
            output: '...............+++++\nwriting new private key to \'certs/localhost.key\'\n-----',
          },
          { cmd: 'openssl x509 -in certs/localhost.crt -noout -subject -dates', output: 'subject= /CN=localhost\nnotBefore=Dec 18 10:52:13 2026 GMT\nnotAfter=Jan 17 10:52:13 2027 GMT' },
          { cmd: 'openssl x509 -in certs/localhost.crt -noout -text | grep -A1 "Subject Alternative"', output: '            X509v3 Subject Alternative Name: \n                DNS:localhost, IP Address:127.0.0.1' },
        ],
        check: 'certs/에 localhost.crt와 localhost.key가 생기고 SAN에 DNS:localhost가 보이면 된다. subject 표기는 openssl 종류에 따라 subject=CN=localhost처럼 조금 다르다.',
      },
      enter: { nodes: { cert: { status: 'idle', items: [chip('c', 'localhost.crt', 'new'), chip('k', 'localhost.key', 'new')] } } },
      events: [
        { id: 'e1', time: '0s', from: 'curl', to: 'cert', kind: 'command', label: 'openssl req -x509', description: '내 터미널에서 openssl로 키 쌍을 만들고 자기 자신이 서명한 인증서를 만든다' },
        { id: 'e2', time: '0.5s', from: 'cert', to: 'cert', kind: 'control', label: 'SAN localhost', description: '클라이언트가 확인할 이름(SAN)을 넣는다' },
      ],
    },
    {
      id: 'up',
      title: 'TLS 서버 띄우기',
      detail: [
        '443 server 블록에 ssl_certificate와 ssl_certificate_key를 지정하고, ssl_protocols로 TLS 1.2와 1.3만 허용한다.',
        '80 server는 모든 요청을 https://$host:8443으로 보낸다. 실제 서비스라면 포트 없이 https://$host로 보낸다. 여기서는 호스트 포트가 8443이라 포트를 적었다.',
      ],
      lab: {
        files: [
          { path: 'compose.yaml', lang: 'yaml', content: COMPOSE },
          { path: 'conf.d/default.conf', lang: 'text', content: CONF },
          { path: 'html/index.html', lang: 'text', content: '<h1>tls ok</h1>\n' },
        ],
        commands: [
          { cmd: 'docker compose up -d', note: '위 파일 세 개를 저장한 뒤', output: '[+] Running 2/2\n ✔ Network 09-tls_default    Created\n ✔ Container 09-tls-nginx-1  Started' },
          {
            cmd: 'docker compose exec nginx nginx -t',
            note: '인증서 경로가 틀리면 컨테이너가 바로 죽어 이 명령도 실패한다',
            output: 'nginx: the configuration file /etc/nginx/nginx.conf syntax is ok\nnginx: configuration file /etc/nginx/nginx.conf test is successful',
          },
          { cmd: "curl -sI http://localhost:8088/ | grep -Ei '^(HTTP|location)'", output: 'HTTP/1.1 301 Moved Permanently\nLocation: https://localhost:8443/' },
        ],
        check: 'test is successful이 나오고 HTTP 요청이 https://localhost:8443/으로 301되면 된다. service "nginx" is not running이 나오면 docker compose logs nginx에서 cannot load certificate 줄을 찾는다.',
      },
      enter: { edges: { 'cert-tls': { hidden: false } } },
      events: [
        { id: 'e1', time: '0s', from: 'cert', to: 'tls', kind: 'data', label: 'crt · key', description: '443 server가 인증서와 키를 읽는다', apply: { nodes: { tls: { items: [chip('p', 'TLSv1.2 · 1.3'), chip('h', 'http2 on')] } } } },
        { id: 'e2', time: '1s', from: 'curl', to: 'http', kind: 'request', label: 'http://:8088', description: '평문으로 들어온다' },
        { id: 'e3', time: '1.01s', from: 'http', to: 'curl', kind: 'response', label: '301 → https', description: 'HTTPS 주소로 보낸다' },
      ],
    },
    {
      id: 'verify',
      title: '인증서 확인과 -k',
      detail: [
        '자체 서명 인증서는 내 PC가 믿는 CA 목록에 없으므로 curl은 기본적으로 연결을 거부한다. -k는 확인을 끄는 것이라 실습에서만 쓴다.',
        '--cacert로 이 인증서를 직접 믿게 하면 확인을 끄지 않고도 접속된다. 이름(SAN)과 유효 기간까지 제대로 확인한 것이다.',
      ],
      lab: {
        commands: [
          { cmd: 'curl -sS https://localhost:8443/', output: 'curl: (60) SSL certificate problem: self signed certificate\nMore details here: https://curl.se/docs/sslcerts.html\n...' },
          { cmd: 'curl -sI --cacert certs/localhost.crt https://localhost:8443/ | head -1', output: 'HTTP/2 200 ' },
        ],
        check: '처음에는 self signed certificate 오류, --cacert로는 HTTP/2 200이면 된다.',
      },
      events: [
        { id: 'e1', time: '0s', from: 'curl', to: 'tls', kind: 'request', label: 'ClientHello', description: 'TLS 핸드셰이크를 시작한다' },
        { id: 'e2', time: '0.01s', from: 'tls', to: 'curl', kind: 'data', label: '인증서', description: '서버가 자체 서명 인증서를 보낸다' },
        { id: 'e3', time: '0.02s', from: 'curl', to: 'curl', kind: 'error', label: '믿을 수 없음', description: '믿는 CA 목록에 없어 거부한다. --cacert로 이 인증서를 믿게 하면 통과한다' },
      ],
    },
    {
      id: 'h2',
      title: 'HTTP/2와 HSTS',
      detail: [
        'curl -v로 보면 클라이언트가 ALPN으로 h2와 http/1.1을 제안하고, 서버가 h2를 받는다. --http1.1로 강제하면 같은 서버와 HTTP/1.1로도 통신한다.',
        'HSTS 헤더는 브라우저에 "이 사이트는 앞으로 HTTPS로만 열라"고 알린다. 실습에서는 max-age를 300초로 짧게 둔다. 길게 주면 잘못 설정했을 때 되돌리기 어렵다.',
      ],
      lab: {
        commands: [
          { cmd: 'curl -skv https://localhost:8443/ -o /dev/null 2>&1 | grep -E "ALPN|SSL connection using"', output: '* ALPN: curl offers h2,http/1.1\n* SSL connection using TLSv1.3 / AEAD-CHACHA20-POLY1305-SHA256 / [blank] / UNDEF\n* ALPN: server accepted h2' },
          { cmd: "curl -skI https://localhost:8443/ | grep -Ei '^(HTTP|strict)'", output: 'HTTP/2 200 \nstrict-transport-security: max-age=300' },
          { cmd: 'curl -sk --http1.1 -o /dev/null -w "%{http_version}\\n" https://localhost:8443/', output: '1.1' },
        ],
        check: 'server accepted h2와 HTTP/2 200, strict-transport-security가 보이면 된다. 암호 스위트 이름은 curl과 TLS 라이브러리에 따라 다르다.',
      },
      events: [
        { id: 'e1', time: '0s', from: 'curl', to: 'tls', kind: 'request', label: 'ALPN h2, http/1.1', description: '핸드셰이크에서 쓸 수 있는 프로토콜을 제안한다' },
        { id: 'e2', time: '0.01s', from: 'tls', to: 'curl', kind: 'response', label: 'h2 선택', description: 'http2 on이라 h2를 고른다', apply: { nodes: { tls: { status: 'active' } } } },
        { id: 'e3', time: '0.02s', from: 'tls', to: 'html', kind: 'request', label: 'GET /', description: 'TLS를 푼 뒤 평문으로 파일을 읽는다' },
        { id: 'e4', time: '0.03s', from: 'tls', to: 'curl', kind: 'response', label: 'HTTP/2 200 + HSTS', description: '응답에 HSTS 헤더를 붙인다', apply: { nodes: { tls: { status: 'idle' } } } },
      ],
    },
  ],
  summary: {
    points: [
      '자체 서명 인증서에는 SAN(DNS:localhost)을 넣어야 클라이언트가 이름을 확인한다.',
      'listen 443 ssl; http2 on;으로 TLS와 HTTP/2를 켜고, ssl_protocols로 TLS 1.2·1.3만 허용한다.',
      'curl -k는 확인을 끄는 것이고, --cacert로 인증서를 믿게 하면 확인을 켠 채 접속한다.',
      'HTTP는 HTTPS로 301하고, HSTS로 브라우저가 HTTPS만 쓰게 한다.',
    ],
    commands: ['openssl req -x509 -newkey rsa:2048 -nodes -days 30 -keyout certs/localhost.key -out certs/localhost.crt -subj "/CN=localhost" -addext "subjectAltName=DNS:localhost,IP:127.0.0.1"', 'curl -sI --cacert certs/localhost.crt https://localhost:8443/'],
  },
}

export default lesson
