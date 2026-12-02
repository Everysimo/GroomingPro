import React, { useState, useEffect } from 'react';
import { Check, AlertCircle } from 'lucide-react';
import { getContrastColor } from '../lib/utils';

interface ColorPickerProps {
  value: string;
  onChange: (color: string) => void;
}

const PRESET_COLORS = [
  '#ef4444', // Red 500
  '#f97316', // Orange 500
  '#f59e0b', // Amber 500
  '#eab308', // Yellow 500
  '#84cc16', // Lime 500
  '#22c55e', // Green 500
  '#10b981', // Emerald 500
  '#14b8a6', // Teal 500
  '#06b6d4', // Cyan 500
  '#0ea5e9', // Sky 500
  '#3b82f6', // Blue 500
  '#6366f1', // Indigo 500
  '#8b5cf6', // Violet 500
  '#a855f7', // Purple 500
  '#d946ef', // Fuchsia 500
  '#ec4899', // Pink 500
  '#f43f5e', // Rose 500
  '#64748b', // Slate 500
  '#71717a', // Zinc 500
  '#78716c', // Stone 500
];

const ColorPicker: React.FC<ColorPickerProps> = ({ value, onChange }) => {
  const [hexInput, setHexInput] = useState(value);
  const [isValid, setIsValid] = useState(true);

  useEffect(() => {
    setHexInput(value);
  }, [value]);

  const handleHexChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newVal = e.target.value;
    setHexInput(newVal);
    
    // Simple hex validation
    if (/^#[0-9A-F]{6}$/i.test(newVal)) {
      setIsValid(true);
      onChange(newVal);
    } else {
      setIsValid(false);
    }
  };

  const contrastColor = getContrastColor(isValid ? hexInput : '#ffffff');

  return (
    <div className="space-y-4">
      <label className="block text-sm font-medium text-gray-700">Colore Servizio</label>
      
      {/* Preset Colors Grid */}
      <div className="grid grid-cols-5 gap-2">
        {PRESET_COLORS.map((color) => (
          <button
            key={color}
            type="button"
            onClick={() => onChange(color)}
            className={`w-8 h-8 rounded-full focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-purple-500 transition-transform hover:scale-110 flex items-center justify-center`}
            style={{ backgroundColor: color }}
            aria-label={`Select color ${color}`}
          >
            {value.toLowerCase() === color.toLowerCase() && (
              <Check size={16} color={getContrastColor(color)} />
            )}
          </button>
        ))}
      </div>

      {/* Custom Input & Preview */}
      <div className="flex items-center space-x-3">
        <div className="relative flex-1">
          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
            <span className="text-gray-500">#</span>
          </div>
          <input
            type="text"
            value={hexInput.replace('#', '')}
            onChange={(e) => handleHexChange({ ...e, target: { ...e.target, value: '#' + e.target.value } })}
            className={`pl-7 block w-full rounded-md border-gray-300 shadow-sm focus:ring-purple-500 focus:border-purple-500 sm:text-sm ${!isValid ? 'border-red-500 text-red-600' : ''}`}
            placeholder="RRGGBB"
            maxLength={6}
          />
        </div>
        
        <div 
          className="h-9 w-24 rounded-md shadow-sm border border-gray-200 flex items-center justify-center text-xs font-bold transition-colors"
          style={{ 
            backgroundColor: isValid ? hexInput : '#ffffff',
            color: contrastColor
          }}
        >
          {isValid ? 'Preview' : '?'}
        </div>
      </div>
      
      {!isValid && (
        <div className="flex items-center text-xs text-red-500 mt-1">
          <AlertCircle size={12} className="mr-1" />
          <span>Formato colore non valido (usa #RRGGBB)</span>
        </div>
      )}
      
      {isValid && (
        <div className="text-xs text-gray-500 mt-1">
          Testo consigliato: <span style={{ fontWeight: 'bold' }}>{contrastColor === 'white' ? 'Bianco' : 'Nero'}</span> per massimo contrasto.
        </div>
      )}
    </div>
  );
};

export default ColorPicker;
