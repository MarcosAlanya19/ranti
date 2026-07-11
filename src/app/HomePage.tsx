import { useNavigate } from 'react-router-dom';
import { Button, Text } from '@/shared/components/ui';
import { ROUTES } from '@/shared/constants';

export function HomePage() {
  const navigate = useNavigate();

  return (
    <div className="flex flex-1 items-center justify-center">
      <div className="flex flex-col items-center gap-6 rounded-lg bg-white p-8 text-center shadow">
        <Text as="h1" variant="heading">
          Inicio
        </Text>
        <div className="flex justify-center gap-3">
          <Button onClick={() => navigate(ROUTES.SALES)}>Punto de venta</Button>
          <Button variant="secondary" onClick={() => navigate(ROUTES.INVENTORY)}>
            Inventario
          </Button>
          <Button variant="secondary" onClick={() => navigate(ROUTES.ALERTS)}>
            Alertas
          </Button>
        </div>
      </div>
    </div>
  );
}
