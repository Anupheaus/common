import * as library from '.';

describe('package root', () => {

  const publicExports = [
    'is', 'to', 'Event', 'Records', 'Collection', 'DoubleMap', 'ArrayModifications', 'Logger',
    'CancellationToken', 'createSettings', 'repeatOnError', 'createProxyOf', 'memoize', 'debounce', 'bind', 'throttle',
  ];

  publicExports.forEach(name => {
    it(`exports ${name}`, () => {
      expect((library as Record<string, unknown>)[name]).to.not.be.undefined;
    });
  });

});
