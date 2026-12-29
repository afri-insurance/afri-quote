interface EtudesQuoteRecapRowProps {
  label: string;
  value: string;
}

export function EtudesQuoteRecapRow({ label, value }: EtudesQuoteRecapRowProps) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-gray-200 pb-3 last:border-0 last:pb-0">
      <span className="font-semibold text-text-main">{label}</span>
      <span className="text-right text-text-main">{value}</span>
    </div>
  );
}
