import { changePostgresPassword, createPostgresAccount, findPostgresUser } from './postgres-auth';
import { getPostgresPool } from './postgres';
import { PostgresQuery, identifier, postgresError } from './postgres-query';

const rpcFunctions = new Set(['resource_library_mutate', 'resource_library_list', 'resource_library_ancestors']);
const invalidSession = { message: '认证失败' };

export function getPostgresClient(token?: string) {
  let identity: ReturnType<typeof findPostgresUser> | undefined;
  const currentUser = () => identity ??= findPostgresUser(token);
  return {
    from: (table: string) => new PostgresQuery(table, async () => !token || Boolean(await currentUser())),
    async rpc(name: string, values: Record<string, unknown>) {
      try {
        if (token || !rpcFunctions.has(name)) throw new Error('Unsupported database function');
        const entries = Object.entries(values);
        const argumentsSql = entries.map(([key], index) => identifier(key) + ' => $' + (index + 1));
        const result = await getPostgresPool().query(
          'select * from public.' + identifier(name) + '(' + argumentsSql.join(', ') + ')',
          entries.map(([, value]) => value),
        );
        return { data: name === 'resource_library_mutate' ? result.rows[0]?.[name] : result.rows, error: null };
      } catch (error) {
        return { data: null, error: postgresError(error) };
      }
    },
    auth: {
      async getUser(providedToken?: string) {
        const user = providedToken && providedToken !== token ? await findPostgresUser(providedToken) : await currentUser();
        return { data: { user }, error: user ? null : invalidSession };
      },
      async updateUser({ password }: { password: string }) {
        try {
          return { error: (await changePostgresPassword(token, password)) === true ? null : invalidSession };
        } catch (error) {
          return { error: postgresError(error) };
        }
      },
      admin: {
        async createUser({ email, password, user_metadata = {}, app_metadata }: {
          email: string; password: string; user_metadata?: Record<string, unknown>;
          app_metadata?: Record<string, unknown>;
        }) {
          if (token) return { data: { user: null }, error: invalidSession };
          try {
            const user = await createPostgresAccount(email, password, user_metadata, false, app_metadata?.must_change_password === true);
            return { data: { user }, error: null };
          } catch (error) {
            return { data: { user: null }, error: postgresError(error) };
          }
        },
        async deleteUser(id: string) {
          if (token) return { error: invalidSession };
          try {
            await getPostgresPool().query('delete from workflow_auth.accounts where id = $1', [id]);
            return { error: null };
          } catch (error) {
            return { error: postgresError(error) };
          }
        },
      },
    },
  };
}
