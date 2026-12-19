import type { Lesson } from '../types'

const T = 'docker exec kafka-1 /opt/kafka/bin'
const BS = '--bootstrap-server kafka-1:19092'
const PRODUCE = 'docker exec -i kafka-1 /opt/kafka/bin/kafka-console-producer.sh --bootstrap-server kafka-1:19092'
const SHOW = '--formatter-property print.partition=true --formatter-property print.offset=true --formatter-property print.key=true'

const lesson: Lesson = {
  id: 'kafka-lab-04-console-keys',
  category: 'kafka-lab',
  order: 4,
  section: 'Part2. 토픽과 메시지',
  title: '콘솔 프로듀서·컨슈머와 키',
  subtitle: '콘솔 도구로 레코드를 보내고 받으면서, 키를 붙이면 같은 키가 늘 같은 파티션에 모이는 것을 확인한다',
  related: ['kafka-produce-consume', 'kafka-partition-offset', 'kafka-batching-compression'],
  lab: {
    prerequisites: ['2장의 3브로커 클러스터가 떠 있을 것', 'Apache Kafka 4.4.0 (apache/kafka:4.4.0)', '실습 폴더 ~/kafka-lab/04-console-keys'],
    cleanup: [`${T}/kafka-topics.sh ${BS} --delete --if-exists --topic memo`, `${T}/kafka-topics.sh ${BS} --delete --if-exists --topic events`],
  },
  intro: {
    problem: '같은 사용자의 이벤트가 여러 파티션에 흩어지면, 컨슈머가 로그인보다 로그아웃을 먼저 처리하는 일이 생긴다. 카프카는 파티션 안에서만 순서를 지키기 때문이다.',
    why: [
      '레코드에 키를 붙이면 기본 파티셔너가 키 바이트의 murmur2 해시를 파티션 수로 나눈 나머지로 파티션을 고른다. 같은 키는 늘 같은 파티션으로 가므로 그 키의 순서가 지켜진다.',
      '키가 없으면 스티키 파티셔너가 한 배치를 한 파티션에 채우고 다음 배치는 다른 파티션으로 보낸다. 레코드 하나하나를 돌아가며 나누지 않는다.',
      'Apache Kafka 4.4.0의 콘솔 도구로 실습한다. 4.x에서는 프로듀서의 입력 설정을 --reader-property, 컨슈머의 출력 설정을 --formatter-property로 준다.',
      '예전 옵션 --property는 사용 중단 예정이다.',
    ],
    goals: ['콘솔 프로듀서로 줄마다 레코드 하나를 보낸다', 'parse.key와 key.separator로 키를 붙인다', 'print.partition, print.offset, print.key로 어디에 들어갔는지 본다', '같은 키는 같은 파티션에 순서대로 쌓인다'],
  },
  nodes: [
    { id: 'events', label: '토픽 events', kind: 'group', x: 600, y: 330, w: 360, h: 420, sublabel: '파티션 3', status: 'hidden' },
    { id: 'mac', label: '내 맥', kind: 'client', x: 110, y: 90, sublabel: 'docker exec' },
    { id: 'producer', label: '콘솔 프로듀서', kind: 'producer', x: 130, y: 330, w: 180, sublabel: 'parse.key', status: 'hidden' },
    { id: 'memo', label: '토픽 memo', kind: 'partition', x: 870, y: 110, w: 220, sublabel: '파티션 1', status: 'hidden', items: [] },
    { id: 'p0', label: 'events-0', kind: 'partition', x: 600, y: 215, w: 300, status: 'hidden', items: [] },
    { id: 'p1', label: 'events-1', kind: 'partition', x: 600, y: 345, w: 300, status: 'hidden', items: [] },
    { id: 'p2', label: 'events-2', kind: 'partition', x: 600, y: 475, w: 300, status: 'hidden', items: [] },
    { id: 'consumer', label: '콘솔 컨슈머', kind: 'consumer', x: 880, y: 345, w: 180, sublabel: 'print.partition', status: 'hidden' },
  ],
  edges: [
    { id: 'producer-p0', from: 'producer', to: 'p0', hidden: true },
    { id: 'producer-p1', from: 'producer', to: 'p1', hidden: true },
    { id: 'producer-p2', from: 'producer', to: 'p2', hidden: true },
    { id: 'p0-consumer', from: 'p0', to: 'consumer', hidden: true },
    { id: 'p1-consumer', from: 'p1', to: 'consumer', hidden: true },
    { id: 'p2-consumer', from: 'p2', to: 'consumer', hidden: true },
  ],
  steps: [
    {
      id: 'plain',
      title: '줄 하나가 레코드 하나',
      detail: [
        '콘솔 프로듀서는 표준 입력을 한 줄씩 읽어 줄마다 레코드 하나를 보낸다. 키는 null이고 값만 있다. printf로 여러 줄을 파이프로 넘기면 입력이 끝날 때 프로듀서도 끝난다. docker exec에 -i를 붙여야 파이프가 컨테이너 안으로 들어간다.',
        '파티션이 하나인 토픽 memo로 먼저 해 본다. 파티션이 하나면 보낸 순서 그대로 읽힌다.',
      ],
      lab: {
        commands: [
          { cmd: 'mkdir -p ~/kafka-lab/04-console-keys && cd ~/kafka-lab/04-console-keys', note: '실습 폴더로 이동한다' },
          { cmd: `${T}/kafka-topics.sh ${BS} --create --topic memo --partitions 1`, output: 'Created topic memo.' },
          { cmd: `printf 'first\\nsecond\\nthird\\n' | ${PRODUCE} --topic memo`, note: '성공하면 아무것도 출력하지 않는다' },
          { cmd: `${T}/kafka-console-consumer.sh ${BS} --topic memo --from-beginning --max-messages 3`, note: '실행할 때마다 stderr에 KIP-848 안내(The consumer rebalance protocol (KIP-848) is production-ready! ...)가 한 줄 찍히는데, 오류가 아니다', output: 'first\nsecond\nthird\nProcessed a total of 3 messages' },
        ],
        check: '보낸 세 줄이 같은 순서로 돌아오면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'mac', to: 'producer', kind: 'command', label: 'printf 3줄', description: 'printf의 세 줄이 docker exec -i를 거쳐 콘솔 프로듀서의 표준 입력으로 들어간다', apply: { nodes: { producer: { status: 'running', sublabel: '키 없음' } } } },
        { id: 'e2', time: '0.1s', from: 'producer', to: 'memo', kind: 'message', label: '레코드 3개', description: '줄마다 키 없는 레코드 하나가 memo-0에 쌓인다', apply: { nodes: { memo: { status: 'idle', items: [{ id: 'a', label: '#0 first' }, { id: 'b', label: '#1 second' }, { id: 'c', label: '#2 third', tone: 'new' }] } } } },
        { id: 'e3', time: '2s', from: 'memo', to: 'consumer', kind: 'message', label: '#0 → #2', description: '콘솔 컨슈머가 오프셋 0부터 읽는다. 파티션이 하나라 보낸 순서 그대로다', apply: { nodes: { consumer: { status: 'running' } } } },
      ],
    },
    {
      id: 'keys',
      title: '키를 붙여 보내기',
      detail: [
        '--reader-property parse.key=true를 주면 각 줄을 키와 값으로 나눈다. 구분자는 key.separator로 정하고, 기본값은 탭이다. 여기서는 콜론(:)을 쓴다.',
        '파티션이 셋인 토픽 events에 alice, bob, carol, dave의 이벤트를 보낸다. 프로듀서는 키마다 murmur2(key) % 3으로 파티션을 고른다. 이 네 키는 alice와 bob이 0, dave가 1, carol이 2로 간다.',
      ],
      lab: {
        commands: [
          { cmd: `${T}/kafka-topics.sh ${BS} --create --topic events --partitions 3`, output: 'Created topic events.' },
          {
            cmd: `printf 'alice:login\\nbob:login\\ncarol:login\\ndave:login\\nalice:logout\\n' | ${PRODUCE} --topic events --reader-property parse.key=true --reader-property key.separator=:`,
            note: '다섯 줄이 키가 있는 레코드 다섯 개가 된다',
          },
        ],
        check: '오류 없이 끝나면 된다. 다음 단계에서 어느 파티션에 들어갔는지 본다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'mac', to: 'producer', kind: 'command', label: 'key:value', description: '줄을 콜론으로 나눠 키와 값을 만든다', apply: { nodes: { events: { status: 'idle' }, producer: { status: 'running', sublabel: 'parse.key' }, consumer: { status: 'hidden' }, p0: { status: 'idle' }, p1: { status: 'idle' }, p2: { status: 'idle' } } } },
        {
          id: 'e2',
          time: '0.1s',
          from: 'producer',
          to: 'p0',
          kind: 'message',
          label: 'alice · bob',
          description: 'murmur2 해시 나머지가 0인 alice와 bob은 events-0으로 간다',
          apply: { nodes: { p0: { items: [{ id: 'a', label: '#0 alice login' }, { id: 'b', label: '#1 bob login' }, { id: 'c', label: '#2 alice logout', tone: 'new' }] } }, edges: { 'producer-p0': { hidden: false } } },
        },
        { id: 'e3', time: '0.1s', from: 'producer', to: 'p1', kind: 'message', label: 'dave', description: 'dave는 events-1로 간다', apply: { nodes: { p1: { items: [{ id: 'd', label: '#0 dave login', tone: 'new' }] } }, edges: { 'producer-p1': { hidden: false } } } },
        { id: 'e4', time: '0.1s', from: 'producer', to: 'p2', kind: 'message', label: 'carol', description: 'carol은 events-2로 간다', apply: { nodes: { p2: { items: [{ id: 'c', label: '#0 carol login', tone: 'new' }] } }, edges: { 'producer-p2': { hidden: false } } } },
      ],
    },
    {
      id: 'where',
      title: '어느 파티션에 들어갔나',
      detail: [
        '컨슈머의 출력 형식은 --formatter-property로 정한다. print.partition, print.offset, print.key를 켜면 Partition:, Offset:, 키, 값이 탭으로 나뉘어 한 줄에 나온다.',
        '--partition으로 파티션 하나만 읽으면 그 파티션 안의 순서를 정확히 볼 수 있다. events-0에는 alice login, bob login, alice logout이 보낸 순서대로 있다. alice의 두 이벤트가 같은 파티션에 있으니 컨슈머는 로그인을 먼저 처리한다.',
        '파티션을 지정하지 않고 --from-beginning으로 읽으면 세 파티션의 레코드가 섞여 나온다. 파티션 사이의 순서는 보장되지 않는다.',
      ],
      lab: {
        commands: [
          { cmd: `${T}/kafka-console-consumer.sh ${BS} --topic events --partition 0 --offset earliest --max-messages 3 ${SHOW}`, output: 'Partition:0\tOffset:0\talice\tlogin\nPartition:0\tOffset:1\tbob\tlogin\nPartition:0\tOffset:2\talice\tlogout\nProcessed a total of 3 messages' },
          { cmd: `${T}/kafka-console-consumer.sh ${BS} --topic events --partition 1 --offset earliest --max-messages 1 ${SHOW}`, output: 'Partition:1\tOffset:0\tdave\tlogin\nProcessed a total of 1 messages' },
          { cmd: `${T}/kafka-console-consumer.sh ${BS} --topic events --partition 2 --offset earliest --max-messages 1 ${SHOW}`, output: 'Partition:2\tOffset:0\tcarol\tlogin\nProcessed a total of 1 messages' },
        ],
        check: 'alice의 두 레코드가 모두 Partition:0에 오프셋 0, 2로 있으면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'p0', to: 'consumer', kind: 'message', label: 'P0 #0–#2', description: 'events-0만 읽는다. alice login, bob login, alice logout 순서다', apply: { nodes: { consumer: { status: 'running' } }, edges: { 'p0-consumer': { hidden: false } } } },
        { id: 'e2', time: '2s', from: 'p1', to: 'consumer', kind: 'message', label: 'P1 #0', description: 'events-1에는 dave 하나', apply: { edges: { 'p1-consumer': { hidden: false } } } },
        { id: 'e3', time: '4s', from: 'p2', to: 'consumer', kind: 'message', label: 'P2 #0', description: 'events-2에는 carol 하나', apply: { edges: { 'p2-consumer': { hidden: false } } } },
      ],
    },
    {
      id: 'again',
      title: '같은 키는 다시 보내도 같은 곳',
      detail: [
        '나중에 다시 보내도 파티션 수가 그대로면 같은 키는 같은 파티션으로 간다. carol의 이벤트를 두 번 더 보내면 events-2의 오프셋 1, 2에 붙는다.',
        '키 없는 레코드는 다르다. 스티키 파티셔너가 배치 하나를 한 파티션에 채우므로, 한 번에 보낸 몇 줄은 보통 모두 같은 파티션에 들어가고, 다음 실행에서는 다른 파티션일 수 있다.',
      ],
      note: '3장에서 본 것처럼 파티션 수를 늘리면 키와 파티션의 대응이 바뀐다. 키 순서가 중요한 토픽은 파티션 수를 처음에 정해 둔다.',
      lab: {
        commands: [
          { cmd: `printf 'carol:cart\\ncarol:pay\\n' | ${PRODUCE} --topic events --reader-property parse.key=true --reader-property key.separator=:` },
          { cmd: `${T}/kafka-console-consumer.sh ${BS} --topic events --partition 2 --offset earliest --max-messages 3 ${SHOW}`, output: 'Partition:2\tOffset:0\tcarol\tlogin\nPartition:2\tOffset:1\tcarol\tcart\nPartition:2\tOffset:2\tcarol\tpay\nProcessed a total of 3 messages' },
          { cmd: `printf 'x\\ny\\nz\\n' | ${PRODUCE} --topic events`, note: '키 없이 세 줄을 보낸다' },
          {
            cmd: `${T}/kafka-console-consumer.sh ${BS} --topic events --from-beginning --max-messages 10 --formatter-property print.partition=true --formatter-property print.key=true | grep null`,
            note: '키가 없으면 print.key는 null로 찍힌다. 세 줄의 Partition이 보통 같고, 몇 번인지는 실행마다 다르다',
            output: 'Partition:1\tnull\tx\nPartition:1\tnull\ty\nPartition:1\tnull\tz',
          },
        ],
        check: 'carol의 세 레코드가 모두 Partition:2에 있고, 키 없는 x, y, z가 null 키로 한 파티션에 모여 있으면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'producer', to: 'p2', kind: 'message', label: 'carol ×2', description: '같은 키라 다시 events-2로 간다', apply: { nodes: { p2: { items: [{ id: 'c', label: '#0 carol login' }, { id: 'c1', label: '#1 carol cart', tone: 'new' }, { id: 'c2', label: '#2 carol pay', tone: 'new' }] } } } },
        { id: 'e2', time: '3s', from: 'producer', to: 'p1', kind: 'message', label: 'x · y · z (예: P1)', description: '키 없는 세 줄은 한 배치로 묶여 한 파티션에 들어간다. 그림은 P1인 경우이고, 어느 파티션일지는 실행마다 다르다', apply: { nodes: { p1: { items: [{ id: 'd', label: '#0 dave login' }, { id: 'n', label: '#1–#3 null 키', tone: 'new' }] } } } },
      ],
    },
  ],
  summary: {
    points: [
      '콘솔 프로듀서는 표준 입력의 한 줄을 레코드 하나로 보낸다. 파이프로 넘기려면 docker exec -i가 필요하다.',
      '--reader-property parse.key=true와 key.separator로 키를 붙인다.',
      '키가 있으면 murmur2(key) % 파티션 수로 파티션이 정해져, 같은 키가 같은 파티션에 순서대로 쌓인다.',
      '키가 없으면 스티키 파티셔너가 배치 단위로 파티션을 바꾼다.',
      '--formatter-property print.partition, print.offset, print.key로 레코드의 위치를 함께 본다.',
    ],
    commands: [
      'kafka-console-producer.sh --bootstrap-server kafka-1:19092 --topic <t> --reader-property parse.key=true --reader-property key.separator=:',
      'kafka-console-consumer.sh --bootstrap-server kafka-1:19092 --topic <t> --partition 0 --offset earliest --formatter-property print.key=true',
    ],
  },
}

export default lesson
