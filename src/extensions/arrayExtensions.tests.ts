import './array';

interface Item {
  id: string;
  name: string;
}

function createItems(): Item[] {
  return [{ id: '1', name: 'one' }, { id: '2', name: 'two' }];
}

describe('array extensions: additional operations', () => {

  describe('upsertWhere', () => {
    it('updates every matching item without changing the original', () => {
      const items = createItems();
      const result = items.upsertWhere(item => item.id === '2', () => ({ name: 'changed' }));
      expect(result).to.eql([{ id: '1', name: 'one' }, { id: '2', name: 'changed' }]);
      expect(items[1]!.name).to.equal('two');
    });

    it('appends a new item when nothing matches', () => {
      const result = createItems().upsertWhere(item => item.id === '3', () => ({ id: '3', name: 'three' }));
      expect(result.ids()).to.eql(['1', '2', '3']);
    });
  });

  it('clear empties the array in place', () => {
    const items = [1, 2, 3];
    items.clear();
    expect(items).to.eql([]);
  });

  describe('aggregate', () => {
    const expectations = { sum: 12, max: 6, min: 2, average: 4 } as const;
    (Object.keys(expectations) as (keyof typeof expectations)[]).forEach(method => {
      it(`calculates the ${method}`, () => {
        expect([2, 4, 6].aggregate(method)).to.equal(expectations[method]);
        expect([1, 2, 3].aggregate(method, value => value * 2)).to.equal(expectations[method]);
      });
    });
  });

  describe('random selection', () => {
    it('any and random return a member of the array', () => {
      expect([1, 2, 3]).to.include([1, 2, 3].any());
      expect([1, 2, 3]).to.include([1, 2, 3].random());
    });

    it('random returns undefined for an empty array', () => {
      expect([].random()).to.be.undefined;
    });

    it('randomMany returns the requested number of distinct members', () => {
      const source = [1, 2, 3, 4, 5];
      const result = source.randomMany(3);
      expect(result).to.have.length(3);
      expect(new Set(result).size).to.equal(3);
      result.forEach(value => expect(source).to.include(value));
    });

    it('randomMany handles zero, empty and over-sized requests', () => {
      const source = [1, 2];
      expect(source.randomMany(0)).to.eql([]);
      expect([].randomMany(2)).to.eql([]);
      expect(source.randomMany(5)).to.equal(source);
    });
  });

  describe('asynchronous iteration', () => {
    const methods = ['mapAsync', 'mapPromise'] as const;
    methods.forEach(method => {
      it(`${method} resolves results in the original order`, async () => {
        const result = await [3, 1, 2][method](async value => { await Promise.delay(value); return value * 10; });
        expect(result).to.eql([30, 10, 20]);
      });
    });

    const iterators = ['forEachAsync', 'forEachPromise'] as const;
    iterators.forEach(method => {
      it(`${method} waits for every callback`, async () => {
        const seen: number[] = [];
        await [1, 2][method](async value => { await Promise.delay(1); seen.push(value); });
        expect(seen).to.have.members([1, 2]);
      });
    });

    const rejecting = ['mapAsync', 'forEachAsync'] as const;
    rejecting.forEach(method => {
      it(`${method} reports each distinct error message once`, async () => {
        const callback = async (value: number): Promise<void> => { throw new globalThis.Error(value < 3 ? 'low' : 'high'); };
        const error = await [1, 2, 3][method](callback).then(() => undefined, (err: globalThis.Error) => err);
        expect(error?.message).to.include('low\nhigh');
      });
    });
  });

  describe('generateNextName', () => {
    it('follows the highest number used by name or text', () => {
      const items = [{ name: 'Item 2' }, { name: 'Item 7' }, { name: 'Other' }];
      expect(items.generateNextName('Item')).to.equal('Item 8');
      expect([{ text: 'Item 3' }].generateNextName('Item')).to.equal('Item 4');
    });

    it('starts at 1 when nothing carries a usable name', () => {
      const items = [null, 5, { name: 12 }, {}] as unknown as { name: string; }[];
      expect(items.generateNextName('Item')).to.equal('Item 1');
    });

    it('accepts a custom matcher and generator', () => {
      expect([4, 9].generateNextName(value => value, index => `#${index}`)).to.equal('#10');
    });
  });

  describe('hasAnyOf', () => {
    it('matches records by id and other values by identity', () => {
      expect(createItems().hasAnyOf([{ id: '2', name: 'different' }])).to.be.true;
      expect(createItems().hasAnyOf([{ id: '9', name: 'nine' }])).to.be.false;
      expect([1, 2].hasAnyOf([2, 3])).to.be.true;
    });

    it('is false when either side is empty', () => {
      expect([].hasAnyOf([1])).to.be.false;
      expect([1].hasAnyOf([])).to.be.false;
    });
  });

  describe('static helpers', () => {
    it('ofSize creates an array of the requested length', () => {
      expect(Array.ofSize(3)).to.eql([undefined, undefined, undefined]);
    });

    it('empty returns the same empty array each time', () => {
      expect(Array.empty()).to.eql([]);
      expect(Array.empty()).to.equal(Array.empty());
    });
  });

  describe('update with a record', () => {
    it('merges into the item with the same id, in place and without changing the original', () => {
      const items = [...createItems(), { id: '3', name: 'three' }];
      const result = items.update({ id: '2', name: 'changed' });
      expect(result).to.eql([{ id: '1', name: 'one' }, { id: '2', name: 'changed' }, { id: '3', name: 'three' }]);
      expect(items[1]!.name).to.equal('two');
    });

    it('keeps the properties which a partial record does not mention', () => {
      expect(createItems().update({ id: '1' })).to.eql(createItems());
    });

    it('returns the original array when nothing changes or the id is unknown', () => {
      const items = createItems();
      expect(items.update({ id: '2', name: 'two' })).to.equal(items);
      expect(items.update({ id: '9', name: 'nine' })).to.equal(items);
    });
  });

});
