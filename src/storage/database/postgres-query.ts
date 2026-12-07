import { getPostgresPool } from './postgres';

type Row = Record<string, unknown>;
type Condition = (bind: (value: unknown) => string) => string;

export function identifier(value: string): string {
  if (!/^[a-z_][a-z0-9_]*$/i.test(value)) throw new Error('Invalid database identifier');
  return '"' + value + '"';
}

function column(path: string): string {
  const [name, ...keys] = path.split(/(->>?)/);
  let expression = 't.' + identifier(name);
  for (let index = 0; index < keys.length; index += 2) {
    identifier(keys[index + 1]);
    expression += keys[index] + "'" + keys[index + 1] + "'";
  }
  return expression;
}

function splitList(value: string): string[] {
  let depth = 0;
  let start = 0;
  const items = [];
  for (let index = 0; index < value.length; index++) {
    if (value[index] === '(') depth++;
    if (value[index] === ')') depth--;
    if (value[index] === ',' && depth === 0) {
      items.push(value.slice(start, index).trim());
      start = index + 1;
    }
  }
  items.push(value.slice(start).trim());
  return items;
}

const operators: Record<string, string> = { eq: '=', neq: '<>', gt: '>', gte: '>=', lte: '<=', ilike: 'ilike' };

function condition(path: string, operator: string, value: unknown): Condition {
  return bind => {
    const field = column(path);
    if (operator === 'is') {
      if (value === null) return field + ' is null';
      if (typeof value === 'boolean') return field + (value ? ' is true' : ' is false');
      throw new Error('Unsupported IS predicate');
    }
    if (operator === 'in' && Array.isArray(value)) return field + ' = any(' + bind(value) + ')';
    if (operator === 'contains') return field + ' @> ' + bind(JSON.stringify(value)) + '::jsonb';
    if (!Object.hasOwn(operators, operator)) throw new Error('Unsupported database predicate');
    return field + ' ' + operators[operator] + ' ' + bind(value);
  };
}

function restCondition(expression: string): Condition {
  if (expression.startsWith('and(') && expression.endsWith(')')) {
    const group = splitList(expression.slice(4, -1)).map(restCondition);
    return bind => '(' + group.map(item => item(bind)).join(' and ') + ')';
  }
  const match = /^([\w>\-]+)\.(not\.)?(eq|ilike|is|in)\.([\s\S]*)$/.exec(expression);
  if (!match) throw new Error('Invalid database predicate');
  const [, field, negate, operator, input] = match;
  const value = operator === 'in' && input.startsWith('(') && input.endsWith(')')
    ? splitList(input.slice(1, -1)) : operator === 'is' && input === 'null' ? null : input;
  const predicate = condition(field, operator, value);
  return bind => negate ? 'not (' + predicate(bind) + ')' : predicate(bind);
}

export function postgresError(error: unknown) {
  const code = typeof error === 'object' && error !== null && 'code' in error ? String(error.code) : '';
  const message = typeof error === 'object' && error !== null && 'message' in error && ['P0001', '42703'].includes(code)
    ? String(error.message) : 'PostgreSQL operation failed';
  return { code, message };
}

export class PostgresQuery {
  private operation = 'select';
  private projection: string | null = null;
  private exactCount = false;
  private head = false;
  private conditions: Condition[] = [];
  private ordering: string[] = [];
  private offset = 0;
  private pageSize: number | undefined;
  private cardinality: 'single' | 'maybeSingle' | undefined;
  private rows: Row[] = [];
  private conflict: { onConflict?: string; ignoreDuplicates?: boolean } = {};

  constructor(private table: string, private authorized: () => Promise<boolean>) {}

  select(columns = '*', options?: { count?: string; head?: boolean }) {
    this.projection = columns;
    this.exactCount = options?.count === 'exact';
    this.head = options?.head === true;
    return this;
  }

  insert(rows: Row | Row[]) { this.operation = 'insert'; this.rows = [rows].flat(); return this; }
  update(row: Row) { this.operation = 'update'; this.rows = [row]; return this; }
  delete() { this.operation = 'delete'; return this; }
  upsert(rows: Row | Row[], options: typeof this.conflict = {}) {
    this.insert(rows);
    this.operation = 'upsert';
    this.conflict = options;
    return this;
  }

  private where(path: string, operator: string, value: unknown, negate = false) {
    const predicate = condition(path, operator, value);
    this.conditions.push(bind => negate ? 'not (' + predicate(bind) + ')' : predicate(bind));
    return this;
  }

  eq(path: string, value: unknown) { return this.where(path, 'eq', value); }
  neq(path: string, value: unknown) { return this.where(path, 'neq', value); }
  gt(path: string, value: unknown) { return this.where(path, 'gt', value); }
  gte(path: string, value: unknown) { return this.where(path, 'gte', value); }
  lte(path: string, value: unknown) { return this.where(path, 'lte', value); }
  ilike(path: string, value: unknown) { return this.where(path, 'ilike', value); }
  contains(path: string, value: unknown) { return this.where(path, 'contains', value); }
  is(path: string, value: unknown) { return this.where(path, 'is', value); }
  in(path: string, value: unknown[]) { return this.where(path, 'in', value); }
  not(path: string, operator: string, value: unknown) { return this.where(path, operator, value, true); }

  or(expression: string) {
    const predicates = splitList(expression).map(restCondition);
    this.conditions.push(bind => '(' + predicates.map(item => item(bind)).join(' or ') + ')');
    return this;
  }

  order(path: string, options?: { ascending?: boolean }) {
    this.ordering.push(column(path) + (options?.ascending === false ? ' desc' : ' asc'));
    return this;
  }

  limit(size: number) { this.pageSize = size; return this; }
  range(start: number, end: number) { this.offset = start; this.pageSize = end - start + 1; return this; }
  single() { this.cardinality = 'single'; return this; }
  maybeSingle() { this.cardinality = 'maybeSingle'; return this; }

  private selectColumns() {
    const joins: string[] = [];
    const columns = splitList(this.projection ?? '*').map(field => {
      if (field === '*') return 't.*';
      const relation = /^(roles|permissions)(!inner)?\(([^()]+)\)$/.exec(field);
      if (!relation) return column(field);
      const [, name, inner, attributes] = relation;
      const key = name === 'roles' && this.table === 'profiles' ? 'role_id'
        : name === 'permissions' && this.table === 'role_permissions' ? 'permission_id' : null;
      if (!key) throw new Error('Unsupported database relation');
      const shape = splitList(attributes).flatMap(attribute => [ "'" + identifier(attribute).slice(1, -1) + "'", 'r.' + identifier(attribute) ]);
      joins.push((inner ? ' join ' : ' left join ') + 'public.' + identifier(name) + ' r on r.id = t.' + identifier(key));
      return 'case when r.id is not null then json_build_object(' + shape.join(', ') + ') end as ' + identifier(name);
    });
    return { projection: columns.join(', '), joins: joins.join('') };
  }

  private async execute() {
    try {
      if (!await this.authorized()) return { data: null, count: null, error: { code: '401', message: '认证失败' } };
      const values: unknown[] = [];
      const bind = (value: unknown) => '$' + values.push(value);
      const table = 'public.' + identifier(this.table);
      const where = this.conditions.length ? ' where ' + this.conditions.map(item => item(bind)).join(' and ') : '';
      const { projection, joins } = this.selectColumns();
      const pool = getPostgresPool();
      let count = null;
      let statement: string;

      if (this.operation === 'select') {
        const source = table + ' t' + joins + where;
        if (this.exactCount) {
          const result = await pool.query('select count(*) from ' + source, values);
          count = Number(result.rows[0].count);
        }
        if (this.head) return { data: null, count, error: null };
        const order = this.ordering.length ? ' order by ' + this.ordering.join(', ') : '';
        statement = 'select ' + projection + ' from ' + source + order +
          ' limit ' + bind(this.pageSize ?? (this.cardinality ? 2 : 1000)) + ' offset ' + bind(this.offset);
      } else if (this.operation === 'delete') {
        statement = 'delete from ' + table + ' t' + where;
      } else if (this.operation === 'update') {
        const assignments = Object.entries(this.rows[0]).filter(([, value]) => value !== undefined)
          .map(([key, value]) => {
            const field = identifier(key);
            return field + ' = (json_populate_record(null::' + table + ', ' +
              bind(JSON.stringify({ [key]: value })) + '::json)).' + field;
          });
        if (!assignments.length) return { data: null, count, error: null };
        statement = 'update ' + table + ' t set ' + assignments.join(', ') + where;
      } else {
        if (!this.rows.length) return { data: this.projection ? [] : null, count, error: null };
        // json_populate_record converts JSON arrays and objects using the destination column type.
        const fields = Array.from(new Set(this.rows.flatMap(row => Object.keys(row).filter(key => row[key] !== undefined))));
        const columns = fields.map(identifier);
        const records = this.rows.map(row => {
          const record = bind(JSON.stringify(row));
          return '(' + fields.map((field, index) => row[field] === undefined ? 'default'
            : '(json_populate_record(null::' + table + ', ' + record + '::json)).' + columns[index]).join(', ') + ')';
        });
        statement = 'insert into ' + table + ' as t (' + columns.join(', ') + ') values ' + records.join(', ');
        if (this.operation === 'upsert') {
          const keys = splitList(this.conflict.onConflict ?? 'id');
          const assignments = fields.filter(field => !keys.includes(field))
            .map(field => identifier(field) + ' = excluded.' + identifier(field));
          statement += ' on conflict (' + keys.map(identifier).join(', ') + ') ' +
            (this.conflict.ignoreDuplicates || !assignments.length ? 'do nothing' : 'do update set ' + assignments.join(', '));
        }
      }

      if (this.operation !== 'select' && this.projection) {
        if (joins) throw new Error('Unsupported mutation projection');
        statement += ' returning ' + projection;
      }
      const returnsRows = this.operation === 'select' || this.projection;
      if (returnsRows) {
        statement = 'with result as (' + statement + ') select row_to_json(result) as data from result';
      }
      const result = await pool.query(statement, values);
      const rows = result.rows.map(row => row.data);
      if (!this.projection && this.operation !== 'select') return { data: null, count, error: null };
      if (this.cardinality) {
        if (rows.length > 1 || (rows.length === 0 && this.cardinality === 'single')) {
          return { data: null, count, error: { code: 'PGRST116', message: 'Expected one database row' } };
        }
        return { data: rows[0] ?? null, count, error: null };
      }
      return { data: rows, count, error: null };
    } catch (error) {
      return { data: null, count: null, error: postgresError(error) };
    }
  }

  then<TResult1 = Awaited<ReturnType<PostgresQuery['execute']>>, TResult2 = never>(
    resolve?: ((value: Awaited<ReturnType<PostgresQuery['execute']>>) => TResult1 | PromiseLike<TResult1>) | null,
    reject?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ) { return this.execute().then(resolve, reject); }
}
