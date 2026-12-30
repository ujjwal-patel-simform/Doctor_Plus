export interface StoredRecord {
  id: string;
  createdAt: string;
  updatedAt: string;
}

export type Entity<T> = T & StoredRecord;

/** The fields a caller may set. The store owns id and timestamps. */
export type Fields<T> = Omit<T, keyof StoredRecord>;

export interface Repository<T extends object> {
  list(): Promise<Entity<T>[]>;
  get(id: string): Promise<Entity<T> | undefined>;
  add(fields: Fields<T>): Promise<Entity<T>>;
  update(id: string, changes: Partial<Fields<T>>): Promise<Entity<T> | undefined>;
  delete(id: string): Promise<boolean>;
}

/** Why nothing is saved: a code, or a code with what goes with it. */
export type Refusing = string | { refusal: string };

/** Whether this is a record, or the fields of one, and not a refusal. */
export const isSaved = <Saved extends object>(result: Saved | Refusing): result is Saved =>
  typeof result !== 'string' && !('refusal' in result);

/**
 * Adds a record. `create` is given the others, and returns the record, or a
 * refusal, which is passed back and saves nothing. Call it in a transaction.
 */
export async function addUnlessRefused<T extends object, Refusal extends Refusing>(
  repository: Repository<T>,
  create: (all: Entity<T>[]) => Fields<T> | Refusal,
): Promise<Entity<T> | Refusal> {
  const result = create(await repository.list());
  return isSaved<Fields<T>>(result) ? repository.add(result) : (result as Refusal);
}

/**
 * Changes a record. `change` returns the fields to save, or a refusal, which is
 * passed back and saves nothing. Undefined when there is no such record. Call it
 * in a transaction.
 */
export async function changeUnlessRefused<T extends object, Refusal extends Refusing>(
  repository: Repository<T>,
  id: string,
  change: (record: Entity<T>, all: Entity<T>[]) => Partial<Fields<T>> | Refusal,
): Promise<Entity<T> | Refusal | undefined> {
  const all = await repository.list();
  const record = all.find((other) => other.id === id);
  if (!record) return undefined;
  const result = change(record, all);
  return isSaved<Partial<Fields<T>>>(result) ? repository.update(id, result) : (result as Refusal);
}
