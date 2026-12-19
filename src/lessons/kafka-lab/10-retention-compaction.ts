import type { Lesson } from '../types'

const T = 'docker exec kafka-1 /opt/kafka/bin'
const BS = '--bootstrap-server kafka-1:19092'
const DIR = '/tmp/kraft-combined-logs'
const KEYED = '--reader-property parse.key=true --reader-property key.separator=:'
const PRINT_KEY = '--formatter-property print.key=true --formatter-property key.separator=:'

const lesson: Lesson = {
  id: 'kafka-lab-10-retention-compaction',
  category: 'kafka-lab',
  order: 10,
  section: 'Part3. 신뢰성',
  title: '리텐션과 컴팩션',
  subtitle: '세그먼트 파일이 굴러가고 시간이 지나 지워지는 것, 같은 키의 옛 값이 컴팩션으로 사라지는 것을 로그 디렉터리에서 직접 본다',
  related: ['kafka-retention', 'kafka-partition-offset', 'kafka-replication-isr'],
  lab: {
    prerequisites: [
      '2장의 3브로커 클러스터가 떠 있을 것 (kafka-1, kafka-2, kafka-3 모두 Up)',
      'Apache Kafka 4.4.0 (apache/kafka:4.4.0)',
      '기다리는 시간이 있다. 리텐션 삭제 확인에 최대 6–7분이 걸린다',
      '실습 폴더 ~/kafka-lab/10-retention-compaction',
    ],
    cleanup: [`${T}/kafka-topics.sh ${BS} --delete --topic ret`, `${T}/kafka-topics.sh ${BS} --delete --topic users`],
  },
  intro: {
    problem: '카프카는 읽은 메시지를 지우지 않는다. 그대로 두면 디스크가 끝없이 찬다. 반대로 "사용자별 최신 상태"처럼 키마다 마지막 값만 있으면 되는 데이터는 옛 값을 시간으로 지우면 최신 값까지 잃는다.',
    why: [
      '파티션 로그는 세그먼트 파일 여러 개로 나뉜다. 지금 쓰는 활성 세그먼트가 segment.bytes(기본 1GiB)나 segment.ms(기본 7일)에 이르면 새 세그먼트가 열린다.',
      'cleanup.policy=delete(기본)는 retention.ms(기본 7일)보다 오래된 세그먼트를 통째로 지운다. 활성 세그먼트까지 모두 오래됐으면 빈 세그먼트를 새로 연 뒤에 지운다.',
      'cleanup.policy=compact는 키마다 마지막 값만 남기고 옛 값을 지운다. 로그 클리너 스레드가 닫힌 세그먼트를 다시 써서 컴팩션한다. 활성 세그먼트는 손대지 않는다.',
      '이 장은 Apache Kafka 4.4.0에서 실습한다. 리텐션 검사 주기 log.retention.check.interval.ms(기본 5분)는 토픽 설정이 아니고 동적으로 바꿀 수도 없어서, 삭제를 보려면 기다려야 한다.',
    ],
    goals: ['segment.ms를 짧게 준 토픽에서 세그먼트가 굴러가는 것을 본다', '.log, .index, .timeindex 파일과 kafka-dump-log로 레코드를 본다', '리텐션이 지난 세그먼트가 지워지고 시작 오프셋이 오른다', '컴팩션 뒤 키마다 마지막 값만 남고, null 값(tombstone)이 키를 지운다'],
  },
  nodes: [
    { id: 'broker', label: 'kafka-1', kind: 'host', x: 600, y: 400, w: 760, h: 360, sublabel: 'kraft-combined-logs' },
    { id: 'mac', label: '내 맥', kind: 'client', x: 110, y: 90, sublabel: 'docker CLI' },
    { id: 'producer', label: '콘솔 프로듀서', kind: 'producer', x: 380, y: 90, w: 190, status: 'hidden' },
    { id: 'cleaner', label: '로그 클리너', kind: 'controller', x: 680, y: 90, w: 200, sublabel: 'backoff 15초', status: 'hidden' },
    { id: 'seg0', label: '세그먼트 0', kind: 'file', x: 350, y: 330, w: 240, sublabel: '00000000000000000000', status: 'hidden', items: [] },
    { id: 'seg1', label: '세그먼트 5', kind: 'file', x: 790, y: 330, w: 240, sublabel: '00000000000000000005', status: 'hidden', items: [] },
    { id: 'seg10', label: '세그먼트 10', kind: 'file', x: 570, y: 330, w: 160, sublabel: '…0010', status: 'hidden', items: [] },
    { id: 'compact', label: 'users-0', kind: 'partition', x: 570, y: 490, w: 560, sublabel: 'policy=compact', status: 'hidden', items: [] },
  ],
  edges: [
    { id: 'producer-seg0', from: 'producer', to: 'seg0', hidden: true },
    { id: 'producer-seg1', from: 'producer', to: 'seg1', hidden: true },
    { id: 'cleaner-compact', from: 'cleaner', to: 'compact', dashed: true, hidden: true },
    { id: 'producer-compact', from: 'producer', to: 'compact', hidden: true },
  ],
  steps: [
    {
      id: 'roll',
      title: '세그먼트가 굴러가는 토픽',
      detail: [
        '토픽 ret을 파티션 하나로 만들고 segment.ms를 10초, retention.ms를 60초로 준다. 레코드 다섯 개를 쓰고 15초 기다린 뒤 다섯 개를 더 쓴다.',
        '시간 기준 롤은 새 레코드를 쓰는 순간에 판단한다. 둘째 묶음을 쓸 때 활성 세그먼트가 10초를 넘겼으므로 브로커가 새 세그먼트를 연다. 새 세그먼트 파일 이름은 그 세그먼트의 첫 오프셋(5)이다.',
      ],
      lab: {
        commands: [
          { cmd: 'mkdir -p ~/kafka-lab/10-retention-compaction && cd ~/kafka-lab/10-retention-compaction', note: '실습 폴더로 이동한다' },
          { cmd: `${T}/kafka-topics.sh ${BS} --create --topic ret --partitions 1 --config segment.ms=10000 --config retention.ms=60000`, output: 'Created topic ret.' },
          {
            cmd: `seq 1 5 | docker exec -i kafka-1 /opt/kafka/bin/kafka-console-producer.sh ${BS} --topic ret\nsleep 15\nseq 6 10 | docker exec -i kafka-1 /opt/kafka/bin/kafka-console-producer.sh ${BS} --topic ret`,
            note: '다섯 개를 쓰고 15초 쉰 뒤 다섯 개를 더 쓴다',
          },
          {
            cmd: `docker exec kafka-1 ls ${DIR}/ret-0`,
            note: '복제 계수 3이라 세 브로커 모두 같은 폴더가 있다',
            output: '00000000000000000000.index\n00000000000000000000.log\n00000000000000000000.timeindex\n00000000000000000005.index\n00000000000000000005.log\n00000000000000000005.snapshot\n00000000000000000005.timeindex\nleader-epoch-checkpoint\npartition.metadata',
          },
        ],
        check: '00000000000000000000과 00000000000000000005 두 벌의 .log 파일이 보이면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'mac', to: 'broker', kind: 'request', label: 'CreateTopics', description: 'segment.ms 10초, retention.ms 60초인 토픽 ret을 만든다' },
        { id: 'e2', time: '1s', from: 'producer', to: 'seg0', kind: 'message', label: '1–5', description: '오프셋 0–4가 첫 세그먼트에 쓰인다', apply: { nodes: { producer: { status: 'running' }, seg0: { status: 'active', sublabel: '활성 · 오프셋 0–4', items: [{ id: 'f', label: '.log .index .timeindex' }] } }, edges: { 'producer-seg0': { hidden: false } } } },
        { id: 'e3', time: '16s', from: 'producer', to: 'seg1', kind: 'message', label: '6–10', description: '10초가 지나 새 세그먼트가 열리고 오프셋 5–9가 거기에 쓰인다', apply: { nodes: { seg0: { status: 'idle', sublabel: '닫힘 · 오프셋 0–4' }, seg1: { status: 'active', sublabel: '활성 · 오프셋 5–9', items: [{ id: 'f', label: '.log .index .timeindex' }] } }, edges: { 'producer-seg0': { hidden: true }, 'producer-seg1': { hidden: false } } } },
      ],
    },
    {
      id: 'files',
      title: '세그먼트 파일 들여다보기',
      detail: [
        '.log는 레코드 배치가 차례로 쌓인 본체다. .index는 오프셋에서 .log 안의 바이트 위치로, .timeindex는 타임스탬프에서 오프셋으로 가는 희소 인덱스다. 컨슈머가 특정 오프셋이나 시각부터 읽을 때 이 인덱스로 바로 찾아간다. .snapshot은 롤 시점의 프로듀서 상태(멱등 프로듀서의 PID와 시퀀스)다.',
        'kafka-dump-log는 세그먼트 파일을 사람이 읽을 수 있게 풀어 준다. --print-data-log를 붙이면 키와 값까지 보인다. 콘솔 프로듀서가 멱등 프로듀서라 레코드마다 시퀀스 번호가 붙어 있다.',
      ],
      lab: {
        commands: [
          {
            cmd: `${T}/kafka-dump-log.sh --files ${DIR}/ret-0/00000000000000000000.log --print-data-log | grep "| offset"`,
            note: '레코드 줄만 본다. CreateTime 값은 실행마다 다르다',
            output:
              '| offset: 0 CreateTime: 1797593455206 keySize: -1 valueSize: 1 sequence: 0 headerKeys: [] payload: 1\n| offset: 1 CreateTime: 1797593455213 keySize: -1 valueSize: 1 sequence: 1 headerKeys: [] payload: 2\n| offset: 2 CreateTime: 1797593455213 keySize: -1 valueSize: 1 sequence: 2 headerKeys: [] payload: 3\n| offset: 3 CreateTime: 1797593455213 keySize: -1 valueSize: 1 sequence: 3 headerKeys: [] payload: 4\n| offset: 4 CreateTime: 1797593455213 keySize: -1 valueSize: 1 sequence: 4 headerKeys: [] payload: 5',
          },
          { cmd: `${T}/kafka-get-offsets.sh ${BS} --topic ret --time earliest`, note: '지금 남아 있는 가장 앞 오프셋', output: 'ret:0:0' },
        ],
        check: '오프셋 0–4의 payload가 1–5이고 가장 앞 오프셋이 0이면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'mac', to: 'seg0', kind: 'command', label: 'kafka-dump-log', description: '첫 세그먼트의 .log 파일을 배치 단위로 연다' },
        { id: 'e2', time: '0.1s', from: 'seg0', to: 'mac', kind: 'data', label: 'offset 0–4', description: '레코드마다 오프셋, CreateTime, 시퀀스, payload가 풀려 나온다', apply: { nodes: { seg0: { items: [{ id: 'f', label: '.log .index .timeindex' }, { id: 'r', label: 'payload 1–5 · seq 0–4' }] } } } },
        { id: 'e3', time: '1s', from: 'mac', to: 'broker', kind: 'request', label: 'ListOffsets earliest', description: '파티션의 시작 오프셋을 묻는다' },
        { id: 'e4', time: '1.01s', from: 'broker', to: 'mac', kind: 'response', label: 'ret:0:0', description: '아직 아무것도 지워지지 않아 시작 오프셋은 0이다', apply: { nodes: { broker: { sublabel: 'ret-0 · 시작 0 · 끝 10' } } } },
      ],
    },
    {
      id: 'retention',
      title: '리텐션으로 세그먼트가 지워진다',
      detail: [
        '세그먼트의 가장 큰 타임스탬프가 retention.ms(60초)보다 오래되면 지울 대상이다. 브로커는 log.retention.check.interval.ms(기본 5분)마다 검사하므로, 실제 삭제는 60초가 지난 뒤 첫 검사 때 일어난다.',
        '6분쯤 기다리면 두 세그먼트(0–4, 5–9)가 모두 60초를 넘긴다. 마지막 세그먼트까지 지울 때는 브로커가 오프셋 10에서 빈 세그먼트를 먼저 열고 나서 지운다. 파티션의 시작 오프셋(log start offset)이 10으로 오르고, 처음부터 읽어도 남은 레코드가 없다.',
        '지울 세그먼트는 먼저 파일 이름 끝에 .deleted가 붙고 file.delete.delay.ms(기본 60초) 뒤 디스크에서 사라진다. 지워진 오프셋을 요청하는 컨슈머는 auto.offset.reset에 따라 처음이나 끝으로 옮겨진다.',
      ],
      note: '오프셋 번호는 다시 쓰지 않는다. 레코드가 모두 지워져도 다음 레코드는 0이 아니라 10을 받는다.',
      lab: {
        commands: [
          { cmd: 'sleep 400', note: '최대 6분 남짓 기다린다. 그동안 컴팩션 단계를 먼저 해도 되지만, tombstone 단계의 마지막 토픽 삭제 명령은 리텐션 확인을 마친 뒤에 실행한다. ret까지 지우기 때문이다' },
          {
            cmd: `docker exec kafka-1 ls ${DIR}/ret-0`,
            note: '옛 세그먼트 0과 5가 사라지고 세그먼트 10이 보인다. 새 세그먼트의 .index와 .timeindex는 필요할 때 만들어진다. 삭제 직후 1분 동안은 옛 파일에 .deleted가 붙은 채 남아 있을 수 있다',
            output: '00000000000000000010.log\n00000000000000000010.snapshot\nleader-epoch-checkpoint\npartition.metadata',
          },
          { cmd: `${T}/kafka-get-offsets.sh ${BS} --topic ret --time earliest`, output: 'ret:0:10' },
          { cmd: `echo 11 | docker exec -i kafka-1 /opt/kafka/bin/kafka-console-producer.sh ${BS} --topic ret\n${T}/kafka-console-consumer.sh ${BS} --topic ret --from-beginning --max-messages 1`, note: '새로 쓴 레코드는 오프셋 10을 받고, 처음부터 읽으면 그것만 나온다. 실행할 때 stderr에 KIP-848 안내 줄(The consumer rebalance protocol (KIP-848) is production-ready! ...)이 찍히는데 오류가 아니다', output: '11\nProcessed a total of 1 messages' },
        ],
        check: '가장 앞 오프셋이 10으로 오르고 처음부터 읽어도 새로 쓴 11만 나오면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'broker', to: 'broker', kind: 'control', label: 'retention 검사', description: '5분마다 검사한다. 두 세그먼트 모두 마지막 타임스탬프가 60초보다 오래됐다' },
        { id: 'e1b', time: '0.01s', from: 'broker', to: 'seg10', kind: 'control', label: 'roll → 10', description: '활성 세그먼트까지 지워야 하므로 오프셋 10에서 빈 세그먼트를 먼저 연다', apply: { nodes: { seg10: { status: 'active', sublabel: '빈 활성' }, seg1: { status: 'idle', sublabel: '닫힘 · 오프셋 5–9' } } } },
        { id: 'e1c', time: '0.02s', from: 'broker', to: 'seg1', kind: 'control', label: '.deleted', description: '세그먼트 0과 5에 .deleted를 붙여 삭제 대상으로 표시한다. 시작 오프셋이 10으로 오른다', apply: { nodes: { seg0: { status: 'removed', sublabel: '.deleted 표시' }, seg1: { status: 'removed', sublabel: '.deleted 표시' } } } },
        { id: 'e2', time: '60s', from: 'broker', to: 'broker', kind: 'control', label: '파일 삭제', description: 'file.delete.delay.ms 뒤 파일이 디스크에서 지워진다. 시작 오프셋이 10이 된다', apply: { nodes: { seg0: { status: 'hidden' }, seg1: { status: 'hidden' } } } },
        { id: 'e3', time: '70s', from: 'producer', to: 'seg10', kind: 'message', label: '#10 = 11', description: '새 레코드는 세그먼트 10에 오프셋 10으로 쓰인다. 오프셋 번호는 다시 쓰지 않는다', apply: { nodes: { seg10: { sublabel: '활성 · 오프셋 10' } } } },
      ],
    },
    {
      id: 'compact',
      title: '컴팩션: 키마다 마지막 값만',
      detail: [
        '토픽 users를 cleanup.policy=compact로 만든다. 같은 키(user1, user2)에 값을 여러 번 쓴다. 키는 parse.key와 key.separator로 한 줄의 "키:값"에서 떼어 낸다. 카프카 4.4에서 콘솔 도구의 --property는 사라질 예정이라 --reader-property와 --formatter-property를 쓴다.',
        '세그먼트가 닫혀야 클리너가 손댈 수 있다. segment.ms 10초가 지난 뒤 user3을 써서 롤을 일으키고, 클리너가 쉬는 시간(log.cleaner.backoff.ms 기본 15초)을 고려해 30초쯤 기다린다. min.cleanable.dirty.ratio=0.01은 정리되지 않은 비율이 1%만 넘어도 클리닝하라는 뜻이라 바로 대상이 된다.',
      ],
      lab: {
        commands: [
          { cmd: `${T}/kafka-topics.sh ${BS} --create --topic users --partitions 1 --config cleanup.policy=compact --config segment.ms=10000 --config min.cleanable.dirty.ratio=0.01`, output: 'Created topic users.' },
          { cmd: `printf 'user1:v1\\nuser2:v1\\nuser1:v2\\nuser1:v3\\nuser2:v2\\n' | docker exec -i kafka-1 /opt/kafka/bin/kafka-console-producer.sh ${BS} --topic users ${KEYED}`, note: '같은 키에 값을 여러 번 쓴다' },
          { cmd: `sleep 15\necho 'user3:v1' | docker exec -i kafka-1 /opt/kafka/bin/kafka-console-producer.sh ${BS} --topic users ${KEYED}\nsleep 30`, note: '롤을 일으키고 클리너를 기다린다' },
          { cmd: `${T}/kafka-console-consumer.sh ${BS} --topic users --from-beginning ${PRINT_KEY} --max-messages 3`, output: 'user1:v3\nuser2:v2\nuser3:v1\nProcessed a total of 3 messages' },
        ],
        check: 'user1은 v3, user2는 v2만 남았으면 된다. 아직 v1, v2가 보이면 30초 더 기다렸다가 다시 읽는다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'producer', to: 'compact', kind: 'message', label: '키 5건', description: 'user1에 v1·v2·v3, user2에 v1·v2를 쓴다', apply: { nodes: { compact: { status: 'idle', items: [{ id: 'a', label: '#0 user1:v1' }, { id: 'b', label: '#1 user2:v1' }, { id: 'c', label: '#2 user1:v2' }, { id: 'd', label: '#3 user1:v3' }, { id: 'e', label: '#4 user2:v2' }] } }, edges: { 'producer-compact': { hidden: false } } } },
        { id: 'e2', time: '15s', from: 'producer', to: 'compact', kind: 'message', label: 'user3:v1', description: '10초가 지나 롤이 일어나고 user3은 새 활성 세그먼트에 쓰인다', apply: { nodes: { compact: { items: [{ id: 'a', label: '#0 user1:v1' }, { id: 'b', label: '#1 user2:v1' }, { id: 'c', label: '#2 user1:v2' }, { id: 'd', label: '#3 user1:v3' }, { id: 'e', label: '#4 user2:v2' }, { id: 'f', label: '#5 user3:v1', tone: 'new' }] } } } },
        {
          id: 'e3',
          time: '30s',
          from: 'cleaner',
          to: 'compact',
          kind: 'control',
          label: '컴팩션',
          description: '클리너가 닫힌 세그먼트를 다시 써서 키마다 마지막 값만 남긴다. 오프셋은 바뀌지 않아 3, 4, 5만 남는다',
          apply: { nodes: { cleaner: { status: 'running' }, compact: { items: [{ id: 'a', label: '#0 user1:v1', tone: 'expired' }, { id: 'b', label: '#1 user2:v1', tone: 'expired' }, { id: 'c', label: '#2 user1:v2', tone: 'expired' }, { id: 'd', label: '#3 user1:v3', tone: 'committed' }, { id: 'e', label: '#4 user2:v2', tone: 'committed' }, { id: 'f', label: '#5 user3:v1' }] } }, edges: { 'cleaner-compact': { hidden: false } } },
        },
      ],
    },
    {
      id: 'tombstone',
      title: 'tombstone으로 키 지우기',
      detail: [
        '컴팩트 토픽에서 키를 지우려면 값이 null인 레코드(tombstone)를 쓴다. 콘솔 프로듀서는 null.marker로 정한 문자열을 null로 바꿔 보낸다. 여기서는 NULL을 null로 쓴다.',
        '클리너는 tombstone보다 앞선 그 키의 값을 모두 지운다. tombstone 자체는 delete.retention.ms(기본 24시간) 동안 남겨 두어, 늦게 읽는 컨슈머도 "이 키가 지워졌다"는 사실을 받게 한다. 콘솔 컨슈머는 null 값을 null로 찍는다.',
        '실습을 마치면 이 장의 토픽 둘을 지운다. 브로커 설정은 바꾸지 않았으므로 되돌릴 것이 없다.',
      ],
      lab: {
        commands: [
          { cmd: `echo 'user2:NULL' | docker exec -i kafka-1 /opt/kafka/bin/kafka-console-producer.sh ${BS} --topic users ${KEYED} --reader-property null.marker=NULL`, note: 'user2의 값을 null로 보낸다' },
          { cmd: `sleep 15\necho 'user4:v1' | docker exec -i kafka-1 /opt/kafka/bin/kafka-console-producer.sh ${BS} --topic users ${KEYED}\nsleep 30`, note: '다시 롤을 일으키고 클리너를 기다린다' },
          { cmd: `${T}/kafka-console-consumer.sh ${BS} --topic users --from-beginning ${PRINT_KEY} --max-messages 4`, output: 'user1:v3\nuser3:v1\nuser2:null\nuser4:v1\nProcessed a total of 4 messages' },
          { cmd: `${T}/kafka-topics.sh ${BS} --delete --topic ret\n${T}/kafka-topics.sh ${BS} --delete --topic users`, note: '이 장의 토픽을 지운다' },
        ],
        check: 'user2의 v2가 사라지고 user2:null만 남으면 된다',
      },
      events: [
        { id: 'e1', time: '0s', from: 'producer', to: 'compact', kind: 'message', label: 'user2:null', description: 'user2의 tombstone을 쓴다' },
        {
          id: 'e2',
          time: '45s',
          from: 'cleaner',
          to: 'compact',
          kind: 'control',
          label: '컴팩션',
          description: 'tombstone 앞의 user2:v2를 지운다. tombstone은 delete.retention.ms 동안 남는다',
          apply: { nodes: { compact: { items: [{ id: 'd', label: '#3 user1:v3' }, { id: 'f', label: '#5 user3:v1' }, { id: 'g', label: '#6 user2:null', tone: 'warn' }, { id: 'h', label: '#7 user4:v1', tone: 'new' }] } } },
        },
        { id: 'e3', time: '50s', from: 'mac', to: 'broker', kind: 'request', label: 'DeleteTopics', description: '이 장의 토픽 ret과 users를 지운다', apply: { nodes: { compact: { status: 'removed' }, seg10: { status: 'removed' }, cleaner: { status: 'idle' } } } },
      ],
    },
  ],
  summary: {
    points: [
      '파티션 로그는 세그먼트로 나뉘고, 활성 세그먼트가 segment.bytes나 segment.ms에 이르면 새 세그먼트가 열린다. 시간 롤은 쓰기 순간에 판단한다.',
      'cleanup.policy=delete는 retention.ms보다 오래된 세그먼트를 통째로 지운다. 모두 오래됐으면 활성 세그먼트도 지운다. 검사 주기는 log.retention.check.interval.ms(기본 5분)다.',
      '.log는 레코드 본체, .index와 .timeindex는 오프셋과 시각으로 찾아가는 희소 인덱스다.',
      'cleanup.policy=compact는 닫힌 세그먼트에서 키마다 마지막 값만 남긴다. 오프셋은 바뀌지 않고 빈자리가 생긴다.',
      'null 값(tombstone)은 그 키를 지우고, 자신은 delete.retention.ms 동안 남는다.',
    ],
    commands: [
      'kafka-dump-log.sh --files <segment>.log --print-data-log',
      'kafka-get-offsets.sh --bootstrap-server kafka-1:19092 --topic <topic> --time earliest',
      'kafka-console-producer.sh ... --reader-property parse.key=true --reader-property key.separator=: --reader-property null.marker=NULL',
    ],
  },
}

export default lesson
