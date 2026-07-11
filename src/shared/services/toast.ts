import { toast } from 'sonner';

// The ONLY module allowed to import 'sonner' directly — enforced by the
// no-restricted-imports override in eslint.config.js. Everything else must
// go through this wrapper (both `notify` and the re-exported `Toaster`) so
// the toast library stays swappable.
export { Toaster } from 'sonner';

export const notify = {
  success: (message: string) => toast.success(message),
  error: (message: string) => toast.error(message),
  info: (message: string) => toast.info(message),
};
