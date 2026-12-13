import React from "react";
import Image from "next/image";

interface EmptyStateProps {
  title: string;
  description: string;
  actionText?: string;
  onAction?: () => void;
  showPhoto?: boolean;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  title,
  description,
  actionText,
  onAction,
  showPhoto = false,
}) => {
  return (
    <div className="border border-dashed border-[#D8D5CD] bg-[#FAF9F6] p-8 text-center rounded-xs my-4">
      {showPhoto && (
        <div className="w-24 h-16 mx-auto mb-3 relative overflow-hidden rounded-xs border border-[#D8D5CD] grayscale contrast-90 opacity-75">
          <Image
            src="/images/station_desk.jpg"
            alt="Police station duty desk"
            fill
            className="object-cover"
          />
        </div>
      )}
      <div className="font-serif text-slate-800 text-sm font-semibold mb-1">
        {title}
      </div>
      <p className="text-xs text-slate-500 max-w-sm mx-auto font-sans mb-3">
        {description}
      </p>
      {actionText && onAction && (
        <button
          onClick={onAction}
          className="inline-flex items-center px-3 py-1.5 text-xs font-medium bg-[#0F172A] hover:bg-slate-800 text-white rounded-xs border border-slate-700 transition-colors"
        >
          {actionText}
        </button>
      )}
    </div>
  );
};
