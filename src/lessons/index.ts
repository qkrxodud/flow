import metas from 'virtual:lesson-meta'
import type { Category, Lesson, LessonMeta } from './types'

export const categories: { id: Category; label: string }[] = [
  { id: 'flows', label: '흐름 상세' },
  { id: 'docker', label: '도커' },
  { id: 'docker-lab', label: '도커 실습' },
  { id: 'kafka', label: '카프카' },
  { id: 'kafka-lab', label: '카프카 실습' },
  { id: 'k8s', label: '쿠버네티스' },
  { id: 'lab', label: '쿠버네티스 실습' },
  { id: 'nginx', label: 'Nginx' },
  { id: 'nginx-lab', label: 'Nginx 실습' },
  { id: 'cicd', label: 'CI/CD' },
  { id: 'cicd-lab', label: 'CI/CD 실습' },
]

function categoryOrder(c: Category): number {
  return categories.findIndex((x) => x.id === c)
}

// 레슨 파일은 export default 로 Lesson 하나를 내보낸다. 목차용 메타데이터는 빌드 시점에
// 추출해 두고(virtual:lesson-meta), 본문은 레슨마다 따로 청크로 나눠 필요할 때 불러온다.
const loaders = import.meta.glob<Lesson>('./*/*.ts', { import: 'default' })
const fileById = new Map(metas.map((m) => [m.id, m.file]))

export const lessons: LessonMeta[] = metas
  .map(({ id, category, order, title, subtitle, overviewFlow, section }) => ({ id, category, order, title, subtitle, overviewFlow, section }))
  .sort((a, b) => categoryOrder(a.category) - categoryOrder(b.category) || a.order - b.order)

export function findLesson(id: string): LessonMeta | undefined {
  return lessons.find((l) => l.id === id)
}

const cache = new Map<string, Promise<Lesson>>()

/** 레슨 본문을 불러온다. 같은 id는 한 번만 받는다. 실패하면 캐시를 비워 다시 시도할 수 있게 한다. */
export function loadLesson(id: string): Promise<Lesson> {
  let p = cache.get(id)
  if (!p) {
    const load = loaders[fileById.get(id) ?? '']
    p = load ? load() : Promise.reject(new Error(`레슨 "${id}" 없음`))
    p.catch(() => cache.delete(id))
    cache.set(id, p)
  }
  return p
}
