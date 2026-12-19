# nginx-lab 채점 (회차 2, 2026-12-19)
트랙 평균: 97.9 / 90점 미만: 0장

| 장 | A/25 | B/20 | C/20 | D/15 | E/10 | F/10 | 합계 |
|---|---|---|---|---|---|---|---|
| 01-nginx-basics | 25 | 20 | 19 | 14 | 10 | 10 | 98 |
| 02-reload-logs | 25 | 20 | 20 | 14 | 9 | 10 | 98 |
| 03-server-name | 25 | 20 | 20 | 14 | 10 | 10 | 99 |
| 04-location | 25 | 20 | 20 | 13 | 9 | 10 | 97 |
| 05-static | 25 | 20 | 20 | 14 | 10 | 10 | 99 |
| 06-redirect | 25 | 20 | 20 | 14 | 10 | 10 | 99 |
| 07-reverse-proxy | 25 | 20 | 18 | 14 | 10 | 10 | 97 |
| 08-load-balancing | 25 | 19 | 20 | 14 | 9 | 10 | 97 |
| 09-tls | 25 | 20 | 20 | 13 | 10 | 10 | 98 |
| 10-rate-limit | 25 | 20 | 20 | 15 | 9 | 10 | 99 |
| 11-proxy-cache | 25 | 19 | 19 | 14 | 9 | 10 | 96 |
| 12-tuning-logs | 25 | 19 | 20 | 14 | 10 | 10 | 98 |

사실 확인 메모 (깎지 않음, 근거만 남김)
- nginx 1.30.9는 2026-12-09 stable로 nginx.org CHANGES-1.30에 있고, Docker Hub에 arm64 이미지가 있다. traefik/whoami:v1.12.0도 arm64 이미지가 있다.
- 1.29.7 CHANGES에 "upstream keepalive 기본 켜짐, proxy_http_version 기본 1.1, Connection 헤더 기본 미전송"이 있다. upstream 문서의 기본값은 `keepalive 32 local;`이다. 7·8·12장의 설명과 맞다.
- mime.types에서 .js는 여전히 application/javascript다 (5장 출력과 맞다).
- 5장 ETag(-13 = 19바이트, -6f = 111바이트), 12장 items.json 27981바이트와 gzip 1649바이트(gz=16.97, body_bytes_sent 1661 = 청크 틀 12바이트 포함), 11장 캐시 파일 이름(MD5)과 levels=1:2 경로는 직접 계산해 보니 모두 맞다.
- 11장의 "기본 키는 백엔드에 보낸 주소로 만든다"는 ngx_http_proxy_create_key 동작과 맞다.

## 깎은 이유 (장별)

### 01-nginx-basics (98)
- [C-1] 01-nginx-basics.ts:96 — "80처럼 1024보다 작은 포트는 root만 열 수 있어서 master가 연다"는 일반 리눅스에서는 맞지만, Docker는 20.10부터 컨테이너에 net.ipv4.ip_unprivileged_port_start=0을 걸어 컨테이너 안에서는 root가 아니어도 80을 열 수 있다. → "일반 리눅스에서는 1024 아래 포트를 root만 연다. 컨테이너는 이 제한을 풀어 두지만 nginx는 같은 구조를 그대로 쓴다"처럼 단서를 붙인다.
- [D-1] 01-nginx-basics.ts:113-116 — docker top의 답은 도커 데몬이 주는데, e4가 worker → pc 응답으로 그려져 명령 경로와 다르다. → e1·e4를 '컨테이너 프로세스 목록 조회'로 라벨을 바꾸거나 pc 제자리 펄스로 결과를 보여 준다.

### 02-reload-logs (98)
- [D-1] 02-reload-logs.ts:111-114 — logs 단계 이벤트가 두 개뿐이고, 에러 로그(stderr)로 가는 master 쪽 흐름(master-logs 엣지)이 쓰이지 않는다. → master → logs로 notice 줄이 stderr에 쌓이는 이벤트를 하나 더한다.
- [E-1] 02-reload-logs.ts:163 — `docker compose kill -s HUP nginx`에 예상 출력이 없고, 실행 뒤 무엇을 보면 되는지 check에도 없다. → `[+] Killing 1/1 ✔ Container 02-reload-logs-nginx-1  Killed`와 "로그에 SIGHUP 줄이 하나 더 생긴다"를 적는다.

### 03-server-name (99)
- [D-1] 03-server-name.ts:101-105 — up 단계에서 e3이 listen → pc 'server_name ×4' 응답인데, 실제 명령(nginx -T)은 실행 중 리스너가 아니라 새 nginx 프로세스가 설정 파일을 읽는 일이다(2장에서 그렇게 설명했다). → 설정 파일을 읽어 출력하는 흐름으로 라벨을 바꾼다.

### 04-location (97)
- [D-1] 04-location.ts:95-98 — up 단계 이벤트가 두 개이고 둘 다 상태를 크게 바꾸지 않는다(e2는 srv 제자리). → location 여섯 개가 srv 안 목록으로 쌓이는 칩을 넣는다.
- [D-1] 04-location.ts:156 — '^~ 붙이면 4' 이벤트에서 4번이 고른다고 하면서 l4 상태를 active가 아니라 idle로 둔다. sed와 reload가 다이어그램에 전혀 없다. → l4를 active로 바꾸고, 그 앞에 '설정 수정 + reload' 제어 이벤트를 한 박자 넣는다.
- [E-1] 04-location.ts:148 — sed && reload 명령에 예상 출력이 없다. reload는 `signal process started` 줄을 찍는다. → 다른 장처럼 출력을 적는다.

### 05-static (99)
- [D-1] 05-static.ts:138-141 — cache 단계 이벤트가 두 개라 location /(no-cache) 쪽 응답(두 번째 curl)이 그림에 없다. → nginx → spa → browser로 'no-cache' 응답 이벤트를 더한다.

### 06-redirect (99)
- [D-1] 06-redirect.ts:123-127 — fix 단계에서 설정 수정과 reload가 이벤트로 없고, 같은 요청을 다시 보내는 것부터 시작한다. → 'absolute_redirect off 추가 + reload' 제어 이벤트를 앞에 넣는다.

### 07-reverse-proxy (97)
- [C-2] 07-reverse-proxy.ts:97 — "출력의 요청 줄이 HTTP/1.1이다"를 1.29.7 기본값의 근거로 삼았는데, whoami는 Go의 `Request.Write`로 요청을 다시 찍고, 이 함수는 받은 버전과 상관없이 늘 `HTTP/1.1`을 쓴다(net/http request.go). 1.29.6 이하에서 HTTP/1.0으로 받아도 같은 줄이 나온다. 결론(1.29.7부터 HTTP/1.1 기본)은 맞지만 근거가 틀렸다. → "출력에 Connection: close 줄이 없다"를 근거로 쓰고, whoami의 요청 줄 버전은 증거가 되지 않는다고 적는다.
- [D-1] 07-reverse-proxy.ts:85-87 — up 단계 e1이 net 제자리 펄스이고, e3 'DNS: app'은 nginx가 시작할 때 이름을 푸는 일인데 요청처럼 보인다. → e3 설명에 "설정을 읽을 때 한 번 푼다"를 넣어 4단계의 reload 설명과 잇는다.
- [확인 필요] 07-reverse-proxy.ts:153, 163 — 멈춘 컨테이너 IP로 접속하면 보통 ARP 실패로 3초 안팎에 No route to host가 난다. "10초 남짓"과 이벤트 시각 14s가 실제보다 길 수 있다.

### 08-load-balancing (97)
- [B-1] 08-load-balancing.ts:182 — 7장(07-reverse-proxy.ts:148)은 "백엔드가 새 IP로 다시 뜨면 nginx를 reload해야 새 IP를 쓴다"고 가르쳤는데, 이 장은 app2를 다시 켠 뒤 reload 없이 app-2가 돌아온다고 기대한다. 두 장의 설명이 어긋난다. → `docker compose start app2 && docker compose exec nginx nginx -s reload && sleep 11 && …`로 바꾸거나, "IP가 같게 다시 붙는 경우에만 reload 없이 돌아온다"를 적는다.
- [E-1] 08-load-balancing.ts:101, 124, 182 — `uniq -c` 출력이 GNU 형식(7칸 폭, `      6 Hostname`)이다. 맥의 BSD uniq는 4칸 폭(`   6 Hostname`)으로 찍는다(12장은 맥 형식으로 적었다). 또 zone 단계 reload(123줄)에 출력이 없다. → 맥 형식으로 고치고 reload 출력을 적는다.
- [확인 필요] 08-load-balancing.ts:182 — Docker 기본 IPAM이 멈췄다 다시 켠 컨테이너에 같은 IP를 줄지는 버전에 따라 다를 수 있다. 다른 IP를 받으면 app-2가 돌아오지 않아 예상 출력과 달라진다.

### 09-tls (98)
- [D-1] 09-tls.ts:95-98 — cert 단계 이벤트가 두 개이고 e2는 cert 제자리 펄스라 '키 쌍 생성 → 자기 서명 → 파일 저장' 흐름이 보이지 않는다. → 키 생성, SAN 추가, 서명을 각각 한 박자로 나눈다.
- [D-1] 09-tls.ts:146-148 — verify 단계는 실패(-sS)와 성공(--cacert) 두 명령인데 이벤트는 실패 흐름만 있고 --cacert 성공 응답이 없다. → '--cacert로 검증 통과 → HTTP/2 200' 이벤트를 더한다.

### 10-rate-limit (99)
- [E-1] 10-rate-limit.ts:108, 132 — burst·nodelay 단계의 reload 명령에 예상 출력이 없고, nginx -t도 거치지 않는다(2장에서 세운 "검사 → reload" 절차와 다르다). → `nginx -t && nginx -s reload`로 맞추고 출력을 적는다.
- [확인 필요] 10-rate-limit.ts:155 — nodelay 단계에서 거부된 요청의 excess는 계산상 5.9 안팎이 나온다. 5.355는 요청 사이가 100ms쯤 벌어졌을 때 값이라 실제 출력과 다를 수 있다(값은 매번 달라 깎지 않음).

### 11-proxy-cache (96)
- [B-1] 11-proxy-cache.ts:130 — 8장과 같은 문제다. app을 다시 켠 뒤 reload 없이 EXPIRED(새로 받음)를 기대하지만, 7장은 새 IP면 reload가 필요하다고 가르쳤다. IP가 바뀌면 STALE이 다시 나온다. → `docker compose start app && docker compose exec nginx nginx -s reload && sleep 1 && …`로 바꾸거나 단서를 적는다.
- [C-1] 11-proxy-cache.ts:104 vs 146 — key 단계는 "기본 키는 $scheme$proxy_host$request_uri"라 하고, disk 단계는 키에 /api가 빠진 /slow가 들어간다고 한다. $request_uri는 클라이언트가 보낸 원래 URI(/api/slow?…)라 두 문장이 서로 어긋나 보인다. → key 단계에서 "문서상 기본값은 이렇지만 proxy_pass에 URI가 있으면 실제로는 백엔드에 보낼 URI로 만든다(4단계에서 확인)"를 미리 적는다.
- [E-1] 11-proxy-cache.ts:127 — stale 단계 첫 명령(캐시 채우기)에 예상 출력이 없다. hit 단계 뒤 10초가 지났다면 EXPIRED, 아니면 HIT이 나와 초보자가 헷갈린다. → 두 경우를 출력과 note로 적는다.

### 12-tuning-logs (98)
- [B-1] 12-tuning-logs.ts:60 — "python3 (macOS 기본 포함)"은 틀렸다. 맥의 /usr/bin/python3는 Xcode Command Line Tools를 설치하라는 안내만 띄우는 껍데기다. → "python3 (없으면 xcode-select --install 또는 brew install python)"로 고친다.
- [D-1] 12-tuning-logs.ts:109-113 — up 단계 이벤트 셋이 모두 제자리 펄스라 누가 누구에게 무엇을 하는지 보이지 않는다. → pc → html(파일 생성), pc → nginx(compose up)처럼 출발지와 도착지를 나눈다.
