import type { Lesson } from '../types'

const T = 'docker exec kafka-1 /opt/kafka/bin'
const BS = '--bootstrap-server kafka-1:19092'
const OFF = '--formatter-property print.offset=true'

const DELETE_JSON = `{
  "version": 1,
  "partitions": [
    { "topic": "ledger", "partition": 0, "offset": 5 }
  ]
}
`

const lesson: Lesson = {
  id: 'kafka-lab-05-offsets',
  category: 'kafka-lab',
  order: 5,
  section: 'Part2. 토픽과 메시지',
  title: '오프셋과 처음부터 읽기',
  subtitle: '파티션 로그의 시작과 끝 오프셋을 조회하고, 처음부터, 끝부터, 원하는 오프셋부터 읽어 본 뒤 로그 시작점을 옮겨 본다',
  related: ['kafka-partition-offset', 'kafka-retention', 'kafka-produce-consume'],
  lab: {
    prerequisites: ['2장의 3브로커 클러스터가 떠 있을 것', 'Apache Kafka 4.4.0 (apache/kafka:4.4.0)', '실습 폴더 ~/kafka-lab/05-offsets'],
    cleanup: [`${T}/kafka-topics.sh ${BS} --delete --if-exists --topic ledger`],
  },
  intro: {
    problem: '큐처럼 꺼내면 사라지는 시스템에서는 장애 뒤에 다시 읽거나, 새 서비스가 지난 데이터를 처음부터 훑을 수 없다.',
    why: [
      '카프카 파티션은 지워지지 않는 로그다. 레코드마다 0부터 1씩 늘어나는 오프셋이 붙고, 컨슈머는 읽을 위치(오프셋)를 스스로 정한다. 같은 레코드를 몇 번이든, 누구든 다시 읽을 수 있다.',
      '로그의 앞쪽 경계는 로그 시작 오프셋(log start offset), 뒤쪽 경계는 로그 끝 오프셋(log end offset, 다음에 쓰일 위치)이다. 리텐션이나 레코드 삭제가 일어나면 시작 오프셋이 앞으로 움직인다.',
      'Apache Kafka 4.4.0의 kafka-console-consumer, kafka-get-offsets, kafka-delete-records로 실습한다.',
    ],
    goals: ['kafka-get-offsets로 시작과 끝 오프셋을 본다', '기본값(latest)과 --from-beginning의 차이를 본다', '--partition과 --offset으로 원하는 위치부터 읽는다', 'kafka-delete-records로 로그 시작점을 옮긴다'],
  },
  nodes: [
    { id: 'mac', label: '내 맥', kind: 'client', x: 110, y: 90, sublabel: 'docker exec' },
    { id: 'producer', label: '콘솔 프로듀서', kind: 'producer', x: 120, y: 300, w: 180, status: 'hidden' },
    { id: 'part', label: 'ledger-0', kind: 'partition', x: 500, y: 300, w: 540, sublabel: '시작 0 · 끝 0', status: 'hidden', items: [] },
    { id: 'consumer', label: '콘솔 컨슈머', kind: 'consumer', x: 880, y: 300, w: 180, sublabel: 'latest', status: 'hidden' },
    { id: 'tool', label: 'get-offsets', kind: 'client', x: 500, y: 500, w: 240, sublabel: 'ListOffsets', status: 'hidden' },
    { id: 'leader', label: '리더 브로커', kind: 'broker', x: 500, y: 100, w: 240, sublabel: 'ledger-0 리더', status: 'leader' },
  ],
  edges: [
    { id: 'producer-part', from: 'producer', to: 'part', hidden: true },
    { id: 'part-consumer', from: 'part', to: 'consumer', hidden: true },
    { id: 'tool-part', from: 'tool', to: 'part', dashed: true, hidden: true },
    { id: 'leader-part', from: 'leader', to: 'part', dashed: true },
  ],
  steps: [
    {
      id: 'produce',
      title: '레코드 10개 쌓기',
      detail: [
        '파티션이 하나인 토픽 ledger를 만들어 오프셋이 한 줄로 이어지게 한다. seq로 msg-1부터 msg-10까지 만들어 보낸다.',
        '첫 레코드가 오프셋 0, 마지막이 9다. 로그 끝 오프셋은 다음에 쓰일 위치라 10이다.',
      ],
      lab: {
        commands: [
          { cmd: 'mkdir -p ~/kafka-lab/05-offsets && cd ~/kafka-lab/05-offsets', note: '실습 폴더로 이동한다' },
          { cmd: `${T}/kafka-topics.sh ${BS} --create --topic ledger --partitions 1`, output: 'Created topic ledger.' },
          { cmd: "seq 1 10 | sed 's/^/msg-/' | docker exec -i kafka-1 /opt/kafka/bin/kafka-console-producer.sh --bootstrap-server kafka-1:19092 --topic ledger", note: 'msg-1부터 msg-10까지 열 줄을 보낸다' },
        ],
        check: '오류 없이 끝나면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'mac', to: 'producer', kind: 'command', label: 'seq | sed', description: 'msg-1부터 msg-10까지 열 줄이 콘솔 프로듀서의 표준 입력으로 들어간다', apply: { nodes: { producer: { status: 'running' } } } },
        { id: 'e2', time: '0.1s', from: 'producer', to: 'leader', kind: 'message', label: 'Produce 10건', description: '프로듀서가 열 줄을 배치로 묶어 ledger-0의 리더 브로커에 보낸다' },
        { id: 'e3', time: '0.11s', from: 'leader', to: 'part', kind: 'data', label: 'append #0–#9', description: '리더가 로그 끝에 이어 붙인다. 오프셋 0부터 9까지 붙고 끝 오프셋은 10이 된다', apply: { nodes: { part: { status: 'idle', sublabel: '시작 0 · 끝 10', items: [{ id: 'a', label: '#0–#4 msg-1~5' }, { id: 'b', label: '#5–#9 msg-6~10', tone: 'new' }] } }, edges: { 'producer-part': { hidden: false } } } },
      ],
    },
    {
      id: 'get-offsets',
      title: '시작과 끝 오프셋 조회',
      detail: [
        'kafka-get-offsets는 파티션마다 오프셋 하나를 토픽:파티션:오프셋 형식으로 찍는다. --time을 주지 않으면 latest, 곧 로그 끝 오프셋이다.',
        '--time earliest(-2)는 로그 시작 오프셋, 밀리초 타임스탬프를 주면 그 시각 이후 첫 레코드의 오프셋이다. 두 값의 차이가 지금 파티션에 남아 있는 레코드 수다.',
      ],
      lab: {
        commands: [
          { cmd: `${T}/kafka-get-offsets.sh ${BS} --topic ledger`, output: 'ledger:0:10' },
          { cmd: `${T}/kafka-get-offsets.sh ${BS} --topic ledger --time earliest`, output: 'ledger:0:0' },
        ],
        check: '끝 오프셋 10, 시작 오프셋 0이면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'tool', to: 'leader', kind: 'request', label: 'ListOffsets latest', description: '리더 브로커에 끝 오프셋을 묻는다', apply: { nodes: { tool: { status: 'idle' } }, edges: { 'tool-part': { hidden: false } } } },
        { id: 'e2', time: '0.01s', from: 'leader', to: 'tool', kind: 'response', label: 'ledger:0:10', description: '다음에 쓰일 위치 10을 돌려준다' },
        { id: 'e3', time: '1s', from: 'tool', to: 'leader', kind: 'request', label: 'ListOffsets earliest', description: '이번에는 --time earliest로 시작 오프셋을 묻는다' },
        { id: 'e4', time: '1.01s', from: 'leader', to: 'tool', kind: 'response', label: 'ledger:0:0', description: '시작 0을 돌려준다. 두 값의 차이 10이 남은 레코드 수다', apply: { nodes: { tool: { sublabel: '시작 0 · 끝 10' } } } },
      ],
    },
    {
      id: 'from-beginning',
      title: '끝부터, 처음부터',
      detail: [
        '저장된 위치가 없는 컨슈머는 auto.offset.reset을 따른다. 기본값은 latest라 지금 이후에 들어오는 레코드만 읽는다. 이미 있는 10개는 건너뛴다. --timeout-ms를 주면 그동안 아무것도 오지 않을 때 끝난다.',
        '--from-beginning은 auto.offset.reset=earliest와 같다. 로그 시작 오프셋부터 읽는다. print.offset을 켜면 오프셋이 앞에 붙는다.',
      ],
      lab: {
        commands: [
          {
            cmd: `${T}/kafka-console-consumer.sh ${BS} --topic ledger --timeout-ms 5000`,
            note: '5초 동안 새 레코드가 없어 아무것도 읽지 않고 TimeoutException 로그와 함께 끝난다. 첫 줄 KIP-848 안내는 오류가 아니다',
            output: 'The consumer rebalance protocol (KIP-848) is production-ready! Set group.protocol=consumer to try it out. See https://kafka.apache.org/documentation/#consumer_rebalance_protocol\n[2026-12-18 06:40:14,188] ERROR Error processing message, terminating consumer process:  (org.apache.kafka.tools.consumer.ConsoleConsumer)\norg.apache.kafka.common.errors.TimeoutException\nProcessed a total of 0 messages',
          },
          { cmd: `${T}/kafka-console-consumer.sh ${BS} --topic ledger --from-beginning --max-messages 3 ${OFF}`, output: 'Offset:0\tmsg-1\nOffset:1\tmsg-2\nOffset:2\tmsg-3\nProcessed a total of 3 messages' },
        ],
        check: '첫 명령은 Processed a total of 0 messages로, 둘째는 Offset:0부터 세 줄로 끝나면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'consumer', to: 'part', kind: 'request', label: 'latest = 10', description: '저장된 위치가 없어 끝 오프셋 10부터 기다린다. 기존 레코드는 읽지 않는다', apply: { nodes: { consumer: { status: 'running', sublabel: 'latest · 위치 10' } }, edges: { 'part-consumer': { hidden: false } } } },
        { id: 'e2', time: '5s', from: 'consumer', to: 'consumer', kind: 'control', label: 'timeout', description: '5초 동안 새 레코드가 없어 끝난다' },
        { id: 'e3', time: '6s', from: 'part', to: 'consumer', kind: 'message', label: '#0 · #1 · #2', description: '--from-beginning이라 시작 오프셋 0부터 세 개를 읽는다', apply: { nodes: { consumer: { sublabel: 'earliest · 위치 0' } } } },
      ],
    },
    {
      id: 'seek',
      title: '원하는 오프셋부터',
      detail: [
        '--partition과 --offset을 함께 주면 그룹 없이 그 위치로 바로 이동(seek)해 읽는다. 오프셋 7부터 읽으면 msg-8, msg-9, msg-10이 나온다.',
        '--offset에는 숫자 외에 earliest와 latest도 쓸 수 있다. 장애 뒤 특정 레코드부터 다시 처리하거나, 문제 레코드를 확인할 때 쓰는 방법이다.',
      ],
      lab: {
        commands: [
          { cmd: `${T}/kafka-console-consumer.sh ${BS} --topic ledger --partition 0 --offset 7 --max-messages 3 ${OFF}`, output: 'Offset:7\tmsg-8\nOffset:8\tmsg-9\nOffset:9\tmsg-10\nProcessed a total of 3 messages' },
        ],
        check: 'Offset:7 msg-8부터 세 줄이 나오면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'consumer', to: 'consumer', kind: 'control', label: 'seek 7', description: '그룹 없이 파티션 0을 직접 배정받고, 읽을 위치를 오프셋 7로 정한다', apply: { nodes: { consumer: { sublabel: 'seek · 위치 7' } } } },
        { id: 'e2', time: '0.01s', from: 'consumer', to: 'leader', kind: 'request', label: 'Fetch offset=7', description: '리더 브로커에 오프셋 7부터 달라고 Fetch 요청을 보낸다' },
        { id: 'e3', time: '0.02s', from: 'part', to: 'consumer', kind: 'message', label: '#7 · #8 · #9', description: '리더가 ledger-0의 오프셋 7부터 돌려준다. msg-8부터 msg-10까지 읽는다' },
      ],
    },
    {
      id: 'delete-records',
      title: '로그 시작점 옮기기',
      detail: [
        'kafka-delete-records는 지정한 오프셋 앞의 레코드를 지우고 로그 시작 오프셋(low watermark)을 그 위치로 옮긴다. 리텐션이 시간이 지나 오래된 세그먼트를 지울 때 일어나는 일과 같은 효과다.',
        '시작 오프셋이 5가 되면 오프셋 0~4는 더는 읽을 수 없다. --from-beginning도 이제 5부터 읽는다. 오프셋은 다시 매겨지지 않는다. msg-6은 여전히 오프셋 5다.',
      ],
      note: '레코드 삭제는 되돌릴 수 없다. 운영에서는 잘못 들어간 데이터를 정리할 때처럼 꼭 필요할 때만 쓴다.',
      lab: {
        files: [{ path: 'delete-records.json', lang: 'json', content: DELETE_JSON }],
        commands: [
          { cmd: 'docker cp delete-records.json kafka-1:/tmp/delete-records.json', note: '위 파일을 컨테이너 안으로 복사한다' },
          { cmd: `${T}/kafka-delete-records.sh ${BS} --offset-json-file /tmp/delete-records.json`, output: 'Executing records delete operation\nRecords delete operation completed:\npartition: ledger-0\tlow_watermark: 5' },
          { cmd: `${T}/kafka-get-offsets.sh ${BS} --topic ledger --time earliest`, output: 'ledger:0:5' },
          { cmd: `${T}/kafka-console-consumer.sh ${BS} --topic ledger --from-beginning --max-messages 2 ${OFF}`, output: 'Offset:5\tmsg-6\nOffset:6\tmsg-7\nProcessed a total of 2 messages' },
        ],
        check: '시작 오프셋이 5가 되고 --from-beginning이 Offset:5 msg-6부터 읽으면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'mac', to: 'leader', kind: 'request', label: 'DeleteRecords', description: '오프셋 5 앞을 지워 달라고 리더에 요청한다' },
        { id: 'e2', time: '0.02s', from: 'leader', to: 'part', kind: 'control', label: 'low watermark 5', description: '로그 시작 오프셋이 5로 옮겨지고 0~4는 읽을 수 없게 된다', apply: { nodes: { part: { sublabel: '시작 5 · 끝 10', items: [{ id: 'a', label: '#0–#4 삭제됨', tone: 'expired' }, { id: 'b', label: '#5–#9 msg-6~10' }] } } } },
        { id: 'e3', time: '1s', from: 'part', to: 'consumer', kind: 'message', label: '#5 · #6', description: '--from-beginning도 이제 오프셋 5부터 읽는다', apply: { nodes: { consumer: { sublabel: 'earliest · 위치 5' } } } },
      ],
    },
  ],
  summary: {
    points: [
      '파티션의 레코드마다 0부터 늘어나는 오프셋이 붙고, 지워져도 다시 매겨지지 않는다.',
      '로그 끝 오프셋은 다음에 쓰일 위치, 로그 시작 오프셋은 지금 읽을 수 있는 첫 위치다.',
      '저장된 위치가 없는 컨슈머는 auto.offset.reset(기본 latest)을 따르고, --from-beginning은 earliest다.',
      '--partition과 --offset으로 원하는 위치에서 바로 읽을 수 있다.',
      'delete-records나 리텐션은 로그 시작 오프셋을 앞으로 옮긴다.',
    ],
    commands: [
      'kafka-get-offsets.sh --bootstrap-server kafka-1:19092 --topic <t> --time earliest',
      'kafka-console-consumer.sh --bootstrap-server kafka-1:19092 --topic <t> --partition 0 --offset <n>',
      'kafka-delete-records.sh --bootstrap-server kafka-1:19092 --offset-json-file <file>',
    ],
  },
}

export default lesson
