import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { DayHeader } from './DayHeader';

describe('DayHeader', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders correctly for non-today date in week view', () => {
    // Set system time to 2023-10-10 (Tuesday)
    vi.setSystemTime(new Date('2023-10-10'));
    
    // Render for 2023-10-11 (Wednesday)
    const date = new Date('2023-10-11'); 
    
    render(<DayHeader date={date} viewType="timeGridWeek" onClick={() => {}} />);

    // Check for day number
    expect(screen.getByText('11')).toBeInTheDocument();
    
    // Check for day name (mercoledì -> mer)
    // Note: in 'it-IT', short weekday might be 'mer'
    expect(screen.getByText(/mer/i)).toBeInTheDocument();
    
    // Should NOT have active styles
    const dayNumber = screen.getByText('11');
    expect(dayNumber).not.toHaveClass('bg-blue-600');
  });

  it('renders correctly for today in week view', () => {
    // Set system time to 2023-10-10
    const todayDate = new Date('2023-10-10');
    vi.setSystemTime(todayDate);
    
    render(<DayHeader date={todayDate} viewType="timeGridWeek" onClick={() => {}} />);
    
    const dayNumber = screen.getByText('10');
    
    // Should have active styles (blue background)
    expect(dayNumber).toHaveClass('bg-blue-600');
    expect(dayNumber).toHaveClass('text-white');
  });

  it('calls onClick when clicked', () => {
    const date = new Date('2023-10-10');
    const handleClick = vi.fn();
    render(<DayHeader date={date} viewType="timeGridWeek" onClick={handleClick} />);
    
    fireEvent.click(screen.getByRole('button'));
    expect(handleClick).toHaveBeenCalledWith(date);
  });

  it('renders simple header for month view', () => {
    const date = new Date('2023-10-10');
    render(<DayHeader date={date} viewType="dayGridMonth" onClick={() => {}} />);
    
    // Should render day name
    expect(screen.getByText(/mar/i)).toBeInTheDocument();
    
    // Should NOT render the button or complex structure
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
