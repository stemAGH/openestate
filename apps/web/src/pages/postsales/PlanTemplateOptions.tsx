import { useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api';

interface PlanTemplate {
  id: string;
  name: string;
  _count: { milestones: number };
}

export function usePlanTemplates(selectedId?: string) {
  const { data, isLoading } = useQuery<{ data: PlanTemplate[] }>({
    queryKey: ['payment-plan-templates'],
    queryFn: () => api('/masters/payment-plan-templates?limit=100'),
  });
  const templates = data?.data ?? [];
  const selected = templates.find((t) => t.id === selectedId);
  return { templates, selected, isLoading, usable: !!selected && selected._count.milestones > 0 };
}

export default function PlanTemplateOptions({ templates }: { templates: PlanTemplate[] }) {
  return (
    <>
      <option value="">Select a template</option>
      {templates.map((t) => (
        <option key={t.id} value={t.id} disabled={!t._count.milestones}>
          {t.name}{!t._count.milestones && ' (no milestones)'}
        </option>
      ))}
    </>
  );
}
