/** Opens the backup window from anywhere, with a file if one has been picked already. BackupDialog listens. */

type Listener = (file?: File) => void;
let listener: Listener | null = null;

export const showBackup: Listener = (file) => listener?.(file);

export function onShowBackup(next: Listener): () => void {
  listener = next;
  return () => {
    if (listener === next) listener = null;
  };
}
