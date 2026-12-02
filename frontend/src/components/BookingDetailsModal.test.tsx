
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import BookingDetailsModal from './BookingDetailsModal';
import api from '../api/axios';
import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';

// Mock API
vi.mock('../api/axios', () => ({
  default: {
    post: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

describe('BookingDetailsModal', () => {
  const mockOnClose = vi.fn();
  const mockOnEdit = vi.fn();
  const mockOnDelete = vi.fn();
  const mockOnStatusChange = vi.fn();

  const mockBooking = {
    id: '123',
    start: new Date('2023-10-25T10:00:00'),
    end: new Date('2023-10-25T11:00:00'),
    extendedProps: {
      customer: 'Mario Rossi',
      phone: '3331234567',
      animalName: 'Fido',
      breed: 'Barboncino',
      service: 'Toelettatura',
      status: 'confirmed',
      notes: 'Note test',
    },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    // Mock window.confirm
    vi.spyOn(window, 'confirm').mockImplementation(() => true);
    // Mock window.alert
    vi.spyOn(window, 'alert').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('calls resend confirmation api when button is clicked', async () => {
    // Mock successful response
    (api.post as any).mockResolvedValueOnce({ data: { msg: 'Success' } });

    render(
      <BookingDetailsModal
        isOpen={true}
        onClose={mockOnClose}
        booking={mockBooking}
        onEdit={mockOnEdit}
        onDelete={mockOnDelete}
        onStatusChange={mockOnStatusChange}
      />
    );

    const resendBtn = screen.getByText('Reinvia Conferma');
    fireEvent.click(resendBtn);

    // Verify confirmation was asked
    expect(window.confirm).toHaveBeenCalled();

    // Verify API call
    expect(api.post).toHaveBeenCalledWith('/admin/bookings/123/resend-confirmation');

    // Verify success alert
    await waitFor(() => {
      expect(window.alert).toHaveBeenCalledWith(expect.stringContaining('Conferma reinviata'));
    });
  });

  it('handles api error during resend confirmation', async () => {
    // Mock API error
    (api.post as any).mockRejectedValueOnce({
      response: {
        data: { error: 'Backend Error' },
        status: 400
      }
    });

    render(
      <BookingDetailsModal
        isOpen={true}
        onClose={mockOnClose}
        booking={mockBooking}
        onEdit={mockOnEdit}
        onDelete={mockOnDelete}
        onStatusChange={mockOnStatusChange}
      />
    );

    const resendBtn = screen.getByText('Reinvia Conferma');
    fireEvent.click(resendBtn);

    // Verify error alert
    await waitFor(() => {
      expect(window.alert).toHaveBeenCalledWith(expect.stringContaining('Errore invio conferma: Backend Error'));
    });
  });

  it('prevents double submission for reminder', async () => {
    (api.post as any).mockResolvedValue({ data: { msg: 'Success' } });
    
    render(
      <BookingDetailsModal
        isOpen={true}
        onClose={mockOnClose}
        booking={mockBooking}
        onEdit={mockOnEdit}
        onDelete={mockOnDelete}
        onStatusChange={mockOnStatusChange}
      />
    );

    const reminderBtn = screen.getByText('Invia Promemoria');
    
    // Simulate double click
    fireEvent.click(reminderBtn);
    fireEvent.click(reminderBtn);

    // Should only call API once due to isUpdating flag
    await waitFor(() => {
        expect(api.post).toHaveBeenCalledTimes(1);
    });
  });
});
