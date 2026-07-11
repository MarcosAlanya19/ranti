import { useNavigate } from 'react-router-dom';
import { Button, Text } from '@/shared/components/ui';
import { ROUTES } from '@/shared/constants';

export function HomePage() {
  const navigate = useNavigate();

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50">
      <div className="rounded-lg bg-white p-8 text-center shadow">
        <Text as="h1" variant="heading" className="mb-6">
          Inicio
        </Text>
        <Button onClick={() => navigate(ROUTES.SALES)}>Punto de venta</Button>
      </div>
    </div>
  );
}
