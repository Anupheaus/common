/* eslint-disable max-classes-per-file */
import './array';
import { PropertyAccess } from './reflect';
import './object';

class Base {
  public greet(name: string): string { return `base ${name}`; }
  public get settings(): object { return { colour: 'red', size: 1 }; }
}

class Derived extends Base {
  public suffix = '!';
  public override greet(name: string): string { return `derived ${name}${this.suffix ?? ''}`; }
  public override get settings(): object { return { size: 2 }; }
}

describe('Reflect extensions: additional operations', () => {

  it('isOrDerivesFrom follows the prototype chain', () => {
    expect(Reflect.isOrDerivesFrom(Derived, Base)).to.be.true;
    expect(Reflect.isOrDerivesFrom(new Derived(), Base)).to.be.true;
    expect(Reflect.isOrDerivesFrom(Base, Derived)).to.be.false;
    expect(Reflect.isOrDerivesFrom(undefined, Base)).to.be.false;
  });

  it('getAllDefinitionsForMember returns one definition per level that declares it', () => {
    expect(Reflect.getAllDefinitionsForMember(new Derived(), 'greet')).to.have.length(2);
    expect(Reflect.getAllDefinitionsForMember(new Derived(), 'missing')).to.eql([]);
  });

  it('invokeAll calls every level of a method against the instance', () => {
    expect(Reflect.invokeAll(new Derived(), 'greet', 'Sam')).to.eql(['derived Sam!', 'base Sam']);
  });

  it('getAndCombineAll merges getters, with derived values winning', () => {
    expect(Reflect.getAndCombineAll(new Derived(), 'settings')).to.eql({ colour: 'red', size: 2 });
  });

  it('parameterNames ignores comments and default values', () => {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    function example(first: unknown, /* note */ second = 2) { return undefined; }
    expect(Reflect.parameterNames(example)).to.eql(['first', 'second']);
    expect(Reflect.parameterNames(function none() { return undefined; })).to.eql([]);
  });

  it('wrapMethod passes the bound original and the arguments to the delegate', () => {
    const target = { prefix: 'a', join(value: string) { return `${this.prefix}-${value}`; } };
    Reflect.wrapMethod(target, target.join, (original, args) => `[${original(...args)}]`);
    expect(target.join('b')).to.equal('[a-b]');
  });

  it('hashesOf gives the same hashes for instances of the same class', () => {
    const hashes = Reflect.hashesOf(new Derived());
    expect(hashes).to.not.be.empty;
    expect(Reflect.hashesOf(new Derived())).to.eql(hashes);
  });

  it('deprecated equality helpers compare values', () => {
    expect(Reflect.areDeepEqual({ a: { b: 1 } }, { a: { b: 1 } })).to.be.true;
    expect(Reflect.areShallowEqual({ a: 1 }, { a: 2 })).to.be.false;
  });

  describe('setByPath when the path has to be created', () => {
    it('keeps the value', () => {
      const target = {};
      expect(Reflect.setByPath(target, 'a.b', 5)).to.be.true;
      expect(target).to.eql({ a: { b: 5 } });
    });

    it('keeps the value on a deeper path through arrays', () => {
      const target = {};
      Reflect.setByPath(target, 'a.b.c[1].d', 'value');
      expect(Reflect.getByPath(target, 'a.b.c[1].d').value).to.equal('value');
    });
  });

  describe('checkPropertyAccess on missing members', () => {
    it('is false for a property which does not exist', () => {
      expect(Reflect.checkPropertyAccess({}, 'nope', PropertyAccess.CanRead)).to.be.false;
      expect(Reflect.checkPropertyAccess({}, 'nope', PropertyAccess.CanWrite)).to.be.false;
    });

    it('reports a missing path with an InternalError', () => {
      expect(() => Reflect.checkPropertyAccess({}, 'a.b', PropertyAccess.CanRead)).to.throw('does not exist');
      expect(() => Reflect.checkPropertyAccess({}, 'a.b.c', PropertyAccess.CanRead)).to.throw('does not exist');
    });
  });

  it('getProperty returns the default value when several levels of the path are missing', () => {
    expect(Reflect.getProperty({}, 'a.b.c.d', 'fallback')).to.equal('fallback');
  });

});
