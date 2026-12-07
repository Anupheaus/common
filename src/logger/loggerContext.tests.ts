import fs from 'fs';
import os from 'os';
import path from 'path';
import { Logger, LogLevels, useLogger } from './logger';
import type { LoggerEntry } from './logger-listener';

function captureMessages(logger: Logger): LoggerEntry[] {
  const entries: LoggerEntry[] = [];
  logger.onLog(entry => entries.push(entry));
  return entries;
}

describe('logger context, wrapping and files', () => {

  describe('wrap', () => {
    it('logs the start and completion and returns the result', () => {
      const logger = new Logger('wrap', { minLevel: 7 });
      const entries = captureMessages(logger);
      expect(logger.wrap('debug', 'job', () => 5)).to.equal(5);
      expect(entries[0]!.message).to.equal('job started...');
      expect(entries[1]!.message).to.match(/^job completed \(\d+ms\)\.$/);
      expect(entries[1]!.level).to.equal(LogLevels.debug);
    });

    it('logs a failure and rethrows it', () => {
      const logger = new Logger('wrap', { minLevel: 7 });
      const entries = captureMessages(logger);
      expect(() => logger.wrap('debug', 'job', () => { throw new globalThis.Error('broken'); })).to.throw('broken');
      expect(entries[1]!.message).to.match(/^job failed/);
    });

    it('waits for an asynchronous delegate before reporting completion', async () => {
      const logger = new Logger('wrap', { minLevel: 7 });
      const entries = captureMessages(logger);
      expect(await logger.wrap('debug', 'job', async () => 'done')).to.equal('done');
      expect(entries[1]!.message).to.match(/^job completed/);
    });

    it('reports and rethrows an asynchronous failure', async () => {
      const logger = new Logger('wrap', { minLevel: 7 });
      const entries = captureMessages(logger);
      await expect(logger.wrap('debug', 'job', async () => { throw new globalThis.Error('broken'); })).to.be.rejectedWith('broken');
      expect(entries[1]!.message).to.match(/^job failed/);
    });
  });

  describe('provide', () => {
    it('makes the logger current inside the delegate only', async () => {
      const logger = new Logger('provided');
      await logger.provide(() => {
        expect(Logger.getCurrent()).to.equal(logger);
        expect(useLogger()).to.equal(logger);
      });
      expect(Logger.getCurrent()).to.be.undefined;
      expect(() => useLogger()).to.throw('No logger found');
    });
  });

  it('exposes the logger services', () => {
    expect(Logger.services).to.not.be.undefined;
  });

  describe('file output', () => {
    let directory: string;

    beforeEach(() => { directory = fs.mkdtempSync(path.join(os.tmpdir(), 'common-logger-')); });
    afterEach(() => { fs.rmSync(directory, { recursive: true, force: true }); });

    it('creates the folder and appends each message and its meta', () => {
      const filename = path.join(directory, 'nested', 'app.log');
      const logger = new Logger('file', { filename, minLevel: 0 });
      logger.debug('first');
      logger.debug('second', { orderId: 'o-1' });
      const content = fs.readFileSync(filename, 'utf8');
      expect(content).to.include('first');
      expect(content.indexOf('second')).to.be.greaterThan(content.indexOf('first'));
      expect(content).to.include('"orderId": "o-1"');
    });

    it('replaces a file left over from an earlier run', () => {
      const filename = path.join(directory, 'old.log');
      fs.writeFileSync(filename, 'stale');
      new Logger('file', { filename, minLevel: 0 }).debug('fresh');
      expect(fs.readFileSync(filename, 'utf8')).to.not.include('stale');
    });

    it('does not throw when the file cannot be written', () => {
      /* eslint-disable no-console */
      const originalError = console.error;
      console.error = () => void 0;
      try {
        // a directory cannot be written to as a file
        expect(() => new Logger('file', { filename: directory, minLevel: 0 }).debug('lost')).to.not.throw();
      } finally {
        console.error = originalError;
        /* eslint-enable no-console */
      }
    });
  });

});
