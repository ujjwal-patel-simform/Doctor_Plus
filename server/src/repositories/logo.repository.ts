import { readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { syncDirectory, writeFileAtomic } from './atomic-file.js';

/** One file per User in the data directory. `userId` must be a stored User's id. */
export const logoRepository = ({ dir }: { dir: string }) => {
  const pathOf = (userId: string) => join(dir, `logo-${userId}`);
  return {
    async read(userId: string): Promise<Buffer | undefined> {
      try {
        return await readFile(pathOf(userId));
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
        throw error;
      }
    },
    save: (userId: string, content: Buffer) => writeFileAtomic(pathOf(userId), content),
    async remove(userId: string) {
      await rm(pathOf(userId), { force: true });
      await syncDirectory(dir);
    },
  };
};

export type LogoRepository = ReturnType<typeof logoRepository>;
