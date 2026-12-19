import type { Lesson, NodeItem } from '../types'

const chip = (id: string, label: string, tone: NodeItem['tone'] = 'default'): NodeItem => ({ id, label, tone })

const PROD_APP = `apiVersion: argoproj.io/v1alpha1
kind: Application
metadata:
  name: hello-prod
  namespace: argocd
spec:
  project: default
  source:
    repoURL: https://github.com/<your-github-id>/hello-manifests.git
    targetRevision: main
    path: overlays/prod
  destination:
    server: https://kubernetes.default.svc
    namespace: hello-prod
  # 자동 동기화 없음: prod는 사람이 Sync해서 승인한다
  syncPolicy:
    syncOptions:
    - CreateNamespace=true
`

const CURL = (ns: string) => `kubectl -n ${ns} port-forward service/hello-api 8090:80 >/dev/null & sleep 2\ncurl -s "localhost:8090/hello?name=lab"; echo\nkill %1`

const lesson: Lesson = {
  id: 'cicd-lab-13-end-to-end',
  category: 'cicd-lab',
  order: 13,
  section: 'Part3. CD와 GitOps',
  title: '전체 파이프라인 끝까지',
  subtitle: '커밋 하나를 push해 테스트, 이미지 push, 매니페스트 커밋, Argo CD 동기화, dev 롤링 업데이트까지 따라간 뒤, 같은 태그를 prod로 승격한다',
  related: ['cicd-end-to-end', 'flows-deploy', 'cicd-deploy-strategies', 'cicd-argocd-sync'],
  lab: {
    prerequisites: [
      '12장까지 완료: hello-api CI(test → image → update-manifests), hello-manifests, Application hello-dev(automated)가 Synced · Healthy',
      'hello-api와 hello-manifests 저장소를 ~/cicd-lab 아래에 clone한 상태',
    ],
    cleanup: [
      '# CI/CD 실습을 모두 마쳤다면:',
      'kubectl -n argocd delete application hello-dev hello-prod',
      'kubectl delete namespace hello-dev hello-prod',
      '# GitHub에서 MANIFESTS_TOKEN 시크릿과 fine-grained 토큰을 지운다. 저장소는 남겨 두어도 된다',
    ],
  },
  nodes: [
    { id: 'dev', label: '개발자', kind: 'client', x: 90, y: 90, w: 130, sublabel: 'git push' },
    { id: 'app', label: 'hello-api', kind: 'git', x: 290, y: 90, w: 170, sublabel: '앱 저장소', items: [] },
    { id: 'ci', label: 'GitHub Actions', kind: 'pipeline', x: 560, y: 100, w: 210, h: 130, sublabel: '대기', items: [] },
    { id: 'ghcr', label: 'GHCR', kind: 'registry', x: 850, y: 100, w: 170, sublabel: 'hello-api', items: [] },
    { id: 'man', label: 'hello-manifests', kind: 'git', x: 290, y: 330, w: 210, h: 130, sublabel: 'dev · prod', items: [] },
    { id: 'argo', label: 'Argo CD', kind: 'controller', x: 560, y: 330, w: 190, sublabel: 'hello-dev · prod' },
    { id: 'devns', label: 'hello-dev', kind: 'pod', x: 850, y: 330, w: 180, sublabel: '× 1' },
    { id: 'prodns', label: 'hello-prod', kind: 'pod', x: 850, y: 510, w: 180, sublabel: '× 2', status: 'hidden' },
  ],
  edges: [
    { id: 'dev-app', from: 'dev', to: 'app' },
    { id: 'app-ci', from: 'app', to: 'ci', dashed: true },
    { id: 'ci-ghcr', from: 'ci', to: 'ghcr' },
    { id: 'ci-man', from: 'ci', to: 'man', label: 'dev 태그' },
    { id: 'argo-man', from: 'argo', to: 'man', label: 'pull', dashed: true },
    { id: 'argo-dev', from: 'argo', to: 'devns' },
    { id: 'argo-prod', from: 'argo', to: 'prodns', label: '수동 Sync', dashed: true, hidden: true },
    { id: 'dev-man', from: 'dev', to: 'man', label: 'prod 승격', dashed: true, hidden: true },
  ],
  intro: {
    problem:
      '단계마다 따로 연습해도, 실제로 커밋 하나가 운영에 닿기까지 어디서 얼마나 걸리고 무엇이 이어 주는지 한 번에 보지 않으면 문제가 생겼을 때 어디를 볼지 모른다.',
    why: [
      '이 장은 앞 장들을 이어 붙인다. 개발자가 push하면 CI가 테스트하고 sha-<7자리> 이미지를 GHCR에 올린 뒤 dev 매니페스트 태그를 커밋하고, Argo CD가 그 커밋으로 dev를 롤링 업데이트한다. 응답의 version, 이미지 태그, 매니페스트 커밋, Argo CD 이력이 모두 같은 7자리로 이어진다.',
      'prod는 자동 동기화 없이 둔다. dev에서 확인한 태그를 prod overlay에 커밋(승격)하고, 사람이 Sync해서 승인한다. 이미지는 다시 빌드하지 않는다. dev에서 시험한 바로 그 이미지가 prod로 간다.',
    ],
    goals: ['커밋 하나로 시작하는 전체 흐름', 'CI 세 잡과 걸린 시간', 'dev 자동 배포와 version 확인', '같은 태그를 prod로 승격', '수동 Sync로 prod 승인'],
  },
  steps: [
    {
      id: 'push',
      title: '커밋 하나 push',
      detail: [
        '코드 동작을 바꾸지 않는 작은 변경으로도 흐름 전체를 볼 수 있다. hello-api는 커밋 7자리를 version으로 응답하므로, 어떤 커밋이든 배포되면 응답이 달라진다. 여기서는 CHANGELOG.md에 한 줄을 더해 커밋한다.',
        'push한 커밋의 7자리를 적어 둔다. 이 값이 끝까지 따라다닌다.',
      ],
      lab: {
        commands: [
          { cmd: 'cd ~/cicd-lab/hello-api\necho "- $(date +%F) 전체 파이프라인 실습" >> CHANGELOG.md\ngit add CHANGELOG.md && git commit -m "docs: 13장 파이프라인 실습" && git push', output: '[main e5a0c3f] docs: 13장 파이프라인 실습\n 1 file changed, 1 insertion(+)\n create mode 100644 CHANGELOG.md\n...\n   7d2e9b4..e5a0c3f  main -> main' },
          { cmd: 'git rev-parse --short=7 HEAD', note: '이 7자리를 기억한다', output: 'e5a0c3f' },
        ],
        check: 'push가 되고 커밋 7자리를 확인했으면 된다. 값은 내 저장소마다 다르다.',
      },
      events: [
        { id: 'e1', time: '0s', from: 'dev', to: 'app', kind: 'command', label: 'git push', description: '커밋 e5a0c3f를 main에 push한다', apply: { nodes: { app: { items: [chip('c', 'e5a0c3f', 'new')] } } } },
        { id: 'e2', time: '1s', from: 'app', to: 'ci', kind: 'control', label: 'push 이벤트', description: '워크플로가 시작된다', apply: { nodes: { ci: { status: 'active', sublabel: 'e5a0c3f' } } } },
      ],
    },
    {
      id: 'ci',
      title: 'CI: 테스트 → 이미지 → 매니페스트',
      detail: [
        'Actions 탭에서 세 잡이 차례로 도는 것을 본다. test가 실패하면 뒤의 잡은 돌지 않아 이미지도, 매니페스트 커밋도 생기지 않는다.',
        'image 잡은 sha-e5a0c3f와 latest 태그로 GHCR에 올리고, update-manifests가 hello-manifests의 dev overlay를 sha-e5a0c3f로 바꿔 커밋한다.',
      ],
      lab: {
        commands: [
          { cmd: 'open https://github.com/<your-github-id>/hello-api/actions', note: 'test → image → update-manifests가 모두 초록이 될 때까지 본다' },
          { cmd: 'cd ~/cicd-lab/hello-manifests && git pull -q && git log --oneline -1 && grep newTag overlays/dev/kustomization.yaml', output: 'f2b6d81 hello-api: dev sha-e5a0c3f\n  newTag: sha-e5a0c3f' },
        ],
        check: '세 잡이 모두 성공하고, hello-manifests의 최신 커밋이 dev sha-<내 7자리>면 된다.',
      },
      events: [
        { id: 'e1', time: '30s', from: 'ci', to: 'ci', kind: 'control', label: 'test ✓', description: '테스트가 통과한다', apply: { nodes: { ci: { items: [chip('t', 'test ✓', 'committed')] } } } },
        { id: 'e2', time: '90s', from: 'ci', to: 'ghcr', kind: 'data', label: 'sha-e5a0c3f', description: '이미지를 GHCR에 올린다', apply: { nodes: { ci: { items: [chip('t', 'test ✓', 'committed'), chip('b', 'image ✓', 'committed')] }, ghcr: { items: [chip('i', 'sha-e5a0c3f', 'new')] } } } },
        {
          id: 'e3',
          time: '100s',
          from: 'ci',
          to: 'man',
          kind: 'request',
          label: 'dev 태그 커밋',
          description: 'dev overlay의 newTag를 sha-e5a0c3f로 커밋한다',
          apply: { nodes: { ci: { status: 'idle', items: [chip('t', 'test ✓', 'committed'), chip('b', 'image ✓', 'committed'), chip('u', 'update ✓', 'committed')] }, man: { items: [chip('d', 'dev sha-e5a0c3f', 'new')] } } },
        },
      ],
    },
    {
      id: 'dev',
      title: 'dev 자동 배포와 확인',
      detail: [
        'Argo CD가 새 커밋을 가져와 자동 동기화하고, 쿠버네티스가 롤링 업데이트로 파드를 바꾼다. 웹훅이 없으니 refresh로 바로 새로 고친다.',
        '응답의 version이 push한 커밋 7자리와 같으면 코드가 dev에 닿은 것이다.',
      ],
      lab: {
        commands: [
          { cmd: 'kubectl -n argocd annotate application hello-dev argocd.argoproj.io/refresh=normal --overwrite\nkubectl -n hello-dev rollout status deployment/hello-api', output: 'application.argoproj.io/hello-dev annotated\ndeployment "hello-api" successfully rolled out' },
          { cmd: CURL('hello-dev'), output: '{"message":"hello, lab","version":"e5a0c3f"}' },
        ],
        check: 'dev 응답의 version이 1단계의 7자리와 같으면 된다.',
      },
      events: [
        { id: 'e1', time: '0s', from: 'argo', to: 'man', kind: 'request', label: 'refresh', description: '새 커밋을 가져와 OutOfSync로 판정한다', apply: { nodes: { argo: { status: 'active' } } } },
        { id: 'e2', time: '1s', from: 'argo', to: 'devns', kind: 'request', label: 'auto sync', description: 'sha-e5a0c3f로 롤링 업데이트한다', apply: { nodes: { devns: { status: 'active' } } } },
        { id: 'e3', time: '20s', from: 'devns', to: 'dev', kind: 'response', label: 'version e5a0c3f', description: '응답의 version이 커밋과 같다', apply: { nodes: { argo: { status: 'idle' }, devns: { status: 'idle', sublabel: '× 1 · e5a0c3f' } } } },
      ],
    },
    {
      id: 'promote',
      title: '같은 태그를 prod로 승격',
      detail: [
        'prod overlay의 newTag를 dev에서 확인한 sha-e5a0c3f로 바꿔 커밋한다. 팀에서는 이 변경을 풀 리퀘스트로 올려 리뷰를 받는 것이 보통이다. 이미지는 다시 만들지 않는다.',
        'hello-prod Application은 자동 동기화가 없어 커밋만으로는 배포되지 않고 OutOfSync로 기다린다.',
      ],
      lab: {
        files: [{ path: 'argocd/hello-prod.yaml', lang: 'yaml', content: PROD_APP }],
        commands: [
          { cmd: 'kubectl apply -f ~/cicd-lab/argocd/hello-prod.yaml', note: '위 파일을 ~/cicd-lab/argocd/hello-prod.yaml로 저장한 뒤 (처음 한 번)', output: 'application.argoproj.io/hello-prod created' },
          { cmd: "cd ~/cicd-lab/hello-manifests\nsed -i.bak 's/^  newTag: .*/  newTag: sha-e5a0c3f/' overlays/prod/kustomization.yaml && rm overlays/prod/kustomization.yaml.bak\ngit commit -am \"hello-api: prod sha-e5a0c3f 승격\" && git push", note: 'sha- 뒤는 내 7자리로 바꾼다', output: '[main 9a4d2c7] hello-api: prod sha-e5a0c3f 승격\n 1 file changed, 1 insertion(+), 1 deletion(-)\n...\n   f2b6d81..9a4d2c7  main -> main' },
          { cmd: 'kubectl -n argocd annotate application hello-prod argocd.argoproj.io/refresh=normal --overwrite && sleep 5\nkubectl -n argocd get application hello-prod', output: 'application.argoproj.io/hello-prod annotated\nNAME         SYNC STATUS   HEALTH STATUS\nhello-prod   OutOfSync     Missing' },
        ],
        check: 'hello-prod가 OutOfSync로 기다리고 있으면 된다. 처음이면 Missing, 이미 배포한 적이 있으면 Healthy로 보인다.',
      },
      enter: { edges: { 'dev-man': { hidden: false } } },
      events: [
        { id: 'e0', time: '0s', from: 'dev', to: 'argo', kind: 'command', label: 'hello-prod 생성', description: 'kubectl apply로 자동 동기화가 없는 Application hello-prod를 만든다(처음 한 번)', apply: { nodes: { argo: { sublabel: 'dev auto · prod 수동' } } } },
        { id: 'e1', time: '2s', from: 'dev', to: 'man', kind: 'command', label: 'prod 승격', description: 'prod overlay에 같은 태그를 커밋한다', apply: { nodes: { man: { items: [chip('d', 'dev sha-e5a0c3f'), chip('p', 'prod sha-e5a0c3f', 'new')] } } } },
        { id: 'e2', time: '5s', from: 'argo', to: 'man', kind: 'request', label: 'refresh', description: 'hello-prod가 바뀐 것을 알지만 자동 동기화가 없어 기다린다', apply: { nodes: { argo: { sublabel: 'prod OutOfSync' } } } },
      ],
    },
    {
      id: 'approve',
      title: '수동 Sync로 prod 승인',
      detail: [
        '사람이 Sync를 눌러야 prod가 바뀐다. 이 한 번의 동작이 운영 배포 승인이다. 여기서는 10장처럼 kubectl patch로 Sync를 요청한다.',
        'prod는 replicas 2로 뜨고, 응답의 version은 dev와 같은 e5a0c3f다. 커밋 하나가 테스트, 이미지, dev 배포를 거쳐 prod까지 같은 7자리로 이어졌다.',
      ],
      lab: {
        commands: [
          { cmd: `kubectl -n argocd patch application hello-prod --type merge -p '{"operation":{"initiatedBy":{"username":"lab"},"sync":{"revision":"main"}}}'`, note: 'UI의 SYNC 버튼이나 argocd app sync hello-prod와 같다', output: 'application.argoproj.io/hello-prod patched' },
          { cmd: 'kubectl -n hello-prod rollout status deployment/hello-api && kubectl -n hello-prod get deploy hello-api', output: 'deployment "hello-api" successfully rolled out\nNAME        READY   UP-TO-DATE   AVAILABLE   AGE\nhello-api   2/2     2            2           30s' },
          { cmd: CURL('hello-prod'), output: '{"message":"hello, lab","version":"e5a0c3f"}' },
          { cmd: 'kubectl -n argocd get applications', output: 'NAME         SYNC STATUS   HEALTH STATUS\nhello-dev    Synced        Healthy\nhello-prod   Synced        Healthy' },
        ],
        check: 'hello-prod가 2/2, version이 dev와 같은 7자리이고, 두 Application이 모두 Synced · Healthy면 된다.',
      },
      enter: { nodes: { prodns: { status: 'idle' } }, edges: { 'argo-prod': { hidden: false } } },
      events: [
        { id: 'e1', time: '0s', from: 'dev', to: 'argo', kind: 'command', label: 'Sync 승인', description: '사람이 hello-prod를 Sync한다' },
        { id: 'e2', time: '1s', from: 'argo', to: 'prodns', kind: 'request', label: 'apply', description: 'sha-e5a0c3f 이미지를 2개로 띄운다', apply: { nodes: { prodns: { status: 'active' } } } },
        { id: 'e3', time: '30s', from: 'prodns', to: 'argo', kind: 'response', label: 'Healthy', description: 'dev에서 시험한 바로 그 이미지가 prod에서 돈다', apply: { nodes: { prodns: { status: 'idle', sublabel: '× 2 · e5a0c3f' }, argo: { sublabel: 'dev · prod Healthy' } } } },
      ],
    },
  ],
  summary: {
    points: [
      '커밋 하나가 CI 테스트 → GHCR 이미지(sha-<7자리>) → 매니페스트 커밋 → Argo CD 동기화 → 롤링 업데이트로 dev에 닿는다.',
      '응답 version, 이미지 태그, 매니페스트 커밋, Argo CD 이력이 같은 7자리로 이어져 무엇이 배포됐는지 추적된다.',
      'prod는 자동 동기화 없이 두고, dev에서 확인한 태그를 커밋해 승격한 뒤 사람이 Sync해서 승인한다.',
      '이미지는 한 번만 빌드하고 dev와 prod가 같은 이미지를 쓴다.',
    ],
    commands: ['git -C ~/cicd-lab/hello-manifests log --oneline -5', 'kubectl -n argocd get applications', 'kubectl -n hello-prod get deploy hello-api'],
  },
}

export default lesson
