import { Inbox } from 'lucide-react';

export default function EmptyState({
  title, description, actionLabel, onAction,
}: { title: string; description: string; actionLabel?: string; onAction?: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-16 text-gray-500">
      <Inbox size={36} className="text-gray-300 mb-3" />
      <div className="font-medium text-gray-700">{title}</div>
      <div className="text-sm mt-1 max-w-sm">{description}</div>
      {actionLabel && onAction && (
        <button onClick={onAction} className="btn-primary mt-4">{actionLabel}</button>
      )}
    </div>
  );
}
