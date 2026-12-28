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
