import type { Lesson } from '../types'

const DU = 'docker exec nexus du -sh /nexus-data/blobs/default'
const SEARCH = `curl -s -u admin:$NEXUS_PW "http://localhost:8081/service/rest/v1/search?repository=docker-hosted" \\
  | python3 -c 'import sys,json; [print(c["name"], c["version"]) for c in json.load(sys.stdin)["items"]]'`
const runTask = (type: string) =>
  `ID=$(curl -s -u admin:$NEXUS_PW "http://localhost:8081/service/rest/v1/tasks?type=${type}" | python3 -c 'import sys,json; print(json.load(sys.stdin)["items"][0]["id"])')
curl -s -o /dev/null -w "%{http_code}\\n" -u admin:$NEXUS_PW -X POST http://localhost:8081/service/rest/v1/tasks/$ID/run`

const lesson: Lesson = {
  id: 'cicd-lab-08-nexus-cleanup',
  category: 'cicd-lab',
  order: 8,
  section: 'Part2. Nexus',
  title: '정리 정책',
  subtitle: '정리 정책으로 오래된 이미지 태그를 지우고, 고아가 된 매니페스트와 레이어를 정리한 뒤, 블롭 저장소를 압축해 실제 디스크를 돌려받는다',
  related: ['cicd-nexus-release-docker', 'cicd-nexus-repositories', 'docker-registry'],
  lab: {
    prerequisites: [
      '07장까지 마친 Nexus 3.99.2 (docker-hosted에 hello-api 0.1.0, 0.1.1, 0.2.0)',
      '환경 변수 NEXUS_PW에 admin 비밀번호',
      'python3 (06장과 같다. Homebrew와 함께 깔린 Xcode Command Line Tools에 들어 있다)',
      '실습 폴더 ~/cicd-lab/08-nexus-cleanup',
    ],
    cleanup: [
      'docker logout localhost:8082',
      'docker stop --time=120 nexus && docker rm nexus',
      'docker volume rm nexus-data',
      '# CI/CD 09–13장은 GHCR과 Argo CD를 쓰고 Nexus를 쓰지 않는다. 계속 써 보고 싶다면 위 세 줄은 건너뛴다',
    ],
  },
  intro: {
    problem: 'CI가 커밋마다 이미지를 올리면 몇 주 만에 태그가 수백 개 쌓인다. 아무도 받지 않는 옛 버전이 디스크를 채우고, Community Edition의 컴포넌트 한도(40,000개)에도 가까워진다.',
    why: [
      '정리 정책(Cleanup Policy)은 지울 대상을 조건으로 정한다. 게시 후 경과일(Component Age), 마지막 다운로드 후 경과일(Component Usage), 릴리스 유형(Release Type), 자산 이름 정규식(Asset Name Matcher) 같은 조건을 모두 만족하는 컴포넌트가 대상이다. 정책을 저장소에 붙이고 작업(Task)이 실행되면 지운다.',
      '지우기는 두 단계다. 정리 작업은 컴포넌트를 소프트 삭제(삭제 표시)만 한다. 실제 파일은 블롭 저장소 압축(Admin - Compact blob store)이 지워 디스크를 돌려준다. Docker는 태그만 정리 대상이다. 그래서 태그를 잃은 매니페스트와 레이어는 Docker - Delete unused manifests and images 작업이 따로 지운다.',
      '이 장은 Nexus Community Edition 3.99.2의 Classic UI로 실습한다. 정리 정책 REST API와 버전 개수 보존(Retain) 같은 일부 기능은 문서상 유료 에디션이나 PostgreSQL이 필요해 쓰지 않는다.',
    ],
    goals: ['지우기 전 블롭 저장소 크기를 잰다', '0.1.x 태그를 고르는 정리 정책을 만든다', '정책을 docker-hosted에 붙이고 정리 작업을 실행한다', '고아 매니페스트를 지우고 블롭 저장소를 압축한다', '디스크가 줄어든 것을 확인한다'],
  },
  nodes: [
    { id: 'nexus', label: 'Nexus 3.99.2', kind: 'host', x: 620, y: 380, w: 720, h: 420, sublabel: 'localhost:8081', status: 'idle' },
    { id: 'mac', label: '내 맥', kind: 'client', x: 110, y: 90, sublabel: '브라우저 · curl' },
    { id: 'policy', label: '정리 정책', kind: 'config', x: 400, y: 295, w: 230, sublabel: 'docker-0-1-tags', status: 'hidden', items: [] },
    { id: 'hosted', label: 'docker-hosted', kind: 'repository', x: 700, y: 295, w: 240, sublabel: 'hello-api 태그', items: [] },
    { id: 'tasks', label: '작업 스케줄러', kind: 'controller', x: 400, y: 480, w: 230, sublabel: 'Settings → Tasks', items: [] },
    { id: 'blob', label: 'default 블롭', kind: 'storage', x: 760, y: 480, w: 240, sublabel: '/nexus-data/blobs', items: [] },
  ],
  edges: [
    { id: 'mac-nexus', from: 'mac', to: 'nexus', label: 'UI · REST', dashed: true },
    { id: 'policy-hosted', from: 'policy', to: 'hosted', label: '연결', hidden: true },
    { id: 'tasks-hosted', from: 'tasks', to: 'hosted', dashed: true },
    { id: 'tasks-blob', from: 'tasks', to: 'blob', dashed: true },
    { id: 'hosted-blob', from: 'hosted', to: 'blob' },
  ],
  steps: [
    {
      id: 'measure',
      title: '지우기 전에 재기',
      detail: [
        'docker-hosted에는 태그 셋이 있다. 0.1.0과 0.1.1은 같은 매니페스트를 가리키고, 0.2.0은 바이너리 레이어가 다른 별개의 매니페스트다. 이 장에서는 0.1.x 태그를 지워, 0.1.x만 쓰던 매니페스트와 레이어까지 디스크에서 사라지는 것을 본다.',
        '파일 블롭 저장소는 /nexus-data/blobs/<이름> 아래에 있다. du로 지금 크기를 적어 둔다.',
      ],
      lab: {
        commands: [
          { cmd: 'mkdir -p ~/cicd-lab/08-nexus-cleanup && cd ~/cicd-lab/08-nexus-cleanup', note: '이 장의 실습 폴더로 이동한다' },
          { cmd: SEARCH, output: 'hello-api 0.1.0\nhello-api 0.1.1\nhello-api 0.2.0' },
          { cmd: DU, note: '크기는 환경마다 다르다. 이 값을 적어 둔다', output: '13.6M\t/nexus-data/blobs/default' },
        ],
        check: '태그 셋이 보이고 블롭 저장소 크기를 적어 두었으면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'mac', to: 'hosted', kind: 'request', label: 'search', description: '검색 API로 태그 셋을 확인한다', apply: { nodes: { hosted: { items: [{ id: 'a', label: '0.1.0' }, { id: 'b', label: '0.1.1' }, { id: 'c', label: '0.2.0' }] } } } },
        { id: 'e2', time: '1s', from: 'mac', to: 'blob', kind: 'command', label: 'du -sh', description: '블롭 저장소의 디스크 크기를 잰다', apply: { nodes: { blob: { items: [{ id: 'size', label: '13.6M' }] } } } },
      ],
    },
    {
      id: 'policy',
      title: '정리 정책 만들기',
      detail: [
        'Settings → Repository → Cleanup Policies → Create Cleanup Policy로 간다. Name은 docker-0-1-tags, Format은 docker를 고른다. 조건은 Asset Name Matcher 하나만 켜고 정규식 .*/manifests/0\\.1\\..*를 넣는다. 내장 데이터베이스(H2)와 PostgreSQL에서는 Java 정규식이고 경로의 어느 부분과 맞아도 된다.',
        '운영에서는 보통 이름 대신 시간 조건을 쓴다. 예를 들어 Component Usage 30일이면 30일 동안 아무도 받지 않은 태그가 대상이다. 여러 조건을 켜면 모두 만족해야 지운다. 실습에서는 며칠을 기다릴 수 없어 이름 조건을 쓴다.',
      ],
      note: '정책은 지울 대상을 고를 뿐이다. 저장소에 붙이고 정리 작업이 돌아야 실제로 지워진다.',
      lab: {
        commands: [{ cmd: 'open http://localhost:8081', note: 'Sign in 뒤 위 순서대로 정책을 만들고 Save를 누른다' }],
        check: 'Cleanup Policies 목록에 docker-0-1-tags가 보이면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'mac', to: 'policy', kind: 'request', label: 'Create policy', description: 'Format docker, Asset Name Matcher .*/manifests/0\\.1\\..* 정책을 만든다', apply: { nodes: { policy: { status: 'idle', items: [{ id: 'r', label: 'manifests/0\\.1\\..*' }] } } } },
      ],
    },
    {
      id: 'attach',
      title: '저장소에 붙이고 정리 작업 실행',
      detail: [
        'Settings → Repository → Repositories에서 docker-hosted를 열고, Cleanup 칸의 Available 목록에서 docker-0-1-tags를 Applied로 옮겨 Save한다. 정책 여러 개를 한 저장소에 붙일 수도 있다.',
        '정리 작업은 Nexus가 스스로 만들어 두는 시스템 작업으로, Tasks 목록에는 Cleanup service라는 이름으로 보인다(타입 repository.cleanup, 기본 매일 01:00, 서버 시간대 기준이며 이 컨테이너는 UTC). 정해진 주기를 기다리지 않고 REST API로 지금 실행한다. 작업은 정책에 맞는 태그를 소프트 삭제한다. 화면과 검색에서는 사라지지만, 파일은 아직 디스크에 남아 있다.',
      ],
      lab: {
        commands: [
          { cmd: 'curl -s -u admin:$NEXUS_PW http://localhost:8081/service/rest/v1/repositories/docker/hosted/docker-hosted | python3 -m json.tool | grep -A3 \'"cleanup"\'', note: '저장소 설정에 정책이 붙었는지 본다', output: '    "cleanup": {\n        "policyNames": [\n            "docker-0-1-tags"\n        ]' },
          { cmd: runTask('repository.cleanup'), note: '정리 작업의 ID를 찾아 실행한다. 204면 실행이 시작된 것이다', output: '204' },
          { cmd: SEARCH, note: '몇 초 뒤에 본다', output: 'hello-api 0.2.0' },
          { cmd: DU, note: '소프트 삭제라 크기는 그대로다', output: '13.6M\t/nexus-data/blobs/default' },
        ],
        check: '검색 결과에 0.2.0만 남고, 블롭 저장소 크기는 아직 그대로면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'policy', to: 'hosted', kind: 'control', label: 'Applied', description: '정책을 docker-hosted에 붙인다', apply: { edges: { 'policy-hosted': { hidden: false } } } },
        { id: 'e2', time: '10s', from: 'mac', to: 'tasks', kind: 'command', label: 'run cleanup', description: '정리 작업을 지금 실행한다', apply: { nodes: { tasks: { status: 'active', items: [{ id: 't1', label: 'Cleanup service', tone: 'new' }] } } } },
        { id: 'e3', time: '12s', from: 'tasks', to: 'hosted', kind: 'control', label: '소프트 삭제', description: '정규식에 맞는 0.1.0, 0.1.1 태그에 삭제 표시를 한다', apply: { nodes: { hosted: { items: [{ id: 'a', label: '0.1.0 삭제 표시', tone: 'expired' }, { id: 'b', label: '0.1.1 삭제 표시', tone: 'expired' }, { id: 'c', label: '0.2.0' }] } } } },
        { id: 'e4', time: '13s', from: 'mac', to: 'blob', kind: 'command', label: 'du -sh', description: '파일은 아직 남아 있어 크기가 그대로다' },
      ],
    },
    {
      id: 'gc',
      title: '고아 매니페스트 지우고 압축하기',
      detail: [
        '태그 0.1.0과 0.1.1이 사라지면, 그 둘이 가리키던 매니페스트와 거기에만 쓰인 레이어는 어떤 태그에서도 참조되지 않는 고아가 된다. Docker - Delete unused manifests and images 작업이 이들을 소프트 삭제한다. 다이제스트로만 push한 이미지도 태그가 없어서 이 작업에 지워지니 주의한다.',
        '마지막으로 Admin - Compact blob store 작업이 소프트 삭제된 블롭을 디스크에서 실제로 지운다. 두 작업은 기본으로 없으므로 Settings → System → Tasks → Create task에서 만든다. Docker 작업은 Repository에 docker-hosted, 압축 작업은 Blob store에 default를 고르고, Task frequency는 Manual로 둔다. 압축 작업의 Blobs Older Than(3.80부터)은 기본값 0일 그대로 둔다.',
        'Docker 작업의 Deploy offset in hours는 기본 24다. 작업이 시작되기 전 24시간 안에 올린 매니페스트와 이미지는 지우지 않는다는 뜻이다. 07장에서 방금 올린 이미지가 대상이므로 이 값을 0으로 바꿔 만든다. 그대로 두면 작업은 Ok로 끝나도 아무것도 지우지 않아 크기가 줄지 않는다.',
      ],
      lab: {
        commands: [
          { cmd: 'open http://localhost:8081', note: 'Tasks에서 두 작업을 위 설정으로 만든다. Docker 작업의 Deploy offset in hours는 0으로 바꾼다' },
          { cmd: runTask('repository.docker.gc'), note: 'Docker - Delete unused manifests and images를 실행한다', output: '204' },
          { cmd: runTask('blobstore.compact'), note: '앞 작업이 끝난 뒤 Admin - Compact blob store를 실행한다', output: '204' },
          { cmd: DU, note: '압축이 끝나면 0.1.x에만 쓰인 매니페스트와 레이어만큼 줄어든다. 줄어드는 크기는 환경마다 다르다', output: '7.7M\t/nexus-data/blobs/default' },
        ],
        check: '압축 뒤 블롭 저장소 크기가 처음보다 줄었으면 된다. Tasks 화면의 Last result가 Ok인지도 본다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'mac', to: 'tasks', kind: 'command', label: 'run docker.gc', description: '태그를 잃은 매니페스트와 레이어를 찾는 작업을 실행한다', apply: { nodes: { tasks: { items: [{ id: 't1', label: 'Cleanup service' }, { id: 't2', label: 'Docker 고아 정리', tone: 'new' }] } } } },
        { id: 'e2', time: '2s', from: 'tasks', to: 'blob', kind: 'control', label: '고아 표시', description: '0.1.x 매니페스트와 거기에만 쓰인 레이어를 소프트 삭제한다', apply: { nodes: { hosted: { items: [{ id: 'c', label: '0.2.0' }] }, blob: { items: [{ id: 'size', label: '13.6M · 삭제 표시 있음', tone: 'warn' }] } } } },
        { id: 'e3', time: '10s', from: 'mac', to: 'tasks', kind: 'command', label: 'run compact', description: '블롭 저장소 압축 작업을 실행한다', apply: { nodes: { tasks: { items: [{ id: 't1', label: 'Cleanup service' }, { id: 't2', label: 'Docker 고아 정리' }, { id: 't3', label: 'Compact blob store', tone: 'new' }] } } } },
        { id: 'e4', time: '15s', from: 'tasks', to: 'blob', kind: 'data', label: '실제 삭제', description: '삭제 표시된 블롭 파일을 디스크에서 지운다', apply: { nodes: { tasks: { status: 'idle' }, blob: { items: [{ id: 'size', label: '7.7M', tone: 'committed' }] } } } },
      ],
    },
    {
      id: 'wrapup',
      title: '정리하고 Part2 마치기',
      detail: [
        '실제 운영에서는 정리 작업을 밤에 돌고, 그 뒤에 Docker 고아 정리, 마지막에 압축이 오도록 작업 시간을 이어서 잡는다. 압축은 디스크를 많이 읽으므로 한가한 시간에 둔다.',
        'CI/CD 09–13장은 GHCR 이미지와 Argo CD로 배포하므로 Nexus를 쓰지 않는다. 자원을 돌려받으려면 컨테이너와 볼륨을 지운다. 볼륨을 지우면 저장소, 설정, 블롭이 모두 사라진다.',
      ],
      lab: {
        commands: [
          { cmd: 'docker logout localhost:8082', output: 'Removing login credentials for localhost:8082' },
          { cmd: 'docker stop --time=120 nexus && docker rm nexus', output: 'nexus\nnexus' },
          { cmd: 'docker volume rm nexus-data', note: '더 실습하고 싶다면 이 줄은 건너뛴다', output: 'nexus-data' },
        ],
        check: 'docker ps -a와 docker volume ls에 nexus가 없으면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'mac', to: 'nexus', kind: 'command', label: 'stop --time=120', description: '데이터베이스가 닫힐 시간을 주고 멈춘 뒤 컨테이너를 지운다', apply: { nodes: { nexus: { status: 'removed' }, hosted: { status: 'removed' }, policy: { status: 'removed' }, tasks: { status: 'removed' } } } },
        { id: 'e2', time: '5s', from: 'mac', to: 'blob', kind: 'command', label: 'volume rm', description: '볼륨을 지우면 블롭과 설정이 모두 사라진다', apply: { nodes: { blob: { status: 'removed' } } } },
      ],
    },
  ],
  summary: {
    points: [
      '정리 정책은 조건(경과일, 다운로드 후 경과일, 릴리스 유형, 자산 이름 정규식)을 모두 만족하는 컴포넌트를 고른다.',
      '정책은 저장소에 붙여야 하고, Cleanup service 작업(repository.cleanup)이 돌아야 지워진다.',
      '정리 작업은 소프트 삭제만 한다. 디스크는 Admin - Compact blob store가 돌려준다.',
      'Docker는 태그만 정리 대상이다. 태그를 잃은 매니페스트와 레이어는 Docker - Delete unused manifests and images가 지운다.',
    ],
    commands: [
      'curl -u admin:$NEXUS_PW "http://localhost:8081/service/rest/v1/tasks?type=repository.cleanup"',
      'curl -u admin:$NEXUS_PW -X POST http://localhost:8081/service/rest/v1/tasks/<id>/run',
      DU,
    ],
  },
}

export default lesson
