import { reduceVaultUnlock, type VaultUnlockState } from './unlock-state';

function run(start: VaultUnlockState, events: Parameters<typeof reduceVaultUnlock>[1][]) {
  return events.reduce(reduceVaultUnlock, start);
}

describe('acesso escondido à área +18', () => {
  it('fechada → biometria → aberta quando a autenticação passa', () => {
    expect(run('closed', [{ type: 'gesture' }])).toBe('authenticating');
    expect(run('authenticating', [{ type: 'auth_succeeded' }])).toBe('open');
  });

  it('volta a fechada quando a autenticação falha ou é cancelada', () => {
    expect(run('authenticating', [{ type: 'auth_failed' }])).toBe('closed');
  });

  it('fecha ao ir para segundo plano, com a área aberta', () => {
    expect(run('open', [{ type: 'app_inactive' }])).toBe('closed');
  });

  it('fecha ao ir para segundo plano durante a autenticação e descarta o sucesso depois', () => {
    expect(run('authenticating', [{ type: 'app_inactive' }, { type: 'auth_succeeded' }])).toBe(
      'closed',
    );
  });

  it('bloqueio manual fecha a área', () => {
    expect(run('open', [{ type: 'lock' }])).toBe('closed');
  });

  it('eventos fora de ordem não abrem a área', () => {
    expect(run('closed', [{ type: 'auth_succeeded' }])).toBe('closed');
    expect(run('open', [{ type: 'gesture' }])).toBe('open');
    expect(run('closed', [{ type: 'auth_failed' }])).toBe('closed');
  });
});
