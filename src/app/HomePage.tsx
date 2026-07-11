import { Text } from '@/shared/components/ui';

export function HomePage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50">
      <div className="rounded-lg bg-white p-8 text-center shadow">
        <Text as="h1" variant="heading">
          Inicio — próximamente
        </Text>
      </div>
    </div>
  );
}
