import type { Lesson, NodeItem } from '../types'

const chip = (id: string, label: string, tone: NodeItem['tone'] = 'default'): NodeItem => ({ id, label, tone })

const STATUS = 'kubectl -n argocd get application hello-dev'
const IMAGE = "kubectl -n hello-dev get deploy hello-api -o jsonpath='{.spec.template.spec.containers[0].image}'; echo"

const lesson: Lesson = {
  id: 'cicd-lab-12-selfheal-rollback',
  category: 'cicd-lab',
  order: 12,
  section: 'Part3. CD와 GitOps',
  title: '자가 치유와 롤백',
  subtitle: 'kubectl로 바꾼 replicas를 selfHeal이 되돌리는 것을 보고, 잘못된 태그 커밋을 git revert로 되돌려 이전 이미지로 롤백한다',
  related: ['cicd-argocd-selfheal-rollback', 'k8s-rolling-update', 'cicd-gitops', 'k8s-deployment-selfheal'],
  lab: {
    prerequisites: [
      '11장 완료: hello-api CI가 hello-manifests의 dev 태그를 자동으로 커밋하고, Application hello-dev가 automated(prune, selfHeal)로 Synced · Healthy',
      'hello-manifests 저장소를 ~/cicd-lab/hello-manifests에 clone한 상태',
    ],
    cleanup: ['# 13장에서 hello-dev를 그대로 쓴다. 이 장에서 만든 되돌림 커밋은 이력에 남겨 둔다'],
  },
  nodes: [
    { id: 'pc', label: '내 터미널', kind: 'client', x: 100, y: 100, w: 150, sublabel: 'kubectl · git' },
    { id: 'man', label: 'hello-manifests', kind: 'git', x: 380, y: 100, w: 220, h: 150, sublabel: 'overlays/dev', items: [chip('c1', 'dev sha-7d2e9b4')] },
    { id: 'argo', label: 'Argo CD', kind: 'controller', x: 700, y: 100, w: 200, sublabel: 'Synced · Healthy' },
    { id: 'deploy', label: 'Deployment', kind: 'workload', x: 700, y: 320, w: 200, sublabel: 'sha-7d2e9b4 · 1' },
    { id: 'rsOld', label: 'RS sha-7d2e9b4', kind: 'workload', x: 400, y: 500, w: 200, sublabel: '1개 · 현재' },
    { id: 'rsNew', label: 'RS sha-0000000', kind: 'workload', x: 760, y: 500, w: 200, sublabel: '새로 생김', status: 'hidden' },
  ],
  edges: [
    { id: 'pc-deploy', from: 'pc', to: 'deploy', label: 'kubectl', dashed: true },
    { id: 'pc-man', from: 'pc', to: 'man', label: 'git' },
    { id: 'argo-man', from: 'argo', to: 'man', label: 'pull', dashed: true },
    { id: 'argo-deploy', from: 'argo', to: 'deploy' },
    { id: 'deploy-old', from: 'deploy', to: 'rsOld' },
    { id: 'deploy-new', from: 'deploy', to: 'rsNew', dashed: true, hidden: true },
  ],
  intro: {
    problem:
      '장애 중에 누군가 kubectl로 클러스터를 고치면 Git과 클러스터가 달라진다. 잘못된 이미지가 배포됐을 때 사람마다 다른 방법으로 되돌리면 무엇이 지금 기준인지 흐려진다.',
    why: [
      'selfHeal이 켜진 Argo CD는 라이브 리소스를 watch하다가 Git과 달라지면 곧바로 Git 상태로 다시 Sync한다. 손으로 바꾼 값은 Git에 커밋하지 않는 한 살아남지 못한다.',
      'GitOps에서 롤백의 정석은 매니페스트 커밋을 git revert하는 것이다. 되돌림도 커밋으로 남고, Argo CD가 배포 때와 같은 길로 적용한다. Argo CD UI의 롤백은 자동 동기화를 꺼야 쓸 수 있고 Git과 어긋난 채 남는다.',
    ],
    goals: ['kubectl scale로 만든 드리프트', 'selfHeal이 Git 상태로 되돌리기', '없는 태그로 배포가 실패하는 모습', 'git revert로 롤백', 'UI 롤백과의 차이'],
  },
  steps: [
    {
      id: 'drift',
      title: '드리프트 만들기',
      detail: [
        'kubectl scale로 replicas를 3으로 바꿔 본다. Git의 dev overlay에는 1개로 적혀 있다.',
        'Argo CD는 watch로 라이브 변경을 바로 받으므로 3분 주기를 기다리지 않는다. selfHeal이 켜져 있어 몇 초 안에 다시 1개로 돌아간다.',
      ],
      lab: {
        commands: [
          { cmd: 'kubectl -n hello-dev scale deployment hello-api --replicas=3', output: 'deployment.apps/hello-api scaled' },
          { cmd: 'kubectl -n hello-dev get deploy hello-api -w', note: '몇 초 지켜보다 Ctrl+C', output: 'NAME        READY   UP-TO-DATE   AVAILABLE   AGE\nhello-api   1/3     3            1           1h\nhello-api   1/1     1            1           1h' },
        ],
        check: '잠깐 3으로 늘었다가 1로 돌아오면 된다. 매우 빨리 돌아가서 3이 안 보일 수도 있다.',
      },
      events: [
        { id: 'e1', time: '0s', from: 'pc', to: 'deploy', kind: 'command', label: 'scale 3', description: 'Git을 거치지 않고 replicas를 3으로 바꾼다', apply: { nodes: { deploy: { status: 'active', sublabel: 'sha-7d2e9b4 · 3' } } } },
        { id: 'e2', time: '0.2s', from: 'deploy', to: 'argo', kind: 'data', label: 'watch', description: 'Argo CD가 라이브 변경을 받아 OutOfSync로 판정한다', apply: { nodes: { argo: { status: 'active', sublabel: 'OutOfSync' } } } },
        { id: 'e3', time: '5s', from: 'argo', to: 'deploy', kind: 'request', label: 'selfHeal', description: 'Git의 replicas 1로 다시 Sync한다', apply: { nodes: { deploy: { status: 'idle', sublabel: 'sha-7d2e9b4 · 1' }, argo: { status: 'idle', sublabel: 'Synced · Healthy' } } } },
      ],
    },
    {
      id: 'history',
      title: 'Argo CD 이력에 남는 것',
      detail: [
        'Application의 status.history에는 앱 전체를 Sync할 때마다 리비전(Git 커밋)과 시각이 쌓인다. 손으로 고친 것은 이력에 없다.',
        'selfHeal의 Sync는 어긋난 리소스만 골라 다시 적용하는 부분 Sync다. Argo CD는 리소스를 골라 한 Sync를 이력에 적지 않으므로, 앞 단계의 되돌림도 새 줄을 남기지 않는다. 이력은 배포된 Git 커밋의 목록으로 읽으면 된다.',
        'status.operationState.message나 UI의 이벤트에서 selfHeal이 일어난 시각을 볼 수 있다.',
      ],
      lab: {
        commands: [
          { cmd: "kubectl -n argocd get application hello-dev -o jsonpath='{range .status.history[*]}{.id}{\"  \"}{.revision}{\"  \"}{.deployedAt}{\"\\n\"}{end}'", output: '0  8b1e0d2c4a7f9e3b1d6c8a2f5e0b9d7c3a1f4e6b  2026-12-18T09:12:40Z\n1  a41c7e3f8b2d6c9e0a4f7b1d3c5e8a2f6b9d0c4e  2026-12-18T10:21:05Z' },
          { cmd: STATUS, output: 'NAME        SYNC STATUS   HEALTH STATUS\nhello-dev   Synced        Healthy' },
        ],
        check: '이력에 09장의 첫 커밋과 11장의 태그 커밋, 두 줄만 보이면 된다. drift 단계의 selfHeal은 줄을 더하지 않는다. 해시와 시각은 내 저장소에 따라 다르다.',
      },
      events: [
        { id: 'e1', time: '0s', from: 'pc', to: 'argo', kind: 'request', label: 'status.history', description: 'Sync 이력을 본다' },
        { id: 'e2', time: '0.1s', from: 'argo', to: 'pc', kind: 'response', label: '리비전 2개', description: 'Git 커밋 단위로 남는다. kubectl로 바꾼 것도, selfHeal의 부분 Sync도 이력에 없다' },
      ],
    },
    {
      id: 'bad',
      title: '잘못된 태그 배포',
      detail: [
        '실수로 존재하지 않는 태그 sha-0000000을 dev overlay에 커밋했다고 하자. Argo CD는 그대로 적용하고, 새 파드는 이미지를 받지 못해 ImagePullBackOff에 빠진다.',
        '롤링 업데이트는 새 파드가 Ready가 되기 전에는 옛 파드를 줄이지 않으므로 서비스는 계속된다. Argo CD의 건강 상태는 Progressing에 머물다 진행 기한(기본 10분)이 지나면 Degraded가 된다.',
      ],
      lab: {
        commands: [
          { cmd: "cd ~/cicd-lab/hello-manifests && git pull -q\nsed -i.bak 's/^  newTag: .*/  newTag: sha-0000000/' overlays/dev/kustomization.yaml && rm overlays/dev/kustomization.yaml.bak\ngit commit -am \"hello-api: dev sha-0000000 (실수)\" && git push", note: '일부러 없는 태그를 커밋한다', output: '[main 5e8f1a2] hello-api: dev sha-0000000 (실수)\n 1 file changed, 1 insertion(+), 1 deletion(-)\n...\n   a41c7e3..5e8f1a2  main -> main' },
          { cmd: 'kubectl -n argocd annotate application hello-dev argocd.argoproj.io/refresh=normal --overwrite && sleep 20\nkubectl -n hello-dev get pods', output: 'NAME                         READY   STATUS             RESTARTS   AGE\nhello-api-6b8d9c7f5d-2xk4p   1/1     Running            0          1h\nhello-api-7f9c8d6b4e-q7m3n   0/1     ImagePullBackOff   0          20s' },
          { cmd: STATUS, output: 'NAME        SYNC STATUS   HEALTH STATUS\nhello-dev   Synced        Progressing' },
        ],
        check: '새 파드가 ImagePullBackOff, 옛 파드는 Running으로 남아 있으면 된다. Synced는 "Git대로 적용했다"는 뜻일 뿐 잘 돈다는 뜻이 아니다.',
      },
      events: [
        { id: 'e1', time: '0s', from: 'pc', to: 'man', kind: 'command', label: 'sha-0000000', description: '없는 태그를 커밋한다', apply: { nodes: { man: { items: [chip('c1', 'dev sha-7d2e9b4'), chip('c2', 'dev sha-0000000 (실수)', 'warn')] } } } },
        { id: 'e2', time: '5s', from: 'argo', to: 'deploy', kind: 'request', label: 'auto sync', description: 'Git대로 새 태그를 적용한다', apply: { nodes: { deploy: { sublabel: 'sha-0000000 · 1' } } } },
        {
          id: 'e3',
          time: '20s',
          from: 'deploy',
          to: 'rsNew',
          kind: 'error',
          label: 'ImagePullBackOff',
          description: 'sha-0000000용 ReplicaSet이 새로 생기지만 그 파드가 이미지를 받지 못한다. sha-7d2e9b4 ReplicaSet은 그대로 서비스한다',
          apply: { nodes: { rsNew: { status: 'error', sublabel: '1개 · ImagePullBackOff' }, rsOld: { sublabel: '1개 · 계속 서비스' }, argo: { sublabel: 'Synced · Progressing' } }, edges: { 'deploy-new': { hidden: false } } },
        },
      ],
    },
    {
      id: 'revert',
      title: 'git revert로 롤백',
      detail: [
        '실수 커밋을 git revert하면 태그를 sha-7d2e9b4로 되돌리는 새 커밋이 생긴다. Argo CD가 그 커밋을 받아 Sync하면, 파드 템플릿이 sha-7d2e9b4 ReplicaSet과 같아진다. Deployment는 계속 서비스하던 그 ReplicaSet을 현재로 삼고, sha-0000000 ReplicaSet을 0개로 줄여 실패한 파드를 지운다.',
        'Argo CD UI의 HISTORY AND ROLLBACK은 자동 동기화가 켜진 앱에서는 쓸 수 없어 automated를 먼저 꺼야 한다. 롤백한 뒤에도 클러스터가 Git HEAD와 달라 OutOfSync로 남는다. git revert는 자동 동기화를 끌 필요가 없고 이력도 남는다.',
      ],
      lab: {
        commands: [
          { cmd: 'git revert --no-edit HEAD && git push', output: '[main c3d7b9e] Revert "hello-api: dev sha-0000000 (실수)"\n 1 file changed, 1 insertion(+), 1 deletion(-)\n...\n   5e8f1a2..c3d7b9e  main -> main' },
          { cmd: 'kubectl -n argocd annotate application hello-dev argocd.argoproj.io/refresh=normal --overwrite\nkubectl -n hello-dev rollout status deployment/hello-api', output: 'deployment "hello-api" successfully rolled out' },
          { cmd: IMAGE, output: 'ghcr.io/<your-github-id>/hello-api:sha-7d2e9b4' },
          { cmd: STATUS, output: 'NAME        SYNC STATUS   HEALTH STATUS\nhello-dev   Synced        Healthy' },
          { cmd: 'git log --oneline -3', output: 'c3d7b9e Revert "hello-api: dev sha-0000000 (실수)"\n5e8f1a2 hello-api: dev sha-0000000 (실수)\na41c7e3 hello-api: dev sha-7d2e9b4' },
        ],
        check: '이미지가 sha-7d2e9b4로 돌아오고 Synced · Healthy이며, 실수 커밋과 되돌림 커밋이 모두 이력에 남아 있으면 된다.',
      },
      events: [
        { id: 'e1', time: '0s', from: 'pc', to: 'man', kind: 'command', label: 'git revert', description: '실수 커밋을 되돌리는 커밋을 push한다', apply: { nodes: { man: { items: [chip('c1', 'dev sha-7d2e9b4'), chip('c2', 'dev sha-0000000 (실수)', 'expired'), chip('c3', 'Revert → sha-7d2e9b4', 'new')] } } } },
        { id: 'e2', time: '5s', from: 'argo', to: 'deploy', kind: 'request', label: 'auto sync', description: '되돌린 태그를 적용한다', apply: { nodes: { deploy: { sublabel: 'sha-7d2e9b4 · 1' } } } },
        { id: 'e3', time: '6s', from: 'deploy', to: 'rsOld', kind: 'control', label: 'RS sha-7d2e9b4 유지', description: '템플릿 해시가 같은 sha-7d2e9b4 ReplicaSet을 현재로 두고, sha-0000000 ReplicaSet을 0개로 줄여 실패한 파드를 지운다', apply: { nodes: { rsNew: { status: 'removed', sublabel: '0개' }, rsOld: { sublabel: '1개 · 현재' }, argo: { sublabel: 'Synced · Healthy' } }, edges: { 'deploy-new': { hidden: true } } } },
      ],
    },
  ],
  summary: {
    points: [
      'selfHeal은 라이브 리소스의 변경을 watch로 받아 곧바로 Git 상태로 되돌린다. 바꾸고 싶으면 Git을 바꾼다.',
      'Synced는 Git대로 적용했다는 뜻이고, 잘 도는지는 Health(Healthy, Progressing, Degraded)로 본다.',
      '롤링 업데이트는 새 파드가 Ready가 아니면 옛 파드를 줄이지 않아, 잘못된 태그에도 서비스가 이어진다.',
      '롤백은 git revert 커밋으로 한다. 자동 동기화를 끌 필요가 없고 이력이 남는다.',
    ],
    commands: ['kubectl -n hello-dev scale deployment hello-api --replicas=3', 'git revert --no-edit HEAD && git push', STATUS],
  },
}

export default lesson
