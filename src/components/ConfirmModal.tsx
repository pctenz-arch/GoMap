import React from 'react';

interface ConfirmModalProps {
  isOpen: boolean;
  title: string;
  message: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmModal({ isOpen, title, message, onConfirm, onCancel }: ConfirmModalProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-[9999] flex items-center justify-center p-4 animate-in fade-in duration-200">
      <div className="bg-white rounded-2xl w-full max-w-sm overflow-hidden shadow-2xl animate-in zoom-in-95 duration-200">
        <div className="p-6">
          <h3 className="text-xl font-bold text-gray-900 mb-2">{title}</h3>
          <p className="text-gray-600 text-[15px] leading-relaxed">{message}</p>
        </div>
        <div className="flex border-t border-gray-100">
          <button 
            onClick={onCancel}
            className="flex-1 py-4 text-[15px] font-semibold text-gray-500 hover:bg-gray-50 transition-colors"
          >
            Hủy
          </button>
          <div className="w-[1px] bg-gray-100"></div>
          <button 
            onClick={onConfirm}
            className="flex-1 py-4 text-[15px] font-bold text-red-500 hover:bg-red-50 transition-colors"
          >
            Xóa
          </button>
        </div>
      </div>
    </div>
  );
}
