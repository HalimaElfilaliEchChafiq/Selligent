import { dateHints, extractContact } from './message-hints';

// Thursday 10 December 2026, 15:20 in Casablanca
const NOW = new Date('2026-12-10T14:20:00Z');
const TZ = 'Africa/Casablanca';

describe('dateHints()', () => {
  it('resolves "lundi prochain" to the coming Monday', () => {
    expect(
      dateHints('Vous pouvez passer lundi prochain à 15h ?', TZ, NOW),
    ).toEqual(['"lundi prochain" = Monday 2026-12-14']);
  });

  it('resolves a bare weekday and English "next Tuesday"', () => {
    expect(dateHints('Mardi ça vous va ?', TZ, NOW)).toEqual([
      '"mardi" = Tuesday 2026-12-15',
    ]);
    expect(dateHints('Can you come next Tuesday?', TZ, NOW)).toEqual([
      '"next tuesday" = Tuesday 2026-12-15',
    ]);
  });

  it('moves the same weekday to next week', () => {
    expect(dateHints('jeudi', TZ, NOW)).toEqual([
      '"jeudi" = Thursday 2026-12-17',
    ]);
  });

  it('handles demain / après-demain without confusing them', () => {
    expect(dateHints('demain matin', TZ, NOW)).toEqual([
      '"demain" = Friday 2026-12-11',
    ]);
    expect(dateHints('après-demain', TZ, NOW)).toEqual([
      '"après-demain" = Saturday 2026-12-12',
    ]);
  });

  it('understands Spanish weekdays', () => {
    expect(dateHints('¿Puede venir el lunes?', TZ, NOW)).toEqual([
      '"lunes" = Monday 2026-12-14',
    ]);
  });

  it('returns nothing for absolute dates or no date', () => {
    expect(dateHints('mardi 15 décembre à 11h', TZ, NOW)).toEqual([]);
    expect(dateHints('mardi 22 décembre à 11h', TZ, NOW)).toEqual([]);
    expect(dateHints('Quels sont vos prix ?', TZ, NOW)).toEqual([]);
  });
});

describe('extractContact()', () => {
  it('extracts name, email and phone typed by the visitor', () => {
    expect(
      extractContact(
        "Je m'appelle Karim El Idrissi, mon email est karim.elidrissi@example.com et mon téléphone 0661234567.",
      ),
    ).toEqual({
      name: 'Karim El Idrissi',
      email: 'karim.elidrissi@example.com',
      phone: '0661234567',
    });
  });

  it('does not take "je suis le propriétaire" for a name', () => {
    expect(
      extractContact("Je suis le propriétaire, c'est moi qui décide."),
    ).toEqual({});
  });

  it('does not take amounts for a phone number', () => {
    expect(extractContact("J'ai un budget d'environ 75 000 MAD")).toEqual({});
  });

  it('reads English introductions', () => {
    expect(extractContact("I'm John Smith, john.smith@example.com")).toEqual({
      name: 'John Smith',
      email: 'john.smith@example.com',
    });
  });
});
