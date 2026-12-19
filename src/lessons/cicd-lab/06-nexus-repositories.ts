import type { Lesson } from '../types'

const API = 'http://localhost:8081/service/rest/v1/repositories'

const GO_PROXY_JSON = `{
  "name": "go-proxy",
  "online": true,
  "storage": { "blobStoreName": "default", "strictContentTypeValidation": true },
  "proxy": { "remoteUrl": "https://proxy.golang.org", "contentMaxAge": 1440, "metadataMaxAge": 1440 },
  "negativeCache": { "enabled": true, "timeToLive": 1440 },
  "httpClient": { "blocked": false, "autoBlock": true }
}
`

const GO_GROUP_JSON = `{
  "name": "go-group",
  "online": true,
  "storage": { "blobStoreName": "default", "strictContentTypeValidation": true },
  "group": { "memberNames": ["go-proxy"] }
}
`

const RAW_HOSTED_JSON = `{
  "name": "raw-hosted",
  "online": true,
  "storage": { "blobStoreName": "default", "strictContentTypeValidation": false, "writePolicy": "allow_once" }
}
`

const post = (path: string, file: string) =>
  `curl -s -o /dev/null -w "%{http_code}\\n" -u admin:$NEXUS_PW -X POST ${API}/${path} \\\n  -H 'Content-Type: application/json' -d @${file}`

const download = (repo: string) =>
  `(cd ~/cicd-lab/hello-api && GOMODCACHE=$(mktemp -d) GOFLAGS=-modcacherw GOPROXY=http://localhost:8081/repository/${repo}/ go mod download -x 2>&1 | grep "200 OK")`

const lesson: Lesson = {
  id: 'cicd-lab-06-nexus-repositories',
  category: 'cicd-lab',
  order: 6,
  section: 'Part2. Nexus',
  title: 'hosted·proxy·group 저장소',
  subtitle: 'proxy.golang.org를 대신 받는 go-proxy, 여럿을 한 주소로 묶는 go-group, 파일을 올리는 raw-hosted를 만들고 hello-api의 의존성을 Nexus로 받는다',
  related: ['cicd-nexus-repositories', 'cicd-build-cache-artifact', 'cicd-ci-pipeline'],
  lab: {
    prerequisites: [
      '05장에서 띄운 Nexus 3.99.2 (컨테이너 nexus, 익명 접근 켬, EULA 동의)',
      '환경 변수 NEXUS_PW에 새 admin 비밀번호 (export NEXUS_PW=\'…\')',
      '~/cicd-lab/hello-api (Go 1.27.5 모듈, go.sum 있음)',
      '실습 폴더 ~/cicd-lab/06-nexus-repositories',
      'python3 (JSON 응답을 보기 좋게 고른다. Homebrew를 설치할 때 깔린 Xcode Command Line Tools에 들어 있다. python3 --version이 안 되면 xcode-select --install)',
    ],
    cleanup: ['# go-proxy, go-group, raw-hosted 저장소는 그대로 둔다. 07장의 이미지 빌드가 go-proxy를 쓴다'],
  },
  intro: {
    problem: 'CI 러너 열 대가 빌드할 때마다 같은 모듈을 인터넷에서 따로 받는다. 공개 프록시가 느리거나 막히면 모든 빌드가 함께 멈추고, 무엇을 받아 썼는지 기록도 남지 않는다.',
    why: [
      'proxy 저장소는 외부 저장소를 대신 받아 처음 한 번만 원격에서 가져오고 그다음부터는 캐시에서 돌려준다. hosted 저장소는 내가 만든 결과물을 올려 두는 곳이다. group 저장소는 hosted와 proxy 여럿을 한 주소로 묶어, 클라이언트는 주소 하나만 알면 된다.',
      'Nexus 3.99.2는 Go 모듈 프록시 프로토콜을 지원해 proxy·hosted·group Go 저장소를 만들 수 있다. hello-api의 의존성 github.com/google/uuid v1.6.0을 go-proxy로 받아 본다. 이 장은 Go 1.27.5와 Nexus Community Edition 3.99.2로 실습한다.',
    ],
    goals: ['저장소 세 종류와 URL 모양을 안다', 'REST API로 go-proxy를 만든다', 'GOPROXY를 Nexus로 바꿔 의존성을 받고 캐시를 확인한다', 'go-group으로 같은 모듈을 받는다', 'raw-hosted에 파일을 올리고 내려받는다'],
  },
  nodes: [
    { id: 'nexus', label: 'Nexus 3.99.2', kind: 'host', x: 640, y: 380, w: 600, h: 400, sublabel: 'localhost:8081', status: 'idle' },
    { id: 'mac', label: '내 맥', kind: 'client', x: 110, y: 90, sublabel: 'curl · go' },
    { id: 'gocli', label: 'go 명령', kind: 'client', x: 120, y: 380, w: 200, sublabel: 'go mod download', status: 'hidden' },
    { id: 'upstream', label: 'Go 공개 프록시', kind: 'registry', x: 640, y: 90, w: 240, sublabel: 'proxy.golang.org' },
    { id: 'group', label: 'go-group', kind: 'repository', x: 470, y: 280, w: 200, sublabel: 'group · 멤버 go-proxy', status: 'hidden' },
    { id: 'proxy', label: 'go-proxy', kind: 'repository', x: 810, y: 280, w: 220, sublabel: 'proxy · 캐시', status: 'hidden', items: [] },
    { id: 'raw', label: 'raw-hosted', kind: 'repository', x: 470, y: 470, w: 260, sublabel: 'hosted · 직접 올림', status: 'hidden', items: [] },
    { id: 'blob', label: 'default 블롭', kind: 'storage', x: 810, y: 470, w: 220, sublabel: '/nexus-data/blobs', items: [] },
  ],
  edges: [
    { id: 'mac-nexus', from: 'mac', to: 'nexus', label: 'REST', dashed: true },
    { id: 'proxy-upstream', from: 'proxy', to: 'upstream', label: '처음 한 번', dashed: true, hidden: true },
    { id: 'group-proxy', from: 'group', to: 'proxy', hidden: true },
    { id: 'gocli-proxy', from: 'gocli', to: 'proxy', hidden: true },
    { id: 'gocli-group', from: 'gocli', to: 'group', hidden: true },
    { id: 'proxy-blob', from: 'proxy', to: 'blob', hidden: true },
    { id: 'raw-blob', from: 'raw', to: 'blob', hidden: true },
  ],
  steps: [
    {
      id: 'types',
      title: '저장소 세 종류와 목록',
      detail: [
        '모든 저장소는 http://localhost:8081/repository/<이름>/ 아래에 열린다. 형식(go, raw, docker 등)과 종류(hosted, proxy, group)를 골라 만든다.',
        'Classic UI에서는 위쪽 톱니(Settings) → Repository → Repositories → Create repository에서 go (proxy) 같은 레시피를 고른다. 같은 일을 REST API(/service/rest/v1/repositories/{형식}/{종류})로도 할 수 있다. 이 장은 둘 다 보여 주되 명령은 REST로 적는다.',
      ],
      lab: {
        commands: [
          { cmd: 'mkdir -p ~/cicd-lab/06-nexus-repositories && cd ~/cicd-lab/06-nexus-repositories', note: '이 장의 JSON 파일을 이 폴더에 만든다' },
          {
            cmd: `curl -s -u admin:$NEXUS_PW ${API} | python3 -c 'import sys,json; [print(r["name"], r["format"], r["type"]) for r in json.load(sys.stdin)]'`,
            note: '지금 있는 저장소의 이름, 형식, 종류를 본다. 설치 때 만들어진 Maven과 NuGet 기본 저장소가 보인다',
            output: 'maven-releases maven2 hosted\nmaven-snapshots maven2 hosted\nmaven-central maven2 proxy\nmaven-public maven2 group\nnuget-hosted nuget hosted\nnuget.org-proxy nuget proxy\nnuget-group nuget group',
          },
        ],
        check: 'maven-, nuget- 기본 저장소만 보이고 go 형식 저장소는 아직 없으면 된다. 401이 나거나 아무것도 안 나오면 NEXUS_PW를 다시 확인한다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'mac', to: 'nexus', kind: 'request', label: 'GET repositories', description: 'REST API로 저장소 목록을 묻는다' },
        { id: 'e2', time: '0.1s', from: 'nexus', to: 'mac', kind: 'response', label: '목록', description: '이름, 형식, 종류, URL이 담긴 JSON 배열이 돌아온다' },
      ],
    },
    {
      id: 'proxy',
      title: 'go-proxy 만들기',
      detail: [
        'go (proxy) 저장소의 원격 주소를 https://proxy.golang.org로 둔다. contentMaxAge와 metadataMaxAge는 받아 둔 내용을 몇 분 동안 원격에 다시 묻지 않고 쓸지 정한다. negativeCache는 원격에 없던 것을 기억해 같은 404를 반복해서 묻지 않게 한다.',
        'UI로 만들 때는 Create repository → go (proxy) → Name에 go-proxy, Remote storage에 https://proxy.golang.org, Blob store는 default를 고르고 Create repository를 누른다.',
      ],
      lab: {
        files: [{ path: 'go-proxy.json', lang: 'json', content: GO_PROXY_JSON }],
        commands: [{ cmd: post('go/proxy', 'go-proxy.json'), note: '201이면 만들어진 것이다', output: '201' }],
        check: 'http://localhost:8081 의 Browse 화면에 go-proxy가 보이면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'mac', to: 'nexus', kind: 'request', label: 'POST go/proxy', description: '원격 주소가 proxy.golang.org인 go-proxy를 만든다' },
        { id: 'e2', time: '0.2s', from: 'nexus', to: 'proxy', kind: 'control', label: '201 Created', description: '저장소가 생기고 /repository/go-proxy/ 주소가 열린다', apply: { nodes: { proxy: { status: 'idle' } }, edges: { 'proxy-upstream': { hidden: false }, 'proxy-blob': { hidden: false } } } },
      ],
    },
    {
      id: 'download',
      title: 'Nexus를 거쳐 의존성 받기',
      detail: [
        'GOPROXY를 go-proxy 주소로 바꿔 hello-api의 의존성을 받는다. 이미 받아 둔 모듈 캐시를 쓰지 않도록 GOMODCACHE를 빈 임시 폴더로 준다. -x는 go가 보내는 HTTP 요청을 보여 준다.',
        '첫 요청에서 Nexus는 캐시에 없는 .info, .mod, .zip을 proxy.golang.org에서 받아 블롭 저장소에 넣고 돌려준다. 같은 명령을 다시 실행하면 원격에 가지 않고 캐시에서 돌려준다.',
        'go.sum이 있으므로 받은 내용은 go.sum의 해시로 검증된다. go.sum에 없는 새 모듈은 go가 sum.golang.org에 직접 해시를 묻는다.',
        'Nexus의 Go proxy는 체크섬 데이터베이스는 캐시하지 않는다. 그래서 사내 비공개 모듈은 GONOSUMDB(또는 GOPRIVATE)로 체크섬 조회에서 뺀다.',
        '명령은 괄호로 감싼 서브셸에서 hello-api 폴더로 들어간다. 끝나면 현재 폴더는 ~/cicd-lab/06-nexus-repositories 그대로다.',
      ],
      lab: {
        commands: [
          {
            cmd: download('go-proxy'),
            note: '요청 주소와 걸린 시간은 실행마다 다르다',
            output:
              '# get http://localhost:8081/repository/go-proxy/github.com/google/uuid/@v/v1.6.0.info: 200 OK (1.204s)\n# get http://localhost:8081/repository/go-proxy/github.com/google/uuid/@v/v1.6.0.mod: 200 OK (0.083s)\n# get http://localhost:8081/repository/go-proxy/github.com/google/uuid/@v/v1.6.0.zip: 200 OK (0.412s)',
          },
          { cmd: 'curl -s -u admin:$NEXUS_PW "http://localhost:8081/service/rest/v1/search?repository=go-proxy" | python3 -m json.tool | grep -E \'"(name|version)"\'', note: '캐시된 컴포넌트를 검색 API로 본다', output: '            "name": "github.com/google/uuid",\n            "version": "v1.6.0",' },
        ],
        check: '세 요청이 모두 200 OK이고, Browse → go-proxy에 github.com/google/uuid가 보이면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'gocli', to: 'proxy', kind: 'request', label: 'uuid@v1.6.0', description: 'go가 go-proxy에 uuid v1.6.0의 .info, .mod, .zip을 요청한다', apply: { nodes: { gocli: { status: 'running' } }, edges: { 'gocli-proxy': { hidden: false } } } },
        { id: 'e2', time: '0.1s', from: 'proxy', to: 'upstream', kind: 'request', label: '캐시 없음', description: '처음이라 캐시에 없어 proxy.golang.org에서 받는다' },
        { id: 'e3', time: '1.1s', from: 'upstream', to: 'proxy', kind: 'data', label: '.zip · .mod', description: '받은 파일을 블롭 저장소에 넣는다', apply: { nodes: { proxy: { items: [{ id: 'u', label: 'uuid v1.6.0', tone: 'cached' }] }, blob: { items: [{ id: 'b1', label: 'uuid 3개 파일', tone: 'new' }] } } } },
        { id: 'e4', time: '1.2s', from: 'proxy', to: 'gocli', kind: 'response', label: '200 OK', description: 'go에 돌려주고, go는 go.sum의 해시로 검증한다' },
        { id: 'e5', time: '10s', from: 'gocli', to: 'proxy', kind: 'request', label: '다시 받기', description: '두 번째에는 원격에 가지 않고 캐시에서 바로 돌려준다' },
      ],
    },
    {
      id: 'group',
      title: 'go-group으로 묶기',
      detail: [
        'group 저장소는 멤버를 순서대로 찾아 처음 찾은 것을 돌려준다. 지금은 멤버가 go-proxy 하나지만, 나중에 사내 모듈을 올린 go-hosted를 앞에 넣으면 클라이언트 설정을 바꾸지 않고도 둘 다 받을 수 있다.',
        'UI로는 Create repository → go (group) → Name go-group, Member repositories에 go-proxy를 넣는다. 클라이언트의 GOPROXY는 그룹 주소 하나만 가리키면 된다.',
      ],
      lab: {
        files: [{ path: 'go-group.json', lang: 'json', content: GO_GROUP_JSON }],
        commands: [
          { cmd: post('go/group', 'go-group.json'), output: '201' },
          { cmd: download('go-group'), note: 'go-proxy가 이미 캐시하고 있어 원격에 가지 않는다', output: '# get http://localhost:8081/repository/go-group/github.com/google/uuid/@v/v1.6.0.info: 200 OK (0.061s)\n# get http://localhost:8081/repository/go-group/github.com/google/uuid/@v/v1.6.0.mod: 200 OK (0.018s)\n# get http://localhost:8081/repository/go-group/github.com/google/uuid/@v/v1.6.0.zip: 200 OK (0.034s)' },
        ],
        check: 'go-group 주소로도 세 요청이 200 OK면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'mac', to: 'nexus', kind: 'request', label: 'POST go/group', description: '멤버가 go-proxy인 go-group을 만든다', apply: { nodes: { group: { status: 'idle' } }, edges: { 'group-proxy': { hidden: false } } } },
        { id: 'e2', time: '5s', from: 'gocli', to: 'group', kind: 'request', label: 'uuid@v1.6.0', description: 'go가 그룹 주소로 같은 모듈을 요청한다', apply: { edges: { 'gocli-proxy': { hidden: true }, 'gocli-group': { hidden: false } } } },
        { id: 'e3', time: '5s', from: 'group', to: 'proxy', kind: 'request', label: '멤버 조회', description: '그룹이 멤버 go-proxy에서 찾는다. 캐시에 있어 원격에 가지 않는다' },
        { id: 'e4', time: '5.1s', from: 'group', to: 'gocli', kind: 'response', label: '200 OK', description: '그룹 주소로 같은 내용을 받는다' },
      ],
    },
    {
      id: 'raw',
      title: 'raw-hosted에 파일 올리기',
      detail: [
        'hosted 저장소는 내가 올린 것만 담는다. raw 형식은 아무 파일이나 경로 그대로 저장하므로 hosted 개념을 보기 좋다. HTTP PUT으로 올리고 GET으로 받는다.',
        'writePolicy는 같은 경로에 다시 올리는 것을 허용할지 정한다. allow_once는 한 번만 허용해, 릴리스 결과물이 몰래 바뀌는 것을 막는다. 같은 경로로 다시 올리면 거절된다.',
      ],
      lab: {
        files: [{ path: 'raw-hosted.json', lang: 'json', content: RAW_HOSTED_JSON }],
        commands: [
          { cmd: 'cd ~/cicd-lab/06-nexus-repositories', note: 'raw-hosted.json과 notes.txt가 이 장의 실습 폴더에 있도록 먼저 이동한다' },
          { cmd: post('raw/hosted', 'raw-hosted.json'), output: '201' },
          { cmd: 'echo "hello-api 0.1.0 release notes" > notes.txt\ncurl -s -o /dev/null -w "%{http_code}\\n" -u admin:$NEXUS_PW --upload-file notes.txt http://localhost:8081/repository/raw-hosted/hello-api/0.1.0/notes.txt', note: 'PUT으로 올린다. 201 Created가 돌아온다', output: '201' },
          { cmd: 'curl -s http://localhost:8081/repository/raw-hosted/hello-api/0.1.0/notes.txt', note: '익명 접근을 켰으므로 인증 없이 받는다', output: 'hello-api 0.1.0 release notes' },
          { cmd: 'curl -s -o /dev/null -w "%{http_code}\\n" -u admin:$NEXUS_PW --upload-file notes.txt http://localhost:8081/repository/raw-hosted/hello-api/0.1.0/notes.txt', note: '같은 경로로 다시 올려 본다. allow_once라 409로 거절된다. 상태 줄의 이유는 "cannot be updated as asset already exists and redeploy is not allowed"다', output: '409' },
        ],
        check: '첫 업로드는 201, 내려받기는 파일 내용이 그대로, 두 번째 업로드는 409로 거절되면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'mac', to: 'nexus', kind: 'request', label: 'POST raw/hosted', description: 'raw-hosted 저장소를 만든다', apply: { nodes: { raw: { status: 'idle' } }, edges: { 'raw-blob': { hidden: false } } } },
        { id: 'e2', time: '2s', from: 'mac', to: 'raw', kind: 'data', label: 'PUT notes.txt', description: '파일을 경로 그대로 올린다', apply: { nodes: { raw: { items: [{ id: 'n', label: 'hello-api/0.1.0/notes.txt', tone: 'new' }] }, blob: { items: [{ id: 'b1', label: 'uuid 3개 파일' }, { id: 'b2', label: 'notes.txt', tone: 'new' }] } } } },
        { id: 'e3', time: '3s', from: 'raw', to: 'mac', kind: 'response', label: 'GET 200', description: '같은 경로로 받으면 올린 내용이 그대로 돌아온다' },
        { id: 'e4', time: '4s', from: 'mac', to: 'raw', kind: 'error', label: '다시 PUT', description: 'allow_once라 같은 경로에 다시 올리는 것은 거절된다' },
      ],
    },
  ],
  summary: {
    points: [
      'proxy는 외부 저장소를 대신 받아 캐시하고, hosted는 내 결과물을 담고, group은 여럿을 한 주소로 묶는다.',
      '저장소는 UI(Settings → Repository → Repositories)나 REST API(/service/rest/v1/repositories/{형식}/{종류})로 만든다.',
      'GOPROXY를 Nexus 주소로 바꾸면 Go 모듈이 Nexus를 거쳐 오고, 두 번째부터는 캐시에서 나온다.',
      'Nexus의 Go proxy는 체크섬 데이터베이스를 캐시하지 않는다. 검증은 go.sum과 sum.golang.org가 맡는다.',
      'writePolicy allow_once는 같은 경로에 다시 올리는 것을 막아 릴리스 결과물을 고정한다.',
    ],
    commands: [
      'curl -u admin:$NEXUS_PW http://localhost:8081/service/rest/v1/repositories',
      'GOPROXY=http://localhost:8081/repository/go-proxy/ go mod download',
      'curl -u admin:$NEXUS_PW --upload-file <file> http://localhost:8081/repository/raw-hosted/<path>',
    ],
  },
}

export default lesson
