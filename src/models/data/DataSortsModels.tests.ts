import '../../extensions/array';
import { DataSortDirections, DataSorts } from './DataSortsModels';

describe('DataSorts', () => {

  it('toArray normalises every accepted shape', () => {
    interface Row { name: string; age: number; }
    expect(DataSorts.toArray<Row>()).to.eql([]);
    expect(DataSorts.toArray<Row>('name')).to.eql([['name', 'asc']]);
    expect(DataSorts.toArray<Row>(['name', ['age', 'desc']])).to.eql([['name', 'asc'], ['age', 'desc']]);
  });

  it('applyTo sorts in the requested direction', () => {
    const rows = [{ age: 2 }, { age: 3 }, { age: 1 }];
    expect(DataSorts.applyTo(rows, 'age').map(({ age }) => age)).to.eql([1, 2, 3]);
    expect(DataSorts.applyTo(rows, [['age', 'desc']]).map(({ age }) => age)).to.eql([3, 2, 1]);
  });

  it('maps a direction to its CSS class', () => {
    expect(DataSortDirections.toCSSClass('asc')).to.equal('is-sorted-asc');
    expect(DataSortDirections.toCSSClass('desc')).to.equal('is-sorted-desc');
    expect(DataSortDirections.toCSSClass(undefined as never)).to.equal('');
  });

  it('cycles ascending, descending, unsorted', () => {
    expect(DataSortDirections.moveToNextState('asc')).to.equal('desc');
    expect(DataSortDirections.moveToNextState('desc')).to.be.undefined;
    expect(DataSortDirections.moveToNextState(undefined as never)).to.equal('asc');
  });

});
