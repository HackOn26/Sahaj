import { ReactNode } from 'react';

interface EmptyStateProps {
  icon?: ReactNode;
  title: string;
  subtitle?: string;
  actions?: ReactNode[];
}

export function EmptyState({ icon, title, subtitle, actions }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center py-12 px-4 text-center">
      {icon && (
        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
          {icon}
        </div>
      )}
      <h3 className="text-base font-semibold text-foreground mb-1">{title}</h3>
      {subtitle && (
        <p className="text-sm text-muted-foreground mb-6 max-w-sm">{subtitle}</p>
      )}
      {actions && actions.length > 0 && (
        <div className="flex flex-wrap gap-2 justify-center">
          {actions.map((action, i) => (
            <div key={i}>{action}</div>
          ))}
        </div>
      )}
    </div>
  );
}
