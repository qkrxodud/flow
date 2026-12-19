import type { Lesson } from '../types'

const T = 'docker exec kafka-1 /opt/kafka/bin'
const BS = '--bootstrap-server kafka-1:19092'
const WORKER = 'docker exec -it kafka-1 /opt/kafka/bin/kafka-console-consumer.sh --bootstrap-server kafka-1:19092 --topic tasks --group workers --formatter-property print.partition=true'
const CID = 'console-consumer-3f2a9c1e-5b7d-4e0a-9c2f-1a2b3c4d5e6f'

const lesson: Lesson = {
  id: 'kafka-lab-06-consumer-groups',
  category: 'kafka-lab',
  order: 6,
  section: 'Part2. 토픽과 메시지',
  title: '컨슈머 그룹과 리밸런싱',
  subtitle: '같은 그룹의 컨슈머를 하나씩 늘리고 줄이며, 그룹 코디네이터가 파티션을 다시 나누는 과정과 파티션보다 많은 컨슈머가 노는 모습을 본다',
  related: ['kafka-consumer-group', 'kafka-partition-offset', 'kafka-consumer-lag'],
  lab: {
    prerequisites: ['2장의 3브로커 클러스터가 떠 있을 것', 'Apache Kafka 4.4.0 (apache/kafka:4.4.0)', '터미널 탭 5개 (탭 1·3·4·5에 컨슈머를 하나씩 띄우고, 탭 2에서 확인 명령을 친다)', '실습 폴더 ~/kafka-lab/06-consumer-groups'],
    cleanup: ['# 컨슈머를 띄운 탭은 모두 Ctrl+C로 끝낸다', `${T}/kafka-consumer-groups.sh ${BS} --delete --group workers`, `${T}/kafka-topics.sh ${BS} --delete --if-exists --topic tasks`],
  },
  intro: {
    problem: '컨슈머 하나로는 처리량이 모자라 여러 대를 띄우면, 같은 레코드를 둘이 함께 처리하거나 아무도 처리하지 않는 레코드가 생기지 않게 누군가 파티션을 나눠 줘야 한다. 컨슈머가 죽거나 늘 때마다 다시 나눠야 한다.',
    why: [
      '같은 group.id를 쓰는 컨슈머들은 한 그룹이 된다. 브로커 하나가 그 그룹의 코디네이터를 맡아 멤버를 관리하고, 그룹 안에서 파티션 하나는 컨슈머 하나에게만 배정된다. 멤버가 들어오거나 나가면 배정을 다시 나눈다(리밸런스).',
      'Kafka 4.4.0 클라이언트의 group.protocol 기본값은 classic이다. 멤버가 JoinGroup과 SyncGroup으로 참여하고, 리더 멤버가 배정을 계산한다. KIP-848의 새 프로토콜(group.protocol=consumer)은 4.0부터 정식이고, 브로커가 배정을 계산해 멤버마다 점진적으로 바꾼다. 이 장은 기본값 classic으로 실습한다.',
      'Apache Kafka 4.4.0의 kafka-console-consumer와 kafka-consumer-groups로 실습한다.',
    ],
    goals: ['--group으로 같은 그룹의 컨슈머를 띄운다', 'kafka-consumer-groups --describe로 파티션 배정을 본다', '컨슈머를 늘리면 리밸런스로 파티션이 다시 나뉜다', '파티션보다 많은 컨슈머는 배정을 받지 못한다', '컨슈머가 나가면 남은 멤버끼리 배정을 다시 나눈다'],
  },
  nodes: [
    { id: 'grp', label: '그룹 workers', kind: 'group', x: 700, y: 390, w: 520, h: 380, sublabel: 'classic 프로토콜', status: 'hidden' },
    { id: 'mac', label: '내 맥', kind: 'client', x: 110, y: 90, sublabel: '터미널 탭 5개' },
    { id: 'coord', label: '그룹 코디네이터', kind: 'broker', x: 430, y: 100, w: 220, sublabel: '브로커 하나', status: 'hidden' },
    { id: 'topic', label: '토픽 tasks', kind: 'topic', x: 200, y: 390, w: 260, sublabel: '파티션 3', status: 'hidden', items: [] },
    { id: 'c1', label: '컨슈머 1', kind: 'consumer', x: 580, y: 300, w: 200, status: 'hidden', items: [] },
    { id: 'c2', label: '컨슈머 2', kind: 'consumer', x: 830, y: 300, w: 200, status: 'hidden', items: [] },
    { id: 'c3', label: '컨슈머 3', kind: 'consumer', x: 580, y: 475, w: 200, status: 'hidden', items: [] },
    { id: 'c4', label: '컨슈머 4', kind: 'consumer', x: 830, y: 475, w: 200, status: 'hidden', items: [] },
  ],
  edges: [
    { id: 'coord-grp', from: 'coord', to: 'grp', label: 'JoinGroup · SyncGroup', dashed: true, hidden: true },
    { id: 'topic-c1', from: 'topic', to: 'c1', hidden: true },
    { id: 'topic-c2', from: 'topic', to: 'c2', hidden: true },
    { id: 'topic-c3', from: 'topic', to: 'c3', hidden: true },
    { id: 'topic-c4', from: 'topic', to: 'c4', hidden: true },
  ],
  steps: [
    {
      id: 'one',
      title: '컨슈머 하나로 시작',
      detail: [
        '파티션이 셋인 토픽 tasks를 만들고, 첫 터미널 탭에서 그룹 workers의 컨슈머를 띄운다. --group을 주면 콘솔 컨슈머도 오프셋을 자동 커밋하는 그룹 멤버가 된다.',
        '멤버가 하나뿐이라 코디네이터는 파티션 셋을 모두 이 컨슈머에게 배정한다. 이 탭은 열어 둔다.',
      ],
      lab: {
        commands: [
          { cmd: 'mkdir -p ~/kafka-lab/06-consumer-groups && cd ~/kafka-lab/06-consumer-groups', note: '실습 폴더로 이동한다' },
          { cmd: `${T}/kafka-topics.sh ${BS} --create --topic tasks --partitions 3`, output: 'Created topic tasks.' },
          { cmd: WORKER, note: '탭 1에서 실행하고 열어 둔다. 새 레코드를 기다리며 아무것도 출력하지 않는다. 시작할 때 stderr에 KIP-848 안내(The consumer rebalance protocol (KIP-848) is production-ready! ...)가 한 줄 찍히는데, 오류가 아니다' },
        ],
        check: '탭 1의 컨슈머가 오류 없이 대기 상태로 있으면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'mac', to: 'topic', kind: 'command', label: 'create tasks', description: '파티션이 셋인 토픽을 만든다', apply: { nodes: { topic: { status: 'idle', items: [{ id: 'p0', label: 'P0' }, { id: 'p1', label: 'P1' }, { id: 'p2', label: 'P2' }] } } } },
        { id: 'e2', time: '2s', from: 'c1', to: 'coord', kind: 'request', label: 'JoinGroup', description: '컨슈머 1이 그룹 workers의 코디네이터를 찾아 참여한다', apply: { nodes: { grp: { status: 'idle' }, coord: { status: 'running' }, c1: { status: 'running' } }, edges: { 'coord-grp': { hidden: false } } } },
        { id: 'e3', time: '2.1s', from: 'coord', to: 'c1', kind: 'control', label: 'P0 · P1 · P2', description: '멤버가 하나라 세 파티션이 모두 컨슈머 1에게 간다', apply: { nodes: { c1: { items: [{ id: 'a', label: 'P0 · P1 · P2' }] } }, edges: { 'topic-c1': { hidden: false } } } },
      ],
    },
    {
      id: 'describe',
      title: '배정 확인하기',
      detail: [
        '다른 탭에서 kafka-consumer-groups --describe를 실행한다. 파티션마다 CURRENT-OFFSET(그룹이 커밋한 위치), LOG-END-OFFSET, LAG, 그리고 그 파티션을 맡은 CONSUMER-ID가 나온다. 아직 아무것도 읽지 않아 커밋 오프셋이 없으면 -로 나온다.',
        '--members는 멤버 단위로, --state는 그룹 단위로 보여 준다. ASSIGNMENT-STRATEGY의 range는 classic 프로토콜의 기본 배정 방식(RangeAssignor)이다. COORDINATOR는 그룹 이름의 해시로 정해진 __consumer_offsets 파티션의 리더 브로커다.',
      ],
      lab: {
        commands: [
          {
            cmd: `${T}/kafka-consumer-groups.sh ${BS} --describe --group workers --members`,
            note: '탭 2에서 실행한다. CONSUMER-ID와 HOST는 실행마다 다르다. HOST의 IP는 도커 네트워크 대역에 따라 다르다',
            output: `GROUP           CONSUMER-ID                                           HOST            CLIENT-ID        #PARTITIONS\nworkers         ${CID} /172.18.0.2     console-consumer 3`,
          },
          {
            cmd: `${T}/kafka-consumer-groups.sh ${BS} --describe --group workers --state`,
            note: '코디네이터 브로커는 실행마다 다를 수 있다',
            output: 'GROUP           COORDINATOR (ID)          ASSIGNMENT-STRATEGY  STATE                #MEMBERS\nworkers         kafka-2:19092  (2)        range                Stable               1',
          },
        ],
        check: '#PARTITIONS가 3이고 STATE가 Stable, #MEMBERS가 1이면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'mac', to: 'coord', kind: 'request', label: 'DescribeGroups', description: '그룹의 멤버와 배정을 코디네이터에 묻는다' },
        { id: 'e2', time: '0.01s', from: 'coord', to: 'mac', kind: 'response', label: 'Stable · 1명', description: '멤버 하나가 파티션 셋을 맡은 안정 상태다', apply: { nodes: { grp: { sublabel: 'Stable · range · 1명' } } } },
      ],
    },
    {
      id: 'two',
      title: '둘째 컨슈머와 리밸런스',
      detail: [
        '탭 3에서 같은 명령으로 컨슈머를 하나 더 띄운다. 새 멤버가 JoinGroup을 보내면 코디네이터가 리밸런스를 시작한다. 기존 멤버도 다시 참여하고, 리더 멤버가 배정을 계산해 SyncGroup으로 돌려준다.',
        'range 배정은 파티션 셋을 둘에게 2개, 1개로 나눈다. 리밸런스 동안 그룹 상태는 PreparingRebalance, CompletingRebalance를 거쳐 다시 Stable이 된다.',
        '레코드를 몇 개 보내 보면, 파티션에 따라 탭 1이나 탭 3 중 한쪽에만 찍힌다. 그룹 안에서 레코드 하나는 한 컨슈머만 받는다.',
      ],
      lab: {
        commands: [
          { cmd: WORKER, note: '탭 3에서 실행하고 열어 둔다' },
          {
            cmd: `${T}/kafka-consumer-groups.sh ${BS} --describe --group workers --members`,
            note: '탭 2에서 실행한다. 두 멤버의 #PARTITIONS가 2와 1이다. 어느 멤버가 2개를 받는지는 CONSUMER-ID 순서로 정해진다',
            output: `GROUP           CONSUMER-ID                                           HOST            CLIENT-ID        #PARTITIONS\nworkers         console-consumer-36e5b963-6c99-45e0-92c7-186959227783 /172.18.0.2     console-consumer 2\nworkers         console-consumer-db132a5f-390e-434f-8134-7c9705bb2187 /172.18.0.2     console-consumer 1`,
          },
          {
            cmd: "printf 'a:1\\nb:2\\nc:3\\nd:4\\ne:5\\nf:6\\n' | docker exec -i kafka-1 /opt/kafka/bin/kafka-console-producer.sh --bootstrap-server kafka-1:19092 --topic tasks --reader-property parse.key=true --reader-property key.separator=:",
            note: '탭 2에서 키가 다른 레코드 여섯 개를 보낸다. 성공하면 아무것도 출력하지 않는다. 탭 1과 탭 3에 아래처럼 나뉘어 찍힌다(어느 탭이 어느 파티션을 맡는지는 배정에 따라 다르다)',
            output: '# 탭 1 (P0 · P1 담당)\nPartition:0\t6\nPartition:1\t1\nPartition:1\t3\n# 탭 3 (P2 담당)\nPartition:2\t2\nPartition:2\t4\nPartition:2\t5',
          },
        ],
        check: '--members에 멤버가 둘이고 #PARTITIONS 합이 3이면 된다. 같은 레코드가 두 탭에 함께 찍히지 않으면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'c2', to: 'coord', kind: 'request', label: 'JoinGroup', description: '컨슈머 2가 참여해 리밸런스가 시작된다', apply: { nodes: { c2: { status: 'running' }, grp: { sublabel: 'PreparingRebalance' } } } },
        { id: 'e2', time: '0.1s', from: 'c1', to: 'coord', kind: 'request', label: 'rejoin', description: '기존 멤버 컨슈머 1도 다시 참여한다' },
        {
          id: 'e3',
          time: '0.2s',
          from: 'coord',
          to: 'grp',
          kind: 'control',
          label: 'SyncGroup',
          description: '리더 멤버가 계산한 배정을 나눠 준다. 2개와 1개다',
          apply: { nodes: { grp: { sublabel: 'Stable · range · 2명' }, c1: { items: [{ id: 'a', label: 'P0 · P1' }] }, c2: { items: [{ id: 'a', label: 'P2', tone: 'new' }] } }, edges: { 'topic-c2': { hidden: false } } },
        },
        { id: 'e4', time: '5s', from: 'topic', to: 'c2', kind: 'message', label: 'P2 레코드', description: 'P2로 간 레코드는 컨슈머 2만 받는다' },
      ],
    },
    {
      id: 'four',
      title: '파티션보다 많은 컨슈머',
      detail: [
        '탭 4와 탭 5에서 컨슈머를 둘 더 띄운다. 멤버가 넷이 되지만 파티션은 셋뿐이다. 파티션 하나는 그룹 안에서 한 멤버에게만 배정되므로, 한 멤버는 아무 파티션도 받지 못하고 논다.',
        'range 배정은 멤버를 CONSUMER-ID 순서로 줄 세워 앞에서부터 파티션을 준다. 그래서 노는 멤버는 늦게 들어온 멤버가 아니라 ID가 가장 뒤에 오는 멤버다.',
        '노는 멤버는 다른 멤버가 나갈 때를 대비한 대기 인원일 뿐이다. 처리량을 늘리려면 파티션 수를 늘려야 한다.',
      ],
      note: '그룹 하나의 병렬도 상한은 토픽의 파티션 수다.',
      lab: {
        commands: [
          { cmd: WORKER, note: '탭 4에서 실행하고 열어 둔다' },
          { cmd: WORKER, note: '탭 5에서 실행하고 열어 둔다' },
          {
            cmd: `${T}/kafka-consumer-groups.sh ${BS} --describe --group workers --members`,
            note: '탭 2에서 실행한다. 한 멤버의 #PARTITIONS가 0이다. 꼭 마지막에 띄운 멤버가 노는 것은 아니다',
            output: `GROUP           CONSUMER-ID                                           HOST            CLIENT-ID        #PARTITIONS\nworkers         console-consumer-ba3c607c-ff88-4c49-a4a0-4e712f0dbfcf /172.18.0.2     console-consumer 1\nworkers         console-consumer-db132a5f-390e-434f-8134-7c9705bb2187 /172.18.0.2     console-consumer 0\nworkers         console-consumer-36e5b963-6c99-45e0-92c7-186959227783 /172.18.0.2     console-consumer 1\nworkers         console-consumer-bce94b29-6da9-4733-b2ab-a07fb1125d8d /172.18.0.2     console-consumer 1`,
          },
        ],
        check: '멤버가 넷이고, #PARTITIONS가 1, 1, 1, 0이면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'c3', to: 'coord', kind: 'request', label: 'JoinGroup ×2', description: '컨슈머 3과 4가 참여해 다시 리밸런스가 일어난다', apply: { nodes: { c3: { status: 'running' }, c4: { status: 'running' } } } },
        {
          id: 'e2',
          time: '0.2s',
          from: 'coord',
          to: 'grp',
          kind: 'control',
          label: '1 · 1 · 1 · 0',
          description: '파티션 셋을 하나씩 나누고, ID 순서가 가장 뒤인 멤버(예: 컨슈머 4)는 받지 못한다',
          apply: {
            nodes: { grp: { sublabel: 'Stable · range · 4명' }, c1: { items: [{ id: 'a', label: 'P0' }] }, c2: { items: [{ id: 'a', label: 'P1' }] }, c3: { items: [{ id: 'a', label: 'P2', tone: 'new' }] }, c4: { sublabel: '유휴', items: [{ id: 'a', label: '배정 없음', tone: 'warn' }] } },
            edges: { 'topic-c3': { hidden: false } },
          },
        },
      ],
    },
    {
      id: 'leave',
      title: '컨슈머가 나가면',
      detail: [
        '탭 1의 컨슈머를 Ctrl+C로 끝낸다. 정상 종료하는 컨슈머는 LeaveGroup을 보내므로 코디네이터가 곧바로 리밸런스를 연다.',
        'classic 프로토콜의 range 배정은 점진적이지 않다(eager). 남은 멤버가 모두 기존 배정을 내려놓고, 리더 멤버가 처음부터 다시 계산해 셋이 하나씩 갖는다. 놀던 멤버가 꼭 빈 파티션을 받는 것은 아니다.',
        '프로세스가 갑자기 죽어 LeaveGroup을 못 보내면, 코디네이터는 하트비트가 session.timeout.ms(기본 45초) 동안 오지 않을 때 그 멤버를 내보낸다. 그동안 그 멤버의 파티션은 아무도 읽지 않는다.',
      ],
      lab: {
        commands: [
          { cmd: '# 탭 1에서 Ctrl+C', note: '컨슈머 1을 정상 종료한다' },
          {
            cmd: `${T}/kafka-consumer-groups.sh ${BS} --describe --group workers --members`,
            note: '탭 2에서 실행한다. 멤버 셋이 파티션을 하나씩 갖는다',
            output: `GROUP           CONSUMER-ID                                           HOST            CLIENT-ID        #PARTITIONS\nworkers         console-consumer-ba3c607c-ff88-4c49-a4a0-4e712f0dbfcf /172.18.0.2     console-consumer 1\nworkers         console-consumer-db132a5f-390e-434f-8134-7c9705bb2187 /172.18.0.2     console-consumer 1\nworkers         console-consumer-bce94b29-6da9-4733-b2ab-a07fb1125d8d /172.18.0.2     console-consumer 1`,
          },
          { cmd: `${T}/kafka-consumer-groups.sh ${BS} --describe --group workers --state`, output: 'GROUP           COORDINATOR (ID)          ASSIGNMENT-STRATEGY  STATE                #MEMBERS\nworkers         kafka-2:19092  (2)        range                Stable               3' },
        ],
        check: '#MEMBERS가 3이고 세 멤버의 #PARTITIONS가 모두 1이면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'c1', to: 'coord', kind: 'request', label: 'LeaveGroup', description: '컨슈머 1이 정상 종료하며 그룹을 떠난다', apply: { nodes: { c1: { status: 'stopped', items: [] } }, edges: { 'topic-c1': { hidden: true } } } },
        {
          id: 'e2',
          time: '0.2s',
          from: 'coord',
          to: 'grp',
          kind: 'control',
          label: '재배정',
          description: '모든 배정을 다시 계산해 남은 셋이 하나씩 갖는다. 누가 어느 파티션을 받을지는 ID 순서에 달렸다',
          apply: { nodes: { grp: { sublabel: 'Stable · range · 3명' }, c2: { items: [{ id: 'a', label: 'P0', tone: 'new' }] }, c3: { items: [{ id: 'a', label: 'P1', tone: 'new' }] }, c4: { sublabel: '', items: [{ id: 'a', label: 'P2', tone: 'new' }] } }, edges: { 'topic-c4': { hidden: false } } },
        },
      ],
    },
  ],
  summary: {
    points: [
      '같은 group.id의 컨슈머들은 파티션을 나눠 맡고, 파티션 하나는 그룹 안에서 한 멤버에게만 간다.',
      '멤버가 들어오거나 나가면 코디네이터가 리밸런스를 열어 배정을 다시 나눈다.',
      '파티션보다 멤버가 많으면 남는 멤버는 논다. 병렬도의 상한은 파티션 수다.',
      'Kafka 4.4.0 클라이언트의 기본은 classic 프로토콜이고, group.protocol=consumer로 KIP-848 프로토콜을 쓸 수 있다.',
      '정상 종료는 LeaveGroup으로 바로, 갑작스러운 종료는 session.timeout.ms(기본 45초) 뒤에 리밸런스된다.',
    ],
    commands: [
      'kafka-console-consumer.sh --bootstrap-server kafka-1:19092 --topic <t> --group <g>',
      'kafka-consumer-groups.sh --bootstrap-server kafka-1:19092 --describe --group <g> --members',
      'kafka-consumer-groups.sh --bootstrap-server kafka-1:19092 --describe --group <g> --state',
    ],
  },
}

export default lesson
