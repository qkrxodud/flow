# init-setting-project

Claude Code로 새 프로젝트를 시작할 때 쓰는 하네스 템플릿이다. 포크하거나 "Use this template"으로 복사해서 시작한다.

## 들어 있는 것

| 경로 | 내용 |
|---|---|
| `CLAUDE.md` | 세션마다 읽히는 진입점. 아래 문서들을 가리킨다 |
| `.claude/settings.json` | 커밋, 푸시, `rm`은 실행 전에 묻는다 |
| `docs/SDD-PROMPT.md` | SDD 작업 규칙: 킥오프 → spec → domain → ADR → plan → 구현 → 대조 |
| `docs/templates/` | 킥오프, spec, domain, ADR, plan, 일지 템플릿 |
| `docs/{brainstorming,spec,domain,adr,plan,journal}/` | SDD 문서가 쌓이는 곳 (처음에는 비어 있다) |
| `docs/conventions/java.md` | Java 코딩 컨벤션 |
| `docs/harness/memory.md` | 저장소 메모리 사용 규칙 |
| `memory/` | 저장소에 커밋되는 작업 지식. `MEMORY.md`가 목차다 |
| `docs/하네스 덜어내기 읽기 노트.md` | 하네스 설계의 배경. 구조는 최소로 두고 필요할 때 더한다 |

## 시작하는 법

1. 이 저장소를 포크하거나 복사한다.
2. 쓰지 않는 컨벤션 문서는 지우거나 바꾼다. Java가 아니면 `CLAUDE.md`의 "코드" 절을 고친다.
3. Claude Code를 열고 "킥오프"라고 말한다.

## 설계 원칙

- 규칙은 한 곳에만 둔다. `CLAUDE.md`는 포인터만 두고 내용은 `docs/`에 둔다.
- 스킬, 커맨드, 훅, 서브에이전트는 기본으로 넣지 않았다. 필요가 확인되면 하나씩 더하고 전후를 비교한다.
- 참고: [에이전트 메모리 구성요소](https://qkrxodud.github.io/tech-blog/posts/agent-memory-components/)
