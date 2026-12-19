import type { Lesson, NodeItem } from '../types'

const T = 'docker exec kafka-1 /opt/kafka/bin'
const BS = '--bootstrap-server kafka-1:19092'
const LOG = '/tmp/kraft-combined-logs/tx-demo-0/00000000000000000000.log'

const TX_PY = `import sys
from confluent_kafka import Producer

mode = sys.argv[1] if len(sys.argv) > 1 else "commit"

p = Producer({
    "bootstrap.servers": "localhost:29092",
    "transactional.id": "tx-lab",
})

p.init_transactions()          # PID와 epoch를 받고, 같은 id의 옛 트랜잭션을 정리한다
p.begin_transaction()
for i in range(3):
    p.produce("tx-demo", value=f"{mode}-{i}")

if mode == "commit":
    p.commit_transaction()     # 보내지 않은 레코드를 flush한 뒤 COMMIT
else:
    p.flush()                  # 레코드를 브로커에 실제로 쓴 다음
    p.abort_transaction()      # ABORT 마커로 무효 처리한다
print(f"{mode} done")
`

const recs = (...xs: [string, string, NodeItem['tone']?][]): NodeItem[] => xs.map(([id, label, tone]) => ({ id, label, tone }))

const lesson: Lesson = {
  id: 'kafka-lab-11-idempotence-transactions',
  category: 'kafka-lab',
  order: 11,
  section: 'Part3. 신뢰성',
  title: '멱등 프로듀서와 트랜잭션',
  subtitle: '배치 헤더의 producerId와 시퀀스를 열어 보고, Python 트랜잭션 프로듀서로 커밋과 중단을 일으켜 read_committed가 거르는 것을 확인한다',
  related: ['kafka-idempotence-transactions', 'kafka-delivery-semantics', 'kafka-acks'],
  lab: {
    prerequisites: [
      '2장의 3브로커 클러스터 kafka-lab이 떠 있을 것 (apache/kafka:4.4.0)',
      '맥의 python3 3.9 이상 (Xcode Command Line Tools의 python3 또는 brew install python@3.13)',
      '실습 폴더 ~/kafka-lab/11-idempotence-transactions',
    ],
    cleanup: [`${T}/kafka-topics.sh ${BS} --delete --topic tx-demo`, 'rm -rf ~/kafka-lab/11-idempotence-transactions/.venv'],
  },
  intro: {
    problem: '프로듀서가 응답을 못 받아 재시도하면 같은 레코드가 두 번 쓰일 수 있다. 여러 파티션에 나눠 쓰다 중간에 죽으면 일부만 남아, 읽는 쪽은 반쪽짜리 결과를 본다.',
    why: [
      '멱등 프로듀서는 프로듀서 ID(PID)와 epoch를 받고, 파티션마다 배치에 시퀀스 번호를 붙인다. 브로커는 이미 받은 시퀀스를 다시 쓰지 않는다. 카프카 3.0부터 enable.idempotence=true와 acks=all이 기본값이다.',
      '트랜잭션은 transactional.id를 가진 프로듀서가 여러 레코드를 하나로 묶어 모두 커밋하거나 모두 중단한다. 결과는 파티션 로그에 COMMIT 또는 ABORT 컨트롤 레코드로 남고, read_committed 컨슈머는 중단된 레코드를 건너뛴다.',
      'Apache Kafka 4.4.0 클러스터와, 맥에서 도는 Python 클라이언트 confluent-kafka 2.16.2(librdkafka 기반)로 실습한다. 콘솔 도구에는 트랜잭션을 여닫는 기능이 없어서 짧은 스크립트를 쓴다.',
    ],
    goals: ['배치 헤더의 producerId, producerEpoch, baseSequence를 읽는다', 'Python 트랜잭션 프로듀서로 커밋과 중단을 일으킨다', 'read_committed와 read_uncommitted가 다르게 읽는 것을 본다', 'kafka-transactions로 트랜잭션 상태를 본다', '로그에 남은 COMMIT·ABORT 마커를 찾는다'],
  },
  nodes: [
    { id: 'net', label: 'kafka-lab', kind: 'network', x: 620, y: 400, w: 740, h: 360, sublabel: '브로커 3대', status: 'idle' },
    { id: 'py', label: 'tx.py', kind: 'producer', x: 110, y: 90, w: 180, sublabel: 'confluent-kafka', status: 'hidden' },
    { id: 'cli', label: '콘솔 프로듀서', kind: 'producer', x: 110, y: 300, w: 180, sublabel: '멱등 · acks=all', status: 'hidden' },
    { id: 'coord', label: '트랜잭션 코디', kind: 'broker', x: 400, y: 300, w: 220, sublabel: '__transaction_state', items: [] },
    { id: 'part', label: 'tx-demo-0', kind: 'partition', x: 790, y: 300, w: 300, sublabel: '파티션 리더', status: 'hidden', items: [] },
    { id: 'mac', label: '내 맥', kind: 'client', x: 110, y: 500, w: 180, sublabel: 'kafka-transactions.sh', status: 'hidden' },
    { id: 'rc', label: '컨슈머 RC', kind: 'consumer', x: 450, y: 500, w: 220, sublabel: 'read_committed', status: 'hidden', items: [] },
    { id: 'ru', label: '컨슈머 RU', kind: 'consumer', x: 800, y: 500, w: 220, sublabel: 'read_uncommitted', status: 'hidden', items: [] },
  ],
  edges: [
    { id: 'cli-part', from: 'cli', to: 'part', hidden: true },
    { id: 'py-coord', from: 'py', to: 'coord', label: 'InitProducerId', hidden: true },
    { id: 'py-part', from: 'py', to: 'part', hidden: true },
    { id: 'coord-part', from: 'coord', to: 'part', label: '마커', dashed: true, hidden: true },
    { id: 'part-rc', from: 'part', to: 'rc', hidden: true },
    { id: 'part-ru', from: 'part', to: 'ru', hidden: true },
  ],
  steps: [
    {
      id: 'idempotent',
      title: '멱등 프로듀서의 배치 헤더',
      detail: [
        '토픽 tx-demo를 파티션 하나로 만들고 콘솔 프로듀서로 세 줄을 보낸다. 콘솔 프로듀서도 기본 설정이 acks=all(-1), enable.idempotence=true라 멱등 프로듀서다. linger 시간(기본 1000ms) 안에 들어온 세 줄은 한 배치로 묶인다.',
        'kafka-dump-log로 세그먼트 파일을 열면 배치마다 헤더가 보인다. producerId와 producerEpoch는 브로커가 이 프로듀서에 준 ID이고, baseSequence부터 lastSequence가 이 배치의 시퀀스 범위다. 재시도로 같은 시퀀스가 다시 오면 리더는 로그에 붙이지 않고 성공으로 응답한다.',
      ],
      lab: {
        commands: [
          { cmd: 'mkdir -p ~/kafka-lab/11-idempotence-transactions && cd ~/kafka-lab/11-idempotence-transactions', note: '실습 폴더로 이동한다' },
          { cmd: `${T}/kafka-topics.sh ${BS} --create --topic tx-demo --partitions 1`, output: 'Created topic tx-demo.' },
          { cmd: `printf 'plain-0\\nplain-1\\nplain-2\\n' | docker exec -i kafka-1 /opt/kafka/bin/kafka-console-producer.sh ${BS} --topic tx-demo`, note: '트랜잭션 없이 멱등 프로듀서로 세 줄을 보낸다' },
          {
            cmd: `docker exec kafka-1 /opt/kafka/bin/kafka-dump-log.sh --files ${LOG} --print-data-log | grep -o "baseSequence: [0-9-]* lastSequence: [0-9-]* producerId: [0-9-]* producerEpoch: [0-9-]*"`,
            note: '복제 계수 3이라 kafka-1에도 이 파티션의 복제본 파일이 있다. producerId 값은 환경마다 다르다',
            output: 'baseSequence: 0 lastSequence: 2 producerId: 3000 producerEpoch: 0',
          },
        ],
        check: 'producerId가 -1이 아니고 시퀀스가 0부터 2까지면 멱등 프로듀서로 쓰인 것이다',
      },
      events: [
        { id: 'e1', time: '0ms', from: 'cli', to: 'part', kind: 'request', label: 'InitProducerId', description: '멱등 프로듀서는 트랜잭션 코디네이터를 거치지 않고 아무 브로커에서나 PID와 epoch를 받는다', apply: { nodes: { cli: { status: 'running' } } } },
        { id: 'e1b', time: '5ms', from: 'part', to: 'cli', kind: 'response', label: 'PID · epoch 0', description: '브로커가 컨트롤러에서 미리 받아 둔 ID 블록에서 PID 하나를 내준다' },
        {
          id: 'e2',
          time: '1000ms',
          from: 'cli',
          to: 'part',
          kind: 'message',
          label: 'seq 0–2',
          description: '세 줄이 한 배치로 묶여 시퀀스 0부터 2를 달고 간다',
          apply: { nodes: { part: { items: recs(['p', '#0–2 plain · seq 0–2', 'new']) } }, edges: { 'cli-part': { hidden: false } } },
        },
        { id: 'e3', time: '1001ms', from: 'part', to: 'part', kind: 'control', label: 'PID별 시퀀스 기억', description: '리더는 이 PID의 마지막 시퀀스 2를 기억해, 같은 배치가 재시도로 다시 와도 중복으로 쓰지 않는다' },
      ],
      enter: { nodes: { part: { status: 'idle' } } },
    },
    {
      id: 'commit',
      title: '트랜잭션 커밋',
      detail: [
        '맥에 가상 환경을 만들고 confluent-kafka를 설치한다. tx.py는 transactional.id가 tx-lab인 프로듀서로 레코드 세 개를 한 트랜잭션에 보내고 커밋한다. 맥에서 붙으므로 localhost:29092를 쓴다.',
        'init_transactions()는 transactional.id를 맡은 트랜잭션 코디네이터를 찾아 PID와 epoch를 받는다. 같은 id로 이전에 떠 있던 프로듀서가 있으면 epoch가 올라가 옛 프로듀서는 펜싱된다. 커밋하면 코디네이터가 상태를 __transaction_state에 기록하고, 파티션 리더들에 COMMIT 마커를 쓰게 한다.',
      ],
      lab: {
        files: [{ path: 'tx.py', lang: 'text', content: TX_PY }],
        commands: [
          { cmd: 'python3 -m venv .venv && .venv/bin/pip install -q confluent-kafka==2.16.2', note: '이 폴더에만 쓰는 가상 환경에 클라이언트를 설치한다' },
          {
            cmd: '.venv/bin/python tx.py commit',
            note: '처음 실행하면 commit done 앞에 재시도 안내 줄이 몇 번 찍힐 수 있다. 브로커가 __transaction_state 토픽을 만드는 동안 기다리는 것이고 오류가 아니다',
            output: '%4|1797593455.201|GETPID|rdkafka#producer-1| [thrd:main]: Failed to acquire transactional PID from broker TxnCoordinator/2: Broker: Coordinator load in progress: retrying\ncommit done',
          },
        ],
        check: 'commit done이 출력되면 된다. 연결 오류가 나면 docker compose -p kafka-lab ps로 브로커 셋이 Up인지 본다. 이 폴더에는 compose.yaml이 없어 -p로 2장의 프로젝트 이름을 준다',
      },
      events: [
        { id: 'e1', time: '0ms', from: 'py', to: 'coord', kind: 'request', label: 'InitProducerId', description: 'transactional.id tx-lab의 코디네이터를 찾아 PID와 epoch를 받는다', apply: { nodes: { py: { status: 'running' }, coord: { items: recs(['s', 'tx-lab · Empty']) } }, edges: { 'py-coord': { hidden: false } } } },
        { id: 'e2', time: '20ms', from: 'py', to: 'coord', kind: 'request', label: 'AddPartitions', description: '트랜잭션에 tx-demo-0을 등록한다. 상태가 Ongoing이 된다', apply: { nodes: { coord: { items: recs(['s', 'tx-lab · Ongoing', 'warn']) } } } },
        {
          id: 'e3',
          time: '25ms',
          from: 'py',
          to: 'part',
          kind: 'message',
          label: 'commit-0..2',
          description: '트랜잭션 레코드 세 개를 쓴다. 아직 커밋 전이다',
          apply: { nodes: { part: { items: recs(['p', '#0–2 plain'], ['c', '#3–5 commit · 진행 중', 'warn']) } }, edges: { 'py-part': { hidden: false } } },
        },
        {
          id: 'e4',
          time: '40ms',
          from: 'coord',
          to: 'part',
          kind: 'control',
          label: 'COMMIT 마커',
          description: '코디네이터가 PrepareCommit을 기록하고 파티션에 COMMIT 컨트롤 레코드를 쓰게 한다. 상태가 CompleteCommit이 된다',
          apply: {
            nodes: { coord: { items: recs(['s', 'tx-lab · CompleteCommit', 'committed']) }, part: { items: recs(['p', '#0–2 plain'], ['c', '#3–5 commit', 'committed'], ['m1', '#6 COMMIT', 'cached']) } },
            edges: { 'coord-part': { hidden: false } },
          },
        },
      ],
    },
    {
      id: 'abort',
      title: '중단과 격리 수준',
      detail: [
        'tx.py abort는 레코드 세 개를 브로커에 실제로 쓴 뒤 트랜잭션을 중단한다. 레코드는 로그에서 지워지지 않는다. 그 뒤에 ABORT 마커가 붙을 뿐이다.',
        '콘솔 컨슈머의 --isolation-level 기본값은 read_uncommitted라 중단된 레코드까지 9건을 모두 읽는다. read_committed로 읽으면 중단된 abort-0..2를 건너뛰어 6건만 받는다. 정확히 한 번 처리를 하려면 다운스트림 컨슈머를 read_committed로 둔다.',
      ],
      lab: {
        commands: [
          { cmd: '.venv/bin/python tx.py abort', output: 'abort done' },
          {
            cmd: `${T}/kafka-console-consumer.sh ${BS} --topic tx-demo --from-beginning --max-messages 9`,
            note: '기본 격리 수준 read_uncommitted. 실행할 때 stderr에 KIP-848 안내 줄(The consumer rebalance protocol (KIP-848) is production-ready! ...)이 찍히는데 오류가 아니다',
            output: 'plain-0\nplain-1\nplain-2\ncommit-0\ncommit-1\ncommit-2\nabort-0\nabort-1\nabort-2\nProcessed a total of 9 messages',
          },
          {
            cmd: `${T}/kafka-console-consumer.sh ${BS} --topic tx-demo --from-beginning --isolation-level read_committed --max-messages 6`,
            output: 'plain-0\nplain-1\nplain-2\ncommit-0\ncommit-1\ncommit-2\nProcessed a total of 6 messages',
          },
        ],
        check: 'read_committed 결과에 abort-로 시작하는 줄이 없으면 된다',
      },
      events: [
        { id: 'e1', time: '0ms', from: 'py', to: 'part', kind: 'message', label: 'abort-0..2', description: '새 트랜잭션의 레코드 세 개가 로그에 쓰인다', apply: { nodes: { part: { items: recs(['c', '#3–5 commit', 'committed'], ['m1', '#6 COMMIT', 'cached'], ['a', '#7–9 abort · 진행 중', 'warn']) } } } },
        {
          id: 'e2',
          time: '15ms',
          from: 'coord',
          to: 'part',
          kind: 'control',
          label: 'ABORT 마커',
          description: '중단하자 코디네이터가 ABORT 마커를 쓰게 한다. 상태는 CompleteAbort다',
          apply: { nodes: { coord: { items: recs(['s', 'tx-lab · CompleteAbort', 'expired']) }, part: { items: recs(['c', '#3–5 commit', 'committed'], ['m1', '#6 COMMIT', 'cached'], ['a', '#7–9 abort', 'expired'], ['m2', '#10 ABORT', 'cached']) } } },
        },
        { id: 'e3', time: '2s', from: 'part', to: 'ru', kind: 'message', label: '9건', description: 'read_uncommitted는 중단된 레코드까지 모두 받는다', apply: { nodes: { ru: { status: 'running', items: recs(['n', '9건 · abort 포함', 'warn']) } }, edges: { 'part-ru': { hidden: false } } } },
        { id: 'e4', time: '4s', from: 'part', to: 'rc', kind: 'message', label: '6건', description: 'read_committed는 중단된 트랜잭션 목록을 보고 abort-0..2를 건너뛴다', apply: { nodes: { rc: { status: 'running', items: recs(['n', '6건 · 커밋만', 'committed']) } }, edges: { 'part-rc': { hidden: false } } } },
      ],
    },
    {
      id: 'txtool',
      title: '트랜잭션 상태 보기',
      detail: [
        'kafka-transactions는 코디네이터가 가진 트랜잭션 정보를 보여 준다. list는 모든 transactional.id와 상태를, describe는 하나를 자세히 보여 준다. 마지막 트랜잭션이 중단됐으므로 tx-lab의 상태는 CompleteAbort다.',
        '프로듀서가 트랜잭션을 연 채로 죽으면 상태가 Ongoing에 머물고, transaction.timeout.ms(클라이언트 기본 60초)가 지나면 코디네이터가 스스로 중단한다. 그동안 read_committed 컨슈머는 그 위치(LSO) 너머를 읽지 못한다. 급하면 kafka-transactions의 abort 서브커맨드로 끝낼 수 있다.',
      ],
      lab: {
        commands: [
          { cmd: `${T}/kafka-transactions.sh ${BS} list`, note: 'Coordinator와 ProducerId는 환경마다 다르다', output: 'TransactionalId\tCoordinator\tProducerId\tTransactionState\t\ntx-lab         \t2          \t4000      \tCompleteAbort   \t' },
          {
            cmd: `${T}/kafka-transactions.sh ${BS} describe --transactional-id tx-lab`,
            note: '열은 탭으로 나뉜다. 끝난 트랜잭션이라 TopicPartitions가 비어 있다. ID, epoch, 시각은 환경마다 다르다',
            output:
              'CoordinatorId\tTransactionalId\tProducerId\tProducerEpoch\tTransactionState\tTransactionTimeoutMs\tCurrentTransactionStartTimeMs\tTransactionDurationMs\tTopicPartitions\t\n2            \ttx-lab         \t4000      \t3            \tCompleteAbort   \t60000               \t1797593471052                \t13204                \t               \t',
          },
        ],
        check: 'list와 describe의 TransactionState가 CompleteAbort이고 TopicPartitions가 비어 있으면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'mac', to: 'coord', kind: 'request', label: 'ListTransactions', description: '모든 브로커에 ListTransactions를 보낸다. 브로커마다 자기가 코디네이터인 트랜잭션만 안다', apply: { nodes: { mac: { status: 'running' } } } },
        { id: 'e2', time: '0.05s', from: 'coord', to: 'mac', kind: 'response', label: 'tx-lab · CompleteAbort', description: 'tx-lab을 맡은 코디네이터가 __transaction_state에 남은 상태를 돌려준다' },
        { id: 'e3', time: '1s', from: 'mac', to: 'coord', kind: 'request', label: 'DescribeTransactions', description: 'tx-lab의 코디네이터를 찾아 자세한 정보를 묻는다' },
        { id: 'e4', time: '1.05s', from: 'coord', to: 'mac', kind: 'response', label: 'epoch · 파티션 없음', description: 'PID, epoch, 타임아웃을 돌려준다. 끝난 트랜잭션이라 묶인 파티션이 없다' },
      ],
    },
    {
      id: 'markers',
      title: '로그 속 컨트롤 레코드',
      detail: [
        '다시 dump-log로 세그먼트를 열면 배치 헤더의 isTransactional, isControl 값이 바뀌어 간다. 처음 배치는 일반 멱등 배치, 다음은 트랜잭션 배치, 그 뒤는 마커만 든 컨트롤 배치다. 컨트롤 레코드는 endTxnMarker: COMMIT 또는 ABORT로 보인다.',
        '마커도 오프셋을 하나씩 차지한다. 그래서 레코드는 9건인데 로그 끝 오프셋은 11이다. 컨슈머가 처리한 수와 오프셋 차이가 맞지 않는 이유다.',
      ],
      lab: {
        commands: [
          {
            cmd: `docker exec kafka-1 /opt/kafka/bin/kafka-dump-log.sh --files ${LOG} --print-data-log | grep -o "isTransactional: [a-z]* isControl: [a-z]*\\|endTxnMarker: [A-Z]*"`,
            output: 'isTransactional: false isControl: false\nisTransactional: true isControl: false\nisTransactional: true isControl: true\nendTxnMarker: COMMIT\nisTransactional: true isControl: false\nisTransactional: true isControl: true\nendTxnMarker: ABORT',
          },
          { cmd: `${T}/kafka-get-offsets.sh ${BS} --topic tx-demo`, note: '파티션 0의 로그 끝 오프셋', output: 'tx-demo:0:11' },
        ],
        check: 'COMMIT과 ABORT 마커가 하나씩 보이고 로그 끝 오프셋이 11이면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'part', to: 'part', kind: 'control', label: 'dump-log', description: '세그먼트를 배치 단위로 읽어 헤더와 컨트롤 레코드를 출력한다' },
        { id: 'e2', time: '0.1s', from: 'part', to: 'part', kind: 'control', label: 'LEO 11', description: '레코드 9개와 마커 2개가 오프셋 0–10을 차지해 다음 오프셋은 11이다', apply: { nodes: { part: { sublabel: '로그 끝 오프셋 11' } } } },
      ],
    },
  ],
  summary: {
    points: [
      '멱등 프로듀서는 PID, epoch, 파티션별 시퀀스로 재시도 중복을 브로커에서 막는다. 4.x 클라이언트의 기본값이다.',
      '트랜잭션은 transactional.id로 여러 쓰기를 묶고, 결과를 COMMIT·ABORT 컨트롤 레코드로 로그에 남긴다.',
      '중단된 레코드도 로그에는 남는다. read_committed 컨슈머만 그것을 건너뛴다. 콘솔 컨슈머의 기본값은 read_uncommitted다.',
      '마커도 오프셋을 차지하므로 레코드 수와 오프셋 범위가 다르다.',
    ],
    commands: [
      'kafka-dump-log.sh --files <segment>.log --print-data-log',
      'kafka-console-consumer.sh --isolation-level read_committed ...',
      'kafka-transactions.sh --bootstrap-server kafka-1:19092 list',
    ],
  },
}

export default lesson
