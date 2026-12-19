import type { Lesson } from '../types'

const REALMS = `curl -s -o /dev/null -w "%{http_code}\\n" -u admin:$NEXUS_PW -X PUT http://localhost:8081/service/rest/v1/security/realms/active \\
  -H 'Content-Type: application/json' -d '["NexusAuthenticatingRealm","DockerToken"]'`

const SEARCH = `curl -s -u admin:$NEXUS_PW "http://localhost:8081/service/rest/v1/search?repository=docker-hosted" \\
  | python3 -c 'import sys,json; [print(c["name"], c["version"]) for c in json.load(sys.stdin)["items"]]'`

const lesson: Lesson = {
  id: 'cicd-lab-07-nexus-docker',
  category: 'cicd-lab',
  order: 7,
  section: 'Part2. Nexus',
  title: 'Nexus Docker 레지스트리',
  subtitle: 'docker-hosted 저장소에 8082 커넥터를 열고, hello-api 이미지를 태그해 push·pull 하며, 빌드 중 Go 의존성도 Nexus를 거치게 한다',
  related: ['cicd-nexus-release-docker', 'docker-registry', 'cicd-build-cache-artifact', 'docker-image-container'],
  lab: {
    prerequisites: [
      '06장까지 마친 Nexus 3.99.2 (go-proxy 저장소 있음, 8082 포트 공개된 컨테이너 nexus)',
      '환경 변수 NEXUS_PW에 admin 비밀번호',
      'python3 (06장과 같다. Homebrew와 함께 깔린 Xcode Command Line Tools에 들어 있다)',
      '로컬 이미지 hello-api:dev와 ~/cicd-lab/hello-api (CI/CD 01장)',
      '실습 폴더 ~/cicd-lab/07-nexus-docker',
    ],
    cleanup: ['docker image rm localhost:8082/hello-api:0.1.0 localhost:8082/hello-api:0.1.1 localhost:8082/hello-api:0.2.0', '# docker-hosted 저장소와 그 안의 이미지는 08장에서 그대로 쓴다'],
  },
  intro: {
    problem: '빌드한 이미지를 Docker Hub 같은 공개 레지스트리에 올리면 사내 코드가 밖으로 나가고, 내려받기 제한에도 걸린다. 회사 안에 이미지를 둘 사설 레지스트리가 필요하다.',
    why: [
      'Nexus의 docker (hosted) 저장소는 사설 Docker 레지스트리다. Docker 클라이언트는 레지스트리 주소에 저장소 경로를 넣을 수 없어서, Nexus는 저장소마다 전용 포트(포트 커넥터)나 경로 기반 라우팅, 서브도메인으로 구분한다. 이 장은 05장에서 미리 연 8082 포트를 HTTP 커넥터로 쓴다.',
      'Sonatype 문서는 익명 pull과 토큰 방식 인증을 쓰려면 보안 영역(Realm) 중 Docker Bearer Token Realm을 켜라고 한다. Docker 엔진은 127.0.0.0/8 주소의 레지스트리를 자동으로 비보안(HTTP 허용) 레지스트리로 취급하므로 localhost:8082는 TLS 없이 쓸 수 있다.',
      '이 장은 Nexus Community Edition 3.99.2, Docker Desktop 4.103.0(Docker Engine 29.10)으로 실습한다.',
    ],
    goals: ['Docker Bearer Token Realm을 켠다', '8082 HTTP 커넥터가 있는 docker-hosted를 만든다', 'docker login 뒤 hello-api 이미지를 push·pull 한다', '같은 레이어는 다시 올라가지 않는 것을 본다', '빌드 컨테이너가 go-proxy로 의존성을 받게 한다'],
  },
  nodes: [
    { id: 'nexus', label: 'Nexus 3.99.2', kind: 'host', x: 660, y: 370, w: 580, h: 420, sublabel: ':8081 · Docker :8082', status: 'idle' },
    { id: 'mac', label: '내 맥', kind: 'client', x: 110, y: 90, sublabel: 'curl · docker CLI' },
    { id: 'engine', label: 'Docker 엔진', kind: 'daemon', x: 140, y: 330, w: 220, sublabel: 'Docker Desktop', items: [] },
    { id: 'build', label: '빌드 컨테이너', kind: 'container', x: 140, y: 500, w: 220, sublabel: 'golang:1.27-alpine', status: 'hidden' },
    { id: 'realm', label: 'Realms', kind: 'config', x: 500, y: 250, w: 220, sublabel: '보안 영역', items: [] },
    { id: 'hosted', label: 'docker-hosted', kind: 'repository', x: 800, y: 250, w: 220, sublabel: 'HTTP 커넥터 :8082', status: 'hidden', items: [] },
    { id: 'goproxy', label: 'go-proxy', kind: 'repository', x: 500, y: 470, w: 200, sublabel: '06장에서 만든 것' },
    { id: 'blob', label: 'default 블롭', kind: 'storage', x: 800, y: 470, w: 220, sublabel: '매니페스트 · 레이어', items: [] },
  ],
  edges: [
    { id: 'mac-nexus', from: 'mac', to: 'nexus', label: 'REST :8081', dashed: true },
    { id: 'engine-hosted', from: 'engine', to: 'hosted', label: 'localhost:8082', hidden: true },
    { id: 'hosted-blob', from: 'hosted', to: 'blob', hidden: true },
    { id: 'build-goproxy', from: 'build', to: 'goproxy', label: 'host.docker.internal', hidden: true },
    { id: 'realm-hosted', from: 'realm', to: 'hosted', dashed: true, hidden: true },
  ],
  steps: [
    {
      id: 'realm',
      title: 'Docker Bearer Token Realm 켜기',
      detail: [
        'Docker 레지스트리 인증에는 Basic 인증과 Bearer 토큰 방식이 있다. Nexus에서 토큰 방식을 처리하는 것이 Docker Bearer Token Realm이다. Sonatype 문서는 저장소에서 익명 pull(Allow anonymous docker pull)을 허용하려면 이 영역이 필요하다고 설명한다.',
        '이 장의 docker-hosted처럼 익명 pull을 끈 기본값(Force basic authentication)이면 docker login은 Basic 인증으로도 된다. 나중에 익명 pull을 켜거나 group 저장소를 둘 때 막히지 않도록, 문서 권장대로 지금 켜 둔다.',
        'UI로는 Settings → Security → Realms에서 Docker Bearer Token Realm을 Active 목록으로 옮기고 Save한다. REST로는 활성 영역 목록을 통째로 보낸다. Local Authenticating Realm(NexusAuthenticatingRealm)은 늘 맨 앞에 둔다.',
      ],
      lab: {
        commands: [
          { cmd: 'mkdir -p ~/cicd-lab/07-nexus-docker && cd ~/cicd-lab/07-nexus-docker', note: '이 장의 실습 폴더로 이동한다' },
          { cmd: REALMS, note: '204면 적용된 것이다', output: '204' },
          { cmd: 'curl -s -u admin:$NEXUS_PW http://localhost:8081/service/rest/v1/security/realms/active; echo', note: '활성 영역 ID 목록이 JSON 배열로 나온다', output: '[ "NexusAuthenticatingRealm", "DockerToken" ]' },
        ],
        check: '활성 영역 목록에 DockerToken이 있으면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'mac', to: 'realm', kind: 'request', label: 'PUT realms/active', description: '활성 보안 영역에 DockerToken을 더한다' },
        { id: 'e2', time: '0.1s', from: 'realm', to: 'realm', kind: 'control', label: 'DockerToken', description: 'Docker 클라이언트의 토큰 인증을 받을 수 있게 된다', apply: { nodes: { realm: { items: [{ id: 'local', label: 'Local Auth' }, { id: 'docker', label: 'Docker Token', tone: 'new' }] } } } },
      ],
    },
    {
      id: 'hosted',
      title: 'docker-hosted 저장소와 8082 커넥터',
      detail: [
        'Settings → Repository → Repositories → Create repository → docker (hosted)를 고른다. Name은 docker-hosted, Repository Connectors에서 HTTP를 체크하고 포트에 8082를 넣는다. Blob store는 default, Deployment policy는 기본값 그대로 두고 Create repository를 누른다.',
        '저장 즉시 Nexus가 컨테이너 안에서 8082 포트를 듣기 시작한다. 05장에서 -p 8082:8082로 열어 두었으므로 맥의 localhost:8082가 이 저장소로 바로 이어진다. 공식 문서는 포트 커넥터를 legacy로 분류하고 경로 기반 라우팅을 권하지만, 저장소 수가 적은 실습에서는 포트 커넥터가 가장 단순하다.',
      ],
      note: '포트 커넥터는 저장소마다 포트 하나를 쓴다. 문서는 인스턴스당 20개 이하로 두라고 권한다.',
      lab: {
        commands: [
          { cmd: 'open http://localhost:8081', note: '위 순서대로 docker-hosted를 만든다' },
          { cmd: 'curl -s -o /dev/null -w "%{http_code}\\n" http://localhost:8082/v2/', note: 'Docker 레지스트리 API의 시작점. 인증이 필요하다는 401이 돌아오면 커넥터가 열린 것이다. 응답 헤더는 WWW-Authenticate: BASIC이다', output: '401' },
        ],
        check: '/v2/가 401을 돌려주면 된다. 연결이 거절(000)되면 HTTP 커넥터 포트를 확인한다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'mac', to: 'nexus', kind: 'request', label: 'docker (hosted)', description: 'UI에서 docker-hosted를 만들고 HTTP 커넥터 8082를 지정한다', apply: { nodes: { hosted: { status: 'idle' } }, edges: { 'hosted-blob': { hidden: false }, 'realm-hosted': { hidden: false } } } },
        { id: 'e2', time: '1s', from: 'hosted', to: 'hosted', kind: 'control', label: ':8082 열림', description: 'Nexus가 8082 포트를 이 저장소 전용으로 듣는다' },
        { id: 'e3', time: '2s', from: 'mac', to: 'hosted', kind: 'request', label: 'GET /v2/', description: '레지스트리 API가 401과 함께 Basic 인증이 필요하다고 알려 준다' },
      ],
    },
    {
      id: 'push',
      title: 'login, tag, push',
      detail: [
        'docker login localhost:8082에 Nexus 사용자와 비밀번호를 넣는다. 자격 증명은 Docker Desktop의 자격 증명 저장소(맥 키체인)에 보관되고, 저장소마다 따로 로그인한다.',
        '이미지 이름 앞부분이 레지스트리 주소다. hello-api:dev를 localhost:8082/hello-api:0.1.0으로 태그하면, push가 그 주소의 레지스트리로 간다. Docker 엔진은 레이어(블롭)를 먼저 올리고 마지막에 그 레이어 목록인 매니페스트를 태그와 함께 올린다.',
      ],
      lab: {
        commands: [
          { cmd: 'echo "$NEXUS_PW" | docker login localhost:8082 -u admin --password-stdin', output: 'Login Succeeded' },
          { cmd: 'docker tag hello-api:dev localhost:8082/hello-api:0.1.0\ndocker push localhost:8082/hello-api:0.1.0', note: '레이어마다 Pushed가 찍히고 마지막 줄에 다이제스트가 나온다. 레이어 수와 해시는 환경마다 다르다(가운데 줄은 줄였다)', output: 'The push refers to repository [localhost:8082/hello-api]\n51e6e4c56634: Pushed\nc3c9c2f21e6c: Pushed\nd6b1b89eccac: Pushed\n…\naad294408435: Pushed\nfb5977f25df9: Pushed\n0.1.0: digest: sha256:c75968e8e6fb5c0d2cb87167bbf97fcbbd65014383a0e56e88f2dca52cf4e3fb size: 856' },
          { cmd: SEARCH, note: '검색 API로 저장소의 컴포넌트를 본다', output: 'hello-api 0.1.0' },
        ],
        check: 'push가 오류 없이 끝나고, Browse → docker-hosted에 hello-api/0.1.0의 매니페스트와 레이어가 보이면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'engine', to: 'hosted', kind: 'request', label: 'docker login', description: 'Nexus 사용자와 비밀번호로 로그인한다. 자격 증명은 맥 키체인에 저장된다', apply: { edges: { 'engine-hosted': { hidden: false } } } },
        { id: 'e2', time: '3s', from: 'engine', to: 'engine', kind: 'control', label: 'docker tag', description: '같은 이미지에 레지스트리 주소가 붙은 이름을 하나 더 단다', apply: { nodes: { engine: { items: [{ id: 't1', label: 'hello-api:dev' }, { id: 't2', label: 'localhost:8082/…:0.1.0', tone: 'new' }] } } } },
        { id: 'e3', time: '4s', from: 'engine', to: 'hosted', kind: 'data', label: '레이어', description: '레이어(블롭)를 먼저 올린다', apply: { nodes: { blob: { items: [{ id: 'l', label: '레이어', tone: 'new' }] } } } },
        { id: 'e4', time: '6s', from: 'engine', to: 'hosted', kind: 'data', label: '매니페스트 0.1.0', description: '레이어 목록인 매니페스트를 태그 0.1.0으로 올린다', apply: { nodes: { hosted: { items: [{ id: 'v1', label: 'hello-api:0.1.0', tone: 'new' }] }, blob: { items: [{ id: 'l', label: '레이어' }, { id: 'm1', label: '매니페스트', tone: 'new' }] } } } },
      ],
    },
    {
      id: 'reuse',
      title: '같은 레이어는 다시 올라가지 않는다',
      detail: [
        '같은 이미지에 태그 0.1.1을 하나 더 달아 push하면, 레이어는 레지스트리에 이미 있다는 답(Layer already exists)만 받고 올라가지 않는다. 레이어는 내용의 해시(다이제스트)로 식별되기 때문이다. 새로 저장되는 것은 태그뿐이다.',
        '로컬 이미지를 지우고 Nexus에서 다시 받아 본다. pull은 매니페스트를 먼저 받고, 로컬에 없는 레이어만 받는다.',
      ],
      lab: {
        commands: [
          { cmd: 'docker tag hello-api:dev localhost:8082/hello-api:0.1.1\ndocker push localhost:8082/hello-api:0.1.1', note: '레이어 줄이 모두 Layer already exists로 나온다. 다이제스트는 0.1.0과 같다', output: 'The push refers to repository [localhost:8082/hello-api]\nc172f21841df: Layer already exists\ndd64bf2dd177: Layer already exists\n5689407c3340: Layer already exists\n…\nb839dfae01f6: Layer already exists\n7c12895b777b: Layer already exists\n0.1.1: digest: sha256:c75968e8e6fb5c0d2cb87167bbf97fcbbd65014383a0e56e88f2dca52cf4e3fb size: 856' },
          { cmd: 'docker image rm localhost:8082/hello-api:0.1.1\ndocker pull localhost:8082/hello-api:0.1.1', note: '태그만 지웠다가 Nexus에서 다시 받는다. 레이어가 로컬에 남아 있으면 내려받을 것이 거의 없다' },
          { cmd: SEARCH, output: 'hello-api 0.1.0\nhello-api 0.1.1' },
        ],
        check: '두 번째 push에서 레이어가 다시 올라가지 않고, 검색 결과에 태그 두 개가 보이면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'engine', to: 'hosted', kind: 'request', label: 'HEAD 블롭', description: '레이어 다이제스트로 이미 있는지 묻는다' },
        { id: 'e2', time: '0.1s', from: 'hosted', to: 'engine', kind: 'response', label: 'already exists', description: '같은 다이제스트가 있어 레이어를 올리지 않는다' },
        { id: 'e3', time: '0.3s', from: 'engine', to: 'hosted', kind: 'data', label: '태그 0.1.1', description: '같은 매니페스트를 가리키는 태그만 새로 저장된다', apply: { nodes: { hosted: { items: [{ id: 'v1', label: 'hello-api:0.1.0' }, { id: 'v2', label: 'hello-api:0.1.1', tone: 'new' }] } } } },
        { id: 'e4', time: '5s', from: 'hosted', to: 'engine', kind: 'data', label: 'pull', description: 'pull은 매니페스트를 받고 로컬에 없는 레이어만 받는다' },
      ],
    },
    {
      id: 'build',
      title: '빌드도 Nexus를 거치게 하기',
      detail: [
        'hello-api의 Dockerfile은 빌드 스테이지에서 go mod download를 하고, ARG GOPROXY로 프록시 주소를 바꿀 수 있다. 빌드 컨테이너 안에서 localhost는 맥이 아니라 그 컨테이너 자신이므로, 맥에서 공개한 Nexus 포트는 host.docker.internal로 부른다.',
        'VERSION 빌드 인자를 0.2.0으로 주면 바이너리에 버전이 들어가 레이어가 달라진다. 새 이미지를 push하면 바뀐 레이어만 올라간다. 08장의 정리 정책 실습에 이 태그들을 쓴다.',
      ],
      lab: {
        commands: [
          {
            cmd: 'cd ~/cicd-lab/hello-api\ndocker build --build-arg GOPROXY=http://host.docker.internal:8081/repository/go-proxy/ --build-arg VERSION=0.2.0 -t localhost:8082/hello-api:0.2.0 .',
            note: 'go mod download 단계가 Nexus의 go-proxy에서 모듈을 받는다. 끝의 몇 줄만 보였다. 해시는 매번 다르다',
            output: '#16 exporting to image\n#16 exporting layers 0.2s done\n#16 exporting manifest sha256:1df0b9c5cf3062acae4b99f6885e3e5554759f666b9667a5bb3b62ca588d6a58 done\n#16 exporting config sha256:1fdc4a7797d2c90801cd92ef7ab89f148aaea4da9d07f05a0fd710e863e51431 done\n#16 exporting attestation manifest sha256:e4c9d5c1cb62af77cf63326ba7fbc9a203e15f7b8dad6df8b21b8d216ac0e7cc 0.0s done\n#16 exporting manifest list sha256:9cbdf5f4acaca711ab32679b67ed826b13b34572d1893ce9eddca6389439048c done\n#16 naming to localhost:8082/hello-api:0.2.0 done\n#16 DONE 0.4s',
          },
          { cmd: 'docker push localhost:8082/hello-api:0.2.0', note: '바이너리가 든 레이어와 빌드 출처 증명만 Pushed이고 나머지는 Layer already exists다', output: 'The push refers to repository [localhost:8082/hello-api]\nd6b1b89eccac: Layer already exists\nb839dfae01f6: Layer already exists\n…\na29e34ea8a05: Pushed\n2780920e5dbf: Layer already exists\nd646fba3b3a7: Pushed\n0.2.0: digest: sha256:9cbdf5f4acaca711ab32679b67ed826b13b34572d1893ce9eddca6389439048c size: 856' },
          { cmd: SEARCH, output: 'hello-api 0.1.0\nhello-api 0.1.1\nhello-api 0.2.0' },
          { cmd: 'docker run --rm -d --name hello-nexus -p 18080:8080 localhost:8082/hello-api:0.2.0\ncurl -s "localhost:18080/hello?name=nexus"; docker rm -f hello-nexus', note: 'Nexus에서 받은 이미지가 버전 0.2.0을 돌려주는지 본다', output: '{"message":"hello, nexus","version":"0.2.0"}\nhello-nexus' },
        ],
        check: '응답의 version이 0.2.0이고 검색 결과에 태그 셋이 보이면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'engine', to: 'build', kind: 'control', label: 'docker build', description: '빌드 스테이지 컨테이너가 golang:1.27-alpine으로 뜬다', apply: { nodes: { build: { status: 'running' } }, edges: { 'build-goproxy': { hidden: false } } } },
        { id: 'e2', time: '5s', from: 'build', to: 'goproxy', kind: 'request', label: 'go mod download', description: 'host.docker.internal:8081의 go-proxy로 모듈을 받는다. 06장에서 캐시해 둔 것이 돌아온다' },
        { id: 'e3', time: '40s', from: 'engine', to: 'hosted', kind: 'data', label: 'push 0.2.0', description: '바이너리 레이어가 달라져 그 레이어와 새 매니페스트만 올라간다', apply: { nodes: { build: { status: 'removed' }, hosted: { items: [{ id: 'v1', label: 'hello-api:0.1.0' }, { id: 'v2', label: 'hello-api:0.1.1' }, { id: 'v3', label: 'hello-api:0.2.0', tone: 'new' }] } } } },
      ],
    },
  ],
  summary: {
    points: [
      'Docker Bearer Token Realm은 익명 pull과 토큰 인증에 필요하다. 익명 pull을 끈 저장소는 Basic 인증으로도 docker login이 된다.',
      'docker 저장소는 포트 커넥터, 경로 기반 라우팅, 서브도메인 중 하나로 구분한다. 이 실습은 HTTP 커넥터 8082를 썼다.',
      '127.0.0.0/8의 레지스트리는 Docker가 자동으로 HTTP를 허용하므로 localhost:8082는 TLS 없이 쓸 수 있다.',
      '레이어는 다이제스트로 식별되어, 이미 있는 레이어는 다시 올라가지 않는다.',
      '빌드 컨테이너에서 맥의 Nexus는 host.docker.internal로 부른다.',
    ],
    commands: [
      'docker login localhost:8082',
      'docker tag hello-api:dev localhost:8082/hello-api:<tag> && docker push localhost:8082/hello-api:<tag>',
      'curl -u admin:$NEXUS_PW "http://localhost:8081/service/rest/v1/search?repository=docker-hosted"',
    ],
  },
}

export default lesson
