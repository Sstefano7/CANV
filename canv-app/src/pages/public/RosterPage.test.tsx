import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PlayerCard } from './RosterPage';

const player = {
  id: 'player-1',
  full_name: 'Marcos Rojinegro',
  position: 'Mediocampista',
  shirt_number: 8,
  photo_url: '/foto-oficial.jpg',
  celebration_photo_url: '/foto-festejo.jpg',
  fifa_stats: {
    pace: 82,
    shooting: 74,
    passing: 81,
    dribbling: 79,
    defending: 67,
    physical: 84,
  },
  is_captain: false,
  disciplina_id: 'disc-1',
  is_archived: false,
};

describe('PlayerCard', () => {
  it('muestra y alterna la carta FIFA al tocar un jugador con foto de festejo', () => {
    render(<PlayerCard player={player} />);

    const card = screen.getByRole('button', { name: 'Ver atributos FIFA de Marcos Rojinegro' });
    expect(card).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByText('RIT')).toBeInTheDocument();
    expect(screen.getByText('82')).toBeInTheDocument();

    fireEvent.click(card);
    expect(card).toHaveAttribute('aria-expanded', 'true');
    expect(card).toHaveClass('is-expanded');
  });
});
