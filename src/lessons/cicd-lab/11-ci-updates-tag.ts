import type { Lesson, NodeItem } from '../types'

const chip = (id: string, label: string, tone: NodeItem['tone'] = 'default'): NodeItem => ({ id, label, tone })

const JOB = `  # 04장의 image 잡 뒤에 붙인다. main에 push됐을 때만 돈다
  update-manifests:
    needs: image
    if: github.event_name == 'push' && github.ref == 'refs/heads/main'
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
        with:
          repository: \${{ github.repository_owner }}/hello-manifests
          token: \${{ secrets.MANIFESTS_TOKEN }}
          path: manifests

      - name: dev overlay의 이미지 태그를 이번 커밋으로
        working-directory: manifests/overlays/dev
        run: |
          TAG="sha-\${GITHUB_SHA::7}"
          sed -i "s/^  newTag: .*/  newTag: \${TAG}/" kustomization.yaml
          git config user.name "github-actions[bot]"
          git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
          if git diff --quiet; then echo "태그가 같아 커밋하지 않는다"; exit 0; fi
          git commit -am "hello-api: dev \${TAG}"
          git push
`

const lesson: Lesson = {
  id: 'cicd-lab-11-ci-updates-tag',
  category: 'cicd-lab',
  order: 11,
  section: 'Part3. CD와 GitOps',
  title: 'CI가 이미지 태그를 매니페스트에 반영',
  subtitle: 'hello-api CI가 이미지를 GHCR에 올린 뒤 hello-manifests의 dev overlay 태그를 sha-<7자리>로 바꿔 커밋하고, Argo CD가 그 커밋으로 배포하게 한다',
  related: ['cicd-end-to-end', 'cicd-gitops', 'cicd-ci-pipeline', 'cicd-argocd-sync'],
  lab: {
    prerequisites: [
      'CI/CD 실습 04장 완료: hello-api 저장소의 .github/workflows/ci.yml (test → image, 태그 sha-<7자리>와 latest)',
      '09장의 hello-manifests 저장소와 10장의 Application hello-dev(automated)',
      'GitHub에서 Personal access token을 만들 수 있는 계정',
    ],
    cleanup: [
      '# 12·13장에서 이 워크플로와 토큰을 그대로 쓴다.',
      '# 실습을 모두 마친 뒤에는 GitHub → Settings → Developer settings → Personal access tokens에서 이 토큰을 지운다',
    ],
  },
  nodes: [
    { id: 'dev', label: '개발자', kind: 'client', x: 100, y: 90, w: 140, sublabel: 'git push' },
    { id: 'app', label: 'hello-api', kind: 'git', x: 320, y: 90, w: 170, sublabel: '앱 저장소' },
    { id: 'ci', label: 'GitHub Actions', kind: 'pipeline', x: 600, y: 100, w: 220, h: 140, sublabel: 'ci.yml', items: [] },
    { id: 'ghcr', label: 'GHCR', kind: 'registry', x: 880, y: 100, w: 170, sublabel: 'hello-api', items: [] },
    { id: 'man', label: 'hello-manifests', kind: 'git', x: 320, y: 330, w: 210, sublabel: 'overlays/dev', items: [chip('t', 'newTag: sha-5c9a7e0')] },
    { id: 'argo', label: 'Argo CD', kind: 'controller', x: 600, y: 330, w: 190, sublabel: 'hello-dev · auto' },
    { id: 'pods', label: 'hello-dev', kind: 'pod', x: 600, y: 520, w: 200, sublabel: 'version 5c9a7e0' },
    { id: 'token', label: 'fine-grained 토큰', kind: 'config', x: 110, y: 330, w: 150, sublabel: 'GitHub 발급', status: 'hidden' },
  ],
  edges: [
    { id: 'dev-app', from: 'dev', to: 'app' },
    { id: 'token-app', from: 'token', to: 'app', label: '시크릿', dashed: true, hidden: true },
    { id: 'token-man', from: 'token', to: 'man', label: 'Contents: RW', dashed: true, hidden: true },
    { id: 'app-ci', from: 'app', to: 'ci', label: 'push', dashed: true },
    { id: 'ci-ghcr', from: 'ci', to: 'ghcr', label: 'docker push' },
    { id: 'ci-man', from: 'ci', to: 'man', label: '태그 커밋' },
    { id: 'argo-man', from: 'argo', to: 'man', label: 'pull', dashed: true },
    { id: 'argo-pods', from: 'argo', to: 'pods' },
  ],
  intro: {
    problem:
      '이미지를 새로 올려도 매니페스트의 태그는 그대로라 Argo CD는 바뀐 것이 없다고 본다. 매번 사람이 태그를 고쳐 커밋하면 느리고, 커밋 SHA를 잘못 옮겨 적기 쉽다.',
    why: [
      'CI의 마지막 잡이 매니페스트 저장소를 체크아웃해 dev overlay의 newTag를 이번 커밋의 sha-<7자리>로 바꾸고 커밋한다. 04장의 docker/metadata-action이 만드는 태그와 같은 규칙이라 이미지와 매니페스트가 정확히 맞는다.',
      'CI가 쓰는 권한은 hello-manifests 한 저장소의 쓰기 권한뿐이다. 클러스터 자격 증명은 CI에 없고, 배포는 클러스터 안의 Argo CD가 그 커밋을 pull해서 한다. 기본 GITHUB_TOKEN은 다른 저장소에 쓸 수 없으므로 범위를 좁힌 fine-grained 토큰을 저장소 시크릿으로 넘긴다.',
    ],
    goals: ['한 저장소만 쓰는 fine-grained 토큰', 'update-manifests 잡 추가', 'sha-<7자리> 태그 커밋', 'Argo CD가 커밋을 감지해 롤링 업데이트', '응답 version으로 새 이미지 확인'],
  },
  steps: [
    {
      id: 'token',
      title: '매니페스트 저장소용 토큰',
      detail: [
        'GitHub → Settings → Developer settings → Personal access tokens → Fine-grained tokens에서 새 토큰을 만든다. Repository access는 Only select repositories로 hello-manifests 하나만, Repository permissions는 Contents: Read and write만 준다. 만료일도 짧게 둔다.',
        '토큰 값은 hello-api 저장소 → Settings → Secrets and variables → Actions에 MANIFESTS_TOKEN이라는 이름의 시크릿으로 넣는다. 워크플로 로그에는 *** 로 가려져 나온다.',
      ],
      lab: {
        commands: [
          { cmd: 'open https://github.com/settings/personal-access-tokens/new', note: 'fine-grained 토큰 만들기 화면' },
          { cmd: 'open https://github.com/<your-github-id>/hello-api/settings/secrets/actions/new', note: '이름 MANIFESTS_TOKEN, 값은 방금 만든 토큰' },
        ],
        check: 'hello-api의 Actions secrets 목록에 MANIFESTS_TOKEN이 보이면 된다. 토큰 값은 다시 볼 수 없으니 잃어버리면 새로 만든다.',
      },
      events: [
        {
          id: 'e1',
          time: '0s',
          from: 'dev',
          to: 'token',
          kind: 'command',
          label: '토큰 발급',
          description: 'GitHub 계정 설정에서 hello-manifests에만 Contents 쓰기를 허용한 토큰을 발급받는다',
          apply: { nodes: { token: { status: 'idle' } }, edges: { 'token-man': { hidden: false } } },
        },
        {
          id: 'e2',
          time: '1s',
          from: 'token',
          to: 'app',
          kind: 'data',
          label: 'MANIFESTS_TOKEN',
          description: '토큰 값을 hello-api 저장소의 Actions 시크릿으로 넣는다. 워크플로만 읽을 수 있다',
          apply: { nodes: { app: { items: [chip('s', 'secret: MANIFESTS_TOKEN', 'new')] } }, edges: { 'token-app': { hidden: false } } },
        },
      ],
    },
    {
      id: 'job',
      title: 'update-manifests 잡 추가',
      detail: [
        '04장의 ci.yml jobs: 아래, image 잡 뒤에 update-manifests 잡을 붙인다. needs: image라서 image 잡이 이미지를 GHCR에 올린 다음에만 돈다. v* 태그 push나 pull request에서는 if 조건 때문에 돌지 않는다.',
        '${GITHUB_SHA::7}은 커밋 SHA 앞 7자리로, metadata-action의 type=sha 태그(sha-<7자리>)와 같다. 태그가 이미 같으면 커밋하지 않고 끝낸다. 매니페스트 저장소에는 CI가 없어 커밋이 다시 워크플로를 부르는 순환도 없다.',
      ],
      lab: {
        files: [{ path: '.github/workflows/ci.yml 끝에 덧붙일 조각', lang: 'yaml', content: JOB }],
        commands: [
          { cmd: 'cd ~/cicd-lab/hello-api', note: '위 조각은 파일 전체가 아니다. 기존 ci.yml을 덮어쓰지 말고, 맨 끝(image 잡 다음)에 붙여 넣는다 (들여쓰기 2칸)' },
          { cmd: 'grep -nE "^  (test|image|update-manifests):" .github/workflows/ci.yml', note: '잡 이름을 확인한다', output: '10:  test:\n27:  image:\n64:  update-manifests:' },
        ],
        check: 'test, image, update-manifests 세 잡이 보이면 된다. 04장 파일 끝에 바로 붙였다면 줄 번호도 같고, 빈 줄을 넣었다면 조금 다르다. image 잡 이름이 다르면 needs:를 그 이름으로 고친다.',
      },
      events: [
        { id: 'e1', time: '0s', from: 'dev', to: 'app', kind: 'data', label: 'ci.yml', description: 'update-manifests 잡을 붙인다', apply: { nodes: { ci: { items: [chip('j1', 'test'), chip('j2', 'image'), chip('j3', 'update-manifests', 'new')] } } } },
      ],
    },
    {
      id: 'push',
      title: 'push해서 태그 커밋 만들기',
      detail: [
        '워크플로를 고친 커밋을 push하면 그 자체가 main push라 파이프라인 전체가 돈다. test → image가 이미지 sha-<새 7자리>를 올리고, update-manifests가 hello-manifests에 커밋한다.',
        '진행은 hello-api 저장소의 Actions 탭에서 본다. 끝나면 hello-manifests를 pull해 CI가 만든 커밋을 확인한다.',
      ],
      lab: {
        commands: [
          { cmd: 'git add .github/workflows/ci.yml\ngit commit -m "ci: dev 매니페스트 태그 자동 갱신"\ngit push', output: '[main 7d2e9b4] ci: dev 매니페스트 태그 자동 갱신\n 1 file changed, 24 insertions(+)\n...\nTo https://github.com/<your-github-id>/hello-api.git\n   5c9a7e0..7d2e9b4  main -> main' },
          { cmd: 'open https://github.com/<your-github-id>/hello-api/actions', note: '세 잡이 모두 초록이 될 때까지 본다' },
          { cmd: 'cd ~/cicd-lab/hello-manifests && git pull -q && git log --oneline -2', output: 'a41c7e3 hello-api: dev sha-7d2e9b4\n8b1e0d2 hello-api base와 dev·prod overlay' },
          { cmd: 'grep newTag overlays/dev/kustomization.yaml', output: '  newTag: sha-7d2e9b4' },
        ],
        check: 'hello-manifests에 github-actions[bot]이 만든 "hello-api: dev sha-<7자리>" 커밋이 있고, 7자리가 방금 push한 hello-api 커밋과 같으면 된다. 해시 값은 매번 다르다.',
      },
      events: [
        { id: 'e1', time: '0s', from: 'dev', to: 'app', kind: 'command', label: 'git push', description: '워크플로를 고친 커밋 7d2e9b4를 push한다' },
        { id: 'e2', time: '1s', from: 'app', to: 'ci', kind: 'control', label: 'push 이벤트', description: 'test → image → update-manifests가 차례로 돈다', apply: { nodes: { ci: { status: 'active' } } } },
        { id: 'e3', time: '90s', from: 'ci', to: 'ghcr', kind: 'data', label: 'sha-7d2e9b4', description: '새 이미지를 올린다', apply: { nodes: { ghcr: { items: [chip('a', 'sha-5c9a7e0'), chip('b', 'sha-7d2e9b4', 'new')] } } } },
        { id: 'e4', time: '100s', from: 'ci', to: 'man', kind: 'request', label: '태그 커밋', description: 'dev overlay의 newTag를 바꿔 커밋한다', apply: { nodes: { ci: { status: 'idle' }, man: { items: [chip('t', 'newTag: sha-7d2e9b4', 'new')] } } } },
      ],
    },
    {
      id: 'deploy',
      title: 'Argo CD가 새 태그로 배포',
      detail: [
        'Argo CD는 약 3분 안에 새 커밋을 발견하고, 자동 동기화로 Deployment의 이미지를 바꾼다. 쿠버네티스는 롤링 업데이트로 새 파드를 띄운다. 기다리지 않으려면 refresh 애너테이션을 쓴다.',
        '응답의 version이 새 커밋 7자리면, 코드 커밋 → 이미지 태그 → 매니페스트 커밋 → 클러스터가 한 줄로 이어진 것이다.',
      ],
      lab: {
        commands: [
          { cmd: 'kubectl -n argocd annotate application hello-dev argocd.argoproj.io/refresh=normal --overwrite', output: 'application.argoproj.io/hello-dev annotated' },
          { cmd: 'kubectl -n hello-dev rollout status deployment/hello-api', output: 'Waiting for deployment "hello-api" rollout to finish: 1 old replicas are pending termination...\ndeployment "hello-api" successfully rolled out' },
          { cmd: "kubectl -n hello-dev get deploy hello-api -o jsonpath='{.spec.template.spec.containers[0].image}'; echo", output: 'ghcr.io/<your-github-id>/hello-api:sha-7d2e9b4' },
          { cmd: 'kubectl -n hello-dev port-forward service/hello-api 8090:80 >/dev/null & sleep 2\ncurl -s "localhost:8090/hello?name=lab"; echo\nkill %1', output: '{"message":"hello, lab","version":"7d2e9b4"}' },
        ],
        check: '이미지 태그와 응답의 version이 모두 새 커밋 7자리면 된다.',
      },
      events: [
        { id: 'e1', time: '0s', from: 'argo', to: 'man', kind: 'request', label: 'refresh', description: 'Argo CD가 새 커밋을 가져와 OutOfSync로 판정한다', apply: { nodes: { argo: { status: 'active', sublabel: 'OutOfSync' } } } },
        { id: 'e2', time: '1s', from: 'argo', to: 'pods', kind: 'request', label: 'auto sync', description: '새 태그로 Deployment를 적용한다', apply: { nodes: { pods: { status: 'active' } } } },
        { id: 'e3', time: '20s', from: 'pods', to: 'argo', kind: 'response', label: 'Healthy', description: '롤링 업데이트가 끝나 Synced · Healthy가 된다', apply: { nodes: { argo: { status: 'idle', sublabel: 'Synced · Healthy' }, pods: { status: 'idle', sublabel: 'version 7d2e9b4' } } } },
      ],
    },
  ],
  summary: {
    points: [
      'CI의 update-manifests 잡이 이미지 push 뒤 hello-manifests의 dev overlay newTag를 sha-<커밋 7자리>로 바꿔 커밋한다.',
      'CI가 가진 권한은 한 저장소의 Contents 쓰기 권한을 준 fine-grained 토큰뿐이고, 클러스터 자격 증명은 없다.',
      'Argo CD가 그 커밋을 pull해 자동 동기화하고, 응답의 version으로 배포된 커밋을 확인한다.',
      '태그가 같으면 커밋하지 않아 빈 커밋이 쌓이지 않는다.',
    ],
    commands: ['git -C ~/cicd-lab/hello-manifests log --oneline -3', 'kubectl -n argocd annotate application hello-dev argocd.argoproj.io/refresh=normal --overwrite', 'kubectl -n hello-dev rollout status deployment/hello-api'],
  },
}

export default lesson
