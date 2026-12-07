import { Records } from './Records';

interface TestRecord {
  id: string;
  name: string;
}

function createRecords(): Records<TestRecord> {
  return new Records<TestRecord>([{ id: '1', name: 'a' }, { id: '2', name: 'b' }]);
}

describe('Records listeners and queries', () => {

  it('onAdded receives only added records and stops after unsubscribing', () => {
    const records = createRecords();
    const received: string[][] = [];
    const unsubscribe = records.onAdded(added => received.push(added.ids()));
    records.add({ id: '3', name: 'c' });
    records.remove('1');
    unsubscribe();
    records.add({ id: '4', name: 'd' });
    expect(received).to.eql([['3']]);
  });

  it('onRemoved receives the removed records', () => {
    const records = createRecords();
    const received: string[][] = [];
    records.onRemoved(removed => received.push(removed.ids()));
    records.remove('2');
    expect(received).to.eql([['2']]);
  });

  it('onCleared receives everything that was cleared', () => {
    const records = createRecords();
    const received: string[][] = [];
    records.onCleared(cleared => received.push(cleared.ids()));
    records.clear();
    expect(received).to.eql([['1', '2']]);
  });

  it('onUpdated with an id reports just that record', () => {
    const records = createRecords();
    const received: TestRecord[] = [];
    records.onUpdated('2', record => received.push(record));
    records.update({ id: '1', name: 'changed' });
    records.update({ id: '2', name: 'changed' });
    expect(received).to.eql([{ id: '2', name: 'changed' }]);
  });

  it('onUpdated rejects a missing id or callback', () => {
    const records = createRecords();
    const onUpdated = records.onUpdated as (...args: unknown[]) => void;
    expect(() => onUpdated(5, () => void 0)).to.throw('No valid id');
    expect(() => onUpdated()).to.throw('No valid callback');
  });

  it('toMap returns a copy keyed by id', () => {
    const records = createRecords();
    const map = records.toMap();
    map.delete('1');
    expect(records.has('1')).to.be.true;
    expect(Array.from(map.keys())).to.eql(['2']);
  });

  it('filter, find and map query the records', () => {
    const records = createRecords();
    expect(records.filter(({ name }) => name === 'b').ids()).to.eql(['2']);
    expect(records.find(({ name }) => name === 'a')?.id).to.equal('1');
    expect(records.map(({ name }) => name)).to.eql(['a', 'b']);
  });

});
