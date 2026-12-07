/* eslint-disable max-classes-per-file */
import './array';
import './object';

describe('Object extensions: additional operations', () => {

  it('remove returns whatever the delegate keeps', () => {
    const result = Object.remove({ a: 1, b: 2 }, ({ a: _removed, ...rest }) => rest);
    expect(result).to.eql({ b: 2 });
  });

  it('mixin copies prototype members onto the destination class', () => {
    class Source { public hello() { return 'hello'; } }
    class Destination { }
    Object.mixin(Destination, Source);
    expect((new Destination() as Source).hello()).to.equal('hello');
  });

  describe('using', () => {
    it('returns the result and disposes of the object', () => {
      let isDisposed = false;
      const result = Object.using({ dispose: () => { isDisposed = true; } }, () => 'done');
      expect(result).to.equal('done');
      expect(isDisposed).to.be.true;
    });

    it('disposes of the object when the delegate throws', () => {
      let isDisposed = false;
      expect(() => Object.using({ dispose: () => { isDisposed = true; } }, () => { throw new globalThis.Error('broken'); })).to.throw('broken');
      expect(isDisposed).to.be.true;
    });
  });

});
