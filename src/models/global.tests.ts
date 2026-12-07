import { IdTextPair } from './global';

describe('IdTextPair', () => {

  const pairs = [{ id: 'a', text: 'A' }, { id: 'b', text: 'B' }];

  it('create returns the pairs with their ids', () => {
    expect(IdTextPair.create(pairs)).to.eql({ ids: ['a', 'b'], pairs });
  });

  it('as returns a typed creator with the same result', () => {
    expect(IdTextPair.as().create(pairs)).to.eql({ ids: ['a', 'b'], pairs });
  });

});
