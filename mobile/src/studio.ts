export type Person = { id: string; name: string; created_at: string };
export type Result = Person & {
  subject_id: string;
  mode: 'demo' | 'remote';
  decision: 'demo' | 'review' | 'matched' | 'not_matched';
  score?: number;
};
export type Catalog = { people: Person[]; records: Result[] };
export const empty = (): Catalog => ({ people: [], records: [] });
export function decision(r: Result) {
  if (r.mode === 'demo' && r.decision === 'demo')
    return '演示完成 · 未识别身份';
  if (r.mode !== 'remote') return '未知结果 · 请复核';
  if (r.decision === 'review') return '需要人工复核';
  if (typeof r.score !== 'number' || !(r.score >= 0 && r.score <= 1))
    return '未知结果 · 请复核';
  const score = (r.score * 100).toFixed(1) + '%';
  if (r.decision === 'matched') return '模型匹配 · ' + score;
  if (r.decision === 'not_matched') return '模型未匹配 · ' + score;
  return '未知结果 · 请复核';
}
export function validate(name: string, photo: string, consent: boolean) {
  if (
    !name.trim() ||
    Array.from(name.trim()).length > 50 ||
    /[\x00-\x1f\x7f]/.test(name)
  )
    throw Error('请填写有效的姓名或演示代号');
  if (
    !/^data:image\/(png|jpeg);base64,[a-zA-Z0-9+/]+=*$/.test(photo) ||
    photo.split(',')[1].length > 4194304
  )
    throw Error('请先选择有效图片，最大 3 MB');
  if (!consent) throw Error('每次操作都需要单独确认授权');
}
export function local(
  c: Catalog,
  id: string,
  action: 'enroll' | 'verify' | 'remove',
  value: string,
): Catalog {
  const created_at = new Date().toISOString();
  if (action === 'enroll') {
    if (c.people.length >= 100) throw Error('请先删除部分演示人员');
    return { ...c, people: [{ id, name: value, created_at }, ...c.people] };
  }
  if (action === 'remove')
    return {
      people: c.people.filter((p) => p.id !== value),
      records: c.records.filter((r) => r.subject_id !== value),
    };
  const person = c.people.find((p) => p.id === value);
  if (!person) throw Error('请先登记人员');
  return {
    ...c,
    records: [
      {
        id,
        created_at,
        name: person.name,
        subject_id: value,
        mode: 'demo',
        decision: 'demo',
      } as Result,
      ...c.records,
    ].slice(0, 100),
  };
}

export const server = 'http://127.0.0.1:8080';
export class StudioAPI {
  private token: string;
  constructor(token = '') {
    this.token = token;
  }
  async request<T>(
    path: string,
    method = 'GET',
    body?: unknown,
    signal?: AbortSignal,
  ): Promise<T> {
    const controller = new AbortController();
    const cancel = () => controller.abort();
    if (signal?.aborted) cancel();
    signal?.addEventListener('abort', cancel);
    const timer = setTimeout(cancel, 12000);
    try {
      const result = await fetch(server + '/api/' + path, {
        method,
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          ...(this.token ? { Authorization: 'Bearer ' + this.token } : {}),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      if (!result.ok)
        throw new Problem(
          (
            {
              401: '需要有效的访问令牌',
              404: '记录不存在，请刷新',
              429: '服务繁忙，请稍后再试',
              502: '模型服务不可用',
            } as Record<number, string>
          )[result.status] ?? '服务拒绝请求，请检查输入',
        );
      return result.status === 204 ? (undefined as T) : await result.json();
    } catch (e) {
      if (e instanceof Problem) throw e;
      throw new Problem(
        method === 'GET'
          ? '无法连接本机服务，请检查网络'
          : '结果未知，请刷新核对，勿重复提交',
      );
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', cancel);
    }
  }
  async list(signal?: AbortSignal): Promise<Catalog> {
    const [people, records] = await Promise.all([
      this.request<Person[]>('subjects', 'GET', undefined, signal),
      this.request<Result[]>('records', 'GET', undefined, signal),
    ]);
    if (!Array.isArray(people) || !Array.isArray(records))
      throw new Problem('服务数据格式异常');
    return { people, records };
  }
}
export class Problem extends Error {}
