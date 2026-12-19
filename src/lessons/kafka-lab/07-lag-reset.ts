import type { Lesson } from '../types'

const T = 'docker exec kafka-1 /opt/kafka/bin'
const BS = '--bootstrap-server kafka-1:19092'
const PRODUCE = 'docker exec -i kafka-1 /opt/kafka/bin/kafka-console-producer.sh --bootstrap-server kafka-1:19092 --topic payments'
const CG = `${T}/kafka-consumer-groups.sh ${BS} --group billing`
const DESCRIBE_HEAD = 'GROUP           TOPIC           PARTITION  CURRENT-OFFSET  LOG-END-OFFSET  LAG             CONSUMER-ID     HOST            CLIENT-ID'
const RESET_HEAD = 'GROUP           TOPIC           PARTITION  NEW-OFFSET'

const lesson: Lesson = {
  id: 'kafka-lab-07-lag-reset',
  category: 'kafka-lab',
  order: 7,
  section: 'Part2. 토픽과 메시지',
  title: '컨슈머 랙과 오프셋 리셋',
  subtitle: '컨슈머를 멈춘 사이 쌓인 레코드를 LAG으로 읽고, kafka-consumer-groups로 그룹의 커밋 오프셋을 처음으로, 몇 칸 뒤로, 특정 시각으로 되돌린다',
  related: ['kafka-consumer-lag', 'kafka-consumer-group', 'kafka-delivery-semantics'],
  lab: {
    prerequisites: ['2장의 3브로커 클러스터가 떠 있을 것', 'Apache Kafka 4.4.0 (apache/kafka:4.4.0)', '터미널 탭 2개', '실습 폴더 ~/kafka-lab/07-lag-reset'],
    cleanup: ['# 컨슈머를 띄운 탭은 Ctrl+C로 끝낸다', `${T}/kafka-consumer-groups.sh ${BS} --delete --group billing`, `${T}/kafka-topics.sh ${BS} --delete --if-exists --topic payments`],
  },
  intro: {
    problem: '컨슈머가 멈췄거나 느려지면 레코드가 처리되지 않은 채 쌓인다. 버그로 잘못 처리한 구간을 다시 처리해야 할 때도 있다. 얼마나 밀렸는지 모르고, 되돌릴 방법도 모르면 손을 쓸 수 없다.',
    why: [
      '그룹은 파티션마다 다음에 읽을 오프셋을 __consumer_offsets에 커밋해 둔다. 컨슈머 랙(LAG)은 로그 끝 오프셋에서 그 커밋 오프셋을 뺀 값, 곧 아직 처리하지 않은 레코드 수다.',
      'kafka-consumer-groups --reset-offsets는 그 커밋 오프셋을 직접 고친다. 컨슈머가 다음에 시작하면 고친 위치부터 읽는다. 기본은 미리 보기(--dry-run)이고, --execute를 붙여야 실제로 바뀐다. 그룹에 살아 있는 멤버가 있으면 거절한다.',
      'Apache Kafka 4.4.0의 kafka-consumer-groups로 실습한다.',
    ],
    goals: ['컨슈머를 멈춘 사이 쌓인 LAG을 읽는다', '--to-earliest를 dry-run으로 미리 본다', '--shift-by로 몇 칸 되돌리고 --execute로 적용한다', '활성 그룹은 리셋이 거절되는 것을 본다', '--to-datetime으로 시각 기준으로 되돌린다'],
  },
  nodes: [
    { id: 'mac', label: '내 맥', kind: 'client', x: 110, y: 90, sublabel: 'consumer-groups' },
    { id: 'producer', label: '콘솔 프로듀서', kind: 'producer', x: 110, y: 300, w: 180, status: 'hidden' },
    { id: 'part', label: 'payments-0', kind: 'partition', x: 420, y: 300, w: 300, sublabel: '끝 0', status: 'hidden', items: [] },
    { id: 'consumer', label: '컨슈머 billing', kind: 'consumer', x: 820, y: 300, w: 220, sublabel: '그룹 billing', status: 'hidden', items: [] },
    { id: 'offsets', label: '커밋 저장소', kind: 'topic', x: 620, y: 500, w: 300, sublabel: '__consumer_offsets', status: 'hidden', items: [] },
    { id: 'coord', label: '그룹 코디네이터', kind: 'broker', x: 620, y: 100, w: 220, sublabel: 'billing 담당' },
  ],
  edges: [
    { id: 'producer-part', from: 'producer', to: 'part', hidden: true },
    { id: 'part-consumer', from: 'part', to: 'consumer', hidden: true },
    { id: 'consumer-offsets', from: 'consumer', to: 'offsets', label: 'commit', dashed: true, hidden: true },
    { id: 'coord-offsets', from: 'coord', to: 'offsets', dashed: true },
  ],
  steps: [
    {
      id: 'consume',
      title: '10개를 읽고 커밋하기',
      detail: [
        '파티션이 하나인 토픽 payments에 10개를 보내고, 그룹 billing의 컨슈머로 10개를 모두 읽는다. --group을 준 콘솔 컨슈머는 오프셋을 자동 커밋하고, 끝날 때 마지막 위치를 커밋한다.',
        '커밋 오프셋은 "다음에 읽을 위치"라 10이 된다. 레코드를 다 읽었으니 LAG은 0이다.',
      ],
      lab: {
        commands: [
          { cmd: 'mkdir -p ~/kafka-lab/07-lag-reset && cd ~/kafka-lab/07-lag-reset', note: '실습 폴더로 이동한다' },
          { cmd: `${T}/kafka-topics.sh ${BS} --create --topic payments --partitions 1`, output: 'Created topic payments.' },
          { cmd: `seq 1 10 | sed 's/^/pay-/' | ${PRODUCE}`, note: 'pay-1부터 pay-10까지 보낸다' },
          { cmd: `${T}/kafka-console-consumer.sh ${BS} --topic payments --group billing --from-beginning --max-messages 10`, note: '10개를 읽고 커밋한 뒤 끝난다. 실행할 때마다 stderr에 KIP-848 안내(The consumer rebalance protocol (KIP-848) is production-ready! ...)가 한 줄 찍히는데, 오류가 아니다', output: 'pay-1\npay-2\npay-3\npay-4\npay-5\npay-6\npay-7\npay-8\npay-9\npay-10\nProcessed a total of 10 messages' },
        ],
        check: '10개가 모두 찍히고 끝나면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'producer', to: 'part', kind: 'message', label: 'pay-1 … 10', description: '오프셋 0부터 9까지 열 개가 쌓인다', apply: { nodes: { producer: { status: 'running' }, part: { status: 'idle', sublabel: '끝 10', items: [{ id: 'a', label: '#0–#9 pay-1~10' }] } }, edges: { 'producer-part': { hidden: false } } } },
        { id: 'e2', time: '3s', from: 'part', to: 'consumer', kind: 'message', label: '#0–#9', description: '그룹 billing의 컨슈머가 처음부터 열 개를 읽는다', apply: { nodes: { consumer: { status: 'running' } }, edges: { 'part-consumer': { hidden: false } } } },
        { id: 'e3', time: '4s', from: 'consumer', to: 'offsets', kind: 'data', label: 'commit 10', description: '끝나면서 다음에 읽을 위치 10을 커밋한다', apply: { nodes: { offsets: { status: 'idle', items: [{ id: 'b', label: 'billing · payments-0 → 10', tone: 'committed' }] }, consumer: { status: 'stopped', items: [{ id: 'l', label: 'LAG 0' }] } }, edges: { 'consumer-offsets': { hidden: false } } } },
      ],
    },
    {
      id: 'lag',
      title: '멈춘 사이 쌓인 랙',
      detail: [
        '컨슈머가 없는 동안 20개가 더 들어온다. 로그 끝 오프셋은 30이 되고 커밋 오프셋은 10에 머문다. LAG은 30 − 10 = 20이다.',
        '살아 있는 멤버가 없으므로 CONSUMER-ID, HOST, CLIENT-ID는 -로 나오고, 그룹이 비어 있다는 안내가 먼저 찍힌다. 그룹 상태는 Empty다.',
      ],
      lab: {
        commands: [
          { cmd: `seq 11 30 | sed 's/^/pay-/' | ${PRODUCE}`, note: 'pay-11부터 pay-30까지 20개를 더 보낸다' },
          { cmd: `${CG} --describe`, output: `\nConsumer group 'billing' has no active members.\n\n${DESCRIBE_HEAD}\nbilling         payments        0          10              30              20              -               -               -` },
        ],
        check: 'CURRENT-OFFSET 10, LOG-END-OFFSET 30, LAG 20이면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'producer', to: 'part', kind: 'message', label: 'pay-11 … 30', description: '컨슈머가 멈춘 사이 20개가 더 쌓인다', apply: { nodes: { part: { sublabel: '끝 30', items: [{ id: 'a', label: '#0–#9 처리됨', tone: 'committed' }, { id: 'c', label: '#10–#29 대기', tone: 'warn' }] } } } },
        { id: 'e2', time: '1s', from: 'mac', to: 'coord', kind: 'request', label: 'OffsetFetch', description: '그룹 코디네이터에서 billing의 커밋 오프셋 10을 읽는다' },
        { id: 'e3', time: '1.01s', from: 'mac', to: 'part', kind: 'request', label: 'ListOffsets', description: 'payments-0의 리더 브로커에서 로그 끝 오프셋 30을 읽는다' },
        { id: 'e4', time: '1.02s', from: 'mac', to: 'mac', kind: 'control', label: 'LAG 30 − 10', description: '도구가 두 값의 차이로 LAG 20을 계산해 표로 찍는다', apply: { nodes: { consumer: { items: [{ id: 'l', label: 'LAG 20', tone: 'warn' }] } } } },
      ],
    },
    {
      id: 'dry-run',
      title: '처음으로 되돌리기: 미리 보기',
      detail: [
        '--reset-offsets --to-earliest는 커밋 오프셋을 로그 시작 오프셋으로 되돌린다. --execute 없이 실행하면 바뀔 값만 보여 주는 dry-run이다. 도구가 기본으로 dry-run을 하는 이유는, 리셋이 처리 결과를 크게 바꾸는 작업이기 때문이다.',
        '--topic이나 --all-topics로 대상 토픽을 꼭 정해야 한다. NEW-OFFSET 0을 확인만 하고 실제로는 바꾸지 않는다.',
      ],
      lab: {
        commands: [
          { cmd: `${CG} --reset-offsets --to-earliest --topic payments --dry-run`, output: `\n${RESET_HEAD}\nbilling         payments        0          0` },
          { cmd: `${CG} --describe 2>/dev/null | grep billing`, note: 'dry-run이라 커밋 오프셋은 여전히 10이다', output: 'billing         payments        0          10              30              20              -               -               -' },
        ],
        check: 'NEW-OFFSET이 0으로 나오지만 describe의 CURRENT-OFFSET은 10 그대로면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'mac', to: 'coord', kind: 'request', label: 'DescribeGroups', description: '그룹이 Empty인지 먼저 확인한다. 리셋은 빈 그룹에만 할 수 있다' },
        { id: 'e2', time: '0.01s', from: 'mac', to: 'part', kind: 'request', label: 'ListOffsets earliest', description: 'payments-0의 리더에서 로그 시작 오프셋 0을 읽는다' },
        { id: 'e3', time: '0.02s', from: 'mac', to: 'mac', kind: 'control', label: 'NEW-OFFSET 0', description: '바뀔 값을 계산해 보여 주기만 한다. --execute가 없어 커밋 요청은 보내지 않는다', apply: { nodes: { offsets: { items: [{ id: 'b', label: 'billing · payments-0 → 10 그대로', tone: 'committed' }] } } } },
      ],
    },
    {
      id: 'shift',
      title: '몇 칸 되돌려 실제로 적용',
      detail: [
        '--shift-by -5는 지금 커밋 오프셋에서 5칸 뒤로 옮긴다. 10에서 5가 된다. 이번에는 --execute로 실제 커밋을 바꾼다.',
        '컨슈머를 다시 띄우면 오프셋 5(pay-6)부터 읽는다. pay-6부터 pay-10까지는 두 번째로 처리된다. 리셋은 같은 레코드를 다시 처리하게 만들므로 처리 로직이 중복에 견딜 수 있어야 한다.',
      ],
      lab: {
        commands: [
          { cmd: `${CG} --reset-offsets --shift-by -5 --topic payments --execute`, output: `\n${RESET_HEAD}\nbilling         payments        0          5` },
          { cmd: `${T}/kafka-console-consumer.sh ${BS} --topic payments --group billing --max-messages 3`, note: '커밋된 위치가 있으니 --from-beginning 없이도 5부터 읽는다', output: 'pay-6\npay-7\npay-8\nProcessed a total of 3 messages' },
        ],
        check: '리셋 뒤 컨슈머가 pay-6부터 읽으면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'mac', to: 'offsets', kind: 'data', label: 'commit 5', description: '커밋 오프셋을 10에서 5로 바꾼다', apply: { nodes: { offsets: { items: [{ id: 'b', label: 'billing · payments-0 → 5', tone: 'new' }] }, consumer: { items: [{ id: 'l', label: 'LAG 25', tone: 'warn' }] } } } },
        { id: 'e2', time: '2s', from: 'part', to: 'consumer', kind: 'message', label: '#5 · #6 · #7', description: '다시 띄운 컨슈머가 오프셋 5부터 읽는다. pay-6~8은 두 번째 처리다', apply: { nodes: { consumer: { status: 'running' } } } },
        { id: 'e3', time: '3s', from: 'consumer', to: 'offsets', kind: 'data', label: 'commit 8', description: '세 개를 읽고 8을 커밋한 뒤 끝난다', apply: { nodes: { consumer: { status: 'stopped', items: [{ id: 'l', label: 'LAG 22', tone: 'warn' }] }, offsets: { items: [{ id: 'b', label: 'billing · payments-0 → 8', tone: 'committed' }] } } } },
      ],
    },
    {
      id: 'active',
      title: '활성 그룹은 거절된다',
      detail: [
        '탭 2에서 그룹 billing의 컨슈머를 띄워 둔 채로 리셋을 시도한다. 멤버가 커밋 중일 때 바깥에서 오프셋을 바꾸면 서로 덮어쓰므로, 도구는 그룹이 비어 있을 때(Empty)만 리셋한다.',
        '컨슈머를 끄고 --to-datetime으로 다시 시도한다. 시각은 YYYY-MM-DDTHH:mm:SS.sss 형식이고, 그 시각 이후 첫 레코드의 오프셋으로 옮긴다. 시간대를 붙이지 않으면 도구를 돌리는 JVM의 시간대로 해석한다. 이 컨테이너는 UTC다. 끝에 Z나 +09:00을 붙이면 시간대를 직접 정할 수 있다. 장애가 시작된 시각부터 다시 처리할 때 쓴다.',
      ],
      note: '리셋 대상 시각이 모든 레코드보다 앞이면 시작 오프셋, 모든 레코드보다 뒤면 끝 오프셋으로 옮겨진다.',
      lab: {
        commands: [
          { cmd: `docker exec -it kafka-1 /opt/kafka/bin/kafka-console-consumer.sh ${BS} --topic payments --group billing`, note: '탭 2에서 실행해 남은 레코드를 읽고 대기하게 둔다' },
          { cmd: `${CG} --reset-offsets --to-earliest --topic payments --execute`, note: '탭 1에서 실행한다. 오류 줄 뒤에 빈 표 머리글이 찍힌다. 종료 코드가 0이라 성공 여부는 출력의 Error 줄로 판단한다', output: `\nError: Assignments can only be reset if the group 'billing' is inactive, but the current state is Stable.\n\n${RESET_HEAD}` },
          { cmd: '# 탭 2에서 Ctrl+C', note: '컨슈머를 끄면 그룹이 다시 Empty가 된다' },
          { cmd: `${CG} --reset-offsets --to-datetime 2026-01-01T00:00:00.000 --topic payments --dry-run`, note: '모든 레코드보다 이른 시각이라 시작 오프셋 0이 나온다', output: `\n${RESET_HEAD}\nbilling         payments        0          0` },
        ],
        check: '컨슈머가 떠 있을 때는 Error: Assignments can only be reset…이 나오고, 끈 뒤에는 NEW-OFFSET이 나오면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'consumer', to: 'coord', kind: 'request', label: 'JoinGroup', description: '탭 2의 컨슈머가 그룹에 참여해 상태가 Stable이 된다', apply: { nodes: { consumer: { status: 'running', items: [{ id: 'l', label: 'LAG 0' }] } } } },
        { id: 'e2', time: '5s', from: 'mac', to: 'coord', kind: 'request', label: 'reset', description: '활성 그룹의 오프셋 리셋을 시도한다' },
        { id: 'e3', time: '5s', from: 'coord', to: 'mac', kind: 'error', label: 'Stable', description: '그룹이 Stable이라 도구가 리셋을 거절한다' },
        { id: 'e4', time: '10s', from: 'consumer', to: 'coord', kind: 'request', label: 'LeaveGroup', description: '컨슈머를 끄면 그룹이 Empty로 돌아간다', apply: { nodes: { consumer: { status: 'stopped' } } } },
        { id: 'e5', time: '12s', from: 'mac', to: 'coord', kind: 'request', label: 'to-datetime', description: '이제 리셋할 수 있다. 시각 기준 오프셋을 dry-run으로 본다' },
      ],
    },
  ],
  summary: {
    points: [
      '그룹은 파티션마다 다음에 읽을 오프셋을 __consumer_offsets에 커밋한다.',
      'LAG = 로그 끝 오프셋 − 커밋 오프셋이고, 아직 처리하지 않은 레코드 수다.',
      '--reset-offsets는 기본이 dry-run이고, --execute를 붙여야 커밋이 바뀐다.',
      '--to-earliest, --shift-by, --to-datetime으로 되돌릴 위치를 고르며, 되돌린 구간은 다시 처리된다.',
      '살아 있는 멤버가 있는 그룹은 리셋할 수 없다. 컨슈머를 먼저 멈춘다.',
    ],
    commands: [
      'kafka-consumer-groups.sh --bootstrap-server kafka-1:19092 --describe --group <g>',
      'kafka-consumer-groups.sh --bootstrap-server kafka-1:19092 --group <g> --reset-offsets --to-earliest --topic <t> --dry-run',
      'kafka-consumer-groups.sh --bootstrap-server kafka-1:19092 --group <g> --reset-offsets --shift-by -5 --topic <t> --execute',
    ],
  },
}

export default lesson
