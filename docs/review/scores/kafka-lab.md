# kafka-lab 채점 (회차 2, 2026-12-19)
트랙 평균: 98.2 / 90점 미만: 0장

| 장 | A/25 | B/20 | C/20 | D/15 | E/10 | F/10 | 합계 |
|---|---|---|---|---|---|---|---|
| 01-kraft-single | 25 | 20 | 20 | 14 | 9 | 10 | 98 |
| 02-cluster | 25 | 19 | 20 | 15 | 10 | 10 | 99 |
| 03-topics | 25 | 20 | 20 | 15 | 9 | 9 | 98 |
| 04-console-keys | 25 | 20 | 20 | 15 | 9 | 10 | 99 |
| 05-offsets | 25 | 20 | 20 | 15 | 9 | 10 | 99 |
| 06-consumer-groups | 25 | 20 | 19 | 15 | 10 | 10 | 99 |
| 07-lag-reset | 25 | 20 | 20 | 15 | 10 | 9 | 99 |
| 08-replication-failure | 25 | 19 | 18 | 14 | 10 | 10 | 96 |
| 09-acks-min-isr | 25 | 19 | 20 | 15 | 10 | 10 | 99 |
| 10-retention-compaction | 25 | 19 | 20 | 15 | 10 | 9 | 98 |
| 11-idempotence-transactions | 25 | 20 | 20 | 13 | 10 | 9 | 97 |
| 12-perf-batching | 25 | 20 | 20 | 14 | 9 | 10 | 98 |
| 13-monitoring | 25 | 20 | 19 | 14 | 10 | 10 | 98 |

검증 메모: 4장(alice·bob→0, dave→1, carol→2)과 6장(a~f의 파티션)의 키→파티션 배정은 murmur2를 직접 계산해 모두 맞았다. Kafka 4.4.0 출시(2026-10-22), `kafka-broker-api-versions.sh` deprecated와 `kafka-cluster.sh api-versions`(KIP-1220), perf 도구의 `--command-property`·`--num-records`·`--bootstrap-server`(KIP-1147, 4.2)는 공식 자료와 맞는다. 12장의 zstd 압축률(약 61%)은 무작위 대문자 26종의 엔트로피(log2 26 ≈ 4.7비트/바이트)와도 맞는다.

## 깎은 이유 (장별)

### 01-kraft-single (98)
- [D-1] src/lessons/kafka-lab/01-kraft-single.ts:90-91 — config 단계의 e3·e4는 컨트롤러·브로커의 제자리 펄스로 설정값을 설명할 뿐이고, grep 명령이 시스템에 일으키는 일과는 관계가 없다 → e3·e4를 "box가 server.properties를 읽어 돌려준다" 흐름에 합치거나, ls 명령(__cluster_metadata-0 확인)에 맞춰 box→mac 응답 이벤트로 바꾼다.
- [E-1] 01-kraft-single.ts:61 — check가 "docker ps에 kafka-single이 Up"을 요구하지만 카드에는 docker ps 명령이 없다 → `docker ps --filter name=kafka-single` 명령과 예상 출력을 넣거나, check를 로그 grep 결과로만 판단하게 고친다.
- [확인 필요] 01-kraft-single.ts:81 — 4.4.0 이미지의 기본 /etc/kafka/docker/server.properties가 아직 `controller.quorum.voters`(정적 투표자)를 쓰는지, `controller.quorum.bootstrap.servers`(동적 쿼럼)로 바뀌었는지 확인한다. 바뀌었다면 이 출력, 105줄의 "정적 투표자" 안내, 쿼럼 출력의 directoryId 설명도 함께 고친다.

### 02-cluster (99)
- [B-1] 02-cluster.ts:61 — cleanup의 첫 명령 `--delete --topic demo`는 219줄 keep 단계에서 이미 지운 토픽을 다시 지운다. 단계를 마친 뒤 cleanup을 실행하면 "Topic 'demo' does not exist" 오류가 난다 → 3장 이후처럼 `--if-exists`를 붙인다.

### 03-topics (98)
- [E-1] 03-topics.ts:153-155 — check가 "delete-config 뒤에는 min.insync.replicas=1만 남으면 된다"고 하지만, delete-config 뒤에 확인 명령이 없다 → 153줄 뒤에 `--describe --topic orders | head -n 1` 명령과 예상 출력(`Configs: min.insync.replicas=1`)을 넣는다.
- [F-1] 03-topics.ts:81 — 한 문단에 TopicId, Configs, ELR, 클러스터 수준 동적 설정을 몰아 넣었다. 다섯 문장이 길게 이어져 읽기 무겁다 → ELR과 min.insync.replicas 설명을 따로 한 문단으로 뺀다.
- [확인 필요] 03-topics.ts:149-150 — kafka-configs의 topic describe는 보통 synonyms에 `DEFAULT_CONFIG:log.retention.hours=168` 같은 기본값 항목도 함께 보여 준다. 그렇다면 "토픽 설정 하나만 나온다"는 안내와 출력이 틀리고, 142줄의 우선순위 설명과도 어긋난다. 4.4.0에서 실제 출력을 확인한다.

### 04-console-keys (99)
- [E-1] 04-console-keys.ts:86 — keys 단계의 check "오류 없이 끝나면 된다"는 성공과 실패를 가르지 못한다 → 실패 예(`Error when sending message`, 구분자가 없는 줄의 `No key separator found` 같은 오류)를 적거나, `kafka-get-offsets --topic events`로 세 파티션의 끝 오프셋이 3·1·1인지 확인하게 한다.

### 05-offsets (99)
- [E-1] 05-offsets.ts:64 — produce 단계의 check "오류 없이 끝나면 된다"가 모호하다 → 바로 `kafka-get-offsets`로 `ledger:0:10`을 확인하게 하거나, 다음 단계의 결과로 확인한다고 적는다.

### 06-consumer-groups (99)
- [C-1] 06-consumer-groups.ts:72 — 이 단계의 본문은 plain `--describe`의 CURRENT-OFFSET, LOG-END-OFFSET, LAG 열을 설명하지만, 카드(78·83줄)는 `--members`와 `--state`만 실행해 그 열을 볼 수 없다 → plain `--describe` 명령과 출력을 넣거나, 본문을 `--members`·`--state`의 열(#PARTITIONS, COORDINATOR, ASSIGNMENT-STRATEGY) 설명으로 바꾼다.

### 07-lag-reset (99)
- [F-1] 07-lag-reset.ts:93 — "도구가 기본으로 dry-run을 하는 이유는, 리셋이 처리 결과를 크게 바꾸는 작업이기 때문이다"는 번역투 구문이다 → "리셋은 처리 결과를 크게 바꾸므로 도구는 기본으로 미리 보기만 한다."처럼 고친다.

### 08-replication-failure (96)
- [C-2] 08-replication-failure.ts:88-92, 156, 174 — 키 없는 `seq 1 30`이 세 리더에 나뉘어 간다고 설명하고(e3–e5, e7), 되살린 kafka-2가 "각 리더(3과 1)에게서 31–40을 가져온다"고 한다. 하지만 4장에서 설명한 스티키 파티셔너와 콘솔 프로듀서의 linger 1000ms 때문에, 한 번에 파이프로 넘긴 30줄은 보통 한 배치로 묶여 한 파티션에 들어간다. 같은 과정의 앞 장과 모순된다 → 키를 붙여 보내거나(`seq 1 30 | sed 's/.*/k&:&/'` + parse.key), 설명을 "한 파티션에 몰릴 수 있다"로 고친다.
- [D-1] 같은 위치(88–92줄) — 위의 잘못된 전제 때문에 이벤트 다섯 개가 실제로 일어나지 않는 흐름을 그린다 → 실제 배치 흐름에 맞춰 이벤트를 고친다.
- [B-1] 08-replication-failure.ts:26 — cleanup의 `--delete --topic repl`은 193줄에서 이미 지운 토픽을 다시 지워 오류가 난다 → `--if-exists`를 붙인다.

### 09-acks-min-isr (99)
- [B-1] 09-acks-min-isr.ts:23 — cleanup의 `--delete --topic acks-test`는 163줄에서 이미 지운 토픽이다 → `--if-exists`를 붙인다.

### 10-retention-compaction (98)
- [B-1] 10-retention-compaction.ts:24 — cleanup의 두 삭제 명령은 182줄에서 이미 지운 토픽이다 → `--if-exists`를 붙인다.
- [F-1] 10-retention-compaction.ts:142 — 컴팩션 개념 문단 끝에 "카프카 4.4에서 --property는 사라질 예정" 같은 도구 옵션 이야기가 끼어 있어 흐름이 끊긴다(4장에서 이미 설명했다) → 그 문장을 지우거나 note로 옮긴다.

### 11-idempotence-transactions (97)
- [D-1] 11-idempotence-transactions.ts:97-98 — 본문은 멱등 프로듀서가 "아무 브로커에서나" PID를 받는다고 하지만, 이벤트는 InitProducerId를 파티션 노드(part)에 보낸다. 받는 쪽이 브로커가 아니다 → 브로커 노드를 하나 두거나 coord 노드에 "아무 브로커" 역할을 겸하게 해 그쪽으로 보낸다.
- [D-1] 11-idempotence-transactions.ts:242-243 — markers 단계의 이벤트 둘이 모두 part의 제자리 펄스다. dump-log와 get-offsets를 누가 실행해 무엇이 돌아오는지가 보이지 않는다 → mac→part 요청, part→mac 응답(마커 목록, LEO 11)으로 바꾼다.
- [F-1] 11-idempotence-transactions.ts:61 — 노드 라벨 "트랜잭션 코디"는 줄임말이다. 본문의 "트랜잭션 코디네이터"와 이름이 다르다 → "트랜잭션 코디네이터"로 통일한다(너비가 모자라면 w를 키운다).
- [확인 필요] 11-idempotence-transactions.ts:234 — `grep -o "...\|..."`는 맥 호스트의 BSD grep에서 실행된다. BRE의 `\|`는 GNU 확장이다. 맥 grep에서 동작하는지 확인하고, 안 되면 `grep -oE "a|b"`로 바꾼다.
- [확인 필요] 11-idempotence-transactions.ts:43, 123 — Xcode CLT의 python3는 3.9다. confluent-kafka 2.16.2가 3.9용 macOS arm64 wheel을 내는지 확인한다(3.9는 2025-10에 EOL). 없으면 소스 빌드로 넘어가 설치가 실패한다. 그렇다면 준비물을 python 3.10 이상(brew)으로 올린다.

### 12-perf-batching (98)
- [D-1] 12-perf-batching.ts:159 — disk 단계의 e1은 du를 '측정 결과'(file 노드)가 로그에 요청하는 것처럼 그린다. 실제로는 터미널이 docker exec로 실행한다 → 요청 주체를 클라이언트 노드로 바꾼다(필요하면 노드를 하나 추가한다).
- [E-1] 12-perf-batching.ts:88, 118, 183 — check가 "비교하면 된다"뿐이라 명령이 성공했는지 가르지 못한다 → "마지막 줄에 100000 records sent가 나오고(ERROR가 없고) ..."처럼 성공 조건을 먼저 적는다.
- [확인 필요] 12-perf-batching.ts:103, 110, 115 — restricted method WARNING 네 줄은 JDK 24 이상(JEP 472)에서만 나온다. apache/kafka:4.4.0 이미지의 JRE가 실제로 25인지 공식 Dockerfile로 확인한다(01장 22줄의 "Java 25 JRE 기반"도 마찬가지다). 21이면 이 경고와 note를 지운다.

### 13-monitoring (98)
- [C-1] 13-monitoring.ts:209 — 요약에서 경보 기본 지표로 OfflinePartitionsCount를 들지만, 본문과 실습 어디에도 설명이나 조회가 없다 → jmx 단계에 `kafka.controller:type=KafkaController,name=OfflinePartitionsCount`를 읽는 명령과 설명을 넣거나, 요약에서 뺀다.
- [D-1] 13-monitoring.ts:199, 118 — alert e2는 "컨트롤러가 ISR에서 뺀다"를 k1의 제자리 펄스로 그린다. 그림에 컨트롤러가 없어 누가 누구에게 하는 일인지 보이지 않는다. traffic e2도 근거 없이 k2→group으로 그린다 → k3→(리더 컨트롤러 노드) controlled shutdown, 컨트롤러→k1 ISR 축소처럼 주체를 드러낸다.
