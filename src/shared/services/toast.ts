import { toast } from 'sonner';

// Only module allowed to import 'sonner' directly (enforced in eslint.config.js).
export { Toaster } from 'sonner';

export const notify = {
  success: (message: string) => toast.success(message),
  error: (message: string) => toast.error(message),
  info: (message: string) => toast.info(message),
  warning: (message: string) => toast.warning(message),
};
