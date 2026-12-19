import type { Lesson } from '../types'

const lesson: Lesson = {
  id: 'docker-lab-09-networking',
  category: 'docker-lab',
  order: 9,
  section: 'Part3. 데이터와 네트워크',
  title: '브리지 네트워크·DNS·포트 매핑',
  subtitle: '기본 bridge와 사용자 정의 네트워크의 차이, 컨테이너 이름으로 찾는 내장 DNS, -p 포트 매핑과 127.0.0.1 바인딩을 확인하는 실습',
  related: ['docker-network', 'docker-compose', 'docker-isolation'],
  lab: {
    prerequisites: ['Docker Desktop 4.103.0 실행 중 (01장)', '호스트의 8080, 8081 포트가 비어 있을 것 (쓰이고 있으면 다른 포트로 바꾼다)'],
    cleanup: ['docker rm -f box1 web pub', 'docker network rm app-net'],
  },
  intro: {
    problem: '컨테이너 IP는 다시 만들 때마다 바뀐다. 앱 설정에 DB 컨테이너의 IP를 적어 두면 재시작 한 번에 연결이 끊긴다. 또 -p로 연 포트가 맥 바깥 네트워크까지 열려 있는지 모르고 지나치기 쉽다.',
    why: [
      '사용자 정의 bridge 네트워크에 붙은 컨테이너는 Docker 내장 DNS(127.0.0.11)로 서로의 이름을 찾는다. IP 대신 이름으로 부르면 컨테이너를 다시 만들어도 연결이 이어진다. 기본 bridge 네트워크에서는 이름 찾기가 되지 않는다.',
      '-p 호스트포트:컨테이너포트는 맥의 포트를 컨테이너로 잇는다. 호스트 주소를 생략하면 모든 인터페이스(0.0.0.0)에 열리고, 127.0.0.1을 앞에 붙이면 내 맥 안에서만 닿는다. 이 장은 Docker Desktop 4.103.0(Docker Engine 29.10.2)에서 busybox:1.38과 nginx:1.30-alpine으로 실습한다.',
    ],
    goals: [
      '기본 bridge에서는 컨테이너 이름으로 찾지 못하는 것을 본다',
      '사용자 정의 네트워크를 만들고 서브넷을 확인한다',
      '내장 DNS로 이름을 찾아 HTTP 요청을 보낸다',
      '-p로 포트를 열고 127.0.0.1 바인딩을 구분한다',
      '네트워크에서 떼었다 붙여 이름 찾기가 바뀌는 것을 본다',
    ],
  },
  nodes: [
    { id: 'bridge', label: 'bridge (기본)', kind: 'network', x: 150, y: 110, w: 220, sublabel: '172.17.0.0/16' },
    { id: 'a', label: 'box1', kind: 'container', x: 500, y: 110, w: 240, sublabel: '172.17.0.2', status: 'removed' },
    { id: 'probe', label: 'busybox', kind: 'container', x: 840, y: 110, w: 220, sublabel: '--rm 일회용', status: 'removed' },
    { id: 'appnet', label: 'app-net', kind: 'network', x: 150, y: 320, w: 220, sublabel: '사용자 정의', status: 'removed' },
    { id: 'dns', label: '내장 DNS', kind: 'daemon', x: 500, y: 320, w: 240, sublabel: '127.0.0.11' },
    { id: 'web', label: 'web (nginx)', kind: 'container', x: 840, y: 320, w: 220, sublabel: 'app-net', status: 'removed' },
    { id: 'mac', label: '내 맥', kind: 'host', x: 150, y: 520, w: 220, sublabel: 'localhost' },
    { id: 'pub', label: 'pub (nginx)', kind: 'container', x: 500, y: 520, w: 240, sublabel: '공개 8080 · 로컬 8081', status: 'removed' },
  ],
  edges: [
    { id: 'bridge-a', from: 'bridge', to: 'a', dashed: true },
    { id: 'a-probe', from: 'a', to: 'probe', dashed: true },
    { id: 'appnet-dns', from: 'appnet', to: 'dns', dashed: true },
    { id: 'dns-web', from: 'dns', to: 'web' },
    { id: 'probe-dns', from: 'probe', to: 'dns' },
    { id: 'mac-pub', from: 'mac', to: 'pub', label: '-p' },
  ],
  steps: [
    {
      id: 'default',
      title: '기본 bridge는 이름을 모른다',
      detail: [
        '--network 없이 띄운 컨테이너는 기본 bridge 네트워크(172.17.0.0/16)에 붙는다. IP로는 서로 닿지만, 이 네트워크에는 이름을 찾아 주는 DNS가 없다.',
        '그래서 다른 컨테이너에서 ping box1을 하면 bad address가 나온다. 예전에는 --link로 이름을 이었지만 지금은 쓰지 않는다.',
      ],
      lab: {
        commands: [
          { cmd: 'mkdir -p ~/docker-lab/09-networking && cd ~/docker-lab/09-networking', note: '이 장의 폴더를 만들고 들어간다' },
          { cmd: 'docker run -d --name box1 busybox:1.38 sleep 3600', note: '기본 bridge에 컨테이너 box1을 띄운다. 컨테이너 이름은 두 글자 이상이어야 한다' },
          { cmd: "docker inspect box1 --format '{{.NetworkSettings.Networks.bridge.IPAddress}}'", note: 'box1의 IP를 본다. 숫자는 환경마다 다르다', output: '172.17.0.2' },
          { cmd: 'docker run --rm busybox:1.38 ping -c1 -W2 box1', note: '다른 컨테이너에서 이름으로 찾아 본다', output: "ping: bad address 'box1'" },
        ],
        check: 'ping box1이 bad address로 실패하면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'bridge', to: 'a', kind: 'command', label: 'run box1', description: '기본 bridge에서 172.17.0.2를 받는다', apply: { nodes: { a: { status: 'running' } } } },
        { id: 'e2', time: '1s', from: 'probe', to: 'a', kind: 'request', label: 'ping box1', description: '일회용 컨테이너가 이름 box1을 찾으려 한다', apply: { nodes: { probe: { status: 'running' } } } },
        { id: 'e3', time: '1s', from: 'a', to: 'probe', kind: 'error', label: 'bad address', description: '기본 bridge에는 DNS가 없어 이름을 찾지 못한다', apply: { nodes: { probe: { status: 'removed' } } } },
      ],
    },
    {
      id: 'create',
      title: '사용자 정의 네트워크',
      detail: [
        'docker network create는 bridge 드라이버로 새 네트워크를 만든다. Docker가 겹치지 않는 서브넷과 게이트웨이를 골라 준다.',
        '--network로 붙인 컨테이너는 이 네트워크에서 IP를 받고, 네트워크 별칭으로 컨테이너 이름이 등록된다.',
      ],
      lab: {
        commands: [
          { cmd: 'docker network create app-net', note: '네트워크를 만든다. 출력은 네트워크 ID다' },
          { cmd: 'docker network ls --filter name=app-net', note: '만든 네트워크를 본다. ID는 매번 다르다', output: 'NETWORK ID     NAME      DRIVER    SCOPE\n5873156714cd   app-net   bridge    local' },
          { cmd: 'docker run -d --name web --network app-net nginx:1.30-alpine', note: 'nginx 컨테이너를 app-net에 붙여 띄운다' },
          {
            cmd: "docker network inspect app-net --format '{{.Driver}} {{range .IPAM.Config}}{{.Subnet}} {{.Gateway}}{{end}}'",
            note: '드라이버, 서브넷, 게이트웨이를 본다. 대역은 환경마다 다르다',
            output: 'bridge 172.18.0.0/16 172.18.0.1',
          },
        ],
        check: 'app-net이 bridge 드라이버이고 서브넷이 172.17이 아닌 대역이면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'appnet', to: 'appnet', kind: 'command', label: 'network create', description: '새 bridge와 서브넷 172.18.0.0/16을 만든다', apply: { nodes: { appnet: { status: 'idle', sublabel: '172.18.0.0/16' } } } },
        { id: 'e2', time: '1s', from: 'appnet', to: 'web', kind: 'command', label: 'run web', description: 'web이 172.18.0.2를 받고 이름이 DNS에 등록된다', apply: { nodes: { web: { status: 'running', sublabel: '172.18.0.2' } } } },
      ],
    },
    {
      id: 'dns',
      title: '이름으로 찾기',
      detail: [
        '사용자 정의 네트워크에 붙은 컨테이너의 /etc/resolv.conf는 nameserver 127.0.0.11을 가리킨다. 엔진의 내장 DNS가 같은 네트워크의 컨테이너 이름을 IP로 바꿔 준다.',
        '이름으로 web을 찾고, 그 이름으로 HTTP 요청까지 보낸다. web을 지우고 다시 만들어 IP가 바뀌어도 이름은 그대로다.',
      ],
      lab: {
        commands: [
          {
            cmd: "docker run --rm --network app-net busybox:1.38 sh -c 'nslookup web | tail -n 3; wget -qO- http://web | grep title'",
            note: '같은 네트워크의 일회용 컨테이너에서 이름을 찾고 요청한다',
            output: 'Name:\tweb\nAddress: 172.18.0.2\n\n<title>Welcome to nginx!</title>',
          },
          {
            cmd: "docker run --rm --network app-net busybox:1.38 grep -v '^#' /etc/resolv.conf",
            note: '컨테이너가 쓰는 DNS 서버를 본다',
            output: 'nameserver 127.0.0.11\noptions ndots:0',
          },
        ],
        check: 'nslookup이 web의 IP를 돌려주고 Welcome to nginx! 제목이 보이면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'probe', to: 'dns', kind: 'request', label: 'web?', description: '127.0.0.11에 이름 web을 묻는다', apply: { nodes: { probe: { status: 'running' }, dns: { status: 'active' } } } },
        { id: 'e2', time: '0s', from: 'dns', to: 'probe', kind: 'response', label: '172.18.0.2', description: '내장 DNS가 같은 네트워크의 web IP를 돌려준다', apply: { nodes: { dns: { status: 'idle' } } } },
        { id: 'e3', time: '0.1s', from: 'probe', to: 'web', kind: 'request', label: 'GET /', description: '그 IP로 nginx에 요청한다' },
        { id: 'e4', time: '0.1s', from: 'web', to: 'probe', kind: 'response', label: '200', description: 'nginx 기본 페이지가 돌아온다', apply: { nodes: { probe: { status: 'removed' } } } },
      ],
    },
    {
      id: 'ports',
      title: '-p 포트 매핑과 127.0.0.1',
      detail: [
        '-p 8080:80은 맥의 8080을 컨테이너의 80으로 잇는다. 호스트 주소가 없으면 0.0.0.0과 [::]에 열려, 같은 와이파이의 다른 기기도 내 맥의 8080으로 들어올 수 있다.',
        '-p 127.0.0.1:8081:80처럼 주소를 붙이면 내 맥 안에서만 닿는다. 개발용 DB나 관리 화면은 이렇게 연다. docker port로 매핑을 확인한다.',
      ],
      lab: {
        commands: [
          { cmd: 'docker run -d --name pub -p 8080:80 -p 127.0.0.1:8081:80 nginx:1.30-alpine', note: '같은 컨테이너 포트를 두 방식으로 연다' },
          { cmd: 'docker port pub', note: '포트 매핑을 본다', output: '80/tcp -> 0.0.0.0:8080\n80/tcp -> 127.0.0.1:8081\n80/tcp -> [::]:8080' },
          { cmd: "curl -s -o /dev/null -w '%{http_code}\\n' localhost:8081", note: '맥 안에서 로컬 바인딩 포트로 요청한다', output: '200' },
        ],
        check: '8080은 0.0.0.0, 8081은 127.0.0.1로 보이면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'mac', to: 'pub', kind: 'command', label: '-p ×2', description: '8080은 모든 주소, 8081은 127.0.0.1에만 연다', apply: { nodes: { pub: { status: 'running' } } } },
        { id: 'e2', time: '1s', from: 'mac', to: 'pub', kind: 'request', label: ':8081', description: '맥 안에서 127.0.0.1:8081로 들어간다' },
        { id: 'e3', time: '1s', from: 'pub', to: 'mac', kind: 'response', label: '200', description: 'nginx가 응답한다' },
      ],
    },
    {
      id: 'disconnect',
      title: '떼었다 다시 붙이기',
      detail: [
        'docker network disconnect로 실행 중인 컨테이너를 네트워크에서 뗀다. 그 순간 DNS에서도 이름이 빠져 다른 컨테이너가 찾지 못한다.',
        'docker network connect로 다시 붙이면 이름이 돌아온다. 컨테이너는 여러 네트워크에 동시에 붙을 수 있어, 프런트용과 DB용 네트워크를 나누는 데 쓴다.',
      ],
      lab: {
        commands: [
          { cmd: 'docker network disconnect app-net web', note: 'web을 app-net에서 뗀다' },
          { cmd: 'docker run --rm --network app-net busybox:1.38 wget -qO- -T 3 http://web', note: '이름으로 요청해 본다', output: "wget: bad address 'web'" },
          { cmd: 'docker network connect app-net web\ndocker run --rm --network app-net busybox:1.38 ping -c 2 web', note: '다시 붙이고 이름으로 ping한다. 시간 값은 매번 다르다', output: 'PING web (172.18.0.2): 56 data bytes\n64 bytes from 172.18.0.2: seq=0 ttl=64 time=1.613 ms\n64 bytes from 172.18.0.2: seq=1 ttl=64 time=0.104 ms' },
        ],
        check: '뗐을 때는 bad address, 다시 붙인 뒤에는 ping 응답이 오면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'web', to: 'dns', kind: 'control', label: 'disconnect', description: 'web이 네트워크에서 빠지고 DNS 기록도 지워진다', apply: { nodes: { web: { status: 'stopped', sublabel: '네트워크 없음' } } } },
        { id: 'e2', time: '1s', from: 'probe', to: 'dns', kind: 'error', label: 'bad address', description: '이름 web을 찾지 못한다' },
        { id: 'e3', time: '2s', from: 'web', to: 'dns', kind: 'control', label: 'connect', description: '다시 붙이면 IP와 이름이 등록된다', apply: { nodes: { web: { status: 'running', sublabel: '172.18.0.2' } } } },
      ],
    },
  ],
  summary: {
    points: [
      '기본 bridge 네트워크에는 이름 찾기가 없어 컨테이너끼리 IP로만 닿는다.',
      '사용자 정의 bridge 네트워크에서는 내장 DNS(127.0.0.11)가 컨테이너 이름을 IP로 바꿔 준다.',
      '-p 8080:80은 모든 주소에, -p 127.0.0.1:8081:80은 내 맥 안에서만 포트를 연다.',
      'docker network connect와 disconnect로 실행 중인 컨테이너를 붙였다 뗄 수 있다.',
    ],
    commands: [
      'docker network create app-net',
      'docker run --network app-net ...',
      'docker network inspect app-net',
      'docker port pub',
      'docker network disconnect app-net web',
    ],
  },
}

export default lesson
