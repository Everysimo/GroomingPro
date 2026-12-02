import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import AutoMessagesTab from './AutoMessagesTab';

vi.mock('../repositories/autoMessagesRepo', () => {
  return {
    autoMessagesRepo: {
      getAll: vi.fn().mockResolvedValue({
      serviceEnabled: true,
      messages: [
        { id: 'm1', title: 'Promemoria', content: 'Test', offset_minutes: 1440, is_active: true, created_at: '2024-01-01' },
        { id: 'm2', title: 'Promemoria', content: 'Test', offset_minutes: 720, is_active: false, created_at: '2024-01-01' },
      ],
      }),
      getCounters: vi.fn().mockResolvedValue({ quotaTotal: 50, sentCount: 12 }),
      setServiceEnabled: vi.fn().mockResolvedValue({}),
      create: vi.fn(),
      update: vi.fn(),
      remove: vi.fn(),
      syncPending: vi.fn(),
    }
  };
});

describe('AutoMessagesTab', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('all’avvio nessuna tempistica è selezionata e contenuto è vuoto', async () => {
    render(<AutoMessagesTab />);
    const btn30 = await screen.findByRole('button', { name: /30 min prima/i });
    expect(btn30).toHaveAttribute('aria-pressed', 'false');
    const textarea = await screen.findByLabelText('Contenuto messaggio');
    expect((textarea as HTMLTextAreaElement).value).toBe('');
  });

  it('toggle servizio attiva/disattiva correttamente', async () => {
    const { autoMessagesRepo } = await import('../repositories/autoMessagesRepo');
    render(<AutoMessagesTab />);
    const toggle = await screen.findByLabelText('Attiva servizio di invio automatico');
    fireEvent.click(toggle);
    await waitFor(() => {
      expect(autoMessagesRepo.setServiceEnabled).toHaveBeenCalled();
    });
  });

  it('pulsante Salva è disabilitato finché i campi obbligatori non sono validi', async () => {
    render(<AutoMessagesTab />);
    const save = await screen.findByRole('button', { name: /Salva messaggio/i });
    expect(save).toBeDisabled();

    const btn30 = await screen.findByRole('button', { name: /30 min prima/i });
    fireEvent.click(btn30);

    const textarea = await screen.findByLabelText('Contenuto messaggio');
    await waitFor(() => {
      expect((textarea as HTMLTextAreaElement).value).toMatch(/30 minuti/);
    });
    await waitFor(() => {
      expect(save).not.toBeDisabled();
    });
  });

  it('card inattiva ha opacità e toggle presente', async () => {
    const { autoMessagesRepo } = await import('../repositories/autoMessagesRepo');
    render(<AutoMessagesTab />);
    const toggles = await screen.findAllByLabelText('Attiva messaggio');
    expect(toggles.length).toBeGreaterThan(0);
    fireEvent.click(toggles[1]);
    await waitFor(() => {
      expect(autoMessagesRepo.update).toHaveBeenCalled();
    });
  });

  it('altre card restano cliccabili durante la modifica', async () => {
    render(<AutoMessagesTab />);
    const titles = await screen.findAllByText(/Promemoria/i);
    fireEvent.click(titles[0]); // entra in modifica del primo
    fireEvent.click(titles[1]); // passa al secondo
    const header = await screen.findByRole('heading', { name: /Modifica Messaggio/i });
    expect(header).toBeInTheDocument();
  });

  it('indicatore contatore mostra progress e percentuale', async () => {
    render(<AutoMessagesTab />);
    const indicator = await screen.findByText(/12\/50 inviati - 24%/i);
    expect(indicator).toBeInTheDocument();
  });

  it('toggle servizio disabilitato quando quota raggiunta', async () => {
    const repoModule: any = await import('../repositories/autoMessagesRepo');
    repoModule.autoMessagesRepo.getCounters.mockResolvedValue({ quotaTotal: 10, sentCount: 10 });
    render(<AutoMessagesTab />);
    const toggle = await screen.findByLabelText('Attiva servizio di invio automatico');
    expect(toggle).toBeDisabled();
  });

  it('clic sulla card trasferisce i dati nel form', async () => {
    render(<AutoMessagesTab />);
    const titleEls = await screen.findAllByText(/Promemoria/i);
    fireEvent.click(titleEls[0]);
    const textarea = await screen.findByLabelText('Contenuto messaggio');
    expect((textarea as HTMLTextAreaElement).value).toBe('Test');
  });

  it('Nuovo messaggio azzera i campi', async () => {
    render(<AutoMessagesTab />);
    const newBtn = await screen.findByRole('button', { name: /Nuovo messaggio/i });
    fireEvent.click(newBtn);
    const header = await screen.findByRole('heading', { name: /Nuovo Messaggio/i });
    expect(header).toBeInTheDocument();
    const textarea = await screen.findByLabelText('Contenuto messaggio');
    expect((textarea as HTMLTextAreaElement).value).toBe('');
  });
});
