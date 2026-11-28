import { validateSync } from 'class-validator';
import { ResolveUserDto } from './resolve-user.dto';

describe('ResolveUserDto', () => {
  it('accepts valid identifiers, including internal spaces', () => {
    const dto = Object.assign(new ResolveUserDto(), {
      id1: 'ABC 123',
      id2: 'XYZ456',
    });

    expect(validateSync(dto)).toHaveLength(0);
  });

  describe.each(['id1', 'id2'] as const)('%s validation', (field) => {
    it.each([
      ['missing', undefined],
      ['null', null],
      ['number', 123],
      ['empty', ''],
      ['whitespace only', '   '],
      ['leading whitespace', ' ABC'],
      ['trailing whitespace', 'ABC '],
      ['trailing newline', 'ABC\n'],
      ['too long', 'x'.repeat(129)],
    ])('rejects %s', (_description, value) => {
      const dto = Object.assign(new ResolveUserDto(), {
        id1: 'ABC123',
        id2: 'XYZ456',
        [field]: value,
      });

      const errors = validateSync(dto);

      expect(errors.some((error) => error.property === field)).toBe(true);
    });

    it('accepts the maximum identifier length', () => {
      const dto = Object.assign(new ResolveUserDto(), {
        id1: 'ABC123',
        id2: 'XYZ456',
        [field]: 'x'.repeat(128),
      });

      expect(validateSync(dto)).toHaveLength(0);
    });
  });
});
