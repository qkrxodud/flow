import type { Lesson } from '../types'

const RUN = 'docker run -d --name nexus -p 8081:8081 -p 8082:8082 -v nexus-data:/nexus-data sonatype/nexus3:3.99.2'
const STATUS = 'curl -s -o /dev/null -w "%{http_code}\\n" http://localhost:8081/service/rest/v1/status'

const lesson: Lesson = {
  id: 'cicd-lab-05-nexus-setup',
  category: 'cicd-lab',
  order: 5,
  section: 'Part2. Nexus',
  title: 'Nexus 띄우기와 초기 설정',
  subtitle: 'sonatype/nexus3 컨테이너를 볼륨과 함께 띄우고, 초기 admin 비밀번호로 로그인해 온보딩 마법사를 마친다',
  related: ['cicd-nexus-repositories', 'cicd-build-cache-artifact', 'docker-volume'],
  lab: {
    prerequisites: [
      'CI/CD 실습 01–04장을 마친 상태 (~/cicd-lab/hello-api 저장소, 로컬 이미지 hello-api:dev)',
      'Docker Desktop 실행 중, 메모리 4GB 이상 여유 (Nexus JVM이 2GB 넘게 쓴다)',
      '맥의 8081, 8082 포트가 비어 있을 것',
      '실습 폴더 ~/cicd-lab/05-nexus-setup',
    ],
    cleanup: ['# Nexus 컨테이너와 볼륨 nexus-data는 08장까지 그대로 쓴다. 지우지 않는다'],
  },
  intro: {
    problem: 'CI가 빌드할 때마다 인터넷의 공개 레지스트리에서 의존성을 받으면 느리고, 저쪽이 멈추면 빌드도 멈춘다. 만든 결과물(이미지, 패키지)을 회사 안에 둘 곳도 따로 필요하다.',
    why: [
      'Nexus Repository는 여러 형식(Go, Maven, npm, Docker 등)의 저장소를 한 서버에서 운영한다. 외부 레지스트리를 대신 받아 캐시하는 proxy, 내 결과물을 올리는 hosted, 여럿을 한 주소로 묶는 group 저장소를 만든다.',
      '이 장은 Nexus Repository Community Edition 3.99.2를 Docker 컨테이너로 띄운다. 이미지는 sonatype/nexus3:3.99.2이고 2026-12-10에 나왔다. Java 25로 돌고 arm64 맥용 이미지도 있다. Community Edition은 무료이고, 컴포넌트 40,000개와 하루 요청 100,000건까지 쓸 수 있다.',
      '데이터(설정, 데이터베이스, 블롭)는 모두 /nexus-data에 쌓이므로, 이 경로를 도커 볼륨 nexus-data에 둬서 컨테이너를 다시 만들어도 남게 한다.',
    ],
    goals: ['볼륨을 붙여 Nexus 컨테이너를 띄운다', '상태 API가 200을 돌려줄 때까지 기다린다', '/nexus-data/admin.password의 초기 비밀번호로 로그인한다', '온보딩 마법사에서 비밀번호를 바꾸고 EULA에 동의한다', '멈췄다 다시 띄워도 설정이 남는 것을 본다'],
  },
  nodes: [
    { id: 'box', label: 'nexus 컨테이너', kind: 'host', x: 640, y: 400, w: 640, h: 340, sublabel: 'UID 200 · Java 25', status: 'hidden' },
    { id: 'mac', label: '내 맥', kind: 'client', x: 110, y: 90, sublabel: 'docker · curl' },
    { id: 'hub', label: 'Docker Hub', kind: 'registry', x: 380, y: 90, w: 220, sublabel: 'nexus3:3.99.2' },
    { id: 'browser', label: '브라우저', kind: 'client', x: 120, y: 460, w: 180, sublabel: 'localhost:8081', status: 'hidden' },
    { id: 'nexus', label: 'Nexus 3.99.2', kind: 'repository', x: 520, y: 330, w: 220, sublabel: 'HTTP :8081', status: 'hidden', items: [] },
    { id: 'db', label: '내장 DB', kind: 'storage', x: 800, y: 330, w: 200, sublabel: '설정 · 사용자 · 메타데이터', status: 'hidden' },
    { id: 'vol', label: 'nexus-data', kind: 'volume', x: 660, y: 490, w: 260, sublabel: '/nexus-data 마운트', status: 'hidden', items: [] },
  ],
  edges: [
    { id: 'mac-hub', from: 'mac', to: 'hub', label: 'pull', dashed: true },
    { id: 'nexus-db', from: 'nexus', to: 'db', hidden: true },
    { id: 'nexus-vol', from: 'nexus', to: 'vol', hidden: true },
    { id: 'db-vol', from: 'db', to: 'vol', dashed: true, hidden: true },
    { id: 'browser-nexus', from: 'browser', to: 'nexus', label: ':8081', hidden: true },
  ],
  steps: [
    {
      id: 'run',
      title: '볼륨을 붙여 컨테이너 띄우기',
      detail: [
        '도커 볼륨 nexus-data를 /nexus-data에 붙여 띄운다. 볼륨은 docker run이 없으면 만든다. Nexus 프로세스는 UID 200으로 돌아서, 맥 폴더를 바인드 마운트하면 권한을 따로 맞춰야 한다. 도커 볼륨은 그럴 필요가 없다.',
        '8081은 웹 UI와 REST API, 저장소 주소가 쓰는 포트다. 8082는 07장에서 Docker 저장소의 HTTP 커넥터로 쓴다. 포트 공개는 컨테이너를 만들 때만 정할 수 있어 지금 함께 연다.',
        '3.91.0부터 기본 이미지는 Alpine 기반이다. UBI 기반이 필요하면 -ubi 태그를 쓴다.',
      ],
      lab: {
        commands: [
          { cmd: 'mkdir -p ~/cicd-lab/05-nexus-setup && cd ~/cicd-lab/05-nexus-setup', note: '이 장의 실습 폴더로 이동한다' },
          { cmd: RUN, note: '이미지를 받아 띄운다. 마지막 줄은 컨테이너 ID다. 레이어 줄은 줄였고, ID는 매번 다르다', output: "Unable to find image 'sonatype/nexus3:3.99.2' locally\n3.99.2: Pulling from sonatype/nexus3\n…: Pull complete\nDigest: sha256:a42004464801b1d873efade58fc8b9a974bd2855362b0fd034eed9102a92c94b\nStatus: Downloaded newer image for sonatype/nexus3:3.99.2\n46d7f8aad2db77d86d55b2a4ab5ecc8dfbd80aa275a4ed216f53a92090c2c9b5" },
          { cmd: 'docker volume ls --filter name=nexus-data', output: 'DRIVER    VOLUME NAME\nlocal     nexus-data' },
        ],
        check: 'docker ps에 nexus가 Up으로 보이면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'mac', to: 'hub', kind: 'request', label: 'pull', description: 'sonatype/nexus3:3.99.2 이미지를 받는다. arm64 맥은 arm64 이미지를 받는다' },
        { id: 'e2', time: '30s', from: 'hub', to: 'mac', kind: 'data', label: '이미지', description: '이미지가 내려오고 컨테이너 nexus가 만들어진다', apply: { nodes: { box: { status: 'idle' } } } },
        { id: 'e3', time: '31s', from: 'mac', to: 'vol', kind: 'command', label: '-v nexus-data', description: '도커 볼륨 nexus-data를 만들어 /nexus-data에 붙인다', apply: { nodes: { vol: { status: 'idle' } }, edges: { 'nexus-vol': { hidden: false } } } },
      ],
    },
    {
      id: 'wait',
      title: '준비될 때까지 기다리기',
      detail: [
        '새 컨테이너는 서비스가 뜨기까지 2–3분쯤 걸린다. 그동안 내장 데이터베이스를 만들고, 기본 블롭 저장소(default)를 /nexus-data/blobs에 준비한다.',
        '준비됐는지는 상태 API로 본다. GET /service/rest/v1/status가 200이면 읽기 요청을 받을 수 있고, 503이면 아직이다. 연결 자체가 거절되면 000이 찍힌다.',
      ],
      lab: {
        commands: [
          { cmd: 'docker logs -f nexus', note: '시작 로그를 따라 본다. 로그가 잠잠해지면 Ctrl+C로 빠져나온다' },
          { cmd: STATUS, note: '200이 나올 때까지 몇 번 다시 실행한다', output: '200' },
        ],
        check: '상태 API가 200을 돌려주면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'nexus', to: 'db', kind: 'control', label: '초기화', description: 'Nexus가 내장 데이터베이스를 만들고 기본 블롭 저장소를 준비한다', apply: { nodes: { nexus: { status: 'active' }, db: { status: 'idle' } }, edges: { 'nexus-db': { hidden: false }, 'db-vol': { hidden: false } } } },
        { id: 'e2', time: '30s', from: 'mac', to: 'nexus', kind: 'request', label: 'GET /status', description: '아직 준비 중이라 503(또는 연결 거절)이 돌아온다' },
        { id: 'e3', time: '2m 30s', from: 'nexus', to: 'mac', kind: 'response', label: '200', description: '서비스가 떴다. 이제 읽기 요청을 받는다', apply: { nodes: { nexus: { status: 'running' } } } },
      ],
    },
    {
      id: 'password',
      title: '초기 admin 비밀번호',
      detail: [
        '처음 뜬 Nexus는 사용자 admin의 비밀번호를 무작위로 만들어 /nexus-data/admin.password 파일에 적어 둔다. 예전 기본값 admin123은 더 이상 쓰지 않는다.',
        '이 파일은 볼륨 안에 있으므로 docker exec로 읽는다. 첫 로그인 뒤 비밀번호를 바꾸면 Nexus가 이 파일을 지운다.',
      ],
      lab: {
        commands: [
          { cmd: 'docker exec nexus cat /nexus-data/admin.password; echo', note: '파일 끝에 줄바꿈이 없어 echo로 줄을 바꾼다. 값은 설치마다 다르다', output: '64367c7d-3120-46fc-8093-b9437a7247bf' },
        ],
        check: 'UUID 모양의 문자열 한 줄이 나오면 그것이 초기 비밀번호다. No such file이 나오면 아직 준비 중이거나 이미 비밀번호를 바꾼 것이다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'mac', to: 'vol', kind: 'command', label: 'cat admin.password', description: '볼륨 안의 초기 비밀번호 파일을 읽는다', apply: { nodes: { vol: { items: [{ id: 'pw', label: 'admin.password', tone: 'warn' }] } } } },
        { id: 'e2', time: '0s', from: 'vol', to: 'mac', kind: 'response', label: '초기 비밀번호', description: '설치 때 무작위로 만든 admin 비밀번호가 돌아온다' },
      ],
    },
    {
      id: 'wizard',
      title: '로그인과 온보딩 마법사',
      detail: [
        '브라우저에서 http://localhost:8081을 열고 오른쪽 위 Sign in으로 admin과 초기 비밀번호를 넣는다. 3.77.0부터 처음 로그인하면 온보딩 마법사가 뜬다. 새 비밀번호를 정하고, 익명 접근 여부를 고르고, Community Edition EULA에 동의한다.',
        'EULA에 동의하기 전까지는 컴포넌트를 받거나 올릴 수 없다. 익명 접근은 이 실습에서는 켠다(Enable anonymous access). 06장의 go 명령이 인증 없이 Nexus를 거쳐 모듈을 받게 하기 위해서다. 운영에서는 끄고 사용자나 토큰으로 접근한다.',
        '3.98.0부터 기본 화면은 새 Nexus One UI다. 이 트랙의 메뉴 경로는 Classic UI 기준이므로, 로그인한 뒤 Switch to Classic UI를 눌러(또는 UI Settings에서) Classic UI로 바꿔 둔다.',
      ],
      note: '새 비밀번호는 06–08장의 curl과 docker login에서 계속 쓴다. 터미널마다 export NEXUS_PW=\'새-비밀번호\'로 넣어 두면 편하다.',
      lab: {
        commands: [
          { cmd: 'open http://localhost:8081', note: '브라우저로 연다. Sign in → admin / 초기 비밀번호 → 마법사의 Next를 따라간다. 마친 뒤 Switch to Classic UI로 화면을 바꾼다' },
          { cmd: "export NEXUS_PW='여기에-새-비밀번호'", note: '마법사에서 정한 새 비밀번호로 바꿔 넣는다' },
          { cmd: 'curl -s -u admin:$NEXUS_PW http://localhost:8081/service/rest/v1/system/eula', note: 'EULA 동의 여부를 REST API로 확인한다. 응답 JSON의 accepted 값을 본다. 동의 전이면 false다', output: '{\n  "accepted" : true,\n  "disclaimer" : "Use of Sonatype Nexus Repository - Community Edition is governed by the End User License Agreement at https://links.sonatype.com/products/nxrm/ce-eula. By returning the value from ‘accepted:false’ to ‘accepted:true’, you acknowledge that you have read and agree to the End User License Agreement at https://links.sonatype.com/products/nxrm/ce-eula."\n}' },
          { cmd: 'docker exec nexus ls /nexus-data/admin.password', note: '비밀번호를 바꿨으면 파일이 지워져 오류가 나는 것이 맞다', output: 'ls: /nexus-data/admin.password: No such file or directory' },
        ],
        check: 'EULA 응답의 accepted가 true이고 admin.password가 없으면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'browser', to: 'nexus', kind: 'request', label: 'Sign in', description: 'admin과 초기 비밀번호로 로그인한다', apply: { nodes: { browser: { status: 'idle' } }, edges: { 'browser-nexus': { hidden: false } } } },
        { id: 'e2', time: '20s', from: 'nexus', to: 'db', kind: 'data', label: '새 비밀번호', description: '마법사에서 바꾼 비밀번호와 익명 접근 설정이 데이터베이스에 저장된다', apply: { nodes: { nexus: { items: [{ id: 'anon', label: '익명 접근 켬' }] } } } },
        { id: 'e3', time: '20s', from: 'nexus', to: 'vol', kind: 'control', label: '파일 삭제', description: '비밀번호가 바뀌었으니 admin.password 파일을 지운다', apply: { nodes: { vol: { items: [] } } } },
        { id: 'e4', time: '30s', from: 'browser', to: 'nexus', kind: 'request', label: 'EULA 동의', description: 'Community Edition EULA에 동의해야 컴포넌트를 받고 올릴 수 있다', apply: { nodes: { nexus: { items: [{ id: 'anon', label: '익명 접근 켬' }, { id: 'eula', label: 'EULA 동의', tone: 'committed' }] } } } },
      ],
    },
    {
      id: 'restart',
      title: '멈췄다 다시 띄우기',
      detail: [
        'Nexus는 내장 데이터베이스를 쓰므로 멈출 때 시간을 넉넉히 줘야 한다. 공식 README는 docker stop --time=120처럼 종료 대기 시간을 늘리라고 한다. 기본 10초로 끊으면 데이터베이스가 깨끗하게 닫히지 않을 수 있다.',
        '컨테이너를 다시 띄우면 볼륨의 설정과 데이터가 그대로 남아 있다. 새 비밀번호로 바로 로그인되고 마법사도 다시 나오지 않는다.',
      ],
      lab: {
        commands: [
          { cmd: 'docker stop --time=120 nexus && docker start nexus', output: 'nexus\nnexus' },
          { cmd: STATUS, note: '다시 뜨는 데 1분쯤 걸린다. 200이 나올 때까지 기다린다', output: '200' },
          { cmd: 'curl -s -o /dev/null -w "%{http_code}\\n" -u admin:$NEXUS_PW http://localhost:8081/service/rest/v1/repositories', note: '새 비밀번호가 그대로 통하는지 본다', output: '200' },
        ],
        check: '재시작 뒤에도 새 비밀번호로 200이 나오면 된다. Nexus는 08장까지 계속 띄워 둔다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'mac', to: 'nexus', kind: 'command', label: 'stop --time=120', description: '데이터베이스가 닫힐 시간을 주고 멈춘다', apply: { nodes: { nexus: { status: 'stopped' } } } },
        { id: 'e2', time: '15s', from: 'mac', to: 'nexus', kind: 'command', label: 'start', description: '같은 볼륨으로 다시 띄운다', apply: { nodes: { nexus: { status: 'active' } } } },
        { id: 'e3', time: '1m 15s', from: 'vol', to: 'nexus', kind: 'data', label: '설정 그대로', description: '볼륨에 남은 데이터베이스와 블롭을 다시 읽는다. 새 비밀번호와 EULA 동의가 그대로다', apply: { nodes: { nexus: { status: 'running' } } } },
      ],
    },
  ],
  summary: {
    points: [
      'Nexus 3.99.2는 컨테이너 하나로 뜨고, 모든 데이터는 /nexus-data에 쌓인다. 도커 볼륨을 붙여 컨테이너와 수명을 분리한다.',
      '처음 뜨는 데 2–3분 걸린다. 준비 여부는 /service/rest/v1/status가 200인지로 본다.',
      '초기 admin 비밀번호는 /nexus-data/admin.password에 있고, 비밀번호를 바꾸면 이 파일이 지워진다.',
      'Community Edition은 EULA에 동의해야 컴포넌트를 받고 올릴 수 있다.',
      '멈출 때는 docker stop --time=120처럼 데이터베이스가 닫힐 시간을 준다.',
    ],
    commands: [RUN, 'docker exec nexus cat /nexus-data/admin.password', STATUS, 'docker stop --time=120 nexus'],
  },
}

export default lesson
